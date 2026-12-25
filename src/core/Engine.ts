import * as THREE from 'three';
import { InputManager } from './InputManager';
import { getSharedEnvironment, initSharedEnvironment, initSharedEnvironmentAsync, rebuildSharedEnvironment } from './Environment';
import { PostProcessing } from './PostProcessing';
import type { Band, QualityTier, ScreenEffect } from './PostProcessing';
import type { GradeProfile } from './GradeGlowPass';
import { UIManager } from '../ui/UIManager';
import { PanelManager } from '../ui/PanelManager';
import { setKitTextureMaxSize } from './textureCache';
import { applyShaderPatches, hasQuickLights, isLit, setQuickLights } from './shaderPatches';
import { motion } from '../motion';
import { span, timed } from './perfMarks';
import { takeProbedContext } from './glContext';
import { PACE, Pacer, compileProgressively, drawProgressively, drawablesOf, litMaterials, materialsOf, texturesOf, upgradeQuickLights, uploadProgressively, yieldToBrowser } from './prepare';
import type { Pace } from './prepare';
import { releaseLevelCaches } from './levelCaches';

export interface PrepareOptions {
  /** How much work per frame; defaults to loading-screen pace. The caller may change pacer.pace mid-way. */
  pacer?: Pacer;
  /** Progress through the current stage, for a loading bar. */
  onProgress?: (fraction: number, stage: 'build' | 'compile' | 'upload' | 'draw') => void;
  /** Called between the build and the GPU work. */
  onBuilt?: () => void;
}

/** A scene's name on the performance timeline ("ShipInteriorScene:init"). */
const kindOf = (scene: GameScene) => (scene as { kind?: string }).kind ?? 'scene';

// Per-tier renderer settings. Both can change at runtime (no GL context loss, no re-construction),
// shadows once the programs are there for it (Engine.refit) — only the WebGLRenderer's own creation-time
// flags (antialias, powerPreference) can't be changed after the fact, so those stay fixed.
const TIERS: Record<QualityTier, { pixelRatio: number; shadows: boolean }> = {
  high: { pixelRatio: 2, shadows: true },
  medium: { pixelRatio: 1.5, shadows: true },
  low: { pixelRatio: 1, shadows: false },
};

const TIER_ORDER: QualityTier[] = ['low', 'medium', 'high'];
const _size = new THREE.Vector2();

/** How long after a panel opens the work kept for it begins (Engine.turn): its own entrance, whose first drawing is dear, comes first. */
const PANEL_UP_MS = 500;
/** With no panel opened for this long, that work is done in play after all. The recorded walks between two puzzles take 20 to 50 s (docs/PERF_LOG.md, 2026-12-06). */
const NO_PANEL_MS = 120_000;
/** The quick lighting programs draw 6 to 16% slower than the ones that take their place (docs/PERF_LOG.md): a frame drawn with them is judged as this much of itself. */
const QUICK_LIGHTS_ALLOWANCE = 0.9;
/** An average frame this long in a cutscene and the quality steps down at once, seen or not: under 20 frames a second there is no motion to spoil. */
const DREADFUL_MS = 50;

/**
 * One-shot startup guess from two immediately-available signals. Logical core count alone was
 * the original heuristic, and it misclassifies the most common weak machine there is: a
 * many-core laptop on integrated graphics guessed 'high' and spent its first ~15-20s stuttering
 * while the runtime monitor walked the tier back down (the monitor never climbs, so the guess is
 * the ceiling for the whole session). The GPU string caps the guess: Intel UHD/HD and ARM
 * Chromebook parts and software rasterizers start at 'low', Iris and AMD integrated parts at
 * 'medium'. Chrome reports it through the ANGLE
 * wrapper ("ANGLE (Intel, Intel(R) Iris(R) Xe Graphics ..., D3D11)"), so substring matching is
 * the dependable shape. Unrecognized GPUs cap nothing — discrete parts stay on the core guess,
 * and the runtime monitor still corrects any leftover optimism within seconds of real play.
 */
function guessInitialTier(renderer: THREE.WebGLRenderer): QualityTier {
  const cores = navigator.hardwareConcurrency || 4;
  const coreGuess: QualityTier = cores <= 2 ? 'low' : cores <= 4 ? 'medium' : 'high';

  let gpu = '';
  try {
    const gl = renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase();
  } catch {
    // No renderer string — fall through to the core guess alone.
  }
  // Intel's UHD/HD parts and the ARM chips in Chromebooks start at Performance: measured on an Intel
  // UHD (Ice Lake G1), the Wren runs at ~35 fps on Balanced and ~50 on Performance even after the
  // 2026-09-27 performance pass (15 and 30 before it; docs/PERF_LOG.md). Guessing Balanced there
  // meant the benchmark stepped down after the ship's shaders were built, and a cold first load
  // compiled every one of them twice. Iris and AMD integrated graphics keep the Balanced guess; the
  // benchmark still checks all of them.
  let gpuCap: QualityTier = 'high';
  // A browser that hides the graphics chip (privacy settings: an empty string, "WebKit WebGL",
  // "Mozilla") tells us nothing, and a school machine is the likelier case: start on Performance,
  // the brief's rule for an unknown device. The start-up benchmark only ever steps down, so a fast
  // machine behind a masked name stays on Performance until the player picks a tier in Settings.
  if (!gpu.trim() || /^(webkit webgl|mozilla|generic renderer)$/.test(gpu.trim())) gpuCap = 'low';
  else if (/swiftshader|llvmpipe|software/.test(gpu)) gpuCap = 'low';
  else if (/uhd graphics|hd graphics|mali|adreno|powervr/.test(gpu)) gpuCap = 'low';
  else if (/intel|iris|radeon\(tm\) graphics|vega/.test(gpu)) gpuCap = 'medium';

  return TIER_ORDER[Math.min(TIER_ORDER.indexOf(coreGuess), TIER_ORDER.indexOf(gpuCap))];
}

export interface GameScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Builds the scene. A long build may `await pacer.tick()` between its pieces to let frames through. */
  init(pacer?: Pacer): void | Promise<void>;
  /** Called once the scene is current. A scene prepared ahead (prepareScene) runs its init while
   * another scene is still on screen, so its timelines and input start here, not in init. */
  onEnter?(): void;
  update(dt: number, elapsed: number): void;
  dispose(): void;
  /** Its sounds stopped and its ties to the rest of the game cut, for a scene that is taken down only later (Engine.dropAsideSlowly). dispose does the same. */
  leave?(): void;
  onResize?(width: number, height: number): void;
  /** For a scene that draws only what is in sight: what casts its shadows in place all the same (on), or only
   * what is in sight again (off). Asked for around the one frame in which they are painted anew. */
  showCasters?(on: boolean): void;
  /** For a scene with a version of its own for the bottom tier (the Wren): whether it is that, the lights it
   * goes without there, and the way down to it, in steps between which it must not be drawn. The programs are
   * made ready first (Engine.refit). The same way leads back up while it is `raisable` (Engine.raise). */
  readonly lowered?: boolean;
  readonly raisable?: boolean;
  lightsToDrop?(): THREE.Light[];
  adaptToTier?(tier: QualityTier): Iterable<void>;
  /** Opt out of screen-space ambient occlusion. Defaults to on. A scene that is mostly empty space
   * has nothing for GTAO to occlude, and the pass's half-resolution buffer instead paints visible
   * blocky rectangles across the sky and a hard square halo around additive sprites -- see the
   * with/without pair in renders/space-audit. */
  usesAO?: boolean;
  /** Declare that nothing in this scene that casts a shadow ever moves (meshes or lights — light
   * intensity changes are fine, they don't touch the depth map). The engine then renders the
   * scene's shadow maps once instead of every frame. Measured on the ship interior: the per-frame
   * shadow pass was ~1,100 of its ~2,470 draw calls, re-drawing an identical depth map. A scene
   * that opts in and later animates a caster must arm renderer.shadowMap.needsUpdate itself. */
  staticShadows?: boolean;
  /** Whether the scene aims with the captured mouse (first person). Defaults to on; scenes steered
   * by the cursor turn it off, so neither a click nor a closing panel captures the mouse there. */
  mouseLook?: boolean;
  /** This scene's colour grade (GradeGlowPass.ts, GRADES). Defaults to the interior's. */
  grade?: GradeProfile;
  /** Prepare on quick lighting programs until this kind of scene has had its unrolled ones compiled
   * once (shaderPatches.ts, QUICK_LIGHTS; Engine.upgradeQuickLights). For a scene whose first
   * preparation someone waits on: the Wren, behind the intro or a loading bar. */
  quickLights?: boolean;
  /** Empty the levels' asset caches once this scene is on screen (levelCaches.ts): the hub, which
   * nothing but the Wren's own assets has to stay loaded for. */
  releasesLevelCaches?: boolean;
  /** Opt out of waiting for the shared environment map before init. For a scene whose first frame
   * draws nothing lit (the title backdrop, which brings its lit hull in later, see TitleScene). */
  needsEnvironment?: boolean;
  /** Opt out of the runtime quality governor. The title backdrop is drawn while nothing of the game
   * is: a downgrade judged on it would follow the player into the Wren for the rest of the session. */
  governed?: boolean;
}

