// Unit test of the flight to Kethra's rules (src/ship/approach/sim.ts, DECISIONS D-59) against what was
// asked for: the ship is steered to dodge asteroids, it starts manageable and gets harder on the way in,
// there is always a gap to get through, a hit damages the ship and too many start the flight again, and
// reaching Kethra ends it. Loads the TypeScript module straight into Node (type stripping, Node 23.6+, or
// 22 with it on by default); no browser. The flight as it is seen and steered is tools/test-approach-flow.mjs's.
//
//   node tools/test-approach.mjs
//   node tools/test-approach.mjs --table candidate.json    the same checks with APPROACH keys replaced from a
//                                                          JSON file, to try numbers before putting them in
//
// A check marked (feel) was set for the numbers as they are: with others it may fail, and says the flight is
// harder, easier, longer or shorter now, or no longer gets harder on the way. The rest are promises, and hold
// whatever the numbers. The pretend players look a set time ahead and see a rock's drift exactly, so they
// cannot say how hard SPEED or DRIFT is for a person: only flying it does.
//
// "Always a gap" is checked, not taken from the code that deals the rocks: every rock of a flight is written
// down as it flies by, and the lane is then searched backwards in time from Kethra, square by square, for the
// places from which some way of steering still gets there untouched.
import { readFileSync, readdirSync } from 'node:fs';
import { ApproachSim } from '../src/ship/approach/sim.ts';
import { APPROACH as SHIPPED } from '../src/content/tuning.ts';

const tableArg = process.argv.indexOf('--table');
const CFG = tableArg > 0 ? { ...SHIPPED, ...JSON.parse(readFileSync(process.argv[tableArg + 1], 'utf8')) } : SHIPPED;

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
  if (!ok) failed++;
}
/**
 * A check of how hard or how long the flight is, made for the numbers as they are. Numbers changed on purpose
 * may fail one: that says the flight plays differently now, not that anything is broken.
 */
let felt = 0;
function feel(name, ok, detail = '') {
  if (!ok) felt++;
  check(`(feel) ${name}`, ok, detail);
}

