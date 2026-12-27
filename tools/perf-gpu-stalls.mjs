// What the browser's GPU process was doing when a frame stalled. A page's WebGL calls and the page's
// own DOM are both drawn by one thread of that process, so a stall there (a shader built at its first
// draw, the DOM's rasteriser building its own) shows in the page as an ordinary WebGL call that
// takes 100 ms: the perf suite's "draw calls stalled" and many of its "script/GC/layout" frames.
// Reads a Chrome trace and the probe's recording of the same run:
//
//   node tools/test-story-flow.mjs <base> --tier high --perf=<run.raw.json> --trace=<run.trace.json>
//   node tools/perf-gpu-stalls.mjs <run.raw.json> <run.trace.json> [--min=30] [--depth=6]
//
// For each stretch of the GPU process's main thread over --min ms: the beat it fell in, and the
// longest events nested inside it, outermost first.
import { readFileSync, createReadStream, existsSync } from 'node:fs';
import { StringDecoder } from 'node:string_decoder';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? d;
const [rawFile, traceFile] = args.filter((a) => !a.startsWith('--'));
const MIN = Number(opt('min', 30)) * 1000;
const DEPTH = Number(opt('depth', 6));

const dump = JSON.parse(readFileSync(rawFile, 'utf8')).dumps[0];
/**
 * The trace's events, read as a stream (a whole playthrough's trace is close to a gigabyte, more than
 * one string can hold): each top-level object of the traceEvents array is parsed on its own, and only
 * what the report uses is kept (metadata, user-timing marks, and complete events of 1 ms or more).
 */
async function readEvents(file) {
  const kept = [];
  const decoder = new StringDecoder('utf8');
  let depth = 0;
  let inString = false;
  let escaped = false;
  let current = '';
  let seenArray = false;
  for await (const chunk of createReadStream(file)) {
    const text = decoder.write(chunk);
    let from = 0;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      if (inString) {
        if (escaped) escaped = false;
        else if (c === 92) escaped = true;
        else if (c === 34) inString = false;
        continue;
      }
      if (c === 34) inString = true;
      else if (c === 91 && !seenArray && depth <= 1) seenArray = true;
      else if (c === 123) {
        if (seenArray && depth === 0) from = i;
        if (seenArray) depth++;
      } else if (c === 125 && seenArray) {
        depth--;
        if (depth === 0) {
          const e = JSON.parse(current + text.slice(from, i + 1));
          current = '';
          if (e.ph === 'M' || (e.ph === 'X' && e.dur >= 1000) || e.cat?.includes('blink.user_timing')) kept.push(e);
          from = i + 1;
        }
      }
    }
    if (depth > 0) current += text.slice(from);
  }
  return kept;
}
const events = await readEvents(traceFile);

let gpuPid = null;
const threadName = new Map();
for (const e of events) {
  if (e.ph !== 'M') continue;
  if (e.name === 'process_name' && /gpu/i.test(e.args?.name ?? '')) gpuPid = e.pid;
  if (e.name === 'thread_name') threadName.set(`${e.pid}:${e.tid}`, e.args?.name);
}
if (gpuPid === null) throw new Error('no GPU process in the trace');

// The page's clock on the trace's: a user-timing mark carries both.
let offset = null;
for (const e of events) {
  const start = e.args?.data?.startTime;
  if (e.cat?.includes('blink.user_timing') && typeof start === 'number' && (e.ph === 'R' || e.ph === 'I' || e.ph === 'b')) {
    offset = start - e.ts / 1000;
    break;
  }
}
/** What the page's DOM changed in the 400 ms up to a moment (the flow test's --trace writes the log). */
const uiLog = existsSync(traceFile + '.ui.json') ? JSON.parse(readFileSync(traceFile + '.ui.json', 'utf8')) : [];
const uiBefore = (ts, dur) => {
  if (offset === null) return '';
  const t = ts / 1000 + offset;
  const seen = [...new Set(uiLog.filter(([at]) => at > t - 400 && at < t + dur / 1000).map(([, what]) => what))];
  return seen.length ? '\n          ui: ' + seen.slice(0, 14).join(' | ') : '';
};
const beatAt = (ts) => {
  if (offset === null) return '?';
  const t = ts / 1000 + offset;
  const T = dump.frames.t;
  let lo = 0;
  let hi = T.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (T[mid] < t) lo = mid + 1;
    else hi = mid;
  }
  return `${dump.labels[dump.frames.beat[lo]] ?? '?'} @${(t / 1000).toFixed(1)}s`;
};

const byThread = new Map();
for (const e of events) {
  if (e.pid !== gpuPid || e.ph !== 'X' || !e.dur) continue;
  const key = `${e.pid}:${e.tid}`;
  if (!byThread.has(key)) byThread.set(key, []);
  byThread.get(key).push(e);
}
const totals = new Map();
for (const [key, list] of byThread) {
  const name = threadName.get(key) ?? key;
  if (!/CrGpuMain|GpuMain|VizCompositor/i.test(name)) continue;
  list.sort((a, b) => a.ts - b.ts || b.dur - a.dur);
  let end = -Infinity;
  for (let i = 0; i < list.length; i++) {
    const top = list[i];
    if (top.ts < end) continue; // nested in an event already reported
    end = top.ts + top.dur;
    if (top.dur < MIN) continue;
    // The longest child at each level, to DEPTH.
    const chain = [top];
    let cur = top;
    for (let d = 0; d < DEPTH; d++) {
      let best = null;
      for (let j = i + 1; j < list.length && list[j].ts < cur.ts + cur.dur; j++) {
        const c = list[j];
        if (c === cur || c.ts < cur.ts || c.ts + c.dur > cur.ts + cur.dur || chain.includes(c)) continue;
        if (!best || c.dur > best.dur) best = c;
      }
      if (!best || best.dur < cur.dur * 0.3) break;
      chain.push(best);
      cur = best;
    }
    const leaf = chain[chain.length - 1];
    const key2 = `${name}: ${leaf.name}`;
    const tot = totals.get(key2) ?? { ms: 0, n: 0 };
    tot.ms += top.dur / 1000;
    tot.n++;
    totals.set(key2, tot);
    console.log(`${(top.dur / 1000).toFixed(0).padStart(5)} ms  [${beatAt(top.ts)}] ${name}: ${chain.map((c) => `${c.name} ${(c.dur / 1000).toFixed(0)}`).join(' > ')}${uiBefore(top.ts, top.dur)}`);
  }
}
console.log('\nby innermost event:');
for (const [k, v] of [...totals].sort((a, b) => b[1].ms - a[1].ms).slice(0, 25)) console.log(`${v.ms.toFixed(0).padStart(6)} ms in ${String(v.n).padStart(3)}  ${k}`);
