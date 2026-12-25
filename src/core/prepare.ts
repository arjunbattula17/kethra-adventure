import * as THREE from 'three';
import { span } from './perfMarks';
import { uploadInStrips } from './uploadStrips';
import { hasQuickLights, isLit, setQuickLights } from './shaderPatches';

/**
 * Cooperative scene preparation: the expensive first-time work of a scene (shader programs, texture
 * uploads, geometry uploads) done in small pieces, so the page keeps drawing while it happens.
 *
 * Measured on an Intel UHD laptop with a cold browser (docs/PERF_LOG.md, 2026-09-28): compiling the
 * Wren's programs all at once queued ~70 s of Direct3D shader compiling across every core. Chrome's GPU
 * process then waited on that queue in its own main thread, which is where every tab's frames are
 * drawn, so the loading screen froze for 8 s with the page's own thread idle. Fed a few programs at a
 * time, the queue never fills and frames keep coming.
 */

/**
 * How much work a scene's preparation may do between frames. `sliceMs` is main-thread time per
 * frame; `uploadBytes` is how much texture data a slice may hand the GPU process; `programsInFlight`
 * is how many shader programs may be compiling there at once. The flow changes the pace as the
 * situation changes: generous behind a loading screen, frugal while the intro plays or the title
 * screen waits.
 */
export interface Pace {
  sliceMs: number;
  /** The same for a scene's build (Pacer.pause), which keeps only the processor busy; `sliceMs` if not given. */
  buildMs?: number;
  uploadBytes: number;
  programsInFlight: number;
}

const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
const MB = 1 << 20;

/**
 * Programs compiling at once. Shader compiling is processor-bound: on a 4-core, 8-thread Intel laptop
 * the Wren's 37 programs took 8.8 s with 3 at a time, 8.6-9.2 s with 4, and 9.5-10.2 s with 6, which
 * also froze the loading screen for up to 0.9 s (docs/PERF_LOG.md, 2026-09-28). About half the
 * hardware threads, less the two the page and the GPU process need to keep drawing.
 */
const COMPILE_THREADS = Math.max(1, Math.min(3, Math.floor(cores / 2) - 1));

export const PACE = {
  /** Behind a loading screen: finish soon, but let the loading screen's own animation keep moving. */
  loading: { sliceMs: 40, uploadBytes: 24 * MB, programsInFlight: COMPILE_THREADS },
  /** While a cinematic plays: stay inside a 60 fps frame. */
  playing: { sliceMs: 5, buildMs: 8, uploadBytes: 4 * MB, programsInFlight: COMPILE_THREADS },
  /** In the background of a room being played (Engine.upgradeQuickLights): one program at a time. On an
   * Intel UHD laptop three at a time made 93-103 frames over 40 ms in the Wren's first 40 s, one at a
   * time 26-44, for an upgrade 2-5 s longer (docs/perf/up-*). */
  background: { sliceMs: 5, uploadBytes: 4 * MB, programsInFlight: 1 },
  /** While a menu waits for a click: never delay the click. */
  idle: { sliceMs: 4, uploadBytes: 4 * MB, programsInFlight: Math.max(1, COMPILE_THREADS - 1) },
} satisfies Record<string, Pace>;

/** Lets the browser draw a frame (and handle input) before the next piece of work. */
export function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => {
    // A hidden tab runs no animation frames; a timer still fires there (throttled, which is fine).
    if (document.hidden) {
      setTimeout(resolve, 0);
      return;
    }
    // After the frame, not before it: the work then lands in the idle part of the frame.
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });
}

/**
 * Time-slices a loop: `await pacer.tick()` between pieces of work.
 *
 * Main-thread time alone doesn't pace GPU work: a texture upload returns in microseconds and the GPU
 * process does the copy later. Queued faster than the GPU drains them, uploads fill the command
 * buffer's transfer space, and then some later call blocks the page until the GPU catches up: the
 * Wren's uploads produced single 300-500 ms stalls that way on an Intel UHD laptop, though each costs
 * 8-80 ms on its own (docs/PERF_LOG.md, 2026-09-28). So a slice also ends when it has queued
 * `uploadBytes`, and with a WebGL context the next slice waits for a fence: the GPU has finished
 * everything the last one asked for.
 */
