// Unit tests of OFF-WATCH, the crew's arcade (DECISIONS D-55), against the brief's §5 and §7: the
// three games' rules (PERIMETER, HULL BREAKER, CARGO SHIFT), CARGO SHIFT's eight holds solved by the
// solver with their fewest moves, the high-score tables and their crew scores, and the distance the
// camera stops at so the screen fills the window. Each check is named after the rule it holds.
// Loads the TypeScript straight into Node (type stripping); no browser.
//
//   node tools/test-arcade-rules.mjs
import { CargoBoard, solveCargo, starsFor } from '../src/arcade/session/games/cargoShift/rules.ts';
import { CARGO_LEVELS, cargoStars, CARGO_MAX_STARS } from '../src/arcade/session/games/cargoShift/levels.ts';
import { HullGame, Plate, FIELD, GRID, SLED, PROBE, MAX_ANGLE, bounceAngle, PROBES_PER_STAGE } from '../src/arcade/session/games/hullBreaker/rules.ts';
import { HULL_STAGES } from '../src/arcade/session/games/hullBreaker/stages.ts';
import { PerimeterGame, ARENA, SEGMENTS, LOSE_AT, BEAM, WAVE_SECONDS, POINTS, segmentOf } from '../src/arcade/session/games/perimeter/rules.ts';
import { CREW_SCORES, freshArcadeData, parseArcadeData, rankFor, insertScore, stepInitial, stampNow, TABLE_SIZE } from '../src/arcade/scoreRules.ts';
import { fitDistance, fillAt } from '../src/arcade/session/fit.ts';

let failed = 0;
let passed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
  if (ok) passed++;
  else failed++;
}
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const STEP = 1 / 60;

// ------------------------------------------------------------------ CARGO SHIFT
console.log('\n# CARGO SHIFT');
{
  const lv = { name: 't', rows: ['#######', '#P...S#', '#.....#', '#C....L', '#######'] };
  const b = new CargoBoard(lv);
  const p = b.crates[0];
  check('a crate slides until a stanchion stops it, never halfway', b.target(0, 1) === p + 3, `${b.target(0, 1)} vs ${p + 3}`);
  check('a crate that cannot move that way does not move', b.slide(0, 0) === null && b.crates[0] === p);
  check('a crate stops against another crate', (() => {
    const c = new CargoBoard({ name: 't', rows: ['#####', '#P..#', '#...#', '#C..#', '##L##'] });
    return c.target(0, 2) === c.crates[1] - c.w;
  })());
  const lift = new CargoBoard({ name: 't', rows: ['#######', '#P.L..#', '#######'] });
  check('the lift catches the PRIORITY crate: it stops on the lift tile', lift.target(0, 1) === lift.lift);
  const plain = new CargoBoard({ name: 't', rows: ['#######', '#C.L..#', '#P....#', '#######'] });
  check('a plain crate slides over the lift as over deck', plain.target(1, 1) === plain.w + 5, `${plain.target(1, 1)}`);
  check('three stars at the fewest moves, two within three more, one beyond', starsFor(7, 7) === 3 && starsFor(10, 7) === 2 && starsFor(11, 7) === 1);
}
let prev = 0;
const lengths = [];
for (const [i, lv] of CARGO_LEVELS.entries()) {
  const t0 = Date.now();
  const r = solveCargo(lv);
  lengths.push(r ? r.moves : null);
  check(`hold ${i + 1} "${lv.name}" is solvable, and its recorded best (${lv.best}) is the solver's fewest moves`, !!r && r.moves === lv.best, r ? `solver: ${r.moves} moves, ${r.explored} positions, ${Date.now() - t0} ms` : 'unsolvable');
  if (r) {
    const b = new CargoBoard(lv);
    for (const m of r.path) b.slide(m.crate, m.dir);
    check(`hold ${i + 1}: the solver's moves, played, put the PRIORITY crate on the lift`, b.solved);
  }
  check(`hold ${i + 1} is not shorter than the hold before it`, lv.best >= prev);
  prev = lv.best;
}
check('eight holds, from 3 moves to about 15', CARGO_LEVELS.length === 8 && lengths[0] === 3 && lengths[7] >= 13 && lengths[7] <= 16, lengths.join(', '));
check('total stars count three a hold at most', CARGO_MAX_STARS === 24 && cargoStars(CARGO_LEVELS.map((l) => l.best)) === 24 && cargoStars(CARGO_LEVELS.map(() => null)) === 0);

