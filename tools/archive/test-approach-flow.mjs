// The flight to Kethra as it is played (src/ship/approach, DECISIONS D-59), in the running game with real
// keys and a real mouse. Where tools/test-approach.mjs proves the rules, this flies them:
//
//   1. from the seat in the Flight Bay to Kethra on the arrow keys and WASD, Kethra growing and the distance
//      falling all the way; and what follows it: the save, the level's end, the ship as it was left, the Bridge;
//   2. sitting still: a hit and all that answers it, ORION's guidance offered and used, the ship lost, and
//      the flight begun again by key, by click and by the button; then what the record says of it afterwards;
//   3. the captured mouse and the free cursor, keys and mouse together, Esc, and "Restart from checkpoint"
//      out of the flight; then with other numbers in the table than the ones it comes with;
//   4. with reduced motion on; how loud a hit is; the display at every window and text size; and nothing of the
//      game it replaced anywhere in the build's own words.
//   5. the ship put aside and brought back: its shadows, its size, a lost graphics context. (Slow: Balanced.)
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-approach-flow.mjs [--only=1,2] [--software-gl] [--shots=<folder>]
//
// It fails on any console error or warning. --software-gl is for a machine with no GPU (Chrome's
// SwiftShader): it draws a sixteenth of the pixels, so the game keeps time, and leaves out the two warnings
// that renderer raises on every page of the game.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { APPROACH } from '../src/content/tuning.ts';
import { STRINGS } from '../src/content/strings.ts';
import { SEATS } from '../src/ship/interior/shipLayout.ts';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? d;
const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const ONLY = opt('only', '1,2,3,4,5').split(',').map(Number);
const SOFTWARE_GL = args.includes('--software-gl');
const SHOTS = opt('shots', null);
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const SAVE = 'kethra_save_v3_ship';
const SETTINGS = 'kethra_settings_v2';
const VIEW = { width: 1280, height: 720 };

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
  return ok;
};

const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required'],
});
const errors = [];
const SOFTWARE_NOISE = /KHR_parallel_shader_compile|GPU stall due to ReadPixels/;
/** What the page says when its graphics context is taken away on purpose (part 5). */
let expectLoss = false;
const LOSS_NOISE = /context lost|Context Lost|context restored|Context Restored|CONTEXT_LOST_WEBGL|does not belong to this context/;

/** A page of its own: nothing saved, `settings` as the player would have left them. */
async function newPage(settings = null) {
  const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: SOFTWARE_GL ? 0.25 : 1 });
  if (settings) await context.addInitScript(([key, value]) => localStorage.setItem(key, value), [SETTINGS, JSON.stringify(settings)]);
  // Every sound the game starts, counted: the effects are made of short sources (audio/shipSounds.ts). And how
  // loud the last third of a second was, of what a laptop's speakers can play (over 300 Hz).
  await context.addInitScript(() => {
    window.__sounds = 0;
    const { connect } = AudioNode.prototype;
    let ear = null;
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to === this.context.destination && this.context instanceof AudioContext) {
        const small = new BiquadFilterNode(this.context, { type: 'highpass', frequency: 300 });
        ear = new AnalyserNode(this.context, { fftSize: 16384 });
        connect.call(small, ear);
        connect.call(this, small);
      }
      return connect.call(this, to, ...rest);
    };
    window.__loud = () => {
      const heard = new Float32Array(ear?.fftSize ?? 1);
      ear?.getFloatTimeDomainData(heard);
      return Math.sqrt(heard.reduce((sum, v) => sum + v * v, 0) / heard.length);
    };
    for (const kind of [window.OscillatorNode, window.AudioBufferSourceNode]) {
      const start = kind.prototype.start;
      kind.prototype.start = function (...rest) {
        window.__sounds++;
        return start.apply(this, rest);
      };
    }
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return;
    if (SOFTWARE_GL && SOFTWARE_NOISE.test(m.text())) return;
    if (expectLoss && LOSS_NOISE.test(m.text())) return;
    errors.push(m.text());
  });
  return page;
}
const shot = async (page, name) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};
const ABOARD = () => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning() && window.__DEBUG__.flow.director?.free === true;
const FLYING = () => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ApproachScene' && !window.__DEBUG__.flow.isTransitioning();
const until = async (page, what, test, seconds = 60, arg) => {
  try {
    await page.waitForFunction(test, arg, { timeout: seconds * 1000, polling: 60 });
    return true;
  } catch {
    return check(`(waited ${seconds} s for ${what})`, false);
  }
};
const aboard = async (page, query) => {
  await page.goto(`${BASE}?${query}&coach=off`, { waitUntil: 'domcontentloaded' });
  await until(page, 'the ship', ABOARD, 240);
};
/** Straight into the flight from its seat, the walk to it left out. */
const intoTheFlight = async (page, query = 'beat=flightSeat&tier=low&seed=11') => {
  await aboard(page, query);
  await page.evaluate(() => void window.__DEBUG__.flow.director.takeFlightSeat());
  await until(page, 'the flight', FLYING, 240);
};
/** The flight as it stands. */
const flight = (page) =>
  page.evaluate(() => {
    const { engine, gameState } = window.__DEBUG__;
    const s = engine.getCurrentScene();
    if (s.kind !== 'ApproachScene') return { kind: s.kind };
    const { sim } = s;
    const gap = sim.nextGap();
    const seen = (sel) => {
      const e = document.querySelector(sel);
      const c = e && getComputedStyle(e);
      return !!e && Number(c.opacity) > 0.5 && c.visibility === 'visible' && e.getBoundingClientRect().width > 0;
    };
    const at = s.kethra.group.position.distanceTo(s.camera.position);
    return {
      kind: s.kind, phase: sim.phase, x: sim.x, y: sim.y, vx: sim.vx, vy: sim.vy, progress: sim.progress, hull: sim.hull, hits: sim.hits, restarts: sim.restarts, time: sim.time, phaseTime: sim.phaseTime,
      safe: sim.safeLeft, mayRetry: sim.mayRetry, gap: gap && { x: gap.x, y: gap.y, z: gap.z }, speed: sim.speed, pointing: s.input.point, guide: s.guide, rings: s.gapRings.filter((r) => r.visible).length, danger: s.danger.visible,
      kethra: (2 * Math.asin(s.kethra.radius / at) * 180) / Math.PI, record: structuredClone(gameState.data.performance.approach),
      distance: Number(document.querySelector('.approach-distance b')?.textContent.replace(/\D/g, '') ?? NaN), pips: document.querySelectorAll('.approach-pips .pip.on').length,
      hurt: Number(document.querySelector('.approach-hurt')?.style.opacity || 0), lost: seen('.approach-lost'), retry: seen('.approach-retry'), brief: seen('.approach-brief') && document.querySelector('.approach-brief').textContent, note: seen('.approach-note') && document.querySelector('.approach-note').textContent,
      offered: !!document.querySelector('.approach-guide.offered'), low: !!document.querySelector('.approach-hud.hull-low'), sounds: window.__sounds, reached: seen('.approach-reached'),
    };
  });

