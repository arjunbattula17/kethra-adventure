// The aft check (DECISIONS D-51): the one optional thing aboard. Four fixtures aft of the Commons
// (the case on the hold's hoist, each engine's heart, the drive core's console) can be looked over
// with E once the ship has power. Each check below is a sentence of D-51:
//   - nothing aft answers in the blackout, and the objective has no second line then;
//   - with the power back the line under the objective counts them, 0 of 4 to 3 of 4;
//   - ORION asks for the check once, on the way aft, and has one line for each thing;
//   - a thing looked over is not offered again, and is kept by the save;
//   - with all four done the line goes, a notice says what was earned, and Smooth Ride allows one
//     mistake; without them one mistake is still Rough Trip. The end screen says how many were done.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-aft-check.mjs
//
// BASE_URL points it at another server. The player is stood at each fixture (the walk there is
// tools/collision-check.mjs's to prove) and turned to it; E is a real key press.
import { chromium } from 'playwright';
import { AFT_CHECKS, aftFlag } from '../src/ship/wake/beats.ts';
import { ZONES } from '../src/ship/interior/shipLayout.ts';

const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const SAVE = 'kethra_save_v3_ship';

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
};

const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required'],
});
const errors = [];
const newPage = async (context) => {
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text());
  });
  return page;
};
const aboard = async (page, query) => {
  await page.goto(`${BASE}?${query}&coach=off`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning() && window.__DEBUG__.flow.director?.free === true, undefined, { timeout: 180000, polling: 200 });
  await page.waitForTimeout(800);
};

/** Where each thing is looked over from: metres from its crosshair target, toward the deck a player can stand on. */
const FROM = { cargo: [-1.7, 0], portEngine: [1.5, 0], stbdEngine: [-1.5, 0], driveCore: [0, -1.45] };
const LABEL = { cargo: 'Check the hoist', portEngine: 'Check the port engine', stbdEngine: 'Check the starboard engine', driveCore: 'Check the drive core' };
const LINE = {
  cargo: 'That case was mid-lift when the power went. The hoist brake held.',
  portEngine: 'Engine one is banked and whole. It answers when the helm asks.',
  stbdEngine: 'Engine two took the worst. Still whole. I can trim round it.',
  driveCore: 'Core is online. Containment held through all of it.',
};

/** Stands the player at `id`'s fixture, turned to it, and gives the game a moment to offer it. */
async function standAt(page, id) {
  await page.evaluate(({ id, from }) => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    const target = scene.ship.aft[id].targets[0].position;
    const x = target.x + from[0];
    const z = target.z + from[1];
    const yaw = Math.atan2(-(target.x - x), -(target.z - z));
    scene.player.teleport({ x, y: 0, z, clone() { return this; } }, yaw);
    scene.player.rig.position.set(x, 0, z);
    scene.player.yaw = yaw;
    scene.player.pitch = Math.atan2(target.y - 1.7, Math.hypot(target.x - x, target.z - z));
  }, { id, from: FROM[id] });
  await page.waitForTimeout(500);
}
const look = (page) =>
  page.evaluate(() => ({
    prompt: document.querySelector('#interact-prompt.visible')?.textContent ?? null,
    note: document.getElementById('objective-note')?.textContent ?? '',
    objective: document.getElementById('objective-text')?.textContent ?? '',
    caption: document.querySelector('#cinematic-caption')?.textContent ?? '',
    toasts: [...document.querySelectorAll('#toast-stack > *')].map((el) => el.textContent),
  }));
const note = (n) => `Optional: check the aft systems (${n} / 4)`;

// 1. The blackout: nothing aft answers, and the objective is one line.
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await newPage(context);
  await aboard(page, 'beat=console');
  await page.evaluate(() => window.__DEBUG__.gameState.setFlag('tutorial_done'));
  let s = await look(page);
  check('in the blackout the objective has no second line', s.note === '', `"${s.note}"`);
  await standAt(page, 'driveCore');
  s = await look(page);
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(300);
  check('in the blackout the drive core’s console has no prompt and does not answer', s.prompt === null && !(await page.evaluate((flag) => window.__DEBUG__.gameState.hasFlag(flag), aftFlag('driveCore'))), `prompt ${s.prompt}`);
  await context.close();
}