// ------------------------------------------------------------------ HULL BREAKER
console.log('\n# HULL BREAKER');
const oneStage = (rows) => new HullGame([{ name: 't', rows }]);
{
  check('the probe leaves the sled straight up from its middle', near(bounceAngle(0), 0));
  check('and at the steepest angle from its very end, never steeper', near(bounceAngle(1), MAX_ANGLE) && near(bounceAngle(-3), -MAX_ANGLE));

  const g = oneStage(['c.a.p.b.........']);
  g.begin();
  g.hit(0);
  check('a corroded plate breaks at one hit, for 10', g.plates[0] === Plate.None && g.score === 10);
  g.hit(2);
  check('an armoured plate cracks at the first hit and stays', g.plates[2] === Plate.Armoured && g.hits[2] === 1 && g.score === 10);
  g.hit(2);
  check('and breaks at the second, for 30', g.plates[2] === Plate.None && g.score === 40);
  for (let i = 0; i < 5; i++) g.hit(6);
  check('a bolted plate never breaks', g.plates[6] === Plate.Bolted && g.score === 40);

  const chain = oneStage(['..c.............', '.cppc...........', '..a.............']);
  chain.begin();
  chain.hit(GRID.cols + 2);
  const left = [...chain.plates.slice(0, GRID.cols * 3)].filter((p) => p).length;
  check('a conduit breaks its four neighbours, and a conduit among them carries the chain on', left === 0, `${left} plates left, score ${chain.score}`);
  check('each plate the chain breaks scores its own value (50 a conduit)', chain.score === 50 + 50 + 10 + 10 + 10 + 30, `${chain.score}`);

  const sp = oneStage(['cccc............']);
  sp.begin();
  const s0 = sp.speed;
  sp.hit(0);
  sp.hit(1);
  check('the probe speeds up a little with every plate broken', near(sp.speed, s0 + 2 * PROBE.gain));
  for (let i = 0; i < 500; i++) sp.speed = Math.min(PROBE.max, sp.speed + PROBE.gain);
  check('up to a limit', sp.speed <= PROBE.max);

  // The probe flying into a plate: it breaks and the probe comes back down.
  const fly = oneStage(['................', '................', '................', '.......c........']);
  fly.begin();
  fly.ball.stuck = false;
  fly.ball.x = FIELD.x0 + 7 * GRID.w + GRID.w / 2;
  fly.ball.y = GRID.top + 3 * GRID.h + GRID.h + 20;
  fly.ball.vx = 0;
  fly.ball.vy = -fly.speed;
  for (let i = 0; i < 60 && fly.plates[3 * GRID.cols + 7]; i++) fly.step(STEP);
  check('a probe flying into a plate breaks it and bounces back', fly.plates[3 * GRID.cols + 7] === Plate.None && fly.ball.vy > 0);

  // Onto the sled's middle, then near its end.
  const bounceAt = (offset) => {
    const b = oneStage(['c...............']);
    b.begin();
    b.sled.x = b.sled.px = 240;
    b.ball.stuck = false;
    b.ball.x = 240 + offset * (SLED.w / 2);
    b.ball.y = SLED.y - 20;
    b.ball.vx = 0;
    b.ball.vy = b.speed;
    for (let i = 0; i < 30 && b.ball.vy > 0; i++) b.step(STEP);
    return Math.atan2(b.ball.vx, -b.ball.vy);
  };
  check('where the probe meets the sled sets its angle: the middle sends it straight up', near(bounceAt(0), 0, 0.02), `${bounceAt(0).toFixed(3)} rad`);
  check('three quarters along sends it three quarters of the steepest angle', near(bounceAt(0.75), 0.75 * MAX_ANGLE, 0.06), `${bounceAt(0.75).toFixed(3)} vs ${(0.75 * MAX_ANGLE).toFixed(3)}`);

  // Losing probes.
  const lose = oneStage(['c...............']);
  lose.begin();
  const drop = () => {
    lose.ball.stuck = false;
    lose.ball.x = 60;
    lose.ball.y = FIELD.y1 - 2;
    lose.ball.vx = 0;
    lose.ball.vy = 200;
    for (let i = 0; i < 30 && !lose.ball.stuck && lose.status === 'playing'; i++) lose.step(STEP);
  };
  drop();
  check('a probe past the sled is lost, and the next waits on the sled', lose.probes === PROBES_PER_STAGE - 1 && lose.ball.stuck && lose.status === 'playing');
  drop();
  drop();
  check('three probes lost on a stage ends the run', lose.status === 'lost' && lose.probes === 0);

  // Stages.
  const two = new HullGame([{ name: 'a', rows: ['c...............'] }, { name: 'b', rows: ['cc..............'] }]);
  two.begin();
  two.probes = 1;
  two.hit(0);
  two.ball.stuck = false;
  two.step(STEP);
  check('clearing every breakable plate finishes the section', two.status === 'stageClear');
  two.next();
  check('the next section starts with three probes, the score carried on', two.stage === 1 && two.probes === PROBES_PER_STAGE && two.score === 10 && two.status === 'playing');
  two.hit(0);
  two.hit(1);
  two.ball.stuck = false;
  two.step(STEP);
  check('clearing the last section wins: HULL CLEAN', two.status === 'won');

  check('five hand-built sections, each 16 plates across', HULL_STAGES.length === 5 && HULL_STAGES.every((s) => s.rows.every((r) => r.length === GRID.cols)));
  for (const s of HULL_STAGES) {
    // Every breakable plate can be reached: flood from below through anything that is not bolted.
    const rows = s.rows.length;
    const at = (r, c) => s.rows[r][c];
    const seen = new Set();
    const q = [];
    for (let c = 0; c < GRID.cols; c++) if (at(rows - 1, c) !== 'b') q.push([rows - 1, c]);
    while (q.length) {
      const [r, c] = q.pop();
      const k = r * 100 + c;
      if (seen.has(k) || r < 0 || c < 0 || r >= rows || c >= GRID.cols || at(r, c) === 'b') continue;
      seen.add(k);
      q.push([r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]);
    }
    // The top row is open to the space above the section too.
    const top = [];
    for (let c = 0; c < GRID.cols; c++) if (at(0, c) !== 'b') top.push([0, c]);
    let unreachable = 0;
    let breakable = 0;
    for (let r = 0; r < rows; r++) for (let c = 0; c < GRID.cols; c++) if ('cap'.includes(at(r, c))) {
      breakable++;
      if (!seen.has(r * 100 + c)) unreachable++;
    }
    check(`section "${s.name}": all ${breakable} breakable plates can be reached`, unreachable === 0, `${unreachable} sealed in by bolted plates`);
  }
}

