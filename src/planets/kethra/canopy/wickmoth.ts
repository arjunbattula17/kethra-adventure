import * as THREE from 'three';
import { damp } from '../../../motion';

function canvasTexture(size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Stained glass for the Wickmoth's wings: cells of the Rite's colours between dark "leading",
 * brightest near the body, so the light reads as coming *through* the wing.
 */
function stainedGlassTexture(seed: number): THREE.CanvasTexture {
  return canvasTexture(256, (ctx, s) => {
    let r = seed * 48271;
    const rand = () => ((r = (r * 48271) % 2147483647) / 2147483647);
    const points: [number, number][] = [];
    for (let i = 0; i < 26; i++) points.push([rand() * s, rand() * s]);
    const colors = ['#5fb4ff', '#ffb45a', '#7be0a0', '#8fd6ff', '#b7f0c8'];
    const img = ctx.createImageData(s, s);
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        let d1 = Infinity;
        let d2 = Infinity;
        let nearest = 0;
        for (let i = 0; i < points.length; i++) {
          const dx = points[i][0] - x;
          const dy = points[i][1] - y;
          const d = dx * dx + dy * dy;
          if (d < d1) {
            d2 = d1;
            d1 = d;
            nearest = i;
          } else if (d < d2) d2 = d;
        }
        const edge = Math.sqrt(d2) - Math.sqrt(d1);
        const o = (y * s + x) * 4;
        if (edge < 2.2) {
          img.data[o] = 22;
          img.data[o + 1] = 20;
          img.data[o + 2] = 18;
        } else {
          const c = colors[nearest % colors.length];
          // Brighter toward the wing root (left edge of the texture, where the body is).
          const glow = 0.55 + 0.45 * (1 - x / s);
          img.data[o] = parseInt(c.slice(1, 3), 16) * glow;
          img.data[o + 1] = parseInt(c.slice(3, 5), 16) * glow;
          img.data[o + 2] = parseInt(c.slice(5, 7), 16) * glow;
        }
        img.data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  });
}

/** A moth wing outline in the XY plane, root at the origin, reaching along +X. */
function wingShape(length: number, width: number, hind: boolean): THREE.ShapeGeometry {
  const sh = new THREE.Shape();
  sh.moveTo(0, 0);
  if (hind) {
    sh.bezierCurveTo(length * 0.3, -width * 0.2, length * 0.9, -width * 0.9, length * 0.55, -width);
    sh.bezierCurveTo(length * 0.3, -width * 1.05, length * 0.05, -width * 0.5, 0, 0);
  } else {
    sh.bezierCurveTo(length * 0.35, width * 0.55, length * 0.85, width * 0.75, length, width * 0.35);
    sh.bezierCurveTo(length * 1.02, width * 0.05, length * 0.6, -width * 0.25, 0, 0);
  }
  const geo = new THREE.ShapeGeometry(sh, 10);
  // UVs from position: u runs root to tip, v across.
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / length, (pos.getY(i) + width) / (2 * width));
  }
  return geo;
}

export interface Wickmoth {
  /** Carries position and heading (the head faces local +z); its owner moves it. */
  root: THREE.Group;
  /** Pitches with the gaze. */
  body: THREE.Group;
  light: THREE.PointLight;
  /**
   * Wing controls set by the owner: `beat` in flaps per second (0 holds them still), `spread` from
   * folded (0) to open (1), `glow` the wing emissive strength (0 to 1).
   */
  wings: { beat: number; spread: number; glow: number };
  update(dt: number, elapsed: number): void;
}

/**
 * The Wickmoth model (2.6 m wingspan). It has no behaviour of its own: CanopyScene moves it.
 */
export function buildWickmoth(): Wickmoth {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const chitin = new THREE.MeshStandardMaterial({ color: 0x1d2a2c, roughness: 0.45, metalness: 0.15, flatShading: true });
  const fur = new THREE.MeshStandardMaterial({ color: 0x9fb8a8, roughness: 1, flatShading: true });

  const thorax = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), fur);
  thorax.scale.set(0.9, 0.85, 1.25);
  body.add(thorax);
  const abdomen = new THREE.Mesh(
    new THREE.LatheGeometry([0.02, 0.14, 0.17, 0.15, 0.1, 0.02].map((r, i) => new THREE.Vector2(r, -i * 0.13)), 7),
    chitin,
  );
  abdomen.rotation.x = Math.PI / 2 + 0.25;
  abdomen.position.z = -0.12;
  body.add(abdomen);
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 1), fur);
  head.position.set(0, 0.03, 0.27);
  body.add(head);
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0c1418, roughness: 0.1, metalness: 0.4, emissive: 0x3fd9a8, emissiveIntensity: 0.25 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 1), eyeMat);
    eye.position.set(side * 0.09, 0.05, 0.33);
    body.add(eye);
    // Feathered antennae: a curved spine with a fan.
    const antenna = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.42, 4), fur);
    antenna.position.set(side * 0.06, 0.24, 0.36);
    antenna.rotation.set(0.6, 0, side * -0.45);
    antenna.scale.z = 0.25;
    body.add(antenna);
  }

  const wingTex = stainedGlassTexture(11);
  const wingMat = new THREE.MeshStandardMaterial({
    map: wingTex,
    emissiveMap: wingTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.9,
    roughness: 0.3,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    // Transparent double-sided materials draw in two passes (back, then front), and three.js marks
    // the material for update on each pass; a single pass avoids the extra program checks.
    forceSinglePass: true,
    depthWrite: false,
  });
  const hinges: { pivot: THREE.Group; side: number; hind: boolean }[] = [];
  for (const side of [-1, 1]) {
    for (const hind of [false, true]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.12, 0.05, hind ? -0.08 : 0.08);
      const wing = new THREE.Mesh(wingShape(hind ? 0.95 : 1.25, hind ? 0.5 : 0.6, hind), wingMat);
      // Lay the wing flat, reaching out to its own side, swept back a little.
      wing.rotation.x = -Math.PI / 2;
      if (side < 0) wing.scale.x = -1;
      wing.rotation.z = side * (hind ? -0.35 : 0.15);
      pivot.add(wing);
      body.add(pivot);
      hinges.push({ pivot, side, hind });
    }
  }

  const light = new THREE.PointLight(0x7fe0d0, 1.1, 7, 2);
  light.position.y = 0.3;
  root.add(light);
  // Scale to about a 2.6 m wingspan.
  body.scale.setScalar(1.45);

  const wings = { beat: 0.67, spread: 1, glow: 1 };
  let phase = 0;
  let spread = wings.spread;
  let glow = wings.glow;
  return {
    root,
    body,
    light,
    wings,
    update(dt, elapsed) {
      phase += dt * wings.beat * Math.PI * 2;
      spread = damp(spread, wings.spread, 6, dt);
      glow = damp(glow, wings.glow, 3, dt);
      // spread 1 flaps through an arc; spread 0 folds the wings up over the back.
      const flap = Math.sin(phase);
      for (const h of hinges) {
        const open = h.side * (0.2 + 0.55 * (flap * 0.5 + 0.5)) * (h.hind ? 0.85 : 1);
        h.pivot.rotation.z = THREE.MathUtils.lerp(h.side * 1.2, open, spread);
      }
      wingMat.emissiveIntensity = THREE.MathUtils.lerp(0.25, 0.75 + Math.sin(elapsed * 1.7) * 0.2, glow);
      light.intensity = THREE.MathUtils.lerp(0.25, 1.1, glow);
    },
  };
}
