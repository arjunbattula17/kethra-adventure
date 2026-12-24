// One ship (DECISIONS D-57): the title screen's is the Wren wherever the game shows it from outside, the
// same model in the same place it was built for, and nothing else stands in for it.
//   1. New game from the title: the black hole, then the opening. The ship there is the title's, vertex for
//      vertex, and nothing else in the scene is solid; it flies nose first; it is in frame and clear of the
//      camera and of the stars that stream past; every lamp, beacon and engine beat falls where the hull has one.
//   2. Aboard: a new game after the opening, Continue, and Restart from checkpoint never show a ship from
//      outside on the way, and the two screens in the Watch Room that draw the ship draw this one.
//   3. The ending: the same ship again, leaving nose first.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-ship.mjs [--only=1,2,3]        about a minute a section where a GPU is missing
//
// BASE_URL points it at another server.
import { chromium } from 'playwright';
import { HULL_PLAN } from '../src/galaxy/title/shipPlan.ts';

const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const only = (process.argv.find((a) => a.startsWith('--only='))?.slice(7) ?? '1,2,3').split(',');

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
};

const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});
const errors = [];

/** In the page: what the checks read of a scene. Defined once, before the game loads. */
function instrument() {
  const kinds = (window.__kinds = []);
  const watch = () => {
    const kind = window.__DEBUG__?.engine.getCurrentScene()?.kind ?? null;
    if (kind && kinds[kinds.length - 1] !== kind) kinds.push(kind);
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
  /** FNV-1a over a geometry's numbers: two models are the same if these are. */
  const mark = (geometry) =>
    Object.keys(geometry.attributes)
      .sort()
      .map((name) => {
        const a = geometry.attributes[name].array;
        const bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
        let h = 0x811c9dc5;
        for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 0x01000193);
        return `${name} ${a.length} ${(h >>> 0).toString(16)}`;
      })
      .join(', ');
  window.__ship = {
    model(scene) {
      const groups = [];
      scene.traverse((o) => o.name === 'title-ship' && groups.push(o));
      const hull = scene.getObjectByName('title-ship-hull');
      const marks = scene.getObjectByName('title-ship-markings');
      return { ships: groups.length, hull: hull && mark(hull.geometry), markings: marks && mark(marks.geometry), triangles: hull ? hull.geometry.attributes.position.count / 3 : 0 };
    },
    /** Every solid thing in a scene that is not the ship, nor a backdrop drawn all round the camera. */
    others({ scene, camera }) {
      const out = [];
      scene.updateMatrixWorld(true);
      scene.traverse((o) => {
        if (!o.isMesh) return;
        for (let p = o; p; p = p.parent) if (p.name === 'title-ship') return;
        o.geometry.computeBoundingSphere();
        const around = o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld);
        if (around.center.distanceTo(camera.position) > around.radius / 2) out.push(`${o.name || o.material.type}, ${around.radius.toFixed(1)} across`);
      });
      return out;
    },
  };
}

async function open(query = '', storage = null) {
  const context = await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 0.5, storageState: storage ?? undefined });
  await context.addInitScript(instrument);
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(BASE + query, { waitUntil: 'domcontentloaded' });
  return page;
}
const until = (page, test, arg, seconds = 90) => page.waitForFunction(test, arg, { timeout: seconds * 1000, polling: 100 });
const inScene = (page, kind) => until(page, (kind) => window.__DEBUG__?.engine.getCurrentScene()?.kind === kind && !window.__DEBUG__.flow.isTransitioning(), kind);
const aboard = (page) => until(page, () => { const d = window.__DEBUG__; return d?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !d.flow.isTransitioning() && d.flow.director?.free === true; });
const model = (page) => page.evaluate(() => window.__ship.model(window.__DEBUG__.engine.getCurrentScene().scene));
const same = (a, b) => a.ships === 1 && b.ships === 1 && a.hull === b.hull && a.markings === b.markings;

