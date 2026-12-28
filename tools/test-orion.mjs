// Unit test of what ORION's walking frame does with the player (src/ship/orion/mind.ts, DECISIONS D-56 and D-65),
// against what the story bible asks of what leads them: it goes the way to the objective 3 to 5 m ahead; left more
// than 8 m behind it stops, turns to them and waits; out of their sight it comes back until it can see them; passed,
// it is in front again; at the thing it stands beside it, points it out and faces them; it blocks no doorway; it never
// vanishes and never jumps where it could be seen to; and it looks for the way no more than four times a second. And
// that whatever it does its feet stay where they are planted, no joint leaves its range, and it touches no wall. And the
// doors that open by themselves are open by the time it is in them.
//
// The walks are over the ship's own layout (interior/shipLayout.ts), with a player who follows the same way at the
// game's own paces. How it walks and finds its way are tools/test-orion-walk.mjs's; the frame in the real ship, with
// what stands about on the decks, is tools/test-orion-flow.mjs's. No browser.
//
//   node tools/test-orion.mjs
//   node tools/test-orion.mjs --part=1/3     a share of them, to run three side by side
import { checks, stream } from './lib/ts-hooks.mjs';
import { DT, HALF_WIDTH, ORION, OrionGait, STACKS, TABLES, Watch, half, inJoint, navPath, onDeck, ship, through, wrap } from './lib/orionWatch.mjs';

const { OrionMind } = await import('../src/ship/orion/mind.ts');
const { AUTO_DOOR, PLAYER } = await import('../src/content/tuning.ts');
const { AUTO_IDS, CAPSULES, LOCKED_IDS, MANIFOLD, PORTALS, RELINK_TERMINAL, SEATS, SUIT_LOCKER, WAKE_SPOT, WORKBENCH, ZONES, portal, portalApproach } = await import('../src/ship/interior/shipLayout.ts');

const [PART, PARTS] = (/^--part=(\d+)\/(\d+)$/.exec(process.argv.find((a) => a.startsWith('--part=')) ?? '') ?? [0, 1, 1]).slice(1).map(Number);
let block = 0;
/** Whether the next block of checks is this run's to do. */
const mine = () => block++ % PARTS === PART - 1;
const { check, done } = checks();
const WALK = PLAYER.WALK_SPEED;
const RUN = PLAYER.SPRINT_SPEED;

/** A player and the frame: `step` moves the one, by a velocity, and then the other, and notes what the eye would catch. */
class Walk {
  constructor(from, goal, { nav = ship(LOCKED_IDS), yaw = 0, seed = 5, awake = true, watched = true } = {}) {
    this.nav = nav;
    this.watched = watched;
    this.s = { px: from.x, pz: from.z, yaw, held: false, talking: false, speaking: false, watched: true, goal: goal ? { by: null, ...goal } : null };
    this.gait = new OrionGait(ORION);
    this.watch = new Watch(this.gait);
    // What is out of the player's sight whichever way they turn, by the walls. (The game goes by which rooms it is drawing.)
    this.blind = (x, z) => !nav.sees(this.s.px, this.s.pz, x, z);
    this.mind = new OrionMind(ORION, this.gait, nav, [navPath(), navPath(), navPath()], this.blind, stream(seed));
    this.mind.board(this.s, awake);
    this.time = 0;
    this.log = [];
    /** Jumps: how far, and whether the player could have seen where it went from or where it went to. */
    this.jumps = [];
    this.crossed = [];
    this.tightest = Infinity;
  }

  /** Whether the player, the way they face, could see it at a place. */
  inView(x, z) {
    const { px, pz, yaw } = this.s;
    return !this.blind(x, z) && Math.abs(wrap(Math.atan2(-(x - px), -(z - pz)) - yaw)) < ORION.VIEW;
  }

