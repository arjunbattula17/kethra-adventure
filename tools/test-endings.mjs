// The rules behind the branching dialogue and the four endings (DECISIONS D-49), with no browser:
// src/ship/wake/performance.ts and src/core/IdleWatch.ts, loaded straight into Node. Every check
// here is a sentence of the playtest brief's "Endings" and "Ending rules" sections.
//
//   node tools/test-endings.mjs
import { ENDINGS } from '../src/content/tuning.ts';
import { IdleWatch } from '../src/core/IdleWatch.ts';
import { ENDING_NUMBER, ENDINGS_COUNTED, HINTS, PUZZLE_ORDER, chooseEnding, newPerformance, performanceFor, rate, shipStatus, smoothAllowance, usedEveryHint } from '../src/ship/wake/performance.ts';
import { AFT_CHECKS, aftChecked, aftFlag } from '../src/ship/wake/beats.ts';

let failed = 0;
function check(name, ok, detail = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
}
const pick = (p, stranded = false) => chooseEnding(p, stranded, ENDINGS.SMOOTH_MAX_MISTAKES);
const allHints = (p) => {
  for (const id of PUZZLE_ORDER) p[id].hintsUsed = [...HINTS[id]];
  return p;
};

// ---------------------------------------------------------------- tracking
{
  const p = newPerformance();
  check('a record for each of the four puzzles', PUZZLE_ORDER.length === 4 && PUZZLE_ORDER.every((id) => p[id]));
  check('each records mistakes, hints used, and how many hints the puzzle offers', PUZZLE_ORDER.every((id) => p[id].mistakes === 0 && p[id].hintsUsed.length === 0 && p[id].hintsOffered === HINTS[id].length && p[id].hintsOffered > 0));
}

// ---------------------------------------------------------------- the line before the next puzzle
{
  const p = newPerformance();
  check('a puzzle with no hints and no mistakes rates clean', rate(p.relink) === 'clean');
  p.relink.mistakes = 2;
  check('with mistakes, it rates as a run with mistakes', rate(p.relink) === 'mistakes');
  p.relink.hintsUsed = ['orion'];
  check('with a hint, it rates as a run with hints', rate(p.relink) === 'hints');
}

// ---------------------------------------------------------------- which ending
{
  check('three endings are counted, and the secret one is number 4', ENDINGS_COUNTED === 3 && ENDING_NUMBER.rough === 1 && ENDING_NUMBER.smooth === 2 && ENDING_NUMBER.noHints === 3 && ENDING_NUMBER.stranded === 4);

  const perfect = newPerformance();
  check('Ending 2, Smooth Ride: every puzzle with zero mistakes', pick(perfect) === 'smooth');
  const slip = newPerformance();
  slip.bypassB.mistakes = 1;
  check('one mistake anywhere is not a smooth ride: Ending 1, Rough Trip', pick(slip) === 'rough');
  const many = newPerformance();
  many.relink.mistakes = 9;
  many.clearance.mistakes = 6;
  check('a lot of mistakes: Ending 1, Rough Trip', pick(many) === 'rough');

  const every = allHints(newPerformance());
  check('Ending 3, No Hints Left: every available hint used in every puzzle', usedEveryHint(every) && pick(every) === 'noHints');
  for (const id of PUZZLE_ORDER) {
    const short = allHints(newPerformance());
    short[id].hintsUsed.pop();
    check(`one hint of ${id} unused is not Ending 3`, pick(short) !== 'noHints');
  }

  // The order: Secret, Ending 3, Ending 2, Ending 1; the first match wins.
  check('the secret ending comes before every other', pick(perfect, true) === 'stranded' && pick(every, true) === 'stranded' && pick(many, true) === 'stranded');
  check('Ending 3 comes before Ending 2: every hint used and no mistakes is No Hints Left', pick(allHints(newPerformance())) === 'noHints');
  const hintsAndMistakes = allHints(newPerformance());
  hintsAndMistakes.relink.mistakes = 5;
  check('Ending 3 comes before Ending 1: every hint used and mistakes is No Hints Left', pick(hintsAndMistakes) === 'noHints');
  const someHints = newPerformance();
  someHints.relink.hintsUsed = ['orion'];
  someHints.bypassA.mistakes = 1;
  check('Ending 1 is the default for a run that fits no other', pick(someHints) === 'rough');

  for (const ending of ['rough', 'smooth', 'noHints']) check(`the shortcut's record for ${ending} earns it`, pick(performanceFor(ending)) === ending);
}

