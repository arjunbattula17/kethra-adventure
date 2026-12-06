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
const hit = (game) => (waitFor(game, true) ? game.spark() : 'never-in-band');
const miss = (game) => (waitFor(game, false) ? game.spark() : 'never-out-of-band');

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

// ---------------------------------------------------------------- the two doors, compared
check('§5.2 door B is the harder box: one more wire, a narrower band, a faster marker', BYPASS.B.volts.length === BYPASS.A.volts.length + 1 && BYPASS.B.band < BYPASS.A.band && BYPASS.B.sweep < BYPASS.A.sweep);
check('§5.2 only door B’s band moves', BYPASS.B.bandMoves === true && BYPASS.A.bandMoves === false);

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
