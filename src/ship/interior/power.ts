import * as THREE from 'three';

/**
 * Ship interior power stages. Instead of tagging parts, collect() sorts the built room's lights and
 * emissive materials into roles (room, practical, screen, strip), and each stage scales each role.
 * Anything in ctx.ownLight keeps its own light.
 */
export type PowerStage = 'emergency' | 'navigation' | 'full';
type Role = 'room' | 'practical' | 'screen' | 'strip';

/**
 * How bright each role is at each stage. BRIGHTER OR DARKER BLACKOUT (DECISIONS D-60): `emergency.room`
 * is the fill that shows walls and obstacles, BACKUP_LAMPS below the pools of light on the deck, and
 * GRADES.blackout (core/GradeGlowPass.ts) the exposure over all of it. The other three are the lamps'
 * own lenses, the screens and the strips: they say the power is out, so they stay as low as they were.
 */
const LEVELS: Record<PowerStage, Record<Role, number>> = {
  emergency: { room: 0.42, practical: 0.12, screen: 0.1, strip: 1.4 },
  navigation: { room: 0.45, practical: 0.3, screen: 1, strip: 1 },
  full: { room: 1, practical: 1, screen: 1, strip: 1 },
};
/**
 * What the ship's moving lights (lightPool.ts) keep of their strength on emergency power: backup light
 * in the deck strips' amber, over lamps whose own lenses stay dark.
 */
const BACKUP_LAMPS = 0.42;
/** Deck strip colour in the emergency stage. */
const EMERGENCY_AMBER = new THREE.Color(0xd98a2e);

const lampsAt = (stage: PowerStage): number => (stage === 'emergency' ? BACKUP_LAMPS : LEVELS[stage].practical);

export function powerStageFor(hasFlag: (flag: string) => boolean): PowerStage {
  // Emergency power until the ship's power board in Electrical is mended (Relink).
  return hasFlag('lights_restored') ? 'full' : 'emergency';
}

interface Entry {
  role: Role;
  /** World z, set for point and spot lights so setWave() switches them as the front passes. */
  z?: number;
  apply(k: number, stage: PowerStage): void;
}

/** World z range of the power wave, from the stern (aft, +z) to the helm (fore, -z). */
export const WAVE_AFT = 7.5;
export const WAVE_FORE = -5.5;

interface StripWave {
  uFront: { value: number };
  uWave: { value: number };
  uFrom: { value: THREE.Color };
  uTo: { value: THREE.Color };
}

const _c = new THREE.Color();
/** A blue or cyan light: a screen's, or something's own glow; a lamp's is warm. */
export const isCool = (c: THREE.Color) => c.b > c.r * 1.05;
const luminance = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/**
 * Which power role a glowing lit material follows, or null if it doesn't glow. Screens glow white
 * through their emissive map; anything else glows by colour. Faint glows stand in for bounce light,
 * so they follow the room level. The batching (materialMerge.ts, mergeSurfaces) keeps glows of
 * different roles apart, so a merged material still dims as each of its parts did.
 */
export function glowRole(std: THREE.MeshStandardMaterial): Exclude<Role, 'strip'> | null {
  const glow = luminance(std.emissive) * std.emissiveIntensity;
  if (glow <= 0) return null;
  const white = std.emissive.r > 0.95 && std.emissive.g > 0.95 && std.emissive.b > 0.95;
  return glow < 0.15 ? 'room' : (std.emissiveMap && white) || isCool(std.emissive) ? 'screen' : 'practical';
}

export class ShipPower {
  private entries: Entry[] = [];
  private strips: { mat: THREE.MeshStandardMaterial; base: number; color: THREE.Color; wave: StripWave }[] = [];
  stage: PowerStage = 'full';
  /** How bright the lamps are now, 0 to 1 of full: what the moving lights of the ship beyond the Watch Room follow (lightPool.ts). */
  lamps = 1;
  /** How far the ship is into the blackout: 0 with its power, 1 on emergency power. The colour grade and the moving lights' amber follow it. */
  blackout = 0;

