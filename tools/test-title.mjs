// The title screen, end to end: the menu and its five buttons, the 3D backdrop behind it (the ship
// over a turning Kethra, with or without a save; and the astronaut by ringed Isilthe, kept behind
// ?title=isilthe: turning, rocks drifting, breathing, the camera leaning toward the pointer), keyboard
// and mouse selection, Controls and Settings (and focus coming
// back), a quality change made from the title, how the whole of its UI fades when anything that starts play is picked, New game
// through its black hole into the opening, Continue into the Wren, a level picked from the list, an unreadable save, reduced
// motion, and the menu held back until it can come in with the backdrop.
//
//   npx vite preview --port 4190 --strictPort   (in another terminal)
//   node tools/test-title.mjs [baseUrl] [--only=menu,newgame,early,continue,level,isilthe,unreadable,reduced,held]
//
// The parts do not depend on each other, so a slow machine can run them side by side.
import { chromium } from 'playwright';
import { takeClock } from './lib/clock.mjs';
import './lib/ts-hooks.mjs';

const { TIMELINE, shipEffort, shipLamps } = await import('../src/galaxy/title/singularity/timeline.ts');
const { SHIP_PULL, TITLE_FADE } = await import('../src/content/tuning.ts');
const BASE = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'http://localhost:4190/kethra-adventure/';
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const runs = (part) => !only || only.includes(part);
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};

/** `frames` even frames of the game's own time, undrawn: what turns or drifts, whatever this machine can draw. */
const STEP = `async (frames) => {
  window.__clock.hold();
  await window.__clock.step(frames, 1000 / 60, false);
  window.__clock.release();
}`;
const focused = (page, label) => page.waitForFunction((label) => !document.querySelector('.panel-overlay.visible') && document.activeElement?.querySelector?.('.tb-label')?.textContent === label, label, { timeout: 6000 }).then(() => true, () => false);

