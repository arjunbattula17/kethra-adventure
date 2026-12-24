// One ship (DECISIONS D-57): the title screen's is the Wren wherever the game shows it from outside, the
// same model in the same place it was built for, and nothing else stands in for it.
//   1. New game from the title: the black hole, then the opening. The ship there is the title's, vertex for
//      vertex, in the title's light, and nothing else in the scene is solid; it is the size it should be and
//      flies nose first; it is in frame and clear of the camera and of the stars that stream past; its lamps,
//      beacons and engines do in the picture what each beat of the opening says they do.
//   2. Aboard: a new game after the opening, Continue, and Restart from checkpoint never show a ship from
//      outside on the way; and the Watch Room's two pictures of the ship are drawn from this hull's outline.
//   3. The ending: the same ship again, at the same size and in the same light, leaving nose first.
// What is lit is judged by drawing the frame twice, as it is and with that light put out, and counting the
// pixels that differ: a light that is set but not drawn does not pass.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-ship.mjs [--only=1,2,3]        about a minute a section where a GPU is missing
//
// BASE_URL points it at another server.
import { readFileSync } from 'node:fs';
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
  const W = 480;
  const H = 270;
  let target = null;
  const draw = (scene, camera) => {
    const { renderer, postFx } = window.__DEBUG__.engine;
    if (!target) {
      target = postFx.composer.renderTarget1.clone();
      target.texture.type = 1009;
      target.samples = 0;
      target.setSize(W, H);
    }
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    const px = new Uint8Array(W * H * 4);
    renderer.readRenderTargetPixels(target, 0, 0, W, H, px);
    renderer.setRenderTarget(null);
    return px;
  };
  window.__ship = {
    /** How many of 480 x 270 pixels change when `without` is done to the scene; what it returns undoes it. */
    seen(s, without) {
      const as = draw(s.scene, s.camera);
      const undo = without();
      const other = draw(s.scene, s.camera);
      undo();
      let n = 0;
      for (let i = 0; i < as.length; i += 4) if (Math.max(Math.abs(as[i] - other[i]), Math.abs(as[i + 1] - other[i + 1]), Math.abs(as[i + 2] - other[i + 2])) > 6) n++;
      return n;
    },
    hidden: (thing) => () => { thing.visible = false; return () => (thing.visible = true); },
    /** Puts uniforms of the hull at other values: a number, or a colour's level. */
    put: (shade, values) => () => {
      const was = Object.keys(values).map((k) => (typeof shade[k].value === 'number' ? shade[k].value : shade[k].value.clone()));
      for (const k in values) if (typeof shade[k].value === 'number') shade[k].value = values[k]; else shade[k].value.multiplyScalar(values[k]);
      return () => Object.keys(values).forEach((k, i) => (typeof was[i] === 'number' ? (shade[k].value = was[i]) : shade[k].value.copy(was[i])));
    },
    light: (shade) => ['uKeyColor', 'uSunColor', 'uFillColor', 'uLampColor', 'uEngineColor'].map((k) => shade[k].value.toArray().map((v) => +v.toFixed(3)).join(' ')).join(' | '),
    /** The hull as it lies in the scene: the way from its aftmost point to its foremost, its length, and whether its top is up. */
    lie(scene) {
      const hull = scene.getObjectByName('title-ship-hull');
      const pos = hull.geometry.attributes.position;
      hull.updateWorldMatrix(true, false);
      const V = scene.position.constructor;
      const end = { nose: 0, stern: 0, top: 0, keel: 0 };
      for (let i = 0; i < pos.count; i++) {
        if (pos.getX(i) > pos.getX(end.nose)) end.nose = i;
        if (pos.getX(i) < pos.getX(end.stern)) end.stern = i;
        if (pos.getY(i) > pos.getY(end.top)) end.top = i;
        if (pos.getY(i) < pos.getY(end.keel)) end.keel = i;
      }
      const along = (i) => new V(pos.getX(i), 0, 0).applyMatrix4(hull.matrixWorld);
      const at = (i) => new V().fromBufferAttribute(pos, i).applyMatrix4(hull.matrixWorld);
      const way = along(end.nose).sub(along(end.stern));
      return { length: way.length(), way: way.normalize(), up: at(end.top).y > at(end.keel).y };
    },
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
  const rest = await page.evaluate(() => {
    const s = window.__DEBUG__.engine.getCurrentScene();
    const { seen, hidden, put, light } = window.__ship;
    const update = s.update;
    s.update = () => {};
    s.flyShip(3);
    s.ship.update(10, 0);
    const u = s.ship.shade;
    const out = { front: u.uLampFront.value, stutter: u.uLampStutter.value, cabin: u.uCabinColor.value.toArray(), marker: u.uMarkerColor.value.toArray(), drawn: seen(s, hidden(s.ship.group)), lamps: seen(s, put(u, { uLampColor: 0 })), light: light(u) };
    s.update = update;
    return out;
  });
  check('it is there to be seen, with its lamps lit', rest.drawn > 3000 && rest.lamps > 60, `${rest.drawn} pixels of ship in 129,600, ${rest.lamps} of them its lamps’`);
  check('every one of them, and steady; its markers are white and no light spills from its bridge', rest.front < -100 && rest.stutter === 1 && rest.cabin.every((v) => v === 0) && Math.min(...rest.marker) > 0.8, JSON.stringify({ front: rest.front, stutter: rest.stutter, cabin: rest.cabin, marker: rest.marker }));
  await page.getByRole('button', { name: 'New game' }).click();
  await inScene(page, 'IntroScene');
  const opening = await model(page);
  check('the opening flies the same ship, vertex for vertex, and only that one', same(title, opening), `${opening.ships} ship, ${opening.triangles} triangles; ${opening.hull === title.hull ? 'the same model' : 'another model'}`);
  const others = await page.evaluate(() => window.__ship.others(window.__DEBUG__.engine.getCurrentScene()));
  check('and nothing else in the opening is solid but its backdrop', others.length === 0, others.join(', ') || 'nothing');

  // The opening played through on its own clock, a twentieth of a second at a time.
  const r = await page.evaluate(() => {
    const engine = window.__DEBUG__.engine;
    const { seen, hidden, put, light, lie, others } = window.__ship;
    const s = engine.getCurrentScene();
    s.onDone = null;
    s.openingHeld = () => false;
    s.elapsed = 0;
    const update = s.update.bind(s);
    s.update = () => {};
    const V = s.camera.position.constructor;
    const hull = s.scene.getObjectByName('title-ship-hull');
    const plumes = s.scene.getObjectByName('title-ship-plumes');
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
    const out = { lamps, steps: [], looks: {}, nearest: Infinity };
    const burn = plumes.material.uniforms.uTime;
    const start = group.position.clone();
    s.camera.aspect = 16 / 9;
    s.camera.updateProjectionMatrix();
    const heads = s.streaks.geometry.attributes.position;
    const dark = { uLampColor: 0, uPower: 0, uCabinColor: 0 };
    // What is looked at in the picture, and when: how many pixels each light accounts for.
    const looks = {
      3: () => ({ light: light(u), lie: lie(s.scene), ship: seen(s, hidden(group)), lamps: seen(s, put(u, { uLampColor: 0 })), plumes: seen(s, hidden(plumes)) }),
      7: () => ({ flood: seen(s, put(u, { uFillColor: 0, uBounceColor: 0 })) }),
      10: () => ({ ship: seen(s, hidden(group)), lights: seen(s, put(u, dark)), plumes: seen(s, hidden(plumes)) }),
      11.1: () => ({ port: seen(s, hidden(s.beacons.port.mesh)), colours: [s.beacons.port.mesh.material.color.toArray(), s.beacons.starboard.tint.toArray()] }),
      13: () => ({ lit: seen(s, put(u, { uLampColor: 0 })), waiting: seen(s, put(u, { uLampFront: -1000 })) }),
      15: () => ({ chambers: seen(s, put(u, { uPower: 0 })) }),
      15.35: () => ({ plumes: seen(s, hidden(plumes)) }),
      19: () => ({ lamps: seen(s, put(u, { uLampColor: 0 })), waiting: seen(s, put(u, { uLampFront: -1000 })), cabin: seen(s, put(u, { uCabinColor: 0 })), lamp: u.uLampColor.value.toArray(), others: others(s), light: light(u) }),
    };
    for (let t = 0.05; t < 20.4; t += 0.05) {
      const at = +t.toFixed(2);
      const before = heads.getX(0);
      update(0.05);
      if (at === 3) out.streamed = heads.getX(0) - before;
      if (at === 5) {
        // Where the clock waits if the Wren is still being built behind the scene.
        const was = [s.elapsed, burn.value];
        s.openingHeld = () => true;
        for (let i = 0; i < 10; i++) update(0.05);
        s.openingHeld = () => false;
        out.held = [s.elapsed - was[0], burn.value - was[1]];
      }
      s.scene.updateMatrixWorld(true);
      s.camera.updateMatrixWorld(true);
      s.camera.matrixWorldInverse.copy(s.camera.matrixWorld).invert();
      const step = { t: at, power: u.uPower.value, plume: plumes.material.uniforms.uPower.value, lamp: Math.max(...u.uLampColor.value.toArray()), front: u.uLampFront.value, cabin: u.uCabinColor.value.r, port: s.beacons.port.mesh.visible, starboard: s.beacons.starboard.mesh.visible };
      if (Math.round(t * 20) % 10 === 0) {
        let edge = 0;
        for (const p of points) {
          v.set(...p).applyMatrix4(hull.matrixWorld);
          out.nearest = Math.min(out.nearest, v.distanceTo(s.camera.position));
          v.applyMatrix4(s.camera.matrixWorldInverse);
          const ahead = v.z < 0;
          v.applyMatrix4(s.camera.projectionMatrix);
          edge = Math.max(edge, ahead ? Math.max(Math.abs(v.x), Math.abs(v.y)) : Infinity);
        }
        step.edge = edge;
      }
      if (looks[at]) out.looks[at] = looks[at]();
      out.steps.push(step);
    }
    out.moved = group.position.clone().sub(start).normalize().dot(lie(s.scene).way);
    // The streaks' own places round the ship's axis, and the hull's outline seen along it.
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    section.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
    const scale = group.scale.x;
    const ring = [...half(section), ...half(section.slice().reverse())].map(([y, z]) => [y * scale, z * scale]);
    out.throughHull = 0;
    for (let i = 0; i < heads.count; i += 2) { const p = [heads.getY(i), heads.getZ(i)]; if (ring.every((a, k) => cross(a, ring[(k + 1) % ring.length], p) > 0)) out.throughHull++; }
    out.streaks = heads.count / 2;
    // Each beacon in the hull's own axes, and the highest point of the hull within reach of it.
    const inHull = hull.matrixWorld.clone().invert();
    out.beacons = [s.beacons.port.mesh, s.beacons.starboard.mesh].map((m) => {
      const b = m.getWorldPosition(new V()).applyMatrix4(inHull);
      let top = -Infinity;
      for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i) - b.x) < 0.1 && Math.abs(pos.getZ(i) - b.z) < 0.1) top = Math.max(top, pos.getY(i));
      return { z: b.z, gap: b.y - top };
    });
    return out;
  });
  const look = r.looks;
  const between = (a, b) => r.steps.filter((s) => s.t >= a && s.t <= b);
  check('it is lit as on the title: the same key, rim, fill, lamps and engines', look[3].light === rest.light, look[3].light === rest.light ? look[3].light : `${look[3].light}, and on the title ${rest.light}`);
  check('it is 8.7 long, and in the picture', Math.abs(look[3].lie.length - 8.7) < 0.1 && look[3].ship > 5000 && look[10].ship > 5000, `${look[3].lie.length.toFixed(2)} long; ${look[3].ship} pixels of 129,600 at 3 s, ${look[10].ship} at 10 s`);
  check('it flies nose first, the right way up, with the stars streaming aft', r.moved > 0.99 && look[3].lie.up && r.streamed < 0, `nose along its way ${r.moved.toFixed(3)}; a star goes ${r.streamed.toFixed(1)} along it in a twentieth of a second`);
  const framed = between(0, 15).filter((s) => s.edge !== undefined);
  check('the whole ship is in the picture until the camera goes in to its bridge', framed.every((s) => s.edge < 1), `at most ${Math.max(...framed.map((s) => s.edge)).toFixed(2)} of the way to the edge, up to 15 s`);
  check('and the camera never comes near its hull', r.nearest > 1.5, `${r.nearest.toFixed(2)} units at the nearest`);
  check('no star streams through its hull', r.throughHull === 0, `${r.throughHull} of ${r.streaks}`);
  check('under way its lamps are lit and its engines burn', look[3].lamps > 150 && look[3].plumes > 600 && between(0.1, 6).every((s) => s.lamp > 0.9 && s.power > 0.9 && s.plume > 0.9), `${look[3].lamps} pixels of lamps, ${look[3].plumes} of plumes`);
  check('while the story waits for the ship to be built behind it, its engines burn on', Math.abs(r.held[0]) < 0.01 && Math.abs(r.held[1] - 0.5) < 0.01, `the story ${r.held[0].toFixed(2)} s on, the exhaust ${r.held[1].toFixed(2)}`);
  check('the white sky lights it from every side, and puts out every light of its own', look[7].flood > 5000 && look[10].lights === 0 && look[10].plumes === 0 && between(7.4, 11).every((s) => s.lamp === 0 && s.power === 0 && s.plume === 0 && !s.port && !s.starboard), `${look[7].flood} pixels flooded; at 10 s ${look[10].lights} of its lamps, chambers and bridge`);
  const first = r.steps.find((s) => s.t > 7.4 && (s.port || s.starboard || s.lamp > 0));
  check('the first sign of life is the port beacon, alone, and red', first.port && !first.starboard && first.lamp === 0 && look[11.1].port > 4 && look[11.1].colours[0][0] > 4 * look[11.1].colours[0][2] && look[11.1].colours[1][2] > 4 * look[11.1].colours[1][0], `at ${first.t} s, ${look[11.1].port} pixels`);
  const wave = r.steps.filter((s) => s.t >= 11.75);
  check('the emergency light starts with every lamp dark, ahead of the foremost', wave[0].front - 0.35 > r.lamps[1] - 0.05, `front at ${wave[0].front.toFixed(2)}, lamps from ${r.lamps[1].toFixed(2)}`);
  check('comes on from the bow while the stern waits', look[13].lit > 60 && look[13].waiting > 20, `at 13 s ${look[13].lit} pixels of lamps lit, ${look[13].waiting} still to come`);
  const [red, green, blue] = look[19].lamp;
  check('and passes the aftmost by enough to leave them all steady, and amber', wave[wave.length - 1].front + 1.5 < r.lamps[0] && look[19].waiting === 0 && look[19].lamps > 200 && red > 0.9 && red > 1.5 * green && green > 1.5 * blue, `front at ${wave[wave.length - 1].front.toFixed(2)}, lamps to ${r.lamps[0].toFixed(2)}; ${look[19].lamps} pixels of them`);
  const coughs = between(15.3, 16.2).map((s) => s.plume);
  const peaks = coughs.filter((v, i) => v > 0.05 && v >= (coughs[i - 1] ?? 0) && v > (coughs[i + 1] ?? 0));
  check('its chambers warm, and the engines cough three times, weaker each time, and stay cold', look[15].chambers > 10 && look[15.35].plumes > 40 && peaks.length === 3 && peaks[0] > peaks[1] && peaks[1] > peaks[2] && between(16.3, 20.4).every((s) => s.plume === 0 && s.power === 0), `${look[15].chambers} pixels of chambers; coughs of ${peaks.map((v) => v.toFixed(2)).join(', ')}, the first ${look[15.35].plumes} pixels`);
  check('a light settles in its bridge', between(12, 14.3).every((s) => s.cabin === 0) && look[19].cabin > 100, `${look[19].cabin} pixels of it`);
  check('its beacons stand on top of its two towers, port on the left of its nose', r.beacons.every((b) => b.gap > 0 && b.gap < 0.1) && r.beacons[0].z < 0 && r.beacons[1].z > 0, r.beacons.map((b) => `${b.gap.toFixed(3)} above`).join(', '));
  check('and to the end nothing else in the opening is solid', look[19].others.length === 0, look[19].others.join(', ') || 'nothing');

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
  check('the outline kept for the ship’s own screens is this hull’s, seen from above', overlap > 0.95, `${(overlap * 100).toFixed(1)}% the same`);
  await page.context().close();
}

