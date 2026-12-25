import * as THREE from 'three';
import type { ShipInteriorScene } from '../ship/ShipInteriorScene';
import type { ArcadeCabinet } from '../ship/zones/arcadeCabinet';
import { InputManager } from '../core/InputManager';
import { AudioSystem } from '../audio/AudioSystem';
import { ControlsPanel } from '../ui/ControlsPanel';
import type { ArcadeSession } from './session/ArcadeSession';

/** The attract mode is repainted at most this often (DECISIONS D-55, performance). */
const ATTRACT_HZ = 10;
/** Seconds the strips and the tube take to come on once the ship has power. */
const BOOT_SECONDS = 0.7;
/** Past this the cabinet's hum is silent and the attract mode is not painted. */
const HUM_REACH = 11;
const PAINT_REACH = 26;

const _frustum = new THREE.Frustum();
const _pv = new THREE.Matrix4();
const _sphere = new THREE.Sphere(new THREE.Vector3(), 0.6);
const _right = new THREE.Vector3();
const _to = new THREE.Vector3();
const _q = new THREE.Quaternion();

type SessionModule = typeof import('./session/ArcadeSession');
type AttractKit = typeof import('./attractKit');

/**
 * The OFF-WATCH cabinet aboard (DECISIONS D-55): what is always loaded. It powers the cabinet on with
 * the ship, paints the attract mode while it is in view, hums when the player is near, and on E hands
 * the screen, the camera and the keyboard to the arcade itself (./session), which is loaded then, or
 * earlier, quietly, once the ship has power.
 */
export class ArcadeHost {
  /** True from E until the camera is back where it was and control returned. */
  active = false;
  /** The arcade session while one runs (the test tools reach it through here). */
  session: ArcadeSession | null = null;
  private readonly scene: ShipInteriorScene;
  private readonly cab: ArcadeCabinet;
  private readonly hold: (on: boolean) => void;
  private readonly g: CanvasRenderingContext2D;
  private loading: Promise<SessionModule> | null = null;
  /** The attract mode's painter, loaded while the ship is built. */
  private kit: AttractKit | null = null;
  private power = 0;
  private bootAt = -1;
  private attractTime = 0;
  private lastPaint = -1;
  /** The slide on the screen if it stands still, painted once already (attract.ts, attractStill), or -1. */
  private still = -1;
  private hum: { stop(): void; gain: GainNode; pan: StereoPannerNode } | null = null;
  private prefetchTimer: number | null = null;
  private readonly unhook: () => void;

  constructor(scene: ShipInteriorScene, opts: { hold: (on: boolean) => void }) {
    this.scene = scene;
    this.cab = scene.ship.arcade;
    this.hold = opts.hold;
    this.g = this.cab.canvas.getContext('2d')!;
    this.g.imageSmoothingEnabled = false;
    this.blank();
    import('./attractKit').then((kit) => (this.kit = kit)).catch((err) => console.warn('[arcade] no attract mode', err));
    this.cab.setPower(0);
    this.unhook = scene.addFrameHook((_elapsed, dt) => this.update(dt));
  }

  /** On, lit and showing its attract mode: E can play it. */
  get ready(): boolean {
    return this.power >= 1 && !this.active;
  }

  private update(dt: number): void {
    const powered = this.scene.power.stage === 'full';
    if (powered && this.bootAt < 0) {
      this.bootAt = 0;
      this.schedulePrefetch();
    }
    if (!powered && this.bootAt >= 0) {
      this.bootAt = -1;
      this.power = 0;
      this.cab.setPower(0);
      this.blank();
    }
    if (this.bootAt >= 0 && this.power < 1) {
      this.bootAt += dt;
      this.power = Math.min(1, this.bootAt / BOOT_SECONDS);
      this.cab.setPower(this.power);
    }
    this.updateHum();
    if (this.active || this.bootAt < 0 || !this.kit) return;
    this.attractTime += dt;
    if (this.attractTime - this.lastPaint < 1 / ATTRACT_HZ - 1e-4 && this.lastPaint >= 0) return;
    if (!this.inView()) return;
    this.lastPaint = this.attractTime;
    const still = this.kit.attractStill(this.attractTime);
    if (still >= 0 && still === this.still) return;
    this.still = still;
    this.kit.paintAttract(this.g, this.attractTime, this.kit.ArcadeScores.get(), this.bootAt);
    this.cab.texture.needsUpdate = true;
  }

  private blank(): void {
    this.still = -1;
    this.g.fillStyle = '#000';
    this.g.fillRect(0, 0, this.cab.canvas.width, this.cab.canvas.height);
    this.cab.texture.needsUpdate = true;
  }

