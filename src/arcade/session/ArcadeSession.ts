import * as THREE from 'three';
import type { ShipInteriorScene } from '../../ship/ShipInteriorScene';
import type { ArcadeCabinet } from '../../ship/zones/arcadeCabinet';
import { getActiveEngine } from '../../core/EngineRegistry';
import { AudioSystem } from '../../audio/AudioSystem';
import { CameraPath, ease, motion } from '../../motion';
import { SCREEN_W, SCREEN_H } from '../screenSpec';
import { crt } from '../draw';
import { Machine } from './Machine';
import { Chip } from './chip';
import { fitDistance } from './fit';
import type { PointerKind } from './ui';
import './arcade.css';

/** The move in to the screen, and back out (the brief's §3). */
export const MOVE_IN = 1.4;
export const MOVE_OUT = 1.2;
/** The page element's cross-fade over the screen, each way. */
const HANDOFF = 0.15;
/** The tube switching on as the move begins, and off as it ends, drawn into the canvas. */
const POWER_ON = 0.5;
const POWER_OFF = 0.45;
/** The ship's sound while playing: 40 % of itself (ducked by 60 %). */
const DUCK = 0.4;
/** The sliver of bezel left round the screen once it fills the view: 3 % of the limiting side. */
export const FILL_MARGIN = 1.03;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);

export type Phase = 'entering' | 'screen' | 'exiting' | 'done';

/**
 * One visit to the OFF-WATCH cabinet (DECISIONS D-55): from E to control returned.
 *
 * One canvas, two places. The arcade draws into the cabinet's 480 x 300 canvas the whole time. While
 * the camera moves in it is the screen's texture in the ship, so the menu appears on the real
 * machine; once the glass fills the view the same canvas is put on the page exactly over the screen's
 * rectangle, cross-faded in, and the 3D view stops drawing (its last frame stays). Leaving runs the
 * same in reverse to the exact camera the player had.
 */
export class ArcadeSession {
  phase: Phase = 'entering';
  readonly machine: Machine;
  /** The camera as the player left it, in the player rig's space. */
  readonly stored: { position: THREE.Vector3; quaternion: THREE.Quaternion; fov: number; near: number };
  /** Where the camera stops in front of the glass, in the world. */
  readonly screenPose = { position: new THREE.Vector3(), target: new THREE.Vector3(), distance: 0 };
  /** The screen's rectangle on the page, in CSS pixels, once the canvas is shown over it. */
  rect = { left: 0, top: 0, width: 0, height: 0 };
  private readonly scene: ShipInteriorScene;
  private readonly cab: ArcadeCabinet;
  private readonly g: CanvasRenderingContext2D;
  private readonly root = document.createElement('div');
  private readonly wrap = document.createElement('div');
  private readonly ghost = new THREE.PerspectiveCamera();
  private path: CameraPath | null = null;
  private raf = 0;
  private last = 0;
  private power: { on: boolean; k: number; dur: number } | null = { on: true, k: 0, dur: POWER_ON };
  private overlay = false;
  private exitWanted = false;
  private finish: (() => void) | null = null;
  private stopHook: (() => void) | null = null;
  private readonly offs: (() => void)[] = [];

  constructor(opts: { scene: ShipInteriorScene; cabinet: ArcadeCabinet }) {
    this.scene = opts.scene;
    this.cab = opts.cabinet;
    this.g = this.cab.canvas.getContext('2d')!;
    const cam = this.scene.camera;
    this.stored = { position: cam.position.clone(), quaternion: cam.quaternion.clone(), fov: cam.fov, near: cam.near };
    this.machine = new Machine(() => this.requestExit());
    // Reduced motion: no line opening into a picture, the screen simply comes up.
    if (motion.reduced) this.power = null;
  }

  /** Keys from InputManager's arcade context: every press and release while the cabinet is in use. */
  key(e: KeyboardEvent): void {
    const down = e.type === 'keydown';
    if (this.phase === 'screen') this.machine.key(e.code, down, e.repeat);
    else if (this.phase === 'entering' && down && e.code === 'Escape') this.exitWanted = true;
  }

