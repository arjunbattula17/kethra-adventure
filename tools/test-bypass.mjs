// Unit test of the rules of Bypass, the hotwire box beside each door (src/ship/bypass/rules.ts),
// against what the redesign's brief promises the player (its §5.2, and §8 for the Engineering
// stat; DECISIONS D-44). Each check is named after the rule it enforces. The numbers are the
// shipped ones: BYPASS is read from src/content/tuning.ts, so retuning a door retunes this test.
// Loads the TypeScript straight into Node (type stripping, Node 23.6+); no browser. The panel that
// draws these rules is played with the mouse and keyboard by tools/test-wake-flow.mjs.
//
//   node tools/test-bypass.mjs
import { BypassGame, bypassConfig, seededRandom } from '../src/ship/bypass/rules.ts';
import { BYPASS } from '../src/content/tuning.ts';

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
  if (!ok) failed++;
}
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

const STEP = 1 / 240;
const make = (door, engineering = 1, seed = 0x51ab) => new BypassGame(bypassConfig(BYPASS, door, engineering, seededRandom(seed)));
/** Runs the clock `seconds` on. */
function run(game, seconds) {
  for (let left = seconds; left > 1e-9; left -= STEP) game.tick(Math.min(STEP, left));
}
/** Runs the clock until the marker is inside (or outside) the green band; false if it never is. */
function waitFor(game, inside) {
  for (let i = 0; i < 240 * 20; i++) {
    const [from, to] = game.bandRange;
    // A margin of a step either side, so the spark is not asked for on the band's very edge.
    const margin = STEP / game.crossingSeconds;
    const isIn = game.marker >= from + margin && game.marker <= to - margin;
    const isOut = game.marker < from - margin || game.marker > to + margin;
    if (inside ? isIn : isOut) return true;
    game.tick(STEP);
  }
  return false;
}
/** A spark a player means: the last one has recharged, and the marker is where they want it. */
const hit = (game) => (run(game, BYPASS.RECHARGE), waitFor(game, true) ? game.spark() : 'never-in-band');
/** How far outside the green band the marker is, in seconds of its travel; zero inside it. */
function offBand(game) {
  const [from, to] = game.bandRange;
  const at = game.marker;
  return (at < from ? from - at : at > to ? at - to : 0) * game.crossingSeconds;
}
/** Runs the clock until `test` holds; false if it never does. */
function waitUntil(game, test) {
  for (let i = 0; i < 240 * 20; i++) {
    if (test()) return true;
    game.tick(STEP);
  }
  return false;
}
/**
 * A miss by someone watching the needle: just early or just late, inside BYPASS.NEAR_MISS of the
 * band. This is the miss §5.2 speaks of; one made further off is a trip (D-54, below).
 */
const miss = (game) => (run(game, BYPASS.RECHARGE), waitUntil(game, () => offBand(game) > 2 * STEP && offBand(game) < BYPASS.NEAR_MISS - 2 * STEP) ? game.spark() : 'never-near-the-band');
/** A spark with the needle nowhere near the green: further off than BYPASS.NEAR_MISS. */
const far = (game) => (run(game, BYPASS.RECHARGE), waitUntil(game, () => offBand(game) > BYPASS.NEAR_MISS + 2 * STEP) ? game.spark() : 'never-far-from-the-band');