const DT = 1 / 60;
const [W, H] = CFG.LANE;
/** The same small generator the game seeds its streams with (src/core/rng.ts). */
function stream(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hands = (o = {}) => ({ steerX: 0, steerY: 0, point: false, pointX: 0, pointY: 0, ...o });
const events = (sim, type) => sim.events.slice(0, sim.eventCount).filter((e) => e.type === type);
const pct = (k) => `${(100 * k).toFixed(0)}%`;
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
/** The free room between a rock and the ship at (x, y), as the rules measure it: less than nothing is a hit. */
const roomAt = (x, y, rx, ry, radius) => Math.hypot(Math.max(0, Math.abs(rx - x) - CFG.SHIP.HALF_WIDTH), ry - y) - radius - CFG.SHIP.RADIUS;

/** A sim already in flight, with an empty sky when `clear` (one rock can then be put where a check wants it). */
function flying(seed = 1, extra = {}, clear = false) {
  const sim = new ApproachSim({ ...CFG, ...extra }, stream(seed));
  while (sim.phase === 'intro') sim.step(DT, hands());
  if (clear) for (const r of sim.rocks) r.alive = false;
  return sim;
}
/** Puts one rock dead ahead of the ship, `ahead` metres off. */
function putRock(sim, ahead, off = 0, radius = 3) {
  const r = sim.rocks.find((x) => !x.alive);
  Object.assign(r, { alive: true, x: sim.x + off, y: sim.y, z: ahead, vx: 0, vy: 0, radius, seed: 0.5, age: 1, struck: false, passed: false });
  return r;
}

// ---------------------------------------------------------------- the pilots
/**
 * A person, roughly: looks `sight` seconds ahead, decides again every `react` seconds from what they saw that
 * long ago, and is `noise` metres out. With keys they hold a key until they are about there; with a mouse
 * they point.
 */
function person({ sight, react, noise, keys }, rand) {
  let target = [0, 0];
  let next = 0;
  let seen = null;
  const worst = (sim, x, y, from, to) => {
    let w = 9;
    for (const r of sim.rocks) {
      if (!r.alive || r.struck || r.passed) continue;
      const s = r.z / sim.speed;
      if (s >= from && s <= to) w = Math.min(w, roomAt(x, y, r.x + r.vx * s, r.y + r.vy * s, r.radius * CFG.ROCK_HIT));
    }
    return w;
  };
  return (sim, h) => {
    if (sim.time >= next) {
      next = sim.time + react;
      if (seen) target = seen;
      let best = -Infinity;
      let at = target;
      for (let i = 0; i < 60; i++) {
        const x = i === 0 ? sim.x : (rand() * 2 - 1) * W;
        const y = i === 0 ? sim.y : (rand() * 2 - 1) * H;
        const far = Math.hypot(x - sim.x, y - sim.y);
        const score = Math.min(1.6, worst(sim, x, y, 0.05, 0.75)) * 3 + Math.min(1.2, worst(sim, x, y, 0.75, sight)) - far * 0.09 - (far / CFG.STEER_SPEED > 0.6 ? 1 : 0);
        if (score > best) {
          best = score;
          at = [x, y];
        }
      }
      seen = [at[0] + (rand() - 0.5) * 2 * noise, at[1] + (rand() - 0.5) * 2 * noise];
    }
    const dx = target[0] - sim.x;
    const dy = target[1] - sim.y;
    h.point = !keys;
    h.pointX = target[0];
    h.pointY = target[1];
    h.steerX = keys && Math.abs(dx) > 1.2 ? Math.sign(dx) : 0;
    h.steerY = keys && Math.abs(dy) > 0.9 ? Math.sign(dy) : 0;
  };
}
const PILOTS = {
  'hands off': () => () => {},
  'held in a corner': () => (_sim, h) => Object.assign(h, { steerX: 1, steerY: 1 }),
  'round and round': () => (sim, h) => Object.assign(h, { point: true, pointX: Math.cos(sim.time * 1.3) * W * 0.7, pointY: Math.sin(sim.time * 1.3) * H * 0.7 }),
  beginner: (rand) => person({ sight: 1.1, react: 0.38, noise: 1.6, keys: true }, rand),
  average: (rand) => person({ sight: 1.4, react: 0.28, noise: 1.0, keys: true }, rand),
  'average, mouse': (rand) => person({ sight: 1.4, react: 0.28, noise: 1.0, keys: false }, rand),
  /** ORION's guidance on: the middle of the next ring, as a beginner would make for it. */
  rings: (rand) => {
    let at = [0, 0];
    let next = 0;
    return (sim, h) => {
      if (sim.time >= next) {
        next = sim.time + 0.38;
        const g = sim.nextGap();
        if (g) at = [g.x + (rand() - 0.5) * 2 * 1.6, g.y + (rand() - 0.5) * 2 * 1.6];
      }
      h.steerX = Math.abs(at[0] - sim.x) > 1.2 ? Math.sign(at[0] - sim.x) : 0;
      h.steerY = Math.abs(at[1] - sim.y) > 0.9 ? Math.sign(at[1] - sim.y) : 0;
    };
  },
  /** From one gap to the next, but not before the last group has gone by the whole of the ship. */
  'gap to gap': () => (sim, h) => {
    const g = sim.nextGap();
    const beside = sim.rocks.some((r) => r.alive && !r.passed && r.z < CFG.SHIP.HALF_LENGTH + r.radius);
    if (g && !(beside && h.point)) Object.assign(h, { point: true, pointX: g.x, pointY: g.y });
  },
};
/** Flies one flight, begun again whenever it is lost, for `limit` seconds at most. */
function fly(pilot, seed, { extra = {}, limit = 300, each = null } = {}) {
  const sim = new ApproachSim({ ...CFG, ...extra }, stream(seed));
  const h = hands();
  const steer = PILOTS[pilot](stream(seed ^ 0x5bd1));
  let most = 0;
  let firstTry = null;
  while (sim.phase !== 'arrived' && sim.time < limit) {
    if (sim.phase === 'down') {
      firstTry ??= { arrived: false, hits: sim.hits, at: sim.progress };
      // Refused until DOWN_SECONDS is up, as a player's first press may be.
      sim.again();
    }
    steer(sim, h);
    sim.step(DT, h);
    each?.(sim);
    most = Math.max(most, sim.rocks.filter((r) => r.alive).length);
  }
  firstTry ??= { arrived: sim.phase === 'arrived', hits: sim.hits, at: sim.progress };
  return { arrived: sim.phase === 'arrived', restarts: sim.restarts, seconds: sim.time, most, firstTry };
}
const SEEDS = Array.from({ length: 40 }, (_, i) => 0x51ab + i * 7919);
const all = (pilot, o) => SEEDS.map((seed) => fly(pilot, seed, o));

// ---------------------------------------------------------------- it starts manageable, and gets harder
{
  const up = { SPEED: 'the rocks come faster', ROCKS: 'more of them', ROCK_SIZE: 'bigger ones', DRIFT: 'they drift more', GAP_MOVE: 'each gap is further from the last' };
  const down = { GROUP_SECONDS: 'the groups come closer together', GAP: 'the gaps are narrower' };
  for (const [key, what] of Object.entries(up)) feel(`toward Kethra ${what} (${key})`, CFG[key][1] > CFG[key][0], CFG[key].join(' to '));
  for (const [key, what] of Object.entries(down)) feel(`toward Kethra ${what} (${key})`, CFG[key][1] < CFG[key][0], CFG[key].join(' to '));

  // The same said by the flight itself: rocks met, and hits to a ship that sits still, by thirds of the time there are rocks.
  const third = [0, 1, 2].map(() => ({ rocks: 0, seconds: 0, hits: 0 }));
  const rocky = CFG.SECONDS - CFG.FIRST_SECONDS - CFG.CLEAR_SECONDS;
  const part = (sim) => third[Math.floor(((sim.phaseTime - CFG.FIRST_SECONDS) / rocky) * 3)] ?? { rocks: 0, seconds: 0, hits: 0 };
  for (const seed of SEEDS) {
    let passed = 0;
    fly('hands off', seed, {
      extra: { HITS: 1e9 },
      each(sim) {
        const t = part(sim);
        if (sim.phase === 'flight') t.seconds += DT;
        const now = sim.rocks.filter((r) => r.alive && r.passed).length;
        t.rocks += Math.max(0, now - passed);
        passed = now;
        t.hits += events(sim, 'hit').length;
      },
    });
  }
  const rate = third.map((t) => t.rocks / t.seconds);
  const hurt = third.map((t) => t.hits / t.seconds);
  feel('more rocks go by a second in each third of the flight than in the one before', rate[0] < rate[1] && rate[1] < rate[2], rate.map((r) => r.toFixed(1)).join(' < '));
  feel('the last third is at least three times as thick with them as the first', rate[2] > rate[0] * 3, `${(rate[2] / rate[0]).toFixed(1)} times`);
  feel('and it hurts more to sit still in it', hurt[0] < hurt[1] && hurt[1] < hurt[2], hurt.map((r) => `${(r * 10).toFixed(1)} hits in 10 s`).join(', '));
}

// ---------------------------------------------------------------- how long it is
{
  const sim = new ApproachSim(CFG, stream(3));
  let first = null;
  while (sim.phase !== 'arrived') {
    const g = sim.nextGap();
    sim.step(DT, g ? hands({ point: true, pointX: g.x, pointY: g.y }) : hands());
    if (first === null && sim.rocks.some((r) => r.alive && r.z < 0)) first = sim.time - CFG.INTRO_SECONDS;
  }
  check('a flight that is not begun again takes the look at the ship and SECONDS, no more', Math.abs(sim.time - CFG.INTRO_SECONDS - CFG.SECONDS) < 0.1, `${sim.time.toFixed(1)} s`);
  check('nothing comes until the player has had a moment to steer', first === null || first >= CFG.FIRST_SECONDS - 0.1, first === null ? 'nothing comes at all' : `first rock past the ship ${first.toFixed(1)} s after setting off`);
  const whole = CFG.INTRO_SECONDS + CFG.SECONDS + CFG.ARRIVE_SECONDS;
  feel('with its beginning and its end it is about the 45 s the brief gives it: from 35 to 47, so that the run still ends inside 4:30', whole >= 35 && whole <= 47, `${whole.toFixed(1)} s`);
}

// ---------------------------------------------------------------- there is always a gap
{
  /** Seconds between two looks, and metres between two squares, of the search. */
  const STEP = 1 / 20;
  const SQ = Math.min(0.5, CFG.STEER_SPEED * 0.5 * STEP);
  /** The share of its top speed the ship is taken to slide at: what the rules count on, the time it needs to get going taken off. */
  const SHARE = Math.max(0.5, 0.6 - CFG.STEER_RESPONSE);
  /**
   * Flies each of `flights` ([pilot, seed]) with APPROACH's numbers changed by `extra`, and searches the lane
   * backwards from the end of each, the ship sliding at `share` of its top speed. Returns how many groups went
   * by, the least of the lane that still had a way through after one had, and whether all of it had one at the start.
   * What comes up short on squares of SQ is looked at again on squares half the size, which take four times as long.
   */
  const search = (flights, extra, share) => {
    const coarse = searchOn(SQ, flights, extra, share);
    return coarse.worst === 1 && coarse.open ? coarse : searchOn(SQ / 2, flights, extra, share);
  };
  const searchOn = (SQ, flights, extra, share) => {
    const cols = Math.round((2 * W) / SQ) + 1;
    const rows = Math.round((2 * H) / SQ) + 1;
    const slide = CFG.STEER_SPEED * share * STEP;
    const reach = Math.max(1, Math.floor(slide / SQ + 1e-9));
    const disc = [];
    for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) if (Math.hypot(i, j) * SQ <= slide + 1e-6) disc.push([i, j]);
    const found = { groups: 0, worst: 1, open: true };
    for (const [pilot, seed] of flights) {
      const frames = [];
      let n = 0;
      fly(pilot, seed, {
        extra: { ...extra, HITS: 1e9 },
        each(sim) {
          if (sim.phase !== 'flight' || n++ % 3) return;
          const across = [];
          for (const r of sim.rocks) {
            if (!r.alive || r.struck) continue;
            const beyond = Math.max(0, Math.abs(r.z) - CFG.SHIP.HALF_LENGTH);
            const radius = r.radius * CFG.ROCK_HIT;
            if (beyond < radius) across.push([r.x, r.y, Math.sqrt(radius * radius - beyond * beyond)]);
          }
          frames.push(across);
        },
      });
      let safe = new Uint8Array(cols * rows).fill(1);
      for (let f = frames.length - 1; f >= 0; f--) {
        const now = new Uint8Array(cols * rows);
        let open = 0;
        let count = 0;
        for (let j = 0; j < rows; j++) {
          for (let i = 0; i < cols; i++) {
            const x = -W + i * SQ;
            const y = -H + j * SQ;
            if (frames[f].some(([rx, ry, radius]) => roomAt(x, y, rx, ry, radius) < 0)) continue;
            open++;
            for (const [di, dj] of disc) {
              const a = i + di;
              const b = j + dj;
              if (a < 0 || b < 0 || a >= cols || b >= rows || !safe[b * cols + a]) continue;
              now[j * cols + i] = 1;
              count++;
              break;
            }
          }
        }
        // A group has just gone by: from anywhere in the lane there has to be a way through all that is still to come.
        if (f > 0 && frames[f].length === 0 && frames[f - 1].length > 0) {
          found.groups++;
          found.worst = Math.min(found.worst, count / open);
        }
        safe = now;
      }
      found.open &&= safe.every((s) => s === 1);
    }
    return found;
  };
  const deals = (pilots, n) => pilots.flatMap((pilot) => SEEDS.slice(0, n).map((seed) => [pilot, seed]));
  const flights = deals(['gap to gap', 'hands off', 'average'], 7);
  const got = search(flights, {}, SHARE);
  check('from everywhere in the lane there is a way through all the rocks still to come, whenever a group has gone by', got.worst === 1, `${flights.length} flights, ${got.groups} groups, the ship sliding at ${pct(SHARE)} of its top speed: ${pct(got.worst)} of the lane at the worst`);
  check('and from everywhere in it at the start', got.open);
  // The promise is not the table's but the rules': with numbers nobody could fly, it is the rocks that go short.
  const brutal = { ROCKS: [4, 12], GROUP_SECONDS: [1, 0.7], SPEED: [70, 120], ROCK_SIZE: [3, 4.4], MAX_ROCKS: 200 };
  const hard = search(deals(['gap to gap', 'average'], 5), brutal, SHARE);
  check('the ship is as quick as that was proved for: STEER_SPEED 16 or more, STEER_RESPONSE 0.12 or less', CFG.STEER_SPEED >= 16 && CFG.STEER_RESPONSE <= 0.12, `${CFG.STEER_SPEED} m/s in ${CFG.STEER_RESPONSE} s`);
  check('and so there would be with the numbers made far harder than these', hard.worst === 1 && hard.open, `${brutal.ROCKS[1]} rocks a group, ${brutal.GROUP_SECONDS[1]} s apart, at ${brutal.SPEED[1]} m/s: ${hard.groups} groups, ${pct(hard.worst)} of the lane at the worst`);

  const best = all('gap to gap');
  check('a pilot who goes from gap to gap is never touched, on every seed', best.every((r) => r.arrived && r.restarts === 0 && r.firstTry.hits === 0), `${best.length} flights`);
  // Every gap is as wide as it says: measured as the group reaches the ship.
  let narrowest = Infinity;
  for (const seed of SEEDS.slice(0, 12)) {
    let last = null;
    fly('gap to gap', seed, {
      each(sim) {
        const g = sim.nextGap();
        if (last && g !== last.g && sim.phase === 'flight') {
          for (const r of sim.rocks) if (r.alive && Math.abs(r.z) < 2) narrowest = Math.min(narrowest, roomAt(last.x, last.y, r.x, r.y, r.radius) - CFG.GAP[1]);
        }
        last = g ? { g, x: g.x, y: g.y } : null;
      },
    });
  }
  check('and a gap leaves the ship what it promises on every side (GAP)', narrowest > -0.2, `the tightest had ${(narrowest + CFG.GAP[1]).toFixed(1)} m clear, ${CFG.GAP[1]} promised at the narrowest`);
}