  /** The whole visit; resolves once the camera is back and the page is as it was. */
  async run(): Promise<void> {
    document.body.classList.add('arcade-on');
    this.mountDom();
    AudioSystem.duckAmbience(DUCK);
    Chip.crtOn();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);

    this.placeAtScreen();
    await this.moveIn();
    if (this.phase === 'done') return;
    await this.showOverlay();
    this.phase = 'screen';
    // Esc pressed on the way in: straight back out.
    if (!this.exitWanted) await new Promise<void>((resolve) => (this.finish = resolve));
    await this.leave();
  }

  /** Esc on the menu, or its EXIT. */
  requestExit(): void {
    if (this.phase === 'entering') {
      this.exitWanted = true;
      return;
    }
    if (this.phase !== 'screen') return;
    this.phase = 'exiting';
    this.finish?.();
  }

  /** The ship is going away (a scene change) mid-visit: put everything back at once. */
  abort(): void {
    this.phase = 'done';
    this.stopHook?.();
    this.finish?.();
    this.cleanup();
  }

  // ------------------------------------------------------------------------------ the camera

  /**
   * Where the camera stops: on the screen's own axis, facing it squarely, just far enough back that the
   * glass fills the view (fit.ts) for this window's shape and the camera's field of view.
   */
  private placeAtScreen(): void {
    const cam = this.scene.camera;
    const d = fitDistance(this.cab.screenSize.w, this.cab.screenSize.h, this.stored.fov, cam.aspect, FILL_MARGIN);
    this.screenPose.distance = d;
    this.screenPose.target.copy(this.cab.screenCentre);
    this.screenPose.position.copy(this.cab.screenCentre).addScaledVector(this.cab.screenNormal, d);
  }

  /** The path from where the player stands to the screen, curving onto the screen's axis before the last stretch. */
  private buildPath(): CameraPath {
    const cam = this.scene.camera;
    const { rig } = this.scene.player;
    rig.updateMatrixWorld(true);
    const start = new THREE.Matrix4().compose(this.stored.position, this.stored.quaternion, _one).premultiply(rig.matrixWorld);
    const from = new THREE.Vector3().setFromMatrixPosition(start);
    const forward = new THREE.Vector3(0, 0, -1).transformDirection(start);
    const c = this.cab.screenCentre;
    const n = this.cab.screenNormal;
    const along = Math.max(this.screenPose.distance + 0.25, from.clone().sub(c).dot(n));
    const mid = c.clone().addScaledVector(n, (along + this.screenPose.distance) / 2);
    const lookFrom = from.clone().addScaledVector(forward, Math.max(0.6, from.distanceTo(c)));
    return new CameraPath(
      [
        { position: from, target: lookFrom, fov: cam.fov },
        { position: mid, target: c.clone(), fov: cam.fov },
        { position: this.screenPose.position.clone(), target: c.clone(), fov: cam.fov },
      ],
      { pace: 'keys' },
    );
  }

  /** Puts the real camera (a child of the player's rig) where the path's stand-in camera is in the world. */
  private applyGhost(): void {
    const cam = this.scene.camera;
    const rig = this.scene.player.rig;
    rig.updateMatrixWorld(true);
    _m.copy(rig.matrixWorld).invert();
    cam.position.copy(this.ghost.position).applyMatrix4(_m);
    rig.getWorldQuaternion(_q).invert();
    cam.quaternion.copy(_q).multiply(this.ghost.quaternion);
    if (cam.fov !== this.ghost.fov) {
      cam.fov = this.ghost.fov;
      cam.updateProjectionMatrix();
    }
  }

  /** Runs `step(k)` for `seconds` on the ship's own frame (so the camera is set before each draw). */
  private play(seconds: number, step: (k: number) => void): Promise<void> {
    return new Promise((resolve) => {
      let t = 0;
      this.stopHook = this.scene.addFrameHook((_elapsed, dt) => {
        t += dt;
        const k = seconds <= 0 ? 1 : Math.min(1, t / seconds);
        step(k);
        if (k >= 1) {
          this.stopHook?.();
          this.stopHook = null;
          resolve();
        }
      });
    });
  }

  private async moveIn(): Promise<void> {
    this.path = this.buildPath();
    this.ghost.fov = this.stored.fov;
    this.ghost.near = this.stored.near;
    // Reduced motion: no move, the screen simply comes up (showOverlay fades it).
    const seconds = motion.reduced ? 0 : MOVE_IN;
    await this.play(seconds, (k) => {
      this.path!.apply(this.ghost, ease.standard(k));
      this.applyGhost();
    });
  }

  private async moveOut(): Promise<void> {
    // E in mid-jump: they come back with their feet on the deck, not up where the jump had got to.
    this.scene.player.endJump();
    const back = this.buildPath();
    const seconds = motion.reduced ? 0 : MOVE_OUT;
    await this.play(seconds, (k) => {
      back.apply(this.ghost, 1 - ease.standard(k));
      this.applyGhost();
    });
    // Exactly as it was, not as near as the path came.
    const cam = this.scene.camera;
    cam.position.copy(this.stored.position);
    cam.quaternion.copy(this.stored.quaternion);
    cam.fov = this.stored.fov;
    cam.near = this.stored.near;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
  }

  // ------------------------------------------------------------------------------ the page

  private mountDom(): void {
    this.root.className = 'arcade-root';
    this.wrap.className = 'arcade-screen';
    const canvas = this.cab.canvas;
    canvas.className = 'arcade-canvas';
    const vignette = document.createElement('div');
    vignette.className = 'arcade-vignette';
    const glass = document.createElement('div');
    glass.className = 'arcade-glass';
    this.wrap.append(canvas, vignette, glass);
    this.root.appendChild(this.wrap);
    document.body.appendChild(this.root);
    // Every click anywhere lands here and goes no further: nothing outside the screen acts, and
    // nothing reaches the game (a click on the 3D view would capture the mouse).
    const to = (e: PointerEvent): [number, number] | null => {
      const r = this.wrap.getBoundingClientRect();
      if (!r.width) return null;
      const x = ((e.clientX - r.left) / r.width) * SCREEN_W;
      const y = ((e.clientY - r.top) / r.height) * SCREEN_H;
      if (x >= 0 && y >= 0 && x < SCREEN_W && y < SCREEN_H) return [x, y];
      // A button let go of off the screen is still let go of: at the screen's edge.
      return e.type === 'pointerup' || e.type === 'pointercancel' ? [Math.max(-1, Math.min(SCREEN_W, x)), Math.max(-1, Math.min(SCREEN_H, y))] : null;
    };
    const send = (kind: PointerKind) => (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.phase !== 'screen') return;
      const at = to(e);
      if (at) this.machine.pointer(kind, at[0], at[1]);
    };
    const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, type: K, fn: (e: HTMLElementEventMap[K]) => void) => {
      el.addEventListener(type, fn as EventListener);
      this.offs.push(() => el.removeEventListener(type, fn as EventListener));
    };
    on(this.root, 'pointermove', send('move'));
    on(this.root, 'pointerdown', send('down'));
    on(this.root, 'pointerup', send('up'));
    on(this.root, 'pointercancel', send('up'));
    on(this.root, 'click', (e) => e.stopPropagation());
    on(this.root, 'contextmenu', (e) => e.preventDefault());
    on(this.root, 'wheel', (e) => e.preventDefault());
    on(window, 'blur', () => this.machine.blur());
    const hidden = () => {
      if (document.hidden) this.machine.blur();
    };
    document.addEventListener('visibilitychange', hidden);
    this.offs.push(() => document.removeEventListener('visibilitychange', hidden));
    on(window, 'resize', () => void this.onResize());
  }

  /** The screen's rectangle on the page: its four corners, through the camera as it stands. */
  private measure(): void {
    const cam = this.scene.camera;
    cam.updateMatrixWorld(true);
    const c = this.cab.screenCentre;
    const n = this.cab.screenNormal;
    const up = this.cab.screenUp;
    const right = _v.copy(up).cross(n).normalize();
    const { w, h } = this.cab.screenSize;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = c.clone().addScaledVector(right, (sx * w) / 2).addScaledVector(up, (sy * h) / 2).project(cam);
      const px = ((p.x + 1) / 2) * vw;
      const py = ((1 - p.y) / 2) * vh;
      x0 = Math.min(x0, px);
      x1 = Math.max(x1, px);
      y0 = Math.min(y0, py);
      y1 = Math.max(y1, py);
    }
    this.rect = { left: Math.round(x0), top: Math.round(y0), width: Math.round(x1) - Math.round(x0), height: Math.round(y1) - Math.round(y0) };
    Object.assign(this.wrap.style, { left: `${this.rect.left}px`, top: `${this.rect.top}px`, width: `${this.rect.width}px`, height: `${this.rect.height}px` });
  }

  /** The canvas over the screen, cross-faded in, with the tube's faint flare; then the 3D view rests. */
  private async showOverlay(): Promise<void> {
    this.measure();
    // The tube's flare as it takes the view: a brief brightening, never under reduced motion and only
    // when the game's flash guard allows one (motion/index.ts, three a second at most).
    const flare = !motion.reduced && motion.requestFlash();
    const fade = this.wrap.animate(
      [
        { opacity: 0, filter: flare ? 'brightness(1.5)' : 'none' },
        { opacity: 1, filter: 'none' },
      ],
      { duration: HANDOFF * 1000, easing: 'ease-out', fill: 'forwards' },
    );
    await fade.finished.catch(() => {});
    this.overlay = true;
    getActiveEngine()?.setPaused(true);
  }

  private async hideOverlay(): Promise<void> {
    // The 3D view draws again first, with the screen's texture showing what the canvas shows.
    this.cab.texture.needsUpdate = true;
    getActiveEngine()?.setPaused(false);
    this.overlay = false;
    const fade = this.wrap.animate([{ opacity: 1 }, { opacity: 0 }], { duration: HANDOFF * 1000, easing: 'ease-in', fill: 'forwards' });
    await fade.finished.catch(() => {});
  }

  /** A new window shape while the screen is up: the camera steps to fit it, and one frame is drawn. */
  private async onResize(): Promise<void> {
    if (this.phase !== 'screen' || !this.overlay) return;
    const engine = getActiveEngine();
    this.placeAtScreen();
    this.ghost.position.copy(this.screenPose.position);
    this.ghost.lookAt(this.screenPose.target);
    this.applyGhost();
    engine?.setPaused(false);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    this.measure();
    if (this.phase === 'screen') engine?.setPaused(true);
  }

  // ------------------------------------------------------------------------------ leaving

  private async leave(): Promise<void> {
    if (this.phase === 'done') return;
    this.phase = 'exiting';
    this.machine.stop();
    await this.hideOverlay();
    Chip.crtOff();
    if (!motion.reduced) this.power = { on: false, k: 0, dur: POWER_OFF };
    await this.moveOut();
    this.cleanup();
  }

  private cleanup(): void {
    cancelAnimationFrame(this.raf);
    if (this.overlay) getActiveEngine()?.setPaused(false);
    this.overlay = false;
    for (const off of this.offs) off();
    this.offs.length = 0;
    this.machine.stop();
    this.root.remove();
    this.cab.canvas.remove();
    document.body.classList.remove('arcade-on');
    AudioSystem.duckAmbience(1);
    // The screen goes dark; the attract mode takes it from here.
    this.g.fillStyle = '#000';
    this.g.fillRect(0, 0, SCREEN_W, SCREEN_H);
    this.cab.texture.needsUpdate = true;
    this.phase = 'done';
  }

  private readonly frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    // Switched off, the tube has drawn its last picture: the view backs away from that.
    if (this.power && !this.power.on && this.power.k >= 1) return;
    if (this.phase === 'entering' || this.phase === 'screen') this.machine.update(dt);
    this.machine.draw(this.g);
    if (this.power) {
      this.power.k += dt / this.power.dur;
      crt(this.g, Math.min(1, this.power.k), this.power.on);
      if (this.power.k >= 1 && this.power.on) this.power = null;
    }
    if (!this.overlay) this.cab.texture.needsUpdate = true;
  };
}
