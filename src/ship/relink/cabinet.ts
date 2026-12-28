import { LEAST, looseCables, paintCabinet, paintLamps, paintLever, paintLoose, paintNeedle, paintSpark, paintSpeck, planCabinet } from './cabinetArt';
import type { Box, Loose, Plan } from './cabinetArt';
import { paintDoorFront, paintDoorInside } from './doorArt';
import { BOARD } from './board';
import { RELINK_CABINET as C } from '../../content/tuning';
import { mulberry32 } from '../../core/rng';
import { ShipSounds } from '../../audio/shipSounds';
import { motion } from '../../motion';

/**
 * The electrical cabinet Relink's board hangs in, pried open (DECISIONS D-67). Its door swings away to the left as the
 * panel opens; round the board are the cables somebody has torn out, one of them still sparking now and then, and what
 * says how the work is going: the needle of BUS LOAD, a step up for each circuit joined and in the green with all of them,
 * a row of lamps going from red to green, and three breakers that go over one after another at the end.
 *
 * All of it is dressing. It stands beside the board and never over it, takes no part in the puzzle, and answers no click.
 * It is drawn once for a window's size on a canvas behind the board; only the two narrow canvases at its sides, with the
 * parts that move, are drawn again, a few dozen times a second. Under reduced motion the door is open from the start,
 * nothing sways or sparks, and those two are drawn when a circuit is joined and at no other time.
 */

/** The backdrop needs no more pixels than this to each of the page's: it is large, dark and soft. */
const BACK_RATIO = 1.5;
/** The outside of the door is only seen in motion. */
const FRONT_RATIO = 0.6;
/** How long the newest lamp is brighter than the rest. */
const FRESH = 0.7;

interface Speck {
  side: 0 | 1;
  x: number;
  y: number;
  r: number;
  fall: number;
  phase: number;
}

const element = <K extends keyof HTMLElementTagNameMap>(tag: K, name: string, parent?: HTMLElement): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  el.className = name;
  parent?.appendChild(el);
  return el;
};

export class Cabinet {
  /** What goes behind the board, and what goes over it: the cabinet, and its door. */
  readonly behind = element('div', 'relink-cabinet');
  readonly before = element('div', 'relink-doorway');
  plan: Plan | null = null;
  /** Where the needle is, and how fast it is going, on a dial from 0 to 1. */
  load = 0;
  private speed = 0;
  private joinedCount = 0;
  private freshAt = -1e3;
  private solvedAt = -1;
  /** How many of the breakers have gone over. */
  up = 0;

  private readonly back = element('canvas', 'relink-back', this.behind);
  /** The cabinet's own place in the window: a click on it is not a click outside the panel. */
  private readonly body = element('div', 'relink-body', this.behind);
  private readonly live = [element('canvas', 'relink-side', this.behind), element('canvas', 'relink-side', this.behind)] as const;
  /** What the door keeps out while it is shut. */
  private readonly shade = element('div', 'relink-shade', this.before);
  readonly door = element('div', 'relink-door', this.before);
  private readonly front = element('canvas', 'relink-door-front', this.door);
  private readonly inside = element('canvas', '', element('div', 'relink-door-inside', this.door));

  private ratio = 1;
  private placed = '';
  private loose: Loose[] = [];
  private readonly specks: Speck[];
  private openedAt = -1e3;
  private lastPaint = -1e3;
  private dirty = true;
  private readonly rand = mulberry32(0xb05);
  private nextSpark = Infinity;
  private sparkAt = -1e3;
  private sparkSeed = 1;
  /** How many times it has sparked, for the tests. */
  sparks = 0;

  constructor() {
    for (const el of [this.behind, this.before]) el.setAttribute('aria-hidden', 'true');
    const { rand } = this;
    this.specks = Array.from({ length: C.DUST * 2 }, (_, i) => ({ side: (i % 2) as 0 | 1, x: rand(), y: rand(), r: 0.5 + 1.3 * rand() ** 2, fall: (rand() - 0.35) * 0.02, phase: rand() * 20 }));
    this.stand(false);
  }

  // ------------------------------------------------------------------ its place

