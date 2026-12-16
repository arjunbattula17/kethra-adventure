// Photographs OFF-WATCH, the crew's arcade cabinet in the Commons (DECISIONS D-55), into
// docs/screens/arcade/: from four angles with the ship's power on, and two in the blackout.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/capture-arcade.mjs [outDir]
import { mkdirSync } from 'node:fs';
import { launch, aboard, standLooking, cabinet } from './lib/arcadeBoot.mjs';

const out = process.argv[2] || 'docs/screens/arcade';
mkdirSync(out, { recursive: true });
const browser = await launch();

async function views(beat, tag, list) {
  const { page, context, errors } = await aboard(browser, beat);
  const { c, n } = await cabinet(page);
  for (const [name, along, side, dist, eyeAt] of list) {
    // `along` metres out along the screen's normal, `side` across it (+ to the aft side).
    const x = c[0] + n[0] * dist + side * 0;
    const z = c[2] + n[2] * dist + side;
    await standLooking(page, x, z, [c[0] + along, eyeAt, c[2]]);
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${out}/cabinet-${tag}-${name}.png` });
    console.log(`${tag}-${name}`);
  }
  if (errors.length) console.log('page errors:', errors);
  await context.close();
}

await views('doorA', 'powered', [
  ['front', 0, 0, 2.2, 1.35],
  ['left', 0, -2.2, 2.6, 1.2],
  ['right', 0, 2.4, 2.6, 1.2],
  ['room', 0, 1.0, 7.5, 1.0],
]);
await views('console', 'blackout', [
  ['front', 0, 0, 2.2, 1.35],
  ['room', 0, 1.0, 7.5, 1.0],
]);
await browser.close();
