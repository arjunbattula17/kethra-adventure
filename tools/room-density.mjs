// How full each of the ship's rooms is (DECISIONS D-55): its floor area, how many separate things stand
// or hang in it, how many that is to 10 square metres, and the largest empty rectangle left on its
// floor once two metres of walking lane is kept clear from every doorway to every other and to what
// the room is for. A room under 1.5 things to 10 m², or with more than 30 m² empty in one piece outside
// its lanes, is thin; one over 4 is dense.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/room-density.mjs [--json out.json]     (CDP=... to use a browser already running: tools/lib/browser.mjs)
//
// Things are counted as the ship is built (?density: zoneKit.ts, countThings): everything a room is given
// after its shell, pieces that touch counted as one, nothing under 0.3 m across; and in a room furnished
// with ship/interior/furniture.ts, the pieces as they were set down where that is more (a desk and the
// board over it touch). The Watch Room is built another way, so its count is of its colliders. Walls,
// frames, paint and lettering are not things. The hallways are lanes from end to end, so only their count is given.
import { writeFileSync } from 'node:fs';
import { LANDMARKS, PORTALS, SEATS, STATUS_COLUMN, CONSOLE, RELINK_TERMINAL, WAKE_SPOT, ZONES, ZONE_IDS } from '../src/ship/interior/shipLayout.ts';
import { board, openBrowser, settled } from './lib/browser.mjs';

const MIN = 1.5;
const MAX = 4;
const EMPTY = 30;
const LANE = 2;
const CELL = 0.25;

const browser = await openBrowser();
const { page } = await board(browser.context, { beat: 'pilot', query: '&density' });
await settled(page);
const found = await page.evaluate(({ zones }) => {
  const S = window.__DEBUG__.engine.getCurrentScene();
  const out = {};
  const boxes = S.player.colliders.map((c) => c.box).filter((b) => b.min.x <= b.max.x);
  for (const [id, r] of Object.entries(zones)) {
    const Z = S.ship.zones[id];
    const inside = (b) => Math.min(b.x1, r.x1) - Math.max(b.x0, r.x0) > 0.02 && Math.min(b.z1, r.z1) - Math.max(b.z0, r.z0) > 0.02;
    const solid = boxes.map((b) => ({ x0: b.min.x, x1: b.max.x, y0: b.min.y, y1: b.max.y, z0: b.min.z, z1: b.max.z })).filter(inside).filter((b) => b.y0 < 1.9);
    // A wall: it lies along the room's own edge and is no deeper than one.
    const wall = (b) => {
      const w = b.x1 - b.x0;
      const d = b.z1 - b.z0;
      const edge = Math.min(Math.abs(b.x0 - r.x0), Math.abs(b.x1 - r.x1), Math.abs(b.x1 - r.x0), Math.abs(b.x0 - r.x1)) < 0.32 && w < 0.36;
      const edgeZ = Math.min(Math.abs(b.z0 - r.z0), Math.abs(b.z1 - r.z1), Math.abs(b.z1 - r.z0), Math.abs(b.z0 - r.z1)) < 0.32 && d < 0.36;
      return (edge || edgeZ) && b.y1 > 2;
    };
    out[id] = { props: Z?.props ?? [], solid: solid.filter((b) => !wall(b)), things: S.ship.things?.[id] ?? 0 };
  }
  return out;
}, { zones: Object.fromEntries(ZONE_IDS.map((id) => [id, ZONES[id]])) });
await page.close();
await browser.close();

/** Boxes that touch, in plan and height, as one. */
function clusters(boxes, gap = 0.06) {
  const parent = boxes.map((_, i) => i);
  const root = (i) => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  for (let i = 0; i < boxes.length; i++) {
    for (let k = i + 1; k < boxes.length; k++) {
      const [a, b] = [boxes[i], boxes[k]];
      if (a.x0 - gap < b.x1 && b.x0 - gap < a.x1 && a.z0 - gap < b.z1 && b.z0 - gap < a.z1 && a.y0 - gap < b.y1 && b.y0 - gap < a.y1) parent[root(i)] = root(k);
    }
  }
  return new Set(boxes.map((_, i) => root(i))).size;
}

