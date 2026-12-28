// Saves and checkpoints (the brief's §6.5 and §2.4.6; DECISIONS D-64): Continue resumes at every one of the
// story's checkpoints with the ship as that checkpoint leaves it, in a clean state; a save from the old
// three-level game is ignored without an error, and one from the short game before the story resumes where it
// stood; an unreadable save says so and a new game still starts; and "Restart from checkpoint" in the pause
// menu goes back to the last one.
//
//   node stress_tests/s01-checkpoints.mjs [1/3 | 2/3 | 3/3 | old]     (a share of the checkpoints, or the other cases, alone)
import { launch, newPage, boot, aboard, view, atDoor, wait, pressEsc, check, done, SAVE_KEY } from './wake-lib.mjs';
import { RELINK_TERMINAL } from '../src/ship/interior/shipLayout.ts';
import { CHECKPOINTS as FLAGS, levelOf, reached as past } from '../src/ship/wake/beats.ts';
import { STRINGS } from '../src/content/strings.ts';

/** The level select's own record of the furthest level reached (core/LevelsReached.ts). */
const LEVELS_KEY = 'kethra_levels_v1';

const browser = await launch();
const pages = [];

const PART = process.argv[2] ?? null;

/** What each checkpoint asks of a player who resumes there. */
const OBJECTIVE = { coffee: 'coffee', console: 'console.reach', doorA: 'door.open', turretSeat: 'turret.seat', doorB: 'door.other', helmLog: 'helm.log', pods: 'pods', loop: 'loop', thaw: 'thaw', suit: 'suit', wreck: 'wreck.log', cell: 'cell', dock: 'dock', anchorage: 'anchorage', stabiliser: 'stabiliser', plan: 'plan', run: 'run', run2: 'run', run3: 'run', home: 'home' };

/**
 * Each checkpoint: the beat it resumes at, and the ship a player finds there. `turret` is both Turret Bay doors, which
 * share a circuit and open together; `bridge` is the Bridge door. The power is not looked at where the lamps are part
 * way: the last quiet night, and the run. The *Meridian* has had none for eight months. 'wake' has a cinematic of its own, and leaves the player at 'console'.
 */
const CHECKPOINTS = FLAGS.filter((c) => c.beat !== 'wake')
  .map(({ beat, flag }) => ({
    beat, flag, objective: STRINGS[`objective.${OBJECTIVE[beat]}`],
    power: beat === 'coffee' || beat.startsWith('run') ? null : beat === 'console' || beat === 'wreck' ? 'emergency' : 'full',
    turret: beat === 'coffee' || past(beat, 'turretSeat') ? 1 : 0,
    bridge: past(beat, 'helmLog') ? 1 : 0,
  }))
  .filter((_c, i) => { const [n, of] = (PART === 'old' ? '0/1' : PART ?? '1/1').split('/').map(Number); return i % of === n - 1; });

for (const c of CHECKPOINTS) {
  const page = await newPage(browser);
  pages.push(page);
  // Reach the checkpoint, then save through the game's own button (character sheet, Save now).
  await boot(page, `?beat=${c.beat}&tier=low&coach=off`);
  await aboard(page, c.beat);
  await page.keyboard.press('Tab');
  await page.getByRole('button', { name: 'Save now' }).click();
  await page.keyboard.press('Escape');
  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').flags ?? [], SAVE_KEY);
  check(`${c.beat}: the save holds this checkpoint's flag (${c.flag})`, saved.includes(c.flag));
  const reached = await page.evaluate((key) => localStorage.getItem(key), LEVELS_KEY);
  check(`${c.beat}: the level select records Level ${levelOf(c.beat)} as reached`, (reached ?? '0') === String(levelOf(c.beat)), String(reached));

  // The title, then Continue. Coach marks off: at the first scene the two prompts that teach moving come before control.
  await boot(page, '?tier=low&coach=off');
  await page.waitForSelector('.title-btn', { timeout: 60000 });
  const cont = page.getByRole('button', { name: /Continue/ });
  check(`${c.beat}: Continue is offered for a save made in this game`, await cont.isEnabled());
  await cont.click();
  await aboard(page, c.beat);
  const v = await view(page);
  check(`${c.beat}: Continue resumes at the checkpoint`, v.beat === c.beat && v.objective === c.objective, `beat ${v.beat}, "${v.objective}"`);
  if (c.power) check(`${c.beat}: the lights are ${c.power === 'full' ? 'on' : 'still out'}`, v.power === c.power, String(v.power));
  check(`${c.beat}: the doors stand as the checkpoint left them`, v.turretFore === c.turret && v.turretPort === c.turret && v.bridge === c.bridge, `turret ${v.turretFore} and ${v.turretPort}, bridge ${v.bridge}`);
  check(`${c.beat}: Continue leaves the level select's record as it was`, (await page.evaluate((key) => localStorage.getItem(key), LEVELS_KEY)) === reached);
  check(`${c.beat}: clean state (no panel open, the player has control)`, !v.panel && v.free);
  check(`${c.beat}: every note that can be read can be seen, and no other`, v.notes.drawn.join() === v.notes.there.join() && (c.beat === 'coffee') === (v.notes.there.length === 0), `${v.notes.drawn.length} of ${v.notes.there.length}`);
  await page.context().close();
}

