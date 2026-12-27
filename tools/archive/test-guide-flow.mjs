// The guide trail in the real ship (DECISIONS D-61): the built rooms and their colliders, the real story, HUD
// and settings, with real key presses. Where tools/test-guide-trail.mjs proves its logic over the layout
// alone, this plays it:
//
//   1. a new objective, in the blackout: the trail starts ahead of the player; looking the other way, the
//      chevron at the screen's edge points back to it;
//   2. somebody who knows nothing but "walk at the next arrow" is led by it from the Watch Room to the pilot's
//      seat, through the whole story: round everything in the way, from each objective to the next, with the
//      ring at each and nothing left behind as each is done, nor on coming back from the flight to Kethra;
//   3. wandering off, standing between the mess tables, and the railings either side of the flight seat;
//   4. the Guide Trail setting: on to begin with, off, remembered, and on again;
//   5. no way along the deck (up on an engine's catwalk): the old marks come back;
//   6. reduced motion.
//
// The player is steered by the arrows as they are drawn, never by the way behind them. The puzzles and the flight
// are finished through their debug solvers (window.__kethra.solve), as tools/test-wake-flow.mjs does.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-guide-flow.mjs [--only=1,4]
import { t } from '../src/content/strings.ts';
import { GUIDE, PLAYER } from '../src/content/tuning.ts';
import { SEATS } from '../src/ship/interior/shipLayout.ts';
import { board, checker, openBrowser, settled, standAt } from './lib/browser.mjs';

const ONLY = (process.argv.find((a) => a.startsWith('--only='))?.slice(7) ?? '1,2,3,4,5,6').split(',').map(Number);
const SETTINGS = 'kethra_settings_v2';
const { check, finish } = checker();
const browser = await openBrowser();
const errors = [];

/** Aboard at a beat, with what the checks need put into the page: a look at the trail as drawn, and a pair of legs. */
async function aboard(beat, { settings } = {}) {
  const context = settings
    ? { newPage: async () => { const page = await browser.context.newPage(); await page.addInitScript(([key, value]) => { if (!sessionStorage.getItem('__seeded')) { sessionStorage.setItem('__seeded', '1'); localStorage.setItem(key, value); } }, [SETTINGS, JSON.stringify(settings)]); return page; } }
    : browser.context;
  const got = await board(context, { beat, tier: 'low', width: 640, height: 360 });
  await settled(got.page);
  await got.page.evaluate(instrument, { radius: PLAYER.PLAYER_RADIUS, half: GUIDE.HALF, reach: GUIDE.LENGTH });
  errors.push(got.errors);
  return got.page;
}

