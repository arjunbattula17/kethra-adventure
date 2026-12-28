// The run going wrong, and the repairs done by hand (DECISIONS D-64; src/ship/story/run.ts, src/ship/check), in the real
// ship. Each of the three checks is finished with real keys, clumsily: a miss costs a moment and nothing else, and what is
// being mended does not run out meanwhile. Something left too long costs hull and no more; with no hull left the stretch
// begins again from its start, with the ship as it was then; and so it does if nobody gets to the lever before the pulse.
// After each of them the run can still be finished. tools/test-story-flow.mjs --part=run plays it going right.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-run-lost.mjs            (CDP=... to use a browser already running: tools/lib/browser.mjs)
import { RUN } from '../src/content/tuning.ts';
import { SLOW, board, checker, openBrowser } from './lib/browser.mjs';
import { player } from './lib/player.mjs';

const { check, finish } = checker();
const browser = await openBrowser();

const look = (page) =>
  page.evaluate(() => {
    const { director } = window.__DEBUG__.flow;
    const run = director.chapterOf('run');
    const S = window.__DEBUG__.engine.getCurrentScene();
    const p = S.player;
    return {
      beat: director.beat, free: director.free, objective: window.__DEBUG__.gameState.data.objective,
      hull: run.hull, time: run.time, pulse: run.pulse, up: run.up.map((e) => ({ kind: e.kind, left: e.left, step: e.step })), falling: run.falling, alarms: run.alarms.length,
      x: p.rig.position.x, z: p.rig.position.z, slowed: p.speedLimit !== Infinity, enabled: p.enabled,
      hud: document.querySelector('.run-hud.visible') !== null, white: Number(document.querySelector('.white-sky')?.style.opacity ?? 0),
      caption: document.querySelector('#cinematic-caption.visible')?.textContent ?? '',
    };
  });