export class Pacer {
  pace: Pace;
  private sliceStart = performance.now();
  private queued = 0;
  private gl: WebGL2RenderingContext | null;

  constructor(pace: Pace, gl: WebGL2RenderingContext | null = null) {
    this.pace = pace;
    this.gl = gl;
  }

  /** Counts texture data this slice has handed to the GPU. */
  spend(bytes: number): void {
    this.queued += bytes;
  }

  /** Yields to the browser once this frame's slice is used up. */
  async tick(): Promise<void> {
    if (performance.now() - this.sliceStart < this.pace.sliceMs && this.queued < this.pace.uploadBytes) return;
    await this.breathe();
  }

  /**
   * Yields once this frame's share of a build is used up: for painting and geometry, which ask nothing
   * of the GPU. So unlike `tick` it does not wait for the GPU to finish the frame on screen first, which
   * on graphics that are only just keeping up would let the build work every other frame.
   */
  pause = async (): Promise<void> => {
    if (performance.now() - this.sliceStart < (this.pace.buildMs ?? this.pace.sliceMs)) return;
    await yieldToBrowser();
    this.sliceStart = performance.now();
  };

  /** Always yields: for work that is about to be long regardless of what's left of the slice. */
  async breathe(): Promise<void> {
    const gl = this.gl;
    const fence = gl && !gl.isContextLost() ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    if (gl && fence) {
      gl.flush();
      // WebGL updates a fence's status between tasks, so this polls once per yield. Capped: a lost
      // context never signals, and preparation must not hang on it.
      const giveUp = performance.now() + 2000;
      do await yieldToBrowser();
      while (!gl.isContextLost() && gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() < giveUp);
      gl.deleteSync(fence);
    } else {
      await yieldToBrowser();
    }
    this.queued = 0;
    this.sliceStart = performance.now();
  }
}

/** Painting (or any long work) written as a generator: it yields wherever a frame may be let through. */
export type Steps<T> = Generator<void, T>;

/** Runs all of it now. */
export function atOnce<T>(steps: Steps<T>): T {
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
  }
}

/** Runs it with a pause between its steps (Pacer.pause, or a build's own). */
export async function inSteps<T>(steps: Steps<T>, pause: () => Promise<void>): Promise<T> {
  for (;;) {
    const { done, value } = steps.next();
    await pause();
    if (done) return value;
  }
}

/**
 * Paints what has been drawn on a canvas so far. The browser only notes drawing down, and paints all of
 * it when the pixels are next wanted: thousands of strokes then cost one long read at the end.
 */
export function settle(c: CanvasRenderingContext2D): void {
  c.getImageData(0, 0, 1, 1);
}

type ProgramHandle = { isReady(): boolean };
type Drawable = THREE.Mesh | THREE.Points | THREE.Line | THREE.Sprite;

function drawablesOf(root: THREE.Object3D): Drawable[] {
  const list: Drawable[] = [];
  root.traverse((o) => {
    const d = o as Drawable;
    if (((d as THREE.Mesh).isMesh || (d as THREE.Points).isPoints || (d as THREE.Line).isLine || (d as THREE.Sprite).isSprite) && d.material) list.push(d);
  });
  return list;
}

/**
 * Compiles every program `scene` will draw with, a few at a time.
 *
 * three.js's compile(root, camera, targetScene) walks `root` for materials and takes lights, fog and
 * environment from `targetScene`. Handing it a one-object "root" compiles exactly that object's
 * program against the real scene's lighting, so the programs are the ones the first frame will ask for.
 * The stand-in root has no lights of its own to add (its traverseVisible visits nothing), which keeps
 * the light count, and with it every program, identical to a whole-scene compile.
 *
 * `target` must be bound while compiling: programs are keyed on the render target they draw into
 * (see Engine.compileForComposer). Progress is reported as compiled / total objects.
 */
