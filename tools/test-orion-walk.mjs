// Unit test of how ORION's walking frame walks (src/ship/orion/gait.ts, rig.ts, body.ts) and finds its way (nav.ts):
// a planted foot never slides and no joint leaves its range, at any frame rate; it steps long and calmly, and goes faster
// by stepping longer and not quicker; it never snaps, hops or stops dead;
// a way through the ship is found wherever the layout has one, wide enough for it, and never through a door that is
// shut; and it stands about in no doorway. What it does with the player is tools/test-orion.mjs's to check, and the
// frame in the real ship tools/test-orion-flow.mjs's. No browser.
//
//   node tools/test-orion-walk.mjs
//   node tools/test-orion-walk.mjs --part=1/4     a share of them, to run four side by side
import { checks, stream } from './lib/ts-hooks.mjs';
import { AXLE_PIECE, DT, HALF_WIDTH, LEG_PIECE, ORION, OrionGait, PAD_PIECE, SHELL, SLEEVE_PIECE, STACKS, STOOD, TABLES, WALLS, Watch, centre, deg, drive, half, inJoint, navPath, onDeck, pad, reachable, ship, through, wrap } from './lib/orionWatch.mjs';

const { swingRoom } = await import('../src/ship/orion/mind.ts');
const { braking } = await import('../src/ship/orion/gait.ts');
const { PLAYER } = await import('../src/content/tuning.ts');
const { AUTO_IDS, LOCKED_IDS: LOCKED, PORTALS, SEATS, WREN_IDS, ZONES, portal, zoneAt } = await import('../src/ship/interior/shipLayout.ts');

const [PART, PARTS] = (/^--part=(\d+)\/(\d+)$/.exec(process.argv.find((a) => a.startsWith('--part=')) ?? '') ?? [0, 1, 1]).slice(1).map(Number);
let block = 0;
/** Whether the next block of checks is this run's to do. */
const mine = () => block++ % PARTS === PART - 1;
const { check, done } = checks();

/** What the eye takes for a snap and for a pop, whatever the tuning table says: a turn quicker than this (rad/s: a quarter turn in a third of a second), and a pad up for less than this (seconds: four frames). */
const SNAP = 4.5;
const POP = 0.066;
const RATES = [1 / 240, 1 / 60, 1 / 30, 0.1];
/** A bend in a walk, and when in the walk it comes. */
const BEND = 0.7;
const BEND_AT = 3;

// ---------------------------------------------------------------- the walk
const WALKS = {
  'twelve metres at a leading pace': { seconds: 9, to: [0, -12], command: (time, g, c) => Object.assign(c, { speed: 3.9, heading: 0, remain: Math.max(0, 12 + g.z) }) },
  'three metres at a stroll': { seconds: 9, to: [0, -3], command: (time, g, c) => Object.assign(c, { speed: 1.7, heading: 0, remain: Math.max(0, 3 + g.z) }) },
  'thirty metres catching up': { seconds: 12, to: [0, -30], command: (time, g, c) => Object.assign(c, { speed: 4.4, heading: 0, remain: Math.max(0, 30 + g.z) }) },
  'a quarter turn, then six metres': { seconds: 9, to: [-6, 0], command: (time, g, c) => Object.assign(c, { speed: 2.5, heading: Math.PI / 2, remain: Math.max(0, 6 + g.x) }) },
  'five metres the other way': { seconds: 9, to: [0, 5], command: (time, g, c) => Object.assign(c, { speed: 2.5, heading: Math.PI, remain: Math.max(0, 5 - g.z) }) },
  'a turn on the spot': { seconds: 6, to: [0, 0], command: (time, g, c) => Object.assign(c, { speed: 0, face: 2.356 }) },
  'a halt from full pace': { seconds: 8, to: null, command: (time, g, c) => Object.assign(c, { speed: time < 2 ? 3.9 : 0, heading: 0, remain: Infinity }) },
  'a weave': { seconds: 14, to: null, command: (time, g, c) => Object.assign(c, { speed: time < 10 ? 2.2 : 0, heading: 0.5 * Math.sin(time * 0.8), remain: Infinity }) },
  'a bend of forty degrees, striding': { seconds: 12, to: null, command: (time, g, c) => Object.assign(c, { speed: time < 8 ? ORION.SPEED_ROLL : 0, heading: time < BEND_AT ? 0 : BEND, remain: Infinity }) },
  'round in a circle at a walk': { seconds: 14, to: null, command: (time, g, c) => Object.assign(c, { speed: time < 10 ? ORION.SPEED_ROLL : 0, heading: time < 2 ? 0 : g.way + 0.6, remain: Infinity }) },
  'round in a circle catching up': { seconds: 14, to: null, command: (time, g, c) => Object.assign(c, { speed: time < 10 ? 4.4 : 0, heading: time < 3 ? 0 : g.way - 0.6, remain: Infinity }) },
};
const all = [];
for (const dt of RATES) for (const [name, w] of Object.entries(WALKS)) all.push({ name, dt, w, ...drive(dt, w.seconds, w.command) });
const worst = (f) => Math.max(...all.map((r) => f(r)));
const least = (f) => Math.min(...all.map((r) => f(r)));
const at = `${Object.keys(WALKS).length} walks at ${RATES.map((dt) => Math.round(1 / dt)).join(', ')} frames a second`;

