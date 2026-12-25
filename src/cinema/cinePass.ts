import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { Band, QualityTier } from '../core/PostProcessing';
import { HASH } from './glsl';

/**
 * What a cutscene does to the whole picture, in one pass between the scene and the bloom
 * (Engine.setScreenEffect, the slot New game's black hole uses): so what it adds blooms and is graded
 * like the rest of the frame, and a scene pays for one full-screen draw however many of these it uses.
 *
 *  - a shock ring that refracts outward from a point (an impact, a pane of glass passed through);
 *  - light shafts streaming from a point, taken from what is bright around it, so whatever stands in
 *    front of the light cuts them (the white sky behind the Wren);
 *  - a zoom blur toward a point, for a fall or a push;
 *  - soft focus and double vision, for eyes that have not cleared, and the eyelids themselves;
 *  - colour splitting toward the frame's edges, an exposure tint, light added from a point, a fade.
 *
 * Everything at rest is an exact copy of the scene; ScreenStage switches the pass off altogether then.
 * Loops run to a uniform bound: Direct3D unrolls constant ones (see lensPass.ts), and `textureLod`
 * keeps gradients out of them.
 */

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform float uAspect;
  uniform vec4 uShock;
  uniform float uShockWidth;
  uniform float uChroma;
  uniform vec2 uDouble;
  uniform float uBlur;
  uniform int uBlurTaps;
  uniform int uFringe;
  uniform vec2 uCentre;
  uniform float uZoom;
  uniform float uRays;
  uniform vec3 uRayTint;
  uniform float uRayFloor;
  uniform float uRayReach;
  uniform float uRayTight;
  uniform int uSteps;
  uniform vec3 uGlow;
  uniform float uGlowSize;
  uniform vec3 uTint;
  uniform vec2 uLids;
  uniform float uFade;
  varying vec2 vUv;
  ${HASH}

  vec3 scene(vec2 uv) {
    return textureLod(tDiffuse, clamp(uv, 0.001, 0.999), 0.0).rgb;
  }

  // Soft focus: a disc of taps turned by the dither, so few of them read as a blur and not as copies.
  vec3 soft(vec2 uv, float turn) {
    if (uBlur <= 0.0) return scene(uv);
    vec3 sum = vec3(0.0);
    float n = float(uBlurTaps);
    for (int i = 0; i < uBlurTaps; i++) {
      float k = (float(i) + 0.5) / n;
      float a = float(i) * 2.39996323 + turn;
      sum += scene(uv + vec2(cos(a) / uAspect, sin(a)) * sqrt(k) * uBlur);
    }
    return sum / n;
  }

  void main() {
    vec2 wide = vec2(uAspect, 1.0);
    float dither = cDither(gl_FragCoord.xy);
    vec2 uv = vUv;

    // The lids: x is how far they are open (1 clear of the frame), y how soft their edge is. The upper
    // comes down further than the lower comes up, and both are curved, as an eye's are.
    float lid = 1.0;
    if (uLids.x < 1.0) {
      vec2 q = (vUv * 2.0 - 1.0) * vec2(min(uAspect, 2.0) * 0.56, 1.0);
      float bow = 1.0 - q.x * q.x * 0.42;
      float upper = mix(-0.32, 1.75, uLids.x) * mix(1.0, bow, 0.75) - q.y;
      float lower = q.y - mix(-0.3, -1.6, uLids.x) * mix(1.0, bow, 0.75);
      lid = smoothstep(0.0, uLids.y, upper) * smoothstep(0.0, uLids.y, lower);
      // Behind them there is only the dither (the last lines, for a colour of nothing).
      if (lid <= 0.0) {
        gl_FragColor = vec4(vec3(max((dither - 0.5) / 255.0 * 0.004, 0.0)), 1.0);
        return;
      }
    }

    // The shock ring: the picture bends as it passes.
    if (uShock.w != 0.0) {
      vec2 d = (vUv - uShock.xy) * wide;
      float r = length(d);
      float s = (r - uShock.z) / uShockWidth;
      uv -= d / max(r, 1e-4) / wide * uShock.w * s * exp(-s * s);
    }

    vec3 col;
    vec2 fromMiddle = uv - 0.5;
    vec2 split = fromMiddle * dot(fromMiddle * wide, fromMiddle * wide) * uChroma;
    if (dot(uDouble, uDouble) > 0.0) {
      // Two eyes that do not agree yet: the second image weaker, or the picture is only a smear.
      col = soft(uv + uDouble, dither * 6.2831) * 0.58 + soft(uv - uDouble, dither * 6.2831) * 0.42;
    } else if (uBlur > 0.0) {
      col = soft(uv, dither * 6.2831);
    } else if (uChroma > 0.0) {
      // Spread along the split rather than three hard copies of the picture, and never more than a few pixels.
      vec2 s = split * min(1.0, 0.0045 / max(length(split), 1e-6));
      vec3 sum = vec3(0.0);
      vec3 total = vec3(0.0);
      for (int i = 0; i < uFringe; i++) {
        float k = (float(i) + dither) / float(uFringe) * 2.0 - 1.0;
        vec3 w = vec3(max(k, 0.0) + 0.15, 1.0 - abs(k), max(-k, 0.0) + 0.15);
        sum += scene(uv + s * k) * w;
        total += w;
      }
      col = sum / total;
    } else col = scene(uv);

    // Along the line to the centre: the zoom blur, and the shafts of what is bright there.
    if (uZoom > 0.0 || uRays > 0.0) {
      float n = float(uSteps);
      vec2 toward = uCentre - uv;
      float away = length(toward * wide);
      if (uZoom > 0.0) {
        vec3 smear = vec3(0.0);
        for (int i = 0; i < uSteps; i++) smear += scene(uv + toward * (float(i) + dither) / n * uZoom);
        // Sharp where the eye is going, streaming at the edges.
        float edge = smoothstep(0.05, 0.6, away);
        col = mix(col, smear / n, edge);
      }
      if (uRays > 0.0) {
        // What a step adds falls off with its distance from the light, and further than this from it is under a
        // hundred-thousandth: from most of the picture the first steps are, and are not taken.
        float reach = sqrt(12.0 / uRayTight);
        int first = max(int(floor((1.0 - reach / max(away, 1e-3)) / uRayReach * n - dither)), 0);
        vec3 shafts = vec3(0.0);
        float weight = pow(0.93, float(first));
        for (int i = first; i < uSteps; i++) {
          vec2 at = uv + toward * (float(i) + dither) / n * uRayReach;
          vec2 near = (at - uCentre) * wide;
          // The light's own, and what is lit round it: another lamp in the picture throws none.
          vec3 s = min(max(scene(at) - uRayFloor, 0.0), vec3(1.5)) * exp(-dot(near, near) * uRayTight);
          shafts += s * weight;
          weight *= 0.93;
        }
        // Over the weight of all the steps, those not taken included.
        col += shafts * 0.07 / (1.0 - pow(0.93, n)) * uRayTint * uRays;
      }
    }

    // Light from the point itself.
    vec2 g = (vUv - uCentre) * wide;
    float gr = length(g);
    col += uGlow * (exp(-gr * gr * 60.0 / uGlowSize) + 0.35 * exp(-gr * 5.0 / uGlowSize));

    col *= uTint;

    if (uLids.x < 1.0) {
      // Light through the lashes: a warm rim just inside the edge while they are nearly shut.
      col *= lid;
      col += vec3(0.05, 0.018, 0.012) * lid * (1.0 - lid) * (1.0 - uLids.x);
    }

    col *= 1.0 - uFade;
    col += (dither - 0.5) / 255.0 * (2.0 * sqrt(max(col, 0.0)) + 0.004);
    gl_FragColor = vec4(max(col, 0.0), 1.0);
  }