// ---------------------------------------------------------------- it has to be steered, and can be
{
  for (const pilot of ['hands off', 'held in a corner', 'round and round']) {
    const runs = SEEDS.map((seed) => fly(pilot, seed, { limit: CFG.INTRO_SECONDS + CFG.SECONDS + 1 }));
    const through = runs.filter((r) => r.firstTry.arrived).length;
    const most = pilot === 'round and round' ? 0.25 : 0;
    feel(`${pilot} does not get to Kethra`, through <= SEEDS.length * most, `${through} of ${SEEDS.length} did on the first try, lost ${pct(median(runs.map((r) => r.firstTry.at)))} of the way there`);
  }
  const say = (runs) => `${pct(runs.filter((r) => r.firstTry.arrived).length / runs.length)} on the first try, ${median(runs.map((r) => r.firstTry.hits))} hits, ${pct(runs.filter((r) => r.firstTry.arrived && r.firstTry.hits === 0).length / runs.length)} untouched; ${Math.max(...runs.map((r) => r.restarts))} starts again at most`;
  const beginner = all('beginner');
  feel('a slow beginner on the keys gets there on the first try more often than not', beginner.filter((r) => r.firstTry.arrived).length > SEEDS.length / 2, say(beginner));
  feel('and always in the end', beginner.every((r) => r.arrived && r.restarts <= 6));
  for (const pilot of ['average', 'average, mouse']) {
    const runs = all(pilot);
    feel(`an average player ${pilot.includes('mouse') ? 'with a mouse' : 'on the keys'} nearly always does`, runs.filter((r) => r.firstTry.arrived).length >= SEEDS.length * 0.9, say(runs));
    feel('and may do it without a scratch', runs.filter((r) => r.firstTry.arrived && r.firstTry.hits === 0).length >= SEEDS.length * 0.25);
  }
  const rings = all('rings');
  feel('ORION’s rings are worth having: the same beginner making for them is hit less', rings.reduce((s, r) => s + r.firstTry.hits, 0) < beginner.reduce((s, r) => s + r.firstTry.hits, 0) * 0.6 && rings.filter((r) => r.firstTry.arrived).length >= SEEDS.length * 0.95, say(rings));
  const most = Math.max(...beginner.map((r) => r.most), ...rings.map((r) => r.most));
  check(`never as many as ${CFG.MAX_ROCKS} rocks at once, so none is ever left out (MAX_ROCKS)`, most < CFG.MAX_ROCKS, `most: ${most}`);
}