if (mine()) {
  check(`a planted pad never slides, in ${at}`, worst((r) => r.watch.slip) < 1e-6, `most ${worst((r) => r.watch.slip).toExponential(1)} m`);
  check('and stays on the deck, neither sunk nor floating', worst((r) => r.watch.under) < 1e-6, `most ${worst((r) => r.watch.under).toExponential(1)} m`);
  check(
    'no leg telescopes past its travel',
    least((r) => r.watch.shortest) >= ORION.AXLE - ORION.LEG_IN - 1e-9 && worst((r) => r.watch.longest) <= ORION.AXLE + ORION.LEG_OUT + 1e-9,
    `${least((r) => r.watch.shortest).toFixed(3)} to ${worst((r) => r.watch.longest).toFixed(3)} m, allowed ${(ORION.AXLE - ORION.LEG_IN).toFixed(2)} to ${(ORION.AXLE + ORION.LEG_OUT).toFixed(2)}`,
  );
  check('no pad leaves its leg: side play and ankle turn within the joint', worst((r) => r.watch.sideways) <= ORION.PAD_FLOAT + 1e-9 && worst((r) => r.watch.ankle) <= ORION.PAD_TURN + 1e-9, `side ${worst((r) => r.watch.sideways).toFixed(4)} of ${ORION.PAD_FLOAT} m, turn ${deg(worst((r) => r.watch.ankle))} of ${deg(ORION.PAD_TURN)}`);
  check('one pair of slabs is always planted, but for a moment between the long steps of a run', all.every((r) => onDeck(r.watch, r.dt)), `off the deck ${worst((r) => r.watch.airborne).toFixed(2)} s at the most, never under ${least((r) => r.watch.airborneAt).toFixed(1)} m/s`);
  check('as the body is drawn, a planted pad lies flat on the deck and neither slides nor scrubs round', worst((r) => r.watch.scrub) < 1e-6 && worst((r) => r.watch.sunk) < 1e-6 && worst((r) => r.watch.tipped) < 1e-6, `moved ${worst((r) => r.watch.scrub).toExponential(1)} m, off the deck ${worst((r) => r.watch.sunk).toExponential(1)} m`);
  check(
    'every leg runs straight in its sleeve, a hand of it always inside and its top clear of the axle',
    worst((r) => r.watch.bent) < 1e-9 && least((r) => r.watch.sheathed) >= 0.1 && least((r) => r.watch.headway) >= 0.1,
    `at least ${least((r) => r.watch.sheathed).toFixed(3)} m inside, top at least ${least((r) => r.watch.headway).toFixed(3)} m under the axle`,
  );
  check('every pad stays on its ankle, within the joint\'s side play', worst((r) => r.watch.loose) <= ORION.PAD_FLOAT + 1e-9, `most ${worst((r) => r.watch.loose).toFixed(4)} of ${ORION.PAD_FLOAT} m`);
  check('every piece only turns and shifts: nothing is stretched or sheared to fake a step', worst((r) => r.watch.warped) < 1e-9);
  {
    // The body as it is built and stands (body.ts, rig.ts), not the numbers it is built from.
    const [wide, tall, deep] = [0, 1, 2].map((r) => Math.max(...STOOD.map((reach) => reach[r][1])) - Math.min(...STOOD.map((reach) => reach[r][0])));
    check('the body as built stands tall: higher than it is wide, and wider than it is deep', tall > wide && wide > deep && Math.abs(tall - ORION.HEIGHT) < 1e-6, `${tall.toFixed(2)} m tall, ${wide.toFixed(2)} m wide, ${deep.toFixed(2)} m deep`);
    const slabs = [0, 1, 2, 3].map((i) => {
      const [sleeve, leg, foot] = [SLEEVE_PIECE + i, LEG_PIECE + i, PAD_PIECE + i].map((piece) => STOOD[piece]);
      const own = [sleeve, leg, foot];
      return {
        left: Math.min(...own.map((reach) => reach[0][0])),
        right: Math.max(...own.map((reach) => reach[0][1])),
        long: Math.max(...own.map((reach) => reach[1][1])) - Math.min(...own.map((reach) => reach[1][0])),
        // The sleeve hangs about the axle, the leg comes out of the sleeve's lower end, and the pad is under the leg, on the deck.
        joined: sleeve[1][0] < STOOD[AXLE_PIECE][1][0] && sleeve[1][1] > STOOD[AXLE_PIECE][1][1] && leg[1][1] > sleeve[1][0] && leg[1][0] < sleeve[1][0] && foot[1][1] >= leg[1][0] && Math.abs(foot[1][0]) < 1e-6,
      };
    });
    const gaps = slabs.slice(1).map((slab, i) => slab.left - slabs[i].right);
    check(
      'as built it is four long slabs close together on one axle, each a sleeve, a leg and a pad',
      new Set(SHELL.piece).size === 1 + 4 * 3 && slabs.every((slab) => slab.joined && slab.long >= 4 * (slab.right - slab.left)) && gaps.every((gap) => gap > 0 && gap < ORION.SLAB_W / 4) && STOOD[AXLE_PIECE][0][0] <= slabs[0].left && STOOD[AXLE_PIECE][0][1] >= slabs[3].right,
      `each ${(slabs[1].right - slabs[1].left).toFixed(2)} m wide and ${slabs[1].long.toFixed(2)} m tall, ${gaps.map((gap) => (gap * 1000).toFixed(0)).join(', ')} mm apart; ${new Set(SHELL.piece).size} pieces`,
    );
  }
}

if (mine()) {
// Neighbouring pads hang a slab apart and turn on their ankles: in a turn on the spot, one pair left turned under the frame while the other comes down square beside it.
    const spins = [];
  for (const dt of [1 / 60, 1 / 30]) {
    for (let k = -15; k <= 15; k++) {
      spins.push(drive(dt, 5, (time, g, c) => Object.assign(c, { speed: 0, face: k * 0.1 })));
      spins.push(drive(dt, 5, (time, g, c) => Object.assign(c, { speed: 2.5, heading: k * 0.2, remain: Infinity })));
    }
  }
  const inside = [...all, ...spins].filter((r) => r.watch.clash > 0);
  check(
    `no pad passes through its neighbour, in the walks, in ${spins.length / 2} turns on the spot and in as many settings-off`,
    inside.length === 0,
    `in ${inside.length} of ${all.length + spins.length} they do${inside.length ? `, ${(1000 * Math.max(...inside.map((r) => r.watch.clash))).toFixed(1)} mm deep at most` : ''}`,
  );
}

if (mine()) {
  // Told a new pace, way, face and height at odd moments, most of them within a stride of the last, with the small moves it makes standing.
  const rand = stream(29);
  const any = (list) => list[Math.floor(rand() * list.length)];
  const watches = [];
  for (const dt of [1 / 60, 1 / 30]) {
    for (let k = 0; k < 60; k++) {
      let next = 0;
      const { watch } = drive(dt, 40, (time, g, c) => {
        if (time < next) return;
        next = time + (rand() < 0.7 ? 0.03 + rand() * 0.35 : 0.5 + rand() * 2.5);
        c.speed = rand() < 0.2 ? 0 : any([1.2, ORION.SPEED_STROLL, ORION.SPEED_TIGHT, ORION.SPEED_MEET, 3.5, ORION.SPEED_LEAD, ORION.SPEED_FOLLOW]);
        c.heading = wrap(g.way + (rand() * 2 - 1) * (rand() < 0.8 ? ORION.PIVOT_STOP : Math.PI));
        c.remain = Infinity;
        c.face = c.speed > 0 || rand() < 0.5 ? NaN : (rand() * 2 - 1) * Math.PI;
        c.rise = any(c.speed > 0 ? [0, ORION.TALK_RISE] : [0, ORION.TALK_RISE, -ORION.CROUCH]);
        if (c.speed > 0) return;
        if (rand() < 0.5) g.sway(any([-1, 1]) * ORION.FIDGET_SWAY, ORION.FIDGET_SECONDS);
        else g.raise(any([0, 1, 2, 3]), any([-1, 1]) * ORION.SHOW_PITCH, ORION.SHOW_SHORTEN, ORION.SHOW_SECONDS);
      });
      watches.push(watch);
      watch.dt = dt;
    }
  }
  const past = watches.filter((w) => !inJoint(w)).length;
  const top = (f) => Math.max(...watches.map(f));
  check(
    `told a new pace, way and height at any moment of a stride, it never asks a joint for more than its travel: ${watches.length} random walks of 40 seconds`,
    past === 0,
    `${past} of them do: legs ${Math.min(...watches.map((w) => w.shortest)).toFixed(4)} to ${top((w) => w.longest).toFixed(4)} m, side play ${top((w) => w.sideways).toFixed(4)} m, ankle ${deg(top((w) => w.ankle))}`,
  );
  check(
    'nor does a planted pad move in them, nor one pad pass through its neighbour, nor both pairs leave the deck but in a run',
    watches.every((w) => w.scrub < 1e-6 && w.sunk < 1e-6 && w.clash === 0 && onDeck(w, w.dt)),
    `moved ${top((w) => w.scrub).toExponential(1)} m, ${(top((w) => w.clash) * 1000).toFixed(1)} mm into a neighbour`,
  );
}

