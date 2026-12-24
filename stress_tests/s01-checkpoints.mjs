// Saves and checkpoints (the brief's §6.5 and §2.4.6): Continue resumes at each of the five
// checkpoints with the ship as that checkpoint leaves it, in a clean state; a save from the old
// three-level game is ignored without an error; an unreadable save says so and a new game still
// starts; and "Restart from checkpoint" in the pause menu goes back to the last one.
//
//   node stress_tests/s01-checkpoints.mjs
import { launch, newPage, boot, aboard, view, atDoor, wait, pressEsc, check, done, SAVE_KEY } from './wake-lib.mjs';
import { RELINK_TERMINAL } from '../src/ship/interior/shipLayout.ts';
import { levelOf } from '../src/ship/wake/beats.ts';

/** The level select's own record of the furthest level reached (core/LevelsReached.ts). */
const LEVELS_KEY = 'kethra_levels_v1';

const browser = await launch();
const pages = [];

/**
 * Each checkpoint: the beat it resumes at, and the ship a player finds there. `turret` is both
 * Flight Bay doors, which share a circuit and open together; `bridge` is the Bridge door.
 */
const CHECKPOINTS = [
  { beat: 'console', objective: 'Route power at Electrical.', power: 'emergency', turret: 0, bridge: 0, flag: 'awake' },
  { beat: 'doorA', objective: 'Reach the flight bay.', power: 'full', turret: 0, bridge: 0, flag: 'lights_restored' },
  { beat: 'flightSeat', objective: 'Take the flight seat.', power: 'full', turret: 1, bridge: 0, flag: 'door_a_open' },
  { beat: 'doorB', objective: 'Reach the bridge.', power: 'full', turret: 1, bridge: 0, flag: 'hull_clear' },
  { beat: 'pilot', objective: 'Take the pilot’s seat.', power: 'full', turret: 1, bridge: 1, flag: 'door_b_open' },
];

for (const c of CHECKPOINTS) {
  const page = await newPage(browser);
  pages.push(page);
  // Reach the checkpoint, then save through the game's own button (character sheet, Save now).
  await boot(page, `?beat=${c.beat}&tier=low`);
  await aboard(page, c.beat);
  await page.keyboard.press('Tab');
  await page.getByRole('button', { name: 'Save now' }).click();
  await page.keyboard.press('Escape');
  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').flags ?? [], SAVE_KEY);
  check(`${c.beat}: the save holds this checkpoint's flag (${c.flag})`, saved.includes(c.flag));
  const reached = await page.evaluate((key) => localStorage.getItem(key), LEVELS_KEY);
  check(`${c.beat}: the level select records Level ${levelOf(c.beat)} as reached`, reached === String(levelOf(c.beat)), String(reached));

  // The title, then Continue.
  await boot(page, '?tier=low');
  await page.waitForSelector('.title-btn', { timeout: 60000 });
  const cont = page.getByRole('button', { name: /Continue/ });
  check(`${c.beat}: Continue is offered for a save made in this game`, await cont.isEnabled());
  await cont.click();
  await aboard(page, c.beat);
  const v = await view(page);
  check(`${c.beat}: Continue resumes at the checkpoint`, v.beat === c.beat && v.objective === c.objective, `beat ${v.beat}, "${v.objective}"`);
  check(`${c.beat}: the lights are ${c.power === 'full' ? 'on' : 'still out'}`, v.power === c.power, String(v.power));
  check(`${c.beat}: the doors stand as the checkpoint left them`, v.turretFore === c.turret && v.turretPort === c.turret && v.bridge === c.bridge, `turret ${v.turretFore} and ${v.turretPort}, bridge ${v.bridge}`);
  check(`${c.beat}: Continue leaves the level select's record as it was`, (await page.evaluate((key) => localStorage.getItem(key), LEVELS_KEY)) === reached);
  check(`${c.beat}: clean state (no panel open, the player has control)`, !v.panel && v.free);
  await page.context().close();
}

// A save from the three-level game, under its old key: ignored, not migrated, no error.
{
  const old = JSON.stringify({ scene: 'planet_kethra', flags: ['tutorial_battle_complete', 'galaxy_revealed', 'kethra_mechanism_solved'], level: 3, xp: 40, planetsUnlocked: ['kethra', 'vessek'] });
  const page = await newPage(browser, { storage: { kethra_save_v1: old, kethra_chapters_v1: '{"kethra":"{}"}' } });
  pages.push(page);
  await boot(page, '?tier=low');
  await page.waitForSelector('.title-btn', { timeout: 60000 });
  check('an old save: Continue is not offered', await page.getByRole('button', { name: /Continue/ }).isDisabled());
  check('an old save: the title has no Chapters button', (await page.getByRole('button', { name: 'Chapters' }).count()) === 0);
  check('an old save: it is left where it was (ignored, not deleted or rewritten)', (await page.evaluate(() => localStorage.getItem('kethra_save_v1'))) === old);
  check('an old save: nothing writes the chapter store', (await page.evaluate(() => localStorage.getItem('kethra_chapters_v1'))) === '{"kethra":"{}"}');
  await page.context().close();
}

