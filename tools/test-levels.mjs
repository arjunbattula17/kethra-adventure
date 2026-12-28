// The seven levels' furniture: the title screen's level select, the level cards, the ?level= shortcut,
// and the background sound of each part of the ship (src/audio/zoneBeds.ts).
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-levels.mjs [outDir]
//
// BASE_URL points it at another server, CDP at a browser already running. Screenshots go to outDir when one is
// given. --part=title or --part=dark runs one half of it.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { patient } from './lib/browser.mjs';

const outDir = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? null;
const PART = process.argv.find((a) => a.startsWith('--part='))?.slice(7) ?? null;
const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
if (outDir) mkdirSync(outDir, { recursive: true });

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `  (${detail})` : ''}`);
};

const browser = process.env.CDP ? await chromium.connectOverCDP(process.env.CDP) : await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
const errors = [];
const newPage = async (context) => {
  const page = patient(await context.newPage());
  // Against a dev server: its live reload would restart the page when a file changes mid-run.
  await page.routeWebSocket(/./, () => {});
  // Every level card that comes up, as it does: one is on screen for two seconds or so, which a slow machine can spend answering.
  await page.addInitScript(() => {
    window.__cards = [];
    let was = null;
    const look = () => {
      const now = window.__DEBUG__?.flow?.levelCard?.showing ?? null;
      if (now && now !== was) window.__cards.push(now);
      was = now;
    };
    new MutationObserver(look).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return page;
};
const shot = async (page, name) => {
  if (outDir) await page.screenshot({ path: join(outDir, `${name}.png`) });
};
const aboard = (page) => page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning(), undefined, { timeout: 180000, polling: 250 });
const title = async (page) => {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.title-screen.revealed', { timeout: 60000 });
};
const card = (page) => page.evaluate(() => window.__DEBUG__.flow.levelCard?.showing ?? null);
const cardShows = (page, text, ms = 30000) => page.waitForFunction((text) => window.__cards.includes(text), text, { timeout: ms, polling: 100 }).then(() => true, () => false);
const bed = (page) => page.evaluate(() => window.__DEBUG__.flow.beds.probe());
const stand = async (page, x, z, settle = 2600) => {
  await page.evaluate(({ x, z }) => {
    const s = window.__DEBUG__.engine.getCurrentScene();
    s.player.teleport({ x, y: 0, z, clone() { return this; } }, 0);
    s.player.rig.position.set(x, 0, z);
  }, { x, z });
  await page.waitForTimeout(settle);
  // By the game's own clock too, which is behind the wall's below ten frames a second.
  const from = await page.evaluate(() => window.__DEBUG__.motion.clocks.game.time);
  await page.waitForFunction(({ from, s }) => window.__DEBUG__.motion.clocks.game.time - from > s, { from, s: settle / 2000 }, { timeout: 30000, polling: 100 });
};
const levelsOpen = async (page) => {
  await page.click('.title-btn[data-action="levels"]');
  await page.waitForSelector('.title-levels .level-pick');
  await page.waitForTimeout(500);
  return page.$$eval('.title-levels .level-pick', (bs) => bs.map((b) => ({ text: b.textContent, disabled: b.disabled, focused: b === document.activeElement })));
};

if (PART !== 'dark') {
const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });

// 1. The title with nothing reached: the Levels entry is there, and every level is listed but off.
{
  const page = await newPage(context);
  await title(page);
  const labels = await page.$$eval('.title-btn .tb-label', (ls) => ls.map((l) => l.textContent));
  check('the title lists Continue, New game, Levels, Controls, Settings', labels.join('|') === 'Continue|New game|Levels|Controls|Settings', labels.join('|'));
  const picks = await levelsOpen(page);
  check('nothing reached: the seven levels are listed, all off, each with the reason', picks.length === 7 && picks.every((p) => p.disabled && /Not reached yet/.test(p.text)), JSON.stringify(picks));
  check('the levels have the story bible’s names', ['Blackout', 'Turret', 'Bridge', 'Cold Restart', 'Dead Weight', 'The Price', 'Run'].every((n, i) => picks[i].text.includes(n) && picks[i].text.includes(`Level ${i + 1}`)));
  await shot(page, 'title-levels-none');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  check('Esc closes the level select and focus returns to Levels', await page.evaluate(() => document.activeElement?.dataset.action === 'levels' && !document.querySelector('.panel-overlay.visible')));
  await shot(page, 'title-menu');

  // 2. The first three reached: they can be picked and the rest cannot; Up and Down move between them; picking one starts there.
  await page.evaluate(() => localStorage.setItem('kethra_levels_v1', '3'));
  await title(page);
  const all = await levelsOpen(page);
  check('three reached: they can be picked, and the other four cannot', all.every((p, i) => p.disabled === i > 2 && /Not reached/.test(p.text) === i > 2), JSON.stringify(all));
  check('the furthest level reached starts focused', all[2].focused);
  await shot(page, 'title-levels-all');
  await page.keyboard.press('ArrowUp');
  check('Up moves to the level above', await page.evaluate(() => document.activeElement?.dataset.level === '2'));
  await page.keyboard.press('Enter');
  await aboard(page);
  check('Level 2 boards at its first beat, with no wake', (await page.evaluate(() => window.__DEBUG__.flow.director.beat)) === 'doorA');
  check('Level 2 starts with its checkpoint saved (lights restored)', await page.evaluate(() => /lights_restored/.test(localStorage.getItem('kethra_save_v3_ship') ?? '')));
  check('the level card names the level', await cardShows(page, 'LEVEL 2 · TURRET', 8000), String(await card(page)));
  await shot(page, 'card-start-2');
  const still = await page.evaluate(() => {
    document.body.classList.add('reduced-motion');
    const el = document.querySelector('.level-card');
    const style = getComputedStyle(el);
    const out = { duration: style.transitionDuration, property: style.transitionProperty };
    document.body.classList.remove('reduced-motion');
    return out;
  });
  check('reduced motion: the card only fades', still.property === 'opacity' && still.duration === '0.2s', JSON.stringify(still));

  // 3. The beds, with the power on: one per kind of place, changing as the player moves.
  await page.mouse.click(640, 360);
  const places = [
    ['electrical', -29.5, 22],
    ['commons', -8, 20],
    ['hall', -15.2, 44],
    ['cargo', -15.2, 54],
    ['engine', -31, 58],
    ['core', -10, 70],
    ['bridge', -15.2, -6],
    ['hall', -27, 8],
    [null, 0, 2],
  ];
  for (const [kind, x, z] of places) {
    await stand(page, x, z);
    const b = await bed(page);
    check(`the bed at ${x}, ${z} is ${kind ?? 'none (the Watch Room)'}`, b.kind === kind, JSON.stringify(b));
    if (kind === 'commons') check('with the power on a bed is at full level, open, with its powered voices', b.level > 0.95 && b.cutoff > 8000 && b.live > 0.95 && b.fade > 0.9, JSON.stringify(b));
  }
  check('the game is muted by the sound setting, beds included (master at 0)', await page.evaluate(() => {
    const a = window.__DEBUG__.audio;
    a.setMuted(true);
    const off = a.outputLevel() === 0;
    a.setMuted(false);
    return off && a.outputLevel() > 0;
  }));
  await page.close();
}

// 4. With a save loaded, a level is picked by a clean reboot onto ?level=.
{
  const page = await newPage(context);
  await title(page);
  check('the save from Level 2 offers Continue', await page.evaluate(() => !document.querySelector('.title-btn').disabled));
  await levelsOpen(page);
  await page.click('.level-pick[data-level="3"]');
  await page.waitForFunction(() => window.__DEBUG__?.flow.director, undefined, { timeout: 180000, polling: 250 });
  await aboard(page);
  check('Level 3 boards at its first beat', (await page.evaluate(() => window.__DEBUG__.flow.director.beat)) === 'doorB');
  check('the address no longer carries ?level', !/level=/.test(page.url()), page.url());
  check('Level 3 starts with its checkpoint saved (the hull clear)', await page.evaluate(() => /hull_clear/.test(localStorage.getItem('kethra_save_v3_ship') ?? '')));
  check('the level card names the level', await cardShows(page, 'LEVEL 3 · BRIDGE', 8000), String(await card(page)));

  // 5. Every other level, from its address: at its first beat, saved, with what came before it earned.
  for (const [level, beat, flag, name] of [[1, 'wake', 'helm_locked', null], [4, 'loop', 'act2', 'LEVEL 4 · COLD RESTART'], [5, 'suit', 'quill_awake', 'LEVEL 5 · DEAD WEIGHT'], [6, 'dock', 'carrow_awake', 'LEVEL 6 · THE PRICE'], [7, 'plan', 'mbeki_awake', 'LEVEL 7 · RUN']]) {
    await page.goto(`${BASE}?level=${level}&tier=low&coach=off`, { waitUntil: 'domcontentloaded' });
    await aboard(page);
    const at = await page.evaluate(() => ({ beat: window.__DEBUG__.flow.director.beat, save: localStorage.getItem('kethra_save_v3_ship') ?? '', points: window.__DEBUG__.gameState.data.unspentPoints }));
    check(`Level ${level} boards at its first beat`, at.beat === beat, at.beat);
    check(`Level ${level} starts with its checkpoint saved`, at.save.includes(flag));
    check(`Level ${level} has a skill point for each level before it`, at.points >= level - 1, `${at.points}`);
    if (name) check(`the level card names it: ${name}`, await cardShows(page, name, 9000), String(await card(page)));
  }
  await page.close();
}
await context.close();
}

// 6. The blackout: beds darker and quieter; the cards in play; reaching a level is recorded.
if (PART !== 'title') {
  const fresh = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await newPage(fresh);
  await page.goto(`${BASE}?beat=console&coach=off`, { waitUntil: 'domcontentloaded' });
  await aboard(page);
  await page.evaluate(() => window.__DEBUG__.gameState.setFlag('tutorial_done'));
  await stand(page, -8, 20, 800);
  check('before any click or key no bed has started', (await bed(page)).kind === null);
  await page.mouse.click(640, 360);
  check('in Level 1 only Level 1 is recorded as reached', (await page.evaluate(() => localStorage.getItem('kethra_levels_v1'))) === '1');
  await stand(page, -8, 20);
  const dark = await bed(page);
  check('in the blackout the Commons bed is at half level, closed down, its powered voices silent', dark.kind === 'commons' && Math.abs(dark.level - 0.5) < 0.05 && dark.cutoff < 500 && dark.live < 0.02, JSON.stringify(dark));
  // At the power board, where the game itself says it is used from, facing it.
  await page.evaluate(() => {
    const s = window.__DEBUG__.engine.getCurrentScene();
    const d = window.__DEBUG__.flow.director;
    const { goal } = d.orion;
    s.player.rig.position.set(goal.x, 0, goal.z);
    s.player.yaw = Math.atan2(goal.x - goal.tx, goal.z - goal.tz);
    s.player.rig.rotation.set(0, s.player.yaw, 0);
  });
  await page.waitForTimeout(900);
  await page.keyboard.press('KeyE');
  await page.waitForSelector('.panel-overlay.visible', { timeout: 5000 });
  // A card that comes while a puzzle is open waits for it to close, and keeps its place in the queue.
  await page.evaluate(() => window.__DEBUG__.bus.emit('level:card', { kind: 'start', level: 3 }));
  await page.waitForTimeout(900);
  check('no card shows over an open puzzle', (await card(page)) === null);
  check('the board solves', await page.evaluate(() => window.__kethra.solve('wiring')));
  check('the waiting card shows once the puzzle has closed', await cardShows(page, 'LEVEL 3 · BRIDGE'), String(await card(page)));
  check('the lights coming back show LEVEL 1 · COMPLETE', await cardShows(page, 'LEVEL 1 · COMPLETE'), String(await card(page)));
  await shot(page, 'card-complete-1');
  await cardShows(page, 'LEVEL 2 · TURRET');
  const came = await page.evaluate(() => window.__cards);
  check('then LEVEL 2 · TURRET', came.includes('LEVEL 2 · TURRET') && came.indexOf('LEVEL 2 · TURRET') > came.indexOf('LEVEL 1 · COMPLETE'), came.join(' | '));
  await shot(page, 'card-start-2-in-play');
  await page.waitForTimeout(1500);
  const lit = await bed(page);
  check('with the lights back the Electrical bed is up: full level, open, buzzing', lit.kind === 'electrical' && lit.level > 0.95 && lit.cutoff > 8000 && lit.live > 0.95, JSON.stringify(lit));
  check('reaching Level 2 is recorded for the level select', (await page.evaluate(() => localStorage.getItem('kethra_levels_v1'))) === '2');
  await fresh.close();
}

await browser.close();
const unique = [...new Set(errors)];
check('no console errors', unique.length === 0, unique.slice(0, 6).join(' | '));
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exitCode = failed ? 1 : 0;