if (mine()) {
  const walking = all.filter((r) => r.name !== 'a turn on the spot');
  check('walking, the outer pair and the inner pair swing in turn', walking.every((r) => r.watch.lifts.length >= 4 && r.watch.lifts.every((pair, i) => i === 0 || pair !== r.watch.lifts[i - 1])), `${Math.min(...walking.map((r) => r.watch.lifts.length))} to ${Math.max(...walking.map((r) => r.watch.lifts.length))} steps a walk`);
  check('it gains speed no faster than its limit', worst((r) => r.watch.surge) <= ORION.ACCEL * 1.02 + 1e-6, `most ${worst((r) => r.watch.surge).toFixed(2)} of ${ORION.ACCEL} m/s²`);
  check('and loses it no faster than its limit', worst((r) => r.watch.brake) <= ORION.DECEL * 1.02 + 1e-6, `most ${worst((r) => r.watch.brake).toFixed(2)} of ${ORION.DECEL} m/s²`);
  check('it is down to a crawl before its last pads come down', worst((r) => r.watch.stoppedFrom) <= 0.15, `the fastest it stopped from was ${worst((r) => r.watch.stoppedFrom).toFixed(2)} m/s`);
  check('the body never jumps: it moves no faster than its walking, and its turning over the pads that carry it, account for', worst((r) => r.watch.leap) <= 0.05, `over by ${worst((r) => r.watch.leap).toFixed(3)} m/s at most`);
  // The widest twist turns through the middle 0.76 of its time, eased, which is 1.5 times as quick at its quickest as if it were even.
  const twistPeak = (1.5 * ORION.PIVOT_MAX) / (0.76 * Math.max(ORION.PIVOT_SECONDS, ORION.PIVOT_MAX / ORION.PIVOT_RATE + 0.1));
  const quickest = Math.min(SNAP, Math.max(ORION.TURN_RATE, twistPeak));
  check('it never snaps round: it turns no faster than its rate on the move, or than its widest twist does at its quickest, and never fast enough to look like a snap whatever its table says', worst((r) => r.watch.spin) <= quickest + 1e-6, `fastest ${worst((r) => r.watch.spin).toFixed(2)} of ${quickest.toFixed(2)} rad/s`);
  const smooth = all.filter((r) => r.dt <= 1 / 60);
  check('no slab whips: under 14 rad/s at 60 frames a second and above', Math.max(...smooth.map((r) => r.watch.swing)) < 14, `fastest ${Math.max(...smooth.map((r) => r.watch.swing)).toFixed(1)} rad/s`);

  const halt = all.filter((r) => r.name === 'a halt from full pace');
  const told = (r) => -r.gait.pose.z - haltedAt(r.dt);
  // Where it was when told to halt, walked again to that moment.
  function haltedAt(dt) {
    const { gait } = drive(dt, 2, WALKS['a halt from full pace'].command);
    return -gait.pose.z;
  }
  const coast = halt.map(told);
  check('told to halt at full pace it carries on for its braking distance, not dead on the spot', Math.min(...coast) >= braking(ORION, 3.9) * 0.9, `${Math.min(...coast).toFixed(2)} to ${Math.max(...coast).toFixed(2)} m, its brakes need ${braking(ORION, 3.9).toFixed(2)} m`);
  check('and marks the stop, once, for the click that goes with it', halt.every((r) => r.watch.stops === 1));
  const stopTime = halt.map((r) => {
    let last = 0;
    drive(r.dt, r.w.seconds, (time, g, c) => {
      r.w.command(time, g, c);
      if (!g.still) last = time;
    });
    return last - 2;
  });
  check('and is at rest within a couple of strides, not crawling on', Math.max(...stopTime) <= 3.9 / ORION.DECEL + 1, `${Math.min(...stopTime).toFixed(2)} to ${Math.max(...stopTime).toFixed(2)} s after it was told`);

  const ended = all.filter((r) => r.w.to);
  const off = ended.map((r) => Math.hypot(r.gait.pose.x - r.w.to[0], r.gait.pose.z - r.w.to[1]));
  check('it stops where it was sent, whatever the frame rate', Math.max(...off) <= 0.06, `within ${Math.max(...off).toFixed(3)} m`);
  const lean = Math.max(...all.flatMap((r) => Array.from(r.gait.pose.pitch).map(Math.abs)));
  check('every walk ends at rest, every slab hanging straight down at its rest length', all.every((r) => r.gait.still && Array.from(r.gait.pose.length).every((v) => Math.abs(v - ORION.AXLE) < 1e-4)) && lean < 0.003, `the most any slab is off upright is ${deg(lean)}`);
  {
    const { gait } = drive(DT, 9, WALKS['twelve metres at a leading pace'].command);
    const before = JSON.stringify([gait.pose.x, gait.pose.z, gait.pose.yaw, gait.pose.axle, ...gait.pose.pitch, ...gait.pose.length]);
    const cmd = { speed: 0, heading: 0, remain: 0, face: NaN, rise: 0 };
    for (let i = 0; i < 600; i++) gait.step(DT, cmd);
    check('and ten seconds later it has not moved at all', before === JSON.stringify([gait.pose.x, gait.pose.z, gait.pose.yaw, gait.pose.axle, ...gait.pose.pitch, ...gait.pose.length]));
  }

  const turns = all.filter((r) => r.name === 'a turn on the spot');
  check('it turns on the spot in separate twists, one pair planted and one coming round', turns.every((r) => r.watch.pivots >= 2 && r.watch.airborne === 0), `${Math.min(...turns.map((r) => r.watch.pivots))} to ${Math.max(...turns.map((r) => r.watch.pivots))} twists for 135 degrees`);
  check('and ends square to where it was told to face, on the nearer broad face', turns.every((r) => Math.abs(half(r.gait.pose.yaw - 2.356)) < 0.06), `off by ${deg(Math.max(...turns.map((r) => Math.abs(half(r.gait.pose.yaw - 2.356)))))}`);
  check('a quarter turn before walking is made standing, not skated', all.filter((r) => r.name === 'a quarter turn, then six metres').every((r) => r.watch.pivots >= 1 && r.watch.slip < 1e-6));

  // A bend taken on the move: how long it is in coming round, and what it slows to meanwhile.
  const bends = RATES.map((dt) => {
    let round = Infinity;
    let slowest = Infinity;
    let modes = '';
    const r = drive(dt, 8, (time, g, c) => {
      WALKS['a bend of forty degrees, striding'].command(time, g, c);
      if (time < BEND_AT) return;
      if (round === Infinity) {
        slowest = Math.min(slowest, g.speed);
        if (g.mode !== 'walk' && !modes.includes(g.mode)) modes += g.mode;
        if (Math.abs(wrap(g.way - BEND)) < 0.05) round = time - BEND_AT;
      }
    });
    return { dt, round, slowest, modes, off: Math.abs(wrap(r.gait.way - BEND)) };
  });
  check(
    'a bend of forty degrees is taken striding: it neither stops nor twists on the spot, and is round within two seconds',
    bends.every((b) => b.round <= 2 && b.slowest >= ORION.SPEED_ROLL * 0.8 && b.modes === ''),
    bends.map((b) => `${Math.round(1 / b.dt)} fps: round in ${b.round.toFixed(2)} s, never under ${b.slowest.toFixed(2)} m/s${b.modes ? `, ${b.modes}` : ''}`).join('; '),
  );
  const circles = all.filter((r) => r.name.startsWith('round in a circle'));
  check('turning as hard as it can for eight seconds, no pad slides and no leg or ankle is asked for more than it has', circles.every((r) => r.watch.slip < 1e-6 && inJoint(r.watch) && onDeck(r.watch, r.dt)), `legs ${Math.min(...circles.map((r) => r.watch.shortest)).toFixed(3)} to ${Math.max(...circles.map((r) => r.watch.longest)).toFixed(3)} m, side play ${Math.max(...circles.map((r) => r.watch.sideways)).toFixed(4)} m`);

  // Sent off in the middle of turning to face someone, the way its back will be facing: either broad face may lead, so it does not come half round first.
  const sent = RATES.map((dt) => {
    let turned = 0;
    let was = 0;
    let off = Infinity;
    let twisting = false;
    drive(dt, 6, (time, g, c) => {
      if (time < 0.4) Object.assign(c, { speed: 0, face: 1.2 });
      else {
        if (off === Infinity && turned === 0) twisting = g.mode === 'pivot';
        Object.assign(c, { speed: 2.5, heading: -2.1, remain: Infinity, face: NaN });
        if (off === Infinity) {
          turned += Math.abs(wrap(g.pose.yaw - was));
          if (g.mode === 'walk') off = time - 0.4;
        }
      }
      was = g.pose.yaw;
    });
    return { dt, turned, off, twisting };
  });
  check('sent off in the middle of a turn, the way its back will face, it leads with that face: under a quarter turn more, and away within two seconds', sent.every((r) => r.twisting && r.turned <= Math.PI / 2 + 1e-6 && r.off <= 2), sent.map((r) => `${Math.round(1 / r.dt)} fps: ${deg(r.turned)} more, walking ${r.off.toFixed(2)} s after`).join('; '));

  // A gesture standing still: one slab swings up and comes back to its own mark.
  {
    const gait = new OrionGait(ORION);
    const watch = new Watch(gait);
    const cmd = { speed: 0, heading: 0, remain: 0, face: NaN, rise: 0 };
    const before = pad(gait.pose, 3);
    const took = gait.raise(3, ORION.SHOW_PITCH, ORION.SHOW_SHORTEN, ORION.SHOW_SECONDS);
    let highest = 0;
    let up = 0;
    for (let i = 0; i < Math.ceil((ORION.SHOW_SECONDS + 1) / DT); i++) {
      gait.step(DT, cmd);
      watch.note(DT);
      highest = Math.max(highest, pad(gait.pose, 3).y);
      if (!gait.pose.planted[3]) up++;
    }
    const after = pad(gait.pose, 3);
    check('pointing, one outer slab lifts clear of the deck and swings out', took && highest > 0.1 && up > 0, `${highest.toFixed(2)} m up`);
    check('the other three stay planted and it comes back onto its own mark', watch.slip < 1e-6 && gait.still && Math.hypot(after.x - before.x, after.z - before.z) < 1e-6 && Math.abs(after.y) < 1e-6);
  }
}

