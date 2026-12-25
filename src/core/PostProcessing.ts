import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { GTAOShader } from 'three/examples/jsm/shaders/GTAOShader.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FXAAPass } from 'three/examples/jsm/postprocessing/FXAAPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { GradeGlowPass, GRADES } from './GradeGlowPass';
import type { GradeProfile } from './GradeGlowPass';
import { UIManager } from '../ui/UIManager';

export type QualityTier = 'high' | 'medium' | 'low';

/** A band of a picture's height, from the bottom up: as fractions of it, or as rows of pixels. */
export interface Band {
  from: number;
  to: number;
}

/** A scene's own full-screen pass (PostProcessing.setScreenEffect). */
export interface ScreenEffect extends Pass {
  /** Widens `rows`, which it has to draw, to all the rows of the scene it looks at for them. One that cannot say
   * has the whole scene drawn for it. */
  reach?(rows: Band, height: number): void;
}

const plainBuffer = (width: number, height: number) => new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, depthBuffer: false });

/**
 * The chain, with the scene drawn into a buffer of its own. Only the scene has edges to smooth, and only it
 * needs depth, so only its buffer is multisampled (on Quality) and has any: every pass after it is one
 * triangle over the whole picture. EffectComposer makes both of its buffers alike, so there each of those
 * passes wrote four equal samples a pixel, and colour and depth were averaged down again behind it: six
 * full-size resolves a frame aboard, where one does something.
 *
 * `renderTarget1` is the scene's buffer. The passes after it take turns with `renderTarget2` and `spare`
 * while the scene's is multisampled, and with `renderTarget2` and the scene's own when it is not. A buffer
 * takes no memory until something is drawn into it.
 */
class SceneComposer extends EffectComposer {
  private readonly spare: THREE.WebGLRenderTarget;

  constructor(renderer: THREE.WebGLRenderer, width: number, height: number) {
    // The depth texture is for the ambient occlusion (SceneDepthGTAOPass).
    super(renderer, new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(width, height) }));
    this.renderTarget2 = plainBuffer(width, height);
    this.spare = plainBuffer(width, height);
  }

  /** Samples a pixel in the scene's buffer. No program depends on it, so nothing is compiled: one buffer is made again. */
  setSamples(samples: number): void {
    if (this.renderTarget1.samples === samples) return;
    this.renderTarget1.samples = samples;
    this.renderTarget1.dispose();
    this.spare.dispose();
  }

  /** EffectComposer's own loop (without its masks), with each pass held to its rows: `rowsOf` it, null for all of them. */
  draw(rowsOf: (pass: Pass) => Band | null): void {
    const { renderer, passes } = this;
    const before = renderer.getRenderTarget();
    this.readBuffer = this.renderTarget1;
    this.writeBuffer = this.renderTarget2;
    for (let i = 0; i < passes.length; i++) {
      const pass = passes[i];
      if (!pass.enabled) continue;
      pass.renderToScreen = this.isLastEnabledPass(i);
      const rows = rowsOf(pass);
      if (rows) this.drawRows(pass, rows, pass.renderToScreen ? null : pass.needsSwap ? this.writeBuffer : this.readBuffer);
      else pass.render(renderer, this.writeBuffer, this.readBuffer, 0, false);
      if (pass.needsSwap) this.swapBuffers();
    }
    renderer.setRenderTarget(before);
  }

  /**
   * A pass, drawing only some rows of `target` (null for the canvas). All of it is cleared first, and not by the
   * pass: clearing a whole buffer costs next to nothing, where clearing a part of it is a draw. So the rows left
   * out are black.
   */
  private drawRows(pass: Pass, { from, to }: Band, target: THREE.WebGLRenderTarget | null): void {
    const { renderer } = this;
    const { clear } = pass;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.autoClear = pass.clear = false;
    if (target) {
      target.scissor.set(0, from, target.width, to - from);
      target.scissorTest = true;
    } else {
      const ratio = renderer.getPixelRatio();
      renderer.setScissor(0, from / ratio, this.renderTarget1.width / ratio, (to - from) / ratio);
      renderer.setScissorTest(true);
    }
    pass.render(renderer, this.writeBuffer, this.readBuffer, 0, false);
    if (target) target.scissorTest = false;
    else renderer.setScissorTest(false);
    renderer.autoClear = true;
    pass.clear = clear;
  }

  override swapBuffers(): void {
    const written = this.writeBuffer;
    this.writeBuffer = this.readBuffer === this.renderTarget1 && this.renderTarget1.samples > 0 ? this.spare : this.readBuffer;
    this.readBuffer = written;
  }

  override setSize(width: number, height: number): void {
    super.setSize(width, height);
    this.spare.setSize(this.renderTarget1.width, this.renderTarget1.height);
  }
}

