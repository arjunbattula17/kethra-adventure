import * as THREE from 'three';
import type { QualityTier } from '../../core/PostProcessing';
import { loadGround } from '../../core/TextureLibrary';
import { WORLD } from './land';
import type { Land } from './land';

/** Metres between the land's vertices on each tier. Its shape under the feet is the same on all three. */
const STEP: Record<QualityTier, number> = { low: 2.6, medium: 1.5, high: 1.0 };
/** The land is cut into this many pieces a side, so the pieces behind the camera are not drawn. */
const PIECES = 4;

export interface Terrain {
  group: THREE.Group;
  material: THREE.MeshStandardMaterial;
  dispose(): void;
}

/**
 * The land's surface: leaf litter, the roads' packed earth and the rim's rock, chosen per pixel from
 * the land's own baked fields (land.ts) and how steep the ground is. Each surface is a photographed
 * material sampled by world position; the leaf litter is read at two scales so its tiling never
 * shows across a clearing. Near water everything darkens and takes a sheen.
 */
function landMaterial(land: Land, normals: boolean): { material: THREE.MeshStandardMaterial; mask: THREE.DataTexture } {
  const leaf = loadGround('forest_leaves');
  const dirt = loadGround('dirt_floor');
  const rock = loadGround('mossy_rock');

  // The fields as one texture: red the roads, green the wet ground, blue the rim's bank.
  const data = new Uint8Array(land.cols * land.rows * 4);
  for (let k = 0; k < land.cols * land.rows; k++) {
    data[k * 4] = Math.round(land.path[k] * 255);
    data[k * 4 + 1] = Math.round(land.wet[k] * 255);
    data[k * 4 + 2] = Math.round(THREE.MathUtils.smoothstep(land.reach[k], -1.5, 3.5) * 255);
    data[k * 4 + 3] = 255;
  }
  const mask = new THREE.DataTexture(data, land.cols, land.rows, THREE.RGBAFormat);
  mask.magFilter = THREE.LinearFilter;
  mask.minFilter = THREE.LinearFilter;
  mask.needsUpdate = true;

  const uniforms = {
    uLandMask: { value: mask },
    uLandFrame: { value: new THREE.Vector4(WORLD.minX, WORLD.minZ, 1 / (WORLD.maxX - WORLD.minX), 1 / (WORLD.maxZ - WORLD.minZ)) },
    uLeafMap: { value: leaf.map },
    uDirtMap: { value: dirt.map },
    uRockMap: { value: rock.map },
    uLeafNor: { value: leaf.normalMap },
    uDirtNor: { value: dirt.normalMap },
    uRockNor: { value: rock.normalMap },
    uLeafTint: { value: new THREE.Color(0.86, 0.95, 0.9) },
    uMossTint: { value: new THREE.Color(0.2, 0.42, 0.27) },
    uDirtTint: { value: new THREE.Color(0.5, 0.47, 0.44) },
    uRockTint: { value: new THREE.Color(0.8, 0.9, 0.88) },
  };

  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLandWorld;\nvarying vec3 vLandNormal;')
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvLandNormal = objectNormal;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvLandWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vLandWorld;
        varying vec3 vLandNormal;
        uniform sampler2D uLandMask;
        uniform vec4 uLandFrame;
        uniform sampler2D uLeafMap;
        uniform sampler2D uDirtMap;
        uniform sampler2D uRockMap;
        uniform sampler2D uLeafNor;
        uniform sampler2D uDirtNor;
        uniform sampler2D uRockNor;
        uniform vec3 uLeafTint;
        uniform vec3 uMossTint;
        uniform vec3 uDirtTint;
        uniform vec3 uRockTint;`,
      )
      .replace(
        '#include <map_fragment>',
        `vec2 landUv = vLandWorld.xz;
        vec4 landMask = texture2D(uLandMask, (landUv - uLandFrame.xy) * uLandFrame.zw);
        vec3 landN = normalize(vLandNormal);
        vec3 leafNear = texture2D(uLeafMap, landUv * 0.29).rgb;
        vec3 leafFar = texture2D(uLeafMap, vec2(landUv.x * 0.047 - landUv.y * 0.031, landUv.x * 0.031 + landUv.y * 0.047) + 0.37).rgb;
        vec3 leafMid = texture2D(uLeafMap, vec2(landUv.x * 0.094 + landUv.y * 0.071, landUv.y * 0.094 - landUv.x * 0.071)).rgb;
        float leafLum = dot(leafNear, vec3(0.3, 0.59, 0.11));
        // The litter's pale twigs, held down: under a coloured pool of light they read as bright wires.
        leafNear *= 1.0 - 0.6 * smoothstep(0.26, 0.6, leafLum);
        float farLum = dot(leafFar, vec3(0.333));
        vec3 dirtTex = texture2D(uDirtMap, landUv * 0.23).rgb;
        vec3 landBlend = landN * landN;
        landBlend /= landBlend.x + landBlend.y + landBlend.z;
        vec3 rockTex = texture2D(uRockMap, vLandWorld.zy * 0.12).rgb * landBlend.x
          + texture2D(uRockMap, landUv * 0.12).rgb * landBlend.y
          + texture2D(uRockMap, vLandWorld.xy * 0.12).rgb * landBlend.z;
        float midLum = dot(leafMid, vec3(0.333));
        float pathW = smoothstep(0.3, 0.72, landMask.r + (leafLum - 0.22) * 0.5 + (midLum - 0.25) * 0.9);
        float rockW = smoothstep(0.36, 0.56, (1.0 - landN.y) * 1.7 + landMask.b * 0.1 + (leafLum - 0.22) * 0.3);
        float mossW = smoothstep(0.2, 0.34, farLum) * (1.0 - pathW);
        vec3 landCol = mix(leafNear, leafMid, 0.4) * uLeafTint * (0.55 + 1.5 * farLum);
        landCol = mix(landCol, uMossTint * (0.45 + 1.1 * midLum + 0.7 * leafLum), mossW * 0.7);
        vec3 dirtCol = mix(dirtTex, vec3(dot(dirtTex, vec3(0.3, 0.59, 0.11))), 0.45) * uDirtTint;
        landCol = mix(landCol, dirtCol * (0.7 + 1.1 * midLum), pathW * 0.92);
        landCol = mix(landCol, rockTex * uRockTint, rockW);
        // Moonlight leaves the litter little of its orange; the colour on this ground is the lamps'.
        landCol = mix(landCol, vec3(dot(landCol, vec3(0.3, 0.59, 0.11))) * vec3(0.8, 0.98, 0.95), 0.35);
        // Past the bank the hills fall into shadow, so the lit ground is the ground that can be walked.
        landCol *= mix(1.0, 0.42, landMask.b);
        float wetW = landMask.g;
        landCol *= mix(1.0, 0.46, wetW);
        diffuseColor.rgb *= landCol;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(mix(0.95, 0.86, pathW), 0.8, rockW);
        roughnessFactor = mix(roughnessFactor, 0.3, wetW * 0.85);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        #ifdef LAND_NORMALS
          vec3 landBump = mix(texture2D(uLeafNor, landUv * 0.29).xyz, texture2D(uDirtNor, landUv * 0.23).xyz, pathW);
          landBump = mix(landBump, texture2D(uRockNor, landUv * 0.12).xyz, rockW) * 2.0 - 1.0;
          landBump.xy *= 1.25;
          vec3 landT = normalize(cross(landN, vec3(0.0, 0.0, 1.0)));
          vec3 landB = cross(landT, landN);
          vec3 landBumped = normalize(landT * landBump.x + landB * landBump.y + landN * landBump.z);
          normal = normalize((viewMatrix * vec4(landBumped, 0.0)).xyz);
        #endif`,
      );
  };
  if (normals) material.defines = { LAND_NORMALS: '' };
  material.customProgramCacheKey = () => `kethra-land${normals ? 'N' : ''}`;
  return { material, mask };
}

