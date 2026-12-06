// Unit test of the Belt Run model (src/ship/beltrun/sim.ts) against what the game promises: Kethra
// can always be reached (a clear lane runs through every field, at every level of relief), rocks
// come in different sizes, speeds and places, the field thickens gradually, three hits overload the
// shields, and a hit buys a moment in which nothing else can hit. Loads the TypeScript modules
// straight into Node (type stripping, Node 23.6+); no browser.
//
//   node tools/test-beltrun-sim.mjs
import * as s from '../src/ship/beltrun/sim.ts';
import { BELT_RUN as cfg } from '../src/content/tuning.ts';

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
  if (!ok) failed++;
}

const SEEDS = Array.from({ length: 40 }, (_, i) => 0xbe17 + i * 7919);
const RELIEFS = [0, 1, 2, 3, 4].map((n) => s.reliefAfter(cfg, n));

/** Flies a whole run with `stick(sim, ship, t)` giving the input each frame. */
function fly(seed, relief, hz, stick) {
  const sim = new s.BeltRunSim(cfg, seed, relief);
  const ship = { x: 0, y: 0, vx: 0, vy: 0 };
  const out = { x: 0, y: 0 };
  const dt = 1 / hz;
  let hits = 0;
  let maxOff = 0;
  for (let i = 0; i < cfg.RUN_SECONDS * hz + hz * 5; i++) {
    stick(sim, ship, out);
    s.steer(ship, out.x, out.y, cfg, dt);
    maxOff = Math.max(maxOff, Math.abs(ship.x) - cfg.HALF_W, Math.abs(ship.y) - cfg.HALF_H);
    const event = sim.step(dt, ship);
    if (event === 'hit') hits++;
    if (event === 'overload') return { end: 'overload', hits: hits + 1, t: sim.t, maxOff };
    if (event === 'arrived') return { end: 'arrived', hits, t: sim.t, maxOff };
  }
  return { end: 'never', hits, t: sim.t, maxOff };
}
const followLane = (sim, ship, out) => sim.laneStick(ship, out);
const handsOff = (_sim, _ship, out) => {
  out.x = 0;
  out.y = 0;
};

// ---------------------------------------------------------------- Kethra is always within reach
{
  let worst = Infinity;
  let pace = 0;
  for (const seed of SEEDS) {
    for (const relief of RELIEFS) {
      const { lane, rocks } = s.buildRun(cfg, seed, relief);
      for (const rock of rocks) {
        const at = s.laneAt(lane, rock.tMeet);
        worst = Math.min(worst, Math.hypot(rock.x - at.x, rock.y - at.y) - rock.r);
      }
      for (let i = 1; i < lane.length; i++) {
        const dt = lane[i].t - lane[i - 1].t;
        pace = Math.max(pace, Math.abs(lane[i].x - lane[i - 1].x) / dt / cfg.STEER_X, Math.abs(lane[i].y - lane[i - 1].y) / dt / cfg.STEER_Y);
      }
    }
  }
  check('no rock’s edge comes inside the clear lane, in any field', worst >= cfg.LANE_CLEAR[1] - 1e-9, `closest ${worst.toFixed(2)}, promised ${cfg.LANE_CLEAR[1]}`);
  check('the lane never wanders faster than the ship can steer', pace <= cfg.LANE_PACE + 1e-9, `${pace.toFixed(2)} of top speed`);
}
for (const hz of [20, 30, 60, 144]) {
  const bad = [];
  for (const seed of SEEDS) for (const relief of RELIEFS) {
    const run = fly(seed, relief, hz, followLane);
    if (run.end !== 'arrived' || run.hits) bad.push(`${seed}@${relief.toFixed(2)}: ${run.end}, ${run.hits} hits`);
  }
  check(`following the lane reaches Kethra untouched, every field, at ${hz} fps`, bad.length === 0, bad.slice(0, 3).join(' | '));
}
{
  const run = fly(SEEDS[0], 1, 60, followLane);
  check('a clean run takes RUN_SECONDS', Math.abs(run.t - cfg.RUN_SECONDS) < 0.05, `${run.t.toFixed(2)} s`);
}

// ---------------------------------------------------------------- but it has to be flown
{
  const parked = SEEDS.map((seed) => fly(seed, 1, 60, handsOff));
  const overloaded = parked.filter((r) => r.end === 'overload').length;
  check('a ship nobody steers does not get through', overloaded >= SEEDS.length * 0.9, `${overloaded} of ${SEEDS.length} overloaded`);
}

