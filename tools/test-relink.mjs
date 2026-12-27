// Unit test of Relink's rules (src/ship/relink/rules.ts) and its board (board.ts): the ship's power
// bus, a 6 x 8 grid over the ship's floor plan with a two-cell junction (the engineering bus), two
// scorched cells, and five breakers each to be wired to its system, with no limit on a wire's length.
// Checks the board is the one board.ts describes, that it can be solved (and reports how many answers
// it has), that the stored solution is valid, that wires never cross, overlap, enter the junction, a
// scorched cell or another colour's port, that any joined board is accepted with cells left empty,
// that the hints start with the wire that has the least room, and that the ladder of hints arrives
// at 25, 45 and 70 seconds of open panel.
// Loads the TypeScript straight into Node (type stripping, Node 23.6+); no browser. The panel that
// draws these rules is played with the mouse and keyboard by tools/test-wake-flow.mjs and
// stress_tests/s02-input.mjs.
//
//   node tools/test-relink.mjs
import { BOARD } from '../src/ship/relink/board.ts';
import { RelinkGame, HintLadder, countSolutions, hintTimes, GHOST_EVERY } from '../src/ship/relink/rules.ts';
import { RELINK } from '../src/content/tuning.ts';

/** The answers the cabin's 6 x 7 board had: the ship's board is to be no harder, so it has no fewer. */
const CABIN_ANSWERS = 112;
/** The answers board.ts says this board has. */
const ANSWERS = 256;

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
/** The board with more cells burnt through. */
const walledOff = (...cells) => ({ ...BOARD, scorched: [...BOARD.scorched, ...cells] });

