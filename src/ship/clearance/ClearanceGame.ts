import * as THREE from 'three';
import { CLEARANCE, THEME_STATS } from '../../content/tuning';
import { BINDINGS } from '../../content/controls';
import { t } from '../../content/strings';
import type { StringKey } from '../../content/strings';
import { InputManager } from '../../core/InputManager';
import { gameState } from '../../core/GameState';
import { getActiveEngine } from '../../core/EngineRegistry';
import { mulberry32 } from '../../core/rng';
import { PLACED_VERTEX, rockGeometry, rockMaterial, rockTextures } from '../../galaxy/title/asteroids';
import type { RockShape } from '../../galaxy/title/asteroids';
import { getPointSprite } from '../../galaxy/spaceDressing';
import { ShipSounds } from '../../audio/shipSounds';
import { motion } from '../../motion';
import { PlayerController } from '../../player/PlayerController';
import { ControlsPanel } from '../../ui/ControlsPanel';
import { UIManager } from '../../ui/UIManager';
import { orionSays } from '../../ui/orion';
import { registerMiniGame, registerSolver } from '../../debug/hooks';
import { ClearanceSim } from './sim';
import type { RockSize, SimEvent, TurretInput } from './sim';
import { ClearanceHud } from './hud';
import type { RadarView } from './hud';

/**
 * Clearance, as the gunner sees it (DECISIONS D-44): the debris laser in the turret clearing rocks
 * off the Wren's path. The rules are in sim.ts; this draws what they say, outside the room's glass,
 * and feeds them the player's hands. Rated E: rocks are the only thing out there, and the laser is
 * a tool for breaking them.
 *
 * The room owns the seat, the barrel and the camera. It hands this game a mount (below) and is
 * told where the turret is turned; everything else here hangs from one group at the gunner's eye.
 *
 * Cost, by the brief's rules: two instanced meshes for every rock (the title screen's stone, one
 * program), two point clouds for dust and glowing fragments from fixed pools, a beam and a shield
 * that are unlit and additive, no lights, and nothing allocated while it plays.
 */
export interface TurretMount {
  /** A world-space parent for everything outside the glass: rocks, dust, the beam, the shield. */
  space: THREE.Object3D;
  camera: THREE.PerspectiveCamera;
  /** The seated eye, in world space: the turret turns about this point. */
  eye: THREE.Vector3;
  /**
   * World yaw (radians about +Y) of "straight ahead" out of the window, as PlayerController.yaw
   * has it: 0 looks down -Z, and a positive turn is to the left.
   */
  ahead: number;
  /**
   * Turns the seat, the barrel and the view: yaw and pitch in radians away from straight ahead,
   * yaw positive to the gunner's right and pitch positive up.
   */
  aim(yaw: number, pitch: number): void;
  /** Where the beam leaves the barrel, if the room has one to show; otherwise it starts under the view. */
  muzzle?: THREE.Object3D;
}

const RAD = Math.PI / 180;
const TAU = Math.PI * 2;
/** Rocks adrift far out before the game starts, so the turret's purpose reads from the door. */
const IDLE_ROCKS = 5;
/** Of the brief's 300 motes, how many are glowing fragments; the rest are dust. */
const EMBERS = 70;
const DUST = CLEARANCE.MAX_DUST - EMBERS;
/** The keys that turn the turret: the same as BINDINGS.turretAim, by direction. */
const KEYS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
} as const;
/** A free cursor this far toward the window's edge (0 middle, 1 edge) starts to turn the view. */
const EDGE_PAN = 0.84;
/** The hull is clear: how long the shield's calm glow and the last line hold before the game hands back. */
const CLEAR_HOLD = 1.3;
/** A rock grows in over this long, far out, rather than appearing. */
const GROW_IN = 0.45;
const SHIELD_BUMP = 0x7fd4ff;
const SHIELD_CALM = 0x4f9dff;
const BEAM_CORE = 0xfff6dc;
const BEAM_GLOW = 0xffb347;
const SIZE_WEIGHT: Record<RockSize, number> = { small: 0, medium: 0.5, large: 1 };

const smooth = (k: number) => k * k * (3 - 2 * k);
const clamp01 = (k: number) => (k < 0 ? 0 : k > 1 ? 1 : k);
/** Whether any of a binding's keys is held. A plain loop: this runs several times a frame. */
function anyDown(codes: readonly string[]): boolean {
  for (let i = 0; i < codes.length; i++) if (InputManager.isDown(codes[i])) return true;
  return false;
}

