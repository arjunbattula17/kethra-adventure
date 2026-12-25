import * as THREE from 'three';
import { CINE } from '../../../cinema/grades';
import { clamp01, decay, drift, mix, range, smooth, track } from '../../../cinema/timing';
import { lerpGrade } from '../../../core/GradeGlowPass';
import { CinemaSounds } from '../../../audio/cinemaSounds';
import { PLAYER } from '../../../content/tuning';
import { motion } from '../../../motion';
import type { ShipInteriorScene } from '../../ShipInteriorScene';
import type { Fixture } from '../../interior/zoneKit';
import { RELINK_TERMINAL, STATUS_COLUMN, ZONES } from '../../interior/shipLayout';
import type { ShipStage } from './shipStage';

/** The eye of someone standing. */
const STANDING = PLAYER.EYE_HEIGHT;

/**
 * "All lights on", the end of Level 1 (DECISIONS D-50, D-62). Seconds on the scene's own clock.
 *
 *  - hush: the mended board alone in the dark, and then it goes from red to green.
 *  - row: the breakers along the fore wall throw themselves one after another, away from the board, harder
 *    and harder, and the view follows them round. Each leaves its cabinet lit and brings the room up a
 *    step: always brighter, never a flicker.
 *  - held: the view comes to rest on the dark doorway, and nothing happens for a moment.
 *  - surge: every lamp in the ship strikes at once, on eyes used to the dark.
 *  - march: through the doorway, lamp banks strike away down the Commons.
 *  - column: the lens goes in on the status column as it lights bow to stern, and comes back.
 */
export const LIGHTS = { board: 0.36, row: 0.78, step: 0.155, surge: 2.12, march: 2.2, column: 2.4, columnFor: 0.85, back: 3.85, end: 4.5 } as const;

const BREAKERS = 6;
/** Seconds each breaker is thrown after the one before it: gathering pace. */
const thrown = (i: number) => LIGHTS.row + LIGHTS.step * i * (1.12 - 0.03 * i);
/** How bright the ship is after each breaker, of full. */
const STEPS = [0.03, 0.07, 0.11, 0.16, 0.22, 0.3];
const TEAL = new THREE.Color(0.3, 0.95, 0.75);
const WHITE = new THREE.Color(1, 0.9, 0.74);
const ARC = new THREE.Color(0.75, 0.88, 1);

const _c = new THREE.Color();
const _p = new THREE.Vector3();

export class LightsOnScene {
  static readonly seconds = LIGHTS.end;
  private readonly scene: ShipInteriorScene;
  private readonly stage: ShipStage;
  private readonly from: { yaw: number; pitch: number; eye: number };
  private readonly on: { board: () => void; full: () => void; column: (k: number) => void; done: () => void };
  private readonly yaws: [number, number][];
  private readonly pitches: [number, number][];
  private board: Fixture | null;
  private readonly row: Fixture;
  private hall: Fixture | null = null;
  private readonly breakers: THREE.Vector3[] = [];
  private readonly banks: { at: number; p: THREE.Vector3 }[];
  private readonly cues: { at: number; run: () => void }[];
  private cue = 0;
  private full = false;
  private readonly crown = new THREE.Vector3(STATUS_COLUMN.x - STATUS_COLUMN.radius - 0.1, 3.18, STATUS_COLUMN.z);

