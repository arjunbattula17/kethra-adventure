// The whole story with Reduced motion on (Settings, or the system's own setting): every camera move
// aboard becomes a cut behind a short dissolve, and every beat must still end in the same place as
// it does with motion (the brief's §3.1, §3.3, §6.1 and §11: reduced motion respected everywhere new).
// The deck does not lean in the prologue or heel in the run, and the view never rolls.
//
//   node stress_tests/s03-reduced-motion.mjs [act1|act2|act3]
import { launch, newPage, boot, aboard, view, atTerminal, atSeat, through, wait, check, done } from './wake-lib.mjs';
import { SEATS, WAKE_SPOT } from '../src/ship/interior/shipLayout.ts';

const browser = await launch();
const settings = { kethra_settings_v2: JSON.stringify({ reducedMotion: true }) };
const page = await newPage(browser, { storage: settings });
const only = process.argv.slice(2);
const want = (name) => !only.length || only.includes(name);

/** The most the view has rolled, from the first frame on. */
await page.addInitScript(() => {
  window.__roll = 0;
  const look = () => {
    const S = window.__DEBUG__?.engine.getCurrentScene();
    if (S?.kind === 'ShipInteriorScene' && S.camera) window.__roll = Math.max(window.__roll, Math.abs(S.camera.rotation.z));
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
});
const roll = async (where) => {
  const most = await page.evaluate(() => { const r = window.__roll; window.__roll = 0; return r; });
  check(`${where}: the view never rolls`, most < 0.002, `${((most * 180) / Math.PI).toFixed(2)}° at the most`);
};

if (want('act1')) {
// The last quiet night, the strike, and lost in the dark: the same way to the same white.
await boot(page, '?beat=coffee&tier=low&coach=off');
await aboard(page, 'coffee');
check('reduced motion is on for this run', await page.evaluate(() => window.__DEBUG__.motion.reduced));
await through(page, (s) => s.beat === 'dark' && s.free, 60);
await roll('the strike');
await through(page, (s) => s.beat === 'console' && s.free && s.enabled, 120);
check('the prologue ends on the deck of the Watch Room, awake', true);

// Waking.
await boot(page, '?beat=wake&tier=low');
await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene', undefined, { timeout: 120000 });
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

// The gunner's seat, the debris, and back on their feet.
await boot(page, '?beat=turretSeat&tier=low&coach=off');
await aboard(page, 'turretSeat');
await atSeat(page, 'turret');
await wait(page, 0.3);
await page.keyboard.press('KeyE');
await page.waitForFunction(() => window.__DEBUG__.flow.director.beat === 'clearance', undefined, { timeout: 30000 });
await wait(page, 2);
await page.evaluate(() => window.__kethra.solve('clearance'));
await aboard(page, 'doorB', 60);
v = await view(page);
check('laser: standing again behind the seat, facing the way out', Math.abs(v.x - SEATS.turret.stand.x) < 0.1 && Math.abs(v.z - SEATS.turret.stand.z) < 0.1 && Math.abs(v.yaw + Math.PI / 2) < 0.2, `${v.x.toFixed(2)}, ${v.z.toFixed(2)}, yaw ${v.yaw.toFixed(2)}`);
await through(page, (s) => s.beat === 'loop' && s.free && s.enabled, 120);
check('and on, past the Bridge’s lock, the log and the pods, to the end of Act 1', true);
await roll('Act 1');
}

if (want('act2')) {
  await boot(page, '?beat=loop&tier=low&coach=off');
  await aboard(page, 'loop');
  await through(page, (s) => s.beat === 'plan' && s.free && s.enabled, 300);
  check('Act 2: Quill, Carrow and Mbeki are awake', await page.evaluate(() => ['quill_awake', 'carrow_awake', 'mbeki_awake'].every((f) => window.__DEBUG__.gameState.hasFlag(f))));
  await roll('Act 2');
}

if (want('act3')) {
  await boot(page, '?beat=plan&tier=low&coach=off');
  await aboard(page, 'plan');
  await through(page, (s) => s.beat === 'home' && s.free && s.enabled, 300);
  check('Act 3: the run is run, and they are home', true);
  await roll('Act 3');
  await through(page, (s) => s.endCard, 120);
  check('and the end card arrives', true);
}

await browser.close();
done([page]);
