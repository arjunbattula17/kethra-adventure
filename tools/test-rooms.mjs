// The rooms nobody has to visit (DECISIONS D-58), played: that their doors stay shut and silent in the
// blackout, open as a player walks up once the ship has power, let them through and close behind; that
// everything E does something with can be stood at, says what it should and lets go again; that the
// three asleep in the Med Bay are each spoken of, and after that all together; and
// that nothing in there touches the objective or the levels. And that ORION's Lantern (D-64) goes through
// those doors as a player does: they part for it on the way it is leading, and it is never in one that is shut.
// Four pages at once, each with its share of the rooms. They do not wait for the engine to finish
// compiling behind the scenes (tools/lib/browser.mjs, settled): four at once starve each other of it.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-rooms.mjs [room ...]       (CDP=... to use a browser already running: tools/lib/browser.mjs)
import { player } from './lib/player.mjs';
import { AUTO_IDS, ZONES, portal, portalApproach, zoneAt } from '../src/ship/interior/shipLayout.ts';
import { STRINGS } from '../src/content/strings.ts';
import { board, checker, openBrowser, standAt, walk } from './lib/browser.mjs';

const { check, finish } = checker();
const only = process.argv.slice(2);
/** Every room with something in it to use: the eight behind doors, and one thing each in five of the older ones. */
const OLDER = ['commons', 'electrical', 'cargo', 'turret', 'bridge'];
const rooms = [...AUTO_IDS, ...OLDER].filter((id) => !only.length || only.includes(id));
const behind = rooms.filter((id) => AUTO_IDS.includes(id));
const browser = await openBrowser();

const doorOf = (page, id) => page.evaluate((id) => { const d = window.__DEBUG__.engine.getCurrentScene().ship.autos.doors.find((d) => d.id === id); return { slide: d.slide, blocked: d.collider.min.x <= d.collider.max.x }; }, id);
const caption = (page) => page.evaluate(() => (document.querySelector('#cinematic-caption')?.textContent ?? '').replace(/^ORION:\s*/, ''));
const prompt = (page) => page.evaluate(() => { const el = document.querySelector('#interact-prompt.visible'); return el ? el.textContent.replace(/^\s*E\s*/, '').trim() : null; });
/** Waits for `read` to come back as `want`, for up to three seconds: a busy machine can take several frames over a key. */
const until = async (page, read, want) => {
  let got = await read(page);
  for (let i = 0; i < 30 && got !== want; i++) {
    await page.waitForTimeout(100);
    got = await read(page);
  }
  return got;
};
/** The way out of a room's door, and into it: which side of the wall the room is on. */
const sideOf = (id) => (portal(id).low === id ? -1 : 1);
const yawAt = (id, dir) => { const p = portal(id); return p.axis === 'z' ? (dir > 0 ? 180 : 0) : dir > 0 ? 270 : 90; };

// ---- in the blackout
async function dark() {
  if (!behind.length) return;
  const { page, errors } = await board(browser.context, { beat: 'console' });
  let shut = 0;
  let quiet = 0;
  for (const id of behind) {
    const at = portalApproach(portal(id), -sideOf(id), 1.1);
    await standAt(page, at.x, at.z, yawAt(id, sideOf(id)));
    await page.waitForTimeout(450);
    const d = await doorOf(page, id);
    if (d.slide === 0 && d.blocked) shut++;
    if ((await prompt(page)) === null) quiet++;
  }
  check(`in the blackout all ${behind.length} doors stay shut with someone at them`, shut === behind.length, `${shut} shut`);
  check('and none of them prompts', quiet === behind.length, `${quiet} quiet`);
  check('no console errors in the dark', errors.length === 0, [...new Set(errors)].slice(0, 2).join(' | '));
  await page.close();
}