// 2. With the power back: the count, ORION's ask, each of the four, the save, and what all four earn.
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await newPage(context);
  await aboard(page, 'beat=doorA');
  let s = await look(page);
  check('with the power back the line under the objective counts the aft check from 0 of 4', s.note === note(0) && s.objective === 'Reach the turret bay.', `"${s.objective}" / "${s.note}"`);

  // The aft spine, on the way there.
  const spine = ZONES.aftSpine;
  await page.evaluate(({ x, z }) => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    scene.player.teleport({ x, y: 0, z, clone() { return this; } }, Math.PI);
    scene.player.rig.position.set(x, 0, z);
  }, { x: (spine.x0 + spine.x1) / 2, z: spine.z0 + 3 });
  await page.waitForTimeout(700);
  s = await look(page);
  check('on the way aft ORION asks for the check', s.caption.endsWith('Aft sensors are dark. Check the hold, engines and core for me.'), `"${s.caption}"`);

  for (const [i, id] of AFT_CHECKS.entries()) {
    await standAt(page, id);
    s = await look(page);
    check(`${id}: E is offered, "${LABEL[id]}"`, s.prompt?.endsWith(LABEL[id]) === true, `prompt ${s.prompt}`);
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(450);
    s = await look(page);
    check(`${id}: ORION says its line`, s.caption.endsWith(LINE[id]), `"${s.caption}"`);
    const last = i === AFT_CHECKS.length - 1;
    check(`${id}: the count under the objective ${last ? 'goes: all four are done' : `reads ${i + 1} of 4`}`, s.note === (last ? '' : note(i + 1)), `"${s.note}"`);
    check(`${id}: it is not offered again`, s.prompt === null, `prompt ${s.prompt}`);
    check(`${id}: the save keeps it`, await page.evaluate(({ key, flag }) => (localStorage.getItem(key) ?? '').includes(flag), { key: SAVE, flag: aftFlag(id) }));
    check(`${id}: the main objective is untouched`, s.objective === 'Reach the turret bay.', `"${s.objective}"`);
    if (last) check('with all four done a notice says what was earned', s.toasts.some((text) => text.includes('Aft check complete. ORION trims the engines: one mistake forgiven.')), s.toasts.join(' | '));
    else check(`${id}: no notice of the reward before the last`, !s.toasts.some((text) => text.includes('Aft check complete')));
  }

  // ORION's line is still up. Under a menu it would lie across the menu's heading: it is out of
  // sight while the character sheet is open, and back when the sheet closes.
  const captionSeen = () => page.evaluate(() => {
    const el = document.getElementById('cinematic-caption');
    return el.classList.contains('visible') && getComputedStyle(el).visibility === 'visible';
  });
  const before = await captionSeen();
  await page.keyboard.press('Tab');
  await page.waitForSelector('.panel-overlay.visible .character-panel', { timeout: 5000 });
  const under = await captionSeen();
  await page.keyboard.press('Tab');
  await page.waitForFunction(() => !document.querySelector('.panel-overlay.visible'), undefined, { timeout: 5000 });
  check('a caption does not show across an open menu, and shows again when the menu closes', before && !under && (await captionSeen()), `before ${before}, under the sheet ${under}`);

  // Continue: the same journey reloaded keeps what was checked.
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.title-screen.revealed', { timeout: 60000 });
  await page.getByRole('button', { name: /Continue/ }).click();
  await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning() && window.__DEBUG__.flow.director?.free === true, undefined, { timeout: 180000, polling: 200 });
  await page.waitForTimeout(800);
  await standAt(page, 'cargo');
  s = await look(page);
  check('after Continue the four stay checked: no count, and the hoist is not offered', s.note === '' && s.prompt === null, `"${s.note}", prompt ${s.prompt}`);

  // One mistake in the run, all four checked: Smooth Ride, and the end screen says why.
  await page.evaluate(() => {
    window.__DEBUG__.gameState.data.performance.relink.mistakes = 1;
    window.__DEBUG__.flow.director.toHelm();
  });
  await page.waitForSelector('.end-card', { timeout: 120000 });
  await page.waitForTimeout(600);
  const end = await page.evaluate(() => ({ name: document.querySelector('.end-name').textContent, why: document.querySelector('.end-why').textContent, aft: document.querySelector('.end-aft').textContent }));
  check('all four checked and one mistake: Smooth Ride, forgiven by the aft check', end.name === 'Smooth Ride' && end.why === 'One mistake, forgiven: your aft check let ORION trim the engines.', JSON.stringify(end));
  check('the end screen says 4 of 4 were checked', end.aft === 'Aft systems checked: 4 of 4', end.aft);
  await context.close();
}

// 3. One mistake with the aft left alone: Rough Trip, as it always was.
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await newPage(context);
  await aboard(page, 'beat=pilot');
  await standAt(page, 'portEngine');
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    window.__DEBUG__.gameState.data.performance.relink.mistakes = 1;
    window.__DEBUG__.flow.director.toHelm();
  });
  await page.waitForSelector('.end-card', { timeout: 120000 });
  await page.waitForTimeout(600);
  const end = await page.evaluate(() => ({ name: document.querySelector('.end-name').textContent, aft: document.querySelector('.end-aft').textContent }));
  check('one of four checked and one mistake: Rough Trip', end.name === 'Rough Trip', JSON.stringify(end));
  check('the end screen says 1 of 4 were checked', end.aft === 'Aft systems checked: 1 of 4', end.aft);
  await context.close();
}

await browser.close();
const unique = [...new Set(errors)];
check('no console error or warning', unique.length === 0, unique.slice(0, 6).join(' | '));
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
