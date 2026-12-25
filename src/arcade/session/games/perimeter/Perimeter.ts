import { SCREEN_W, INK } from '../../../screenSpec';
import { drawText } from '../../../pixelFont';
import { clear, frame, rect } from '../../../draw';
import { hexagon } from '../../../previews';
import { Chip } from '../../chip';
import { dirOf, isConfirm } from '../../ui';
import type { PointerKind } from '../../ui';
import type { GameCore } from '../../GameShell';
import { ARENA, LOSE_AT, PerimeterGame, SEGMENTS, SEGMENT_HP, WAVE_SECONDS } from './rules';
import type { Debris } from './rules';
import { grouped, int, memo } from '../../../text';

const breachLine = memo((n: number) => `BREACHES ${n}/${LOSE_AT}`);

const TAU = Math.PI * 2;
const FLASHES = 48;

/**
 * PERIMETER (the brief's §5.1): rules in rules.ts; this is the play and the picture. A/D or ←/→
 * turn the emitter, or the mouse aims it; Space or a click fires (hold to keep firing).
 */
export class Perimeter implements GameCore {
  readonly id = 'perimeter' as const;
  readonly tune = 'perimeter' as const;
  readonly retryLabel = 'RETRY';
  readonly controls: [string, string][] = [
    ['A D · ← →', 'TURN THE EMITTER'],
    ['MOUSE', 'AIM'],
    ['SPACE · CLICK', 'FIRE (HOLD)'],
    ['ESC', 'PAUSE'],
    ['', ''],
    ['LARGE', 'SPLITS IN TWO · 25'],
    ['SMALL', 'BREAKS · 10'],
    ['GREEN KIT', 'SHOOT IT: REPAIRS'],
  ];
  status: 'playing' | 'lost' | 'won' = 'playing';
  readonly game = new PerimeterGame();
  private left = false;
  private right = false;
  private keyFire = false;
  private mouseFire = false;
  /** Short-lived marks where things broke or struck the ring. */
  private readonly flashes = Array.from({ length: FLASHES }, () => ({ x: 0, y: 0, life: 0, color: '#fff', big: false }));
  private segFlash = new Float32Array(SEGMENTS);
  private scoreText = '0';
  private shownScore = -1;

  get score(): number {
    return this.game.score;
  }

  start(): void {
    this.game.reset();
    this.status = 'playing';
    this.release();
    for (const f of this.flashes) f.life = 0;
    this.segFlash.fill(0);
  }

  retry(): void {
    this.start();
  }

  release(): void {
    this.left = this.right = this.keyFire = this.mouseFire = false;
  }

  step(dt: number): void {
    const game = this.game;
    game.turning = (this.right ? 1 : 0) - (this.left ? 1 : 0);
    if (game.turning !== 0) game.aimAt = null;
    game.firing = this.keyFire || this.mouseFire;
    game.step(dt);
    for (let i = 0; i < game.eventCount; i++) {
      const e = game.events[i];
      switch (e.type) {
        case 'fire':
          Chip.shoot();
          break;
        case 'split':
          Chip.split();
          this.flash(e.x, e.y, INK.amber, true);
          break;
        case 'break':
          Chip.crack();
          this.flash(e.x, e.y, '#c9d3d9', false);
          break;
        case 'hit':
          Chip.segmentHit();
          this.segFlash[e.segment] = 0.5;
          this.flash(e.x, e.y, INK.amber, true);
          break;
        case 'breach':
          Chip.segmentBreak();
          this.segFlash[e.segment] = 1.2;
          this.flash(e.x, e.y, INK.red, true);
          break;
        case 'repair':
          Chip.repair();
          if (e.segment >= 0) this.segFlash[e.segment] = 0.8;
          this.flash(e.x, e.y, INK.green, true);
          break;
        case 'wave':
          Chip.wave();
          break;
        case 'kit':
          break;
      }
    }
    game.takeEvents();
    for (const f of this.flashes) if (f.life > 0) f.life -= dt;
    for (let i = 0; i < SEGMENTS; i++) if (this.segFlash[i] > 0) this.segFlash[i] = Math.max(0, this.segFlash[i] - dt);
    if (game.status === 'lost') this.status = 'lost';
  }

