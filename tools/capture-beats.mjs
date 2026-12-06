// Screenshots of scenes at exact beats (scene times in seconds), at several resolutions and quality
// tiers. Each shot waits for the scene clock to reach the beat, freezes the game clock through the
// debug harness, shoots and unfreezes, so a beat gives the same frame on a fast or slow run.
//
//   npm run build && npx vite preview --port 4180 --strictPort   (in another terminal)
//   node tools/capture-beats.mjs <outDir> [baseUrl] [--only=intro,beltrun] [--sizes=1920x1080,1280x720]
//                                [--tiers=high,low] [--format=png|jpg]
//
// Files: <outDir>/<scene>-<beat>s-<tier>-<w>x<h>.<ext>
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? d;
const [OUT = 'renders/beats', BASE = 'http://localhost:4180/kethra-adventure/'] = args.filter((a) => !a.startsWith('--'));
const SIZES = opt('sizes', '1920x1080').split(',').map((s) => s.split('x').map(Number));
const TIERS = opt('tiers', 'high').split(',');
const ONLY = opt('only', '').split(',').filter(Boolean);
const FORMAT = opt('format', 'png');
mkdirSync(OUT, { recursive: true });

// clock: which time the beats are measured in. `sceneTime` is game time since the scene became
// current (tracked by this tool), or since the scene's `ready` first held; 's.elapsed' reads the
// scene's own clock.
const SCENES = [
  { name: 'intro', query: '?newGame=1', kind: 'IntroScene', clock: 's.elapsed', beats: [2, 7.0, 14, 19] },
  // MG1 on the Wren's console, timed from the start of the console's boot: two beats of the boot
  // (about 6 s), two of the flying.
  { name: 'beltrun', query: '?newGame=1&skipTutorial=1', kind: 'ShipInteriorScene', ready: () => window.__DEBUG__.flow.beltRun?.state().phase === 'boot', clock: 'sceneTime', beats: [1.5, 4, 8, 13] },
  {
    name: 'ship', query: '?newGame=1&skipIntro=1', kind: 'ShipInteriorScene', clock: 'sceneTime', beats: [3],
    // Named views, [x, y, z, yaw, pitch] (feet position): shot after the beats, 0.6 s after each teleport.
    views: [['console', 0, 0, -2, 0, -0.1], ['airlock', 0, 0, 2, Math.PI, 0], ['repair', 2.2, 0, 1.6, -Math.PI / 2, -0.15], ['window-bay', -1.5, 0, -3.2, 0.5, 0.05]],
  },
  { name: 'kethra', query: '?newGame=1&skipIntro=1&unlockKethra=1&jump=kethra', kind: 'KethraScene', clock: 'sceneTime', beats: [3] },
  { name: 'vessek', query: '?newGame=1&skipIntro=1&unlockVessek=1&jump=vessek', kind: 'VessekScene', clock: 'sceneTime', beats: [3] },
  { name: 'ending', query: '?newGame=1&skipIntro=1&unlockVessek=1&jump=ending', kind: 'EndingScene', clock: 'sceneTime', beats: [3, 10, 20] },
].filter((s) => !ONLY.length || ONLY.includes(s.name));

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
const errors = [];
let shots = 0;
for (const tier of TIERS) {
  for (const [w, h] of SIZES) {
    for (const sc of SCENES) {
      const page = await browser.newPage({ viewport: { width: w, height: h } });
      page.on('pageerror', (e) => errors.push(`${sc.name}: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(`${sc.name}: ${m.text()}`); });
      const sep = sc.query.includes('?') ? '&' : '?';
      await page.goto(`${BASE}${sc.query}${sep}debug=1&seed=7&tier=${tier}`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction((k) => window.__DEBUG__?.engine.getCurrentScene()?.kind === k, sc.kind, { timeout: 240000, polling: 250 });
      if (sc.ready) await page.waitForFunction(sc.ready, null, { timeout: 240000, polling: 100 });
      // Hide the harness overlay from the shot.
      await page.addStyleTag({ content: '.debug-overlay, .debug-menu { display: none !important; }' });
      await page.evaluate(() => { window.__beatStart = window.__DEBUG__.motion.gameTime; });
      for (const beat of sc.beats) {
        await page.waitForFunction(
          ({ clock, beat }) => {
            const s = window.__DEBUG__.engine.getCurrentScene();
            const sceneTime = window.__DEBUG__.motion.gameTime - window.__beatStart;
            const t = clock === 'sceneTime' ? sceneTime : s.elapsed;
            if (t >= beat) {
              window.__DEBUG__.motion.frozen = true;
              return true;
            }
            return false;
          },
          { clock: sc.clock, beat },
          { timeout: 120000, polling: 'raf' },
        );
        // Two frames so the frozen frame (and its UI) is what's on screen.
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const file = `${OUT}/${sc.name}-${String(beat).padStart(4, '0')}s-${tier}-${w}x${h}.${FORMAT}`;
        await page.screenshot({ path: file, ...(FORMAT === 'jpg' ? { type: 'jpeg', quality: 90 } : {}) });
        shots++;
        console.log('  ', file);
        await page.evaluate(() => { window.__DEBUG__.motion.frozen = false; });
      }
      for (const [view, x, y, z, yaw, pitch] of sc.views ?? []) {
        await page.evaluate(({ x, y, z, yaw, pitch }) => {
          const s = window.__DEBUG__.engine.getCurrentScene();
          s.player.teleport(new s.player.rig.position.constructor(x, y, z), yaw);
          s.player.pitch = pitch;
        }, { x, y, z, yaw, pitch });
        await page.waitForTimeout(600);
        const file = `${OUT}/${sc.name}-view-${view}-${tier}-${w}x${h}.${FORMAT}`;
        await page.screenshot({ path: file, ...(FORMAT === 'jpg' ? { type: 'jpeg', quality: 90 } : {}) });
        shots++;
        console.log('  ', file);
      }
      await page.close();
    }
  }
}
await browser.close();
console.log(`${shots} shots, ${errors.length} page/console errors`);
if (errors.length) console.log([...new Set(errors)].slice(0, 10).join('\n'));
process.exit(errors.length ? 1 : 0);