// ---------------------------------------------------------------- the stride
if (mine()) {
  /** Its walk at a speed, once it has it: steps a second, metres a step, how far the frame is carried over one planted pair, and how it rises and falls. */
  const gaits = [ORION.SPEED_STROLL, ORION.SPEED_MEET, PLAYER.WALK_SPEED, ORION.SPEED_LEAD, PLAYER.SPRINT_SPEED, ORION.SPEED_RUN].map((speed) => {
    const plants = [];
    const down = [NaN, NaN];
    let carried = 0;
    let [low, high, jolt, was] = [Infinity, 0, 0, NaN];
    let up = null;
    drive(DT, 9, (time, g, c) => {
      Object.assign(c, { speed, heading: 0, remain: Infinity });
      if (up === null && g.speed >= 0.95 * speed) up = time;
      for (let e = 0; e < g.eventCount; e++) {
        const { type, pair } = g.events[e];
        if (type === 'plant') down[pair] = g.z;
        if (time < 3) continue;
        if (type === 'plant') plants.push([time, -g.z]);
        if (type === 'lift') carried = Math.max(carried, down[pair] - g.z);
      }
      if (time > 3) {
        low = Math.min(low, g.pose.axle);
        high = Math.max(high, g.pose.axle);
        jolt = Math.max(jolt, Math.abs(g.pose.axle - was));
      }
      was = g.pose.axle;
    });
    const n = plants.length - 1;
    return { speed, often: n / (plants[n][0] - plants[0][0]), long: (plants[n][1] - plants[0][1]) / n, carried, rise: high - low, jolt, up };
  });
  const [stroll] = gaits;
  const sprint = gaits.find((g) => g.speed === PLAYER.SPRINT_SPEED);
  const told = (g) => `${g.speed} m/s: ${g.long.toFixed(2)} m, ${g.often.toFixed(2)} a second`;
  check('at a walk it takes steps of 1.1 to 1.3 m, 1.4 to 1.6 of them a second', stroll.long >= 1.1 && stroll.long <= 1.3 && stroll.often >= 1.4 && stroll.often <= 1.6, told(stroll));
  check('ahead of a player who sprints, never more than two a second', gaits.every((g) => g.often <= 2.02), gaits.map(told).join('; '));
  check('it goes faster by stepping longer, and only a little quicker', gaits.every((g, i) => i === 0 || (g.long > gaits[i - 1].long && g.often >= gaits[i - 1].often - 0.02)) && gaits.at(-1).long / stroll.long > 2 * (gaits.at(-1).often / stroll.often), `the step ${(gaits.at(-1).long / stroll.long).toFixed(1)} times as long, ${(gaits.at(-1).often / stroll.often).toFixed(1)} times as often`);
  check('its slabs reach 1.7 m, pads to pads, at a sprint, and no farther', Math.abs(sprint.carried - 1.7) < 0.12 && gaits.every((g) => g.carried < 1.82), gaits.map((g) => g.carried.toFixed(2)).join(', '));
  check('it rides level: under a tenth of a metre up and down, and never a jolt', gaits.every((g) => g.rise < 0.1 && g.jolt < 0.012), gaits.map((g) => `${(g.rise * 100).toFixed(1)} cm`).join(', '));
  check('it has its speed about 0.4 s after it sets off, whatever that is up to a player’s walk', gaits.filter((g) => g.speed <= PLAYER.WALK_SPEED).every((g) => g.up > 0.3 && g.up < 0.5), gaits.map((g) => `${g.up.toFixed(2)} s to ${g.speed}`).join(', '));

  // In every walk above, turning, setting off and stopping: no hurried steps.
  const quick = Math.max(...all.filter((r) => r.dt <= 1 / 60).map((r) => {
    const at = [];
    drive(r.dt, r.w.seconds, (time, g, c) => {
      r.w.command(time, g, c);
      if (g.mode === 'walk') for (let e = 0; e < g.eventCount; e++) if (g.events[e].type === 'plant') at.push(time);
    });
    // Three steps running.
    return Math.max(0, ...at.slice(3).map((t, i) => 3 / (t - at[i])));
  }));
  check('nor does it hurry its steps in turning, setting off or stopping', quick <= 2.5, `${quick.toFixed(2)} a second at the most, over any three`);

  // Halted at every moment of a step: braking takes half a second, and then it sets its pads square.
  const halts = [];
  for (let k = 0; k < 40; k++) {
    let stopped = null;
    let last = PLAYER.WALK_SPEED;
    let began = null;
    drive(DT, 6, (time, g, c) => {
      Object.assign(c, { speed: time < 3 + k / 60 ? PLAYER.WALK_SPEED : 0, heading: 0, remain: Infinity });
      if (time < 3 + k / 60 || stopped !== null) return;
      if (began === null && g.speed < last - 1e-6) began = time;
      if (g.speed < 0.15) stopped = time - began;
      last = g.speed;
    });
    halts.push(stopped);
  }
  check('told to stop from a player’s walk, it brakes for about half a second', halts.every((h) => h > 0.35 && h < 0.75), `${Math.min(...halts).toFixed(2)} to ${Math.max(...halts).toFixed(2)} s`);

  // It leans into a turn before it makes it, and sways as it steps; never much.
  let [leant, turned, most, sway] = [null, null, 0, 0];
  drive(DT, 7, (time, g, c) => {
    Object.assign(c, { speed: 2.6, heading: time < 4 ? 0 : 0.7, remain: Infinity });
    const { roll, yaw } = g.pose;
    most = Math.max(most, Math.abs(roll));
    if (time > 2 && time < 4) sway = Math.max(sway, Math.abs(roll));
    if (time < 4) return;
    if (leant === null && roll > sway + 0.01) leant = time;
    if (turned === null && wrap(yaw) > 0.35) turned = time;
  });
  check('it sways a little as it walks, and leans into a turn as it comes to it, and no more than a few degrees', sway > 0.004 && sway < 0.02 && leant !== null && leant < turned && most < 0.09, `${deg(sway)} as it walks, ${deg(most)} at the most; leaning ${((turned - leant) * 1000).toFixed(0)} ms before it is half round`);
}

/** How long the briefest a pad was off the deck, in the halts below. */
const briefest = (hop) => hop >= Math.max(POP, ORION.STEP_LEAST) - 1e-9;

// Told to stop, to go again while its closing step is under way, and to stop once more: at every timing of the three.
for (const dt of [1 / 60, 1 / 30]) {
  if (!mine()) continue;
  let dead = 0;
  let timings = 0;
  let hop = Infinity;
  for (let stopped = 1; stopped <= 90; stopped += 2) {
    for (let going = 1; going <= 40; going += 2) {
      const { gait, watch } = drive(dt, 5.6, (time, g, c) => {
        c.speed = time < 2 || (time >= 2 + stopped / 60 && time < 2 + (stopped + going) / 60) ? 2.4 : 0;
        c.remain = c.speed > 0 ? Infinity : 0;
      });
      timings++;
      hop = Math.min(hop, watch.aloft);
      dead = Math.max(dead, watch.stoppedFrom, gait.still ? 0 : Infinity);
    }
  }
  check(`told to stop, to go again in its closing step and to stop once more, it is still down to a crawl before it stands, at ${Math.round(1 / dt)} frames a second: ${timings} timings`, dead <= 0.15, `the fastest it stopped from was ${dead.toFixed(2)} m/s`);
  check('and no pad pops up and straight down again', briefest(hop), `the quickest is up for ${hop.toFixed(3)} s`);
}