  private flash(x: number, y: number, color: string, big: boolean): void {
    let f = null;
    for (const q of this.flashes) {
      if (q.life <= 0) {
        f = q;
        break;
      }
    }
    if (!f) return;
    f.x = x;
    f.y = y;
    f.life = big ? 0.35 : 0.22;
    f.color = color;
    f.big = big;
  }

  key(code: string, down: boolean): void {
    const d = dirOf(code);
    if (d === 3) this.left = down;
    else if (d === 1) this.right = down;
    else if (isConfirm(code) || code === 'KeyE') this.keyFire = down;
  }

  pointer(kind: PointerKind, x: number, y: number): void {
    this.game.aimAt = Math.atan2(y - ARENA.cy, x - ARENA.cx);
    if (kind === 'down') this.mouseFire = true;
    if (kind === 'up') this.mouseFire = false;
  }

  draw(g: CanvasRenderingContext2D, alpha: number, t: number): void {
    const game = this.game;
    const { cx, cy } = ARENA;
    clear(g, '#02060a');
    // The scope: a dark disc, its range rings and bearings.
    g.fillStyle = '#04121a';
    g.beginPath();
    g.arc(cx, cy, ARENA.scope, 0, TAU);
    g.fill();
    g.strokeStyle = '#0a2a33';
    g.lineWidth = 1;
    for (const r of [96, 120]) {
      g.beginPath();
      g.arc(cx, cy, r, 0, TAU);
      g.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      rect(g, cx + Math.cos(a) * (ARENA.scope - 4), cy + Math.sin(a) * (ARENA.scope - 4), 2, 2, '#0f5a6a');
    }

    // Debris and kits, drawn between steps.
    for (const d of game.debris) if (d.alive) this.drawDebris(g, d, alpha, t);

    // The ring, segment by segment: whole cyan, cracked amber, broken red and flickering.
    g.lineWidth = 4;
    for (let s = 0; s < SEGMENTS; s++) {
      const a0 = (s / SEGMENTS) * TAU + 0.035;
      const a1 = ((s + 1) / SEGMENTS) * TAU - 0.035;
      const hp = game.hp[s];
      const flash = this.segFlash[s] > 0 && Math.floor(t * 12) % 2 === 0;
      g.strokeStyle = flash ? INK.white : hp === SEGMENT_HP ? INK.frame : hp === 1 ? INK.amber : Math.floor(t * 4) % 2 ? INK.red : '#5a1410';
      g.beginPath();
      g.arc(cx, cy, ARENA.ring, a0, a1);
      g.stroke();
      if (hp === SEGMENT_HP) {
        // A rivet line along each plate.
        const am = (a0 + a1) / 2;
        rect(g, cx + Math.cos(am) * ARENA.ring - 1, cy + Math.sin(am) * ARENA.ring - 1, 2, 2, '#0b3a44');
      }
    }

    // Beams.
    g.strokeStyle = INK.white;
    g.lineWidth = 2;
    for (const b of game.beams) {
      if (!b.alive) continue;
      const x = b.px + (b.x - b.px) * alpha;
      const y = b.py + (b.y - b.py) * alpha;
      const len = 9 / Math.hypot(b.vx, b.vy);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x - b.vx * len, y - b.vy * len);
      g.stroke();
    }

    // The drone and its emitter.
    let da = game.aim - game.paim;
    if (da > Math.PI) da -= TAU;
    if (da < -Math.PI) da += TAU;
    const aim = game.paim + da * alpha;
    hexagon(g, cx, cy, 9, INK.frame, '#0c2b34');
    hexagon(g, cx, cy, 4, INK.frameDim, '#103c48');
    g.strokeStyle = INK.frame;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(cx + Math.cos(aim) * 7, cy + Math.sin(aim) * 7);
    g.lineTo(cx + Math.cos(aim) * 14, cy + Math.sin(aim) * 14);
    g.stroke();
    rect(g, cx + Math.cos(aim) * 15 - 1, cy + Math.sin(aim) * 15 - 1, 3, 3, INK.white);

    // Flashes.
    for (const f of this.flashes) {
      if (f.life <= 0) continue;
      const r = f.big ? (0.4 - f.life) * 30 : (0.25 - f.life) * 20;
      g.strokeStyle = f.color;
      g.lineWidth = 1;
      g.beginPath();
      g.arc(f.x, f.y, Math.max(1, r), 0, TAU);
      g.stroke();
    }

