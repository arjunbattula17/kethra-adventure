// Unit test of Relink's rules (src/ship/relink/rules.ts) and its board (board.ts) against what the
// brief's §5.1 promises the player: one board with exactly one solution, wires that never cross
// or overwrite each other, every cell used, any valid full board accepted, and a ladder of hints
// that arrives at 25, 45 and 70 seconds of open panel. Loads the TypeScript straight into Node
// (type stripping, Node 23.6+); no browser. The panel that draws these rules is played with the
// mouse and keyboard by tools/test-wake-flow.mjs.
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
/** Draws a path cell by cell, as a drag would: picks up at the first cell, then extends. */
function draw(game, id, cells) {
  const held = game.pickUp(cells[0][0], cells[0][1]);
  const results = cells.slice(1).map(([r, c]) => game.extend(id, r, c));
  return { held, results };
}
const drawSolution = (game, id) => draw(game, id, wire(id).solution);

// ---------------------------------------------------------------- the board (§5.1 "use exactly this one")
{
  check('§5.1 board: 6 x 6 with five wires', BOARD.size === 6 && BOARD.wires.length === 5);
  const expected = { R: [[0, 2], [5, 3]], G: [[1, 3], [5, 4]], B: [[1, 4], [3, 3]], Y: [[2, 1], [3, 4]], V: [[1, 1], [3, 2]] };
  check('§5.1 board: the terminals are the brief’s', BOARD.wires.every((w) => JSON.stringify(w.ends) === JSON.stringify(expected[w.id])));
  const colours = { R: '#e5484d', G: '#46c27a', B: '#3d8bfd', Y: '#f5c518', V: '#a78bfa' };
  const symbols = { R: 'triangle', G: 'circle', B: 'square', Y: 'star', V: 'diamond' };
  check('§5.1 board: each wire has the brief’s colour and its own symbol', BOARD.wires.every((w) => w.color === colours[w.id] && w.symbol === symbols[w.id]));
  check('§5.1 board: each stored path runs terminal to terminal through neighbours', BOARD.wires.every((w) => {
    const s = w.solution;
    const joined = s.every((p, i) => i === 0 || Math.abs(p[0] - s[i - 1][0]) + Math.abs(p[1] - s[i - 1][1]) === 1);
    return joined && String(s[0]) === String(w.ends[0]) && String(s[s.length - 1]) === String(w.ends[1]);
  }));
  const cells = BOARD.wires.flatMap((w) => w.solution.map(String));
  check('§5.1 board: the stored solution uses all 36 cells, each once', cells.length === 36 && new Set(cells).size === 36);
  check('§5.1 hints: wires are offered in the order B, V, Y, G, R', BOARD.hintOrder.join('') === 'BVYGR');
}

// ---------------------------------------------------------------- the solver, on boards small enough to count by hand
{
  // One wire across the top of a 2 x 2: the only way to use all four cells is round the bottom.
  const loop = { size: 2, wires: [{ id: 'R', ends: [[0, 0], [0, 1]], solution: [] }], hintOrder: [] };
  check('solver: a 2 x 2 with one pair along an edge has 1 solution', countSolutions(loop, 9) === 1);
  // Opposite corners of a 2 x 2: any path leaves a cell empty.
  const diagonal = { size: 2, wires: [{ id: 'R', ends: [[0, 0], [1, 1]], solution: [] }], hintOrder: [] };
  check('solver: a 2 x 2 with one pair on a diagonal has none', countSolutions(diagonal, 9) === 0);
  // Opposite corners of a 3 x 3: the two S-shaped paths through all nine cells.
  const snake = { size: 3, wires: [{ id: 'R', ends: [[0, 0], [2, 2]], solution: [] }], hintOrder: [] };
  check('solver: a 3 x 3 with one pair on opposite corners has 2 solutions', countSolutions(snake, 9) === 2, `counted ${countSolutions(snake, 9)}`);
  check('solver: stops counting at its limit', countSolutions(snake, 1) === 1);
  // Two pairs on a 2 x 2, each along its own row: one solution, and none if they must cross.
  const rows = { size: 2, wires: [{ id: 'R', ends: [[0, 0], [0, 1]], solution: [] }, { id: 'G', ends: [[1, 0], [1, 1]], solution: [] }], hintOrder: [] };
  const crossed = { size: 2, wires: [{ id: 'R', ends: [[0, 0], [1, 1]], solution: [] }, { id: 'G', ends: [[0, 1], [1, 0]], solution: [] }], hintOrder: [] };
  check('solver: two pairs side by side have 1 solution', countSolutions(rows, 9) === 1);
  check('solver: two pairs that would have to cross have none', countSolutions(crossed, 9) === 0);
}

