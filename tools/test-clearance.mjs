// Unit test of Clearance's rules (src/ship/clearance/sim.ts) against what the brief promises the
// player (DECISIONS D-44, §5.3): three waves of rocks and only rocks, a beam that is an instant ray
// with a 0.2 s cooldown and a small snap onto a near miss, rocks that break in one hit except the
// large one (two, and it splits), a shield that takes three bumps and then recharges while the wave
// is dealt again, slower after the second time, and no way to lose. Loads the TypeScript module
// straight into Node (type stripping, Node 23.6+); no browser. The turret itself, its HUD and its
// input are played by tools/test-wake-flow.mjs.
//
//   node tools/test-clearance.mjs
//   node tools/test-clearance.mjs --table candidate.json    the same checks with CLEARANCE keys
//                                                           replaced from a JSON file, for tuning
import { readFileSync } from 'node:fs';
import { ClearanceSim, MISS_RANGE } from '../src/ship/clearance/sim.ts';
import { CLEARANCE as SHIPPED } from '../src/content/tuning.ts';

const tableArg = process.argv.indexOf('--table');
const CLEARANCE = tableArg > 0 ? { ...SHIPPED, ...JSON.parse(readFileSync(process.argv[tableArg + 1], 'utf8')) } : SHIPPED;

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
  if (!ok) failed++;
}

const DT = 1 / 60;
const RAD = Math.PI / 180;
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
const hands = () => ({ turnYaw: 0, turnPitch: 0, mouseYaw: 0, mousePitch: 0, free: false, freeX: 0, freeY: 0, fire: false, assist: false });
const still = hands();
const bearing = (r) => ({ yaw: Math.atan2(r.x, r.z) / RAD, pitch: Math.asin(r.y / Math.hypot(r.x, r.y, r.z)) / RAD, dist: Math.hypot(r.x, r.y, r.z) });
const edge = (r) => Math.asin(r.radius / Math.hypot(r.x, r.y, r.z)) / RAD;
const living = (sim) => sim.rocks.filter((r) => r.alive);
const events = (sim, type) => sim.events.slice(0, sim.eventCount).filter((e) => e.type === type);

/** A game of one wave with one kind of rock, dead ahead and level, with no scan before it. */
function oneRock(size, extra = {}) {
  const cfg = {
    ...CLEARANCE,
    INTRO_SECONDS: 0,
    ELEVATION: [0, 0],
    WAVES: [{ medium: 0, large: 0, small: 0, gap: 1, speed: 6, smallSpeed: 6, arc: 0, [size]: 1 }],
    ...extra,
  };
  const sim = new ClearanceSim(cfg, stream(7));
  sim.step(DT, still); // the scan ends
  sim.step(DT, still); // the rock appears
  return sim;
}
/** Turns the view to a rock, `off` degrees of yaw past its centre, in one step, and fires. */
function fireAt(sim, rock, off = 0) {
  const b = bearing(rock);
  const h = hands();
  h.mouseYaw = b.yaw + off - sim.yaw;
  h.mousePitch = b.pitch - sim.pitch;
  h.fire = true;
  sim.step(DT, h);
}
function wait(sim, seconds, h = still) {
  for (let t = 0; t < seconds - 1e-9; t += DT) sim.step(DT, h);
}

// ---------------------------------------------------------------- the three waves
{
  const sim = new ClearanceSim(CLEARANCE, stream(1));
  const count = (w, size) => sim.plan(w).filter((p) => p.size === size).length;
  check('three waves', sim.waveCount === 3);
  const table = [
    { medium: 4, large: 0, small: 0, arc: 50 },
    { medium: 4, large: 1, small: 0, arc: 56 },
    { medium: 5, large: 1, small: 1, arc: 60 },
  ];
  table.forEach((want, w) => {
    const got = { medium: count(w, 'medium'), large: count(w, 'large'), small: count(w, 'small'), arc: CLEARANCE.WAVES[w].arc };
    check(`wave ${w + 1} is ${want.medium} medium, ${want.large} large, ${want.small} small from a ${want.arc} degree arc`, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got));
  });
  const speeds = CLEARANCE.WAVES.map((w) => w.speed);
  check('each wave is faster than the one before', speeds[0] < speeds[1] && speeds[1] < speeds[2], speeds.join(' < '));
  check('wave 3’s small rocks are its fast ones', CLEARANCE.WAVES[2].smallSpeed > CLEARANCE.WAVES[2].speed);
  check('wave 1 plans one rock every 2 s', sim.plan(0).map((p) => p.at).join() === '0,2,4,6', sim.plan(0).map((p) => p.at).join());
}

