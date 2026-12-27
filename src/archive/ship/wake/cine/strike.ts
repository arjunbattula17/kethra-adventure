import * as THREE from 'three';
import { CINE } from '../../../cinema/grades';
import { clamp01, decay, drift, mix, range, smooth } from '../../../cinema/timing';
import { CinemaSounds } from '../../../audio/cinemaSounds';
import { motion } from '../../../motion';
import type { ShipInteriorScene } from '../../ShipInteriorScene';
import type { Fixture } from '../../interior/zoneKit';
import { BOW, PORTALS, ZONES, zoneAt } from '../../interior/shipLayout';
import type { ZoneId } from '../../interior/shipLayout';
import type { ShipStage } from './shipStage';

/**
 * The secret ending's asteroid, felt from inside (DECISIONS D-62). Seconds on the scene's own clock.
 *
 *  - omen: the hull starts to hum and the dust to tremble. Nothing else, on purpose.
 *  - hit: from starboard. The view is thrown to port and down; a shock runs through the picture; the
 *    lights are knocked out, and only some of them come back; and a lamp tears out of the ceiling ahead in a rain of
 *    sparks, drops to the end of its cable and swings there, its light going back and forth over the deck.
 *  - sag: the drives run down, and the lights with them, to the amber strips. The deck takes a list, and
 *    the stars, where there is glass to see them by, begin to turn.
 *  - still: ORION says what has happened. The view goes forward a little, slowly, under the swinging lamp;
 *    it spits twice more, weaker, and goes out.
 *
 * It can happen anywhere aboard, so it is staged round wherever the player stands: the lamp is ahead of
 * them, inside the top of the frame, in whatever room or doorway that is.
 */
const BEATS = { hit: 0.6, second: 1.35, dark: 2.0, say: 1.75, spits: [2.75, 3.75], out: 4.6, end: 5.0 } as const;
/**
 * The lamp on its cable: how high over the eye it comes to hang (radians: inside the top of the picture),
 * the least cable there is (metres), how a metre of it swings (times a second), how fast that dies, and how
 * far it goes to either side (metres).
 */
const HANG = { rise: 0.19, least: 0.55, rate: 0.5, dies: 0.34, wide: 0.62 } as const;
/** How fast the ship turns, adrift: the stars go by at this (radians a second). */
const TURNING = 0.16;

/** The deck's list once the engine is out (radians), and how it swings on its way to it. */
const LIST = 0.062;
/** The bridge's readout (engine, hull, power, doors), when, and how torn: it says what ORION is about to. */
const READOUT: readonly (readonly [at: number, torn: number, values: readonly number[]])[] = [
  [BEATS.hit + 0.02, 1, [0.86, 0.34, 0.6, 0.8]],
  [BEATS.hit + 0.12, 0.7, [0.8, 0.34, 0.5, 0.8]],
  [BEATS.hit + 0.24, 0, [0.8, 0.34, 0.6, 0.8]],
  [BEATS.second, 0.6, [0.55, 0.34, 0.45, 0.8]],
  [BEATS.second + 0.14, 0, [0.38, 0.34, 0.38, 0.8]],
  [BEATS.second + 0.28, 0, [0.2, 0.34, 0.3, 0.8]],
  [BEATS.say, 0, [0.0, 0.34, 0.2, 0.8]],
  [BEATS.dark + 0.4, 0, [0.0, 0.34, 0.12, 0.8]],
];
const WARM = new THREE.Color(1, 0.72, 0.42);
const AMBER = new THREE.Color(1, 0.55, 0.2);

/** The farthest the lamp falls, and the ways it is tried in from straight ahead, one side and the other (radians). */
const FAR = 6.4;
const TURNS = [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 2, -2, 2.7, -2.7] as const;
/** The bridge's forward corners are glass, cut back across its square plan. */
function clearOfBow(zone: ZoneId, x: number, z: number): boolean {
  if (zone !== 'bridge') return true;
  const r = ZONES.bridge;
  return z - r.z0 + Math.min(x - r.x0, r.x1 - x) > BOW.cut + 0.7;
}

