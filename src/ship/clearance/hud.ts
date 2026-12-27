import './clearance.css';
import { t } from '../../content/strings';
import type { StringKey } from '../../content/strings';
import { CLEARANCE } from '../../content/tuning';
import type { Rock } from './sim';

/**
 * The turret's HUD (Clearance, DECISIONS D-44): the crosshair, which round it is, the rocks left,
 * the shield's pips, and along the bottom a radar arc for the rocks the window is not showing.
 * Since the playtests (D-49) also the things nobody may miss: why the rocks have to go and each
 * round's name, large in the middle of the view; a yellow "+1" where a shot lands; and the aim
 * assist switch, always on screen.
 *
 * Plain DOM over the 3D view, built once and only ever updated in place: text is rewritten when
 * its value changes, and the radar is one small canvas redrawn each frame.
 */

/** The radar's canvas, in CSS pixels. */
const RADAR_W = 340;
const RADAR_H = 104;
const RAD = Math.PI / 180;
/** The colours the canvas needs, the same as the page's tokens (--ink, --steel, --accent). */
const INK = '#eae2d0';
const STEEL = 'rgba(93, 102, 111, 0.9)';
const ACCENT = '#d9a441';
/** The objective arrow's yellow: the one rock a keen gunner is shown first. */
const FLAG = '#ffd23f';

/** A bearing as a canvas angle: 0 is straight up the canvas, and canvas angles run clockwise from +x. */
const at = (yaw: number) => (yaw - 90) * RAD;

/** Where the arc is ticked, as fractions of the turret's stop: each stop and straight ahead. */
const TICKS = [-1, 0, 1];
/** How many "+1"s can be on screen at once: the laser fires five times a second at most. */
const POPS = 6;

/** What the radar needs to know about the view and the sky, each frame. */
export interface RadarView {
  /** Where the view is turned, and half its width and height, in degrees. */
  yaw: number;
  pitch: number;
  halfWidth: number;
  halfHeight: number;
  /** How far the turret turns each way, and how far out rocks appear. */
  yawLimit: number;
  range: number;
  /** Index of the rock to mark in yellow, or -1. */
  flagged: number;
  /** The scan before the first wave: 0 to 1 across the arc, or -1 when there is none. */
  sweep: number;
}

export class ClearanceHud {
  private readonly root = document.createElement('div');
  private readonly cross = document.createElement('div');
  private readonly wave = document.createElement('span');
  private readonly rocks = document.createElement('b');
  private readonly pips: HTMLElement[] = [];
  private readonly note = document.createElement('div');
  private readonly radar = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly brief = document.createElement('div');
  private readonly banner = document.createElement('div');
  private readonly pops: HTMLElement[] = [];
  private nextPop = 0;
  private readonly assist = document.createElement('button');
  private readonly assistState = document.createElement('b');
  private shownWave = '';
  private shownRocks = -1;
  private shownShields = -1;
  private shownNote: StringKey | null = null;
  private hot = false;
  private crossX = NaN;
  private crossY = NaN;