async function open({ save, levels, reducedMotion = false, query = '', clock = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: reducedMotion ? 'reduce' : 'no-preference' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  if (save !== undefined) await page.addInitScript((s) => localStorage.setItem('kethra_save_v3_ship', s), save);
  if (levels !== undefined) await page.addInitScript((n) => localStorage.setItem('kethra_levels_v1', String(n)), levels);
  if (clock) await page.addInitScript(takeClock, { until: null, only: null });
  await page.goto(BASE + query);
  await page.waitForSelector('.title-screen.revealed', { timeout: 60000 });
  return { page, context, errors };
}
const labels = (page) => page.$$eval('.title-btn', (bs) => bs.map((b) => ({ label: b.querySelector('.tb-label').textContent, disabled: b.disabled, selected: b.classList.contains('is-selected'), focused: document.activeElement === b })));
/**
 * Picks something that starts play, on a clock of the test's own, 60 even frames a second whatever this machine can
 * draw, and writes down in every one of them how much there is left of the title's UI and where it is, until `over` (a
 * function of the page) says so. `key`: pressed on the button in focus, in place of a click on `label`. `looks`: when,
 * on New game's own clock, a frame is drawn, to see that nothing is left to compile.
 */
async function pick(page, label, { looks = [], over = () => document.body.classList.contains('from-void'), lensLinks = true, key = null } = {}) {
  await page.evaluate(async (lensLinks) => {
    const { engine } = window.__DEBUG__;
    const { singularity: hole } = engine.getCurrentScene();
    if (lensLinks) engine.getCurrentScene().prelink?.();
    else hole.linking = new Promise(() => {});
    if (lensLinks) await hole?.linking;
    window.__clock.hold();
    // The time since the last frame this machine drew is behind us before anything is picked.
    await window.__clock.step(2, 1000 / 60, false);
    const panel = document.querySelector('.panel-overlay.visible');
    // What fades, and things on it that are to keep their places among each other.
    const parts = ['.ts-column', '.ts-hud', '.ts-scrim', '.sound-button'].map((q) => document.querySelector(q));
    if (panel) parts.push(panel);
    const marks = [...document.querySelectorAll('.ts-kicker, .ts-title, .ts-tagline, .title-btn, .ts-hud-track, .ts-hud-place, .ts-hud-end, .sound-button, .panel-overlay .panel')];
    const box = (e) => {
      const r = e.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2, r.width];
    };
    const left = () => parts.map((e) => (e.isConnected && getComputedStyle(e).visibility !== 'hidden' ? Number(getComputedStyle(e).opacity) : 0));
    const read = () => ({ ui: performance.now(), t: hole?.active ? hole.t : null, left: left(), at: marks.map(box) });
    window.__title = { panel, left, read, names: marks.map((e) => e.querySelector('.tb-label')?.textContent ?? e.classList[0]), before: read() };
  }, lensLinks);
  // The page's own click, or a key on the button in focus: with the clock held no frame comes between it and what is read next.
  if (key) await page.keyboard.press(key);
  else await page.evaluate((label) => [...document.querySelectorAll(window.__title.panel ? '.level-pick' : '.title-btn')].find((b) => b.textContent.includes(label)).click(), label);
  return page.evaluate(async ({ looks, over }) => {
    const done = (0, eval)(`(${over})`);
    const { left, read, names, before } = window.__title;
    const { engine } = window.__DEBUG__;
    const { singularity: hole, ship } = engine.getCurrentScene();
    const events = (sel) => getComputedStyle(document.querySelector(sel)).pointerEvents;
    const out = { names, window: [innerWidth, innerHeight], frames: [before], ship: [], programs: [engine.renderer.info.programs.length] };
    out.atOnce = { inert: document.querySelector('.title-screen').inert, buttons: events('.title-screen .title-btn'), sound: events('.sound-button'), left: left() };
    out.frames.push(read());
    for (let i = 0; i < 1200 && !done(); i++) {
      const drawn = looks.length > 0 && hole.t >= looks[0];
      if (drawn) looks.shift();
      await window.__clock.step(1, 1000 / 60, drawn);
      if (drawn) out.programs.push(engine.renderer.info.programs.length);
      // Taken away with the last of it: what is in its place by then is the game's.
      out.frames.push(document.querySelector('.title-screen') ? read() : { ...out.frames.at(-1), ui: performance.now(), left: before.left.map(() => 0) });
      if (!hole?.active || !hole.pull) continue;
      const p = hole.pull.probe(hole.t);
      const nose = hole.centre.clone().set(1, 0, 0).applyQuaternion(p.quaternion);
      out.ship.push({ t: hole.t, r: p.distance, at: p.middle.toArray(), turn: p.quaternion.toArray(), lamps: ship.shade.uLampColor.value.r, spin: p.spin.toArray(), nose: nose.toArray(), off: (nose.angleTo(hole.centre.clone().sub(p.middle)) * 180) / Math.PI, drawnOut: p.stretch, seen: ship.group.visible, flash: hole.lens.uniforms.uFlash.value });
    }
    window.__clock.release();
    return out;
  }, { looks, over: over.toString() });
}

