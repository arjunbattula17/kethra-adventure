import * as THREE from 'three';
import { getSharedEnvironment } from '../../core/Environment';
import { yieldToBrowser } from '../../core/prepare';
import { mulberry32 } from '../../core/rng';
import { damp, dampVec3 } from '../../motion';
import { PLANETS } from '../../galaxy/planetData';
import { buildPlanetInstance, planetTexturesReady, type PlanetInstance } from '../../galaxy/planetShader';
import { buildShipHull, type ShipHull } from '../../galaxy/shipHull';
import { buildSpaceSky, type SpaceSky } from '../../galaxy/spaceSky';
import { getPointSprite } from '../../galaxy/spaceDressing';
import { buildPlume } from '../../galaxy/cruise/pieces';
import { PLACED_VERTEX, rockGeometry, rockMaterial, rockTextures, type RockShape } from '../../galaxy/title/asteroids';
import { NAV_SCREEN } from '../interior/console';
import { ROCK_SHAPES, rockAt, type Rock, type RunConfig, type Ship } from './sim';

/**
 * Everything Belt Run draws in 3D: the Wren seen from a chase camera, the rocks, the dust and lane
 * marks that carry the speed, and Kethra ahead. It only draws what it is told: the rules are in
 * sim.ts and the phases in BeltRunGame.ts.
 *
 * Axes: the ship sits at z = 0 and flies toward -z; x is across the lane, y is up. A rock `ahead`
 * units in front of the ship is at z = -ahead.
 *
 * The picture is the whole console screen, but the top of that screen is behind a rail
 * (NAV_SCREEN.hiddenTop), so the composition lives below it: the camera looks only a little down
 * (CAMERA.pitch), which keeps the horizon the rocks come from just under the rail, and sits just
 * high enough to show the ship's back and its bank, with the ship in the lower half of what is seen.
 */

/** The picture's shape: the console screen's. */
const ASPECT = NAV_SCREEN.w / NAV_SCREEN.h;
/** The chase camera's vertical field of view, over the whole picture. */
const FOV = 36;
/**
 * The chase camera: how far behind the ship and above it, how far it looks down (degrees), and how
 * much of the ship's sideways and vertical motion it follows. Less than all of it, so the ship
 * swings across the frame; more of the vertical, because the frame is short.
 */
const CAMERA = { back: 8.8, up: 2.3, pitch: 5, followX: 0.78, followY: 0.8 } as const;
/** The camera looks at a point this far ahead of the ship. */
const LOOK_AHEAD = 34;
/** The Wren's length in lane units. */
const SHIP_LENGTH = 3;
/** Rocks one model can draw at once. A full field has about 50 in flight across the three models. */
const ROCK_CAPACITY = 44;
/** The big rocks outside the lane, for depth: how many, and how far ahead they start. */
const BACKDROP_ROCKS = 34;
const BACKDROP_DEPTH = 300;
const DUST = 240;
const DUST_DEPTH = 170;
/** Lane marks: corner brackets every this many units, this many of them. */
const MARK_SPACING = 46;
const MARK_COUNT = 6;
/** Kethra is drawn this far away and scaled to the size the run has earned (setKethra). */
const KETHRA_DISTANCE = 1400;
/**
 * Kethra on the screen, in degrees: its apparent radius at the start, at the end of the flight and
 * on arrival, and where its centre sits from dead ahead (`up` during the flight, then `arrived`).
 */
const KETHRA = { start: 1.9, flown: 7.5, arrived: 27, up: 0.5, arrivedAt: { right: 7, up: -20 } } as const;

/** The instrument's colours, the console screens' own (consoleTextures.ts). */
export const INK = { cyan: 0x4fd8f0, pale: 0xa8f0ff, amber: 0xd8a63a, alarm: 0xe0552f, grove: 0x5cd1b0 } as const;

const _p = new THREE.Vector3();
const _at = { x: 0, y: 0, ahead: 0 };
const smooth = (k: number) => k * k * (3 - 2 * k);
const clamp01 = (k: number) => Math.min(1, Math.max(0, k));
const rad = THREE.MathUtils.degToRad;

/** A rock model of mean radius 1, so a rock of radius `r` in the model is drawn `r` across. */
function unitRock(detail: number, seed: number, shape: RockShape, stretch: THREE.Vector3): THREE.BufferGeometry {
  // Nearly round: the model collides as a sphere, and a long thin rock would hit where it isn't.
  const geo = rockGeometry(detail, seed, shape, { stretch });
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  let mean = 0;
  for (let i = 0; i < pos.count; i++) mean += _p.fromBufferAttribute(pos, i).length();
  geo.scale(pos.count / mean, pos.count / mean, pos.count / mean);
  return geo;
}

