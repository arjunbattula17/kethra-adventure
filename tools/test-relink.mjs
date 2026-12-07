// Unit test of Relink's rules (src/ship/relink/rules.ts) and its board (board.ts): the cabin power
// bus, a 6 x 7 grid with a two-cell junction, two scorched cells, and five breakers each to be
// wired to its system, with no limit on a wire's length. Checks the board is the one specified, that
// it can be solved (and counts its answers: 112), that the stored solution is valid, that wires never
// cross, overlap, enter the junction, a scorched cell or another colour's port, that any joined board
// is accepted with cells left empty, that the hints start with the screens, and that the ladder of
// hints arrives at 25, 45 and 70 seconds of open panel.
// Loads the TypeScript straight into Node (type stripping, Node 23.6+); no browser. The panel that
// draws these rules is played with the mouse and keyboard by tools/test-wake-flow.mjs and
// stress_tests/s02-input.mjs.
//
//   node tools/test-relink.mjs
import { BOARD } from '../src/ship/relink/board.ts';
import { RelinkGame, HintLadder, countSolutions, hintTimes, GHOST_EVERY } from '../src/ship/relink/rules.ts';
import { RELINK } from '../src/content/tuning.ts';

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
  if (!ok) failed++;
}

const wire = (id) => BOARD.wires.find((w) => w.id === id);
const key = (cell) => String(cell);
/** Draws a path cell by cell, as a drag would: picks up at the first cell, then extends. */
function draw(game, id, cells) {
  const held = game.pickUp(cells[0][0], cells[0][1]);
  const results = cells.slice(1).map(([r, c]) => game.extend(id, r, c));
  return { held, results };
}
const drawSolution = (game, id) => draw(game, id, wire(id).solution);
/** A small board for the solver: `rows` x `cols`, blocked cells, and wires as their two ends. */
const small = (rows, cols, wires, blocked = []) => ({
  rows,
  cols,
  junction: blocked,
  scorched: [],
  wires: wires.map((ends, i) => ({ id: 'RGBYV'[i], color: '', symbol: 'circle', breaker: '', system: 'radio', ends, solution: [] })),
  hintOrder: [],
});