/** What every way out of the title has in common, whatever was picked. */
function checkFade(what, { atOnce, frames, names, window: [w, h] }, { still = false } = {}) {
  check(`${what}: the whole title stops taking clicks at once`, atOnce.inert === true && atOnce.buttons === 'none' && atOnce.sound === 'none', JSON.stringify(atOnce));
  const [before, ...after] = frames;
  const clicked = before.ui;
  const gone = after.find((f) => f.left.every((k) => k === 0));
  const during = after.filter((f) => f.ui <= (gone?.ui ?? Infinity));
  const share = (f) => f.left.map((k, i) => k / before.left[i]);
  const spread = Math.max(...during.map((f) => Math.max(...share(f)) - Math.min(...share(f))));
  check(`${what}: all of it fades together: the name, the buttons, the corners, the shade, the speaker`, before.left.every((k) => k > 0) && spread < 0.002, `${names.length} things, never more than ${(spread * 100).toFixed(2)}% apart`);
  const seconds = ((gone?.ui ?? Infinity) - clicked) / 1000;
  check(`${what}: over ${TITLE_FADE.SECONDS} s`, Math.abs(seconds - TITLE_FADE.SECONDS) < 0.05, `${seconds.toFixed(2)} s`);
  const k = during.map((f) => share(f)[0]);
  const drops = k.slice(1).map((v, i) => k[i] - v);
  const at = (x) => k[Math.round((k.length - 1) * x)];
  check(`${what}: quickest at first and slowly into nothing`, at(1 / 3) < 0.5 && at(2 / 3) < 0.13 && at(1 / 3) - at(2 / 3) < 1 - at(1 / 3), `${(at(1 / 3) * 100).toFixed(0)}% left a third of the way, ${(at(2 / 3) * 100).toFixed(0)}% at two thirds`);
  check(`${what}: nothing pops, flickers or comes back`, Math.min(...drops) > -1e-4 && Math.max(...drops) < 0.035 && atOnce.left.every((v, i) => Math.abs(v - before.left[i]) < 1e-3), `at most ${(Math.max(...drops) * 100).toFixed(1)}% of it from one frame to the next`);
  // One sheet: everything on it where the middle of the window, one scale and one way down put it.
  const last = during.filter((f) => f.left.some((v) => v > 0)).at(-1);
  const scale = (f) => f.at[1][2] / before.at[1][2];
  const sunk = (f) => f.at[1][1] - (h / 2 + (before.at[1][1] - h / 2) * scale(f));
  const loose = Math.max(...during.flatMap((f) => f.at.map(([x, y], i) => Math.hypot(x - (w / 2 + (before.at[i][0] - w / 2) * scale(f)), y - (h / 2 + (before.at[i][1] - h / 2) * scale(f) + sunk(f))))));
  const far = Math.max(...last.at.map(([x, y], i) => Math.hypot(x - before.at[i][0], y - before.at[i][1])));
  if (still) check(`${what}: and none of it moves`, far < 0.5, `${far.toFixed(2)} px`);
  else {
    check(`${what}: as one sheet, drawing back to ${TITLE_FADE.SMALL} and sinking a little`, Math.abs(scale(last) - TITLE_FADE.SMALL) < 0.002 && Math.abs(sunk(last) - TITLE_FADE.SINK * h) < 1 && loose < 1, `to ${scale(last).toFixed(3)}, ${sunk(last).toFixed(1)} px down; nothing ${loose.toFixed(2)} px out of its place on it`);
    check(`${what}: none of it goes anywhere, into the hole least of all`, far < w * 0.025, `the farthest moves ${far.toFixed(0)} px of ${w}`);
  }
  return { gone, clicked };
}
const selectedLabel = async (page) => (await labels(page)).find((b) => b.selected)?.label ?? null;
const backdropLive = (page) => page.waitForFunction(() => document.querySelector('.title-screen.backdrop-live') && window.__DEBUG__?.engine.getCurrentScene()?.kind === 'TitleScene', null, { timeout: 90000 }).then(() => true, () => false);

const LEFT = () => !document.querySelector('.title-screen');
const boards = async (page) => (await page.waitForFunction(() => window.__DEBUG__?.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning(), null, { timeout: 180000, polling: 250 }).then(() => true, () => false)) && (await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene()?.kind)) === 'ShipInteriorScene';
const speakerBack = (page) => page.waitForFunction(() => {
  const b = document.querySelector('.sound-button');
  return !b.getAttribute('style') && Number(getComputedStyle(b).opacity) === 1 && getComputedStyle(b).pointerEvents !== 'none';
}, null, { timeout: 30000 }).then(() => true, () => false);

// A save as the game writes it, made in a throwaway page, from a player who has the lights back on
// (?beat=doorA holds the flags of that checkpoint).
async function makeSave() {
  const page = await browser.newPage();
  await page.goto(`${BASE}?beat=doorA`);
  await page.waitForFunction(() => window.__DEBUG__?.gameState, null, { timeout: 120000 });
  const json = await page.evaluate(() => {
    return window.__DEBUG__.gameState.toJSON();
  });
  await page.close();
  return json;
}

