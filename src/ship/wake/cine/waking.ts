import * as THREE from 'three';
import { CINE } from '../../../cinema/grades';
import { clamp01, drift, mix, range, smooth, swell, track } from '../../../cinema/timing';
import { CinemaSounds } from '../../../audio/cinemaSounds';
import { WAKE } from '../../../content/tuning';
import type { ShipInteriorScene } from '../../ShipInteriorScene';
import type { Fixture } from '../../interior/zoneKit';
import { AFT_WALL, WAKE_SPOT, portal } from '../../interior/shipLayout';
import type { ShipStage } from './shipStage';

/** How far the lids are open: a crack, shut, a slow blink, a quicker one, and clear. */
const LIDS = [[0.25, 0], [0.62, 0.3], [0.84, 0.24], [1.02, 0.02], [1.16, 0.02], [1.52, 0.5], [1.74, 0.08], [2.12, 0.74], [2.5, 1]] as const;
/** The strain of getting up squeezes them once more. */
const STRAIN = [[WAKE.BODY + 0.35, 0], [WAKE.BODY + 0.62, 1], [WAKE.BODY + 0.8, 1], [WAKE.BODY + 1.25, 0]] as const;
/** When a breath goes out, and for how long: it shows in the cold (ShipSounds.heavyBreath, effortBreath). */
const BREATHS = [[1.45, 1.2], [4.1, 0.6], [WAKE.BODY + 0.5, 1.0], [7.1, 0.6]] as const;

/** When the scene's lights go from one side of the room to another: out just before, and up again after. */
const TURNS = [(WAKE.CONSOLE + WAKE.DOORS) / 2, WAKE.BODY - 0.3, WAKE.STAND - 0.02] as const;
const DIP = { out: 0.24, in: 0.36 } as const;

const COLD = new THREE.Color(0.42, 0.66, 1);
const RED = new THREE.Color(1, 0.16, 0.1);
const LAMP = new THREE.Color(1, 0.84, 0.6);

/**
 * What waking on the deck looks like from inside the eyes (WakeDirector.wake moves the head; DECISIONS
 * D-52, D-62): lids that come up unevenly on a picture that is doubled and out of focus, each clearing on
 * its own clock; cold light through the big window and one red lamp breathing at the far end of the room;
 * the failing lamp overhead, which spits once as the head rolls back under it; and the player's own
 * breath, hanging in the cold.
 */
export class Waking {
  private readonly scene: ShipInteriorScene;
  private readonly stage: ShipStage;
  private readonly window: Fixture;
  private readonly fault: Fixture;
  private readonly overhead = new THREE.Vector3(-0.36, 3.82, -0.267);
  private readonly lamp = new THREE.Vector3(0, 2.38, -5.1);
  /** The one light on the other side of the room: red, over the doors ORION is about to send them to. */
  private readonly alarm = new THREE.Vector3(portal('watchDoor').centre - 2.1, 3.0, AFT_WALL.face - 0.35);
  private aft = false;
  private deck = false;
  private readonly cues: { at: number; run: () => void }[];
  private cue = 0;
  private puff = 0;
  private spat = -10;

  constructor(scene: ShipInteriorScene, stage: ShipStage) {
    this.scene = scene;
    this.stage = stage;
    stage.begin();
    this.window = stage.lamp(0.6, 3.1, -5.9, 0x7db4ff, 13, 'watch');
    this.fault = stage.lamp(0, 2.2, -4.4, 0xff3a24, 11, 'watch');
    this.turn('console');
    const { beams } = stage.air;
    // The window's light, slanting in over the console and down onto the deck.
    beams[0].at.set(-1.9, 3.7, -7.2);
    beams[0].to.set(-0.6, 0.02, -1.4);
    beams[0].from = 0.7;
    beams[0].spread = 0.9;
    beams[0].color.copy(COLD);
    beams[2].at.set(0, 3.8, -0.267);
    beams[2].to.set(0, 0, -0.1);
    beams[2].from = 0.16;
    beams[2].spread = 1.1;
    beams[2].color.copy(LAMP);
    this.cues = [
      { at: 0.02, run: () => CinemaSounds.ringing(3.6) },
      { at: 0.1, run: () => CinemaSounds.heartbeat(6, 0.92) },
      { at: (WAKE.CONSOLE + WAKE.DOORS) / 2 - 0.35, run: () => this.spit() },
      { at: TURNS[0], run: () => this.turn('doors') },
      { at: TURNS[1], run: () => this.turn('deck') },
      { at: WAKE.BODY + 0.35, run: () => this.drip() },
      { at: TURNS[2], run: () => this.turn('console') },
    ];
  }