// ---------------------------------------------------------------- the aft check (DECISIONS D-51)
{
  const flags = new Set();
  const has = (flag) => flags.has(flag);
  check('the aft check is four things: the hold, both engines, the drive core', AFT_CHECKS.join(',') === 'cargo,portEngine,stbdEngine,driveCore');
  check('none checked counts as 0', aftChecked(has) === 0);
  for (const id of AFT_CHECKS.slice(0, 3)) flags.add(aftFlag(id));
  check('three checked counts as 3', aftChecked(has) === 3);
  const some = smoothAllowance(ENDINGS.SMOOTH_MAX_MISTAKES, aftChecked(has) === AFT_CHECKS.length, ENDINGS.AFT_CHECK_FORGIVES);
  flags.add(aftFlag(AFT_CHECKS[3]));
  const all = smoothAllowance(ENDINGS.SMOOTH_MAX_MISTAKES, aftChecked(has) === AFT_CHECKS.length, ENDINGS.AFT_CHECK_FORGIVES);
  check('all four checked forgives exactly one mistake; three of four forgives none', some === ENDINGS.SMOOTH_MAX_MISTAKES && all === ENDINGS.SMOOTH_MAX_MISTAKES + 1 && ENDINGS.AFT_CHECK_FORGIVES === 1, `${some}, ${all}`);

  const slip = newPerformance();
  slip.clearance.mistakes = 1;
  check('one mistake with the aft checked is Smooth Ride', chooseEnding(slip, false, all) === 'smooth');
  check('the same run with the aft left alone is Rough Trip', chooseEnding(slip, false, some) === 'rough');
  const two = newPerformance();
  two.relink.mistakes = 1;
  two.bypassB.mistakes = 1;
  check('two mistakes with the aft checked is still Rough Trip', chooseEnding(two, false, all) === 'rough');
  check('the aft check changes no other ending: every hint used is still No Hints Left, and idling still strands the ship', chooseEnding(allHints(newPerformance()), false, all) === 'noHints' && chooseEnding(slip, true, all) === 'stranded');
  check('a forgiven mistake shows no warning on the status readout', shipStatus('smooth', slip, ENDINGS.ROUGH_MISTAKES).every((l) => l.state === 'ok'));
}

// ---------------------------------------------------------------- the status readout
{
  const line = (lines, system) => lines.find((l) => l.system === system).state;
  const smooth = shipStatus('smooth', newPerformance(), ENDINGS.ROUGH_MISTAKES);
  check('a normal ending shows each system as successful', smooth.length >= 4 && smooth.every((l) => l.state === 'ok'));
  const stranded = shipStatus('stranded', newPerformance(), ENDINGS.ROUGH_MISTAKES);
  check('stranded: the engine reads FAILED', line(stranded, 'engine') === 'failed');
  check('the hull and the other systems read DAMAGED or OFFLINE', stranded.filter((l) => l.system !== 'engine').every((l) => l.state === 'damaged' || l.state === 'offline') && line(stranded, 'hull') === 'damaged');
  check('and no system shows as successful', stranded.every((l) => l.state !== 'ok'));
  const rough = shipStatus('rough', performanceFor('rough'), ENDINGS.ROUGH_MISTAKES);
  check('Rough Trip shows a few warnings, not failures', rough.some((l) => l.state === 'warning') && rough.every((l) => l.state === 'warning' || l.state === 'ok'));
}

// ---------------------------------------------------------------- the idle timer
{
  check('the idle time is five minutes, and the short one ten seconds, as named constants', ENDINGS.IDLE_SECONDS === 300 && ENDINGS.IDLE_SECONDS_SHORT === 10);
  const run = (steps) => {
    let fired = 0;
    const watch = new IdleWatch(ENDINGS.IDLE_SECONDS, () => fired++);
    steps(watch);
    return fired;
  };
  const wait = (watch, seconds, counting = true) => {
    for (let t = 0; t < seconds; t += 0.25) watch.tick(0.25, counting);
  };
  check('no input at all for five minutes fires it', run((w) => wait(w, 300)) === 1);
  check('not a moment sooner', run((w) => wait(w, 299.5)) === 0);
  check('once only', run((w) => wait(w, 900)) === 1);
  check('any input puts it back to zero', run((w) => {
    wait(w, 299);
    w.touch();
    wait(w, 299);
  }) === 0);
  check('a player who keeps trying things never triggers it', run((w) => {
    for (let i = 0; i < 100; i++) {
      wait(w, 60);
      w.touch();
    }
  }) === 0);
  check('time in a cutscene, at a tutorial prompt or in a hidden tab does not count', run((w) => {
    wait(w, 200);
    wait(w, 1000, false);
    wait(w, 99);
  }) === 0);
  check('and the count carries on after it (paused, not cleared)', run((w) => {
    wait(w, 200);
    wait(w, 1000, false);
    wait(w, 100);
  }) === 1);
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
