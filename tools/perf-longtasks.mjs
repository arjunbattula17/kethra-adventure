// What ran inside each long main-thread task of a playthrough: the frames the perf suite reports as
// "script/GC/layout", named. Reads the probe's recording and a CPU profile of the same run:
//
//   npx vite build --minify false --outDir <dir>        (readable function names)
//   node tools/serve-like-pages.mjs 4197 <dir>
//   node tools/test-story-flow.mjs http://127.0.0.1:4197/kethra-adventure/ --tier high --novsync \
//        --perf=<run.raw.json> --cpuprofile=<run.cpuprofile.json>
//   node tools/perf-longtasks.mjs <run.raw.json> <run.cpuprofile.json> [--min=80] [--beat=<name>]
//
// For each long task: its beat, its length, the functions with the most self time in it and the
// functions highest on the stack with the most total time (where the work was started from).
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? d;
const [rawFile, profFile] = args.filter((a) => !a.startsWith('--'));
const MIN = Number(opt('min', 80));
const BEAT = opt('beat', null);

const raw = JSON.parse(readFileSync(rawFile, 'utf8'));
const { syncAt, profile } = JSON.parse(readFileSync(profFile, 'utf8'));
const dump = raw.dumps[0];

const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const parent = new Map();
for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
const nameOf = (n) => {
  const c = n.callFrame;
  return `${c.functionName || '(anon)'}${c.url ? ` ${c.url.split('/').pop().split('?')[0]}:${c.lineNumber + 1}` : ''}`;
};

// Sample times on the profile's clock (microseconds), then onto the page's (performance.now()).
const times = new Array(profile.samples.length);
let t = profile.startTime;
for (let i = 0; i < profile.samples.length; i++) {
  t += profile.timeDeltas[i] || 0;
  times[i] = t;
}
let syncIndex = -1;
for (let i = profile.samples.length - 1; i >= 0; i--) {
  if (byId.get(profile.samples[i]).callFrame.functionName === '__profSync') syncIndex = i;
  else if (syncIndex >= 0) break;
}
if (syncIndex < 0) throw new Error('no __profSync sample in the profile: was it taken with --cpuprofile?');
const offset = syncAt - times[syncIndex] / 1000;
const pageMs = (i) => times[i] / 1000 + offset;

const IDLE = new Set(['(idle)', '(program)', '(root)']);
const tasks = dump.longTasks.filter((l) => l.ms >= MIN && (!BEAT || l.beat === BEAT)).sort((a, b) => a.start - b.start);
let cursor = 0;
for (const task of tasks) {
  while (cursor < times.length && pageMs(cursor) < task.start) cursor++;
  const self = new Map();
  const total = new Map();
  let sampled = 0;
  for (let i = cursor; i < times.length && pageMs(i) <= task.start + task.ms; i++) {
    const ms = (profile.timeDeltas[i] || 0) / 1000;
    const node = byId.get(profile.samples[i]);
    if (IDLE.has(node.callFrame.functionName)) continue;
    sampled += ms;
    const key = nameOf(node);
    self.set(key, (self.get(key) || 0) + ms);
    const seen = new Set();
    for (let id = node.id; id; id = parent.get(id)) {
      const n = byId.get(id);
      if (IDLE.has(n.callFrame.functionName) || !n.callFrame.url) continue;
      const k = nameOf(n);
      if (seen.has(k)) continue;
      seen.add(k);
      total.set(k, (total.get(k) || 0) + ms);
    }
  }
  const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `      ${v.toFixed(0).padStart(5)} ms  ${k}`).join('\n');
  console.log(`\n${Math.round(task.ms)} ms long task at ${(task.start / 1000).toFixed(1)} s [${task.beat}], ${sampled.toFixed(0)} ms of script sampled`);
  console.log(`   self:\n${top(self, Number(opt('self', 7)))}`);
  console.log(`   total (by function on the stack):\n${top(total, Number(opt('total', 14)))}`);
}
