// The engine rooms as a player finds them (DECISIONS D-57): that the way round the drive is clear and
// at least 2 m wide, that both ladders can be climbed and the catwalk walked from one to the other,
// that nobody walking past a ladder is caught by it, that the view shakes harder nearer the drive and
// not at all under reduced motion or with the setting at zero, that no more steam is alive than the
// budget allows, and that nothing moves while the room is out of sight.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-engine-room.mjs            (CDP=... to use a browser already running: tools/lib/browser.mjs)
import { ZONES } from '../src/ship/interior/shipLayout.ts';
import { board, checker, openBrowser, settled, standAt, walk } from './lib/browser.mjs';

const { check, finish } = checker();
const browser = await openBrowser();
const { page, errors } = await board(browser.context, { tier: 'low' });
await settled(page);
const port = ZONES.portEngine;
const stbd = ZONES.stbdEngine;
/** A place in an engine room: `u` metres out from its inboard wall, `s` aft of its fore wall. */
const inRoom = (r, u, s) => ({ x: r === port ? r.x1 - u : r.x0 + u, z: r.z0 + s });
const feet = () => page.evaluate(() => { const p = window.__DEBUG__.engine.getCurrentScene().player.rig.position; return { x: p.x, y: p.y, z: p.z }; });
const hold = async (key, ms) => {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
};

// ---- the way round, by the player's own colliders
for (const [name, r] of [['port', port], ['starboard', stbd]]) {
  const spots = [];
  for (let s = 1.2; s <= 11.2; s += 0.5) spots.push([name, 'inboard', s, [0.2, 5.4], s, 'u']);
  for (let u = 6; u <= 11; u += 0.5) spots.push([name, 'fore', u, [0.2, 2.2], u, 's']);
  for (let s = 2.8; s <= 11.4; s += 0.5) spots.push([name, 'outboard', s, [11.4, 15.8], s, 'u']);
  const widths = await page.evaluate(({ spots, r, isPort }) => {
    const p = window.__DEBUG__.engine.getCurrentScene().player;
    const X = (u) => (isPort ? r.x1 - u : r.x0 + u);
    const out = {};
    for (const [, side, , [lo, hi], fixed, along] of spots) {
      let run = 0;
      let longest = 0;
      for (let v = lo; v <= hi; v += 0.05) {
        const [u, s] = along === 'u' ? [v, fixed] : [fixed, v];
        const free = !p.blockedAt(X(u), r.z0 + s, 0);
        run = free ? run + 0.05 : 0;
        longest = Math.max(longest, run);
      }
      // The run is of the player's middle: their own width is clear as well.
      out[side] = Math.min(out[side] ?? Infinity, longest + 0.7);
    }
    return out;
  }, { spots, r, isPort: r === port });
  for (const [side, w] of Object.entries(widths)) check(`${name} engine: the ${side} walk is ${w.toFixed(1)} m clear at its narrowest (at least 2)`, w >= 2);
}

// ---- up one ladder, along the catwalk, over the nozzle, down the other
for (const [name, r] of [['port', port], ['starboard', stbd]]) {
  const inward = r === port ? 270 : 90;
  const outward = r === port ? 90 : 270;
  let at = inRoom(r, 12.45, 3.5);
  await standAt(page, at.x, at.z, inward);
  await page.waitForTimeout(150);
  let p = await walk(page, 'KeyW', 'p.y > 4.7');
  check(`${name} engine: the outboard ladder leads up to the catwalk`, p.y > 4.5, `at ${p.y.toFixed(2)} m`);
  at = inRoom(r, 11.1, 3.6);
  await standAt(page, at.x, at.z, 180, 0, 4.72);
  p = await walk(page, 'KeyW', 'p.z > a', r.z0 + 10.9, 5000);
  check(`${name} engine: the catwalk runs aft past the pistons`, p.y > 4.5 && p.z > r.z0 + 10, `reached ${(p.z - r.z0).toFixed(1)} m aft`);
  await standAt(page, p.x, r.z0 + 11.05, inward, 0, 4.72);
  p = await walk(page, 'KeyW', 'Math.abs(p.x - a) < 5.6', r === port ? r.x1 : r.x0, 5000);
  const u = r === port ? r.x1 - p.x : p.x - r.x0;
  check(`${name} engine: and over the nozzle to the inboard side`, p.y > 4.5 && u < 6.5, `${u.toFixed(1)} m from the inboard wall`);
  // On over the inboard ladder's top and down it.
  at = inRoom(r, 4.55, 11.08);
  await standAt(page, at.x, at.z, outward, 0, 4.72);
  p = await walk(page, 'KeyS', 'p.y < 0.01');
  check(`${name} engine: the inboard ladder leads down to the deck`, p.y < 0.1, `at ${p.y.toFixed(2)} m`);
  // Off the catwalk is not a way down: its railings hold.
  at = inRoom(r, 11.1, 7);
  await standAt(page, at.x, at.z, outward, 0, 4.72);
  await hold('KeyW', 900);
  p = await feet();
  check(`${name} engine: the catwalk's railing holds`, p.y > 4.5, `at ${p.y.toFixed(2)} m`);
}
// Walking aft along the inboard side, through the foot of the ladder, without facing it.
{
  const at = inRoom(port, 4.55, 9.6);
  await standAt(page, at.x, at.z, 180);
  await hold('KeyW', 700);
  const p = await feet();
  check('walking past a ladder does not start up it', p.y < 0.05, `at ${p.y.toFixed(2)} m`);
}

