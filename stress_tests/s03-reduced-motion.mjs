// The whole game with Reduced motion on (Settings, or the system's own setting): every camera move
// aboard becomes a cut behind a short dissolve, and every beat must still end in the same place as
// it does with motion (the brief's §3.1, §3.3, §6.1 and §11: reduced motion respected everywhere new).
//
//   node stress_tests/s03-reduced-motion.mjs
import { launch, newPage, boot, aboard, view, atTerminal, atSeat, wait, check, done } from './wake-lib.mjs';
import { SEATS, WAKE_SPOT } from '../src/ship/interior/shipLayout.ts';

const browser = await launch();
const settings = { kethra_settings_v2: JSON.stringify({ reducedMotion: true }) };
const page = await newPage(browser, { storage: settings });
const until = (test, seconds = 30) => page.waitForFunction(test, undefined, { timeout: seconds * 1000, polling: 100 });

// Waking.
await boot(page, '?beat=wake&tier=low');
await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene', undefined, { timeout: 120000 });
check('reduced motion is on for this run', await page.evaluate(() => window.__DEBUG__.motion.reduced));
const rolled = await page.evaluate(() => Math.abs(window.__DEBUG__.engine.getCurrentScene().camera.rotation.z));
check('wake: the view on the deck is not rolled (§3.1)', rolled < 0.001, `roll ${rolled.toFixed(3)}`);
await aboard(page, 'console', 20);
let v = await view(page);
check('wake: ends standing at the same spot, facing the console', Math.abs(v.yaw) < 0.3 && Math.abs(v.x - WAKE_SPOT.x) < 0.2 && Math.abs(v.z - WAKE_SPOT.z) < 0.2, `yaw ${v.yaw.toFixed(2)}, at ${v.x.toFixed(2)}, ${v.z.toFixed(2)}`);

// The lights, and the turn from the power board to Electrical's doorway.
await atTerminal(page);
await wait(page, 0.3);
await page.keyboard.press('KeyE');
await wait(page, 0.6);
await page.evaluate(() => window.__kethra.solve('wiring'));
await aboard(page, 'doorA', 30);
v = await view(page);
check('lights: the ship is at full power and the view faces the doorway', v.power === 'full' && Math.abs(v.yaw + Math.PI / 2) < 0.2, `power ${v.power}, yaw ${v.yaw.toFixed(2)}`);
// DECISIONS D-49: playtesters missed a still arrow, and Reduced motion follows the computer's own
// setting, so the arrow keeps a small bounce (ARROW.BOUNCE × BOUNCE_REDUCED = 0.12 m) instead of none.
const bounce = await page.evaluate(async () => {
  const arrow = window.__DEBUG__.engine.getCurrentScene().scene.getObjectByName('objective-arrow');
  let low = Infinity;
  let high = -Infinity;
  const until = performance.now() + 1800;
  while (performance.now() < until) {
    low = Math.min(low, arrow.position.y);
    high = Math.max(high, arrow.position.y);
    await new Promise((r) => requestAnimationFrame(r));
  }
  return high - low;
});
check('the arrow still bounces, by no more than its reduced height', bounce > 0.04 && bounce <= 0.125, `${bounce.toFixed(3)} m`);

// The gunner's seat, there and back.
await boot(page, '?beat=gunner&tier=low');
await aboard(page, 'gunner');
await atSeat(page, 'turret');
await wait(page, 0.3);
await page.keyboard.press('KeyE');
await until(() => window.__DEBUG__.flow.director.beat === 'clearance', 15);
v = await view(page);
check('gunner: seated in the turret', Math.abs(v.x - SEATS.turret.x) < 0.05 && Math.abs(v.z - SEATS.turret.z) < 0.05, `${v.x.toFixed(2)}, ${v.z.toFixed(2)}`);
await wait(page, 3);
await page.evaluate(() => window.__kethra.solve('clearance'));
await aboard(page, 'doorB', 30);
v = await view(page);
check('gunner: standing again behind the seat, facing the way out', Math.abs(v.x - SEATS.turret.stand.x) < 0.1 && Math.abs(v.z - SEATS.turret.stand.z) < 0.1 && Math.abs(v.yaw + Math.PI / 2) < 0.2, `${v.x.toFixed(2)}, ${v.z.toFixed(2)}, yaw ${v.yaw.toFixed(2)}`);

// The pilot's seat, the last shot and the end card.
await boot(page, '?beat=pilot&tier=low');
await aboard(page, 'pilot');
await atSeat(page, 'helm');
await wait(page, 0.3);
await page.keyboard.press('KeyE');
await until(() => window.__DEBUG__.engine.getCurrentScene()?.kind === 'WakeOutroScene', 30);
check('pilot: the helm hands over to the last shot', true);
await page.waitForSelector('.end-card', { timeout: 20000 });
check('the end card arrives', true);

await browser.close();
done([page]);
