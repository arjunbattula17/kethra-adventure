// ORION's walking frame in pictures (DESIGN §10.5): the body from every side and close to on
// Quality, and from two sides on Performance; a walk and a turn caught a few frames apart; its
// card, the way it shows (the raised slab, the dotted line on the minimap), a thing it has led to,
// the wait at a locked door, and the frame parked through the blackout. For looking at, not for passing or
// failing: it exits 1 only on a console error.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/capture-orion.mjs [outDir] [--only body,low,walk,turn,card,door,dark]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ORION } from '../src/content/tuning.ts';
import { t } from '../src/content/strings.ts';
import { portal, portalApproach } from '../src/ship/interior/shipLayout.ts';

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const outDir = args[0] && !args[0].startsWith('--') ? args[0] : 'docs/screens/orion';
const only = flag('only', '').split(',').filter(Boolean);
const want = (part) => only.length === 0 || only.includes(part);
const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required'],
});
const problems = [];

async function open(beat, tier, hud) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => problems.push(`${beat}: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(`${beat}: ${m.text()}`);
  });
  await page.goto(`${BASE}?beat=${beat}&tier=${tier}&coach=off`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning() && window.__DEBUG__.flow.director?.free === true, undefined, { timeout: 240000, polling: 250 });
  await page.evaluate(() => window.__DEBUG__.gameState.setFlag('tutorial_done'));
  // Five minutes with no input is the secret ending: a mouse that moves nowhere, every few seconds, holds it off on a slow machine.
  await page.evaluate(() => setInterval(() => window.dispatchEvent(new MouseEvent('mousemove')), 5000));
  await page.waitForTimeout(1500);
  // A headless page cannot capture the mouse, so "Click to look around" would be in every picture.
  await page.addStyleTag({ content: hud ? '.look-prompt-inner { visibility: hidden !important; }' : '#ui-root, .sound-button { visibility: hidden !important; }' });
  return page;
}
/** Stands the frame somewhere, up and already met. */
const place = (page, x, z, yaw) => page.evaluate(({ x, z, yaw }) => window.__DEBUG__.flow.orion.mind.place(x, z, yaw, true, true), { x, z, yaw });
/** Stops the game's clock, or starts it again; the picture goes on being drawn. */
const freeze = (page, on) => page.evaluate((on) => (window.__DEBUG__.motion.frozen = on), on);
/** Stands the player at a spot, looking at a point, still able to press E. */
const stand = (page, x, z, lookX, lookY, lookZ) =>
  page.evaluate(({ x, z, lookX, lookY, lookZ }) => {
    const p = window.__DEBUG__.engine.getCurrentScene().player;
    p.rig.position.set(x, 0, z);
    p.yaw = Math.atan2(-(lookX - x), -(lookZ - z));
    p.pitch = Math.atan2(lookY - 1.7, Math.hypot(lookX - x, lookZ - z));
  }, { x, z, lookX, lookY, lookZ });
/** The view from `far` metres off the frame, `round` degrees round it from its front, the eye at `eye` and looking at `at` up its height. */
const around = (page, far, round, eye = 1.5, at = 0.8) =>
  page.evaluate(({ far, round, eye, at }) => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    const g = window.__DEBUG__.flow.orion.gait;
    const a = g.yaw + (round * Math.PI) / 180;
    const x = g.x - Math.sin(a) * far;
    const z = g.z - Math.cos(a) * far;
    const p = scene.player;
    p.enabled = false;
    p.rig.position.set(x, 0, z);
    p.yaw = Math.atan2(-(g.x - x), -(g.z - z));
    p.pitch = Math.atan2(at - eye, far);
    p.rig.rotation.set(0, p.yaw, 0);
    scene.camera.position.set(0, eye, 0);
    scene.camera.rotation.set(p.pitch, 0, 0);
  }, { far, round, eye, at });
/**
 * The view with the frame and a thing at (`tx`, `tz`) both in it: from the first clear deck behind
 * the frame and off to one side of it, that sees the frame. A slab it has raised is on the near side
 * if it can be: from the far one the other three hide it. Gives where that is, or null.
 */
const withThing = (page, tx, tz) =>
  page.evaluate(({ tx, tz }) => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    const o = window.__DEBUG__.flow.orion;
    const g = o.gait;
    const d = Math.hypot(tx - g.x, tz - g.z) || 1;
    const ux = (tx - g.x) / d;
    const uz = (tz - g.z) / d;
    const raised = g.pose.planted.indexOf(0);
    const views = [];
    for (const far of [3.4, 2.8, 4, 2.2]) for (const turn of [2.5, -2.5, 2.1, -2.1, 2.9, -2.9, Math.PI, 1.7, -1.7, 1.3, -1.3]) views.push([far, turn]);
    for (const near of raised < 0 ? [false] : [true, false]) {
      for (const [far, turn] of views) {
        const x = g.x + (ux * Math.cos(turn) - uz * Math.sin(turn)) * far;
        const z = g.z + (ux * Math.sin(turn) + uz * Math.cos(turn)) * far;
        if (near && ((x - g.x) * Math.cos(g.yaw) - (z - g.z) * Math.sin(g.yaw)) * (raised - 1.5) < 0.5) continue;
        if (o.nav.roomAt(x, z) < 0 || o.nav.gapAt(x, z) < 0.35 || !o.nav.sees(x, z, g.x, g.z)) continue;
        // Looking a third of the way from the frame to the thing.
        const lx = (g.x * 2 + tx) / 3;
        const lz = (g.z * 2 + tz) / 3;
        const p = scene.player;
        p.enabled = false;
        p.rig.position.set(x, 0, z);
        p.yaw = Math.atan2(-(lx - x), -(lz - z));
        p.pitch = Math.atan2(0.95 - 1.55, Math.hypot(lx - x, lz - z));
        p.rig.rotation.set(0, p.yaw, 0);
        scene.camera.position.set(0, 1.55, 0);
        scene.camera.rotation.set(p.pitch, 0, 0);
        return [x, z];
      }
    }
    return null;
  }, { tx, tz });
/** The slab it points with is as good as out: from here on it is held. */
const RAISED = 0.9 * ORION.SHOW_PITCH;
const state = (page) =>
  page.evaluate(() => {
    const o = window.__DEBUG__.flow.orion;
    const g = o.gait;
    return {
      mode: o.mind.mode,
      gait: g.mode,
      still: g.still,
      lifted: g.pose.planted.some((down) => !down),
      // How far the slab it points with is swung out. (Standing: in a walk or a turn on the spot pads are off the deck too.)
      raised: g.mode === 'stand' ? Math.max(...g.pose.pitch.map((swing, i) => (g.pose.planted[i] ? 0 : Math.abs(swing)))) : 0,
      lamp: o.mind.lamp,
      prompt: document.querySelector('#interact-prompt.visible span:last-child')?.textContent ?? null,
      card: !!document.querySelector('.orion-card.visible'),
      time: window.__DEBUG__.motion.gameTime,
    };
  });
async function until(page, what, test, seconds = 60) {
  const end = Date.now() + seconds * 1000;
  for (;;) {
    const s = await state(page);
    if (test(s)) return s;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}: ${JSON.stringify(s)}`);
    await page.waitForTimeout(40);
  }
}
async function shot(page, name) {
  // Two frames for the picture to catch up with where things were just put.
  await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))));
  // JPEG at 90, as the repo keeps its screenshots.
  await page.screenshot({ path: join(outDir, `${name}.jpg`), type: 'jpeg', quality: 90 });
  console.log(`shot ${name}.jpg`);
}