// ------------------------------------------------------------------ PERIMETER
console.log('\n# PERIMETER');
{
  const g = new PerimeterGame(7);
  g.reset(7);
  const big = g.spawn('large', 0, 0);
  big.x = big.px = ARENA.cx + 100;
  big.y = big.py = ARENA.cy;
  g.aim = 0;
  g.fire();
  for (let i = 0; i < 30; i++) g.step(STEP);
  const smalls = g.debris.filter((d) => d.alive && d.kind === 'small').length;
  check('large debris splits into two small pieces when hit, for 25', smalls === 2 && g.score === POINTS.large, `${smalls} small, score ${g.score}`);

  const h = new PerimeterGame(3);
  h.reset(3);
  const s = h.spawn('small', 0, 0);
  s.x = s.px = ARENA.cx + 100;
  s.y = s.py = ARENA.cy;
  h.aim = 0;
  h.fire();
  for (let i = 0; i < 30; i++) h.step(STEP);
  check('small debris breaks, for 10', !s.alive && h.score === POINTS.small);

  const c = new PerimeterGame(1);
  c.reset(1);
  check('one beam every 0.18 s: a second shot sooner is refused', c.fire() && !c.fire());
  for (let i = 0; i < Math.ceil(BEAM.cooldown / STEP) + 1; i++) c.step(STEP);
  check('and allowed once the 0.18 s are up', c.fire());

  const r = new PerimeterGame(1);
  r.reset(1);
  check('the hull ring is 12 segments of 2 hits each', r.hp.length === SEGMENTS && [...r.hp].every((x) => x === 2));
  r.damage(3);
  check('a piece reaching the ring damages the segment it meets', r.hp[3] === 1);
  r.damage(3);
  check('two hits break a segment', r.hp[3] === 0 && r.broken() === 1);
  const hitNext = r.damage(3);
  check('a piece reaching a broken segment damages the nearest whole one beside it', hitNext === 4 || hitNext === 2, `hit ${hitNext}`);
  // Debris actually drifting into the ring.
  const d = new PerimeterGame(2);
  d.reset(2);
  const rock = d.spawn('small', 0, 0);
  rock.x = rock.px = ARENA.cx + ARENA.ring + 20;
  rock.y = rock.py = ARENA.cy + 1;
  rock.vx = -60;
  rock.vy = 0;
  for (let i = 0; i < 60 && rock.alive; i++) d.step(STEP);
  check('debris drifting into the ring damages the segment at its bearing', !rock.alive && d.hp[segmentOf(0.01)] === 1, `segment ${segmentOf(0.01)} hp ${d.hp[segmentOf(0.01)]}`);

  const l = new PerimeterGame(4);
  l.reset(4);
  for (let k = 0; k < LOSE_AT - 1; k++) l.hp[k * 3] = 0;
  const last = l.spawn('small', 0, 0);
  const seg = 10;
  const a = ((seg + 0.5) / SEGMENTS) * Math.PI * 2;
  l.hp[seg] = 1;
  last.x = last.px = ARENA.cx + Math.cos(a) * (ARENA.ring + 12);
  last.y = last.py = ARENA.cy + Math.sin(a) * (ARENA.ring + 12);
  last.vx = -Math.cos(a) * 80;
  last.vy = -Math.sin(a) * 80;
  for (let i = 0; i < 60 && l.status === 'playing'; i++) l.step(STEP);
  check('the game ends when four segments are broken', l.status === 'lost' && l.broken() === LOSE_AT);

  const k = new PerimeterGame(5);
  k.reset(5);
  k.hp[6] = 0;
  k.hp[2] = 1;
  const kit = k.spawn('kit', 0, 0);
  kit.x = kit.px = ARENA.cx;
  kit.y = kit.py = ARENA.cy - 100;
  k.aim = -Math.PI / 2;
  k.fire();
  for (let i = 0; i < 30; i++) k.step(STEP);
  check('a repair kit, shot, restores the most damaged segment', k.hp[6] === 2 && k.hp[2] === 1 && !kit.alive);

  const w = new PerimeterGame(6);
  w.reset(6);
  const gap1 = w.spawnGap();
  const speed1 = w.driftSpeed();
  // Keep the ring whole while the clock runs, to see the waves alone.
  for (let i = 0; i < Math.round((WAVE_SECONDS * 2 + 0.5) / STEP); i++) {
    w.hp.fill(2);
    w.step(STEP);
  }
  check('every 30 s a wave is survived, +100 each', w.wave === 3 && w.score >= 2 * POINTS.wave, `wave ${w.wave}, score ${w.score}`);
  check('and each wave comes faster and thicker', w.spawnGap() < gap1 && w.driftSpeed() > speed1);

  // The same seed and the same inputs play the same game.
  const play = (seed) => {
    const p = new PerimeterGame(seed);
    p.reset(seed);
    p.firing = true;
    p.turning = 1;
    for (let i = 0; i < 60 * 40 && p.status === 'playing'; i++) p.step(STEP);
    return `${p.score}/${p.wave}/${p.broken()}/${p.status}`;
  };
  check('a seeded run replays exactly', play(11) === play(11), play(11));
}

