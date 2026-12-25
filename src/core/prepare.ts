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

export function drawablesOf(root: THREE.Object3D): Drawable[] {
  const list: Drawable[] = [];
  root.traverse((o) => {
    const d = o as Drawable;
    if (((d as THREE.Mesh).isMesh || (d as THREE.Points).isPoints || (d as THREE.Line).isLine || (d as THREE.Sprite).isSprite) && d.material) list.push(d);
  });
  return list;
}

/** Asked before each piece of work on a scene that is on screen: settles when it may go ahead, which can be much later, and is false once the work is not wanted any more (Engine.turn). */
export type Turn = () => Promise<boolean>;

/** The parts of a scene's preparation that some callers do differently. */
export interface PartOfScene {
  /** These objects only. */
  objects?: Drawable[];
  turn?: Turn;
  /** Goes round each piece of the work, inside one task: puts the scene as the work needs it, and back. */
  around?: (objects: Drawable[], work: () => void) => void;
}

/** The materials of `o`. */
export const materialsOf = (o: Drawable): THREE.Material[] => (Array.isArray(o.material) ? o.material : [o.material]);

/** The programs each object was last compiled with, and those that have been drawn with: a program's first draw is work of its own (drawProgressively). */
const programsOf = new WeakMap<Drawable, ProgramHandle[]>();
const drawnWith = new WeakSet<ProgramHandle>();
/** Shapes drawn once already, and so on the card. */
const sent = new WeakSet<THREE.BufferGeometry>();

