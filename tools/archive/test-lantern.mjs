// Unit test of where ORION's Lantern goes (src/ship/lantern/mind.ts, DECISIONS D-64) against what the story
// bible asks of it: it leads the way to the objective 3 to 5 m ahead; left more than 8 m behind it stops,
// turns to the player and waits; out of their sight it comes back until it can see them; passed, it floats
// alongside and takes the lead again; it never vanishes and never jumps where it can be seen; it blocks no
// doorway; held for 3 s it goes out and comes back behind the player, out of their view; at the objective it
// stands beside it and faces them; and it looks for the way no more than four times a second.
//
// The walks are over the ship's own layout (interior/shipLayout.ts), with a player who follows the same way
// at the game's own paces. What stands about on the decks is not here: tools/test-story-flow.mjs has the
// Lantern in the real ship. No browser.
//
//   node tools/test-lantern.mjs
import { checks } from './lib/ts-hooks.mjs';

const { LanternMind } = await import('../src/ship/lantern/mind.ts');
const { OrionNav, navPath } = await import('../src/ship/guide/nav.ts');
const { LANTERN, NAVIGATE, PLAYER } = await import('../src/content/tuning.ts');
const { ZONES, WREN_IDS, PORTALS, LOCKED_IDS, RELINK_TERMINAL, SEATS, MANIFOLD, SUIT_LOCKER, WORKBENCH, WAKE_SPOT, CAPSULES, zoneAt, portal, portalApproach } = await import('../src/ship/interior/shipLayout.ts');

const { check, done } = checks();
const DT = 1 / 60;
const WALK = PLAYER.WALK_SPEED;
const RUN = PLAYER.SPRINT_SPEED;

function ship() {
  const nav = new OrionNav(NAVIGATE, WREN_IDS.map((id) => ZONES[id]), PORTALS, zoneAt);
  nav.settle([]);
  for (const id of LOCKED_IDS) nav.setOpen(id, true);
  nav.build([], []);
  return nav;
}
const nav = ship();

/** A player and a Lantern: `step` moves the one, by a velocity, and then the other. */
class Walk {
  constructor(from, goal, yaw = 0) {
    this.s = { px: from.x, pz: from.z, yaw, goal };
    this.mind = new LanternMind(LANTERN, nav);
    this.mind.board(this.s);
    this.jumps = [];
    this.time = 0;
    this.log = [];
  }
  step(vx, vz, yaw = null) {
    const { s, mind } = this;
    if (yaw !== null) s.yaw = yaw;
    else if (Math.hypot(vx, vz) > 0.05) s.yaw = Math.atan2(-vx, -vz);
    s.px += vx * DT;
    s.pz += vz * DT;
    const [x, z] = [mind.x, mind.z];
    mind.step(DT, s);
    const moved = Math.hypot(mind.x - x, mind.z - z);
    if (moved > LANTERN.SPEED_CATCH * DT * 2.2) this.jumps.push({ moved, shown: mind.shown, t: this.time });
    this.time += DT;
    this.log.push({ t: this.time, far: mind.distance(s), state: mind.state, x: mind.x, z: mind.z, px: s.px, pz: s.pz, shown: mind.shown });
  }
  /** Follows the game's own way to `to` at `pace`, until there or `seconds` are up; `also` is asked each step. */
  follow(to, pace, seconds = 60, also = () => false) {
    const way = navPath();
    const { s } = this;
    if (!nav.route(s.px, s.pz, to.x, to.z, way)) throw new Error('no way');
    nav.ease(way);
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
      if (also(this)) return;
    }
  }
  stand(seconds, yaw = null) {
    for (let t = 0; t < seconds; t += DT) this.step(0, 0, yaw);
  }
}

const goalAt = (stand, target) => ({ x: stand.x, z: stand.z, tx: target.x, tz: target.z });
const POWER = goalAt({ x: RELINK_TERMINAL.approachX, z: RELINK_TERMINAL.z }, { x: RELINK_TERMINAL.x, z: RELINK_TERMINAL.z });
const bridge = portalApproach(portal('bridge'), 1, 1.5);
const WALKS = [
  ['the wake to the power board', WAKE_SPOT, POWER],
  ['the power board to the gunner’s seat', { x: RELINK_TERMINAL.approachX, z: RELINK_TERMINAL.z }, goalAt(SEATS.turret.stand, SEATS.turret)],
  ['the turret to the Bridge door', SEATS.turret.stand, goalAt(bridge, { x: bridge.x, z: 0 })],
  ['the Bridge to the pods', { x: -15.4, z: -8.6 }, goalAt({ x: -26.2, z: 44 }, { x: CAPSULES.x, z: 44 })],
  ['the pods to Life Support', { x: -24.6, z: 44 }, goalAt(MANIFOLD.stand, MANIFOLD)],
  ['the pods to the suit locker', { x: -25.1, z: 45.6 }, goalAt(SUIT_LOCKER.stand, SUIT_LOCKER)],
  ['the pods to the workbench', { x: -24.6, z: 43.6 }, goalAt(WORKBENCH.stand, WORKBENCH)],
];

