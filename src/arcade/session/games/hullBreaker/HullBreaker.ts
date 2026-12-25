import { SCREEN_W, SCREEN_H, INK } from '../../../screenSpec';
import { drawText } from '../../../pixelFont';
import { clear, rect } from '../../../draw';
import { Chip } from '../../chip';
import { dirOf, isConfirm } from '../../ui';
import type { PointerKind } from '../../ui';
import type { GameCore } from '../../GameShell';
import { FIELD, GRID, HullGame, Plate, SLED, PROBE } from './rules';
import { HULL_STAGES } from './stages';
import { grouped, memo } from '../../../text';

const TRAIL = 6;
const TRAIL_INK = Array.from({ length: TRAIL }, (_, k) => `rgba(47,230,255,${((k / TRAIL) * 0.35).toFixed(3)})`);
const stageLine = memo((i: number) => `${i + 1}/5 ${HULL_STAGES[i].name}`);
const nextLine = memo((i: number) => `NEXT · ${HULL_STAGES[i].name}`);
const SPARKS = 96;
/** Seconds the "section clear" card holds before the next section. */
const CLEAR_HOLD = 1.8;

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  delay: number;
  color: string;
}

/** A repeatable 0-1 number for a plate, so its rust is always in the same place. */
const hash = (n: number) => {
  const x = Math.sin(n * 91.7 + 13.3) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * HULL BREAKER (the brief's §5.2): rules in rules.ts, the five sections in stages.ts; this is the
 * play and the picture. The mouse or A/D (←/→) move the sled; Space or a click launches the probe.
 */
export class HullBreaker implements GameCore {
  readonly id = 'hullBreaker' as const;
  readonly tune = 'hull' as const;
  readonly retryLabel = 'RETRY';
  readonly controls: [string, string][] = [
    ['MOUSE', 'MOVE THE SLED'],
    ['A D · ← →', 'MOVE THE SLED'],
    ['SPACE · CLICK', 'LAUNCH THE PROBE'],
    ['ESC', 'PAUSE'],
    ['', ''],
    ['CORRODED', '1 HIT · 10'],
    ['ARMOURED', '2 HITS · 30'],
    ['CONDUIT', 'BREAKS ITS NEIGHBOURS · 50'],
  ];
  status: 'playing' | 'lost' | 'won' = 'playing';
  readonly game = new HullGame(HULL_STAGES);
  /** Each section's outline as it was loaded: the clean hull drawn where plates came away. */
  private readonly shape = new Uint8Array(GRID.cols * 14);
  private left = false;
  private right = false;
  private mouseX: number | null = null;
  private clearFor = 0;
  private readonly trail = Array.from({ length: TRAIL }, () => ({ x: 0, y: 0 }));
  private trailAt = 0;
  private readonly sparks: Spark[] = Array.from({ length: SPARKS }, () => ({ x: 0, y: 0, vx: 0, vy: 0, life: 0, delay: 0, color: '#fff' }));
  private scoreText = '0';
  private shownScore = -1;

  get score(): number {
    return this.game.score;
  }

  start(): void {
    this.game.begin(0);
    this.release();
    this.afterLoad();
    this.status = 'playing';
    for (const s of this.sparks) s.life = 0;
  }

  retry(): void {
    this.start();
  }

  release(): void {
    this.left = this.right = false;
    this.mouseX = null;
  }

  private afterLoad(): void {
    this.shape.set(this.game.plates);
    this.clearFor = 0;
    for (const t of this.trail) {
      t.x = this.game.ball.x;
      t.y = this.game.ball.y;
    }
  }

  step(dt: number): void {
    const g = this.game;
    if (g.status === 'stageClear') {
      this.clearFor += dt;
      if (this.clearFor > CLEAR_HOLD) {
        g.next();
        this.afterLoad();
      }
    } else {
      g.steer(dt, (this.right ? 1 : 0) - (this.left ? 1 : 0), this.left || this.right ? null : this.mouseX);
      if (this.left || this.right) this.mouseX = null;
      g.step(dt);
    }
    for (let i = 0; i < g.eventCount; i++) {
      const e = g.events[i];
      switch (e.type) {
        case 'bounce':
        case 'sled':
          Chip.bounce();
          break;
        case 'bolted':
          Chip.plate('bolted');
          this.burst(e.x, e.y, 3, '#c9d3d9', 0);
          break;
        case 'crack':
          Chip.plate('crack');
          this.burst(e.x, e.y, 4, '#7a8a94', 0);
          break;
        case 'break':
          Chip.plate(e.kind === Plate.Conduit ? 'conduit' : e.kind === Plate.Armoured ? 'armoured' : 'corroded');
          this.burst(e.x, e.y, 7, e.kind === Plate.Corroded ? '#a0612d' : '#8a96a0', 0);
          break;
        case 'chain':
          this.burst(e.x, e.y, 8, INK.frame, e.delay);
          break;
        case 'lost':
          Chip.lose();
          break;
        case 'clear':
          break;
      }
    }
    g.takeEvents();
    if (g.status === 'lost') this.status = 'lost';
    if (g.status === 'won') this.status = 'won';
    for (const s of this.sparks) {
      if (s.life <= 0) continue;
      if (s.delay > 0) {
        s.delay -= dt;
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 220 * dt;
      s.life -= dt;
    }
    const b = g.ball;
    this.trailAt = (this.trailAt + 1) % TRAIL;
    this.trail[this.trailAt].x = b.x;
    this.trail[this.trailAt].y = b.y;
  }

  private burst(x: number, y: number, n: number, color: string, delay: number): void {
    let made = 0;
    for (const s of this.sparks) {
      if (s.life > 0) continue;
      const a = Math.random() * Math.PI * 2;
      const v = 40 + Math.random() * 90;
      s.x = x;
      s.y = y;
      s.vx = Math.cos(a) * v;
      s.vy = Math.sin(a) * v - 40;
      s.life = 0.35 + Math.random() * 0.3;
      s.delay = delay;
      s.color = color;
      if (++made >= n) break;
    }
  }

  key(code: string, down: boolean): void {
    const d = dirOf(code);
    if (d === 3) this.left = down;
    else if (d === 1) this.right = down;
    else if (down && (isConfirm(code) || code === 'KeyE')) this.game.launch();
  }

  pointer(kind: PointerKind, x: number): void {
    if (kind === 'move' || kind === 'down') this.mouseX = x;
    if (kind === 'down') this.game.launch();
  }

  draw(g: CanvasRenderingContext2D, alpha: number, t: number): void {
    const game = this.game;
    clear(g, '#05090c');
    // The field's walls.
    rect(g, FIELD.x0 - 6, FIELD.y0, 6, SCREEN_H - FIELD.y0, '#1d2429');
    rect(g, FIELD.x1, FIELD.y0, 6, SCREEN_H - FIELD.y0, '#1d2429');
    rect(g, FIELD.x0 - 6, FIELD.y0 - 2, FIELD.x1 - FIELD.x0 + 12, 2, '#2a3238');
    rect(g, FIELD.x0 - 1, FIELD.y0, 1, SCREEN_H - FIELD.y0, INK.frameDim);
    rect(g, FIELD.x1, FIELD.y0, 1, SCREEN_H - FIELD.y0, INK.frameDim);

    // The clean hull under the plates, then the plates.
    for (let i = 0; i < game.rows * GRID.cols; i++) {
      if (!this.shape[i]) continue;
      const x = FIELD.x0 + (i % GRID.cols) * GRID.w;
      const y = GRID.top + Math.floor(i / GRID.cols) * GRID.h;
      rect(g, x, y, GRID.w, GRID.h, '#0f2a32');
      rect(g, x, y, GRID.w, 1, '#16404b');
      rect(g, x, y, 1, GRID.h, '#16404b');
      const kind = game.plates[i];
      if (!kind) continue;
      this.plate(g, x, y, i, kind as Plate, game.hits[i] > 0, t);
    }

    // Sparks.
    for (const s of this.sparks) {
      if (s.life <= 0 || s.delay > 0) continue;
      rect(g, s.x, s.y, s.life > 0.2 ? 2 : 1, s.life > 0.2 ? 2 : 1, s.color);
    }

    // The sled: a scanner bar with its light running along it.
    const sx = Math.round(game.sled.px + (game.sled.x - game.sled.px) * alpha - SLED.w / 2);
    rect(g, sx, SLED.y, SLED.w, SLED.h, '#14505c');
    rect(g, sx, SLED.y, SLED.w, 1, INK.frame);
    rect(g, sx + 2, SLED.y + SLED.h, SLED.w - 4, 2, '#0a2a32');
    const scan = Math.floor(((t * 1.4) % 1) * (SLED.w - 6));
    rect(g, sx + 3 + scan, SLED.y + 2, 3, 2, INK.white);

    // The probe and its trail.
    const b = game.ball;
    for (let k = 1; k < TRAIL; k++) {
      const p = this.trail[(this.trailAt + k) % TRAIL];
      if (b.stuck) break;
      g.fillStyle = TRAIL_INK[k];
      g.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 2, 2);
    }
    const bx = Math.round(b.px + (b.x - b.px) * alpha);
    const by = Math.round(b.py + (b.y - b.py) * alpha);
    g.fillStyle = 'rgba(47,230,255,0.35)';
    g.fillRect(bx - PROBE.r - 1, by - PROBE.r - 1, PROBE.r * 2 + 3, PROBE.r * 2 + 3);
    rect(g, bx - PROBE.r + 1, by - PROBE.r, PROBE.r * 2 - 1, PROBE.r * 2 + 1, INK.white);
    rect(g, bx - PROBE.r, by - PROBE.r + 1, PROBE.r * 2 + 1, PROBE.r * 2 - 1, INK.white);

    // The strip along the top: score, section, probes left.
    rect(g, 0, 0, SCREEN_W, FIELD.y0 - 4, '#03080c');
    if (game.score !== this.shownScore) {
      this.shownScore = game.score;
      this.scoreText = grouped(game.score);
    }
    drawText(g, 'HULL BREAKER', 8, 8, INK.amber, 1);
    drawText(g, stageLine(game.stage), SCREEN_W / 2, 8, INK.dim, 1, 'center');
    drawText(g, this.scoreText, SCREEN_W - 8, 4, INK.white, 2, 'right');
    for (let i = 0; i < game.probes; i++) rect(g, 92 + i * 9, 8, 5, 5, INK.frame);

    if (b.stuck && game.status === 'playing' && Math.floor(t * 2) % 2 === 0) drawText(g, 'SPACE OR CLICK TO LAUNCH', SCREEN_W / 2, 236, INK.frame, 1, 'center');
    if (game.status === 'stageClear') {
      rect(g, 120, 120, 240, 50, '#03080cdd');
      drawText(g, 'SECTION CLEAN', SCREEN_W / 2, 128, INK.green, 2, 'center');
      drawText(g, nextLine(game.stage + 1), SCREEN_W / 2, 152, INK.text, 1, 'center');
    }
  }

  private plate(g: CanvasRenderingContext2D, x: number, y: number, i: number, kind: Plate, cracked: boolean, t: number): void {
    const w = GRID.w - 1;
    const h = GRID.h - 1;
    const r1 = hash(i);
    const r2 = hash(i + 101);
    switch (kind) {
      case Plate.Corroded:
        rect(g, x, y, w, h, '#66727b');
        rect(g, x + 2 + Math.floor(r1 * 10), y + 2 + Math.floor(r2 * 4), 6 + Math.floor(r2 * 6), 3 + Math.floor(r1 * 3), '#a0612d');
        rect(g, x + 4 + Math.floor(r2 * 12), y + 5, 3, 2, '#8a4a22');
        if (r1 > 0.5) rect(g, x + 1, y + h - 3, 4, 2, '#7c4520');
        break;
      case Plate.Armoured:
        rect(g, x, y, w, h, '#7d8c96');
        rect(g, x + 2, y + 2, w - 4, h - 4, '#5c6a73');
        if (cracked) {
          rect(g, x + 6, y + 2, 1, 3, '#1a1f22');
          rect(g, x + 7, y + 5, 3, 1, '#1a1f22');
          rect(g, x + 10, y + 6, 1, 3, '#1a1f22');
          rect(g, x + 14, y + 3, 4, 1, '#1a1f22');
        }
        break;
      case Plate.Conduit: {
        rect(g, x, y, w, h, '#4e5a62');
        const pulse = 0.5 + 0.5 * Math.sin(t * 6 + i);
        rect(g, x + 1, y + 4, w - 2, 3, pulse > 0.5 ? INK.frame : '#1c8ea0');
        rect(g, x + w / 2 - 1, y + 1, 2, h - 2, '#2a3238');
        break;
      }
      case Plate.Bolted:
        rect(g, x, y, w, h, '#2f373d');
        rect(g, x, y, w, 1, '#4a555d');
        rect(g, x + 3, y + 4, 3, 3, '#8a96a0');
        rect(g, x + w - 6, y + 4, 3, 3, '#8a96a0');
        return;
      default:
        return;
    }
    // Rivets at the corners.
    rect(g, x + 1, y + 1, 1, 1, '#c9d3d9');
    rect(g, x + w - 2, y + 1, 1, 1, '#c9d3d9');
    rect(g, x + 1, y + h - 2, 1, 1, '#c9d3d9');
    rect(g, x + w - 2, y + h - 2, 1, 1, '#c9d3d9');
  }

  resultTitle(): string {
    return this.status === 'won' ? 'HULL CLEAN' : 'PROBES LOST';
  }

  resultLines(): string[] {
    return this.status === 'won' ? ['ALL FIVE SECTIONS CLEAN'] : [`SECTION ${this.game.stage + 1} OF 5 · ${HULL_STAGES[this.game.stage].name}`];
  }
}