export class StrikeScene {
  static readonly seconds = BEATS.end;
  private readonly scene: ShipInteriorScene;
  private readonly stage: ShipStage;
  private readonly rest: { x: number; y: number; z: number; pitch: number };
  /** Whether there was any power to lose: the player may never have mended the board. */
  private readonly powered: boolean;
  /** The torn panel, and the ways out from it across the picture and toward the eye. */
  private readonly panel = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly back = new THREE.Vector3();
  /** Where its cable leaves the ceiling; `panel` is the lamp at the end of it. */
  private readonly hook = new THREE.Vector3();
  /** How far round the view is thrown to it (radians, to the left). */
  private readonly turn: number;
  private readonly length: number;
  /** The height of the deck stood on. */
  private readonly deck: number;
  /** Whether the bridge is in sight, with its readout and its glass. */
  private readonly onBridge: boolean;
  /** How much of the lamp's light, and of the strips', the walls beside them can take. */
  private readonly dimmed: [number, number];
  /** The readout's steps, and how many have been shown. */
  private told = 0;
  /** How far there is to go forward. */
  private readonly room: number;
  private readonly torn: Fixture;
  private readonly strips: Fixture;
  private readonly cues: { at: number; run: () => void }[];
  private cue = 0;
  private wasDark = false;
  private readonly onDark: () => void;
  private spat = -10;
  private readonly uv = new THREE.Vector2();

  constructor(scene: ShipInteriorScene, stage: ShipStage, on: { dark: () => void; say: () => void }) {
    this.scene = scene;
    this.stage = stage;
    this.onDark = on.dark;
    const { camera } = scene;
    this.rest = { x: camera.position.x, y: camera.position.y, z: camera.position.z, pitch: camera.rotation.x };
    this.powered = scene.power.stage !== 'emergency';
    stage.begin();

    const eye = camera.getWorldPosition(new THREE.Vector3());
    camera.getWorldDirection(this.back);
    this.back.setY(0).normalize().negate();
    this.right.set(-this.back.z, 0, this.back.x).negate();
    const { sight } = scene;
    const here = sight.here;
    const clamped = (p: THREE.Vector3, zone: ZoneId, clear: number) => {
      const room = ZONES[zone];
      p.x = THREE.MathUtils.clamp(p.x, room.x0 + clear, room.x1 - clear);
      p.z = THREE.MathUtils.clamp(p.z, room.z0 + clear, room.z1 - clear);
      return p;
    };
    // Ahead, if there is room for it there. Facing a wall or a board there is none, and then it falls to one
    // side, wherever there is most, and the view is thrown round to it.
    const still = motion.reduced;
    const rise = Math.tan(Math.max(-0.1, HANG.rise + (still ? this.rest.pitch : 0)));
    const ahead = this.back.clone().negate();
    let best = { turn: 0, away: 0, zone: here };
    for (const turn of TURNS) {
      const way = _way.copy(ahead).applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn);
      const found = this.reach(eye, way, rise);
      if (found.away > best.away + 0.3) best = { turn, ...found };
      if (best.away >= 3.4) break;
    }
    const { zone } = best;
    this.turn = still ? 0 : best.turn;
    this.back.applyAxisAngle(THREE.Object3D.DEFAULT_UP, best.turn);
    this.right.applyAxisAngle(THREE.Object3D.DEFAULT_UP, best.turn);
    clamped(this.panel.copy(eye).addScaledVector(this.back, -best.away).addScaledVector(this.right, zone === here ? 0.1 * best.away : 0), zone, 0.45);
    const away = Math.hypot(this.panel.x - eye.x, this.panel.z - eye.z);
    const ceiling = Math.max(ZONES[zone].height - 0.12, eye.y + 1);
    this.hook.copy(this.panel).setY(ceiling);
    this.deck = scene.player.rig.position.y;
    this.length = Math.max(HANG.least, Math.min(ceiling - this.deck - 1.3, ceiling - (eye.y + rise * away)));
    this.panel.y = ceiling - this.length;
    this.room = Math.min(0.6, Math.max(0, away - 2.4));
    stage.pendant.position.copy(this.hook);
    this.torn = stage.lamp(this.panel.x, this.panel.y - 0.35, this.panel.z, 0xffc48a, 11, zone);
    // The strips' own light, down on the deck beyond the lamp: it comes back along the floor at us.
    const low = clamped(this.hook.clone().addScaledVector(this.back, -0.6).addScaledVector(this.right, -1.6), zone, 0.9);
    this.strips = stage.lamp(low.x, this.deck + 1.15, low.z, 0xff8b33, 14, zone);
    // Close to a wall the same light would burn it out.
    const nearest = (p: { x: number; z: number }) => {
      const room = ZONES[zone];
      return 0.22 + 0.78 * smooth(Math.min(p.x - room.x0, room.x1 - p.x, p.z - room.z0, room.z1 - p.z) / 2.2);
    };
    this.dimmed = [nearest(this.panel), nearest(low)];
    this.onBridge = sight.visible.has('bridge');

