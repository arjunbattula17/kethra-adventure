import * as THREE from 'three';
import { CINE } from '../../../cinema/grades';
import { clamp01, decay, mix, range, smooth } from '../../../cinema/timing';
import { CinemaSounds } from '../../../audio/cinemaSounds';
import { motion } from '../../../motion';
import type { ShipInteriorScene } from '../../ShipInteriorScene';
import type { Fixture } from '../../interior/zoneKit';
import type { ShipStage } from './shipStage';

/**
 * The pilot's seat (DECISIONS D-50, D-62): the part of the finale aboard, in seconds from the seat's
 * springs coming to rest.
 *
 *  - the helm's three screens wake one after another, and light the desk, the glass and the dark;
 *  - a breath: the view settles back into the chair, and the sky beyond the canopy comes up;
 *  - the push: forward over the desk, faster and faster, the lens opening, through the glass (the
 *    picture bends as it passes) and out. It is at full speed when GameFlow cuts to the outside, and the
 *    last shot takes up from there at the same speed.
 */
const BEATS = { screens: [0.12, 0.46, 0.8], breath: 1.25, push: 1.75, glass: 3.4, end: 3.5 } as const;
/** Where each screen stands: the helm wakes from the pilot's right (zones/bridge.ts). */
const ACROSS = [1.15, 0, -1.15];
const GREEN = new THREE.Color(0.28, 1, 0.74);

export class HelmScene {
  static readonly seconds = BEATS.end;
  private readonly scene: ShipInteriorScene;
  private readonly stage: ShipStage;
  private readonly from: { z: number; eye: number; pitch: number };
  private readonly glow: Fixture;
  private readonly screens: THREE.Vector3[];
  private readonly ghosts: THREE.Vector3[];
  private readonly cues: { at: number; run: () => void }[];
  private cue = 0;
  private readonly tint: number;

  constructor(scene: ShipInteriorScene, stage: ShipStage) {
    this.scene = scene;
    this.stage = stage;
    const { player, camera } = scene;
    const { canopy } = scene.ship.bridge;
    this.tint = scene.ship.kit.glass.opacity;
    this.from = { z: player.rig.position.z, eye: camera.position.y, pitch: player.pitch };
    stage.begin();
    this.glow = stage.lamp(canopy.x, 1.72, canopy.z + 1.45, 0x54f0bc, 6.5, 'bridge');
    this.screens = ACROSS.map((x) => new THREE.Vector3(canopy.x + x, 1.34, canopy.z + 0.46));
    // Their reflections, hanging in the glass beyond them.
    this.ghosts = ACROSS.map((x) => new THREE.Vector3(canopy.x + x * 1.12, 2.25, canopy.z + 0.12));
    const b = stage.air.beams[0];
    b.at.set(canopy.x, 1.2, canopy.z + 0.5);
    b.to.set(canopy.x, 2.7, canopy.z + 2.2);
    b.from = 1.1;
    b.spread = 0.7;
    b.color.copy(GREEN);
    this.cues = [
      ...BEATS.screens.map((at, i) => ({
        at,
        run: () => {
          CinemaSounds.screen(i, ACROSS[i] * 0.5);
          stage.rig.hit(0.08);
        },
      })),
      { at: BEATS.push, run: () => CinemaSounds.throughGlass(BEATS.glass - BEATS.push) },
      { at: BEATS.glass, run: () => stage.rig.hit(0.45, { pitch: -0.16, roll: 0.14 }) },
    ];
  }

  /** The sky the last shot will have, brought up beyond the glass as the cabin's own light goes. */
  beyond(sky: { mesh: THREE.Object3D; show(k: number): void }): void {
    this.sky = sky;
    this.scene.scene.add(sky.mesh);
  }
  private sky: { mesh: THREE.Object3D; show(k: number): void } | null = null;
  private skyFrom = -1;

