import * as THREE from 'three';
import { loadPbr } from '../../core/TextureLibrary';
import type { PbrTextureName } from '../../core/TextureLibrary';

/**
 * The colour distance fades to under Kethra's canopy: the grove's night air, lighter than its shadows
 * so far trunks stand out against it. The valley and the descent into it share it.
 */
export const GROVE_HAZE = 0x0a1d27;

export interface SurfaceSpec {
  texture: PbrTextureName;
  /** Repeats of the texture per metre. */
  scale: number;
  tint: number;
  roughness?: number;
  metalness?: number;
  /** How much moss gathers on the faces that look up, 0 to 1. */
  moss?: number;
  /** Without the normal and roughness maps: the low tier's version. */
  lite?: boolean;
}

/**
 * A photographed surface laid on any shape by where each point is in the world, not by the shape's
 * own texture coordinates: the Kindling's stonework is lathed, extruded and carved in code, the
 * boulders are noise, and none of them has coordinates worth using. Three projections (down each
 * axis) are blended by which way the surface faces, for colour, roughness and the normal's detail.
 * Moss, when asked for, gathers on whatever faces up.
 */
export function surface(spec: SurfaceSpec): THREE.MeshStandardMaterial {
  const maps = loadPbr(spec.texture);
  const uniforms = {
    uTriMap: { value: maps.map },
    uTriNor: { value: maps.normalMap },
    uTriRough: { value: maps.roughnessMap },
    uTriScale: { value: spec.scale },
    uTriMoss: { value: spec.moss ?? 0 },
  };
  const mat = new THREE.MeshStandardMaterial({ color: spec.tint, roughness: spec.roughness ?? 1, metalness: spec.metalness ?? 0 });
  if (!spec.lite) mat.defines = { TRI_DETAIL: '' };
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTriWorld;\nvarying vec3 vTriNormal;')
      .replace(
        '#include <defaultnormal_vertex>',
        `#include <defaultnormal_vertex>
        vec3 triNormal = objectNormal;
        #ifdef USE_INSTANCING
          triNormal = mat3(instanceMatrix) * triNormal;
        #endif
        vTriNormal = normalize(mat3(modelMatrix) * triNormal);`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 triWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          triWorld = instanceMatrix * triWorld;
        #endif
        vTriWorld = (modelMatrix * triWorld).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTriWorld;
        varying vec3 vTriNormal;
        uniform sampler2D uTriMap;
        uniform sampler2D uTriNor;
        uniform sampler2D uTriRough;
        uniform float uTriScale;
        uniform float uTriMoss;`,
      )
      .replace(
        '#include <map_fragment>',
        `vec3 triN = normalize(vTriNormal);
        vec3 triP = vTriWorld * uTriScale;
        vec3 triW = pow(abs(triN), vec3(4.0));
        triW /= triW.x + triW.y + triW.z;
        vec3 triCol = texture2D(uTriMap, triP.zy).rgb * triW.x + texture2D(uTriMap, triP.xz).rgb * triW.y + texture2D(uTriMap, triP.xy).rgb * triW.z;
        float triLum = dot(triCol, vec3(0.3, 0.59, 0.11));
        float triMossW = uTriMoss * smoothstep(0.35, 0.8, triN.y + (triLum - 0.25) * 1.2);
        triCol = mix(triCol, vec3(0.17, 0.34, 0.2) * (0.4 + 2.2 * triLum), triMossW);
        diffuseColor.rgb *= triCol;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        #ifdef TRI_DETAIL
          roughnessFactor *= texture2D(uTriRough, triP.zy).g * triW.x + texture2D(uTriRough, triP.xz).g * triW.y + texture2D(uTriRough, triP.xy).g * triW.z;
          roughnessFactor = mix(roughnessFactor, 0.95, triMossW);
        #endif`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        #ifdef TRI_DETAIL
          vec3 triNx = texture2D(uTriNor, triP.zy).xyz * 2.0 - 1.0;
          vec3 triNy = texture2D(uTriNor, triP.xz).xyz * 2.0 - 1.0;
          vec3 triNz = texture2D(uTriNor, triP.xy).xyz * 2.0 - 1.0;
          triNx = vec3(triNx.xy + triN.zy, abs(triNx.z) * triN.x);
          triNy = vec3(triNy.xy + triN.xz, abs(triNy.z) * triN.y);
          triNz = vec3(triNz.xy + triN.xy, abs(triNz.z) * triN.z);
          vec3 triBumped = normalize(triNx.zyx * triW.x + triNy.xzy * triW.y + triNz.xyz * triW.z);
          normal = normalize((viewMatrix * vec4(mix(triBumped, triN, triMossW * 0.6), 0.0)).xyz);
        #endif`,
      );
  };
  mat.customProgramCacheKey = () => `kethra-surface${spec.lite ? 'L' : ''}`;
  return mat;
}

/**
 * Re-tints a textured material by the brightness of its own texture, so foliage photographed green
 * or painted red comes out in the grove's sea-greens with every leaf's detail kept.
 */
export function tintByLuminance(mat: THREE.MeshStandardMaterial, tint: number, gain = 1.65): void {
  mat.color.set(tint).multiplyScalar(gain);
  const prev = mat.onBeforeCompile;
  const prevKey = mat.customProgramCacheKey;
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      #ifdef USE_MAP
        diffuseColor.rgb = diffuse * dot(sampledDiffuseColor.rgb, vec3(0.299, 0.587, 0.114));
      #endif`,
    );
  };
  mat.customProgramCacheKey = () => `${prevKey.call(mat)}|lumtint`;
  mat.needsUpdate = true;
}

/** A repeatable random stream, so the grove is the same grove on every visit and every tier. */
export function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
