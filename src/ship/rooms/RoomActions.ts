import * as THREE from 'three';
import type { ShipInteriorScene } from '../ShipInteriorScene';
import type { Settle, Use } from '../interior/zoneKit';
import { InputManager } from '../../core/InputManager';
import { UIManager } from '../../ui/UIManager';
import { orionSays } from '../../ui/orion';
import { t } from '../../content/strings';
import { ShipSounds } from '../../audio/shipSounds';
import { motion, ease } from '../../motion';
import { WakeEyes } from '../wake/WakeEyes';

/** Standing eye height, as PlayerController holds it. */
const EYE = 1.7;
/** Seconds to settle and to get up. */
const DOWN = 0.75;
const UP = 0.55;

interface Pose {
  x: number;
  z: number;
  eye: number;
  yaw: number;
  pitch: number;
}

/**
 * What E does in the rooms nobody has to visit (DECISIONS D-58). Each room names its own uses
 * (zoneKit.ts, Use); this gives them the prompt, ORION's lines and the sitting down. None of it is on
 * the way to the helm: it is there for a player who goes looking, and nothing here changes a beat.
 *
 * Settling (into a seat, over a table, up to a screen) moves the eye there over most of a second and
 * leaves the player to look about. E, or any key that would walk, gets them up again.
 */
export class RoomActions {
  private readonly scene: ShipInteriorScene;
  private readonly unhook: (() => void)[] = [];
  /** How often each use has been pressed, and each group of them. */
  private readonly pressed = new Map<string, number>();
  /** `glides`: this move is the camera's, and `update` sees it through, whatever Reduced motion is switched to meanwhile. */
  private at: { use: Use; to: Settle; from: Pose; k: number; phase: 'down' | 'held' | 'up'; glides: boolean } | null = null;

  /** @param open whether E answers here at all: the ship has power and no cinematic is playing */
  constructor(scene: ShipInteriorScene, open: () => boolean) {
    this.scene = scene;
    for (const use of scene.ship.uses) {
      this.unhook.push(
        scene.interaction.register({
          object: use.target,
          label: t(use.prompt),
          range: use.range ?? 2.6,
          enabled: () => open() && !this.at,
          onInteract: () => this.press(use),
        }),
      );
    }
  }

  /** What the player is settled at, or null. */
  get settled(): string | null {
    return this.at?.phase === 'held' ? this.at.use.id : null;
  }

  private count(key: string): number {
    const n = (this.pressed.get(key) ?? 0) + 1;
    this.pressed.set(key, n);
    return n;
  }

  private press(use: Use): void {
    const n = this.count(use.id);
    const third = use.third && this.count(`group:${use.third.group}`) % 3 === 0;
    if (use.third && third) orionSays(use.third.line);
    else if (use.lines && !use.settle) orionSays(use.lines[Math.min(n, use.lines.length) - 1]);
    if (use.settle) this.settle(use, use.settle);
    else {
      use.press?.();
      if (!use.press) ShipSounds.relay();
    }
  }

  private pose(): Pose {
    const { player, camera } = this.scene;
    return { x: player.rig.position.x, z: player.rig.position.z, eye: camera.position.y, yaw: player.yaw, pitch: player.pitch };
  }

  private place(p: Pose): void {
    const { player, camera } = this.scene;
    player.rig.position.set(p.x, 0, p.z);
    player.yaw = p.yaw;
    player.pitch = p.pitch;
    player.rig.rotation.set(0, p.yaw, 0);
    camera.position.set(0, p.eye, 0);
    camera.rotation.set(p.pitch, 0, 0);
  }

  private settle(use: Use, to: Settle): void {
    const glides = !motion.reduced;
    // Before the pose is read: E in mid-jump or crouched, the move starts from where the eye really is.
    this.scene.player.stop();
    this.at = { use, to, from: this.pose(), k: 0, phase: 'down', glides };
    this.scene.player.enabled = false;
    this.scene.interaction.release();
    if (!glides) this.cut({ ...to }, () => this.arrived());
  }

  /** Reduced motion: there behind a short dissolve, in place of the move. */
  private cut(to: Pose, then: () => void): void {
    const { at } = this;
    void new WakeEyes().dissolve(0.2, () => {
      // A cinematic may have taken the camera in the meantime.
      if (this.at !== at) return;
      this.place(to);
      then();
    }, true);
  }

  private arrived(): void {
    const { use, to } = this.at!;
    const { player } = this.scene;
    player.held = { yaw: to.yaw, reach: to.reach };
    player.enabled = true;
    this.at!.phase = 'held';
    ShipSounds.seat();
    UIManager.setPrompt(t('prompt.settled'));
    use.press?.();
    if (use.lines) orionSays(use.lines[Math.min(this.pressed.get(use.id) ?? 1, use.lines.length) - 1]);
  }

  /** Once a frame, while no cinematic has the camera. */
  update(dt: number): void {
    const { at } = this;
    if (!at) return;
    const { player } = this.scene;
    if (at.phase === 'held') {
      if (!InputManager.wasJustPressed('KeyE') && !player.wantsUp) return;
      player.held = null;
      player.enabled = false;
      UIManager.setPrompt(null);
      const now = this.pose();
      const glides = !motion.reduced;
      this.at = { ...at, from: now, k: 0, phase: 'up', glides };
      if (!glides) this.cut({ ...at.to.stand, eye: EYE, yaw: now.yaw, pitch: 0 }, () => this.risen());
      return;
    }
    if (!at.glides) return;
    at.k = Math.min(1, at.k + dt / (at.phase === 'down' ? DOWN : UP));
    const e = ease.standard(at.k);
    const { from, to } = at;
    const down = at.phase === 'down';
    const x = down ? to.x : to.stand.x;
    const z = down ? to.z : to.stand.z;
    const turn = down ? Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw)) : 0;
    this.place({
      x: THREE.MathUtils.lerp(from.x, x, e),
      z: THREE.MathUtils.lerp(from.z, z, e),
      eye: THREE.MathUtils.lerp(from.eye, down ? to.eye : EYE, e),
      yaw: from.yaw + turn * e,
      pitch: THREE.MathUtils.lerp(from.pitch, down ? to.pitch : 0, e),
    });
    if (at.k < 1) return;
    if (down) this.arrived();
    else this.risen();
  }

  private risen(): void {
    this.at = null;
    this.scene.player.enabled = true;
  }

  /** A cinematic is taking the camera: whatever the player was settled at lets go of them where they are. */
  release(): void {
    this.scene.player.held = null;
    if (!this.at) return;
    this.at = null;
    UIManager.setPrompt(null);
  }

  dispose(): void {
    this.release();
    for (const off of this.unhook) off();
  }
}