/** Puts a rock right in front of the ship, or, `beside` metres clear of it, with nothing else able to hit it. */
const meet = (page, beside = null) =>
  page.evaluate(([beside, { SHIP, ROCK_HIT }]) => {
    const { sim } = window.__DEBUG__.engine.getCurrentScene();
    sim.safeLeft = beside === null ? 0 : 60;
    const off = beside === null ? 0 : SHIP.HALF_WIDTH + SHIP.RADIUS + 3 * ROCK_HIT + beside;
    Object.assign(sim.rocks[0], { alive: true, x: sim.x + off, y: sim.y, z: 3, vx: 0, vy: 0, radius: 3, struck: false, passed: false });
  }, [beside, APPROACH]);

/** Flies from gap to gap by holding real keys, until `stop` says so. `keys` are left, right, up and down. */
async function flyByKeys(page, keys, stop, each = null) {
  const held = new Set();
  const hold = async (key, on) => {
    if (on === held.has(key)) return;
    if (on) held.add(key);
    else held.delete(key);
    await (on ? page.keyboard.down(key) : page.keyboard.up(key));
  };
  const [left, right, up, down] = keys;
  let s = await flight(page);
  while (s.kind === 'ApproachScene' && !stop(s)) {
    const dx = (s.gap?.x ?? s.x) - s.x;
    const dy = (s.gap?.y ?? s.y) - s.y;
    await hold(right, dx > 1.1);
    await hold(left, dx < -1.1);
    await hold(up, dy > 0.9);
    await hold(down, dy < -0.9);
    each?.(s);
    s = await flight(page);
  }
  for (const key of [...held]) await hold(key, false);
  return s;
}
const ARROWS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
const WASD = ['KeyA', 'KeyD', 'KeyW', 'KeyS'];