/** A rock model of mean radius 1, so a rock of radius `r` in the rules is drawn `r` across. */
function unitRock(detail: number, seed: number, shape: RockShape, stretch: THREE.Vector3): THREE.BufferGeometry {
  // Nearly round: the rules hit a rock as a sphere, and a long thin one would be hit where it isn't.
  const geo = rockGeometry(detail, seed, shape, { stretch });
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const p = new THREE.Vector3();
  let mean = 0;
  for (let i = 0; i < pos.count; i++) mean += p.fromBufferAttribute(pos, i).length();
  geo.scale(pos.count / mean, pos.count / mean, pos.count / mean);
  return geo;
}

/**
 * One rock model drawn many times: each instance has a place (centre and radius, in world space)
 * and a spin (axis and angle), written here every frame and applied on the GPU (asteroids.ts,
 * PLACED_VERTEX). Drawn with the title screen's stone, so a rock looks the same wherever the game
 * shows one.
 */
class RockBatch {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly place: THREE.InstancedBufferAttribute;
  private readonly spin: THREE.InstancedBufferAttribute;
  private readonly seed: THREE.InstancedBufferAttribute;
  private readonly capacity: number;
  private used = 0;

  constructor(model: THREE.BufferGeometry, material: THREE.ShaderMaterial, capacity: number) {
    this.capacity = capacity;
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = model.index;
    for (const name of ['position', 'normal', 'aCavity']) geo.setAttribute(name, model.getAttribute(name));
    // All zero to start with: every slot is drawn at no size, so the room's warm-up frame uploads
    // the whole of each buffer and the first real frame has nothing left to send.
    this.place = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.spin = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.seed = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < capacity; i++) this.spin.setXYZW(i, 0, 1, 0, 0);
    geo.setAttribute('aPlace', this.place);
    geo.setAttribute('aSpin', this.spin);
    geo.setAttribute('aSeed', this.seed);
    geo.instanceCount = capacity;
    this.mesh = new THREE.Mesh(geo, material);
    // Instances are anywhere in the sky; the mesh's own bounds mean nothing.
    this.mesh.frustumCulled = false;
  }

  begin(): void {
    this.used = 0;
  }

  /** `seed` (0 to 1) picks the rock's tumble axis and its tint. A full batch drops the rock. */
  add(x: number, y: number, z: number, radius: number, turn: number, seed: number): void {
    const i = this.used;
    if (i >= this.capacity) return;
    this.used++;
    this.place.setXYZW(i, x, y, z, radius);
    const ax = Math.sin(seed * 40);
    const ay = Math.cos(seed * 23);
    const az = Math.sin(seed * 71);
    const n = Math.hypot(ax, ay, az) || 1;
    this.spin.setXYZW(i, ax / n, ay / n, az / n, turn);
    this.seed.setX(i, seed);
  }

  end(): void {
    this.mesh.geometry.instanceCount = this.used;
    this.mesh.visible = this.used > 0;
    this.place.needsUpdate = true;
    this.spin.needsUpdate = true;
    this.seed.needsUpdate = true;
  }
}

/**
 * A fixed pool of additive specks: the dust a broken rock leaves, or its glowing fragments. Each
 * fades by dimming its colour (the blend is additive, so black is gone). The oldest is reused when
 * the pool is full, so a burst never allocates and never fails.
 */
class Motes {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly position: THREE.BufferAttribute;
  private readonly colour: THREE.BufferAttribute;
  private readonly velocity: Float32Array;
  private readonly base: Float32Array;
  private readonly life: Float32Array;
  private readonly span: Float32Array;
  private readonly capacity: number;
  private readonly drag: number;
  private next = 0;
  private live = 0;