// ---------------------------------------------------------------- the board, as specified
{
  check('board: 6 columns by 7 rows, five wires', BOARD.cols === 6 && BOARD.rows === 7 && BOARD.wires.length === 5);
  check('board: the junction is (3,2) and (3,3) only', JSON.stringify(BOARD.junction) === '[[3,2],[3,3]]');
  check('board: (4,0) and (4,4) are scorched', JSON.stringify(BOARD.scorched) === '[[4,0],[4,4]]');
  const taps = { G: [3, 4], V: [2, 3], B: [3, 1], Y: [4, 2], R: [4, 3] };
  const systems = { G: [0, 2, 'screens'], V: [2, 0, 'radio'], B: [5, 0, 'lights'], R: [1, 5, 'air'], Y: [6, 3, 'doors'] };
  check('board: the taps are green (3,4), violet (2,3), blue (3,1), yellow (4,2), red (4,3)', BOARD.wires.every((w) => key(w.ends[0]) === key(taps[w.id])));
  check('board: SCREENS (0,2), RADIO (2,0), LIGHTS (5,0), AIR PLANT (1,5), DOORS (6,3)', BOARD.wires.every((w) => key(w.ends[1]) === key(systems[w.id].slice(0, 2)) && w.system === systems[w.id][2]));
  const taken = new Set([...BOARD.junction, ...BOARD.scorched, ...BOARD.wires.flatMap((w) => w.ends)].map(key));
  check('board: no terminal sits on the junction, a scorched cell or another terminal', taken.size === BOARD.junction.length + BOARD.scorched.length + BOARD.wires.length * 2);
  check('board: every tap is next to the junction', BOARD.wires.every((w) => BOARD.junction.some((j) => Math.abs(j[0] - w.ends[0][0]) + Math.abs(j[1] - w.ends[0][1]) === 1)));
  const colours = { R: '#e5484d', G: '#46c27a', B: '#3d8bfd', Y: '#f5c518', V: '#a78bfa' };
  const symbols = { R: 'triangle', G: 'circle', B: 'square', Y: 'star', V: 'diamond' };
  check('board: each wire keeps its colour and its own symbol', BOARD.wires.every((w) => w.color === colours[w.id] && w.symbol === symbols[w.id]));
  check('board: breakers CB-1 to CB-5 in order', BOARD.wires.map((w) => w.breaker).join() === 'CB-1,CB-2,CB-3,CB-4,CB-5');
  const blocked = new Set([...BOARD.junction, ...BOARD.scorched].map(key));
  check('board: each stored path runs tap to system through neighbours, off the junction and the scorch', BOARD.wires.every((w) => {
    const s = w.solution;
    const joined = s.every((p, i) => i === 0 || Math.abs(p[0] - s[i - 1][0]) + Math.abs(p[1] - s[i - 1][1]) === 1);
    return joined && key(s[0]) === key(w.ends[0]) && key(s[s.length - 1]) === key(w.ends[1]) && s.every((p) => !blocked.has(key(p)));
  }));
  check('board: no wire has a run any more (no length limit)', BOARD.wires.every((w) => !('run' in w)));
  check('board: each stored path visits no cell twice', BOARD.wires.every((w) => new Set(w.solution.map(key)).size === w.solution.length));
  const cells = BOARD.wires.flatMap((w) => w.solution.map(key));
  check('board: no two stored paths share a cell', new Set(cells).size === cells.length);
  check('hints: wires are offered screens first: G, R, Y, B, V', BOARD.hintOrder.join('') === 'GRYBV' && wire(BOARD.hintOrder[0]).system === 'screens');
}

// ---------------------------------------------------------------- the solver, on boards small enough to count by hand
{
  check('solver: a 1 x 3 strip has 1 solution', countSolutions(small(1, 3, [[[0, 0], [0, 2]]]), 9) === 1);
  // A pair along the top of a 2 x 2: straight across, or the long way round the bottom.
  check('solver: a pair along a 2 x 2 edge has 2 solutions (length does not matter)', countSolutions(small(2, 2, [[[0, 0], [0, 1]]]), 9) === 2);
  // Along the top of a 2 x 3: straight, all the way round, or round either lower corner.
  check('solver: a pair along a 2 x 3 edge has 4 solutions', countSolutions(small(2, 3, [[[0, 0], [0, 2]]]), 9) === 4);
  // A blocked cell between the pair forces the long way round.
  check('solver: a blocked cell between a pair is gone round (1 solution)', countSolutions(small(2, 3, [[[0, 0], [0, 2]]], [[0, 1]]), 9) === 1);
  check('solver: …and with the way round blocked too, none', countSolutions(small(2, 3, [[[0, 0], [0, 2]]], [[0, 1], [1, 1]]), 9) === 0);
  const crossed = small(2, 2, [[[0, 0], [1, 1]], [[0, 1], [1, 0]]]);
  check('solver: two pairs that would have to cross have none', countSolutions(crossed, 9) === 0);
  check('solver: stops counting at its limit', countSolutions(small(2, 2, [[[0, 0], [0, 1]]]), 1) === 1);
}

