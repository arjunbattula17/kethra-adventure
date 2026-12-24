// Draws the ship's floor plan straight from src/ship/interior/shipLayout.ts, and checks the table:
// no two zones overlap, every opening sits on the wall of the zones it names, and the walks the
// game asks for are inside the brief's limit (45 m, 15 s at walking speed).
//
//   node tools/ship-plan.mjs [out.svg]
//
// The picture is the layout as data, before anything is built: tools/capture-ship-tour.mjs takes
// the same view of the ship as built.
import { writeFileSync } from 'node:fs';
import { ZONES, ZONE_IDS, PORTALS, SEATS, WAKE_SPOT, RELINK_TERMINAL, STATUS_COLUMN, portal, portalPoint, boxPoint } from '../src/ship/interior/shipLayout.ts';

const WALK_SPEED = 3.2;
let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
  if (!ok) failed++;
};

// No two zones overlap.
for (let i = 0; i < ZONE_IDS.length; i++) {
  for (let j = i + 1; j < ZONE_IDS.length; j++) {
    const a = ZONES[ZONE_IDS[i]];
    const b = ZONES[ZONE_IDS[j]];
    const overlap = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.01 && Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 0.01;
    if (overlap) check(`${a.id} and ${b.id} do not overlap`, false);
  }
}
check('no two zones overlap', failed === 0);

// Every opening lies on a wall of each zone it names, inside that wall's length.
for (const p of PORTALS) {
  for (const [id, side] of [[p.low, 'low'], [p.high, 'high']]) {
    if (!id) continue;
    const r = ZONES[id];
    const wall = p.axis === 'z' ? (side === 'low' ? r.z1 : r.z0) : side === 'low' ? r.x1 : r.x0;
    const [lo, hi] = p.axis === 'z' ? [r.x0, r.x1] : [r.z0, r.z1];
    // The Watch Room's doorway is in the middle of its thick wall.
    const onWall = Math.abs(wall - p.at) < (p.id === 'watchDoor' ? 0.7 : 0.01);
    const inside = p.centre - p.width / 2 >= lo - 0.01 && p.centre + p.width / 2 <= hi + 0.01;
    if (!onWall || !inside) check(`${p.id} is on ${id}'s wall`, false, `wall ${wall}, at ${p.at}, span ${lo}..${hi}`);
  }
}
check('every opening is on its zones\' walls', failed === 0);

// The walks, as the crow would walk them through the doorways.
const len = (pts) => pts.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - pts[i].x, q.z - pts[i].z), 0);
const P = (id) => portalPoint(portal(id));
const walks = {
  'Watch Room to Electrical': [WAKE_SPOT, P('watchDoor'), P('passCommons'), P('commonsElec'), { x: RELINK_TERMINAL.approachX, z: RELINK_TERMINAL.z }],
  'Electrical to the flight bay (port door)': [{ x: RELINK_TERMINAL.approachX, z: RELINK_TERMINAL.z }, P('commonsElec'), { x: -24.4, z: 14.4 }, P('commonsPort'), boxPoint(portal('turretPort'))],
  'Electrical to the flight bay (fore door)': [{ x: RELINK_TERMINAL.approachX, z: RELINK_TERMINAL.z }, P('commonsElec'), P('commonsFore'), P('spineCorridor'), { x: -15.2, z: 2 }, boxPoint(portal('turretFore'))],
  'Flight bay to the bridge door': [SEATS.turret.stand, P('turretFore'), { x: -29.2, z: 2 }, { x: -15.2, z: 2 }, boxPoint(portal('bridge'))],
};
for (const [name, pts] of Object.entries(walks)) {
  const m = len(pts);
  check(`${name}: ${m.toFixed(1)} m, ${(m / WALK_SPEED).toFixed(1)} s`, m <= 45 && m / WALK_SPEED <= 15);
}