const others = PART === null || PART === 'old';
// A save from the three-level game, under its old key: ignored, not migrated, no error.
if (others) {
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

// A save from the short game (DECISIONS D-59), when a flight to Kethra stood where the debris laser does, under the name
// `approach`: Continue resumes at the same checkpoint, and how the player did is kept.
if (others) {
  const record = (mistakes, hintsUsed, hintsOffered, solved) => ({ mistakes, hintsUsed, hintsOffered, solved });
  const old = JSON.stringify({
    scene: 'ship_interior', objective: 'Reach the bridge.', level: 1, xp: 30,
    flags: ['awake', 'tutorial_done', 'lights_restored', 'door_a_open', 'hull_clear'],
    attributes: { insight: 1, archaeology: 1, engineering: 3, traversal: 1, persuasion: 1, perception: 2 },
    performance: { relink: record(0, [], 3, true), bypassA: record(0, [], 2, true), approach: record(2, ['guide'], 1, true), bypassB: record(0, [], 2, false) },
  });
  const page = await newPage(browser, { storage: { [SAVE_KEY]: old, [LEVELS_KEY]: '3' } });
  pages.push(page);
  await boot(page, '?tier=low&coach=off');
  await page.waitForSelector('.title-btn', { timeout: 60000 });
  await page.getByRole('button', { name: /Continue/ }).click();
  await aboard(page, 'doorB');
  const v = await view(page);
  check('a save from the flight: resumes past it, with Level 3’s objective', v.beat === 'doorB' && v.objective === STRINGS['objective.door.other'] && v.turretFore === 1 && v.turretPort === 1 && v.bridge === 0, `beat ${v.beat}, "${v.objective}"`);
  check('a save from the flight: its stat is not awarded again', v.stats.engineering === 3, `engineering ${v.stats.engineering}`);
  const kept = await page.evaluate(() => window.__DEBUG__.gameState.data.performance.clearance);
  check('a save from the flight: its record counts as the laser’s', kept.mistakes === 2 && kept.hintsUsed.join() === 'assist' && kept.solved === true, JSON.stringify(kept));
  const story = await page.evaluate(() => window.__DEBUG__.gameState.data.story);
  check('a save from the flight: the story’s own state is there, at its beginning', story.paid === 'none' && story.hull === 100 && Object.values(story.kit).every((k) => k === 0), JSON.stringify(story));
  await page.context().close();
}

// An unreadable save under the new key.
if (others) {
  const page = await newPage(browser, { storage: { [SAVE_KEY]: '{not json' } });
  pages.push(page);
  page.on('console', () => {});
  await boot(page, '?tier=low');
  await page.waitForSelector('.title-btn', { timeout: 60000 });
  // The menu comes in with the backdrop: wait for it before reading it.
  await page.getByRole('button', { name: 'New game' }).waitFor({ state: 'visible', timeout: 30000 });
  check('an unreadable save: Continue is off and says why', (await page.getByRole('button', { name: /Continue/ }).isDisabled()) && (await page.getByRole('button', { name: /could not be read/ }).count()) === 1);
  await page.getByRole('button', { name: 'New game' }).click();
  await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'OutsideScene', undefined, { timeout: 120000 });
  check('an unreadable save: New game still starts', true);
  await page.context().close();
}

// Restart from checkpoint, from the pause menu.
if (others) {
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
  check('restart: back at the checkpoint, with its objective', v.beat === 'doorA' && v.objective === STRINGS['objective.door.open'], `beat ${v.beat}, "${v.objective}"`);
  // The lights' checkpoint resumes at the power board in Electrical (WakeDirector.resumePose).
  check('restart: the player is back where the checkpoint stands them, with control', Math.abs(v.x - RELINK_TERMINAL.approachX) < 0.2 && Math.abs(v.z - RELINK_TERMINAL.z) < 0.2 && v.free, `${v.x.toFixed(2)}, ${v.z.toFixed(2)}`);
  check('restart: the stat the checkpoint awarded is not awarded twice', v.stats.engineering === 2, `engineering ${v.stats.engineering}`);
  await page.context().close();
}

await browser.close();
done(pages);