// Told to halt at every moment of a step, straight on and part-way round a bend: the closing step may have next to nothing left to do.
for (const dt of [1 / 120, 1 / 30]) {
  if (!mine()) continue;
  let moved = 0;
  let halts = 0;
  let unsettled = 0;
  let hop = Infinity;
  for (const speed of [ORION.SPEED_ROLL, 2.4, ORION.SPEED_MEET, ORION.SPEED_LEAD, ORION.SPEED_RUN]) {
    for (const bend of [0, 0.5, BEND]) {
      for (let k = 0; k < 50; k++) {
        const at = 2 + k / 60;
        const { gait, watch } = drive(dt, at + 2.8, (time, g, c) => {
          if (time < at) Object.assign(c, { speed, heading: time < 1.5 ? 0 : wrap(g.way + bend), remain: Infinity });
          else Object.assign(c, { speed: 0, remain: 0 });
        });
        halts++;
        hop = Math.min(hop, watch.aloft);
        moved = Math.max(moved, watch.scrub);
        if (!gait.still) unsettled++;
      }
    }
  }
  check(`halted at any moment of a step, no pad pops up and straight down again, at ${Math.round(1 / dt)} frames a second: ${halts} halts`, briefest(hop) && unsettled === 0, `the quickest is up for ${hop.toFixed(3)} s, allowed ${Math.max(POP, ORION.STEP_LEAST)} s`);
  check('and none is down in one frame and the next in two different places', moved < 1e-6, `moved ${(moved * 1000).toFixed(1)} mm at most`);
}

if (mine()) {
  // Told to halt at any moment of a bend, it has shed the turn by the time it stands.
  {
    const halts = [];
    for (const speed of [1.7, 2.6, 4.4, 5]) {
      for (let bend = 0.3; bend < 2.6; bend += 0.4) {
        for (let wait = 0; wait < 60; wait += 5) {
          const g = new OrionGait(ORION);
          g.place(0, 0, 0, 0);
          const c = { speed, heading: 0, remain: Infinity, face: NaN, rise: 0 };
          let rate = 0;
          for (let k = 0; k < 420; k++) {
            if (k === 120) c.heading = bend;
            if (k === 124 + wait) c.speed = 0;
            const { yaw, mode } = g;
            g.step(DT, c);
            const now = wrap(g.yaw - yaw) / DT;
            if (mode === 'walk' && g.mode !== 'walk') halts.push(Math.abs(rate - now));
            rate = now;
          }
        }
      }
    }
    const most = Math.max(...halts);
    check('brought to a halt in a bend, it has shed the turn by the time it stands: its rate drops no more in that frame than in any other', halts.length > 250 && most <= 1.5 * ORION.TURN_SLEW * DT, `${halts.length} halts: ${most.toFixed(2)} rad/s at most, of ${(1.5 * ORION.TURN_SLEW * DT).toFixed(2)}`);
  }
  // A turn on the move has weight: its rate gathers and sheds, and it does not stand still with the turn half made.
  {
    const turns = [
      ['a bend at the corner pace', ORION.SPEED_ROLL, (time) => (time < 3 ? 0 : BEND)],
      ['a bend at the leading pace', ORION.SPEED_LEAD, (time) => (time < 3 ? 0 : 0.5)],
      ['a circle', ORION.SPEED_ROLL, (time, g) => (time < 2 ? 0 : g.way + 0.6)],
    ].map(([name, speed, heading]) => {
      let was = NaN;
      let rate = 0;
      let jump = 0;
      let off = 0;
      let stalled = 0;
      drive(DT, 9, (time, g, c) => {
        if (!Number.isNaN(was) && g.mode === 'walk') {
          const now = wrap(g.yaw - was) / DT;
          jump = Math.max(jump, Math.abs(now - rate));
          if (Math.abs(wrap(c.heading - g.way)) > 0.05) {
            off++;
            if (Math.abs(now) < 1e-6) stalled++;
          }
          rate = now;
        }
        was = g.yaw;
        Object.assign(c, { speed, heading: heading(time, g), remain: Infinity });
      });
      return { name, jump, off, stalled };
    });
    check(
      'turning on the move, the turn gathers and sheds: its rate never jumps from one frame to the next, and it does not stall with the turn half made',
      turns.every((r) => r.off > 20 && r.jump <= 1.5 * ORION.TURN_SLEW * DT && r.stalled <= 0.15 * r.off),
      turns.map((r) => `${r.name}: the rate changes by ${r.jump.toFixed(2)} rad/s a frame at most, ${r.stalled} of ${r.off} frames off its way with no turn`).join('; '),
    );
  }
  // What the mind allows for before it turns onto a new line as it walks is what the walk really swings.
  {
    let spare = Infinity;
    let at = '';
    for (const speed of [1.2, ORION.SPEED_STROLL, 2.4, 3.5, ORION.SPEED_LEAD, ORION.SPEED_FOLLOW]) {
      for (const turn of [0.15, 0.3, 0.5, 0.7, ORION.PIVOT_STOP - 0.01]) {
        let swung = 0;
        for (const hand of [1, -1]) {
          for (let phase = 0; phase < 12; phase++) {
            const gait = new OrionGait(ORION);
            const cmd = { speed, heading: 0, remain: Infinity, face: NaN, rise: 0 };
            const told = Math.round((4 + phase * 0.05) / DT);
            let x0 = 0;
            let z0 = 0;
            for (let k = 0; k < told + 300; k++) {
              if (k === told) {
                cmd.heading = hand * turn;
                x0 = gait.x;
                z0 = gait.z;
              }
              gait.step(DT, cmd);
              // How far it is off the line it was told to take, on the side it was going.
              if (k >= told) swung = Math.max(swung, ((gait.x - x0) * -Math.cos(cmd.heading) + (gait.z - z0) * Math.sin(cmd.heading)) * -hand);
            }
          }
        }
        const room = swingRoom(ORION, speed, turn);
        if (room - swung < spare) {
          spare = room - swung;
          at = `${deg(turn)} at ${speed} m/s swings it ${swung.toFixed(2)} m wide, ${room.toFixed(2)} m allowed`;
        }
      }
    }
    check('a turn made on the move never swings it wider of its new line than the room the mind looks for before it makes one', spare >= 0, `nearest thing: ${at}`);
  }
}

// ---------------------------------------------------------------- the way
const path = navPath();
const everyDoorState = Array.from({ length: 1 << LOCKED.length }, (v, bits) => LOCKED.filter((id, i) => bits & (1 << i)));