  step(vx, vz, yaw = null) {
    const { s, mind, gait, watch } = this;
    if (yaw !== null) s.yaw = yaw;
    else if (Math.hypot(vx, vz) > 0.05) s.yaw = Math.atan2(-vx, -vz);
    s.px += vx * DT;
    s.pz += vz * DT;
    const { x, z } = gait;
    const { slips } = mind;
    const seen = this.inView(x, z);
    mind.update(DT, s);
    if (mind.slips > slips) {
      this.jumps.push({ t: this.time, d: Math.hypot(gait.x - x, gait.z - z), seen: seen || this.inView(gait.x, gait.z) });
      watch.prev = null;
    } else {
      const hit = through(this.nav, x, z, gait.x, gait.z);
      if (hit) this.crossed.push(hit);
    }
    if (this.watched) watch.note(DT);
    this.tightest = Math.min(this.tightest, this.nav.gapAt(gait.x, gait.z));
    this.time += DT;
    this.log.push({ t: this.time, far: mind.distance(s), ahead: mind.ahead, state: mind.state, mode: mind.mode, x: gait.x, z: gait.z, v: gait.speed, px: s.px, pz: s.pz, seen: this.inView(gait.x, gait.z) });
  }

  /** Follows the game's own way to `to` at `pace`, until there or `seconds` are up, or `enough` says so. */
  follow(to, pace, seconds = 60, enough = () => false) {
    const way = navPath();
    const { s } = this;
    if (!this.nav.route(s.px, s.pz, to.x, to.z, way)) throw new Error('no way');
    let i = 1;
    for (let t = 0; t < seconds && i < way.count; t += DT) {
      let dx = way.points[2 * i] - s.px;
      let dz = way.points[2 * i + 1] - s.pz;
      let d = Math.hypot(dx, dz);
      while (d < 0.12 && ++i < way.count) {
        dx = way.points[2 * i] - s.px;
        dz = way.points[2 * i + 1] - s.pz;
        d = Math.hypot(dx, dz);
      }
      if (i >= way.count) break;
      const v = Math.min(pace, d / DT);
      this.step((dx / d) * v, (dz / d) * v);
      if (enough(this)) return;
    }
  }

  stand(seconds, yaw = null) {
    for (let t = 0; t < seconds; t += DT) this.step(0, 0, yaw);
  }

  /** How far off facing the player it is: it reads the same from either broad face. */
  get facing() {
    const { s, gait } = this;
    return Math.abs(half(Math.atan2(-(s.px - gait.x), -(s.pz - gait.z)) - gait.yaw));
  }

  /** What must hold in every walk there is. */
  get sound() {
    const w = this.watch;
    return w.slip < 1e-6 && w.scrub < 1e-6 && w.sunk < 1e-6 && onDeck(w) && w.clash === 0 && inJoint(w) && w.leap <= 0.05 && w.spin <= 4.5 && this.crossed.length === 0 && this.tightest > HALF_WIDTH && this.jumps.every((j) => !j.seen);
  }

  get soundly() {
    const w = this.watch;
    return `a foot slid ${w.scrub.toExponential(0)} m, legs ${w.shortest.toFixed(2)} to ${w.longest.toFixed(2)} m, ${this.tightest.toFixed(2)} m clear of the walls${onDeck(w) ? '' : `, off the deck ${w.airborne.toFixed(2)} s, at ${w.airborneAt.toFixed(1)} m/s`}${w.leap > 0.05 ? `, leapt ${w.leap.toFixed(2)} m/s` : ''}${w.spin > 4.5 ? `, spun ${w.spin.toFixed(1)} rad/s` : ''}${w.clash ? ', a pad through a pad' : ''}${this.crossed.length ? `, through ${this.crossed}` : ''}; put down out of sight ${this.jumps.length} times${this.jumps.some((j) => j.seen) ? ', IN VIEW' : ''}`;
  }
}

const goalAt = (stand, target) => ({ x: stand.x, z: stand.z, tx: target.x, tz: target.z });
const BOARD = { x: RELINK_TERMINAL.approachX, z: RELINK_TERMINAL.z };
const POWER = goalAt(BOARD, RELINK_TERMINAL);
const HELM = goalAt(SEATS.helm.stand, SEATS.helm);
const bridge = portalApproach(portal('bridge'), 1, 1.5);
const WALKS = [
  ['the wake to the power board', WAKE_SPOT, POWER],
  ['the power board to the gunner’s seat', BOARD, goalAt(SEATS.turret.stand, SEATS.turret)],
  ['the turret to the Bridge door', SEATS.turret.stand, goalAt(bridge, { x: bridge.x, z: 0 })],
  ['the Bridge to the pods', { x: -15.4, z: -8.6 }, goalAt({ x: -26.2, z: 44 }, { x: CAPSULES.x, z: 44 })],
  ['the pods to Life Support', { x: -24.6, z: 44 }, goalAt(MANIFOLD.stand, MANIFOLD)],
  ['the pods to the suit locker', { x: -25.1, z: 45.6 }, goalAt(SUIT_LOCKER.stand, SUIT_LOCKER)],
  ['the pods to the workbench', { x: -24.6, z: 43.6 }, goalAt(WORKBENCH.stand, WORKBENCH)],
];