// ---------------------------------------------------------------- the board, as board.ts describes it
{
  check('board: 6 columns by 8 rows, five wires', BOARD.cols === 6 && BOARD.rows === 8 && BOARD.wires.length === 5);
  check('board: the junction (the engineering bus) is (4,2) and (4,3) only', JSON.stringify(BOARD.junction) === '[[4,2],[4,3]]');
  check('board: it has scorched cells, (5,1) and (5,4)', JSON.stringify(BOARD.scorched) === '[[5,1],[5,4]]');
  const taps = { G: [5, 3], V: [3, 2], B: [4, 4], Y: [4, 1], R: [5, 2] };
  const systems = { G: [0, 4, 'consoles'], V: [0, 0, 'radio'], B: [2, 3, 'lights'], R: [2, 0, 'air'], Y: [1, 1, 'doors'] };
  check('board: the taps are green (5,3), violet (3,2), blue (4,4), yellow (4,1), red (5,2)', BOARD.wires.every((w) => key(w.ends[0]) === key(taps[w.id])));
  check('board: CONSOLES (0,4), RADIO (0,0), COMMONS LIGHTS (2,3), AIR PLANT (2,0), DOOR LOCKS (1,1)', BOARD.wires.every((w) => key(w.ends[1]) === key(systems[w.id].slice(0, 2)) && w.system === systems[w.id][2]));
  const taken = new Set([...BOARD.junction, ...BOARD.scorched, ...BOARD.wires.flatMap((w) => w.ends)].map(key));
  check('board: no terminal sits on the junction, a scorched cell or another terminal', taken.size === BOARD.junction.length + BOARD.scorched.length + BOARD.wires.length * 2);
  check('board: every tap is next to the junction', BOARD.wires.every((w) => BOARD.junction.some((j) => Math.abs(j[0] - w.ends[0][0]) + Math.abs(j[1] - w.ends[0][1]) === 1)));
  const colours = { lights: '#3fa7ff', doors: '#ffd23f', air: '#ff5a5f', consoles: '#3ddc84', radio: '#b388ff' };
  check('board: the five circuits: lights blue, doors yellow, air red, consoles green, radio violet', BOARD.wires.every((w) => w.color === colours[w.system]) && new Set(BOARD.wires.map((w) => w.system)).size === 5);
  // Told apart without colour: by a word under each port, and by how light each colour is.
  const { t } = await import('../src/content/strings.ts');
  const words = BOARD.wires.map((w) => t(`relink.port.${w.system}`));
  check('board: each circuit has a word of its own', new Set(words).size === 5 && words.every((w) => /^[A-Z]+$/i.test(w)), words.join());
  const blocked = new Set([...BOARD.junction, ...BOARD.scorched].map(key));
  check('board: each stored path runs tap to system through neighbours, off the junction and the scorch', BOARD.wires.every((w) => {
    const s = w.solution;
    const joined = s.every((p, i) => i === 0 || Math.abs(p[0] - s[i - 1][0]) + Math.abs(p[1] - s[i - 1][1]) === 1);
    return joined && key(s[0]) === key(w.ends[0]) && key(s[s.length - 1]) === key(w.ends[1]) && s.every((p) => !blocked.has(key(p)));
  }));
  check('board: no wire has a run (no length limit)', BOARD.wires.every((w) => !('run' in w)));
  check('board: each stored path visits no cell twice', BOARD.wires.every((w) => new Set(w.solution.map(key)).size === w.solution.length));
  const cells = BOARD.wires.flatMap((w) => w.solution.map(key));
  check('board: no two stored paths share a cell', new Set(cells).size === cells.length);
  check('hints: every wire is offered once, the door locks first: Y, V, B, R, G', BOARD.hintOrder.join('') === 'YVBRG' && wire(BOARD.hintOrder[0]).system === 'doors');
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
  check('board: it can be solved', count > 0, `found ${count} in ${ms.toFixed(1)} ms`);
  check(`board: no harder than the cabin's board: at least its ${CABIN_ANSWERS} answers`, count >= CABIN_ANSWERS, `${count}`);
  check(`board: ${ANSWERS} distinct solutions, as board.ts says`, count === ANSWERS, `${count}`);
  const reversed = { ...BOARD, wires: [...BOARD.wires].reverse().map((w) => ({ ...w, ends: [w.ends[1], w.ends[0]] })) };
  check('board: the same count with the wires searched in the other order, from the other ends', countSolutions(reversed, 1e6) === count);
  // The hints start with yellow because it has the least room: one route in every answer.
  check('hints: the first wire offered has one route in every answer (wall off any cell of it and none is left)', wire(BOARD.hintOrder[0]).solution.slice(1, -1).every((cell) => countSolutions(walledOff(cell), 9) === 0));
  // The scorched cells send red and green aft: each has one cell to leave its tap by.
  check('board: red and green leave the bus aft (wall off (6,2) or (6,3) and none is left)', countSolutions(walledOff([6, 2]), 9) === 0 && countSolutions(walledOff([6, 3]), 9) === 0);
  // Red cutting inside, up yellow's column, joins and leaves yellow no way out.
  const inside = new RelinkGame(BOARD);
  draw(inside, 'R', [[5, 2], [6, 2], [6, 1], [6, 0], [5, 0], [4, 0], [3, 0], [3, 1], [2, 1], [2, 0]]);
  inside.pickUp(4, 1);
  const yellowUp = inside.extend('Y', 3, 1);
  const yellowRound = inside.extend('Y', 4, 0);
  check('trap: red cutting inside joins, and leaves yellow no way out', inside.isConnected('R') && !yellowUp.ok && yellowUp.reason === 'occupied' && !yellowRound.ok && yellowRound.reason === 'occupied');
  // Green cutting inside, through the Commons' starboard side, joins and boxes blue in.
  const greedy = new RelinkGame(BOARD);
  draw(greedy, 'G', [[5, 3], [6, 3], [6, 4], [6, 5], [5, 5], [4, 5], [3, 5], [3, 4], [2, 4], [1, 4], [0, 4]]);
  greedy.pickUp(4, 4);
  const blueUp = greedy.extend('B', 3, 4);
  const blueOut = greedy.extend('B', 4, 5);
  check('trap: green cutting inside joins, and boxes blue in', greedy.isConnected('G') && !blueUp.ok && blueUp.reason === 'occupied' && !blueOut.ok && blueOut.reason === 'occupied');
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
  // Another way for blue: any joined board is solved, not only the stored one.
  const game = new RelinkGame(BOARD);
  for (const id of ['R', 'Y', 'G', 'V']) drawSolution(game, id);
  draw(game, 'B', [[4, 4], [3, 4], [3, 3], [2, 3]]);
  check('rules: any joined board is accepted, not only the stored one', game.solved && !game.isCorrect('B'));
}