  /**
   * Turns the scene's lights to the side of the room that is looked at: the console's, or the doors'. Done
   * while neither is in the picture (the ceiling is, or the deck), so nothing is seen to move.
   */
  private turn(to: 'console' | 'doors' | 'deck'): void {
    this.aft = to === 'doors';
    this.deck = to === 'deck';
    const [, cold, , red] = this.stage.air.beams;
    red.color.copy(RED);
    red.from = 0.06;
    cold.color.copy(COLD);
    const { x, z } = portal('watchDoor').axis === 'z' ? { x: portal('watchDoor').centre, z: AFT_WALL.face } : { x: 0, z: AFT_WALL.face };
    if (to === 'deck') {
      // Both low, from either side: they rake along the plates in front of the hands, and the cold one falls through the air there.
      const s = WAKE_SPOT;
      Object.assign(this.fault, { x: s.x + 3.4, y: 0.75, z: s.z + 3.1 });
      Object.assign(this.window, { x: s.x + 3.8, y: 1.0, z: s.z - 3.2 });
      red.at.set(s.x + 5.2, 2.7, s.z + 3.4);
      red.to.set(s.x + 3.2, 0.02, s.z + 0.8);
      red.spread = 0.9;
      cold.at.set(s.x + 5.4, 3.7, s.z - 4.2);
      cold.to.set(s.x + 3.0, 0.02, s.z - 0.2);
      cold.from = 0.5;
      cold.spread = 0.8;
    } else if (to === 'doors') {
      Object.assign(this.fault, { x: this.alarm.x + 0.3, y: this.alarm.y - 0.5, z: this.alarm.z - 1.1 });
      Object.assign(this.window, { x: x + 0.1, y: 1.5, z: z - 0.9 });
      red.at.copy(this.alarm);
      red.to.set(this.alarm.x + 1.3, 0.02, this.alarm.z - 3.6);
      red.spread = 1.7;
      // What cold light there is on that side comes through the doorway, along the deck.
      cold.at.set(x, 1.9, z + 0.5);
      cold.to.set(x - 0.5, 0.05, z - 4.2);
      cold.from = 0.65;
      cold.spread = 0.9;
    } else {
      Object.assign(this.fault, { x: this.lamp.x, y: 2.2, z: -4.4 });
      Object.assign(this.window, { x: 0.6, y: 3.1, z: -5.9 });
      red.at.copy(this.lamp);
      red.to.set(0.3, 1.1, -1.2);
      red.spread = 1.3;
      cold.at.set(2.3, 3.7, -7.2);
      cold.to.set(2.6, 0.02, -1.8);
      cold.from = 0.7;
      cold.spread = 0.9;
    }
  }

  /** A last few sparks, down onto the plates in front of the hand that is pushing up off them. */
  private drip(): void {
    const at = new THREE.Vector3(WAKE_SPOT.x + 1.9, 2.9, WAKE_SPOT.z - 0.25);
    this.stage.sparks.burst({ at, toward: new THREE.Vector3(0, -1, 0), spread: 0.35, count: this.stage.low ? 10 : 26, speed: [0.2, 1.4], life: [0.8, 1.5], size: 0.0045, scatter: 0.1, over: 0.6 });
    CinemaSounds.spit(0.3, 0.3);
  }

  /** The lamp overhead lets go a few sparks, straight down past the eye. */
  private spit(): void {
    this.spat = 0;
    CinemaSounds.spit(-0.1, 0.55);
    this.stage.sparks.burst({ at: this.overhead, toward: new THREE.Vector3(0.1, -1, 0.35), spread: 0.75, count: this.stage.low ? 26 : 60, speed: [0.3, 2.6], life: [0.6, 1.3], size: 0.0045, scatter: 0.12, over: 0.25 });
  }

