import * as THREE from 'three';
import { SHIP_PULL as P } from '../../../content/tuning';
import { mulberry32 } from '../../../core/rng';
import { makeNoise } from '../asteroids';
import { TIMELINE as T, range, shipEffort, smooth } from './timeline';

/**
 * The ship losing its fight with New game's black hole. It is worked out once, as the fight begins, from where
 * the ship is then, and read back by the event's clock: the same struggle every time, whatever the frame rate,
 * and at any pace (Singularity.hurry).
 *
 *  - It tries to get away. Everything it has is lit; it holds its heading for a moment, then leans over and
 *    begins to come round, already slipping backwards.
 *  - It loses control. The turn it was making never ends: it goes over into a tumble about all three of its axes
 *    at once, whose lean a smooth seeded noise keeps turning, quicker and shakier the nearer it comes. Its
 *    engines cough and die, and its attitude thrusters fire here and there and catch nothing.
 *  - It is pulled in. The pull is an inverse square (a real fall, integrated, with the strength that has it
 *    arrive on the beat), so it gains speed all the way. The near end is pulled harder than the far one: it is
 *    swung end on, still rolling, drawn out along the line to the hole, and its own well (gravityWell.ts) takes
 *    it, near end first.
 *
 * Nothing here is a turn to a set heading or about a set axis.
 */

export interface PullPose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
}

/** One failed push of an attitude thruster, in the world: when it fires, where, which way, and how the ship was moving under it. */
export interface Puff {
  at: number;
  seconds: number;
  strength: number;
  from: THREE.Vector3;
  jet: THREE.Vector3;
  carried: THREE.Vector3;
}

/** What the pull does to its shape. */
export interface PullShape {
  /** For its well (GravityWell.uniforms.uWell): the ball it has swallowed (to the power 1.5), the winding, the flattening. */
  swallowed: number;
  wind: number;
  flat: number;
  /** The whole of it drawn out by `long` along `toward`, the way to the hole, and squeezed to `thin` across that. */
  toward: THREE.Vector3;
  long: number;
  thin: number;
}

export interface ShipPull {
  /** Puts the ship where it is `t` seconds into the event, writes where its middle is seen, and says what the pull does to its shape there. */
  at(t: number, ship: PullPose, seen: THREE.Vector3): PullShape;
  puffs: readonly Puff[];
  /** For the tests: the ship's middle as seen, its spin (radians a second, in its own axes: roll, yaw, pitch), and how far along it is in being drawn out (0 to 1). */
  probe(t: number): { middle: THREE.Vector3; distance: number; spin: THREE.Vector3; quaternion: THREE.Quaternion; stretch: number };
}

const STEP = 1 / 120;
/** How long an attitude thruster pushes for, in seconds. */
export const PUSH = 0.16;
/** The hole's middle, as far as the fall goes: nearer than this the pull has no meaning. */
const CORE = 0.9;
/** The ship's half length once drawn out, and a little: what the well must have swallowed for the last of it to be gone. */
const REACH = 12;

/** Where the attitude thrusters are on the hull (titleShip.ts: +X nose, +Y up, +Z starboard), and which way each fires. */
const PORTS: readonly (readonly [readonly [number, number, number], readonly [number, number, number]])[] = [
  [[5.2, 0.7, 0.9], [0.2, 0.9, 0.5]],
  [[5.2, 0.7, -0.9], [0.2, 0.9, -0.5]],
  [[5.4, -0.7, 0.8], [0.3, -0.8, 0.6]],
  [[5.4, -0.7, -0.8], [0.3, -0.8, -0.6]],
  [[1.6, 0.9, 4.4], [0, 0.5, 0.9]],
  [[1.6, 0.9, -4.4], [0, 0.5, -0.9]],
  [[-4.2, 0.7, 4.8], [-0.1, 0.4, 0.95]],
  [[-4.2, 0.7, -4.8], [-0.1, 0.4, -0.95]],
  [[-3.4, 2.6, 0.2], [-0.2, 1, 0.1]],
  [[-3.4, -1.9, 0.4], [-0.1, -1, 0.2]],
];