  frame(t: number, dt: number): void {
    const { scene, stage, from } = this;
    const { player, camera } = scene;
    const { canopy, setHelm } = scene.ship.bridge;
    while (this.cue < this.cues.length && t >= this.cues[this.cue].at) this.cues[this.cue++].run();
    const on = BEATS.screens.map((at) => smooth((t - at) / 0.12));
    setHelm(BEATS.screens.filter((at) => t >= at).length / 3);
    const lit = (on[0] + on[1] + on[2]) / 3;

    // The view: back into the chair, then forward, gathering speed to the cut and past it.
    const still = motion.reduced;
    const breath = smooth(range(t, BEATS.breath, BEATS.push + 0.1));
    // Past its end it goes on at the speed it has, dying away, until the outside is there to cut to.
    const over = Math.max(0, t - BEATS.end);
    const p = still ? 0 : Math.max(0, Math.min(t, BEATS.end) + 0.5 * (1 - Math.exp(-over)) - BEATS.push) / (BEATS.glass - BEATS.push);
    const calm = Math.exp(-over * 4);
    // Never quite still: a slow creep toward the desk while the screens wake.
    const creep = still ? 0 : smooth(range(t, 0, BEATS.push));
    const e = p * p * (0.55 + 0.45 * p);
    const gone = clamp01(e);
    player.rig.position.z = from.z + (still ? 0 : (0.09 * breath - 0.13 * creep) * (1 - gone)) + (canopy.z + 0.02 - from.z) * e;
    camera.position.y = mix(from.eye, canopy.y, smooth(range(p, 0.08, 0.72)));
    player.pitch = from.pitch * (1 - gone) - 0.02 * breath * (1 - gone);
    camera.position.x = camera.position.z = 0;
    camera.rotation.set(player.pitch, 0, 0);
    stage.rig.handheld = 0.3 + 0.3 * gone;
    if (p > 0) stage.rig.rumble(0.45 * gone * calm);
    // The pane's own tint goes as it is come up to, not all at once behind the lens.
    scene.ship.kit.glass.opacity = this.tint * (1 + 0.7 * smooth(range(p, 0.3, 0.75))) * (1 - smooth(range(p, 0.8, 0.98)));

    // The screens' light: on the desk and the frames, on the glass, and in the air over them.
    this.glow.intensity = 2.6 * lit * (1 - 0.7 * gone);
    this.screens.forEach((at, i) => {
      const k = on[i] * (0.1 + 0.9 * decay(t, BEATS.screens[i], 5)) * (1 - gone);
      stage.flares.set(i, at, GREEN, 0.42 * k, 0.5, 1.6 * k, 0.3);
      _ghost.copy(this.ghosts[i]);
      _ghost.x += ACROSS[i] * 0.9 * gone;
      _ghost.y += 0.5 * gone;
      stage.flares.set(i + 3, _ghost, GREEN, 0.16 * on[i] * (1 - smooth((gone - 0.55) / 0.4)), 0.42, 1.1);
    });
    stage.air.beams[0].level = 0.05 * lit * (1 - gone);
    stage.air.ambient.setRGB(0.006, 0.02, 0.016).multiplyScalar(lit * (1 - gone));

    const { screen } = stage;
    const u = screen.fx.uniforms;
    screen.blend(CINE.helm, smooth(range(t, 0, 0.9)));
    // Out of the cabin's light the eye opens to the stars.
    screen.grade.exposure += 0.5 * gone;
    if (!still) {
      const out = t - BEATS.glass;
      u.uCentre.value.set(0.5, 0.5);
      u.uZoom.value = 0.2 * gone * gone * calm;
      u.uChroma.value = 0.02 * gone * gone + (out > 0 ? 0.03 * Math.exp(-out * 7) : 0);
      u.uShock.value.set(0.5, 0.5, 0.06 + Math.max(out, 0) * 3.4, out > 0 ? 0.17 * smooth(out / 0.05) * Math.exp(-out * 5) : 0);
      u.uShockWidth.value = 0.16;
      if (out > 0) u.uGlow.value.setRGB(0.2, 0.34, 0.38).multiplyScalar(smooth(out / 0.05) * Math.exp(-out * 7));
    }
    stage.frame(dt, still ? 62 : 62 - (3 * creep + 2 * breath) * (1 - gone) + 26 * gone * gone);
    if (this.sky) {
      if (this.skyFrom < 0) this.skyFrom = t;
      this.sky.show(smooth(range(t, this.skyFrom, this.skyFrom + 1.6)));
      camera.getWorldPosition(this.sky.mesh.position);
    }
  }
}

const _ghost = new THREE.Vector3();