/** Over the way there, but for setting off and coming to its place at the end: how much of it the frame was a few metres ahead, had been passed, and was to be seen ahead. */
function shares(w, secs) {
  const on = w.log.filter((l) => l.t > 1.5 && l.t < secs - 1);
  const share = (f) => on.filter(f).length / Math.max(1, on.length);
  return { front: share((l) => l.ahead > 1.5 && l.ahead < 6.5), behind: share((l) => l.ahead < 0), seen: share((l) => l.seen && l.far > 1.2) };
}

// ---- the way to each thing, walked and run. At a doorway with a sharp turn to it the frame cannot come round as fast as a
// player can: it gives up some of its lead there, and makes it up again after. So each way is asked for a share of it, and all
// of them together for most.
if (mine()) {
  for (const [how, pace, most, least] of [['walking', WALK, 0.8, 0.05], ['running', RUN, 0.5, 0.1]]) {
    const all = WALKS.map(([, from, goal]) => {
      const w = new Walk(from, goal, { watched: false });
      w.stand(0.6);
      w.follow(goal, pace);
      return shares(w, w.time);
    });
    const mean = (k) => all.reduce((sum, a) => sum + a[k], 0) / all.length;
    check(`${how}, over all ${WALKS.length} ways: it is a few metres ahead for most of it, and to be seen there`, mean('front') > most && mean('seen') > most && mean('behind') < least, `1.5 to 6.5 m ahead ${Math.round(mean('front') * 100)}% of the way, in sight ahead ${Math.round(mean('seen') * 100)}%, passed ${Math.round(mean('behind') * 100)}%`);
  }
}
for (const [name, from, goal] of WALKS) {
  if (!mine()) continue;
  for (const [how, pace] of [['walking', WALK], ['running', RUN]]) {
    const w = new Walk(from, goal);
    w.stand(0.6);
    w.follow(goal, pace);
    const secs = w.time;
    const { front, behind } = shares(w, secs);
    check(`${name}, ${how}: it leads a few metres ahead`, front > (how === 'walking' ? 0.4 : 0.2) && behind < 0.2, `${Math.round(front * 100)}% of the way between 1.5 and 6.5 m ahead, passed for ${Math.round(behind * 100)}%`);
    w.stand(10.5);
    const last = w.log.at(-1);
    const off = Math.hypot(last.x - goal.x, last.z - goal.z);
    check(`${name}, ${how}: it stands beside the thing, out of the way`, last.state === 'park' && off > 0.9 && off < ORION.STOP_FAR + 0.2 && w.nav.parkable(last.x, last.z), `${last.state}, ${off.toFixed(1)} m from where the player stands`);
    check(`${name}, ${how}: and has pointed it out, and turned to them`, w.log.some((l) => l.mode === 'showing') && w.facing < ORION.GLANCE_ANGLE + 0.05, `${((w.facing * 180) / Math.PI).toFixed(0)} degrees off facing them`);
    check(`${name}, ${how}: on its feet all the way, and never seen to jump`, w.sound, w.soundly);
  }
}

// ---- standing still: it goes on ahead and holds there, in sight.
if (mine()) {
  const w = new Walk(WAKE_SPOT, POWER);
  w.stand(9);
  const late = w.log.slice(-120);
  check('stand still: it waits a few metres off, in sight', late.every((l) => l.far > 1 && l.far <= ORION.LEASH_FAR) && !w.blind(late.at(-1).x, late.at(-1).z), `${late.at(-1).far.toFixed(1)} m`);
  check('stand still: and stays put, turned to them', Math.hypot(late[0].x - late.at(-1).x, late[0].z - late.at(-1).z) < 0.05 && w.facing < ORION.ATTEND_ANGLE + 0.05, `${late.at(-1).mode}, ${((w.facing * 180) / Math.PI).toFixed(0)} degrees off`);
  check('stand still: on its feet', w.sound, w.soundly);
}