  constructor(shields: number, onAssist: () => void) {
    this.root.className = 'clearance-hud';
    this.cross.className = 'clearance-cross';

    const top = document.createElement('div');
    top.className = 'hud-frame clearance-top';
    this.wave.className = 'clearance-wave';
    const rocks = document.createElement('span');
    rocks.className = 'clearance-stat';
    rocks.append(t('clearance.rocks'));
    this.rocks.className = 'num';
    rocks.appendChild(this.rocks);
    const shield = document.createElement('span');
    shield.className = 'clearance-stat';
    shield.append(t('clearance.shield'));
    const pips = document.createElement('span');
    pips.className = 'clearance-pips';
    for (let i = 0; i < shields; i++) {
      const pip = document.createElement('i');
      pip.className = 'pip';
      pips.appendChild(pip);
      this.pips.push(pip);
    }
    shield.appendChild(pips);
    top.append(this.wave, rocks, shield);

    this.note.className = 'clearance-note';
    this.note.setAttribute('role', 'status');

    this.radar.className = 'clearance-radar';
    // Drawn at up to twice its CSS size, so the arc's hairlines stay sharp on a dense screen.
    const scale = Math.min(2, window.devicePixelRatio || 1);
    this.radar.width = Math.round(RADAR_W * scale);
    this.radar.height = Math.round(RADAR_H * scale);
    this.ctx = this.radar.getContext('2d');
    this.ctx?.scale(scale, scale);

    this.brief.className = 'clearance-brief';
    this.brief.textContent = t('clearance.brief');
    this.banner.className = 'clearance-banner';
    this.banner.setAttribute('role', 'status');
    this.banner.style.setProperty('--round-seconds', `${CLEARANCE.ROUND_SECONDS}s`);

    this.assist.type = 'button';
    this.assist.className = 'hud-frame clearance-assist';
    const key = document.createElement('kbd');
    key.textContent = 'T';
    this.assist.append(key, t('clearance.assist'), this.assistState);
    // The laser fires on a click anywhere; a click on the switch is for the switch alone.
    this.assist.addEventListener('mousedown', (e) => e.stopPropagation());
    this.assist.addEventListener('click', () => {
      this.assist.blur();
      onAssist();
    });
    this.setAssist(false);

    this.root.append(this.cross, top, this.assist, this.note, this.radar, this.brief, this.banner);
    for (let i = 0; i < POPS; i++) {
      const pop = document.createElement('div');
      pop.className = 'clearance-pop';
      pop.textContent = t('clearance.hit');
      pop.style.setProperty('--hit-seconds', `${CLEARANCE.HIT_SECONDS}s`);
      this.root.appendChild(pop);
      this.pops.push(pop);
    }
  }

  /** The line that says why the rocks have to go, in the middle of the view before the first round. */
  setBrief(on: boolean): void {
    this.brief.classList.toggle('visible', on);
  }

  /** "ROUND 2", large and white in the middle of the view, for ROUND_SECONDS. */
  showRound(n: number): void {
    this.banner.textContent = t('clearance.round', { n: String(n) });
    this.banner.classList.remove('show');
    void this.banner.offsetWidth;
    this.banner.classList.add('show');
  }

  /** A yellow "+1" at a point of the view (CSS pixels), rising and gone in HIT_SECONDS. */
  pop(x: number, y: number): void {
    const pop = this.pops[this.nextPop];
    this.nextPop = (this.nextPop + 1) % this.pops.length;
    pop.style.left = `${x}px`;
    pop.style.top = `${y}px`;
    pop.classList.remove('show');
    void pop.offsetWidth;
    pop.classList.add('show');
  }

  setAssist(on: boolean): void {
    this.assistState.textContent = t(on ? 'clearance.assist.on' : 'clearance.assist.off');
    this.assist.classList.toggle('on', on);
    this.assist.setAttribute('aria-pressed', String(on));
    if (on) this.assist.classList.remove('offered');
  }

  /** The switch pulses: the player is struggling and has not tried it. */
  offerAssist(): void {
    this.assist.classList.add('offered');
  }

  mount(): void {
    document.getElementById('ui-root')!.appendChild(this.root);
  }

  /** The line that names the wave, or the scan before the first. `lit` holds it in amber. */
  setWave(text: string, lit: boolean): void {
    if (text !== this.shownWave) {
      this.shownWave = text;
      this.wave.textContent = text;
    }
    this.wave.classList.toggle('lit', lit);
  }

  setRocks(n: number): void {
    if (n === this.shownRocks) return;
    this.shownRocks = n;
    this.rocks.textContent = String(n);
  }

  setShields(n: number): void {
    if (n === this.shownShields) return;
    this.shownShields = n;
    this.pips.forEach((pip, i) => pip.classList.toggle('on', i < n));
    this.root.classList.toggle('shield-low', n === 1);
  }