const until = async (page, what, test, seconds = 30) => {
  const end = Date.now() + seconds * 1000 * SLOW;
  for (;;) {
    const s = await look(page);
    if (test(s)) return s;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}: ${JSON.stringify(s).slice(0, 300)}`);
    await page.waitForTimeout(60);
  }
};
const make = (page, body) => page.evaluate((body) => new Function('run', 'director', body)(window.__DEBUG__.flow.director.chapterOf('run'), window.__DEBUG__.flow.director), body);

/** Stands the player at what is broken, looking at it, and presses E: the check comes up. */
async function hands(page) {
  await page.evaluate(() => {
    const { director } = window.__DEBUG__.flow;
    const g = director.orion.goal;
    const at = director.objectiveAt();
    const S = window.__DEBUG__.engine.getCurrentScene();
    const eye = 1.7;
    director.standAt({ x: g.x, z: g.z, eye, yaw: Math.atan2(g.x - at.x, g.z - at.z), pitch: Math.atan2(at.y - eye, Math.hypot(at.x - g.x, at.z - g.z)) });
    S.player.enabled = true;
  });
  await page.waitForFunction(() => document.querySelector('#interact-prompt.visible') !== null, undefined, { timeout: 5000 });
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(350);
}

/** Where the needle of a held check stands, read off the dial as a player reads it: how far round the white has come (Check.ts, `arc`). */
const needle = (page) =>
  page.evaluate(() => {
    const canvas = document.querySelector('.check-hold canvas');
    if (!canvas) return null;
    const k = canvas.width / 210;
    const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let at = 0;
    for (let v = 0; v <= 1; v += 0.01) {
      const a = Math.PI * (0.8 + 1.4 * v);
      const i = (Math.round((105 + Math.sin(a) * 78) * k) * canvas.width + Math.round((105 + Math.cos(a) * 78) * k)) * 4;
      if (px[i] > 220 && px[i + 1] > 220 && px[i + 2] > 200) at = v;
    }
    return at;
  });

/** Finishes the check that is up with real keys, the way somebody does who has not worked it out yet. Returns how long it took, or null. */
async function byHand(page, kind, seconds = 30) {
  const up = () => page.evaluate(() => document.body.classList.contains('checking'));
  const from = Date.now();
  let down = false;
  for (let i = 0; Date.now() - from < seconds * 1000; i++) {
    if (!(await up())) break;
    if (kind === 'keys') await page.keyboard.press(['KeyW', 'KeyA', 'KeyS', 'KeyD'][i % 4]);
    else if (kind === 'press') await page.keyboard.press('KeyE');
    else {
      // Pushes until it is well into the green, and lets go until it is nearly out of it.
      const at = await needle(page);
      if (at !== null && !down && at < 0.62) await page.keyboard.down('KeyE').then(() => (down = true));
      else if (at !== null && down && at > 0.74) await page.keyboard.up('KeyE').then(() => (down = false));
    }
    await page.waitForTimeout(kind === 'hold' ? 20 : 90);
  }
  if (down) await page.keyboard.up('KeyE');
  return (await up()) ? null : (Date.now() - from) / 1000;
}

async function first() {
  const { page, errors } = await board(browser.context, { beat: 'run' });
  let s = await until(page, 'the breach', (v) => v.up.length === 1, 25);
  check('the first thing to go is the hull in the Cargo Hold', s.up[0].kind === 'breach' && /Cargo/.test(s.objective), `"${s.objective}"`);
  await hands(page);
  const took = await byHand(page, 'press');
  s = await until(page, 'the patch to hold', (v) => v.up.length === 0, 5);
  check('press in the green: done by hand, misses and all', took !== null && s.hull > 60 && !s.slowed, `${took?.toFixed(1)} s`);
  check('the breach: no console errors', errors.length === 0, [...new Set(errors)].slice(0, 2).join(' | '));
  await page.close();
}

async function lost() {
  const { page, errors } = await board(browser.context, { beat: 'run2' });
  let s = await until(page, 'the fire', (v) => v.up.length === 1, 20);
  check('the fire in Electrical is up, marked on the map', s.up[0].kind === 'fire' && s.alarms === 1 && s.hud, JSON.stringify(s.up));

  // Hands on it: the feet stay, and its clock stands still.
  await hands(page);
  const held = await look(page);
  await page.waitForTimeout(900);
  const later = await look(page);
  check('hands on it: their feet stay where they are, and it does not run out meanwhile', held.slowed && Math.abs(later.up[0].left - held.up[0].left) < 0.05, `${held.up[0].left.toFixed(1)} s left, then ${later.up[0].left.toFixed(1)}`);
  let took = await byHand(page, 'hold');
  s = await until(page, 'the vents shut', (v) => v.up[0]?.step === 1, 5);
  check('hold, and let go before the red: done by hand', took !== null && !s.slowed && /breakers/i.test(s.objective), `${took?.toFixed(1)} s, then "${s.objective}"`);
  await hands(page);
  took = await byHand(page, 'keys');
  s = await until(page, 'the fire out', (v) => !v.up.some((e) => e.kind === 'fire'), 5);
  check('press the lit key: done by hand, wrong ones and all', took !== null && !s.slowed, `${took?.toFixed(1)} s`);

  // Left too long: it costs hull, says so, and the run goes on.
  s = await until(page, 'the lights to go', (v) => v.up.some((e) => e.kind === 'dark'), 40);
  await make(page, 'run.hull = 100; run.up[0].left = 0.05;');
  s = await until(page, 'it to be too late', (v) => v.hull < 100 - RUN.MISS + 5, 6);
  check(`something left too long costs ${RUN.MISS} of the hull, and no more than that`, s.hull <= 100 - RUN.MISS && s.hull > 100 - RUN.MISS - 6 && !s.falling && s.beat === 'run2', `${s.hull.toFixed(0)} left`);

  // With nothing left to lose.
  await make(page, 'run.hull = 0;');
  await until(page, 'the ship to be lost', (v) => v.falling, 6);
  s = await until(page, 'the stretch again', (v) => !v.falling && v.free && v.enabled, 15);
  check('with no hull left the stretch begins again, from its start', s.beat === 'run2' && s.time < 3 && s.up.length === 0 && s.alarms === 0, JSON.stringify({ beat: s.beat, time: s.time, up: s.up }));
  check('with hull enough to try it', s.hull >= 65, `${s.hull.toFixed(0)}`);
  check('the countdown put back with it', Math.abs(s.pulse - (RUN.PULSE - RUN.STRETCHES[0].seconds - s.time)) < 0.5, `${s.pulse.toFixed(0)} s`);
  check('and the player on their feet in the Commons, with the panel up', s.x < -12 && s.z > 25 && !s.slowed && s.hud && /one piece/.test(s.objective), `${s.x.toFixed(1)}, ${s.z.toFixed(1)}, "${s.objective}"`);

  // And it can be finished from there.
  for (let i = 0; i < 6; i++) {
    s = await until(page, 'something broken, or the next stretch', (v) => v.up.length > 0 || v.beat !== 'run2', 60);
    if (s.beat !== 'run2') break;
    const before = `${s.up.length} ${s.up[0].kind} ${s.up[0].step}`;
    await hands(page);
    await page.evaluate(() => window.__kethra.solve('check'));
    await until(page, 'it to be mended', (v) => `${v.up.length} ${v.up[0]?.kind} ${v.up[0]?.step}` !== before, 8);
  }
  if (s.beat === 'run2') s = await until(page, 'the last stretch', (v) => v.beat === 'run3', 70);
  check('played again and mended, it goes on to the last stretch', s.beat === 'run3', s.beat);
  check('a repair missed: no console errors', errors.length === 0, [...new Set(errors)].slice(0, 2).join(' | '));
  await page.close();
}

async function late() {
  const { page, errors } = await board(browser.context, { beat: 'run3' });
  const play = player(page, { width: 960, height: 540 });
  await until(page, 'the leak', (v) => v.up.length === 1, 20);
  await hands(page);
  await page.evaluate(() => window.__kethra.solve('check'));
  let s = await until(page, 'Mbeki to call the lever', (v) => v.beat === 'lever', 40);
  check('with the drive sealed Mbeki calls the lever', /lever/i.test(s.objective), `"${s.objective}"`);
  await make(page, 'run.pulse = 3;');
  s = await until(page, 'the sky to go white', (v) => v.white > 0.1, 10);
  await until(page, 'the pulse', (v) => v.falling, 10);
  s = await until(page, 'the last stretch again', (v) => !v.falling && v.free && v.enabled, 15);
  check('the lever not reached before the pulse: the last stretch begins again', s.beat === 'run3' && s.time < 3 && s.up.length === 0, JSON.stringify({ beat: s.beat, time: s.time }));
  check('and the white is gone', s.white === 0, String(s.white));

  await until(page, 'the leak', (v) => v.up.length === 1, 20);
  await hands(page);
  await page.evaluate(() => window.__kethra.solve('check'));
  await until(page, 'the lever', (v) => v.beat === 'lever', 40);
  // On the Bridge with a moment to go: whoever has made it there has made it.
  await make(page, 'run.pulse = 6; director.standAt({ x: -15.2, z: -4, eye: 1.7, yaw: 0, pitch: 0 });');
  await page.waitForTimeout(7500);
  s = await look(page);
  check('once they are on the Bridge the pulse waits for them', s.beat === 'lever' && !s.falling && s.pulse > 0.8, `${s.pulse.toFixed(1)} s`);
  await play.toObjective();
  await play.use(/drive|lever/i);
  await page.waitForFunction(() => window.__DEBUG__.engine.getCurrentScene()?.kind === 'OutsideScene' && window.__DEBUG__.engine.getCurrentScene().showing === 'jump', undefined, { timeout: 60000, polling: 100 });
  check('and it takes them out', true);
  check('the lever missed: no console errors', errors.length === 0, [...new Set(errors)].slice(0, 2).join(' | '));
  await page.close();
}

const only = process.argv[2];
const parts = { first, lost, late };
await Promise.all(Object.entries(parts).filter(([name]) => !only || only === name).map(([name, run]) => run().catch((e) => check(`${name}: ran to its end`, false, String(e.message).split('\n')[0]))));
await browser.close();
process.exit(finish());
