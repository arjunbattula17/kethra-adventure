// The opening, on a clock of the test's own (tools/lib/clock.mjs): the line it is cut to on black, the ship seen from
// close by and then from farther and farther off, what is ahead of her coming into the picture and growing while
// nothing pulls at her or bends her, the caption, and the cut to the Commons with the player on their feet.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-opening.mjs
import { chromium } from 'playwright';
import { takeClock } from './lib/clock.mjs';
import { checks } from './lib/ts-hooks.mjs';

const { OPENING } = await import('../src/content/tuning.ts');
const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const { check, done } = checks();
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.addInitScript(takeClock, { until: null, only: null });
// The line on black, from the first moment it is there to the last: how solid it is, and when it goes.
await page.addInitScript(() => {
  const seen = (window.__line = []);
  const look = () => {
    const card = document.querySelector('.story-card.cut-to');
    if (card) seen.push({ at: performance.now(), text: card.textContent, line: Number(getComputedStyle(card.firstChild).opacity), black: Number(getComputedStyle(card).opacity) });
    setTimeout(look, 30);
  };
  look();
});
await page.goto(`${BASE}?newGame=1&tier=low&seed=7&coach=off`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__DEBUG__?.flow.state === 'opening', null, { timeout: 120000 });

const line = await page.evaluate(() => window.__line);
check('first, on black: "DAY 23 · 01:40 · FIFTY MINUTES EARLIER"', line[0]?.text === 'DAY 23 · 01:40 · FIFTY MINUTES EARLIER', line[0]?.text);
check('cut to, not faded in', line[0]?.line === 1 && line[0]?.black === 1);
const held = line.filter((l) => l.line > 0.99);
check('it is up long enough to read', (held.at(-1).at - held[0].at) / 1000 >= OPENING.WHEN - 0.1, `${((held.at(-1).at - held[0].at) / 1000).toFixed(1)} s`);