for (const [name, from, goal] of WALKS) {
  for (const [how, pace] of [['walking', WALK], ['running', RUN]]) {
    const w = new Walk(from, goal);
    w.follow(goal, pace);
    const under = w.log.filter((l) => l.state === 'lead' && l.t > 1.5);
    const near = under.filter((l) => l.far >= 1.6 && l.far <= 5.6).length / Math.max(1, under.length);
    w.stand(3);
    const last = w.log.at(-1);
    const { mind, s } = w;
    const facing = Math.abs(Math.atan2(Math.sin(Math.atan2(s.px - mind.x, s.pz - mind.z) - mind.yaw), Math.cos(Math.atan2(s.px - mind.x, s.pz - mind.z) - mind.yaw)));
    check(`${name}, ${how}: it leads a few metres ahead`, near > 0.8, `${Math.round(near * 100)}% of the way between 1.6 and 5.6 m`);
    check(`${name}, ${how}: it stands beside the objective, facing the player`, last.state === 'park' && Math.hypot(last.x - goal.x, last.z - goal.z) < 2.4 && facing < 0.35, `${last.state}, ${Math.hypot(last.x - goal.x, last.z - goal.z).toFixed(1)} m off, ${((facing * 180) / Math.PI).toFixed(0)} degrees`);
    check(`${name}, ${how}: it never jumps, and is never gone`, w.jumps.length === 0 && w.log.every((l) => l.shown === 1), w.jumps.slice(0, 2).map((j) => `${j.moved.toFixed(2)} m at ${j.t.toFixed(1)} s`).join());
  }
}

// ---- standing still: it goes on ahead and holds there, in sight.
{
  const w = new Walk(WAKE_SPOT, POWER);
  w.stand(8);
  const late = w.log.slice(-120);
  check('stand still: it waits a few metres off', late.every((l) => l.far > 1 && l.far <= LANTERN.LEASH), `${late.at(-1).far.toFixed(1)} m`);
  check('stand still: and stays put', Math.hypot(late[0].x - late.at(-1).x, late[0].z - late.at(-1).z) < 0.3);
}

// ---- walking away from it: it stops, faces them, and comes no farther than it must.
{
  const from = { x: RELINK_TERMINAL.approachX - 8, z: RELINK_TERMINAL.z };
  const start = nav.gapAt(from.x, from.z) > 0.3 ? from : { x: -14.5, z: 24 };
  const goal = goalAt(SEATS.helm.stand, SEATS.helm);
  const w = new Walk(start, goal);
  w.stand(1.2);
  // The other way, down through the Commons and aft.
  w.follow({ x: -15.2, z: 43 }, WALK, 30);
  const waited = w.log.filter((l) => l.state === 'wait' || l.state === 'back');
  check('walk away: past 8 m it stops leading', waited.length > 0 && w.log.filter((l) => l.far > LANTERN.LEASH + 0.6 && l.state === 'lead').length === 0, `${waited.length} frames`);
  w.stand(9);
  const last = w.log.at(-1);
  check('walk away: out of sight, it comes back until it can see them', nav.sees(last.x, last.z, last.px, last.pz) && last.state === 'wait' && last.far <= LANTERN.LEASH * 1.6 + 0.1, `${last.far.toFixed(1)} m, ${last.state}`);
  check('walk away: without a jump', w.jumps.length === 0 && w.log.every((l) => l.shown === 1));
  // ---- and turning back: the lead again.
  w.follow(goal, WALK, 40);
  const again = w.log.slice(-Math.round(4 / DT)).filter((l) => l.state === 'lead' || l.state === 'park').length;
  check('turn back: it takes the lead again', again > 200, `${again} of the last 240 frames`);
  check('turn back: still without a jump', w.jumps.length === 0);
}

