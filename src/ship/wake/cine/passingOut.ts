import * as THREE from 'three';
import { AudioSystem } from '../../../audio/AudioSystem';
import { CinemaSounds } from '../../../audio/cinemaSounds';
import { ShipSounds } from '../../../audio/shipSounds';
import { CINE } from '../../../cinema/grades';
import { mix, range, smooth, track } from '../../../cinema/timing';
import { PASSING_OUT as P, PROLOGUE } from '../../../content/tuning';
import { motion } from '../../../motion';
import type { ShipInteriorScene } from '../../ShipInteriorScene';
import type { Fixture } from '../../interior/zoneKit';
import type { Pose } from '../WakeDirector';
import type { Memory } from './memory';
import type { ShipStage } from './shipStage';

/** How far the lids are open. They fight it to the end. */
const LIDS = [[0, 1], [0.8, 1], [1.15, 0.5], [1.5, 0.92], [P.KNEEL - 0.05, 0.62], [P.KNEEL + 0.25, 0.22], [P.KNEEL + 0.75, 0.78], [P.FALL, 0.6], [P.FLOOR, 0.12], [P.FLOOR + 0.55, 0.56], [P.FLOOR + 1.3, 0.42], [P.FLOOR + 1.75, 0.16], [P.FLOOR + 2.3, 0.4], [P.BLACK - 0.15, 0]] as const;
/** How high the eye is: on the feet, on the knees, on the deck. */
const EYE = (stood: number) => [[0, stood], [P.KNEES - 0.3, stood - 0.07], [P.KNEEL, P.KNEEL_EYE], [P.KNEEL + 0.45, P.KNEEL_EYE + 0.05], [P.FALL, P.KNEEL_EYE - 0.12], [P.FLOOR, P.FLOOR_EYE], [P.BLACK, P.FLOOR_EYE]] as const;
/** How far under they are, for what they hear. */
const UNDER = [[0, 0], [P.KNEES, 0.42], [P.KNEEL + 0.8, 0.36], [P.FLOOR, 0.62], [P.BLACK, 1]] as const;

/**
 * Passing out at the second sealed bulkhead, from inside the eyes, and what comes of it (the story bible's twist): the
 * view swims and closes in, the sound goes, the heart does not; the knees, and then the deck. Black. One hard, short
 * look at a hand on a lever and a clock, which nobody explains. Black again; and the white sky, coming up slowly.
 *
 * One clock, in seconds. Nothing in it brightens the whole picture quickly but once: the white is a fade of a second
 * and a half, and the look at the lever is of a dark place.
 */
export class PassingOut {
  static readonly SECONDS = P.WHITE + PROLOGUE.WHITE_UP + PROLOGUE.WHITE_HOLD;
  /** The white, over everything: the caller's to take away. */
  readonly wash = document.createElement('div');
  private readonly scene: ShipInteriorScene;
  private readonly stage: ShipStage;
  private readonly memory: Memory;
  private readonly from: Pose;
  private readonly eye: ReturnType<typeof EYE>;
  private readonly cues: { at: number; run: () => void }[];
  private readonly hear: (k: number) => void;
  private cue = 0;
  private there = false;
  private glow: Fixture | null = null;
  /** For the tests: whether what is on the screen now is the look at the lever, or nothing at all. */
  showing: 'eyes' | 'black' | 'memory' | 'white' = 'eyes';

  /** `says`: one of ORION's last two lines. `hear`: how loud the signal is. */
  constructor(scene: ShipInteriorScene, stage: ShipStage, memory: Memory, from: Pose, says: (line: 'stay' | 'mayday') => void, hear: (k: number) => void) {
    this.scene = scene;
    this.stage = stage;
    this.memory = memory;
    this.from = from;
    this.eye = EYE(from.eye);
    this.hear = hear;
    stage.begin();
    this.wash.className = 'white-sky';
    document.body.appendChild(this.wash);
    const drop = (hard: number) => {
      ShipSounds.bodyFall(hard);
      if (!motion.reduced) stage.rig.hit(0.2 + 0.25 * hard, { pitch: -0.35 * hard, y: -0.5 * hard, roll: 0.3 * hard });
    };
    this.cues = [
      { at: 0.05, run: () => CinemaSounds.heartbeat(6, 0.72) },
      { at: 0.3, run: () => ShipSounds.effortBreath() },
      { at: P.STAY, run: () => says('stay') },
      { at: P.KNEEL - 0.08, run: () => drop(0.6) },
      { at: P.FLOOR - 0.06, run: () => drop(1) },
      { at: P.FLOOR + 0.15, run: () => CinemaSounds.heartbeat(4, 0.98) },
      { at: P.MAYDAY, run: () => says('mayday') },
      { at: P.BLACK + 0.1, run: () => this.goThere() },
      { at: P.FLICKER, run: () => ShipSounds.remembered(P.FLICKER_SECONDS) },
      { at: P.WHITE, run: () => ShipSounds.whiteSky(PROLOGUE.WHITE_UP + 0.15) },
    ];
  }