// ---------------------------------------------------------------- a hit
{
  // With hits enough for two, whatever HITS is.
  const whole = Math.max(3, CFG.HITS);
  const sim = flying(5, { HITS: whole }, true);
  const rock = putRock(sim, 12);
  let at = null;
  for (let i = 0; i < 60 && !at; i++) {
    sim.step(DT, hands());
    at = events(sim, 'hit')[0] ?? null;
  }
  check('a rock that meets the ship hits it, and the hull is one worse', !!at && sim.hull === whole - 1 && sim.hits === 1 && rock.struck);
  check('it is told where, for the sparks', at !== null && Math.abs(at.x - rock.x) < 1 && at.radius === rock.radius);
  check('the ship is thrown off it', Math.hypot(sim.vx, sim.vy) >= CFG.KNOCK * 0.5, `${Math.hypot(sim.vx, sim.vy).toFixed(1)} m/s`);
  // Nothing more for SAFE_SECONDS, whatever comes.
  let hits = 0;
  let since = 0;
  while (hits === 0 && since < 5) {
    if (!sim.rocks.some((r) => r.alive && !r.struck && r.z > -1 && r.z < 6)) putRock(sim, 5);
    sim.step(DT, hands());
    since += DT;
    hits += events(sim, 'hit').length;
  }
  check(`nothing can hurt it again for SAFE_SECONDS (${CFG.SAFE_SECONDS} s)`, since >= CFG.SAFE_SECONDS - DT && since < CFG.SAFE_SECONDS + 0.3, `the next hit came after ${since.toFixed(2)} s in the thick of them`);

  const miss = flying(5, {}, true);
  const wide = CFG.SHIP.HALF_WIDTH + CFG.SHIP.RADIUS + 3 * CFG.ROCK_HIT;
  putRock(miss, 12, wide + Math.min(0.3, CFG.NEAR / 2));
  let near = 0;
  for (let t = 0; t < 25 / miss.speed; t += DT) {
    miss.step(DT, hands());
    near += events(miss, 'near').length;
  }
  check('one that only just goes by does not, and is heard', miss.hits === 0 && near === (CFG.NEAR > 0 ? 1 : 0));
}