// ---- the shake
const shaking = (u, s, seconds = 1.6) => page.evaluate(async ({ x, z, seconds }) => {
  const S = window.__DEBUG__.engine.getCurrentScene();
  S.player.rig.position.set(x, 0, z);
  await new Promise((res) => setTimeout(res, 250));
  let most = 0;
  let roll = 0;
  const end = performance.now() + seconds * 1000;
  while (performance.now() < end) {
    await new Promise((res) => requestAnimationFrame(res));
    const { rumble } = S.player;
    most = Math.max(most, Math.hypot(rumble.x, rumble.y));
    roll = Math.max(roll, Math.abs(rumble.roll));
  }
  return { most, roll: (roll * 180) / Math.PI };
}, { ...inRoom(port, u, s), seconds });
const setting = (patch) => page.evaluate((patch) => {
  const { motion } = window.__DEBUG__;
  if ('reduced' in patch) motion.setReduced(patch.reduced);
  if ('shake' in patch) window.__DEBUG__.engine.getCurrentScene().player.constructor.shake = patch.shake;
}, patch);
const near = await shaking(5.2, 6, 7);
const far = await shaking(0.9, 6, 7);
check('the view shakes harder beside the drive than at the door', near.most > far.most * 1.3, `${(near.most * 1000).toFixed(1)} mm against ${(far.most * 1000).toFixed(1)} mm`);
check('and never by much: under 2 cm and half a degree', near.most < 0.02 && near.roll < 0.5, `${(near.most * 1000).toFixed(1)} mm, ${near.roll.toFixed(2)}°`);
await setting({ reduced: true });
check('reduced motion: no shake at all', (await shaking(5.2, 6, 0.8)).most === 0);
await setting({ reduced: false, shake: 0 });
check('the Camera shake setting at zero: no shake at all', (await shaking(5.2, 6, 0.8)).most === 0);
await setting({ shake: 0.6 });
await page.evaluate(() => { const p = window.__DEBUG__.engine.getCurrentScene().player; p.rig.position.set(-15.2, 0, 58); });
await page.waitForTimeout(300);
check('outside the engine rooms: no shake', await page.evaluate(() => { const { rumble } = window.__DEBUG__.engine.getCurrentScene().player; return rumble.x === 0 && rumble.y === 0; }));

// ---- steam, and stillness out of sight
const steam = await page.evaluate(async ({ x, z }) => {
  const S = window.__DEBUG__.engine.getCurrentScene();
  S.player.rig.position.set(x, 0, z);
  S.player.yaw = Math.PI / 2;
  const mesh = S.ship.zones.portEngine.group.getObjectByName('vapour');
  let most = 0;
  let least = Infinity;
  await new Promise((res) => setTimeout(res, 1500));
  const end = performance.now() + 7500;
  while (performance.now() < end) {
    await new Promise((res) => requestAnimationFrame(res));
    const n = mesh.geometry.drawRange.count / 6;
    most = Math.max(most, n);
    least = Math.min(least, n);
  }
  return { most, least };
}, inRoom(port, 2, 6));
check('steam comes and goes, and never more than 200 sprites of it', steam.most <= 200 && steam.most > 40 && steam.least < steam.most / 2, `${steam.least} to ${steam.most} alive`);
const still = await page.evaluate(async () => {
  const S = window.__DEBUG__.engine.getCurrentScene();
  // The Bridge: the engine rooms are out of sight, but still running.
  S.player.rig.position.set(-15.2, 0, -4);
  await new Promise((res) => setTimeout(res, 400));
  const group = S.ship.zones.portEngine.group;
  const pistons = group.getObjectByName('pistons');
  const before = [...pistons.instanceMatrix.array];
  const t0 = S.ship.engines.port.clock.time;
  await new Promise((res) => setTimeout(res, 500));
  return { visible: group.visible, moved: pistons.instanceMatrix.array.some((v, i) => v !== before[i]), ran: S.ship.engines.port.clock.time - t0 };
});
check('out of sight nothing in the room is moved, though the engine runs on to be heard', !still.visible && !still.moved && still.ran > 0.1);

check('no console errors', errors.length === 0, [...new Set(errors)].slice(0, 3).join(' | '));
await page.close();
await browser.close();
process.exit(finish());