export function buildTerrain(land: Land, tier: QualityTier): Terrain {
  const step = STEP[tier];
  const { material, mask } = landMaterial(land, tier !== 'low');
  const group = new THREE.Group();
  group.name = 'land';
  const pieceW = (WORLD.maxX - WORLD.minX) / PIECES;
  const pieceD = (WORLD.maxZ - WORLD.minZ) / PIECES;
  const nx = Math.ceil(pieceW / step);
  const nz = Math.ceil(pieceD / step);

  for (let pz = 0; pz < PIECES; pz++) {
    for (let px = 0; px < PIECES; px++) {
      const x0 = WORLD.minX + px * pieceW;
      const z0 = WORLD.minZ + pz * pieceD;
      const positions = new Float32Array((nx + 1) * (nz + 1) * 3);
      const normals = new Float32Array((nx + 1) * (nz + 1) * 3);
      let v = 0;
      for (let j = 0; j <= nz; j++) {
        for (let i = 0; i <= nx; i++) {
          const x = x0 + (i / nx) * pieceW;
          const z = z0 + (j / nz) * pieceD;
          positions[v] = x;
          positions[v + 1] = land.heightAt(x, z);
          positions[v + 2] = z;
          // From the land's own slope, not from this piece's triangles, so pieces meet without a seam.
          const dx = land.heightAt(x + 0.6, z) - land.heightAt(x - 0.6, z);
          const dz = land.heightAt(x, z + 0.6) - land.heightAt(x, z - 0.6);
          const len = Math.hypot(dx, 1.2, dz);
          normals[v] = -dx / len;
          normals[v + 1] = 1.2 / len;
          normals[v + 2] = -dz / len;
          v += 3;
        }
      }
      const index: number[] = [];
      for (let j = 0; j < nz; j++) {
        for (let i = 0; i < nx; i++) {
          const a = j * (nx + 1) + i;
          const b = a + 1;
          const c = a + nx + 1;
          const d = c + 1;
          index.push(a, c, b, b, c, d);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      geometry.setIndex(index);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }

  return {
    group,
    material,
    dispose() {
      mask.dispose();
    },
  };
}
