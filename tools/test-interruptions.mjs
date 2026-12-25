// What goes on in the game interrupted: a menu opened over a cutscene, a key let go of at the wrong
// moment, a setting changed half-way through a move, another window in front, a file that did not arrive.
// Each line is a fault somebody could meet, played as they would meet it (DECISIONS D-63).
//
//   npx vite preview --port 4180 --strictPort
//   node tools/test-interruptions.mjs [--only=skip,coach,...] [--tier=low] [--lanes=2]        (BASE_URL for another server)
//
// Nothing is drawn (every draw call is left out), so it says the same on any machine and takes about five minutes.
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

const LAUNCH = { channel: process.env.PW_CHANNEL || undefined, args: ['--autoplay-policy=document-user-activation-required', '--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] };
const browser = await chromium.launch(LAUNCH);
async function open(query, { ready = null, scale = 1, before = null, noTier = false, reducedMotion = 'no-preference', width = 640, height = 360, on = browser } = {}) {
  const context = await on.newContext({ viewport: { width, height }, deviceScaleFactor: scale, reducedMotion });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await page.addInitScript(() => {
    const p = WebGL2RenderingContext.prototype;
    for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'generateMipmap', 'blitFramebuffer']) p[n] = () => {};
  });
  if (before) await before(page);
  await page.goto(`${BASE}?${query}${noTier ? '' : `&tier=${tier}`}&seed=7`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(ready ?? (() => window.__DEBUG__?.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning() && window.__DEBUG__.flow.director?.free === true), undefined, { timeout: 90000, polling: 50 });
  page.done = () => context.close();
  return page;
}
const onTitle = () => !!document.querySelector('.title-screen.revealed');
const wait = (page, f, arg, timeout = 15000) => page.waitForFunction(f, arg, { timeout, polling: 30 }).then(() => true, () => false);

/** Shadows switched, and the room changed over to it, which it is only while a panel is up. */
async function shadowsTo(page, on) {
  await page.evaluate((on) => window.__DEBUG__.engine.setShadowsEnabled(on), on);
  return wait(page, (on) => window.__DEBUG__.engine.renderer.shadowMap.enabled === on && !window.__DEBUG__.engine.changingOver, on, 30000);
}
/** A graphics quality chosen in Settings, and the panel closed again. */
async function choose(page, quality, meanwhile = () => {}) {
  await page.keyboard.press('KeyO');
  await wait(page, () => !!document.querySelector('.panel-overlay.visible #settings-panel'));
  await page.evaluate((quality) => [...document.querySelectorAll('#settings-panel button')].find((b) => b.textContent.includes(quality)).click(), quality);
  await meanwhile();
  await page.keyboard.press('Escape');
  await wait(page, () => !document.querySelector('.panel-overlay.visible'));
}
/** The browser takes the graphics away, and gives them back. */
const resetGraphics = (page) => page.evaluate(async () => {
  const { renderer } = window.__DEBUG__.engine;
  const lose = renderer.getContext().getExtension('WEBGL_lose_context');
  const told = (type) => new Promise((r) => renderer.domElement.addEventListener(type, () => setTimeout(r, 50), { once: true }));
  const lost = told('webglcontextlost');
  lose.loseContext();
  await lost;
  const restored = told('webglcontextrestored');
  lose.restoreContext();
  await restored;
  return !window.__DEBUG__.engine.contextLost;
});

/** Keeps a list of the notes asked for: the context each is to sound in, and when on its clock. */
const logNotes = (page) => page.addInitScript(() => {
  window.__notes = [];
  const start = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (at = 0) { window.__notes.push({ ctx: this.context, at: Math.max(at, this.context.currentTime) }); return start.call(this, at); };
});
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

  /** E at a seat in the middle of something else the body was doing: a jump, a crouch, a landing, a jump asked for again. */
  async seat() {
    const page = await open('beat=doorA&coach=off');
    for (const [how, key] of [['in mid-jump', 'Space'], ['crouched', 'KeyC'], ['on landing', 'Space'], ['with Space pressed again before landing', 'Space']]) {
      await page.evaluate((how) => {
        const { engine, flow } = window.__DEBUG__;
        const scene = engine.getCurrentScene();
        const { player, camera } = scene;
        const { rooms } = flow.director;
        const use = scene.ship.uses.find((u) => u.id === 'sec-desk');
        flow.director.standAt({ ...use.settle.stand, eye: 1.7, yaw: use.settle.yaw, pitch: 0 });
        const eye = () => player.rig.position.y + camera.position.y;
        const now = {
          'in mid-jump': () => player.rig.position.y > 0.5,
          crouched: () => player.crouchAmount > 0.95,
          'on landing': () => !player.jumping && player.landDip > 0.03,
          'with Space pressed again before landing': () => player.jumping && player.velocityY < 0 && player.jumpBufferedFor > 0,
        }[how];
        const seen = (window.__seat = { drop: null, up: [] });
        let from = null;
        window.__seatOff?.();
        window.__seatOff = scene.addFrameHook(() => {
          if (from === null) {
            // Asked for on the way down, once the frame that has just been drawn is over (its presses are forgotten with it).
            if (how.startsWith('with') && player.velocityY < -3) setTimeout(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })));
            if (!now()) return;
            from = eye();
            rooms.press(use);
          } else if (seen.drop === null) seen.drop = Math.abs(from - eye());
          else if (!rooms.at) seen.up.push([player.rig.position.y, eye()]);
        });
      }, how);
      await page.keyboard.down(key);
      await page.waitForTimeout(60);
      if (key === 'Space') await page.keyboard.up(key);
      const sat = await wait(page, () => window.__DEBUG__.flow.director.rooms.settled !== null, undefined, 8000);
      await page.keyboard.up('Space');
      await page.keyboard.up('KeyC');
      await page.waitForTimeout(200);
      await page.keyboard.press('KeyE');
      await wait(page, () => window.__seat.up.length > 30, undefined, 8000);
      const r = await page.evaluate(() => { const { drop, up } = window.__seat; return { drop, feet: Math.max(...up.map((u) => u[0])), low: Math.min(...up.map((u) => u[1])), high: Math.max(...up.map((u) => u[1])) }; });
      check(`a seat taken ${how}: the view sets off from where the eye was`, sat && r.drop < 0.15, `${r.drop?.toFixed(2)} m in one frame`);
      check('and on getting up they stand still on the deck', r.feet < 0.01 && r.low > 1.69 && r.high < 1.71, `feet up to ${r.feet.toFixed(2)} m, eye ${r.low.toFixed(2)} to ${r.high.toFixed(2)}`);
    }
    await page.done();
  },

  /** E at the OFF-WATCH cabinet in mid-jump. */
  async cabinet() {
    const page = await open('beat=doorA&coach=off');
    await wait(page, () => window.__DEBUG__.flow.director.arcade.ready, undefined, 20000);
    await page.evaluate(() => {
      const { engine, flow } = window.__DEBUG__;
      const scene = engine.getCurrentScene();
      const { arcade } = flow.director;
      const { screenCentre: c, screenNormal: n } = arcade.cab;
      flow.director.standAt({ x: c.x + n.x * 1.3, z: c.z + n.z * 1.3, eye: 1.7, yaw: Math.atan2(n.x, n.z), pitch: 0 });
      window.__feet = [];
      let entered = null;
      scene.addFrameHook(() => {
        const { y } = scene.player.rig.position;
        if (entered === null && y > 0.5) { entered = y; arcade.enter(); }
        else if (entered !== null && !arcade.active) window.__feet.push(y);
      });
    });
    await page.keyboard.down('Space');
    const inside = await wait(page, () => window.__DEBUG__.flow.director.arcade.session?.phase === 'screen', undefined, 20000);
    await page.keyboard.up('Space');
    await page.keyboard.press('Escape');
    await wait(page, () => window.__feet.length > 30, undefined, 20000);
    const feet = await page.evaluate(() => window.__feet);
    check('the arcade left again after E in mid-jump: they are back on the deck, not in the air over it', inside && feet.length > 30 && Math.max(...feet) < 0.01, `${feet[0]?.toFixed(2)} m up, then up to ${Math.max(...feet).toFixed(2)}`);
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
    await wait(page, () => window.__DEBUG__.engine.getCurrentScene().ship.doors.turretPort.door.openness > 0.9);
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

  /** Performance chosen in Settings during the flight to Kethra: the ship that waits is brought down to it on the way back. */
  async landing() {
    const page = await open('beat=flightSeat&tier=medium&coach=off', { noTier: true });
    await page.evaluate(() => void window.__DEBUG__.flow.director.takeFlightSeat());
    await wait(page, () => window.__DEBUG__.flow.state === 'flight' && !window.__DEBUG__.flow.isTransitioning(), undefined, 30000);
    await choose(page, 'Performance');
    await page.evaluate(() => {
      const ship = window.__DEBUG__.flow.shipScene;
      const was = ship.adaptToTier;
      const seen = (window.__seen = { steps: 0, frames: 0, done: false });
      const frame = () => { if (!seen.done) { if (seen.steps) seen.frames++; requestAnimationFrame(frame); } };
      requestAnimationFrame(frame);
      ship.adaptToTier = function* (tier) { for (const step of was.call(ship, tier)) { seen.steps++; yield step; } seen.done = true; };
      window.__kethra.solve('approach');
    });
    const back = await wait(page, () => window.__DEBUG__.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning(), undefined, 25000);
    const { steps, frames } = await page.evaluate(() => window.__seen);
    check('Performance chosen in the flight: back aboard, the ship is changed over as fast as it can be, not a step a frame', back && steps > 1000 && frames < steps / 10, `${steps} steps in ${frames} frames${back ? '' : ', and not aboard yet'}`);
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
    // Not by ?tier=, which counts as a quality picked by hand already: the 30 a second is only ever the automatic's.
    const page = await open('beat=doorA&coach=off', { noTier: true });
    const r = await page.evaluate(() => { const { engine } = window.__DEBUG__; engine.steadyCap = true; engine.capVerdict = true; engine.setManualQualityTier('low'); return engine.steadyCap; });
    check('choosing a quality by hand lifts the automatic 30 frames a second', r === false);
    await page.done();
  },

  /** The window resized, and the quality changed, with a menu open; and the picture after an automatic step. */
  async blank() {
    const page = await open('beat=doorA&coach=off', { scale: 1.5, noTier: true });
    await page.keyboard.press('Escape');
    await wait(page, () => !!document.querySelector('.panel-overlay.visible'));
    await page.waitForTimeout(600);
    await page.evaluate(() => { const { engine } = window.__DEBUG__; const was = engine.postFx.render.bind(engine.postFx); window.__drawn = 0; engine.postFx.render = () => { window.__drawn++; was(); }; });
    await page.setViewportSize({ width: 600, height: 340 });
    await page.waitForTimeout(1500);
    const drawn = await page.evaluate(() => { delete window.__DEBUG__.engine.postFx.render; return window.__drawn; });
    check('the window resized under the pause menu: the picture behind it is drawn again', drawn >= 1 && drawn < 5, `${drawn} drawn`);
    await page.keyboard.press('Escape');
    await wait(page, () => !document.querySelector('.panel-overlay.visible'));
    const order = await page.evaluate(() => new Promise((resolve) => {
      const { engine } = window.__DEBUG__;
      engine.manualOverride = false;
      engine.tier = 'medium';
      engine.applyTier('medium', true);
      const log = [];
      const draw = engine.postFx.render.bind(engine.postFx);
      const size = engine.renderer.setPixelRatio.bind(engine.renderer);
      engine.postFx.render = () => { log.push('draw'); draw(); };
      engine.renderer.setPixelRatio = (r) => { if (r !== engine.renderer.getPixelRatio()) log.push('size'); size(r); };
      const frame = () => { log.push('|'); if (log.filter((x) => x === '|').length < 8) requestAnimationFrame(frame); else { engine.postFx.render = draw; engine.renderer.setPixelRatio = size; resolve(log.join(' ')); } };
      Object.assign(engine, { framesSinceJudged: 29, lastDowngradeAt: -1e9, governorHoldUntil: 0, preparing: 0, steadyCap: false });
      engine.recentFrameMs = Array(90).fill(50);
      requestAnimationFrame(frame);
    }));
    check('an automatic step down never empties a picture just drawn', /size/.test(order) && !/draw size/.test(order), order);
    await page.done();
  },

  /** Performance chosen, then one effect of it switched the other way, before the room has been changed over to it. */
  async effects() {
    const page = await open('beat=doorA&tier=medium&coach=off', { noTier: true });
    await page.keyboard.press('KeyO');
    await wait(page, () => !!document.querySelector('.panel-overlay.visible #settings-panel'));
    await page.evaluate(() => [...document.querySelectorAll('#settings-panel button')].find((b) => b.textContent.includes('Performance')).click());
    const switched = await page.evaluate(() => {
      const row = (label) => [...document.querySelectorAll('#settings-panel .settings-row')].find((r) => r.textContent.includes(label)).querySelector('[role=switch]');
      row('Glow').click();
      row('Contact shadows').click();
      return { glow: row('Glow').getAttribute('aria-checked') === 'true', contact: row('Contact shadows').getAttribute('aria-checked') === 'true' };
    });
    const now = () => page.evaluate(() => { const { postFx } = window.__DEBUG__.engine; return { glow: postFx.gradePass.glowEnabled || postFx.bloomPass.enabled, contact: postFx.aoPass.enabled }; });
    const same = (a) => a.glow === switched.glow && a.contact === switched.contact;
    const first = await now();
    const changed = await wait(page, () => window.__DEBUG__.engine.getCurrentScene().lowered && !window.__DEBUG__.engine.changingOver, undefined, 30000);
    await frames(page, 3);
    const after = await now();
    check('glow switched off and contact shadows on at Performance stay so once the room has been changed over', changed && !switched.glow && switched.contact && same(first) && same(after), JSON.stringify({ switched, first, after }));
    await page.done();
  },

  async pictures() {
    const page = await open('beat=doorA&tier=medium&coach=off', { noTier: true, before: (page) => page.addInitScript(() => {
      const p = WebGL2RenderingContext.prototype;
      const { bindTexture, texStorage2D } = p;
      let bound = null;
      window.__room = new WeakMap();
      p.bindTexture = function (target, texture) { if (target === this.TEXTURE_2D) bound = texture; return bindTexture.call(this, target, texture); };
      p.texStorage2D = function (target, levels, format, w, h) { if (target === this.TEXTURE_2D && bound) window.__room.set(bound, `${w}x${h}`); return texStorage2D.call(this, target, levels, format, w, h); };
    }) });
    const pictures = () => page.evaluate(() => {
      const { engine } = window.__DEBUG__;
      const sent = new Set();
      const wrong = new Set();
      engine.getCurrentScene().scene.traverse((o) => {
        for (const m of [o.material].flat().filter(Boolean)) for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap']) {
          const { image } = m[k] ?? {};
          const room = image instanceof HTMLCanvasElement && window.__room.get(engine.renderer.properties.get(m[k]).__webglTexture);
          if (!room) continue;
          sent.add(m[k]);
          if (room !== `${image.width}x${image.height}`) wrong.add(`${image.width}x${image.height} in ${room}`);
        }
      });
      return { sent: sent.size, wrong: [...wrong] };
    });
    const before = await pictures();
    await page.keyboard.press('KeyO');
    await wait(page, () => !!document.querySelector('.panel-overlay.visible #settings-panel'));
    await page.evaluate(() => [...document.querySelectorAll('#settings-panel button')].find((b) => b.textContent.includes('Performance')).click());
    const changed = await wait(page, () => { const { engine } = window.__DEBUG__; return engine.getCurrentScene().lowered && !engine.changingOver && !engine.tending; }, undefined, 60000);
    const after = await pictures();
    check('brought down to Performance, every picture aboard fills the room it has on the graphics card', before.sent > 50 && !before.wrong.length && changed && after.sent > 50 && !after.wrong.length, JSON.stringify({ changed, before, after }));
    await page.done();
  },

  async ready() {
    const page = await open('newGame=1&coach=off', { noTier: true, ready: () => window.__DEBUG__?.flow.state === 'intro' && !window.__DEBUG__.flow.isTransitioning(), before: (page) => page.addInitScript(() => localStorage.setItem('kethra_settings_v2', JSON.stringify({ tier: 'low', shadows: false, ao: false, bloom: true }))) });
    const made = await wait(page, () => window.__DEBUG__.flow.shipPrep?.finished, undefined, 60000);
    await choose(page, 'Balanced');
    await page.keyboard.down('Space');
    await wait(page, () => window.__DEBUG__.flow.isTransitioning(), undefined, 8000);
    await page.keyboard.up('Space');
    const aboard = await wait(page, () => window.__DEBUG__.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning(), undefined, 60000);
    const r = await page.evaluate(() => {
      const { engine } = window.__DEBUG__;
      const lit = new Set();
      engine.getCurrentScene().scene.traverse((o) => { if (o.receiveShadow) for (const m of [o.material].flat()) if (m.isMeshStandardMaterial && engine.renderer.properties.get(m).currentProgram) lit.add(m); });
      const reads = [...lit].filter((m) => { const { map } = engine.renderer.properties.get(m).currentProgram.getUniforms(); return map.spotShadowMap || map.directionalShadowMap || map.pointShadowMap; });
      return { shadows: engine.renderer.shadowMap.enabled, lit: lit.size, reads: reads.length };
    });
    check('Balanced chosen over the opening: the ship is boarded with its shadows', made && aboard && r.shadows && r.lit > 50 && r.reads === r.lit, JSON.stringify({ made, aboard, ...r }));
    await page.done();
  },

  async again() {
    const page = await open('beat=doorA&tier=high&coach=off', { noTier: true });
    const room = () => page.evaluate(() => {
      const { engine } = window.__DEBUG__;
      const { scene } = engine.getCurrentScene();
      const things = [];
      const pictures = [];
      let lights = 0;
      scene.traverse((o) => {
        if (o.isLight) lights++;
        const materials = [o.material].flat().filter(Boolean);
        things.push([o.uuid, o.parent?.uuid, o.geometry?.uuid, o.layers.mask, ...materials.map((m) => m.uuid)].join(' '));
        for (const m of materials) for (const k of ['map', 'emissiveMap', 'normalMap', 'roughnessMap']) if (m[k]?.image) pictures.push(`${m[k].uuid} ${m[k].image.width}x${m[k].image.height}`);
      });
      return { lights, shadows: engine.renderer.shadowMap.enabled, things: things.sort(), pictures: [...new Set(pictures)].sort() };
    });
    const settled = () => wait(page, () => { const { engine } = window.__DEBUG__; return !engine.changingOver && !engine.refitDue(engine.getCurrentScene()); }, undefined, 40000);
    const before = await room();
    await choose(page, 'Performance', settled);
    const down = await room();
    await choose(page, 'Quality', settled);
    const after = await room();
    const other = (k) => after[k].filter((x) => !before[k].includes(x)).length + before[k].filter((x) => !after[k].includes(x)).length;
    const r = { lights: [before.lights, down.lights, after.lights], shadows: [before.shadows, down.shadows, after.shadows], things: other('things'), pictures: other('pictures') };
    check('Performance tried aboard and Quality chosen again: the ship is as it was, every lamp and picture of it', down.lights < before.lights && after.lights === before.lights && after.shadows && !r.things && !r.pictures, JSON.stringify(r));
    await page.done();
  },

  /** A setting changed away from the Watch Room, whose lamps cast the ship's only shadows. */
  async shadows() {
    const context = 'beat=doorA&coach=off&tier=high';
    const page = await open(context, { noTier: true });
    await page.evaluate(() => {
      const { engine } = window.__DEBUG__;
      const scene = engine.getCurrentScene();
      const map = engine.renderer.shadowMap;
      const was = map.render;
      window.__r = { away: scene.cabin.visible === false, seen: null };
      map.render = function (lights, s, c) { if (map.enabled && map.needsUpdate && lights.length && s === scene.scene) window.__r.seen = scene.cabin.visible; return was.call(map, lights, s, c); };
    });
    await page.keyboard.press('Escape');
    await wait(page, () => !!document.querySelector('.panel-overlay.visible'));
    const flipped = (await shadowsTo(page, false)) && (await shadowsTo(page, true));
    await wait(page, () => window.__r.seen !== null, undefined, 5000);
    const r = await page.evaluate(() => ({ ...window.__r, after: window.__DEBUG__.engine.getCurrentScene().cabin.visible }));
    check('shadows painted again from another room are painted with the Watch Room in place', flipped && r.away && r.seen === true && r.after === false, JSON.stringify({ flipped, ...r }));
    await page.done();
  },

  /** The browser takes the graphics away, and gives them back, while the ship is being made ready behind the opening. */
  async reset() {
    const page = await open('newGame=1&coach=off', { ready: () => window.__DEBUG__?.flow.state === 'intro' && !window.__DEBUG__.flow.isTransitioning() });
    await wait(page, () => window.__DEBUG__.flow.shipPrep?.scene.scene.environment, undefined, 30000);
    await page.evaluate(() => { window.__was = window.__DEBUG__.flow.shipPrep.scene.scene.environment; });
    const again = await resetGraphics(page);
    await page.keyboard.down('Space');
    await wait(page, () => window.__DEBUG__.flow.isTransitioning(), undefined, 8000);
    await page.keyboard.up('Space');
    const aboard = await wait(page, () => window.__DEBUG__.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning(), undefined, 50000);
    const map = await page.evaluate(() => { const { engine } = window.__DEBUG__; const { environment } = engine.getCurrentScene().scene; return { made: environment !== window.__was, onCard: !!engine.renderer.properties.get(environment).__webglTexture }; });
    check('the graphics lost and given back during the opening: the ship is lit by the new environment map', again && aboard && map.made && map.onCard, JSON.stringify({ again, aboard, ...map }));
    await page.done();
  },

  /** Shadows on Performance, where most of the ship is in meshes that hold only what is in view. */
  async casters() {
    const page = await open('beat=doorA&coach=off', { noTier: true, before: (page) => page.addInitScript(() => {
      localStorage.setItem('kethra_settings_v2', JSON.stringify({ tier: 'low', shadows: true, ao: false, bloom: true }));
      window.__painted = [];
      const poll = setInterval(() => {
        const map = window.__DEBUG__?.engine.renderer.shadowMap;
        if (!map) return;
        clearInterval(poll);
        const was = map.render;
        // Each time a shadow map is painted of a ship that is seen (its warm-up is on a layer of its own): how much of the Watch Room is in it.
        map.render = function (lights, scene, camera) {
          const ship = window.__DEBUG__.flow.shipScene;
          if (map.enabled && (map.autoUpdate || map.needsUpdate) && lights.length && scene === ship?.scene && camera.layers.isEnabled(0)) {
            const parts = ship.lowMerge.merged.filter((m) => m.mesh.castShadow).flatMap((m) => m.runs).filter((run) => run.zones.includes('watch'));
            const corners = (list) => list.reduce((sum, run) => sum + run.count, 0);
            window.__painted.push(corners(parts.filter((run) => run.on)) / corners(parts));
          }
          return was.apply(this, arguments);
        };
      }, 5);
    }) });
    const painted = () => page.evaluate(() => window.__painted.splice(0));
    const boarded = await painted();
    check('boarded on Performance with Shadows on, the shadows are painted with the whole Watch Room', boarded.length > 0 && boarded.every((share) => share === 1), boarded.map((share) => `${Math.round(share * 100)} %`).join(', '));
    await page.evaluate(() => window.__DEBUG__.flow.director.standAt({ x: 0, z: 16, eye: 1.7, yaw: Math.PI, pitch: 0 }));
    await frames(page, 4);
    await page.keyboard.press('Escape');
    await wait(page, () => !!document.querySelector('.panel-overlay.visible'));
    const flipped = (await shadowsTo(page, false)) && (await shadowsTo(page, true));
    await wait(page, () => window.__painted.length > 0, undefined, 5000);
    const again = await painted();
    check('and so they are when Shadows is switched off and on in another room', flipped && again.length > 0 && again.every((share) => share === 1), again.map((share) => `${Math.round(share * 100)} %`).join(', '));
    await page.done();
  },

  /** The same behind another tab, where no frame comes between the graphics going and coming back, with programs still being compiled. */
  async behind() {
    const page = await open('newGame=1&coach=off', { ready: () => window.__DEBUG__?.flow.state === 'intro' && !window.__DEBUG__.flow.isTransitioning(), before: (page) => page.addInitScript(() => {
      const raf = window.requestAnimationFrame.bind(window);
      let held = null;
      window.requestAnimationFrame = (f) => raf((now) => (held ? held.push(f) : f(now)));
      window.__noFrames = () => (held = []);
      window.__frames = () => { const waiting = held; held = null; for (const f of waiting) raf(f); };
      // Programs that say for themselves when they are ready, as graphics cards' do and a software renderer's do not.
      const p = WebGL2RenderingContext.prototype;
      const { getExtension, getProgramParameter, linkProgram } = p;
      const linked = new WeakMap();
      p.getExtension = function (name) { return getExtension.call(this, name) ?? (name === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: 0x91b1 } : null); };
      p.linkProgram = function (program) { linked.set(program, performance.now()); linkProgram.call(this, program); };
      p.getProgramParameter = function (program, name) {
        if (name !== 0x91b1) return getProgramParameter.call(this, program, name);
        if (this.isContextLost()) return true;
        return getProgramParameter.call(this, program, this.LINK_STATUS) === null ? null : performance.now() - linked.get(program) > 20;
      };
    }) });
    const begun = await wait(page, () => window.__DEBUG__.flow.shipPrep?.stage === 'compile' && window.__DEBUG__.flow.shipPrep.fraction > 0.03, undefined, 30000);
    await page.evaluate(() => { window.__noFrames(); return new Promise((r) => setTimeout(r, 100)); });
    await resetGraphics(page);
    const at = await page.evaluate(() => { window.__frames(); return window.__DEBUG__.flow.shipPrep.fraction; });
    const on = await wait(page, (at) => { const prep = window.__DEBUG__.flow.shipPrep; return prep && (prep.stage !== 'compile' || prep.fraction > at + 0.2); }, at, 10000);
    check('and behind another tab, in the middle of compiling: the ship goes on being made ready', begun && on, await page.evaluate(() => { const { stage, fraction } = window.__DEBUG__.flow.shipPrep ?? {}; return `${stage} ${fraction?.toFixed(2)}`; }));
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

  /** The cut out of the helm, on a machine whose resolution the game has lowered for the ship alone. */
  async cut() {
    const page = await open('beat=pilot&coach=off', { noTier: true });
    const r = await page.evaluate(async () => {
      const { engine, flow } = window.__DEBUG__;
      await (await flow.prepareOutro()).done;
      const pass = () => new Promise((r) => requestAnimationFrame(r));
      // Frames of 25 ms: the game lowers it by itself, and is then left to that.
      Object.assign(engine, { manualOverride: false, tier: 'low', framesSinceJudged: 29, lastDowngradeAt: -1e9, governorHoldUntil: 0, preparing: 0, recentFrameMs: Array(90).fill(25) });
      while (engine.scaleTrial !== 'running') await pass();
      await pass();
      const lowered = engine.renderer.getPixelRatio();
      engine.governorHoldUntil = Infinity;
      const log = [];
      const draw = engine.postFx.render.bind(engine.postFx);
      const size = engine.renderer.setPixelRatio.bind(engine.renderer);
      engine.postFx.render = () => { log.push('draw'); draw(); };
      engine.renderer.setPixelRatio = (r) => { if (r !== engine.renderer.getPixelRatio()) log.push('size'); size(r); };
      flow.jumpToEnding('smooth');
      while (engine.getCurrentScene()?.kind !== 'WakeOutroScene') { log.length = 0; await pass(); }
      for (let i = 0; i < 3; i++) { log.push('|'); await pass(); }
      return { lowered, order: log.join(' '), now: engine.renderer.getPixelRatio() };
    });
    check('the cut from the helm to the last shot never empties a picture just drawn', r.lowered < r.now && !/draw size/.test(r.order), JSON.stringify(r));
    await page.done();
  },

  async late() {
    const page = await open('beat=pilot&coach=off&tier=high', { noTier: true, before: (page) => page.addInitScript(() => {
      const raf = window.requestAnimationFrame.bind(window);
      let inFrame = false;
      window.requestAnimationFrame = (f) => raf((now) => { inFrame = true; try { f(now); } finally { inFrame = false; } });
      const p = WebGL2RenderingContext.prototype;
      const { bindFramebuffer } = p;
      let onto = null;
      p.bindFramebuffer = function (target, buffer) { if (target !== this.READ_FRAMEBUFFER) onto = buffer; return bindFramebuffer.call(this, target, buffer); };
      window.__between = null;
      for (const n of ['clear', 'drawElements', 'drawArrays']) { const was = p[n]; p[n] = function (...a) { if (!onto && !inFrame) window.__between?.push(n); return was.apply(this, a); }; }
    }) });
    const linked = await wait(page, () => window.__DEBUG__.engine.postFx.lighter === 'linked', undefined, 30000);
    const r = await page.evaluate(async () => {
      const { engine, flow } = window.__DEBUG__;
      const prep = await flow.prepareOutro();
      const shot = await prep.done;
      let arrives;
      Object.defineProperty(prep, 'done', { value: new Promise((r) => (arrives = () => r(shot))) });
      flow.jumpToEnding('smooth');
      await new Promise((r) => setTimeout(r, 6500));
      const waited = engine.getCurrentScene() !== shot;
      window.__between = [];
      await new Promise((r) => requestAnimationFrame(() => setTimeout(() => { arrives(); setTimeout(r, 50); }, 0)));
      return { waited, cut: engine.getCurrentScene() === shot, between: window.__between };
    });
    check('and made late, nothing is drawn on the picture that stands until the last shot has its own', linked && r.waited && r.cut && !r.between.length, JSON.stringify({ linked, ...r }));
    await page.done();
  },

  /** Settings opened while the screen is black on the way to the flight. */
  async arriving() {
    const page = await open('beat=flightSeat&coach=off');
    await page.evaluate(async () => {
      const { engine, flow } = window.__DEBUG__;
      const flight = await (await flow.prepareFlight()).done;
      const update = flight.update.bind(flight);
      const draw = engine.postFx.render.bind(engine.postFx);
      const change = engine.setScene.bind(engine);
      window.__placed = false;
      window.__shown = null;
      flight.update = (...a) => { update(...a); window.__placed = true; };
      engine.postFx.render = () => { draw(); window.__shown = engine.getCurrentScene() === flight ? (window.__placed ? 'its first frame' : 'its warm-up') : 'the ship'; };
      engine.setScene = (...a) => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyO' })); return change(...a); };
      void flow.director.takeFlightSeat();
    });
    await wait(page, () => window.__DEBUG__.flow.state === 'flight', undefined, 30000);
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({ panel: !!document.querySelector('.panel-overlay.visible #settings-panel'), shown: window.__shown, played: window.__DEBUG__.engine.getCurrentScene().time }));
    check('Settings opened in the black before the flight: what stands behind it is the flight as it begins', r.panel && r.shown === 'its first frame' && r.played === 0, JSON.stringify(r));
    await page.done();
  },

  /** Choices made in Settings over the opening. */
  async clicks() {
    const page = await open('newGame=1&coach=off', { before: logNotes, ready: () => window.__DEBUG__?.flow.state === 'intro' && !window.__DEBUG__.flow.isTransitioning() });
    await page.mouse.click(300, 100);
    await page.keyboard.press('KeyO');
    await wait(page, () => !!document.querySelector('.panel-overlay.visible #settings-panel'));
    const pressed = [];
    for (let i = 0; i < 4; i++) {
      pressed.push(await page.evaluate(async (i) => {
        window.__notes.length = 0;
        [...document.querySelectorAll('#settings-panel .segmented')].pop().querySelectorAll('button')[i % 3].click();
        await new Promise((r) => setTimeout(r, 250));
        const { ctx, at } = window.__notes[0] ?? {};
        return { playing: ctx?.state === 'running' && ctx.currentTime > at, scene: window.__DEBUG__.audio.effectsOutput().ctx.state };
      }, i));
    }
    check('Settings over the opening: each choice is heard as it is pressed, and the scene still waits', pressed.every((p) => p.playing && p.scene === 'suspended'), JSON.stringify(pressed[0]));
    await page.keyboard.press('KeyO');
    check('and the sound the panel had for itself goes with it', await wait(page, () => window.__notes[0]?.ctx.state === 'closed' && window.__DEBUG__.audio.running(), undefined, 5000));
    await page.done();
  },

  async over() {
    const page = await open('newGame=1&coach=off', {
      before: (p) => p.addInitScript(() => {
        window.__cut = 0;
        const { disconnect } = AudioNode.prototype;
        AudioNode.prototype.disconnect = function (...to) { if (this.context.state === 'suspended') window.__cut++; return disconnect.apply(this, to); };
      }),
      ready: () => window.__DEBUG__?.flow.state === 'intro' && !window.__DEBUG__.flow.isTransitioning(),
    });
    await page.mouse.click(300, 100);
    const white = await wait(page, () => window.__DEBUG__.engine.getCurrentScene().onWhite === true, undefined, 60000);
    await page.keyboard.press('KeyO');
    const held = await wait(page, () => window.__DEBUG__.audio.effectsOutput().ctx.state === 'suspended');
    await page.evaluate(() => (window.__cut = 0));
    await page.waitForTimeout(9000);
    const cut = await page.evaluate(() => window.__cut);
    check('Settings left open over the opening: the sounds waiting under it are all still there after it', white && held && cut === 0, `${cut} taken away`);
    await page.done();
  },

  async away() {
    const page = await open('newGame=1&coach=off', { ready: () => window.__DEBUG__?.flow.state === 'intro' && !window.__DEBUG__.flow.isTransitioning() });
    const [before, hidden, after] = await page.evaluate(async () => {
      const { ctx } = window.__DEBUG__.audio.effectsOutput();
      await ctx.resume();
      const states = [ctx.state];
      for (const away of [true, false]) {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => away });
        document.dispatchEvent(new Event('visibilitychange'));
        await new Promise((r) => setTimeout(r, 500));
        states.push(ctx.state);
      }
      return states;
    });
    check('another tab in front before anything was pressed in the opening: its sound stops, and goes on again after', before === 'running' && hidden === 'suspended' && after === 'running', `${before}, ${hidden}, ${after}`);
    await page.done();
  },

  async unheard() {
    const context = await browser.newContext({ viewport: { width: 640, height: 360 } });
    const page = await context.newPage();
    const there = page.waitForEvent('console', { predicate: (m) => m.text().startsWith('there '), timeout: 90000 });
    await page.addInitScript(() => {
      const p = WebGL2RenderingContext.prototype;
      for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'generateMipmap', 'blitFramebuffer']) p[n] = () => {};
      let waiting = 0;
      const { stop } = AudioScheduledSourceNode.prototype;
      AudioScheduledSourceNode.prototype.stop = function (at) { if (this.context.state !== 'running') waiting++; return stop.call(this, at); };
      const timer = setInterval(() => {
        const D = window.__DEBUG__;
        if (D?.flow.state !== 'intro' || !(D.engine.getCurrentScene()?.elapsed > 7.5)) return;
        clearInterval(timer);
        console.log(`there ${waiting}`);
      }, 50);
    });
    await page.goto(`${BASE}?newGame=1&coach=off&tier=${tier}&seed=7`, { waitUntil: 'domcontentloaded' });
    const waiting = Number((await there).text().slice(6));
    check('the opening watched before the first click: what was not heard is not all heard at that click', waiting === 0, `${waiting} sounds waiting`);
    await context.close();
  },

  /** The mouse taken up and down the title's menu before the first click, which is what turns the sound on. */
  async title() {
    const context = await browser.newContext({ viewport: { width: 1024, height: 576 } });
    const page = await context.newPage();
    await logNotes(page);
    // Told by the page itself: to be asked anything by a tool counts as a click with the browser.
    const menu = page.waitForEvent('console', { predicate: (m) => m.text().startsWith('menu '), timeout: 60000 });
    await page.addInitScript(() => {
      const timer = setInterval(() => {
        const buttons = [...document.querySelectorAll('.revealed button')].filter((b) => !b.disabled);
        if (!buttons.length) return;
        clearInterval(timer);
        console.log('menu ' + JSON.stringify(buttons.map((b) => b.getBoundingClientRect()).map((r) => [r.x + r.width / 2, r.y + r.height / 2])));
      }, 50);
      window.addEventListener('pointerdown', () => { window.__waiting = window.__notes.filter((n) => n.ctx.state !== 'running').length; }, { capture: true, once: true });
    });
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    const places = JSON.parse((await menu).text().slice(5));
    for (let i = 0; i < 12; i++) {
      await page.mouse.move(...places[i % places.length]);
      await page.waitForTimeout(80);
    }
    await page.mouse.move(980, 300);
    await page.mouse.down();
    await page.mouse.up();
    const waiting = await page.evaluate(() => window.__waiting);
    check('the title\'s menu passed over before the first click: no ticks wait to go off with it', waiting === 0, `${waiting} waiting`);
    await context.close();
  },

  /** The tab hidden with the ship's music on, which plays its notes by a timer of its own. */
  async notes() {
    const page = await open('beat=doorA&coach=off', { before: logNotes });
    await page.mouse.click(300, 180);
    await wait(page, () => window.__DEBUG__.audio.running() && window.__DEBUG__.music.state().bed !== null);
    const booked = await page.evaluate(async () => {
      const look = (hidden) => { Object.defineProperty(document, 'hidden', { get: () => hidden, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); };
      look(true);
      await new Promise((r) => setTimeout(r, 300));
      window.__notes.length = 0;
      // The longest the music leaves between two notes is nine seconds.
      await new Promise((r) => setTimeout(r, 10000));
      const n = window.__notes.length;
      look(false);
      return n;
    });
    check('in a hidden tab the music saves up no notes to play all together on coming back', booked === 0, `${booked} in ten seconds`);
    check('and it goes on once the tab is back', await wait(page, () => window.__notes.length > 0 && window.__DEBUG__.audio.running(), undefined, 12000));
    await page.done();
  },

  /** A level picked with a save loaded, which reloads the page, and then the browser's Back button. */
  async back() {
    // Playwright switches off the memory browsers keep the page before in: on, as a player has it.
    const own = await chromium.launch({ ...LAUNCH, ignoreDefaultArgs: ['--disable-back-forward-cache'] });
    const page = await open('coach=off', { on: own, ready: onTitle, before: (page) => page.addInitScript(() => { localStorage.setItem('kethra_levels_v1', '2'); localStorage.setItem('kethra_save_v3_ship', '{"flags":{}}'); }) });
    await page.evaluate(() => { window.__left = true; addEventListener('pageshow', (e) => { if (e.persisted) sessionStorage.setItem('__kept', '1'); }); });
    await page.getByRole('button', { name: 'Levels' }).click();
    await page.locator('.level-pick[data-level="1"]').click();
    // Back skips a page nobody has touched, so the new one is clicked once.
    await wait(page, () => !window.__left && !!window.__DEBUG__, undefined, 40000);
    await page.mouse.click(320, 180);
    await page.goBack({ waitUntil: 'commit' });
    const title = await wait(page, () => !!document.querySelector('.title-screen.revealed .title-btn:not(:disabled)'), undefined, 25000);
    const kept = await page.evaluate(() => sessionStorage.getItem('__kept') === '1');
    check('Back from a level picked on the title shows the title, with its menu', title && kept, `${title ? 'menu' : 'no menu'}, ${kept ? 'the page came out of memory' : 'the page was not kept: nothing was tested'}`);
    await own.close();
  },

  /** The game's own code lost on the way, just after the page itself arrived. */
  async code() {
    const page = await open('coach=off', { before: (page) => page.route(/assets\/boot-/, (r) => r.abort()), ready: () => !!document.querySelector('script') });
    const said = await wait(page, () => /load/.test(document.body.innerText) && document.activeElement?.tagName === 'BUTTON', undefined, 5000);
    check('the game not arriving is said on the screen, and is no unhandled error', said && page.errors.length === 0, `${said ? 'said' : 'a blank page'}; ${page.errors[0] ?? 'no errors'}`);
    await page.unroute(/assets\/boot-/);
    if (said) await page.keyboard.press('Enter');
    check('and its button starts the game once it can be had', said && (await wait(page, onTitle, undefined, 40000)));
    await page.done();
  },

  /** Settings closed, and the next key pressed before its picture has gone. */
  async keys() {
    const page = await open('coach=off', { ready: onTitle });
    await page.keyboard.press('KeyO');
    await wait(page, () => document.activeElement?.type === 'range');
    const r = await page.evaluate(() => {
      const volume = document.activeElement;
      dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyO', key: 'o' }));
      return { still: document.activeElement === volume && volume.isConnected, open: !!document.querySelector('.panel-overlay.visible') };
    });
    check('Settings closed lets go of the keys at once: an arrow key is not still for its volume', !r.open && !r.still, JSON.stringify(r));
    await page.done();
  },

  /** The title's menu from the keyboard, after something else has had the focus. */
  async lit() {
    const page = await open('coach=off', { ready: onTitle, width: 1280, height: 720 });
    const lit = () => page.evaluate(() => document.querySelector('.title-btn.is-selected .tb-label')?.textContent);
    const opened = () => wait(page, () => !!document.querySelector('.panel-overlay.visible .controls-list'), undefined, 1500);
    const closed = async () => { await page.keyboard.press('Escape'); await wait(page, () => !document.querySelector('.panel-overlay.visible')); };
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('KeyO');
    await wait(page, () => !!document.querySelector('.panel-overlay.visible #settings-panel'));
    await closed();
    const was = await lit();
    await page.keyboard.press('Enter');
    check('Settings opened with its key on the title and closed: Enter still picks the lit button', was === 'Controls' && (await opened()), was);
    await closed();
    await page.mouse.click(900, 200);
    await page.keyboard.press('Space');
    check('and so does Space after a click on the sky', (await lit()) === 'Controls' && (await opened()));
    await page.done();
  },

  /** The key that opens the level select, held a moment too long. */
  async held() {
    const page = await open('coach=off', { ready: onTitle, width: 1280, height: 720, before: (page) => page.addInitScript(() => { localStorage.setItem('kethra_levels_v1', '3'); localStorage.setItem('kethra_save_v3_ship', '{"flags":{}}'); }) });
    for (const [key, sky] of [['Enter', false], ['Enter', true], ['Space', true]]) {
      await page.keyboard.press('Home');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      if (sky) await page.mouse.click(900, 200);
      for (let i = 0; i < 5; i++) await page.keyboard.down(key);
      await page.keyboard.up(key);
      await page.waitForTimeout(200);
      const r = await page.evaluate(() => ({ levels: !!document.querySelector('.panel-overlay.visible .title-levels'), leaving: !document.querySelector('.title-screen') || document.querySelector('.title-screen').classList.contains('leaving') }));
      check(`${key} held on Levels${sky ? ' after a click on the sky' : ''} opens the list, and picks no level from it`, r.levels && !r.leaving, JSON.stringify(r));
      if (r.leaving) break;
      await page.keyboard.press('Escape');
      await wait(page, () => !document.querySelector('.panel-overlay.visible'));
    }
    await page.done();
  },

  /** N, the sound's key, with Settings open and the focus where it puts it. */
  async mute() {
    const page = await open('coach=off', { ready: onTitle });
    const muted = () => page.evaluate(() => document.querySelector('.sound-button').classList.contains('muted'));
    await page.keyboard.press('KeyO');
    await wait(page, () => document.activeElement?.type === 'range');
    const was = await muted();
    await page.keyboard.press('KeyN');
    check('N switches the sound with Settings open and the focus on a slider', !was && (await muted()));
    await page.done();
  },

  /** A choice made at the bottom of Settings, in a window it has to scroll in. */
  async settings() {
    const page = await open('coach=off', { ready: onTitle });
    await page.keyboard.press('KeyO');
    const large = page.locator('#settings-panel button', { hasText: /^Large$/ });
    await large.scrollIntoViewIfNeeded();
    const at = () => page.evaluate(() => ({ scroll: Math.round(document.querySelector('#settings-panel').scrollTop), focus: document.activeElement.textContent.trim().slice(0, 12) }));
    const before = await at();
    await large.click();
    await page.waitForTimeout(500);
    const picked = await at();
    check('a choice made low down in Settings leaves it scrolled there, with the focus on the choice', before.scroll > 100 && picked.scroll >= before.scroll && picked.focus === 'Large', JSON.stringify([before, picked]));
    await page.locator('.sound-button').click();
    await page.waitForTimeout(300);
    const after = await at();
    check('and so does the speaker in the corner', picked.scroll > 100 && after.scroll === picked.scroll, JSON.stringify(after));
    await page.done();
  },

  /** The title in a window too low for it: a small laptop zoomed in to 200 %, a phone on its side. */
  async low() {
    const page = await open('coach=off', { ready: onTitle, width: 844, height: 390 });
    const name = () => page.evaluate(() => Math.round(document.querySelector('.ts-title').getBoundingClientRect().height));
    const last = () => page.evaluate(() => { const r = [...document.querySelectorAll('.title-btn')].pop().getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), window: innerHeight }; });
    const [side, all] = [await name(), await last()];
    check('the title 390 px high: the name is whole, over all five buttons', side >= 34 && all.bottom <= all.window, `the name ${side} px high, the last button to ${all.bottom}`);
    await page.setViewportSize({ width: 683, height: 325 });
    await page.mouse.move(450, 200);
    await page.mouse.wheel(0, 400);
    const wheel = await wait(page, () => [...document.querySelectorAll('.title-btn')].pop().getBoundingClientRect().bottom <= innerHeight + 1, undefined, 2000);
    check('and 325 px high it scrolls to the last button, the pointer over the sky', wheel && (await name()) >= 34, JSON.stringify(await last()));
    await page.keyboard.press('Home');
    await page.evaluate(() => (document.querySelector('.title-screen').scrollTop = 0));
    await page.keyboard.press('End');
    const end = await last();
    check('which the keyboard brings into view too', end.bottom <= end.window + 1 && end.top >= 0, JSON.stringify(end));
    await page.done();
  },

  async wipe() {
    const page = await open('beat=doorA&coach=off');
    await page.addStyleTag({ content: 'body * { visibility: hidden } #app > canvas, .scan-wipe, .scan-cover { visibility: visible }' });
    await page.evaluate(() => {
      const { animate } = Element.prototype;
      Element.prototype.animate = function (...given) {
        const made = animate.apply(this, given);
        if (this.classList.contains('scan-cover')) {
          made.pause();
          window.__cover = made;
        }
        return made;
      };
      void window.__DEBUG__.flow.restartCheckpoint();
    });
    const colours = async () => {
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => {
        const { engine } = window.__DEBUG__;
        engine.stop();
        const gl = engine.renderer.getContext();
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.disable(gl.SCISSOR_TEST);
        gl.clearColor(1, 0, 1, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        done();
      })));
      await page.waitForTimeout(300);
      const shot = (await page.screenshot()).toString('base64');
      return page.evaluate(async (shot) => {
        const image = new Image();
        image.src = `data:image/png;base64,${shot}`;
        await image.decode();
        const g = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d');
        g.drawImage(image, 0, 0);
        return [...Array(image.height).keys()].map((y) => g.getImageData(image.width / 2, y, 1, 1).data.slice(0, 3).join());
      }, shot);
    };
    for (const [dir, at, rest] of [['out', 0.7, '7,8,10'], ['in', 0.2, '255,0,255']]) {
      const caught = await wait(page, () => !!window.__cover, undefined, 60000);
      const edge = await page.evaluate(([dir, at]) => {
        window.__cover.currentTime = window.__cover.effect.getComputedTiming().duration * at;
        const box = document.querySelector('.scan-cover').getBoundingClientRect();
        return dir === 'out' ? box.bottom : box.top;
      }, [dir, at]);
      const seen = await colours();
      const wrong = seen.flatMap((c, y) => (Math.abs(y - edge) > 4 && (c === '255,0,255') !== (dir === 'out' ? y > edge : y < edge) ? [y] : []));
      check(dir === 'out' ? 'the wipe to black hides what it has passed, and nothing below it' : 'the wipe from black shows what it has passed, and nothing below it', caught && edge > 60 && edge < 300 && !wrong.length, `its edge at ${Math.round(edge)} of ${seen.length}, wrong on ${wrong.length ? `${wrong[0]} to ${wrong.at(-1)}` : 'no row'}`);
      await page.evaluate(() => {
        window.__cover.finish();
        window.__cover = null;
      });
      const after = [...new Set(await colours())];
      check(dir === 'out' ? 'and ends on one flat black' : 'and ends on the whole picture', after.join(' ') === rest, after.slice(0, 4).join(' '));
      await page.evaluate(() => window.__DEBUG__.engine.start());
    }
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