// ---------------------------------------------------------------- the real board's solutions
{
  const started = performance.now();
  const count = countSolutions(BOARD, 1e6);
  const ms = performance.now() - started;
  console.log(`      the board has ${count} distinct solutions (counted in ${ms.toFixed(1)} ms)`);
  check('board: it can be solved, in 112 distinct ways now that wires have no length limit', count === 112, `found ${count} in ${ms.toFixed(1)} ms`);
  const reversed = { ...BOARD, wires: [...BOARD.wires].reverse().map((w) => ({ ...w, ends: [w.ends[1], w.ends[0]] })) };
  check('board: the same 112 with the wires searched in the other order, from the other ends', countSolutions(reversed, 1e6) === 112);
  // Yellow has one route in every answer: with yellow's stored path walled off, nothing is left.
  const withoutYellowsWay = { ...BOARD, scorched: [...BOARD.scorched, [5, 2]] };
  check('board: every answer shares yellow’s route (wall off (5,2) and none is left)', countSolutions(withoutYellowsWay, 9) === 0);
  // Red's only way up is the right-hand column, round the scorch.
  const withoutRight = { ...BOARD, scorched: [...BOARD.scorched, [3, 5]] };
  check('board: red’s only way up is the right-hand column (wall off (3,5) and none is left)', countSolutions(withoutRight, 9) === 0);
  // Yellow's other short route takes (5,3), the cell red must leave by.
  const trap = new RelinkGame(BOARD);
  draw(trap, 'Y', [[4, 2], [5, 2], [5, 3], [6, 3]]);
  trap.pickUp(4, 3);
  const redOut = trap.extend('R', 5, 3);
  check('trap: yellow through (5,3) joins, and leaves red no way out', trap.isConnected('Y') && !redOut.ok && redOut.reason === 'occupied');
  // Green can afford the right-hand column, which is red's only way up.
  const greedy = new RelinkGame(BOARD);
  draw(greedy, 'G', [[3, 4], [3, 5], [2, 5], [2, 4], [1, 4], [1, 3], [0, 3], [0, 2]]);
  const redUp = (draw(greedy, 'R', [[4, 3], [5, 3], [5, 4], [5, 5], [4, 5]]), greedy.extend('R', 3, 5));
  check('trap: green round the right-hand column joins, and blocks red', greedy.isConnected('G') && !redUp.ok && redUp.reason === 'occupied');
}

// ---------------------------------------------------------------- drawing and solving
{
  const game = new RelinkGame(BOARD);
  check('a new board: nothing connected, no cable laid, not solved', game.connectedCount === 0 && BOARD.wires.every((w) => game.used(w.id) === 0) && !game.solved);
  let everyStep = true;
  const kinds = [];
  for (const w of BOARD.wires) {
    const { held, results } = drawSolution(game, w.id);
    everyStep &&= held === w.id && results.every((r) => r.ok);
    kinds.push(results[results.length - 1].kind);
    if (w.id !== BOARD.wires[BOARD.wires.length - 1].id) everyStep &&= !game.solved;
  }
  check('rules: every step of the stored solution is allowed', everyStep);
  check('rules: a wire is connected when it reaches its system', kinds.every((k) => k === 'connected') && game.connectedCount === 5);
  check('rules: the stored solution, drawn, is solved', game.solved);
  check('rules: used() counts the cable laid', BOARD.wires.every((w) => game.used(w.id) === w.solution.length - 1));
  check('rules: a wire held from either end is heading for the other', BOARD.wires.every((w) => key(game.otherEnd(w.id, w.ends[0])) === key(w.ends[1]) && key(game.otherEnd(w.id, w.ends[1])) === key(w.ends[0])));
  check('rules: a solved board may leave cells empty (no wire need fill the grid)', game.solved && BOARD.wires.reduce((n, w) => n + w.solution.length, 0) < BOARD.rows * BOARD.cols - 4);
  check('hints: every wire of the stored solution reads as correct', BOARD.wires.every((w) => game.isCorrect(w.id)) && game.nextHintWire() === null);
}
{
  const game = new RelinkGame(BOARD);
  for (const w of BOARD.wires) draw(game, w.id, [...w.solution].reverse());
  check('rules: a wire drawn from its system back to its breaker counts the same', game.solved && BOARD.wires.every((w) => game.isCorrect(w.id)));
}
{
  // Another way for green: any joined board is solved, not only the stored one.
  const game = new RelinkGame(BOARD);
  for (const id of ['R', 'Y', 'B', 'V']) drawSolution(game, id);
  draw(game, 'G', [[3, 4], [2, 4], [1, 4], [1, 3], [1, 2], [0, 2]]);
  check('rules: any joined board is accepted, not only the stored one', game.solved && !game.isCorrect('G'));
}

