// What each cutscene costs to draw, against New game's black hole and against another build: the time
// this machine takes over a frame (update and picture, until the card has finished), its draw calls and
// its triangles, sampled right through each scene on the taken-over clock of tools/capture-cutscenes.mjs.
//
//   node tools/perf-cutscenes.mjs <outDir> [scene ...] [--tier=low] [--size=1366x768] [--every=0.5]
//
// It names the renderer the times were taken on. On a software renderer they compare scenes with each
// other and builds with each other, and say nothing of the frame rate on a real card.
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? d;
const [out, ...only] = args.filter((a) => !a.startsWith('--'));
const LENGTH = { blackhole: 5.9, intro: 20, wake: 8.4, lights: 4.4, seat: 1.5, setoff: 3, arrival: 4.1, landed: 2.2, helm: 5, strike: 4.9, rough: 8.1, smooth: 8.1, noHints: 8.1, stranded: 8.1 };
/** Seconds between samples, or enough for about a dozen a scene; an odd number of steps, so that a scene held to 30 is caught on the steps it draws. */
const every = Number(opt('every', '0'));
const stepsFor = (name) => Math.max(1, Math.round((every || LENGTH[name] / 14) * 30)) * 2 + 1;
const pick = (list, q) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * q))];
for (const name of only.length ? only : Object.keys(LENGTH)) {
  const run = spawnSync('node', ['tools/capture-cutscenes.mjs', out, name, '--no-stills', `--tier=${opt('tier', 'low')}`, `--size=${opt('size', '1366x768')}`, `--burst=0.1:${LENGTH[name]}:${stepsFor(name)}`], { encoding: 'utf8', timeout: 600000 });
  const file = join(out, name, 'frames.json');
  if (!existsSync(file)) {
    console.log(`${name}  no frames: ${run.stderr.slice(0, 200)}`);
    continue;
  }
  // A steady 30 frames a second (the bottom tier on a slow machine) draws every other step: the ones between cost nothing.
  const rows = JSON.parse(readFileSync(file)).filter((r) => r.calls > 0).slice(1);
  if (!rows.length) {
    console.log(`${name}  nothing was drawn when it was looked at: try --every=`);
    continue;
  }
  const by = (k) => rows.map((r) => r[k]);
  console.log(`${name.padEnd(10)} ${rows.length} frames: median ${pick(by('ms'), 0.5).toFixed(0)} ms, p95 ${pick(by('ms'), 0.95).toFixed(0)} ms; draw calls ${pick(by('calls'), 0.5)} median, ${Math.max(...by('calls'))} most; triangles ${(pick(by('triangles'), 0.5) / 1000).toFixed(0)}k median, ${(Math.max(...by('triangles')) / 1000).toFixed(0)}k most`);
}