/**
 * One rock model drawn many times: each instance has a place (centre and radius) and a spin (axis
 * and angle), written here every frame and applied on the GPU (asteroids.ts, PLACED_VERTEX). Drawn
 * with the title screen's stone, so the belt looks the same wherever the game shows it.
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
    // All zero to start with: every slot is drawn at no size, so the first real frame has nothing
    // left to upload.
    this.place = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.spin = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.seed = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < capacity; i++) this.spin.setXYZW(i, 0, 1, 0, 0);
    geo.setAttribute('aPlace', this.place);
    geo.setAttribute('aSpin', this.spin);
    geo.setAttribute('aSeed', this.seed);
    geo.instanceCount = capacity;
    this.mesh = new THREE.Mesh(geo, material);
    // Instances are everywhere along the lane; the mesh's own bounds mean nothing.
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
    this.place.needsUpdate = true;
    this.spin.needsUpdate = true;
    this.seed.needsUpdate = true;
  }
}

/** The soft shell that shows when the shields take a hit, and breathes while nothing can touch them. */
function buildShieldShell(): { mesh: THREE.Mesh; set(strength: number, colour: number): void } {
  const material = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(INK.cyan) }, uK: { value: 0 } },
    vertexShader: /* glsl */ `
      varying float vRim;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vRim = 1.0 - abs(dot(normalize(mat3(modelMatrix) * normal), normalize(cameraPosition - w.xyz)));
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uK;
      varying float vRim;
      void main() {
        // Clamped before pow(): MSAA can sample a varying just outside the triangle.
        float rim = pow(clamp(vRim, 0.0, 1.0), 2.4);
        gl_FragColor = vec4(uColor * (0.02 + rim * 0.55) * uK, 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), material);
  mesh.scale.set(1.05, 0.72, 1.6);
  mesh.renderOrder = 6;
  mesh.visible = false;
  return {
    mesh,
    set(strength, colour) {
      material.uniforms.uK.value = strength;
      material.uniforms.uColor.value.setHex(colour);
      mesh.visible = strength > 0.004;
    },
  };
}

export class BeltWorld {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, ASPECT, 0.1, 4000);

  private readonly cfg: RunConfig;
  private sky!: SpaceSky;
  private kethra!: PlanetInstance;
  private readonly sunPosition = new THREE.Vector3(-4200, 2600, 3200);
  private hull!: ShipHull;
  /** Carries the ship's position, bank, yaw and pitch; the hull sits inside it, nose to -z. */
  private readonly pivot = new THREE.Group();
  private plumes: ReturnType<typeof buildPlume>[] = [];
  private shield = buildShieldShell();
  private models: THREE.BufferGeometry[] = [];
  private rocks: RockBatch[] = [];
  private backdrop!: RockBatch;
  private backdropAt: { x: number; y: number; z: number; r: number; spin: number; seed: number }[] = [];
  private dust!: THREE.Points;
  private marks!: THREE.LineSegments;
  private markFlow = 0;
  private readonly rand = mulberry32(0xbe17);
  private bank = 0;
  private readonly look = new THREE.Vector3();
  private readonly want = new THREE.Vector3();
  private time = 0;

  constructor(cfg: RunConfig) {
    this.cfg = cfg;
  }

  /**
   * Builds the scene, a piece at a time so a frame of the room gets through between them. `low` is
   * the Performance tier: simpler rock models, fewer stars and specks.
   */
  async build(low: boolean): Promise<void> {
    const scene = this.scene;
    scene.background = new THREE.Color(0x02030a);
    scene.environment = getSharedEnvironment();
    scene.environmentIntensity = 0.55;
    // The lane marks and the dust fade into the distance rather than ending at a line.
    scene.fog = new THREE.Fog(0x02030a, 70, 250);

    this.sky = buildSpaceSky({ seed: 0xbe17, stars: low ? 900 : 1600 });
    scene.add(this.sky.group);

    // One sun behind the camera's left shoulder, so the faces toward the pilot are the lit ones;
    // Kethra's green comes back from ahead onto the hull.
    const sun = new THREE.DirectionalLight(0xfff1dc, 4.2);
    sun.position.copy(this.sunPosition);
    const bounce = new THREE.DirectionalLight(0x6fd6a8, 0.7);
    bounce.position.set(300, 200, -1400);
    scene.add(sun, bounce, new THREE.HemisphereLight(0x8fa6c8, 0x0c1016, 1.1));

    const def = PLANETS.find((p) => p.id === 'kethra')!;
    this.kethra = buildPlanetInstance({ ...def, radius: 1 }, new THREE.Vector3(0, 0, -KETHRA_DISTANCE), this.sunPosition, this.camera);
    this.kethra.group.rotation.z = 0.32;
    scene.add(this.kethra.group);
    await yieldToBrowser();

    this.hull = await buildShipHull();
    const hull = this.hull.group;
    const size = new THREE.Box3().setFromObject(hull).getSize(new THREE.Vector3());
    hull.scale.setScalar(SHIP_LENGTH / Math.max(size.x, size.z));
    // The hull is built nose to +x; the lane runs toward -z.
    hull.rotation.y = Math.PI / 2;
    this.hull.parts.windows.emissive.setHex(0xffb45a);
    this.hull.parts.windows.emissiveIntensity = 0.9;
    for (const at of this.hull.engineLocalPositions) {
      const plume = buildPlume();
      plume.mesh.position.copy(at);
      hull.add(plume.mesh);
      this.plumes.push(plume);
    }
    this.pivot.rotation.order = 'YXZ';
    this.pivot.add(hull, this.shield.mesh);
    scene.add(this.pivot);
    await yieldToBrowser();

    // The title screen's stone, lit by the same sun as the hull, with a cool edge from the sky.
    const sunDir = this.sunPosition.clone().normalize();
    const stone = rockMaterial(
      PLACED_VERTEX,
      { sunDir, rimDir: new THREE.Vector3(0.5, 0.6, -0.62).normalize(), bounceDir: new THREE.Vector3(0, 0.1, -1).normalize(), rimGain: 0.3 },
      {},
      { value: 1 },
    );
    const shapes: [RockShape, THREE.Vector3][] = [
      ['chunky', new THREE.Vector3(1.1, 0.9, 1)],
      ['angular', new THREE.Vector3(1, 0.86, 1.12)],
      ['chunky', new THREE.Vector3(1.14, 0.96, 0.9)],
    ];
    for (let i = 0; i < ROCK_SHAPES; i++) {
      const model = unitRock(low ? 2 : 3, 0x51 + i * 17, shapes[i][0], shapes[i][1]);
      this.models.push(model);
      const batch = new RockBatch(model, stone, ROCK_CAPACITY);
      scene.add(batch.mesh);
      this.rocks.push(batch);
      await yieldToBrowser();
    }
    this.backdrop = new RockBatch(this.models[0], stone, BACKDROP_ROCKS);
    for (let i = 0; i < BACKDROP_ROCKS; i++) {
      this.backdropAt.push({ x: 0, y: 0, z: 0, r: 1, spin: 0, seed: 0 });
      this.dealBackdrop(i, -this.rand() * BACKDROP_DEPTH);
    }
    scene.add(this.backdrop.mesh);

    const specks = low ? Math.round(DUST * 0.6) : DUST;
    const dust = new Float32Array(specks * 3);
    for (let i = 0; i < specks; i++) dust.set([(this.rand() * 2 - 1) * 34, (this.rand() * 2 - 1) * 16, 12 - this.rand() * DUST_DEPTH], i * 3);
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dust, 3).setUsage(THREE.DynamicDrawUsage));
    this.dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: getPointSprite(), size: 0.3, color: 0x9fb4c8, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.dust.frustumCulled = false;
    scene.add(this.dust);

    this.marks = this.buildMarks();
    scene.add(this.marks, this.camera);

    await Promise.all([planetTexturesReady(), rockTextures().ready]);
    this.setKethra(0, 0, 1);
    this.placeShip({ x: 0, y: 0, vx: 0, vy: 0 }, 0);
    this.placeCamera({ x: 0, y: 0, vx: 0, vy: 0 }, 0, 0, 0, true);
  }

  /**
   * Corner brackets at the lane's edges, flowing past: the console's own line language, which says
   * where the lane ends and how fast it is going by.
   */
  private buildMarks(): THREE.LineSegments {
    const w = this.cfg.HALF_W + 1.7;
    const h = this.cfg.HALF_H + 1.4;
    const arm = 1.6;
    const points: number[] = [];
    for (let i = 0; i < MARK_COUNT; i++) {
      const z = -i * MARK_SPACING;
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          points.push(sx * w, sy * h, z, sx * (w - arm), sy * h, z);
          points.push(sx * w, sy * h, z, sx * w, sy * (h - arm), z);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    const marks = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: INK.cyan, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
    marks.frustumCulled = false;
    return marks;
  }

  /** Deals backdrop rock `i` a place well outside the lane, at depth `z`. */
  private dealBackdrop(i: number, z: number): void {
    const b = this.backdropAt[i];
    const side = this.rand() < 0.5 ? -1 : 1;
    // Out to the sides, where the wide screen has room: above is behind the rail, and below a rock
    // passes under the camera as a slab across the bottom of the frame.
    b.x = side * (this.cfg.HALF_W + 9 + this.rand() * 60);
    b.y = (this.rand() * 2 - 1) * 20 + 4;
    b.z = z;
    b.r = 2 + this.rand() * this.rand() * 6;
    b.spin = 0.05 + this.rand() * 0.2;
    b.seed = this.rand();
  }

  // ------------------------------------------------------------------ per frame

  /**
   * Moves the dust, the lane marks and the backdrop rocks past at `closing` units/s. `density`
   * (0 to 1) is how much of the backdrop is out: the field thickens toward Kethra.
   */
  flow(closing: number, dt: number, density: number): void {
    this.time += dt;
    const step = closing * dt;
    const dust = this.dust.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < dust.count; i++) {
      let z = dust.getZ(i) + step;
      if (z > 12) z -= DUST_DEPTH;
      dust.setZ(i, z);
    }
    dust.needsUpdate = true;

    this.markFlow = (this.markFlow + step) % MARK_SPACING;
    this.marks.position.z = this.markFlow;

    const shown = BACKDROP_ROCKS * clamp01(density);
    this.backdrop.begin();
    for (let i = 0; i < BACKDROP_ROCKS; i++) {
      const b = this.backdropAt[i];
      b.z += step * 0.9;
      // Gone once level with the ship: by then it has left the side of the frame.
      if (b.z > b.r) this.dealBackdrop(i, b.z - BACKDROP_DEPTH);
      // Each one grows in as its turn comes, rather than appearing.
      const out = smooth(clamp01(shown - i));
      if (out > 0) this.backdrop.add(b.x, b.y, b.z, b.r * out, this.time * b.spin + b.seed * 6.28, b.seed);
    }
    this.backdrop.end();
    this.sky.update(this.camera);
    this.kethra.group.rotation.y += dt * 0.012;
    this.kethra.update(this.time, dt);
  }

  /**
   * Draws the rocks in flight at time `t`. A rock grows in over its first half second, far off.
   * `fade` (1 to 0) shrinks the whole field away, for the recalibration.
   */
  drawRocks(live: Rock[], t: number, fade = 1): void {
    for (const batch of this.rocks) batch.begin();
    for (const rock of live) {
      rockAt(rock, t, _at);
      const age = this.cfg.HORIZON - (rock.tMeet - t);
      // A struck rock tumbles away faster.
      const turn = rock.spin * t * (rock.spent ? 2.4 : 1) + rock.seed * 6.28;
      this.rocks[rock.shape].add(_at.x, _at.y, -_at.ahead, rock.r * smooth(clamp01(age / 0.5)) * fade, turn, rock.seed);
    }
    for (const batch of this.rocks) batch.end();
  }

  /**
   * Puts the ship where the model says, and leans it into its motion: it rolls and yaws toward a
   * turn and pitches with a climb, eased so a tap reads as a nudge and a hold as a bank. `pose`
   * moves it off that place (behind, below, rolled) for the entrance and the overload.
   */
  placeShip(ship: Ship, dt: number, pose: { z?: number; roll?: number; drop?: number } = {}): void {
    const cfg = this.cfg;
    this.bank = damp(this.bank, ship.vx / cfg.STEER_X, 9, dt);
    const idle = Math.sin(this.time * 1.3) * 0.05;
    this.pivot.position.set(ship.x, ship.y + idle - (pose.drop ?? 0), pose.z ?? 0);
    this.pivot.rotation.set((ship.vy / cfg.STEER_Y) * 0.2, -this.bank * 0.16, -this.bank * 0.55 + (pose.roll ?? 0));
  }

  /** Engine light and plumes, 0 (cold) to 1 (cruise). */
  setDrive(k: number): void {
    this.hull.parts.engines.emissiveIntensity = 1.9 * k;
    // The plumes point at the camera, where a full one hides the hull behind its own glare.
    this.plumes.forEach((plume) => plume.set(k * 0.45));
  }

  setShield(strength: number, colour: number): void {
    this.shield.set(strength, colour);
  }

  /**
   * Kethra's size, place and light. `progress` (0 to 1) is the flight, in which it grows from a
   * disc to a world; `arrival` (0 to 1) is the last approach, in which it comes to fill the
   * screen; `fade` lights it up from black for the scan.
   */
  setKethra(progress: number, arrival: number, fade: number): void {
    const flown = THREE.MathUtils.lerp(KETHRA.start, KETHRA.flown, Math.pow(clamp01(progress), 1.7));
    const degrees = THREE.MathUtils.lerp(flown, KETHRA.arrived, arrival);
    this.kethra.group.scale.setScalar(KETHRA_DISTANCE * Math.tan(rad(degrees)));
    // Just above the horizon while there is flying to do; it settles low and to one side as it
    // fills the frame, so its lit limb curves across the screen.
    const right = THREE.MathUtils.lerp(0, KETHRA.arrivedAt.right, arrival);
    const up = THREE.MathUtils.lerp(KETHRA.up, KETHRA.arrivedAt.up, arrival);
    this.kethra.group.position.set(KETHRA_DISTANCE * Math.tan(rad(right)), KETHRA_DISTANCE * Math.tan(rad(up)), -KETHRA_DISTANCE);
    this.kethra.setFade(fade);
  }

  /** Stars and dust, from dark (0) to lit (1): the scan resolving. */
  setReveal(k: number): void {
    this.sky.setBrightness(k);
    (this.dust.material as THREE.PointsMaterial).opacity = 0.75 * k;
  }

  setMarks(k: number): void {
    (this.marks.material as THREE.LineBasicMaterial).opacity = 0.5 * k;
    this.marks.visible = k > 0.01;
  }

  /**
   * Where a point of the scene falls on the picture: x and y from -1 to 1 (y up), and how big a
   * sphere of `radius` there looks, as a share of half the picture's height.
   */
  onScreen(x: number, y: number, z: number, radius: number, out: { x: number; y: number; radius: number }): void {
    _p.set(x, y, z);
    const distance = _p.distanceTo(this.camera.position);
    _p.project(this.camera);
    out.x = _p.x;
    out.y = _p.y;
    out.radius = Math.atan(radius / distance) / rad(FOV / 2);
  }

  kethraOnScreen(out: { x: number; y: number; radius: number }): void {
    const at = this.kethra.group.position;
    this.onScreen(at.x, at.y, at.z, this.kethra.group.scale.x, out);
  }

  /** Where a rock is on the picture at time `t` (onScreen). */
  rockOnScreen(rock: Rock, t: number, out: { x: number; y: number; radius: number }): void {
    rockAt(rock, t, _at);
    this.onScreen(_at.x, _at.y, -_at.ahead, rock.r, out);
  }

  /**
   * The chase camera (CAMERA), eased after the ship and rolling slightly with its bank. `shake`
   * (0 to 1) is a hit; `arrival` (0 to 1) lifts the view off the ship and onto Kethra.
   */
  placeCamera(ship: Ship, dt: number, shake: number, arrival: number, snap = false): void {
    const cam = this.camera;
    const height = ship.y * CAMERA.followY + CAMERA.up - arrival * 0.6;
    this.want.set(ship.x * CAMERA.followX, height, CAMERA.back - arrival * 2);
    if (snap) cam.position.copy(this.want);
    else dampVec3(cam.position, this.want, 6, dt);
    // Looking a little further across than the camera has moved turns the view into the bank.
    const drop = Math.tan(rad(CAMERA.pitch)) * (CAMERA.back + LOOK_AHEAD);
    _p.set(ship.x * 0.9, height - drop + arrival * 2.2, -LOOK_AHEAD);
    if (snap) this.look.copy(_p);
    else dampVec3(this.look, _p, 6, dt);
    cam.lookAt(this.look);
    if (shake > 0) {
      const t = this.time * 47;
      cam.position.x += Math.sin(t) * 0.22 * shake;
      cam.position.y += Math.cos(t * 1.31) * 0.16 * shake;
      cam.rotation.z += Math.sin(t * 0.83) * 0.02 * shake;
    }
    cam.rotation.z += -this.bank * 0.035;
    cam.updateMatrixWorld();
  }

  dispose(): void {
    const materials = new Set<THREE.Material>();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const material = mesh.material;
      for (const mat of Array.isArray(material) ? material : material ? [material] : []) materials.add(mat);
    });
    for (const mat of materials) mat.dispose();
    for (const model of this.models) model.dispose();
  }
}
