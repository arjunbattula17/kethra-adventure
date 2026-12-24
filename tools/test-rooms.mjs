// The rooms nobody has to visit (DECISIONS D-58), played: that their doors stay shut and silent in the
// blackout, open as a player walks up once the ship has power, let them through and close behind; that
// everything E does something with can be stood at, says what it should and lets go again; that the
// first look at the two asleep in the Med Bay is remembered and changes the helm's crew status; and
// that nothing in there touches the objective or the levels. And that ORION's walking frame (D-56) can be
// taken along: a door parts for it, in and out, and not for its only standing by; and while the player
// is settled somewhere it holds its tongue and leaves E to them.
// Four pages at once, each with its share of the rooms. They do not wait for the engine to finish
// compiling behind the scenes (tools/lib/browser.mjs, settled): four at once starve each other of it.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-rooms.mjs [room ...]       (CDP=... to use a browser already running: tools/lib/browser.mjs)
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

/** ORION at the player's side outside a door, asked to walk with them: whether it comes in behind them and out again, and how far open the door was as it passed. */
async function company(page, id) {
  const p = portal(id);
  const side = sideOf(id);
  const out = portalApproach(p, -side, 1.9);
  // Someone only standing by a door does not open it. The player is well out of its reach, and it has had
  // the second and a half it takes to shut behind them.
  const away = portalApproach(p, -side, 1.9);
  const by = await page.evaluate(async ({ id, x, z }) => {
    const S = window.__DEBUG__.engine.getCurrentScene();
    const { orion } = window.__DEBUG__.flow;
    S.player.rig.position.set(-15.2, 0, 47 - (id === 'medBay' || id === 'security' ? 9.5 : 0));
    orion.mind.place(-15.2, 28, 0, true, true);
    for (const end = performance.now() + 8000; S.ship.autos.openness(id) > 0 && performance.now() < end; ) await new Promise((r) => requestAnimationFrame(r));
    orion.lines.said.add('orion.body.wake');
    orion.mind.place(x, z, 0, true, true);
    return new Promise((done) => setTimeout(() => done({ slide: S.ship.autos.openness(id), near: Math.hypot(orion.gait.x - x, orion.gait.z - z) }), 700));
  }, { id, x: away.x, z: away.z });
  check(`${id}: ORION only standing at its door does not open it`, by.slide === 0 && by.near < 1.2, JSON.stringify(by));

  await standAt(page, out.x, out.z, yawAt(id, side));
  // It answers when nobody else is speaking: the story's own lines go first.
  const asked = await page
    .waitForFunction(({ x, z, across }) => {
      const { mind, senses, gait } = window.__DEBUG__.flow.orion;
      if (mind.mode === 'following') return true;
      if (Math.hypot(gait.x - x, gait.z - z) > 3) mind.place(x + across[0], z + across[1], 0, true, true);
      if (!mind.attending) mind.hail(senses);
      if (mind.attending) mind.ask('with', senses);
      return false;
    }, { x: out.x, z: out.z, across: p.axis === 'z' ? [1.6, 0] : [0, 1.6] }, { timeout: 20000, polling: 200 })
    .then(() => true, () => false);
  const seen = await page.evaluate(async ({ id, axis, at, centre, side, width }) => {
    const S = window.__DEBUG__.engine.getCurrentScene();
    const { gait } = window.__DEBUG__.flow.orion;
    const door = S.ship.autos.doors.find((d) => d.id === id);
    const zone = S.ship.zones[id].zone;
    const { player } = S;
    // Well inside, on clear deck, as near straight ahead of the door as there is.
    let spot = null;
    for (let n = 3.8; n > 2.2 && !spot; n -= 0.2) for (const off of [0, 0.6, -0.6, 1.2, -1.2]) {
      const [x, z] = axis === 'z' ? [centre + off, at + side * n] : [at + side * n, centre + off];
      if (!spot && !player.blockedAt(x, z, 0)) spot = [x, z];
    }
    let least = 1;
    const until = async (seconds, test) => {
      const end = performance.now() + seconds * 1000;
      while (performance.now() < end) {
        await new Promise((r) => requestAnimationFrame(r));
        const n = axis === 'z' ? gait.z - at : gait.x - at;
        const across = axis === 'z' ? gait.x - centre : gait.z - centre;
        if (Math.abs(n) < 0.25 && Math.abs(across) < width / 2) least = Math.min(least, door.slide);
        if (test()) return true;
      }
      return false;
    };
    const inside = () => gait.x > zone.x0 && gait.x < zone.x1 && gait.z > zone.z0 && gait.z < zone.z1;
    player.rig.position.set(spot[0], 0, spot[1]);
    // It may first have to get out of another doorway's mouth, and it lines itself up before it goes through one.
    const came = await until(22, () => inside() && gait.still);
    const back = axis === 'z' ? [centre, at - side * 5] : [at - side * 5, centre];
    // Out again, and along the hall or into the Commons: far enough that only ORION holds the door.
    player.rig.position.set(id === 'deflectors' ? -15.2 : back[0], 0, id === 'deflectors' ? 2 : back[1]);
    const left = await until(22, () => !inside() && gait.still);
    return { came, left, least };
  }, { id, axis: p.axis, at: p.at, centre: p.centre, side, width: p.width });
  check(`${id}: asked to walk along, ORION comes in behind the player and out again`, asked && seen.came && seen.left, JSON.stringify({ asked, ...seen }));
  check(`${id}: and its door is open for it both ways`, seen.least > 0.9, `${(100 * seen.least).toFixed(0)} % open at the least`);
}

