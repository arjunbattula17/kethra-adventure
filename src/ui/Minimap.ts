import { BOW, CONSOLE, DOME, LANDMARKS, PORTALS, RELINK_TERMINAL, SEATS, STATUS_COLUMN, ZONES, ZONE_IDS, zoneAt } from '../ship/interior/shipLayout';
import type { LockedId, Portal, ZoneId } from '../ship/interior/shipLayout';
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
  /** The zones the player has seen into so far: the rest of the ship is not drawn. */
  seen: ReadonlySet<ZoneId>;
  /** Whether the ship has power. Until it does no door is marked: the dark ship shows plain wall. */
  powered: boolean;
  /** The locked doors that have opened. */
  open: ReadonlySet<LockedId>;
  /** False in a cinematic or a puzzle: the map is away. */
  free: boolean;
  /** The aft check's four places (ship/wake/beats.ts): marked once the ship has power and their room has been seen. */
  checks: readonly { zone: ZoneId; x: number; z: number; done: boolean }[];
  /** ORION's walking frame (ship/orion), or null while there is none to mark. */
  orion: { x: number; z: number } | null;
  /** The way ORION has just told the player, as `count` corners, x then z; null once it has faded. */
  way: { points: ArrayLike<number>; count: number } | null;
}

/** How much of the ship the map shows: this many metres from the player to each edge. */
const REACH = 24;
const COLORS = { wall: '#5d666f', floor: 'rgba(93, 102, 111, 0.16)', ink: '#eae2d0', amber: '#d9a441', sealed: '#e5484d', open: '#46c27a', objective: `#${ARROW.COLOR.toString(16).padStart(6, '0')}`, orion: '#cfe4ff' };

/** Each zone's outline in plan, as the walls between its openings: [x0, z0, x1, z1] runs. */
const WALLS = new Map<ZoneId, [number, number, number, number][]>();
for (const id of ZONE_IDS) {
  const r = ZONES[id];
  const runs: [number, number, number, number][] = [];
  const side = (axis: 'x' | 'z', at: number, lo: number, hi: number, cuts: [number, number][]) => {
    let from = lo;
    for (const [a, b] of [...cuts].sort((p, q) => p[0] - q[0])) {
      if (a > from) runs.push(axis === 'z' ? [from, at, a, at] : [at, from, at, a]);
      from = Math.max(from, b);
    }
    if (hi > from) runs.push(axis === 'z' ? [from, at, hi, at] : [at, from, at, hi]);
  };
  // Every opening leaves a gap. A door that is shut is drawn across it, frame by frame.
  const gaps = (axis: 'x' | 'z', at: number): [number, number][] =>
    PORTALS.filter((p) => p.axis === axis && Math.abs(p.at - at) < 0.7 && (p.low === id || p.high === id)).map((p) => [p.centre - p.width / 2, p.centre + p.width / 2]);
  if (id === 'bridge') {
    // The wedge: the bow's two corners are cut back (shipLayout.ts, BOW).
    runs.push([r.x0, r.z0 + BOW.cut, r.x0 + BOW.cut, r.z0], [r.x0 + BOW.cut, r.z0, r.x1 - BOW.cut, r.z0], [r.x1 - BOW.cut, r.z0, r.x1, r.z0 + BOW.cut]);
    side('x', r.x0, r.z0 + BOW.cut, r.z1, []);
    side('x', r.x1, r.z0 + BOW.cut, r.z1, []);
  } else {
    side('z', r.z0, r.x0, r.x1, gaps('z', r.z0));
    side('x', r.x0, r.z0, r.z1, id === 'turret' ? [[SEATS.turret.z - DOME.halfMouth, SEATS.turret.z + DOME.halfMouth]] : gaps('x', r.x0));
    side('x', r.x1, r.z0, r.z1, gaps('x', r.x1));
  }
  side('z', r.z1, r.x0, r.x1, gaps('z', r.z1));
  if (id === 'turret') {
    const z = SEATS.turret.z;
    const xc = r.x0 - DOME.depth;
    runs.push([r.x0, z - DOME.halfMouth, xc, z - DOME.halfCentre], [xc, z - DOME.halfCentre, xc, z + DOME.halfCentre], [xc, z + DOME.halfCentre, r.x0, z + DOME.halfMouth]);
  }
  WALLS.set(id, runs);
}

