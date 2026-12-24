// Reads what tools/capture-cutscenes.mjs logged for each scene and judges its motion and its light from
// the numbers: how fast the camera turns and moves, where its speed jumps from one frame to the next (a
// pop), and how often the whole picture brightens and darkens (WCAG 2.3.1: at most three flashes in any
// second, a flash being a pair of opposite changes of 10% or more of full brightness).
//
//   node tools/cutscene-motion.mjs <outDir> [scene ...]
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const [dir, ...only] = process.argv.slice(2);
const scenes = (only.length ? only : readdirSync(dir)).filter((s) => existsSync(join(dir, s, 'frames.json')));
const DEG = 180 / Math.PI;
const angle = (a, b) => Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * DEG;
let failed = 0;
for (const name of scenes) {
  const log = JSON.parse(readFileSync(join(dir, name, 'frames.json')));
  const t0 = log[0].t;
  const steps = [];
  for (let i = 1; i < log.length; i++) {
    const a = log[i - 1];
    const b = log[i];
    if (a.kind !== b.kind) {
      steps.push(null);
      continue;
    }
    const dt = (b.t - a.t) / 1000;
    steps.push({ at: (b.t - t0) / 1000, turn: Math.max(angle(a.f, b.f), angle(a.u, b.u)) / dt, move: Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]) / dt, zoom: (b.fov - a.fov) / dt });
  }
  // A pop: one step far faster than both its neighbours.
  const pops = [];
  for (let i = 1; i < steps.length - 1; i++) {
    const [p, q, r] = [steps[i - 1], steps[i], steps[i + 1]];
    if (!p || !q || !r) continue;
    if (q.turn > 25 && q.turn > 3.5 * Math.max(p.turn, r.turn, 4)) pops.push(`turn ${q.turn.toFixed(0)}°/s at ${q.at.toFixed(2)} s`);
    if (q.move > 1.2 && q.move > 3.5 * Math.max(p.move, r.move, 0.2)) pops.push(`move ${q.move.toFixed(1)} m/s at ${q.at.toFixed(2)} s`);
  }
  const live = steps.filter(Boolean);
  const top = (k) => live.reduce((m, s) => (Math.abs(s[k]) > Math.abs(m[k]) ? s : m), live[0]);
  // Flashes, from the frames that were drawn.
  const lit = log.filter((f) => f.mean !== undefined);
  const turns = [];
  let edge = lit[0]?.mean ?? 0;
  let way = 0;
  for (const f of lit) {
    if (way >= 0 && f.mean > edge) edge = f.mean;
    else if (way <= 0 && f.mean < edge) edge = f.mean;
    else if (Math.abs(f.mean - edge) >= 0.1) {
      way = f.mean > edge ? 1 : -1;
      turns.push((f.t - t0) / 1000);
      edge = f.mean;
    }
  }
  const most = Math.max(0, ...turns.map((t) => turns.filter((u) => u >= t && u < t + 1).length));
  const flashes = Math.ceil(most / 2);
  const jumps = lit.filter((f, i) => i && i < lit.length - 1 && f.t - lit[i - 1].t < 40 && lit[i + 1].t - f.t < 40 && Math.abs(f.mean - lit[i - 1].mean) > 0.08 && Math.abs(f.mean - lit[i + 1].mean) > 0.08);
  const bad = pops.length || flashes > 3 || jumps.length;
  if (bad) failed++;
  const [turn, move, zoom] = ['turn', 'move', 'zoom'].map(top);
  console.log(`${bad ? 'LOOK' : 'ok  '}  ${name.padEnd(12)} turns up to ${turn.turn.toFixed(0)}°/s (${turn.at.toFixed(2)} s), moves ${move.move.toFixed(1)} m/s (${move.at.toFixed(2)} s), zooms ${zoom.zoom.toFixed(0)}°/s (${zoom.at.toFixed(2)} s); brightness ${Math.min(...lit.map((f) => f.mean)).toFixed(3)}-${Math.max(...lit.map((f) => f.mean)).toFixed(3)} over ${lit.length} drawn, ${flashes} flashes in the worst second${pops.length ? `; POPS ${pops.slice(0, 4).join(', ')}` : ''}${jumps.length ? `; ${jumps.length} one-frame jumps` : ''}`);
}
process.exit(failed ? 1 : 0);