    // The scope's frame and the readouts either side.
    g.strokeStyle = INK.frameDim;
    g.lineWidth = 1;
    g.beginPath();
    g.arc(cx, cy, ARENA.scope, 0, TAU);
    g.stroke();
    if (game.score !== this.shownScore) {
      this.shownScore = game.score;
      this.scoreText = grouped(game.score);
    }
    drawText(g, 'PERIMETER', 10, 10, INK.amber, 1);
    drawText(g, 'SCORE', 10, 30, INK.dim, 1);
    drawText(g, this.scoreText, 10, 42, INK.white, 2);
    drawText(g, 'WAVE', 10, 70, INK.dim, 1);
    drawText(g, int(game.wave), 10, 82, INK.white, 2);
    const into = (game.time % WAVE_SECONDS) / WAVE_SECONDS;
    frame(g, 10, 102, 80, 6, INK.frameDim, 1, null);
    rect(g, 11, 103, Math.round(78 * into), 4, INK.frame);
    drawText(g, 'HULL RING', SCREEN_W - 10, 10, INK.amber, 1, 'right');
    for (let s = 0; s < SEGMENTS; s++) {
      const hp = game.hp[s];
      rect(g, SCREEN_W - 94 + (s % 6) * 14, 28 + Math.floor(s / 6) * 14, 10, 10, hp === SEGMENT_HP ? INK.frame : hp === 1 ? INK.amber : INK.red);
    }
    const broken = game.broken();
    drawText(g, breachLine(broken), SCREEN_W - 10, 64, broken >= LOSE_AT - 1 ? INK.red : INK.text, 1, 'right');
    if (game.time < 3) drawText(g, 'HOLD THE RING', cx, cy + 34, INK.text, 1, 'center');
  }

  private drawDebris(g: CanvasRenderingContext2D, d: Debris, alpha: number, t: number): void {
    const x = d.px + (d.x - d.px) * alpha;
    const y = d.py + (d.y - d.py) * alpha;
    // Outside the scope it is not drawn: it has not been seen yet.
    if (Math.hypot(x - ARENA.cx, y - ARENA.cy) > ARENA.scope - 2) return;
    if (d.kind === 'kit') {
      const pulse = Math.floor(t * 6) % 2 === 0;
      hexagon(g, x, y, d.r + (pulse ? 1 : 0), INK.green, '#0b2a14');
      rect(g, x - 1, y - 4, 3, 9, INK.green);
      rect(g, x - 4, y - 1, 9, 3, INK.green);
      return;
    }
    g.save();
    g.translate(x, y);
    g.rotate(d.rot);
    if (d.scrap) {
      // A torn scrap of hull: a plate with a bent corner and two rivets.
      g.fillStyle = '#6b7780';
      g.beginPath();
      g.moveTo(-d.r, -d.r * 0.6);
      g.lineTo(d.r * 0.7, -d.r * 0.7);
      g.lineTo(d.r, d.r * 0.2);
      g.lineTo(d.r * 0.3, d.r * 0.7);
      g.lineTo(-d.r * 0.9, d.r * 0.5);
      g.closePath();
      g.fill();
      g.fillStyle = '#c9d3d9';
      g.fillRect(-d.r * 0.5, -d.r * 0.3, 1, 1);
      g.fillRect(d.r * 0.4, -d.r * 0.2, 1, 1);
    } else {
      g.fillStyle = d.kind === 'large' ? '#5d5248' : '#6f6458';
      g.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU;
        const rr = d.r * (0.72 + 0.28 * Math.abs(Math.sin(i * 2.7 + d.spin)));
        if (i === 0) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      g.closePath();
      g.fill();
      g.fillStyle = '#3d352e';
      g.fillRect(-1, -1, 2, 2);
    }
    g.restore();
  }

  resultTitle(): string {
    return 'RING BREACHED';
  }

  resultLines(): string[] {
    const m = Math.floor(this.game.time / 60);
    const s = Math.floor(this.game.time % 60);
    return [`HELD ${m}:${String(s).padStart(2, '0')} · WAVE ${this.game.wave}`];
  }
}
