import './tutorial.css';
import * as THREE from 'three';
import { t } from '../content/strings';
import type { StringKey } from '../content/strings';
import { TUTORIAL } from '../content/tuning';
import { InputManager } from '../core/InputManager';
import { motion } from '../motion';
import type { PlayerController } from '../player/PlayerController';

/**
 * The three things a new player has to know, one at a time in the middle of the screen, each
 * staying until the player has done it (DECISIONS D-49: a playtester who never plays games missed
 * the hints in the corner):
 *
 *   1. Click to look around: a click captures the mouse, then the view has to be turned a little.
 *      Walking is off until this is done, so the first thing learned is looking.
 *   2. Use W A S D to move: until a step or two has been walked.
 *   3. The yellow arrow marks your objective: until the player has turned to face it. This card sits
 *      above the middle, so the arrow it is about is not behind it.
 *
 * The cards take no clicks: the click that captures the mouse goes to the game underneath. The
 * corner's controls panel stays as it was. `active` is true until the third is done; the ship's
 * interactions and the idle timer wait on it.
 */
const STEPS = 3;

export class Tutorial {
  active = true;
  private readonly player: PlayerController;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly target: () => THREE.Vector3 | null;
  private readonly onDone: () => void;
  private readonly root = document.createElement('div');
  private readonly count = document.createElement('div');
  private readonly title = document.createElement('div');
  private readonly keys = document.createElement('div');
  private readonly sub = document.createElement('div');
  private step = 0;
  private shown: StringKey | null = null;
  private looked = 0;
  private walked = 0;
  private facing = 0;
  private arrowShown = 0;
  private lastYaw: number;
  private lastPitch: number;
  private readonly lastPlace = new THREE.Vector3();
  private lockRefusals = 0;
  private readonly onLockError = () => {
    this.lockRefusals++;
  };

  constructor(opts: { player: PlayerController; camera: THREE.PerspectiveCamera; target: () => THREE.Vector3 | null; onDone: () => void }) {
    this.player = opts.player;
    this.camera = opts.camera;
    this.target = opts.target;
    this.onDone = opts.onDone;
    this.lastYaw = this.player.yaw;
    this.lastPitch = this.player.pitch;
    this.lastPlace.copy(this.player.rig.position);

    this.root.className = 'gate';
    const card = document.createElement('div');
    card.className = 'gate-card';
    card.setAttribute('role', 'status');
    this.count.className = 'gate-count';
    this.title.className = 'gate-title';
    this.keys.className = 'gate-keys';
    for (const key of ['W', 'A', 'S', 'D']) {
      const cap = document.createElement('kbd');
      cap.textContent = key;
      cap.className = `gate-key-${key.toLowerCase()}`;
      this.keys.appendChild(cap);
    }
    this.sub.className = 'gate-sub';
    card.append(this.count, this.title, this.keys, this.sub);
    this.root.appendChild(card);
    document.getElementById('ui-root')!.appendChild(this.root);
    document.addEventListener('pointerlockerror', this.onLockError);
    this.player.speedLimit = 0;
    this.show('tutorial.look.click', null);
  }

  private show(title: StringKey, sub: StringKey | null): void {
    if (title === this.shown) return;
    this.shown = title;
    this.count.textContent = t('tutorial.step', { n: String(this.step + 1), of: String(STEPS) });
    this.title.textContent = t(title);
    this.sub.textContent = sub ? t(sub) : '';
    this.keys.classList.toggle('visible', this.step === 1);
    this.root.classList.toggle('gate-high', this.step === 2);
  }

  /** Every frame the player has control. */
  update(dt: number): void {
    if (!this.active) return;
    const { player } = this;
    if (this.step === 0) {
      const locked = InputManager.pointerLocked;
      if (locked) {
        this.looked += Math.abs(player.yaw - this.lastYaw) + Math.abs(player.pitch - this.lastPitch);
        this.show('tutorial.look.move', null);
      } else {
        this.show('tutorial.look.click', null);
      }
      // A browser that will not capture the mouse (some managed machines) cannot be asked to look:
      // after its second refusal the lesson moves on.
      if (this.looked >= TUTORIAL.LOOK || this.lockRefusals >= 2) this.advance();
    } else if (this.step === 1) {
      this.walked += Math.hypot(player.rig.position.x - this.lastPlace.x, player.rig.position.z - this.lastPlace.z);
      this.show('tutorial.move', 'tutorial.move.also');
      if (this.walked >= TUTORIAL.MOVE) this.advance();
    } else {
      this.show('tutorial.arrow', 'tutorial.arrow.do');
      const target = this.target();
      let on = true;
      if (target) {
        this.camera.getWorldPosition(_eye);
        this.camera.getWorldDirection(_ahead);
        on = _ahead.angleTo(_to.copy(target).sub(_eye)) <= THREE.MathUtils.degToRad(TUTORIAL.ARROW_ANGLE);
      }
      this.facing = on ? this.facing + dt : 0;
      this.arrowShown += dt;
      if (this.facing >= TUTORIAL.ARROW_SECONDS && this.arrowShown >= TUTORIAL.ARROW_READ) this.advance();
    }
    this.lastYaw = player.yaw;
    this.lastPitch = player.pitch;
    this.lastPlace.copy(player.rig.position);
  }

  private advance(): void {
    this.step++;
    this.player.speedLimit = Infinity;
    if (this.step < STEPS) return;
    this.active = false;
    document.removeEventListener('pointerlockerror', this.onLockError);
    this.count.textContent = '';
    this.title.textContent = `✓ ${t('tutorial.done')}`;
    this.sub.textContent = '';
    this.root.classList.add('gate-done');
    motion.ui.after(1.8, () => this.root.remove());
    this.onDone();
  }

  dispose(): void {
    document.removeEventListener('pointerlockerror', this.onLockError);
    if (this.active) this.player.speedLimit = Infinity;
    this.active = false;
    this.root.remove();
  }
}

const _eye = new THREE.Vector3();
const _ahead = new THREE.Vector3();
const _to = new THREE.Vector3();