// ---------------------------------------------------------------- wave 1, as it plays
{
  const sim = new ClearanceSim(CLEARANCE, stream(11));
  let waveStartedAt = -1;
  const arrivals = [];
  let most = 0;
  let before = 0;
  let introRocks = 0;
  for (let t = 0; t < CLEARANCE.INTRO_SECONDS + 6.5; t += DT) {
    sim.step(DT, still);
    if (sim.phase === 'intro') introRocks += sim.alive;
    if (waveStartedAt < 0 && events(sim, 'waveStart').length) waveStartedAt = sim.time;
    if (sim.alive > before) {
      arrivals.push(sim.time - waveStartedAt);
      most = Math.max(most, sim.alive - before);
    }
    before = sim.alive;
  }
  check(`the scan runs ${CLEARANCE.INTRO_SECONDS} s with nothing in flight`, introRocks === 0 && Math.abs(waveStartedAt - CLEARANCE.INTRO_SECONDS) < 2 * DT, `wave named at ${waveStartedAt.toFixed(2)} s`);
  check('wave 1 sends its rocks one at a time', most === 1 && arrivals.length === 4, `${arrivals.length} arrivals, ${most} at once`);
  check('2 s apart', arrivals.every((a, i) => Math.abs(a - i * 2) < 3 * DT), arrivals.map((a) => a.toFixed(2)).join(', '));
  const far = living(sim).every((r) => r.age > 0.1 || Math.abs(Math.hypot(r.x, r.y, r.z) - CLEARANCE.SPAWN_DISTANCE) < 1);
  check(`rocks appear ${CLEARANCE.SPAWN_DISTANCE} m out`, far);
  const inArc = living(sim).every((r) => Math.abs(bearing(r).yaw) <= CLEARANCE.WAVES[0].arc / 2 + 1);
  check('inside the wave’s arc', inArc);
}

// ---------------------------------------------------------------- what a hit does
for (const size of ['small', 'medium']) {
  const sim = oneRock(size);
  const rock = living(sim)[0];
  fireAt(sim, rock);
  const fired = events(sim, 'fired')[0];
  check(`a ${size} rock breaks in one hit`, fired?.hit === true && events(sim, 'broke').length === 1 && events(sim, 'broke')[0].size === size && sim.alive === 0);
  check(`a broken ${size} rock does not split`, events(sim, 'split').length === 0);
}
{
  const sim = oneRock('large');
  const rock = living(sim)[0];
  fireAt(sim, rock);
  check('a large rock survives the first hit', events(sim, 'fired')[0]?.hit === true && events(sim, 'broke').length === 0 && sim.alive === 1 && rock.hits === 1);
  wait(sim, CLEARANCE.COOLDOWN);
  fireAt(sim, rock);
  const halves = living(sim);
  check('the second hit breaks it', events(sim, 'broke').length === 1 && events(sim, 'broke')[0].size === 'large');
  check('and it splits into two small rocks', events(sim, 'split').length === 1 && halves.length === 2 && halves.every((r) => r.size === 'small' && r.radius === CLEARANCE.RADIUS.small && r.hits === 1));
  const inbound = halves.every((r) => r.x * r.vx + r.y * r.vy + r.z * r.vz < 0);
  check('both still inbound, parting sideways', inbound && Math.sign(halves[0].vx - rock.vx) !== Math.sign(halves[1].vx - rock.vx));
  {
    // Halves nobody shoots must still come to the shield: a rock that slid past would never end the wave.
    const left = oneRock('large');
    const big = living(left)[0];
    fireAt(left, big);
    wait(left, CLEARANCE.COOLDOWN);
    fireAt(left, big);
    let bumps = 0;
    let apart = 0;
    for (let t = 0; t < 30 && left.alive > 0; t += DT) {
      const two = living(left);
      if (two.length === 2) apart = Math.abs(bearing(two[0]).yaw - bearing(two[1]).yaw);
      left.step(DT, still);
      bumps += events(left, 'bump').length;
    }
    check('left alone, both halves reach the shield', bumps === 2 && left.alive === 0, `${bumps} bumps`);
    check('and they have drawn apart by then', apart > 15, `${apart.toFixed(0)} degrees apart at the shield`);
  }
  wait(sim, CLEARANCE.COOLDOWN);
  fireAt(sim, halves[0]);
  wait(sim, CLEARANCE.COOLDOWN);
  fireAt(sim, halves[1]);
  check('each half breaks in one hit', sim.alive === 0);
  sim.step(DT, still);
  check('the last rock of the last wave clears the hull, once', sim.phase === 'done' && events(sim, 'cleared').length === 1);
  sim.step(DT, still);
  check('and nothing more happens after', sim.eventCount === 0 && sim.phase === 'done');
}