  /** After the head has been placed for the frame. */
  frame(t: number, dt: number): void {
    const { scene, stage } = this;
    const { camera } = scene;
    while (this.cue < this.cues.length && t >= this.cues[this.cue].at) this.cues[this.cue++].run();
    if (this.spat >= 0) this.spat += dt;
    /** Handing over: on its way back to the light the ship is played in; the rest of the way once the player has control (ShipStage.release). */
    const out = 0.35 * smooth(range(t, WAKE.FACE, WAKE.CONTROL));
    /** Facing the console again: its red lamp is what there is to see, and has the room to itself for a moment. */
    const facing = smooth(range(t, WAKE.STAND + 0.4, WAKE.FACE));

    // The red lamp's blink (the director starts the lamp's own clock with this one), round-shouldered: its light swells in the haze rather than switching.
    let up = 1;
    for (const at of TURNS) up *= 1 - swell(t, at - DIP.out, DIP.out - 0.02, 0.02, DIP.in);
    const beat = (scene.power.stage === 'emergency' ? 1 : 0) * smooth(0.5 + 1.1 * Math.sin(t * Math.PI * 2 * WAKE.LAMP_HZ));
    this.window.intensity = (this.aft ? 9 : 15) * (1 - out) * up;
    this.fault.intensity = (this.deck ? 5 + 8 * beat : this.aft ? 20 * (0.45 + 0.55 * beat) : (7 + 8 * facing) * beat) * (1 - out) * up;
    const { air } = stage;
    air.beams[0].level = 0.3 * (1 - out);
    air.beams[1].level = (this.deck ? 0.42 : 0.24) * (1 - out) * up;
    const spit = this.spat >= 0 ? Math.exp(-this.spat * 4) * (0.6 + 0.4 * drift(t * 24, 3)) : 0;
    air.beams[2].level = (0.16 + 0.05 * drift(t * 7, 6) + 0.6 * spit) * (1 - out);
    air.beams[3].level = (this.deck ? 0.16 + 0.2 * beat : this.aft ? 0.34 + 0.3 * beat : (0.36 - 0.16 * facing) * beat) * (1 - out) * up;
    air.ambient.setRGB(0.012, 0.018, 0.028).multiplyScalar(1 - out);
    stage.flares.set(0, this.overhead, LAMP, 2.2 * spit, 0.35, 1.6);
    stage.flares.set(1, this.aft ? this.alarm : this.lamp, RED, (this.deck ? 0 : 1) * (1.1 - 0.3 * facing) * up * (this.aft ? 0.4 + 0.6 * beat : beat) * (1 - out), 0.34 - 0.12 * facing, 1.5 + 0.6 * facing, 0.2);

    // Breath: a slow cloud out from the mouth, lit by whatever is behind it.
    const breath = BREATHS.find(([at, seconds]) => t >= at && t < at + seconds);
    this.puff -= dt;
    if (breath && this.puff <= 0) {
      this.puff = 0.07;
      camera.updateWorldMatrix(true, false);
      camera.getWorldPosition(_eye);
      camera.getWorldDirection(_look);
      _down.setFromMatrixColumn(camera.matrixWorld, 1).negate();
      _eye.addScaledVector(_look, 1.0).addScaledVector(_down, 0.3);
      const speed = 0.42 + 0.2 * Math.random();
      stage.smoke.add({ x: _eye.x, y: _eye.y, z: _eye.z, vx: _look.x * speed + (Math.random() - 0.5) * 0.12, vy: _look.y * speed + 0.06, vz: _look.z * speed + (Math.random() - 0.5) * 0.12, life: 1.5 + Math.random() * 0.9, from: 0.14, to: 0.95, alpha: 0.5, drag: 1.5, lift: 0.05 });
    }
    stage.smokeLight.setRGB(0.3, 0.38, 0.5).lerp(RED, 0.3 * beat).multiplyScalar(0.85);

    // The eyes. Focus, the two images, and the light all settle on clocks of their own.
    const { screen } = stage;
    const u = screen.fx.uniforms;
    const strain = track(t, STRAIN);
    const lids = track(t, LIDS) * (1 - 0.62 * strain);
    u.uLids.value.set(lids >= 0.999 ? 1 : lids, 0.34);
    const haze = 1 - smooth(range(t, 0.5, 2.7));
    u.uBlur.value = 0.024 * haze * haze + 0.004 * strain + 0.0035 * smooth(range(t, 2.7, 3.0)) * (1 - smooth(range(t, 3.3, 3.8)));
    const cross = 1 - smooth(range(t, 0.9, 3.1));
    u.uDouble.value.set((0.021 + 0.006 * Math.sin(t * 1.7)) * cross, 0.006 * Math.sin(t * 1.1 + 0.6) * cross);
    if (cross < 0.02) u.uDouble.value.set(0, 0);
    // A pulse at the edges of sight, for as long as the heart is heard.
    const pulse = Math.pow(clamp01(0.5 + 0.5 * Math.sin(((t - 0.1) / 0.92) * Math.PI * 2 + 1.2)), 6) * (1 - smooth(range(t, 3.5, 5.6)));
    screen.blend(CINE.waking, 1 - out);
    screen.grade.exposure *= mix(0.55, 1, smooth(range(t, 0.3, 2.4)));
    screen.grade.vignette *= 1 - 0.55 * pulse * (1 - out);
    stage.rig.handheld = t < WAKE.FACE - 0.3 ? 0.7 : 0;
    stage.frame(dt, 62 - 7 * (1 - smooth(range(t, 1.0, WAKE.KNEEL))));
  }
}

const _eye = new THREE.Vector3();
const _look = new THREE.Vector3();
const _down = new THREE.Vector3();