for (const door of ['A', 'B']) {
  const tune = BYPASS[door];
  const live = tune.volts.indexOf(BYPASS.TARGET_VOLTS);
  const tag = `door ${door}`;

  // ---------------------------------------------------------------- the box as the brief lists it
  {
    // Door A's parts are the reference picture's (D-46): lock solenoid 12 V, door motor 48 V, frame
    // lamp 24 V, door display 5 V. The brief's dead 0 V wire became the frame lamp.
    const expected = door === 'A' ? [5, 12, 24, 48] : [3, 9, 12, 15, 24];
    const sorted = [...tune.volts].sort((a, b) => a - b);
    check(`${tag}: the parts are rated ${expected.join(', ')} V`, sorted.join() === expected.join(), tune.volts.join(', '));
    check(`${tag}: §5.2 exactly one wire reads the lock's 12 V`, tune.volts.filter((v) => v === BYPASS.TARGET_VOLTS).length === 1 && BYPASS.TARGET_VOLTS === 12);
    const game = make(door);
    check(`${tag}: §5.2 touching the probe to a wire gives that wire's reading`, tune.volts.every((v, i) => game.probe(i) === v && game.selected === i && game.reading === v));
    check(`${tag}: §5.2 the voltmeter reads nothing before a wire is touched`, make(door).reading === 0 && make(door).selected === null);
  }
  if (door === 'B') {
    check('door B: §5.2 its wires hang in a different order from door A’s', BYPASS.A.volts.indexOf(12) !== BYPASS.B.volts.indexOf(12));
    check('door B: §5.2 its feed plate is torn, and door A’s is whole', BYPASS.B.tornSticker === true && BYPASS.A.tornSticker === false);
  }

  // ---------------------------------------------------------------- step 1: the live wire
  {
    const game = make(door);
    check(`${tag}: §5.2 a spark with the probe on nothing does nothing`, game.spark() === 'no-wire' && game.notches === 0);
    let onlyLiveOpens = true;
    let wrongNeverMoves = true;
    for (let i = 0; i < tune.volts.length; i++) {
      if (i === live) continue;
      const g = make(door);
      g.probe(i);
      // Sparked at every point of two full sweeps: in the band, out of it, on its edges.
      for (let n = 0; n < 240 * tune.sweep * 2; n++) {
        g.tick(STEP);
        const result = g.spark();
        if (result !== 'wrong-feed') onlyLiveOpens = false;
        if (g.notches !== 0) wrongNeverMoves = false;
      }
      if (g.solved) onlyLiveOpens = false;
    }
    check(`${tag}: §5.2 the 12 V wire is the only one that can open the lock ("Wrong feed" for every other)`, onlyLiveOpens);
    check(`${tag}: §5.2 a wrong wire never moves the bolt`, wrongNeverMoves);

    // A wrong wire sparked after progress leaves that progress alone.
    const g = make(door);
    g.probe(live);
    hit(g);
    const before = g.notches;
    g.probe((live + 1) % tune.volts.length);
    const result = g.spark();
    check(`${tag}: §5.2 a wrong wire sparked later leaves the bolt where it was`, result === 'wrong-feed' && g.notches === before && before === 1);
  }

  // ---------------------------------------------------------------- step 2: the spark
  {
    const game = make(door);
    game.probe(live);
    const results = [hit(game), hit(game), hit(game)];
    check(`${tag}: §5.2 three good sparks open the lock`, BYPASS.SPARKS === 3 && results.join() === 'hit,hit,open' && game.solved && game.notches === 3, results.join());
    check(`${tag}: §5.2 an open lock stays open`, game.spark() === 'open' && game.solved);
  }
  {
    const game = make(door);
    game.probe(live);
    const first = miss(game);
    check(`${tag}: §5.2 a miss with the bolt home leaves it there (never below zero)`, first === 'miss' && game.notches === 0);
    hit(game);
    hit(game);
    const slipped = miss(game);
    check(`${tag}: §5.2 a miss slips the bolt forward one notch`, slipped === 'miss' && game.notches === 1, `${game.notches}`);
    miss(game);
    miss(game);
    check(`${tag}: §5.2 a run of misses stops at zero`, game.notches === 0);
  }

  // ---------------------------------------------------------------- the marker and the band
  {
    const game = make(door);
    check(`${tag}: §5.2 the green band is ${Math.round(tune.band * 100)} % of the bar`, near(game.bandWidth, door === 'A' ? 0.22 : 0.16) && near(game.bandRange[1] - game.bandRange[0], game.bandWidth));
    check(`${tag}: §5.2 the marker starts at one end of the bar`, game.marker === 0);
    run(game, tune.sweep);
    check(`${tag}: §5.2 the marker crosses the bar in ${tune.sweep} s`, near(game.marker, 1, 1e-6) && tune.sweep === (door === 'A' ? 1.1 : 0.85), `${game.marker}`);
    run(game, tune.sweep / 2);
    check(`${tag}: §5.2 it sweeps back the way it came, at the same speed`, near(game.marker, 0.5, 1e-6), `${game.marker}`);
    run(game, tune.sweep / 2);
    check(`${tag}: §5.2 and is back at the start after two crossings`, near(game.marker, 0, 1e-6), `${game.marker}`);
    let inBar = true;
    for (let i = 0; i < 2000; i++) {
      game.tick(0.0137);
      if (game.marker < 0 || game.marker > 1) inBar = false;
    }
    check(`${tag}: §5.2 the marker never leaves the bar`, inBar);
  }
  {
    // Twenty seeds, two moves each (the third hit opens the lock).
    let moved = true;
    let stayed = true;
    let inside = true;
    const seen = new Set();
    for (let seed = 1; seed <= 20; seed++) {
      const game = make(door, 1, seed * 7919);
      game.probe(live);
      for (let n = 0; n < 2; n++) {
        const [a0, a1] = game.bandRange;
        hit(game);
        const [b0, b1] = game.bandRange;
        if (near(a0, b0) && near(a1, b1)) moved = false;
        else stayed = false;
        if (b0 < -1e-9 || b1 > 1 + 1e-9 || !near(b1 - b0, game.bandWidth)) inside = false;
        seen.add(b0.toFixed(3));
      }
    }
    if (door === 'A') check('door A: §5.2 its band stays where it is after a good spark', stayed);
    else {
      check('door B: §5.2 its band moves to a new place after each good spark', moved);
      check('door B: §5.2 the moved band stays wholly inside the bar, at the same width', inside);
      check('door B: §5.2 the new place is random (different seeds, different places)', seen.size > 10, `${seen.size} places in 40 moves`);
      const a = make('B', 1, 42);
      const b = make('B', 1, 42);
      for (const g of [a, b]) {
        g.probe(live);
        hit(g);
      }
      check('door B: one seed gives one sequence of places (a run can be repeated)', near(a.bandRange[0], b.bandRange[0]));
    }
  }

  // ---------------------------------------------------------------- the box eases off, silently
  {
    const game = make(door);
    game.probe(live);
    const width = game.bandWidth;
    const crossing = game.crossingSeconds;
    for (let n = 0; n < BYPASS.MISS_STREAK - 1; n++) miss(game);
    check(`${tag}: §5.2 three misses in a row change nothing`, !game.eased && near(game.bandWidth, width) && near(game.crossingSeconds, crossing));
    miss(game);
    check(`${tag}: §5.2 after four misses in a row the band is 25 % wider`, BYPASS.MISS_STREAK === 4 && game.eased && near(game.bandWidth, width * 1.25), `${game.bandWidth}`);
    check(`${tag}: §5.2 and the marker is 20 % slower`, near(game.crossingSeconds, crossing / 0.8), `${game.crossingSeconds}`);
    const [from, to] = game.bandRange;
    check(`${tag}: §5.2 the wider band is still wholly on the bar`, from >= -1e-9 && to <= 1 + 1e-9);
    for (let n = 0; n < BYPASS.MISS_STREAK * 2; n++) miss(game);
    check(`${tag}: §5.2 it eases off once only`, near(game.bandWidth, width * 1.25) && near(game.crossingSeconds, crossing / 0.8));
    // The slower marker really is slower: one crossing takes the longer time.
    const fresh = make(door);
    fresh.probe(live);
    for (let n = 0; n < BYPASS.MISS_STREAK; n++) fresh.forceMiss();
    const start = fresh.marker;
    run(fresh, fresh.crossingSeconds * 2);
    check(`${tag}: §5.2 the eased marker takes ${(tune.sweep / 0.8).toFixed(4)} s a crossing`, near(fresh.marker, start, 1e-6));
  }
  {
    const game = make(door);
    game.probe(live);
    miss(game);
    miss(game);
    miss(game);
    hit(game);
    miss(game);
    miss(game);
    miss(game);
    check(`${tag}: §5.2 "in a row": a good spark between the misses starts the count again`, !game.eased);
  }

  // ---------------------------------------------------------------- §8: Engineering 2
  {
    const base = make(door, 1);
    const skilled = make(door, 2);
    check(`${tag}: §8 Engineering 2 makes the green band 20 % wider`, near(skilled.bandWidth, base.bandWidth * 1.2) && near(base.bandWidth, tune.band), `${skilled.bandWidth}`);
    check(`${tag}: §8 Engineering 3 keeps that width (its own effect is the sticker)`, near(make(door, 3).bandWidth, base.bandWidth * 1.2));
    const later = make(door, 1);
    later.setEngineering(2);
    check(`${tag}: §8 a stat raised between two visits to the box applies on the next`, near(later.bandWidth, base.bandWidth * 1.2));
    skilled.probe(live);
    for (let n = 0; n < BYPASS.MISS_STREAK; n++) skilled.forceMiss();
    check(`${tag}: §8 and §5.2 together: the stat's band and the easing multiply`, near(skilled.bandWidth, tune.band * 1.2 * 1.25));
  }

  // ---------------------------------------------------------------- the hint ladder, on a fake clock
  {
    const game = make(door);
    run(game, BYPASS.HINT_STICKER - 0.05);
    check(`${tag}: §5.2 no hint before 12 s`, !game.stickerPulse && game.glint === null);
    run(game, 0.1);
    check(`${tag}: §5.2 after 12 s without the right wire the sticker pulses`, BYPASS.HINT_STICKER === 12 && game.stickerPulse && game.glint === null);
    run(game, BYPASS.HINT_GLINT - BYPASS.HINT_STICKER - 0.1);
    check(`${tag}: §5.2 no glint before 25 s`, game.glint === null);
    run(game, 0.1);
    check(`${tag}: §5.2 after 25 s the correct wire's copper end glints`, BYPASS.HINT_GLINT === 25 && game.glint === live && game.stickerPulse);
    game.probe((live + 1) % tune.volts.length);
    check(`${tag}: §5.2 a wrong wire selected does not stop the hints`, game.stickerPulse && game.glint === live);
    game.probe(live);
    check(`${tag}: §5.2 the hints stop once the right wire is selected`, !game.stickerPulse && game.glint === null);
    run(game, 60);
    check(`${tag}: §5.2 and stay stopped while it is`, !game.stickerPulse && game.glint === null);
  }
  {
    // Time with the right wire selected is not time spent looking for it.
    const game = make(door);
    game.probe(live);
    run(game, 40);
    game.probe((live + 1) % tune.volts.length);
    check(`${tag}: §5.2 the hint clock counts only time without the right wire`, !game.stickerPulse);
    run(game, BYPASS.HINT_STICKER + 0.05);
    check(`${tag}: §5.2 back on a wrong wire, the sticker pulses 12 s of looking later`, game.stickerPulse && game.glint === null);
  }
  {
    const game = make(door);
    run(game, 30);
    game.forceOpen();
    check(`${tag}: no hint on an open lock`, game.solved && !game.stickerPulse && game.glint === null && game.notches === BYPASS.SPARKS);
  }
}