// ---------------------------------------------------------------- refusals
{
  const game = new RelinkGame(BOARD);
  drawSolution(game, 'V'); // (3,2) (2,2) (1,2) (0,2) (0,1) (0,0)
  // Yellow, from (4,1) up to (2,1), tries to go across into violet's (2,2).
  draw(game, 'Y', [[4, 1], [3, 1], [2, 1]]);
  const before = JSON.stringify(game.path('V'));
  const crossing = game.extend('Y', 2, 2);
  check('rules: dragging into a cell another wire uses is refused', !crossing.ok && crossing.reason === 'occupied' && key(crossing.cell) === '2,2');
  check('rules: a refused move overwrites nothing', JSON.stringify(game.path('V')) === before && game.wireAt(2, 2) === 'V' && game.path('Y').length === 3);
  game.clear('V');
  game.clear('Y');
  game.pickUp(4, 1);
  const junction = game.extend('Y', 4, 2);
  check('rules: a wire may not enter the junction', !junction.ok && junction.reason === 'blocked');
  const scorched = game.extend('Y', 5, 1);
  check('rules: a wire may not enter a scorched cell', !scorched.ok && scorched.reason === 'blocked' && game.wireAt(5, 1) === null);
  game.extend('Y', 4, 0);
  game.extend('Y', 3, 0);
  const ontoTerminal = game.extend('Y', 2, 0);
  check('rules: a wire may not enter another wire’s terminal (the air plant)', !ontoTerminal.ok && ontoTerminal.reason === 'terminal');
  const diagonal = game.extend('Y', 2, 1);
  check('rules: no diagonals', !diagonal.ok && diagonal.reason === 'far');
  const jump = game.extend('Y', 3, 2);
  check('rules: a wire only enters a neighbouring cell', !jump.ok && jump.reason === 'far');
  const off = game.extend('Y', 3, -1);
  check('a move off the board is refused', !off.ok);
}
{
  // No length limit.
  const game = new RelinkGame(BOARD);
  const { results } = draw(game, 'Y', [[4, 1], [4, 0], [5, 0], [6, 0], [6, 1], [7, 1]]);
  check('rules: a wire may wander as far as it likes (5 steps away from its system)', results.every((r) => r.ok) && game.used('Y') === 5);
  const long = new RelinkGame(BOARD);
  const way = draw(long, 'B', [[4, 4], [4, 5], [3, 5], [2, 5], [2, 4], [2, 3]]);
  check('rules: a long way round still connects', way.results.every((r) => r.ok) && long.isConnected('B') && long.used('B') === 5);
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
  const back = game.extend('Y', 6, 1);
  check('rules: drawing back shortens a wire', back.ok && back.kind === 'retraced' && game.used('Y') === 4);
}

