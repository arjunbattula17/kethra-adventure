// What goes on in the game interrupted: a menu opened over a cutscene, a key let go of at the wrong
// moment, a setting changed half-way through a move, another window in front, a file that did not arrive.
// Each line is a fault somebody could meet, played as they would meet it (DECISIONS D-63).
//
//   npx vite preview --port 4180 --strictPort
//   node tools/test-interruptions.mjs [--only=skip,coach,...] [--tier=low] [--lanes=2]        (BASE_URL for another server)
//
// Nothing is drawn (every draw call is left out), so it says the same on any machine and takes about two minutes.
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? d;
const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const only = opt('only', '').split(',').filter(Boolean);
const tier = opt('tier', 'low');
let failed = 0;
const check = (what, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}${detail === '' ? '' : `  (${detail})`}`);
};

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined, args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] });
async function open(query, { ready = null, keepDrawing = false, scale = 1, before = null, noTier = false, reducedMotion = 'no-preference' } = {}) {
  const context = await browser.newContext({ viewport: { width: 640, height: 360 }, deviceScaleFactor: scale, reducedMotion });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  if (!keepDrawing) {
    await page.addInitScript(() => {
      const p = WebGL2RenderingContext.prototype;
      for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'generateMipmap', 'blitFramebuffer']) p[n] = () => {};
    });
  }
  if (before) await before(page);
  await page.goto(`${BASE}?${query}${noTier ? '' : `&tier=${tier}`}&seed=7`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(ready ?? (() => window.__DEBUG__?.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning() && window.__DEBUG__.flow.director?.free === true), undefined, { timeout: 90000, polling: 50 });
  page.done = () => context.close();
  return page;
}
const wait = (page, f, arg, timeout = 15000) => page.waitForFunction(f, arg, { timeout, polling: 30 }).then(() => true, () => false);

const frames = (page, n = 2) => page.evaluate((n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);

const TESTS = {
  /** Settings open over a cutscene that can be skipped. */
  async skip() {
    const page = await open('newGame=1&coach=off', { ready: () => window.__DEBUG__?.flow.state === 'intro' && !window.__DEBUG__.flow.isTransitioning() });
    await page.keyboard.press('KeyO');
    await wait(page, () => !!document.querySelector('.panel-overlay.visible [role=switch]'));
    const before = await page.evaluate(() => { const b = document.querySelector('.panel-overlay.visible [role=switch]'); b.focus(); window.__switch = b; return b.getAttribute('aria-checked'); });
    await page.keyboard.press('Enter');
    check('Settings over the opening: Enter presses the switch that has the focus', (await page.evaluate(() => window.__switch.getAttribute('aria-checked'))) !== before);
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.down('Space');
    await page.waitForTimeout(2600);
    await page.keyboard.up('Space');
    check('and Space held there does not skip the opening behind it', await page.evaluate(() => window.__DEBUG__.flow.state === 'intro' && !window.__DEBUG__.flow.isTransitioning() && !!document.querySelector('.hold-skip')));
    await page.done();
  },

  /** A key held as a puzzle opens, and let go of while its first coach mark is up. */
  async coach() {
    const page = await open('beat=bypassA');
    await page.evaluate(() => { const d = window.__DEBUG__.flow.director; d.standAt({ x: -15.2, z: 24, eye: 1.7, yaw: 0, pitch: 0 }); });
    await page.keyboard.down('KeyW');
    await page.evaluate(() => window.__DEBUG__.flow.director.bypass.A.open());
    const mark = await wait(page, () => !!document.querySelector('.coach-layer.shown'));
    await page.keyboard.up('KeyW');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await page.keyboard.press('Escape');
    await wait(page, () => !document.querySelector('.panel-overlay.visible'));
    await page.waitForTimeout(200);
    const at = () => page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().player.rig.position.toArray());
    const a = await at();
    await page.waitForTimeout(700);
    const b = await at();
    check('a key let go of while a coach mark is up is let go of: nobody walks off by themselves', mark && Math.hypot(a[0] - b[0], a[2] - b[2]) < 0.05, `${Math.hypot(a[0] - b[0], a[2] - b[2]).toFixed(2)} m`);
    await page.done();
  },

  /** The arcade paused with a key held; and a key held through the end of a run. */
  async arcade() {
    const page = await open('beat=doorA&coach=off');
    await wait(page, () => window.__DEBUG__.flow.director.arcade.ready, undefined, 20000);
    await page.evaluate(() => window.__DEBUG__.flow.director.arcade.enter());
    await wait(page, () => window.__DEBUG__.flow.director.arcade.session?.phase === 'screen', undefined, 20000);
    const machine = (f, a) => page.evaluate(([f, a]) => new Function('m', 'a', f)(window.__DEBUG__.flow.director.arcade.session.machine, a), [f, a]);
    for (const [game, key, held] of [['perimeter', 'KeyA', 'left'], ['hullBreaker', 'KeyA', 'left']]) {
      await machine('m.play(a)', game);
      await machine('m.slide = 1; m.leaving = null; m.current.begin();');
      await page.keyboard.down(key);
      const down = await machine('return m.current.core[a]', held);
      await page.keyboard.press('Escape');
      await page.keyboard.up(key);
      await page.keyboard.press('Enter');
      const after = await machine('return [m.current.phase, m.current.core[a]]', held);
      check(`${game}: paused with ${key} held, then let go of, it is not held on resuming`, down === true && after[0] === 'play' && after[1] === false, `${down}, ${after}`);
      await machine('m.menu()');
      await page.waitForTimeout(500);
    }
    await machine('m.play(a)', 'perimeter');
    await machine("m.slide = 1; m.leaving = null; m.current.begin(); m.current.core.game.score = 90000; m.current.finish(); m.slide = 1; m.leaving = null;");
    const page1 = await machine('return m.screen.name');
    await machine("for (let i = 0; i < 6; i++) m.key('Space', true, true)");
    check('a key still held from the game does not accept the initials by itself', page1 === 'initials' && (await machine('return m.screen.name')) === 'initials', page1);
    await page.done();
  },

  /** A line of ORION's, and the pause menu over it. */
  async caption() {
    const page = await open('beat=doorA&coach=off');
    await page.waitForTimeout(200);
    await page.evaluate(() => window.__DEBUG__.flow.director.tryDoor('turretPort'));
    await frames(page);
    await page.keyboard.press('Escape');
    await wait(page, () => !!document.querySelector('.panel-overlay.visible'));
    // On the clock its time is kept by, which a slow machine runs slower.
    const from = await page.evaluate(() => window.__DEBUG__.motion.clocks.ui.time);
    await wait(page, (from) => window.__DEBUG__.motion.clocks.ui.time > from + 9, from, 30000);
    const up = () => page.evaluate(() => { const c = document.querySelector('#cinematic-caption'); return c.classList.contains('visible') && /sealed/.test(c.textContent); });
    const kept = await up();
    await page.keyboard.press('Escape');
    await wait(page, () => !document.querySelector('.panel-overlay.visible'));
    check('a line cut off by the pause menu is still there when it closes', kept && (await up()));
    check('and goes when its time is up', await wait(page, () => !document.querySelector('#cinematic-caption').classList.contains('visible'), undefined, 9000));
    await page.done();
  },

  /** E in the middle of a jump. */
  async jump() {
    const page = await open('beat=flightSeat&coach=off');
    await page.evaluate(() => { const d = window.__DEBUG__.flow.director; const p = d.resumePose('flightSeat'); d.standAt(p); });
    await page.waitForTimeout(200);
    await page.keyboard.down('Space');
    await wait(page, () => window.__DEBUG__.engine.getCurrentScene().player.rig.position.y > 0.5, undefined, 3000);
    await page.evaluate(() => void window.__DEBUG__.flow.director.takeFlightSeat());
    await page.keyboard.up('Space');
    await page.waitForTimeout(1200);
    const y = await page.evaluate(() => { const s = window.__DEBUG__.engine.getCurrentScene(); return s.kind === 'ShipInteriorScene' ? s.player.rig.position.y : 0; });
    check('the flight seat taken in mid-jump is taken on the deck, not in the air over it', Math.abs(y) < 0.02, `${y.toFixed(2)} m up`);
    await page.done();
  },

  /** Reduced motion: the waking skipped in the middle of one of its cross-fades. */
  async wake() {
    const page = await open('beat=wake&coach=off', { reducedMotion: 'reduce', ready: () => !!window.__DEBUG__?.flow.director?.eyes && !!window.__DEBUG__.flow.director.skip });
    await page.evaluate(() => {
      const d = window.__DEBUG__.flow.director;
      const { eyes, skip } = d;
      const was = eyes.dissolve.bind(eyes);
      let n = 0;
      eyes.dissolve = (...a) => { const r = was(...a); if (++n === 2) skip.onSkip(); return r; };
    });
    await wait(page, () => window.__DEBUG__.flow.director.free === true, undefined, 20000);
    await page.waitForTimeout(900);
    const r = await page.evaluate(() => { const d = window.__DEBUG__.flow.director; const { player, camera } = window.__DEBUG__.engine.getCurrentScene(); const v = d.consoleView(); return { yaw: Math.abs(player.yaw - v.yaw), pitch: Math.abs(player.pitch - v.pitch), eye: camera.position.y }; });
    check('the waking skipped in the middle of a cross-fade (reduced motion) ends on their feet, facing the console', r.yaw < 0.05 && r.pitch < 0.05 && r.eye > 1.5, JSON.stringify(r));
    await page.done();
  },

  /** Reduced motion switched on half-way into a chair. */
  async chair() {
    const page = await open('beat=doorA&coach=off');
    const r = await page.evaluate(async () => {
      const { flow, engine, motion } = window.__DEBUG__;
      const { rooms } = flow.director;
      const use = engine.getCurrentScene().ship.uses.find((u) => u.settle);
      rooms.press(use);
      await new Promise((r) => setTimeout(r, 200));
      motion.setReduced(true);
      await new Promise((r) => setTimeout(r, 1500));
      const out = { phase: rooms.at?.phase, enabled: engine.getCurrentScene().player.enabled };
      motion.setReduced(false);
      return out;
    });
    check('Reduced motion switched on while sitting down: they still arrive in the chair', r.phase === 'held' && r.enabled === true, JSON.stringify(r));
    await page.done();
  },

  /** The end card's buttons from the keyboard. */
  async endcard() {
    const page = await open('ending=2&coach=off', { ready: () => !!document.querySelector('.end-card') && document.activeElement?.tagName === 'BUTTON' });
    const first = await page.evaluate(() => document.activeElement.textContent);
    await page.keyboard.press('Tab');
    await page.waitForTimeout(200);
    const r = await page.evaluate(() => ({ panel: !!document.querySelector('.panel-overlay.visible'), on: document.activeElement?.textContent }));
    check('on the end card Tab goes to the next button, and opens nothing', !r.panel && r.on !== first, `${first} -> ${r.on}`);
    await page.done();
  },

  /** A locked door tried, and its lock opened within the same half second. */
  async lamp() {
    const page = await open('beat=doorA&coach=off');
    await page.evaluate(() => { const d = window.__DEBUG__.flow.director; const x = window.__DEBUG__.engine.getCurrentScene().ship.doors.turretPort; const was = x.setLamp; window.__lamp = null; x.setLamp = (c) => { window.__lamp = c; was(c); }; d.tryDoor('turretPort'); d.bypass.A.open(); });
    await page.waitForTimeout(400);
    await page.evaluate(() => window.__kethra.solve('bypass'));
    await page.waitForTimeout(2600);
    const r = await page.evaluate(() => ({ lamp: window.__lamp, open: window.__DEBUG__.engine.getCurrentScene().ship.doors.turretPort.door.openness }));
    check('a door that has opened keeps its green lamp, however it was tried', r.open > 0.9 && r.lamp !== null && (r.lamp >> 16) < ((r.lamp >> 8) & 255), `lamp ${r.lamp?.toString(16)}, open ${r.open}`);
    await page.done();
  },

  /** The deflectors charged, and charged again. */
  async deflectors() {
    const page = await open('beat=doorA&coach=off');
    const drop = await page.evaluate(async () => {
      const scene = window.__DEBUG__.engine.getCurrentScene();
      const { ship } = scene;
      const zone = ship.zones.deflectors;
      const use = ship.uses.find((u) => u.id === 'deflect-charge');
      let bars = null;
      zone.group.traverse((o) => { if (o.isInstancedMesh && o.count === 5) bars = bars ?? o; });
      const tick = (n) => { let worst = 0; for (let i = 0; i < n; i++) { const was = bars.instanceMatrix.array[5]; for (const t of zone.ticks) t(1 / 60, i / 60); worst = Math.max(worst, (was - bars.instanceMatrix.array[5]) / was); } return worst; };
      use.press();
      tick(180);
      use.press();
      return tick(60);
    });
    check('the deflector banks charged again climb from where they are, and never drop in one frame', drop < 0.05, `a drop of ${(drop * 100).toFixed(0)} %`);
    await page.done();
  },

  /** Another window in front while the ship is boarded. */
  async window() {
    const page = await open('beat=doorA&idle=10&coach=off', { before: (page) => page.addInitScript(() => { document.hasFocus = () => false; }) });
    check('boarding with another window in front leaves the game at its menu', await wait(page, () => !!document.querySelector('.panel-overlay.visible'), undefined, 1500));
    if (await page.evaluate(() => !!document.querySelector('.panel-overlay.visible'))) await page.keyboard.press('Escape');
    await page.waitForTimeout(16000);
    check('and ten idle seconds spent in that window do not end the game', await page.evaluate(() => window.__DEBUG__.flow.state === 'ship' && !window.__DEBUG__.flow.director.atHelm && !document.querySelector('.end-card') && !!localStorage.getItem('kethra_save_v3_ship') !== null && window.__DEBUG__.flow.director.free === true));
    await page.done();
  },

  /** Kethra reached with the ship still sliding across. */
  async arrival() {
    const page = await open('beat=flightSeat&coach=off');
    await page.evaluate(() => void window.__DEBUG__.flow.director.takeFlightSeat());
    await wait(page, () => window.__DEBUG__.engine.getCurrentScene()?.kind === 'ApproachScene' && window.__DEBUG__.flow.state === 'flight', undefined, 30000);
    await page.keyboard.down('KeyD');
    const r = await page.evaluate(() => {
      const { engine } = window.__DEBUG__;
      const scene = engine.getCurrentScene();
      engine.setPaused(true);
      const { sim, camera } = scene;
      for (let i = 0; i < 190; i++) scene.update(1 / 60, 0);
      sim.x = -8;
      sim.vx = 24;
      const eye = [];
      const ship = [];
      const step = () => { const a = camera.position.x; const b = scene.rig.position.x; sim.safeLeft = 1; scene.update(1 / 60, 0); eye.push(Math.abs(camera.position.x - a)); ship.push(scene.rig.position.x - b); };
      for (let i = 0; i < 24; i++) step();
      const cruising = Math.max(...eye.slice(-4));
      const speed = ship[ship.length - 1];
      window.__kethra.solve('approach');
      for (let i = 0; i < 20; i++) step();
      engine.setPaused(false);
      return { cruising, worst: Math.max(...eye.slice(24)), speed, next: ship[24] };
    });
    await page.keyboard.up('KeyD');
    check('Kethra reached in mid-slide: the view does not jump', r.worst < r.cruising * 1.6 + 0.05, `${r.worst.toFixed(2)} m in a frame, ${r.cruising.toFixed(2)} before`);
    check('and the ship slides to rest, not stopped dead', r.next > r.speed * 0.5, `${r.speed.toFixed(2)} m a frame, then ${r.next.toFixed(2)}`);
    await page.done();
  },

  /** The last shot's file lost on the way, once. */
  async download() {
    const page = await open('beat=doorB&coach=off', { before: async (page) => { await page.route(/WakeOutroScene/, (r) => r.abort()); } });
    const r = await page.evaluate(async () => {
      const { flow } = window.__DEBUG__;
      flow.director.setBeat('pilot');
      window.__DEBUG__.bus.emit('wake:beat', { beat: 'pilot' });
      await new Promise((r) => setTimeout(r, 1500));
      return true;
    });
    check('the last shot not arriving is no error in the console', r && page.errors.length === 0, page.errors[0] ?? '');
    await page.unroute(/WakeOutroScene/);
    // The browser itself may remember a module that failed to load; what must not is the flow.
    const kept = await page.evaluate(() => window.__DEBUG__.flow.outroPrep !== null && Promise.race([window.__DEBUG__.flow.outroPrep.then(() => 'made', () => 'failed'), new Promise((r) => setTimeout(() => r('working'), 200))]));
    check('and it is asked for again when it is wanted', kept !== 'failed', String(kept));
    await page.done();
  },

  /** A graphics quality picked by hand while the automatic 30 a second is on. */
  async cap() {
    const page = await open('beat=doorA&coach=off');
    const r = await page.evaluate(() => { const { engine } = window.__DEBUG__; engine.steadyCap = true; engine.capVerdict = true; engine.setManualQualityTier('low'); return engine.steadyCap; });
    check('choosing a quality by hand lifts the automatic 30 frames a second', r === false);
    await page.done();
  },

  /** The window resized, and the quality changed, with a menu open; and the picture after an automatic step. */
  async blank() {
    const page = await open('beat=doorA&coach=off', { keepDrawing: true, scale: 1.5, noTier: true });
    const lit = () => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 36;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(window.__DEBUG__.engine.renderer.domElement, 0, 0, 64, 36);
      resolve(g.getImageData(0, 0, 64, 36).data.reduce((a, v, i) => a + (i % 4 === 3 ? 0 : v), 0));
    })));
    await page.keyboard.press('Escape');
    await wait(page, () => !!document.querySelector('.panel-overlay.visible'));
    await page.waitForTimeout(600);
    await page.setViewportSize({ width: 600, height: 340 });
    await page.waitForTimeout(2500);
    // Read in the task that draws, if anything does: the canvas is empty for anyone who looks later.
    const drawn = await page.evaluate(() => new Promise((resolve) => { const { engine } = window.__DEBUG__; const was = engine.postFx.render.bind(engine.postFx); let n = 0; engine.postFx.render = () => { n++; was(); }; window.dispatchEvent(new Event('resize')); setTimeout(() => { engine.postFx.render = was; resolve(n); }, 1500); }));
    check('the window resized under the pause menu: the picture behind it is drawn again', drawn >= 1 || (await lit()) > 0, `${drawn} drawn`);
    await page.keyboard.press('Escape');
    await wait(page, () => !document.querySelector('.panel-overlay.visible'));
    const order = await page.evaluate(() => new Promise((resolve) => {
      const { engine } = window.__DEBUG__;
      engine.manualOverride = false;
      const log = [];
      const draw = engine.postFx.render.bind(engine.postFx);
      const size = engine.renderer.setPixelRatio.bind(engine.renderer);
      engine.postFx.render = () => { log.push('draw'); draw(); };
      engine.renderer.setPixelRatio = (r) => { if (r !== engine.renderer.getPixelRatio()) log.push('size'); size(r); };
      const frame = () => { log.push('|'); if (log.filter((x) => x === '|').length < 8) requestAnimationFrame(frame); else { engine.postFx.render = draw; engine.renderer.setPixelRatio = size; resolve(log.join(' ')); } };
      Object.assign(engine, { tier: 'medium', framesSinceJudged: 29, lastDowngradeAt: -1e9, governorHoldUntil: 0, preparing: 0, steadyCap: false });
      engine.recentFrameMs = Array(90).fill(50);
      requestAnimationFrame(frame);
    }));
    check('an automatic step down never empties a picture just drawn', /size/.test(order) && !/draw size/.test(order), order);
    await page.done();
  },

  /** A setting changed away from the Watch Room, whose lamps cast the ship's only shadows. */
  async shadows() {
    const context = 'beat=doorA&coach=off&tier=high';
    const page = await open(context, { noTier: true });
    const r = await page.evaluate(async () => {
      const { engine } = window.__DEBUG__;
      const scene = engine.getCurrentScene();
      const map = engine.renderer.shadowMap;
      const was = map.render;
      let seen = null;
      map.render = function (lights, s, c) { if (map.needsUpdate && lights.length && s === scene.scene) seen = scene.cabin.visible; return was.call(map, lights, s, c); };
      const away = scene.cabin.visible === false;
      engine.setShadowsEnabled(false);
      engine.setShadowsEnabled(true);
      await new Promise((r) => { let n = 6; const f = () => (n-- ? requestAnimationFrame(f) : r()); f(); });
      map.render = was;
      return { away, seen, after: scene.cabin.visible };
    });
    check('shadows painted again from another room are painted with the Watch Room in place', r.away && r.seen === true && r.after === false, JSON.stringify(r));
    await page.done();
  },

  /** Settings closed while the start-up check is measuring. */
  async measuring() {
    const page = await open('beat=doorA&coach=off');
    const r = await page.evaluate(async () => {
      const { engine } = window.__DEBUG__;
      engine.setPaused(true);
      const measured = engine.medianFrameMs(engine.getCurrentScene());
      engine.setPaused(false);
      await measured;
      return engine.paused;
    });
    check('a menu closed during the start-up check leaves the game running', r === false);
    await page.done();
  },

  /** The game moved to a display with another pixel ratio. */
  async display() {
    const page = await open('beat=doorA&coach=off&tier=high', { noTier: true, scale: 2 });
    const cdp = await page.context().newCDPSession(page);
    const was = await page.evaluate(() => window.__DEBUG__.engine.renderer.getPixelRatio());
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 700, height: 380, deviceScaleFactor: 1, mobile: false });
    await page.waitForTimeout(500);
    const now = await page.evaluate(() => window.__DEBUG__.engine.renderer.getPixelRatio());
    check('moved to a display of another pixel ratio, it draws for that one', was === 2 && now === 1, `${was} -> ${now}`);
    await page.done();
  },

  /** Settings opened in the middle of a cutscene whose sounds are already on their way. */
  async sound() {
    const page = await open('beat=console&coach=off');
    await page.mouse.click(300, 180);
    await page.keyboard.press('Escape').catch(() => {});
    await page.waitForTimeout(400);
    if (await page.evaluate(() => !!document.querySelector('.panel-overlay.visible'))) await page.keyboard.press('Escape');
    await wait(page, () => !document.querySelector('.panel-overlay.visible'));
    const r = await page.evaluate(async () => {
      const d = window.__DEBUG__;
      const ctx = d.audio.effectsOutput()?.ctx;
      d.flow.director.tutorial?.dispose();
      d.flow.director.tutorial = null;
      void d.flow.director.lightsReturn();
      await new Promise((r) => setTimeout(r, 900));
      return { has: !!ctx, state: ctx?.state };
    });
    await page.keyboard.press('KeyO');
    await wait(page, () => !!document.querySelector('.panel-overlay.visible'));
    await page.waitForTimeout(500);
    const held = await page.evaluate(async () => { const a = window.__DEBUG__.audio; const ctx = a.effectsOutput()?.ctx; const t = ctx?.currentTime; await new Promise((r) => setTimeout(r, 400)); return ctx ? ctx.currentTime - t : null; });
    await page.keyboard.press('KeyO');
    await wait(page, () => !document.querySelector('.panel-overlay.visible'));
    await page.waitForTimeout(500);
    const on = await page.evaluate(async () => { const a = window.__DEBUG__.audio; const ctx = a.effectsOutput()?.ctx; const t = ctx?.currentTime; await new Promise((r) => setTimeout(r, 400)); return ctx ? ctx.currentTime - t : null; });
    if (r.has) check('Settings over a cutscene holds its sounds with its picture, and lets both go on', held < 0.05 && on > 0.2, `${held?.toFixed(2)} s passed under the menu, ${on?.toFixed(2)} s after it`);
    else check('Settings over a cutscene holds its sounds with its picture', false, 'no audio context found');
    await page.done();
  },
};

const names = only.length ? only : Object.keys(TESTS);
// Two at a time: most of it is waiting for the ship to be built. Each page takes about 1 GB.
const queue = [...names];
await Promise.all([...Array(Number(opt('lanes', '2')))].map(async () => {
  for (let name = queue.shift(); name; name = queue.shift()) {
    try {
      await TESTS[name]();
    } catch (err) {
      check(`${name} could be played through`, false, String(err.message ?? err).split('\n')[0]);
    }
  }
}));
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
