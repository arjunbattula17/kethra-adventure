import { AFT_WALL, BOX, CABIN, CONSOLE, DOOR, DOORS, ROOMS, SEATS } from '../ship/interior/layout';
import type { DoorId } from '../ship/interior/layout';
import { BINDINGS } from '../content/controls';
import { ARROW } from '../content/tuning';
import { bus } from '../core/EventBus';
import { motion } from '../motion';
import { PanelManager } from './PanelManager';
import { SettingsPanel } from './SettingsPanel';

/** What the map shows this frame; the director (ship/wake) fills it in. */
export interface MapView {
  /** The player: where they stand and which way they face (PlayerController's yaw). */
  x: number;
  z: number;
  yaw: number;
  objective: { x: number; z: number } | null;
  doors: Record<DoorId, 'dark' | 'sealed' | 'open'>;
  /** Whether each hotwire box has become part of the game yet (its door has been tried). */
  boxes: Record<DoorId, boolean>;
  /** False in a cinematic or a puzzle: the map is away. */
  free: boolean;
}

/** The world the map covers, with a margin: the cabin and both side rooms. */
const WORLD = { x0: CABIN.x0 - 0.9, x1: CABIN.x1 + 0.9, z0: CABIN.z0 - 0.9, z1: ROOMS.gunner.z1 + 1.6 };
const COLORS = { wall: '#5d666f', ink: '#eae2d0', amber: '#d9a441', sealed: '#e5484d', open: '#46c27a', objective: `#${ARROW.COLOR.toString(16).padStart(6, '0')}` };

/**
 * The minimap (DECISIONS D-44): a square in the lower left, drawn in 2D from the same layout
 * numbers that build the rooms (ship/interior/layout.ts), so it is always the ship as built and
 * costs a few canvas strokes instead of a second camera's render.
 *
 * North-up and fixed, with the navigation console's end at the top. The cabin is always there;
 * a side room's outline appears only once its door has opened. Until then (and once the lights are
 * back: in the dark the doors are not marked at all) the door is a short red bar with a padlock;
 * after, a gap with a green padlock standing open, so the two differ in shape as well
 * as colour. The player is an amber arrow turning with the view; the objective is a pulsing dot in
 * the 3D arrow's yellow.
 *
 * M hides and shows it, as does Settings; it is away during cinematics and puzzles.
 */
export class Minimap {
  private readonly el = document.createElement('div');
  private readonly canvas = document.createElement('canvas');
  private readonly g: CanvasRenderingContext2D;
  private size = 0;
  private frame = 0;
  private readonly off: (() => void)[] = [];