// ---------------------------------------------------------------- the laser
{
  // Fired at empty sky, held: one shot at once and one every cooldown after.
  const sim = oneRock('medium', { SPAWN_DISTANCE: 400 });
  const h = hands();
  h.fire = true;
  h.mouseYaw = 40;
  const shots = [];
  for (let t = 0; t < 2 - 1e-9; t += DT) {
    sim.step(DT, h);
    h.mouseYaw = 0;
    if (events(sim, 'fired').length) shots.push(sim.time);
  }
  const gaps = shots.slice(1).map((s, i) => s - shots[i]);
  check('holding fire repeats', shots.length >= 10 && shots.length <= 11, `${shots.length} shots in 2 s`);
  check(`never sooner than the ${CLEARANCE.COOLDOWN} s cooldown`, Math.min(...gaps) >= CLEARANCE.COOLDOWN - DT - 1e-9, `shortest gap ${Math.min(...gaps).toFixed(3)} s`);
  check('and on average exactly the cooldown, whatever the frame rate', Math.abs((shots[shots.length - 1] - shots[0]) / (shots.length - 1) - CLEARANCE.COOLDOWN) < 0.002);
  const miss = sim.events[0];
  check('a miss is drawn out along the aim', events(sim, 'fired')[0] === undefined || Math.abs(Math.hypot(miss.x, miss.y, miss.z) - MISS_RANGE) < 1e-6);
}
{
  const sim = oneRock('medium');
  const h = hands();
  h.fire = true;
  h.mouseYaw = 40;
  sim.step(DT, h);
  h.mouseYaw = 0;
  h.fire = false;
  wait(sim, CLEARANCE.COOLDOWN / 2, h);
  h.fire = true;
  sim.step(DT, h);
  check('a second press inside the cooldown does nothing', events(sim, 'fired').length === 0);
}
{
  const within = oneRock('medium');
  const a = living(within)[0];
  fireAt(within, a, edge(a) + CLEARANCE.ASSIST - 0.15);
  check(`the beam snaps to a rock whose edge is within ${CLEARANCE.ASSIST} degrees`, events(within, 'fired')[0]?.hit === true && events(within, 'broke').length === 1);
  const beyond = oneRock('medium');
  const b = living(beyond)[0];
  fireAt(beyond, b, edge(b) + CLEARANCE.ASSIST + 0.15);
  check('and not to one further off', events(beyond, 'fired')[0]?.hit === false && beyond.alive === 1);
}
{
  // Two rocks in line: the near one takes the hit.
  const sim = new ClearanceSim({ ...CLEARANCE, INTRO_SECONDS: 0, ELEVATION: [0, 0], WAVES: [{ medium: 2, large: 0, small: 0, gap: 2, speed: 6, smallSpeed: 6, arc: 0 }] }, stream(3));
  wait(sim, 2.2);
  const [first, second] = living(sim).sort((p, q) => q.age - p.age);
  fireAt(sim, second);
  check('with one rock behind another, the nearer is hit', !first.alive && second.alive);
}
{
  // The mouse not captured: the beam goes where the cursor is, not to the middle of the view.
  const sim = oneRock('medium');
  const rock = living(sim)[0];
  const h = hands();
  h.mouseYaw = 20;
  sim.step(DT, h);
  h.mouseYaw = 0;
  h.free = true;
  h.freeX = Math.tan((bearing(rock).yaw - 20) * RAD);
  h.fire = true;
  sim.step(DT, h);
  check('a free cursor aims the beam where it points', Math.abs(sim.aimYaw - bearing(rock).yaw) < 0.05 && Math.abs(sim.yaw - 20) < 1e-6 && events(sim, 'fired')[0]?.hit === true, `view ${sim.yaw.toFixed(1)}, beam ${sim.aimYaw.toFixed(2)}`);
}