// ---- with the power back: a share of the rooms each, in a page of its own
async function lit(ids, beat) {
  if (!ids.length) return;
  const { page, errors } = await board(browser.context, { beat });
  const state = () => page.evaluate(() => ({ objective: window.__DEBUG__.gameState.data.objective, beat: window.__DEBUG__.flow.director.beat, crew: window.__DEBUG__.gameState.hasFlag('medbay_seen') }));
  const before = await state();
  for (const id of ids) if (AUTO_IDS.includes(id)) await throughDoor(page, id);
  const uses = await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().ship.uses.map((u) => ({ id: u.id, prompt: u.prompt, range: u.range ?? 2.6, lines: u.lines ?? [], settle: u.settle ?? null, x: u.target.position.x, y: u.target.position.y, z: u.target.position.z })));
  for (const u of uses) if (ids.includes(zoneAt(u.x, u.z))) await useOf(page, u);

  for (const id of ids) if (AUTO_IDS.includes(id)) await company(page, id);

  // Settled, with ORION beside them: E is theirs to get up with.
  if (ids.includes('staffRoom')) {
    const sofa = uses.find((u) => u.id === 'staff-sofa');
    await standAt(page, sofa.settle.stand.x, sofa.settle.stand.z, 90, -20);
    await until(page, prompt, STRINGS[sofa.prompt]);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.__DEBUG__.flow.director.rooms.settled === 'staff-sofa', undefined, { timeout: 9000, polling: 50 }).catch(() => {});
    await page.waitForTimeout(400);
    const sat = await page.evaluate(() => ({ at: window.__DEBUG__.flow.director.rooms.settled, offering: window.__DEBUG__.flow.orion.mind.offering, card: window.__DEBUG__.flow.orion.mind.attending }));
    check('settled on the sofa with ORION in the room, it offers nothing and the prompt is still how to get up', sat.at === 'staff-sofa' && !sat.offering && !sat.card && (await prompt(page)) === STRINGS['prompt.settled'], JSON.stringify(sat));
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => { const { player } = window.__DEBUG__.engine.getCurrentScene(); return player.enabled && !player.held; }, undefined, { timeout: 9000, polling: 50 }).catch(() => {});
    const up = await page.evaluate(() => ({ free: !window.__DEBUG__.engine.getCurrentScene().player.held, card: window.__DEBUG__.flow.orion.mind.attending }));
    check('and E gets them up, and is not taken for hailing it', up.free && !up.card, JSON.stringify(up));
  }

  // The two asleep.
  if (ids.includes('medBay')) {
    // Either of them, a third time: each was pressed once above.
    await standAt(page, -26.9, 44, 90, -20);
    await page.waitForTimeout(250);
    await page.keyboard.press('KeyE');
    const said = await until(page, caption, STRINGS['orion.med.third']);
    check('the third time either capsule is tried, ORION says what they need', said === STRINGS['orion.med.third'], `"${said}"`);
    const saved = await page.evaluate(() => ({ flag: window.__DEBUG__.gameState.hasFlag('medbay_seen'), save: (localStorage.getItem('kethra_save_v3_ship') ?? '').includes('medbay_seen') }));
    check('the first look at them is remembered, and saved', !before.crew && saved.flag && saved.save, JSON.stringify(saved));
  }
  const after = await state();
  check(`${ids.join(', ')}: none of it touches the objective or the beat`, after.objective === before.objective && after.beat === before.beat, `"${after.objective}", ${after.beat}`);
  check(`${ids.join(', ')}: no console errors`, errors.length === 0, [...new Set(errors)].slice(0, 3).join(' | '));
  await page.close();
}

const share = (list) => list.filter((id) => rooms.includes(id));
await Promise.all([
  dark(),
  lit(share(['medBay', 'security', 'commons', 'electrical']), 'doorA'),
  lit(share(['staffRoom', 'crewQuarters', 'survey']), 'doorA'),
  lit(share(['lifeSupport', 'comms', 'deflectors', 'cargo', 'turret', 'bridge']), 'pilot'),
]);
await browser.close();
process.exit(finish());