  constructor(scene: ShipInteriorScene, stage: ShipStage, on: { board: () => void; full: () => void; column: (k: number) => void; done: () => void }) {
    this.scene = scene;
    this.stage = stage;
    this.on = on;
    const { player, camera } = scene;
    const eye = camera.getWorldPosition(new THREE.Vector3());
    this.from = { yaw: player.yaw, pitch: player.pitch, eye: camera.position.y };
    stage.begin();

    const E = ZONES.electrical;
    const T = RELINK_TERMINAL;
    const face = E.z0 + 0.64;
    for (let i = 0; i < BREAKERS; i++) this.breakers.push(new THREE.Vector3(E.x0 + 0.62 + i, 1.72 + 0.16 * ((i * 7) % 3) - 0.12, face));
    this.board = stage.lamp(T.x + 0.9, 1.75, T.z, 0x5cf0c0, 7);
    this.row = stage.lamp(E.x0 + 0.9, 2.0, E.z0 + 1.75, 0xcfe4ff, 11);

    // Round by the fore wall, whichever way the player had turned: along the breakers, on past the
    // corner to the doorway, and to the column in it, which stands a little to the right of straight on.
    const at = (p: { x: number; z: number }) => Math.atan2(eye.x - p.x, eye.z - p.z);
    const down = (yaw: number, before: number) => yaw - Math.PI * 2 * Math.ceil((yaw - before) / (Math.PI * 2));
    const first = down(at(this.breakers[0]), this.from.yaw);
    const last = down(at(this.breakers[BREAKERS - 1]), first);
    const column = down(at(this.crown), last);
    const straight = column + THREE.MathUtils.euclideanModulo(-Math.PI / 2 - column + Math.PI, Math.PI * 2) - Math.PI;
    this.yaws = [
      [LIGHTS.board + 0.24, this.from.yaw],
      [thrown(1) + 0.1, first - 0.1],
      [thrown(BREAKERS - 1), last - 0.05],
      // At rest on the dark doorway before the surge, and then only the last of the way to the column.
      [LIGHTS.surge - 0.1, column - 0.03],
      [LIGHTS.column + 0.6, column],
      [LIGHTS.back, column],
      [LIGHTS.end, straight],
    ];
    const rise = Math.atan2(2.35 - this.from.eye, Math.hypot(eye.x - this.crown.x, eye.z - this.crown.z));
    this.pitches = [
      [LIGHTS.board + 0.24, this.from.pitch],
      [thrown(1), 0.0],
      [thrown(BREAKERS - 1), 0.02],
      [LIGHTS.column + 0.4, rise],
      [LIGHTS.back, rise],
      [LIGHTS.end, 0],
    ];

    // The Commons' lamps, as they strike away from the doorway.
    const C = ZONES.commons;
    this.banks = [C.x0 + 7.5, C.x0 + 11.5, C.x0 + 15.5, C.x0 + 19.5].flatMap((x, i) => {
      // As high as the doorway lets them be seen, so that all four go away through it.
      const far = x - eye.x;
      return [-1, 1].map((side) => ({ at: LIGHTS.march + 0.17 * i, p: new THREE.Vector3(x, Math.min(8.2, eye.y + 0.14 * far), STATUS_COLUMN.z - 0.3 + side * (1.9 + 0.55 * i)) }));
    });

    const { air } = stage;
    const beam = (i: number, x: number, y: number, z: number, from: number, spread: number, color: THREE.Color) => {
      const b = air.beams[i];
      b.at.set(x, y, z);
      b.to.set(x, 0.02, z);
      b.from = from;
      b.spread = spread;
      b.color.copy(color);
    };
    beam(0, E.x0 + 5, 4.6, 19, 0.25, 1.5, WHITE);
    beam(1, E.x0 + 5, 4.6, 25, 0.25, 1.5, WHITE);
    beam(2, C.x0 + 4.4, 7.4, 22.6, 0.4, 1.9, WHITE);
    beam(3, C.x0 + 9.6, 7.4, 21.2, 0.4, 1.9, WHITE);

    this.cues = [
      {
        at: LIGHTS.board,
        run: () => {
          CinemaSounds.breaker(0, -0.1);
          on.board();
          stage.rig.hit(0.22, { pitch: 0.18, z: 0.3 });
        },
      },
      { at: LIGHTS.row, run: () => CinemaSounds.surge(LIGHTS.surge - LIGHTS.row) },
      ...this.breakers.map((p, i) => ({ at: thrown(i), run: () => this.throwOne(p, i) })),
      {
        at: LIGHTS.surge,
        run: () => {
          motion.requestFlash();
          stage.rig.hit(0.5, { pitch: 0.62, z: 0.7 });
        },
      },
      // The column whole, and a moment to see it, before the level's card comes over it.
      { at: LIGHTS.back, run: on.done },
      ...[0, 1, 2, 3].map((i) => ({ at: LIGHTS.march + 0.17 * i, run: () => CinemaSounds.lampBank(i / 3, 0.1 - 0.05 * i) })),
    ].sort((a, b) => a.at - b.at);
  }