// ---------------------------------------------------------------- refusals
{
  const game = new RelinkGame(BOARD);
  drawSolution(game, 'V'); // (2,3) (2,2) (2,1) (2,0)
  // Blue, from (3,1), tries to go up into violet's (2,1).
  game.pickUp(3, 1);
  const before = JSON.stringify(game.path('V'));
  const crossing = game.extend('B', 2, 1);
  check('rules: dragging into a cell another wire uses is refused', !crossing.ok && crossing.reason === 'occupied' && key(crossing.cell) === '2,1');
  check('rules: a refused move overwrites nothing', JSON.stringify(game.path('V')) === before && game.wireAt(2, 1) === 'V' && game.path('B').length === 1);
  const junction = game.extend('B', 3, 2);
  check('rules: a wire may not enter the junction', !junction.ok && junction.reason === 'blocked');
  game.clear('V');
  draw(game, 'B', [[3, 1], [3, 0]]);
  const scorched = game.extend('B', 4, 0);
  check('rules: a wire may not enter a scorched cell', !scorched.ok && scorched.reason === 'blocked' && game.wireAt(4, 0) === null);
  const ontoTerminal = game.extend('B', 2, 0);
  check('rules: a wire may not enter another wire’s terminal (the radio)', !ontoTerminal.ok && ontoTerminal.reason === 'terminal');
  const diagonal = game.extend('B', 4, 1);
  check('rules: no diagonals', !diagonal.ok && diagonal.reason === 'far');
  const jump = game.extend('B', 3, 2 + 1);
  check('rules: a wire only enters a neighbouring cell', !jump.ok && jump.reason === 'far');
  const off = game.extend('B', 3, -1);
  check('a move off the board is refused', !off.ok);
}
{
  // No length limit: the old maximum-run (voltage-drop) rule is gone.
  const game = new RelinkGame(BOARD);
  const { results } = draw(game, 'Y', [[4, 2], [5, 2], [6, 2], [6, 1], [5, 1], [4, 1]]);
  check('rules: a wire may wander as far as it likes (5 steps, past the old run of 3)', results.every((r) => r.ok) && game.used('Y') === 5);
  const long = new RelinkGame(BOARD);
  const way = draw(long, 'Y', [[4, 2], [5, 2], [5, 3], [5, 4], [6, 4], [6, 3]]);
  check('rules: a long way round still connects', way.results.every((r) => r.ok) && long.isConnected('Y') && long.used('Y') === 5);
  const reasons = new Set();
  const all = new RelinkGame(BOARD);
  for (const w of BOARD.wires) {
    all.pickUp(...w.ends[0]);
    for (let r = 0; r < BOARD.rows; r++) for (let c = 0; c < BOARD.cols; c++) {
      const res = all.extend(w.id, r, c);
      if (!res.ok) reasons.add(res.reason);
    }
  }
  check('rules: no move is ever refused for length', !reasons.has('long'), [...reasons].join(', '));
  const back = game.extend('Y', 5, 1);
  check('rules: drawing back shortens a wire', back.ok && back.kind === 'retraced' && game.used('Y') === 4);
}