/**
 * Ambient occlusion worked from the depth the scene pass has already drawn. GTAOPass left to itself
 * draws every mesh a second time, with a normals material, to get a depth buffer of its own: on
 * Quality that doubled the scene's draw calls and triangles (docs/PERF_LOG.md, 2026-12-09: the
 * Commons at 721 calls, 361 of them this pass). Here it reads the depth texture of the buffer the
 * scene was just drawn into and works the surface's facing out from that depth, so the scene is
 * drawn once.
 */
class SceneDepthGTAOPass extends GTAOPass {
  /** Which way the surface faces at each pixel of the occlusion's own size, worked out once: nine reads of the
   * depth, and the denoiser asked for it at its own pixel and at sixteen more round it. */
  private readonly facing = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  private readonly facingMaterial = new THREE.ShaderMaterial({
    defines: { ...GTAOShader.defines, NORMAL_VECTOR_TYPE: 0 },
    uniforms: { tDepth: { value: null }, cameraProjectionMatrixInverse: { value: new THREE.Matrix4() } },
    vertexShader: GTAOShader.vertexShader,
    // three's own, up to where it would go on to the occlusion.
    fragmentShader: GTAOShader.fragmentShader.replace(/void main\(\) \{[^]*$/, 'void main() { gl_FragColor = vec4(getViewNormal(vUv), 1.0); }'),
    depthTest: false,
    depthWrite: false,
  });
  /** The occlusion onto the picture, in one draw: GTAOPass copies the picture and then multiplies onto the copy. */
  private readonly ontoMaterial = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, tShade: { value: null }, uStrength: { value: 0 } },
    vertexShader: GTAOShader.vertexShader,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform sampler2D tShade;
      uniform float uStrength;
      varying vec2 vUv;
      void main() {
        vec4 color = texture2D(tDiffuse, vUv);
        gl_FragColor = vec4(color.rgb * mix(vec3(1.0), texture2D(tShade, vUv).rgb, uStrength), color.a);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
  private readonly quad = new FullScreenQuad();

  constructor(scene: THREE.Scene, camera: THREE.Camera, width: number, height: number, depth: THREE.DepthTexture) {
    super(scene, camera, width, height);
    // Told after it is built, not through its constructor: given a depth texture there, three r185's
    // GTAOPass reads a buffer it has not made yet and throws.
    this.setGBuffer(depth, this.facing.texture);
    // Directions as they are, not packed into a colour (three's only other way of taking them).
    for (const material of [this.gtaoMaterial, this.pdMaterial]) material.defines.NORMAL_VECTOR_TYPE = 2;
    this.output = GTAOPass.OUTPUT.Off;
  }

  /** The composer sizes every pass to the whole buffer; this one is told its own size (PostProcessing.applyPassSizes). */
  override setSize(): void {}

  fit(width: number, height: number): void {
    super.setSize(width, height);
    this.facing.setSize(width, height);
  }

  /** Gives back the memory of its buffers, which are made again if it draws again. */
  release(): void {
    this.gtaoRenderTarget.dispose();
    this.pdRenderTarget.dispose();
    this.facing.dispose();
  }

  override render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget, deltaTime: number, maskActive: boolean): void {
    const depth = readBuffer.depthTexture;
    this.gtaoMaterial.uniforms.tDepth.value = depth;
    this.pdMaterial.uniforms.tDepth.value = depth;
    this.facingMaterial.uniforms.tDepth.value = depth;
    this.facingMaterial.uniforms.cameraProjectionMatrixInverse.value.copy(this.camera.projectionMatrixInverse);
    this.draw(renderer, this.facingMaterial, this.facing);
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
    this.ontoMaterial.uniforms.tDiffuse.value = readBuffer.texture;
    this.ontoMaterial.uniforms.tShade.value = this.gtaoMap;
    this.ontoMaterial.uniforms.uStrength.value = this.blendIntensity;
    this.draw(renderer, this.ontoMaterial, writeBuffer);
  }