  /**
   * Lays it out round the board as the window has it, and paints what holds still, unless that is as it was: it is kept from
   * one opening of the panel to the next. `clear`: how far down the line over the board reaches.
   */
  layout(w: number, h: number, board: Box, clear: number, cell: number, ratio: number): void {
    const place = JSON.stringify([w, h, board, clear, cell, ratio, motion.reduced]);
    if (place === this.placed) return;
    this.placed = place;
    const p = (this.plan = planCabinet(w, h, board, clear, cell));
    this.ratio = ratio;
    const { hole, rim, door } = p;
    const at = (el: HTMLElement, box: Box) => Object.assign(el.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
    const paint = (canvas: HTMLCanvasElement, box: Box, k: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
      at(canvas, box);
      canvas.width = Math.max(1, Math.round(box.w * k));
      canvas.height = Math.max(1, Math.round(box.h * k));
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      draw(ctx);
    };
    paint(this.back, { x: 0, y: 0, w, h }, Math.min(ratio, BACK_RATIO), (ctx) => paintCabinet(ctx, p));
    // The door lies over everything at its own side of the cabinet.
    at(this.body, { x: 0, y: 0, w: hole.x + hole.w + rim, h });
    p.sides.forEach((box, i) => paint(this.live[i], box, ratio, () => {}));
    this.before.style.perspective = `${Math.round(C.DOOR.EYE * w)}px`;
    at(this.shade, hole);
    at(this.door, door);
    if (!motion.reduced) paint(this.front, { x: 0, y: 0, w: door.w, h: door.h }, FRONT_RATIO, (ctx) => paintDoorFront(ctx, door.w, door.h, p.u));
    // Of its inside, what the window shows: the rest of it is steel, and past the window's edge.
    paint(this.inside, { x: door.w - door.seen, y: 0, w: door.seen, h: door.h }, ratio, (ctx) => paintDoorInside(ctx, door.seen, door.h, p.u));
    this.loose = looseCables(p);
    this.dirty = true;
  }

  /** Gives back what its pictures take up. It is painted again if it is laid out again. */
  release(): void {
    this.placed = '';
    this.plan = null;
    for (const canvas of [this.back, ...this.live, this.front, this.inside]) canvas.width = canvas.height = 0;
  }

  /** The door open, or shut, with no swing. */
  stand(open: boolean): void {
    this.door.style.transform = open ? `rotateY(${-C.DOOR.OPEN}deg)` : 'none';
    this.shade.style.opacity = open ? '0' : '1';
  }

  /** Swings the door open. */
  open(now: number): void {
    this.stand(true);
    this.openedAt = now;
    this.nextSpark = now + C.SPARK.EVERY[0] * 0.5;
    ShipSounds.cabinetDoor();
    if (motion.reduced) return;
    const turn = (deg: number) => `rotateY(${-deg}deg)`;
    motion.ui.animate(this.door, [{ transform: turn(0), easing: 'cubic-bezier(0.5, 0.05, 0.6, 0.95)' }, { transform: turn(C.DOOR.OPEN + 4), offset: 0.84, easing: 'ease-in-out' }, { transform: turn(C.DOOR.OPEN) }], { dur: C.DOOR.SECONDS, ease: 'linear' });
    motion.ui.animate(this.shade, [{ opacity: 1 }, { opacity: 0 }], { dur: C.DOOR.SECONDS, ease: 'linear' });
  }

  // ------------------------------------------------------------------ how the work is going

  /** So many circuits are joined. */
  joined(count: number, now: number): void {
    if (count === this.joinedCount) return;
    if (count > this.joinedCount) this.freshAt = now;
    this.joinedCount = count;
    this.dirty = true;
  }

  /** All of them are: the breakers go over, one after another. */
  solved(now: number): void {
    this.solvedAt = now;
    this.nextSpark = Infinity;
    this.dirty = true;
  }

  /** How far over a breaker is, 0 tripped to 1 made. */
  lever(i: number, now: number): number {
    if (this.solvedAt < 0) return 0;
    const k = (now - this.solvedAt - C.BREAKERS.FIRST - i * C.BREAKERS.EVERY) / C.BREAKERS.SECONDS;
    if (k <= 0 || k >= 1) return k <= 0 ? 0 : 1;
    return motion.reduced ? 0 : k * k * (3 - 2 * k);
  }

  // ------------------------------------------------------------------ every frame

  frame(now: number, dt: number): void {
    if (!this.plan) return;
    this.settle(dt);
    if (this.solvedAt >= 0) {
      const up = Math.max(0, Math.min(C.BREAKERS.COUNT, Math.floor((now - this.solvedAt - C.BREAKERS.FIRST - C.BREAKERS.SECONDS) / C.BREAKERS.EVERY) + 1));
      for (; this.up < up; this.up++) ShipSounds.breakerUp(this.up);
      if (now - this.solvedAt < C.BREAKERS.FIRST + C.BREAKERS.COUNT * C.BREAKERS.EVERY + 0.2) this.dirty = true;
    }
    if (motion.reduced) {
      if (this.dirty) this.paint(now);
      return;
    }
    if (now >= this.nextSpark) {
      const [least, most] = C.SPARK.EVERY;
      this.nextSpark = now + least + (most - least) * this.rand();
      // Weak as it is, it is a flash: it is asked for like any other.
      if (this.loose.some((c) => c.sparks) && motion.requestFlash()) {
        this.sparkAt = now;
        this.sparkSeed++;
        this.sparks++;
        ShipSounds.looseSpark();
      }
    }
    if (now - this.lastPaint >= 1 / C.FRAMES - 0.004) this.paint(now);
  }

  /** The needle, on its spring. */
  private settle(dt: number): void {
    const to = (this.joinedCount / BOARD.wires.length) * C.LOAD.FULL;
    if (this.load === to && this.speed === 0) return;
    this.dirty = true;
    if (motion.reduced) {
      this.load = to;
      this.speed = 0;
      return;
    }
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
      const step = Math.min(left, 1 / 120);
      this.speed += ((to - this.load) * C.LOAD.STIFF - this.speed * C.LOAD.DAMP) * step;
      // It has a stop at each end.
      this.load = Math.min(1, Math.max(0, this.load + this.speed * step));
    }
    if (Math.abs(to - this.load) < 0.0008 && Math.abs(this.speed) < 0.004) {
      this.load = to;
      this.speed = 0;
    }
  }