// ---------------------------------------------------------------- retracing
{
  const game = new RelinkGame(BOARD);
  draw(game, 'G', [[3, 4], [2, 4], [1, 4], [1, 3]]);
  const back = game.extend('G', 1, 4);
  check('rules: stepping back onto the last cell shortens the wire by one', back.ok && back.kind === 'retraced' && game.path('G').length === 3 && game.wireAt(1, 3) === null);
  // Round a square and back onto its own start.
  const loop = new RelinkGame(BOARD);
  draw(loop, 'G', [[3, 4], [3, 5], [2, 5], [2, 4]]);
  const cut = loop.extend('G', 3, 4);
  check('rules: stepping onto an earlier cell of the same wire cuts it back to there', cut.ok && cut.kind === 'retraced' && loop.path('G').length === 1 && loop.wireAt(3, 5) === null && loop.used('G') === 0);
  const joined = new RelinkGame(BOARD);
  drawSolution(joined, 'B');
  const further = joined.extend('B', 6, 0);
  check('a connected wire does not grow past its terminal', !further.ok && joined.path('B').length === 4);
  const undo = joined.extend('B', 5, 1);
  check('rules: a connected wire, retraced, is no longer connected', undo.ok && undo.kind === 'retraced' && !joined.isConnected('B') && joined.connectedCount === 0);
}

// ---------------------------------------------------------------- picking up, clearing, resetting
{
  const game = new RelinkGame(BOARD);
  check('rules: a wire starts at a terminal, not at an empty, junction or scorched cell', game.pickUp(0, 0) === null && game.pickUp(3, 2) === null && game.pickUp(4, 0) === null && game.pickUp(4, 2) === 'Y');
  game.putDown('Y');
  check('a press and release on a terminal leaves no wire behind', game.path('Y').length === 0 && game.wireAt(4, 2) === null);
  check('rules: a wire may start from its system too', game.pickUp(6, 3) === 'Y');
  game.putDown('Y');
  draw(game, 'Y', [[4, 2], [5, 2]]);
  check('rules: a wire can be picked up again by its loose end', game.pickUp(5, 2) === 'Y' && game.path('Y').length === 2);
  check('the middle of a wire is not a handle', (draw(game, 'Y', [[5, 2], [6, 2]]), game.pickUp(5, 2) === null && game.path('Y').length === 3));
  check('rules: clicking a terminal of a partial wire clears it', (game.putDown(game.pickUp(4, 2)), game.path('Y').length === 0 && game.wireAt(6, 2) === null));
  drawSolution(game, 'B');
  game.putDown(game.pickUp(5, 0));
  check('rules: clicking a terminal of a connected wire clears it', game.path('B').length === 0 && game.connectedCount === 0);
  drawSolution(game, 'B');
  drawSolution(game, 'V');
  game.clear('B');
  check('rules: clearing one wire leaves the others', game.path('B').length === 0 && game.isConnected('V') && game.wireAt(4, 1) === null);
  game.reset();
  check('rules: R resets the whole board', game.connectedCount === 0 && BOARD.wires.every((w) => game.path(w.id).length === 0));
}

// ---------------------------------------------------------------- "Show me one wire"
{
  const game = new RelinkGame(BOARD);
  // Violet drawn up through the screens' way; the hint then draws green, which must clear violet, not cross it.
  draw(game, 'V', [[2, 3], [1, 3], [0, 3]]);
  const next = game.nextHintWire();
  const cleared = game.drawSolution(next);
  check('hints: "Show me one wire" draws the next wire correctly (the screens first)', next === 'G' && game.isCorrect('G') && game.isConnected('G'));
  check('hints: a wire in its way is cleared, never crossed', cleared.join() === 'V' && game.path('V').length === 0);
  const order = [];
  for (let id = game.nextHintWire(); id; id = game.nextHintWire()) {
    order.push(id);
    game.drawSolution(id);
  }
  check('hints: the rest follow in the order R, Y, B, V', order.join('') === 'RYBV');
  check('hints: five shown wires solve the board', game.solved);
  const skip = new RelinkGame(BOARD);
  drawSolution(skip, 'G');
  drawSolution(skip, 'R');
  drawSolution(skip, 'B');
  check('hints: wires already correct are skipped (G, R and B drawn: next is Y)', skip.nextHintWire() === 'Y');
  skip.drawSolution('Y');
  check('hints: …then V', skip.nextHintWire() === 'V');
  const all = new RelinkGame(BOARD);
  all.drawEverySolution();
  check('the debug solver’s fill is the solved board', all.solved);
}