// 1. No save: the menu, the backdrop, selection, Controls, Settings, quality.
if (runs('menu')) {
  const { page, context, errors } = await open({ clock: true });
  const b = await labels(page);
  // Four: the Chapters button led to the archived levels and went with them (DECISIONS D-44).
  check('five buttons in order', b.map((x) => x.label).join('|') === 'Continue|New game|Levels|Controls|Settings', b.map((x) => x.label).join('|'));
  check('Continue is shown disabled without a save, with the reason', b[0].disabled && /No saved journey/.test(await page.textContent('.title-btn')));
  check('New game starts selected and focused', b[1].selected && b[1].focused);
  check('the kicker reads A deep-space survey', (await page.textContent('.ts-kicker')).trim() === 'A deep-space survey');
  check('the tagline is shown', /went dark past the edge of the charts\.\s*Wake it up\./.test(await page.textContent('.ts-tagline')));
  check('the corner labels are shown, hidden from screen readers', /Exploration/.test(await page.textContent('.ts-hud')) && (await page.getAttribute('.ts-hud', 'aria-hidden')) === 'true');
  check('the title has an accessible name', (await page.getByRole('heading', { level: 1 }).textContent()).trim() === 'Kethra');
  check('the 3D backdrop comes up behind the menu', await backdropLive(page));
  check('the game has not started (flow still at boot)', (await page.evaluate(() => window.__DEBUG__.flow.state)) === 'boot');
  check('without a save the backdrop is the ship over Kethra', await page.evaluate(() => ['title-ship', 'title-moon', 'title-asteroids', 'title-hero-surface'].every((n) => window.__DEBUG__.engine.getCurrentScene().scene.getObjectByName(n))));
  const spin = await page.evaluate(async (step) => {
    const surface = window.__DEBUG__.engine.getCurrentScene().scene.getObjectByName('title-hero-surface');
    const a = surface.rotation.y;
    await (0, eval)(`(${step})`)(60);
    return surface.rotation.y - a;
  }, STEP);
  check('Kethra turns on its own', Math.abs(spin) > 0.004 && Math.abs(spin) < 0.02, `${spin.toFixed(4)} rad in 1 s`);
  const loops = await page.evaluate(() => document.getAnimations().filter((a) => a.effect?.target?.closest?.('.title-screen') && a.effect.getComputedTiming().iterations === Infinity).length);
  check('nothing on the menu loops', loops === 0, `${loops} looping`);

  await page.evaluate(() => {
    window.__swept = false;
    document.addEventListener('animationstart', (e) => e.animationName === 'tb-sweep' && (window.__swept = true));
  });
  await page.keyboard.press('ArrowDown');
  check('ArrowDown selects Levels', (await selectedLabel(page)) === 'Levels');
  check('a light runs along the selected button', await page.waitForFunction(() => window.__swept, null, { timeout: 5000 }).then(() => true, () => false));
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  check('the selection wraps past Settings and skips disabled Continue', (await selectedLabel(page)) === 'New game');
  await page.keyboard.press('End');
  check('End selects Settings', (await selectedLabel(page)) === 'Settings');
  await page.hover('.title-btn:nth-child(3)');
  check('hovering a button selects and focuses it', (await labels(page))[2].selected && (await labels(page))[2].focused);
  await page.hover('.title-btn:nth-child(1)');
  check('hovering disabled Continue does not select it', !(await labels(page))[0].selected);

  await page.click('.title-btn:nth-child(4)');
  await page.waitForSelector('.panel-overlay.visible .title-panel', { timeout: 5000 }).catch(() => {});
  const rows = await page.$$eval('.panel-overlay.visible .controls-list dt', (d) => d.length).catch(() => 0);
  check('Controls opens the controls list', rows > 10, `${rows} actions`);
  check('the engine pauses while a panel is open', await page.evaluate(() => window.__DEBUG__.engine.paused === true));
  await page.keyboard.press('Escape');
  check('Esc closes Controls and focus returns to it', await focused(page, 'Controls'));

  await page.click('.title-btn:nth-child(5)');
  await page.waitForSelector('#settings-panel', { timeout: 5000 }).catch(() => {});
  check('Settings opens the settings panel', !!(await page.$('#settings-panel')));
  check('the panel takes the title palette', (await page.evaluate(() => getComputedStyle(document.querySelector('.panel-overlay')).getPropertyValue('--accent').trim())) === '#35bfff');
  await page.click('#settings-panel .segmented button:has-text("Performance")');
  check('a quality picked on the title reaches the engine', (await page.evaluate(() => window.__DEBUG__.engine.getQualityTier())) === 'low');
  await page.keyboard.press('Escape');
  check('Esc closes Settings and focus returns to it', await focused(page, 'Settings'));
  check('the backdrop draws again after the panel closes', await page.evaluate(() => window.__DEBUG__.engine.paused === false));

  // Every panel closes on a click outside it, and only outside it.
  await page.click('.title-btn:nth-child(5)');
  await page.waitForSelector('#settings-panel', { timeout: 5000 }).catch(() => {});
  const box = await page.$eval('#settings-panel', (p) => p.getBoundingClientRect().toJSON());
  await page.mouse.click(box.x + box.width / 2, box.y + 12);
  await page.waitForTimeout(400);
  check('a click inside Settings leaves it open', !!(await page.$('.panel-overlay.visible #settings-panel')));
  await page.mouse.click(8, 8);
  check('a click outside Settings closes it', (await focused(page, 'Settings')) && (await page.evaluate(() => window.__DEBUG__.engine.paused === false)));
  await page.click('.title-btn:nth-child(4)');
  await page.waitForSelector('.panel-overlay.visible .title-panel', { timeout: 5000 }).catch(() => {});
  await page.mouse.click(1350, 760);
  check('a click outside Controls closes it, and focus returns to it', await focused(page, 'Controls'));

  check('no errors on the page', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
}

// 2. New game: the UI fades, all of it together; then, and not before, the ship feels the hole that has opened over it. Then
// the game loads in the dark the hole leaves.
if (runs('newgame')) {
  const { page, context, errors } = await open({ clock: true });
  await backdropLive(page);
  await page.waitForTimeout(5000);
  const went = await pick(page, 'New game', { looks: [1.2, 1.7, 2.2, 3.2, 4.6, 5.5, 7.5, 8.2, 8.5, 9] });
  const { ship, programs } = went;
  const { gone } = checkFade('New game', went);
  check('New game: the UI has gone before the ship begins to react', gone.t < TIMELINE.budge && ship[0].t > gone.t, `gone at ${gone.t.toFixed(2)} s, the ship from ${ship[0].t.toFixed(2)} s`);
  // The ship: it fights, loses, and falls in, as a heavy thing would, and never by turning round and sliding back.
  const T = TIMELINE;
  const lasts = [T.fight - T.budge, T.shipLost - T.fight, T.capture - T.shipLost, T.vanish - T.capture];
  check('it budges for 1.5 s, tries to escape for 1.5, is out of control for 2.5 and pulled in over 1.5', lasts.every((v, i) => Math.abs(v - [1.5, 1.5, 2.5, 1.5][i]) < 1e-9), lasts.map((v) => v.toFixed(1)).join(', '));
  const during = (a, b) => ship.filter((f) => f.t >= a && f.t < b);
  const size = (v) => Math.hypot(...v);
  const between = (a, b) => (Math.acos(Math.min(1, Math.max(-1, a.reduce((s, x, i) => s + x * b[i], 0) / size(a) / size(b)))) * 180) / Math.PI;
  // The first of it: a tug, felt all through her, and caught.
  const tug = during(T.budge, T.fight);
  const DEG = Math.PI / 180;
  // Her attitude against the one she had: small turns, so twice a quaternion's own parts, about her axes: roll, yaw, pitch.
  const [qx, qy, qz, qw] = tug[0].turn;
  const tipped = tug.map(({ turn: [x, y, z, w] }) => [qw * x - qx * w - qy * z + qz * y, qw * y + qx * z - qy * w - qz * x, qw * z - qx * y + qy * x - qz * w].map((v) => (2 * v) / DEG));
  const lurch = tug.map((f) => tug[0].r - f.r);
  check('first it budges: a lurch toward the hole, of a few metres', Math.max(...lurch) > 0.5 && Math.max(...lurch) < 1.3 && lurch.indexOf(Math.max(...lurch)) / 60 < 0.6, `${Math.max(...lurch).toFixed(2)} units, of a hull 12 long, ${(lurch.indexOf(Math.max(...lurch)) / 60).toFixed(2)} s in`);
  const [rolls, , dips] = [0, 1, 2].map((i) => tipped.map((v) => v[i]));
  const [roll, dip] = [Math.max(...rolls.map(Math.abs)), -Math.min(...dips)];
  check('the nose dips, and it rolls, by 3 to 5 degrees each', roll >= 3 && roll <= 5.3 && dip >= 3 && dip <= 5.3, `rolled ${roll.toFixed(1)}, nose down ${dip.toFixed(1)}`);
  // What is quick in it: where the hull is against the middle of where it was and will be, three frames off.
  const shaking = tug.map((f, i) => (i < 3 || i > tug.length - 4 ? 0 : size(f.at.map((v, k) => v - (tug[i - 3].at[k] + tug[i + 3].at[k]) / 2))));
  const [early, late] = [Math.max(...shaking.slice(0, 25)), Math.max(...shaking.slice(60))];
  check('a shudder goes through the hull and dies away', early > 0.03 && late < early / 6, `${early.toFixed(3)} units off its way at first, ${late.toFixed(3)} by the end`);
  const lit = ship.map((f) => f.lamps / tug[0].lamps);
  const outs = lit.filter((v, i) => v < 0.5 && (i === 0 || lit[i - 1] >= 0.5)).length;
  check('its running lights flicker, once, and stay on after that', Math.min(...lit) < 0.2 && outs <= 2 && lit.every((v, i) => ship[i].t < T.budge + 0.55 || v > 0.999) && shipLamps(T.budge) === 1, `down to ${(Math.min(...lit) * 100).toFixed(0)}%`);
  const end = tug.at(-1);
  const pace = size(end.at.map((v, k) => v - tug.at(-6).at[k])) * 12;
  check('and it steadies, a little nearer than it was: somebody has caught it', size(tipped.at(-1)) < 0.4 && pace < 0.1 && Math.abs(lurch.at(-1) - SHIP_PULL.BUDGE.LURCH * SHIP_PULL.BUDGE.KEPT) < 0.05, `${size(tipped.at(-1)).toFixed(2)} degrees off, ${lurch.at(-1).toFixed(2)} units nearer`);
  const before = during(T.fight, T.fight + 0.35);
  check('the ship burns more than it can keep up, holding its heading for a moment', shipEffort(T.fight + 0.5) > 1.5 && before.every((f) => size(f.spin) < 0.12), `${shipEffort(T.shipLost - 0.1).toFixed(1)} times flat out`);
  const slipped = before[0].r - during(T.shipLost - 0.05, T.shipLost).at(-1).r;
  check('and begins to slip back all the same', slipped > 0.3 && slipped < 3, `${slipped.toFixed(1)} units of ${before[0].r.toFixed(0)}`);
  const lost = during(T.shipLost, T.vanish);
  const share = [0, 1, 2].map((i) => lost.reduce((s, f) => s + Math.abs(f.spin[i]), 0) / 60);
  check('out of control, it turns about all three of its axes at once', Math.min(...share) > 0.45 * Math.max(...share), `roll ${share[0].toFixed(1)}, yaw ${share[1].toFixed(1)}, pitch ${share[2].toFixed(1)} rad`);
  const wander = Math.max(...lost.map((f) => between(f.spin, lost[0].spin)));
  check('about no set axis: which way it goes over keeps changing', wander > 60, `by up to ${wander.toFixed(0)} degrees`);
  const paces = [0, 1, 2, 3, 4, 5, 6].map((i) => during(T.shipLost + i * 0.5, T.shipLost + (i + 1) * 0.5)).map((w) => w.reduce((s, f) => s + size(f.spin), 0) / w.length);
  check('faster and faster', paces.every((p, i) => i === 0 || p > paces[i - 1]) && paces.at(-1) > 1.8 * paces[0], `${paces.map((p) => p.toFixed(2)).join(' ')} rad/s`);
  const snap = Math.max(...lost.slice(1).map((f, i) => size(f.spin.map((v, k) => v - lost[i].spin[k]))));
  check('and smoothly', snap < 0.12, `at most ${snap.toFixed(2)} rad/s from one frame to the next`);
  const falling = during(T.fight, T.vanish - 0.2);
  check('it is never turned round to face away from the hole', Math.max(...falling.map((f) => f.off)) < 140 && falling.at(-1).off < 40, `at most ${Math.max(...falling.map((f) => f.off)).toFixed(0)} degrees off it, ${falling.at(-1).off.toFixed(0)} as it goes in`);
  check('it never holds still on the way', lost.slice(15).every((f, i) => between(f.nose, lost[i].nose) > 4 || size(f.spin) > 0.9));
  const speeds = [0, 1, 2, 3, 4, 5].map((i) => during(T.shipLost + i * 0.6, T.shipLost + (i + 1) * 0.6)).map((w) => (w[0].r - w.at(-1).r) / (w.at(-1).t - w[0].t));
  const gains = speeds.slice(1).map((v, i) => v - speeds[i]);
  check('the nearer it comes the harder it is pulled', gains.every((g) => g > 0) && gains.at(-1) > 2 * gains[0], `${speeds.map((v) => v.toFixed(1)).join(' ')} units/s`);
  check('drawn out toward the hole before it goes, and gone with one last flash', during(T.vanish - 0.4, T.vanish).every((f) => f.drawnOut > 0.9) && during(T.vanish, T.end).every((f) => !f.seen) && during(T.vanish - 0.3, T.vanish).every((f) => f.flash < 0.01) && Math.max(...during(T.vanish, T.vanish + 0.1).map((f) => f.flash)) > 0.3);
  check('nothing is compiled once the hole has opened', programs.every((n) => n === programs[0]), programs.join(' '));
  const dark = await page.waitForFunction(() => document.body.classList.contains('from-void'), null, { timeout: 60000 }).then(() => true, () => false);
  check('it ends on black, and the title is gone', dark && !(await page.$('.title-screen')));
  const intro = await page.waitForFunction(() => performance.getEntriesByName('intro:uncovered').length > 0, null, { timeout: 120000 }).then(() => true, () => false);
  check('New game plays the opening', intro && (await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene()?.showing)) === 'cruise');
  check('the sound button is back for it', await speakerBack(page));
  check('no errors on the page', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
}

// 3. New game clicked before the black hole's lens is linked: its clock holds for that, and the fade does not.
if (runs('early')) {
  const { page, context, errors } = await open({ clock: true });
  await backdropLive(page);
  const went = await pick(page, 'New game', { lensLinks: false, over: () => window.__DEBUG__.engine.getCurrentScene().singularity.t > 0.5 });
  const { gone } = checkFade('New game before the lens is ready', went);
  check('New game before the lens is ready: the fade goes on while the hole waits', gone.t < 0.35, `the hole's clock stands at ${gone.t.toFixed(2)} s as the last of the UI goes`);
  check('no errors on the page', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
}

// 4. A saved journey: Continue first, into the Wren.
if (runs('continue')) {
  const save = await makeSave();
  const { page, context, errors } = await open({ save, clock: true });
  const b = await labels(page);
  check('with a save, Continue is enabled, selected and focused', !b[0].disabled && b[0].selected && b[0].focused);
  await backdropLive(page);
  check('with a save the backdrop is still the ship over Kethra', await page.evaluate(() => ['title-ship', 'title-moon', 'title-hero-surface'].every((n) => window.__DEBUG__.engine.getCurrentScene().scene.getObjectByName(n))));
  checkFade('Continue', await pick(page, 'Continue', { over: LEFT, key: 'Enter' }));
  check('Enter on Continue resumes aboard the Wren', await boards(page));
  check('Continue: the sound button is back for it', await speakerBack(page));
  check('no errors on the page', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
}

// 5. A level picked from the list: the list goes with the title it is open over.
if (runs('level')) {
  const { page, context, errors } = await open({ levels: 2, clock: true });
  await backdropLive(page);
  await page.click('.title-btn:nth-child(3)');
  await page.waitForSelector('.panel-overlay.visible .level-pick', { timeout: 5000 });
  // It has come all the way up.
  await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('.panel-overlay')).opacity) === 1 && document.querySelector('.panel-overlay .panel').getAnimations().length === 0, null, { timeout: 5000 });
  checkFade('A level', await pick(page, 'Turret', { over: LEFT }));
  check('A level: its panel is gone, and the next one will find the overlay as it was', await page.evaluate(() => !document.querySelector('.panel-overlay .panel') && !document.querySelector('.panel-overlay').getAttribute('style')));
  check('A level starts aboard the Wren', await boards(page));
  check('A level: the sound button is back for it', await speakerBack(page));
  check('no errors on the page', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
}

// 6. The astronaut by Isilthe, kept as an alternative backdrop (?title=isilthe).
if (runs('isilthe')) {
  const { page, context, errors } = await open({ query: '?title=isilthe', clock: true });
  await backdropLive(page);
  check('?title=isilthe shows the astronaut by Isilthe: planet, rings and rocks', await page.evaluate(() => ['title-astronaut', 'title-planet-surface', 'title-rings', 'title-ring-rubble', 'title-formations', 'title-asteroids', 'title-embers'].every((n) => window.__DEBUG__.engine.getCurrentScene().scene.getObjectByName(n))));
  const moving = await page.evaluate(async (step) => {
    const s = window.__DEBUG__.engine.getCurrentScene();
    const surface = s.scene.getObjectByName('title-planet-surface');
    const bones = s.scene.getObjectByName('title-astronaut').material.uniforms.uBones.value;
    const a = surface.rotation.y;
    const rocks = s.rocks.report();
    const torso = bones[1].elements.slice();
    await (0, eval)(`(${step})`)(60);
    const after = s.rocks.report();
    return {
      spin: surface.rotation.y - a,
      rocks: after.filter((r, i) => Math.hypot(r.x - rocks[i].x, r.y - rocks[i].y) > 0.001).length,
      breath: bones[1].elements.some((v, i) => Math.abs(v - torso[i]) > 1e-5),
    };
  }, STEP);
  check('Isilthe turns on its own', Math.abs(moving.spin) > 0.008 && Math.abs(moving.spin) < 0.03, `${moving.spin.toFixed(4)} rad in 1 s`);
  check('the drifting rocks move', moving.rocks >= 8, `${moving.rocks} of 12 moved in 1 s`);
  check('the astronaut breathes', moving.breath);
  const lean = await page.evaluate(async (step) => {
    const cam = window.__DEBUG__.engine.getCurrentScene().camera;
    const before = cam.position.x;
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: window.innerWidth - 1, clientY: window.innerHeight / 2 }));
    await (0, eval)(`(${step})`)(90);
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: window.innerWidth / 2, clientY: window.innerHeight / 2 }));
    return cam.position.x - before;
  }, STEP);
  check('the camera leans toward the pointer', lean > 0.02, `${lean.toFixed(3)} units`);
  check('no errors on the page', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
}

