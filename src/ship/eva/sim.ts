/**
 * The crossing, the rules (the story bible, level 5): somebody in a suit going along a tether between two
 * ships, who can swing a few metres off it to any side, and pieces of wreckage coming the other way. There
 * is nothing to lose but some of the suit's plating: a knock costs, and the last of it never goes.
 *
 * The frame is the player's own: `r` to the right of the tether and `u` above it, in metres, and how far
 * ahead a piece still is. Each is dealt by where and when it will come level, aimed near where the player is
 * as it is dealt, so that standing still is never the answer; one at a time, with room to be out of its way.
 *
 * No imports, so tools/test-crossing.mjs loads it straight into Node; the numbers are EVA in content/tuning.ts.
 */
export interface CrossingRules {
  LENGTH: number;
  OUT: number;
  BACK: number;
  REACH: number;
  STEER: number;
  RESPONSE: number;
  EVERY: readonly [number, number];
  EVERY_BACK: readonly [number, number];
  SIZE: readonly [number, number];
  DRIFT: number;
  SAFE: number;
  KNOCK: number;
  CALL: number;
}

export type Way = 'out' | 'back';
export type Side = 'left' | 'right' | 'above' | 'below';
const SIDES: readonly (readonly [Side, number, number])[] = [['left', -1, 0], ['right', 1, 0], ['above', 0, 1], ['below', 0, -1]];

export interface Piece {
  alive: boolean;
  r: number;
  u: number;
  vr: number;
  vu: number;
  /** Metres ahead of the player, and how fast that shrinks. */
  ahead: number;
  closing: number;
  radius: number;
  side: Side;
  seed: number;
  called: boolean;
  /** It has come level, and missed or not. */
  passed: boolean;
}

export interface Steer {
  /** Keys: -1 to 1. */
  r: number;
  u: number;
  /** The mouse: how far to move where they are going, in metres. */
  dr: number;
  du: number;
}

export type CrossingEvent = { kind: 'call' | 'hit' | 'near'; piece: Piece };

/** How near a piece's surface comes to the middle of the suit before it is a knock. */
const BODY = 0.5;
/** How long before it is level a piece is dealt, over the call. */
const EARLY = 1.3;

export class CrossingSim {
  readonly rules: CrossingRules;
  readonly way: Way;
  private readonly rand: () => number;
  /** Metres along the tether, of LENGTH. */
  along = 0;
  speed = 0;
  /** Where they are, where they are going, and how fast. */
  r = 0;
  u = 0;
  toR = 0;
  toU = 0;
  vr = 0;
  vu = 0;
  /** What is left of the suit, 1 to a little. */
  suit = 1;
  hits = 0;
  readonly pieces: Piece[] = [];
  private safe = 0;
  private due = 3.2;
  private time = 0;
  private side = 0;

  constructor(rules: CrossingRules, way: Way, rand: () => number) {
    this.rules = rules;
    this.way = way;
    this.rand = rand;
    for (let i = 0; i < 10; i++) this.pieces.push({ alive: false, r: 0, u: 0, vr: 0, vu: 0, ahead: 0, closing: 0, radius: 1, side: 'left', seed: 0, called: false, passed: false });
  }

  get progress(): number {
    return Math.min(1, this.along / this.rules.LENGTH);
  }

  get done(): boolean {
    return this.along >= this.rules.LENGTH;
  }

  private deal(): void {
    const piece = this.pieces.find((p) => !p.alive);
    if (!piece) return;
    const { rules, rand } = this;
    // Never twice from the same side.
    this.side = (this.side + 1 + Math.floor(rand() * 3)) % 4;
    const [side, sr, su] = SIDES[this.side];
    const lead = rules.CALL + EARLY;
    const radius = rules.SIZE[0] + (rules.SIZE[1] - rules.SIZE[0]) * rand();
    const across = rules.DRIFT * (1.4 + rand());
    const atR = this.r + (rand() * 2 - 1) * 0.6;
    const atU = this.u + (rand() * 2 - 1) * 0.6;
    Object.assign(piece, { alive: true, called: false, passed: false, side, radius, seed: rand(), closing: 15 + 7 * rand() });
    piece.ahead = piece.closing * lead;
    piece.vr = -sr * across + (rand() * 2 - 1) * 0.25;
    piece.vu = -su * across + (rand() * 2 - 1) * 0.25;
    piece.r = atR - piece.vr * lead;
    piece.u = atU - piece.vu * lead;
  }

  /** One frame. What happened in it is in the returned list, which is new only when something did. */
  step(dt: number, steer: Steer): readonly CrossingEvent[] {
    const { rules } = this;
    let events: CrossingEvent[] | null = null;
    this.time += dt;
    const total = this.way === 'out' ? rules.OUT : rules.BACK;
    // Off gently, and in gently.
    const cruise = rules.LENGTH / (total - 2.4);
    const ease = Math.min(1, 0.12 + this.time / 2.6) * Math.min(1, 0.3 + (rules.LENGTH - this.along) / 26);
    this.speed += (cruise * ease - this.speed) * Math.min(1, dt * 3);
    this.along += this.speed * dt;

    // Swinging on the tether: toward where they want to be, never past its reach.
    this.toR += steer.r * rules.STEER * dt + steer.dr;
    this.toU += steer.u * rules.STEER * dt + steer.du;
    const far = Math.hypot(this.toR, this.toU);
    if (far > rules.REACH) {
      this.toR *= rules.REACH / far;
      this.toU *= rules.REACH / far;
    }
    const k = 1 - Math.exp(-dt / rules.RESPONSE);
    const [r, u] = [this.r, this.u];
    this.r += (this.toR - this.r) * k;
    this.u += (this.toU - this.u) * k;
    if (dt > 0) {
      this.vr = (this.r - r) / dt;
      this.vu = (this.u - u) / dt;
    }

    this.safe = Math.max(0, this.safe - dt);
    this.due -= dt;
    // Nothing new in the last few seconds: the hatch is close.
    const left = (rules.LENGTH - this.along) / Math.max(1, this.speed);
    if (this.due <= 0 && left > rules.CALL + EARLY + 0.6) {
      this.deal();
      const [from, to] = this.way === 'out' ? rules.EVERY : rules.EVERY_BACK;
      this.due = (from + (to - from) * this.progress) * (0.85 + this.rand() * 0.3);
    }
    for (const p of this.pieces) {
      if (!p.alive) continue;
      p.ahead -= p.closing * dt;
      p.r += p.vr * dt;
      p.u += p.vu * dt;
      if (!p.called && p.ahead <= p.closing * rules.CALL) {
        p.called = true;
        (events ??= []).push({ kind: 'call', piece: p });
      }
      if (!p.passed && p.ahead <= 0) {
        p.passed = true;
        const miss = Math.hypot(p.r - this.r, p.u - this.u) - p.radius;
        if (miss < BODY && this.safe <= 0) {
          this.hits++;
          this.safe = rules.SAFE;
          this.suit = Math.max(rules.KNOCK * 0.5, this.suit - rules.KNOCK);
          // Thrown away from it.
          const d = Math.hypot(this.r - p.r, this.u - p.u) || 1;
          this.toR = this.r + ((this.r - p.r) / d) * 1.3;
          this.toU = this.u + ((this.u - p.u) / d) * 1.3;
          (events ??= []).push({ kind: 'hit', piece: p });
        } else if (miss < BODY + 0.9) (events ??= []).push({ kind: 'near', piece: p });
      }
      if (p.ahead < -30) p.alive = false;
    }
    return events ?? NOTHING;
  }
}
const NOTHING: readonly CrossingEvent[] = [];