  /** Reads everything's current value as full power. Call once the room is built and settled. */
  collect(scene: THREE.Scene, ownLight: Set<object>, strips: THREE.MeshStandardMaterial[]): void {
    const envBase = scene.environmentIntensity;
    this.entries.push({ role: 'room', apply: (k) => (scene.environmentIntensity = envBase * k) });

    const stripSet = new Set<THREE.Material>(strips);
    for (const mat of strips) {
      const base = mat.emissiveIntensity;
      const color = mat.emissive.clone();
      // The strips are merged into a few meshes, so the power wave switches them per pixel.
      const wave: StripWave = { uFront: { value: WAVE_AFT }, uWave: { value: 0 }, uFrom: { value: new THREE.Color() }, uTo: { value: new THREE.Color() } };
      mat.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, wave);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying float vPowerZ;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvPowerZ = (modelMatrix * vec4(transformed, 1.0)).z;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uFront;\nuniform float uWave;\nuniform vec3 uFrom;\nuniform vec3 uTo;\nvarying float vPowerZ;')
          .replace(
            '#include <emissivemap_fragment>',
            '#include <emissivemap_fragment>\nif (uWave > 0.5) totalEmissiveRadiance = mix(uFrom, uTo, smoothstep(uFront - 0.8, uFront + 0.8, vPowerZ));',
          );
      };
      mat.customProgramCacheKey = () => 'ship-power-strip';
      mat.needsUpdate = true;
      this.strips.push({ mat, base, color, wave });
      this.entries.push({
        role: 'strip',
        apply: (k, stage) => {
          wave.uWave.value = 0;
          mat.emissive.copy(stage === 'emergency' ? EMERGENCY_AMBER : color);
          mat.emissiveIntensity = base * k;
        },
      });
    }

    const seen = new Set<object>();
    scene.traverse((obj) => {
      if (ownLight.has(obj)) return;
      const light = obj as THREE.Light;
      if (light.isLight) {
        const base = light.intensity;
        let role: Role = 'room';
        let z: number | undefined;
        if ((light as THREE.PointLight).isPointLight || (light as THREE.SpotLight).isSpotLight) {
          role = isCool(light.color) ? 'screen' : 'practical';
          z = light.getWorldPosition(new THREE.Vector3()).z;
        }
        this.entries.push({ role, z, apply: (k) => (light.intensity = base * k) });
        return;
      }
      const material = (obj as THREE.Mesh).material;
      if (!material) return;
      for (const mat of Array.isArray(material) ? material : [material]) {
        if (seen.has(mat) || ownLight.has(mat) || stripSet.has(mat)) continue;
        seen.add(mat);
        const entry = this.classify(mat);
        if (entry) this.entries.push(entry);
      }
    });
  }

  /** Has something that is not a light or a glowing surface follow the lamps' level with the rest. */
  follow(apply: (level: number) => void): void {
    this.entries.push({ role: 'practical', apply });
  }

  private classify(mat: THREE.Material): Entry | null {
    const std = mat as THREE.MeshStandardMaterial;
    if (std.isMeshStandardMaterial) {
      const base = std.emissiveIntensity;
      const role = glowRole(std);
      return role && { role, apply: (k) => (std.emissiveIntensity = base * k) };
    }
    const basic = mat as THREE.MeshBasicMaterial;
    // Painted light (pools, halos, cones): additive, so dimming its colour dims the light.
    if ((basic.isMeshBasicMaterial || (mat as THREE.SpriteMaterial).isSpriteMaterial) && mat.blending === THREE.AdditiveBlending && !mat.vertexColors) {
      const base = basic.color.clone();
      if (base.r > 0.8 && base.g < 0.45 && base.b < 0.45) return null; // Alarm red is a status indicator, not lighting.
      const role: Role = isCool(base) ? 'screen' : 'practical';
      return { role, apply: (k) => basic.color.copy(_c.copy(base).multiplyScalar(k)) };
    }
    // The batched glow sprites (spriteBatch.ts) carry their opacity as a uniform.
    const shader = mat as THREE.ShaderMaterial;
    const opacity = shader.isShaderMaterial ? (shader.uniforms?.opacity as { value: number } | undefined) : undefined;
    if (opacity && shader.blending === THREE.AdditiveBlending) {
      const base = opacity.value;
      return { role: 'practical', apply: (k) => (opacity.value = base * k) };
    }
    return null;
  }

  apply(stage: PowerStage): void {
    this.stage = stage;
    const levels = LEVELS[stage];
    this.lamps = lampsAt(stage);
    this.blackout = stage === 'emergency' ? 1 : 0;
    for (const e of this.entries) e.apply(levels[e.role], stage);
  }

  /**
   * Every light part of the way from stage `from` to `to` at once, `k` from 0 to 1: the stutter of
   * the lights before they come back (ship/wake). The stage itself does not change.
   */
  setMix(from: PowerStage, to: PowerStage, k: number): void {
    const a = LEVELS[from];
    const b = LEVELS[to];
    this.lamps = THREE.MathUtils.lerp(lampsAt(from), lampsAt(to), k);
    this.blackout = THREE.MathUtils.lerp(from === 'emergency' ? 1 : 0, to === 'emergency' ? 1 : 0, k);
    for (const e of this.entries) e.apply(THREE.MathUtils.lerp(a[e.role], b[e.role], k), from);
  }

  /**
   * Power wave from stage `from` to `to` with its front at world z `front`. It runs stern to helm
   * unless `toward` is 'aft', when it runs from the helm to the aft wall and its doors. Point lights
   * switch as the front passes them, deck strips switch per pixel, and everything else follows the
   * wave's overall progress.
   */
  setWave(front: number, from: PowerStage, to: PowerStage, toward: 'fore' | 'aft' = 'fore'): void {
    const a = LEVELS[from];
    const b = LEVELS[to];
    const aft = toward === 'aft';
    const progress = THREE.MathUtils.clamp((aft ? front - WAVE_FORE : WAVE_AFT - front) / (WAVE_AFT - WAVE_FORE), 0, 1);
    for (const e of this.entries) {
      if (e.role === 'strip') continue;
      // Behind the front is lit: aft of it for a wave running forward, forward of it for one running aft.
      const behind = e.z === undefined ? progress : THREE.MathUtils.smoothstep(e.z, front - 1, front + 1);
      const k = e.z === undefined || !aft ? behind : 1 - behind;
      e.apply(THREE.MathUtils.lerp(a[e.role], b[e.role], k), k < 0.5 ? from : to);
    }
    for (const s of this.strips) {
      s.wave.uWave.value = 1;
      s.wave.uFront.value = front;
      // The strips' shader shows uTo aft of the front; a wave running aft swaps the two.
      const lit = aft ? s.wave.uFrom : s.wave.uTo;
      const unlit = aft ? s.wave.uTo : s.wave.uFrom;
      unlit.value.copy(from === 'emergency' ? EMERGENCY_AMBER : s.color).multiplyScalar(s.base * a.strip);
      lit.value.copy(to === 'emergency' ? EMERGENCY_AMBER : s.color).multiplyScalar(s.base * b.strip);
    }
    this.stage = progress >= 1 ? to : from;
  }
}