// The shot, from here, in even frames of its own time.
const shot = await page.evaluate(async (until) => {
  const scene = window.__DEBUG__.engine.getCurrentScene();
  window.__clock.hold();
  const out = [];
  const V = scene.camera.position.constructor;
  const corners = [-5.8, 5.9].flatMap((x) => [-0.9, 1.6].flatMap((y) => [-3, 3].map((z) => new V(x, y, z))));
  while (scene.clock < until) {
    await window.__clock.step(6, 1000 / 60, false);
    const { camera, ship, lens } = scene;
    const u = lens.uniforms;
    // From the lens's own numbers: where the hole is seen, how big, and how far it moves the hull's nearest corner.
    const tan = u.uTan.value;
    const D = u.uBH.value.length();
    const far = (b) => (2 / b + 2.945 / (b * b)) / (1 + (b * b) / (u.uReach.value * u.uReach.value));
    let bend = 0;
    for (const c of corners) {
      const seen = ship.body.localToWorld(c.clone()).applyMatrix4(camera.matrixWorldInverse).normalize();
      if (seen.z > -0.1) continue;
      const b = (D * Math.sin(seen.angleTo(u.uBH.value.clone().normalize()))) / u.uRs.value;
      bend = Math.max(bend, (far(b) / (2 * Math.atan(tan.y))) * 1080);
    }
    const glass = ship.body.localToWorld(new V(4.05, 0.12, 1.36));
    out.push({ t: scene.clock, showing: scene.showing, off: camera.position.distanceTo(glass), at: ship.group.position.toArray(), turned: ship.group.quaternion.toArray(), hole: [u.uBhUv.value.x, u.uBhUv.value.y, u.uBH.value.z], size: ((2.598 * u.uRs.value) / D / tan.y) * 0.5, bend, foot: document.querySelector('.story-card.at-foot')?.textContent ?? '', caption: getComputedStyle(document.querySelector('.hold-skip') ?? document.body).display !== 'none' && !!document.querySelector('.hold-skip') });
  }
  return out;
}, OPENING.PULL_BACK + 1);
check('then the ship, under way', shot.every((f) => f.showing === 'cruise'));
check('it begins close by her side, at the lit window', shot[0].off < 2.6, `${shot[0].off.toFixed(1)} units from the glass; the hull is 9 long`);
const back = shot.at(-1);
check('and goes slowly back until she is small', back.off > 20 && shot.every((f, i) => i === 0 || f.off >= shot[i - 1].off - 0.02), `${back.off.toFixed(1)} units, ${OPENING.PULL_BACK} s later`);
// To the eye: how much smaller she gets, a second.
const paces = shot.slice(1).map((f, i) => Math.log(f.off / shot[i].off) / (f.t - shot[i].t));
const jolt = Math.max(...paces.slice(1).map((p, i) => Math.abs(p - paces[i])));
check('evenly to the eye, and without a jolt', jolt < 0.03 && Math.max(...paces) < 0.4, `never more than ${(Math.max(...paces) * 100).toFixed(0)}% smaller in a second, and that changes by at most ${(jolt * 100).toFixed(1)}% in a tenth of one`);
const inSight = (f) => f.hole[2] < 0 && f.hole[0] > 0 && f.hole[0] < 1 && f.hole[1] > 0 && f.hole[1] < 1;
const first = shot.find(inSight);
check('the hole is not in the picture at first, and is by the middle of it', !inSight(shot[0]) && first && first.t > 1.5 && first.t < 8 && inSight(back), `first seen ${first?.t.toFixed(1)} s in`);
check('it is small, and a little bigger every time', shot.every((f, i) => i === 0 || f.size > shot[i - 1].size) && back.size < 0.06, `${(first.size * 100).toFixed(1)}% of the picture's height across its radius, then ${(back.size * 100).toFixed(1)}%`);
check('nothing pulls at her: she keeps her place and her heading', shot.every((f) => f.at.every((v) => v === 0) && f.turned.every((v, i) => v === shot[0].turned[i])));
check('and nothing bends her', Math.max(...shot.filter(inSight).map((f) => f.bend)) < 2, `at most ${Math.max(...shot.filter(inSight).map((f) => f.bend)).toFixed(1)} px of 1080 anywhere on the hull`);
check('it can be skipped, by holding Space', shot.every((f) => f.caption));

// On the real clock again: the caption, and the cut.
await page.evaluate(() => window.__clock.release());
const caption = await page.waitForFunction(() => {
  const foot = document.querySelector('.story-card.at-foot')?.textContent;
  return foot === 'ARK SURVEY SHIP WREN · SEARCHING FOR THE LOST FREIGHTER MERIDIAN' ? foot : null;
}, null, { timeout: 60000 }).then((h) => h.jsonValue(), () => null);
check('over the wide shot: "ARK SURVEY SHIP WREN · SEARCHING FOR THE LOST FREIGHTER MERIDIAN"', caption !== null);
await page.evaluate(() => {
  window.__wiped = false;
  const animate = Element.prototype.animate;
  Element.prototype.animate = function (...a) {
    if (this.classList.contains('scan-cover') || this.classList.contains('scan-line')) window.__wiped = true;
    return animate.apply(this, a);
  };
});
const aboard = await page.waitForFunction(() => window.__DEBUG__.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning(), null, { timeout: 200000 }).then(() => true, () => false);
const there = await page.evaluate(() => {
  const d = window.__DEBUG__;
  const { camera } = d.engine.getCurrentScene();
  return { beat: d.flow.director?.beat, wiped: window.__wiped, bars: !!document.querySelector('.letterbox-bar.visible'), covered: document.querySelector('.scan-wipe').classList.contains('covered'), eye: camera.position.y, place: d.engine.getCurrentScene().sight?.here };
});
check('a cut, not a wipe, to the Commons', aboard && there.beat === 'coffee' && there.place === 'commons' && !there.wiped && !there.covered && !there.bars, JSON.stringify(there));
check('on their feet', there.eye > 1.5 && there.eye < 1.9, `the eye is ${there.eye.toFixed(2)} m up`);
check('no console error', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
done();
