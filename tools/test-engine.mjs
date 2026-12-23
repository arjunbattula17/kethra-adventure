// The engines' clock and the sounds made from it (DECISIONS D-55), checked without a browser: that a
// cycle is a wave of four strokes fore to aft at the brief's pace, that the two engines run out of
// step, that the pressure stack opens every fourth cycle and never while idling, that nothing the
// clock lights flashes faster than the flash guard allows, and that the synthesized sounds are what
// they claim to be (levels, and which are low and which are high).
//
//   node tools/test-engine.mjs
import { DriveClock, PISTONS } from '../src/ship/zones/engine/clock.ts';
import { synthesize } from '../src/audio/engineSynth.ts';
import { ENGINE } from '../src/content/tuning.ts';

let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
  if (!ok) failed++;
};
const DT = 1 / 120;

/** Runs a clock for some seconds and writes down what happened and when. */
function run(clock, seconds) {
  const lands = [];
  const tops = [];
  const releases = [];
  const flare = [];
  let t = 0;
  while (t < seconds) {
    clock.update(DT, { land: (k) => lands.push([t, k]), top: (k) => tops.push([t, k]), release: () => releases.push(t) });
    flare.push(clock.flare());
    t += DT;
  }
  return { lands, tops, releases, flare };
}

const full = new DriveClock(ENGINE, 0);
full.setPower(true, true);
const r = run(full, 26);
check(`a cycle at full power is ${full.cycle} s (the brief: about 1.6)`, Math.abs(full.cycle - 1.6) < 0.05);
check('the four pistons land in turn, fore to aft', r.lands.every(([, k], i) => i === 0 || k === (r.lands[i - 1][1] + 1) % PISTONS));
const gaps = r.lands.slice(1).map(([t], i) => t - r.lands[i][0]);
check('evenly spaced through the cycle', gaps.every((g) => Math.abs(g - full.cycle / PISTONS) < 0.02), `${Math.min(...gaps).toFixed(2)} to ${Math.max(...gaps).toFixed(2)} s apart`);
check('each tops out once before it lands', Math.abs(r.tops.length - r.lands.length) <= 1);
const between = r.releases.slice(1).map((t, i) => (t - r.releases[i]) / full.cycle);
check(`the pressure stack opens every ${ENGINE.RELEASE_EVERY} cycles`, r.releases.length >= 3 && between.every((n) => Math.abs(n - ENGINE.RELEASE_EVERY) < 0.05), r.releases.map((t) => t.toFixed(1)).join(', '));

// Heights: a full stroke, never below its seat, and no jump between frames that would read as a skip.
let low = Infinity;
let high = -Infinity;
let fastest = 0;
let before = full.height(0);
for (let i = 0; i < 2000; i++) {
  full.update(DT);
  const h = full.height(0);
  low = Math.min(low, h);
  high = Math.max(high, h);
  fastest = Math.max(fastest, Math.abs(h - before));
  before = h;
}
check(`a piston travels ${(high - low).toFixed(2)} m and never sinks into its seat`, high - low > 0.45 && low >= 0);
check('a slam takes several frames at 60 a second', fastest * 2 < ENGINE.STROKE * 0.45, `${(fastest * 2).toFixed(3)} m in the quickest 60 Hz frame`);

// The core's light. A flash is a pair of opposing changes in brightness of a tenth or more of the
// most it reaches (the usual guideline), and no more than three may fall in any second.
const top = Math.max(...r.flare);
let flashes = [];
let from = r.flare[0];
let rising = true;
r.flare.forEach((v, i) => {
  if (rising ? v < from - top * 0.1 : v > from + top * 0.1) {
    if (rising) flashes.push(i * DT);
    rising = !rising;
    from = v;
  } else if (rising ? v > from : v < from) from = v;
});
const worst = Math.max(...flashes.map((t) => flashes.filter((u) => u >= t && u < t + 1).length));
check(`the core's light flashes at most 3 times in any second (it is ${worst})`, worst <= 3);
const lesser = r.lands.filter(([, k]) => k !== PISTONS - 1).map(([t]) => { const i = Math.round(t / DT); return (Math.max(...r.flare.slice(i, i + 12)) - r.flare[i - 1]) / top; });
check('and all but the last of each wave are slight', Math.max(...lesser) < 0.35, `${(Math.max(...lesser) * 100).toFixed(0)}% of the most it reaches`);
const heavy = r.lands.filter(([, k]) => k === PISTONS - 1).map(([t]) => r.flare[Math.min(r.flare.length - 1, Math.round((t + 0.07) / DT))]);
const light = r.lands.filter(([, k]) => k === 0).map(([t]) => r.flare[Math.min(r.flare.length - 1, Math.round((t + 0.07) / DT))]);
check('it is brightest as the last piston lands', Math.min(...heavy) > Math.max(...light), `${Math.min(...heavy).toFixed(2)} against ${Math.max(...light).toFixed(2)}`);

// The other engine, and the blackout.
const other = new DriveClock(ENGINE, -ENGINE.OFFSET);
other.setPower(true, true);
const o = run(other, 26);
const beat = (list) => list.filter(([, k]) => k === PISTONS - 1).map(([t]) => t);
const lag = beat(o.lands).map((t) => Math.min(...beat(r.lands).map((u) => Math.abs(t - u))));
check('the two engines never land their heavy stroke together', Math.min(...lag) > 0.3, `at least ${Math.min(...lag).toFixed(2)} s apart`);
const dark = new DriveClock(ENGINE, 0);
const d = run(dark, 30);
check(`idling, a cycle takes ${dark.cycle} s, the pistons barely stir and the stack stays shut`, dark.cycle > 4 && d.releases.length === 0 && Math.max(...Array.from({ length: 600 }, () => (dark.update(0.01), dark.height(0)))) < ENGINE.STROKE * 0.3);
dark.setPower(true);
run(dark, ENGINE.SPIN_UP + 0.2);
check(`it is at full speed ${ENGINE.SPIN_UP} s after the power returns`, Math.abs(dark.cycle - ENGINE.CYCLE) < 0.01);

// The sounds.
const RATE = 48000;
const s = synthesize(RATE);
/** The middle of a sound's energy, in Hz: from how often it crosses zero, weighted by how loud it is. */
const centre = (x) => {
  let diff = 0;
  let sum = 0;
  for (let i = 1; i < x.length; i++) {
    diff += (x[i] - x[i - 1]) ** 2;
    sum += x[i] ** 2;
  }
  return (Math.sqrt(diff / sum) * RATE) / (2 * Math.PI);
};
for (const [name, x] of Object.entries(s)) {
  const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const mean = x.reduce((m, v) => m + v, 0) / x.length;
  check(`${name}: ${(x.length / RATE).toFixed(2)} s, peak ${peak.toFixed(2)}, centred near ${Math.round(centre(x))} Hz`, x.every(Number.isFinite) && peak <= 1.0001 && peak > 0.7 && Math.abs(mean) < 0.05 && Math.abs(x[0]) < 0.05 && Math.abs(x[x.length - 1]) < 0.02);
}
check('the landings are the lowest sounds, the vent the highest, the clank between', centre(s.slam) < centre(s.thud) + 60 && centre(s.thud) < centre(s.clank) && centre(s.clank) < centre(s.hiss));

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