  /** The Commons drawn, the cabinet near enough to read and inside the camera's view. */
  private inView(): boolean {
    const { scene } = this;
    if (!scene.ship.zones.commons.group.visible) return false;
    const cam = scene.camera;
    const eye = cam.getWorldPosition(_sphere.center);
    if (eye.distanceTo(this.cab.screenCentre) > PAINT_REACH) return false;
    _pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_pv);
    _sphere.center.copy(this.cab.screenCentre);
    return _frustum.intersectsSphere(_sphere);
  }

  /** A quiet mains hum with a high whine in it, louder and to the side as the player nears. */
  private updateHum(): void {
    const eye = this.scene.camera.getWorldPosition(_sphere.center);
    const d = eye.distanceTo(this.cab.position);
    const wanted = this.power > 0 && d < HUM_REACH && AudioSystem.running();
    if (wanted && !this.hum) this.hum = startHum();
    if (!wanted && this.hum) {
      this.hum.stop();
      this.hum = null;
    }
    if (!this.hum) return;
    const near = Math.max(0, 1 - (d - 0.8) / (HUM_REACH - 0.8));
    const level = (this.active ? 0.5 : 1) * 0.05 * near * near * this.power;
    this.hum.gain.gain.setTargetAtTime(level, this.hum.gain.context.currentTime, 0.1);
    // Left or right of where the player faces.
    const cam = this.scene.camera;
    const right = _right.set(1, 0, 0).applyQuaternion(cam.getWorldQuaternion(_q));
    const to = _to.copy(this.cab.position).sub(eye).normalize();
    this.hum.pan.pan.setTargetAtTime(Math.max(-0.8, Math.min(0.8, right.dot(to))), this.hum.pan.context.currentTime, 0.1);
  }

  private schedulePrefetch(): void {
    if (this.prefetchTimer !== null || this.loading) return;
    // After the lights' return has played out, when the browser has a quiet moment.
    this.prefetchTimer = window.setTimeout(() => {
      const idle = (window as unknown as { requestIdleCallback?: (fn: () => void) => void }).requestIdleCallback ?? ((fn: () => void) => setTimeout(fn, 0));
      idle(() => void this.load().catch(() => {}));
    }, 8000);
  }

  private load(): Promise<SessionModule> {
    // One that did not arrive is asked for again the next time.
    this.loading ??= import('./session/ArcadeSession').catch((err) => {
      this.loading = null;
      throw err;
    });
    return this.loading;
  }

  /**
   * E at the cabinet. From here the keyboard and mouse are the arcade's and the player stands
   * still; the arcade module is loaded if it is not yet, and plays the move in, the menu, the games,
   * and the move back out. Then everything is handed back as it was.
   */
  enter(): void {
    if (!this.ready) return;
    this.active = true;
    this.hold(true);
    this.scene.player.enabled = false;
    this.scene.interaction.release();
    InputManager.enterArcade((e) => this.session?.key(e));
    // The controls list shows the arcade's keys (it is out of sight under the screen while that is up).
    const restoreControls = ControlsPanel.show('arcade');
    void this.load()
      .then(async ({ ArcadeSession }) => {
        this.session = new ArcadeSession({ scene: this.scene, cabinet: this.cab });
        await this.session.run();
      })
      .catch((err) => console.error('[arcade] could not run', err))
      .finally(() => {
        restoreControls();
        this.session = null;
        InputManager.leaveArcade();
        this.scene.player.enabled = true;
        this.hold(false);
        this.active = false;
        // Back to the attract mode's title, painted on the next frame.
        this.attractTime = 0;
        this.lastPaint = -1;
        this.still = -1;
      });
  }

  dispose(): void {
    this.unhook();
    if (this.prefetchTimer !== null) clearTimeout(this.prefetchTimer);
    this.hum?.stop();
    this.hum = null;
    this.session?.abort();
  }
}

function startHum(): { stop(): void; gain: GainNode; pan: StereoPannerNode } | null {
  const out = AudioSystem.effectsOutput();
  if (!out) return null;
  const { ctx, bus } = out;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  const pan = ctx.createStereoPanner();
  const low = ctx.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 900;
  const oscs = [
    [100, 'sawtooth', 0.5],
    [200, 'sine', 0.35],
    [7800, 'sine', 0.025],
  ].map(([f, type, v]) => {
    const o = ctx.createOscillator();
    o.type = type as OscillatorType;
    o.frequency.value = f as number;
    const og = ctx.createGain();
    og.gain.value = v as number;
    o.connect(og);
    og.connect((f as number) > 1000 ? gain : low);
    o.start();
    return o;
  });
  low.connect(gain);
  gain.connect(pan);
  pan.connect(bus);
  return {
    gain,
    pan,
    stop() {
      const now = ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0, now, 0.05);
      for (const o of oscs) o.stop(now + 0.3);
      setTimeout(() => pan.disconnect(), 400);
    },
  };
}
