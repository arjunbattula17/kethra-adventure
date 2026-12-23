// The rooms nobody has to visit (DECISIONS D-55), played: that their doors stay shut and silent in the
// blackout, open as a player walks up once the ship has power, let them through and close behind; that
// everything E does something with can be stood at, says what it should and lets go again; that the
// first look at the two asleep in the Med Bay is remembered and changes the helm's crew status; and
// that nothing in there touches the objective or the levels.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-rooms.mjs [room ...]       (CDP=... to use a browser already running: tools/lib/browser.mjs)
import { AUTO_IDS, ZONES, portal, portalApproach, zoneAt } from '../src/ship/interior/shipLayout.ts';
import { STRINGS } from '../src/content/strings.ts';
import { board, checker, openBrowser, settled, standAt, walk } from './lib/browser.mjs';

const { check, finish } = checker();
const only = process.argv.slice(2);
const rooms = only.length ? AUTO_IDS.filter((id) => only.includes(id)) : AUTO_IDS;
const browser = await openBrowser();

const doorOf = (page, id) => page.evaluate((id) => { const d = window.__DEBUG__.engine.getCurrentScene().ship.autos.doors.find((d) => d.id === id); return { slide: d.slide, blocked: d.collider.min.x <= d.collider.max.x }; }, id);
const caption = (page) => page.evaluate(() => (document.querySelector('#cinematic-caption')?.textContent ?? '').replace(/^ORION:\s*/, ''));
const prompt = (page) => page.evaluate(() => { const el = document.querySelector('#interact-prompt.visible'); return el ? el.textContent.replace(/^\s*E\s*/, '').trim() : null; });
/** The way out of a room's door, and into it: which side of the wall the room is on. */
const sideOf = (id) => (portal(id).low === id ? -1 : 1);
const yawAt = (id, dir) => { const p = portal(id); return p.axis === 'z' ? (dir > 0 ? 180 : 0) : dir > 0 ? 270 : 90; };

// ---- in the blackout
{
  const { page, errors } = await board(browser.context, { beat: 'console' });
  let shut = 0;
  let quiet = 0;
  for (const id of rooms) {
    const at = portalApproach(portal(id), -sideOf(id), 1.1);
    await standAt(page, at.x, at.z, yawAt(id, sideOf(id)));
    await page.waitForTimeout(450);
    const d = await doorOf(page, id);
    if (d.slide === 0 && d.blocked) shut++;
    if ((await prompt(page)) === null) quiet++;
  }
  check(`in the blackout all ${rooms.length} doors stay shut with someone at them`, shut === rooms.length, `${shut} shut`);
  check('and none of them prompts', quiet === rooms.length, `${quiet} quiet`);
  check('no console errors in the dark', errors.length === 0, [...new Set(errors)].slice(0, 2).join(' | '));
  await page.close();
}

// ---- with the power back
const { page, errors } = await board(browser.context, { beat: 'doorA' });
await settled(page);
const before = await page.evaluate(() => ({ objective: window.__DEBUG__.gameState.data.objective, beat: window.__DEBUG__.flow.director.beat, crew: window.__DEBUG__.gameState.hasFlag('medbay_seen') }));
for (const id of rooms) {
  const p = portal(id);
  const side = sideOf(id);
  const far = portalApproach(p, -side, 1.7);
  const inside = portalApproach(p, side, 2.2);
  await standAt(page, far.x, far.z, yawAt(id, side));
  // Straight in at a walk: the door has to be out of the way by the time they reach it.
  const axis = p.axis === 'z' ? 'z' : 'x';
  await walk(page, 'KeyW', `(p.${axis} - a[0]) * a[1] > 0`, [inside[axis], side], 5000);
  const got = await page.evaluate(() => { const q = window.__DEBUG__.engine.getCurrentScene().player.rig.position; return { x: q.x, z: q.z }; });
  check(`${id}: its door opens and lets a player walk straight in`, zoneAt(got.x, got.z) === id, `at ${got.x.toFixed(1)}, ${got.z.toFixed(1)}`);
  const deep = { x: (ZONES[id].x0 + ZONES[id].x1) / 2, z: (ZONES[id].z0 + ZONES[id].z1) / 2 };
  await standAt(page, axis === 'x' ? p.at + side * 4.9 : deep.x, axis === 'z' ? p.at + side * 4.9 : p.centre, yawAt(id, -side));
  await page.waitForTimeout(900);
  const shut = await doorOf(page, id);
  check(`${id}: and closes behind them`, shut.slide === 0 && shut.blocked);
}