export async function compileProgressively(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  target: THREE.WebGLRenderTarget,
  pacer: Pacer,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  const registry = renderer.info.programs as unknown as ProgramHandle[] | null;
  const known = new Set<ProgramHandle>(registry ?? []);
  const inFlight: ProgramHandle[] = [];
  const settle = () => {
    for (let i = inFlight.length - 1; i >= 0; i--) if (inFlight[i].isReady()) inFlight.splice(i, 1);
  };
  const objects = drawablesOf(scene);
  for (let i = 0; i < objects.length; i++) {
    await pacer.tick();
    // Hold the next program until the GPU process has room for it.
    settle();
    while (inFlight.length >= pacer.pace.programsInFlight) {
      await pacer.breathe();
      settle();
    }
    const object = objects[i];
    const root = { traverse: (visit: (o: THREE.Object3D) => void) => visit(object), traverseVisible: () => {} } as unknown as THREE.Object3D;
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    try {
      renderer.compile(root, camera, scene);
    } finally {
      renderer.setRenderTarget(previous);
    }
    if (registry && registry.length !== known.size) {
      for (const p of registry) {
        if (!known.has(p)) {
          known.add(p);
          inFlight.push(p);
        }
      }
    }
    onProgress?.((i + 1) / objects.length);
  }
  while (inFlight.length) {
    await pacer.breathe();
    settle();
  }
}

/** The lit materials of `scene`, each once. */
export function litMaterials(scene: THREE.Scene): THREE.Material[] {
  const found = new Set<THREE.Material>();
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    if (m) for (const mat of Array.isArray(m) ? m : [m]) if (isLit(mat)) found.add(mat);
  });
  return [...found];
}

/**
 * Moves a scene that is on screen from its quick lighting programs to the unrolled ones
 * (shaderPatches.ts, QUICK_LIGHTS), without a frame ever waiting on a compile or a first use:
 *
 * 1. Compiles each object's unrolled programs a few at a time, as compileProgressively does. For each
 *    object its materials are switched to unrolled, compiled, and switched back, all inside one task,
 *    so no frame draws with a program that isn't ready. three.js keeps every program a material has
 *    used, so switching back costs nothing.
 * 2. Draws the scene off screen a few objects at a time with the unrolled programs (the same switch
 *    around each partial draw), which pays each program's first use away from the screen.
 * 3. Switches the materials for good, a few a frame.
 *
 * Stops, leaving the scene on its quick programs, as soon as `stillCurrent` says it has gone. Returns
 * whether it finished.
 */
export async function upgradeQuickLights(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  target: THREE.WebGLRenderTarget,
  pacer: Pacer,
  stillCurrent: () => boolean,
): Promise<boolean> {
  const quick = (o: Drawable) => (Array.isArray(o.material) ? o.material : [o.material]).filter(hasQuickLights);
  const objects = drawablesOf(scene).filter((o) => quick(o).length > 0);
  const unrolled = (mats: THREE.Material[], run: () => void) => {
    for (const m of mats) setQuickLights(m, false);
    try {
      run();
    } finally {
      for (const m of mats) setQuickLights(m, true);
    }
  };
  const registry = renderer.info.programs as unknown as ProgramHandle[] | null;
  const known = new Set<ProgramHandle>(registry ?? []);
  const inFlight: ProgramHandle[] = [];
  const settle = () => {
    for (let i = inFlight.length - 1; i >= 0; i--) if (inFlight[i].isReady()) inFlight.splice(i, 1);
  };
  const t = performance.now();
  for (const object of objects) {
    await pacer.tick();
    settle();
    while (inFlight.length >= pacer.pace.programsInFlight) {
      await pacer.breathe();
      settle();
    }
    if (!stillCurrent()) return false;
    const root = { traverse: (visit: (o: THREE.Object3D) => void) => visit(object), traverseVisible: () => {} } as unknown as THREE.Object3D;
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    try {
      unrolled(quick(object), () => renderer.compile(root, camera, scene));
    } finally {
      renderer.setRenderTarget(previous);
    }
    if (registry && registry.length !== known.size) {
      for (const p of registry) {
        if (!known.has(p)) {
          known.add(p);
          inFlight.push(p);
        }
      }
    }
  }
  while (inFlight.length) {
    await pacer.breathe();
    if (!stillCurrent()) return false;
    settle();
  }
  span('upgradeQuickLights:compile', t);
  const materials = litMaterials(scene).filter(hasQuickLights);
  const t2 = performance.now();
  // First uses, off screen: drawProgressively's partial draws, each with the unrolled programs.
  await drawProgressively(renderer, scene, camera, target, pacer, 24, undefined, (draw) => unrolled(materials, draw), stillCurrent);
  if (!stillCurrent()) return false;
  span('upgradeQuickLights:firstDraw', t2);
  // For good, eight materials a frame (the Wren has ~200).
  for (let i = 0; i < materials.length; i++) {
    if (!stillCurrent()) return false;
    setQuickLights(materials[i], false);
    if (i % 8 === 7) await pacer.breathe();
  }
  return true;
}

