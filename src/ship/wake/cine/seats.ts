import * as THREE from 'three';
import { CINE } from '../../../cinema/grades';
import { clamp01, smooth, track } from '../../../cinema/timing';
import { CinemaSounds } from '../../../audio/cinemaSounds';
import type { ShipInteriorScene } from '../../ShipInteriorScene';
import type { ShipStage } from './shipStage';
import type { Fixture } from '../../interior/zoneKit';
import type { ZoneId } from '../../interior/shipLayout';

export interface SeatPose {
  x: number;
  z: number;
  eye: number;
  yaw: number;
  pitch: number;
}

/** What a seat looks out on, for the two that have a window: how the room's light gives way to it, or comes back from it. */
export interface WindowLight {
  /** A light through the glass, or on the desk: where, what colour, how strong at its most. */
  at: THREE.Vector3;
  color: number;
  strength: number;
  zone: ZoneId;
  /** What else is out there comes up and goes down with it. */
  sky?: (k: number) => void;
}

/**
 * Taking a seat, or leaving one, as a body does it: the head goes first and the rest follows it round;
 * a look down at what is being sat on; the weight dropped the last of the way, past the cushion and
 * back up on it. Rising is slower to begin: up and toward whatever is beyond the glass, and only then
 * round, at a speed the eye can follow. It ends exactly on `to`, at rest.
 */
export class SeatMove {
  readonly seconds: number;
  private readonly scene: ShipInteriorScene;
  private readonly stage: ShipStage;
  private readonly from: SeatPose;
  private readonly to: SeatPose;
  private readonly via: { x: number; z: number };
  private readonly yawBy: number;
  private readonly sitting: boolean;
  private down = false;
  /** Something to run part of the way through. */
  private cue: { at: number; run: () => void } | null;
  private readonly lamp: Fixture | null = null;
  private readonly glow: number = 0;
  private readonly pane: number;
  private readonly sky: ((k: number) => void) | undefined;

  constructor(scene: ShipInteriorScene, stage: ShipStage, to: SeatPose, via: { x: number; z: number } | null, sitting: boolean, seconds: number, light: WindowLight | null = null, cue: { at: number; run: () => void } | null = null) {
    this.scene = scene;
    this.stage = stage;
    this.cue = cue;
    this.to = to;
    this.sitting = sitting;
    this.seconds = seconds;
    const { player, camera } = scene;
    const p = player.rig.position;
    this.from = { x: p.x, z: p.z, eye: camera.position.y, yaw: player.yaw, pitch: player.pitch };
    this.via = via ?? { x: (p.x + to.x) / 2, z: (p.z + to.z) / 2 };
    this.yawBy = THREE.MathUtils.euclideanModulo(to.yaw - player.yaw + Math.PI, Math.PI * 2) - Math.PI;
    stage.begin();
    this.pane = scene.ship.kit.glass.opacity;
    if (light) {
      this.lamp = stage.lamp(light.at.x, light.at.y, light.at.z, light.color, 9, light.zone);
      this.glow = light.strength;
      this.sky = light.sky;
    }
  }

  frame(t: number, dt: number): void {
    const { scene, from, to, via, sitting } = this;
    const { player, camera } = scene;
    const k = clamp01(t / this.seconds);
    // The body: under way a moment after the head, and still before the chair has stopped giving.
    if (this.cue && t >= this.cue.at) {
      this.cue.run();
      this.cue = null;
    }
    const e = sitting ? smooth(k / 0.9) : smooth((k - 0.3) / 0.7);
    const u = 1 - e;
    player.rig.position.x = u * u * from.x + 2 * u * e * via.x + e * e * to.x;
    player.rig.position.z = u * u * from.z + 2 * u * e * via.z + e * e * to.z;
    const head = sitting ? smooth(k / 0.76) : smooth((k - 0.26) / 0.74);
    player.yaw = from.yaw + this.yawBy * head;

    const drop = to.eye - from.eye;
    if (sitting) {
      // Down the last of the way like a weight let go, and past the cushion: it gives, and comes back.
      const at = 0.72;
      const fall = clamp01((k - 0.4) / (at - 0.4));
      const after = Math.max(0, k - at) * this.seconds;
      const give = after > 0 ? -0.05 * Math.exp(-after * 7.5) * Math.sin(after * 15) : 0;
      camera.position.y = from.eye + drop * (fall * fall * (1.6 - 0.6 * fall)) + give * (1 - smooth((k - 0.93) / 0.07));
      player.pitch = track(k, [[0, from.pitch], [0.42, to.pitch - 0.24], [at, to.pitch - 0.1], [1, to.pitch]]);
      if (!this.down && k >= at) {
        this.down = true;
        CinemaSounds.settle();
        this.stage.rig.hit(0.2, { roll: 0.09 });
      }
    } else {
      camera.position.y = from.eye + drop * track(k, [[0, 0], [0.1, -0.04], [0.5, 1.03], [1, 1]]);
      player.pitch = track(k, [[0, from.pitch + 0.05], [0.3, 0.03], [0.62, -0.06], [1, to.pitch]]);
    }
    player.rig.rotation.set(0, player.yaw, 0);
    // A step's sway on the way, and a lean into the turn.
    const walking = Math.sin(Math.PI * e);
    camera.position.x = Math.sin(k * Math.PI * 3) * 0.018 * walking;
    // Rising, the weight goes toward the glass first.
    camera.position.z = sitting ? 0 : -0.16 * Math.sin(Math.PI * clamp01(k / 0.5));
    camera.rotation.set(player.pitch, 0, -this.yawBy * 0.035 * Math.sin(Math.PI * head) + Math.sin(k * Math.PI * 3) * 0.008 * walking);
    this.stage.rig.handheld = 0.35 * walking;
    // The eye going out through the glass, or coming back in from it.
    const out = this.lamp ? (sitting ? smooth(k * 1.3) : 1 - smooth((k - 0.45) / 0.55)) : 0;
    if (this.lamp) this.lamp.intensity = this.glow * out;
    this.stage.screen.blend(CINE.seat, out);
    if (this.lamp) {
      this.scene.sky.setBrightness(1 + 1.3 * out);
      // A pane seen through from close to is not seen.
      this.scene.ship.kit.glass.opacity = this.pane * (1 - 0.85 * smooth(out * 1.8));
    }
    this.sky?.(out);
    this.stage.frame(dt);
    if (k >= 1) {
      // Kept, sitting down to a window: what follows is a fade to the flight.
      if (!sitting || !this.lamp) this.stage.end();
      camera.position.x = 0;
      camera.position.z = 0;
      camera.position.y = to.eye;
      camera.rotation.set(to.pitch, 0, 0);
      player.pitch = to.pitch;
    }
  }
}