// ---------------------------------------------------------------- retracing
{
  const game = new RelinkGame(BOARD);
  draw(game, 'G', [[5, 3], [6, 3], [6, 4], [7, 4]]);
  const back = game.extend('G', 6, 4);
  check('rules: stepping back onto the last cell shortens the wire by one', back.ok && back.kind === 'retraced' && game.path('G').length === 3 && game.wireAt(7, 4) === null);
  // Round a square and back onto its own start.
  const loop = new RelinkGame(BOARD);
  draw(loop, 'B', [[4, 4], [4, 5], [3, 5], [3, 4]]);
  const cut = loop.extend('B', 4, 4);
  check('rules: stepping onto an earlier cell of the same wire cuts it back to there', cut.ok && cut.kind === 'retraced' && loop.path('B').length === 1 && loop.wireAt(4, 5) === null && loop.used('B') === 0);
  const joined = new RelinkGame(BOARD);
  drawSolution(joined, 'Y');
  const further = joined.extend('Y', 0, 1);
  check('a connected wire does not grow past its terminal', !further.ok && joined.path('Y').length === 4);
  const undo = joined.extend('Y', 2, 1);
  check('rules: a connected wire, retraced, is no longer connected', undo.ok && undo.kind === 'retraced' && !joined.isConnected('Y') && joined.connectedCount === 0);
}

// ---------------------------------------------------------------- picking up, clearing, resetting
{
  const game = new RelinkGame(BOARD);
  check('rules: a wire starts at a terminal, not at an empty, junction or scorched cell', game.pickUp(0, 3) === null && game.pickUp(4, 2) === null && game.pickUp(5, 1) === null && game.pickUp(4, 1) === 'Y');
  game.putDown('Y');
  check('a press and release on a terminal leaves no wire behind', game.path('Y').length === 0 && game.wireAt(4, 1) === null);
  check('rules: a wire may start from its system too', game.pickUp(1, 1) === 'Y');
  game.putDown('Y');
  draw(game, 'Y', [[4, 1], [3, 1]]);
  check('rules: a wire can be picked up again by its loose end', game.pickUp(3, 1) === 'Y' && game.path('Y').length === 2);
  check('the middle of a wire is not a handle', (draw(game, 'Y', [[3, 1], [2, 1]]), game.pickUp(3, 1) === null && game.path('Y').length === 3));
  check('rules: clicking a terminal of a partial wire clears it', (game.putDown(game.pickUp(4, 1)), game.path('Y').length === 0 && game.wireAt(2, 1) === null));
  drawSolution(game, 'B');
  game.putDown(game.pickUp(2, 3));
  check('rules: clicking a terminal of a connected wire clears it', game.path('B').length === 0 && game.connectedCount === 0);
  drawSolution(game, 'B');
  drawSolution(game, 'V');
  game.clear('B');
  check('rules: clearing one wire leaves the others', game.path('B').length === 0 && game.isConnected('V') && game.wireAt(3, 4) === null);
  game.reset();
  check('rules: R resets the whole board', game.connectedCount === 0 && BOARD.wires.every((w) => game.path(w.id).length === 0));
}

// ---------------------------------------------------------------- "Show me one wire"
{
  const game = new RelinkGame(BOARD);
  // Violet drawn up through yellow's way; the hint then draws yellow, which must clear violet, not cross it.
  draw(game, 'V', [[3, 2], [3, 1], [2, 1]]);
  const next = game.nextHintWire();
  const cleared = game.drawSolution(next);
  check('hints: "Show me one wire" draws the next wire correctly (the door locks first)', next === 'Y' && game.isCorrect('Y') && game.isConnected('Y'));
  check('hints: a wire in its way is cleared, never crossed', cleared.join() === 'V' && game.path('V').length === 0);
  const order = [];
  for (let id = game.nextHintWire(); id; id = game.nextHintWire()) {
    order.push(id);
    game.drawSolution(id);
  }
  check('hints: the rest follow in the order V, B, R, G', order.join('') === 'VBRG');
  check('hints: five shown wires solve the board', game.solved);
  const skip = new RelinkGame(BOARD);
  drawSolution(skip, 'Y');
  drawSolution(skip, 'B');
  drawSolution(skip, 'R');
  check('hints: wires already correct are skipped (Y, B and R drawn: next is V)', skip.nextHintWire() === 'V');
  skip.drawSolution('V');
  check('hints: …then G', skip.nextHintWire() === 'G');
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