  private draw(renderer: THREE.WebGLRenderer, material: THREE.Material, target: THREE.WebGLRenderTarget): void {
    this.quad.material = material;
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
  }
}

/**
 * UnrealBloomPass without its last step, a full-size draw that adds the glow onto the picture: the grade
 * pass comes next and reads every pixel anyway, so it adds `glow` as it does its own (GradeGlowPass). In
 * space nothing else stands between the scene and the bloom, and there that draw went into the scene's
 * multisampled buffer, which was then averaged down a second time.
 */
class GlowOnlyBloomPass extends UnrealBloomPass {
  private static readonly ACROSS = new THREE.Vector2(1, 0);
  private static readonly DOWN = new THREE.Vector2(0, 1);
  private readonly quad = new FullScreenQuad();

  /** Gives back the memory of its buffers, which are made again if it draws again. */
  release(): void {
    for (const target of [this.renderTargetBright, ...this.renderTargetsHorizontal, ...this.renderTargetsVertical]) target.dispose();
  }

  get glow(): THREE.Texture {
    return this.renderTargetsHorizontal[0].texture;
  }

  /** As in SceneDepthGTAOPass. */
  override setSize(): void {}

  fit(width: number, height: number): void {
    super.setSize(width, height);
  }

  override render(renderer: THREE.WebGLRenderer, _writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void {
    const bright = this.highPassUniforms as Record<string, THREE.IUniform>;
    bright.tDiffuse.value = readBuffer.texture;
    bright.luminosityThreshold.value = this.threshold;
    this.draw(renderer, this.materialHighPassFilter, this.renderTargetBright);
    let from = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) {
      const blur = this.separableBlurMaterials[i];
      blur.uniforms.colorTexture.value = from.texture;
      blur.uniforms.direction.value = GlowOnlyBloomPass.ACROSS;
      this.draw(renderer, blur, this.renderTargetsHorizontal[i]);
      blur.uniforms.colorTexture.value = this.renderTargetsHorizontal[i].texture;
      blur.uniforms.direction.value = GlowOnlyBloomPass.DOWN;
      from = this.renderTargetsVertical[i];
      this.draw(renderer, blur, from);
    }
    const mix = this.compositeMaterial.uniforms;
    mix.bloomStrength.value = this.strength;
    mix.bloomRadius.value = this.radius;
    mix.bloomTintColors.value = this.bloomTintColors;
    this.draw(renderer, this.compositeMaterial, this.renderTargetsHorizontal[0]);
  }

  private draw(renderer: THREE.WebGLRenderer, material: THREE.Material, target: THREE.WebGLRenderTarget): void {
    this.quad.material = material;
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
  }
}

export class PostProcessing {
  composer: SceneComposer;
  private renderPass: RenderPass;
  private aoPass: SceneDepthGTAOPass;
  private bloomPass: GlowOnlyBloomPass;
  private fxaaPass: FXAAPass;
  private gradePass = new GradeGlowPass();
  /** A scene's own full-screen effect, drawn over the scene before the bloom (setScreenEffect). */
  private effect: ScreenEffect | null = null;
  /** What can be seen of the picture between a cutscene's bars, null for all of it (setVisibleBand). */
  private visible: Band | null = null;
  // The rows that leaves to draw on the canvas, in the passes from the grade up to it, in a scene's own, and in the scene.
  private readonly lastRows: Band = { from: 0, to: 0 };
  private readonly gradeRows: Band = { from: 0, to: 0 };
  private readonly effectRows: Band = { from: 0, to: 0 };
  private readonly sceneRows: Band = { from: 0, to: 0 };
  /** Rows FXAA looks away from a pixel: its search along an edge ends 12.5 out, and reads between two. */
  private static readonly FXAA_REACH = 16;
  /** The same for the glow of the lower tiers: five rows of its quarter-size buffer, and the two it averages past them. */
  private static readonly GLOW_REACH = 24;
  private tier: QualityTier = 'high';
  private bloomRequested = true;
  // Whether the *current scene* can benefit from AO at all, independent of the quality tier and of
  // the settings menu's own toggle. Both of those choose whether to pay for AO; this decides
  // whether AO is even meaningful here. See GameScene.usesAO.
  private aoSupported = true;
  private aoRequested = true;
  // GTAOPass keeps its own internal render targets sized independently of the main canvas — see
  // setSize() below.
  private static readonly AO_SCALE = 0.5;