// ---- asleep, it gets up before it goes anywhere.
if (mine()) {
  const w = new Walk(WAKE_SPOT, POWER, { awake: false });
  w.stand(1);
  const { x, z } = w.gait;
  const low = w.gait.pose.axle;
  w.mind.wake();
  w.stand(ORION.WAKE_SECONDS * 0.9);
  const still = Math.hypot(w.gait.x - x, w.gait.z - z);
  w.stand(6);
  check('asleep: it sits lower, its lamps out, and gets up before it goes anywhere', low < ORION.AXLE - ORION.CROUCH * 0.9 && still < 1e-6 && w.mind.awake === 1 && w.sound, `${low.toFixed(2)} m, then ${w.gait.pose.axle.toFixed(2)}`);
}

// ---- walking away from it, and turning back.
if (mine()) {
  const w = new Walk({ x: -14.5, z: 24 }, HELM);
  w.stand(1.5);
  // The other way, down through the Commons and aft.
  w.follow({ x: -15.2, z: 43 }, WALK, 30);
  const strayed = w.log.filter((l) => l.t > 2 && l.far > ORION.LEASH_FAR + 1.5 && l.mode === 'leading' && l.ahead > ORION.LEASH_FAR + 1.5 && l.v > 1);
  check('walk away: past 8 m it stops leading', w.log.some((l) => l.state === 'wait' || l.state === 'back') && strayed.length < 30, `${strayed.length} frames`);
  w.stand(9);
  const last = w.log.at(-1);
  check('walk away: out of sight, it comes back until it can see them', w.nav.sees(last.x, last.z, last.px, last.pz) && last.state === 'wait' && last.far <= ORION.LEASH_FAR + 0.6, `${last.far.toFixed(1)} m, ${last.state}`);
  w.follow(HELM, WALK, 40);
  const again = w.log.slice(-Math.round(4 / DT)).filter((l) => (l.state === 'lead' && l.ahead > 0) || l.state === 'park').length;
  check('turn back: it takes the lead again', again > 200, `${again} of the last 240 frames`);
  check('walk away and turn back: on its feet, and never seen to jump', w.sound, w.soundly);
}

// ---- running past it.
if (mine()) {
  const w = new Walk({ x: -15.2, z: 40 }, HELM);
  w.stand(1);
  w.follow(HELM, RUN, 30);
  const lost = [];
  let run = 0;
  for (const l of w.log) {
    run = l.ahead < 0.5 && l.state !== 'park' ? run + 1 : 0;
    if (run) lost.push(run);
  }
  check('run past: it is in front again before long', Math.max(0, ...lost) * DT < 3.5, `behind them for ${(Math.max(0, ...lost) * DT).toFixed(1)} s at the most`);
  check('run past: on its feet, and never seen to jump', w.sound, w.soundly);
}