function instrument({ radius, half, reach }) {
  const D = window.__DEBUG__;
  const scene = D.engine.getCurrentScene();
  const { player } = scene;
  const G = (window.__guide = { steer: false, frames: 0, m: null });
  const director = () => D.flow.director;
  const boxes = () => player.colliders.map((c) => c.box).filter((b) => b.min.x <= b.max.x && b.max.y > 0.25 && b.min.y < 1.8);
  const gap = (x, z) => Math.min(...boxes().map((b) => Math.hypot(Math.max(b.min.x - x, 0, x - b.max.x), Math.max(b.min.z - z, 0, z - b.max.z))));
  /** What is drawn of it, read from the mesh's own attributes: x, z, dx, dz, strength, and whether it is the ring. */
  const drawn = () => {
    const { mesh } = director().trail;
    if (!mesh.visible) return [];
    const { place, look } = mesh.geometry.attributes;
    return Array.from({ length: mesh.geometry.instanceCount }, (_, i) => ({ x: place.getX(i), z: place.getY(i), dx: place.getZ(i), dz: place.getW(i), show: look.getX(i), ring: look.getZ(i) > 0.5 }));
  };
  G.state = () => {
    const p = player.rig.position;
    const all = drawn();
    const arrows = all.filter((a) => !a.ring && a.show > 0.05);
    const away = (a) => Math.hypot(a.x - p.x, a.z - p.z);
    const target = director().objective();
    return {
      beat: director().beat,
      x: p.x, y: p.y, z: p.z, yaw: player.yaw,
      arrows: arrows.length,
      strong: arrows.filter((a) => a.show > 0.5).length,
      nearest: arrows.length ? Math.min(...arrows.map(away)) : null,
      farthest: arrows.length ? Math.max(...arrows.map(away)) : null,
      /** The nearest anything solid comes to the middle of an arrow that shows. */
      room: arrows.length ? Math.min(...arrows.map((a) => gap(a.x, a.z))) : null,
      ring: all.find((a) => a.ring && a.show > 0.05) ?? null,
      chevron: !!document.querySelector('.edge-chevron.on'),
      floating: director().arrow.object.visible,
      looked: director().trail.route.looked,
      leads: director().trail.leads,
      objective: D.gameState.data.objective,
      target: target && [target.x, target.z],
    };
  };
  /** Faces the way the nearest arrow ahead goes, or where it lies, as somebody following it would. */
  G.toTrail = () => {
    const p = player.rig.position;
    const a = drawn().filter((q) => !q.ring && q.show > 0.3).sort((q, r) => Math.hypot(q.x - p.x, q.z - p.z) - Math.hypot(r.x - p.x, r.z - p.z))[0];
    if (a) player.yaw = Math.atan2(-(a.x - p.x), -(a.z - p.z));
    return !!a;
  };
  // The legs: every frame, before the game moves the player, they turn toward the nearest arrow that shows, or the
  // ring, at the rate somebody turns a mouse. They read only what the mesh draws, and know nothing of what stands in
  // between. The test holds W down.
  const wrap = (v) => Math.atan2(Math.sin(v), Math.cos(v));
  scene.animated.unshift((_elapsed, dt) => {
    if (dt <= 0) return;
    G.frames++;
    const p = player.rig.position;
    if (G.m) {
      const all = drawn();
      const arrows = all.filter((a) => !a.ring && a.show > 0.3);
      G.m.room = Math.min(G.m.room, ...arrows.map((a) => gap(a.x, a.z)));
      G.m.bare = all.some((a) => a.show > 0.3) ? 0 : G.m.bare + dt;
      G.m.longest = Math.max(G.m.longest, G.m.bare);
      G.m.walked += Math.hypot(p.x - G.m.x, p.z - G.m.z);
      G.m.stuck = Math.hypot(p.x - G.m.x, p.z - G.m.z) < 0.2 * dt ? G.m.stuck + dt : 0;
      G.m.still = Math.max(G.m.still, G.m.stuck);
      G.m.x = p.x;
      G.m.z = p.z;
    }
    if (!G.steer) return;
    const away = (a) => Math.hypot(a.x - p.x, a.z - p.z);
    const [next] = drawn().filter((a) => a.show > 0.25 && (a.ring || away(a) > 0.25)).sort((a, b) => away(a) - away(b));
    if (!next) return;
    const want = Math.atan2(-(next.x - p.x), -(next.z - p.z));
    const by = wrap(want - player.yaw);
    player.yaw += Math.max(-6 * dt, Math.min(6 * dt, by));
  });
  G.measure = () => (G.m = { room: Infinity, bare: 0, longest: 0, walked: 0, stuck: 0, still: 0, x: player.rig.position.x, z: player.rig.position.z });
  G.lookAt = (x, z) => {
    const p = player.rig.position;
    player.yaw = Math.atan2(-(x - p.x), -(z - p.z));
  };
  /** Looks at what is to be used, as one comes to it from the ring: its mark hangs a little before it, so a metre beyond that. */
  G.lookAtThing = () => {
    const { x, z } = director().objective();
    const { ring } = director().trail.route;
    const d = Math.hypot(x - ring.x, z - ring.z);
    G.lookAt(x + (x - ring.x) / d, z + (z - ring.z) / d);
  };
  G.reach = reach;
  G.radius = radius;
  G.half = half;
}