// 7. An unreadable save: Continue stays off and says why.
if (runs('unreadable')) {
  const { page, context } = await open({ save: '{not json' });
  const b = await labels(page);
  check('an unreadable save leaves Continue disabled, with the reason', b[0].disabled && /could not be read/.test(await page.textContent('.title-btn')));
  await context.close();
}

// 8. Reduced motion.
if (runs('reduced')) {
  const { page, context, errors } = await open({ reducedMotion: true, clock: true });
  check('reduced motion: the backdrop still comes up', await backdropLive(page));
  const still = await page.evaluate(async () => {
    const cam = window.__DEBUG__.engine.getCurrentScene().camera;
    const a = cam.position.clone();
    await new Promise((r) => setTimeout(r, 800));
    return a.length() < 1e-6 && cam.position.length() < 1e-6;
  });
  check('reduced motion: the camera holds still', still);
  checkFade('reduced motion', await pick(page, 'New game'), { still: true });
  check('no errors on the page', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
}

// 9. The menu, held back until it comes in with the backdrop.
if (runs('held')) {
  // Before the backdrop: only the dark sky, nothing on the menu visible or reachable.
  const context2 = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page2 = await context2.newPage();
  const errors2 = [];
  page2.on('pageerror', (e) => errors2.push(String(e)));
  page2.on('console', (m) => m.type() === 'error' && errors2.push(m.text()));
  await page2.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page2.waitForSelector('.title-btn', { state: 'attached', timeout: 60000 });
  const early = await page2.evaluate(() => ({ live: !!document.querySelector('.title-screen.backdrop-live'), shown: Number(getComputedStyle(document.querySelector('.ts-column')).opacity) > 0.01, inert: document.querySelector('.title-screen').inert }));
  check('before the backdrop, the menu is held back and out of reach', !early.live && !early.shown && early.inert, JSON.stringify(early));
  await page2.keyboard.press('ArrowDown');
  // Both arrive in the same frame.
  const together = await page2.waitForFunction(() => {
    const el = document.querySelector('.title-screen');
    return el.classList.contains('backdrop-live') ? el.classList.contains('revealed') : null;
  }, null, { timeout: 60000, polling: 'raf' }).then((h) => h.jsonValue(), () => false);
  const at = await page2.evaluate(() => Math.round(performance.now()));
  check('the menu and the backdrop come in together', together, `at ${at} ms`);
  check('a key pressed before then changed nothing; New game is selected and focused', (await selectedLabel(page2)) === 'New game' && (await labels(page2))[1].focused);
  check('no errors on the page', errors2.length === 0, errors2.slice(0, 3).join(' | '));
  await context2.close();
}

await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nall title checks passed');
process.exit(failed ? 1 : 0);