// ---- a door that opens by itself hears of it in time, wherever the way goes from there: also where it doubles back past the
// room it comes out of. The door is interior/autoDoor.ts's, by the same numbers.
if (mine()) {
  /** Metres from the wall within which it is in the doorway, whatever it means to do there (IN_DOORWAY). */
  const IN_DOORWAY = 0.85;
  const late = [];
  const left = [];
  let ways = 0;
  for (const id of AUTO_IDS) {
    const door = portal(id);
    const room = ZONES[id];
    const from = { x: (room.x0 + room.x1) / 2, z: (room.z0 + room.z1) / 2 };
    const away = (x, z) => Math.hypot(door.axis === 'z' ? z - door.at : x - door.at, Math.max(0, Math.abs(door.axis === 'z' ? x - door.centre : z - door.centre) - door.width / 2) * AUTO_DOOR.ASIDE);
    for (const [where, goal] of [['the Bridge', HELM], ['Life Support', goalAt(MANIFOLD.stand, MANIFOLD)], ['the stern', { x: -15.2, z: 66, tx: -15.2, tz: 68 }]]) {
      if (id === 'lifeSupport' && where === 'Life Support') continue;
      for (const pace of [WALK, RUN]) {
        const w = new Walk(from, goal, { watched: false });
        const index = w.nav.portals.indexOf(door);
        let slide = 0;
        let opening = false;
        let least = 1;
        const step = w.step.bind(w);
        w.step = (...a) => {
          step(...a);
          const { gait, mind, s } = w;
          const reach = opening ? AUTO_DOOR.SHUT_BEYOND : AUTO_DOOR.OPEN_WITHIN;
          const off = away(gait.x, gait.z);
          opening = away(s.px, s.pz) < reach || off < IN_DOORWAY || (off < reach && mind.goesBy(index));
          slide = Math.min(1, Math.max(0, slide + (opening ? DT : -DT) / AUTO_DOOR.SECONDS));
          const [n, across] = door.axis === 'z' ? [gait.z - door.at, gait.x - door.centre] : [gait.x - door.at, gait.z - door.centre];
          if (Math.abs(n) < 0.22 && Math.abs(across) < door.width / 2) least = Math.min(least, slide);
        };
        w.stand(1);
        w.follow(goal, pace, 14);
        ways++;
        if (least <= 0.5) late.push(`${id} to ${where}${pace === RUN ? ', running' : ''}: ${least.toFixed(2)}`);
        if (away(w.s.px, w.s.pz) > AUTO_DOOR.SHUT_BEYOND + 1 && away(w.gait.x, w.gait.z) > IN_DOORWAY + 0.2 && slide > 0) left.push(`${id} to ${where}`);
      }
    }
  }
  check(`a door it leads through is out of its way when it gets there: ${ways} ways out of the ${AUTO_IDS.length} rooms with one`, late.length === 0, late.slice(0, 4).join('; '));
  check('and shuts behind the two of them', left.length === 0, left.slice(0, 4).join('; '));
}

// ---- in and out of the rooms any way they like, for some minutes: whatever they do, it is sound, and never far off for long.
for (let seed = 1; seed <= 6; seed++) {
  if (!mine()) continue;
  const rand = stream(100 + seed);
  const nav = ship(LOCKED_IDS, [], seed % 2 ? TABLES : []);
  const spots = [WAKE_SPOT, BOARD, SEATS.turret.stand, { x: -15.4, z: -8.6 }, { x: -24.6, z: 44 }, MANIFOLD.stand, { x: -14.5, z: 30 }, { x: -20, z: 16 }, { x: -15.2, z: 47 }, { x: -20, z: 63 }];
  const w = new Walk(spots[seed % spots.length], WALKS[seed % WALKS.length][2], { nav, seed });
  let apart = 0;
  let worst = 0;
  while (w.time < 100) {
    const r = rand();
    if (r < 0.25) w.stand(0.5 + rand() * 4);
    // To the thing, or anywhere, some of the way or all of it.
    else w.follow(rand() < 0.5 ? w.s.goal : spots[Math.floor(rand() * spots.length)], rand() < 0.3 ? RUN : WALK * (0.6 + 0.4 * rand()), 1 + rand() * 9);
    if (rand() < 0.12) w.s.goal = { by: null, ...WALKS[Math.floor(rand() * WALKS.length)][2] };
    w.mind.changed();
  }
  for (const l of w.log) {
    apart = l.far > 16 ? apart + DT : 0;
    worst = Math.max(worst, apart);
  }
  check(`any way they like, ${seed}: for a hundred seconds it is on its feet, touches nothing and is never seen to jump`, w.sound, w.soundly);
  check(`any way they like, ${seed}: and never far off for long`, worst < 9, `more than 16 m away for ${worst.toFixed(1)} s at the most`);
}

// ---- doorways: standing about, it is in none of them.
if (mine()) {
  let held = 0;
  let stood = 0;
  for (let k = 0; k < 14; k++) {
    const w = new Walk({ x: -14.5, z: 24 }, HELM);
    w.follow(HELM, WALK, 0.6 + k * 0.75);
    w.stand(6);
    if (w.log.at(-1).v > 0) continue;
    stood++;
    const { gait } = w;
    for (const p of PORTALS) {
      const along = p.axis === 'z' ? gait.x - p.centre : gait.z - p.centre;
      const across = p.axis === 'z' ? gait.z - p.at : gait.x - p.at;
      if (Math.abs(along) < p.width / 2 + 0.3 && Math.abs(across) < 1) held++;
    }
  }
  check('doorways: wherever the player stops, it waits in none of them', held === 0 && stood >= 12, `${held} of ${stood}`);
}

