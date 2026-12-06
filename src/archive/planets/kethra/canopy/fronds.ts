import * as THREE from 'three';

/**
 * A clump of the lantern-trees' broad leaves, for the canopy (CanopyScene): leaves radiating from a
 * centre and drooping, each a creased low-poly blade of four facets, with a few smaller ones standing
 * up in the middle and a few long ones hanging under it for volume. Vertex colour runs from a deep
 * green at the stem and the edges to a full one along the midrib and a sea-green at the tip, so each
 * leaf reads as a leaf under any light, and the canopy's glow lights the veins and tips (the colour's
 * green channel) rather than the whole blade. About 1.4 m across before its instance's scale.
 */
export function frondClump(seed: number): THREE.BufferGeometry {
  let a = seed >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const position: number[] = [];
  const color: number[] = [];
  const stem = new THREE.Color();
  const vein = new THREE.Color();
  const edge = new THREE.Color();
  const tip = new THREE.Color();
  const leaf = (angle: number, length: number, width: number, droop: number, lift: number) => {
    const ux = Math.cos(angle);
    const uz = Math.sin(angle);
    // Base, midrib crease, the blade's widest points either side, and the tip.
    const B = [0, lift, 0];
    const M = [ux * length * 0.5, lift + 0.07 - droop * 0.3, uz * length * 0.5];
    const L = [ux * length * 0.42 - uz * width, lift - droop * 0.38, uz * length * 0.42 + ux * width];
    const R = [ux * length * 0.42 + uz * width, lift - droop * 0.38, uz * length * 0.42 - ux * width];
    const T = [ux * length, lift - droop, uz * length];
    // Relative to the material's leaf green: the midrib full, the stem and edges a third of it and
    // bluer, the tip toward the grove's sea-green, each leaf a little different.
    const k = rand();
    stem.setRGB(0.3 + 0.08 * k, 0.5 + 0.1 * k, 0.42);
    vein.setRGB(0.62 + 0.2 * k, 1, 0.66 + 0.14 * k);
    edge.setRGB(0.13 + 0.06 * k, 0.3 + 0.08 * k, 0.27 + 0.06 * k);
    tip.setRGB(0.42, 0.95, 0.86 + 0.14 * k);
    const v = (p: number[], c: THREE.Color) => {
      position.push(p[0], p[1], p[2]);
      color.push(c.r, c.g, c.b);
    };
    // Wound so the upper faces point up (the canopy is seen from above).
    v(B, stem); v(L, edge); v(M, vein);
    v(M, vein); v(L, edge); v(T, tip);
    v(B, stem); v(M, vein); v(R, edge);
    v(M, vein); v(T, tip); v(R, edge);
  };
  const ring = 7 + Math.floor(rand() * 3);
  for (let i = 0; i < ring; i++) {
    const angle = (i / ring) * Math.PI * 2 + (rand() - 0.5) * 0.5;
    leaf(angle, 1.15 + rand() * 0.4, 0.3 + rand() * 0.14, 0.3 + rand() * 0.3, 0);
  }
  for (let i = 0; i < 3; i++) leaf(rand() * Math.PI * 2, 0.6 + rand() * 0.25, 0.2, -0.25, 0.08);
  for (let i = 0; i < 4; i++) leaf((i / 4) * Math.PI * 2 + rand() * 1.2, 1.5 + rand() * 0.6, 0.3 + rand() * 0.1, 1.0 + rand() * 0.6, -0.14);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.computeVertexNormals();
  return g;
}