// ---------------------------------------------------------------- exactly one solution (§5.1 "it has exactly one solution")
{
  const started = performance.now();
  const count = countSolutions(BOARD, 3);
  const ms = performance.now() - started;
  check('§5.1 board: the solver finds exactly one solution', count === 1, `found ${count} in ${ms.toFixed(0)} ms`);
  // The same answer whichever wire the search starts with, and whichever terminal of each.
  const reversed = { ...BOARD, wires: [...BOARD.wires].reverse().map((w) => ({ ...w, ends: [w.ends[1], w.ends[0]] })) };
  check('§5.1 board: one solution with the wires searched in the other order too', countSolutions(reversed, 3) === 1);
}

// ---------------------------------------------------------------- drawing and solving
{
  const game = new RelinkGame(BOARD);
  check('a new board: nothing connected, 36 cells empty, not solved', game.connectedCount === 0 && game.emptyCells().length === 36 && !game.solved);
  let everyStep = true;
  const kinds = [];
  for (const w of BOARD.wires) {
    const { held, results } = drawSolution(game, w.id);
    everyStep &&= held === w.id && results.every((r) => r.ok);
    kinds.push(results[results.length - 1].kind);
    if (w.id !== BOARD.wires[BOARD.wires.length - 1].id) everyStep &&= !game.solved;
  }
  check('§5.1 rules: every step of the stored solution is allowed', everyStep);
  check('§5.1 rules: a wire is connected when it reaches its matching terminal', kinds.every((k) => k === 'connected') && game.connectedCount === 5);
  check('§5.1 rules: the stored solution, drawn, is solved (five connected, 36 cells used)', game.solved && game.filled && game.emptyCells().length === 0);
  check('hints: every wire of the stored solution reads as correct', BOARD.wires.every((w) => game.isCorrect(w.id)) && game.nextHintWire() === null);
}
{
  // A wire may be drawn from either terminal.
  const game = new RelinkGame(BOARD);
  for (const w of BOARD.wires) draw(game, w.id, [...w.solution].reverse());
  check('§5.1 rules: a wire drawn from its other terminal counts the same (any valid answer)', game.solved && BOARD.wires.every((w) => game.isCorrect(w.id)));
}

// ---------------------------------------------------------------- refusals (§5.1 "wires can never cross or overlap")
{
  const game = new RelinkGame(BOARD);
  drawSolution(game, 'V'); // (1,1) (1,2) (2,2) (3,2)
  // Yellow, from (2,1), tries to go right into violet's (2,2).
  game.pickUp(2, 1);
  const before = JSON.stringify(game.path('V'));
  const crossing = game.extend('Y', 2, 2);
  check('§5.1 rules: dragging into a cell another wire uses is refused', !crossing.ok && crossing.reason === 'occupied' && String(crossing.cell) === '2,2');
  check('§5.1 rules: a refused move overwrites nothing', JSON.stringify(game.path('V')) === before && game.wireAt(2, 2) === 'V' && game.path('Y').length === 1);
  // Yellow tries to go up into violet's terminal at (1,1).
  const ontoTerminal = game.extend('Y', 1, 1);
  check('§5.1 rules: a wire may not enter another wire’s terminal', !ontoTerminal.ok && (ontoTerminal.reason === 'terminal' || ontoTerminal.reason === 'occupied'));
  game.clear('V');
  const freeTerminal = game.extend('Y', 1, 1);
  check('§5.1 rules: nor that terminal while its own wire is not drawn', !freeTerminal.ok && freeTerminal.reason === 'terminal');
  const diagonal = game.extend('Y', 3, 2);
  check('§5.1 rules: no diagonals', !diagonal.ok && diagonal.reason === 'far');
  const jump = game.extend('Y', 4, 1);
  check('§5.1 rules: a wire only enters a neighbouring cell', !jump.ok && jump.reason === 'far');
  const off = game.extend('Y', 2, -1);
  check('a move off the board is refused', !off.ok);
}

