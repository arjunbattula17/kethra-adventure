import * as THREE from 'three';
import type { GameScene } from '../../../core/Engine';
import { MotionScope, damp, dampVec3, ease, motion } from '../../../motion';
import { UIManager } from '../../../ui/UIManager';
import { PanelManager } from '../../../ui/PanelManager';
import { AudioSystem } from '../../../audio/AudioSystem';
import { registerMiniGame } from '../../../debug/hooks';
import { gameState } from '../../../core/GameState';
import { t } from '../../../content/strings';
import type { StringKey } from '../../../content/strings';
import { GRADES } from '../../../core/GradeGlowPass';
import { getPointSprite } from '../../../galaxy/spaceDressing';
import { buildSkiff } from '../../../galaxy/skiff';
import type { Skiff } from '../../../galaxy/skiff';
import { buildWickmoth } from './wickmoth';
import type { Wickmoth } from './wickmoth';
import * as L from './layout';
import { frondClump } from './fronds';
import { LAMP_GREEN, POD_TEAL, POD_WARM, buildBeam, buildFarCanopy, buildLanding, buildMotes, buildSky, buildTrunks, buildVines, podGeometry } from './scenery';
import type { Beam, Landing, Motes, Sky } from './scenery';
import { applyPbr, pbrTexturesReady } from '../../../core/TextureLibrary';
import { getActiveEngine } from '../../../core/EngineRegistry';
import type { QualityTier } from '../../../core/PostProcessing';
import { GROVE_HAZE } from '../materials';
import { buildRobot } from '../robots';
import type { Robot } from '../robots';

/** Descent speed and braked (Shift) descent speed in m/s; horizontal acceleration and top speed. */
const DESCENT = 2.4;
const BRAKED = 0.9;
const ACCEL = 16;
const MAX_ACROSS = 7;
/** How far the lamp reaches, in metres. */
const LAMP_RANGE = 28;
/** Maximum number of lights that glow onto nearby boughs at once; one shader uniform slot each. */
const GLOW_SLOTS = 16;
const FROND_VARIANTS = 3;
/** A pod asleep is this much of its own colour: an ember, enough to be seen hanging there. */
const ASLEEP = 0.12;
/** Where Pip waits at the clearing's edge, and where it comes to once the skiff is down. */
const PIP_WAITS = new THREE.Vector3(3.4, 1.9, 14);
const PIP_COMES = new THREE.Vector3(0.5, 1.45, 4.3);

const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _s = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _c = new THREE.Color();

/**
 * Canopy minigame: steer the skiff down through five layers of boughs (layout.ts). The lamp wakes
 * the pods it touches, and lit pods light the nearby boughs for a few seconds. init builds the
 * scene; onEnter starts play.
 */
