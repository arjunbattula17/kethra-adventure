import * as THREE from 'three';
import type { PlayerController } from '../../player/PlayerController';
import { LOCKDOWN } from '../../content/tuning';
import { motion } from '../../motion';

const G = LOCKDOWN.GLANCE;
const _at = new THREE.Vector3();
const _eye = new THREE.Vector3();
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Where somebody is now, left in `out`; null once they are not to be seen. */
export type Seen = (out: THREE.Vector3) => THREE.Vector3 | null;

/**
 * A look toward somebody: the head turned until whoever has just spoken is in view, and with them for a moment as they
 * run, and then let go. It is only ever a nudge. The player keeps their hands on everything, one who is on the move is
 * hardly turned at all, and the moment they look about for themselves it gives way to them. There is none under
 * reduced motion.
 */
export class Glance {
  private readonly player: PlayerController;
  private readonly camera: THREE.Camera;
  private at: Seen | null = null;
  /** Seconds it still has, how fast it is turning (radians a second, across and up), and how far it has turned a player on the move. */
  private left = 0;
  private readonly rate = { yaw: 0, pitch: 0 };
  private turned = 0;
  /** Where the view was left: any more than that is the player's own doing. */
  private leftYaw = NaN;
  private leftPitch = NaN;
  private lastX = NaN;
  private lastZ = NaN;
  private away = 0;

  constructor(player: PlayerController, camera: THREE.Camera) {
    this.player = player;
    this.camera = camera;
  }

  /** Someone has something to say, for `seconds`. */
  toward(at: Seen, seconds: number): void {
    if (motion.reduced || this.away > 0) return;
    this.at = at;
    this.left = Math.min(seconds, G.SECONDS);
    this.turned = 0;
  }

  get turning(): boolean {
    return this.rate.yaw !== 0;
  }

  stop(): void {
    this.at = null;
    this.rate.yaw = this.rate.pitch = 0;
  }

  update(dt: number): void {
    const { player, rate } = this;
    if (dt <= 0) return;
    this.away = Math.max(0, this.away - dt);
    if (!Number.isNaN(this.leftYaw) && Math.hypot(wrap(player.yaw - this.leftYaw), player.pitch - this.leftPitch) / dt > G.YIELDS_TO) {
      this.away = G.AWAY;
      this.stop();
    }
    const { x, z } = player.rig.position;
    const walking = Math.hypot(x - this.lastX, z - this.lastZ) / dt > 1;
    this.lastX = x;
    this.lastZ = z;

    this.left -= dt;
    const to = this.left > 0 && !(walking && this.turned > G.WALKING) ? (this.at?.(_at) ?? null) : null;
    let yaw = 0;
    let pitch = 0;
    if (to) {
      const eye = this.camera.getWorldPosition(_eye);
      to.sub(eye);
      const off = wrap(Math.atan2(-to.x, -to.z) - player.yaw);
      const up = Math.atan2(to.y, Math.hypot(to.x, to.z)) - player.pitch;
      // Only until they are well inside the picture: not to the very middle of it.
      const more = Math.max(0, Math.abs(off) - G.IN_VIEW);
      yaw = Math.sign(off) * Math.min(G.FASTEST, more * G.PULL);
      if (more > 0) pitch = THREE.MathUtils.clamp(up * 1.2, -0.3, 0.3);
    }
    const k = 1 - Math.exp(-dt * G.EASE);
    rate.yaw += (yaw - rate.yaw) * k;
    rate.pitch += (pitch - rate.pitch) * k;
    if (yaw === 0 && Math.abs(rate.yaw) < 0.01) rate.yaw = rate.pitch = 0;
    player.yaw += rate.yaw * dt;
    player.pitch += rate.pitch * dt;
    this.turned += Math.abs(rate.yaw * dt);
    this.leftYaw = player.yaw;
    this.leftPitch = player.pitch;
  }
}