const state = (page) => page.evaluate(() => window.__guide.state());
/** Lets the game run this many of its own seconds. */
const run = async (page, seconds) => {
  const until = (await page.evaluate(() => window.__DEBUG__.motion.gameTime)) + seconds;
  await page.waitForFunction((at) => window.__DEBUG__.motion.gameTime >= at, until, { timeout: 60000, polling: 50 });
};
const wait = (page, body, arg, ms = 90000) => page.waitForFunction(new Function('a', `return ${body}`), arg, { timeout: ms, polling: 60 }).then(() => true, () => false);

/** Holds W and is turned by the arrows alone until the ring is at their feet. */
async function follow(page) {
  await page.evaluate(() => {
    window.__guide.measure();
    window.__guide.steer = true;
  });
  await page.keyboard.down('KeyW');
  const there = await wait(page, '(() => { const s = window.__guide.state(); return s.ring && Math.hypot(s.ring.x - s.x, s.ring.z - s.z) < 0.9; })()', undefined, 150000);
  await page.keyboard.up('KeyW');
  return page.evaluate((there) => {
    window.__guide.steer = false;
    return { there, ...window.__guide.m, at: window.__guide.state() };
  }, there);
}
/** Looks at the objective and presses E. */
async function use(page) {
  await page.evaluate(() => window.__guide.lookAtThing());
  await run(page, 0.4);
  await page.keyboard.press('KeyE');
}

if (ONLY.includes(1)) {
  console.log('\n1. a new objective, in the blackout');
  const page = await aboard('console');
  await run(page, 1);
  let s = await state(page);
  check('woken facing the bow, the trail is there, behind them', s.leads && s.arrows >= 4 && s.farthest <= GUIDE.LENGTH + 0.2, `${s.arrows} arrows from ${s.nearest?.toFixed(1)} to ${s.farthest?.toFixed(1)} m`);
  check('  it starts just ahead of their feet', s.nearest > GUIDE.START && s.nearest < 3, `${s.nearest?.toFixed(2)} m`);
  check('  none of it lies in a wall or a piece of furniture', s.room > GUIDE.HALF, `${s.room?.toFixed(2)} m to the nearest solid thing`);
  check('  looking away from it, the chevron at the screen’s edge points to it', s.chevron && !s.floating);
  await page.evaluate(() => window.__guide.toTrail());
  await run(page, 0.6);
  s = await state(page);
  check('  turned to it, the chevron is gone and there is no other mark', !s.chevron && !s.floating && s.strong >= 3, `${s.strong} strong arrows`);
  // Where only a short piece of the trail shows, the arrows glide in and out of it: the chevron must not come and go with them.
  await standAt(page, -3.2, 8.7, 0);
  await page.evaluate(() => window.__guide.toTrail());
  await run(page, 1);
  const changes = await page.evaluate(async () => {
    const D = window.__DEBUG__;
    const until = D.motion.gameTime + 5;
    let n = 0;
    let was = null;
    while (D.motion.gameTime < until) {
      const on = !!document.querySelector('.edge-chevron.on');
      if (was !== null && on !== was) n++;
      was = on;
      await new Promise((r) => requestAnimationFrame(r));
    }
    return n;
  });
  check('  standing still in the doorway, the chevron does not come and go as arrows glide by', changes === 0, `${changes} changes in 5 s`);
  await page.close();
}