export class CanopyScene implements GameScene {
  readonly kind = 'CanopyScene';
  /** The lamp aims at the cursor. */
  readonly mouseLook = false;
  readonly usesAO = false;
  readonly grade = GRADES.kethra;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 900);
  /** Called after touchdown once the landing shot has finished. */
  onComplete: (() => void) | null = null;

  private fx = new MotionScope('game');
  private boughs = L.buildBoughs();
  private pods = L.podsFor(this.boughs);
  private podGlow = new Float32Array(this.pods.length);
  private boughMesh!: THREE.InstancedMesh;
  private podMesh!: THREE.InstancedMesh;
  private readonly glowSlots = Array.from({ length: GLOW_SLOTS }, () => new THREE.Vector4(0, -999, 0, 0));
  private skiff!: Skiff;
  private lamp!: THREE.SpotLight;
  private lampTarget = new THREE.Object3D();
  private lantern!: { group: THREE.Group; light: THREE.PointLight };
  private moth!: Wickmoth;
  /** Whether the moth is out, crossing layer 4 (updateMoth). */
  private mothNear = false;
  private sky!: Sky;
  private motes!: Motes;
  private beam!: Beam;
  private landing!: Landing;
  /** The tender that meets whoever lands: it comes out to the pad as the skiff touches down. */
  private pip!: Robot;
  private podHalo!: THREE.BufferAttribute;
  /** Each pod's own colour: most are the grove's sea-green, some the warm of a lamp. */
  private podTint: THREE.Color[] = [];
  private readonly lampFrom = new THREE.Vector3();
  private shadowBlob!: THREE.Mesh;
  private sparks!: THREE.Points;
  private sparkLife = new Float32Array(60);
  private sparkVel = new Float32Array(60 * 3);
  private scarMat!: THREE.SpriteMaterial;

  // The skiff's state.
  private readonly pos = new THREE.Vector3(L.START.x, L.START.y, L.START.z);
  private readonly vel = new THREE.Vector3();
  private phase: 'waiting' | 'fly' | 'climb' | 'landed' = 'waiting';
  private pips = 3;
  private passed = -1;
  private scrapeCooldown = 0;
  private time = 0;
  private readonly kick = new THREE.Vector3();
  private readonly kickVel = new THREE.Vector3();
  private readonly held = new Set<string>();
  private pointer = new THREE.Vector2();
  private pointerAt = -1e9;
  private stats: { traversal: number; perception: number; engineering: number };

  private panel: HTMLDivElement | null = null;
  private unregister: (() => void) | null = null;
  private readonly look = new THREE.Vector3();
  private readonly ray = new THREE.Raycaster();

  constructor() {
    const a = gameState.data.attributes;
    this.stats = { traversal: a.traversal, perception: a.perception, engineering: a.engineering };
  }

  async init(): Promise<void> {
    const s = this.scene;
    const tier: QualityTier = getActiveEngine()?.getQualityTier() ?? 'medium';
    // The valley's own night air: far boughs and trunks fade into it, they are not lost in black.
    s.background = new THREE.Color(GROVE_HAZE);
    s.fog = new THREE.FogExp2(GROVE_HAZE, 0.008);
    // Kethra's cold moon above the canopy (DESIGN §2), and what the haze gives back: enough to show
    // the leaves' and the skiff's upper faces and the shape of the forest standing round, never the
    // gaps below, which stay the lamp's to find.
    s.add(new THREE.HemisphereLight(0x3a6878, 0x06120e, 0.4));
    const moon = new THREE.DirectionalLight(0x9fb9e6, 0.95);
    moon.position.set(-30, 100, 20);
    s.add(moon);

    this.sky = buildSky();
    s.add(this.sky.mesh, buildTrunks(tier), buildFarCanopy(tier));
    this.buildBoughs();
    s.add(buildVines(this.boughs, tier));
    this.buildPods();
    this.landing = buildLanding(tier);
    s.add(this.landing.group);
    // The pad's studs are small; this is the pool of amber they lay on the paving and the skiff's belly.
    const pool = new THREE.PointLight(0xffb45a, 14, 18, 1.5);
    pool.position.set(0, 2, 0);
    s.add(pool);
    this.buildLantern();
    this.motes = buildMotes(tier);
    this.beam = buildBeam();
    s.add(this.motes.points, this.beam.mesh);
    this.pip = buildRobot('pip');
    this.pip.group.position.copy(PIP_WAITS);
    s.add(this.pip.group);

    this.moth = buildWickmoth();
    this.moth.root.scale.setScalar(3);
    this.moth.root.position.set(-40, 52, 8);
    s.add(this.moth.root);

    this.skiff = buildSkiff();
    this.skiff.group.position.copy(this.pos);
    s.add(this.skiff.group, this.lampTarget);
    // A slow falloff: the lamp has to find a gap a layer below without bleaching the leaves beside it.
    this.lamp = new THREE.SpotLight(0xffe9c8, 8, LAMP_RANGE + 12, this.lampAngle(false), 0.6, 0.6);
    this.lamp.target = this.lampTarget;
    this.skiff.lampAnchor.add(this.lamp);

    this.shadowBlob = new THREE.Mesh(
      new THREE.CircleGeometry(1.2, 20).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false }),
    );
    s.add(this.shadowBlob);

    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(60 * 3).fill(-999), 3));
    this.sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ color: 0xffc27a, size: 3, sizeAttenuation: false, map: getPointSprite(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.sparks.frustumCulled = false;
    s.add(this.sparks);
    this.scarMat = new THREE.SpriteMaterial({ map: getPointSprite(), color: 0xff8a3a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });

    this.placeCamera(0, true);
    await pbrTexturesReady();
  }

  // ------------------------------------------------------------------ building

  /** Standard material plus an emissive glow from up to GLOW_SLOTS nearby lights (pods, lanterns).
   * With `veins`, the leaves' vertex colour shades the blade and the glow runs along its midrib. */
  private glowMaterial(color: number, veins = false): THREE.MeshStandardMaterial {
    const mat = new THREE.MeshStandardMaterial({ color, roughness: veins ? 0.58 : 0.95, metalness: 0, flatShading: true, vertexColors: veins, side: veins ? THREE.DoubleSide : THREE.FrontSide });
    const slots = this.glowSlots;
    // Leaves take the glow along their veins and tips; bark only a trace of it, or a lit pod turns
    // the bough it hangs from into a pale bar.
    const share = veins ? '0.24 * (vColor.g * vColor.g)' : '0.05';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uGlow = { value: slots };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGlowPos;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvec4 glowPos = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nglowPos = instanceMatrix * glowPos;\n#endif\nvGlowPos = (modelMatrix * glowPos).xyz;',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform vec4 uGlow[${GLOW_SLOTS}];\nvarying vec3 vGlowPos;`)
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>\nfor (int i = 0; i < ${GLOW_SLOTS}; i++) {\n  vec3 d = vGlowPos - uGlow[i].xyz;\n  totalEmissiveRadiance += vec3(0.14, 0.62, 0.44) * uGlow[i].w * exp(-dot(d, d) / 14.0) * ${share};\n}`,
        );
    };
    mat.customProgramCacheKey = () => (veins ? 'canopy-glow-veins' : 'canopy-glow');
    return mat;
  }

  private buildBoughs(): void {
    const n = this.boughs.length;
    const bark = this.glowMaterial(0x4a4236);
    applyPbr(bark, 'bark_willow', [1, 4]);
    this.boughMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.82, 1, 1, 8, 1).translate(0, 0.5, 0), bark, n);
    this.boughs.forEach((b, i) => this.boughMesh.setMatrixAt(i, this.boughMatrix(b.a, b.b, b.r)));
    this.boughMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.boughMesh);

    // Foliage clumps placed along each bough.
    const clumps: THREE.Matrix4[] = [];
    let k = 0;
    for (const b of this.boughs) {
      const len = Math.hypot(b.b.x - b.a.x, b.b.y - b.a.y, b.b.z - b.a.z);
      for (let d = 1.5; d < len; d += 2.4) {
        const t = d / len;
        const h = Math.sin(k++ * 12.9898) * 43758.5453;
        const r = h - Math.floor(h);
        _v.set(b.a.x + (b.b.x - b.a.x) * t, b.a.y + (b.b.y - b.a.y) * t + b.r * 0.9, b.a.z + (b.b.z - b.a.z) * t);
        _q.setFromAxisAngle(_up, r * 6.28);
        _s.set(1.1 + r * 1.1, 0.55 + r * 0.45, 1.1 + (1 - r) * 0.9);
        clumps.push(new THREE.Matrix4().compose(_v, _q, _s));
      }
    }
    // Three shapes of clump, dealt out in turn, each instance a little lighter or darker.
    const leaves = this.glowMaterial(0x2c7a4e, true);
    const tone = new THREE.Color();
    for (let v = 0; v < FROND_VARIANTS; v++) {
      const mine = clumps.filter((_, i) => i % FROND_VARIANTS === v);
      const foliage = new THREE.InstancedMesh(frondClump(0xf20d + v * 97), leaves, mine.length);
      mine.forEach((m, i) => {
        foliage.setMatrixAt(i, m);
        const h = Math.sin((i + v * 31) * 78.233) * 43758.5453;
        const f = h - Math.floor(h);
        // Each clump a little lighter or darker, and some leaning blue: no two alike under the lamp.
        foliage.setColorAt(i, tone.setRGB(0.72 + 0.4 * f, 0.8 + 0.3 * f, 0.78 + 0.5 * ((f * 7) % 1)));
      });
      foliage.instanceMatrix.needsUpdate = true;
      this.scene.add(foliage);
    }
  }

  private boughMatrix(a: L.Vec, b: L.Vec, r: number): THREE.Matrix4 {
    const dir = _v.set(b.x - a.x, b.y - a.y, b.z - a.z);
    const len = dir.length();
    _q.setFromUnitVectors(_up, dir.divideScalar(len || 1));
    return _m.compose(_s.set(a.x, a.y, a.z), _q, new THREE.Vector3(r, len, r));
  }

  /** The pods the lamp wakes: the valley's lantern pods, each with its halo. */
  private buildPods(): void {
    this.podMesh = new THREE.InstancedMesh(podGeometry(), new THREE.MeshBasicMaterial({ toneMapped: false }), this.pods.length);
    const at: number[] = [];
    this.pods.forEach((p, i) => {
      this.podMesh.setMatrixAt(i, _m.makeTranslation(p.at.x, p.at.y, p.at.z));
      const h = Math.sin((i + 3) * 91.17) * 43758.5453;
      this.podTint.push(new THREE.Color(h - Math.floor(h) < 0.3 ? POD_WARM : POD_TEAL));
      this.podMesh.setColorAt(i, _c.copy(this.podTint[i]).multiplyScalar(ASLEEP));
      at.push(p.at.x, p.at.y, p.at.z);
    });
    this.podMesh.instanceMatrix.needsUpdate = true;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    this.podHalo = new THREE.BufferAttribute(new Float32Array(this.pods.length * 3), 3);
    geo.setAttribute('color', this.podHalo);
    const halos = new THREE.Points(geo, new THREE.PointsMaterial({ map: getPointSprite(), size: 4.6, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    halos.frustumCulled = false;
    this.scene.add(this.podMesh, halos);
  }

  /** A lamp's glass hung on a chain over the first layer's gap, swinging: the one light that is awake. */
  private buildLantern(): void {
    const gap = L.LAYERS[0].gap;
    const group = new THREE.Group();
    group.position.set(gap.x, L.LAYERS[0].y + 16, gap.z);
    const bronze = new THREE.MeshStandardMaterial({ color: 0x3f6a5c, roughness: 0.55, metalness: 0.5 });
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 8.6, 4).translate(0, -4.3, 0), bronze);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.34, 10).translate(0, -8.5, 0), bronze);
    const glass = new THREE.Mesh(
      new THREE.LatheGeometry([[0, 0], [0.2, 0.14], [0.3, 0.48], [0.26, 0.8], [0.12, 1], [0, 1.04]].map(([r, y]) => new THREE.Vector2(r * 1.5, -y * 1.5)), 8).translate(0, -8.62, 0),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(LAMP_GREEN).multiplyScalar(1.9), toneMapped: false, fog: false }),
    );
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: getPointSprite(), color: LAMP_GREEN, transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    halo.position.y = -9.4;
    halo.scale.setScalar(6.5);
    group.add(chain, cap, glass, halo);
    const light = new THREE.PointLight(LAMP_GREEN, 16, 30, 1.4);
    light.position.y = -9.4;
    group.add(light);
    this.scene.add(group);
    this.lantern = { group, light };
  }

  // ------------------------------------------------------------------ play

  onEnter(): void {
    this.panel = document.createElement('div');
    this.panel.className = 'canopy-panel';
    document.getElementById('ui-root')!.appendChild(this.panel);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('blur', this.onBlur);
    this.unregister = registerMiniGame({ name: 'canopy', win: () => this.debugWin(), fail: () => this.debugFail() });
    this.phase = 'fly';
    this.renderPanel();
    this.say('mg2.orion.start');
    UIManager.setObjective(t('mg2.objective'));
  }

  private lampAngle(keyboardOnly: boolean): number {
    return (this.stats.engineering >= 2 ? 0.44 : 0.32) + (keyboardOnly ? 0.12 : 0);
  }

  update(dt: number): void {
    this.time += dt;
    const time = this.time;
    this.updateSway(time);
    this.updateLantern(time);
    this.updateMoth(dt, time);
    if (this.phase === 'fly') this.fly(dt, time);
    this.updateLamp(dt);
    this.updateGlow();
    this.updateSparks(dt);
    this.placeCamera(dt, false);
    const depth = 1 - Math.min(1, this.pos.y / L.START.y);
    (this.scene.fog as THREE.FogExp2).density = 0.0075 + 0.008 * depth;
    this.sky.update(this.camera.position, depth);
    this.motes.update(this.camera.position, time, window.innerHeight);
    this.beam.aim(this.skiff.lampAnchor.getWorldPosition(this.lampFrom), this.lampTarget.position, this.lamp.angle);
    this.skiff.thrusters.emissiveIntensity = 1.5 + 0.35 * Math.sin(time * 31) + 0.25 * Math.sin(time * 47);
    this.pip.update(dt * motion.ambient, time, this.camera.position);
  }

  private fly(dt: number, time: number): void {
    const h = this.held;
    const ax = (h.has('KeyW') || h.has('ArrowUp') ? 1 : 0) - (h.has('KeyS') || h.has('ArrowDown') ? 1 : 0);
    const az = (h.has('KeyD') || h.has('ArrowRight') ? 1 : 0) - (h.has('KeyA') || h.has('ArrowLeft') ? 1 : 0);
    const blocked = PanelManager.isOpen;
    this.vel.x += (blocked ? 0 : ax) * ACCEL * dt;
    this.vel.z += (blocked ? 0 : az) * ACCEL * dt;
    // Traversal 2 gives stronger damping, so the skiff responds more tightly.
    const damping = this.stats.traversal >= 2 ? 3.6 : 2.0;
    this.vel.x *= Math.exp(-damping * dt);
    this.vel.z *= Math.exp(-damping * dt);
    const across = Math.hypot(this.vel.x, this.vel.z);
    if (across > MAX_ACROSS) this.vel.multiplyScalar(MAX_ACROSS / across);
    const braking = h.has('ShiftLeft') || h.has('ShiftRight');
    this.vel.y = -(braking ? BRAKED : DESCENT);
    // Below the last layer, pull the skiff toward the landing pad at the origin.
    if (this.pos.y < L.LAYERS[L.LAYERS.length - 1].y - 3) {
      this.vel.x += -this.pos.x * 1.2 * dt;
      this.vel.z += -this.pos.z * 1.2 * dt;
    }
    this.pos.addScaledVector(this.vel, dt);

    const contact = L.collide(this.pos, L.SKIFF_RADIUS, this.boughs, time);
    if (contact) {
      this.pos.x += contact.normal.x * contact.depth;
      this.pos.y += contact.normal.y * contact.depth;
      this.pos.z += contact.normal.z * contact.depth;
      const vn = this.vel.x * contact.normal.x + this.vel.z * contact.normal.z;
      if (vn < 0) {
        this.vel.x -= contact.normal.x * vn * 1.6;
        this.vel.z -= contact.normal.z * vn * 1.6;
      }
      if (this.scrapeCooldown <= 0) this.scrape(contact);
    }
    this.scrapeCooldown -= dt;

    // The last passed layer is the checkpoint climbBack() returns to.
    for (const layer of L.LAYERS) {
      if (layer.index > this.passed && this.pos.y < layer.y - 4) {
        this.passed = layer.index;
        this.onLayerPassed(layer);
      }
    }
    if (this.pos.y <= L.LANDING.y + 0.45) this.touchdown();
    this.placeSkiff(dt);
  }

  private onLayerPassed(layer: L.Layer): void {
    AudioSystem.playTone(330 + layer.index * 60, 0.5, 'sine', 0.05);
    const next = L.LAYERS[layer.index + 1];
    if (next?.kind === 'pods') this.say('mg2.orion.pods');
    else if (next?.kind === 'sway') this.say('mg2.orion.sway');
    else if (next?.kind === 'moth') this.say('mg2.orion.moth');
    else if (next?.kind === 'drop') this.say('mg2.orion.drop');
    this.renderPanel();
  }

  /** Handles a bough hit: sparks, a camera kick, and one hull pip lost. */
  private scrape(contact: L.Contact): void {
    this.scrapeCooldown = 0.9;
    this.pips--;
    AudioSystem.playTone(90, 0.35, 'sawtooth', 0.08);
    const p = new THREE.Vector3(contact.point.x, contact.point.y, contact.point.z);
    this.burstSparks(p, new THREE.Vector3(contact.normal.x, contact.normal.y, contact.normal.z));
    if (!motion.reduced) this.kickVel.set(-contact.normal.x * 6, -3, -contact.normal.z * 6);
    const scar = new THREE.Sprite(this.scarMat);
    scar.position.copy(p);
    scar.scale.setScalar(0.9);
    this.scene.add(scar);
    this.renderPanel();
    if (this.pips <= 0) this.climbBack();
  }

  /** Moves the skiff back to the last passed layer's checkpoint and restores the hull. */
  private climbBack(): void {
    this.phase = 'climb';
    this.say('mg2.orion.climb');
    const from = this.pos.clone();
    const cp = L.checkpointFor(this.passed);
    const to = new THREE.Vector3(cp.x, cp.y, cp.z);
    this.vel.set(0, 0, 0);
    this.fx.tween({
      duration: motion.reduced ? 0.3 : 2.2,
      ease: ease.standard,
      update: (k) => {
        this.pos.lerpVectors(from, to, k);
        this.placeSkiff(0);
      },
      done: () => {
        this.pips = 3;
        this.phase = 'fly';
        this.renderPanel();
      },
    });
  }

  private touchdown(): void {
    this.phase = 'landed';
    this.pos.y = L.LANDING.y + 0.45;
    this.placeSkiff(0);
    AudioSystem.playSuccess();
    this.fx.tween({ duration: 0.5, update: (k) => this.skiff.gear.scale.set(1, 1 - 0.35 * Math.sin(k * Math.PI), 1) });
    this.burstSparks(new THREE.Vector3(this.pos.x, 0.7, this.pos.z), new THREE.Vector3(0, 1, 0), 0xb8b0a0, true);
    motion.conductor.duck(3);
    const quick = motion.reduced;
    this.fx.tween({ duration: quick ? 0.01 : 2.2, delay: quick ? 0 : 0.5, ease: ease.standard, update: (k) => this.landing.setAwake(k) });
    const from = this.pip.group.position.clone();
    this.fx.tween({ duration: quick ? 0.01 : 2.8, delay: quick ? 0 : 0.4, ease: ease.standard, update: (k) => this.pip.group.position.lerpVectors(from, PIP_COMES, k) });
    this.say('mg2.orion.down');
    this.panel?.remove();
    this.panel = null;
    this.fx.after(motion.reduced ? 1 : 3.2, () => this.onComplete?.());
  }

  private placeSkiff(dt: number): void {
    const g = this.skiff.group;
    g.position.copy(this.pos);
    g.rotation.z = dt ? damp(g.rotation.z, -this.vel.x * 0.045, 6, dt) : g.rotation.z;
    g.rotation.x = dt ? damp(g.rotation.x, this.vel.z * 0.06, 6, dt) : g.rotation.x;
    // Blob shadow on the nearest bough straight below, or on the ground.
    this.ray.set(this.pos, _v.set(0, -1, 0));
    this.ray.far = 60;
    const hit = this.ray.intersectObject(this.boughMesh, false)[0];
    const y = hit ? hit.point.y + 0.15 : 0.62;
    this.shadowBlob.position.set(this.pos.x, y, this.pos.z);
    (this.shadowBlob.material as THREE.MeshBasicMaterial).opacity = 0.55 * THREE.MathUtils.clamp(1 - (this.pos.y - y) / 40, 0.15, 1);
  }

  /** The mouse aims the lamp if it moved in the last 3 s; otherwise it follows the heading with a
   * wider cone. */
  private updateLamp(dt: number): void {
    const mouse = performance.now() - this.pointerAt < 3000;
    const aim = _v;
    if (mouse) {
      this.ray.setFromCamera(this.pointer, this.camera);
      const plane = new THREE.Plane(_up, -(this.pos.y - 16));
      if (!this.ray.ray.intersectPlane(plane, aim)) aim.copy(this.pos).add(new THREE.Vector3(6, -16, 0));
    } else aim.set(this.pos.x + 6 + this.vel.x * 2, this.pos.y - 16, this.pos.z + this.vel.z * 2);
    dampVec3(this.lampTarget.position, aim, dt ? 10 : 1e3, dt || 1);
    this.lamp.angle = this.lampAngle(!mouse);

    // Pods inside the cone light up for `lit` seconds; perception 2 keeps them lit longer.
    const lit = this.stats.perception >= 2 ? 6.5 : 4;
    const origin = this.skiff.lampAnchor.getWorldPosition(new THREE.Vector3());
    const dir = this.lampTarget.position.clone().sub(origin).normalize();
    const cos = Math.cos(this.lamp.angle);
    for (let i = 0; i < this.pods.length; i++) {
      const p = this.pods[i].at;
      const dx = p.x - origin.x;
      const dy = p.y - origin.y;
      const dz = p.z - origin.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < LAMP_RANGE && (dx * dir.x + dy * dir.y + dz * dir.z) / d > cos && this.phase !== 'landed') {
        if (this.podGlow[i] <= 0) AudioSystem.playTone(880 + (i % 5) * 110, 0.12, 'sine', 0.012);
        this.podGlow[i] = lit;
      } else if (this.podGlow[i] > 0) this.podGlow[i] = Math.max(0, this.podGlow[i] - dt);
    }
  }

  /** Updates pod colours and fills the glow slots with the strongest lights, weighted by distance
   * to the skiff. */
  private updateGlow(): void {
    const candidates: { at: L.Vec; w: number }[] = [];
    for (let i = 0; i < this.pods.length; i++) {
      const g = this.podGlow[i];
      const w = g > 0 ? Math.min(1, g / 1.2) : 0;
      _c.copy(this.podTint[i]).multiplyScalar(ASLEEP + w * 2.3);
      this.podMesh.setColorAt(i, _c);
      _c.copy(this.podTint[i]).multiplyScalar(0.05 + w * 0.6);
      this.podHalo.setXYZ(i, _c.r, _c.g, _c.b);
      if (w > 0) candidates.push({ at: this.pods[i].at, w });
    }
    this.podMesh.instanceColor!.needsUpdate = true;
    this.podHalo.needsUpdate = true;
    candidates.push({ at: this.lantern.light.getWorldPosition(new THREE.Vector3()), w: 1.6 });
    if (this.mothNear) candidates.push({ at: this.moth.root.position, w: 2.2 });
    const p = this.pos;
    candidates.sort((a, b) => b.w / (1 + Math.hypot(b.at.x - p.x, b.at.y - p.y, b.at.z - p.z) / 30) - a.w / (1 + Math.hypot(a.at.x - p.x, a.at.y - p.y, a.at.z - p.z) / 30));
    for (let i = 0; i < GLOW_SLOTS; i++) {
      const c = candidates[i];
      if (c) this.glowSlots[i].set(c.at.x, c.at.y, c.at.z, c.w);
      else this.glowSlots[i].set(0, -999, 0, 0);
    }
  }

  private updateSway(time: number): void {
    let any = false;
    this.boughs.forEach((b, i) => {
      if (!b.sway) return;
      const s = L.boughAt(b, time);
      this.boughMesh.setMatrixAt(i, this.boughMatrix(s.a, s.b, b.r));
      any = true;
    });
    if (any) this.boughMesh.instanceMatrix.needsUpdate = true;
  }

  private updateLantern(time: number): void {
    this.lantern.group.rotation.z = Math.sin(time * 1.1) * 0.22;
    this.lantern.group.rotation.x = Math.sin(time * 0.8 + 1) * 0.12;
  }

  /** The moth crosses layer 4 and counts as a glow light while visible. */
  private updateMoth(dt: number, time: number): void {
    const near = this.pos.y < L.LAYERS[2].y && this.pos.y > L.LAYERS[3].y - 12;
    this.mothNear = near;
    // The body hides and the light dims to nothing, but the light stays in the scene: every lit program
    // is compiled for a fixed number of point lights, and hiding the root on the first frame made three
    // new programs there (a 0.5 s freeze at the cut from the cruise on an Intel UHD laptop).
    this.moth.body.visible = near;
    if (!near) {
      this.moth.light.intensity = 0;
      return;
    }
    const k = ((time * 0.07) % 1) * 2 - 1;
    this.moth.root.position.set(k * 38, L.LAYERS[3].y - 5 + Math.sin(time * 0.9) * 1.5, 6 - k * 10);
    // Face along the path; local +z is forward.
    this.moth.root.rotation.y = Math.atan2(38, -10);
    this.moth.update(dt, time);
  }

  private burstSparks(at: THREE.Vector3, normal: THREE.Vector3, color = 0xffc27a, ring = false): void {
    (this.sparks.material as THREE.PointsMaterial).color.setHex(color);
    const pos = this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < 60; i++) {
      pos.setXYZ(i, at.x, at.y, at.z);
      if (ring) {
        const a = (i / 60) * Math.PI * 2;
        this.sparkVel.set([Math.cos(a) * 4, 0.3, Math.sin(a) * 4], i * 3);
      } else {
        this.sparkVel.set([normal.x * 4 + (Math.random() - 0.5) * 5, normal.y * 4 + Math.random() * 3, normal.z * 4 + (Math.random() - 0.5) * 5], i * 3);
      }
      this.sparkLife[i] = ring ? 1.4 : 0.35 + Math.random() * 0.35;
    }
    pos.needsUpdate = true;
  }

  private updateSparks(dt: number): void {
    const pos = this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
    let live = false;
    for (let i = 0; i < 60; i++) {
      if (this.sparkLife[i] <= 0) continue;
      live = true;
      this.sparkLife[i] -= dt;
      this.sparkVel[i * 3 + 1] -= 9 * dt;
      pos.setXYZ(i, pos.getX(i) + this.sparkVel[i * 3] * dt, pos.getY(i) + this.sparkVel[i * 3 + 1] * dt, pos.getZ(i) + this.sparkVel[i * 3 + 2] * dt);
      if (this.sparkLife[i] <= 0) pos.setXYZ(i, 0, -999, 0);
    }
    if (live) pos.needsUpdate = true;
  }

  /**
   * Damped follow camera behind and above the skiff; it pulls in to avoid boughs. After touchdown
   * it moves to a fixed landing view.
   */
  private placeCamera(dt: number, snap: boolean): void {
    const cam = this.camera;
    const want = _v;
    if (this.phase === 'landed') {
      want.set(this.pos.x - 9, 3.4, this.pos.z + 6.5);
      this.look.set(this.pos.x + 2, 1.2, this.pos.z - 1);
    } else {
      want.set(this.pos.x - 8.5, this.pos.y + 5.5, this.pos.z);
      this.look.set(this.pos.x + 6, this.pos.y - 7, this.pos.z);
      // Keep a bough from coming between the camera and the skiff.
      const toCam = want.clone().sub(this.pos);
      const dist = toCam.length();
      this.ray.set(this.pos, toCam.normalize());
      this.ray.far = dist;
      const hit = this.ray.intersectObject(this.boughMesh, false)[0];
      if (hit) want.copy(this.pos).addScaledVector(toCam, Math.max(2, hit.distance - 0.6));
    }
    if (snap) cam.position.copy(want);
    else dampVec3(cam.position, want, this.phase === 'landed' ? 1.6 : 5, dt);
    // Camera kick decays as a damped spring.
    if (dt) {
      this.kickVel.addScaledVector(this.kick, -60 * dt).multiplyScalar(Math.exp(-7 * dt));
      this.kick.addScaledVector(this.kickVel, dt);
    }
    cam.position.add(this.kick);
    cam.lookAt(this.look);
  }

  private renderPanel(): void {
    if (!this.panel) return;
    const layer = Math.min(L.LAYERS.length, this.passed + 2);
    const pips = [0, 1, 2].map((i) => `<span class="canopy-pip ${i < this.pips ? 'on' : ''}"></span>`).join('');
    const notes = [
      this.stats.traversal >= 2 ? t('mg2.stat.traversal') : '',
      this.stats.perception >= 2 ? t('mg2.stat.perception') : '',
      this.stats.engineering >= 2 ? t('mg2.stat.engineering') : '',
    ].filter(Boolean);
    this.panel.innerHTML = `<div class="eyebrow">${t('mg2.eyebrow', { n: String(layer) })}</div>
      <div class="canopy-hull"><span class="label">${t('mg2.hull')}</span>${pips}</div>
      ${notes.length ? `<ul class="minigame-stats">${notes.map((n) => `<li>${n}</li>`).join('')}</ul>` : ''}
      <div class="minigame-keys"><span><span class="keycap">WASD</span>${t('mg2.key.steer')}</span><span>${t('mg2.key.lamp')}</span><span><span class="keycap">Shift</span>${t('mg2.key.brake')}</span></div>`;
  }

  private say(key: StringKey): void {
    UIManager.showCaption(t(key), 4200);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    this.held.add(e.code);
    if (e.code.startsWith('Arrow')) e.preventDefault();
  };
  private onKeyUp = (e: KeyboardEvent): void => {
    this.held.delete(e.code);
  };
  private onBlur = (): void => this.held.clear();
  private onPointerMove = (e: PointerEvent): void => {
    this.pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    this.pointerAt = performance.now();
  };

  // ------------------------------------------------------------------ tests and the debug harness

  /** Debug win (F2): lands on the pad immediately; does nothing if already landed. */
  private debugWin(): void {
    if (this.phase === 'landed') return;
    this.pos.set(0, L.LANDING.y + 0.45, 0);
    this.vel.set(0, 0, 0);
    this.passed = L.LAYERS.length - 1;
    this.touchdown();
  }

  private debugFail(): void {
    if (this.phase !== 'fly') return;
    const b = this.boughs.find((x) => x.layer === Math.max(0, this.passed + 1)) ?? this.boughs[0];
    this.scrape({ bough: b, point: this.pos.clone(), normal: { x: 1, y: 0, z: 0 }, depth: 0 });
  }

  state(): { phase: string; pips: number; passed: number; pos: L.Vec; lit: number; lampAngle: number } {
    let lit = 0;
    for (const g of this.podGlow) if (g > 0) lit++;
    return { phase: this.phase, pips: this.pips, passed: this.passed, pos: { x: this.pos.x, y: this.pos.y, z: this.pos.z }, lit, lampAngle: this.lamp.angle };
  }

  onResize(width: number, height: number): void {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.fx.dispose();
    this.unregister?.();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('blur', this.onBlur);
    this.panel?.remove();
    UIManager.clearCaption();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) x.dispose();
    });
  }
}