  // CSS-pixel size, tracked so pass-level size overrides (AO at half res, bloom at CSS res) can
  // be re-applied after composer.setSize()/setPixelRatio() resize every pass to full buffer size.
  private width = window.innerWidth;
  private height = window.innerHeight;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    // Two things the default EffectComposer target gets wrong for this game:
    // - It has no MSAA samples, and the canvas's own `antialias: true` does not apply to
    //   composer rendering, so every edge in the game was aliased.
    // - The composer snapshots the renderer's pixel ratio at construction and never re-reads it;
    //   Engine raises the renderer to its tier's pixel ratio *after* building this object, so
    //   without setPixelRatio() below the whole game rendered at 1x and was upscaled to the
    //   canvas — uniformly blurry on any display with devicePixelRatio > 1.
    this.composer = new SceneComposer(renderer, window.innerWidth, window.innerHeight);
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    // Ground contact shadows: the room's most direct fix for "nothing is grounded". Runs before
    // bloom so AO darkens the base shading only, not the glow bloom adds around fixtures.
    //
    // Measured (A/B toggling this exact pass in a live session, not guessed): it's the single most
    // expensive pass in the chain, at a roughly *fixed* ~4.5ms/frame overhead — sample count barely
    // moved that number (16 vs 8 vs 4 samples were all within measurement noise of each other), so
    // the cost lives in the pass's own render-target/denoise machinery, not its sample loop. The
    // lever that actually helps is running that machinery at a lower resolution: AO is a low-
    // frequency effect to begin with (soft, blurry occlusion, no fine detail to lose), so halving
    // it and letting GTAOPass's own bilinear upscale handle the rest costs far less than it looks.
    const aoW = Math.round(window.innerWidth * PostProcessing.AO_SCALE);
    const aoH = Math.round(window.innerHeight * PostProcessing.AO_SCALE);
    this.aoPass = new SceneDepthGTAOPass(scene, camera, aoW, aoH, this.composer.renderTarget1.depthTexture!);
    this.aoPass.updateGtaoMaterial({ radius: 0.4, distanceExponent: 1.5, thickness: 1, distanceFallOff: 0.5, scale: 1, samples: 16, screenSpaceRadius: false });
    this.aoPass.blendIntensity = 0.5;
    this.composer.addPass(this.aoPass);

