// Level 2 end to end, the way a player meets it: the map's Set Course button, the canopy's hand-off
// into the arrival flight, W up the road and the stair, E at each tender and machine, the three
// tasks done with the mouse and the keyboard, the Heart's wake, the survey's finds, the skiff home
// and the repairs the crystal pays for. Getting from one site to the next is by teleport, once
// walking has been shown to work. Each step asserts. The tasks' rules are covered without a browser
// by tools/test-kethra-tasks.mjs, and the ground by tools/test-kethra-land.mjs.
//
//   npm run build && npx vite preview --port 4180 --strictPort   (in another terminal)
//   node tools/test-kethra-flow.mjs [baseUrl] [screenshotDir]
import { chromium } from 'playwright';
import { completeTrip } from './lib/travel.mjs';

const BASE = process.argv[2] || 'http://localhost:4180/kethra-adventure/';
const SHOTS = process.argv[3];
const browser = await chromium.launch({
  // PW_CHANNEL=chrome runs the installed Chrome instead of Playwright's bundled browser.
  channel: process.env.PW_CHANNEL || undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`);
};
const shot = (name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.jpg`, quality: 82 }) : null);
const sceneKind = () => page.evaluate(() => window.__DEBUG__?.engine.getCurrentScene()?.kind);
const waitScene = (kind) => page.waitForFunction((k) => window.__DEBUG__?.engine.getCurrentScene()?.kind === k, kind, { timeout: 240000, polling: 500 });
const state = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__DEBUG__.gameState.data)));
const flag = (f) => page.evaluate((f) => window.__DEBUG__.gameState.hasFlag(f), f);
const prompt = () => page.evaluate(() => document.querySelector('#interact-prompt')?.textContent?.trim() ?? '');
const where = () => page.evaluate(() => {
  const s = window.__DEBUG__.engine.getCurrentScene();
  const p = s.player.rig.position;
  return { x: p.x, y: p.y, z: p.z, enabled: s.player.enabled, reach: s.land.reachAt(p.x, p.z) };
});
const freed = () => page.waitForFunction(() => window.__DEBUG__.engine.getCurrentScene().player.enabled, null, { timeout: 60000, polling: 100 });
const panelGone = () => page.waitForFunction(() => !document.querySelector('.panel-overlay.visible'), null, { timeout: 10000, polling: 100 });

