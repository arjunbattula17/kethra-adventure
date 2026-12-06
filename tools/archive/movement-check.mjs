// Drives the real player with real key input and asserts movement behaves as intended. On Kethra,
// whose floor is a height field: the Heart's stair and the bridge are walked, and the valley's bank
// and the pond's edge stop the player (there is nowhere to fall and no fall-reset: where a person
// can stand is land.canStand's rule). In the Wren: the deck is walked. Uses keyboard events rather
// than calling update() directly so the InputManager path is exercised too.
// Usage: node tools/movement-check.mjs [ship|kethra]
import { chromium } from 'playwright';

const scene = process.argv.includes('ship') ? 'ship' : 'kethra';
const baseUrl = process.env.BASE_URL || 'http://localhost:5180/kethra-adventure/';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
// ?jump=kethra goes straight to the grove; the old travel shortcut (emitting galaxy:travel_to) no
// longer leaves the Wren, so the Kethra run timed out before measuring anything.
await page.goto(`${baseUrl}?skipIntro=1&newGame=1&unlockKethra=1${scene === 'kethra' ? '&jump=kethra' : ''}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForFunction(() => !!window.__DEBUG__?.gameState, undefined, { timeout: 90000 });
await page.waitForFunction(() => !!window.__DEBUG__.engine.getCurrentScene?.(), undefined, { timeout: 90000 });
const cls = scene === 'kethra' ? 'KethraScene' : 'ShipInteriorScene';
try {
  await page.waitForFunction((c) => {
    const s = window.__DEBUG__.engine.getCurrentScene?.();
    return !!(s && s.player && (s.kind ?? s.constructor.name) === c && !window.__DEBUG__.flow.isTransitioning());
  }, cls, { timeout: 240000 });
} catch {
  // Say what actually loaded rather than just timing out. This used to be a silent wait whenever
  // the identity check failed — which it did for every production build, because constructor.name
  // is mangled there and nothing said so.
  const found = await page.evaluate(() => {
    const s = window.__DEBUG__?.engine?.getCurrentScene?.();
    return s ? { kind: s.kind ?? null, ctor: s.constructor.name, hasPlayer: !!s.player } : null;
  });
  console.error(`Timed out waiting for scene "${cls}". Current scene: ${JSON.stringify(found)}`);
  console.error('If `kind` is null, the scene class is missing its `readonly kind` identity property.');
  await browser.close();
  process.exit(1);
}
await page.waitForTimeout(3500);
// A new save's first arrival on Kethra flies the camera down with the player held: end it, or the
// first walks would be keys pressed at a player who cannot move yet.
if (scene === 'kethra') await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().skipCinematic());

// yaw such that PlayerController's forward, (-sin(yaw), 0, -cos(yaw)), points at (dx, dz).
const yawTo = (dx, dz) => Math.atan2(-dx, -dz);

async function walk(x, z, dx, dz, ms) {
  await page.evaluate(([x, z, yaw]) => {
    const sc = window.__DEBUG__?.engine.getCurrentScene();
    const V = sc.player.rig.position.constructor;
    // Onto Kethra's land at its own height; in the Wren, dropped onto the deck from 2 m.
    sc.player.teleport(new V(x, sc.land ? sc.land.groundAt(x, z) : 2, z), yaw);
  }, [x, z, yawTo(dx, dz)]);
  const read = () => page.evaluate(() => {
    const p = window.__DEBUG__?.engine.getCurrentScene().player.rig.position;
    return [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)];
  });
  await page.waitForTimeout(500);
  await page.keyboard.down('KeyW');
  // Hold until the player stops making progress rather than for a fixed wall-clock duration: the
  // walk covers less ground on a loaded machine, which made these checks flaky in a way that had
  // nothing to do with the movement code they are testing.
  let prev = await read();
  const deadline = Date.now() + ms;
  let still = 0;
  while (Date.now() < deadline) {
    await page.waitForTimeout(250);
    const now = await read();
    const moved = Math.hypot(now[0] - prev[0], now[1] - prev[1], now[2] - prev[2]);
    prev = now;
    still = moved < 0.05 ? still + 1 : 0;
    if (still >= 2) break;
  }
  await page.keyboard.up('KeyW');
  await page.waitForTimeout(250);
  return read();
}

const checks = scene === 'kethra'
  ? [
      // Numbers from src/planets/kethra/land.ts. The stair climbs from y 0.6 at z -12 to 7.0 at
      // z -40 in 0.3 m steps; the walk ends against the call-stone on the terrace above it.
      ['the Heart’s stair is walkable (crossing -> Heart terrace)', 0, -8, 0, -1, 40000, (p) => p[2] < -40 && p[1] > 6.8],
      // The bridge's deck (z 27 to 17.6) arches 0.8 m over the stream; the walk ends at the crossing's waymark.
      ['the bridge is walkable (landing -> crossing)', -0.6, 31, 0, -1, 20000, (p) => p[2] < 16 && p[1] > 0.2],
      // South from the landing's middle (0, 46). Its ground reaches 13 m out (r 8 + REACH.site 5),
      // ragged by up to 1.6, and can be stood on 0.6 past that: the bank is met by z 61.2 at the
      // latest, or a trunk or a boulder before it.
      ['the valley’s bank stops the player (no way out south of the landing)', 0, 46, 0, 1, 20000, (p) => p[2] > 50 && p[2] < 62],
      // Wading down the stream's mouth toward the pond's middle (-30, 31): the pond cannot be stood
      // in nearer than POND.r - 1.4 = 6.1 m from it.
      ['the pond’s edge stops the player', -20, 28.3, -10, 2.7, 12000, (p) => { const d = Math.hypot(p[0] + 30, p[2] - 31); return d > 6 && d < 7.5; }],
    ]
  : [
      ['deck is walkable', 0, 5.5, 0, -1, 9000, (p) => p[2] < 4 && Math.abs(p[1]) < 0.2],
    ];

let fails = 0;
for (const [name, x, z, dx, dz, ms, ok] of checks) {
  const end = await walk(x, z, dx, dz, ms);
  const pass = ok(end);
  if (!pass) fails++;
  console.log(`  ${pass ? 'OK  ' : 'FAIL'} ${name}\n         ended at ${JSON.stringify(end)}`);
}
console.log(fails ? `${fails} movement check(s) failed` : 'all movement checks passed');
await browser.close();
if (fails) process.exitCode = 1;