export class Engine {
  renderer: THREE.WebGLRenderer;
  // Timer, not Clock: three.js deprecated Clock (it printed a warning on every load).
  timer = new THREE.Timer();
  private current: GameScene | null = null;
  private rafId = 0;
  private running = false;
  private paused = false;
  private postFx: PostProcessing;
  private tier: QualityTier;
  // Rolling frame-time window the runtime monitor judges against — short enough to react within
  // a couple of seconds, long enough that one hitch (GC pause, texture upload) can't trigger a
  // downgrade on its own.
  private recentFrameMs: number[] = [];
  private lastDowngradeAt = -Infinity;
  // Loading is not evidence of a slow machine. A scene preparing in the background (the interior
  // builds behind the intro) and the first seconds after a handover (driver-deferred shader and
  // texture work) produce multi-second frames on any GPU; judged as gameplay, they walked an
  // RTX 4060 from high to low within the intro. The monitor ignores frames while either is true.
  private preparing = 0;
  private governorHoldUntil = 0;
  private static readonly POST_SCENE_GRACE_MS = 4000;
  // Set once a player explicitly picks a tier in the settings menu — from then on the automatic
  // downgrade monitor stops overriding their choice. Players who never open the menu keep the
  // fully automatic behavior above.
  private manualOverride = false;
  // Below-'low' relief valve for machines where even the low tier stays GPU-bound (old integrated
  // graphics): the same sustained-p95 evidence that walks the tier down keeps going, stepping the
  // internal render scale 1 -> 0.85 -> 0.7. Like the tier itself it never climbs back mid-session
  // (see the recordFrameForQuality note), and a manual tier choice resets it to 1.
  private renderScale = 1;
  private static readonly RENDER_SCALE_STEPS = [1, 0.85, 0.7];
  // Frames counted since the governor last judged; it sorts its window every 30 frames instead of
  // copying and sorting it on every frame (a per-frame allocation in the hot loop).
  private framesSinceJudged = 0;
  /** Set when the browser reports low battery: the loop then draws at most 30 frames a second. */
  private capTo30 = false;
  /** Set by the governor at the bottom tier when this machine can't hold ~45 fps: a steady 30
   * instead (see recordFrameForQuality). Unlike the tier it is judged per scene and cleared at each
   * scene change: on Intel UHD graphics the Wren needs it and Kethra holds 60 without it. */
  private steadyCap = false;
  /** Set while this scene runs at SMOOTH_SCALE because of the governor's trial (recordFrameForQuality);
   * cleared, with the resolution put back, at the next scene change. */
  private scaleTrial: 'off' | 'running' | 'failed' = 'off';
  /** The steady-30 cap as the governor set it. */
  private capVerdict = false;
  /** A steady 30 while the lighting upgrade is at work in play, on the bottom tier (turn). */
  private steadyForWork = false;
  /**
   * The governor's verdict per kind of scene, kept for the session: a scene that needed the cap or
   * 85% resolution gets it again from its first frame on the next visit. Judged afresh each time, the
   * Wren spent its first 5-10 s of every return aboard on Performance swinging between 60 and 20 fps
   * (grace period, judging window, resolution trial) before settling where it had settled before.
   */
  private verdicts = new Map<string, { cap: boolean; trial: 'off' | 'running' | 'failed' }>();
  private static readonly SMOOTH_SCALE = 0.85;
  private lastDrawAt = 0;
  /** Called after each drawn frame while the performance readout is open (debug/PerfOverlay.ts). */
  drawObserver: (() => void) | null = null;
  private contextLost = false;
  /** The governor has decided a step: it is taken before the next frame is worked out, not after this one is drawn (the loop). */
  private stepNext = false;
  /** The canvas was given a new size, which empties it, or a warm-up has drawn on it (drawEverythingOnce), or part of it was left out behind bars that now leave (setVisibleBand): the next pass of the loop draws, under a cap or an open panel too. */
  private emptied = false;
  /** The scene on screen has not had its first frame, which is what puts everything in it where it belongs. */
  private unplayed = false;
  /** The start-up check is drawing frames of its own (medianFrameMs): the loop stands still. Apart from `paused`, which is a panel's or the arcade's word alone. */
  private measuring = false;
  /** Set when the runtime governor stepped the tier down mid-play. Mid-play it leaves shadows as
   * they were (toggling them recompiles every shader, a multi-second freeze), so the full preset for
   * the new tier is applied at the next scene change, behind the cover, or aboard while a panel is up (refit). */
  private fullPresetPending = false;
  private toldAboutDowngrade = false;
  /** A step down has been decided on, in a cutscene, and waits for it to end (recordFrameForQuality). */
  private stepWaiting = false;
  /** Whether shadows are to be drawn. Aboard, the ship's programs have to be made for it first (refit). */
  private shadowsWanted = false;
  /** The scene on screen that has work waiting for a moment nothing is drawn (tend). */
  private tending: GameScene | null = null;
  /** Its room is half way from one version to another: neither moved nor drawn (refit). */
  private changingOver = false;