// ---- standing about, it lets somebody by who walks straight at it.
if (mine()) {
  let bumped = 0;
  let tried = 0;
  for (let k = 0; k < 8; k++) {
    const w = new Walk({ x: -14.6 + k * 0.2, z: 32 }, goalAt({ x: -14.6, z: 26 }, { x: -14.6, z: 25 }));
    w.stand(4);
    const a = (k / 8) * Math.PI * 2;
    w.s.px = w.gait.x + Math.sin(a) * 6;
    w.s.pz = w.gait.z + Math.cos(a) * 6;
    if (w.nav.gapAt(w.s.px, w.s.pz) < 0.5) continue;
    w.stand(1, Math.atan2(-(w.gait.x - w.s.px), -(w.gait.z - w.s.pz)));
    const [dx, dz] = [w.gait.x - w.s.px, w.gait.z - w.s.pz];
    const d = Math.hypot(dx, dz);
    tried++;
    let near = Infinity;
    for (let t = 0; t < 12 / WALK; t += DT) {
      if (w.nav.gapAt(w.s.px + (dx / d) * 0.4, w.s.pz + (dz / d) * 0.4) < 0.4) break;
      w.step((dx / d) * WALK, (dz / d) * WALK);
      near = Math.min(near, w.log.at(-1).far);
    }
    if (near < 0.6) bumped++;
  }
  check('walked straight at, it steps out of the way', tried >= 6 && bumped <= 1, `${tried - bumped} of ${tried} times`);
}

// ---- the game has the player's attention: it comes to rest, and goes on afterwards.
if (mine()) {
  const w = new Walk({ x: -24.6, z: 44 }, WALKS[4][2]);
  w.follow(WALKS[4][2], WALK, 6);
  w.s.held = true;
  w.stand(2.5);
  const from = { x: w.gait.x, z: w.gait.z };
  w.stand(6);
  const moved = Math.hypot(w.gait.x - from.x, w.gait.z - from.z);
  w.s.held = false;
  w.follow(WALKS[4][2], WALK);
  w.stand(4);
  check('held: it stands where it is, and carries on when it is let go', moved < 1e-6 && w.log.at(-1).state === 'park' && w.sound, `moved ${moved.toFixed(3)} m; ${w.log.at(-1).state}`);
}

// ---- it can be spoken to where it waits.
if (mine()) {
  const w = new Walk({ x: -24.6, z: 44 }, WALKS[4][2]);
  let deaf = 0;
  let stops = 0;
  for (let k = 0; k < 7; k++) {
    w.follow(WALKS[4][2], WALK, 1.3);
    if (w.log.at(-1).state === 'park') break;
    w.stand(1.5);
    stops++;
    if (!w.mind.hears(w.s) || !w.inView(w.gait.x, w.gait.z)) deaf++;
  }
  check('stop anywhere on the way: it can be spoken to from there', stops >= 5 && deaf <= 1, `${stops - deaf} of ${stops} stops`);
}

// ---- talked to, it stops and turns to them; told to stay, it stays; asked to lead, it leads.
if (mine()) {
  const goal = WALKS[4][2];
  const w = new Walk({ x: -24.6, z: 44 }, goal);
  w.follow(goal, WALK, 5);
  w.s.talking = true;
  w.stand(2.2);
  check('talked to: it stops, turned to them, a little taller', w.gait.still && w.facing < ORION.ATTEND_ANGLE + 0.05 && w.gait.pose.axle > ORION.AXLE + ORION.TALK_RISE * 0.8, `${((w.facing * 180) / Math.PI).toFixed(0)} degrees off`);
  w.s.talking = false;
  w.mind.stay(true);
  w.stand(1);
  const from = { x: w.gait.x, z: w.gait.z };
  w.follow(goal, WALK);
  w.stand(5);
  check('told to stay: it stays', Math.hypot(w.gait.x - from.x, w.gait.z - from.z) < 5 && w.log.at(-1).far > 8 && w.log.at(-1).state === 'idle', `${w.log.at(-1).far.toFixed(1)} m from them, ${w.log.at(-1).state}`);
  w.follow(from, WALK, 60, ({ mind, s }) => mind.distance(s) < 3);
  w.mind.stay(false);
  w.stand(1);
  w.follow(goal, WALK);
  w.stand(4);
  check('asked to lead: it leads', w.log.at(-1).state === 'park' && w.sound, `${w.log.at(-1).state}; ${w.soundly}`);
  // Told to stay again, and then the story has something else for them.
  w.mind.stay(true);
  w.stand(3);
  const idle = w.log.at(-1).state;
  w.s.goal = { by: null, ...WALKS[5][2] };
  w.mind.changed();
  w.stand(2);
  w.follow(w.s.goal, WALK);
  w.stand(4);
  check('told to stay, and then there is something else to do: it leads to that', idle === 'idle' && w.log.at(-1).state === 'park' && w.sound, `${idle}, then ${w.log.at(-1).state}; ${w.soundly}`);
}

