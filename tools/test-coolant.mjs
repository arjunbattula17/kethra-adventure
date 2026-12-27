// Unit test of the coolant loop's board (src/ship/coolant/board.ts): that as it is dealt it is not solved, that
// turning each pipe to where it belongs closes the loop through Pod 2, that a quarter turn is a quarter
// turn, that the coolant is drawn only as far as it runs, and that the hint always names a pipe that is
// wrong and turning it brings the board nearer. No browser.
//
//   node tools/test-coolant.mjs
import { checks } from './lib/ts-hooks.mjs';
const B = await import('../src/ship/coolant/board.ts');
const { check, done } = checks();
const { COLS, ROWS, FIXED, LOOP, POD, PUMP, SOLVED, at, deal, firstWrong, flow, turned } = B;

const first = deal();
check('the board is dealt in pieces', !flow(first).whole);
check('solved, the loop runs all the way round, through Pod 2', flow([...SOLVED]).whole && flow([...SOLVED]).reached.includes(POD) && flow([...SOLVED]).reached.length === LOOP.length);
check('four quarter turns are none', [1, 3, 5, 9, 10, 12].every((o) => turned(turned(turned(turned(o)))) === o));
check('a quarter turn is to the right: up becomes right', turned(B.N) === B.E && turned(B.W) === B.N);
check('every pipe that is dealt is one of the solved board’s, turned', first.every((o, i) => {
  let s = SOLVED[i];
  for (let k = 0; k < 4; k++, s = turned(s)) if (s === o) return true;
  return false;
}));
check('the pump and the pod do not need turning', [...FIXED].every((i) => first[i] === SOLVED[i]));
const cells = deal();
let turns = 0;
let pipes = 0;
for (let i = firstWrong(cells); i >= 0 && pipes < 40; i = firstWrong(cells)) {
  const before = flow(cells).reached.length;
  while (cells[i] !== SOLVED[i]) {
    cells[i] = turned(cells[i]);
    turns++;
  }
  pipes++;
  if (flow(cells).reached.length < before) check('a hint never undoes what runs already', false, `cell ${i}`);
}
check('following the hint solves it', flow(cells).whole, `${pipes} pipes, ${turns} turns`);
check('it can be done in a minute: under 30 turns', turns <= 30, `${turns}`);
check('and it is not done in a moment: at least 8', turns >= 8);
// No way round but the one: nothing that is not on it carries coolant when it is solved.
const reached = new Set(flow([...SOLVED]).reached);
check('the spares are spares', LOOP.every(([c, r]) => reached.has(at(c, r))) && reached.size === LOOP.length && PUMP < COLS * ROWS);
done();