if (ONLY.includes(2)) {
  console.log('\n2. following the arrows and nothing else, from the Watch Room to the helm');
  const page = await aboard('console');
  await run(page, 0.6);
  await page.evaluate(() => window.__guide.toTrail());
  const legs = [
    // What is walked to, the beat it is walked in, what E does there, and the beat that follows.
    ['the power board in Electrical', 'console', 'wiring', 'doorA'],
    ['the Flight Bay’s door', 'doorA', null, 'bypassA'],
    ['the box beside it', 'bypassA', 'bypass', 'flightSeat'],
    ['the flight seat', 'flightSeat', 'approach', 'doorB'],
    ['the Bridge’s door', 'doorB', null, 'bypassB'],
    ['the box beside that', 'bypassB', 'bypass', 'pilot'],
    ['the pilot’s seat', 'pilot', null, null],
  ];
  for (const [what, beat, puzzle, next] of legs) {
    const before = await state(page);
    if (before.beat !== beat) {
      check(`${what}: the story is at “${beat}”`, false, before.beat);
      break;
    }
    const w = await follow(page);
    const s = w.at;
    check(`led to ${what}, and never into a corner`, w.there && w.still < 2 && s.ring !== null && s.arrows === 0 && s.floating, `${w.walked.toFixed(0)} m walked, still for ${w.still.toFixed(1)} s at most`);
    check('  no arrow on the way lay in anything solid', w.room > PLAYER.PLAYER_RADIUS - 0.05 || w.room === Infinity, `${w.room === Infinity ? 'none shown: it was at hand' : `${w.room.toFixed(2)} m at the closest`}`);
    check('  the trail was never out for a second', w.longest < 1, `${w.longest.toFixed(2)} s`);
    if (!w.there) break;
    // Up to the thing itself, the ring now under their feet and out of the picture: nothing may send them back to it.
    await page.evaluate(() => window.__guide.lookAtThing());
    await page.keyboard.down('KeyW');
    await run(page, 0.5);
    await page.keyboard.up('KeyW');
    await page.evaluate(() => window.__guide.lookAtThing());
    await run(page, 0.8);
    const close = await state(page);
    check('  stood at it, no mark points anywhere else', !close.chevron && close.arrows === 0 && close.floating, `chevron ${close.chevron}, ${Math.hypot(close.x - close.target[0], close.z - close.target[1]).toFixed(1)} m from it`);
    await page.evaluate(() => (window.__DEBUG__.engine.getCurrentScene().player.yaw += Math.PI));
    await run(page, 0.8);
    check('  turned from it, the chevron at the screen’s edge points back to it', (await state(page)).chevron);
    await use(page);
    if (!next) {
      const seated = await wait(page, 'window.__DEBUG__.flow.director === null || window.__DEBUG__.flow.director.cinematic', undefined, 20000);
      await run(page, 0.5);
      const gone = await page.evaluate(() => { const d = window.__DEBUG__.flow.director; return !d || (!d.trail.mesh.visible && !d.arrow.object.visible); });
      check('  taken: the ring, the arrow and the trail are gone', seated && gone);
      break;
    }
    if (puzzle) {
      // The flight is a scene of its own, and the ship waits aside for it to end.
      const flying = puzzle === 'approach';
      if (flying) {
        check('  E sits down, and the ship is flown from outside', await wait(page, "window.__DEBUG__.flow.state === 'flight' && !window.__DEBUG__.flow.isTransitioning()", undefined, 120000));
        await run(page, 1);
      }
      const opened = flying || (await wait(page, "document.querySelector('.panel-overlay.visible') !== null", undefined, 20000));
      const solved = opened && (await wait(page, `window.__kethra.solve('${puzzle}')`, undefined, 40000));
      check(flying ? '  Kethra is reached' : '  E opens it, and it is done', solved);
      // Every light coming back, or getting up out of the seat: no mark is left on the deck through it. The seat
      // takes a second, and then the next objective has its own: that is looked at the moment the ship is back.
      if (puzzle !== 'bypass') {
        const back = flying ? "window.__DEBUG__.flow.state === 'ship' && window.__DEBUG__.engine.getCurrentScene().kind === 'ShipInteriorScene' && " : '';
        const then = `${back}window.__DEBUG__.flow.director.cinematic && window.__guide.state()`;
        const seen = await page.waitForFunction(new Function(`return ${then}`), undefined, { timeout: flying ? 120000 : 20000, polling: 30 });
        if (!flying) await run(page, 0.6);
        const during = flying ? await seen.jsonValue() : await state(page);
        check('  done: the ring, the arrow and the trail are gone', during.ring === null && during.arrows === 0 && !during.floating && !during.chevron, JSON.stringify({ ring: during.ring, arrows: during.arrows }));
      }
    }
    const on = await wait(page, `(() => { const d = window.__DEBUG__.flow.director; return d.beat === '${next}' && d.free; })()`, undefined, 90000);
    await run(page, 0.8);
    const after = await state(page);
    const moved = !after.target || !before.target || Math.hypot(after.target[0] - before.target[0], after.target[1] - before.target[1]) > 0.5;
    // A locked door tried, the box beside it is off to one side, its ring under the picture and its mark over it.
    if (next.startsWith('bypass')) check('  the box is beside the door, and the chevron points to it', after.chevron, `beat ${after.beat}`);
    check(`  the next objective (“${after.objective}”) has a mark of its own at once`, on && moved && after.leads && (after.arrows > 0 || after.ring !== null), after.ring ? `the ring, ${Math.hypot(after.ring.x - after.x, after.ring.z - after.z).toFixed(1)} m off` : `${after.arrows} arrows`);
  }
  await page.close();
}