/** Walks in through a room's door and hears it close. */
async function throughDoor(page, id) {
  const p = portal(id);
  const side = sideOf(id);
  const far = portalApproach(p, -side, 1.7);
  const inside = portalApproach(p, side, 2.2);
  await standAt(page, far.x, far.z, yawAt(id, side));
  // Straight in at a walk: the door has to be out of the way by the time they reach it.
  const axis = p.axis === 'z' ? 'z' : 'x';
  const got = await walk(page, 'KeyW', `(p.${axis} - a[0]) * a[1] > 0`, [inside[axis], side], 9000);
  check(`${id}: its door opens and lets a player walk straight in`, zoneAt(got.x, got.z) === id, `at ${got.x.toFixed(1)}, ${got.z.toFixed(1)}`);
  await standAt(page, axis === 'x' ? p.at + side * 4.9 : (ZONES[id].x0 + ZONES[id].x1) / 2, axis === 'z' ? p.at + side * 4.9 : p.centre, yawAt(id, -side));
  await page.waitForFunction((id) => window.__DEBUG__.engine.getCurrentScene().ship.autos.openness(id) === 0, id, { timeout: 5000, polling: 50 }).catch(() => {});
  const shut = await doorOf(page, id);
  check(`${id}: and closes behind them`, shut.slide === 0 && shut.blocked);
}

/** Stands at something, reads its prompt, presses E, and checks what that does. */
async function useOf(page, u) {
  // Somewhere clear within reach of it, facing it: the nearest such spot on a ring round it.
  const spot = await page.evaluate(({ u }) => {
    const p = window.__DEBUG__.engine.getCurrentScene().player;
    for (let r = 0.6; r < u.range + 0.6; r += 0.1) {
      for (let a = 0; a < 40; a++) {
        const x = u.x + Math.cos((a / 40) * Math.PI * 2) * r;
        const z = u.z + Math.sin((a / 40) * Math.PI * 2) * r;
        const y = p.sampleFloorHeight(x, z);
        if (y === null || y > 0.3 || p.blockedAt(x, z, 0)) continue;
        return { x, z, yaw: (Math.atan2(x - u.x, z - u.z) * 180) / Math.PI, pitch: (Math.atan2(u.y - 1.7, r) * 180) / Math.PI };
      }
    }
    return null;
  }, { u });
  if (!spot) return check(`${u.id}: there is somewhere to stand at it`, false);
  await standAt(page, spot.x, spot.z, spot.yaw, spot.pitch);
  await page.waitForTimeout(150);
  const words = await until(page, prompt, STRINGS[u.prompt]);
  check(`${u.id}: looked at, it offers "${STRINGS[u.prompt]}"`, words === STRINGS[u.prompt], `"${words}"`);
  await page.keyboard.press('KeyE');
  if (!u.settle) {
    if (!u.lines.length) return;
    const said = await until(page, caption, STRINGS[u.lines[0]]);
    check(`${u.id}: ORION says "${STRINGS[u.lines[0]]}"`, said === STRINGS[u.lines[0]], `"${said}"`);
    return;
  }
  await page.waitForFunction((id) => window.__DEBUG__.flow.director.rooms.settled === id, u.id, { timeout: 9000, polling: 50 }).catch(() => {});
  const held = await page.evaluate(() => { const S = window.__DEBUG__.engine.getCurrentScene(); return { at: window.__DEBUG__.flow.director.rooms.settled, eye: S.camera.position.y, x: S.player.rig.position.x, z: S.player.rig.position.z }; });
  check(`${u.id}: E settles the player there`, held.at === u.id && Math.hypot(held.x - u.settle.x, held.z - u.settle.z) < 0.01 && Math.abs(held.eye - u.settle.eye) < 0.01, `eye ${held.eye.toFixed(2)}`);
  check(`${u.id}: and says how to get up`, (await until(page, prompt, STRINGS['prompt.settled'])) === STRINGS['prompt.settled']);
  if (u.lines.length) check(`${u.id}: ORION says its line`, (await until(page, caption, STRINGS[u.lines[0]])) === STRINGS[u.lines[0]], `"${await caption(page)}"`);
  await page.keyboard.press('KeyW');
  await page.waitForFunction(() => { const { player } = window.__DEBUG__.engine.getCurrentScene(); return player.enabled && !player.held; }, undefined, { timeout: 9000, polling: 50 }).catch(() => {});
  await page.waitForTimeout(150);
  const up = await page.evaluate(() => { const { player, camera } = window.__DEBUG__.engine.getCurrentScene(); const p = player.rig.position; return { free: player.enabled && !player.held, stuck: player.blockedAt(p.x, p.z, 0), eye: +camera.position.y.toFixed(2) }; });
  check(`${u.id}: a step gets them up, on clear deck`, up.free && !up.stuck && Math.abs(up.eye - 1.7) < 0.05, JSON.stringify(up));
}

