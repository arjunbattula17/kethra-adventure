// `npm run perf` (KETHRA_PERFORMANCE_PROMPT.md §2.1, §3): the whole game, played by
// tools/test-story-flow.mjs as a median first-time player (--timing), on each test profile, with
// every frame recorded by tools/lib/perf-probe.mjs. Writes reports/perf/<date>/<profile>.json (the
// per-beat summary, every hitch with what was in it, late shader programs, late texture uploads,
// memory per playthrough) and appends a summary table to docs/PERF_LOG.md.
//
//   npm run build
//   node tools/serve-like-pages.mjs 4193          (in another terminal; or any server of dist/)
//   npm run perf -- [--profiles=low,high,auto] [--base=http://127.0.0.1:4193/kethra-adventure/]
//                   [--loops=1] [--quick] [--label=baseline] [--no-log]
//
// Profiles (§2.1):
//   low          1366×768, DPR 1, CPU 6× slower, Low tier, vsync off
//   high         1920×1080, DPR 1, no throttle, High tier, vsync off
//   auto         1366×768, CPU 4× slower, tier picked by the game, vsync off
//   low-vsync    as low, vsync on (pacing)
//   as-is        1366×768 at this machine's own speed, vsync on, tier picked by the game: what a player here gets
//   swiftshader  1366×768, software GPU, Low tier: only has to finish with no freeze over 1 s
// --quick skips the median player's reading and puzzle time (a fast run for A/B checks).
// Every run uses a fresh browser profile, so shader and HTTP caches start cold.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { summarise, attributeHitches, mergeDumps } from './lib/perf-probe.mjs';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=') ?? d;
const BASE = opt('base', process.env.BASE_URL || 'http://127.0.0.1:4193/kethra-adventure/');
const PROFILES = opt('profiles', 'low,high,auto').split(',');
const LOOPS = opt('loops', '1');
const LABEL = opt('label', 'run');
const QUICK = args.includes('--quick');
const day = new Date().toISOString().slice(0, 10);
const dir = `reports/perf/${day}`;
mkdirSync(dir, { recursive: true });

const PROFILE = {
  low: ['--size=1366x768', '--cpu=6', '--tier', 'low', '--novsync'],
  high: ['--size=1920x1080', '--tier', 'high', '--novsync'],
  auto: ['--size=1366x768', '--cpu=4', '--novsync'],
  'low-vsync': ['--size=1366x768', '--cpu=6', '--tier', 'low'],
  'as-is': ['--size=1366x768'],
  swiftshader: ['--size=1366x768', '--tier', 'low', '--gpu=swiftshader', '--novsync'],
};
/** §2 targets per profile: median, p95, p99 (ms), frames > 50 ms per beat, draw calls, triangles. */
const TARGET = {
  low: { median: 22, p95: 33, p99: 40, over50: 1, calls: 150, tris: 150 },
  'low-vsync': { median: 22, p95: 33, p99: 40, over50: 1, calls: 150, tris: 150 },
  auto: { median: 22, p95: 33, p99: 40, over50: 1, calls: 150, tris: 150 },
  'as-is': { median: 22, p95: 33, p99: 40, over50: 1, calls: 150, tris: 150 },
  high: { median: 16.7, p95: 18, p99: 25, over50: 0, calls: 350, tris: 300 },
  swiftshader: null,
};

