// Unit test of the spacewalk's rules (src/ship/eva/sim.ts, DECISIONS D-64): that it takes the time it should,
// that somebody who steers gets across untouched and somebody who does nothing is hit but always arrives,
// that nobody is ever off the tether's reach, that pieces come from every side, never two at once, and are
// called out in time; and that the suit never fails. No browser.
//
//   node tools/test-crossing.mjs
import { checks, stream } from './lib/ts-hooks.mjs';
const { CrossingSim } = await import('../src/ship/eva/sim.ts');
const { EVA } = await import('../src/content/tuning.ts');
const { check, done } = checks();
const DT = 1 / 60;
const still = { r: 0, u: 0, dr: 0, du: 0 };

/** Runs a crossing with `hands`, which is given the sim and says how to steer. */
function cross(way, seed, hands = () => still, dt = DT) {
  const sim = new CrossingSim(EVA, way, stream(seed));
  const seen = { t: 0, sides: new Set(), calls: 0, hits: 0, reach: 0, level: [], late: 0 };
  while (!sim.done && seen.t < 200) {
    for (const { kind, piece } of sim.step(dt, hands(sim))) {
      if (kind === 'call') {
        seen.calls++;
        seen.sides.add(piece.side);
        if (piece.ahead / piece.closing < EVA.CALL - 0.15) seen.late++;
      } else if (kind === 'hit') seen.hits++;
    }
    for (const p of sim.pieces) if (p.passed && !p.noted) {
      p.noted = true;
      seen.level.push(seen.t);
    } else if (!p.passed) p.noted = false;
    seen.reach = Math.max(seen.reach, Math.hypot(sim.r, sim.u));
    seen.t += dt;
  }
  return { sim, ...seen };
}
/** Somebody who looks at what is coming and moves out of its way, a quarter of a second late, with the keys. */
function careful() {
  const past = [];
  return (sim) => {
    const next = sim.pieces.filter((p) => p.alive && !p.passed && p.called).sort((a, b) => a.ahead / a.closing - b.ahead / b.closing)[0];
    past.push(next ? { ...next, left: next.ahead / next.closing } : null);
    const p = past.length > 15 ? past.shift() : null;
    if (!p) return { ...still, r: -Math.sign(sim.r) * (Math.abs(sim.r) > 0.4 ? 1 : 0), u: -Math.sign(sim.u) * (Math.abs(sim.u) > 0.4 ? 1 : 0) };
    // Where it will be when it is level; and the nearest place clear of there that the tether reaches.
    const r = p.r + p.vr * p.left;
    const u = p.u + p.vu * p.left;
    if (Math.hypot(sim.r - r, sim.u - u) > p.radius + 1.1) return still;
    let to = null;
    for (const reach of [0, 1.4, 2.8, EVA.REACH]) for (let k = 0; k < 12; k++) {
      const [x, y] = [Math.cos((k / 12) * Math.PI * 2) * reach, Math.sin((k / 12) * Math.PI * 2) * reach];
      if (Math.hypot(x - r, y - u) < p.radius + 1.3) continue;
      const far = Math.hypot(x - sim.r, y - sim.u);
      if (!to || far < to.far) to = { x, y, far };
    }
    if (!to) return still;
    const go = (d) => (Math.abs(d) > 0.25 ? Math.sign(d) : 0);
    return { ...still, r: go(to.x - sim.r), u: go(to.y - sim.u) };
  };
}

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
for (const [way, seconds] of [['out', EVA.OUT], ['back', EVA.BACK]]) {
  const idle = SEEDS.map((s) => cross(way, s));
  const hands = SEEDS.map((s) => cross(way, s, careful()));
  const mean = idle.reduce((n, c) => n + c.t, 0) / idle.length;
  check(`${way}: it takes about ${seconds} s`, Math.abs(mean - seconds) < seconds * 0.12, `${mean.toFixed(1)} s`);
  check(`${way}: whoever does nothing still arrives`, idle.every((c) => c.sim.done));
  check(`${way}: and is hit for it`, idle.every((c) => c.hits >= 2), `${Math.min(...idle.map((c) => c.hits))} to ${Math.max(...idle.map((c) => c.hits))} times`);
  check(`${way}: the suit never fails`, idle.every((c) => c.sim.suit > 0));
  const clean = hands.filter((c) => c.hits === 0).length;
  check(`${way}: whoever steers is nearly always untouched`, clean >= 34, `${clean} of 40 clean, at worst ${Math.max(...hands.map((c) => c.hits))} hits`);
  check(`${way}: nobody goes past the tether's reach`, [...idle, ...hands].every((c) => c.reach <= EVA.REACH + 0.01), `${Math.max(...hands.map((c) => c.reach)).toFixed(2)} m`);
  check(`${way}: pieces come from every side`, idle.every((c) => c.sides.size >= 3) && new Set(idle.flatMap((c) => [...c.sides])).size === 4);
  check(`${way}: each is called ${EVA.CALL} s before it arrives`, idle.every((c) => c.late === 0));
  const gaps = idle.flatMap((c) => c.level.slice(1).map((t, i) => t - c.level[i]));
  check(`${way}: never two together`, Math.min(...gaps) > 0.7, `${Math.min(...gaps).toFixed(2)} s apart at least`);
}
const rates = [1 / 240, 1 / 30, 0.05].map((dt) => cross('out', 5, () => still, dt).t);
check('it is as long at any frame rate', Math.max(...rates) - Math.min(...rates) < 1.2, rates.map((t) => t.toFixed(1)).join(', '));
done();