  constructor(capacity: number, size: number, drag: number) {
    this.capacity = capacity;
    this.drag = drag;
    this.position = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.colour = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.velocity = new Float32Array(capacity * 3);
    this.base = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.span = new Float32Array(capacity).fill(1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', this.position);
    geo.setAttribute('color', this.colour);
    // The same material the intro's dust uses, so the two share one program.
    this.points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ vertexColors: true, size, map: getPointSprite(), sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    );
    this.points.frustumCulled = false;
  }

  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, seconds: number, r: number, g: number, b: number): void {
    const i = this.next;
    this.next = (this.next + 1) % this.capacity;
    if (this.life[i] <= 0) this.live++;
    this.position.setXYZ(i, x, y, z);
    this.velocity[i * 3] = vx;
    this.velocity[i * 3 + 1] = vy;
    this.velocity[i * 3 + 2] = vz;
    this.base[i * 3] = r;
    this.base[i * 3 + 1] = g;
    this.base[i * 3 + 2] = b;
    this.life[i] = seconds;
    this.span[i] = seconds;
  }

  update(dt: number): void {
    if (this.live === 0) {
      this.points.visible = false;
      return;
    }
    this.points.visible = true;
    const pos = this.position.array as Float32Array;
    const col = this.colour.array as Float32Array;
    const slow = Math.max(0, 1 - this.drag * dt);
    for (let i = 0; i < this.capacity; i++) {
      if (this.life[i] <= 0) continue;
      const j = i * 3;
      this.life[i] -= dt;
      const k = this.life[i] <= 0 ? 0 : this.life[i] / this.span[i];
      if (k === 0) this.live--;
      this.velocity[j] *= slow;
      this.velocity[j + 1] *= slow;
      this.velocity[j + 2] *= slow;
      pos[j] += this.velocity[j] * dt;
      pos[j + 1] += this.velocity[j + 1] * dt;
      pos[j + 2] += this.velocity[j + 2] * dt;
      // Fast to dim, slow to go: the eye reads it as cooling.
      const glow = k * k;
      col[j] = this.base[j] * glow;
      col[j + 1] = this.base[j + 1] * glow;
      col[j + 2] = this.base[j + 2] * glow;
    }
    this.position.needsUpdate = true;
    this.colour.needsUpdate = true;
  }
}