if (only.includes('1')) {
  console.log('\n--- 1. New game: the title, the black hole, the opening');
  const page = await open('?tier=low');
  await inScene(page, 'TitleScene');
  const title = await model(page);
  check('the title flies one ship', title.ships === 1 && title.triangles > 40000, `${title.triangles} triangles`);
  const rest = await page.evaluate(() => { const u = window.__DEBUG__.engine.getCurrentScene().ship.shade; return { front: u.uLampFront.value, stutter: u.uLampStutter.value, cabin: u.uCabinColor.value.toArray(), marker: u.uMarkerColor.value.toArray() }; });
  check('there every lamp is lit and steady, its markers are white and no light spills from its bridge', rest.front < -100 && rest.stutter === 1 && rest.cabin.every((v) => v === 0) && Math.min(...rest.marker) > 0.8, JSON.stringify(rest));
  await page.getByRole('button', { name: 'New game' }).click();
  await inScene(page, 'IntroScene');
  const opening = await model(page);
  check('the opening flies the same ship, vertex for vertex, and only that one', same(title, opening), `${opening.ships} ship, ${opening.triangles} triangles; ${opening.hull === title.hull ? 'the same model' : 'another model'}`);
  const others = await page.evaluate(() => window.__ship.others(window.__DEBUG__.engine.getCurrentScene()));
  check('and nothing else in the opening is solid but its backdrop', others.length === 0, others.join(', ') || 'nothing');

  // The opening played through on its own clock, a twentieth of a second at a time, without drawing it.
  const r = await page.evaluate(() => {
    const engine = window.__DEBUG__.engine;
    const s = engine.getCurrentScene();
    s.onDone = null;
    s.openingHeld = () => false;
    s.elapsed = 0;
    const update = s.update.bind(s);
    s.update = () => {};
    const V = s.camera.position.constructor;
    const hull = s.scene.getObjectByName('title-ship-hull');
    const plumes = s.scene.getObjectByName('title-ship-plumes').material.uniforms.uPower;
    const pos = hull.geometry.attributes.position;
    const mat = hull.geometry.attributes.aMat;
    // A point of every eighth triangle is enough to find the hull by; every lamp is kept.
    const points = [];
    const lamps = [Infinity, -Infinity];
    const section = [];
    for (let i = 0; i < pos.count; i++) {
      const p = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      if (Math.round(mat.getX(i)) === 5) { lamps[0] = Math.min(lamps[0], p[0]); lamps[1] = Math.max(lamps[1], p[0]); }
      if (i % 24 === 0) points.push(p);
      section.push([p[1], p[2]]);
    }
    const u = s.ship.shade;
    const group = s.ship.group;
    const v = new V();
    const out = { lamps, steps: [], nearest: Infinity, waveFrom: null, waveTo: null };
    const start = group.position.clone();
    s.camera.aspect = 16 / 9;
    s.camera.updateProjectionMatrix();
    for (let t = 0.05; t < 20.4; t += 0.05) {
      update(0.05);
      group.updateMatrixWorld(true);
      s.camera.updateMatrixWorld(true);
      s.camera.matrixWorldInverse.copy(s.camera.matrixWorld).invert();
      const step = { t: +t.toFixed(2), power: u.uPower.value, plume: plumes.value, lamp: Math.max(...u.uLampColor.value.toArray()), front: u.uLampFront.value, stutter: u.uLampStutter.value, cabin: u.uCabinColor.value.r, port: s.beacons.port.mesh.visible, starboard: s.beacons.starboard.mesh.visible };
      if (Math.round(t * 20) % 10 === 0) {
        let edge = 0;
        for (const p of points) {
          v.set(...p).applyMatrix4(hull.matrixWorld);
          out.nearest = Math.min(out.nearest, v.distanceTo(s.camera.position));
          v.project(s.camera);
          edge = Math.max(edge, Math.abs(v.x), Math.abs(v.y));
        }
        step.edge = edge;
      }
      out.steps.push(step);
    }
    const moved = group.position.clone().sub(start).normalize();
    out.nose = new V(1, 0, 0).transformDirection(group.matrixWorld).dot(moved);
    out.up = new V(0, 1, 0).transformDirection(group.matrixWorld).y;
    out.scale = group.scale.x;
    // The streaks' own places round the ship's axis, and the hull's outline seen along it.
    const heads = s.streaks.geometry.attributes.position;
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    section.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
    const ring = [...half(section), ...half(section.slice().reverse())].map(([y, z]) => [y * out.scale, z * out.scale]);
    out.throughHull = 0;
    for (let i = 0; i < heads.count; i += 2) { const p = [heads.getY(i), heads.getZ(i)]; if (ring.every((a, k) => cross(a, ring[(k + 1) % ring.length], p) > 0)) out.throughHull++; }
    out.streaks = heads.count / 2;
    // The highest point of the hull within reach of each beacon, in hull axes.
    out.beacons = [s.beacons.port.mesh, s.beacons.starboard.mesh].map((m) => {
      let top = -Infinity;
      for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i) - m.position.x) < 0.1 && Math.abs(pos.getZ(i) - m.position.z) < 0.1) top = Math.max(top, pos.getY(i));
      return { z: m.position.z, gap: m.position.y - top, onBody: m.parent === s.ship.body };
    });
    return out;
  });
  const at = (t) => r.steps.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
  const between = (a, b) => r.steps.filter((s) => s.t >= a && s.t <= b);
  check('it flies nose first, the right way up', r.nose > 0.99 && r.up > 0.98, `nose along its way ${r.nose.toFixed(3)}, up ${r.up.toFixed(3)}`);
  const framed = between(0, 15).filter((s) => s.edge !== undefined);
  check('the whole ship is in the picture until the camera goes in to its bridge', framed.every((s) => s.edge < 1), `at most ${Math.max(...framed.map((s) => s.edge)).toFixed(2)} of the way to the edge, up to 15 s`);
  check('and the camera never comes near its hull', r.nearest > 1.5, `${r.nearest.toFixed(2)} units at the nearest`);
  check('no star streams through its hull', r.throughHull === 0, `${r.throughHull} of ${r.streaks}`);
  check('under way: lamps lit, engines burning, plumes out', between(0.1, 6).every((s) => s.lamp > 0.9 && s.power > 0.9 && s.plume > 0.9));
  check('the white sky puts out every light on it', between(7.4, 11).every((s) => s.lamp === 0 && s.power === 0 && s.plume === 0 && s.cabin === 0 && !s.port && !s.starboard));
  check('the first sign of life is the port beacon, alone', at(11.1).port && !at(11.1).starboard && at(11.1).lamp === 0);
  const wave = r.steps.filter((s) => s.t >= 11.75);
  check('the emergency light starts with every lamp dark, ahead of the foremost', wave[0].front - 0.35 > r.lamps[1] - 0.05, `front at ${wave[0].front.toFixed(2)}, lamps from ${r.lamps[1].toFixed(2)}`);
  check('and passes the aftmost by enough to leave it steady', wave[wave.length - 1].front + 1.5 < r.lamps[0], `front at ${wave[wave.length - 1].front.toFixed(2)}, lamps to ${r.lamps[0].toFixed(2)}`);
  const coughs = between(15.3, 16.2).map((s) => s.plume);
  const peaks = coughs.filter((v, i) => v > 0.05 && v >= (coughs[i - 1] ?? 0) && v > (coughs[i + 1] ?? 0));
  check('the engines cough three times, weaker each time, and stay cold', peaks.length === 3 && peaks[0] > peaks[1] && peaks[1] > peaks[2] && between(16.3, 20.4).every((s) => s.plume === 0 && s.power === 0), peaks.map((v) => v.toFixed(2)).join(', '));
  check('a light settles in its bridge', at(14).cabin === 0 && at(17).cabin > 1);
  check('its beacons stand on top of its two towers, port on the left of its nose', r.beacons.every((b) => b.gap > 0 && b.gap < 0.1 && b.onBody) && r.beacons[0].z < 0 && r.beacons[1].z > 0, r.beacons.map((b) => `${b.gap.toFixed(3)} above`).join(', '));

  // The outline the screens aboard draw, against the hull seen from above.
  const overlap = await page.evaluate((plan) => {
    const hull = window.__DEBUG__.engine.getCurrentScene().scene.getObjectByName('title-ship-hull').geometry.attributes.position;
    const draw = (paint) => { const c = document.createElement('canvas'); c.width = 660; c.height = 560; const g = c.getContext('2d'); g.translate(330, 280); paint(g); return g.getImageData(0, 0, 660, 560).data; };
    const real = draw((g) => { for (let i = 0; i < hull.count; i += 3) { g.beginPath(); for (let k = 0; k < 3; k++) g.lineTo(hull.getX(i + k) * 50, hull.getZ(i + k) * 50); g.closePath(); g.fill(); } });
    const drawn = draw((g) => { g.beginPath(); for (const [x, z] of plan) g.lineTo(x * 50, z * 50); for (const [x, z] of plan.slice().reverse()) g.lineTo(x * 50, -z * 50); g.closePath(); g.fill(); });
    let both = 0;
    let either = 0;
    for (let i = 3; i < real.length; i += 4) { const a = real[i] > 127; const b = drawn[i] > 127; if (a && b) both++; if (a || b) either++; }
    return both / either;
  }, HULL_PLAN);
  check('the outline the ship’s own screens draw is this hull’s, seen from above', overlap > 0.95, `${(overlap * 100).toFixed(1)}% the same`);
  await page.context().close();
}