`;

/** Steps along a shaft or a zoom blur, taps of the soft focus, and of the colour split. */
const TAPS: Record<QualityTier, [steps: number, blur: number, fringe: number]> = { low: [12, 8, 4], medium: [18, 10, 4], high: [32, 14, 8] };
const none = (x: number): boolean => Math.abs(x) < 1e-4;

export class CinePass extends Pass {
  readonly uniforms = {
    tDiffuse: { value: null as THREE.Texture | null },
    uAspect: { value: 16 / 9 },
    /** x, y: the ring's centre (uv); z: its radius (in frame heights); w: how far it bends the picture. */
    uShock: { value: new THREE.Vector4(0.5, 0.5, 0, 0) },
    uShockWidth: { value: 0.1 },
    uChroma: { value: 0 },
    uDouble: { value: new THREE.Vector2() },
    /** The soft focus's radius, in frame heights. */
    uBlur: { value: 0 },
    uBlurTaps: { value: 12 },
    uFringe: { value: 8 },
    /** Where the shafts, the zoom blur and the glow come from (uv). */
    uCentre: { value: new THREE.Vector2(0.5, 0.5) },
    uZoom: { value: 0 },
    uRays: { value: 0 },
    uRayTint: { value: new THREE.Color(1, 1, 1) },
    /** Only what is brighter than this throws shafts. */
    uRayFloor: { value: 0.6 },
    /** How much of the way to the light each pixel looks along, 0 to 1. */
    uRayReach: { value: 0.75 },
    /** How near the light a thing has to be to count as part of it: high for a star, low for a whole bright sky. */
    uRayTight: { value: 90 },
    uSteps: { value: 20 },
    uGlow: { value: new THREE.Color(0, 0, 0) },
    uGlowSize: { value: 1 },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uLids: { value: new THREE.Vector2(1, 0.3) },
    uFade: { value: 0 },
  };
  private readonly material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: this.uniforms, depthTest: false, depthWrite: false });
  private readonly quad = new FullScreenQuad(this.material);

  constructor(tier: QualityTier) {
    super();
    this.needsSwap = true;
    this.setTier(tier);
  }

  /** How many taps the shafts, the blurs and the colour split take: uniforms, so a change of tier compiles nothing. */
  setTier(tier: QualityTier): void {
    const u = this.uniforms;
    [u.uSteps.value, u.uBlurTaps.value, u.uFringe.value] = TAPS[tier];
  }

  /** Puts every effect at rest. */
  reset(): void {
    const u = this.uniforms;
    u.uShock.value.set(0.5, 0.5, 0, 0);
    u.uChroma.value = u.uBlur.value = u.uZoom.value = u.uRays.value = u.uFade.value = 0;
    u.uDouble.value.set(0, 0);
    u.uCentre.value.set(0.5, 0.5);
    u.uRayFloor.value = 0.6;
    u.uRayReach.value = 0.75;
    u.uRayTight.value = 90;
    u.uGlow.value.setRGB(0, 0, 0);
    u.uGlowSize.value = 1;
    u.uTint.value.setRGB(1, 1, 1);
    u.uLids.value.set(1, 0.3);
  }

  /** Whether it would only copy the scene. */
  get atRest(): boolean {
    const u = this.uniforms;
    const tint = u.uTint.value;
    const glow = u.uGlow.value;
    return none(u.uShock.value.w) && none(u.uChroma.value) && none(u.uBlur.value) && none(u.uZoom.value) && none(u.uRays.value) && none(u.uFade.value) && none(u.uDouble.value.lengthSq() * 1e4) && u.uLids.value.x >= 1 && none(glow.r + glow.g + glow.b) && none(tint.r - 1) && none(tint.g - 1) && none(tint.b - 1);
  }

  /** Which rows of the scene it looks at (ScreenEffect.reach). */
  reach(rows: Band, height: number): void {
    const u = this.uniforms;
    // Away from a pixel's own place: the ring's bend (0.43 is the most s * exp(-s * s) comes to), the second
    // image, the blur's disc and the longest the colours part, and one row for the filter.
    const away = (Math.abs(u.uShock.value.w) * 0.43 + Math.abs(u.uDouble.value.y) + u.uBlur.value + (u.uChroma.value > 0 ? 0.0045 : 0)) * height + 1;
    rows.from -= away;
    rows.to += away;
    // The zoom blur and the shafts look along the line to their centre, and no further than it.
    if (u.uZoom.value <= 0 && u.uRays.value <= 0) return;
    rows.from = Math.min(rows.from, u.uCentre.value.y * height - 1);
    rows.to = Math.max(rows.to, u.uCentre.value.y * height + 1);
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  /** Links the program off the page's thread, for the composer's half-float target (see LensPass.compile). */
  compile(renderer: THREE.WebGLRenderer): Promise<void> {
    const mesh = (this.quad as unknown as { _mesh: THREE.Mesh })._mesh;
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const previous = renderer.getRenderTarget();
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    renderer.setRenderTarget(target);
    let linked: Promise<unknown>;
    try {
      linked = renderer.compileAsync(mesh, camera);
    } finally {
      renderer.setRenderTarget(previous);
    }
    return linked.finally(() => target.dispose()) as Promise<void>;
  }

  /** One draw into a scrap of a target: the driver's own first-draw work, done behind a cover. */
  warm(renderer: THREE.WebGLRenderer): void {
    const previous = renderer.getRenderTarget();
    const from = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    const to = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    this.uniforms.tDiffuse.value = from.texture;
    renderer.setRenderTarget(to);
    this.quad.render(renderer);
    renderer.setRenderTarget(previous);
    this.uniforms.tDiffuse.value = null;
    from.dispose();
    to.dispose();
  }

  dispose(): void {
    this.material.dispose();
    this.quad.dispose();
  }
}