// ---------------------------------------------------------------- the hint ladder, on a fake clock
{
  const run = (engineering) => {
    const log = [];
    const ladder = new HintLadder(hintTimes(RELINK, engineering), {
      orion: () => log.push(['orion', ladder.elapsed]),
      ghost: (on) => log.push([on ? 'ghost' : 'fade', ladder.elapsed]),
      button: () => log.push(['button', ladder.elapsed]),
    });
    return { ladder, log };
  };
  const at = (log, what) => log.filter(([w]) => w === what).map(([, t]) => Math.round(t * 10) / 10);
  const STEP = 0.1;
  const advance = (ladder, seconds) => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) ladder.tick(STEP);
  };

  const { ladder, log } = run(1);
  advance(ladder, 24.8);
  check('§5.1 hints: nothing before 25 s', log.length === 0);
  advance(ladder, 0.4);
  check('§5.1 hints: ORION’s line at 25 s', at(log, 'orion').join() === '25', `at ${at(log, 'orion')}`);
  advance(ladder, 19.6);
  check('§5.1 hints: no ghost before 45 s', at(log, 'ghost').length === 0);
  advance(ladder, 0.4);
  check('§5.1 hints: the first ghost wire at 45 s', at(log, 'ghost').join() === '45', `at ${at(log, 'ghost')}`);
  advance(ladder, 3.2);
  check('§5.1 hints: the ghost shows for 3 s', at(log, 'fade').join() === '48', `faded at ${at(log, 'fade')}`);
  advance(ladder, 21.2);
  check('§5.1 hints: no button before 70 s', at(log, 'button').length === 0);
  advance(ladder, 0.6);
  check('§5.1 hints: "Show me one wire" at 70 s', at(log, 'button').join() === '70', `at ${at(log, 'button')}`);
  advance(ladder, 30);
  check('each rung of ORION and the button fires once', at(log, 'orion').length === 1 && at(log, 'button').length === 1);
  check(`a ghost comes back every ${GHOST_EVERY} s after the first`, at(log, 'ghost').slice(0, 4).join() === [45, 45 + GHOST_EVERY, 45 + 2 * GHOST_EVERY, 45 + 3 * GHOST_EVERY].join(), `at ${at(log, 'ghost')}`);
  check('every ghost that showed has faded or is still inside its 3 s', at(log, 'ghost').length - at(log, 'fade').length <= 1);

  const eng = run(2);
  advance(eng.ladder, 19.8);
  const early = eng.log.length;
  advance(eng.ladder, 0.4);
  check('§8 theme: with Engineering 2 the first hint comes at 20 s', early === 0 && at(eng.log, 'orion').join() === '20', `at ${at(eng.log, 'orion')}`);
  advance(eng.ladder, 60);
  check('§8 theme: the later rungs stay at 45 s and 70 s', at(eng.log, 'ghost')[0] === 45 && at(eng.log, 'button').join() === '70');

  // Closed panel: the panel simply does not tick. Twenty seconds open, a long time away, five more.
  const paused = run(1);
  advance(paused.ladder, 20);
  // The panel is closed here for as long as it likes: nothing ticks, and the ladder reads no clock
  // of its own, so the wait is nothing happening between these two lines.
  check('§5.1 hints: twenty seconds open says nothing yet', paused.ladder.elapsed > 19.9 && paused.log.length === 0);
  advance(paused.ladder, 5.2);
  check('§5.1 hints: time closed does not count: ORION after 25 s of open panel', at(paused.log, 'orion').join() === '25');

  // One long step (a tab left in the background) must not leave a ghost showing for good.
  const long = run(1);
  long.ladder.tick(49);
  check('one long step shows the ghost and fades it, in that order', long.log.map(([w]) => w).join() === 'orion,ghost,fade');
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