// ---- running past it.
{
  const goal = goalAt(SEATS.helm.stand, SEATS.helm);
  const w = new Walk({ x: -15.2, z: 40 }, goal);
  let nearest = 9;
  let passed = false;
  w.follow(goal, RUN, 30, ({ s, mind }) => {
    nearest = Math.min(nearest, mind.distance(s));
    const ahead = Math.sin(s.yaw) * (s.px - mind.x) + Math.cos(s.yaw) * (s.pz - mind.z);
    passed ||= ahead < -0.4;
    return false;
  });
  check('run past: it is never closer than an arm', nearest > 0.55, `${nearest.toFixed(2)} m`);
  check('run past: and never gone', w.jumps.length === 0 && w.log.every((l) => l.shown === 1));
  // Standing by the objective, and somebody comes straight at it.
  const w2 = new Walk({ x: -14.6, z: 30 }, goalAt({ x: -14.6, z: 26 }, { x: -14.6, z: 25 }));
  w2.stand(3);
  for (let t = 0; t < 2.2; t += DT) {
    const dx = w2.mind.x - w2.s.px;
    const dz = w2.mind.z - w2.s.pz;
    const d = Math.hypot(dx, dz);
    if (d < 0.3) break;
    w2.step((dx / d) * RUN, (dz / d) * RUN);
  }
  const gone = w2.log.filter((l) => l.far < 0.35).length;
  check('run at it: it drifts aside and up', w2.mind.y > LANTERN.HEIGHT + 0.12 && gone < 30, `${(w2.mind.y - LANTERN.HEIGHT).toFixed(2)} m up, ${gone} frames in the way`);
}

// ---- doorways: standing about, it is in none of them.
{
  const [from, goal] = [{ x: -14.5, z: 24 }, goalAt(SEATS.helm.stand, SEATS.helm)];
  let held = 0;
  let stood = 0;
  for (let k = 0; k < 6; k++) {
    const w = new Walk(from, goal);
    w.follow(goal, WALK, 2 + k * 1.7);
    w.stand(5);
    const { mind } = w;
    stood++;
    for (const p of PORTALS) {
      const along = p.axis === 'z' ? mind.x - p.centre : mind.z - p.centre;
      const across = p.axis === 'z' ? mind.z - p.at : mind.x - p.at;
      if (Math.abs(along) < p.width / 2 && Math.abs(across) < 0.4 && mind.distance(w.s) < 1.2) held++;
    }
  }
  check('doorways: it is never in one with somebody in front of it', held === 0, `${held} of ${stood}`);
}

// ---- stuck: held for three seconds, it goes out and comes back behind the player.
{
  const goal = goalAt(SEATS.helm.stand, SEATS.helm);
  const w = new Walk({ x: -15.2, z: 40 }, goal);
  w.follow(goal, WALK, 4);
  const { mind, s } = w;
  // Boxed in: it can get no nearer to where it is wanted, whatever it does.
  const hold = { x: mind.x + 5.5, z: mind.z + 3 };
  let gone = -1;
  let back = -1;
  for (let t = 0; t < 7 && back < 0; t += DT) {
    if (mind.shown === 1) {
      mind.x = hold.x;
      mind.z = hold.z;
      mind.vx = mind.vz = 0;
    }
    const was = mind.shown;
    w.mind.step(DT, s);
    if (gone < 0 && mind.shown < 1) gone = t;
    if (gone >= 0 && was < 1 && mind.shown === 1) back = t;
  }
  const facing = -Math.sin(s.yaw) * (mind.x - s.px) - Math.cos(s.yaw) * (mind.z - s.pz);
  check('stuck: after about 3 s it goes out', gone > 2.4 && gone < 4.6, `${gone.toFixed(1)} s`);
  check('stuck: and is back within a second, behind the player', back - gone < 1 && facing < 0.3 * Math.hypot(mind.x - s.px, mind.z - s.pz) + 0.01, `${(back - gone).toFixed(2)} s, ${mind.distance(s).toFixed(1)} m`);
}

// ---- how often it looks for the way.
{
  let asked = 0;
  const counting = new Proxy(nav, { get: (o, k) => (k === 'route' ? (...a) => (asked++, o.route(...a)) : typeof o[k] === 'function' ? o[k].bind(o) : o[k]) });
  const mind = new LanternMind(LANTERN, counting);
  const s = { px: -15.2, pz: 40, yaw: 0, goal: goalAt(SEATS.helm.stand, SEATS.helm) };
  mind.board(s);
  asked = 0;
  for (let t = 0; t < 10; t += DT) {
    s.pz -= WALK * DT * (s.pz > 8 ? 1 : 0);
    mind.step(DT, s);
  }
  // The player's way and its own, together, each time it looks.
  check('the way is looked for no more than four times a second', asked / 10 <= 8.2, `${(asked / 20).toFixed(1)} times a second`);
}

// ---- nowhere to lead: it keeps by the player, and does not crowd them.
{
  const w = new Walk({ x: -14.5, z: 24 }, null);
  w.stand(3);
  w.follow({ x: -15.2, z: 40 }, WALK, 20);
  w.stand(3);
  const last = w.log.at(-1);
  check('no objective: it stays by the player', last.far > 0.6 && last.far < 6, `${last.far.toFixed(1)} m`);
}
done();