// ---------------------------------------------------------------- mashed keys (DECISIONS D-52)
// The rule: a spark made less than BYPASS.RECHARGE after the last one does nothing and starts the
// wait again. So of any run of sparks that close together, one at most counts, and three good
// sparks cannot come out of it. Without the rule the stress test's mash opened door A about one
// run in ten: three sparks a tenth of a second apart fit inside one pass of the green band.
/** Plays `keys` over and over, `gap` seconds apart, for `seconds`. The most notches the bolt reached. */
function mash(game, keys, gap, seconds) {
  let peak = 0;
  for (let at = 0, i = 0; at < seconds && !game.solved; at += gap, i++) {
    game.tick(gap);
    const [key, wire] = keys[i % keys.length];
    if (key === 'probe') game.probe(wire);
    else game.spark();
    peak = Math.max(peak, game.notches);
  }
  return peak;
}
/** stress_tests/s02-input.mjs: 1, Space, 5, E, 2, Space, 4, Space. Wire 1 is door A's live wire, wire 4 door B's. */
const STRESS_MASH = [['probe', 0], ['spark'], ['probe', 4], ['spark'], ['probe', 1], ['spark'], ['probe', 3], ['spark']];
const PHASES = 120;
for (const door of ['A', 'B']) {
  const tune = BYPASS[door];
  const live = tune.volts.indexOf(BYPASS.TARGET_VOLTS);
  {
    const game = make(door);
    game.probe(live);
    hit(game);
    const soon = game.spark();
    check(`door ${door}: D-52 a spark straight after another does nothing: the bolt neither moves nor slips`, soon === 'recharging' && game.notches === 1, `${soon}, ${game.notches}`);
    run(game, BYPASS.RECHARGE - STEP);
    const still = game.spark();
    run(game, BYPASS.RECHARGE - STEP);
    check(`door ${door}: D-52 and it starts the wait again`, still === 'recharging' && game.spark() === 'recharging' && game.notches === 1);
    run(game, BYPASS.RECHARGE);
    const counted = game.spark();
    check(`door ${door}: D-52 after ${BYPASS.RECHARGE} s without one, a spark counts again`, counted === 'hit' || counted === 'miss' || counted === 'trip', counted);
  }
  // Every start of the needle, every pace of key from one a frame to just inside the recharge, both stats.
  let opened = 0;
  let most = 0;
  let runs = 0;
  for (const engineering of [1, 2]) {
    for (const [keys, slowest] of [[STRESS_MASH, BYPASS.RECHARGE / 2], [[['spark']], BYPASS.RECHARGE]]) {
      for (const gap of [1 / 240, 0.01, 0.02, 0.035, 0.05, 0.075, 0.1, 0.125, 0.149, 0.2, 0.25, 0.299].filter((g) => g < slowest)) {
        for (let p = 0; p < PHASES; p++) {
          const game = make(door, engineering, 0x51ab + p);
          run(game, (p / PHASES) * tune.sweep * 2);
          game.probe(live);
          most = Math.max(most, mash(game, keys, gap, 30));
          if (game.solved) opened++;
          runs++;
        }
      }
    }
  }
  check(`door ${door}: D-52 keys mashed for 30 s never open the lock, from any start of the needle (${runs} runs)`, opened === 0, `${opened} opened`);
  check(`door ${door}: D-52 and the bolt never gets past its first notch`, most <= 1, `${most}`);
  // Random keys: any wire or a spark, 4 to 140 ms apart, with a spark at least every 0.25 s as a masher's hand gives.
  let lucky = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const rand = seededRandom(seed);
    const game = make(door, 1 + (seed % 2), seed);
    run(game, rand() * tune.sweep * 2);
    for (let at = 0, sinceSpark = 0; at < 30 && !game.solved; ) {
      const gap = 0.004 + rand() * 0.136;
      game.tick(gap);
      at += gap;
      sinceSpark += gap;
      if (sinceSpark >= 0.25 - 0.14 || rand() < 0.4) {
        game.spark();
        sinceSpark = 0;
      } else game.probe(Math.floor(rand() * 5));
    }
    if (game.solved) lucky++;
  }
  check(`door ${door}: D-52 300 seeded runs of random keys, 30 s each, open nothing`, lucky === 0, `${lucky} opened`);
}