if (only.includes('2')) {
  console.log('\n--- 2. aboard: after the opening, Continue, Restart from checkpoint');
  // The Watch Room's two pictures of the ship are painted into textures that nothing can read back by name.
  const painters = ['consoleTextures', 'displaysTextures'].map((f) => readFileSync(new URL(`../src/ship/interior/${f}.ts`, import.meta.url), 'utf8'));
  check('the Watch Room’s two pictures of the ship are drawn from that outline', painters.every((code) => (code.match(/traceHullPlan\(c/g) ?? []).length === 1));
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
  const titleLight = await page.evaluate(() => window.__ship.light(window.__DEBUG__.engine.getCurrentScene().ship.shade));
  await page.context().close();
  page = await open('?beat=pilot&tier=low&coach=off');
  await aboard(page);
  await page.evaluate(() => window.__DEBUG__.flow.jumpToEnding('smooth'));
  await until(page, () => window.__DEBUG__.engine.getCurrentScene()?.kind === 'WakeOutroScene');
  const ending = await model(page);
  check('the ending flies the same ship, vertex for vertex, and only that one', same(title, ending), `${ending.ships} ship, ${ending.triangles} triangles; ${ending.hull === title.hull ? 'the same model' : 'another model'}`);
  const e = await page.evaluate(() => {
    const s = window.__DEBUG__.engine.getCurrentScene();
    const { seen, hidden, put, light, lie } = window.__ship;
    s.onDone = null;
    const update = s.update.bind(s);
    s.update = () => {};
    const steps = (seconds) => { for (let i = 0; i < seconds * 30; i++) update(1 / 30); s.scene.updateMatrixWorld(true); s.camera.updateMatrixWorld(true); };
    while (s.elapsed < 4) steps(0.1);
    const u = s.ship.shade;
    const wide = { light: light(u), ship: seen(s, hidden(s.ship.group)), lamps: seen(s, put(u, { uLampColor: 0 })), length: lie(s.scene).length };
    while (s.elapsed < 7) steps(0.1);
    const from = s.ship.group.position.clone();
    steps(2);
    return { ...wide, leaving: lie(s.scene).way.dot(s.ship.group.position.clone().sub(from).normalize()), solid: window.__ship.others(s).length, worlds: (() => { let n = 0; s.system.group.traverse((o) => o.isMesh && n++); return n; })() };
  });
  check('at the size it has in the opening, in the title’s light, its lamps lit', Math.abs(e.length - 8.7) < 0.1 && e.light === titleLight && e.ship > 4000 && e.lamps > 100, `${e.length.toFixed(2)} long; ${e.ship} pixels of ship, ${e.lamps} of its lamps; ${e.light === titleLight ? 'the same light' : `${e.light}, and on the title ${titleLight}`}`);
  check('and it leaves nose first', e.leaving > 0.99, e.leaving.toFixed(3));
  check('nothing else there is solid but the worlds', e.solid <= e.worlds, `${e.solid} things, ${e.worlds} of them worlds and rings`);
  await page.context().close();
}

const own = errors.filter((e) => !/GL Driver Message|KHR_parallel_shader_compile/.test(e));
check('no error on any page', own.length === 0, [...new Set(own)].slice(0, 3).join(' | '));
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