// ---------------------------------------------------------------- rocks vary: size, speed, place
{
  const { rocks } = s.buildRun(cfg, SEEDS[0], 1);
  const span = (f) => [Math.min(...rocks.map(f)), Math.max(...rocks.map(f))];
  const [rMin, rMax] = span((r) => r.r);
  const [vMin, vMax] = span((r) => r.speed);
  const [xMin, xMax] = span((r) => r.x);
  const [yMin, yMax] = span((r) => r.y);
  check('rocks come in different sizes', rMax / rMin > 2, `${rMin.toFixed(2)} to ${rMax.toFixed(2)}`);
  check('…at different speeds', vMax / vMin > 1.5, `${vMin.toFixed(0)} to ${vMax.toFixed(0)} units/s`);
  check('…across the whole lane, side to side and top to bottom', xMin < -cfg.HALF_W * 0.8 && xMax > cfg.HALF_W * 0.8 && yMin < -cfg.HALF_H * 0.8 && yMax > cfg.HALF_H * 0.8);
  check('…some drifting sideways, some not', rocks.some((r) => Math.hypot(r.dx, r.dy) > 1) && rocks.some((r) => Math.hypot(r.dx, r.dy) < 0.2));
  check('…drawn with every rock model', new Set(rocks.map((r) => r.shape)).size === s.ROCK_SHAPES);
}

// ---------------------------------------------------------------- the field thickens gradually
{
  const T = cfg.RUN_SECONDS;
  const fifths = [0, 0, 0, 0, 0];
  const cover = [0, 0, 0, 0, 0];
  let first = Infinity;
  let lastMeet = 0;
  for (const seed of SEEDS) {
    for (const rock of s.buildRun(cfg, seed, 1).rocks) {
      const band = Math.min(4, Math.floor((rock.tMeet / T) * 5));
      fifths[band]++;
      cover[band] += Math.PI * rock.r * rock.r;
      first = Math.min(first, rock.tMeet);
      lastMeet = Math.max(lastMeet, rock.tMeet);
    }
  }
  // The first and last fifths hold the quiet lead-in and lead-out, so the rise is read off the
  // stretches in between and off the lead-in itself.
  check('more rocks in each stretch of the run than the one before', fifths[1] < fifths[2] && fifths[2] < fifths[3], fifths.map((n) => (n / SEEDS.length).toFixed(0)).join(' → '));
  check('…and more of the lane filled', cover[1] < cover[2] && cover[2] < cover[3], cover.map((n) => (n / SEEDS.length).toFixed(0)).join(' → '));
  check('no step up is a jump: each stretch under double the last', fifths[2] < fifths[1] * 2 && fifths[3] < fifths[2] * 2);
  check('the run opens with a quiet moment', first >= cfg.LEAD_IN - cfg.ROW_GAP[0], `first rock at ${first.toFixed(1)} s`);
  check('…and the approach to Kethra is clear', lastMeet <= T - cfg.LEAD_OUT + cfg.ROW_GAP[1], `last rock at ${lastMeet.toFixed(1)} of ${T} s`);
  check('difficulty rises all the way and never falls', Array.from({ length: 100 }, (_, i) => s.difficulty((i + 1) / 100) - s.difficulty(i / 100)).every((d) => d > 0));
}

// ---------------------------------------------------------------- a setback, not a punishment
{
  const counts = RELIEFS.map((relief) => SEEDS.reduce((n, seed) => n + s.buildRun(cfg, seed, relief).rocks.length, 0));
  check('each recalibration thins the next field', counts.every((n, i) => i === 0 || n <= counts[i - 1]) && counts[2] < counts[0], counts.map((n) => (n / SEEDS.length).toFixed(0)).join(' → '));
  check('…down to a floor, not to nothing', s.reliefAfter(cfg, 50) === cfg.EASE_FLOOR && counts.at(-1) > counts[0] * 0.3);
}

// ---------------------------------------------------------------- three hits, and the moment after one
{
  // A ship that parks itself in front of each rock in turn.
  const sim = new s.BeltRunSim(cfg, SEEDS[1], 1);
  const ship = { x: 0, y: 0, vx: 0, vy: 0 };
  const events = [];
  let target = null;
  for (let i = 0; i < cfg.RUN_SECONDS * 60 && events.at(-1)?.event !== 'overload'; i++) {
    if (!target || target.spent || target.tMeet < sim.t) target = sim.rocks.find((r) => !r.spent && r.tMeet > sim.t + 0.05 && Math.abs(r.x) < cfg.HALF_W && Math.abs(r.y) < cfg.HALF_H) ?? null;
    if (target) {
      ship.x = target.x;
      ship.y = target.y;
    }
    const before = { shields: sim.shields, invulnerable: sim.invulnerable };
    const event = sim.step(1 / 60, ship);
    if (event) events.push({ event, t: sim.t, shields: sim.shields, before });
  }
  check('the shields start at three', new s.BeltRunSim(cfg, 1, 1).shields === 3 && cfg.SHIELDS === 3);
  check('the first two hits each cost one shield', events[0]?.event === 'hit' && events[0].shields === 2 && events[1]?.event === 'hit' && events[1].shields === 1, JSON.stringify(events.map((e) => [e.event, e.shields])));
  check('the third overloads them', events[2]?.event === 'overload' && events[2].shields === 0 && events.length === 3);
  check('nothing can hit during the moment after a hit', events[1].t - events[0].t >= cfg.INVULNERABLE - 1e-6 && events[2].t - events[1].t >= cfg.INVULNERABLE - 1e-6, `${(events[1].t - events[0].t).toFixed(2)} s, ${(events[2].t - events[1].t).toFixed(2)} s apart`);
  check('…and that moment is brief', cfg.INVULNERABLE >= 1 && cfg.INVULNERABLE <= 2.5);
  check('a rock that has struck can’t strike again', sim.struck?.spent === true);
}