/** A fine lattice for the shield's shimmer: white lines on black, for an additive blend. */
function shieldTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#0a1016';
  g.fillRect(0, 0, size, size);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 1.5;
  g.beginPath();
  // Hexagons, two rows to the tile so it repeats without a seam.
  const w = size / 2;
  const h = size / 2;
  for (let row = -1; row <= 2; row++) {
    for (let colIndex = -1; colIndex <= 2; colIndex++) {
      const cx = colIndex * w + (row % 2 ? w / 2 : 0);
      const cy = row * h * 0.75 + h / 2;
      for (let k = 0; k <= 6; k++) {
        const a = (Math.PI / 3) * k + Math.PI / 6;
        const x = cx + Math.cos(a) * (w / 2) * 1.155;
        const y = cy + Math.sin(a) * (h / 2);
        if (k === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
    }
  }
  g.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 9);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface IdleRock {
  x: number;
  y: number;
  z: number;
  radius: number;
  drift: number;
  spin: number;
  seed: number;
}

export class ClearanceGame {
  private readonly mount: TurretMount;
  private readonly perception: () => number;
  private readonly onComplete: () => void;

  private holder: THREE.Group | null = null;
  /** The holder's world matrix, read once: the turret does not move. */
  private readonly toWorld = new THREE.Matrix4();
  private batches: RockBatch[] = [];
  private models: THREE.BufferGeometry[] = [];
  private stone: THREE.ShaderMaterial | null = null;
  private dust!: Motes;
  private embers!: Motes;
  private beam!: THREE.Group;
  private beamCore!: THREE.MeshBasicMaterial;
  private beamGlow!: THREE.MeshBasicMaterial;
  private shield!: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private shieldMap: THREE.CanvasTexture | null = null;

  private sim: ClearanceSim | null = null;
  private hud: ClearanceHud | null = null;
  private readonly input: TurretInput = { turnYaw: 0, turnPitch: 0, mouseYaw: 0, mousePitch: 0, free: false, freeX: 0, freeY: 0, fire: false, assist: false };
  /** Aim assist: on or off, how many rocks have reached the hull, and the line under the crosshair about it. */
  private assist = false;
  private bumps = 0;
  private offered = false;
  private assistNote: 'clearance.assist.how' | 'clearance.assist.offer' | null = null;
  private assistNoteLeft = 0;
  private readonly radar: RadarView = { yaw: 0, pitch: 0, halfWidth: 45, halfHeight: 30, yawLimit: CLEARANCE.YAW_LIMIT, range: CLEARANCE.SPAWN_DISTANCE, flagged: -1, sweep: -1 };
  private readonly idle: IdleRock[] = [];
  private idleWanted = false;
  /** 0 to 1: how much of the idle rocks is out. They shrink away as the game starts. */
  private idleOut = 0;
  private time = 0;
  private started = false;
  private completed = false;
  /** Seconds left of the hull-clear hold, or -1. */
  private clearing = -1;
  private beamLeft = 0;
  /** The shield's light: a bump's flash decaying, and the calm glow's clock. */
  private bumpGlow = 0;
  private calmFor = -1;
  private kick = 0;
  private kickSide = 1;
  private waveLit = 0;
  /** The wave's line on the HUD, written once per wave rather than once per frame. */
  private waveLabel = '';
  private waveLabelFor = -1;

  /** The mouse, counted here: the seated player's controller discards the shared count each frame. */
  private mouseX = 0;
  private mouseY = 0;
  private cursorX = 0;
  private cursorY = 0;
  private cursorKnown = false;
  private lockRefusals = 0;
  private lockedOut = false;
  private undo: (() => void)[] = [];

  private readonly onMouseMove = (e: MouseEvent) => {
    if (InputManager.pointerLocked) {
      this.mouseX += e.movementX;
      this.mouseY += e.movementY;
    } else {
      this.cursorX = e.clientX;
      this.cursorY = e.clientY;
      this.cursorKnown = true;
    }
  };
  /**
   * A browser that refuses to capture the mouse (some managed Chromebooks) would refuse again at
   * every click, and say so each time. After the second refusal the turret stops asking, and the
   * crosshair follows the free cursor for the rest of the game.
   */
  private readonly onLockError = () => {
    if (++this.lockRefusals < 2 || this.lockedOut) return;
    this.lockedOut = true;
    InputManager.captureAllowed = false;
  };

  constructor(opts: { mount: TurretMount; perception: () => number; onComplete: () => void }) {
    this.mount = opts.mount;
    this.perception = opts.perception;
    this.onComplete = opts.onComplete;
  }

  get running(): boolean {
    return this.started && !this.completed;
  }

  /** Builds every pooled mesh, hidden but compiled-in, so the room's warm-up covers it. */
  async prepare(): Promise<void> {
    if (this.holder) return;
    const mount = this.mount;
    const low = getActiveEngine()?.getQualityTier() === 'low';
    const holder = new THREE.Group();
    holder.name = 'clearance';
    this.holder = holder;
    mount.space.updateWorldMatrix(true, false);
    holder.position.copy(mount.space.worldToLocal(mount.eye.clone()));
    // The holder's +Z is straight ahead; its +X is then the gunner's left, so everything placed in
    // it from the rules' frame (x to the right) has its x negated: see place().
    holder.rotation.y = mount.ahead + Math.PI;
    mount.space.add(holder);
    holder.updateWorldMatrix(true, false);
    this.toWorld.copy(holder.matrixWorld);

    // The title screen's stone, lit from over the gunner's shoulder so the faces toward the turret
    // are the lit ones, with a cool edge from the sky ahead. No planet here: the bounce is all but off.
    const dir = (x: number, y: number, z: number) => new THREE.Vector3(-x, y, z).normalize().transformDirection(this.toWorld);
    this.stone = rockMaterial(
      PLACED_VERTEX,
      { sunDir: dir(0.55, 0.6, -0.58), rimDir: dir(-0.6, 0.45, 0.66), bounceDir: dir(0, -1, 0), bounceColor: new THREE.Color(0x24344a).multiplyScalar(0.25), rimGain: 0.3 },
      {},
      { value: 1 },
    );
    const shapes: [RockShape, THREE.Vector3][] = [
      ['chunky', new THREE.Vector3(1.1, 0.9, 1)],
      ['angular', new THREE.Vector3(1, 0.86, 1.12)],
    ];
    shapes.forEach(([shape, stretch], i) => {
      const model = unitRock(low ? 2 : 3, 0x51 + i * 17, shape, stretch);
      this.models.push(model);
      const batch = new RockBatch(model, this.stone!, CLEARANCE.MAX_ROCKS + IDLE_ROCKS);
      holder.add(batch.mesh);
      this.batches.push(batch);
    });

    this.dust = new Motes(DUST, 0.34, 1.6);
    this.embers = new Motes(EMBERS, 0.62, 0.9);
    holder.add(this.dust.points, this.embers.points);

    // The beam: a bright core in a soft sleeve, one unit long down +Z, stretched to its target.
    const tube = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
    const beamMaterial = (color: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    this.beamCore = beamMaterial(BEAM_CORE);
    this.beamGlow = beamMaterial(BEAM_GLOW);
    const core = new THREE.Mesh(tube, this.beamCore);
    core.scale.set(0.03, 0.03, 1);
    const glow = new THREE.Mesh(tube, this.beamGlow);
    glow.scale.set(0.1, 0.1, 1);
    this.beam = new THREE.Group();
    this.beam.add(core, glow);
    core.frustumCulled = glow.frustumCulled = false;
    holder.add(this.beam);

    // The shield: a sphere at the shield line, seen from inside. Its faces are turned inward in the
    // geometry (not by the material's side), so it draws with the ordinary front-face program.
    this.shieldMap = shieldTexture();
    this.shield = new THREE.Mesh(
      new THREE.SphereGeometry(CLEARANCE.SHIELD_LINE - 0.05, 40, 20).scale(-1, 1, 1),
      new THREE.MeshBasicMaterial({ map: this.shieldMap, color: SHIELD_BUMP, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    );
    this.shield.frustumCulled = false;
    holder.add(this.shield);

    const rand = mulberry32(0xc1ea);
    for (let i = 0; i < IDLE_ROCKS; i++) {
      this.idle.push({
        x: (rand() * 2 - 1) * 38,
        y: -3 + rand() * 16,
        z: 46 + rand() * 50,
        radius: 0.9 + rand() * 1.6,
        drift: (0.25 + rand() * 0.5) * (rand() < 0.5 ? -1 : 1),
        spin: 0.12 + rand() * 0.3,
        seed: rand(),
      });
    }
    // Hidden until there is something to show. update() runs only while this is the level being played: come
    // to a later one from a save, the bolt, the sparks and the shield were drawn, unseen, from then on.
    this.drawRocks();
    this.dust.update(0);
    this.embers.update(0);
    this.drawBeam(0);
    this.drawShield(0);
    await rockTextures().ready;
  }

  /** A few rocks drifting far out before the game starts, so the turret's purpose reads from the door. */
  setIdle(on: boolean): void {
    this.idleWanted = on && !this.started;
  }

  /** The scan, with the line that says why the rocks have to go and ORION's own, then "ROUND 1". */
  start(line: StringKey): void {
    if (this.started) return;
    if (!this.holder) {
      // Asked to start before it was built: build first, rather than leave the gunner in the seat.
      void this.prepare().then(() => this.start(line));
      return;
    }
    this.started = true;
    this.idleWanted = false;
    // Repeatable under ?seed, which replaces Math.random (boot.ts).
    this.sim = new ClearanceSim(CLEARANCE, mulberry32(Math.floor(Math.random() * 0xffffffff)), THEME_STATS ? this.perception() : 0);
    const hud = new ClearanceHud(CLEARANCE.SHIELDS, () => this.setAssist(!this.assist));
    this.hud = hud;
    hud.mount();
    hud.setBrief(true);
    hud.setWave(t('clearance.proximity'), true);
    hud.setRocks(0);
    hud.setShields(CLEARANCE.SHIELDS);

    // The room's own crosshair, prompt and "click to look" give way to the turret's HUD.
    UIManager.setCrosshairVisible(false);
    UIManager.setPrompt(null);
    UIManager.setLookPromptEnabled(false);
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('pointerlockerror', this.onLockError);
    this.undo.push(
      ControlsPanel.show('clearance'),
      registerSolver('clearance', () => this.winNow()),
      registerMiniGame({ name: 'Clearance', win: () => this.winNow(), fail: () => this.sim?.spendShield() }),
    );
    orionSays(line);
  }

  /** The game taken down where it stands, unfinished: the asteroid strike interrupts it. */
  abort(): void {
    this.completed = true;
    this.stop();
  }

  /**
   * Aim assist on or off (the T key, or its switch on the HUD). It is the turret's one hint, so the
   * first time it goes on the performance record says so.
   */
  setAssist(on: boolean): void {
    this.assist = on;
    this.hud?.setAssist(on);
    if (on) gameState.noteHint('clearance', 'assist');
    this.assistNote = on ? 'clearance.assist.how' : null;
    this.assistNoteLeft = on ? 5 : 0;
  }

  /** The player is clearly struggling: the switch pulses and a line says which key it is. */
  private offerAssist(): void {
    if (this.assist || this.offered) return;
    this.offered = true;
    this.hud?.offerAssist();
    this.assistNote = 'clearance.assist.offer';
    this.assistNoteLeft = 8;
  }

  /** The room calls this every frame; a paused engine simply stops calling it. */
  update(dt: number): void {
    if (!this.holder) return;
    this.time += dt;
    this.idleOut = clamp01(this.idleOut + (this.idleWanted ? dt / 1.2 : -dt / 1.4));
    const sim = this.sim;
    if (sim && !this.completed) this.play(sim, dt);
    this.drawRocks();
    this.dust.update(dt);
    this.embers.update(dt);
    this.drawBeam(dt);
    this.drawShield(dt);
  }

  /** Debug and tests: the hull clear, at once. */
  winNow(): void {
    if (this.completed) return;
    if (!this.started) this.start('orion.clearance.clean');
    if (!this.sim || this.clearing >= 0) return;
    // finish() leaves its event for a step that will never read it (a finished game no longer steps).
    this.sim.finish();
    this.cleared();
  }

  dispose(): void {
    this.stop();
    if (!this.holder) return;
    this.holder.removeFromParent();
    for (const batch of this.batches) batch.mesh.geometry.dispose();
    for (const model of this.models) model.dispose();
    this.stone?.dispose();
    for (const motes of [this.dust, this.embers]) {
      motes.points.geometry.dispose();
      motes.points.material.dispose();
    }
    (this.beam.children[0] as THREE.Mesh).geometry.dispose();
    this.beamCore.dispose();
    this.beamGlow.dispose();
    this.shield.geometry.dispose();
    this.shield.material.dispose();
    this.shieldMap?.dispose();
    this.holder = null;
  }

  // ------------------------------------------------------------------ playing

  private play(sim: ClearanceSim, dt: number): void {
    const hud = this.hud!;
    const camera = this.mount.camera;
    const tanV = Math.tan((camera.fov * RAD) / 2);
    const tanH = tanV * camera.aspect;

    if (this.clearing >= 0) {
      // The hull is clear: nothing left to aim at, only the glow and the line to hold.
      this.clearing -= dt;
      if (this.clearing <= 0) this.finish();
      return;
    }

    const input = this.input;
    input.turnYaw = (anyDown(KEYS.right) ? 1 : 0) - (anyDown(KEYS.left) ? 1 : 0);
    input.turnPitch = (anyDown(KEYS.up) ? 1 : 0) - (anyDown(KEYS.down) ? 1 : 0);
    input.mouseYaw = 0;
    input.mousePitch = 0;
    input.free = false;
    if (InputManager.wasJustPressed(BINDINGS.turretAssist.codes[0])) this.setAssist(!this.assist);
    input.assist = this.assist;
    // With aim assist the turret aims itself: the crosshair stays in the middle, wherever the cursor is.
    if (this.assist) {
      this.cursorKnown = false;
    } else if (InputManager.pointerLocked) {
      const perPixel = CLEARANCE.MOUSE_TURN * PlayerController.sensitivity;
      input.mouseYaw = this.mouseX * perPixel;
      input.mousePitch = -this.mouseY * perPixel;
    } else if (this.cursorKnown) {
      // The mouse is free: the beam goes to the cursor, and the cursor at an edge turns the view.
      const nx = clamp01(this.cursorX / window.innerWidth) * 2 - 1;
      const ny = 1 - clamp01(this.cursorY / window.innerHeight) * 2;
      input.free = true;
      input.freeX = nx * tanH;
      input.freeY = ny * tanV;
      if (input.turnYaw === 0 && Math.abs(nx) > EDGE_PAN) input.turnYaw = Math.sign(nx) * ((Math.abs(nx) - EDGE_PAN) / (1 - EDGE_PAN));
      if (input.turnPitch === 0 && Math.abs(ny) > EDGE_PAN) input.turnPitch = Math.sign(ny) * ((Math.abs(ny) - EDGE_PAN) / (1 - EDGE_PAN));
    }
    this.mouseX = 0;
    this.mouseY = 0;
    input.fire = anyDown(BINDINGS.turretFire.codes);

    sim.step(dt, input);
    for (let i = 0; i < sim.eventCount; i++) this.happened(sim, sim.events[i]);

    // The view, with a bump's jolt on it: a degree at most, gone in half a second.
    this.kick = Math.max(0, this.kick - dt * 2.4);
    const jolt = motion.reduced ? 0 : this.kick * this.kick;
    this.mount.aim(sim.yaw * RAD + jolt * 0.006 * this.kickSide, sim.pitch * RAD + jolt * 0.016);

    // The HUD.
    if (sim.phase === 'intro') {
      this.radar.sweep = clamp01(sim.time / CLEARANCE.INTRO_SECONDS);
    } else {
      this.radar.sweep = -1;
      this.waveLit = Math.max(0, this.waveLit - dt);
      if (this.waveLabelFor !== sim.wave) {
        this.waveLabelFor = sim.wave;
        this.waveLabel = t('clearance.wave', { n: String(sim.wave + 1), of: String(sim.waveCount) });
      }
      hud.setWave(this.waveLabel, this.waveLit > 0);
    }
    hud.setRocks(sim.rocksLeft);
    hud.setShields(sim.shields);
    this.assistNoteLeft -= dt;
    hud.setNote(sim.phase === 'recharge' ? 'clearance.recharging' : this.assistNoteLeft > 0 ? this.assistNote : null);
    hud.setBrief(sim.phase === 'intro');
    if (input.free) hud.setCross(this.cursorX, this.cursorY, sim.onTarget());
    else hud.setCross(window.innerWidth / 2, window.innerHeight / 2, sim.onTarget());
    const radar = this.radar;
    radar.yaw = sim.yaw;
    radar.pitch = sim.pitch;
    radar.halfWidth = Math.atan(tanH) / RAD;
    radar.halfHeight = Math.atan(tanV) / RAD;
    radar.flagged = sim.flagged();
    hud.drawRadar(sim.rocks, radar);
  }

  private happened(sim: ClearanceSim, e: SimEvent): void {
    switch (e.type) {
      case 'fired':
        ShipSounds.zap();
        this.hud?.fired();
        this.fireBeam(sim, e);
        // A hit that does not break the rock still shows: a few sparks off its face.
        if (e.hit) {
          this.burst(this.embers, e.x, e.y, e.z, 5, 5, 0.35, 1, 0.72, 0.35);
          _hit.set(-e.x, e.y, e.z).applyMatrix4(this.toWorld).project(this.mount.camera);
          this.hud?.pop((_hit.x * 0.5 + 0.5) * window.innerWidth, (0.5 - _hit.y * 0.5) * window.innerHeight);
        }
        break;
      case 'broke': {
        const w = SIZE_WEIGHT[e.size];
        ShipSounds.rockBreak(w);
        this.burst(this.dust, e.x, e.y, e.z, 16 + Math.round(w * 22), 3 + w * 4, 1.1 + w * 0.7, 0.42, 0.4, 0.38);
        this.burst(this.embers, e.x, e.y, e.z, 5 + Math.round(w * 6), 5 + w * 4, 0.7 + w * 0.4, 1, 0.62, 0.24);
        break;
      }
      case 'bump':
        gameState.noteMistake('clearance');
        if (++this.bumps >= CLEARANCE.OFFER_AFTER_BUMPS) this.offerAssist();
        ShipSounds.shieldThud();
        // The whole window lights for a moment: asked for like any other flash, and kept faint
        // when one has just been shown or motion is reduced.
        this.bumpGlow = !motion.reduced && motion.requestFlash() ? 1 : 0.35;
        this.kick = 1;
        this.kickSide = e.x >= 0 ? -1 : 1;
        this.burst(this.embers, e.x, e.y, e.z, 8, 4, 0.5, 0.5, 0.8, 1);
        break;
      case 'waveStart':
        ShipSounds.waveStart();
        this.waveLit = CLEARANCE.WAVE_PAUSE;
        this.hud?.showRound(sim.wave + 1);
        break;
      case 'recharge':
        this.offerAssist();
        break;
      case 'cleared':
        this.cleared();
        break;
      default:
        // A split shows as the two rocks it leaves.
        break;
    }
  }

  /** The last rock is gone: the shield glows calm blue once, ORION says so, and the game hands back. */
  private cleared(): void {
    if (this.clearing >= 0 || this.completed) return;
    this.clearing = CLEAR_HOLD;
    this.calmFor = 0;
    gameState.notePuzzleSolved('clearance');
    ShipSounds.hullClear();
    orionSays('orion.clearance.done');
    this.hud?.setNote('clearance.clear');
    this.hud?.setRocks(0);
  }

  private finish(): void {
    if (this.completed) return;
    this.completed = true;
    this.clearing = -1;
    this.stop();
    this.onComplete();
  }

  /** Takes down everything start() put up. The sky's last motes are left to fade on their own. */
  private stop(): void {
    if (!this.hud) return;
    this.hud.dispose();
    this.hud = null;
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('pointerlockerror', this.onLockError);
    if (this.lockedOut) InputManager.captureAllowed = true;
    this.lockedOut = false;
    for (const undo of this.undo.splice(0)) undo();
    UIManager.setCrosshairVisible(true);
    UIManager.setLookPromptEnabled(true);
  }

  // ------------------------------------------------------------------ drawing

  /** The rocks in flight and the idle ones, written to the two batches in world space. */
  private drawRocks(): void {
    const m = this.toWorld.elements;
    for (let b = 0; b < this.batches.length; b++) this.batches[b].begin();
    const sim = this.sim;
    if (sim) {
      for (let i = 0; i < sim.rocks.length; i++) {
        const r = sim.rocks[i];
        if (!r.alive) continue;
        const grown = smooth(clamp01(r.age / GROW_IN));
        this.addRock(m, i, r.x, r.y, r.z, r.radius * grown, r.age * (0.35 + r.seed * 0.9) + r.seed * TAU, r.seed);
      }
    }
    if (this.idleOut > 0) {
      const out = smooth(this.idleOut);
      for (let i = 0; i < this.idle.length; i++) {
        const r = this.idle[i];
        // Slowly across the window and back: far enough out that the turn is never seen.
        const x = r.x + Math.sin(this.time * 0.05 * r.drift + r.seed * TAU) * 14;
        this.addRock(m, i, x, r.y, r.z, r.radius * out, this.time * r.spin + r.seed * TAU, r.seed);
      }
    }
    for (let b = 0; b < this.batches.length; b++) this.batches[b].end();
  }

  /** A rock at (x, y, z) in the rules' frame, drawn by the model its slot picks. */
  private addRock(m: ArrayLike<number>, slot: number, x: number, y: number, z: number, radius: number, turn: number, seed: number): void {
    const hx = -x;
    this.batches[slot % this.batches.length].add(m[0] * hx + m[4] * y + m[8] * z + m[12], m[1] * hx + m[5] * y + m[9] * z + m[13], m[2] * hx + m[6] * y + m[10] * z + m[14], radius, turn, seed);
  }

  /** Throws `count` motes out from a point (the rules' frame), at up to `speed`, in a colour. */
  private burst(motes: Motes, x: number, y: number, z: number, count: number, speed: number, seconds: number, r: number, g: number, b: number): void {
    for (let i = 0; i < count; i++) {
      // A direction on the sphere and a speed, cheaply: three throws, not normalised (it is dust).
      const vx = (Math.random() * 2 - 1) * speed;
      const vy = (Math.random() * 2 - 1) * speed;
      const vz = (Math.random() * 2 - 1) * speed;
      const k = 0.5 + Math.random() * 0.5;
      motes.spawn(-x, y, z, -vx, vy, vz, seconds * (0.6 + Math.random() * 0.6), r * k, g * k, b * k);
    }
  }

  private fireBeam(sim: ClearanceSim, e: SimEvent): void {
    const holder = this.holder!;
    const from = _from;
    if (this.mount.muzzle) {
      holder.worldToLocal(this.mount.muzzle.getWorldPosition(from));
    } else {
      // No barrel to show: the beam leaves from under the view, a little ahead of the eye.
      const cp = Math.cos(sim.aimPitch * RAD);
      from.set(-Math.sin(sim.aimYaw * RAD) * cp * 1.2, Math.sin(sim.aimPitch * RAD) * 1.2 - 0.45, Math.cos(sim.aimYaw * RAD) * cp * 1.2);
    }
    _to.set(-e.x, e.y, e.z).sub(from);
    const length = _to.length();
    this.beam.position.copy(from);
    this.beam.quaternion.setFromUnitVectors(_ahead, _to.divideScalar(length));
    this.beam.scale.set(1, 1, length);
    this.beamLeft = CLEARANCE.BEAM_SECONDS;
  }

  private drawBeam(dt: number): void {
    this.beamLeft -= dt;
    const k = clamp01(this.beamLeft / CLEARANCE.BEAM_SECONDS);
    this.beam.visible = k > 0;
    this.beamCore.opacity = k;
    this.beamGlow.opacity = k * 0.5;
  }

  private drawShield(dt: number): void {
    this.bumpGlow = Math.max(0, this.bumpGlow - dt * 2.6);
    let level = this.bumpGlow * this.bumpGlow * 0.3;
    let colour = SHIELD_BUMP;
    if (this.sim?.phase === 'recharge') level = Math.max(level, 0.05 + 0.03 * Math.sin(this.time * 9));
    if (this.calmFor >= 0) {
      // Once, slowly up and slowly away.
      this.calmFor += dt;
      const k = this.calmFor / CLEAR_HOLD;
      if (k >= 1) this.calmFor = -1;
      else {
        level = Math.max(level, Math.sin(Math.PI * k) * 0.16);
        colour = SHIELD_CALM;
      }
    }
    const material = this.shield.material;
    this.shield.visible = level > 0.002;
    if (!this.shield.visible) return;
    material.opacity = level;
    material.color.setHex(colour);
    if (this.shieldMap && !motion.reduced) this.shieldMap.offset.y = (this.time * 0.06) % 1;
  }
}

const _from = new THREE.Vector3();
const _to = new THREE.Vector3();
const _hit = new THREE.Vector3();
const _ahead = new THREE.Vector3(0, 0, 1);