if (ONLY.includes(3)) {
  console.log('\n3. wandering off');
  const page = await aboard('doorA');
  await standAt(page, -14, 18, 60);
  await run(page, 1);
  let s = await state(page);
  const looked = s.looked;
  // Off across the Commons with the keys, away from the Flight Bay's door.
  await page.evaluate(() => window.__guide.lookAt(-6, 33));
  const began = await page.evaluate(() => window.__DEBUG__.motion.gameTime);
  await page.keyboard.down('KeyW');
  await run(page, 2.2);
  await page.keyboard.up('KeyW');
  const took = (await page.evaluate(() => window.__DEBUG__.motion.gameTime)) - began;
  s = await state(page);
  const times = s.looked - looked;
  check('walking off it, the way is looked for again, and at most twice a second', times >= 1 && times <= took / GUIDE.REPLAN + 1, `${times} times in ${took.toFixed(1)} s`);
  await run(page, 1);
  s = await state(page);
  check('  the trail starts at their feet again', s.leads && s.nearest < 3 && s.strong >= 3 && s.room > GUIDE.HALF, `${s.nearest?.toFixed(1)} m, at (${s.x.toFixed(1)}, ${s.z.toFixed(1)})`);
  const still = s.looked;
  await run(page, 2);
  s = await state(page);
  check('  standing there, it is not looked for any more', s.looked === still, `${s.looked - still}`);
  // Between the mess tables: tighter than ORION could pass, and not than the player can.
  await standAt(page, -5.5, 19.25, 90);
  await run(page, 1.4);
  s = await state(page);
  check('between the mess tables there is a way out, and no arrow lies under a table', s.leads && s.arrows >= 2 && s.room > 0.2, `${s.arrows} arrows, ${s.room?.toFixed(2)} m to the nearest solid thing`);
  await page.close();
  // The railings either side of the flight seat are drawn and not solid: the trail goes round their ends all the same.
  const bay = await aboard('doorB');
  await run(bay, 1);
  const crossed = await bay.evaluate(({ x, z }) => {
    const { way } = window.__DEBUG__.flow.director.trail.route;
    const p = way.points;
    const over = [];
    for (let k = 1; k < way.count; k++) {
      const [ax, az, bx, bz] = p.slice(2 * k - 2, 2 * k + 2);
      for (const rail of [z - 1.25, z + 1.25]) if ((az - rail) * (bz - rail) < 0) over.push(ax + ((bx - ax) * (rail - az)) / (bz - az) - (x + 2.48));
    }
    return over;
  }, SEATS.turret);
  check('up from the flight seat, the trail goes round the railing beside it', crossed.length >= 1 && crossed.every((past) => past > 0.35), `${crossed.map((v) => v.toFixed(2)).join(', ')} m past its end`);
  await bay.close();
  // And from the bay's side door, where Continue begins, one of them stands across the straight line to the seat in plain view.
  const door = await aboard('flightSeat');
  await run(door, 1);
  s = await state(door);
  check('just inside the Flight Bay, the seat has its mark and its ring, railing or no, and the arrows lead round to them', s.floating && s.ring !== null && s.arrows >= 1 && !s.chevron, `${s.arrows} arrows, chevron ${s.chevron}`);
  await door.close();
}