/** What each room's lanes lead to, besides its doorways. */
const FOCUS = {
  watch: [[CONSOLE.x, CONSOLE.approachZ], [WAKE_SPOT.x, WAKE_SPOT.z], [4.2, 2.93]],
  electrical: [[RELINK_TERMINAL.approachX, RELINK_TERMINAL.z]],
  turret: [[SEATS.turret.stand.x, SEATS.turret.stand.z]],
  bridge: [[SEATS.helm.stand.x, SEATS.helm.stand.z]],
  commons: [[STATUS_COLUMN.x - 3, STATUS_COLUMN.z]],
};
const rows = [];
for (const id of ZONE_IDS) {
  const r = ZONES[id];
  const { props, solid, things } = found[id];
  const area = (r.x1 - r.x0) * (r.z1 - r.z0);
  // The rooms built since are furnished piece by piece, and say so; in the rest it is what can be told apart.
  const count = (LANDMARKS[id] || id.endsWith('Engine') ? props.length : Math.max(things, props.length)) || clusters(solid);
  // The floor as squares: taken by something standing on it, kept for walking, or empty.
  const nx = Math.round((r.x1 - r.x0) / CELL);
  const nz = Math.round((r.z1 - r.z0) / CELL);
  const taken = Array.from({ length: nz }, () => new Uint8Array(nx));
  const fill = (x0, x1, z0, z1, v) => {
    for (let k = Math.max(0, Math.floor((z0 - r.z0) / CELL)); k < Math.min(nz, Math.ceil((z1 - r.z0) / CELL)); k++) for (let i = Math.max(0, Math.floor((x0 - r.x0) / CELL)); i < Math.min(nx, Math.ceil((x1 - r.x0) / CELL)); i++) taken[k][i] = v;
  };
  for (const b of [...solid, ...props.filter((p) => p.y0 < 0.3)]) fill(b.x0, b.x1, b.z0, b.z1, 1);
  // The lanes: from the middle of the room's first doorway to each of the others and to what it is for.
  const doors = PORTALS.filter((p) => p.low === id || p.high === id).map((p) => (p.axis === 'z' ? [p.centre, p.low === id ? r.z1 : r.z0] : [p.low === id ? r.x1 : r.x0, p.centre]));
  const marks = (LANDMARKS[id] ?? []).map((m) => [m.x, m.z]);
  // An engine room's lane is the walk round its drive (zones/engine/plant.ts, RAIL).
  if (id.endsWith('Engine')) {
    const X = (u) => (id === 'portEngine' ? r.x1 - u : r.x0 + u);
    for (const [u0, s0, u1, s1] of [[1.2, 0.2, 5.4, 11.8], [5.4, 0.2, 11.4, 2.2], [12.2, 0.2, 14.4, 11.8]]) fill(Math.min(X(u0), X(u1)), Math.max(X(u0), X(u1)), r.z0 + s0, r.z0 + s1, 1);
  }
  const goals = [...doors.slice(1), ...(FOCUS[id] ?? []), ...(marks.length ? [[marks.reduce((n, m) => n + m[0], 0) / marks.length, marks.reduce((n, m) => n + m[1], 0) / marks.length]] : [])];
  const from = doors[0] ?? [(r.x0 + r.x1) / 2, r.z1];
  for (const [x, z] of goals) {
    const n = Math.ceil(Math.hypot(x - from[0], z - from[1]) / 0.2);
    for (let i = 0; i <= n; i++) {
      const cx = from[0] + ((x - from[0]) * i) / n;
      const cz = from[1] + ((z - from[1]) * i) / n;
      fill(cx - LANE / 2, cx + LANE / 2, cz - LANE / 2, cz + LANE / 2, 1);
    }
  }
  // The largest empty rectangle: the standard walk up a histogram of free squares, row by row.
  let best = { area: 0 };
  const high = new Int32Array(nx + 1);
  for (let k = 0; k < nz; k++) {
    for (let i = 0; i < nx; i++) high[i] = taken[k][i] ? 0 : high[i] + 1;
    const stack = [];
    for (let i = 0; i <= nx; i++) {
      while (stack.length && high[stack[stack.length - 1]] >= high[i]) {
        const h = high[stack.pop()];
        const left = stack.length ? stack[stack.length - 1] + 1 : 0;
        const a = h * (i - left) * CELL * CELL;
        if (a > best.area) best = { area: a, x0: r.x0 + left * CELL, x1: r.x0 + i * CELL, z0: r.z0 + (k - h + 1) * CELL, z1: r.z0 + (k + 1) * CELL };
      }
      stack.push(i);
    }
  }
  const per = (count / area) * 10;
  const hall = r.kind === 'hall';
  const verdict = hall ? 'lane' : per < MIN || best.area > EMPTY ? 'THIN' : per > MAX ? 'DENSE' : 'ok';
  rows.push({ id, kind: r.kind, area, count, per, empty: hall ? null : best.area, at: hall || !best.area ? null : [best.x0, best.z0, best.x1, best.z1], verdict });
}
console.log('room            floor m²  things  per 10 m²  largest empty m²   where (x0,z0 to x1,z1)');
for (const row of rows) console.log(`${row.id.padEnd(15)} ${row.area.toFixed(0).padStart(7)} ${String(row.count).padStart(7)} ${row.per.toFixed(2).padStart(10)} ${row.empty === null ? '        -' : row.empty.toFixed(1).padStart(9)}          ${(row.at ? row.at.map((v) => v.toFixed(1)).join(', ') : '').padEnd(28)} ${row.verdict}`);
if (process.argv.includes('--json')) writeFileSync(process.argv[process.argv.indexOf('--json') + 1], JSON.stringify(rows, null, 1));
const bad = rows.filter((row) => row.verdict === 'THIN' || row.verdict === 'DENSE');
console.log(bad.length ? `\n${bad.length} to look at: ${bad.map((b) => `${b.id} (${b.verdict.toLowerCase()})`).join(', ')}` : '\nno room is thin or too dense');
process.exit(bad.length ? 1 : 0);