if (mine()) {
  let routes = 0;
  let missed = [];
  let crossed = [];
  let tight = Infinity;
  let strayed = [];
  let waits = [];
  const barred = [];
  let ms = 0;
  let longest = 0;
  for (const open of everyDoorState) {
    const nav = ship(open);
    for (const a of WREN_IDS) {
      const can = reachable(a, open);
      for (const b of WREN_IDS) {
        const [sx, sz] = centre(a);
        const [gx, gz] = centre(b);
        const t0 = performance.now();
        const ok = nav.route(sx, sz, gx, gz, path);
        const took = performance.now() - t0;
        ms += took;
        longest = Math.max(longest, took);
        routes++;
        const name = `${a} to ${b} with [${open}] open`;
        const p = path.points;
        for (let k = 1; ok && k < path.count; k++) {
          const hit = through(nav, p[2 * k - 2], p[2 * k - 1], p[2 * k], p[2 * k + 1]);
          if (hit) crossed.push(`${name}: ${hit}`);
          const steps = Math.ceil(Math.hypot(p[2 * k] - p[2 * k - 2], p[2 * k + 1] - p[2 * k - 1]) / 0.1);
          for (let s = 0; s <= steps; s++) tight = Math.min(tight, nav.gapAt(p[2 * k - 2] + ((p[2 * k] - p[2 * k - 2]) * s) / steps, p[2 * k - 1] + ((p[2 * k + 1] - p[2 * k - 1]) * s) / steps));
        }
        // A room nobody has to visit has one door and leads nowhere: only a way to it or from it goes by that.
        for (let k = 0; ok && k < path.doorCount; k++) if (PORTALS[path.doors[k]].kind === 'auto' && ![a, b].includes(PORTALS[path.doors[k]].id)) barred.push(`${name}: by ${PORTALS[path.doors[k]].id}`);
        for (let k = 0; ok && k < path.count; k++) if (zoneAt(p[2 * k], p[2 * k + 1]) === null) barred.push(`${name}: outside every room`);
        const endRoom = ok ? zoneAt(p[2 * path.count - 2], p[2 * path.count - 1]) : null;
        if (can.has(b)) {
          // There is a way: it must be found, whole, and end where it was asked to.
          if (!ok || path.shut >= 0) missed.push(name);
          else if (Math.hypot(p[0] - sx, p[1] - sz) > 0.01 || Math.hypot(p[2 * path.count - 2] - gx, p[2 * path.count - 1] - gz) > 0.01) strayed.push(name);
        } else {
          // There is none: it goes as far as the shut door in the way and stops beside it, on the near side.
          const door = ok && path.shut >= 0 ? PORTALS[path.shut] : null;
          const near = door && can.has(endRoom) && (can.has(door.low) || can.has(door.high));
          const beside = door && Math.abs((door.axis === 'z' ? p[2 * path.count - 2] : p[2 * path.count - 1]) - door.centre) >= door.width / 2 + 0.3;
          if (!door || door.kind !== 'locked' || open.includes(door.id) || !near || !beside) waits.push(name);
        }
      }
    }
  }
  check(`no way it finds goes through a shut door: ${routes} routes, every room to every room, in all ${everyDoorState.length} states of the ${LOCKED.length} locked doors`, crossed.length === 0, crossed.slice(0, 3).join('; '));
  check('where the layout has a way, it finds one, whole, from the start to the goal', missed.length === 0 && strayed.length === 0, [...missed, ...strayed].slice(0, 3).join('; '));
  check('where a locked door is in the way, its way ends beside that door, on the near side, clear of the opening', waits.length === 0, waits.slice(0, 3).join('; '));
  check(`a room nobody has to visit is never on a way to somewhere else: not on any of those ${routes}`, barred.length === 0, barred.slice(0, 3).join('; '));
  check('every way keeps its middle clear of the walls by more than its own half-width', tight >= ORION.CLEAR_TIGHT - 0.02, `least ${tight.toFixed(2)} m, half-width ${HALF_WIDTH.toFixed(2)} m`);

  // What a way costs, against the frame it is found in: at 60 frames a second (DESIGN §7) a quarter
  // of one for the two it looks for in a frame as it leads, the player's and its own (OrionMind.look
  // and find). One timing says as much of what else the machine was doing, so each way is
  // timed five times and the least taken. Every room to every room, and from anywhere the frame can
  // stand to anywhere the player can, every second goal where only the player fits.
  {
    const MOST = 1000 / 60 / 4 / 2;
    const rand = stream(0x7a);
    const costs = [];
    for (const nav of [ship(LOCKED), ship(LOCKED, [], [...TABLES, ...STACKS])]) {
      const point = (need, most = Infinity) => {
        for (;;) {
          const r = ZONES[WREN_IDS[Math.floor(rand() * WREN_IDS.length)]];
          const x = r.x0 + rand() * (r.x1 - r.x0);
          const z = r.z0 + rand() * (r.z1 - r.z0);
          if (nav.gapAt(x, z) >= need && nav.gapAt(x, z) < most) return [x, z];
        }
      };
      const ways = WREN_IDS.flatMap((a) => WREN_IDS.map((b) => [...centre(a), ...centre(b)]));
      for (let n = 0; n < 400; n++) ways.push([...point(ORION.CLEAR_TIGHT), ...point(PLAYER.PLAYER_RADIUS, n % 2 ? Infinity : ORION.CLEAR_TIGHT)]);
      const least = ways.map(() => Infinity);
      for (let pass = 0; pass < 5; pass++) {
        ways.forEach(([sx, sz, gx, gz], i) => {
          const t0 = performance.now();
          nav.route(sx, sz, gx, gz, path);
          least[i] = Math.min(least[i], performance.now() - t0);
        });
      }
      ways.forEach((way, i) => costs.push([least[i], way]));
    }
    const [worst, way] = costs.reduce((a, b) => (b[0] > a[0] ? b : a));
    check(
      `finding a way is light work: the two it may look for in one frame take no more than a quarter of it, each ${MOST.toFixed(2)} ms at most, over ${costs.length} ways`,
      worst < MOST && ms / routes < MOST,
      `the dearest ${worst.toFixed(2)} ms, ${way.slice(0, 2).map((v) => v.toFixed(1))} to ${way.slice(2).map((v) => v.toFixed(1))}; timed once each, the ${routes} above took ${(ms / routes).toFixed(2)} ms on average and ${longest.toFixed(1)} ms at most`,
    );
  }

}

