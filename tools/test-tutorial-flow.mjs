// End-to-end check of the opening: game loads -> tutorial -> guided to the desk -> interact with
// the console monitor -> its boot and Belt Run on its screen -> out of the chair with progression
// unlocked. Fails loudly if the game can start any earlier.
//
// Everything except the look step is driven through real input: keydown/keyup on the page, a real
// walk across the room, a real E-press resolved by InteractionSystem. The look step nudges
// PlayerController.yaw directly, because headless Chromium will not grant pointer lock and
// mouse-look is the only input path that needs it — the gate it clears (accumulated yaw + pitch) is
// still the real one.
//
// Every wait here polls for a condition rather than sleeping a fixed time. Under this harness's
// software renderer the scene boots in ~20s where real hardware takes ~2s, and the tutorial only
// advances on frames, so fixed delays tuned on one machine mean nothing on another.
//
// Usage: node tools/test-tutorial-flow.mjs [baseUrl] [outDir]
import { chromium } from 'playwright';
import fs from 'node:fs';

const baseUrl = process.argv[2] || 'http://localhost:5180';
const outDir = process.argv[3] || 'renders/tutorial-flow';
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  // PW_CHANNEL=chrome runs the installed Chrome instead of Playwright's bundled browser.
  channel: process.env.PW_CHANNEL || undefined,
  args: [
    '--use-gl=angle',
    '--enable-unsafe-swiftshader',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
  ],
});
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
const errors = [];
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push('CONSOLE ' + msg.text());
});

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`);
}

const shot = (name) => page.screenshot({ path: `${outDir}/${name}.png` });
const cardTitle = () => page.$eval('.tut-card.visible .tut-title', (el) => el.textContent).catch(() => null);
const promptText = () => page.$eval('#interact-prompt.visible', (el) => el.textContent).catch(() => null);

async function until(fn, timeout = 45000) {
  const started = Date.now();
  for (;;) {
    if (await fn()) return true;
    if (Date.now() - started > timeout) return false;
    await page.waitForTimeout(200);
  }
}
const waitForCard = (title, timeout) => until(async () => (await cardTitle()) === title, timeout);

async function setPlayer(x, z, yaw) {
  await page.evaluate(
    ([px, pz, pyaw]) => {
      const { player } = window.__DEBUG__?.engine.getCurrentScene();
      player.rig.position.set(px, 1.7, pz);
      player.velocityY = 0;
      player.yaw = pyaw;
    },
    [x, z, yaw],
  );
}

await page.goto(baseUrl + '/?newGame=1', { waitUntil: 'load' });
// A fresh game now opens on the drifting-ship intro cinematic. Verify it arrived, then skip it
// (Space) to hand over to the interior + tutorial without sitting through the full timeline.
check('a new game opens on the intro cinematic', await until(async () =>
  await page.evaluate(() => window.__DEBUG__?.engine?.getCurrentScene?.()?.kind === 'IntroScene'), 180000));
await shot('00_intro');
await page.waitForTimeout(600);
// Cinematics skip on a held key (src/ui/HoldToSkip.ts) once the hint is up. The intro shows the
// hint only after the interior has built under the loading screen, which is slow under software
// rendering, so this uses the same long timeout as the intro's arrival.
await page.waitForSelector('.hold-skip', { timeout: 180000 });
await page.keyboard.down('Space');
await page.waitForTimeout(1100);
await page.keyboard.up('Space');
// Options are waitForFunction's THIRD parameter — passing them second silently makes them the
// page function's argument and leaves the default 30s timeout in force, which the boot warm-up
// frame (a single long task under software rendering) then blows through. Interval polling for
// the same reason: nothing services rAF while that task runs.
await page.waitForFunction(() => window.__DEBUG__?.flow?.tutorial != null, undefined, { timeout: 180000, polling: 500 });
// Software rasterisation makes the default tier a slideshow; the flow under test is unaffected.
await page.evaluate(() => window.__DEBUG__.engine.setManualQualityTier('low'));

// 1. Nothing starts on its own. The first thing the player ever sees is the tutorial.
check('tutorial reaches its first step', await until(async () => (await cardTitle()) !== null, 120000));
check('tutorial card is the first thing shown', (await cardTitle()) === 'Take the helm', (await cardTitle()) ?? 'no card');
// Belt Run is made ready under the tutorial (GameFlow.prepareBeltRun), but it must not have begun.
check('first game does not auto-start on load', !(await page.evaluate(() => (() => { const p = window.__DEBUG__?.flow?.beltRun?.state?.().phase; return !!p && p !== 'idle'; })())));
// Emergency power until the navigation console boots.
check('the Wren wakes on emergency power', (await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().power?.stage)) === 'emergency');
// This browser profile has never finished the opening, so the whole-tutorial skip must not be
// offered (the cold-open caption skip hint has its own label and is gone by the time the first
// card is up).
check('a first-time player is not offered the tutorial skip', !(await page.$('.tut-skip.visible')));
await shot('01_step_look');

// 2. Look step. First, press Tab well before the tutorial asks for it: the HUD advertises
//    "TAB — Character" from the very first frame, so a player trying it early is ordinary, and it
//    must not pre-satisfy the step whose whole job is to teach the character sheet.
await page.keyboard.press('Tab');
await until(async () => !!(await page.$('.panel-overlay.visible')), 15000);
await page.keyboard.press('Tab');
await until(async () => !(await page.$('.panel-overlay.visible')), 15000);

for (let i = 0; i < 8; i++) {
  await page.evaluate(() => {
    window.__DEBUG__.engine.getCurrentScene().player.yaw += 0.35;
  });
  await page.waitForTimeout(120);
}
check('look step clears once the player has looked around', await waitForCard('Find your footing'));
await shot('02_step_move');

// 3. The console must refuse to boot before the tutorial gets there.
await setPlayer(0, -3.3, 0);
await until(async () => (await promptText()) !== null, 15000);
const lockedPrompt = await promptText();
check('console reads as offline before the tutorial unlocks it', (lockedPrompt ?? '').includes('offline'), lockedPrompt ?? 'no prompt');
await page.keyboard.press('KeyE');
const toastShown = await until(async () => !!(await page.$('.toast')), 10000);
const toast = await page.$eval('.toast', (el) => el.textContent).catch(() => null);
check('early E on the console does not start the first game', !(await page.evaluate(() => !!window.__DEBUG__?.engine.getCurrentScene()?.ship)));
check('early E explains why, rather than doing nothing', toastShown && (toast ?? '').includes('still rebooting'), toast ?? 'no toast');
await shot('03_console_locked');
// Back to spawn facing the console: the look step left the camera pointing off to one side, and
// step 6 below walks the room for real.
await setPlayer(0, 4, 0);

// 4. Move step, on real key presses.
for (const key of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'Space']) {
  await page.keyboard.down(key);
  await page.waitForTimeout(200);
  await page.keyboard.up(key);
  await page.waitForTimeout(120);
}
check('move step clears on W/A/S/D', await waitForCard('Know your skills'));
const sheetStepLabel = await page.$eval('.tut-card.visible .tut-step', (el) => el.textContent).catch(() => null);
check('character-sheet step is not pre-completed by the earlier Tab', sheetStepLabel === 'Step 3 / 5', sheetStepLabel ?? 'no step label');
await shot('04_step_sheet');

// 5. Character sheet step, on the real panel.
await page.keyboard.press('Tab');
check('Tab opens the character sheet', await until(async () => !!(await page.$('.panel-overlay.visible')), 10000));
await page.waitForTimeout(600); // the overlay fades in over 0.25s — shoot it settled, not mid-fade
await shot('05_character_sheet');
await page.keyboard.press('Tab');
check('character-sheet step clears once it is closed again', await waitForCard('Reach the console'));
await shot('06_step_approach');

// 6. Walk to the desk for real. Spawn faces the console, so holding W is the whole journey.
check('waypoint marker is guiding the player', !!(await page.$('.tut-waypoint.visible')));

// Turned directly away from the marker, the off-screen arrow clamps to the bottom of the viewport
// — which is where the instruction card lives. It must not end up sitting on the card's own text.
await page.evaluate(() => {
  window.__DEBUG__.engine.getCurrentScene().player.yaw = Math.PI;
});
await page.waitForTimeout(800);
const markerOverlapsCard = await page.evaluate(() => {
  const card = document.querySelector('.tut-card.visible')?.getBoundingClientRect();
  const marker = document.querySelector('.tut-waypoint.visible')?.getBoundingClientRect();
  if (!card || !marker) return 'missing element';
  const clear = marker.right < card.left || marker.left > card.right || marker.bottom < card.top || marker.top > card.bottom;
  return clear ? false : `card ${JSON.stringify(card)} marker ${JSON.stringify(marker)}`;
});
check('waypoint marker never covers the instruction card', markerOverlapsCard === false, String(markerOverlapsCard));
await shot('06b_marker_behind_player');
await page.evaluate(() => {
  window.__DEBUG__.engine.getCurrentScene().player.yaw = 0;
});
await page.waitForTimeout(400);

await page.keyboard.down('KeyW');
const arrived = await waitForCard('Bring it online', 30000);
await page.keyboard.up('KeyW');
check('reaching the desk clears the approach step', arrived);
await shot('07_step_boot');

// 7. The monitor is the start point, and E on it is the handover.
await until(async () => (await promptText())?.includes('Boot Navigation Console'), 15000);
const bootPrompt = await promptText();
check('monitor offers the boot prompt at the desk', (bootPrompt ?? '').includes('Boot Navigation Console'), bootPrompt ?? 'no prompt');
await page.keyboard.press('KeyE');
// E first glides the player down into the pilot chair; the handover captions only start once
// seated. Verify the seat is actually reached — position, seated eye height, and level yaw —
// while the interior is still the current scene.
check('pressing E seats the player in the pilot chair first', await until(async () => await page.evaluate(() => {
  const s = window.__DEBUG__?.engine.getCurrentScene();
  if (!s?.player) return false;
  const p = s.player.rig.position;
  return Math.abs(p.x) < 0.05 && Math.abs(p.z - -4.06) < 0.08 && Math.abs(s.camera.position.y - 1.24) < 0.04 && Math.abs(s.player.yaw % (Math.PI * 2)) < 0.05;
}), 15000));
await shot('08_seated_at_console');
// The boot lights the console's centre screen with Belt Run, aboard: the scene stays the Wren. The
// game's shaders may still be compiling under software rendering, so the wait is generous.
check('booting the console starts Belt Run on its screen, aboard the Wren', await until(async () => await page.evaluate(() => window.__DEBUG__?.flow?.beltRun?.state().phase === 'boot' && window.__DEBUG__.engine.getCurrentScene().kind === 'ShipInteriorScene' && window.__DEBUG__.engine.getCurrentScene().navScreen.visible), 120000));
check('the boot brings navigation power up', await until(async () => (await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().power?.stage)) === 'navigation', 10000));
await shot('09_console_boot');

// The tutorial has to leave nothing behind — DOM, body class, or scene objects.
const leftovers = await page.evaluate(() => {
  const scene = window.__DEBUG__?.engine.getCurrentScene().scene;
  return {
    dom: !!document.querySelector('.tut-root'),
    bodyClass: document.body.classList.contains('tutorial-active'),
    pillar: !!scene.getObjectByName('tutorial-beacon-pillar'),
    bracket: !!scene.getObjectByName('tutorial-beacon-bracket'),
  };
});
check('tutorial cleans itself up at the handover', !Object.values(leftovers).some(Boolean), JSON.stringify(leftovers));

// 8. The boot's scan ends with the Wren on the screen and the ship in the player's hands: MG1 Belt
//    Run, on the console. tools/test-beltrun-sim.mjs proves every run can be flown,
//    tools/test-mg1-flow.mjs plays it through.
check('the boot hands the ship to the player', await until(async () => await page.evaluate(() => window.__DEBUG__?.flow?.beltRun?.state().phase === 'fly'), 180000));
await shot('10_mg1_flying');
const mg1 = () => page.evaluate(() => window.__DEBUG__.flow.beltRun.state());
await page.keyboard.down('KeyD');
await page.waitForTimeout(500);
await page.keyboard.up('KeyD');
check('D steers the ship right', (await mg1()).ship.x > 0.5);
check('the player has not moved from the chair', await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().player.enabled === false));
// The harness's win (F2 in ?debug) goes straight to the arrival.
await page.evaluate(() => window.__DEBUG__.miniGame()?.win());
check('winning MG1 leans the view over the chart, still aboard', await until(async () => await page.evaluate(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && window.__DEBUG__.engine.getCurrentScene().player.pitch < -0.38), 60000));
await shot('11a_mg1_chart');
check('the locked course is saved for the desk screen', await page.evaluate(() => (window.__DEBUG__.gameState.data.course?.points.length ?? 0) >= 9));
check('control returns once the player stands', await until(async () => await page.evaluate(() => window.__DEBUG__?.engine.getCurrentScene()?.player?.enabled === true), 30000));
check('after the boot and the run, navigation is online', (await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().power?.stage)) === 'navigation');

const postFlags = await page.evaluate(() => ({
  flags: window.__DEBUG__.gameState.data.flags,
  planets: window.__DEBUG__.gameState.data.planetsUnlocked,
  crosshairHidden: document.getElementById('crosshair')?.classList.contains('hidden'),
}));
check('the locked course sets the progression flags', ['tutorial_battle_complete', 'galaxy_revealed', 'logs_available', 'damage_assessed'].every((f) => postFlags.flags.includes(f)) && postFlags.planets.includes('kethra'), JSON.stringify(postFlags));
check('crosshair is restored after the run', postFlags.crosshairHidden === false, JSON.stringify(postFlags.crosshairHidden));
await shot('11_back_on_ship');

// 9. A player who has already been through the opening never sees it again.
await page.goto(baseUrl + '/?skipIntro=1&newGame=1', { waitUntil: 'load' });
await page.waitForFunction(() => !!window.__DEBUG__?.engine?.getCurrentScene?.(), undefined, { timeout: 180000, polling: 500 });
await page.waitForTimeout(3000);
check('a returning player gets no tutorial', !(await page.$('.tut-card')) && !(await page.evaluate(() => !!window.__DEBUG__.flow.tutorial)));
check('a returning player gets no auto-started game either', !(await page.evaluate(() => (() => { const p = window.__DEBUG__?.flow?.beltRun?.state?.().phase; return !!p && p !== 'idle'; })())));

// 10. A returning player who starts a NEW game gets the tutorial-skip offer — this profile earned
//     it by reaching the handover earlier in this very run — and Enter jumps the whole tutorial,
//     landing on the same handover path (the sit-down, then the console's boot).
await page.goto(baseUrl + '/?newGame=1', { waitUntil: 'load' });
// The intro cinematic plays for returning players too (and stays skippable for everyone).
await until(async () => await page.evaluate(() => window.__DEBUG__?.engine?.getCurrentScene?.()?.kind === 'IntroScene'), 180000);
await page.waitForTimeout(600);
// Cinematics skip on a held key (src/ui/HoldToSkip.ts) once the hint is up. The intro shows the
// hint only after the interior has built under the loading screen, which is slow under software
// rendering, so this uses the same long timeout as the intro's arrival.
await page.waitForSelector('.hold-skip', { timeout: 180000 });
await page.keyboard.down('Space');
await page.waitForTimeout(1100);
await page.keyboard.up('Space');
await page.waitForFunction(() => window.__DEBUG__?.flow?.tutorial != null, undefined, { timeout: 180000, polling: 500 });
check('a returning new game reaches the tutorial again', await until(async () => (await cardTitle()) === 'Take the helm', 120000));
check('a returning player is offered the tutorial skip', await until(async () => {
  const label = await page.$eval('.tut-skip.visible', (el) => el.textContent).catch(() => null);
  return (label ?? '').includes('Skip tutorial');
}, 15000));
await shot('12_skip_offer');
await page.waitForTimeout(1500); // the skip arms one second after the first card
await page.keyboard.press('Enter');
check('Enter skips the tutorial into the console’s boot', await until(async () => await page.evaluate(() => (() => { const p = window.__DEBUG__?.flow?.beltRun?.state?.().phase; return !!p && p !== 'idle'; })()), 180000));
check('the skipped tutorial cleans itself up too', !(await page.$('.tut-root')) && !(await page.evaluate(() => document.body.classList.contains('tutorial-active'))));
await shot('13_skipped_into_boot');

check('no page or console errors during the opening', errors.length === 0, errors.join(' | '));

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed. Screenshots in ${outDir}/`);
await browser.close();
process.exit(failed.length === 0 ? 0 : 1);