// ---------------------------------------------------------------- retracing (§5.1 "dragging back over your own wire shortens it")
{
  const game = new RelinkGame(BOARD);
  draw(game, 'Y', [[2, 1], [3, 1], [4, 1], [4, 2]]);
  const back = game.extend('Y', 4, 1);
  check('§5.1 rules: stepping back onto the last cell shortens the wire by one', back.ok && back.kind === 'retraced' && game.path('Y').length === 3 && game.wireAt(4, 2) === null);
  // Round a square and back onto its own start: yellow from (2,1) goes left, down, right, and the
  // next cell up is the terminal it started from.
  const loop = new RelinkGame(BOARD);
  draw(loop, 'Y', [[2, 1], [2, 0], [3, 0], [3, 1]]);
  const cut = loop.extend('Y', 2, 1);
  check('§5.1 rules: stepping onto an earlier cell of the same wire cuts it back to there', cut.ok && cut.kind === 'retraced' && loop.path('Y').length === 1 && loop.wireAt(2, 0) === null && loop.wireAt(3, 1) === null);
  // A connected wire can still be shortened, and is then no longer connected.
  const joined = new RelinkGame(BOARD);
  drawSolution(joined, 'B');
  const further = joined.extend('B', 3, 4);
  check('a connected wire does not grow past its terminal', !further.ok && joined.path('B').length === 4);
  const undo = joined.extend('B', 2, 3);
  check('§5.1 rules: a connected wire, retraced, is no longer connected', undo.ok && undo.kind === 'retraced' && !joined.isConnected('B') && joined.connectedCount === 0);
}

// ---------------------------------------------------------------- picking up, clearing, resetting
{
  const game = new RelinkGame(BOARD);
  check('§5.1 rules: a wire starts at a terminal, not at an empty cell', game.pickUp(4, 4) === null && game.pickUp(2, 1) === 'Y');
  game.putDown('Y');
  check('a press and release on a terminal leaves no wire behind', game.path('Y').length === 0 && game.wireAt(2, 1) === null);
  draw(game, 'Y', [[2, 1], [3, 1], [4, 1]]);
  check('§5.1 rules: a wire can be picked up again by its loose end', game.pickUp(4, 1) === 'Y' && game.path('Y').length === 3);
  check('the middle of a wire is not a handle', game.pickUp(3, 1) === null && game.path('Y').length === 3);
  game.extend('Y', 4, 2);
  check('…and carries on from there', game.path('Y').length === 4);
  check('§5.1 rules: clicking a terminal of a partial wire clears it', (game.putDown(game.pickUp(2, 1)), game.path('Y').length === 0 && game.wireAt(4, 1) === null));
  drawSolution(game, 'B');
  game.putDown(game.pickUp(3, 3));
  check('§5.1 rules: clicking a terminal of a connected wire clears it', game.path('B').length === 0 && game.connectedCount === 0);
  drawSolution(game, 'B');
  drawSolution(game, 'V');
  game.clear('B');
  check('§5.1 rules: clearing one wire leaves the others', game.path('B').length === 0 && game.isConnected('V') && game.wireAt(2, 4) === null);
  game.reset();
  check('§5.1 rules: R resets the whole board', game.connectedCount === 0 && game.emptyCells().length === 36);
}