const MAP_SLOTS = [
  'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'lightMap',
  'specularMap', 'envMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'sheenColorMap', 'sheenRoughnessMap',
  'transmissionMap', 'thicknessMap', 'iridescenceMap', 'iridescenceThicknessMap', 'displacementMap', 'matcap', 'gradientMap',
] as const;

/** Every texture a scene's materials and background use, each once. */
export function texturesOf(scene: THREE.Scene): THREE.Texture[] {
  const found = new Set<THREE.Texture>();
  const add = (t: unknown) => {
    if ((t as THREE.Texture)?.isTexture) found.add(t as THREE.Texture);
  };
  add(scene.background);
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material;
    if (!m) return;
    for (const mat of Array.isArray(m) ? m : [m]) {
      const record = mat as unknown as Record<string, unknown>;
      for (const slot of MAP_SLOTS) add(record[slot]);
      const uniforms = (mat as THREE.ShaderMaterial).uniforms;
      if (uniforms) for (const u of Object.values(uniforms)) add(u?.value);
    }
  });
  return [...found];
}

function describe(t: THREE.Texture): string {
  const image = t.image as { src?: string; width?: number; height?: number; constructor?: { name: string } } | null;
  const src = image?.src ? image.src.split('/').slice(-2).join('/') : image?.constructor?.name ?? 'none';
  return `${t.name || src} ${image?.width}x${image?.height}`;
}

/**
 * Uploads a scene's textures one at a time between frames (three.js otherwise uploads every one of
 * them inside the first frame that draws the scene). Skips textures whose image hasn't arrived.
 */
export async function uploadProgressively(renderer: THREE.WebGLRenderer, textures: THREE.Texture[], pacer: Pacer, onProgress?: (fraction: number) => void): Promise<void> {
  for (let i = 0; i < textures.length; i++) {
    await pacer.tick();
    const t = textures[i];
    const image = t.image as { width?: number } | null;
    const ready = (t as THREE.CubeTexture).isCubeTexture || (t as THREE.DataTexture).isDataTexture || (image && (image.width ?? 0) > 0);
    if (ready && !(t as THREE.VideoTexture).isVideoTexture && !(await uploadInStrips(renderer, t, pacer))) {
      const start = performance.now();
      renderer.initTexture(t);
      // Anything slow enough to drop frames gets its own entry on the timeline, named by its source.
      if (performance.now() - start > 30) span(`upload:slow ${describe(t)}`, start);
      // RGBA bytes, plus a third for the mipmap chain.
      pacer.spend(((image?.width ?? 0) * ((image as { height?: number } | null)?.height ?? 0) * 4 * 4) / 3);
    }
    onProgress?.((i + 1) / textures.length);
  }
}

/** A layer nothing in the game uses: the progressive draw's camera sees only what it puts there. */
const WARM_LAYER = 31;

/**
 * A light with no shadow map yet has three.js (r185) bind a stand-in it never uploads, which WebGL
 * sees as a colour texture on a shadow sampler: every warm-up draw that received shadows logged
 * "Mismatch between texture format and sampler type". One shadow pass while nothing is on the
 * camera's layer gives each shadow-casting light a real, empty map and paints nothing; the scene's
 * own first frame paints them. Each light's own pending repaint is put back as it was.
 */