  constructor() {
    this.el.className = 'hud-frame minimap';
    this.el.id = 'minimap';
    this.el.setAttribute('aria-hidden', 'true');
    this.el.appendChild(this.canvas);
    this.g = this.canvas.getContext('2d')!;
    document.getElementById('ui-root')!.appendChild(this.el);
    const key = (e: KeyboardEvent) => {
      if (!BINDINGS.minimap.codes.includes(e.code) || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (document.body.classList.contains('title-open') || PanelManager.isOpen) return;
      SettingsPanel.setHud('minimap', !SettingsPanel.hud('minimap'));
    };
    const resize = () => this.resize();
    window.addEventListener('keydown', key);
    window.addEventListener('resize', resize);
    this.off.push(
      () => window.removeEventListener('keydown', key),
      () => window.removeEventListener('resize', resize),
      bus.on('settings:changed', () => this.refresh()),
    );
    this.resize();
    this.refresh();
  }

  /** 180 px at 1080p, scaling with the window, never under 140. */
  private resize(): void {
    this.size = Math.round(Math.max(140, (180 * window.innerHeight) / 1080));
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = this.canvas.height = Math.round(this.size * ratio);
    this.el.style.setProperty('--minimap-size', `${this.size}px`);
    document.body.style.setProperty('--minimap-size', `${this.size}px`);
    this.g.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.frame = 0;
  }

  private refresh(): void {
    const on = SettingsPanel.hud('minimap');
    this.el.classList.toggle('off', !on);
    // The toasts' corner is the map's corner: with the map up, they stack above it.
    document.body.classList.toggle('minimap-on', on);
  }

  update(view: MapView): void {
    const away = !view.free || PanelManager.isOpen;
    this.el.classList.toggle('away', away);
    if (away || !SettingsPanel.hud('minimap')) return;
    // The picture changes slowly: every third frame is plenty, and a third of the work.
    if (this.frame++ % 3 !== 0) return;
    const { g, size } = this;
    const scale = Math.min(size / (WORLD.x1 - WORLD.x0), size / (WORLD.z1 - WORLD.z0));
    const ox = (size - (WORLD.x1 - WORLD.x0) * scale) / 2 - WORLD.x0 * scale;
    const oz = (size - (WORLD.z1 - WORLD.z0) * scale) / 2 - WORLD.z0 * scale;
    const X = (x: number) => ox + x * scale;
    const Z = (z: number) => oz + z * scale;
    g.clearRect(0, 0, size, size);
    g.lineJoin = 'round';
    g.lineCap = 'butt';

    // The cabin, with a gap in its aft wall at an open door.
    g.strokeStyle = COLORS.wall;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(X(DOORS.A.x - DOOR.half), Z(CABIN.z1));
    g.lineTo(X(CABIN.x0), Z(CABIN.z1));
    g.lineTo(X(CABIN.x0), Z(CABIN.z0));
    g.lineTo(X(CABIN.x1), Z(CABIN.z0));
    g.lineTo(X(CABIN.x1), Z(CABIN.z1));
    g.lineTo(X(DOORS.B.x + DOOR.half), Z(CABIN.z1));
    g.moveTo(X(DOORS.A.x + DOOR.half), Z(CABIN.z1));
    g.lineTo(X(DOORS.B.x - DOOR.half), Z(CABIN.z1));
    g.stroke();

    for (const id of ['A', 'B'] as const) {
      const d = DOORS[id];
      const state = view.doors[id];
      const r = ROOMS[d.room];
      if (state === 'open') {
        // The room's outline, and the short passage through the wall to it.
        g.strokeStyle = COLORS.wall;
        g.beginPath();
        for (const side of [-1, 1]) {
          g.moveTo(X(d.x + side * DOOR.half), Z(CABIN.z1));
          g.lineTo(X(d.x + side * DOOR.half), Z(AFT_WALL.back));
        }
        g.moveTo(X(d.x - DOOR.half), Z(r.z0));
        g.lineTo(X(r.x0), Z(r.z0));
        g.lineTo(X(r.x0), Z(r.z1));
        g.lineTo(X(r.x1), Z(r.z1));
        g.lineTo(X(r.x1), Z(r.z0));
        g.lineTo(X(d.x + DOOR.half), Z(r.z0));
        g.stroke();
        this.chair(X(SEATS[d.room].x), Z(SEATS[d.room].z));
      } else {
        // Shut: once the lights are back, a red bar across the doorway. Before that the doors are
        // not on the map at all: the wall is drawn straight across, as the dark cabin shows it.
        g.strokeStyle = state === 'sealed' ? COLORS.sealed : COLORS.wall;
        g.lineWidth = state === 'sealed' ? 3 : 1.5;
        g.beginPath();
        g.moveTo(X(d.x - DOOR.half), Z(CABIN.z1));
        g.lineTo(X(d.x + DOOR.half), Z(CABIN.z1));
        g.stroke();
        g.lineWidth = 1.5;
      }
      if (state !== 'dark') this.padlock(X(d.x), Z(CABIN.z1) + 9, state === 'open');
      if (view.boxes[id] && state === 'sealed') {
        g.fillStyle = COLORS.amber;
        const w = Math.max(4, BOX.w * scale * 1.6);
        g.fillRect(X(d.box.x) - w / 2, Z(CABIN.z1) - w - 1, w, w);
      }
    }

    // The navigation console: a small desk at the fore end.
    g.strokeStyle = COLORS.ink;
    g.lineWidth = 1.2;
    g.strokeRect(X(CONSOLE.x - 1.5), Z(CONSOLE.z - 0.35), 3 * scale, 0.7 * scale);

    // The objective: a dot in the 3D arrow's yellow, pulsing (a steady ring under reduced motion).
    if (view.objective) {
      const pulse = motion.reduced ? 0.6 : 0.5 + 0.5 * Math.sin(motion.clocks.ui.time * 5);
      const cx = X(view.objective.x);
      const cz = Z(view.objective.z);
      g.fillStyle = COLORS.objective;
      g.beginPath();
      g.arc(cx, cz, 3, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = COLORS.objective;
      g.globalAlpha = 0.25 + 0.55 * (1 - pulse);
      g.beginPath();
      g.arc(cx, cz, 4.5 + 4 * pulse, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 1;
    }

    // The player: an amber arrowhead pointing where the view points. Yaw 0 looks at the console (up).
    g.save();
    g.translate(X(view.x), Z(view.z));
    g.rotate(-view.yaw);
    g.fillStyle = COLORS.amber;
    g.strokeStyle = '#07080a';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, -6.5);
    g.lineTo(4.6, 4.8);
    g.lineTo(0, 2.4);
    g.lineTo(-4.6, 4.8);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }

  /** A padlock, 8 px wide: its shackle shut over the body, or swung open to one side. */
  private padlock(x: number, y: number, open: boolean): void {
    const g = this.g;
    g.fillStyle = open ? COLORS.open : COLORS.sealed;
    g.strokeStyle = g.fillStyle;
    g.lineWidth = 1.4;
    g.fillRect(x - 4, y, 8, 6);
    g.beginPath();
    if (open) g.arc(x + 4, y, 3, Math.PI, Math.PI * 2);
    else g.arc(x, y, 3, Math.PI, Math.PI * 2);
    g.stroke();
  }

  private chair(x: number, y: number): void {
    const g = this.g;
    g.strokeStyle = COLORS.ink;
    g.lineWidth = 1.2;
    g.strokeRect(x - 3, y - 3, 6, 6);
    g.beginPath();
    g.moveTo(x - 3, y - 4.5);
    g.lineTo(x + 3, y - 4.5);
    g.stroke();
  }

  dispose(): void {
    for (const off of this.off) off();
    document.body.classList.remove('minimap-on');
    this.el.remove();
  }
}