// ---- everything E does something with
const uses = await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().ship.uses.map((u) => ({ id: u.id, prompt: u.prompt, range: u.range ?? 2.6, lines: u.lines ?? [], settle: u.settle ?? null, third: u.third ?? null, x: u.target.position.x, y: u.target.position.y, z: u.target.position.z })));
for (const u of uses.filter((u) => rooms.includes(zoneAt(u.x, u.z)))) {
  // Somewhere clear within reach of it, facing it: the nearest such spot on a ring round it.
  const spot = await page.evaluate(({ u }) => {
    const p = window.__DEBUG__.engine.getCurrentScene().player;
    for (let r = 0.6; r < u.range + 0.6; r += 0.1) {
      for (let a = 0; a < 40; a++) {
        const x = u.x + Math.cos((a / 40) * Math.PI * 2) * r;
        const z = u.z + Math.sin((a / 40) * Math.PI * 2) * r;
        if (p.sampleFloorHeight(x, z) === null || p.blockedAt(x, z, 0)) continue;
        return { x, z, yaw: (Math.atan2(x - u.x, z - u.z) * 180) / Math.PI, pitch: (Math.atan2(u.y - 1.7, r) * 180) / Math.PI };
      }
    }
    return null;
  }, { u });
  if (!spot) {
    check(`${u.id}: there is somewhere to stand at it`, false);
    continue;
  }
  await standAt(page, spot.x, spot.z, spot.yaw, spot.pitch);
  await page.waitForTimeout(260);
  const words = await prompt(page);
  check(`${u.id}: looked at, it offers "${STRINGS[u.prompt]}"`, words === STRINGS[u.prompt], `"${words}"`);
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(u.settle ? 1100 : 200);
  if (u.settle) {
    const held = await page.evaluate(() => { const S = window.__DEBUG__.engine.getCurrentScene(); return { at: window.__DEBUG__.flow.director.rooms.settled, eye: S.camera.position.y, x: S.player.rig.position.x, z: S.player.rig.position.z }; });
    check(`${u.id}: E settles the player there`, held.at === u.id && Math.hypot(held.x - u.settle.x, held.z - u.settle.z) < 0.01 && Math.abs(held.eye - u.settle.eye) < 0.01, `eye ${held.eye.toFixed(2)}`);
    check(`${u.id}: and says how to get up`, (await prompt(page)) === STRINGS['prompt.settled']);
    if (u.lines.length) check(`${u.id}: ORION says its line`, (await caption(page)) === STRINGS[u.lines[0]], `"${await caption(page)}"`);
    await page.keyboard.press('KeyW');
    await page.waitForTimeout(900);
    const up = await page.evaluate(() => { const { player, camera } = window.__DEBUG__.engine.getCurrentScene(); const p = player.rig.position; return { free: player.enabled && !player.held, stuck: player.blockedAt(p.x, p.z, 0), eye: camera.position.y }; });
    check(`${u.id}: a step gets them up, on clear deck`, up.free && !up.stuck && Math.abs(up.eye - 1.7) < 0.05, JSON.stringify(up));
  } else if (u.lines.length) {
    check(`${u.id}: ORION says "${STRINGS[u.lines[0]]}"`, (await caption(page)) === STRINGS[u.lines[0]], `"${await caption(page)}"`);
  }
}

// ---- the two asleep
if (rooms.includes('medBay')) {
  const spots = { 'med-carrow': [-26.9, 44], 'med-mbeki': [-26.9, 40.9] };
  // Either of them, a third time: each was pressed once above.
  await standAt(page, ...spots['med-carrow'], 90, -20);
  await page.waitForTimeout(250);
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(200);
  check('the third time either capsule is tried, ORION says what they need', (await caption(page)) === STRINGS['orion.med.third'], `"${await caption(page)}"`);
  const saved = await page.evaluate(() => ({ flag: window.__DEBUG__.gameState.hasFlag('medbay_seen'), save: (localStorage.getItem('kethra_save_v3_ship') ?? '').includes('medbay_seen') }));
  check('the first look at them is remembered, and saved', !before.crew && saved.flag && saved.save, JSON.stringify(saved));
}

const after = await page.evaluate(() => ({ objective: window.__DEBUG__.gameState.data.objective, beat: window.__DEBUG__.flow.director.beat }));
check('none of it touches the objective or the beat', after.objective === before.objective && after.beat === before.beat, `"${after.objective}", ${after.beat}`);
check('no console errors', errors.length === 0, [...new Set(errors)].slice(0, 3).join(' | '));
await page.close();
await browser.close();
process.exit(finish());