if (only.includes('2')) {
  console.log('\n--- 2. aboard: after the opening, Continue, Restart from checkpoint');
  let page = await open('?newGame=1&tier=low');
  await inScene(page, 'IntroScene');
  await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().finish());
  await until(page, () => window.__DEBUG__.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning());
  check('a new game goes from the opening straight aboard', (await page.evaluate(() => window.__kinds.join(' → '))) === 'IntroScene → ShipInteriorScene');
  await page.context().close();
  page = await open('?beat=doorA&tier=low&coach=off');
  await aboard(page);
  await page.keyboard.press('Tab');
  await page.getByRole('button', { name: 'Save now' }).click();
  await page.keyboard.press('Escape');
  await page.evaluate(() => (window.__kinds.length = 0));
  await page.evaluate(() => void window.__DEBUG__.flow.restartCheckpoint());
  await until(page, () => window.__DEBUG__.flow.isTransitioning());
  await aboard(page);
  check('Restart from checkpoint shows no ship from outside on the way', (await page.evaluate(() => window.__kinds.every((k) => k === 'ShipInteriorScene'))), await page.evaluate(() => window.__kinds.join(' → ')));
  const storage = await page.context().storageState();
  await page.context().close();
  page = await open('?tier=low', storage);
  await inScene(page, 'TitleScene');
  await page.getByRole('button', { name: /Continue/ }).click();
  await aboard(page);
  check('Continue goes from the title straight aboard', (await page.evaluate(() => window.__kinds.join(' → '))) === 'TitleScene → ShipInteriorScene');
  await page.context().close();
}