// ---------------------------------------------------------------- sparks without looking (DECISIONS D-54)
// The rule: a spark on the lock's wire with the needle further than BYPASS.NEAR_MISS (seconds of
// its travel) from the green trips the bus. The bolt falls all the way back and no spark counts
// for BYPASS.TRIP seconds, doubling with each trip since the last good spark, up to TRIP_MAX.
// Before it, tapping Spark without looking opened door A in six to eight tries in ten inside a
// minute, and door B in four to seven.
const gauss = (rand) => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
for (const door of ['A', 'B']) {
  const tune = BYPASS[door];
  const live = tune.volts.indexOf(BYPASS.TARGET_VOLTS);
  {
    const game = make(door);
    game.probe(live);
    hit(game);
    hit(game);
    const tripped = far(game);
    check(`door ${door}: D-54 a spark with the needle far from the green trips the bus, and the bolt falls right back`, tripped === 'trip' && game.notches === 0, `${tripped}, ${game.notches}`);
    check(`door ${door}: D-54 the bus then takes ${BYPASS.TRIP} s to settle`, near(game.settling, BYPASS.TRIP));
    run(game, BYPASS.RECHARGE);
    waitFor(game, true);
    const left = game.settling;
    const during = game.spark();
    check(`door ${door}: D-54 a spark while it settles does nothing, even in the green`, during === 'settling' && game.notches === 0, during);
    check(`door ${door}: D-54 and does not make the wait longer`, near(game.settling, left));
    game.probe((live + 1) % tune.volts.length);
    check(`door ${door}: D-54 another wire still answers while it settles`, game.spark() === 'wrong-feed');
    game.probe(live);
    run(game, BYPASS.TRIP);
    check(`door ${door}: D-54 once it has settled a spark counts again`, game.settling === 0 && hit(game) === 'hit' && game.notches === 1);
  }
  {
    const game = make(door);
    game.probe(live);
    const waits = [];
    for (let n = 0; n < 5; n++) {
      far(game);
      waits.push(game.settling);
      run(game, game.settling);
    }
    const expected = [0, 1, 2, 3, 4].map((n) => Math.min(BYPASS.TRIP_MAX, BYPASS.TRIP * 2 ** n));
    check(`door ${door}: D-54 each trip in a row doubles the wait, up to ${BYPASS.TRIP_MAX} s`, waits.every((w, i) => near(w, expected[i])), waits.map((w) => w.toFixed(1)).join(', '));
    hit(game);
    far(game);
    check(`door ${door}: D-54 a good spark puts the wait back to ${BYPASS.TRIP} s`, near(game.settling, BYPASS.TRIP), game.settling.toFixed(2));
  }
  {
    // §5.2's slip is kept for the miss a player makes: a notch, not the whole bolt, and no wait.
    const game = make(door);
    game.probe(live);
    hit(game);
    hit(game);
    const slip = miss(game);
    check(`door ${door}: D-54 a miss within ${BYPASS.NEAR_MISS} s of the green is still a slip of one notch, with no wait`, slip === 'miss' && game.notches === 1 && game.settling === 0, `${slip}, ${game.notches}`);
  }
  {
    // The box eases off for someone who is trying: a trip starts the run of misses again.
    const game = make(door);
    game.probe(live);
    for (let n = 0; n < BYPASS.MISS_STREAK - 1; n++) miss(game);
    far(game);
    run(game, game.settling);
    for (let n = 0; n < BYPASS.MISS_STREAK - 1; n++) miss(game);
    const before = game.eased;
    miss(game);
    check(`door ${door}: D-54 a trip starts the run of misses that eases the box off again`, before === false && game.eased === true);
  }
  for (const engineering of [1, 2]) {
    // Sparks on the lock's wire at moments that have nothing to do with the needle: 0.3 to 1.5 s apart.
    const RUNS = 2000;
    let lucky = 0;
    for (let seed = 1; seed <= RUNS; seed++) {
      const rand = seededRandom(seed);
      const game = make(door, engineering, seed ^ 0x9e3779b9);
      run(game, rand() * tune.sweep * 2);
      game.probe(live);
      for (let at = 0; at < 60 && !game.solved; ) {
        const gap = 0.3 + rand() * 1.2;
        game.tick(gap);
        at += gap;
        game.spark();
      }
      if (game.solved) lucky++;
    }
    const share = (lucky / RUNS) * 100;
    check(`door ${door}, Engineering ${engineering}: D-54 Spark tapped without looking for a minute opens the lock in fewer than one try in three (${share.toFixed(0)} % of ${RUNS})`, share < 33.3);
    // Someone watching: a spark at each pass of the green's middle, give or take 0.08 s, waiting out a trip.
    let opened = 0;
    let trips = 0;
    const times = [];
    for (let seed = 1; seed <= 500; seed++) {
      const rand = seededRandom(seed);
      const game = make(door, engineering, seed ^ 0x9e3779b9);
      run(game, rand() * tune.sweep * 2);
      game.probe(live);
      let at = 0;
      while (at < 60 && !game.solved) {
        // To the middle of the next pass through the green that is at least a reaction away.
        let wait = Math.max(0.35, game.settling + 0.05);
        for (let t = 0; t < 4; t += STEP) {
          const centre = (game.bandRange[0] + game.bandRange[1]) / 2;
          const from = game.marker;
          game.tick(STEP);
          at += STEP;
          if (t >= wait && (from - centre) * (game.marker - centre) <= 0) break;
        }
        const late = gauss(rand) * 0.08;
        if (late > 0) {
          run(game, late);
          at += late;
        }
        const r = game.spark();
        if (r === 'trip') trips++;
      }
      if (game.solved) {
        opened++;
        times.push(at);
      }
    }
    times.sort((a, b) => a - b);
    check(`door ${door}, Engineering ${engineering}: D-54 someone who sparks within about 0.08 s of the green's middle always opens it (median ${times[times.length >> 1]?.toFixed(1)} s) and is all but never tripped (${trips} trips in 500 runs)`, opened === 500 && trips <= 5);
  }
}

// ---------------------------------------------------------------- the two doors, compared
check('§5.2 door B is the harder box: one more wire, a narrower band, a faster marker', BYPASS.B.volts.length === BYPASS.A.volts.length + 1 && BYPASS.B.band < BYPASS.A.band && BYPASS.B.sweep < BYPASS.A.sweep);
check('§5.2 only door B’s band moves', BYPASS.B.bandMoves === true && BYPASS.A.bandMoves === false);

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