const parts = {
  // -------------------------------------------------------------------------------- 1
  async 1() {
    console.log('\n1 · From the seat to Kethra, and what comes after');
    const page = await newPage();
    await aboard(page, 'beat=flightSeat&tier=low&seed=11');
    check('the objective is the seat', (await page.locator('#objective-text').textContent()) === STRINGS['objective.flight.seat']);
    // Across the bay to the seat, and E.
    const near = () => page.evaluate(({ x, z }) => { const p = window.__DEBUG__.engine.getCurrentScene().player.rig.position; return Math.hypot(p.x - x, p.z - z); }, SEATS.turret);
    await page.keyboard.down('KeyW');
    await until(page, 'the seat’s prompt', () => /flight seat/.test(document.querySelector('#interact-prompt.visible')?.textContent ?? ''), 20);
    await page.keyboard.up('KeyW');
    check('E is offered at the seat', (await near()) < 3.5, await page.locator('#interact-prompt').textContent());
    await shot(page, '1-seat');
    await page.evaluate(() => { window.__ship = window.__DEBUG__.engine.getCurrentScene(); window.__director = window.__DEBUG__.flow.director; });
    /** How bright the screen beside the seat is, by its own colour and glow. */
    const warned = () => page.evaluate(() => { const { color, emissiveIntensity } = window.__ship.scene.getObjectByName('proximity-screen').material; return color.r + color.g + color.b + emissiveIntensity; });
    check('the screen beside the seat warns of the rocks', (await warned()) > 3);
    await page.keyboard.press('KeyE');
    await until(page, 'the flight', FLYING, 240);

    let s = await flight(page);
    check('the view goes outside, to the flight', s.kind === 'ApproachScene' && (s.phase === 'intro' || s.phase === 'flight'));
    check('the ship flown is the title screen’s, and there is only the one', await page.evaluate(() => {
      const names = [];
      window.__DEBUG__.engine.getCurrentScene().scene.traverse((o) => { if (o.name === 'title-ship-hull') names.push(o.name); });
      return names.length === 1;
    }));
    check('it says what to do before the first rock: dodge them, and reach the planet Kethra', s.brief === STRINGS['approach.brief'] && /Dodge the rocks/.test(s.brief) && /planet Kethra/.test(s.brief), s.brief);
    check(`the distance left starts at ${APPROACH.DISTANCE_KM.toLocaleString('en-US')} km, with a whole hull`, Math.abs(s.distance - APPROACH.DISTANCE_KM) < 4000 && s.pips === APPROACH.HITS, `${s.distance} km, ${s.pips} of ${APPROACH.HITS}`);
    check('the room’s own display is away: the crosshair, the prompt, the map', await page.evaluate(() => document.querySelector('#crosshair').classList.contains('hidden') && !document.querySelector('#interact-prompt.visible') && !document.querySelector('.look-prompt.visible') && getComputedStyle(document.querySelector('#status-bar')).opacity === '0'));
    await shot(page, '1-brief');

    await until(page, 'setting off', () => window.__DEBUG__.engine.getCurrentScene().sim.phase === 'flight', 30);
    check('and then how to steer', await until(page, 'the second line', (how) => document.querySelector('.approach-brief.visible')?.textContent === how, 5, STRINGS['approach.brief.how']) && /mouse[^]*W A S D[^]*arrow keys/.test(STRINGS['approach.brief.how']));

    // Each key, by itself.
    for (const [keys, name] of [[ARROWS, 'arrow keys'], [WASD, 'W A S D']]) {
      const moved = [];
      for (const key of keys) {
        const from = await flight(page);
        await page.keyboard.down(key);
        await page.waitForTimeout(160);
        const to = await flight(page);
        await page.keyboard.up(key);
        moved.push([to.vx, to.vy, from.phase]);
      }
      check(`the ${name} push it left, right, up and down`, moved[0][0] < -2 && moved[1][0] > 2 && moved[2][1] > 2 && moved[3][1] < -2, moved.map(([x, y]) => `${x.toFixed(0)},${y.toFixed(0)}`).join('  '));
    }
    // To Kethra, half the way on the arrows and half on WASD. What the first few seconds of trying the keys cost does not matter.
    const log = [];
    const note = (v) => log.push([v.progress, v.kethra, v.distance, v.hits]);
    await flyByKeys(page, ARROWS, (v) => v.progress > 0.5 || v.phase === 'arrived', note);
    await shot(page, '1-half-way');
    s = await flyByKeys(page, WASD, (v) => v.phase === 'arrived' || v.progress > 0.97, note);
    await shot(page, '1-nearly');
    s = await flyByKeys(page, WASD, (v) => v.phase === 'arrived', note);
    check('real keys fly it to Kethra on the first try', s.phase === 'arrived' && s.restarts === 0, `${s.hits} hits`);
    const grew = log.every((v, i) => i === 0 || v[1] >= log[i - 1][1] - 1e-3);
    const fell = log.every((v, i) => i === 0 || v[2] <= log[i - 1][2]);
    check('Kethra is ahead from the start and grows all the way', grew && log[0][1] > 4 && log[0][1] < 12 && log.at(-1)[1] > 70, `${log[0][1].toFixed(1)} degrees across at the start, ${log.at(-1)[1].toFixed(0)} at the end`);
    check('and the distance left only falls, to nothing', fell && log.at(-1)[2] < 3000, `${log[0][2]} to ${log.at(-1)[2]} km, ${log.length} looks`);

    // Reached.
    const reached = await page.evaluate((key) => ({ saved: JSON.parse(localStorage.getItem(key)).flags.includes('hull_clear'), cinematic: document.body.classList.contains('conducting') }), SAVE);
    check('the checkpoint is saved the moment Kethra is reached, not after the last look at it', reached.saved);
    // It comes up with the star, 2.7 s of the game's own time on (D-62): on a machine that draws a frame or two a second, a while.
    const clear = await until(page, 'its name', () => Number(getComputedStyle(document.querySelector('.approach-reached')).opacity) > 0.9 && Number(getComputedStyle(document.querySelector('.approach-top')).opacity) < 0.1, 60);
    s = await flight(page);
    check('its name comes up, and the working display goes', clear && s.reached && reached.cinematic);
    await page.keyboard.press('Escape');
    check('no menu over it', !(await page.locator('#pause-panel').isVisible().catch(() => false)));
    await page.waitForTimeout(1500);
    await shot(page, '1-kethra');
    const mistakes = s.record.mistakes;

    // And after: the same ship, the level's end, up out of the seat, the next thing to do.
    await until(page, 'the ship again', () => window.__DEBUG__.engine.getCurrentScene()?.kind === 'ShipInteriorScene', 60);
    const back = await page.evaluate(() => ({ same: window.__DEBUG__.engine.getCurrentScene() === window.__ship && window.__DEBUG__.flow.director === window.__director, aside: window.__DEBUG__.engine.aside, hud: document.querySelectorAll('.approach-hud').length, flying: document.body.classList.contains('flying'), kethra: (({ visible, parent }) => visible && parent.visible && window.__ship.sky.group.visible)(window.__ship.sky.group.getObjectByName('kethra-outside')) }));
    check('the player is back aboard the same ship, as it was left', back.same && back.aside === null);
    check('nothing of the flight’s display is left behind', back.hud === 0 && !back.flying);
    check('and Kethra is outside the glass', back.kethra);
    check('with no more rocks to warn of, the screen is dark', (await warned()) === 0);
    await until(page, 'the level’s end', () => window.__DEBUG__.flow.levelCard.showing === 'LEVEL 2 · COMPLETE', 20);
    await shot(page, '1-back');
    await until(page, 'control', ABOARD, 60);
    const after = await page.evaluate(() => ({ beat: window.__DEBUG__.flow.director.beat, objective: document.querySelector('#objective-text').textContent, state: window.__DEBUG__.flow.state, record: window.__DEBUG__.gameState.data.performance.approach, engineering: window.__DEBUG__.gameState.data.attributes.engineering }));
    check('the story goes on as it did: the Bridge is next', after.beat === 'doorB' && after.objective === STRINGS['objective.door.other'] && after.state === 'ship', after.objective);
    check('the record has the flight solved, with a mistake for each hit', after.record.solved && after.record.mistakes === mistakes && after.record.hintsUsed.length === 0, JSON.stringify(after.record));
    check('and it taught what it teaches', after.engineering === 3, `Engineering ${after.engineering}`);
    await until(page, 'Level 3’s card', () => /^LEVEL 3/.test(window.__DEBUG__.flow.levelCard.showing ?? ''), 30);
    const stood = await near();
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(900);
    await page.keyboard.up('KeyW');
    check('and the player walks away from the seat', (await near()) > stood + 0.8, `${stood.toFixed(1)} to ${(await near()).toFixed(1)} m`);
    await shot(page, '1-level-3');

    // Continue, from the save.
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.locator('button', { hasText: STRINGS['title.continue'] }).first().click({ timeout: 60000 });
    await until(page, 'the ship, from the save', ABOARD, 240);
    const resumed = await page.evaluate(() => ({ beat: window.__DEBUG__.flow.director.beat, kethra: window.__DEBUG__.engine.getCurrentScene().sky.group.getObjectByName('kethra-outside').visible }));
    check('Continue resumes past the flight, with Kethra outside', resumed.beat === 'doorB' && resumed.kethra);

    // Kethra hangs to port of the halls by the Flight Bay, and their walls and doors meet with a hair between them.
    // From each of these places, looking to port or a turn aft of it (degrees) at three heights, and none with a way
    // to look out through glass, the view is drawn with it and without. (Not at exactly 45 degrees: there the
    // software renderer drops a floor whose diagonal runs through the eye.)
    const through = await page.evaluate((spots) => {
      const { engine } = window.__DEBUG__;
      const s = engine.getCurrentScene();
      const { renderer } = engine;
      engine.setPaused(true);
      const kethra = s.scene.getObjectByName('kethra-outside');
      const target = engine.postFx.composer.renderTarget1.clone();
      target.texture.type = 1009;
      target.samples = 0;
      target.setSize(512, 512);
      const draw = (shown) => {
        kethra.visible = shown;
        const seen = new Uint8Array(512 * 512 * 4);
        renderer.setRenderTarget(target);
        renderer.clear();
        renderer.render(s.scene, s.camera);
        renderer.readRenderTargetPixels(target, 0, 0, 512, 512, seen);
        renderer.setRenderTarget(null);
        return seen;
      };
      s.camera.fov = 95;
      s.camera.aspect = 1;
      s.camera.updateProjectionMatrix();
      const out = [];
      for (const [x, z, yaw = 90] of spots) {
        for (const eye of [1.1, 1.7, 2.4]) {
          s.player.rig.position.set(x, 0, z);
          s.player.rig.rotation.set(0, (yaw * Math.PI) / 180, 0);
          s.camera.position.set(0, eye, 0);
          s.camera.rotation.set(0, 0, 0);
          s.scene.updateMatrixWorld(true);
          s.cullBySight();
          s.sky.update(s.camera);
          s.scene.updateMatrixWorld(true);
          const [a, b] = [draw(true), draw(false)];
          let differ = 0;
          for (let p = 0; p < a.length; p += 4) if (Math.abs(a[p] - b[p]) + Math.abs(a[p + 1] - b[p + 1]) + Math.abs(a[p + 2] - b[p + 2]) > 24) differ++;
          out.push({ at: `${x}, ${z} from ${eye} m`, differ, sky: s.sky.group.visible });
        }
      }
      target.dispose();
      return out;
    }, [[-11.4, 3.5], [-13.6, 3.6], [-16.8, 3.6], [-20, 2], [-21.6, 2], [-26.4, 2], [-28, 2], [-26.4, 14], [-28, 14], [-30, 14], [-15.2, 6, 134], [-13.8, 6.4, 134], [-15.2, 36.4, 134], [-13.8, 46, 46], [-14, 54.6, 46]]);
    const worst = through.reduce((a, b) => (b.differ > a.differ ? b : a));
    check('Kethra shows through no seam of the halls and the hold', through.some((v) => v.sky) && worst.differ <= 8, `${worst.differ} pixels of 262,144 at the most, at ${worst.at}`);
    await page.context().close();
  },

  // -------------------------------------------------------------------------------- 2
  async 2() {
    console.log('\n2 · Hit, helped, lost and begun again');
    const page = await newPage();
    await intoTheFlight(page);
    let s = await flight(page);
    const quiet = s.sounds;
    check('nothing is marked against the player yet', s.record.mistakes === 0 && s.hits === 0);
    // Watch the camera as the hit comes: how far each frame's view is from the one it would have without a shake.
    await page.evaluate(() => {
      const scene = window.__DEBUG__.engine.getCurrentScene();
      const place = scene.placeCamera;
      window.__shake = 0;
      scene.placeCamera = function (...a) {
        place.apply(this, a);
        window.__shake = Math.max(window.__shake, this.camera.position.distanceTo(this.eye));
      };
    });
    await until(page, 'the rock that is coming to be marked', () => window.__DEBUG__.engine.getCurrentScene().danger.visible, 60);
    check('the rock that will hit the ship is marked before it does', (await flight(page)).hits === 0);
    await shot(page, '2-marked');
    await until(page, 'a hit', () => window.__DEBUG__.engine.getCurrentScene().sim.hits === 1, 60);
    s = await flight(page);
    check('sitting still gets the ship hit: one mark off the hull, on the display too', s.hull === APPROACH.HITS - 1 && s.pips === APPROACH.HITS - 1);
    check('it is counted as a mistake', s.record.mistakes === 1);
    await shot(page, '2-hit');
    await page.waitForTimeout(250);
    const felt = await page.evaluate(() => ({ shake: window.__shake, sounds: window.__sounds }));
    check('the view flashes red', s.hurt > 0.2, `opacity ${s.hurt}`);
    check('the view shakes', felt.shake > 0.05, `${felt.shake.toFixed(2)} m`);
    check('and it is heard', felt.sounds > quiet, `${felt.sounds - quiet} sounds since`);
    await until(page, 'the red to fade', () => Number(document.querySelector('.approach-hurt').style.opacity) === 0, 20);

    await until(page, 'the hits it takes', (n) => window.__DEBUG__.engine.getCurrentScene().sim.hits >= n, 60, APPROACH.OFFER_AFTER_HITS);
    await until(page, 'the offer', () => document.querySelector('.approach-guide.offered') !== null, 60);
    s = await flight(page);
    check('ORION guidance is offered to a player in trouble, by its key', s.offered && /Press T/.test(s.note), s.note || 'no note');
    await page.keyboard.press('KeyT');
    await until(page, 'the rings', () => window.__DEBUG__.engine.getCurrentScene().gapRings.some((r) => r.visible), 20);
    s = await flight(page);
    check('T turns it on, and rings mark the gaps', s.guide && s.rings > 0 && !s.offered, `${s.rings} rings`);
    check('which the record counts as the flight’s one hint', JSON.stringify(s.record.hintsUsed) === '["guide"]');
    check('the player still steers: nothing moves the ship but a hit', await page.evaluate(() => { const { sim } = window.__DEBUG__.engine.getCurrentScene(); return Math.abs(sim.vx) < 12; }));
    await shot(page, '2-guided');
    await page.keyboard.press('KeyT');
    s = await flight(page);
    check('T again turns it off', !s.guide);

    await until(page, 'one hit left', () => window.__DEBUG__.engine.getCurrentScene().sim.hull === 1, 60);
    await until(page, 'the warning', () => Number(getComputedStyle(document.querySelector('.approach-note')).opacity) > 0.9, 5);
    s = await flight(page);
    check('the last of the hull is told apart, in colour and in words', s.low && s.note === STRINGS['approach.critical'], s.note || 'no note');
    await until(page, 'the ship to be lost', () => window.__DEBUG__.engine.getCurrentScene().sim.phase === 'down', 60);
    await page.keyboard.press('Space');
    await page.waitForTimeout(120);
    s = await flight(page);
    check(`${APPROACH.HITS} hits are too many: the ship is lost, and it says so`, s.phase === 'down' && s.hull === 0 && s.hits === APPROACH.HITS);
    check('a key pressed as it happens does not begin it again unseen', s.restarts === 0 && !s.retry);
    const patched = () => page.evaluate((line) => (document.querySelector('#cinematic-caption.visible')?.textContent ?? '').includes(line), STRINGS['orion.approach.lost']);
    check('and ORION does not call the hull patched on the blow that broke it', !(await patched()));
    await until(page, 'the way to begin again', () => document.querySelector('.approach-retry.ready') !== null, 30);
    await page.waitForTimeout(400);
    s = await flight(page);
    check('then the way to begin again is offered, with ORION ready too and the hull shown patched', s.lost && s.retry && (await patched()) && s.pips === APPROACH.HITS);
    await shot(page, '2-lost');

    const begun = async (how) => {
      await until(page, `the flight begun again by ${how}`, () => window.__DEBUG__.engine.getCurrentScene().sim.phase === 'flight', 20);
      const v = await flight(page);
      check(`${how} begins it again from the start, with the hull whole`, v.phase === 'flight' && v.hull === APPROACH.HITS && v.progress < 0.1 && v.pips === APPROACH.HITS && v.distance > APPROACH.DISTANCE_KM * 0.9, `${v.distance} km, hull ${v.hull}`);
      await page.waitForTimeout(500);
      check('and the words are gone, ORION’s too', !(await flight(page)).lost && !(await patched()));
    };
    const lose = async () => {
      await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().sim.fail());
      await until(page, 'the way to begin again', () => document.querySelector('.approach-retry.ready') !== null, 30);
    };
    await page.keyboard.press('Space');
    await begun('Space');
    await lose();
    await page.keyboard.press('Enter');
    await begun('Enter');
    await lose();
    await page.locator('.approach-retry').click();
    await begun('its button');
    s = await flight(page);
    check('a flight lost often comes slower', s.speed < APPROACH.SPEED[0], `${s.speed.toFixed(1)} m/s at the start, ${APPROACH.SPEED[0]} at first`);
    // With the mouse captured there is no cursor to find a button with: a click anywhere will do.
    await page.mouse.click(640, 500);
    await until(page, 'the mouse to be captured', () => document.pointerLockElement !== null, 10);
    await lose();
    await page.mouse.down();
    await page.mouse.up();
    await begun('a click, with the mouse captured,');
    check('every hit of every try is still on the record', (await flight(page)).record.mistakes === APPROACH.HITS);
    // Paused while it is lost: Enter is the menu's key first.
    await lose();
    await page.evaluate(() => document.exitPointerLock());
    await until(page, 'the pause menu', () => document.querySelector('.panel-overlay.visible #pause-panel') !== null, 10);
    await page.waitForTimeout(300);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);
    s = await flight(page);
    check('Enter on the pause menu’s Resume closes the menu, and does not begin the flight again', s.phase === 'down' && s.lost && !(await page.evaluate(() => document.querySelector('.panel-overlay.visible'))));

    // Finished by the solver: ORION's line at the next lock is the one for help used.
    check('the flight can be finished', await page.evaluate(() => window.__kethra.solve('approach')));
    await until(page, 'the ship again', ABOARD, 90);
    check('ORION remembers it at the last lock', (await page.evaluate(() => window.__DEBUG__.flow.director.lineFor('bypassB', 'approach'))) === 'orion.bypassB.hints', STRINGS['orion.bypassB.hints']);
    await page.context().close();
  },

  // -------------------------------------------------------------------------------- 3
  async 3() {
    console.log('\n3 · The mouse, the pause, and back to the checkpoint');
    const page = await newPage();
    await intoTheFlight(page);
    // The checkpoint of the door, as the game would have saved it on the way here.
    await page.evaluate((key) => localStorage.setItem(key, JSON.stringify(window.__DEBUG__.gameState.data)), SAVE);
    // Nothing in the way of what is being looked at.
    const clear = () => page.evaluate(() => { const { sim } = window.__DEBUG__.engine.getCurrentScene(); sim.hull = 99; });
    await until(page, 'setting off', () => window.__DEBUG__.engine.getCurrentScene().sim.phase === 'flight', 30);
    await clear();
    const settled = async (want) => until(page, `the ship at ${JSON.stringify(want)}`, (w) => { const { sim } = window.__DEBUG__.engine.getCurrentScene(); return (w.x === undefined || Math.abs(sim.x - w.x) < 1.6) && (w.y === undefined || Math.abs(sim.y - w.y) < 1.6); }, 15, want);

    // A free cursor: the middle 70 % of the window is the lane.
    await page.mouse.move(640, 360);
    await page.mouse.move(640 + 0.35 * 1280 * 0.5, 360 - 0.35 * 720 * 0.5, { steps: 6 });
    check('a free cursor is followed, right and up', await settled({ x: APPROACH.LANE[0] * 0.5, y: APPROACH.LANE[1] * 0.5 }), JSON.stringify(((s) => ({ x: +s.x.toFixed(1), y: +s.y.toFixed(1) }))(await flight(page))));
    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(350);
    let s = await flight(page);
    check('a key held takes the ship from it', s.vx < -5 && !s.pointing);
    await page.keyboard.up('ArrowLeft');
    await page.waitForTimeout(700);
    s = await flight(page);
    const stayed = s.x;
    await page.waitForTimeout(500);
    s = await flight(page);
    check('and let go, the ship stays: it does not swing back to the cursor', !s.pointing && Math.abs(s.x - stayed) < 3.5, `${stayed.toFixed(1)} then ${s.x.toFixed(1)}`);
    await page.mouse.move(640 + 0.35 * 1280 * 0.5 + 2, 360 - 0.35 * 720 * 0.5);
    await page.waitForTimeout(150);
    check('a brush of the mouse is not a hand on it', !(await flight(page)).pointing);

    // Captured: movement moves the point the ship goes to.
    await page.mouse.click(640, 500);
    await until(page, 'the mouse to be captured', () => document.pointerLockElement !== null, 10);
    const push = (x, y) => page.evaluate(([movementX, movementY]) => document.dispatchEvent(new MouseEvent('mousemove', { movementX, movementY, bubbles: true })), [x, y]);
    await push(-2000, 2000);
    check('a captured mouse pushed to the lower left takes the ship to that corner of the lane, and no further', await settled({ x: -APPROACH.LANE[0], y: -APPROACH.LANE[1] }));
    await push(250, 0);
    await settled({ x: -APPROACH.LANE[0] + 250 * APPROACH.POINT_PER_PIXEL });
    s = await flight(page);
    check('and answers at once when it is pushed back, however far it was pushed', Math.abs(s.x - (-APPROACH.LANE[0] + 250 * APPROACH.POINT_PER_PIXEL)) < 1.8, `${s.x.toFixed(1)} m`);

    // Esc: the browser gives the mouse up, which is what the game hears.
    await clear();
    await page.evaluate(() => {
      const { thrusters } = window.__DEBUG__.engine.getCurrentScene();
      const { set } = thrusters;
      thrusters.set = (power, slide) => set((window.__power = power), slide);
    });
    await page.evaluate(() => document.exitPointerLock());
    await until(page, 'the pause menu', () => document.querySelector('#pause-panel') !== null && document.querySelector('.panel-overlay.visible') !== null, 10);
    const a = await flight(page);
    await page.waitForTimeout(700);
    const b = await flight(page);
    check('Esc brings up the pause menu, and the flight stands still under it', a.time === b.time && a.x === b.x && a.distance === b.distance);
    check('and its engines fall quiet', await page.evaluate(() => window.__power === 0));
    await shot(page, '3-paused');
    // For a moment after Esc a browser will not capture the mouse again: here, the next three times it is asked.
    await page.evaluate(() => {
      const ask = Element.prototype.requestPointerLock;
      window.__refuse = 3;
      Element.prototype.requestPointerLock = function (...rest) {
        if (window.__refuse === 0) return ask.apply(this, rest);
        window.__refuse--;
        setTimeout(() => document.dispatchEvent(new Event('pointerlockerror')));
        return Promise.reject(new DOMException('refused', 'NotAllowedError'));
      };
    });
    await page.keyboard.press('Escape');
    await until(page, 'the flight to go on', (t) => window.__DEBUG__.engine.getCurrentScene().sim.time > t, 15, b.time);
    check('Esc again goes on with it, where it was', Math.abs((await flight(page)).x - b.x) < 3);
    check('and its engines are heard again', await page.evaluate(() => window.__power > 0.4));
    for (let i = 0; i < 6 && !(await page.evaluate(() => document.pointerLockElement)); i++) {
      await page.mouse.click(640, 500);
      await page.waitForTimeout(150);
    }
    check('a browser that has captured the mouse before is asked again after it refuses, until it does', await page.evaluate(() => window.__refuse === 0 && document.pointerLockElement !== null));

    // Resume, clicked: on the way to its button the mouse is the menu's. (No rock may throw the ship meanwhile.)
    await page.evaluate(() => (window.__DEBUG__.engine.getCurrentScene().sim.safeLeft = 60));
    await push(-150, 100);
    await page.waitForTimeout(900);
    await page.evaluate(() => document.exitPointerLock());
    await until(page, 'the pause menu again', () => document.querySelector('.panel-overlay.visible #pause-panel') !== null, 10);
    const held = await flight(page);
    const resume = await page.locator('#pause-panel button', { hasText: 'Resume' }).boundingBox();
    await page.mouse.move(resume.x - 150, resume.y + 90, { steps: 3 });
    await page.mouse.move(resume.x + resume.width / 2, resume.y + resume.height / 2, { steps: 5 });
    await page.mouse.down();
    await page.mouse.up();
    await until(page, 'the flight to go on', (t) => window.__DEBUG__.engine.getCurrentScene().sim.time > t + 0.8, 15, held.time);
    s = await flight(page);
    check('Resume clicked with the mouse leaves the ship where it was: it does not go to where the button is', Math.hypot(s.x - held.x, s.y - held.y) < 1, `${held.x.toFixed(1)}, ${held.y.toFixed(1)}, then ${s.x.toFixed(1)}, ${s.y.toFixed(1)}`);
    await push(100, 0);
    check('and the mouse steers it from there', await settled({ x: held.x + 100 * APPROACH.POINT_PER_PIXEL }));

    // Restart from checkpoint: out of the flight, to the seat it began from.
    await page.evaluate(() => { window.__gone = 0; const ship = window.__DEBUG__.engine.aside.scene; const dispose = ship.dispose; ship.dispose = function () { window.__gone++; return dispose.call(this); }; });
    await page.evaluate(() => document.exitPointerLock());
    await page.waitForTimeout(200);
    if (!(await page.locator('#pause-panel').isVisible().catch(() => false))) await page.keyboard.press('Escape');
    await page.locator('#pause-panel button', { hasText: STRINGS['pause.restart'] }).click({ timeout: 10000 });
    // A rock meets the ship while the screen is still going dark.
    await page.evaluate(() => (window.__hits = (window.__left = window.__DEBUG__.engine.getCurrentScene()).sim.hits));
    await meet(page);
    await until(page, 'the ship', ABOARD, 240);
    check('a rock can still hit the ship as the screen goes dark on it', await page.evaluate(() => window.__left.sim.hits === window.__hits + 1));
    const again = await page.evaluate(() => ({ beat: window.__DEBUG__.flow.director.beat, gone: window.__gone, aside: window.__DEBUG__.engine.aside, hud: document.querySelectorAll('.approach-hud').length, flying: document.body.classList.contains('flying'), record: window.__DEBUG__.gameState.data.performance.approach }));
    check('“Restart from checkpoint” leaves the flight for the seat it began from', again.beat === 'flightSeat' && again.hud === 0 && !again.flying);
    check('with the ship that waited taken down, once, and not kept', again.gone === 1 && again.aside === null);
    check('and the record as the checkpoint had it', again.record.mistakes === 0 && !again.record.solved);
    // With other numbers in the table (src/content/tuning.ts), as someone who adjusts it might leave them.
    await page.evaluate(() => Object.assign(window.__left.sim.cfg, { HITS: 2, INTRO_SECONDS: 0 }));
    await page.evaluate(() => void window.__DEBUG__.flow.director.takeFlightSeat());
    await until(page, 'the flight again', FLYING, 240);
    s = await flight(page);
    check('and it can be flown again, here with HITS 2', s.hull === 2 && s.pips === 2 && s.progress < 0.2);
    check('INTRO_SECONDS 0 leaves out the look at the ship, and not the picture', await page.evaluate(() => { const { camera, sim } = window.__DEBUG__.engine.getCurrentScene(); return sim.phase === 'flight' && camera.matrixWorld.elements.every(Number.isFinite); }));
    for (const n of [1, 2]) {
      await meet(page);
      await until(page, `hit ${n}`, (n) => window.__DEBUG__.engine.getCurrentScene().sim.hits === n, 10, n);
    }
    await until(page, 'the way to begin again', () => document.querySelector('.approach-retry.ready') !== null, 30);
    s = await flight(page);
    check('lost while it is still being told how to steer, it is told no more', s.lost && !s.brief, s.brief || '');
    await page.keyboard.press('Space');
    const offered = await until(page, 'the offer', () => document.querySelector('.approach-guide.offered') !== null, 30);
    check('with so few hits to give, ORION guidance is offered on the next try', offered && (await flight(page)).restarts === 1);
    await page.context().close();

    // A browser that will not give the mouse up to the game (some managed Chromebooks).
    const barred = await newPage();
    await barred.addInitScript(() => {
      window.__asked = 0;
      Element.prototype.requestPointerLock = function () {
        window.__asked++;
        setTimeout(() => document.dispatchEvent(new Event('pointerlockerror')));
        return Promise.reject(new DOMException('refused', 'NotAllowedError'));
      };
    });
    await intoTheFlight(barred);
    await until(barred, 'setting off', () => window.__DEBUG__.engine.getCurrentScene().sim.phase === 'flight', 30);
    await barred.evaluate(() => (window.__DEBUG__.engine.getCurrentScene().sim.safeLeft = 60));
    const before = await barred.evaluate(() => window.__asked);
    for (let i = 0; i < 4; i++) {
      await barred.mouse.click(640, 500);
      await barred.waitForTimeout(150);
    }
    check('a browser that refuses to capture the mouse is not asked for it at every click', (await barred.evaluate(() => window.__asked)) - before === 2);
    await barred.mouse.move(640 + 0.35 * 1280 * 0.5, 360 - 0.35 * 720 * 0.5, { steps: 6 });
    check('and the ship follows the cursor there', await until(barred, 'the ship at the cursor', ([x, y]) => { const { sim } = window.__DEBUG__.engine.getCurrentScene(); return Math.abs(sim.x - x) < 1.6 && Math.abs(sim.y - y) < 1.6; }, 15, [APPROACH.LANE[0] * 0.5, APPROACH.LANE[1] * 0.5]));
    await barred.context().close();

    // The window left for another while the flight is being fetched.
    const away = await newPage();
    await aboard(away, 'beat=flightSeat&tier=low');
    await away.evaluate(() => (document.hasFocus = () => false));
    await away.evaluate(() => void window.__DEBUG__.flow.director.takeFlightSeat());
    check('a flight that begins while the player is in another window waits under the pause menu', await until(away, 'the pause menu over the flight', () => window.__DEBUG__.engine.getCurrentScene()?.kind === 'ApproachScene' && document.querySelector('.panel-overlay.visible #pause-panel') !== null, 120));
    await away.context().close();
  },

  // -------------------------------------------------------------------------------- 4
  async 4() {
    console.log('\n4 · Reduced motion, every window, and nothing left of the old game');
    const page = await newPage({ reducedMotion: true, music: 0 });
    await intoTheFlight(page);
    await page.evaluate(() => {
      const scene = window.__DEBUG__.engine.getCurrentScene();
      const place = scene.placeCamera;
      window.__view = { shake: 0, sweep: 0 };
      scene.placeCamera = function (...a) {
        place.apply(this, a);
        window.__view.shake = Math.max(window.__view.shake, this.camera.position.distanceTo(this.eye));
        window.__view.sweep = Math.max(window.__view.sweep, Math.abs(this.camera.position.x - this.sim.x * 0.72));
      };
    });
    await until(page, 'a hit', () => window.__DEBUG__.engine.getCurrentScene().sim.hits === 1, 90);
    let s = await flight(page);
    await page.waitForTimeout(250);
    check('reduced motion: a hit does not shake the view', (await page.evaluate(() => window.__view.shake)) === 0);
    check('but is still seen', s.hurt > 0.1, `opacity ${s.hurt}`);
    const lose = async () => {
      await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().sim.fail());
      await until(page, 'the way to begin again', () => document.querySelector('.approach-retry.ready') !== null, 30);
    };
    const begin = async () => {
      await page.keyboard.press('Space');
      await until(page, 'the flight', () => window.__DEBUG__.engine.getCurrentScene().sim.phase === 'flight', 10);
    };
    await lose();
    await page.waitForTimeout(100);
    check('and so are the words that matter', (await flight(page)).lost);
    await begin();

    // What a hit sounds like, beside a rock that only just goes by. (Before the rocks come, and with the music off.)
    const loudest = async (beside) => {
      await meet(page, beside);
      let most = 0;
      for (let i = 0; i < 6; i++) {
        await page.waitForTimeout(100);
        most = Math.max(most, await page.evaluate(() => window.__loud()));
      }
      return most;
    };
    await page.waitForTimeout(900);
    const near = await loudest(0.3);
    await page.waitForTimeout(400);
    const blow = await loudest(null);
    check('a hit is heard well over a rock that only just goes by, on speakers that play nothing under 300 Hz', near > 0 && blow > near * 3, `${(blow / near).toFixed(1)} times as loud`);
    await lose();
    await begin();

    // The display, at every window and text size: nothing lies on anything, nothing is cut off. Kethra is as large
    // for it as it gets while the words before the rocks are up: 4.5 s into a first try (BRIEF_HOW_SECONDS).
    await page.evaluate(() => {
      const { engine } = window.__DEBUG__;
      engine.setPaused(true);
      const s = engine.getCurrentScene();
      const far = s.sim.flown(4.5) / s.sim.flown(s.sim.cfg.SECONDS);
      while (s.sim.progress < far) {
        s.sim.safeLeft = 1;
        s.update(1 / 60);
      }
    });
    const SETS = {
      brief: ['.approach-top', '.approach-brief', '.hud-left', '.sound-button', '#cinematic-caption span'],
      play: ['.approach-top', '.approach-guide', '.approach-note', '.hud-left', '.sound-button', '#cinematic-caption span'],
      lost: ['.approach-top', '.approach-lost', '.hud-left', '.sound-button', '#cinematic-caption span'],
    };
    const wrong = [];
    let compared = 0;
    /** The least room (pixels) between the words before the rocks and what is under them: Kethra, and the ship. */
    const room = { kethra: Infinity, ship: Infinity };
    for (const text of ['', 'text-larger']) {
      for (const [width, height] of [[1280, 720], [1366, 768], [1366, 650], [1280, 600], [1024, 768], [900, 700], [768, 720], [683, 700], [1920, 1080], [2560, 1080]]) {
        await page.setViewportSize({ width, height });
        for (const [name, list] of Object.entries(SETS)) {
          await page.evaluate(([cls, set]) => {
            document.body.classList.remove('text-large', 'text-larger');
            if (cls) document.body.classList.add(cls);
            const { hud } = window.__DEBUG__.engine.getCurrentScene();
            // The longer of its two lines.
            hud.setBrief(set === 'brief' ? 'approach.brief.how' : null);
            hud.setLost(set === 'lost', true);
            hud.setNote(set === 'play' ? 'approach.guide.offer' : null, 9);
          }, [text, name]);
          await page.waitForTimeout(90);
          if (name === 'brief') {
            const under = await page.evaluate(() => {
              const s = window.__DEBUG__.engine.getCurrentScene();
              s.update(0.001);
              const V = s.camera.position.constructor;
              const line = document.querySelector('.approach-brief').getBoundingClientRect().bottom;
              const down = (v) => ((1 - v.project(s.camera).y) / 2) * innerHeight - line;
              const up = new V(0, 1, 0).applyQuaternion(s.camera.quaternion);
              const { position: middle } = s.kethra.group;
              const far = middle.distanceTo(s.camera.position);
              const hull = s.scene.getObjectByName('title-ship-hull');
              const { position } = hull.geometry.attributes;
              let ship = Infinity;
              for (let i = 0; i < position.count; i += 30) ship = Math.min(ship, down(new V().fromBufferAttribute(position, i).applyMatrix4(hull.matrixWorld)));
              return { kethra: down(middle.clone().addScaledVector(up, far * Math.tan(Math.asin(600 / far)))), ship };
            });
            room.kethra = Math.min(room.kethra, under.kethra);
            room.ship = Math.min(room.ship, under.ship);
          }
          const boxes = await page.evaluate((sel) => sel.map((q) => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); const c = getComputedStyle(e); return { q, l: r.left, t: r.top, r: r.right, b: r.bottom, spills: e.scrollWidth > e.clientWidth + 1 && q !== '.hud-left', seen: r.width > 0 && c.opacity !== '0' && c.visibility !== 'hidden' }; }).filter((b) => b?.seen), list);
          // What the bar is there to say, whole: how far, and every mark of the hull.
          const cut = await page.evaluate(() => {
            const bar = document.querySelector('.approach-top').getBoundingClientRect();
            return [...document.querySelectorAll('.approach-goal, .approach-distance, .approach-pips .pip')].filter((e) => { const r = e.getBoundingClientRect(); return r.width === 0 || r.left < bar.left || r.right > bar.right; }).length;
          });
          if (cut) wrong.push(`${cut} parts of the bar are cut off at ${width}x${height}${text && ', large text'}`);
          for (const [i, one] of boxes.entries()) {
            if (one.spills || one.l < 0 || one.t < 0 || one.r > width || one.b > height) wrong.push(`${one.q} does not fit at ${width}x${height}${text && ', large text'}`);
            for (const two of boxes.slice(i + 1)) {
              compared++;
              if (Math.min(one.r, two.r) - Math.max(one.l, two.l) > 1 && Math.min(one.b, two.b) - Math.max(one.t, two.t) > 1) wrong.push(`${one.q} lies on ${two.q} at ${width}x${height}${text && ', large text'} (${name})`);
            }
          }
        }
      }
    }
    check('the words before the rocks lie over neither Kethra nor the ship, at any of them', room.kethra >= 0 && room.ship >= 0, `${room.kethra.toFixed(0)} pixels clear of Kethra at the least, ${room.ship.toFixed(0)} of the ship`);
    check('the display fits every window and text size, nothing on anything else', wrong.length === 0 && compared > 200, wrong.slice(0, 4).join('; ') || `${compared} pairs compared`);
    await page.setViewportSize(VIEW);
    await page.evaluate(() => { document.body.classList.remove('text-larger'); const { hud } = window.__DEBUG__.engine.getCurrentScene(); hud.setLost(false); hud.setNote(null); window.__DEBUG__.engine.setPaused(false); window.__view.sweep = 0; });
    await page.waitForTimeout(400);
    await page.evaluate(() => window.__kethra.solve('approach'));
    await page.waitForTimeout(1500);
    s = await flight(page);
    check('reduced motion: Kethra is reached without a sweep of the view', s.reached && (await page.evaluate(() => window.__view.sweep)) < 1.5, `${(await page.evaluate(() => window.__view.sweep)).toFixed(2)} m`);
    await until(page, 'the ship again', ABOARD, 90);

    // The display's styles come with the page: a sheet of the flight's own that failed to load would not be asked for again.
    const styles = await page.evaluate(() => ({
      own: performance.getEntriesByType('resource').filter((e) => /ApproachScene.*\.css/.test(e.name)).length,
      read: [...document.styleSheets].some((sheet) => [...sheet.cssRules].some((r) => r.selectorText?.includes('.approach-top'))),
    }));
    check('the display’s styles are not a file of the flight’s own', styles.read && styles.own === 0, JSON.stringify(styles));

    // Nothing in what the game says or draws is the shooting game's.
    const words = Object.entries(STRINGS).filter(([, v]) => /\blaser\b|\bturret\b|\bgunner|\baim\b|aim assist/i.test(v)).map(([k]) => k);
    check('no text of the game’s speaks of a laser, a turret, a gunner or aiming', words.length === 0, words.join(', '));
    const drawn = await page.evaluate(() => { const names = []; window.__DEBUG__.engine.getCurrentScene().scene.traverse((o) => { if (/turret-base|clearance/.test(o.name)) names.push(o.name); }); return names; });
    check('and there is no gun outside the dome', drawn.length === 0, drawn.join(', '));
    check('its solver is gone too', (await page.evaluate(() => window.__kethra.solve('clearance'))) === false);
    await page.context().close();
  },

  // -------------------------------------------------------------------------------- 5
  async 5() {
    console.log('\n5 · The ship put aside, and brought back whole');
    const page = await newPage({ cameraShake: 0 });
    await aboard(page, 'beat=flightSeat&tier=medium&seed=11');
    /** How much of the Watch Room's one shadow map holds something, read back through a copy of its depth. */
    const shadows = (page) =>
      page.evaluate(() => {
        const { engine } = window.__DEBUG__;
        const { renderer: r } = engine;
        let key = null;
        engine.getCurrentScene().scene.traverse((o) => { if (o.isDirectionalLight && o.castShadow) key = o; });
        const { map } = key.shadow;
        const gl = r.getContext();
        const n = map.width;
        const depth = r.properties.get(map.depthTexture).__webglTexture;
        const copy = gl.createTexture();
        gl.getExtension('EXT_color_buffer_float');
        gl.bindTexture(gl.TEXTURE_2D, copy);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, n, n, 0, gl.RED, gl.FLOAT, null);
        const program = gl.createProgram();
        for (const [type, source] of [
          [gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 q=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(q*2.0-1.0,0.,1.);}'],
          [gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float;uniform highp sampler2D d;out vec4 c;void main(){c=vec4(texelFetch(d,ivec2(gl_FragCoord.xy),0).r,0.,0.,1.);}'],
        ]) {
          const shader = gl.createShader(type);
          gl.shaderSource(shader, source);
          gl.compileShader(shader);
          gl.attachShader(program, shader);
        }
        gl.linkProgram(program);
        gl.useProgram(program);
        const frame = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, copy, 0);
        const sampler = gl.createSampler();
        gl.samplerParameteri(sampler, gl.TEXTURE_COMPARE_MODE, gl.NONE);
        gl.samplerParameteri(sampler, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.samplerParameteri(sampler, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, depth);
        gl.bindSampler(0, sampler);
        gl.bindVertexArray(null);
        for (const off of [gl.DEPTH_TEST, gl.BLEND, gl.SCISSOR_TEST, gl.CULL_FACE]) gl.disable(off);
        gl.colorMask(true, true, true, true);
        gl.viewport(0, 0, n, n);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const px = new Float32Array(n * n * 4);
        gl.readPixels(0, 0, n, n, gl.RGBA, gl.FLOAT, px);
        gl.bindSampler(0, null);
        gl.deleteFramebuffer(frame);
        r.resetState();
        let held = 0;
        for (let i = 0; i < n * n; i++) if (px[4 * i] < 0.9999) held++;
        return (100 * held) / (n * n);
      });
    const before = await shadows(page);
    await page.evaluate(() => void window.__DEBUG__.flow.director.takeFlightSeat());
    await until(page, 'the flight', FLYING, 240);
    check('above Performance the frame governor does not judge the flight', await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().governed === false));
    await until(page, 'setting off', () => window.__DEBUG__.engine.getCurrentScene().sim.phase === 'flight', 30);
    await page.evaluate(() => {
      const scene = window.__DEBUG__.engine.getCurrentScene();
      const place = scene.placeCamera;
      window.__shake = 0;
      scene.placeCamera = function (...a) {
        place.apply(this, a);
        window.__shake = Math.max(window.__shake, this.camera.position.distanceTo(this.eye));
      };
    });
    await meet(page);
    await until(page, 'a hit', () => window.__DEBUG__.engine.getCurrentScene().sim.hits === 1, 15);
    await page.waitForTimeout(300);
    check('with Camera shake at 0 in Settings, a hit does not shake the view', await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().hurt > 0 && window.__shake === 0));
    // The window changes shape meanwhile, and the graphics context goes and comes back.
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.evaluate(() => window.__kethra.solve('approach'));
    await until(page, 'the ship again', ABOARD, 120);
    const after = await shadows(page);
    check('the Watch Room’s shadows are as they were', before > 5 && Math.abs(after - before) < 1, `${before.toFixed(1)}% of the map holds something before the flight, ${after.toFixed(1)}% after`);
    check('its view has the window’s new shape', await page.evaluate(() => Math.abs(window.__DEBUG__.engine.getCurrentScene().camera.aspect - 1024 / 768) < 0.01));
    await page.context().close();

    const lost = await newPage();
    await intoTheFlight(lost, 'beat=flightSeat&tier=medium&seed=11');
    expectLoss = true;
    // Kethra large and still, and the view as it is drawn: 160 by 90 of its pixels.
    await lost.evaluate(() => {
      const { engine } = window.__DEBUG__;
      const s = engine.getCurrentScene();
      engine.setPaused(true);
      while (s.sim.progress < 0.85) {
        s.sim.safeLeft = 1;
        s.update(1 / 30);
      }
      const c = document.createElement('canvas');
      c.width = 160;
      c.height = 90;
      const g = c.getContext('2d', { willReadFrequently: true });
      window.__look = () => {
        engine.postFx.render();
        g.drawImage(engine.renderer.domElement, 0, 0, 160, 90);
        return g.getImageData(0, 0, 160, 90).data;
      };
      window.__whole = window.__look();
      window.__off = () => window.__look().reduce((sum, v, i) => sum + Math.abs(v - window.__whole[i]), 0) / window.__whole.length;
    });
    const bar = lost.waitForFunction(() => document.querySelector('.loading-indicator.visible') !== null, null, { timeout: 120000, polling: 30 }).then(() => true, () => false);
    await lost.evaluate(async () => {
      window.__light = window.__DEBUG__.engine.aside.scene.scene.environment;
      const ext = window.__DEBUG__.engine.renderer.getContext().getExtension('WEBGL_lose_context');
      ext.loseContext();
      await new Promise((resolve) => setTimeout(resolve, 600));
      ext.restoreContext();
      await new Promise((resolve) => setTimeout(resolve, 1200));
    });
    const same = await lost.waitForFunction(() => window.__off() < 2, null, { timeout: 20000, polling: 400 }).then(() => true, () => false);
    check('the graphics reset in mid flight: Kethra, the sky and the ship come back as they were', same, `${(await lost.evaluate(() => window.__off())).toFixed(1)} of 255 off on average`);
    await lost.evaluate(() => window.__DEBUG__.engine.setPaused(false));
    await lost.evaluate(() => window.__kethra.solve('approach'));
    await until(lost, 'the ship again', ABOARD, 200);
    check('a graphics context lost on the way is made good behind the loading bar', await bar);
    check('and the ship is lit again', await lost.evaluate(() => { const { environment } = window.__DEBUG__.engine.getCurrentScene().scene; return environment !== null && environment !== window.__light; }));
    const again = await shadows(lost);
    check('with every shadow the Watch Room had', Math.abs(again - before) < 1, `${again.toFixed(1)}% of the map`);
    expectLoss = false;
    await lost.context().close();
  },
};

for (const n of ONLY) {
  const from = Date.now();
  try {
    await parts[n]();
  } catch (e) {
    check(`part ${n} ran to its end`, false, String(e.stack ?? e).split('\n').slice(0, 3).join(' | '));
  }
  console.log(`   (part ${n}: ${((Date.now() - from) / 1000).toFixed(0)} s)`);
}
check('no console error or warning from the first frame to the last', errors.length === 0, [...new Set(errors)].slice(0, 6).join(' | '));
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exit(failed ? 1 : 0);