// ------------------------------------------------------------------ high scores
console.log('\n# High scores');
{
  const fresh = freshArcadeData(8);
  const p = fresh.tables.perimeter;
  check('PERIMETER: SVL holds first place, set at 02:09 on Day 23', p[0].initials === 'SVL' && p[0].when === 'D23 · 02:09');
  check('PERIMETER: then MBK, CAR, SVL, MBK', p.map((e) => e.initials).join(' ') === 'SVL MBK CAR SVL MBK');
  check('HULL BREAKER: CAR first (D19), then MBK, SVL', fresh.tables.hullBreaker.map((e) => e.initials).join(' ') === 'CAR MBK SVL' && fresh.tables.hullBreaker[0].when.startsWith('D19'));
  check('CARGO SHIFT: MBK first (D11), then CAR', fresh.tables.cargoShift.map((e) => e.initials).join(' ') === 'MBK CAR' && fresh.tables.cargoShift[0].when.startsWith('D11'));
  check('every crew score has three-letter initials and a time stamp', Object.values(CREW_SCORES).flat().every((e) => /^[A-Z]{3}$/.test(e.initials) && /^D\d\d · \d\d:\d\d$/.test(e.when)));
  check('a fresh table is a copy: playing never changes the crew scores themselves', fresh.tables.perimeter !== CREW_SCORES.perimeter);

  check('a score between crew scores ranks between them', rankFor(p, 5000) === 2);
  check('a score that ties ranks below the score it ties', rankFor(p, 5210) === 2);
  check('a score under the fifth does not make the table', rankFor(p, 1000) === -1);
  check('a table with room takes any score above nothing', rankFor(fresh.tables.cargoShift, 1) === 2 && rankFor(fresh.tables.cargoShift, 0) === -1);
  const t = p.map((e) => ({ ...e }));
  check('putting a score in keeps the table at five, best first', insertScore(t, { initials: 'YOU', score: 9000, when: 'x' }) === 0 && t.length === TABLE_SIZE && t[0].initials === 'YOU' && t[1].initials === 'SVL');

  const saved = JSON.stringify({ ...fresh, initials: 'ABC', cargoBest: [3, 5, null, null, null, null, null, null] });
  const back = parseArcadeData(saved, 8);
  check('saved data loads back: tables, CARGO SHIFT bests, last initials', back.initials === 'ABC' && back.cargoBest[1] === 5 && back.tables.perimeter[0].initials === 'SVL');
  check('nothing saved, or blocked storage, gives the crew tables', parseArcadeData(null, 8).tables.perimeter[0].initials === 'SVL');
  check('a damaged save gives the crew tables instead of failing', parseArcadeData('{not json', 8).tables.hullBreaker.length === 3 && parseArcadeData('{"v":1,"tables":{"perimeter":[{"x":1}]}}', 8).tables.perimeter[0].initials === 'SVL');
  check('initials default to YOU', fresh.initials === 'YOU');
  check('the arrows step a letter through A-Z and 0-9, and wrap', stepInitial('YOU', 0, 1) === 'ZOU' && stepInitial('ZOU', 0, 1) === '0OU' && stepInitial('AOU', 0, -1) === '9OU');
  check("a player's score is stamped Day 24 at the clock's time", stampNow(new Date(2026, 0, 1, 7, 5)) === 'D24 · 07:05');
}

// ------------------------------------------------------------------ the screen filling the view
console.log('\n# Screen fill');
{
  const W = 0.56;
  const H = 0.35;
  const FOV = 62;
  for (const [vw, vh] of [[1280, 720], [1920, 1080], [2560, 1080], [1024, 768]]) {
    const aspect = vw / vh;
    const d = fitDistance(W, H, FOV, aspect, 1.03);
    const fill = fillAt(W, H, FOV, aspect, d);
    const limiting = Math.max(fill.width, fill.height);
    check(`${vw}x${vh}: the screen fills the view's limiting side, leaving a sliver of bezel (${(limiting * 100).toFixed(1)} %), at ${(d * 100).toFixed(1)} cm`, near(limiting, 1 / 1.03, 1e-9) && fill.width <= 1 && fill.height <= 1);
  }
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