// ---------------------------------------------------------------- too many, and again
{
  // One rock after another put in its way: how many the flight itself would have sent is not the point.
  const sim = flying(9);
  while (sim.phase === 'flight') {
    sim.safeLeft = 0;
    if (!sim.rocks.some((r) => r.alive && !r.struck && r.z > -1 && r.z < 6)) putRock(sim, 5);
    sim.step(DT, hands());
  }
  check(`${CFG.HITS} hits lose the ship`, sim.phase === 'down' && sim.hull === 0 && sim.hits === CFG.HITS && events(sim, 'down').length === 1);
  if (CFG.DOWN_SECONDS > 0) sim.again();
  const early = sim.phase;
  let waited = 0;
  while (!sim.mayRetry) {
    sim.step(DT, hands({ steerX: 1 }));
    waited += DT;
  }
  check(`the player may not begin again for DOWN_SECONDS (${CFG.DOWN_SECONDS} s), so a key held at the time does not`, early === 'down' && Math.abs(waited - CFG.DOWN_SECONDS) < 0.05, `offered after ${waited.toFixed(2)} s`);
  const lay = [sim.x, sim.y];
  for (let i = 0; i < 30; i++) sim.step(DT, hands({ steerX: 1, steerY: 1 }));
  check('nothing the player does moves a lost ship', sim.x === lay[0] && sim.y === lay[1]);
  sim.again();
  check('begun again, nothing of the lost try is left: a whole hull, the start of the way, the middle of the lane', sim.phase === 'flight' && sim.hull === CFG.HITS && sim.progress === 0 && sim.x === 0 && sim.y === 0 && sim.vx === 0 && sim.safeLeft === 0);
  check('and no rock nearer than the first of a new flight', sim.rocks.filter((r) => r.alive).every((r) => r.z > CFG.SPEED[0] * CFG.FIRST_SECONDS * 0.5));
  check('the record keeps every hit taken', sim.hits === CFG.HITS && sim.restarts === 1);
  const before = sim.restarts;
  sim.again();
  check('a second press does not begin it twice', sim.restarts === before);

  const slow = [];
  for (let i = 0; i < 12; i++) {
    slow.push(sim.ease);
    sim.fail();
    while (!sim.mayRetry) sim.step(DT, hands());
    sim.again();
  }
  // The first of them is after one loss: the one above.
  check(`it comes no slower until it has been lost ${CFG.EASE_AFTER} times`, slow.every((e, i) => i + 1 >= CFG.EASE_AFTER || e === Math.max(1, CFG.EASE_MOST)), slow.map((e) => e.toFixed(2)).join(' '));
  check(`then at EASE (${CFG.EASE}) of its pace with each loss, and never below EASE_MOST (${CFG.EASE_MOST})`, slow.every((e, i) => i + 1 < CFG.EASE_AFTER || Math.abs(e - Math.max(CFG.EASE_MOST, CFG.EASE ** (i + 2 - CFG.EASE_AFTER))) < 1e-9));
}

