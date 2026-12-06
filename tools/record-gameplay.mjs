import { chromium } from 'playwright';
import fs from 'node:fs';

const baseUrl = process.argv[2] || 'http://localhost:5180';
const outDir = process.argv[3] || '.';
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();

async function record(name, fn) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: outDir, size: { width: 1280, height: 720 } },
  });
  const page = await context.newPage();
  await fn(page);
  await context.close();
  // Playwright names videos by internal id; rename the newest .webm to our label.
  const files = fs.readdirSync(outDir).filter((f) => f.endsWith('.webm'));
  const withTime = files.map((f) => ({ f, t: fs.statSync(`${outDir}/${f}`).mtimeMs }));
  withTime.sort((a, b) => b.t - a.t);
  if (withTime[0]) fs.renameSync(`${outDir}/${withTime[0].f}`, `${outDir}/${name}.webm`);
  console.log('recorded', name);
}

/** Stands on Kethra's land at (x, z), facing north. */
async function teleport(page, x, z) {
  await page.evaluate(({ x, z }) => {
    const scene = window.__DEBUG__?.engine.getCurrentScene();
    const V = scene.player.rig.position.constructor;
    scene.player.teleport(new V(x, scene.land.groundAt(x, z), z), 0);
  }, { x, z });
  await page.waitForTimeout(400);
}

/** A new game straight onto Kethra, with the arrival's camera flight ended so the clip is of play. */
async function arriveOnKethra(page) {
  await page.goto(baseUrl + '?skipIntro=1&newGame=1&unlockKethra=1&jump=kethra', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'KethraScene' && !window.__DEBUG__.flow.isTransitioning(), undefined, { timeout: 240000 });
  await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().skipCinematic());
  await page.waitForTimeout(1500);
}

async function walk(page, ms) {
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(ms);
  await page.keyboard.up('KeyW');
}

// Clip 1: the navigation console's boot, then Belt Run (MG1) being flown on its screen.
await record('01_belt_run', async (page) => {
  await page.goto(baseUrl + '?newGame=1&skipTutorial=1', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__DEBUG__?.flow?.beltRun?.state().phase === 'boot', undefined, { timeout: 120000 });
  await page.waitForTimeout(14500);
});

// Clip 2: traversal on Kethra: up the road from the landing, over the bridge, and up the Heart's stair.
await record('02_traversal', async (page) => {
  await arriveOnKethra(page);
  await walk(page, 3500);
  await page.waitForTimeout(300);
  await teleport(page, -0.6, 30);
  await walk(page, 3500);
  await page.waitForTimeout(300);
  await teleport(page, 0, -10);
  await walk(page, 2500);
  await page.waitForTimeout(600);
});

// Clip 3: puzzle solving (the Rite's panel at the call-stone, and the wake).
await record('03_puzzle_solving', async (page) => {
  await arriveOnKethra(page);
  // The call-stone opens only once the roots and the sluice are done: those two through the
  // harness hook, each recorded before the next (tools/test-kethra-flow.mjs plays all three for real).
  for (const flag of ['kethra_roots_mended', 'kethra_sluice_open']) {
    await page.evaluate(() => window.__DEBUG__.miniGame()?.win());
    await page.waitForFunction((f) => window.__DEBUG__.gameState.hasFlag(f), flag, { timeout: 10000 });
  }
  await teleport(page, 0, -44.4);
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(150);
  await page.keyboard.up('KeyE');
  await page.waitForSelector('.task-panel.task-rite', { timeout: 10000 });
  await page.waitForTimeout(2500);
  // Finished through the hook too, so the clip shows the panel's "done", the 12 s wake and its card.
  await page.evaluate(() => window.__DEBUG__.miniGame()?.win());
  await page.waitForTimeout(16000);
});

await browser.close();
console.log('All clips recorded to', outDir);