/** The body, stood on open deck in the Commons and looked at from all round, or from the `only` named. */
async function body(tier, suffix, only = null) {
  const page = await open('doorA', tier, false);
  await place(page, -18, 28, 0);
  await stand(page, -18, 20, -18, 1, 28);
  await page.waitForTimeout(1500);
  await freeze(page, true);
  for (const [name, far, round, eye, at] of [
    ['front', 3, 0, 1.45, 0.8],
    ['three-quarter', 3, 38, 1.45, 0.8],
    ['side', 3, 90, 1.45, 0.8],
    ['back', 3, 180, 1.45, 0.8],
    ['back-three-quarter', 3, 218, 1.45, 0.8],
    ['top', 1.5, 30, 1.9, 1.25],
    ['feet', 1.5, 35, 0.6, 0.12],
  ]) {
    if (only && !only.includes(name)) continue;
    await around(page, far, round, eye, at);
    await shot(page, `body-${name}${suffix}`);
  }
  await page.close();
}

/** Led across the Commons, seen from its side, the game stopped every tenth of a second for a picture. */
async function walk() {
  const page = await open('doorA', 'high', false);
  await place(page, -12, 31, Math.PI / 2);
  await stand(page, -9.8, 31, -12, ORION.HEIGHT * 0.55, 31);
  await until(page, 'E to be offered on it', (s) => s.prompt === t('prompt.orion'), 120);
  await page.evaluate(() => {
    const D = window.__DEBUG__;
    const scene = D.engine.getCurrentScene();
    const o = D.flow.orion;
    if (!o.mind.hail(o.senses)) throw new Error('it did not answer');
    o.mind.ask('lead', o.senses);
    // The eye keeps level with it, 3.2 m off, ahead and to one side of the way it is going. (The
    // player's controls stay on: with them off the frame holds still, as it does through a cutscene.)
    scene.animated.unshift(() => {
      const g = o.gait;
      const p = scene.player;
      const x = g.x - Math.sin(g.way + 1.15) * 3.2;
      const z = g.z - Math.cos(g.way + 1.15) * 3.2;
      p.rig.position.set(x, 0, z);
      p.yaw = Math.atan2(-(g.x - x), -(g.z - z));
      p.pitch = -0.2;
      p.rig.rotation.set(0, p.yaw, 0);
      scene.camera.position.set(0, 1.45, 0);
      scene.camera.rotation.set(p.pitch, 0, 0);
    });
  });
  await until(page, 'it to be walking', (s) => s.mode === 'leading' && s.gait === 'walk' && s.lifted, 180);
  let from = (await state(page)).time + 0.6;
  for (let i = 1; i <= 6; i++) {
    await until(page, 'the next tenth of a second', (s) => s.time >= from, 120);
    await freeze(page, true);
    await shot(page, `walk-${i}`);
    from = (await state(page)).time + 0.1;
    await freeze(page, false);
  }
  await page.close();
}

