// Unit test of the rules of Kethra's three tasks (src/planets/kethra/tasks/model.ts) against what
// each task promises the player: the light roots join like to like and nothing else, the sluice
// gates open only in order and all drop on a gate out of turn, and the Rite asks for a pattern one
// note longer each round and forgives a slip without taking back the rounds already sung. Loads the
// TypeScript module straight into Node (type stripping, Node 23.6+); no browser. The panels that
// draw these rules are played with the mouse and keyboard by tools/test-kethra-flow.mjs.
//
//   node tools/test-kethra-tasks.mjs
import * as m from '../src/planets/kethra/tasks/model.ts';

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
  if (!ok) failed++;
}

const SEEDS = Array.from({ length: 400 }, (_, i) => 0x4e7a + i * 7919);

// ---------------------------------------------------------------- the random stream
{
  const a = m.stream(12345);
  const b = m.stream(12345);
  const c = m.stream(12346);
  const as = Array.from({ length: 50 }, a);
  const bs = Array.from({ length: 50 }, b);
  const cs = Array.from({ length: 50 }, c);
  check('one seed gives one sequence', as.every((v, i) => v === bs[i]));
  check('another seed gives another', as.some((v, i) => v !== cs[i]));
  check('every value is in [0, 1)', as.concat(cs).every((v) => v >= 0 && v < 1));
}

// ---------------------------------------------------------------- light roots
{
  let everySignOnce = true;
  let neverLevel = true;
  let oneSocketEach = true;
  const layouts = new Set();
  for (const seed of SEEDS) {
    const g = new m.RootsGame(m.stream(seed));
    const sorted = (list) => list.slice().sort().join();
    if (sorted(g.from) !== sorted(m.SIGNS) || sorted(g.to) !== sorted(m.SIGNS)) everySignOnce = false;
    if (g.to.every((sign, i) => sign === g.from[i])) neverLevel = false;
    for (let root = 0; root < g.from.length; root++) if (g.to[g.matchFor(root)] !== g.from[root]) oneSocketEach = false;
    layouts.add(g.from.join() + '|' + g.to.join());
  }
  check('roots: four roots and four sockets, each sign once on each side', everySignOnce);
  check('roots: the sockets are never straight across from their roots', neverLevel);
  check('roots: every root has its one socket', oneSocketEach);
  check('roots: the board differs from one opening to the next', layouts.size > 50, `${layouts.size} boards in ${SEEDS.length} openings`);

  const g = new m.RootsGame(m.stream(SEEDS[0]));
  const right = g.matchFor(0);
  const wrong = (right + 1) % g.to.length;
  check('roots: a root on a socket with another sign does not join', g.join(0, wrong) === 'wrong' && g.joined[0] === -1);
  check('roots: a root on the socket with its sign joins', g.join(0, right) === 'joined' && g.joined[0] === right);
  check('roots: a joined root stays where it is', g.join(0, wrong) === 'taken' && g.joined[0] === right);
  check('roots: a socket holds one root', g.join(1, right) === 'taken' && g.joined[1] === -1);
  check('roots: not done with one of four joined', !g.done);
  for (let root = 1; root < g.from.length; root++) g.join(root, g.matchFor(root));
  check('roots: done when all four are joined', g.done);
}

// ---------------------------------------------------------------- sluice gates
{
  let everyNumberOnce = true;
  let neverInOrder = true;
  for (const seed of SEEDS) {
    const g = new m.SluiceGame(m.stream(seed));
    if (g.keys.slice().sort((a, b) => a - b).join() !== Array.from({ length: m.GATES }, (_, i) => i + 1).join()) everyNumberOnce = false;
    if (g.keys.every((n, i) => n === i + 1)) neverInOrder = false;
  }
  check('sluice: ten keys, numbered one to ten, each once', m.GATES === 10 && everyNumberOnce);
  check('sluice: the keys are never laid out already in order', neverInOrder);

  const g = new m.SluiceGame(m.stream(SEEDS[1]));
  const results = [];
  for (let n = 1; n <= 9; n++) results.push(g.press(n));
  check('sluice: one to nine in order opens nine gates', results.every((r) => r === 'opened') && g.next === 10 && !g.done);
  check('sluice: the tenth finishes it', g.press(10) === 'done' && g.done);

  const h = new m.SluiceGame(m.stream(SEEDS[2]));
  h.press(1);
  h.press(2);
  h.press(3);
  check('sluice: a gate already open does nothing', h.press(2) === 'ignored' && h.next === 4);
  check('sluice: a gate out of turn drops them all', h.press(6) === 'reset' && h.next === 1 && !h.done);
  check('sluice: after a reset the count starts from one', h.press(2) === 'reset' && h.press(1) === 'opened' && h.next === 2);
}

// ---------------------------------------------------------------- the Rite
{
  let inRange = true;
  let noRepeat = true;
  let rightLength = true;
  const patterns = new Set();
  for (const seed of SEEDS) {
    for (const rounds of [4, 5]) {
      const g = new m.RiteGame(m.stream(seed), rounds);
      if (g.rounds !== rounds || g.pattern.length !== rounds) rightLength = false;
      if (g.pattern.some((p) => !Number.isInteger(p) || p < 0 || p >= m.PETALS)) inRange = false;
      if (g.pattern.some((p, i) => i > 0 && p === g.pattern[i - 1])) noRepeat = false;
      if (rounds === 5) patterns.add(g.pattern.join());
    }
  }
  check('rite: the pattern is as long as the rounds asked for', rightLength);
  check('rite: every note is one of the six petals', m.PETALS === 6 && inRange);
  check('rite: no petal sounds twice running', noRepeat);
  check('rite: the pattern differs from one opening to the next', patterns.size > 200, `${patterns.size} patterns in ${SEEDS.length} openings`);

  const g = new m.RiteGame(m.stream(SEEDS[3]), 5);
  let grows = true;
  let outcomes = '';
  for (let round = 1; round <= 5; round++) {
    if (g.round !== round || g.shown.join() !== g.pattern.slice(0, round).join()) grows = false;
    for (let i = 0; i < round; i++) outcomes += g.press(g.pattern[i])[0];
  }
  check('rite: each round shows one note more than the last', grows);
  // g(ood), r(ound), d(one): one letter a press.
  check('rite: a round given back whole moves on, and the last ends it', outcomes === 'r' + 'gr' + 'ggr' + 'gggr' + 'ggggd' && g.done, outcomes);
  check('rite: nothing more is asked once it is done', g.press(0) === 'done');

  const h = new m.RiteGame(m.stream(SEEDS[4]), 5);
  h.press(h.pattern[0]);
  h.press(h.pattern[0]);
  h.press(h.pattern[1]);
  h.press(h.pattern[0]);
  const wrongNote = (h.pattern[1] + 1) % m.PETALS;
  check('rite: a wrong note starts the round’s answer again', h.press(wrongNote) === 'wrong' && h.given === 0);
  check('rite: a wrong note keeps the rounds already sung', h.round === 3 && !h.done);
  check('rite: the same round can then be given back', h.press(h.pattern[0]) === 'good' && h.press(h.pattern[1]) === 'good' && h.press(h.pattern[2]) === 'round' && h.round === 4);
}

console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