// ---------------------------------------------------------------- the hands
{
  const run = (o, seconds, from = [0, 0], step = DT) => {
    const sim = flying(2, { HITS: 1e9 }, true);
    sim.x = from[0];
    sim.y = from[1];
    let peak = 0;
    let over = 0;
    for (let t = 0; t < seconds - 1e-9; t += step) {
      for (const r of sim.rocks) r.alive = false;
      sim.step(step, hands(o));
      peak = Math.max(peak, Math.hypot(sim.vx, sim.vy));
      over = Math.max(over, sim.x);
    }
    return { sim, peak, over };
  };
  const right = run({ steerX: 1 }, 0.25, [-10, 0]);
  check('a key is answered at once: half its top speed inside a tenth of a second', run({ steerX: 1 }, 0.1).sim.vx > CFG.STEER_SPEED * 0.5);
  const both = run({ steerX: 1, steerY: 1 }, 0.4, [-10, -7]);
  check('two keys go no faster than one', both.peak <= CFG.STEER_SPEED + 1e-6 && both.peak > CFG.STEER_SPEED * 0.9 && right.peak <= CFG.STEER_SPEED);
  check('up is up, and right is right', run({ steerY: 1 }, 0.2).sim.y > 0 && run({ steerX: 1 }, 0.2).sim.x > 0);
  // To cross the 8 m, and then to come to rest: a ship that is slower to answer takes longer over it.
  const settle = 8 / CFG.STEER_SPEED + 10 * CFG.STEER_RESPONSE;
  const point = run({ point: true, pointX: 8, pointY: 0 }, settle);
  check('the ship goes to where the mouse points, and stays there', Math.abs(point.sim.x - 8) < 0.1 && Math.abs(point.sim.vx) < 0.5, `${point.sim.x.toFixed(2)} of 8 m in ${settle.toFixed(2)} s`);
  feel('and hardly swings past it', point.over < 8 * 1.05, `${((point.over / 8 - 1) * 100).toFixed(1)}% past`);
  const edge = run({ steerX: 1, steerY: 1 }, 3).sim;
  check('it cannot leave the lane', edge.x === W && edge.y === H && edge.vx === 0 && edge.vy === 0);
  const key = run({ steerX: 1, point: true, pointX: -W, pointY: 0 }, 0.3).sim;
  check('a key held has it, whatever the mouse says', key.x > 0);
  const slow = run({ steerX: 1, steerY: 0.5 }, 0.5, [-14, -6], 1 / 20).sim;
  const fast = run({ steerX: 1, steerY: 0.5 }, 0.5, [-14, -6], 1 / 60).sim;
  check('a slow computer flies the same ship as a fast one', Math.hypot(slow.x - fast.x, slow.y - fast.y) < 0.02, `${Math.hypot(slow.x - fast.x, slow.y - fast.y).toFixed(4)} m apart after half a second at 20 and 60 frames a second`);
}

