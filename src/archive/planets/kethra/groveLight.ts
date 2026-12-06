import * as THREE from 'three';
import { WORLD } from './land';

/**
 * The grove's own light on the ground. Kethra is lit by what grows and what the Kindling left, which
 * is hundreds of small lights: far too many for real ones. Each is drawn once as a soft pool into a
 * map of the valley seen from above, and every material that stands in the grove adds the pool it is
 * standing in. The lamps have a map of their own, so they can be dim until the light roots are mended
 * and then come up along the roads, outward from the hollow.
 */
export interface Pool {
  x: number;
  z: number;
  radius: number;
  colour: number;
  /** Brightness at the middle, 0 to 1. */
  strength: number;
}

const SIZE = 512;
const WIDTH = WORLD.maxX - WORLD.minX;
const DEPTH = WORLD.maxZ - WORLD.minZ;

class PoolMap {
  readonly canvas = document.createElement('canvas');
  readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private colour = new THREE.Color();

  constructor() {
    this.canvas.width = SIZE;
    this.canvas.height = SIZE;
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.fillStyle = '#000';
    this.ctx.fillRect(0, 0, SIZE, SIZE);
    this.ctx.globalCompositeOperation = 'lighter';
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    // Rows are drawn with z growing down the canvas and read with v growing with z.
    this.texture.flipY = false;
    this.texture.generateMipmaps = false;
    this.texture.minFilter = THREE.LinearFilter;
  }

  add(pool: Pool): void {
    const cx = ((pool.x - WORLD.minX) / WIDTH) * SIZE;
    const cy = ((pool.z - WORLD.minZ) / DEPTH) * SIZE;
    const rx = (pool.radius / WIDTH) * SIZE;
    const ry = (pool.radius / DEPTH) * SIZE;
    const c = this.colour.set(pool.colour);
    const rgb = `${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)}`;
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(rx, ry);
    const fall = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    fall.addColorStop(0, `rgba(${rgb},${pool.strength})`);
    fall.addColorStop(0.35, `rgba(${rgb},${pool.strength * 0.42})`);
    fall.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = fall;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
    this.texture.needsUpdate = true;
  }
}

export class GroveLight {
  private glow = new PoolMap();
  private lamps = new PoolMap();
  private water = new PoolMap();
  /** Shared with the lamps' own glass and the glyphs on the roads (kindling.ts), which follow the same front. */
  readonly uniforms = {
    uGroveGlow: { value: this.glow.texture },
    uGroveLamps: { value: this.lamps.texture },
    uGroveWater: { value: this.water.texture },
    /** How much light the stream carries: none until the sluice is opened. */
    uGroveWaterLevel: { value: 0 },
    uGroveFrame: { value: new THREE.Vector4(WORLD.minX, WORLD.minZ, 1 / WIDTH, 1 / DEPTH) },
    /** x: how bright the lamps are before the front reaches them; y: what the front adds. */
    uGroveLampLevel: { value: new THREE.Vector2(0.38, 0.62) },
    uGroveLampOrigin: { value: new THREE.Vector2() },
    uGroveLampFront: { value: -1 },
    uGroveGain: { value: 1.9 },
  };

  /** A light that is always on: a glowing plant, a robot's lamp. */
  addGlow(pool: Pool): void {
    this.glow.add(pool);
  }

  /** A road lamp, lit in full once the lamp front has passed it. */
  addLamp(pool: Pool): void {
    this.lamps.add(pool);
  }

  /** Light the running water throws on its banks. */
  addWater(pool: Pool): void {
    this.water.add(pool);
  }

  setWater(level: number): void {
    this.uniforms.uGroveWaterLevel.value = level;
  }

  /** Where the lamps come up from, and how far the front has run from there (metres; -1 is unlit). */
  setLampFront(x: number, z: number, radius: number): void {
    this.uniforms.uGroveLampOrigin.value.set(x, z);
    this.uniforms.uGroveLampFront.value = radius;
  }

  /** How lit a lamp at (x, z) is, 0 to 1: the same rule the shader uses, for the lamps' own glass. */
  lampLevelAt(x: number, z: number): number {
    const { uGroveLampLevel, uGroveLampOrigin, uGroveLampFront } = this.uniforms;
    const d = Math.hypot(x - uGroveLampOrigin.value.x, z - uGroveLampOrigin.value.y);
    const lit = 1 - THREE.MathUtils.smoothstep(d, uGroveLampFront.value - 4, uGroveLampFront.value);
    return uGroveLampLevel.value.x + uGroveLampLevel.value.y * lit;
  }

  /**
   * Makes a material take the pools' light. With `fade`, the light falls away up the object from
   * its own base, for things that stand tall in a pool: a trunk, a pillar.
   */
  patch(mat: THREE.MeshStandardMaterial, fade = false): void {
    const prev = mat.onBeforeCompile;
    const prevKey = mat.customProgramCacheKey;
    mat.onBeforeCompile = (shader, renderer) => {
      prev.call(mat, shader, renderer);
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vGroveWorld;\nvarying float vGroveFade;')
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          vec4 groveWorld = vec4(transformed, 1.0);
          float groveUp = transformed.y;
          #ifdef USE_INSTANCING
            groveWorld = instanceMatrix * groveWorld;
            groveUp *= length(instanceMatrix[1].xyz);
          #endif
          vGroveWorld = (modelMatrix * groveWorld).xyz;
          vGroveFade = ${fade ? '1.0 - smoothstep(0.3, 4.5, groveUp)' : '1.0'};`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec3 vGroveWorld;
          varying float vGroveFade;
          uniform sampler2D uGroveGlow;
          uniform sampler2D uGroveLamps;
          uniform sampler2D uGroveWater;
          uniform float uGroveWaterLevel;
          uniform vec4 uGroveFrame;
          uniform vec2 uGroveLampLevel;
          uniform vec2 uGroveLampOrigin;
          uniform float uGroveLampFront;
          uniform float uGroveGain;`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          vec2 groveUv = (vGroveWorld.xz - uGroveFrame.xy) * uGroveFrame.zw;
          float groveLit = 1.0 - smoothstep(uGroveLampFront - 4.0, uGroveLampFront, distance(vGroveWorld.xz, uGroveLampOrigin));
          vec3 grovePools = texture2D(uGroveGlow, groveUv).rgb + texture2D(uGroveLamps, groveUv).rgb * (uGroveLampLevel.x + uGroveLampLevel.y * groveLit) + texture2D(uGroveWater, groveUv).rgb * uGroveWaterLevel;
          totalEmissiveRadiance += diffuseColor.rgb * grovePools * uGroveGain * vGroveFade;`,
        );
    };
    mat.customProgramCacheKey = () => `${prevKey.call(mat)}|grove${fade ? 'F' : ''}`;
    mat.needsUpdate = true;
  }

  dispose(): void {
    this.glow.texture.dispose();
    this.lamps.texture.dispose();
    this.water.texture.dispose();
  }
}