// ---------------------------------------------------------------- aiming
{
  const sim = new ClearanceSim(CLEARANCE, stream(2));
  const h = hands();
  h.turnYaw = 1;
  h.turnPitch = 1;
  sim.step(DT, h);
  const tap = sim.yaw;
  check('a tapped key is a small correction', tap > 0 && tap < CLEARANCE.KEY_TURN * DT * 0.5, `${tap.toFixed(3)} degrees in one frame`);
  wait(sim, CLEARANCE.KEY_RAMP, h);
  const y0 = sim.yaw;
  wait(sim, 0.2, h);
  check(`a held key turns ${CLEARANCE.KEY_TURN} degrees a second`, Math.abs((sim.yaw - y0) / 0.2 - CLEARANCE.KEY_TURN) < 1, `${((sim.yaw - y0) / 0.2).toFixed(1)}`);
  wait(sim, 3, h);
  check(`the turret stops at ${CLEARANCE.YAW_LIMIT} right and ${CLEARANCE.PITCH_LIMIT} up`, sim.yaw === CLEARANCE.YAW_LIMIT && sim.pitch === CLEARANCE.PITCH_LIMIT);
  h.turnYaw = -1;
  h.turnPitch = -1;
  wait(sim, 4, h);
  check('and at the same to the left and down', sim.yaw === -CLEARANCE.YAW_LIMIT && sim.pitch === -CLEARANCE.PITCH_LIMIT);
  const m = hands();
  m.mouseYaw = 900;
  m.mousePitch = -900;
  sim.step(DT, m);
  check('a thrown mouse stops at the same limits', sim.yaw === CLEARANCE.YAW_LIMIT && sim.pitch === -CLEARANCE.PITCH_LIMIT);
  const f = hands();
  f.free = true;
  f.freeX = 50;
  f.freeY = 50;
  sim.step(DT, f);
  check('and so does a free cursor’s beam', sim.aimYaw <= CLEARANCE.YAW_LIMIT && sim.aimPitch <= CLEARANCE.PITCH_LIMIT);
}

// ---------------------------------------------------------------- the shield
{
  const sim = new ClearanceSim(CLEARANCE, stream(21));
  let bump = null;
  let nextBefore = -1;
  let flaggedFirst = false;
  let pipsBefore = sim.shields;
  for (let t = 0; t < 60 && !bump; t += DT) {
    nextBefore = sim.nextToReach();
    pipsBefore = sim.shields;
    sim.step(DT, still);
    bump = events(sim, 'bump')[0] ?? null;
    if (bump) flaggedFirst = nextBefore >= 0 && !sim.rocks[nextBefore].alive;
  }
  const d = bump ? Math.hypot(bump.x, bump.y, bump.z) - CLEARANCE.RADIUS[bump.size] : NaN;
  check(`a rock that reaches the shield line (${CLEARANCE.SHIELD_LINE} m) bumps it`, !!bump && d <= CLEARANCE.SHIELD_LINE + 1e-9 && d > CLEARANCE.SHIELD_LINE - 1, `at ${d.toFixed(2)} m`);
  check('the bump costs one pip and removes the rock', sim.shields === pipsBefore - 1 && sim.phase === 'wave');
  check('the rock that bumped was the one named next to reach the shield', flaggedFirst);

  let recharge = false;
  let rechargeAt = 0;
  let backAt = 0;
  for (let t = 0; t < 60 && !backAt; t += DT) {
    sim.step(DT, still);
    if (!recharge && events(sim, 'recharge').length) {
      recharge = true;
      rechargeAt = sim.time;
      check('the third bump clears the sky and starts a recharge', sim.phase === 'recharge' && sim.alive === 0 && sim.shields === 0);
    } else if (recharge && sim.phase === 'wave') backAt = sim.time;
  }
  check(`the recharge takes ${CLEARANCE.RECHARGE_SECONDS} s`, Math.abs(backAt - rechargeAt - CLEARANCE.RECHARGE_SECONDS) < 2 * DT, `${(backAt - rechargeAt).toFixed(2)} s`);
  check('then the same wave is dealt again with the shield whole', sim.wave === 0 && sim.restarts === 1 && sim.shields === CLEARANCE.SHIELDS && sim.rocksLeft === 4);
}
{
  // Nobody at the turret at all: the game goes round and round, and never ends against the player.
  const sim = new ClearanceSim(CLEARANCE, stream(33));
  let most = 0;
  let ended = false;
  const speedAt = [];
  for (let t = 0; t < 240; t += DT) {
    sim.step(DT, still);
    most = Math.max(most, sim.alive);
    if (sim.phase === 'done') ended = true;
    const r = living(sim)[0];
    if (r && speedAt[sim.restarts] === undefined) speedAt[sim.restarts] = Math.hypot(r.vx, r.vy, r.vz);
  }
  check('a player who never fires cannot lose: after four minutes it is still wave 1', !ended && sim.wave === 0 && sim.restarts >= 5, `${sim.restarts} restarts`);
  check('and the game is still running', sim.phase !== 'done' && Math.abs(sim.time - 240) < 0.1);
  const ease = CLEARANCE.EASE_AFTER;
  check(`until ${ease} restarts the rocks come at full speed`, Math.abs(speedAt[0] - CLEARANCE.WAVES[0].speed) < 1e-6 && Math.abs(speedAt[ease - 1] - CLEARANCE.WAVES[0].speed) < 1e-6);
  check(`after ${ease} they come 30% slower`, Math.abs(speedAt[ease] / speedAt[0] - CLEARANCE.EASE_SPEED) < 1e-6 && Math.abs(CLEARANCE.EASE_SPEED - 0.7) < 1e-9, `${(speedAt[ease] / speedAt[0]).toFixed(2)} of full speed`);
  check(`never more than ${CLEARANCE.MAX_ROCKS} rocks alive`, most <= CLEARANCE.MAX_ROCKS, `most at once: ${most}`);
}