/**
 * The minimap (DECISIONS D-50): a square in the lower left, drawn in 2D from the same table that
 * builds the ship (ship/interior/shipLayout.ts), so it is always the ship as built and costs a few
 * canvas strokes instead of a second camera's render.
 *
 * It shows the ship round the player, turned so that the way they face is up (Settings can pin the
 * bow to the top instead). A room is drawn once the player has seen into it, and not before, with
 * what it is known by (shipLayout.ts, LANDMARKS). Once the ship has power, a locked door is a red bar
 * with a padlock, an opened one a gap with the padlock standing open, and a door that opens by itself
 * two short bars with a gap between them: they differ in shape as well as colour. Before that every
 * shut door is plain wall. The player is an amber arrow; the objective is a pulsing dot in the 3D arrow's
 * yellow, held at the map's edge while it is further away than the map reaches. ORION's walking frame is
 * four short cool-white bars (Settings can leave it off), and a way it has just told the player is a
 * dotted line; both are drawn only in rooms the player has seen.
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
    this.frame = 0;
  }

  update(view: MapView): void {
    const away = !view.free || PanelManager.isOpen;
    this.el.classList.toggle('away', away);
    if (away || !SettingsPanel.hud('minimap')) return;
    // The picture changes slowly: every third frame is plenty, and a third of the work.
    if (this.frame++ % 3 !== 0) return;
    const { g, size } = this;
    const scale = size / (REACH * 2);
    const turn = SettingsPanel.hud('minimapNorth') ? 0 : view.yaw;
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    /** A point of the ship on the map: the player in the middle, and the way they face (or the bow) up. */
    const at = (x: number, z: number): [number, number] => {
      const dx = (x - view.x) * scale;
      const dz = (z - view.z) * scale;
      return [size / 2 + dx * cos - dz * sin, size / 2 + dx * sin + dz * cos];
    };
    g.clearRect(0, 0, size, size);
    g.lineJoin = 'round';
    g.lineCap = 'butt';

    // The decks of the zones seen so far, and their walls.
    g.fillStyle = COLORS.floor;
    g.strokeStyle = COLORS.wall;
    g.lineWidth = 1.5;
    for (const id of view.seen) {
      const r = ZONES[id];
      const corners: [number, number][] =
        id === 'bridge'
          ? [[r.x0, r.z1], [r.x0, r.z0 + BOW.cut], [r.x0 + BOW.cut, r.z0], [r.x1 - BOW.cut, r.z0], [r.x1, r.z0 + BOW.cut], [r.x1, r.z1]]
          : [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]];
      g.beginPath();
      corners.forEach(([x, z], i) => {
        const [px, py] = at(x, z);
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      });
      g.closePath();
      g.fill();
      g.beginPath();
      for (const [x0, z0, x1, z1] of WALLS.get(id)!) {
        g.moveTo(...at(x0, z0));
        g.lineTo(...at(x1, z1));
      }
      g.stroke();
    }

    // The doors, once the ship has power.
    for (const p of PORTALS) {
      if (p.kind !== 'locked' && p.kind !== 'auto') continue;
      if (!((p.low && view.seen.has(p.low)) || (p.high && view.seen.has(p.high)))) continue;
      const [ax, az, bx, bz] = ends(p);
      if (p.kind === 'auto') {
        // Its two leaves, drawn back a little from each other: it opens. With the power out, wall.
        const k = view.powered ? 0.36 : 0.5;
        g.strokeStyle = view.powered ? COLORS.ink : COLORS.wall;
        g.lineWidth = view.powered ? 2 : 1.5;
        g.beginPath();
        g.moveTo(...at(ax, az));
        g.lineTo(...at(ax + (bx - ax) * k, az + (bz - az) * k));
        g.moveTo(...at(bx, bz));
        g.lineTo(...at(bx - (bx - ax) * k, bz - (bz - az) * k));
        g.stroke();
        continue;
      }
      const open = view.open.has(p.id as LockedId);
      if (!open) {
        g.strokeStyle = view.powered ? COLORS.sealed : COLORS.wall;
        g.lineWidth = view.powered ? 3 : 1.5;
        g.beginPath();
        g.moveTo(...at(ax, az));
        g.lineTo(...at(bx, bz));
        g.stroke();
      }
      if (view.powered) this.padlock(...at((ax + bx) / 2, (az + bz) / 2), open);
    }

    // What a room is for: the console, the power board, the two seats, the status column.
    g.strokeStyle = COLORS.ink;
    g.lineWidth = 1.2;
    const mark = (zone: ZoneId, x: number, z: number, r = 2.6) => {
      if (!view.seen.has(zone)) return;
      const [px, py] = at(x, z);
      g.strokeRect(px - r, py - r, r * 2, r * 2);
    };
    mark('watch', CONSOLE.x, CONSOLE.z);
    mark('electrical', RELINK_TERMINAL.x + 0.5, RELINK_TERMINAL.z);
    mark('turret', SEATS.turret.x, SEATS.turret.z);
    mark('bridge', SEATS.helm.x, SEATS.helm.z);
    g.lineWidth = 1;
    for (const id of view.seen) {
      for (const m of LANDMARKS[id] ?? []) {
        g.beginPath();
        if ('r' in m) g.arc(...at(m.x, m.z), m.r * scale, 0, Math.PI * 2);
        else {
          g.moveTo(...at(m.x - m.w / 2, m.z - m.d / 2));
          g.lineTo(...at(m.x + m.w / 2, m.z - m.d / 2));
          g.lineTo(...at(m.x + m.w / 2, m.z + m.d / 2));
          g.lineTo(...at(m.x - m.w / 2, m.z + m.d / 2));
          g.closePath();
        }
        g.stroke();
      }
    }
    g.lineWidth = 1.2;
    if (view.seen.has('commons')) {
      g.beginPath();
      g.arc(...at(STATUS_COLUMN.x, STATUS_COLUMN.z), STATUS_COLUMN.radius * scale, 0, Math.PI * 2);
      g.stroke();
    }

    // The aft check: a diamond where each thing to look over is, hollow until it has been.
    if (view.powered) {
      g.lineWidth = 1.2;
      for (const c of view.checks) {
        if (!view.seen.has(c.zone)) continue;
        const [px, py] = at(c.x, c.z);
        g.beginPath();
        g.moveTo(px, py - 4);
        g.lineTo(px + 4, py);
        g.lineTo(px, py + 4);
        g.lineTo(px - 4, py);
        g.closePath();
        g.strokeStyle = c.done ? COLORS.open : COLORS.ink;
        g.stroke();
        if (c.done) {
          g.fillStyle = COLORS.open;
          g.fill();
        }
      }
    }

    // The objective: a dot in the 3D arrow's yellow, pulsing (a steady ring under reduced motion).
    // Further off than the map reaches, it waits on the edge in its direction.
    if (view.objective) {
      const pulse = motion.reduced ? 0.6 : 0.5 + 0.5 * Math.sin(motion.clocks.ui.time * 5);
      let [cx, cy] = at(view.objective.x, view.objective.z);
      const edge = size / 2 - 7;
      const off = Math.max(Math.abs(cx - size / 2), Math.abs(cy - size / 2));
      if (off > edge) {
        cx = size / 2 + ((cx - size / 2) * edge) / off;
        cy = size / 2 + ((cy - size / 2) * edge) / off;
      }
      g.fillStyle = COLORS.objective;
      g.beginPath();
      g.arc(cx, cy, 3, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = COLORS.objective;
      g.globalAlpha = 0.25 + 0.55 * (1 - pulse);
      g.beginPath();
      g.arc(cx, cy, 4.5 + 4 * pulse, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 1;
    }

    // The way ORION told: dots along it, in the objective's yellow, through the rooms seen so far.
    if (view.way && view.way.count > 1) {
      const { points, count } = view.way;
      g.strokeStyle = COLORS.objective;
      g.lineWidth = 1.6;
      g.lineCap = 'round';
      g.setLineDash([0.1, 5]);
      g.beginPath();
      let drawing = false;
      for (let i = 0; i < count; i++) {
        const zone = zoneAt(points[2 * i], points[2 * i + 1]);
        const [px, py] = at(points[2 * i], points[2 * i + 1]);
        if (zone === null || !view.seen.has(zone)) drawing = false;
        else if (drawing) g.lineTo(px, py);
        else {
          g.moveTo(px, py);
          drawing = true;
        }
      }
      g.stroke();
      g.setLineDash([]);
      g.lineCap = 'butt';
    }

    // ORION's walking frame: four bars side by side, as it stands, on whole pixels so they stay four.
    if (view.orion && SettingsPanel.hud('orionMarker')) {
      const zone = zoneAt(view.orion.x, view.orion.z);
      const [cx, cy] = at(view.orion.x, view.orion.z);
      if (zone !== null && view.seen.has(zone) && Math.max(Math.abs(cx - size / 2), Math.abs(cy - size / 2)) < size / 2 - 8) {
        const mx = Math.round(cx);
        const my = Math.round(cy);
        g.fillStyle = '#07080a';
        g.fillRect(mx - 7, my - 5, 13, 9);
        g.fillStyle = COLORS.orion;
        for (let bar = 0; bar < 4; bar++) g.fillRect(mx - 6 + bar * 3, my - 4, 2, 7);
      }
    }

    // The player: an amber arrowhead pointing where the view points.
    g.save();
    g.translate(size / 2, size / 2);
    g.rotate(turn - view.yaw);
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
    g.fillRect(x - 4, y - 2, 8, 6);
    g.beginPath();
    if (open) g.arc(x + 4, y - 2, 3, Math.PI, Math.PI * 2);
    else g.arc(x, y - 2, 3, Math.PI, Math.PI * 2);
    g.stroke();
  }

  dispose(): void {
    for (const off of this.off) off();
    document.body.classList.remove('minimap-on');
    this.el.remove();
  }
}

/** The two ends of an opening, in plan. */
function ends(p: Portal): [number, number, number, number] {
  const half = p.width / 2;
  return p.axis === 'z' ? [p.centre - half, p.at, p.centre + half, p.at] : [p.at, p.centre - half, p.at, p.centre + half];
}