if (ONLY.includes(4)) {
  console.log('\n4. the setting');
  const page = await aboard('doorA');
  await page.evaluate(() => window.__guide.toTrail());
  await run(page, 0.8);
  let s = await state(page);
  check('on to begin with', s.leads && s.arrows > 0);
  const id = `#set-${t('settings.guideTrail').replace(/\W+/g, '-').toLowerCase()}`;
  const flip = async () => {
    await page.keyboard.press('KeyO');
    await page.waitForSelector('#settings-panel', { timeout: 8000 });
    const was = await page.getAttribute(id, 'aria-checked');
    await page.click(id);
    const now = await page.getAttribute(id, 'aria-checked');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.panel-overlay.visible', { state: 'detached', timeout: 8000 }).catch(() => {});
    await run(page, 0.8);
    return { was, now, saved: await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').guideTrail, SETTINGS) };
  };
  const off = await flip();
  s = await state(page);
  check('Settings has a “Guide Trail” switch; off, the trail goes', off.was === 'true' && off.now === 'false' && !s.leads && s.arrows === 0 && s.ring === null, JSON.stringify(off));
  check('  and the marks there were before it are back', s.chevron !== s.floating, `chevron ${s.chevron}, floating arrow ${s.floating}`);
  const looked = s.looked;
  await run(page, 1.5);
  s = await state(page);
  check('  no way is looked for while it is off', s.looked === looked);
  check('  the choice is saved', off.saved === false);
  await page.reload({ waitUntil: 'domcontentloaded' });
  const kept = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').guideTrail, SETTINGS);
  check('  and still there after a reload', kept === false);
  await page.close();
  const again = await aboard('doorA', { settings: { guideTrail: false } });
  await run(again, 1);
  s = await state(again);
  check('a game started with it off has none', !s.leads && s.arrows === 0 && s.looked === 0);
  await again.keyboard.press('KeyO');
  await again.waitForSelector('#settings-panel', { timeout: 8000 });
  await again.click(id);
  await again.keyboard.press('Escape');
  await run(again, 1.2);
  s = await state(again);
  check('  and switched on in play it appears', s.leads && s.arrows > 0, `${s.arrows} arrows`);
  await again.close();
}

if (ONLY.includes(5)) {
  console.log('\n5. no way along the deck');
  const page = await aboard('doorA');
  await standAt(page, -34.3, 60, 0, 0, 4.72);
  await run(page, 1);
  let s = await state(page);
  check('up on the port engine’s catwalk there is no trail, and the chevron points the way as before', s.y > 4 && !s.leads && s.arrows === 0 && s.chevron, `feet at ${s.y.toFixed(2)} m`);
  await standAt(page, -25, 60, 0);
  await run(page, 1.2);
  s = await state(page);
  check('  down on the deck there is', s.leads && s.arrows > 0, `${s.arrows} arrows`);
  await page.close();
}

if (ONLY.includes(6)) {
  console.log('\n6. reduced motion');
  const page = await aboard('doorA', { settings: { reducedMotion: true } });
  await page.evaluate(() => window.__guide.toTrail());
  await run(page, 1);
  const places = () => page.evaluate(() => window.__DEBUG__.flow.director.trail.route.arrows.filter((a) => a.show > 0.3).map((a) => [a.x, a.z, a.lit]));
  const one = await places();
  await run(page, 0.7);
  const two = await places();
  const still = one.length > 2 && one.length === two.length && one.every(([x, z], i) => Math.hypot(x - two[i][0], z - two[i][1]) < 0.02);
  check('the arrows stand still, and light still runs along them', still && one.some(([, , lit], i) => Math.abs(lit - two[i][2]) > 0.03), `${one.length} arrows`);
  await page.close();
}

const noise = [...new Set(errors.flat())];
check('no console error through any of it', noise.length === 0, noise.slice(0, 4).join(' | '));
await browser.close();
process.exit(finish());