  constructor(container: HTMLElement) {
    // Before any program is built: every lit shader in the game includes the patched chunk.
    applyShaderPatches();
    // No multisampling and no depth buffer on the canvas itself: every frame reaches it as one
    // full-screen quad from the post-processing chain's last pass (PostProcessing.ts), which does its
    // own anti-aliasing on its own targets. A multisampled canvas smoothed nothing and still cost a
    // 4x colour and depth buffer (~33 MB at 1366x768 on a laptop that shares its RAM with the GPU)
    // and a resolve every frame.
    // The context main.ts created to check WebGL 2 works, with these same attributes (glContext.ts):
    // one context instead of two. three.js takes its alpha flag from a context it is handed, and
    // would then clear to transparent; clearing opaque keeps what it does with a context of its own.
    const probed = takeProbedContext();
    this.renderer = timed('engine:renderer', () =>
      // (three.js's typings still name the WebGL 1 context type; it only accepts WebGL 2 now.)
      new THREE.WebGLRenderer({ canvas: probed?.canvas, context: probed?.context as unknown as WebGLRenderingContext | undefined, antialias: false, depth: false, powerPreference: 'high-performance' }));
    if (probed) this.renderer.setClearAlpha(1);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    // PCFShadowMap: three.js r185 deprecated PCFSoftShadowMap and was already substituting this.
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // On by default, and it makes three.js call gl.getProgramInfoLog/getShaderInfoLog for every
    // program it builds — synchronous calls that force a GPU flush purely to report errors. This
    // scene compiles 91 distinct programs on boot and shader compilation is not cached across page
    // loads, so that cost is paid on every single load; measured, turning it off roughly halves the
    // main thread's blocking time during boot. Kept on in dev, where the custom shaders in
    // planetShader.ts and PostProcessing.ts are actually being edited and a compile error should
    // surface loudly rather than as a silently black screen.
    this.renderer.debug.checkShaderErrors = !import.meta.env.PROD;
    // Opaque draw order: grouped by shader program first. three.js sorts by material, and the Wren
    // has ~400 materials sharing ~70 programs in no particular order, so a frame switched program
    // 215 times for 520 draws, and every switch re-sends the program's light and camera uniforms.
    // Grouping cut frame time 6.7% and render-call JavaScript 7.6% on Intel UHD graphics
    // (docs/PERF_LOG.md, 2026-09-27). Within a program the order is three.js's own (material, then
    // plain meshes before instanced ones, then near to far): the two need programs of their own, and
    // three.js works out which again each time one material goes from one kind to the other. Sorting purely near to far was measured too: 6% slower, from the extra switches.
    // Transparent objects keep three.js's back-to-front order, which blending depends on.
    const props = this.renderer.properties;
    const programOf = (m: THREE.Material) => (props.get(m) as { currentProgram?: { id: number } }).currentProgram?.id ?? 0;
    // three.js numbers every material at creation; the typings don't declare it.
    const idOf = (m: THREE.Material) => (m as unknown as { id: number }).id;
    const variantOf = (item: THREE.RenderItem) => (item as unknown as { materialVariant: number }).materialVariant;
    this.renderer.setOpaqueSort((a: THREE.RenderItem, b: THREE.RenderItem) =>
      a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || programOf(a.material) - programOf(b.material) || idOf(a.material) - idOf(b.material) || variantOf(a) - variantOf(b) || a.z - b.z || a.id - b.id);
    container.appendChild(this.renderer.domElement);

    InputManager.init(this.renderer.domElement);

    this.tier = guessInitialTier(this.renderer);
    this.postFx = timed('engine:postfx', () => new PostProcessing(this.renderer, new THREE.Scene(), new THREE.PerspectiveCamera()));
    this.applyTier(this.tier);

    window.addEventListener('resize', () => this.handleResize());
    this.watchPixelRatio();

    // A browser can take the GPU context away (driver reset, too many tabs, a laptop switching
    // graphics). Default behaviour is a permanently black canvas. preventDefault asks for it back;
    // three.js rebuilds its GPU state on restore and re-uploads textures and geometry on next use.
    const canvas = this.renderer.domElement;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
      UIManager.toast('The browser reset the graphics. Restoring…', 'fail');
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.restores++;
      if (getSharedEnvironment()) {
        const env = rebuildSharedEnvironment(this.renderer);
        for (const s of [this.current, this.aside?.scene]) if (s?.scene.environment) s.scene.environment = env;
      }
      this.paintShadows();
      this.handleResize(true);
      // The skies, planets and hulls drawn once on the card itself (the title's, the flight's, the ending's).
      void import('../galaxy/title/bake').then(({ rebake }) => rebake()).catch(() => {});
      UIManager.toast('Graphics restored.', 'learn');
    });

    // Battery: where the browser reports it (Chromium), a laptop below 20% and unplugged drops to
    // 30 frames a second. Steady 30 costs half the GPU work of 60 and still reads as smooth.
    const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean; addEventListener: (t: string, f: () => void) => void }> };
    nav.getBattery?.().then((battery) => {
      const check = () => {
        this.capTo30 = !battery.charging && battery.level < 0.2;
      };
      check();
      battery.addEventListener('levelchange', check);
      battery.addEventListener('chargingchange', check);
    }).catch(() => {});
  }

  // `automatic` keeps the current shadow state: toggling shadowMap.enabled changes the program of
  // every shadow-receiving material, and the recompile froze the ship interior for ~7s — worse than
  // the frame time it was meant to save. Startup guesses and manual choices apply the full preset.
  private applyTier(tier: QualityTier, automatic = false): void {
    this.stepNext = false;
    const settings = TIERS[tier];
    const ratio = this.ratioNow();
    // Set again to what it is, it would empty the canvas all the same, behind the panel the change was made on.
    if (ratio !== this.renderer.getPixelRatio()) {
      this.renderer.setPixelRatio(ratio);
      this.emptied = true;
    }
    // Scenes loaded from here on decode kit textures at half size on the lowest tier — the
    // shared-VRAM integrated GPUs that land there gain ~75% of the kits' texture memory back.
    // Already-loaded scenes keep their current textures; the cache re-decodes on a tier change.
    setKitTextureMaxSize(tier === 'low' ? 1024 : Infinity);
    // The composer holds its own copy of the pixel ratio (snapshotted at construction) — without
    // this it keeps rendering at the old ratio and the result is scaled to fit the canvas.
    this.postFx.setPixelRatio(ratio);
    if (!automatic) this.wantShadows(settings.shadows);
    this.postFx.setQuality(tier);
  }

  /**
   * Shadows on or off. three.js takes them into account only when it picks a material's program, so on the
   * ship's own materials this did nothing until something else had it pick again: they are changed over
   * together, at a moment nothing is drawn (refit). No other scene has a light that casts any.
   */
  private wantShadows(wanted: boolean): void {
    this.shadowsWanted = wanted;
    if (!this.current?.adaptToTier) this.renderer.shadowMap.enabled = wanted;
  }

  /**
   * Paints the shadow maps of a scene that has them painted once, with everything that casts one in place
   * wherever the player stands: painted in the next frame, they would hold only what is in sight in it, and
   * from another room that is nothing of the Watch Room. Off screen, so that nobody sees what is put in place.
   */
  private paintShadows(): void {
    const { current: scene, renderer } = this;
    if (!scene || !renderer.shadowMap.enabled || renderer.shadowMap.autoUpdate) return;
    scene.showCasters?.(true);
    renderer.shadowMap.needsUpdate = true;
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(this.compileTarget);
    try {
      renderer.render(scene.scene, scene.camera);
    } finally {
      renderer.setRenderTarget(previous);
      scene.showCasters?.(false);
    }
  }

  // Runtime downgrade path: the startup guess is a crude core-count heuristic, and even a
  // correctly-classified device can bog down in a scene the guess didn't account for (Kethra's
  // foliage density vs. the ship interior's draw calls are very different costs). Sampled from
  // the real per-frame dt the game loop already computes — this *is* the p95 metric
  // tools/frame-trace.mjs measures offline, just computed continuously during actual play.
  // One-directional and rate-limited: never upgrades back up mid-session (a mid-play quality
  // jump reads as more jarring than staying conservative), and won't fire again for 5s after a
  // downgrade so the renderer has time to actually recover before being judged again.
  private recordFrameForQuality(dtMs: number): void {
    if (this.manualOverride) return; // player has chosen a tier themselves — stop overriding it
    // At the bottom tier the steady-30 cap and the render-scale steps are what's left; stop only
    // once those run out too.
    const atFloor = this.tier === 'low' && this.renderScale <= Engine.RENDER_SCALE_STEPS[Engine.RENDER_SCALE_STEPS.length - 1];
    if (atFloor && this.steadyCap) return;
    if (this.stepWaiting && !UIManager.isCinematic()) return this.stepDown();
    const now = performance.now();
    if (this.preparing > 0 || now < this.governorHoldUntil) return;
    this.recentFrameMs.push(this.onQuickLights ? dtMs * QUICK_LIGHTS_ALLOWANCE : dtMs);
    if (this.recentFrameMs.length < 60) return;
    if (this.recentFrameMs.length > 90) this.recentFrameMs.shift();

    if (now - this.lastDowngradeAt < 5000) return;
    if (++this.framesSinceJudged < 30) return;
    this.framesSinceJudged = 0;

    const sorted = [...this.recentFrameMs].sort((a, b) => a - b);
    const p95 = sorted[Math.floor(sorted.length * 0.95)];
    let total = 0;
    for (const ms of this.recentFrameMs) total += ms;
    const average = total / this.recentFrameMs.length;
    // Steady 30 before anything else at the bottom tier. A machine averaging under ~45 fps on a
    // 60 Hz screen shows each frame for one refresh or two in no fixed pattern, which reads as judder
    // when the camera turns; drawing every other refresh shows every frame for exactly two. It also
    // halves the GPU's work, which keeps a fanless laptop from heating up and throttling further.
    // The brief's rule: a stable 30 beats a 20-60 swing.
    //
    // Before the cap, one try at a slightly lower render resolution: on an Intel UHD laptop the Wren's
    // frame is set by per-pixel lighting (half the pixels saved 13 ms of its ~27), and at 85% scale it
    // can hold ~45 fps or better, which reads smoother than a steady 30. If it still misses, the
    // resolution goes back and the cap comes on as before. Frequent misses with an average near 50 fps
    // (p95 over 33 ms) count too: uncapped at the bottom tier, they went straight to the relief valve
    // below, which lowered the resolution and then capped anyway.
    // Judged against the frame budget in force: under the low-battery cap every frame lasts ~33 ms
    // on purpose, which the uncapped bars would read as a struggling machine.
    // The steady-30 cap's own budget below already allows for 30 fps; the two caps are one cap.
    const batteryCap = this.capTo30 && !this.steadyCap ? 2 : 1;
    const struggling = average > 22 * batteryCap || (p95 > 33.3 * batteryCap && average > 20 * batteryCap);
    const relief = this.tier === 'low' && !this.steadyCap && struggling;
    // Capped frames last two refreshes (33.3 ms) by design, so under the cap a frame only counts as
    // missed once it takes a third.
    const budget = this.steadyCap ? 40 : 33.3;
    // A frame that misses one vsync lasts ~33.4ms, so a burst of isolated misses on a machine
    // otherwise holding 60fps clears the p95 bar by itself — measured on an RTX 4060, 13 such
    // frames in 15s were enough to walk it to 'low'. Requiring the average to be off 60fps too
    // keeps that jitter out while still catching a machine that is genuinely GPU-bound.
    // sustained sub-30fps at p95 with a sub-50fps average — a real, felt stutter, not jitter
    const missing = !atFloor && p95 > budget * batteryCap && average > 20 * batteryCap;
    if (!relief && !missing) return;
    // A step makes the canvas and every buffer again at another size, and the picture changes with it. In the
    // middle of a cutscene that is seen, so there it waits for the end, or for the cover that ends it.
    if (UIManager.isCinematic() && average < DREADFUL_MS) this.stepWaiting = true;
    else this.stepDown();
  }

  /** One step down from where the graphics are: a tier, and at the bottom one the relief this scene is given. */
  private stepDown(): void {
    this.stepWaiting = false;
    this.lastDowngradeAt = performance.now();
    this.recentFrameMs.length = 0;
    if (this.tier === 'low' && !this.steadyCap) {
      const scale = this.renderScale;
      if (this.scaleTrial === 'off' && this.renderScale === 1) {
        this.scaleTrial = 'running';
        this.renderScale = Engine.SMOOTH_SCALE;
      } else {
        if (this.scaleTrial === 'running') {
          this.scaleTrial = 'failed';
          this.renderScale = 1;
        }
        this.steadyCap = true;
        this.capVerdict = true;
      }
      if (this.renderScale !== scale) this.takeStep();
      return;
    }
    if (this.tier !== 'low') {
      this.tier = this.tier === 'high' ? 'medium' : 'low';
    } else {
      const steps = Engine.RENDER_SCALE_STEPS;
      this.renderScale = steps[Math.min(steps.indexOf(this.renderScale) + 1, steps.length - 1)];
    }
    this.takeStep();
    this.fullPresetPending = true;
    void this.tend();
    this.noteDowngrade();
  }

  /** Behind a cover at once; in play before the next frame is worked out, since it empties the canvas and one has just been drawn. */
  private takeStep(): void {
    if (UIManager.isCovered()) this.applyTier(this.tier, true);
    else this.stepNext = true;
  }

  /** The step a cutscene kept waiting, behind the cover that ends it. The bottom tier's relief was that scene's own, and goes with it. */
  private stepBehindCover(): void {
    if (this.stepWaiting && this.tier !== 'low' && UIManager.isCovered()) this.stepDown();
    this.stepWaiting = false;
  }

  /**
   * Prepares a scene without making it current: init (asset fetch, geometry build), then warmScene.
   * Everything after init is done in small pieces between frames (prepare.ts), so it is safe to run
   * while another scene plays: the Wren prepares itself behind the intro. Pass the prepared scene to
   * setScene with `prepared: true` so it isn't initialized twice.
   */
  async prepareScene(scene: GameScene, opts: PrepareOptions = {}): Promise<void> {
    if (scene.needsEnvironment !== false) await this.ensureEnvironment();
    const pacer = opts.pacer ?? this.newPacer(PACE.loading);
    this.preparing++;
    this.inPreparation.add(scene);
    try {
      try {
        const t = performance.now();
        opts.onProgress?.(0, 'build');
        await scene.init(pacer);
        span(`${kindOf(scene)}:init`, t);
      } finally {
        this.preparing--;
      }
      opts.onBuilt?.();
      if (scene.quickLights && !this.upgradedKinds.has(kindOf(scene))) for (const m of litMaterials(scene.scene)) setQuickLights(m, true);
      await this.warmScene(scene, { ...opts, pacer });
    } finally {
      this.inPreparation.delete(scene);
    }
  }

  /** Kinds of scene whose unrolled lighting programs have been compiled (upgradeQuickLights). */
  private upgradedKinds = new Set<string>();
  /** The scene on screen is being drawn with its quick lighting programs. */
  private onQuickLights = false;
  /** When the engine was last paused, and when play last went on (or the scene came on screen). */
  private pausedAt = 0;
  private playingSince = 0;

  /**
   * The work the scene on screen still needs, done where it does not show: what a lower tier or a choice in
   * Settings asks of the room itself (refit), and then its full lighting programs (upgradeQuickLights).
   */
  private async tend(): Promise<void> {
    const scene = this.current;
    if (!scene?.adaptToTier || this.tending === scene) return;
    this.tending = scene;
    try {
      while (this.current === scene) {
        if (this.mayRaise(scene)) await this.raise(scene);
        else if (this.refitDue(scene)) await this.refit(scene);
        else if (this.onQuickLights) await this.upgradeQuickLights(scene);
        else break;
      }
    } catch (err) {
      console.warn('[engine] work on the scene on screen stopped', err);
    } finally {
      this.steadyForWork = false;
      if (this.tending === scene) this.tending = null;
    }
  }

  /** Whether the scene is still the one for a higher tier than the engine is on. */
  private mustAdapt(scene: GameScene): boolean {
    return this.tier === 'low' && scene.lowered === false;
  }

  private beforeLowering = new WeakMap<GameScene, { shadows: boolean; restores: number; quick: Map<THREE.Material, boolean> }>();

  private *lower(scene: GameScene, { shadows, restores }: { shadows: boolean; restores: number }): Generator<void, void> {
    this.beforeLowering.set(scene, { shadows, restores, quick: new Map(litMaterials(scene.scene).map((m) => [m, hasQuickLights(m)])) });
    yield* scene.adaptToTier!(this.tier);
  }

  private mayRaise(scene: GameScene): boolean {
    return this.tier !== 'low' && scene.raisable === true && this.beforeLowering.get(scene)?.restores === this.restores;
  }

  private refitDue(scene: GameScene): boolean {
    return this.fullPresetPending || this.mustAdapt(scene) || this.mayRaise(scene) || this.willDrawShadows() !== this.renderer.shadowMap.enabled;
  }

  private async raise(scene: GameScene): Promise<void> {
    if (!(await this.turn(scene, false)) || !this.mayRaise(scene)) return;
    const pacer = this.newPacer(PACE.background);
    const { shadows, quick } = this.beforeLowering.get(scene)!;
    this.renderer.shadowMap.enabled = shadows;
    if (!(await this.changeOver(scene, scene.adaptToTier!(this.tier), pacer))) return;
    if (!(await this.beginAnew(scene, pacer, (m) => quick.get(m) ?? true, shadows))) return;
    if (await this.turn(scene, false)) this.postFx.render();
    this.holdGovernor();
  }

  private async changeOver(scene: GameScene, steps: Iterable<void>, pacer: Pacer): Promise<boolean> {
    this.changingOver = true;
    try {
      // With the panel closed in the middle of it, the game waits for the rest, done in one go.
      for (const _step of steps) if (this.paused) await pacer.tick();
    } finally {
      this.changingOver = false;
    }
    if (this.current !== scene) return false;
    // What the governor had settled on for the room as it was is judged again for this one.
    this.steadyCap = this.capVerdict = false;
    this.scaleTrial = 'off';
    this.verdicts.delete(kindOf(scene));
    this.renderScale = 1;
    // The resolution alone: with the whole tier, its glow and contact shadows would come back over what has been switched since.
    this.handleResize();
    return true;
  }

  private async beginAnew(scene: GameScene, pacer: Pacer, onQuick: (m: THREE.Material) => boolean, paint: boolean): Promise<boolean> {
    const { renderer, compileTarget } = this;
    for (const o of drawablesOf(scene.scene)) for (const m of materialsOf(o)) m.needsUpdate = true;
    const lit = litMaterials(scene.scene);
    for (const m of lit) setQuickLights(m, onQuick(m));
    this.upgradedKinds.delete(kindOf(scene));
    this.onQuickLights = lit.some(hasQuickLights);
    if (paint) this.paintShadows();
    const changed = texturesOf(scene.scene).filter((t) => (renderer.properties.get(t) as { __version?: number }).__version !== t.version);
    await uploadProgressively(renderer, changed, pacer);
    return drawProgressively(renderer, scene.scene, scene.camera, compileTarget, pacer, 24, undefined, { turn: () => this.turn(scene, false) });
  }

  /**
   * Brings the scene on screen to the tier the engine is on, or to shadows switched on or off, while nothing
   * of it is drawn. Fewer lights, or no shadows, are other programs for everything in the ship, so those are
   * compiled first, with the scene put as it will be for each compile alone: a panel closed meanwhile goes back
   * to the room as it was, and the work goes on under the next. Only when all of them are there is the room
   * changed, in one go, and then drawn once off screen. On the quick lighting programs first, as when it was built.
   */
  private async refit(scene: GameScene): Promise<void> {
    const { renderer, compileTarget } = this;
    const { shadowMap } = renderer;
    const start = performance.now();
    const pacer = this.newPacer(PACE.background);
    const shadows = this.willDrawShadows();
    const adapt = this.mustAdapt(scene);
    const hidden = () => this.turn(scene, false);
    const wanted = async () => (await hidden()) && shadows === this.willDrawShadows() && adapt === this.mustAdapt(scene);
    const reprogram = adapt || shadows !== shadowMap.enabled;
    if (reprogram) {
      const going = adapt ? scene.lightsToDrop!() : [];
      const compiled = await compileProgressively(renderer, scene.scene, scene.camera, compileTarget, pacer, undefined, {
        turn: wanted,
        around: ([object], compile) => {
          const now = shadowMap.enabled;
          const own = materialsOf(object);
          const full = own.filter((m) => isLit(m) && !hasQuickLights(m));
          shadowMap.enabled = shadows;
          for (const l of going) l.visible = false;
          for (const m of full) setQuickLights(m, true);
          try {
            compile();
          } finally {
            shadowMap.enabled = now;
            for (const l of going) l.visible = true;
            for (const m of full) setQuickLights(m, false);
            // Else three.js would go on with the program it has just been given.
            for (const m of own) m.needsUpdate = true;
          }
        },
      });
      if (!compiled) return;
    }
    if (!(await wanted())) return;
    if (this.fullPresetPending) this.applyFullPreset(this.tier);
    if (reprogram) {
      const { enabled } = shadowMap;
      shadowMap.enabled = shadows;
      if (adapt && !(await this.changeOver(scene, this.lower(scene, { shadows: enabled, restores: this.restores }), pacer))) return;
      if (!(await this.beginAnew(scene, pacer, () => true, shadows && !enabled))) return;
    }
    // The post-processing chain may be a new one: drawn through once, still behind the panel.
    if (await hidden()) this.postFx.render();
    span(`${kindOf(scene)}:refit`, start);
    this.holdGovernor();
  }

  /**
   * Waits for a moment when work on the scene on screen shows in nothing: a panel is up, the engine is
   * paused and no frame of the game is drawn. The first is Relink, soon after the ship is boarded, and it
   * is up for longer than the lighting upgrade takes. With `orInPlay`, someone who opens none for NO_PANEL_MS
   * has the work done in play, but never in a cutscene or a change of scene. False once the scene has gone.
   */
  private async turn(scene: GameScene, orInPlay: boolean): Promise<boolean> {
    for (;;) {
      if (this.current !== scene) return false;
      const now = performance.now();
      // Paused by the arcade there is no panel, but a game that is being played. And a scene on its way (the
      // flight, the last shot) will be wanted sooner than this.
      const hidden = this.paused && PanelManager.isOpen && now - this.pausedAt > PANEL_UP_MS;
      const inPlay = orInPlay && !this.paused && now - this.playingSince > NO_PANEL_MS && !UIManager.isCinematic() && !UIManager.isCovered();
      const free = this.inPreparation.size === 0 && (hidden || inPlay);
      // The frames it shares the processor with are slow and uneven: not evidence for the governor, and on the
      // bottom tier a steady 30 rather than 24 to 36 (docs/PERF_LOG.md, 2026-09-30).
      this.steadyForWork = free && inPlay && this.tier === 'low';
      if (free && inPlay) this.holdGovernor();
      if (free) return true;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  /**
   * Moves the scene on screen from its quick lighting programs to the unrolled ones (prepare.ts,
   * upgradeQuickLights), at moments nothing of it is being drawn (turn). On an Intel UHD laptop the
   * Wren's unrolled programs are ~27 s of compiling cold: done this way the room is ready when the intro
   * ends, and draws 6-16% faster once they are in. At the pace of play all the same: the panel is animated,
   * and a puzzle is being played on it. Stops if the scene is replaced first; the next scene of its kind
   * starts on quick programs again and picks up where this left off (every program compiled so far stays
   * in three.js's cache).
   */
  private async upgradeQuickLights(scene: GameScene): Promise<void> {
    const start = performance.now();
    // A refit asked for meanwhile comes first: it changes the programs this would make.
    const turn = async () => (await this.turn(scene, true)) && !this.refitDue(scene);
    if (!(await upgradeQuickLights(this.renderer, scene.scene, scene.camera, this.compileTarget, this.newPacer(PACE.background), turn))) return;
    this.upgradedKinds.add(kindOf(scene));
    this.onQuickLights = false;
    span(`${kindOf(scene)}:upgradeLights`, start);
    this.holdGovernor();
  }

  /** Scenes being prepared while another is on screen; releaseTextures keeps what they use. */
  private inPreparation = new Set<GameScene>();

  /**
   * Frees the GPU copies of the textures the replaced scene drew with that neither `next` nor a scene
   * still being prepared, or put aside to come back to, uses. The images stay in the loaders' caches, so a later visit uploads them
   * again while it prepares. Before this, every level's file textures stayed on the GPU for the rest of
   * the session: 76 MB more aboard after Kethra and 102 MB more after Vessek, on Performance, on
   * graphics that share the laptop's memory (tools/texture-leaks.mjs). Render-target textures are left
   * alone: they have no image to upload again.
   */
  private releaseTextures(outgoing: THREE.Texture[], next: GameScene): void {
    for (const t of this.unusedTextures(outgoing, next)) t.dispose();
  }

  private unusedTextures(outgoing: THREE.Texture[], next: GameScene): THREE.Texture[] {
    if (!outgoing.length) return [];
    const keep = new Set(texturesOf(next.scene));
    for (const s of this.inPreparation) for (const t of texturesOf(s.scene)) keep.add(t);
    if (this.aside) for (const t of texturesOf(this.aside.scene.scene)) keep.add(t);
    // Copies of one image share its upload (three.js counts their users), so freeing one copy leaves
    // the image on the GPU for as long as a kept copy uses it.
    return outgoing.filter((t) => !keep.has(t) && !(t as { isRenderTargetTexture?: boolean }).isRenderTargetTexture);
  }

  /** Asks the level caches to free what neither the current scene nor one being prepared or put aside uses. */
  private releaseLevelCaches(): void {
    const geometries = new Set<THREE.BufferGeometry>();
    const images = new Set<unknown>();
    for (const s of [this.current, this.aside?.scene, ...this.inPreparation]) {
      if (!s) continue;
      s.scene.traverse((o) => {
        const g = (o as THREE.Mesh).geometry;
        if (g) geometries.add(g);
      });
      for (const t of texturesOf(s.scene)) images.add(t.image);
    }
    timed('engine:releaseLevelCaches', () => releaseLevelCaches({ geometries, images }));
  }

  /**
   * The GPU half of preparing a built scene: its programs, its textures and each object's first draw,
   * a few at a time. Run again after anything that changes the programs (a tier change's light budget).
   */
  async warmScene(scene: GameScene, opts: PrepareOptions = {}): Promise<void> {
    this.preparing++;
    this.readyFor.set(scene, this.programsFor());
    const pacer = opts.pacer ?? this.newPacer(PACE.loading);
    const report = opts.onProgress ?? (() => {});
    const kind = kindOf(scene);
    try {
      let t = performance.now();
      // Programs first, a few at a time (prepare.ts). They are compiled for the render target the
      // composer draws the scene into: three.js keys a program on the target bound when it is built,
      // and a compile with nothing bound built the canvas variant of every program (tone mapping, sRGB
      // output), so the first real frame compiled them all again, synchronously. Measured on Intel UHD
      // graphics, cold: 11.6 s of wasted compiling, then a 28 s freeze (docs/PERF_LOG.md, 2026-09-28).
      await compileProgressively(this.renderer, scene.scene, scene.camera, this.compileTarget, pacer, (f) => report(f, 'compile'));
      span(`${kind}:compile`, t);
      t = performance.now();
      await uploadProgressively(this.renderer, texturesOf(scene.scene), pacer, (f) => report(f, 'upload'));
      span(`${kind}:upload`, t);
      t = performance.now();
      await drawProgressively(this.renderer, scene.scene, scene.camera, this.compileTarget, pacer, 24, (f) => report(f, 'draw'));
      span(`${kind}:firstDraw`, t);
    } finally {
      this.preparing--;
      this.holdGovernor();
    }
  }

  /**
   * Prepares a scene that is drawn into a texture inside the one on screen (Belt Run, on the Wren's
   * console): its programs, its textures and each object's first draw into `target`, a few at a time
   * as warmScene does, so it can be made ready while the room is being played.
   */
  async warmInset(scene: THREE.Scene, camera: THREE.Camera, target: THREE.WebGLRenderTarget, pacer: Pacer): Promise<void> {
    this.preparing++;
    try {
      await compileProgressively(this.renderer, scene, camera, target, pacer);
      await uploadProgressively(this.renderer, texturesOf(scene), pacer);
      await drawProgressively(this.renderer, scene, camera, target, pacer, 24);
    } finally {
      this.preparing--;
      this.holdGovernor();
    }
  }

  /**
   * The environment map every scene lights its metals with, made on first need rather than with the
   * engine: 0.9-1.3 s on a first visit to an Intel UHD laptop, nearly all of it compiling its shaders,
   * which Environment.ts now does off the page's thread. boot.ts asks for it while the title screen
   * waits; otherwise the first scene's preparation waits for it, behind the loading bar.
   */
  ensureEnvironment(): Promise<void> {
    if (getSharedEnvironment()) return Promise.resolve();
    this.environmentPending ??= (async () => {
      const start = performance.now();
      try {
        await initSharedEnvironmentAsync(this.renderer, this.compileTarget);
      } catch {
        initSharedEnvironment(this.renderer); // the plain way, if the parallel route fails
      }
      span('engine:environment', start);
    })();
    return this.environmentPending;
  }

  private environmentPending: Promise<void> | null = null;

  /** A pacer for scene preparation, fenced on this renderer's GPU queue (see Pacer). */
  newPacer(pace: Pace): Pacer {
    return new Pacer(pace, this.renderer.getContext() as WebGL2RenderingContext);
  }

  /** The off-screen target scene preparation compiles and draws against; see prepareScene. */
  private compileTarget = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType });

  /**
   * A scene put aside whole by setScene's `keep`, to come back to: its programs and its textures stay on
   * the GPU. With it, what its programs were compiled for when it went.
   */
  private aside: { scene: GameScene; shadows: boolean; restores: number } | null = null;
  /** How many times the browser has given the graphics context back: all that was on the GPU was lost each time. */
  private restores = 0;

  /** What a scene's programs depend on that isn't its own: whether shadows are drawn, and the context they were compiled in. */
  private programsFor(): string {
    return `${this.renderer.shadowMap.enabled} ${this.restores}`;
  }

  private readyFor = new WeakMap<GameScene, string>();

  outOfDate(scene: GameScene): boolean {
    return this.readyFor.get(scene) !== this.programsFor();
  }

  /** Lets go of the scene put aside, which will not be come back to after all. */
  dropAside(): void {
    if (!this.aside) return;
    const { scene } = this.aside;
    this.aside = null;
    const textures = texturesOf(scene.scene);
    scene.dispose();
    if (this.current) this.releaseTextures(textures, this.current);
  }

  /**
   * The same while the scene that took its place plays, for a cut with nothing over it: the ship is some
   * 970 buffers and 230 textures to free, which in one go fell in the middle of a camera move. A few a frame.
   */
  async dropAsideSlowly(): Promise<void> {
    const scene = this.aside?.scene;
    if (!scene || !this.current) return;
    this.aside = null;
    scene.leave?.();
    const pieces = new Set<{ dispose(): void }>();
    scene.scene.traverse((o) => {
      const { geometry } = o as THREE.Mesh;
      if (geometry) pieces.add(geometry);
    });
    for (const t of this.unusedTextures(texturesOf(scene.scene), this.current)) pieces.add(t);
    let n = 0;
    for (const piece of pieces) {
      if (n++ % 4 === 0) await yieldToBrowser();
      piece.dispose();
    }
    scene.dispose();
  }

  /**
   * `quiet` skips the loading indicator, for a scene prepared while a cutscene is still on screen. `keep`
   * puts the scene on screen aside instead of taking it down, for a caller that will come back to it: by
   * setScene again, with that scene as `prepared`, or never (dropAside). `onReady` runs once a scene made
   * here is ready, before it is shown.
   */
  async setScene(factory: () => Promise<GameScene> | GameScene, opts: { prepared?: boolean; quiet?: boolean; keep?: boolean; onProgress?: PrepareOptions['onProgress']; onReady?: () => Promise<void> } = {}): Promise<void> {
    // Asset fetch + shader compile below can run several seconds on a cold cache (first load, or
    // a judge's laptop on unfamiliar wifi) with nothing else on screen — the caller's fade-to-black
    // covers scene transitions, but the very first scene at boot has no fade at all. A spinner here
    // covers both cases, so a slow load reads as "loading" instead of "did this freeze?".
    let loading = !opts.quiet;
    if (loading) UIManager.showLoading();
    // Mouse movement made during the last scene (a cinematic) must not turn the next one's camera.
    InputManager.consumeMouseDelta();
    this.stepBehindCover();
    try {
      // Freed once the next scene is built (releaseTextures): after this one's build for a scene
      // built here, so the two sets are never on the GPU together.
      let outgoing: THREE.Texture[] = [];
      if (this.current) {
        if (this.capVerdict || this.scaleTrial !== 'off') this.verdicts.set(kindOf(this.current), { cap: this.capVerdict, trial: this.scaleTrial });
        if (opts.keep) this.aside = { scene: this.current, shadows: this.renderer.shadowMap.enabled, restores: this.restores };
        else {
          outgoing = texturesOf(this.current.scene);
          this.current.dispose();
        }
        this.current = null;
      }
      const scene = await factory();
      const back = this.aside?.scene === scene ? this.aside : null;
      if (back) this.aside = null;
      // A safe moment when the screen is covered: the new scene's shaders are about to compile anyway. Not
      // with a scene put aside, or coming back: its own would have to be compiled again. And not at a cut
      // with nothing over it: the picture goes on as it has been.
      if (this.fullPresetPending && !this.aside && !back && (loading || UIManager.isCovered())) this.applyFullPreset(this.tier);
      if (!this.aside && !back) this.wantShadows(this.shadowsWanted);
      // Shadows switched on or off in Settings meanwhile, or the graphics context lost: then they must be,
      // behind the loading bar as they first were.
      const remade = back !== null && (back.shadows !== this.renderer.shadowMap.enabled || back.restores !== this.restores);
      if (remade) {
        loading = true;
        UIManager.showLoading();
        const pacer = this.newPacer(PACE.loading);
        const steps = this.mustAdapt(scene) ? this.lower(scene, back) : (scene.adaptToTier?.(this.tier) ?? []);
        for (const _step of steps) await pacer.tick();
        await this.warmScene(scene, { pacer, onProgress: opts.onProgress });
      }
      // WebGLRenderer compiles (and on some drivers, links) each material's shader program lazily
      // on its first real draw call — not at material-creation time — so without the compile in
      // prepareScene, the first frame(s) a given material is actually visible on screen pay a
      // real, synchronous compile stall. Landing it here keeps that cost behind the caller's
      // fade-to-black (where one is used) instead of surfacing as an unpredictable mid-gameplay
      // hitch. A scene the caller already ran through prepareScene() skips straight to handover.
      if (!opts.prepared) {
        await this.prepareScene(scene, { onProgress: opts.onProgress, onBuilt: () => this.releaseTextures(outgoing, scene) });
        await opts.onReady?.();
      } else this.releaseTextures(outgoing, scene);
      // Built under an environment map that has been made again since, if the graphics context was lost while the
      // scene was being prepared, or was ready and waited for its turn.
      if (scene.scene.environment) scene.scene.environment = getSharedEnvironment();
      this.current = scene;
      // Frame pacing is this scene's to earn: the governor judges it afresh after the grace period.
      // ...unless this kind of scene has been judged before this session (verdicts).
      const verdict = this.manualOverride || this.tier !== 'low' ? undefined : this.verdicts.get(kindOf(scene));
      let scale = this.scaleTrial === 'running' ? 1 : this.renderScale;
      this.scaleTrial = 'off';
      this.steadyCap = false;
      this.capVerdict = false;
      if (verdict?.cap) {
        this.steadyCap = true;
        this.capVerdict = true;
        this.scaleTrial = 'failed';
      } else if (verdict?.trial === 'running' && scale === 1) {
        scale = Engine.SMOOTH_SCALE;
        this.scaleTrial = 'running';
      }
      if (scale !== this.renderScale) {
        this.renderScale = scale;
        this.takeStep();
      }
      // Whatever the last scene had over its picture was its own: a cutscene may be cut away from in the middle of one.
      this.postFx.setScreenEffect(null);
      this.postFx.setActive(scene.scene, scene.camera);
      this.postFx.setAOSupported(scene.usesAO !== false);
      this.postFx.setGrade(scene.grade);
      this.renderer.shadowMap.autoUpdate = scene.staticShadows !== true;
      // One paint for the new scene's maps; consumed by the first render when autoUpdate is off. Not for one
      // coming back, nor for the one shown meanwhile (which must cast no shadows): the maps of a scene put
      // aside were painted with the whole of it in place, and painted again now would hold only what is in
      // sight from where it was left. From the flight seat that is nothing of the Watch Room. New, lost, or never
      // painted, they are painted now, with what casts them put in place for it.
      const paint = (!back || remade) && !this.aside && this.renderer.shadowMap.enabled;
      if (paint) this.renderer.shadowMap.needsUpdate = true;
      if (paint) scene.showCasters?.(true);
      this.handleResize();
      // Warm-up frame, drawn while the loading overlay (boot) or fade-to-black (transitions)
      // still covers the screen. compileAsync links the programs, but drivers defer per-program
      // draw specialization and every texture upload to first *use* — without this, all of that
      // lands in the first visible frame, i.e. a freeze exactly when the loading UI disappears.
      // Measured on the software-rendered harness: ~40s of first-frame stall (93 programs, ~300
      // texture sources) moved from after the overlay to behind it; real GPUs pay the same
      // pattern at smaller scale, on boot and on every ship<->planet transition.
      // Not at a cut with nothing over it. The scene cut to has been drawn once already, an object at a
      // time (prepareScene), and the player is looking at the last scene's final picture, which stays on
      // the canvas until the loop draws this one's first in the next frame.
      if (loading || UIManager.isCovered()) timed(`${kindOf(scene)}:warmup`, () => this.drawEverythingOnce(scene));
      if (paint) scene.showCasters?.(false);
      scene.onEnter?.();
      // Stood at its first moment all the same: what eases from frame to frame eases from there.
      if (!loading && !UIManager.isCovered()) scene.update(0, motion.gameTime);
      if (scene.releasesLevelCaches) this.releaseLevelCaches();
      this.playingSince = performance.now();
      this.unplayed = true;
      this.onQuickLights = litMaterials(scene.scene).some(hasQuickLights);
      void this.tend();
    } finally {
      if (loading) UIManager.hideLoading();
      this.holdGovernor();
    }
  }

  /** A scene's own full-screen pass before the bloom, or null for none (PostProcessing.setScreenEffect). */
  setScreenEffect(pass: ScreenEffect | null): void {
    this.postFx.setScreenEffect(pass);
  }

  /**
   * The band of the screen that shows between a cutscene's bars once they are in place, or null for all of it
   * (UIManager.showLetterbox): what is behind them need not be drawn (PostProcessing.setVisibleBand).
   */
  setVisibleBand(band: Band | null): void {
    this.postFx.setVisibleBand(band);
    if (band || !this.postFx.cropped) return;
    // The bars are about to move off what was left out: the next pass of the loop draws it, whatever the pace, under a panel too.
    this.emptied = true;
  }

  /** Sets the colour grade immediately, for a scene that changes grade partway through. */
  setGrade(profile: GradeProfile): void {
    this.postFx.setGrade(profile);
  }

  /**
   * The warm-up frame, drawn with frustum culling off and every hidden mesh shown, then put back.
   *
   * three.js uploads a mesh's geometry and textures, and the driver does its first-draw work, the
   * first time that mesh is actually drawn. A warm-up frame drawn from the spawn camera only pays that
   * for what is in view, so the rest was paid in play, the first time the player turned around or a
   * hidden prop was shown: measured on Intel UHD graphics, 130-530 ms frames on the first turn in the
   * Wren and a 2 s freeze on the first turn in the Anchorage (docs/PERF_LOG.md, 2026-09-27). Drawing
   * everything once moves all of it behind the loading cover. Only drawable leaves are un-hidden, never
   * lights or groups, so the light count (and with it every shader program) stays the same. An
   * un-hidden mesh casts no shadow for the frame: a static-shadow scene paints its one shadow map in
   * this very frame, and would keep that mesh's shadow for good.
   */
  private drawEverythingOnce(scene: GameScene): void {
    const culled: THREE.Object3D[] = [];
    const hidden: { o: THREE.Object3D; castShadow: boolean }[] = [];
    scene.scene.traverse((o) => {
      const drawable = (o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Sprite).isSprite || (o as THREE.Line).isLine;
      if (!drawable) return;
      if (o.frustumCulled) {
        o.frustumCulled = false;
        culled.push(o);
      }
      if (!o.visible) {
        hidden.push({ o, castShadow: o.castShadow });
        o.visible = true;
        o.castShadow = false;
      }
    });
    try {
      this.postFx.render();
      this.emptied = true;
    } finally {
      for (const o of culled) o.frustumCulled = true;
      for (const { o, castShadow } of hidden) {
        o.visible = false;
        o.castShadow = castShadow;
      }
    }
  }

  private holdGovernor(): void {
    this.recentFrameMs.length = 0;
    this.governorHoldUntil = performance.now() + Engine.POST_SCENE_GRACE_MS;
  }

  /** Device pixels drawn for each of the page's: the display's, up to the tier's own limit, less what the governor has taken off. */
  private ratioNow(): number {
    return Math.min(window.devicePixelRatio, TIERS[this.tier].pixelRatio) * this.renderScale;
  }

  /** The window can go to a display with another pixel ratio, or the page be zoomed, without a resize. */
  private watchPixelRatio(): void {
    window.matchMedia?.(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener('change', () => {
      this.handleResize();
      this.watchPixelRatio();
    }, { once: true });
  }

  private handleResize(remake = false): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    // Given the size it has already, the canvas and every buffer of the picture would be made again all the same.
    const { x, y } = this.renderer.getSize(_size);
    const ratio = this.ratioNow();
    // Not for a step the loop is about to take (takeStep): this may be a cut with nothing over it, after the frame was drawn.
    if (ratio !== this.renderer.getPixelRatio() && !this.stepNext) {
      this.renderer.setPixelRatio(ratio);
      this.postFx.setPixelRatio(ratio);
      this.emptied = true;
    }
    if (remake || x !== w || y !== h) {
      this.renderer.setSize(w, h);
      this.postFx.setSize(w, h);
      this.emptied = true;
    }
    UIManager.tellVisibleBand();
    if (this.current) {
      this.current.camera.aspect = w / h;
      this.current.camera.updateProjectionMatrix();
      this.current.onResize?.(w, h);
    }
  }

  setPaused(paused: boolean): void {
    if (paused !== this.paused) {
      if (paused) this.pausedAt = performance.now();
      else this.playingSince = performance.now();
    }
    this.paused = paused;
  }

  getCurrentScene(): GameScene | null {
    return this.current;
  }

  /** What the governor has settled on, for the performance readout. */
  getPacingState(): { tier: QualityTier; auto: boolean; renderScale: number; capped: boolean; benchmarkMs: number | null } {
    return { tier: this.tier, auto: !this.manualOverride, renderScale: this.renderScale, capped: this.steadyCap || this.steadyForWork || this.capTo30, benchmarkMs: this.lastBenchmarkMs ?? null };
  }

  getQualityTier(): QualityTier {
    return this.tier;
  }

  /**
   * Whether shadows will be drawn once the scene being built is on screen: a step down still
   * waiting for the next transition's cover decides, else the renderer's own flag (the tier's
   * preset, or the player's Shadows switch in Settings, which can turn them on at Performance).
   */
  willDrawShadows(): boolean {
    return this.fullPresetPending ? TIERS[this.tier].shadows : this.shadowsWanted;
  }

  // Manual override entry point for the settings menu: applies the tier's preset immediately
  // and permanently disables the automatic downgrade monitor for the rest of the session.
  setManualQualityTier(tier: QualityTier): void {
    // Chosen already: one effect changed on its own (SettingsPanel.applyGraphics) is no reason to start again.
    if (this.manualOverride && tier === this.tier) return;
    this.manualOverride = true;
    // An explicit choice also clears any render-scale relief the automatic path had applied —
    // the player asked for this tier's real resolution.
    this.renderScale = 1;
    // And the steady 30 it had put on: nothing would take that off again until the next change of scene.
    this.steadyCap = this.capVerdict = this.stepWaiting = false;
    this.scaleTrial = 'off';
    this.recentFrameMs.length = 0;
    this.applyFullPreset(tier);
    void this.tend();
  }

  /**
   * A tier's whole preset, shadows included. Only ever called where a shader
   * recompile can't be seen: a manual choice in the menu, or behind a scene transition's cover.
   */
  private applyFullPreset(tier: QualityTier): void {
    this.fullPresetPending = false;
    this.tier = tier;
    this.applyTier(tier);
  }

  /**
   * The start-up benchmark (docs/PERF_REPORT.md, "Auto-detect"): a handful of hidden frames of the
   * real scene, drawn and timed behind the loading cover, with gl.finish() so GPU time counts too.
   * The hardware guess from the GPU name and core count is only a guess; this measures. If the
   * median frame misses the budget, the tier steps down before the player sees a single frame.
   * Skipped when the player chose a tier themselves.
   */
  async benchmarkScene(scene: GameScene): Promise<QualityTier> {
    if (this.manualOverride) return this.tier;
    // What the scene before it decided comes first, whole: the room is compiled for it from here on.
    this.stepBehindCover();
    if (this.fullPresetPending) this.applyFullPreset(this.tier);
    let median = await this.medianFrameMs(scene);
    // Step down only for a machine that clearly can't hold the tier: under ~45 fps from Quality goes
    // to Balanced, under ~30 fps goes to Performance. Balanced is measured again before it is kept:
    // a laptop that misses Quality by far can miss Balanced too (Intel UHD graphics before the
    // 2026-09-27 pass: the Wren at 10 fps on Quality, 15 on Balanced), and a single step left it there
    // until the runtime governor noticed mid-play. The runtime governor handles the rest.
    if (this.tier === 'high' && median > 22) {
      this.applyFullPreset('medium');
      this.noteDowngrade();
      median = await this.medianFrameMs(scene);
    }
    if (this.tier !== 'low' && median > 33) {
      this.applyFullPreset('low');
      this.noteDowngrade();
    }
    this.lastBenchmarkMs = +median.toFixed(1);
    return this.tier;
  }

  /**
   * The benchmark's second half, for a machine already on Performance: if even Performance misses
   * 30 fps, lower the internal render resolution now, behind the loading cover, through the same
   * steps as the runtime governor's relief valve (RENDER_SCALE_STEPS). Otherwise the player sat
   * through the governor's evidence window, seconds of stutter at the start of play, before it
   * stepped down; this way the first frame they see is already one the machine can keep up.
   * Call after the scene has adapted to the tier (ShipInteriorScene.adaptToTier), so the room being
   * measured is the room that will be drawn.
   */
  async fitRenderScale(scene: GameScene): Promise<void> {
    if (this.manualOverride || this.tier !== 'low') return;
    const steps = Engine.RENDER_SCALE_STEPS;
    let median = await this.medianFrameMs(scene);
    while (median > 33 && this.renderScale > steps[steps.length - 1]) {
      this.renderScale = steps[steps.indexOf(this.renderScale) + 1];
      this.applyTier(this.tier, true);
      median = await this.medianFrameMs(scene);
    }
    this.lastBenchmarkMs = +median.toFixed(1);
  }

  /**
   * Twelve hidden frames of `scene`, each waited out on the GPU (gl.finish), median of the last eight.
   * The page gets a frame every ~40 ms of them (the engine's own loop held meanwhile, so nothing else
   * draws in between): run back to back they froze the loading bar for up to half a second.
   */
  private async medianFrameMs(scene: GameScene): Promise<number> {
    const gl = this.renderer.getContext();
    const times: number[] = [];
    this.measuring = true;
    // Its shadow maps are painted as often as in play: once, for a scene whose shadows stand still.
    const { shadowMap } = this.renderer;
    const { autoUpdate, needsUpdate } = shadowMap;
    shadowMap.autoUpdate = scene.staticShadows !== true;
    shadowMap.needsUpdate = true;
    // Not through what the scene on screen has over its own picture; it asks for that again on its next frame.
    this.postFx.setScreenEffect(null);
    let lastYield = performance.now();
    try {
      for (let i = 0; i < 12; i++) {
        this.postFx.setActive(scene.scene, scene.camera);
        this.postFx.setAOSupported(scene.usesAO !== false);
        this.postFx.setGrade(scene.grade);
        const t = performance.now();
        this.postFx.render();
        gl.finish();
        // The first frames still carry first-use driver work (measured: enough to push a desktop RTX
        // 4060 over the line); judge only the last eight.
        if (i >= 4) times.push(performance.now() - t);
        if (this.current) {
          this.postFx.setActive(this.current.scene, this.current.camera);
          this.postFx.setAOSupported(this.current.usesAO !== false);
          this.postFx.setGrade(this.current.grade);
        }
        if (performance.now() - lastYield > 40) {
          await yieldToBrowser();
          lastYield = performance.now();
        }
      }
    } finally {
      this.measuring = false;
      shadowMap.autoUpdate = autoUpdate;
      shadowMap.needsUpdate = needsUpdate;
    }
    times.sort((a, b) => a - b);
    return times[Math.floor(times.length / 2)];
  }

  /** Median frame time from the last start-up benchmark, for the settings panel and the tools. */
  lastBenchmarkMs: number | null = null;

  /** Told once per session, in the plainest words: what changed and where to change it back. */
  private noteDowngrade(): void {
    if (this.toldAboutDowngrade) return;
    this.toldAboutDowngrade = true;
    window.setTimeout(() => UIManager.toast('Graphics set to Performance to keep this computer smooth. Change it in Settings (O).'), 4000);
  }

  setShadowsEnabled(enabled: boolean): void {
    this.wantShadows(enabled);
    void this.tend();
  }

  setAOEnabled(enabled: boolean): void {
    this.postFx.setAOEnabled(enabled);
  }

  setBloomEnabled(enabled: boolean): void {
    this.postFx.setBloomEnabled(enabled);
  }

  start(): void {
    // Idempotent: the flow calls this from whichever boot path runs first, and the intro handover
    // calls it again after the interior is built — a second live loop would double every update.
    if (this.running) return;
    this.running = true;
    const loop = (now: number) => {
      this.rafId = requestAnimationFrame(loop);
      // Low-battery or steady-30 cap: skip this display frame if the last drawn one was under ~30 fps ago.
      if ((this.capTo30 || this.steadyCap || (this.steadyForWork && !UIManager.isCinematic())) && now - this.lastDrawAt < 31 && !this.emptied) return;
      if (this.stepNext) this.applyTier(this.tier, true);
      this.lastDrawAt = now;
      this.timer.update(now);
      const realDt = Math.min(this.timer.getDelta(), 0.1);
      // One clock for everything that moves (src/motion). The game clock stops while paused so
      // sine-driven idles don't jump on resume.
      const still = this.paused || this.measuring || this.contextLost || this.changingOver;
      const dt = motion.tick(realDt, still);
      if (!still && this.current) {
        this.current.update(dt, motion.gameTime);
        this.unplayed = false;
        // Nothing of the scene shows under a full cover (the scan-line wipe or the loading screen), so
        // it isn't drawn. At the intro's handover the finished intro kept the GPU of an Intel UHD
        // laptop busy behind the cover, and the Wren's first draws waited 21 s on it.
        if (!UIManager.isCovered()) {
          this.postFx.render();
          this.drawObserver?.();
          this.emptied = false;
          if (this.current.governed !== false) this.recordFrameForQuality(realDt * 1000);
        }
      } else if (this.emptied && this.paused && this.current && !this.measuring && !this.changingOver && !this.contextLost && !UIManager.isCovered()) {
        // The frame that stands still behind an open panel: in the new size, or the first of a scene that has come on under it.
        if (this.unplayed) this.current.update(0, motion.gameTime);
        this.unplayed = false;
        this.postFx.render();
        this.emptied = false;
      }
      InputManager.endFrame();
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }
}