if (mine()) {
  // Inside each room, from anywhere the frame can stand to anywhere the player can: a good many in
  // the corners, and of the goals, a good many where only the player fits. With the locked doors
  // shut, and with this test's furniture and without.
  {
    const rand = stream(0xd4);
    const lost = [];
    const off = [];
    const hit = [];
    let asked = 0;
    let least = Infinity;
    let out = Infinity;
    let past = 0;
    for (const nav of [ship(), ship([], [], TABLES), ship([], [], STACKS)]) {
      for (const id of WREN_IDS) {
        const r = ZONES[id];
        // The room's deck with that much room on it: points an eighth of a metre apart, all joined to one another.
        const STEP = 0.125;
        const wide = Math.floor((r.x1 - r.x0) / STEP);
        const deep = Math.floor((r.z1 - r.z0) / STEP);
        const spot = (k) => [r.x0 + ((k % wide) + 0.5) * STEP, r.z0 + (Math.floor(k / wide) + 0.5) * STEP];
        const joined = (need) => {
          const left = Array.from({ length: wide * deep }, (v, k) => nav.gapAt(...spot(k)) >= need);
          let most = [];
          for (let k = 0; k < left.length; k++) {
            if (!left[k]) continue;
            const piece = [k];
            left[k] = false;
            for (let n = 0; n < piece.length; n++) {
              const [i, j] = [piece[n] % wide, Math.floor(piece[n] / wide)];
              for (const [u, v] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) {
                if (u < 0 || v < 0 || u >= wide || v >= deep || !left[v * wide + u]) continue;
                left[v * wide + u] = false;
                piece.push(v * wide + u);
              }
            }
            if (piece.length > most.length) most = piece;
          }
          return most.map(spot);
        };
        const deck = joined(ORION.CLEAR);
        const tight = joined(ORION.CLEAR_TIGHT);
        const from = (points, x, z) => points.reduce((least, [u, v]) => Math.min(least, Math.hypot(u - x, v - z)), Infinity);
        const point = (need, most = Infinity) => {
          for (;;) {
            let x = r.x0 + rand() * (r.x1 - r.x0);
            let z = r.z0 + rand() * (r.z1 - r.z0);
            if (rand() < 0.25) {
              x = rand() < 0.5 ? r.x0 + rand() : r.x1 - rand();
              z = rand() < 0.5 ? r.z0 + rand() : r.z1 - rand();
            }
            if (nav.gapAt(x, z) >= need && nav.gapAt(x, z) < most) return [x, z];
          }
        };
        for (let n = 0; n < 200; n++) {
          const [sx, sz] = point(ORION.CLEAR_TIGHT);
          const [gx, gz] = point(PLAYER.PLAYER_RADIUS, n % 4 ? Infinity : ORION.CLEAR_TIGHT);
          asked++;
          const name = `${id} ${sx.toFixed(2)}, ${sz.toFixed(2)} to ${gx.toFixed(2)}, ${gz.toFixed(2)}`;
          if (!nav.route(sx, sz, gx, gz, path) || path.shut >= 0) {
            lost.push(name);
            continue;
          }
          const p = path.points;
          for (let k = 1; k < path.count; k++) {
            const door = through(nav, p[2 * k - 2], p[2 * k - 1], p[2 * k], p[2 * k + 1]);
            if (door) hit.push(`${name}: ${door}`);
            const steps = Math.ceil(Math.hypot(p[2 * k] - p[2 * k - 2], p[2 * k + 1] - p[2 * k - 1]) / 0.1);
            let clear = Infinity;
            for (let i = 0; i <= steps; i++) clear = Math.min(clear, nav.gapAt(p[2 * k - 2] + ((p[2 * k] - p[2 * k - 2]) * i) / steps, p[2 * k - 1] + ((p[2 * k + 1] - p[2 * k - 1]) * i) / steps));
            // Out of a place cut off from the rest of the deck, it walks straight to where it has the room.
            if (k === 1 && clear < ORION.CLEAR_TIGHT - 0.02 && from(tight, sx, sz) > STEP) out = Math.min(out, clear);
            else least = Math.min(least, clear);
          }
          // It ends on the goal where that is on such deck, and otherwise as near it as such deck comes, or nearer.
          const end = Math.hypot(p[2 * path.count - 2] - gx, p[2 * path.count - 1] - gz);
          const near = nav.gapAt(gx, gz) >= ORION.CLEAR ? 0 : from(deck, gx, gz);
          past = Math.max(past, end - near);
          if (end > near + 0.01) off.push(`${name}: ends ${end.toFixed(2)} m off, and deck with room to spare comes within ${near.toFixed(2)} m`);
        }
      }
    }
    check(`nor does it miss one inside a room, from anywhere it can stand to anywhere the player can: ${asked} ways, bare rooms and furnished`, lost.length === 0, lost.length ? `${lost.length} not found: ${lost.slice(0, 3).join('; ')}` : '');
    check('and each ends on the goal, or where there is no room for it there, as near as the deck with room to spare comes', off.length === 0, off.length ? `${off.length} do not: ${off.slice(0, 3).join('; ')}` : `never more than ${past.toFixed(2)} m farther`);
    check('and each keeps its middle clear of everything by more than its own half-width, and crosses no shut door', least >= ORION.CLEAR_TIGHT - 0.02 && hit.length === 0, hit.length ? hit.slice(0, 3).join('; ') : `least ${least.toFixed(2)} m, half-width ${HALF_WIDTH.toFixed(2)} m`);
    check('but for the first steps out of a place cut off from the rest, where nothing in the game stands it: those it takes straight, brushing past what is there', out >= ORION.START_WALK - 0.02, `its middle ${out.toFixed(2)} m clear, allowed ${ORION.START_WALK} m`);
  }

}