// ---------------------------------------------------------------- the radar's yellow mark (Perception 2)
{
  const plain = new ClearanceSim(CLEARANCE, stream(5), 1);
  const keen = new ClearanceSim(CLEARANCE, stream(5), 2);
  wait(plain, CLEARANCE.INTRO_SECONDS + 5);
  wait(keen, CLEARANCE.INTRO_SECONDS + 5);
  check('Perception 1: no rock is marked', plain.alive > 0 && plain.flagged() === -1);
  check('Perception 2: the next rock to reach the shield is marked', keen.flagged() >= 0 && keen.flagged() === keen.nextToReach());
}

// ---------------------------------------------------------------- whole games
/**
 * A competent player with a mouse: takes a moment to pick up a new rock, swings to it at a human
 * rate, slowing as the crosshair closes, and clicks once it is on the rock. Always the rock nearest
 * to getting through.
 */
function playMouse(seed, table = CLEARANCE) {
  const sim = new ClearanceSim(table, stream(seed));
  const h = hands();
  let target = null;
  let seen = 0;
  let bumps = 0;
  let most = 0;
  let restarts = 0;
  let widest = 0;
  while (sim.phase !== 'done' && sim.time < 300) {
    for (const r of living(sim)) widest = Math.max(widest, Math.abs(bearing(r).yaw));
    const i = sim.nextToReach();
    const rock = i >= 0 ? sim.rocks[i] : null;
    if (rock !== target || (rock && rock.age < DT * 1.5)) {
      target = rock;
      seen = 0.3;
    }
    h.mouseYaw = 0;
    h.mousePitch = 0;
    h.fire = false;
    seen -= DT;
    if (rock && seen <= 0) {
      const b = bearing(rock);
      const ey = b.yaw - sim.yaw;
      const ep = b.pitch - sim.pitch;
      const off = Math.hypot(ey, ep);
      const move = off > 1e-6 ? Math.min(1, (Math.min(170, 10 + off * 8) * DT) / off) : 0;
      h.mouseYaw = ey * move;
      h.mousePitch = ep * move;
      h.fire = off * (1 - move) <= Math.max(0.25, edge(rock) * 0.8);
    }
    sim.step(DT, h);
    bumps += events(sim, 'bump').length;
    restarts += events(sim, 'recharge').length;
    most = Math.max(most, sim.alive);
  }
  return { seconds: sim.time, done: sim.phase === 'done', bumps, restarts, most, widest };
}
/** Aim assist (the playtest brief, C): the turret aims itself, and the player only holds fire. */
function playAssist(seed, table = CLEARANCE) {
  const sim = new ClearanceSim(table, stream(seed));
  const h = hands();
  h.assist = true;
  h.fire = true;
  let bumps = 0;
  while (sim.phase !== 'done' && sim.time < 300) {
    sim.step(DT, h);
    bumps += events(sim, 'bump').length;
  }
  return { seconds: sim.time, done: sim.phase === 'done', bumps };
}
/** Nobody at the turret: every rock flies its whole path, so the widest bearing any of them has is seen. */
function widestUnplayed(seed, wave) {
  const sim = new ClearanceSim({ ...CLEARANCE, INTRO_SECONDS: 0, WAVES: [CLEARANCE.WAVES[wave]] }, stream(seed));
  let widest = 0;
  while (sim.restarts === 0 && sim.time < 120) {
    sim.step(DT, still);
    for (const r of living(sim)) widest = Math.max(widest, Math.abs(bearing(r).yaw));
  }
  return widest;
}
/** The keys alone: hold toward the rock, let go inside the snap, hold fire while on it. */
function playKeys(seed, table = CLEARANCE) {
  const sim = new ClearanceSim(table, stream(seed));
  const h = hands();
  while (sim.phase !== 'done' && sim.time < 300) {
    const i = sim.nextToReach();
    h.turnYaw = 0;
    h.turnPitch = 0;
    h.fire = false;
    if (i >= 0) {
      const rock = sim.rocks[i];
      const b = bearing(rock);
      const ey = b.yaw - sim.yaw;
      const ep = b.pitch - sim.pitch;
      const slack = edge(rock) + table.ASSIST * 0.5;
      if (Math.abs(ey) > slack * 0.6) h.turnYaw = Math.sign(ey);
      if (Math.abs(ep) > slack * 0.6) h.turnPitch = Math.sign(ep);
      h.fire = Math.hypot(ey, ep) <= slack;
    }
    sim.step(DT, h);
  }
  return { seconds: sim.time, done: sim.phase === 'done' };
}
{
  const SEEDS = Array.from({ length: 60 }, (_, i) => 0x51ab + i * 7919);
  const runs = SEEDS.map((seed) => playMouse(seed));
  const times = runs.map((r) => r.seconds);
  const lo = Math.min(...times);
  const hi = Math.max(...times);
  const mean = times.reduce((a, b) => a + b, 0) / times.length;
  check(`a competent player with a mouse finishes all three waves, on ${SEEDS.length} seeds`, runs.every((r) => r.done));
  check('in 35 to 50 s, the scan and the pauses included', lo >= 35 && hi <= 50, `measured ${lo.toFixed(1)} to ${hi.toFixed(1)} s, mean ${mean.toFixed(1)} s`);
  check('without the shield ever needing a recharge', runs.every((r) => r.restarts === 0), `most bumps in a game: ${Math.max(...runs.map((r) => r.bumps))}`);
  check(`never more than ${CLEARANCE.MAX_ROCKS} rocks alive`, runs.every((r) => r.most <= CLEARANCE.MAX_ROCKS), `most at once: ${Math.max(...runs.map((r) => r.most))}`);

  // The playtest brief, C: rocks come through the front window only. Its flat pane is 44 degrees
  // to either side of the gunner's seat (interior/layout.ts, BAY and SEATS).
  const PANE = 44;
  const played = Math.max(...runs.map((r) => r.widest));
  check('every rock stays inside the front pane while a player shoots (split halves included)', played <= PANE, `widest bearing ${played.toFixed(1)} degrees`);
  const unplayed = Math.max(...[0, 1, 2].flatMap((wave) => SEEDS.slice(0, 20).map((seed) => widestUnplayed(seed, wave))));
  check('and all the way to the shield when nobody does', unplayed <= PANE, `widest bearing ${unplayed.toFixed(1)} degrees`);
  check('the turret turns far enough to reach the widest of them', played <= CLEARANCE.YAW_LIMIT + CLEARANCE.ASSIST && CLEARANCE.YAW_LIMIT <= PANE);

  const assisted = SEEDS.map((seed) => playAssist(seed));
  check('with aim assist, holding fire alone finishes all three rounds on every seed', assisted.every((r) => r.done));
  check('and no rock reaches the hull', assisted.every((r) => r.bumps === 0), `most bumps in a game: ${Math.max(...assisted.map((r) => r.bumps))}`);

  const keys = SEEDS.map((seed) => playKeys(seed));
  const kt = keys.map((r) => r.seconds);
  check('a player with only the keyboard finishes too, on every seed', keys.every((r) => r.done), `${Math.min(...kt).toFixed(1)} to ${Math.max(...kt).toFixed(1)} s`);
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