    // Round 4: threshold 0.96 meant almost nothing in the room ever bloomed — screens and the
    // pendant tube read as flat, un-lit-looking surfaces instead of the hot practicals the
    // reference shows. Lowered so genuinely bright emissives catch bloom; strength/radius raised
    // to match so the catch actually reads as a glow rather than a faint fringe.
    // Round 5: that radius was wide enough that a single very bright source (e.g. the airlock's
    // own practical) smeared a soft halo across a large fraction of the frame, dragging p95 up
    // 0.1-0.24 on several views — a spatial problem the grade shader's per-pixel curve can't fix,
    // since it can't tell "one huge bloom halo" from "many small legitimate highlights" once
    // they're both just bright pixels. Pulled radius/strength back a notch so bloom still reads
    // as a glow around genuinely hot practicals without bleeding across half the deck.
    // Round 6: console/displays/ceiling/starfieldWindow p95 still read 0.10-0.23 *below* the
    // reference — those views' own emissive sources (screens, pendant tube) weren't clearing this
    // threshold. Dropping it to 0.85 barely moved those (their pre-bloom luma sits below even the
    // old threshold — the room's ACES tonemap/exposure just doesn't leave much headroom for a
    // pass sitting this late in the chain) but did measurably worsen the airlock's own outlier
    // practical (+0.224 -> +0.251 p95), which the round-5 note above already flagged as the one
    // source bright enough to bloom-smear on its own. Settled at 0.89: a smaller nudge off the
    // original 0.93 than round 5 left it, without reopening that regression.
    // Round 7: tried a narrower radius (0.11) + lower threshold (0.82) + higher strength (0.55) to
    // separate airlock's problem (bloom *area* — one hot practical smearing across a big fraction
    // of its frame) from the under-bright views' problem (too little headroom at their own hot
    // pixels). Measured worse on both counts: the tighter kernel concentrated rather than shrank
    // the airlock halo (peak got hotter over a similar footprint, p95 +0.251 -> +0.29-ish), and the
    // lower threshold didn't move the under-bright views beyond this measurement's own noise.
    // Reverted strength/radius to the round-5 values and only nudged threshold up from 0.89 toward
    // the original 0.93-0.95 range — round 6 found 0.85 "barely moved" the under-bright views while
    // measurably worsening airlock, so undoing that trade recovers airlock without the cost. The
    // real remaining lever for the under-bright views is their own fixtures directly (lighting.ts).
    this.bloomPass = new GlowOnlyBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.4, 0.18, 0.94);
    this.composer.addPass(this.bloomPass);

    this.composer.addPass(this.gradePass);
    this.composer.addPass(new OutputPass());

    // Anti-aliasing for the Balanced tier, in place of 4x MSAA (setQuality). Multisampling
    // this chain's half-float target was 36% of a Balanced frame in the Wren on Intel UHD graphics
    // (72 -> 46 ms, docs/PERF_LOG.md, 2026-09-27) and ~50 MB of shared memory at 1366x768; FXAA is one
    // full-screen pass. It runs after OutputPass because it expects tone-mapped sRGB input; when it is
    // off, OutputPass is the last enabled pass and draws to the screen itself.
    this.fxaaPass = new FXAAPass();
    this.fxaaPass.enabled = false;
    this.composer.addPass(this.fxaaPass);
  }

  /**
   * The programs the lower tiers draw with and Quality has no use for, the glow's and FXAA's. The governor may
   * step down from Quality in the middle of a scene, and the next frame would then wait for all three to be
   * compiled, on a machine already missing frames. They are linked off the page's thread once a scene is up and
   * running (render), and drawn once, for the driver's own first-draw work, at the next change of scene, behind its cover.
   */
  private lighter: 'asleep' | 'linking' | 'linked' | 'ready' = 'asleep';
  private framesUp = 0;
  private static readonly SETTLED_FRAMES = 120;

  private async linkLighter(): Promise<void> {
    this.lighter = 'linking';
    const { renderer } = this.composer;
    const quad = new FullScreenQuad();
    const { _mesh: mesh } = quad as unknown as { _mesh: THREE.Mesh };
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    for (const { material, target } of this.lighterDraws()) {
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      quad.material = material;
      const linked = renderer.compileAsync(mesh, camera);
      renderer.setRenderTarget(before);
      target?.dispose();
      await linked;
    }
    this.lighter = 'linked';
  }

  /** One pixel with each, over nothing anyone sees: the first real frame after a change of scene covers it. */
  private drawLighter(): void {
    this.lighter = 'ready';
    const { renderer } = this.composer;
    const quad = new FullScreenQuad();
    renderer.setScissor(0, 0, 1, 1);
    renderer.setScissorTest(true);
    for (const { material, target } of this.lighterDraws()) {
      quad.material = material;
      renderer.setRenderTarget(target);
      quad.render(renderer);
      target?.dispose();
    }
    renderer.setRenderTarget(null);
    renderer.setScissorTest(false);
  }

  /** Each with a target of the kind it draws into, which its program is made for: null is the canvas. */
  private lighterDraws(): { material: THREE.Material; target: THREE.WebGLRenderTarget | null }[] {
    return [...this.gradePass.glowMaterials.map((material) => ({ material, target: plainBuffer(1, 1) })), { material: this.fxaaPass.material, target: null }];
  }

  setActive(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    // Under a cover, and not at a cut with nothing over it: a pixel drawn on the canvas after its frame has been shown empties the rest.
    if (this.lighter === 'linked' && UIManager.isCovered()) this.drawLighter();
    if (scene !== this.renderPass.scene) {
      this.lamps = [];
      scene.traverse((o) => {
        if ((o as THREE.PointLight).isPointLight || (o as THREE.SpotLight).isSpotLight) this.lamps.push({ light: o as THREE.PointLight, kept: 0 });
      });
    }
    this.renderPass.scene = scene;
    this.renderPass.camera = camera;
    this.aoPass.scene = scene;
    this.aoPass.camera = camera;
  }

  setSize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.composer.setSize(width, height);
    this.applyPassSizes();
  }

  /** Keep the composer's buffers in step with the renderer's pixel ratio (see constructor note). */
  setPixelRatio(ratio: number): void {
    this.composer.setPixelRatio(ratio);
    this.applyPassSizes();
  }

  // composer.setSize()/setPixelRatio() size every other pass to the full effective buffer; AO is
  // deliberately cheaper than that (half CSS resolution — it's a low-frequency effect, see the
  // constructor note) and bloom stays at CSS resolution (a blur pass gains nothing from DPR).
  private applyPassSizes(): void {
    this.aoPass.fit(Math.round(this.width * PostProcessing.AO_SCALE), Math.round(this.height * PostProcessing.AO_SCALE));
    this.bloomPass.fit(this.width, this.height);
  }

  // Toggling pass.enabled is instant and free — EffectComposer just skips a disabled pass's
  // render() call, no re-construction, no lost GL state. GTAOPass is the single most expensive
  // pass measured (~4.5ms/frame, roughly fixed regardless of sample count — see the constructor
  // note above), so it's the first thing to drop; bloom is comparatively cheap but still real
  // cost on a genuinely weak device, so 'low' drops both.
  setQuality(tier: QualityTier): void {
    this.tier = tier;
    this.aoRequested = tier === 'high';
    this.aoPass.enabled = this.aoRequested && this.aoSupported;
    // Edges: 4x multisampling on Quality, FXAA on Balanced (the constructor's last note), neither on Performance.
    this.composer.setSamples(tier === 'high' ? 4 : 0);
    this.fxaaPass.enabled = tier === 'medium';
    this.bloomRequested = true;
    this.applyGlow();
    if (tier !== 'high') {
      this.aoPass.release();
      this.bloomPass.release();
    }
  }

  /** Glow on every tier: UnrealBloom on High, the grade pass's cheaper glow below it. */
  private applyGlow(): void {
    this.bloomPass.enabled = this.bloomRequested && this.tier === 'high';
    this.gradePass.bloom = this.bloomPass.enabled ? this.bloomPass.glow : null;
    this.gradePass.glowEnabled = this.bloomRequested && this.tier !== 'high';
  }

  /** Sets the colour grade; undefined falls back to the interior grade. */
  setGrade(profile: GradeProfile | undefined): void {
    this.gradePass.setGrade(profile ?? GRADES.interior);
  }

  /**
   * Puts a scene's own full-screen pass into the chain, after the scene (and AO) and before the bloom,
   * so what it adds blooms and is graded like the rest of the frame; null takes it out. The title's black
   * hole is one (galaxy/title/singularity/lensPass.ts).
   */
  setScreenEffect(pass: ScreenEffect | null): void {
    if (this.effect === pass) return;
    if (this.effect) this.composer.removePass(this.effect);
    this.effect = pass;
    if (pass) this.composer.insertPass(pass, this.composer.passes.indexOf(this.bloomPass));
  }

  setAOSupported(supported: boolean): void {
    this.aoSupported = supported;
    this.aoPass.enabled = this.aoRequested && supported;
  }

  // Independent toggles for the settings menu, so a player can drop just one heavy effect
  // without forcing the coarser tier preset down. setQuality() above remains the default the
  // tier selector applies before either of these overrides it.
  setAOEnabled(enabled: boolean): void {
    this.aoRequested = enabled;
    this.aoPass.enabled = enabled && this.aoSupported;
  }

  setBloomEnabled(enabled: boolean): void {
    this.bloomRequested = enabled;
    this.applyGlow();
  }

  /**
   * The band of the picture that shows between a cutscene's two bars, which are opaque, or null for all of
   * it. What is behind them is then left out wherever nothing in the band is made from it, which leaves the
   * band exactly as it was: on the lower tiers the scene itself, but on Quality only the passes from the
   * grade on, since the bloom there spreads light over hundreds of rows and the ambient occlusion comes
   * from all round.
   */
  setVisibleBand(band: Band | null): void {
    this.visible = band;
  }

  /** Whether the picture on the canvas is short of what is behind the bars. */
  get cropped(): boolean {
    return this.lastCropped;
  }
  private lastCropped = false;

  render(): void {
    if (this.lighter === 'asleep' && this.tier === 'high' && ++this.framesUp > PostProcessing.SETTLED_FRAMES) void this.linkLighter().catch(() => {});
    // Nothing but the ambient occlusion reads the depth, and averaging a multisampled one down is a full-size copy.
    this.composer.renderTarget1.resolveDepthBuffer = this.aoPass.enabled;
    this.lastCropped = this.fitRows();
    this.putOut();
    this.composer.draw(this.lastCropped ? this.rowsOf : PostProcessing.allRows);
    for (const lamp of this.lamps) {
      if (lamp.kept) lamp.light.intensity = lamp.kept;
      lamp.kept = 0;
    }
  }

  /** The scene's lamps, which light no further than their `distance`, and for one that is put out the strength it goes back to. */
  private lamps: { light: THREE.PointLight | THREE.SpotLight; kept: number }[] = [];
  private readonly view = new THREE.Frustum();
  private readonly viewMatrix = new THREE.Matrix4();
  private readonly glow = new THREE.Sphere();

  /**
   * Puts out, for this frame, the lamps whose light ends before it comes into view: they add nothing to any pixel,
   * and the shader passes over a light of no strength (shaderPatches.ts). Aboard, the lamps of the room behind
   * the player are most of them.
   */
  private putOut(): void {
    if (!this.lamps.length) return;
    const { camera } = this.renderPass;
    camera.updateWorldMatrix(true, false);
    this.view.setFromProjectionMatrix(this.viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    for (const lamp of this.lamps) {
      const { light } = lamp;
      if (light.intensity === 0 || light.distance === 0) continue;
      light.updateWorldMatrix(true, false);
      this.glow.center.setFromMatrixPosition(light.matrixWorld);
      this.glow.radius = light.distance;
      if (this.view.intersectsSphere(this.glow)) continue;
      lamp.kept = light.intensity;
      light.intensity = 0;
    }
  }

  private static readonly allRows = (): null => null;

  /** The rows `pass` has to draw, once fitRows has worked them out. */
  private readonly rowsOf = (pass: Pass): Band | null => {
    if (pass === this.aoPass || pass === this.bloomPass) return null;
    if (pass !== this.renderPass && pass !== this.effect) return pass.renderToScreen ? this.lastRows : this.gradeRows;
    if (this.aoPass.enabled || this.bloomPass.enabled) return null;
    if (pass === this.effect) return this.effectRows;
    return !this.effect || this.effect.reach ? this.sceneRows : null;
  };

  /** Works out the rows from the last pass back to the first; false when all of the picture is wanted. */
  private fitRows(): boolean {
    // Under a cover nothing is on show: what is drawn there is drawn to be measured, or to have been drawn once.
    if (!this.visible || UIManager.isCovered()) return false;
    const height = Math.floor(this.composer.renderTarget1.height);
    const set = (rows: Band, of: Band, more: number) => {
      rows.from = Math.max(0, Math.floor(of.from - more));
      rows.to = Math.min(height, Math.ceil(of.to + more));
    };
    this.lastRows.from = this.visible.from * height;
    this.lastRows.to = this.visible.to * height;
    // Two more: the canvas may be stretched to the window, and a bar's edge may lie between two rows.
    set(this.lastRows, this.lastRows, 2);
    set(this.gradeRows, this.lastRows, this.fxaaPass.enabled ? PostProcessing.FXAA_REACH : 0);
    set(this.effectRows, this.gradeRows, this.gradePass.glowEnabled ? PostProcessing.GLOW_REACH : 0);
    set(this.sceneRows, this.effectRows, 0);
    if (this.effect?.reach) {
      this.effect.reach(this.sceneRows, height);
      set(this.sceneRows, this.sceneRows, 1);
    }
    return true;
  }
}