const results = {};
for (const name of PROFILES) {
  const file = `${dir}/${name}-${LABEL}.raw.json`;
  const started = Date.now();
  const run = spawnSync(process.execPath, ['tools/test-story-flow.mjs', BASE, ...(QUICK ? [] : ['--timing']), `--perf=${file}`, `--loops=${LOOPS}`, ...PROFILE[name]], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], timeout: 60 * 60 * 1000 });
  const out = run.stdout || '';
  const fails = out.split('\n').filter((l) => l.startsWith('FAIL'));
  console.log(`\n=== ${name}: ${((Date.now() - started) / 1000).toFixed(0)} s, ${fails.length ? fails.length + ' check(s) failed' : 'flow passed'}`);
  for (const f of fails) console.log('  ' + f);
  if (!existsSync(file)) {
    console.log('  no perf data');
    continue;
  }
  const raw = JSON.parse(readFileSync(file, 'utf8'));
  const dump = mergeDumps(raw.dumps);
  const rows = summarise(dump);
  const hitches = attributeHitches(dump);
  const afterTitle = dump.firstTitleFrame ?? 0;
  const blackHoleAt = (() => {
    const idx = dump.labels.indexOf('black hole');
    if (idx < 0) return Infinity;
    const i = dump.frames.beat.indexOf(idx);
    return i < 0 ? Infinity : dump.frames.t[i];
  })();
  const lateProgs = dump.programs.filter((p) => p.t >= blackHoleAt);
  const lateUploads = dump.uploads.filter((u) => u.t >= blackHoleAt);
  const over100 = hitches.filter((h) => h.ms > 100 && h.t > afterTitle);
  const heap = raw.loopMemory.map((m) => m.heap);
  const summary = {
    profile: name, label: LABEL, base: BASE, flowFailed: raw.failed, problems: raw.problems, engine: raw.engine, times: raw.times,
    beats: rows,
    totals: {
      programsAll: dump.programs.length,
      programsAfterBlackHole: lateProgs.length,
      uploadsAfterBlackHole: lateUploads.reduce((a, u) => a + u.n, 0),
      framesOver100AfterTitle: over100.length,
      longestStall: Math.max(0, ...hitches.filter((h) => h.t > afterTitle).map((h) => h.ms)),
      heapPerLoop: heap,
      memoryPerLoop: raw.loopMemory,
    },
    hitches,
    lateProgs: lateProgs.map((p) => ({ beat: p.beat, name: p.name, owners: p.owners, key: p.key.slice(0, 160) })),
    lateUploads,
  };
  printTable(summary);
  writeFileSync(`${dir}/${name}-${LABEL}.json`, JSON.stringify(summary, null, 1));
  results[name] = summary;
}

function printTable(s) {
  const t = TARGET[s.profile];
  const mark = (v, lim) => (t && lim !== undefined && v > lim ? `**${v}**` : `${v}`);
  const lines = [];
  lines.push(`| Beat | s | median | p95 | p99 | max | >33 | >50 | >100 | calls avg/peak | tris k avg/peak | new progs | uploads |`);
  lines.push(`|---|---|---|---|---|---|---|---|---|---|---|---|---|`);
  for (const r of s.beats) {
    lines.push(`| ${r.beat} | ${r.seconds} | ${mark(r.median, t?.median)} | ${mark(r.p95, t?.p95)} | ${mark(r.p99, t?.p99)} | ${r.max} | ${r.over33} | ${mark(r.over50, t?.over50)} | ${r.over100} | ${r.callsAvg}/${mark(r.callsPeak, t?.calls)} | ${r.trisAvgK}/${mark(r.trisPeakK, t?.tris)} | ${r.newPrograms} | ${r.uploads} |`);
  }
  const T = s.totals;
  lines.push('');
  lines.push(`Programs in all: ${T.programsAll}; compiled after the black hole started: **${T.programsAfterBlackHole}**; textures uploaded after it: **${T.uploadsAfterBlackHole}**; frames over 100 ms after the title's first frame: **${T.framesOver100AfterTitle}**; longest stall: ${T.longestStall} ms; heap per playthrough (MB): ${T.heapPerLoop.map((h) => (h / 1e6).toFixed(0)).join(' → ')}; engine at the end: ${JSON.stringify(s.engine)}.`);
  const text = lines.join('\n');
  console.log(text);
  s.table = text;
}

if (!args.includes('--no-log') && Object.keys(results).length) {
  let md = `\n## ${day} · npm run perf, "${LABEL}"${QUICK ? ' (quick)' : ''}\n\n`;
  md += `\`tools/perf-suite.mjs\` against ${BASE}, ${LOOPS} playthrough(s) per profile, cold browser profile, headless Chrome on this machine's GPU (ANGLE D3D11). Raw data: \`${dir}/\`.\n`;
  for (const s of Object.values(results)) md += `\n### ${s.profile}${s.flowFailed ? ` (flow test: ${s.flowFailed} check(s) failed)` : ''}\n\n${s.table}\n`;
  appendFileSync('docs/PERF_LOG.md', md);
  console.log('\nappended to docs/PERF_LOG.md');
}
