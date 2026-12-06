// The survey (src/content/discoveries.ts): every optional find can be obtained, pays its reward
// once, and shows its text. Each find is approached by standing where a player would stand and
// looking at it, then pressing E; whether a player can walk to that spot is tools/collision-check.mjs's
// job, and on Kethra tools/test-kethra-land.mjs's.
//
//   npm run build && npx vite preview --port 4180 --strictPort   (in another terminal)
//   node tools/test-survey.mjs [baseUrl] [wren|kethra|vessek ...]
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const BASE = args.find((a) => a.startsWith('http')) ?? 'http://localhost:4180/kethra-adventure/';
const ONLY = args.filter((a) => !a.startsWith('http'));
const wants = (level) => ONLY.length === 0 || ONLY.includes(level);
const EYE = 1.7;

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`);
};
const waitScene = (k) => page.waitForFunction((k) => window.__DEBUG__?.engine.getCurrentScene()?.kind === k && !window.__DEBUG__.flow.isTransitioning(), k, { timeout: 240000, polling: 500 });
const hasFlag = (f) => page.evaluate((f) => window.__DEBUG__.gameState.data.flags.includes(f), f);
const attr = (k) => page.evaluate((k) => window.__DEBUG__.gameState.data.attributes[k], k);
const prompt = () => page.evaluate(() => (document.querySelector('#interact-prompt.visible')?.textContent ?? '').replace(/^E/, ''));
const docTitle = () => page.evaluate(() => document.querySelector('.doc-panel h2')?.textContent ?? '');
const toasts = () => page.evaluate(() => [...document.querySelectorAll('.toast')].map((t) => t.textContent).join(' | '));
async function press(code, hold = 120) {
  await page.keyboard.down(code);
  await page.waitForTimeout(hold);
  await page.keyboard.up(code);
  await page.waitForTimeout(450);
}
/** Stands at `feet` looking at `at`, as a player facing the thing would. */
async function lookAt(feet, at) {
  await page.evaluate(({ feet, at, eye }) => {
    const s = window.__DEBUG__.engine.getCurrentScene();
    const dx = at[0] - feet[0];
    const dz = at[2] - feet[2];
    s.player.enabled = true;
    s.player.teleport(new s.player.rig.position.constructor(feet[0], feet[1], feet[2]), Math.atan2(-dx, -dz));
    s.player.pitch = Math.atan2(at[1] - (feet[1] + eye), Math.hypot(dx, dz));
  }, { feet, at, eye: EYE });
  await page.waitForTimeout(600);
}
/** Reads a find: the prompt, E, the document, Esc. Returns what was on screen. */
async function read(feet, at) {
  await lookAt(feet, at);
  const label = await prompt();
  await press('KeyE');
  const title = await docTitle();
  if (title) await press('Escape');
  return { label, title };
}
const survey = (level) => page.evaluate((level) => {
  const flags = window.__DEBUG__.gameState.data.flags;
  return window.__DEBUG__.survey.filter((d) => d.level === level).map((d) => ({ id: d.id, found: flags.includes(d.flag) }));
}, level);

// ------------------------------------------------------------------ the Wren
if (wants('wren')) {
  console.log('\n— the Wren');
  await page.goto(`${BASE}?newGame=1&skipIntro=1&unlockKethra=1&tier=low&seed=7`, { waitUntil: 'domcontentloaded' });
  await waitScene('ShipInteriorScene');
  await page.waitForTimeout(2500);

  let r = await read([-4.2, 0, -2.12], [-4.95, 0.95, -2.12]);
  check('the bench note is offered and opens', /note taped to the bench/.test(r.label) && /workbench/.test(r.title), `${r.label} / ${r.title}`);
  check('reading it counts toward the survey', await hasFlag('wren_found_bench_note'));

  await lookAt([4.3, 0, -1.88], [4.99, 1.56, -1.88]);
  check('the locker says it is locked before the key', /locked locker/.test(await prompt()), await prompt());
  await press('KeyE');
  check('E on the locked locker opens nothing', !(await hasFlag('wren_found_locker')) && !(await docTitle()), await toasts());

  await lookAt([-2.6, 0, -1.62], [-3.5, 0.02, -1.62]);
  check('the hatch lip is offered', /hatch/.test(await prompt()), await prompt());
  await press('KeyE');
  check('the key is found under the hatch', await hasFlag('wren_carrow_key'));
  await page.waitForTimeout(300);
  check('the hatch is not offered again', !/hatch/.test(await prompt()), await prompt());

  const perception = await attr('perception');
  const corruptedBefore = await page.evaluate(() => window.__DEBUG__.gameState.data.journalLogs.find((l) => l.id === 'log_signal')?.corrupted);
  r = await read([4.3, 0, -1.88], [4.99, 1.56, -1.88]);
  check('with the key the locker opens', /Unlock Carrow/.test(r.label) && /Locker A-1/.test(r.title), `${r.label} / ${r.title}`);
  check('the locker pays perception +1', (await attr('perception')) === perception + 1);
  const signal = await page.evaluate(() => window.__DEBUG__.gameState.data.journalLogs.find((l) => l.id === 'log_signal'));
  check('the day-22 log is restored', corruptedBefore === true && signal.corrupted === false && !signal.body.includes('▓'), signal.body.slice(0, 60));
  await read([4.3, 0, -1.88], [4.99, 1.56, -1.88]);
  check('a second look pays nothing more', (await attr('perception')) === perception + 1);

  const persuasion = await attr('persuasion');
  r = await read([-2.77, 0, 6.2], [-2.77, 1.34, 6.955]);
  check('the letter is offered and opens', /letter in the suit locker/.test(r.label) && /Mbeki/.test(r.title), `${r.label} / ${r.title}`);
  check('the letter pays persuasion +1', (await attr('persuasion')) === persuasion + 1);

  // ?unlockKethra leaves engineering at 1 (it is MG1 that raises it), so the gate can be seen shut.
  await lookAt([4.2, 0, -5.05], [4.872, 0.845, -5.05]);
  check('at engineering 1 the relay rack names the stat', /engineering 2/.test(await prompt()), await prompt());
  await press('KeyE');
  check('and refuses', !(await hasFlag('wren_found_relay')));
  await page.evaluate(() => window.__DEBUG__.gameState.addAttributeXp('engineering', 1));
  const insight = await attr('insight');
  r = await read([4.2, 0, -5.05], [4.872, 0.845, -5.05]);
  check('at engineering 2 the dead relay can be traced', /Trace the dead relay/.test(r.label) && /Relay rack/.test(r.title), `${r.label} / ${r.title}`);
  check('the relay pays insight +1', (await attr('insight')) === insight + 1);

  const wren = await survey('wren');
  check('the Wren’s survey is complete', wren.length === 4 && wren.every((d) => d.found), JSON.stringify(wren));

  // Nothing is offered during the opening.
  await page.goto(`${BASE}?newGame=1&skipIntro=1&tier=low&seed=7`, { waitUntil: 'domcontentloaded' });
  await waitScene('ShipInteriorScene');
  await page.waitForTimeout(2500);
  await lookAt([-4.2, 0, -2.12], [-4.95, 0.95, -2.12]);
  check('before the course is plotted the note is not offered', !/note/.test(await prompt()), await prompt());
}

// ------------------------------------------------------------------ Kethra
if (wants('kethra')) {
  console.log('\n— Kethra');
  // Each find: where to stand, where it is, and how far above its ground to look (places.ts, and
  // land.ts SITES.cache). The valley's floor is a height field, so heights are asked of the land.
  const FINDS = {
    water: [[3.2, 30.9], [4.6, 29.4], 1],
    light: [[-40.6, 3.2], [-42.2, 4.6], 1],
    breath: [[3.8, -5.6], [5.4, -7.2], 1],
    last: [[5.6, -48.6], [7.6, -50.6], 1.4],
    cache: [[22.4, 34.6], [24, 33.5], 0.4],
    sleeper: [[-25, 23.4], [-26.6, 25.4], 0.4],
  };
  /** A find's standing spot and look-at point as lookAt and read take them. */
  const spot = ([[x, z], [tx, tz], up]) => page.evaluate(([x, z, tx, tz, up]) => {
    const land = window.__DEBUG__.engine.getCurrentScene().land;
    return [[x, land.groundAt(x, z), z], [tx, land.groundAt(tx, tz) + up, tz]];
  }, [x, z, tx, tz, up]);
  const docBody = () => page.evaluate(() => document.querySelector('.doc-body')?.textContent ?? '');

  await page.goto(`${BASE}?newGame=1&skipIntro=1&unlockKethra=1&jump=kethra&tier=low&seed=7`, { waitUntil: 'domcontentloaded' });
  await waitScene('KethraScene');
  // A new save's first arrival flies the camera down with the player held; nothing is offered until it ends.
  await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().skipCinematic());
  await page.waitForTimeout(2500);
  await page.mouse.click(683, 384);
  await page.waitForTimeout(900);

  const persuasion = await attr('persuasion');
  let r = await read(...(await spot(FINDS.cache)));
  check('the traders’ box is offered and opens', /Look in the box/.test(r.label) && /salvage box/.test(r.title), `${r.label} / ${r.title}`);
  check('finding it counts toward the survey', await hasFlag('kethra_found_cache'));
  check('the box pays persuasion +1', (await attr('persuasion')) === persuasion + 1);
  await read(...(await spot(FINDS.cache)));
  check('a second look pays nothing more', (await attr('persuasion')) === persuasion + 1);

  // The fifth tender before the water runs: its first text.
  await lookAt(...(await spot(FINDS.sleeper)));
  check('the still tender is offered', /Look at the still tender/.test(await prompt()), await prompt());
  await press('KeyE');
  let body = await docBody();
  check('with the sluice shut, the tender is where the water stopped reaching it', /water stopped reaching it/.test(body), body.slice(0, 70));
  await press('Escape');

  // Reading a standing stone puts its words on screen and pays once.
  const archaeology = await attr('archaeology');
  r = await read(...(await spot(FINDS.water)));
  check('a standing stone opens as a document', /Read the standing stone/.test(r.label) && /Standing stone — the water/.test(r.title), `${r.label} / ${r.title}`);
  check('and pays archaeology +1 once', (await attr('archaeology')) === archaeology + 1);
  await read(...(await spot(FINDS.water)));
  check('a second read pays nothing', (await attr('archaeology')) === archaeology + 1);

  // The Heart awake, as a save that finished the level has it: the tender reads differently.
  await page.goto(`${BASE}?newGame=1&skipIntro=1&unlockKethra=1&tier=low&seed=7`, { waitUntil: 'domcontentloaded' });
  await waitScene('ShipInteriorScene');
  await page.evaluate(() => { for (const f of ['kethra_arrived', 'kethra_roots_mended', 'kethra_sluice_open', 'kethra_mechanism_solved']) window.__DEBUG__.gameState.setFlag(f); });
  await page.evaluate(() => window.__DEBUG__.flow.debugGo('kethra'));
  await waitScene('KethraScene');
  await page.waitForTimeout(2500);
  await page.mouse.click(683, 384);
  await page.waitForTimeout(900);
  check('the objective on a return visit is the awake one', /The Heart is awake/.test(await page.evaluate(() => document.getElementById('objective-text')?.textContent ?? '')));

  const perception = await attr('perception');
  await lookAt(...(await spot(FINDS.sleeper)));
  const label = await prompt();
  await press('KeyE');
  const title = await docTitle();
  body = await docBody();
  check('the still tender is offered and opens', /Look at the still tender/.test(label) && /a tender, run dry/.test(title), `${label} / ${title}`);
  check('with the sluice open, the stream is running past it', /stream is running past it/.test(body), body.slice(0, 70));
  await press('Escape');
  check('the tender pays perception +1', (await attr('perception')) === perception + 1);

  for (const [name, find] of [
    ['the water stone', FINDS.water],
    ['the light stone', FINDS.light],
    ['the breath stone', FINDS.breath],
    ['the last carving', FINDS.last],
    ['the traders’ box', FINDS.cache],
  ]) {
    r = await read(...(await spot(find)));
    check(`${name} opens as a document`, !!r.title, `${r.label} / ${r.title}`);
  }
  const kethra = await survey('kethra');
  check('Kethra’s survey is complete', kethra.length === 6 && kethra.every((d) => d.found), JSON.stringify(kethra.filter((d) => !d.found)));
}

// ------------------------------------------------------------------ Vessek Anchorage
if (wants('vessek')) {
  console.log('\n— Vessek Anchorage');
  await page.goto(`${BASE}?newGame=1&skipIntro=1&unlockVessek=1&jump=vessek&tier=low&seed=7`, { waitUntil: 'domcontentloaded' });
  await waitScene('VessekScene');
  await page.waitForTimeout(2500);
  const feet = () => page.evaluate(() => {
    const p = window.__DEBUG__.engine.getCurrentScene().player.rig.position;
    return [p.x, p.y, p.z];
  });

  const insight = await attr('insight');
  let r = await read([5.6, 0, 2.6], [6.54, 1.28, 2]);
  check('the scope is offered and opens', /Look through the scope/.test(r.label) && /scope/.test(r.title), `${r.label} / ${r.title}`);
  check('the scope pays insight +1', (await attr('insight')) === insight + 1);

  const engineering = await attr('engineering');
  r = await read([2, 0, -34.5], [2, 1.4, -35.5]);
  check('the seed book is offered and opens', /book on the nail/.test(r.label) && /seed book/.test(r.title), `${r.label} / ${r.title}`);
  check('the seed book pays engineering +1', (await attr('engineering')) === engineering + 1);

  // Dace's chalk sky is in her duct, which the fans block while their circuit runs. Crawl it with
  // real keys: fans off at their lever, in at the school's north wall, up the ladder, north.
  await lookAt([-12.2, 0, 4.4], [-12.9, 1.3, 4.4]);
  check('the fans lever is offered', /fans/i.test(await prompt()), await prompt());
  await press('KeyE');
  await lookAt([-18, 0, 1.6], [-18, 0.6, -4]);
  await page.keyboard.down('ControlLeft');
  await page.keyboard.down('KeyW');
  // In at the mouth, 4.4 m of duct to the ladder, 2.5 m up it (W climbs), then north along the top.
  const reached = await page.waitForFunction(() => {
    const p = window.__DEBUG__.engine.getCurrentScene().player.rig.position;
    return p.y > 2.4 && p.z < -14.2;
  }, null, { timeout: 40000, polling: 100 }).then(() => true, () => false);
  await page.keyboard.up('KeyW');
  await page.keyboard.up('ControlLeft');
  const [dx, dy, dz] = await feet();
  check('crawling in from the school reaches the duct’s upper run', reached, `${dx.toFixed(2)}, ${dy.toFixed(2)}, ${dz.toFixed(2)}`);
  const perception = await attr('perception');
  await page.evaluate(() => {
    const pl = window.__DEBUG__.engine.getCurrentScene().player;
    pl.yaw = Math.atan2(0.64, 1.0);
    pl.rig.rotation.set(0, pl.yaw, 0);
    pl.pitch = 0.3;
  });
  await page.waitForTimeout(500);
  const label = await prompt();
  await press('KeyE');
  const title = await docTitle();
  check('the chalk sky is offered from inside the duct and opens', /chalk on the wall/.test(label) && /Chalk/.test(title), `${label} / ${title}`);
  if (title) await press('Escape');
  check('the chalk sky pays perception +1', (await attr('perception')) === perception + 1);

  // Dace's own question, which the dialogue fix made reachable: met on the first talk, asked on the second.
  await lookAt([-15.6, 0, 6.5], [-17, 1.5, 6.5]);
  await press('KeyE');
  check('Dace introduces herself', /I’m Dace/.test(await page.textContent('#dialogue-text').catch(() => '') ?? ''));
  await press('Escape');
  check('talking to her records the meeting', await hasFlag('vessek_dace_met'));
  await page.evaluate(() => window.__DEBUG__.gameState.setFlag('vessek_school_lit'));
  await page.waitForTimeout(900);
  await lookAt([-15.6, 0, 6.5], [-17, 1.5, 6.5]);
  await press('KeyE');
  const asks = (await page.textContent('#dialogue-text').catch(() => '')) ?? '';
  check('on a later talk she asks about other stars', /other stars are different colours/.test(asks), asks.slice(0, 60));
  const persuasion = await attr('persuasion');
  await press('Digit1');
  check('answering pays persuasion +1', (await attr('persuasion')) === persuasion + 1 && (await hasFlag('vessek_dace_stars')));
  await press('Escape');

  const vessek = await survey('vessek');
  const open = vessek.filter((d) => !d.found).map((d) => d.id);
  // The ring plate needs archaeology 2 and the bent grate traversal 2: both are in tools/test-vessek-flow.mjs.
  check('every find without a stat gate is found', open.every((id) => id === 'vessek_plate' || id === 'vessek_grate') && vessek.length === 6, JSON.stringify(open));
}

check('no page or console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nall passed');
process.exit(failed ? 1 : 0);