// ---- something else to do: it goes on to that.
if (mine()) {
  const w = new Walk(BOARD, POWER);
  w.stand(5);
  const parked = w.log.at(-1).state;
  w.s.goal = { by: null, ...WALKS[1][2] };
  w.mind.changed();
  w.stand(4);
  const { ahead, state } = w.log.at(-1);
  check('something else to do: it sets off to that, and waits on the way', parked === 'park' && ['lead', 'wait'].includes(state) && ahead > 1.5, `${parked}, then ${state} ${ahead.toFixed(1)} m ahead`);
  // A place it was given to stand in, out of a scene's way.
  const by = { x: -23.2, z: 40.6 };
  const w2 = new Walk({ x: -17, z: 44 }, { ...WALKS[3][2], by });
  w2.follow(WALKS[3][2], WALK);
  w2.stand(5);
  const last = w2.log.at(-1);
  check('given a place to stand by the thing, that is where it stands', last.state === 'park' && Math.hypot(last.x - by.x, last.z - by.z) < 0.3, `${Math.hypot(last.x - by.x, last.z - by.z).toFixed(2)} m off it`);
}

// ---- put down by the player, it is never in a pocket it could only leave through what stands there. Four stacks of cases have one where the aisles between them cross.
if (mine()) {
  const nav = ship(LOCKED_IDS, [], STACKS);
  const rand = stream(61);
  let pockets = 0;
  for (let x = -21; x < -19; x += 0.1) for (let z = 62; z < 64; z += 0.1) if (nav.gapAt(x, z) >= ORION.CLEAR_TIGHT && !nav.joined(x, z)) pockets++;
  let shut = 0;
  let n = 0;
  while (n < 60) {
    const from = { x: -20 + (rand() - 0.5) * 8, z: 63 + (rand() - 0.5) * 8 };
    if (nav.gapAt(from.x, from.z) < PLAYER.PLAYER_RADIUS) continue;
    n++;
    const w = new Walk(from, n % 2 ? HELM : null, { nav, yaw: rand() * 6.28, watched: false });
    if (!nav.joined(w.gait.x, w.gait.z)) shut++;
  }
  check('put down by the player among cases, it is never in a pocket between them', pockets > 0 && shut === 0, `${shut} of ${n} times; ${pockets} places in the pocket`);
}

// ---- how often it looks for the way.
if (mine()) {
  let asked = 0;
  const nav = ship(LOCKED_IDS);
  const counting = new Proxy(nav, { get: (o, k) => (k === 'route' ? (...a) => (asked++, o.route(...a)) : typeof o[k] === 'function' ? o[k].bind(o) : o[k]) });
  const w = new Walk({ x: -15.2, z: 40 }, HELM, { nav: counting });
  w.follow(HELM, WALK, 0.1);
  asked = 0;
  const from = w.time;
  w.follow(HELM, WALK, 10);
  // The player's way each time it looks; its own only when that has changed.
  check('the way is looked for no more than four times a second', (asked - 1) / (w.time - from) <= 1 / ORION.LOOK + 0.6, `${((asked - 1) / (w.time - from)).toFixed(1)} times a second`);
}

// ---- nowhere to lead: it keeps by the player, and does not crowd them.
if (mine()) {
  const w = new Walk({ x: -14.5, z: 28 }, null);
  w.stand(3);
  w.follow({ x: -15.2, z: 40 }, WALK, 20);
  w.stand(5);
  const last = w.log.at(-1);
  check('no objective: it stays by the player', last.far > 1.2 && last.far < 6 && w.sound, `${last.far.toFixed(1)} m; ${w.soundly}`);
}
done();
