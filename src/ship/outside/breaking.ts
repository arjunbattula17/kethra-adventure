import * as THREE from 'three';
import { mulberry32 } from '../../core/rng';
import { makeNoise, rockGeometry } from '../../galaxy/title/asteroids';

/**
 * One asteroid that can come apart. It is a single rock (galaxy/title/asteroids.ts, rockGeometry) whose faces are shared out among so many
 * pieces, each closed behind with rough broken faces of its own, all in one mesh: put together as they were cut there is nothing to
 * see but the rock, and each can then be sent its own way (infall.ts does it). Placed on the card, from two uniforms a piece; and from two for
 * all of it for as long as it is whole (uOpen 0), so that every edge meets the one it was cut from to the last bit, and no crack shows yet.
 * The broken faces, which are past `skin` and have a quarter on their piece's number, are dark until the cracks are wide enough to let light in.
 */
export const breakingVertex = (pieces: number, drawn: string): string => /* glsl */ `
  attribute float aPiece;
  attribute float aCavity;
  uniform vec3 uPieceAt[${pieces}];
  uniform vec4 uPieceTurn[${pieces}];
  uniform vec3 uMiddle[${pieces}];
  uniform float uSize;
  uniform vec3 uWholeAt;
  uniform vec4 uWholeTurn;
  uniform float uOpen;
  varying vec3 vPosW;
  varying vec3 vLocal;
  varying vec3 vLocalN;
  varying vec4 vSpin;
  varying float vSeed;
  varying float vCavity;
  vec3 spin(vec3 v, vec3 k, float a) {
    float c = cos(a);
    float s = sin(a);
    return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c);
  }
  ${drawn}
  void main() {
    int i = int(aPiece + 0.5);
    vec4 turn = uPieceTurn[i];
    vec3 at = uPieceAt[i];
    vec3 world = at + drawn(spin((position - uMiddle[i]) * uSize, turn.xyz, turn.w), at);
    if (uOpen < 1.0) world = mix(uWholeAt + drawn(spin(position * uSize, uWholeTurn.xyz, uWholeTurn.w), uWholeAt), world, uOpen);
    vPosW = world;
    vLocal = position;
    vLocalN = normal;
    vSpin = turn;
    vSeed = 0.4;
    vCavity = aCavity + (1.0 - uOpen) * step(0.1, fract(aPiece));
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

export interface BrokenRock {
  geometry: THREE.BufferGeometry;
  /** The middle of each piece, in the rock's own space (its mean radius is 1 or so). */
  middles: THREE.Vector3[];
  /** How many of its corners are the rock as it was: the rest are the faces it breaks at, and are not wanted before. */
  skin: number;
}

/** Cuts a rock into `pieces`. `detail` is the icosphere's: 20 (detail + 1)^2 faces before the cutting adds the broken ones. */
export function breakRock(detail: number, seed: number, pieces: number, stretch: THREE.Vector3): BrokenRock {
  const rand = mulberry32(seed);
  const rock = rockGeometry(detail, seed, 'chunky', { stretch });
  const pos = rock.getAttribute('position') as THREE.BufferAttribute;
  const nor = rock.getAttribute('normal') as THREE.BufferAttribute;
  const cav = rock.getAttribute('aCavity') as THREE.BufferAttribute;
  const index = rock.index!;
  const faces = index.count / 3;
  const p = Array.from({ length: pos.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i));

  // Whose each face is: the nearest of so many points strewn over it, each with a pull of its own, so that no two are the same size.
  const seeds = Array.from({ length: pieces }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / pieces;
    const a = i * 2.39996 + (rand() - 0.5) * 1.1;
    const flat = Math.sqrt(1 - y * y);
    return { at: new THREE.Vector3(Math.cos(a) * flat, y + (rand() - 0.5) * 0.3, Math.sin(a) * flat).normalize(), pull: rand() * 0.22 };
  });
  const c = new THREE.Vector3();
  const owner = new Uint16Array(faces);
  for (let f = 0; f < faces; f++) {
    c.set(0, 0, 0);
    for (let k = 0; k < 3; k++) c.add(p[index.getX(f * 3 + k)]);
    c.normalize();
    // A break does not run straight.
    const rough = 0.1 * Math.sin(c.x * 11 + c.y * 7) + 0.07 * Math.sin(c.z * 17 - c.x * 9 + 2);
    let best = Infinity;
    seeds.forEach(({ at, pull }, i) => {
      const d = at.distanceTo(c) - pull + rough * Math.sin(i * 12.9);
      if (d < best) {
        best = d;
        owner[f] = i;
      }
    });
  }

  const used = [...new Set(owner)];
  const number = new Map(used.map((id, i) => [id, i]));
  const sums = used.map(() => ({ sum: new THREE.Vector3(), n: 0 }));
  const edges = new Map<number, number>();
  const key = (a: number, b: number) => a * pos.count + b;
  for (let f = 0; f < faces; f++) {
    const who = number.get(owner[f])!;
    for (let k = 0; k < 3; k++) {
      const a = index.getX(f * 3 + k);
      edges.set(key(a, index.getX(f * 3 + ((k + 1) % 3))), who);
      sums[who].sum.add(p[a]);
      sums[who].n++;
    }
  }
  const outer = sums.map(({ sum, n }) => sum.divideScalar(n));

  const P: number[] = [];
  const N: number[] = [];
  const C: number[] = [];
  const W: number[] = [];
  const put = (who: number, v: THREE.Vector3, n: THREE.Vector3, hollow: number) => {
    P.push(v.x, v.y, v.z);
    N.push(n.x, n.y, n.z);
    C.push(hollow);
    W.push(who);
  };
  // The faces it was made with, and, wherever the next face along is another piece's, the edge they broke at.
  const n = new THREE.Vector3();
  const breaks: { who: number; a: number; b: number }[] = [];
  for (let f = 0; f < faces; f++) {
    const who = number.get(owner[f])!;
    const v = [0, 1, 2].map((k) => index.getX(f * 3 + k));
    for (const i of v) put(who, p[i], n.fromBufferAttribute(nor, i), cav.getX(i));
    v.forEach((a, k) => {
      const b = v[(k + 1) % 3];
      if (edges.get(key(b, a)) !== who) breaks.push({ who, a, b });
    });
  }
  const skin = W.length;
  // From each such edge a rough wall goes in to a ledge, and from there to the middle: closed, whichever way it turns.
  const lump = makeNoise(seed + 5);
  const inner = outer.map((o) => o.clone().multiplyScalar(0.36));
  const rims = new Map<string, { edge: THREE.Vector3; ledge: THREE.Vector3; out: THREE.Vector3; down: THREE.Vector3 }>();
  const rim = (who: number, v: number) => {
    const id = `${who} ${v}`;
    let r = rims.get(id);
    if (!r) {
      const at = p[v];
      const wild = (k: number) => lump(at.x * 2.6 + k * 7 + who, at.y * 2.6 + k * 3, at.z * 2.6 + 9, 2) - 0.5;
      const ledge = at.clone().lerp(inner[who], 0.62 + 0.5 * wild(0)).add(new THREE.Vector3(wild(1), wild(2), wild(3)).multiplyScalar(0.34));
      rims.set(id, (r = { edge: at, ledge, out: new THREE.Vector3(), down: new THREE.Vector3() }));
    }
    return r;
  };
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const facing = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => e1.subVectors(b, a).cross(e2.subVectors(c, a)).clone();
  const walls = breaks.map(({ who, a, b }) => {
    const [ra, rb] = [rim(who, a), rim(who, b)];
    const side = facing(rb.edge, ra.edge, ra.ledge);
    const floor = facing(rb.ledge, ra.ledge, inner[who]);
    for (const r of [ra, rb]) {
      r.out.add(side);
      r.down.add(floor);
    }
    return { who, ra, rb };
  });
  for (const r of rims.values()) {
    r.out.normalize();
    r.down.normalize();
  }
  for (const { who, ra, rb } of walls) {
    for (const [v, m] of [[rb.edge, rb.out], [ra.edge, ra.out], [ra.ledge, ra.out], [rb.edge, rb.out], [ra.ledge, ra.out], [rb.ledge, rb.out]] as const) put(who + 0.25, v, m, 0.34);
    put(who + 0.25, rb.ledge, rb.down, 0.5);
    put(who + 0.25, ra.ledge, ra.down, 0.5);
    put(who + 0.25, inner[who], n.copy(outer[who]).negate().normalize(), 0.6);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geometry.setAttribute('aCavity', new THREE.Float32BufferAttribute(C, 1));
  geometry.setAttribute('aPiece', new THREE.Float32BufferAttribute(W, 1));
  rock.dispose();
  return { geometry, middles: outer.map((o) => o.clone().multiplyScalar(0.72)), skin };
}