if (mine()) {
  // Corners rounded so that they can be taken striding: over the bare ship, and with tables to go round.
  const rand = stream(31);
  const bendAt = (q, k) => Math.abs(wrap(Math.atan2(q[2 * k + 2] - q[2 * k], q[2 * k + 3] - q[2 * k + 1]) - Math.atan2(q[2 * k] - q[2 * k - 2], q[2 * k + 1] - q[2 * k - 1])));
  let rounded = 0;
  let ways = 0;
  let steep = 0;
  let narrow = Infinity;
  const wrong = [];
  for (const nav of [ship(LOCKED), ship(LOCKED, [], TABLES)]) {
    const somewhere = () => {
      for (;;) {
        const r = ZONES[rand() < 0.6 ? 'commons' : WREN_IDS[Math.floor(rand() * WREN_IDS.length)]];
        const x = r.x0 + rand() * (r.x1 - r.x0);
        const z = r.z0 + rand() * (r.z1 - r.z0);
        if (nav.gapAt(x, z) >= ORION.CLEAR) return [x, z];
      }
    };
    for (let n = 0; n < 300; n++) {
      const [sx, sz] = somewhere();
      const [gx, gz] = somewhere();
      if (!nav.route(sx, sz, gx, gz, path) || path.count < 3) continue;
      const was = Array.from(path.points.subarray(0, 2 * path.count));
      const length = path.length;
      nav.ease(path);
      ways++;
      const q = path.points;
      const name = `${sx.toFixed(1)}, ${sz.toFixed(1)} to ${gx.toFixed(1)}, ${gz.toFixed(1)}`;
      if (q[0] !== was[0] || q[1] !== was[1] || q[2 * path.count - 2] !== was[was.length - 2] || q[2 * path.count - 1] !== was[was.length - 1]) wrong.push(`${name}: its ends moved`);
      if (path.length > length + 1e-6) wrong.push(`${name}: it is longer for it`);
      for (let k = 1; k < path.count; k++) {
        if (through(nav, q[2 * k - 2], q[2 * k - 1], q[2 * k], q[2 * k + 1])) wrong.push(`${name}: through a shut door`);
        const steps = Math.ceil(Math.hypot(q[2 * k] - q[2 * k - 2], q[2 * k + 1] - q[2 * k - 1]) / 0.1);
        for (let i = 0; i <= steps; i++) narrow = Math.min(narrow, nav.gapAt(q[2 * k - 2] + ((q[2 * k] - q[2 * k - 2]) * i) / steps, q[2 * k - 1] + ((q[2 * k + 1] - q[2 * k - 1]) * i) / steps));
      }
      for (let k = 1; k < path.count - 1; k++) {
        if (path.eased[k] === 0) continue;
        rounded++;
        steep = Math.max(steep, bendAt(q, k));
      }
      // A corner too sharp to round is where it was, to be stopped at and turned on.
      for (let k = 1; k < was.length / 2 - 1; k++) {
        if (bendAt(was, k) <= ORION.CORNER_ROLL) continue;
        let kept = false;
        for (let j = 1; j < path.count - 1; j++) if (path.eased[j] === 0 && q[2 * j] === was[2 * k] && q[2 * j + 1] === was[2 * k + 1]) kept = true;
        if (!kept) wrong.push(`${name}: a corner of ${deg(bendAt(was, k))} was rounded`);
      }
    }
  }
  check(`a way's corners of up to ${deg(ORION.CORNER_ROLL)} are rounded where there is room, into bends it can take striding: ${rounded / 3} corners in ${ways} ways`, rounded >= 60 && steep <= ORION.CORNER + 1e-6, `the sharpest bend left in one is ${deg(steep)}`);
  check('a rounded way still ends where it did, is no longer, crosses no shut door, and leaves sharper corners be', wrong.length === 0, wrong.slice(0, 3).join('; '));
  check('and keeps its middle clear of everything by more than its own half-width', narrow >= ORION.CLEAR_TIGHT - 0.02, `least ${narrow.toFixed(2)} m`);

  // A door opening is seen at once, and a door closing again shuts the way.
  const nav = ship([]);
  const [sx, sz] = centre('commons');
  const [gx, gz] = centre('turret');
  nav.route(sx, sz, gx, gz, path);
  const before = path.shut >= 0 ? PORTALS[path.shut].id : null;
  const changed = nav.setOpen('turretPort', true);
  nav.build(WALLS, []);
  nav.route(sx, sz, gx, gz, path);
  const usedDoors = Array.from(path.doors.slice(0, path.doorCount)).map((i) => PORTALS[i].id);
  const opened = path.shut < 0 && usedDoors.includes('turretPort');
  nav.setOpen('turretPort', false);
  nav.build(WALLS, []);
  nav.route(sx, sz, gx, gz, path);
  check('it re-reads a door when its state changes: shut, then open, then shut again', LOCKED.includes(before) && changed && opened && path.shut >= 0, `stopped at ${before}, then went through [${usedDoors}]`);
  // The rooms behind doors that open by themselves are ends and never ways: each is come to by its own
  // door and no other room's, whatever the locked doors are doing.
  const barred = [];
  let ends = 0;
  for (const doors of everyDoorState) {
    const over = ship(doors);
    for (const id of AUTO_IDS) {
      const found = over.route(...centre('commons'), ...centre(id), path);
      const by = Array.from(path.doors.slice(0, path.doorCount)).map((q) => PORTALS[q]).filter((q) => q.kind === 'auto').map((q) => q.id);
      ends++;
      if (!found || path.shut >= 0 || by.join() !== id) barred.push(`the Commons to ${id} with [${doors}] open: ${found ? `by [${by}]` : 'no way'}`);
    }
  }
  check(`each of the ${AUTO_IDS.length} rooms nobody has to visit is come to by its own door alone: ${ends} ways`, barred.length === 0, barred.slice(0, 3).join('; '));

  // Where it stands about: never in a doorway, never on a place it was told to keep clear.
  const keep = [SEATS.turret.stand.x, SEATS.turret.stand.z, 1.2, SEATS.helm.stand.x, SEATS.helm.stand.z, 1.2];
  const open = ship(LOCKED, keep);
  const at = { x: 0, z: 0 };
  const rooms = WREN_IDS.filter((id) => ZONES[id].kind === 'room');
  const bad = [];
  for (const id of rooms) {
    const [x, z] = centre(id);
    for (const [near, far, want] of [[0, 6, 2], [2, 9, 5], [0, 3, 1.5]]) {
      if (!open.spot(x, z, near, far, want, x, z, x, z, 0, at)) continue;
      const inMouth = PORTALS.some((p) => Math.abs((p.axis === 'z' ? at.z : at.x) - p.at) < (p.kind === 'auto' ? ORION.MOUTH_AUTO : ORION.MOUTH) - 0.13 && Math.abs((p.axis === 'z' ? at.x : at.z) - p.centre) < p.width / 2 + ORION.MOUTH_SIDE - 0.13);
      const onKept = Math.hypot(at.x - keep[0], at.z - keep[1]) < 1.2 - 0.18 || Math.hypot(at.x - keep[3], at.z - keep[4]) < 1.2 - 0.18;
      if (inMouth || onKept || !open.parkable(at.x, at.z) || open.gapAt(at.x, at.z) < ORION.CLEAR - 0.02 || zoneAt(at.x, at.z) !== id) bad.push(id);
    }
  }
  check(`a place to stand is found in every one of the ${rooms.length} rooms`, rooms.every((id) => open.spot(...centre(id), 0, 8, 3, ...centre(id), ...centre(id), 0, at)));
  check('and never in a doorway, nor on a seat it was told to keep clear', bad.length === 0, bad.join(', '));
  const halls = WREN_IDS.filter((id) => ZONES[id].kind !== 'room');
  check('from any passage there is somewhere out of the way to go', halls.every((id) => open.refuge(...centre(id), 5, ...centre(id), ...centre(id), 0, at) && open.parkable(at.x, at.z)));

  // Whether it can be hailed from where the player stands: in the same room, or through an
  // open doorway in a straight line, and never through a wall or a door that is shut.
  const elec = portal('commonsElec');
  const lock = portal('turretPort');
  const closed = ship([]);
  check('it can be hailed across a room', closed.sees(...centre('commons'), elec.at + 2, elec.centre));
  check('and through an open doorway, looking straight through it', closed.sees(elec.at + 2, elec.centre, elec.at - 3, elec.centre));
  check('not through the wall beside that doorway', !closed.sees(elec.at + 2, elec.centre + elec.width / 2 + 1.5, elec.at - 3, elec.centre + elec.width / 2 + 1.5));
  check('not through a door that is shut', !closed.sees(lock.centre, lock.at - 2, lock.centre, lock.at + 2) && ship(['turretPort']).sees(lock.centre, lock.at - 2, lock.centre, lock.at + 2));
  check('not from two rooms away, nor from outside the ship', !closed.sees(...centre('watch'), ...centre('commons')) && !closed.sees(...centre('commons'), 200, 200));
  {
    // Down the middle of every open doorway and to either side of it, a player and the frame facing
    // each other across it, wherever along the way through they are.
    const unseen = [];
    let slid = 0;
    for (const p of PORTALS) {
      for (const across of [-0.4, 0, 0.4]) {
        const on = (along) => (p.axis === 'z' ? [p.centre + across * p.width, p.at + along] : [p.at + along, p.centre + across * p.width]);
        for (let apart = 1; apart <= ORION.TALK_RANGE; apart += 0.5) {
          for (let along = -apart - 1; along <= 1; along += 0.05) {
            const [a, b] = [on(along), on(along + apart)];
            if (![a, b].every((at) => [p.low, p.high].includes(zoneAt(...at)) && open.gapAt(...at) > 0)) continue;
            slid++;
            if (!open.sees(...a, ...b) || !open.sees(...b, ...a)) unseen.push(`${p.id}, ${a.map((v) => v.toFixed(2))} and ${b.map((v) => v.toFixed(2))}`);
          }
        }
      }
    }
    check(`straight through an open doorway it can be hailed from everywhere within reach: ${slid} pairs of places slid through all ${PORTALS.length}`, unseen.length === 0, unseen.length ? `${unseen.length} cannot: ${unseen.slice(0, 3).join('; ')}` : '');

    // Any two points of the ship, in every state of the doors: seen means the same room, or a
    // straight line through the opening of a doorway that joins the two rooms and is not shut. An
    // opening through a thick wall is a tunnel, and the line must be in it at both its ends, but for
    // an end that is behind one of the two.
    const rand = stream(0x5e35);
    const inWall = (x, z) => WREN_IDS.some((id) => x > ZONES[id].x0 - 0.125 && x < ZONES[id].x1 + 0.125 && z > ZONES[id].z0 - 0.125 && z < ZONES[id].z1 + 0.125);
    const wrong = [];
    let pairs = 0;
    let across = 0;
    for (const doors of everyDoorState) {
      const nav = ship(doors);
      for (let k = 0; k < 4000; k++) {
        const [ax, az] = [-45 + rand() * 56, -12 + rand() * 92];
        const [cx, cz] = [ax + (rand() - 0.5) * 12, az + (rand() - 0.5) * 12];
        if (!nav.sees(ax, az, cx, cz)) continue;
        pairs++;
        const [ra, rb] = [zoneAt(ax, az), zoneAt(cx, cz)];
        if (ra === rb && ra !== null) continue;
        // A point in the thickness of a wall that does not lie on the grid is in the square of the room beside it: nobody stands there.
        if ((ra === null && inWall(ax, az)) || (rb === null && inWall(cx, cz))) continue;
        across++;
        const joins = PORTALS.filter((q) => (q.kind !== 'locked' || doors.includes(q.id)) && ((q.low === ra && q.high === rb) || (q.low === rb && q.high === ra)));
        const straight = joins.some((q) => {
          const [a0, a1, b0, b1] = q.axis === 'z' ? [az, ax, cz, cx] : [ax, az, cx, cz];
          const [z1, z0] = q.axis === 'z' ? [ZONES[q.low].z1, ZONES[q.high].z0] : [ZONES[q.low].x1, ZONES[q.high].x0];
          return [z1, z0].every((at) => (a0 - at) * (b0 - at) > 0 || Math.abs(a1 + ((b1 - a1) * (at - a0)) / (b0 - a0) - q.centre) <= q.width / 2 + 1e-9);
        });
        if (ra === null || rb === null || !straight) wrong.push(`${ra} (${ax.toFixed(1)}, ${az.toFixed(1)}) to ${rb} (${cx.toFixed(1)}, ${cz.toFixed(1)}) with [${doors}] open`);
      }
    }
    check(`of ${pairs} pairs of points it says can see each other, the ${across} in different rooms all look through an open doorway between them`, wrong.length === 0 && across > 200, wrong.slice(0, 3).join('; '));
  }
}

done();