  /** A line under the crosshair (the shield recharging, the hull clear), or none. */
  setNote(key: StringKey | null): void {
    if (key === this.shownNote) return;
    this.shownNote = key;
    this.note.textContent = key ? t(key) : '';
    this.note.classList.toggle('visible', key !== null);
  }

  /** Where the crosshair is, in CSS pixels from the window's corner, and whether it is on a rock. */
  setCross(x: number, y: number, hot: boolean): void {
    if (x !== this.crossX || y !== this.crossY) {
      this.crossX = x;
      this.crossY = y;
      this.cross.style.transform = `translate(${x}px, ${y}px)`;
    }
    if (hot !== this.hot) {
      this.hot = hot;
      this.cross.classList.toggle('hot', hot);
    }
  }

  /** The crosshair's kick as the laser fires. */
  fired(): void {
    this.cross.classList.remove('fired');
    void this.cross.offsetWidth;
    this.cross.classList.add('fired');
  }

  /**
   * The radar: the turret at the bottom middle, bearings fanned out above it, a rock nearer the
   * middle the nearer it is. The wedge is what the window shows now; a rock outside it is drawn
   * bright, because that is the one the player cannot see.
   */
  drawRadar(rocks: readonly Rock[], view: RadarView): void {
    const g = this.ctx;
    if (!g) return;
    const cx = RADAR_W / 2;
    const cy = RADAR_H - 8;
    const outer = RADAR_H - 18;
    const inner = outer * 0.22;
    g.clearRect(0, 0, RADAR_W, RADAR_H);

    // What the window shows now.
    g.beginPath();
    g.moveTo(cx, cy);
    g.arc(cx, cy, outer, at(view.yaw - view.halfWidth), at(view.yaw + view.halfWidth));
    g.closePath();
    g.fillStyle = 'rgba(234, 226, 208, 0.07)';
    g.fill();

    // The arc the turret can turn through, with its stops and the middle marked.
    g.lineWidth = 1;
    g.strokeStyle = STEEL;
    g.beginPath();
    g.arc(cx, cy, outer, at(-view.yawLimit), at(view.yawLimit));
    g.stroke();
    g.beginPath();
    g.arc(cx, cy, inner, at(-view.yawLimit), at(view.yawLimit));
    g.stroke();
    g.beginPath();
    for (let k = 0; k < TICKS.length; k++) {
      const a = at(TICKS[k] * view.yawLimit);
      g.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      g.lineTo(cx + Math.cos(a) * (outer + 4), cy + Math.sin(a) * (outer + 4));
    }
    g.stroke();

    if (view.sweep >= 0) {
      const a = at((view.sweep * 2 - 1) * view.yawLimit);
      g.strokeStyle = ACCENT;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      g.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
      g.stroke();
    }

    for (let i = 0; i < rocks.length; i++) {
      const r = rocks[i];
      if (!r.alive) continue;
      const dist = Math.hypot(r.x, r.y, r.z);
      const yaw = Math.atan2(r.x, r.z) / RAD;
      const pitch = Math.asin(r.y / dist) / RAD;
      const a = at(Math.max(-88, Math.min(88, yaw)));
      const d = inner + (outer - inner) * Math.min(1, dist / view.range);
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d;
      const seen = Math.abs(yaw - view.yaw) < view.halfWidth && Math.abs(pitch - view.pitch) < view.halfHeight;
      const size = r.size === 'large' ? 4.5 : r.size === 'medium' ? 3.4 : 2.6;
      if (i === view.flagged) {
        g.fillStyle = FLAG;
        g.strokeStyle = FLAG;
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(x, y, size + 3.5, 0, Math.PI * 2);
        g.stroke();
      } else {
        g.fillStyle = INK;
      }
      g.globalAlpha = seen && i !== view.flagged ? 0.4 : 1;
      g.beginPath();
      g.arc(x, y, size, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
    }
  }

  /** The laser has gone quiet: its sights go with it. */
  fade(live: boolean): void {
    this.root.classList.toggle('quiet', !live);
  }

  dispose(): void {
    this.root.remove();
  }
}
