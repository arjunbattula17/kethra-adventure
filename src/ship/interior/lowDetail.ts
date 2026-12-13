import * as THREE from 'three';

/**
 * Performance tier only (DECISIONS D-52). A merged mesh of the Watch Room is mostly small separate
 * parts: bolt heads, rivets, knobs, lamp lenses, each a few dozen triangles and smaller than a coin.
 * boxSmallParts swaps every such part for a box of the part's own size, place, turn and surface (one
 * flat sheet for a flat part), 12 triangles for dozens. Nothing is taken out of the room: each part
 * is still there, drawn more simply, at a size where that tier's half-resolution picture shows a
 * few pixels of it.
 *
 * A part is a set of triangles joined by shared corners and by nothing else. Returns null when the
 * mesh has no part worth swapping.
 */
export function boxSmallParts(geo: THREE.BufferGeometry, size: number): THREE.BufferGeometry | null {
  const pos = geo.getAttribute('position');
  const names = Object.keys(geo.attributes);
  if (!pos || names.some((n) => (geo.attributes[n] as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute)) return null;
  if (Object.keys(geo.morphAttributes).length || geo.groups.length > 1) return null;
  const index = geo.getIndex();
  const triCount = Math.floor((index ? index.count : pos.count) / 3);
  const corner = (i: number): number => (index ? index.getX(i) : i);

  // Corners at the same place count as one: a merged mesh repeats a corner for every face that
  // meets there. `join` then doubles as the parts' union-find.
  const join = new Int32Array(pos.count);
  const placed = new Map<number, number>();
  for (let v = 0; v < pos.count; v++) {
    const x = pos.getX(v);
    const y = pos.getY(v);
    const z = pos.getZ(v);
    let key = ((Math.round(x * 1e4) * 73856093) ^ (Math.round(y * 1e4) * 19349663) ^ (Math.round(z * 1e4) * 83492791)) | 0;
    for (;;) {
      const first = placed.get(key);
      if (first === undefined) {
        placed.set(key, v);
        join[v] = v;
        break;
      }
      if (Math.abs(pos.getX(first) - x) < 1e-4 && Math.abs(pos.getY(first) - y) < 1e-4 && Math.abs(pos.getZ(first) - z) < 1e-4) {
        join[v] = first;
        break;
      }
      key = (key + 1) | 0;
    }
  }
  const root = (v: number): number => {
    let r = v;
    while (join[r] !== r) r = join[r];
    while (join[v] !== r) {
      const next = join[v];
      join[v] = r;
      v = next;
    }
    return r;
  };
  for (let t = 0; t < triCount; t++) {
    const a = root(corner(t * 3));
    const b = root(corner(t * 3 + 1));
    const c = root(corner(t * 3 + 2));
    join[b] = a;
    join[c] = a;
  }
  const parts = new Map<number, number[]>();
  for (let t = 0; t < triCount; t++) {
    const r = root(corner(t * 3));
    const list = parts.get(r);
    if (list) list.push(t);
    else parts.set(r, [t]);
  }

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const bc = new THREE.Vector3();
  const u = new THREE.Vector3();
  const w = new THREE.Vector3();
  const n = new THREE.Vector3();
  const p = new THREE.Vector3();
  const kept: number[] = [];
  /** Per stand-in: centre, the three half-sizes along u, w and n, the three axes, and the corner its surface is read from. */
  const boxes: { centre: THREE.Vector3; half: [number, number, number]; axes: [THREE.Vector3, THREE.Vector3, THREE.Vector3]; from: number; flat: boolean }[] = [];
  for (const tris of parts.values()) {
    if (tris.length <= 2) {
      kept.push(...tris);
      continue;
    }
    // The part's own turn, from its largest triangle: that triangle's plane, and its second-longest
    // edge (the longest is a diagonal wherever two triangles make a rectangle).
    let largest = 0;
    let from = 0;
    for (const t of tris) {
      a.fromBufferAttribute(pos, corner(t * 3));
      b.fromBufferAttribute(pos, corner(t * 3 + 1));
      c.fromBufferAttribute(pos, corner(t * 3 + 2));
      const area = ab.subVectors(b, a).cross(ac.subVectors(c, a)).lengthSq();
      if (area <= largest) continue;
      largest = area;
      from = t;
      n.copy(ab).normalize();
      ab.subVectors(b, a);
      bc.subVectors(c, b);
      const edges = [ab.clone(), ac.clone(), bc.clone()].sort((e, f) => f.lengthSq() - e.lengthSq());
      u.copy(edges[1]).normalize();
    }
    if (largest === 0) {
      kept.push(...tris);
      continue;
    }
    w.crossVectors(n, u).normalize();
    u.crossVectors(w, n);
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (const t of tris) {
      for (let k = 0; k < 3; k++) {
        p.fromBufferAttribute(pos, corner(t * 3 + k));
        const along = [p.dot(u), p.dot(w), p.dot(n)];
        for (let i = 0; i < 3; i++) {
          lo[i] = Math.min(lo[i], along[i]);
          hi[i] = Math.max(hi[i], along[i]);
        }
      }
    }
    const half: [number, number, number] = [(hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2];
    const flat = half[2] < 0.0005;
    if (Math.max(...half) * 2 > size || tris.length <= (flat ? 2 : 12)) {
      kept.push(...tris);
      continue;
    }
    const centre = new THREE.Vector3()
      .addScaledVector(u, (lo[0] + hi[0]) / 2)
      .addScaledVector(w, (lo[1] + hi[1]) / 2)
      .addScaledVector(n, (lo[2] + hi[2]) / 2);
    boxes.push({ centre, half, axes: [u.clone(), w.clone(), n.clone()], from: corner(from * 3), flat });
  }
  if (!boxes.length) return null;

  const corners = kept.length * 3 + boxes.reduce((sum, box) => sum + (box.flat ? 6 : 36), 0);
  const out = new THREE.BufferGeometry();
  const arrays = names.map((name) => {
    const attr = geo.attributes[name] as THREE.BufferAttribute;
    const Typed = attr.array.constructor as new (length: number) => THREE.TypedArray;
    const next = new THREE.BufferAttribute(new Typed(corners * attr.itemSize), attr.itemSize, attr.normalized);
    out.setAttribute(name, next);
    return { name, attr, next };
  });
  let at = 0;
  const copy = (v: number): void => {
    for (const { attr, next } of arrays) for (let k = 0; k < attr.itemSize; k++) next.setComponent(at, k, attr.getComponent(v, k));
    at++;
  };
  for (const t of kept) for (let k = 0; k < 3; k++) copy(corner(t * 3 + k));
  const outPos = out.getAttribute('position') as THREE.BufferAttribute;
  const outNormal = out.getAttribute('normal') as THREE.BufferAttribute | undefined;
  /** One face: a rectangle about `mid`, spanned by `right` and `up`, facing right x up. */
  const face = (box: (typeof boxes)[number], mid: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3): void => {
    n.crossVectors(right, up).normalize();
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      copy(box.from);
      p.copy(mid).addScaledVector(right, i).addScaledVector(up, j);
      outPos.setXYZ(at - 1, p.x, p.y, p.z);
      outNormal?.setXYZ(at - 1, n.x, n.y, n.z);
    }
  };
  for (const box of boxes) {
    const [bu, bw, bn] = box.axes.map((axis, i) => axis.clone().multiplyScalar(box.half[i]));
    if (box.flat) {
      face(box, box.centre, bu, bw);
      continue;
    }
    face(box, a.copy(box.centre).add(bn), bu, bw);
    face(box, a.copy(box.centre).sub(bn), bw, bu);
    face(box, a.copy(box.centre).add(bu), bw, bn);
    face(box, a.copy(box.centre).sub(bu), bn, bw);
    face(box, a.copy(box.centre).add(bw), bn, bu);
    face(box, a.copy(box.centre).sub(bw), bu, bn);
  }
  out.boundingBox = geo.boundingBox?.clone() ?? null;
  out.boundingSphere = geo.boundingSphere?.clone() ?? null;
  return out;
}