// ---------------------------------------------------------------- steering
{
  const ship = { x: 0, y: 0, vx: 0, vy: 0 };
  const speeds = [];
  for (let i = 0; i < 600; i++) {
    s.steer(ship, 1, 1, cfg, 1 / 60);
    speeds.push(ship.vx);
  }
  check('full stick eases up to speed rather than snapping to it', speeds[0] < cfg.STEER_X * 0.2 && Math.max(...speeds) > cfg.STEER_X * 0.9);
  check('the ship stops at the lane’s edge, in both axes', Math.abs(ship.x - cfg.HALF_W) < 0.05 && Math.abs(ship.y - cfg.HALF_H) < 0.05 && Math.abs(ship.vx) < 0.5, `${ship.x.toFixed(2)}, ${ship.y.toFixed(2)}`);
  check('…and slows into it', speeds.at(-1) < 0.5);
  for (let i = 0; i < 30; i++) s.steer(ship, -1, -1, cfg, 1 / 60);
  check('it leaves the edge as soon as it is steered away', ship.x < cfg.HALF_W - 1 && ship.y < cfg.HALF_H - 0.5);
  const a = { x: 0, y: 0, vx: 0, vy: 0 };
  const b = { x: 0, y: 0, vx: 0, vy: 0 };
  for (let i = 0; i < 30; i++) s.steer(a, 1, 0, cfg, 1 / 30);
  for (let i = 0; i < 120; i++) s.steer(b, 1, 0, cfg, 1 / 120);
  check('steering feels the same at 30 and 120 fps', Math.abs(a.x - b.x) < 0.5, `${a.x.toFixed(2)} vs ${b.x.toFixed(2)} after 1 s`);
}

// ---------------------------------------------------------------- the same run twice
{
  const a = s.buildRun(cfg, 99, 1);
  const b = s.buildRun(cfg, 99, 1);
  check('a seed always lays out the same field', JSON.stringify(a) === JSON.stringify(b));
  check('…and a different seed a different one', JSON.stringify(a.rocks) !== JSON.stringify(s.buildRun(cfg, 100, 1).rocks));
}

// For tuning, not a requirement: a player who only reacts to what is close, steering for the widest
// gap in the next second of rocks. Printed so a change to BELT_RUN shows its effect on difficulty.
{
  const dodger = (sim, ship, out) => {
    const at = { x: 0, y: 0, ahead: 0 };
    let best = ship.x;
    let bestScore = -Infinity;
    let bestY = ship.y;
    for (let x = -cfg.HALF_W; x <= cfg.HALF_W; x += 1) {
      for (const y of [-cfg.HALF_H * 0.7, 0, cfg.HALF_H * 0.7]) {
        let gap = 9;
        for (const rock of sim.live) {
          const left = rock.tMeet - sim.t;
          if (rock.spent || left < -0.05 || left > 1.1) continue;
          s.rockAt(rock, rock.tMeet, at);
          gap = Math.min(gap, Math.hypot(at.x - x, at.y - y) - rock.r);
        }
        const score = Math.min(gap, 4) - Math.abs(x - ship.x) * 0.12 - Math.abs(y - ship.y) * 0.1;
        if (score > bestScore) {
          bestScore = score;
          best = x;
          bestY = y;
        }
      }
    }
    out.x = Math.max(-1, Math.min(1, (best - ship.x) * 0.6));
    out.y = Math.max(-1, Math.min(1, (bestY - ship.y) * 0.6));
  };
  for (const relief of [RELIEFS[0], RELIEFS[2]]) {
    const runs = SEEDS.map((seed) => fly(seed, relief, 60, dodger));
    const arrived = runs.filter((r) => r.end === 'arrived');
    console.log(`INFO  a reactive player at relief ${relief.toFixed(2)}: ${arrived.length}/${runs.length} arrive, ${(runs.reduce((n, r) => n + r.hits, 0) / runs.length).toFixed(2)} hits a run`);
  }
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