// The picture. Bow (-Z) at the top, port (-X) on the left.
const S = 12;
const xs = ZONE_IDS.flatMap((id) => [ZONES[id].x0, ZONES[id].x1]);
const zs = ZONE_IDS.flatMap((id) => [ZONES[id].z0, ZONES[id].z1]);
const x0 = Math.min(...xs) - 4;
const z0 = Math.min(...zs) - 4;
const W = (Math.max(...xs) + 4 - x0) * S;
const H = (Math.max(...zs) + 4 - z0) * S;
const X = (x) => ((x - x0) * S).toFixed(1);
const Z = (z) => ((z - z0) * S).toFixed(1);
const COLORS = { open: '#46c27a', wide: '#46c27a', locked: '#e5484d', sealed: '#8a94a0' };
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="sans-serif"><rect width="100%" height="100%" fill="#0b0e13"/>`;
for (const id of ZONE_IDS) {
  const r = ZONES[id];
  svg += `<rect x="${X(r.x0)}" y="${Z(r.z0)}" width="${(r.x1 - r.x0) * S}" height="${(r.z1 - r.z0) * S}" fill="${r.kind === 'room' ? '#1c232c' : '#151a21'}" stroke="#5d666f" stroke-width="2"/>`;
  if (r.kind === 'room') svg += `<text x="${X((r.x0 + r.x1) / 2)}" y="${Z((r.z0 + r.z1) / 2)}" fill="#eae2d0" font-size="13" text-anchor="middle">${id} ${r.x1 - r.x0 > 11.5 ? `${Math.round(r.x1 - r.x0)}x${Math.round(r.z1 - r.z0)}x${r.height}` : ''}</text>`;
}
for (const p of PORTALS) {
  const h = p.width / 2;
  const [ax, az, bx, bz] = p.axis === 'z' ? [p.centre - h, p.at, p.centre + h, p.at] : [p.at, p.centre - h, p.at, p.centre + h];
  svg += `<line x1="${X(ax)}" y1="${Z(az)}" x2="${X(bx)}" y2="${Z(bz)}" stroke="${COLORS[p.kind]}" stroke-width="5"/>`;
  if (p.kind === 'sealed' || p.kind === 'locked') svg += `<text x="${X((ax + bx) / 2)}" y="${Z((az + bz) / 2) - 6}" fill="${COLORS[p.kind]}" font-size="10" text-anchor="middle">${p.kind === 'sealed' ? 'S' : 'L'} ${p.id}</text>`;
  if (p.box) {
    const b = boxPoint(p);
    svg += `<rect x="${X(b.x) - 3}" y="${Z(b.z) - 3}" width="6" height="6" fill="#d9a441"/>`;
  }
}
const dot = (pt, color, label) => (svg += `<circle cx="${X(pt.x)}" cy="${Z(pt.z)}" r="4" fill="${color}"/><text x="${X(pt.x) - -6}" y="${Z(pt.z) - -4}" fill="${color}" font-size="10">${label}</text>`);
dot(WAKE_SPOT, '#d9a441', 'wake');
dot(RELINK_TERMINAL, '#f5c518', 'relink');
dot(SEATS.turret, '#f5c518', 'flight seat');
dot(SEATS.helm, '#f5c518', 'helm');
dot(STATUS_COLUMN, '#3d8bfd', 'status column');
for (const pts of Object.values(walks)) svg += `<polyline points="${pts.map((q) => `${X(q.x)},${Z(q.z)}`).join(' ')}" fill="none" stroke="#f5c518" stroke-width="1" stroke-dasharray="4 4" opacity="0.6"/>`;
svg += `<text x="${W / 2}" y="16" fill="#8a94a0" font-size="12" text-anchor="middle">BOW</text></svg>`;
const out = process.argv[2] || 'docs/screens/ship-tour/plan.svg';
writeFileSync(out, svg);
console.log(`plan written to ${out}`);
process.exitCode = failed ? 1 : 0;