// A save from before the flight to Kethra (DECISIONS D-58), when a game with a debris laser stood in its place,
// under the name `clearance`: Continue resumes at the same checkpoint, and how the player did is kept.
{
  const record = (mistakes, hintsUsed, hintsOffered, solved) => ({ mistakes, hintsUsed, hintsOffered, solved });
  const old = JSON.stringify({
    scene: 'ship_interior', objective: 'Clear the asteroids.', level: 1, xp: 30,
    flags: ['awake', 'tutorial_done', 'lights_restored', 'door_a_open', 'hull_clear'],
    attributes: { insight: 1, archaeology: 1, engineering: 3, traversal: 1, persuasion: 1, perception: 2 },
    performance: { relink: record(0, [], 3, true), bypassA: record(0, [], 2, true), clearance: record(2, ['assist'], 1, true), bypassB: record(0, [], 2, false) },
  });
  const page = await newPage(browser, { storage: { [SAVE_KEY]: old, [LEVELS_KEY]: '3' } });
  pages.push(page);
  await boot(page, '?tier=low&coach=off');
  await page.waitForSelector('.title-btn', { timeout: 60000 });
  await page.getByRole('button', { name: /Continue/ }).click();
  await aboard(page, 'doorB');
  const v = await view(page);
  check('a save from the debris laser: resumes past it, with Level 3’s objective', v.beat === 'doorB' && v.objective === 'Reach the bridge.' && v.turretFore === 1 && v.turretPort === 1 && v.bridge === 0, `beat ${v.beat}, "${v.objective}"`);
  check('a save from the debris laser: its stat is not awarded again', v.stats.engineering === 3, `engineering ${v.stats.engineering}`);
  const kept = await page.evaluate(() => window.__DEBUG__.gameState.data.performance.approach);
  check('a save from the debris laser: its record counts as the flight’s', kept.mistakes === 2 && kept.hintsUsed.join() === 'guide' && kept.solved === true, JSON.stringify(kept));
  await page.context().close();
}

// An unreadable save under the new key.
{
  const page = await newPage(browser, { storage: { [SAVE_KEY]: '{not json' } });
  pages.push(page);
  page.on('console', () => {});
  await boot(page, '?tier=low');
  await page.waitForSelector('.title-btn', { timeout: 60000 });
  // The menu comes in with the backdrop: wait for it before reading it.
  await page.getByRole('button', { name: 'New game' }).waitFor({ state: 'visible', timeout: 30000 });
  check('an unreadable save: Continue is off and says why', (await page.getByRole('button', { name: /Continue/ }).isDisabled()) && (await page.getByRole('button', { name: /could not be read/ }).count()) === 1);
  await page.getByRole('button', { name: 'New game' }).click();
  await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'IntroScene', undefined, { timeout: 120000 });
  check('an unreadable save: New game still starts', true);
  await page.context().close();
}

// Restart from checkpoint, from the pause menu.
{
  const page = await newPage(browser);
  pages.push(page);
  await boot(page, '?beat=doorA&tier=low');
  await aboard(page, 'doorA');
  await page.keyboard.press('Tab');
  await page.getByRole('button', { name: 'Save now' }).click();
  await page.keyboard.press('Escape');
  // Try the door, so the game has moved on from the checkpoint.
  await atDoor(page, 'turretPort');
  await wait(page, 0.3);
  await page.keyboard.press('KeyE');
  await aboard(page, 'bypassA');
  await pressEsc(page);
  await page.getByRole('button', { name: 'Restart from checkpoint' }).click();
  await aboard(page, 'doorA');
  const v = await view(page);
  check('restart: back at the checkpoint, with its objective', v.beat === 'doorA' && v.objective === 'Reach the flight bay.', `beat ${v.beat}, "${v.objective}"`);
  // The lights' checkpoint resumes at the power board in Electrical (WakeDirector.resumePose).
  check('restart: the player is back where the checkpoint stands them, with control', Math.abs(v.x - RELINK_TERMINAL.approachX) < 0.2 && Math.abs(v.z - RELINK_TERMINAL.z) < 0.2 && v.free, `${v.x.toFixed(2)}, ${v.z.toFixed(2)}`);
  check('restart: the stat the checkpoint awarded is not awarded twice', v.stats.engineering === 2, `engineering ${v.stats.engineering}`);
  await page.context().close();
}

await browser.close();
done(pages);