// ---------------------------------------------------------------- "every cell must be used"
{
  // The real board has one solution, so it has no way to join all five and leave a cell empty.
  // The rule is shown on boards small enough to have one: a pair along the top of a 3 x 3.
  const small = { size: 3, wires: [{ id: 'R', color: '', symbol: 'triangle', ends: [[0, 0], [0, 2]], solution: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2]] }], hintOrder: ['R'] };
  const straight = new RelinkGame(small);
  draw(straight, 'R', [[0, 0], [0, 1], [0, 2]]);
  check('§5.1 rules: all wires connected with cells left empty is not solved', straight.connectedCount === 1 && !straight.filled && !straight.solved);
  check('§5.1 rules: the empty cells are the ones to pulse', straight.emptyCells().length === 6 && straight.emptyCells().every(([r]) => r > 0));
  const detour = new RelinkGame(small);
  draw(detour, 'R', [[0, 0], [1, 0], [2, 0], [2, 1], [1, 1], [0, 1], [0, 2]]);
  check('a longer connected path that still skips cells is not solved', detour.connectedCount === 1 && !detour.solved);
  // A pair along the top of a 2 x 2: the stored path is the direct one, the full board goes round.
  const round = { size: 2, wires: [{ id: 'R', color: '', symbol: 'triangle', ends: [[0, 0], [0, 1]], solution: [[0, 0], [0, 1]] }], hintOrder: ['R'] };
  const full = new RelinkGame(round);
  draw(full, 'R', [[0, 0], [1, 0], [1, 1], [0, 1]]);
  check('§5.1 rules: any valid full answer is accepted, not only the stored one', full.solved && !full.isCorrect('R'));

  // On the real board: four wires as stored and the fifth not drawn.
  const game = new RelinkGame(BOARD);
  for (const id of ['B', 'V', 'G', 'Y']) drawSolution(game, id);
  check('§5.1 rules: four of five connected is not solved', game.connectedCount === 4 && !game.solved && game.emptyCells().length === 11);
  // A legal wire that is not the solution's: green through blue's corridor, so blue cannot be joined.
  const wrong = new RelinkGame(BOARD);
  draw(wrong, 'G', [[1, 3], [2, 3], [2, 4], [2, 5], [3, 5], [4, 5], [5, 5], [5, 4]]);
  check('a legal wire that is not the solution’s connects', wrong.isConnected('G') && !wrong.isCorrect('G'));
  check('…and is not mistaken for solved', !wrong.solved && wrong.nextHintWire() === 'B');
  wrong.pickUp(1, 4);
  const blocked = wrong.extend('B', 2, 4);
  check('…and the wire it blocks is refused, not allowed to cross it', !blocked.ok && blocked.reason === 'occupied');
}

// ---------------------------------------------------------------- "Show me one wire"
{
  const game = new RelinkGame(BOARD);
  // Green drawn through blue's cells; the hint then draws blue, which must clear green, not cross it.
  draw(game, 'G', [[1, 3], [2, 3], [2, 4], [2, 5]]);
  const next = game.nextHintWire();
  const cleared = game.drawSolution(next);
  check('§5.1 hints: "Show me one wire" draws the next wire correctly', next === 'B' && game.isCorrect('B') && game.isConnected('B'));
  check('§5.1 hints: a wire in its way is cleared, never crossed', cleared.join() === 'G' && game.path('G').length === 0);
  const order = [];
  for (let id = game.nextHintWire(); id; id = game.nextHintWire()) {
    order.push(id);
    game.drawSolution(id);
  }
  check('§5.1 hints: the rest follow in the order V, Y, G, R', order.join('') === 'VYGR');
  check('§5.1 hints: five shown wires solve the board', game.solved);
  const skip = new RelinkGame(BOARD);
  drawSolution(skip, 'B');
  drawSolution(skip, 'Y');
  check('§5.1 hints: wires already correct are skipped (B and Y drawn: next is V)', skip.nextHintWire() === 'V');
  skip.drawSolution('V');
  check('§5.1 hints: …then G', skip.nextHintWire() === 'G');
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