    const { air } = stage;
    const [shaft, glow] = air.beams;
    shaft.at.copy(this.panel);
    shaft.to.copy(this.panel).addScaledVector(this.back, 0.5).setY(this.deck);
    Object.assign(shaft, { from: 0.12, spread: 1.25 });
    shaft.color.copy(WARM);
    glow.at.set(low.x, this.deck + 0.02, low.z);
    glow.to.set(low.x, this.deck + 2.6, low.z).addScaledVector(this.right, 0.9);
    Object.assign(glow, { from: 0.35, spread: 0.7 });
    glow.color.copy(AMBER);

    this.cues = [
      { at: 0.02, run: () => CinemaSounds.approach(BEATS.hit) },
      { at: BEATS.hit, run: () => this.strike() },
      { at: BEATS.hit + 0.02, run: () => this.debris() },
      { at: BEATS.hit + 0.17, run: () => this.shower(0.5, 0.5) },
      { at: BEATS.second, run: () => this.lurch() },
      { at: BEATS.say, run: on.say },
      ...BEATS.spits.map((at, i) => ({ at, run: () => this.spit(at, 0.62 - 0.24 * i) })),
    ];
  }

  /** How far from the eye the lamp may fall, going `way`: as far as the rooms go on in plain sight, up to FAR. */
  private reach(eye: THREE.Vector3, way: THREE.Vector3, rise: number): { away: number; zone: ZoneId } {
    const { sight } = this.scene;
    const { here } = sight;
    for (let d = FAR; d >= 1; d -= 0.35) {
      const x = eye.x + way.x * d;
      const z = eye.z + way.z * d;
      const zone = zoneAt(x, z);
      if (!zone || !clearOfBow(zone, x, z)) continue;
      if (zone === here) return { away: d, zone };
      // In the next room: only straight through an open doorway into it, and under its lintel.
      const through = PORTALS.some((p) => {
        if (!((p.low === here && p.high === zone) || (p.high === here && p.low === zone)) || !sight.visible.has(zone)) return false;
        const [from, to, off, across] = p.axis === 'z' ? [eye.z, way.z, eye.x, way.x] : [eye.x, way.x, eye.z, way.z];
        const k = (p.at - from) / (to || 1e-6);
        return k > 0 && k < d - 0.6 && Math.abs(off + across * k - p.centre) < p.width / 2 - 0.45 && p.height - (eye.y - this.scene.player.rig.position.y) > rise * k + 0.15;
      });
      if (through) return { away: d, zone };
    }
    return { away: 0, zone: here };
  }

  private shower(strength: number, over: number): void {
    const { stage } = this;
    stage.sparks.burst({
      at: this.panel,
      toward: new THREE.Vector3(0, -0.5, 0).addScaledVector(this.back, 0.35).addScaledVector(this.right, -0.55),
      spread: 0.85,
      count: Math.round((stage.low ? 60 : 130) * strength),
      speed: [0.8, 6.5],
      life: [0.7, 1.7],
      size: 0.0065,
      scatter: 0.3,
      over,
    });
  }

  /** Pieces of what hit her, going by outside the glass. */
  private debris(): void {
    if (!this.onBridge || motion.reduced) return;
    const { canopy } = this.scene.ship.bridge;
    for (let i = 0; i < 3; i++) {
      this.stage.sparks.burst({ at: new THREE.Vector3(canopy.x + 9 + i * 2, canopy.y + 1.6 - i * 0.7, canopy.z - 5 - i * 3), toward: new THREE.Vector3(-1, -0.12, 0.1), spread: 0.16, count: this.stage.low ? 4 : 9, speed: [14, 34], life: [0.7, 1.3], size: 0.028, scatter: 2.4, over: 0.5, hue: 1 });
    }
  }

  private strike(): void {
    const { stage } = this;
    CinemaSounds.impact(0.75);
    // One flash, asked for like any other.
    motion.requestFlash();
    // From starboard: the head goes to port, and down.
    stage.rig.settle = 0.75;
    stage.rig.hit(1, { yaw: 1.5, roll: 1.9, pitch: -1.1, x: -1.5, y: -1.2 });
    this.shower(1, 0.12);
    // What was on every ledge comes down.
    for (let i = 0; i < (stage.low ? 7 : 14); i++) {
      // Between the eye and a little way past the lamp, so that it hangs in the light.
      const along = Math.random() * (this.room + 2.6);
      const side = (Math.random() * 2 - 1) * (0.7 + (2.6 - along) * 0.3);
      const p = new THREE.Vector3().copy(this.panel).addScaledVector(this.back, along - 0.8).addScaledVector(this.right, side);
      stage.smoke.add({ x: p.x, y: this.panel.y - Math.random() * 0.3, z: p.z, vx: -this.right.x * 0.5, vy: -1.3 - Math.random(), vz: -this.right.z * 0.5, life: 3.4 + Math.random() * 2, from: 0.35, to: 2 + Math.random(), alpha: 0.42, drag: 1.1, lift: 0 });
    }
  }

  private lurch(): void {
    CinemaSounds.groan(-0.4, 0.13);
    if (this.powered) CinemaSounds.windDown(1.9);
    this.stage.rig.hit(0.42, { roll: -0.7, yaw: -0.3, y: -0.4 });
  }

  private spit(t: number, strength: number): void {
    this.spat = t;
    CinemaSounds.spit(0.35, strength);
    this.shower(strength * 0.55, 0.2);
  }

  /** What the bridge's readout says, step by step: struck, the hull red; then the engine draining, and the power after it. */
  private tell(t: number): void {
    const steps = this.powered ? READOUT : [];
    while (this.told < steps.length && t >= steps[this.told][0]) {
      const [, torn, values] = steps[this.told++];
      this.stage.readout.show(values, motion.reduced ? 0 : torn);
    }
  }

  /** The ship's lamps, 1 at full: knocked out, a little of them back, and then running down. One dip, no strobe. */
  private lampsAt(t: number): number {
    const since = t - BEATS.hit;
    // Under reduced motion they go down once, and evenly.
    if (motion.reduced) return 1 - smooth(range(t, BEATS.hit, BEATS.dark));
    if (since < 0) return 1 - 0.1 * range(t, 0.1, BEATS.hit) * (0.5 + 0.5 * drift(t * 14, 3));
    if (since < 0.06) return mix(0.9, 0.08, since / 0.06);
    const back = 0.04 + 0.24 * smooth((since - 0.32) / 0.35);
    const run = 1 - smooth(range(since, 0.4, BEATS.dark - BEATS.hit));
    return back * run * (1 - 0.16 * Math.max(0, drift(t * 6, 5)) * run);
  }

  frame(t: number, dt: number): void {
    const { scene, stage, rest } = this;
    const { camera } = scene;
    while (this.cue < this.cues.length && t >= this.cues[this.cue].at) this.cues[this.cue++].run();
    const still = motion.reduced;
    const since = t - BEATS.hit;
    const struck = since >= 0;

    // The ship's own light goes.
    if (this.powered && !this.wasDark) {
      const lamps = this.lampsAt(t);
      scene.power.setMix('full', 'emergency', 1 - lamps);
    }
    if (!this.wasDark && t >= BEATS.dark) {
      this.wasDark = true;
      this.onDark();
    }

    // The eye: a drop at the knees, the deck leaning over and swinging before it settles there, and then
    // forward, slowly, toward what is left of the light.
    const lean = struck && !still ? LIST * (1 - Math.exp(-since * 0.95) * Math.cos(since * 2.1)) : 0;
    const knees = struck && !still ? 0.2 * smooth(since / 0.14) * Math.exp(-since * 1.5) : 0;
    const on = still ? 0 : this.room * smooth(range(t, BEATS.say, BEATS.end + 1.2));
    camera.position.set(rest.x, rest.y - knees, rest.z);
    // Wherever they were looking, up toward the light.
    const pitch = still ? rest.pitch : mix(rest.pitch, 0, smooth(range(t, 0.15, 1.0)));
    this.tell(t);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(pitch - knees * 0.35, struck ? this.turn * smooth(range(since, 0.02, 0.95)) : 0, lean + (struck && !still ? 0.006 * Math.sin(since * 0.7) : 0));
    camera.translateZ(-on);
    stage.rig.handheld = struck ? 0.5 : 0.15;
    if (!struck) stage.rig.rumble(0.5 * range(t, 0.12, BEATS.hit));

    // Adrift: the stars go round, beyond whatever glass there is.
    if (struck && !still) this.scene.sky.group.rotation.z += dt * TURNING * smooth(range(since, 0.7, 2.6));
    // And brighter, as there is less and less light on this side of the glass.
    if (this.powered) this.scene.sky.setBrightness(1 + 1.1 * smooth(range(t, 1.4, 2.8)));

    // The lamp: down to the end of its cable, and swinging across the picture, less and less.
    const fell = struck ? smooth(since / 0.2) : 0;
    const long = Math.max(HANG.least * 0.3, this.length * (0.3 + 0.7 * fell));
    const swing = struck && !still ? Math.min(0.62, HANG.wide / long) * Math.exp(-since * HANG.dies) * Math.sin((since * HANG.rate * Math.PI * 2) / Math.sqrt(this.length)) : 0;
    if (struck) stage.hang(long);
    stage.pendant.quaternion.setFromAxisAngle(this.back, swing);
    this.panel.copy(this.hook).addScaledVector(this.right, Math.sin(swing) * long).setY(this.hook.y - Math.cos(swing) * long - 0.1);
    Object.assign(this.torn, { x: this.panel.x, y: this.panel.y - 0.16, z: this.panel.z });
    const [shaft] = stage.air.beams;
    shaft.at.copy(this.panel);
    shaft.to.copy(this.panel).addScaledVector(this.right, Math.sin(swing) * (this.panel.y - this.deck)).setY(this.deck + 0.02);

    // The torn panel's light: the arc, then its embers, then a spit now and again.
    const spitting = this.spat > 0 ? decay(t, this.spat, 5.5) : 0;
    // The arc itself crackles; the light it throws on the room swells once and dies.
    const flicker = still ? 0.75 : 0.6 + 0.4 * Math.max(0, drift(t * 17, 7));
    const arc = struck ? (Math.exp(-since * 2.6) + 0.7 * spitting) * smooth(since / (still ? 0.3 : 0.04)) : 0;
    // What is left of the lamp itself, until it goes out.
    const lamp = struck ? smooth(since / 0.1) * (0.3 + 0.06 * drift(t * 9, 11)) * (1 - smooth(range(t, BEATS.out - 0.25, BEATS.out))) : 0;
    this.torn.intensity = ((still ? 24 : 52) * arc + 34 * lamp) * this.dimmed[0];
    stage.flares.set(0, this.panel, WARM, 2.2 * arc * flicker + 1.1 * lamp, 0.4, 2.2 * arc * flicker + 0.5 * lamp, 0.2);
    // The strips' amber comes up as the ship's light goes, and breathes.
    const amber = struck ? smooth(range(since, 0.35, 1.6)) * (0.86 + 0.14 * Math.sin(since * 1.7)) : 0;
    this.strips.intensity = 13 * amber * this.dimmed[1];

    const { air } = stage;
    air.beams[0].level = 0.5 * arc + 0.85 * lamp;
    air.beams[1].level = 0;
    air.ambient.setRGB(0.09, 0.055, 0.028).multiplyScalar(struck ? smooth(since / 0.4) : 0);
    // The dust is thrown with everything else, and then hangs.
    if (struck) air.jolt.copy(this.right).multiplyScalar(-0.9 * (1 - Math.exp(-since * 2.4))).setY(-0.7 * (1 - Math.exp(-since * 1.5)));
    stage.smokeLight.setRGB(0.05, 0.035, 0.022).multiplyScalar(0.4 + amber).add(_c.copy(WARM).multiplyScalar(0.5 * arc));

    // The picture: the shock through it, colours parting, and the grade going to amber on black.
    const { screen } = stage;
    const u = screen.fx.uniforms;
    screen.blend(CINE.struck, struck ? smooth(since / 0.28) : 0);
    if (struck && !still) screen.grade.exposure *= 1 + 0.75 * Math.exp(-since * 9);
    if (struck && !still) {
      stage.onScreen(this.panel, this.uv);
      u.uShock.value.set(1.04, clamp01(this.uv.y) * 0.4 + 0.35, since * 2.3, since < 1.2 ? 0.06 * Math.exp(-since * 3) : 0);
      u.uShockWidth.value = 0.09 + 0.16 * since;
      u.uChroma.value = 0.03 * Math.exp(-since * 6);
      u.uBlur.value = 0.008 * Math.exp(-since * 7);
    }
    const punch = struck && !still ? 9 * smooth(since / 0.07) * Math.exp(-since * 4.2) : 0;
    stage.frame(dt, 62 + punch);
  }
}

const _c = new THREE.Color();
const _way = new THREE.Vector3();
