// The pictures on Security's monitors (DECISIONS D-58): twelve stills of the ship's own rooms, taken in
// the game from high in a corner of each, shrunk, drained of colour, ruled and labelled as a cheap
// camera would show them, and packed four across into public/textures/cctv/cctv.jpg. Nothing is
// rendered live. Run it again after changing how one of these rooms looks.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/bake-cctv.mjs                   (CDP=... to use a browser already running: tools/lib/browser.mjs)
import { mkdirSync, writeFileSync } from 'node:fs';
import { board, openBrowser, settled } from './lib/browser.mjs';

/** What each camera is called, where it hangs, and which way it looks: x, y, z, yaw, pitch (degrees; 0 looks at the bow, 90 to port). */
const CAMERAS = [
  ['COMMONS', -2.6, 5.2, 34.2, 48, -24],
  ['CARGO HOLD', -8.2, 4.9, 66.9, 40, -22],
  ['PORT ENGINE', -24.4, 5.6, 62.9, 62, -22],
  ['STBD ENGINE', -6.0, 5.6, 62.9, 298, -22],
  ['DRIVE CORE', -8.6, 5.2, 78.8, 42, -14],
  ['BRIDGE', -21.6, 3.9, -1.4, 322, -20],
  ['WATCH ROOM', 4.4, 3.9, 6.2, 34, -20],
  ['AFT SPINE', -14.0, 3.1, 48.2, 12, -16],
  ['FORE CORR', -10.4, 3.3, 2.0, 90, -14],
  ['ELECTRICAL', -26.1, 4.0, 27.0, 62, -20],
  ['FLIGHT BAY', -22.2, 4.6, 11.0, 66, -22],
  ['PORT PASS', -27.4, 3.1, 15.2, 78, -16],
];
const W = 256;
const H = 144;
const COLS = 4;

const browser = await openBrowser();
const { page } = await board(browser.context, { beat: 'pilot', tier: 'high', width: W * 4, height: H * 4 });
await settled(page);
await page.addStyleTag({ content: '#ui-root, .sound-button { visibility: hidden !important; }' });
// The stills are looked at before the ship has reached Kethra as well as after: it is not in them.
await page.evaluate(() => { window.__DEBUG__.engine.getCurrentScene().scene.getObjectByName('kethra-outside').visible = false; });
const shots = [];
for (const [, x, y, z, yaw, pitch] of CAMERAS) {
  await page.evaluate(({ x, y, z, yaw, pitch }) => {
    const S = window.__DEBUG__.engine.getCurrentScene();
    const p = S.player;
    p.enabled = false;
    p.rig.position.set(x, 0, z);
    p.yaw = (yaw * Math.PI) / 180;
    p.rig.rotation.set(0, p.yaw, 0);
    S.camera.position.set(0, y, 0);
    S.camera.rotation.set((pitch * Math.PI) / 180, 0, 0);
  }, { x, y, z, yaw, pitch });
  await page.waitForTimeout(1400);
  shots.push((await page.screenshot({ type: 'jpeg', quality: 90 })).toString('base64'));
}
const sheet = await browser.context.newPage();
const jpg = await sheet.evaluate(async ({ shots, names, W, H, COLS }) => {
  const c = document.createElement('canvas');
  c.width = W * COLS;
  c.height = H * Math.ceil(shots.length / COLS);
  const g = c.getContext('2d', { willReadFrequently: true });
  for (let i = 0; i < shots.length; i++) {
    const img = new Image();
    img.src = `data:image/jpeg;base64,${shots[i]}`;
    await img.decode();
    const x = (i % COLS) * W;
    const y = Math.floor(i / COLS) * H;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, x, y, W, H);
    const d = g.getImageData(x, y, W, H);
    for (let p = 0; p < d.data.length; p += 4) {
      // One grey, lifted, given back a little green and blue, with the sensor's own noise and lines.
      const grey = (0.3 * d.data[p] + 0.59 * d.data[p + 1] + 0.11 * d.data[p + 2]) / 255;
      const row = Math.floor(p / 4 / W);
      const v = Math.min(1, grey ** 0.72 * 1.12) * (row % 2 ? 0.86 : 1) + (Math.random() - 0.5) * 0.05;
      d.data[p] = 255 * (0.03 + v * 0.62);
      d.data[p + 1] = 255 * (0.06 + v * 0.86);
      d.data[p + 2] = 255 * (0.08 + v * 0.9);
    }
    g.putImageData(d, x, y);
    g.fillStyle = 'rgba(2,10,14,0.6)';
    g.fillRect(x, y + H - 19, W, 19);
    g.fillStyle = '#c9f2ee';
    g.font = '700 14px Rajdhani, Arial, sans-serif';
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillText(`CAM ${String(i + 1).padStart(2, '0')}  ${names[i]}`, x + 7, y + H - 9);
    g.textAlign = 'right';
    g.fillText('REC', x + W - 18, y + H - 9);
    g.fillStyle = '#e2574a';
    g.beginPath();
    g.arc(x + W - 10, y + H - 9.5, 3.4, 0, Math.PI * 2);
    g.fill();
  }
  return c.toDataURL('image/jpeg', 0.74).split(',')[1];
}, { shots, names: CAMERAS.map((c) => c[0]), W, H, COLS });
await sheet.close();
await page.close();
await browser.close();
mkdirSync('public/textures/cctv', { recursive: true });
const file = Buffer.from(jpg, 'base64');
writeFileSync('public/textures/cctv/cctv.jpg', file);
console.log(`public/textures/cctv/cctv.jpg: ${CAMERAS.length} views, ${(file.length / 1024).toFixed(0)} KB`);