  /** What moves, at both sides. */
  paint(now: number): void {
    const { plan: p } = this;
    if (!p) return;
    this.lastPaint = now;
    this.dirty = false;
    const still = motion.reduced;
    p.sides.forEach((box, side) => {
      const ctx = this.live[side].getContext('2d');
      if (!ctx || p.u < LEAST) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.live[side].width, this.live[side].height);
      ctx.setTransform(this.ratio, 0, 0, this.ratio, -box.x * this.ratio, -box.y * this.ratio);
      if (side === 1) {
        paintNeedle(ctx, p, this.load);
        p.breakers.forEach((b, i) => paintLever(ctx, b, this.lever(i, now)));
        paintLamps(ctx, p, this.joinedCount, still ? 0 : Math.max(0, 1 - (now - this.freshAt) / FRESH));
      }
      for (const c of this.loose) {
        if (c.side !== side) continue;
        const end = paintLoose(ctx, c, p.u, still ? 0 : this.swing(c, now));
        const k = (now - this.sparkAt) / C.SPARK.SECONDS;
        if (c.sparks && !still && k >= 0 && k < 1) paintSpark(ctx, end.x, end.y, p.u, k, this.sparkSeed);
      }
      for (const s of this.specks) {
        if (s.side !== side) continue;
        const t = still ? 0 : now;
        const y = (((s.y + t * s.fall) % 1) + 1) % 1;
        const x = s.x + 0.03 * Math.sin(t * 0.21 + s.phase);
        // Seen where there is light to see it by, and gone before it comes round again.
        const much = 0.55 * Math.sin(Math.PI * y) ** 0.7 * (1.1 - 0.7 * y) * (0.6 + 0.4 * Math.sin(t * 0.6 + s.phase));
        if (much > 0.01) paintSpeck(ctx, box.x + p.u * 0.1 + x * (box.w - p.u * 0.2), box.y + y * box.h, s.r * Math.max(0.8, p.u / 80), much, side === 0 && y > 0.5);
      }
    });
  }

  /** How far a cable hangs from straight down, in radians: a slow swing of its own, and what the door stirred up. */
  private swing(c: Loose, now: number): number {
    const S = C.SWAY;
    const w = (2 * Math.PI) / S.SECONDS;
    const since = now - this.openedAt;
    const own = S.DEGREES * (Math.sin(now * w + c.phase) + 0.45 * Math.sin(now * w * 2.3 + c.phase * 2));
    const door = since < 0 || since > S.DOOR_DIES * 6 ? 0 : S.DOOR * Math.exp(-since / S.DOOR_DIES) * Math.sin(since * 5.2) * (c.side === 0 ? -1 : -0.5);
    return ((own + door) * Math.PI) / 180;
  }
}