/** The Lantern leading through two of those doors: into the hall from the Med Bay, and into Life Support, with the player a few steps behind it. */
async function lantern() {
  if (!rooms.includes('medBay') || !rooms.includes('lifeSupport')) return;
  const { page, errors } = await board(browser.context, { beat: 'loop' });
  const play = player(page, { width: 960, height: 540 });
  await page.evaluate(() => {
    const S = window.__DEBUG__.engine.getCurrentScene();
    const { lantern } = window.__DEBUG__.flow.director;
    const seen = (window.__lantern = { doors: {}, through: [], solid: 0, far: 0 });
    S.addFrameHook(() => {
      const { mind } = lantern;
      if (!lantern.here) return;
      for (const door of S.ship.autos.doors) {
        const { axis, at, centre, width } = door.portal;
        const n = axis === 'z' ? mind.z - at : mind.x - at;
        const across = axis === 'z' ? mind.x - centre : mind.z - centre;
        if (Math.abs(n) > 0.22 || Math.abs(across) > width / 2) continue;
        seen.doors[door.id] = Math.min(seen.doors[door.id] ?? 1, door.slide);
      }
      seen.far = Math.max(seen.far, Math.hypot(mind.x - S.player.rig.position.x, mind.z - S.player.rig.position.z));
    });
  });
  await play.capture();
  await play.toObjective();
  await page.waitForTimeout(1500);
  const seen = await page.evaluate(() => ({ ...window.__lantern, state: window.__DEBUG__.flow.director.lantern.mind.state }));
  check('the Lantern leads out of the Med Bay and into Life Support, and stands by the manifold', 'medBay' in seen.doors && 'lifeSupport' in seen.doors && seen.state === 'park', JSON.stringify(seen));
  check('and no door is shut on it', Object.values(seen.doors).every((slide) => slide > 0.5), JSON.stringify(seen.doors));
  check('the Lantern: no console errors', errors.length === 0, [...new Set(errors)].slice(0, 2).join(' | '));
  await page.close();
}

// ---- with the power back: a share of the rooms each, in a page of its own
async function lit(ids, beat) {
  if (!ids.length) return;
  const { page, errors } = await board(browser.context, { beat });
  const state = () => page.evaluate(() => ({ objective: window.__DEBUG__.gameState.data.objective, beat: window.__DEBUG__.flow.director.beat, }));
  const before = await state();
  for (const id of ids) if (AUTO_IDS.includes(id)) await throughDoor(page, id);
  const uses = await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().ship.uses.map((u) => ({ id: u.id, prompt: u.prompt, range: u.range ?? 2.6, lines: u.lines ?? [], settle: u.settle ?? null, x: u.target.position.x, y: u.target.position.y, z: u.target.position.z })));
  for (const u of uses) if (ids.includes(zoneAt(u.x, u.z))) await useOf(page, u);

  // The three asleep, once each of them has been looked at.
  if (ids.includes('medBay')) {
    await standAt(page, -26.9, 44, 90, -20);
    await page.waitForTimeout(250);
    await page.keyboard.press('KeyE');
    const said = await until(page, caption, STRINGS['orion.med.again']);
    check('looked at again, ORION speaks of all of them', said === STRINGS['orion.med.again'], `"${said}"`);
  }
  const after = await state();
  check(`${ids.join(', ')}: none of it touches the objective or the beat`, after.objective === before.objective && after.beat === before.beat, `"${after.objective}", ${after.beat}`);
  check(`${ids.join(', ')}: no console errors`, errors.length === 0, [...new Set(errors)].slice(0, 3).join(' | '));
  await page.close();
}

const share = (list) => list.filter((id) => rooms.includes(id));
await Promise.all([
  dark(),
  lantern(),
  lit(share(['medBay', 'security', 'commons', 'electrical']), 'doorA'),
  lit(share(['staffRoom', 'crewQuarters', 'survey']), 'doorA'),
  lit(share(['lifeSupport', 'comms', 'deflectors', 'cargo', 'turret', 'bridge']), 'helmLog'),
]);
await browser.close();
process.exit(finish());