/** Stands the player at (x, z) on the land, turned to `yaw`, or to face (tx, tz) when given. */
async function stand(x, z, { yaw = 0, pitch = 0, face } = {}) {
  await page.evaluate(({ x, z, yaw, pitch, face }) => {
    const s = window.__DEBUG__.engine.getCurrentScene();
    const turn = face ? Math.atan2(-(face[0] - x), -(face[1] - z)) : yaw;
    s.player.teleport(new s.player.rig.position.constructor(x, s.land.groundAt(x, z), z), turn);
    s.player.pitch = pitch;
  }, { x, z, yaw, pitch, face });
  await page.waitForTimeout(500);
}
/** Holds W until `done(where())` or the time runs out; machines differ too much in speed to hold it for a fixed time. */
async function walkUntil(done, seconds) {
  await page.keyboard.down('KeyW');
  const until = Date.now() + seconds * 1000;
  let at = await where();
  while (Date.now() < until && !done(at)) {
    await page.waitForTimeout(150);
    at = await where();
  }
  await page.keyboard.up('KeyW');
  return at;
}
async function pressE() {
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(120);
  await page.keyboard.up('KeyE');
  await page.waitForTimeout(400);
}
/** Closes whatever is open. Esc with nothing open would pause the game instead. */
async function closeOpen() {
  if ((await page.$('.panel-overlay.visible')) || (await page.isVisible('#dialogue-panel'))) await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
}
const centre = async (selector) => {
  const box = await (await page.$(selector)).boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

// Start as a player who has calibrated the chart (the opening is covered by test-tutorial-flow).
await page.goto(`${BASE}?skipIntro=1&unlockKethra=1&newGame=1&tier=low`, { waitUntil: 'domcontentloaded' });
await waitScene('ShipInteriorScene');
await page.waitForTimeout(1000);

// 1. Travel through the map, the way a player does, and down through the canopy.
await page.evaluate(() => window.__DEBUG__.bus.emit('ui:open_galaxy_map'));
await page.waitForSelector('.map-btn.primary', { timeout: 10000 });
check('map opens with Kethra selected', (await page.textContent('.map-dossier-name')) === 'Kethra');
await page.click('.map-btn.primary');
await completeTrip(page, 'KethraScene');
check('Set Course lands on Kethra', (await sceneKind()) === 'KethraScene');

// 2. The first arrival: the camera flies down to the landing with the player held, offers the skip,
// hands control back by itself, and names the level once.
check('the arrival flight holds the player', !(await where()).enabled);
check('the arrival flight can be skipped', await page.waitForSelector('.hold-skip', { timeout: 5000 }).then(() => true, () => false));
await shot('01-arrival-flight');
await freed();
await page.waitForTimeout(600);
const landed = await where();
check('the arrival hands control back at the landing', landed.enabled && Math.hypot(landed.x, landed.z - 43) < 1, `(${landed.x.toFixed(1)}, ${landed.z.toFixed(1)})`);
check('the arrival is recorded, so it plays once', await flag('kethra_arrived'));
const cards = await page.evaluate(() => [...document.querySelectorAll('.chapter-card.visible')].map((c) => c.textContent));
check('the level is named once, as the flight ends', cards.length === 1 && /Level 2/.test(cards[0]) && /Kethra/.test(cards[0]), cards.join(' | '));
check('the first objective points up the road', /north/.test((await state()).objective), (await state()).objective);
await shot('02-landing');

// 3. Walking: the road, the stair, and the bank at the valley's edge.
await page.mouse.click(640, 360);
const road = await walkUntil((at) => at.z < landed.z - 7, 40);
check('holding W walks north up the road', road.z < landed.z - 7, `z ${landed.z.toFixed(1)} -> ${road.z.toFixed(1)}`);
await stand(0, -11);
const stair = await walkUntil((at) => at.y > 2.5, 60);
check('holding W climbs the stair', stair.y > 2.5 && stair.z < -18, `y ${stair.y.toFixed(2)} at z ${stair.z.toFixed(1)}`);
await stand(-44, 2);
let still = 0;
let lastZ = 2;
const edge = await walkUntil((at) => {
  still = Math.abs(at.z - lastZ) < 0.02 ? still + 1 : 0;
  lastZ = at.z;
  return still >= 6;
}, 90);
check('the bank stops the player at the valley’s edge', still >= 6 && edge.reach < 0.7, `reach ${edge.reach.toFixed(2)} at (${edge.x.toFixed(1)}, ${edge.z.toFixed(1)})`);

// 4. Pip meets the player and gives the three roads.
await stand(-0.9, 40.6, { yaw: 0.6, pitch: -0.05 });
check('Pip offers a prompt', /Talk to Pip/.test(await prompt()), await prompt());
await pressE();
check('Pip talks', (await page.textContent('#dialogue-speaker').catch(() => null)) === 'Pip');
await shot('03-pip');
await page.keyboard.press('Digit3');
await page.waitForTimeout(500);
check('Pip’s directions name the three signs', /Leaf is west/.test((await page.textContent('#dialogue-panel').catch(() => '')) ?? ''));
check('Pip’s directions brief the player', await flag('kethra_briefed'));
check('the objective now names the work', /light roots/.test((await state()).objective), (await state()).objective);
await closeOpen();

// 5. The Heart will not listen while it is dark and dry.
await stand(0, -44.4, { pitch: -0.3 });
check('the call-stone is not offered as a task yet', /The call-stone/.test(await prompt()) && !/Answer/.test(await prompt()), await prompt());
await pressE();
check('the call-stone opens nothing before the other two are done', !(await page.$('.task-panel')));

// 6. Light roots: Esc steps back with nothing done; a wrong socket lets go; drag, or pick and pick.
await stand(-45.2, -1.5, { yaw: 1.2, pitch: -0.15 });
check('the root loom offers its task', /Mend the light roots/.test(await prompt()), await prompt());
const engineering = (await state()).attributes.engineering;
await pressE();
check('E at the loom opens the Light roots panel', await page.waitForSelector('.task-panel.task-roots', { timeout: 5000 }).then(() => true, () => false));
await page.keyboard.press('Escape');
await panelGone();
check('Esc steps back from a task with nothing done', !(await flag('kethra_roots_mended')));
await pressE();
await page.waitForSelector('.task-panel.task-roots', { timeout: 5000 });
await page.waitForTimeout(500);
await shot('04-roots');
const sockets = await page.evaluate(() => [...document.querySelectorAll('.task-socket')].map((g) => {
  const r = g.querySelector('circle').getBoundingClientRect();
  return { label: g.getAttribute('aria-label'), x: r.x + r.width / 2, y: r.y + r.height / 2 };
}));
const roots = sockets.filter((s) => s.label.startsWith('Root'));
const outs = sockets.filter((s) => s.label.startsWith('Socket'));
const signOf = (s) => s.label.split(': ')[1];
check('four roots and four sockets', roots.length === 4 && outs.length === 4);
{
  const wrong = outs.find((o) => signOf(o) !== signOf(roots[0]));
  await page.mouse.move(roots[0].x, roots[0].y);
  await page.mouse.down();
  await page.mouse.move(wrong.x, wrong.y, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  check('a root let go on the wrong socket does not stay', (await page.$$('.task-root.joined')).length === 0);
}
for (let i = 0; i < roots.length; i++) {
  const to = outs.find((o) => signOf(o) === signOf(roots[i]));
  if (i === 1) {
    await page.mouse.click(roots[i].x, roots[i].y);
    await page.waitForTimeout(150);
    await page.mouse.click(to.x, to.y);
  } else {
    await page.mouse.move(roots[i].x, roots[i].y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 10 });
    await page.mouse.up();
  }
  await page.waitForTimeout(250);
}
check('four roots joined: the panel says the task is complete', await page.waitForSelector('.task-done', { timeout: 5000 }).then(() => page.textContent('.task-done-word')).then((t) => t === 'Task complete', () => false));
await panelGone();
let s = await state();
check('light roots: recorded when the panel closes, engineering +1', s.flags.includes('kethra_roots_mended') && s.attributes.engineering === engineering + 1, `${engineering} -> ${s.attributes.engineering}`);
await page.waitForTimeout(600);
check('the mended loom says so, and offers no second go', /Light roots: mended/.test(await prompt()), await prompt());
await pressE();
check('the mended loom opens no panel', !(await page.$('.task-panel')));
await shot('05-roots-mended');

// 7. Sluice gates: a gate out of turn drops them all; the mouse, then the number keys.
await stand(43.0, 0.4, { yaw: 2.95, pitch: -0.35 });
check('the sluice board offers its task', /Open the sluice gates/.test(await prompt()), await prompt());
const perception = s.attributes.perception;
await pressE();
await page.waitForSelector('.task-panel.task-sluice', { timeout: 5000 });
await page.waitForTimeout(500);
const gate = async (n) => {
  const at = await centre(`.task-gate[aria-label="Gate ${n}"]`);
  await page.mouse.click(at.x, at.y);
  await page.waitForTimeout(120);
};
check('ten gates', (await page.$$('.task-gate')).length === 10);
await gate(1);
await gate(2);
check('gates opened in order stay open', (await page.$$('.task-gate.open')).length === 2);
await gate(5);
await page.waitForTimeout(300);
check('a gate out of turn shuts them all', (await page.$$('.task-gate.open')).length === 0);
for (let n = 1; n <= 6; n++) await gate(n);
await shot('06-sluice');
for (const key of ['Digit7', 'Digit8', 'Digit9', 'Digit0']) {
  await page.keyboard.press(key);
  await page.waitForTimeout(120);
}
check('ten gates open: the panel says the task is complete', await page.waitForSelector('.task-done', { timeout: 5000 }).then(() => true, () => false));
await panelGone();
s = await state();
check('sluice gates: recorded when the panel closes, perception +1', s.flags.includes('kethra_sluice_open') && s.attributes.perception === perception + 1, `${perception} -> ${s.attributes.perception}`);
check('with both done the objective is the Heart', /Heart/.test(s.objective), s.objective);

// 8. The Rite: watch each round as a player would, slip once, and give the rest back by mouse and key.
await stand(0, -44.4, { pitch: -0.3 });
check('the call-stone offers the Rite once both are done', /Answer the Heart/.test(await prompt()), await prompt());
const before = s.attributes;
await pressE();
await page.waitForSelector('.task-panel.task-rite', { timeout: 5000 });
let rounds = 0;
let slipped = false;
while (!(await page.$('.task-done')) && rounds < 14) {
  const seen = [];
  let last = -1;
  const until = Date.now() + 30000;
  while (Date.now() < until) {
    const now = await page.evaluate(() => ({ word: document.querySelector('.task-dial-word')?.textContent, lit: [...document.querySelectorAll('.task-petal')].findIndex((p) => p.classList.contains('lit')) }));
    if (now.lit !== last) {
      if (now.lit !== -1) seen.push(now.lit);
      last = now.lit;
    }
    if (now.word === 'Answer') break;
    await page.waitForTimeout(40);
  }
  rounds++;
  const petal = async (i) => {
    const box = await (await page.$$('.task-petal'))[i].boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  if (rounds === 2 && !slipped) {
    slipped = true;
    await shot('07-rite');
    await petal((seen[0] + 1) % 6);
    await page.waitForTimeout(300);
    check('a wrong note is not a failure: the panel stays and says the round comes again', !!(await page.$('.task-panel.task-rite')) && /again/.test((await page.textContent('.task-note')) ?? ''));
    continue;
  }
  for (const i of seen) {
    if (rounds % 2) await petal(i);
    else await page.keyboard.press(`Digit${i + 1}`);
    await page.waitForTimeout(260);
  }
  await page.waitForTimeout(300);
}
check('the Rite given back: the panel says the task is complete', await page.waitForSelector('.task-done', { timeout: 5000 }).then(() => true, () => false), `${rounds} rounds watched`);
await panelGone();
s = await state();
check('the Rite: Kethra’s flag, insight +1, archaeology +2', s.flags.includes('kethra_mechanism_solved') && s.attributes.insight === before.insight + 1 && s.attributes.archaeology === before.archaeology + 2);
check('the Rite: crystal for navigation (3) and the scanner (1)', s.shipSystems.navigation.haveAmount === 3 && s.shipSystems.scanner.haveAmount === 1, `${s.shipSystems.navigation.haveAmount}/${s.shipSystems.scanner.haveAmount}`);

// 9. The wake holds the player, and holding Space ends it early.
check('the wake holds the player', !(await where()).enabled);
await page.waitForSelector('.hold-skip', { timeout: 5000 });
await page.waitForTimeout(1500);
await shot('08-wake');
await page.keyboard.down('Space');
await freed();
await page.keyboard.up('Space');
await page.waitForTimeout(800);
// A card's title is set letter by letter with non-breaking spaces (KineticTitle): hence \s.
const done = await page.evaluate(() => [...document.querySelectorAll('.chapter-card.visible')].map((c) => c.textContent).join(' '));
check('holding Space skips the wake to the level’s end card', /Level 2 complete/.test(done) && /The\sHeart\swakes/.test(done) && /Survey/.test(done), done.slice(0, 120));
await page.evaluate(() => document.querySelector('.chapter-card')?.classList.remove('visible'));
await stand(0, -41.5, { pitch: 0.1 });
await shot('09-heart-awake');

// 10. The other three tenders answer.
for (const [name, x, z, yaw] of [['Moss', -41, -6.4, 0.73], ['Tally', 36.9, -2.6, -1.1], ['Vesper', -2.7, -43.4, 0.73]]) {
  await stand(x, z, { yaw, pitch: -0.05 });
  const label = await prompt();
  await pressE();
  check(`${name} talks`, (await page.textContent('#dialogue-speaker').catch(() => null)) === name, label);
  await closeOpen();
}

// 11. The survey's six finds, and a stone read twice pays once.
// [name, where to stand, what to face, the flag finding it sets]
const FINDS = [
  ['the water stone', 3.2, 30.9, 4.6, 29.4, 'kethra_fragment_1_read'],
  ['the light stone', -40.6, 3.2, -42.2, 4.6, 'kethra_fragment_2_read'],
  ['the breath stone', 3.8, -5.6, 5.4, -7.2, 'kethra_fragment_3_read'],
  ['the last carving', 5.6, -48.6, 7.6, -50.6, 'kethra_kindling_record'],
  ['the traders’ box', 22.4, 34.6, 24, 33.5, 'kethra_found_cache'],
  ['the still tender', -25.0, 23.4, -26.6, 25.4, 'kethra_found_sleeper'],
];
for (const [name, x, z, tx, tz, flagName] of FINDS) {
  await stand(x, z, { face: [tx, tz], pitch: -0.15 });
  const label = await prompt();
  await pressE();
  check(`${name} is found`, await flag(flagName), label);
  await closeOpen();
}
{
  const [, x, z, tx, tz] = FINDS[0];
  await stand(x, z, { face: [tx, tz], pitch: -0.15 });
  const archaeology = (await state()).attributes.archaeology;
  await pressE();
  check('a stone read again shows its words', !!(await page.$('.doc-panel')));
  await closeOpen();
  check('a stone read again grants no more archaeology', (await state()).attributes.archaeology === archaeology);
}
const survey = await page.evaluate(() => {
  const D = window.__DEBUG__;
  const finds = D.survey.filter((d) => d.level === 'kethra');
  return `${finds.filter((d) => D.gameState.hasFlag(d.flag)).length}/${finds.length}`;
});
check('the whole survey of Kethra is found', survey === '6/6', survey);

// 12. Home by the skiff on the landing, then spend the crystal on repairs.
await stand(1.6, 45.4, { face: [3.4, 47], pitch: -0.2 });
check('the skiff offers the way back', /Return to Ship/.test(await prompt()), await prompt());
await pressE();
await waitScene('ShipInteriorScene');
await page.waitForTimeout(1500);
check('Return to Ship lands on the Wren', (await sceneKind()) === 'ShipInteriorScene');
await page.evaluate(() => window.__DEBUG__.bus.emit('ui:open_repair'));
await page.waitForSelector('#repair-panel', { timeout: 5000 }).catch(() => {});
const repaired = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('#repair-panel .repair-row')];
  const done = [];
  for (const row of rows) {
    const btn = row.querySelector('button');
    if (btn && !btn.disabled) { btn.click(); done.push(row.querySelector('.name').textContent); }
  }
  return done;
});
s = await state();
check('navigation and scanner repaired with Kethra crystals', s.shipSystems.navigation.repaired && s.shipSystems.scanner.repaired, repaired.join(', '));
check('repairing the scanner resolves the next world', s.planetsUnlocked.includes('vessek'));

check('no page or console errors', errors.length === 0, [...new Set(errors)].slice(0, 3).join(' | '));
await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