function giveShadowMaps(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, target: THREE.WebGLRenderTarget, lights: THREE.Object3D[]): void {
  const mapless = (lights as (THREE.DirectionalLight | THREE.SpotLight | THREE.PointLight)[]).filter((l) => l.castShadow && l.shadow && !l.shadow.map);
  if (!renderer.shadowMap.enabled || mapless.length === 0) return;
  const pending = mapless.map((l) => l.shadow.needsUpdate);
  const autoShadow = renderer.shadowMap.autoUpdate;
  const needsShadow = renderer.shadowMap.needsUpdate;
  for (const l of mapless) l.shadow.needsUpdate = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const previous = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  try {
    renderer.render(scene, camera);
  } finally {
    renderer.setRenderTarget(previous);
    renderer.shadowMap.autoUpdate = autoShadow;
    renderer.shadowMap.needsUpdate = needsShadow;
    mapless.forEach((l, i) => (l.shadow.needsUpdate = pending[i]));
  }
}

/**
 * Draws a scene a few objects at a time into a small off-screen target, so each object's first draw
 * (geometry upload, the program's first use, the driver's own first-draw work) happens in a slice of
 * its own instead of all inside one frame.
 *
 * Each partial draw is selected by a layer the camera alone looks at, not by hiding the rest: hiding
 * a mesh hides its children too, and three.js gathers lights by the same layer test, so the lights
 * join that layer for the draw and every partial draw uses the programs the real frame will.
 * Hidden meshes are shown for it (the scene may show them later), and nothing is culled. Objects the
 * real camera can't see (raycast-only proxies) are left out. `around`, if given, wraps each partial draw.
 */
export async function drawProgressively(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  target: THREE.WebGLRenderTarget,
  pacer: Pacer,
  batch = 24,
  onProgress?: (fraction: number) => void,
  around: (draw: () => void) => void = (draw) => draw(),
  keepGoing: () => boolean = () => true,
): Promise<void> {
  const objects = drawablesOf(scene).filter((o) => o.layers.test(camera.layers));
  const lights: THREE.Object3D[] = [];
  scene.traverse((o) => {
    if ((o as THREE.Light).isLight && o.layers.test(camera.layers)) lights.push(o);
  });
  const cameraMask = camera.layers.mask;
  // What a partial draw changes (its meshes shown and unculled and on the layer, the lights on it, the
  // camera's mask) is set for that draw alone and put back before the browser draws a frame. This also
  // runs on the scene on screen (Engine.upgradeQuickLights), whose frames between batches drew through
  // the warm-up's layer, black, and showed every hidden mesh, while the changes lasted the whole run.
  const partial = (from: number, to: number, draw: () => void) => {
    const shown: [boolean, boolean][] = [];
    for (let i = from; i < to; i++) {
      const o = objects[i];
      shown.push([o.visible, o.frustumCulled]);
      o.visible = true;
      o.frustumCulled = false;
      o.layers.enable(WARM_LAYER);
    }
    const lightMasks = lights.map((l) => l.layers.mask);
    for (const l of lights) l.layers.enable(WARM_LAYER);
    camera.layers.set(WARM_LAYER);
    try {
      draw();
    } finally {
      for (let i = from; i < to; i++) {
        const o = objects[i];
        [o.visible, o.frustumCulled] = shown[i - from];
        o.layers.disable(WARM_LAYER);
      }
      lights.forEach((l, i) => (l.layers.mask = lightMasks[i]));
      camera.layers.mask = cameraMask;
    }
  };
  partial(0, 0, () => giveShadowMaps(renderer, scene, camera, target, lights));
  for (let start = 0; start < objects.length; start += batch) {
    await pacer.breathe();
    // A scene replaced meanwhile has been disposed: drawing it would upload its textures and
    // geometry again, for good.
    if (!keepGoing()) return;
    const end = Math.min(objects.length, start + batch);
    partial(start, end, () => {
      const previous = renderer.getRenderTarget();
      // Partial frames must not paint (and, for a static-shadow scene, keep) a shadow map of a partial
      // scene. The renderer's shadow settings are shared with the scene on screen, which draws between
      // these batches, so they are switched off for this render call only.
      const autoShadow = renderer.shadowMap.autoUpdate;
      const needsShadow = renderer.shadowMap.needsUpdate;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = false;
      renderer.setRenderTarget(target);
      try {
        around(() => renderer.render(scene, camera));
      } finally {
        renderer.setRenderTarget(previous);
        renderer.shadowMap.autoUpdate = autoShadow;
        renderer.shadowMap.needsUpdate = needsShadow;
      }
    });
    onProgress?.(end / objects.length);
  }
}