if (only.includes('3')) {
  console.log('\n--- 3. the ending');
  let page = await open('?tier=low');
  await inScene(page, 'TitleScene');
  const title = await model(page);
  await page.context().close();
  page = await open('?beat=pilot&tier=low&coach=off');
  await aboard(page);
  await page.evaluate(() => window.__DEBUG__.flow.jumpToEnding('smooth'));
  await until(page, () => window.__DEBUG__.engine.getCurrentScene()?.kind === 'WakeOutroScene');
  const ending = await model(page);
  check('the ending flies the same ship, vertex for vertex, and only that one', same(title, ending), `${ending.ships} ship, ${ending.triangles} triangles; ${ending.hull === title.hull ? 'the same model' : 'another model'}`);
  const leaving = await page.evaluate(() => {
    const s = window.__DEBUG__.engine.getCurrentScene();
    s.onDone = null;
    const update = s.update.bind(s);
    s.update = () => {};
    while (s.elapsed < 7) update(1 / 30);
    const ship = s.ship.group;
    const from = ship.position.clone();
    for (let i = 0; i < 60; i++) update(1 / 30);
    ship.updateMatrixWorld(true);
    const V = from.constructor;
    return new V(1, 0, 0).transformDirection(ship.matrixWorld).dot(ship.position.clone().sub(from).normalize());
  });
  check('and it leaves nose first', leaving > 0.99, leaving.toFixed(3));
  await page.context().close();
}

const own = errors.filter((e) => !/GL Driver Message|KHR_parallel_shader_compile/.test(e));
check('no error on any page', own.length === 0, [...new Set(own)].slice(0, 3).join(' | '));
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