export function planShipPull(start: PullPose, scale: number, centre: THREE.Vector3, axis: THREE.Vector3): ShipPull {
  const noise = makeNoise(P.SEED);
  /** Smooth noise, -1 to 1, along a line of its own through the field for each `lane`. */
  const drift = (lane: number, x: number, octaves = 1) => noise(x + lane * 17.31, lane * 5.77 + 0.5, lane * 11.13 + 0.25, octaves) * 2 - 1;
  const rand = mulberry32(P.SEED);

  /** When its middle reaches the hole. */
  const due = T.vanish - P.TAIL;
  const count = Math.ceil((T.vanish - T.fight) / STEP) + 2;
  const track = { p: new Float32Array(count * 3), q: new Float32Array(count * 4), w: new Float32Array(count * 3) };

  // ---- the puffs' times: one after another from just before it lets go to just after it is caught, and weaker
  const from = T.shipLost - 0.3;
  const every = (T.capture + 0.45 - from) / P.PUFFS;
  const fires = Array.from({ length: P.PUFFS }, (_, i) => from + (i + 0.15 + 0.7 * rand()) * every);

  const kicks = fires.map(() => new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.12));

  // ---- how it turns: a body with momentum, pushed about
  const q = new THREE.Quaternion();
  const spin = new THREE.Vector3();
  const push = new THREE.Vector3();
  const slant = new THREE.Vector3(...P.SLANT).normalize();
  const turnBy = new THREE.Quaternion();
  const about = new THREE.Vector3();
  const bow = new THREE.Vector3();
  const inward = new THREE.Vector3();
  /** Works its turning out into the track; with `falling`, where the track has it by then counts as well. */
  const turn = (falling: boolean): void => {
    q.copy(start.quaternion);
    spin.set(0, 0, 0);
    /** The tumble's own pace, which only ever gathers: which way it goes over is the noise's business. */
    let pace = 0;
    let banked = 0;
    let fired = 0;
    for (let i = 0; i < count; i++) {
      const t = T.fight + i * STEP;
      q.toArray(track.q, i * 4);
      spin.toArray(track.w, i * 3);
      // Its own hand on it: coming round to port, leaning into it.
      const s = t - T.fight;
      const lean = -P.BANK * smooth((s - P.HOLD) / 0.9);
      const strain = range(t, T.fight, T.shipLost);
      push.set((lean - banked) / STEP, P.TURN * smooth((s - P.HOLD) / 0.7), 0);
      banked = lean;
      push.x += 0.22 * strain * drift(1, s * 1.9);
      push.y += 0.2 * strain * drift(2, s * 1.9);
      push.z += 0.26 * strain * drift(3, s * 1.9);
      // The hole's: all three axes at once, the lean of it turned about by the noise.
      const lost = smooth(range(t, T.shipLost - 0.35, T.shipLost + 0.75));
      let caught = 0;
      if (lost > 0) {
        const x = s * P.WANDER_HZ;
        about.set(slant.x + P.WANDER * drift(4, x, 2), slant.y + P.WANDER * drift(5, x, 2), slant.z + P.WANDER * drift(6, x, 2)).normalize();
        const [slow, quick, last] = P.TUMBLE;
        const rate = slow + (quick - slow) * range(t, T.shipLost, T.capture) ** 1.3 + (last - quick) * range(t, T.capture, T.vanish) ** 1.3;
        push.lerp(about.multiplyScalar(rate), lost);
        pace += (rate - pace) * (1 - Math.exp(-STEP * 3.5));
        // Close in, the near end is pulled harder than the far one: it is swung end on, still rolling. The nose
        // goes first: stern first it would be running backwards into the hole, all its tumbling undone.
        caught = falling ? smooth(range(t, T.capture - 0.5, T.capture + 0.55)) : 0;
        if (caught > 0) {
          bow.set(1, 0, 0).applyQuaternion(q);
          // At the very end the way in turns too fast to mean anything: it keeps the last it had.
          if (t < due - 0.12) inward.copy(centre).sub(about.fromArray(track.p, i * 3)).normalize();
          const off = bow.angleTo(inward);
          about.crossVectors(bow, inward).normalize().multiplyScalar(off * P.TIDE).applyQuaternion(turnBy.copy(q).invert());
          about.addScaledVector(push, 0.35);
          about.x += rate * 0.7 * Math.sign(P.SLANT[0]);
          push.lerp(about, caught);
        }
      } else pace = spin.length();
      spin.lerp(push, 1 - Math.exp(-STEP * (lost > 0 ? P.ANSWERS + 5 * (1 - lost) + 3 * caught : 7)));
      if (lost > 0) spin.setLength(THREE.MathUtils.lerp(spin.length(), pace, lost * (1 - caught)));
      // A puff takes a little off it while it pushes, and tips it somewhere else.
      for (let k = fired; k < fires.length && fires[k] <= t; k++) {
        if (t > fires[k] + PUSH) {
          fired = k + 1;
          continue;
        }
        const share = STEP / PUSH;
        pace *= 1 - P.PUFF_CATCH * share;
        spin.multiplyScalar(1 - P.PUFF_CATCH * share).addScaledVector(kicks[k], share);
      }
      const angle = spin.length() * STEP;
      if (angle > 0) q.multiply(turnBy.setFromAxisAngle(about.copy(spin).normalize(), angle)).normalize();
    }
  };
  turn(false);

  // ---- how it falls: an inverse square, against its engines, with the strength that brings it in on the beat
  const p = new THREE.Vector3();
  const v = new THREE.Vector3();
  const d = new THREE.Vector3();
  const nose = new THREE.Vector3();
  const round = new THREE.Vector3();
  const facing = new THREE.Quaternion();
  /** Runs the fall at a given strength; returns when it reaches the hole (Infinity if it has not by the end). */
  const fall = (strength: number, keep: boolean): number => {
    p.copy(start.position);
    v.set(0, 0, 0);
    let there = Infinity;
    for (let i = 0; i < count; i++) {
      const t = T.fight + i * STEP;
      if (keep) p.toArray(track.p, i * 3);
      d.subVectors(p, centre);
      const r = d.length();
      // Once it has gone in it stays there.
      if (r <= CORE) there = Math.min(there, t);
      if (there < Infinity) {
        if (!keep) return there;
        continue;
      }
      const pull = (strength * (P.FIRST_PULL + (1 - P.FIRST_PULL) * smooth(range(t, T.fight, T.shipLost + 0.4)))) / (r * r);
      facing.fromArray(track.q, i * 4);
      nose.set(1, 0, 0).applyQuaternion(facing);
      v.addScaledVector(d, (-pull / r) * STEP);
      // Its engines never help the hole: what they would add toward it, while the nose is still that way, is left out.
      nose.addScaledVector(d, Math.max(0, -nose.dot(d) / (r * r)));
      v.addScaledVector(nose, P.ENGINES * shipEffort(t) * STEP);
      // Carried round with everything else, less as it comes close and falls straight in.
      round.crossVectors(axis, d).normalize();
      v.addScaledVector(round, pull * P.CARRY * Math.min(1, r / 14) * STEP);
      p.addScaledVector(v, STEP);
    }
    return there;
  };
  let weak = 50;
  let strong = 20000;
  for (let i = 0; i < 22; i++) {
    const middle = Math.sqrt(weak * strong);
    if (fall(middle, false) > due) weak = middle;
    else strong = middle;
  }
  fall(strong, true);
  // Its engines are out by the time the fall takes a hand in its turning, so the fall stands.
  turn(true);

  // ---- reading it back
  const pose = { p: new THREE.Vector3(), q: new THREE.Quaternion(), r: 0, stretch: 0 };
  const q2 = new THREE.Quaternion();
  const shaken = new THREE.Vector3();
  /** Where the middle of it is seen, `t` seconds in, with the shaking on top of the fall. */
  const read = (t: number) => {
    const x = THREE.MathUtils.clamp((t - T.fight) / STEP, 0, count - 1.001);
    const i = Math.floor(x);
    const k = x - i;
    pose.p.fromArray(track.p, i * 3).lerp(shaken.fromArray(track.p, i * 3 + 3), k);
    pose.q.fromArray(track.q, i * 4).slerp(q2.fromArray(track.q, i * 4 + 4), k);
    const [small, big] = P.WOBBLE;
    const near = range(t, T.fight, T.vanish);
    const amount = (small * smooth(range(t, T.fight, T.fight + 0.5)) + (big - small) * near * near) * (1 - smooth(range(t, due - 0.3, due)));
    const y = (t - T.fight) * P.WOBBLE_HZ;
    shaken.set(drift(7, y, 2), drift(8, y, 2), drift(9, y, 2)).multiplyScalar(amount);
    pose.p.add(shaken);
    d.subVectors(pose.p, centre);
    pose.r = Math.max(d.length(), 1e-3);
    pose.stretch = smooth(range(t, T.capture - 0.4, due - 0.3));
    return pose;
  };

  const puffs: Puff[] = fires.map((at, i) => {
    const seen = read(at);
    const [port, jet] = PORTS[Math.floor(rand() * PORTS.length)];
    const arm = new THREE.Vector3(...port).multiplyScalar(scale).applyQuaternion(seen.q);
    const out = new THREE.Vector3(...jet).normalize().applyQuaternion(seen.q);
    const here = seen.p.clone();
    const carried = read(at + 0.05).p.clone().sub(here).multiplyScalar(20);
    // The hull is turning under it as well.
    const turning = new THREE.Vector3().fromArray(track.w, Math.floor((at - T.fight) / STEP) * 3).applyQuaternion(seen.q);
    carried.add(turning.cross(arm));
    const [short, long] = P.PUFF_SECONDS;
    return { at, seconds: short + (long - short) * rand(), strength: (1 - 0.55 * (i / fires.length)) * (0.75 + 0.25 * rand()), from: here.add(arm), jet: out, carried };
  });

  const shape: PullShape = { swallowed: 0, wind: 0, flat: 0, toward: new THREE.Vector3(1, 0, 0), long: 1, thin: 1 };
  return {
    puffs,
    at(t, ship, seen) {
      const { p: middle, q: turned, r, stretch } = read(t);
      seen.copy(middle);
      // The well moves everything it draws out in toward the hole as well: the ship is held out by as much, so
      // that its middle is seen where the fall has it.
      const [whole, tide] = P.STRETCH;
      const drawn = 1 + (tide - 1) * stretch;
      const held = r * drawn * drawn;
      shape.toward.subVectors(centre, middle).normalize();
      ship.position.copy(centre).addScaledVector(shape.toward, -held);
      ship.quaternion.copy(turned);
      shape.long = 1 + (whole - 1) * stretch;
      shape.thin = 1 / Math.sqrt(shape.long);
      shape.swallowed = held ** 1.5 - r ** 1.5 + REACH ** 1.5 * range(t, due - 0.4, T.vanish - 0.02) ** 3;
      shape.wind = P.WIND * smooth(range(t, T.capture, T.vanish)) ** 1.5;
      shape.flat = 0.35 * smooth(range(t, T.capture, T.vanish));
      return shape;
    },
    probe(t) {
      const { p: seen, q: turned, r, stretch } = read(t);
      const i = THREE.MathUtils.clamp(Math.round((t - T.fight) / STEP), 0, count - 1);
      return { middle: seen.clone(), distance: r, spin: new THREE.Vector3().fromArray(track.w, i * 3), quaternion: turned.clone(), stretch };
    },
  };
}