/** Turning where it stands to a player who has come up beside it: caught with a pair of slabs off the deck. */
async function turnAbout() {
  const page = await open('doorA', 'high', false);
  await place(page, -18, 28, 0);
  await stand(page, -15.4, 28.6, -18, 1, 28);
  await page.waitForTimeout(800);
  await page.evaluate(() => {
    const o = window.__DEBUG__.flow.orion;
    o.mind.hail(o.senses);
  });
  for (let i = 1; i <= 3; i++) {
    await until(page, 'a twist', (s) => s.gait === 'pivot' && s.lifted, 30);
    await freeze(page, true);
    await around(page, 3, 150 - i * 40, 1.45, 0.7);
    await shot(page, `turn-${i}`);
    await stand(page, -15.4, 28.6, -18, 1, 28);
    await page.evaluate(() => (window.__DEBUG__.engine.getCurrentScene().player.enabled = true));
    await freeze(page, false);
    await until(page, 'the twist to end', (s) => !(s.gait === 'pivot' && s.lifted), 30).catch(() => {});
  }
  await page.close();
}

/** E on it: the card. Then "Which way?": the slab raised along the way and the line on the minimap. */
async function card() {
  const page = await open('doorA', 'high', true);
  await place(page, -18, 28, 0);
  await stand(page, -18, 25.8, -18, ORION.HEIGHT * 0.55, 28);
  await until(page, 'E to be offered on it', (s) => s.prompt === t('prompt.orion'), 60);
  await shot(page, 'prompt');
  await page.keyboard.press('KeyE');
  await until(page, 'its card', (s) => s.card, 20);
  await page.waitForTimeout(700);
  await shot(page, 'card');
  const key = await page.evaluate((words) => [...document.querySelectorAll('.orion-card.visible .orion-row')].find((row) => row.lastElementChild?.textContent === words)?.querySelector('.keycap')?.textContent ?? null, t('orion.card.way'));
  if (key === null) throw new Error(`"${t('orion.card.way')}" is not on its card`);
  await page.keyboard.press(`Digit${key}`);
  await until(page, 'a slab raised along the way', (s) => s.mode === 'showing' && s.raised > RAISED, 30);
  await freeze(page, true);
  await shot(page, 'which-way');
  await page.locator('#minimap').screenshot({ path: join(outDir, 'which-way-minimap.png') });
  console.log('shot which-way-minimap.png');
  await page.close();
}