  private throwOne(p: THREE.Vector3, i: number): void {
    CinemaSounds.breaker((i + 1) / BREAKERS, -0.4 + 0.16 * i);
    this.stage.sparks.burst({ at: p, toward: new THREE.Vector3(0.2, 0.1, 1), spread: 0.8, count: Math.round((this.stage.low ? 10 : 26) * (1 + 0.28 * i)), speed: [0.6, 3.2 + 0.5 * i], life: [0.35, 1.0], size: 0.0075, scatter: 0.16, hue: 0.2 });
    this.stage.rig.hit(0.08 + 0.025 * i);
  }

  frame(t: number, dt: number): void {
    const { scene, stage } = this;
    const { player, camera } = scene;
    while (this.cue < this.cues.length && t >= this.cues[this.cue].at) this.cues[this.cue++].run();
    const lit = t >= LIGHTS.surge;

    // The ship's lamps: a step up with each breaker, and all the way at the last.
    if (!this.full) {
      let level = 0;
      for (let i = 0; i < BREAKERS; i++) level += (STEPS[i] - (STEPS[i - 1] ?? 0)) * smooth((t - thrown(i)) / 0.09);
      level += (1 - level) * smooth((t - LIGHTS.surge) / 0.1);
      scene.power.setMix('emergency', 'full', level);
      if (t >= LIGHTS.surge + 0.1) {
        this.full = true;
        this.on.full();
        // The board's lamp is done; its light goes out into the Commons.
        if (this.board) stage.douse(this.board);
        this.board = null;
        this.hall = stage.lamp(this.crown.x - 1.3, 1.7, this.crown.z, 0x6ff0cc, 10, 'commons');
      }
    }
    this.on.column(range(t, LIGHTS.column, LIGHTS.column + LIGHTS.columnFor));

    // Lamps, and what they do to the air.
    if (this.board) this.board.intensity = 30 * smooth((t - LIGHTS.board) / 0.08) * (0.55 + 0.45 * decay(t, LIGHTS.board, 4));
    // Each breaker: an arc in the lens, bigger down the row, and then its cabinet's own green lamp, which stays.
    let latest = 0;
    this.breakers.forEach((p, i) => {
      const at = thrown(i);
      if (t >= at) latest = i;
      const k = decay(t, at, 7);
      const kept = t >= at ? 0.8 * (1 - 0.7 * range(t, LIGHTS.surge, LIGHTS.surge + 0.4)) : 0;
      _c.copy(TEAL).lerp(ARC, k);
      _p.set(p.x, mix(2.27, p.y, k), p.z);
      stage.flares.set(i, _p, _c, (1.1 + 0.16 * i) * k * (0.8 + 0.2 * drift(t * 24, i)) + kept, 0.16 + (0.42 + 0.08 * i) * k, (1.2 + 0.35 * i) * k);
    });
    // Their light goes along the wall with them, and only ever climbs.
    let climbed = 0;
    for (let i = 0; i < BREAKERS; i++) climbed += smooth((t - thrown(i)) / 0.09) / BREAKERS;
    this.row.x = mix(this.row.x, this.breakers[latest].x + 0.4, 1 - Math.exp(-dt * 9));
    this.row.intensity = 78 * climbed * (1 - 0.8 * range(t, LIGHTS.surge, LIGHTS.surge + 0.5));
    const { air } = stage;
    const after = t - LIGHTS.surge;
    const glow = lit ? 0.34 + 0.9 * Math.exp(-after * 2.2) : 0;
    air.beams[0].level = air.beams[1].level = glow * 0.14 * smooth(after / 0.08);
    air.beams[2].level = lit ? smooth((t - this.banks[0].at) / 0.12) * (0.85 + 0.8 * decay(t, this.banks[0].at, 1.6)) : 0;
    air.beams[3].level = lit ? smooth((t - this.banks[4].at) / 0.12) * (0.85 + 0.8 * decay(t, this.banks[4].at, 1.6)) : 0;
    air.ambient.setRGB(0.05, 0.048, 0.042).multiplyScalar(glow);
    air.drift.set(0.05, 0.02 + 0.4 * Math.exp(-Math.max(after, 0) * 2) * (lit ? 1 : 0), 0.02);

    this.banks.forEach((b, i) => stage.flares.set(BREAKERS + i, b.p, WHITE, t < b.at ? 0 : 0.3 + 2.6 * decay(t, b.at, 3), 0.3 + 0.2 * decay(t, b.at, 3), 0.3 + 2.8 * decay(t, b.at, 3)));
    const crown = range(t, LIGHTS.column + 0.1, LIGHTS.column + LIGHTS.columnFor);
    const rung = crown > 0 ? smooth(crown * 1.4) * (0.7 + 1.5 * decay(t, LIGHTS.column + LIGHTS.columnFor, 2.4)) : 0;
    stage.flares.set(14, this.crown, TEAL, rung * 0.34, 0.3, 1.5 * rung);
    if (this.hall) this.hall.intensity = 6 * smooth(crown * 1.4);

    // The view.
    const still = motion.reduced;
    const u = clamp01((t - LIGHTS.back) / (LIGHTS.end - LIGHTS.back));
    player.yaw = track(t, this.yaws);
    player.pitch = track(t, this.pitches);
    player.rig.rotation.set(0, player.yaw, 0);
    const push = smooth(range(t, LIGHTS.column - 0.1, LIGHTS.back - 0.1)) * (1 - smooth(u));
    // From wherever a jump or a crouch had the eye to the height of someone standing.
    camera.position.set(0, STANDING + (this.from.eye - STANDING) * (1 - smooth(t / 0.6)), -0.35 * push);
    camera.rotation.set(player.pitch, 0, 0);
    stage.rig.handheld = t < LIGHTS.back - 0.6 ? 0.45 : 0;
    if (!lit) stage.rig.rumble(0.34 * range(t, LIGHTS.row, LIGHTS.surge));

    const { screen } = stage;
    // Eyes that have been in the dark: too bright, and then used to it.
    screen.blend(CINE.dazzle, lit ? 0.92 * Math.exp(-after / 0.8) * smooth(after / 0.05) : 0);
    const night = 1 - smooth(range(t, LIGHTS.surge - 0.1, LIGHTS.surge + 0.07));
    if (night > 0) lerpGrade(screen.grade, CINE.blackout, night, screen.grade);
    // It stays a little brighter than the ship is played in, to the end: the light has come back for good.
    screen.grade.vignette *= 1 - 0.14 * push;
    if (lit) screen.grade.exposure *= 1 + 0.42 * smooth(after / 0.3);
    const fx = screen.fx.uniforms;
    if (!still) {
      fx.uShock.value.set(0.5, 0.52, after * 1.5, lit && after < 1 ? 0.018 * Math.exp(-after * 3.4) : 0);
      fx.uShockWidth.value = 0.12 + 0.1 * Math.max(after, 0);
      fx.uChroma.value = lit ? 0.005 * Math.exp(-after * 9) : 0;
    }
    stage.frame(dt, still ? 62 : 62 - 32 * push + (lit ? 4 * Math.exp(-after * 5) : 0));
  }

  /** Where control is handed over: facing the doorway, at the player's own height. */
  finish(): void {
    const { player, camera } = this.scene;
    player.yaw = -Math.PI / 2;
    player.pitch = 0;
    player.rig.rotation.set(0, player.yaw, 0);
    camera.position.set(0, STANDING, 0);
    camera.rotation.set(0, 0, 0);
    this.stage.release(1.1);
  }
}