// ---------------------------------------------------------------- the mark on the rock to dodge
{
  const sim = flying(4, {}, true);
  const rock = putRock(sim, sim.speed * CFG.WARN_SECONDS * 1.2);
  // The one rock, and no others.
  const step = (h) => {
    sim.step(DT, h);
    for (const r of sim.rocks) if (r !== rock) r.alive = false;
  };
  step(hands());
  const far = sim.threat();
  while (rock.z > sim.speed * CFG.WARN_SECONDS * 0.95) step(hands());
  const at = sim.threat();
  check(`the rock that will hit the ship where it is is known WARN_SECONDS (${CFG.WARN_SECONDS} s) ahead, and no sooner`, far === -1 && at >= 0);
  for (let i = 0; i < 30; i++) step(hands({ steerX: 1 }));
  check('and is not marked once the ship is out of its way', sim.threat() === -1);
}

// ---------------------------------------------------------------- Kethra
{
  const sim = flying(6);
  let arrivals = 0;
  let last = 0;
  let back = false;
  while (sim.phase === 'flight') {
    const g = sim.nextGap();
    sim.step(DT, g ? hands({ point: true, pointX: g.x, pointY: g.y }) : hands());
    if (sim.progress < last) back = true;
    last = sim.progress;
    arrivals += events(sim, 'arrived').length;
  }
  check('the way there only ever gets shorter, and ends at Kethra', !back && sim.progress === 1 && sim.phase === 'arrived');
  check('which is told once', arrivals === 1);
  const hull = sim.hull;
  putRock(sim, 2);
  for (let i = 0; i < 120; i++) sim.step(DT, hands());
  check('nothing can touch the ship after that', sim.hull === hull && sim.eventCount === 0);
  sim.fail();
  sim.again();
  check('and it cannot be lost, or begun again', sim.phase === 'arrived' && sim.progress === 1);
  const sliding = flying(6, { HITS: 1e9 });
  while (sliding.phase === 'flight') sliding.step(DT, hands({ steerX: Math.sign(Math.sin(sliding.time * 2)), steerY: 1 }));
  const speed = Math.hypot(sliding.vx, sliding.vy);
  sliding.step(DT, hands({ steerX: 1 }));
  const after = Math.hypot(sliding.vx, sliding.vy);
  for (let i = 0; i < 60; i++) sliding.step(DT, hands({ steerX: 1, steerY: 1 }));
  check('however it was being steered, its slide dies away there, not in one step, and it is at rest within a second', speed > 1 && after > speed * 0.6 && after < speed && Math.hypot(sliding.vx, sliding.vy) < 0.01, `${speed.toFixed(1)}, then ${after.toFixed(1)} m/s`);
  const crowded = flying(6, { HITS: 1e9, GROUP_SECONDS: [0, 0], CLEAR_SECONDS: 0 });
  while (crowded.phase === 'flight') crowded.step(DT, hands());
  check('groups asked for with no time between them come to an end too', crowded.phase === 'arrived');
}