function bytesOf(g: THREE.BufferGeometry): number {
  const arrays = new Set<ArrayBufferView>();
  for (const a of [...Object.values(g.attributes), g.index]) if (a) arrays.add((a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute ? (a as THREE.InterleavedBufferAttribute).data.array : (a as THREE.BufferAttribute).array);
  let bytes = 0;
  for (const array of arrays) bytes += array.byteLength;
  return bytes;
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
 * (see Engine.compileForComposer). Progress is reported as compiled / total objects. False if the work
 * was called off (`part.turn`).
 */
export async function compileProgressively(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  target: THREE.WebGLRenderTarget,
  pacer: Pacer,
  onProgress?: (fraction: number) => void,
  part: PartOfScene = {},
): Promise<boolean> {
  let registry = renderer.info.programs as unknown as ProgramHandle[] | null;
  const known = new Set<ProgramHandle>(registry ?? []);
  const inFlight: ProgramHandle[] = [];
  const settle = () => {
    // The graphics context lost, and a new one given, since this was last asked: what was compiling went with the old
    // one, and would never say it is ready. (Behind another tab the two can come between one frame and the next.)
    const programs = renderer.info.programs as unknown as ProgramHandle[] | null;
    if (programs !== registry) {
      registry = programs;
      inFlight.length = 0;
    }
    for (let i = inFlight.length - 1; i >= 0; i--) if (inFlight[i].isReady()) inFlight.splice(i, 1);
  };
  const { objects = drawablesOf(scene), turn, around = (_objects, work) => work() } = part;
  for (let i = 0; i < objects.length; i++) {
    await pacer.tick();
    // Hold the next program until the GPU process has room for it.
    settle();
    while (inFlight.length >= pacer.pace.programsInFlight) {
      await pacer.breathe();
      settle();
    }
    if (turn && !(await turn())) return false;
    const object = objects[i];
    const root = { traverse: (visit: (o: THREE.Object3D) => void) => visit(object), traverseVisible: () => {} } as unknown as THREE.Object3D;
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    try {
      around([object], () => {
        renderer.compile(root, camera, scene);
        programsOf.set(object, materialsOf(object).map((m) => (renderer.properties.get(m) as { currentProgram: ProgramHandle }).currentProgram));
      });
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
  return true;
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
 * 1. Compiles each object's unrolled programs a few at a time (compileProgressively). For each
 *    object its materials are switched to unrolled, compiled, and switched back, all inside one task,
 *    so no frame draws with a program that isn't ready. three.js keeps every program a material has
 *    used, so switching back costs nothing.
 * 2. A few objects at a time, switches their materials for good and draws them off screen
 *    (drawProgressively), which pays each program's first use away from the screen. Objects that share a
 *    material come one after another, so that all it is drawn with has been before it is seen.
 *
 * Works only when `turn` says it may, and stops, leaving the rest of the scene on its quick programs,
 * when that says the scene has gone. Returns whether it finished.
 */
export async function upgradeQuickLights(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  target: THREE.WebGLRenderTarget,
  pacer: Pacer,
  turn: Turn,
): Promise<boolean> {
  const quick = (o: Drawable) => materialsOf(o).filter(hasQuickLights);
  const objects = drawablesOf(scene).filter((o) => quick(o).length > 0);
  const compiling = performance.now();
  const compiled = await compileProgressively(renderer, scene, camera, target, pacer, undefined, {
    objects,
    turn,
    around: ([object], compile) => {
      const materials = quick(object);
      for (const m of materials) setQuickLights(m, false);
      try {
        compile();
      } finally {
        for (const m of materials) setQuickLights(m, true);
      }
    },
  });
  if (!compiled) return false;
  span('upgradeQuickLights:compile', compiling);
  const first = new Map<THREE.Material, number>();
  for (const o of objects) for (const m of quick(o)) if (!first.has(m)) first.set(m, first.size);
  const place = (o: Drawable) => Math.min(...quick(o).map((m) => first.get(m)!));
  const inOrder = objects.map((o) => ({ o, at: place(o) })).sort((a, b) => a.at - b.at).map(({ o }) => o);
  const drawing = performance.now();
  const drawn = await drawProgressively(renderer, scene, camera, target, pacer, 24, undefined, {
    objects: inOrder,
    turn,
    around: (step, draw) => {
      for (const o of step) for (const m of quick(o)) setQuickLights(m, false);
      draw();
    },
  });
  if (!drawn) return false;
  // What nothing here is drawn with (an aim box).
  for (const m of litMaterials(scene)) if (hasQuickLights(m)) setQuickLights(m, false);
  span('upgradeQuickLights:firstDraw', drawing);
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
 * its own instead of all inside one frame. A step is over once it sends as much as a slice may. At any pace
 * but the loading screen's it is over, too, as soon as it holds as many programs that have never been drawn
 * with as may be compiling at once: 24 objects can have as many programs between them, and their first uses
 * together stood the game still for 0.8 s.
 *
 * Each partial draw is selected by a layer the camera alone looks at, not by hiding the rest: hiding
 * a mesh hides its children too, and three.js gathers lights by the same layer test, so the lights
 * join that layer for the draw and every partial draw uses the programs the real frame will.
 * Hidden meshes are shown for it (the scene may show them later), and so are the groups they are in: the
 * ship leaves a room undrawn by its group, and all its rooms but one are out of sight here. A light in
 * a hidden group stays out, as it is out of the real frame. Nothing is culled. Objects the
 * real camera can't see (raycast-only proxies) are left out. False if the work was called off (`part.turn`).
 */
export async function drawProgressively(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  target: THREE.WebGLRenderTarget,
  pacer: Pacer,
  batch = 24,
  onProgress?: (fraction: number) => void,
  part: PartOfScene = {},
): Promise<boolean> {
  const { turn, around = (_objects, work) => work() } = part;
  // One on no layer at all is only out of sight for now (interior/lowMerge.ts).
  const objects = (part.objects ?? drawablesOf(scene)).filter((o) => o.layers.mask === 0 || o.layers.test(camera.layers));
  const lights: THREE.Object3D[] = [];
  scene.traverse((o) => {
    if ((o as THREE.Light).isLight && o.layers.test(camera.layers)) lights.push(o);
  });
  const shows = (o: THREE.Object3D | null): boolean => !o || (o.visible && shows(o.parent));
  const cameraMask = camera.layers.mask;
  // What a partial draw changes (its meshes shown and unculled and on the layer, the lights on it, the
  // camera's mask) is set for that draw alone and put back before the browser draws a frame. This also
  // runs on the scene on screen (Engine.upgradeQuickLights), whose frames between batches drew through
  // the warm-up's layer, black, and showed every hidden mesh, while the changes lasted the whole run.
  const partial = (step: Drawable[], draw: () => void) => {
    const lit = lights.filter(shows).map((l) => ({ l, mask: l.layers.mask }));
    const shown: [boolean, boolean][] = [];
    const opened: THREE.Object3D[] = [];
    for (const o of step) {
      shown.push([o.visible, o.frustumCulled]);
      o.visible = true;
      o.frustumCulled = false;
      o.layers.enable(WARM_LAYER);
      for (let up = o.parent; up; up = up.parent) {
        if (up.visible) continue;
        up.visible = true;
        opened.push(up);
      }
    }
    for (const { l } of lit) l.layers.enable(WARM_LAYER);
    camera.layers.set(WARM_LAYER);
    try {
      draw();
    } finally {
      for (const o of opened) o.visible = false;
      step.forEach((o, i) => {
        [o.visible, o.frustumCulled] = shown[i];
        o.layers.disable(WARM_LAYER);
      });
      for (const { l, mask } of lit) l.layers.mask = mask;
      camera.layers.mask = cameraMask;
    }
  };
  partial([], () => giveShadowMaps(renderer, scene, camera, target, lights));
  for (let from = 0; from < objects.length; ) {
    await pacer.breathe();
    // A scene replaced meanwhile has been disposed: drawing it would upload its textures and
    // geometry again, for good.
    if (turn && !(await turn())) return false;
    const firstUses = pacer.pace === PACE.loading ? Infinity : pacer.pace.programsInFlight;
    let to = from;
    let bytes = 0;
    for (let fresh = 0; to < objects.length && to - from < batch && fresh < firstUses && bytes < pacer.pace.uploadBytes; to++) {
      const { geometry } = objects[to];
      if (!sent.has(geometry)) {
        sent.add(geometry);
        bytes += bytesOf(geometry);
      }
      for (const p of programsOf.get(objects[to]) ?? []) {
        if (drawnWith.has(p)) continue;
        drawnWith.add(p);
        fresh++;
      }
    }
    const step = objects.slice(from, to);
    partial(step, () => {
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
        around(step, () => renderer.render(scene, camera));
      } finally {
        renderer.setRenderTarget(previous);
        renderer.shadowMap.autoUpdate = autoShadow;
        renderer.shadowMap.needsUpdate = needsShadow;
      }
    });
    from = to;
    onProgress?.(from / objects.length);
  }
  return true;
}