/** Led to the first locked door, where it points; then, with the player the far side of that door, its wait beside it. */
async function door() {
  const page = await open('doorA', 'high', true);
  const cp = portal('commonsPort');
  await place(page, cp.at - 3.4, cp.centre + 0.4, Math.PI / 2);
  await stand(page, cp.at - 1.2, cp.centre + 0.4, cp.at - 3.4, 1, cp.centre + 0.4);
  await until(page, 'E to be offered on it', (s) => s.prompt === t('prompt.orion'), 60);
  await page.evaluate(() => {
    const D = window.__DEBUG__;
    const scene = D.engine.getCurrentScene();
    const o = D.flow.orion;
    if (!o.mind.hail(o.senses)) throw new Error('it did not answer');
    o.mind.ask('lead', o.senses);
    // The player comes along 2.6 m behind it, looking at it.
    scene.animated.unshift((_elapsed, dt) => {
      if (dt <= 0 || o.mind.mode !== 'leading') return;
      const g = o.gait;
      const p = scene.player.rig.position;
      const d = Math.hypot(g.x - p.x, g.z - p.z);
      const step = Math.min(3.4 * dt, Math.max(0, d - 2.6));
      if (d > 0.01) p.set(p.x + ((g.x - p.x) * step) / d, 0, p.z + ((g.z - p.z) * step) / d);
      scene.player.yaw = Math.atan2(-(g.x - p.x), -(g.z - p.z));
      scene.player.pitch = -0.1;
    });
  });
  await until(page, 'it to point at the door', (s) => s.mode === 'showing' && s.raised > RAISED, 180);
  await freeze(page, true);
  const thing = await page.evaluate(() => [window.__DEBUG__.flow.orion.senses.ax, window.__DEBUG__.flow.orion.senses.az]);
  const came = await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().player.rig.position.toArray());
  if ((await withThing(page, thing[0], thing[1])) === null) throw new Error('nowhere to see it and the door from');
  // The view has been moved with the clock stopped: what E would do from here, not from where the player was.
  await page.evaluate(() => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    scene.camera.updateWorldMatrix(true, false);
    scene.interaction.update(scene.camera);
  });
  await shot(page, 'led-to-the-door');
  // Asked to walk with the player, back where they had followed it to, who is then put the far side of that locked door.
  const at = await page.evaluate(() => [window.__DEBUG__.flow.orion.gait.x, window.__DEBUG__.flow.orion.gait.z]);
  await stand(page, came[0], came[2], at[0], ORION.HEIGHT * 0.55, at[1]);
  await page.evaluate(() => (window.__DEBUG__.engine.getCurrentScene().player.enabled = true));
  await freeze(page, false);
  await until(page, 'it to stand down', (s) => s.mode === 'idle' && s.still, 120);
  const here = await page.evaluate(() => [window.__DEBUG__.flow.orion.gait.x, window.__DEBUG__.flow.orion.gait.z]);
  await stand(page, came[0], came[2], here[0], ORION.HEIGHT * 0.55, here[1]);
  await until(page, 'E to be offered on it', (s) => s.prompt === t('prompt.orion'), 120);
  await page.evaluate(() => {
    const o = window.__DEBUG__.flow.orion;
    if (!o.mind.hail(o.senses)) throw new Error('it did not answer');
    o.mind.ask('with', o.senses);
  });
  await until(page, 'it to fall in', (s) => s.mode === 'following', 60);
  // The Turret Bay's door off the port passage: the bay is on its low side.
  const far = portalApproach(portal('turretPort'), -1, 3);
  await page.evaluate(({ x, z }) => window.__DEBUG__.engine.getCurrentScene().player.rig.position.set(x, 0, z), far);
  await until(page, 'its wait at the door', (s) => s.lamp === 'wait' && s.still, 180);
  await page.waitForTimeout(800);
  await freeze(page, true);
  await page.addStyleTag({ content: '#ui-root, .sound-button { visibility: hidden !important; }' });
  const shut = await page.evaluate(() => {
    const o = window.__DEBUG__.flow.orion;
    const q = o.nav.portals[o.mind.shutDoor];
    return q ? (q.axis === 'z' ? [q.centre, q.at] : [q.at, q.centre]) : null;
  });
  if (shut === null || (await withThing(page, shut[0], shut[1])) === null) throw new Error('nowhere to see it and the shut door from');
  await shot(page, 'waiting-at-a-locked-door');
  await page.close();
}

/** Parked through the blackout, where the game leaves it. */
async function dark() {
  const page = await open('console', 'high', false);
  await page.waitForTimeout(1500);
  await freeze(page, true);
  await around(page, 2.6, 30, 1.4, 0.6);
  await shot(page, 'asleep-in-the-blackout');
  await page.close();
}

if (want('body')) await body('high', '');
if (want('low')) await body('low', '-performance', ['three-quarter', 'top']);
if (want('walk')) await walk();
if (want('turn')) await turnAbout();
if (want('card')) await card();
if (want('door')) await door();
if (want('dark')) await dark();
await browser.close();
if (problems.length) {
  console.log(`console errors:\n${[...new Set(problems)].join('\n')}`);
  process.exit(1);
}