  /** Under the black: the Bridge, twenty metres off, and the hand on the lever. */
  private goThere(): void {
    const { player, camera } = this.scene;
    this.there = true;
    const [x, y, z] = P.MEMORY.EYE;
    const [lx, ly, lz] = P.MEMORY.LOOK;
    const yaw = Math.atan2(x - lx, z - lz);
    player.teleport(new THREE.Vector3(x, 0, z), yaw);
    player.rig.rotation.set(0, yaw, 0);
    camera.position.set(0, y, 0);
    camera.rotation.set(Math.atan2(ly - y, Math.hypot(lx - x, lz - z)), 0, motion.reduced ? 0 : -0.1);
    this.memory.group.visible = true;
    // What that hand has done, on every screen before it.
    this.scene.ship.bridge.setHelm(0);
    const { clock } = this.memory;
    this.glow = this.stage.lamp(clock.x - 0.1, clock.y + 0.28, clock.z + 0.42, 0xff6a48, 3.4, 'bridge');
    this.glow.intensity = 1.5;
    this.stage.lamp(x - 0.9, 2.3, z - 0.9, 0x6f9fd8, 5, 'bridge').intensity = 2.6;
  }

  frame(t: number, dt: number): void {
    const { scene, stage, from } = this;
    const { player, camera } = scene;
    while (this.cue < this.cues.length && t >= this.cues[this.cue].at) this.cues[this.cue++].run();
    const { screen } = stage;
    const u = screen.fx.uniforms;
    u.uDouble.value.set(0, 0);
    u.uBlur.value = 0;
    u.uLids.value.set(1, 0.34);

    if (!this.there) {
      this.showing = t < P.BLACK ? 'eyes' : 'black';
      const calm = motion.reduced;
      const swim = smooth(range(t, 0, 1.5));
      const fall = smooth(range(t, P.FALL, P.FLOOR));
      const down = smooth(range(t, P.KNEES, P.KNEEL));
      camera.position.y = calm ? mix(from.eye, P.FLOOR_EYE + 0.5, smooth(range(t, P.KNEES, P.FLOOR))) : track(t, this.eye);
      const sway = calm ? 0 : swim * (1 - fall);
      // The deck goes one way, the head after it; and at the end the whole of it is on its side.
      const yaw = from.yaw + 0.14 * sway * Math.sin(t * 1.05) + (calm ? 0 : 0.42 * fall);
      const pitch = mix(from.pitch, -0.34, down) + 0.06 * sway * Math.sin(t * 1.7 + 0.8) + (calm ? 0 : 0.42 * fall);
      const roll = 0.085 * sway * Math.sin(t * 1.35) + (calm ? 0 : -1.12 * fall);
      const forward = calm ? 0 : 0.12 * down + 0.2 * fall;
      player.rig.position.x = from.x - Math.sin(from.yaw) * forward + Math.cos(from.yaw) * 0.26 * fall * (calm ? 0 : 1);
      player.rig.position.z = from.z - Math.cos(from.yaw) * forward - Math.sin(from.yaw) * 0.26 * fall * (calm ? 0 : 1);
      player.yaw = yaw;
      player.pitch = pitch;
      player.rig.rotation.set(0, yaw, 0);
      camera.rotation.set(pitch, 0, roll);

      const lids = calm ? 1 : track(t, LIDS);
      u.uLids.value.set(lids >= 0.999 ? 1 : lids, 0.34);
      const waves = 0.5 + 0.5 * Math.sin(t * 2.3 - 0.7);
      u.uBlur.value = calm ? 0.006 * swim : swim * (0.004 + 0.011 * waves * waves) + 0.012 * smooth(range(t, P.FLOOR, P.BLACK));
      if (!calm) u.uDouble.value.set(0.016 * swim * Math.sin(t * 1.9), 0.005 * swim * Math.sin(t * 1.3 + 0.5));
      u.uFade.value = calm ? smooth(range(t, P.MAYDAY, P.BLACK)) : smooth(range(t, P.BLACK - 0.6, P.BLACK - 0.1));
      screen.blend(CINE.waking, 0.5 * swim);
      screen.grade.exposure *= mix(1, 0.62, smooth(range(t, P.FLOOR, P.BLACK)));
      screen.grade.vignette *= 1 - 0.82 * smooth(range(t, 0.2, P.FLOOR)) * (0.86 + 0.14 * Math.sin(t * 8.7));
      AudioSystem.muffle(track(t, UNDER));
      this.hear(mix(0.7, 0.35, range(t, 0, P.BLACK)));
    } else {
      const since = t - P.FLICKER;
      const seen = since >= 0 && since < P.FLICKER_SECONDS;
      this.showing = seen ? 'memory' : t >= P.WHITE ? 'white' : 'black';
      u.uFade.value = seen ? 0 : 1;
      // Out of focus, and never still.
      u.uBlur.value = 0.0085;
      if (!motion.reduced) u.uDouble.value.set(0.007 * Math.sin(t * 31), 0.004 * Math.cos(t * 27));
      screen.blend(CINE.struck, 0.7);
      screen.grade.exposure *= 0.95;
      screen.grade.vignette *= 0.5;
      if (this.glow) this.glow.intensity = seen ? 1.5 + 0.7 * Math.sin(since * 60) : 1.5;
      if (since >= P.FLICKER_SECONDS) this.memory.group.visible = false;
      const up = range(t, P.WHITE, P.WHITE + PROLOGUE.WHITE_UP);
      AudioSystem.muffle(seen ? 0 : 0.5 * (1 - up));
      this.hear(since < 0 ? 0.25 : 0.35 + 0.95 * smooth(up));
      this.wash.style.opacity = smooth(up).toFixed(3);
    }
    stage.frame(dt);
  }

  /** The picture as it was, under the white. */
  end(): void {
    this.memory.group.visible = false;
    this.stage.end();
    this.scene.camera.rotation.z = 0;
    AudioSystem.muffle(0);
  }
}