// ---------------------------------------------------------------- what the numbers promise each other
{
  // A hit throws the ship: which way, when the rock is off to one side.
  for (const side of [-1, 1]) {
    const sim = flying(5, {}, true);
    const rock = putRock(sim, 12, side * 3);
    while (sim.hits === 0 && sim.time < 20) sim.step(DT, hands());
    check(`met on its ${side < 0 ? 'left' : 'right'}, the ship is thrown to the other side at KNOCK, and the rock the other way`, Math.abs(sim.vx + side * CFG.KNOCK) < 0.5 && (CFG.KNOCK === 0 || Math.sign(rock.vx) === side), `${sim.vx.toFixed(1)} m/s`);
    const z = rock.z;
    for (let i = 0; i < 10; i++) sim.step(DT, hands());
    check('and the rock goes on by: it does not vanish', rock.alive && rock.struck && rock.z < z);
  }

  // To get going, and then across the largest rock there is from dead centre to clear of it.
  const dodge = (2 * CFG.STEER_RESPONSE) + (CFG.ROCK_SIZE[1] * 1.4 * CFG.ROCK_HIT + CFG.SHIP.HALF_WIDTH + CFG.SHIP.RADIUS) / CFG.STEER_SPEED;
  feel('SAFE_SECONDS is time enough to steer out from under the largest rock there is, twice over: one hit does not make the next', CFG.SAFE_SECONDS > dodge * 2, `${CFG.SAFE_SECONDS} s, ${dodge.toFixed(2)} s to get out from under one`);

  // None in the last of the way.
  let last = 0;
  for (const seed of SEEDS.slice(0, 12)) {
    fly('gap to gap', seed, {
      each(sim) {
        if (sim.phase === 'flight' && sim.rocks.some((r) => r.alive && !r.passed && Math.abs(r.z) < 2)) last = Math.max(last, sim.phaseTime);
      },
    });
  }
  check(`the last of the rocks is by CLEAR_SECONDS (${CFG.CLEAR_SECONDS}) before Kethra`, last <= CFG.SECONDS - CFG.CLEAR_SECONDS + 0.1, last ? `${(CFG.SECONDS - last).toFixed(1)} s before it` : 'there are none');

  // However fast rocks are asked to drift, a gap may not close on a ship on its way through it.
  let most = 0;
  for (const seed of SEEDS.slice(0, 8)) {
    const met = new Map();
    fly('gap to gap', seed, {
      extra: { DRIFT: [30, 30], HITS: 1e9 },
      each(sim) {
        for (const r of sim.rocks) {
          if (!r.alive || r.struck || Math.abs(r.z) > CFG.SHIP.HALF_LENGTH + r.radius * CFG.ROCK_HIT) met.delete(r);
          else if (!met.has(r)) met.set(r, [r.x, r.y]);
          else most = Math.max(most, Math.hypot(r.x - met.get(r)[0], r.y - met.get(r)[1]));
        }
      },
    });
  }
  check('no rock drifts more than 1.2 m while it goes by the ship, though DRIFT were 30 m/s', most < 1.25, `${most.toFixed(2)} m at the most`);
  // The first gap may be no further off than the ship can be in the time there is before it.
  const soon = SEEDS.slice(0, 12).map((seed) => flying(seed, { FIRST_SECONDS: 0.6, GAP_MOVE: [18, 18] }).nextGap());
  check('the first gap is within reach when it comes early', soon.every((g) => g && Math.hypot(g.x, g.y) <= CFG.STEER_SPEED * 0.6), `${Math.max(...soon.map((g) => (g ? Math.hypot(g.x, g.y) : NaN))).toFixed(1)} m away at the most, 0.6 s after setting off`);

  // Two in a line: the nearer is the one to mark.
  const line = flying(4, {}, true);
  putRock(line, line.speed * CFG.WARN_SECONDS * 0.9);
  const first = putRock(line, line.speed * CFG.WARN_SECONDS * 0.5);
  check('of two rocks in a line, the nearer is marked', line.rocks[line.threat()] === first);
}
{
  // A flight lost half way in and begun again, beside one that was never flown, dealt the same rocks: step for
  // step the same, or something of the lost try is still about.
  const even = { ...CFG, EASE: 1, EASE_MOST: 1 };
  let deal = stream(1);
  const lost = new ApproachSim(even, () => deal());
  while (lost.progress < 0.5) {
    lost.safeLeft = 1;
    lost.step(DT, hands({ steerX: Math.sin(lost.time), steerY: Math.cos(lost.time * 0.7) }));
  }
  lost.fail();
  while (!lost.mayRetry) lost.step(DT, hands());
  deal = stream(77);
  lost.again();
  const fresh = new ApproachSim({ ...even, INTRO_SECONDS: 0 }, stream(77));
  fresh.step(DT, hands());
  const all = (s) => JSON.stringify([s.phase, s.x, s.y, s.vx, s.vy, s.progress, s.speed, s.hull, s.safeLeft, s.rocks.filter((r) => r.alive), s.gaps.filter((g) => g.alive)]);
  let same = 0;
  while (fresh.phase === 'flight' && all(lost) === all(fresh)) {
    same++;
    const h = hands({ steerX: Math.sin(same / 40), steerY: Math.cos(same / 70) });
    lost.step(DT, h);
    fresh.step(DT, h);
  }
  check('begun again, it is step for step the flight a new game would have had', fresh.phase !== 'flight' && all(lost) === all(fresh), `${same} steps the same${fresh.phase === 'flight' ? ', then not' : `, to the ${fresh.phase === 'arrived' ? 'end' : 'last hit'}`}`);
}
{
  // Nothing to shoot with, in the flight's own code either (its comments may say so).
  const dir = new URL('../src/ship/approach/', import.meta.url);
  const GUN = /\b(lasers?|guns?|gunner|turrets?|shoots?|shooting|fir(?:e|es|ed|ing)|aim(?:s|ed|ing)?|beams?|bullets?|weapons?|barrels?|zap)\b/i;
  const found = readdirSync(dir).flatMap((f) => readFileSync(new URL(f, dir), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').split('\n').filter((line) => GUN.test(line)).map((line) => `${f}: ${line.trim()}`));
  check('there is nothing to shoot with', found.length === 0, found.slice(0, 3).join(' | '));
  // A number that nothing reads does nothing when it is changed.
  const code = readdirSync(dir).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(new URL(f, dir), 'utf8').replace(/export interface \w+Config \{[\s\S]*?\n\}/g, '')).join('\n');
  const idle = Object.keys(SHIPPED).filter((key) => !new RegExp(`\\b${key}\\b`).test(code));
  check('every number in APPROACH is one the flight reads', idle.length === 0, idle.join(', '));
}

console.log(failed ? `\n${failed} failed${felt ? `, ${felt} of them (feel): the flight plays differently now` : ''}` : '\nAll passed');
process.exit(failed ? 1 : 0);
