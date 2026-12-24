// One ship (DECISIONS D-57): the title screen's is the Wren wherever the game shows it from outside, the
// same model in the same place it was built for, and nothing else stands in for it.
//   1. New game from the title: the black hole, then the opening. The ship there is the title's, vertex for
//      vertex and in its picture, in the title's light, and nothing else in the scene is solid; it is the
//      size it should be and flies nose first; it is in frame, and clear of the camera and of the stars that
//      stream past; its lamps, beacons and engines do in the picture what each beat of the opening says.
//   2. Aboard: a new game after the opening, Continue, and Restart from checkpoint never show a ship from
//      outside on the way; and two screens in the Watch Room and the Deflectors' board are painted with
//      this hull's outline.
//   3. The endings: the same ship again, at the same size and in the same light, leaving nose first.
//   4. The flight to Kethra: the same ship again, at the same size, wholly in the picture wherever in its lane
//      it is flown, with Kethra in the picture all the way, more of it at every look.
// What is lit is judged by drawing the frame twice, as it is and with that light put out, and counting the
// pixels that differ: a light that is set but not drawn does not pass. That it is the same ship is judged by
// its geometry and by a portrait: the ship alone, from one place and in one light, wherever it is met; and
// the title's is held to the ship the owner chose. The pages are 16:9, on the Performance tier.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-ship.mjs [--only=1,2,3,4]      about a minute a section where a GPU is missing
//
// BASE_URL points it at another server.
import { chromium } from 'playwright';
import { APPROACH } from '../src/content/tuning.ts';
import { HULL_PLAN } from '../src/galaxy/title/shipPlan.ts';

const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const only = (process.argv.find((a) => a.startsWith('--only='))?.slice(7) ?? '1,2,3,4').split(',');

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

/**
 * In the page: what the checks read of a scene. Defined once, before the game loads. With `corners`, it also
 * keeps every line of that many corners the page paints on a canvas, and which canvases it is copied on to.
 */
function instrument(corners) {
  if (corners) {
    const lines = (window.__lines = []);
    const paths = new WeakMap();
    const { beginPath, lineTo, stroke, drawImage } = CanvasRenderingContext2D.prototype;
    Object.assign(CanvasRenderingContext2D.prototype, {
      beginPath() { paths.set(this, []); beginPath.call(this); },
      lineTo(x, y) { paths.get(this)?.push([x, y]); lineTo.call(this, x, y); },
      stroke(...a) { const points = paths.get(this); if (points?.length === corners) lines.push({ points, on: new Set([this.canvas]) }); stroke.apply(this, a); },
      drawImage(from, ...a) { for (const { on } of lines) if (on.has(from)) on.add(this.canvas); drawImage.call(this, from, ...a); },
    });
  }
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
    seen(s, without, changed = []) {
      const as = draw(s.scene, s.camera);
      const undo = without();
      const other = draw(s.scene, s.camera);
      undo();
      for (let i = 0; i < as.length; i += 4) if (Math.max(Math.abs(as[i] - other[i]), Math.abs(as[i + 1] - other[i + 1]), Math.abs(as[i + 2] - other[i + 2])) > 6) changed.push(i / 4);
      return changed.length;
    },
    hidden: (thing) => () => { thing.visible = false; return () => (thing.visible = true); },
    /** The same, split at the hull's middle: how many lie toward its nose in the picture, and how many toward its stern. */
    sides(s, without) {
      const V = s.camera.position.constructor;
      const hull = s.scene.getObjectByName('title-ship-hull');
      const on = (x) => { const v = new V(x, 0, 0).applyMatrix4(hull.matrixWorld).project(s.camera); return [((v.x + 1) * W) / 2, ((v.y + 1) * H) / 2]; };
      const [middle, nose] = [on(0), on(1)];
      const changed = [];
      window.__ship.seen(s, without, changed);
      const ahead = changed.filter((i) => ((i % W) - middle[0]) * (nose[0] - middle[0]) + (Math.floor(i / W) - middle[1]) * (nose[1] - middle[1]) > 0).length;
      return { ahead, aft: changed.length - ahead };
    },
    /** Puts uniforms of the hull at other values: a number, or a colour's level. */
    put: (shade, values) => () => {
      const was = Object.keys(values).map((k) => (typeof shade[k].value === 'number' ? shade[k].value : shade[k].value.clone()));
      for (const k in values) if (typeof shade[k].value === 'number') shade[k].value = values[k]; else shade[k].value.multiplyScalar(values[k]);
      return () => Object.keys(values).forEach((k, i) => (typeof was[i] === 'number' ? (shade[k].value = was[i]) : shade[k].value.copy(was[i])));
    },
    /** Pixels the ship lights by itself: what shows of it alone with every light that falls on it out. */
    glow(s) {
      const undo = window.__ship.put(s.ship.shade, { uKeyColor: 0, uSunColor: 0, uFillColor: 0, uBounceColor: 0 })();
      const px = draw(s.ship.group, s.camera);
      undo();
      let n = 0;
      for (let i = 0; i < px.length; i += 4) if (Math.max(px[i], px[i + 1], px[i + 2]) > 6) n++;
      return n;
    },
    /** The ship alone, from one place and in one light, then everything put back: the same picture only of the same model, plating, paint and shader. */
    portrait(s) {
      const { group, body } = s.ship;
      const V = group.position.constructor;
      const C = s.ship.shade.uKeyColor.value.constructor;
      const v = (...a) => new V(...a).normalize();
      const u = group.getObjectByName('title-ship-hull').material.uniforms;
      const p = group.getObjectByName('title-ship-plumes').material.uniforms;
      const undo = [];
      const set = (uniform, value) => { const was = uniform.value; undo.push(() => (uniform.value = was)); uniform.value = value; };
      for (const o of [group, body]) {
        const was = [o.position.clone(), o.quaternion.clone(), o.scale.clone()];
        undo.push(() => { o.position.copy(was[0]); o.quaternion.copy(was[1]); o.scale.copy(was[2]); o.updateMatrixWorld(true); });
        o.position.set(0, 0, 0);
        o.quaternion.identity();
        o.scale.set(1, 1, 1);
      }
      for (const beacon of s.beacons ? [s.beacons.port.mesh, s.beacons.starboard.mesh] : []) { const was = beacon.visible; undo.push(() => (beacon.visible = was)); beacon.visible = false; }
      const light = { uKeyDir: v(-0.3, 0.8, 0.5), uKeyColor: new C(2.5, 2.3, 2), uSunDir: v(-0.6, 0.3, -0.7), uSunColor: new C(2, 1.8, 1.5), uFillDir: v(0.5, 0.3, 0.8), uFillColor: new C(0.5, 0.6, 0.8), uBounceDir: v(0, -1, 0), uBounceColor: new C(0.2, 0.3, 0.3), uPlanetCenter: new V(0, -1e6, 0), uPlanetRadius: 1, uPlanetLight: v(0, 1, 0) };
      const own = { uLampColor: new C(0.3, 0.72, 1), uMarkerColor: new C(0.86, 0.93, 1), uEngineColor: new C(0.1, 0.38, 1), uCabinColor: new C(0, 0, 0), uPower: 1, uLampFront: -1000, uLampStutter: 1, uFade: 1 };
      for (const [name, value] of Object.entries({ ...light, ...own })) set(u[name], value);
      set(p.uTime, 1);
      set(p.uPower, 1);
      set(p.uLength, 3);
      const camera = s.camera.clone();
      camera.fov = 40;
      camera.aspect = W / H;
      camera.position.set(-10, 7, 13);
      camera.lookAt(0, 0.4, 0);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      group.updateMatrixWorld(true);
      const px = draw(group, camera);
      while (undo.length) undo.pop()();
      let text = '';
      for (let i = 0; i < px.length; i += 4) text += String.fromCharCode(px[i], px[i + 1], px[i + 2]);
      return btoa(text);
    },
    /** Where the light on the ship comes from: how far from above the key is, and how far from our side the key and the fill are (1 straight, 0 across, less from beyond). */
    falls(s) {
      const ours = s.camera.position.clone().sub(s.ship.group.position).normalize();
      return { up: s.ship.shade.uKeyDir.value.y, key: s.ship.shade.uKeyDir.value.dot(ours), fill: s.ship.shade.uFillDir.value.dot(ours) };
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
    /**
     * Every solid thing in a scene that is not of the ship as the title has it, one of its two beacons, or a
     * backdrop drawn all round the camera. Light is not solid: what leaves no depth (glows, sparks, the
     * lens's own marks) stands in front of nothing.
     */
    others({ scene, camera, beacons }) {
      const out = [];
      const own = [beacons?.port.mesh, beacons?.starboard.mesh, ...['hull', 'markings', 'plumes'].map((part) => scene.getObjectByName(`title-ship-${part}`))];
      scene.updateMatrixWorld(true);
      scene.traverse((o) => {
        if (!o.isMesh || own.includes(o) || o.material.depthWrite === false) return;
        o.geometry.computeBoundingSphere();
        const around = o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld);
        if (around.center.distanceTo(camera.position) > around.radius / 2) out.push(`${o.name || o.material.type}, ${around.radius.toFixed(1)} across`);
      });
      return out;
    },
  };
}

async function open(query = '', { storage = null, corners = 0 } = {}) {
  const context = await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 0.5, storageState: storage ?? undefined });
  await context.addInitScript(instrument, corners);
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(BASE + query, { waitUntil: 'domcontentloaded' });
  return page;
}
const until = (page, test, arg, seconds = 90) => page.waitForFunction(test, arg, { timeout: seconds * 1000, polling: 100 });
const inScene = (page, kind) => until(page, (kind) => window.__DEBUG__?.engine.getCurrentScene()?.kind === kind && !window.__DEBUG__.flow.isTransitioning(), kind);
const aboard = (page) => until(page, () => { const d = window.__DEBUG__; return d?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !d.flow.isTransitioning() && d.flow.director?.free === true; });
/** The scenes shown since the page opened, or since `__kinds` was emptied. */
const route = (page) => page.evaluate(() => window.__kinds.join(' → '));
const model = (page) => page.evaluate(() => window.__ship.model(window.__DEBUG__.engine.getCurrentScene().scene));
const same = (a, b) => a.ships === 1 && b.ships === 1 && a.hull === b.hull && a.markings === b.markings;
/** Whether the light falls on the ship as it does on the title's: its decks lit, and the side toward us in the shade its lamps need. */
const litAlike = ({ up, key, fill }) => up > 0.3 && key < 0.1 && fill > 0.1;
const told = ({ up, key, fill }) => `key ${up.toFixed(2)} up and ${key.toFixed(2)} our way, fill ${fill.toFixed(2)} our way`;
const against = (a, b) => `${b.ships} ship, ${b.triangles} triangles; ${b.hull === a.hull ? 'the same model' : 'another model'}${b.markings === a.markings ? '' : ', other markings'}`;
const portrait = async (page) => Buffer.from(await page.evaluate(() => window.__ship.portrait(window.__DEBUG__.engine.getCurrentScene())), 'base64');
/** Holds one portrait to another: how many pixels are of the ship, and how many of them are not the same. */
const alike = (a, b) => {
  let drawn = 0;
  let differ = 0;
  for (let i = 0; i < a.length; i += 3) {
    if (Math.max(a[i], a[i + 1], a[i + 2]) > 6) drawn++;
    if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 2) differ++;
  }
  return { ok: a.length === b.length && drawn > 10000 && differ < drawn / 1000, detail: `${differ} of its ${drawn} pixels differ` };
};

/**
 * The ship the owner chose for the whole game (D-57): its triangles, and its portrait in 16 x 9 mean
 * colours, both taken from the title as it was before the ship was flown anywhere else (adc3dc3). To be
 * changed only when the ship itself is meant to change.
 */
const CHOSEN = {
  triangles: 41450,
  portrait: 'AAAAAAAAAAAAAAAAAAAAAAAAAgIDAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEFxcYEhUWAwMEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACQgIFBYbJCUnJCQjFhYXAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwMEGxoaJSUmMjM1LS4yKiwwGBodAQECAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEISMnKCksHiAhKSssMTIyJicoMTEyERIUAQEBAAAAAAAAAAAAAAAAAAAAAAAAAgIDAwMEFBYYCgoKFhUUJiYnGRwdExMTERERAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgICAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
};
/** How far a portrait is from his, at the worst of its 144 cells, in levels of 255. */
const fromChosen = (px) => {
  const mean = new Float64Array(16 * 9 * 3);
  for (let i = 0; i < px.length; i++) { const at = Math.floor(i / 3); mean[(Math.floor(at / 480 / 30) * 16 + Math.floor((at % 480) / 30)) * 3 + (i % 3)] += px[i] / 900; }
  const chosen = Buffer.from(CHOSEN.portrait, 'base64');
  return Math.max(...mean.map((v, i) => Math.abs(v - chosen[i])));
};

/** Runs one section. What stops it halfway is a failure, and the next still runs. */
async function section(n, title, run) {
  if (!only.includes(n)) return;
  console.log(`\n--- ${n}. ${title}`);
  await run().catch((e) => check(`section ${n} ran to its end`, false, String(e.message).split('\n')[0]));
}

await section('1', 'New game: the title, the black hole, the opening', async () => {
  const page = await open('?tier=low');
  await inScene(page, 'TitleScene');
  const title = await model(page);
  check('the title flies one ship', title.ships === 1 && title.triangles > 40000, `${title.triangles} triangles`);
  const rest = await page.evaluate(() => {
    const s = window.__DEBUG__.engine.getCurrentScene();
    const { seen, hidden, put, light, falls } = window.__ship;
    if (!s.ship.shade) return null;
    const update = s.update;
    s.update = () => {};
    s.flyShip(3);
    s.ship.update(10, 0);
    const u = s.ship.shade;
    const out = { front: u.uLampFront.value, stutter: u.uLampStutter.value, cabin: u.uCabinColor.value.toArray(), marker: u.uMarkerColor.value.toArray(), drawn: seen(s, hidden(s.ship.group)), lamps: seen(s, put(u, { uLampColor: 0 })), light: light(u), falls: falls(s) };
    s.update = update;
    return out;
  });
  check('a scene can set its lamps and the light on it', rest !== null);
  const portraits = [];
  if (rest) {
    check('it is there to be seen, with its lamps lit', rest.drawn > 3000 && rest.lamps > 60, `${rest.drawn} pixels of ship in 129,600, ${rest.lamps} of them its lamps’`);
    check('every one of them, and steady; its markers are white and no light spills from its bridge', rest.front < -100 && rest.stutter === 1 && rest.cabin.every((v) => v === 0) && Math.min(...rest.marker) > 0.8, JSON.stringify({ front: rest.front, stutter: rest.stutter, cabin: rest.cabin, marker: rest.marker }));
    portraits.push(await portrait(page));
    const far = fromChosen(portraits[0]);
    check('it is the ship the owner chose: its shape, its plating and its paint', title.triangles === CHOSEN.triangles && far <= 4, `${title.triangles} triangles, his has ${CHOSEN.triangles.toLocaleString('en')}; its portrait at most ${far.toFixed(1)} of 255 from his`);
  }
  await page.getByRole('button', { name: 'New game' }).click();
  await inScene(page, 'IntroScene');
  const opening = await model(page);
  check('the opening flies the same ship, vertex for vertex, and only that one', same(title, opening), against(title, opening));
  const others = await page.evaluate(() => window.__ship.others(window.__DEBUG__.engine.getCurrentScene()));
  check('and nothing else in the opening is solid but its backdrop', others.length === 0, others.join(', ') || 'nothing');
  if (!same(title, opening)) throw new Error('what follows is about the ship above');
  portraits.push(await portrait(page));
  const picture = alike(...portraits);
  check('it is the same to look at: alone, in one light, the same picture', picture.ok, picture.detail);

  // The opening played through on its own clock, a twentieth of a second at a time.
  const r = await page.evaluate(() => {
    const engine = window.__DEBUG__.engine;
    const { seen, sides, hidden, put, light, falls, lie, glow, others } = window.__ship;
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
    // The black bars above and below the picture: how much of half its height they leave.
    const bars = 1 - (2 * document.querySelector('.letterbox-bar.bottom').offsetHeight) / innerHeight;
    // The caption's place at the lower left: its top, and how far across it reaches.
    const caption = s.lineEls.map((line) => line.getBoundingClientRect());
    const [captionTop, captionReach] = [Math.min(...caption.map((c) => c.top)), Math.max(...caption.map((c) => c.right))];
    const out = { lamps, steps: [], looks: {}, nearest: Infinity, bars };
    const burn = plumes.material.uniforms.uTime;
    const start = group.position.clone();
    s.camera.aspect = 16 / 9;
    s.camera.updateProjectionMatrix();
    const heads = s.streaks.geometry.attributes.position;
    // Everything the engines light: their flame, their chambers, and the launch tubes that glow with them.
    const engines = () => { const undo = [hidden(plumes)(), put(u, { uPower: 0 })()]; return () => undo.forEach((back) => back()); };
    // What is looked at in the picture, and when: how many pixels each light accounts for.
    const looks = {
      3: () => ({ light: light(u), glow: glow(s), lie: lie(s.scene), along: new V(1, 0, 0).transformDirection(s.streaks.matrixWorld).dot(lie(s.scene).way), ship: seen(s, hidden(group)), lamps: seen(s, put(u, { uLampColor: 0 })), plumes: sides(s, hidden(plumes)), falls: falls(s) }),
      7: () => ({ flood: seen(s, put(u, { uFillColor: 0, uBounceColor: 0 })) }),
      10: () => ({ ship: seen(s, hidden(group)), glow: glow(s) }),
      11.1: () => ({ port: seen(s, hidden(s.beacons.port.mesh)), colours: [s.beacons.port.mesh.material.color.toArray(), s.beacons.starboard.tint.toArray()] }),
      13: () => ({ lit: seen(s, put(u, { uLampColor: 0 })), waiting: seen(s, put(u, { uLampFront: -1000 })) }),
      15.2: () => sides(s, engines),
      15.4: () => sides(s, engines),
      15.7: () => sides(s, engines),
      15.95: () => sides(s, engines),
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
        let low = -Infinity;
        for (const p of points) {
          v.set(...p).applyMatrix4(hull.matrixWorld);
          out.nearest = Math.min(out.nearest, v.distanceTo(s.camera.position));
          v.applyMatrix4(s.camera.matrixWorldInverse);
          const ahead = v.z < 0;
          v.applyMatrix4(s.camera.projectionMatrix);
          edge = Math.max(edge, ahead ? Math.max(Math.abs(v.x), Math.abs(v.y) / bars) : Infinity);
          if (((v.x + 1) / 2) * innerWidth < captionReach) low = Math.max(low, ((1 - v.y) / 2) * innerHeight);
        }
        step.edge = edge;
        step.clear = captionTop - low;
      }
      if (looks[at]) out.looks[at] = looks[at]();
      out.steps.push(step);
    }
    out.moved = group.position.clone().sub(start).normalize().dot(lie(s.scene).way);
    // Where the streaks may run, against the hull's outline seen along the ship's axis.
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    section.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
    const scale = group.scale.x;
    const ring = [...half(section), ...half(section.slice().reverse())].map(([y, z]) => [y * scale, z * scale]);
    out.throughHull = 0;
    out.streaks = 20000;
    const many = s.buildStreaks(out.streaks);
    const places = many.geometry.attributes.position;
    for (let i = 0; i < places.count; i += 2) { const p = [places.getY(i), places.getZ(i)]; if (ring.every((a, k) => cross(a, ring[(k + 1) % ring.length], p) > 0)) out.throughHull++; }
    many.geometry.dispose();
    many.material.dispose();
    // Each beacon in the hull's own axes, against the top of the blade tower on its side: the highest the hull goes there aft of the bridge.
    const inHull = hull.matrixWorld.clone().invert();
    out.beacons = [s.beacons.port.mesh, s.beacons.starboard.mesh].map((m) => {
      const b = m.getWorldPosition(new V()).applyMatrix4(inHull);
      let top = [0, -Infinity, 0];
      for (let i = 0; i < pos.count; i++) if (pos.getX(i) < 0 && pos.getZ(i) * b.z > 0 && Math.abs(pos.getZ(i)) > 0.4 && pos.getY(i) > top[1]) top = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      return { z: b.z, gap: b.y - top[1], aside: Math.hypot(b.x - top[0], b.z - top[2]) };
    });
    return out;
  });
  const look = r.looks;
  const between = (a, b) => r.steps.filter((s) => s.t >= a && s.t <= b);
  check('it is lit as on the title: the same key, rim, fill, lamps and engines', look[3].light === rest.light, look[3].light === rest.light ? look[3].light : `${look[3].light}, and on the title ${rest.light}`);
  check('its key comes from above and beyond it, and its fill from our side, as on the title', litAlike(rest.falls) && litAlike(look[3].falls), `${told(look[3].falls)}; on the title ${told(rest.falls)}`);
  check('it is 8.7 long, and in the picture', Math.abs(look[3].lie.length - 8.7) < 0.1 && look[3].ship > 5000 && look[10].ship > 5000, `${look[3].lie.length.toFixed(2)} long; ${look[3].ship} pixels of 129,600 at 3 s, ${look[10].ship} at 10 s`);
  check('it flies nose first, the right way up, with the stars streaming aft along it', r.moved > 0.99 && look[3].lie.up && r.streamed < 0 && look[3].along > 0.9999, `nose along its way ${r.moved.toFixed(3)}; a star goes ${r.streamed.toFixed(1)} along it in a twentieth of a second`);
  const framed = between(0, 15).filter((s) => s.edge !== undefined);
  check('the whole ship is in the picture, clear of the black bars, until the camera goes in to its bridge', r.bars > 0.5 && r.bars < 0.9 && framed.every((s) => s.edge < 1), `at most ${Math.max(...framed.map((s) => s.edge)).toFixed(2)} of the way to the edge, up to 15 s`);
  check('and it rides clear of the caption', framed.every((s) => s.clear > 0), `${Math.min(...framed.map((s) => s.clear)).toFixed(0)} pixels of 540 at the least, up to 15 s`);
  check('and the camera never comes near its hull', r.nearest > 1.5, `${r.nearest.toFixed(2)} units at the nearest`);
  check('no star streams through its hull', r.throughHull === 0, `${r.throughHull} of ${r.streaks.toLocaleString('en')} sent`);
  const cruise = between(0.05, 6.3);
  check('under way its two beacons blink turn about', cruise.some((s) => s.port) && cruise.some((s) => s.starboard) && !cruise.some((s) => s.port && s.starboard));
  check('under way its lamps are lit and its engines burn', look[3].glow > 1000 && look[3].lamps > 150 && look[3].plumes.aft > 600 && look[3].plumes.ahead === 0 && between(0.1, 6).every((s) => s.lamp > 0.9 && s.power > 0.9 && s.plume > 0.9), `${look[3].lamps} pixels of lamps; ${look[3].plumes.aft} of plumes aft of its middle, ${look[3].plumes.ahead} ahead`);
  check('while the story waits for the ship to be built behind it, its engines burn on', Math.abs(r.held[0]) < 0.01 && Math.abs(r.held[1] - 0.5) < 0.01, `the story ${r.held[0].toFixed(2)} s on, the exhaust ${r.held[1].toFixed(2)}`);
  check('the white sky lights it from every side, and puts out every light of its own', look[7].flood > 5000 && look[10].glow === 0 && between(7.4, 11).every((s) => s.lamp === 0 && s.power === 0 && s.plume === 0 && !s.port && !s.starboard), `${look[7].flood} pixels flooded; it lights ${look[3].glow} by itself at 3 s, ${look[10].glow} at 10 s`);
  const first = r.steps.find((s) => s.t > 7.4 && (s.port || s.starboard || s.lamp > 0));
  check('the first sign of life is the port beacon, alone, and red', first.port && !first.starboard && first.lamp === 0 && look[11.1].port > 2 && look[11.1].colours[0][0] > 4 * look[11.1].colours[0][2] && look[11.1].colours[1][2] > 4 * look[11.1].colours[1][0], `at ${first.t} s, ${look[11.1].port} pixels`);
  const wave = r.steps.filter((s) => s.t >= 11.75);
  check('the emergency light starts with every lamp dark, ahead of the foremost', wave[0].front - 0.35 > r.lamps[1] - 0.05, `front at ${wave[0].front.toFixed(2)}, lamps from ${r.lamps[1].toFixed(2)}`);
  check('comes on from the bow while the stern waits', look[13].lit > 60 && look[13].waiting > 20, `at 13 s ${look[13].lit} pixels of lamps lit, ${look[13].waiting} still to come`);
  const [red, green, blue] = look[19].lamp;
  check('and passes the aftmost by enough to leave them all steady, and amber', wave[wave.length - 1].front + 1.5 < r.lamps[0] && look[19].waiting === 0 && look[19].lamps > 200 && red > 0.9 && red > 1.5 * green && green > 1.5 * blue, `front at ${wave[wave.length - 1].front.toFixed(2)}, lamps to ${r.lamps[0].toFixed(2)}; ${look[19].lamps} pixels of them`);
  const flames = between(13.6, 16.2).map((s) => s.plume);
  const peaks = flames.filter((v, i) => i > 34 && v >= flames[i - 1] && v > (flames[i + 1] ?? 0));
  const tries = [15.2, 15.4, 15.7, 15.95].map((t) => look[t]);
  check('its engines warm, cough three times, weaker each time, and stay cold', flames[34] > 0.2 && flames[34] < peaks[2] && peaks.length === 3 && peaks[0] > peaks[1] && peaks[1] > peaks[2] && between(16.3, 20.4).every((s) => s.plume === 0 && s.power === 0), `warm to ${flames[34].toFixed(2)}, coughs of ${peaks.map((v) => v.toFixed(2)).join(', ')}`);
  check('and all of it is seen at the stern, not at the launch tubes', tries.every((t) => t.aft > 20 && t.ahead === 0), tries.map((t) => `${t.aft} pixels aft, ${t.ahead} ahead`).join('; '));
  check('a light settles in its bridge', between(12, 14.3).every((s) => s.cabin === 0) && look[19].cabin > 100, `${look[19].cabin} pixels of it`);
  check('the starboard beacon comes back with the engines’ warmth', !between(7.4, 13.5).some((s) => s.starboard) && between(13.6, 20.4).some((s) => s.starboard));
  check('its beacons stand on top of its two blade towers, port on the left of its nose', r.beacons.every((b) => b.gap > 0 && b.gap < 0.1 && b.aside < 0.3) && r.beacons[0].z < 0 && r.beacons[1].z > 0, r.beacons.map((b) => `${b.gap.toFixed(3)} above, ${b.aside.toFixed(2)} aside`).join('; '));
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
});

await section('2', 'aboard: after the opening, Continue, Restart from checkpoint', async () => {
  let page = await open('?newGame=1&tier=low', { corners: HULL_PLAN.length * 2 });
  await inScene(page, 'IntroScene');
  await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().finish());
  await until(page, () => window.__DEBUG__.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning());
  let way = await route(page);
  check('a new game goes from the opening straight aboard', way === 'IntroScene → ShipInteriorScene', way);
  const screens = await page.evaluate((plan) => {
    // Every canvas that is the picture on something in the ship, and was painted with the outline: nose up or nose left, stretched as its pane needs.
    const fit = (points) => { const box = [0, 1].map((k) => [Math.min(...points.map((p) => p[k])), Math.max(...points.map((p) => p[k]))]); return points.map((p) => p.map((v, k) => (v - box[k][0]) / (box[k][1] - box[k][0]))); };
    const round = [...plan, ...plan.slice().reverse().map(([x, z]) => [x, -z])];
    const views = [fit(round.map(([x, z]) => [z, -x])), fit(round.map(([x, z]) => [-x, -z]))];
    const shown = new Set();
    window.__DEBUG__.engine.getCurrentScene().scene.traverse((o) => { for (const m of [o.material].flat()) for (const key of ['map', 'emissiveMap']) if (m?.[key]) shown.add(m[key].image); });
    return window.__lines.filter(({ on, points }) => [...on].some((canvas) => shown.has(canvas)) && views.some((view) => fit(points).every((p, i) => Math.hypot(p[0] - view[i][0], p[1] - view[i][1]) < 0.01))).map(({ on }) => [...on][0]).filter((painted, i, all) => all.indexOf(painted) === i).map((painted) => `${painted.width} x ${painted.height}`);
  }, HULL_PLAN);
  check('two screens in the Watch Room and the board in the Deflectors are painted with that outline', screens.length === 3, screens.join(', ') || 'none');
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
  way = await route(page);
  check('Restart from checkpoint shows no ship from outside on the way', way === 'ShipInteriorScene', way);
  const storage = await page.context().storageState();
  await page.context().close();
  page = await open('?tier=low', { storage });
  await inScene(page, 'TitleScene');
  await page.getByRole('button', { name: /Continue/ }).click();
  await aboard(page);
  way = await route(page);
  check('Continue goes from the title straight aboard', way === 'TitleScene → ShipInteriorScene', way);
  await page.context().close();
});

await section('3', 'the endings', async () => {
  let page = await open('?tier=low');
  await inScene(page, 'TitleScene');
  const title = await model(page);
  const titlePortrait = await portrait(page);
  const titleLight = await page.evaluate(() => window.__ship.light(window.__DEBUG__.engine.getCurrentScene().ship.shade));
  await page.context().close();
  page = await open('?beat=pilot&tier=low&coach=off');
  await aboard(page);
  await page.evaluate(() => window.__DEBUG__.flow.jumpToEnding('smooth'));
  await until(page, () => window.__DEBUG__.engine.getCurrentScene()?.kind === 'WakeOutroScene');
  const ending = await model(page);
  check('the ending flies the same ship, vertex for vertex, and only that one', same(title, ending), against(title, ending));
  if (!same(title, ending)) throw new Error('what follows is about the ship above');
  const picture = alike(titlePortrait, await portrait(page));
  check('and it is the same to look at: alone, in one light, the same picture', picture.ok, picture.detail);
  const e = await page.evaluate(() => {
    const s = window.__DEBUG__.engine.getCurrentScene();
    const { seen, sides, hidden, put, light, falls, lie } = window.__ship;
    s.onDone = null;
    const update = s.update.bind(s);
    s.update = () => {};
    const steps = (seconds) => { for (let i = 0; i < seconds * 30; i++) update(1 / 30); s.scene.updateMatrixWorld(true); s.camera.updateMatrixWorld(true); };
    while (s.elapsed < 4) steps(0.1);
    const u = s.ship.shade;
    const wide = { light: light(u), falls: falls(s), ship: seen(s, hidden(s.ship.group)), lamps: seen(s, put(u, { uLampColor: 0 })), length: lie(s.scene).length };
    // In the middle of her burn: she leaps at 7.2 (D-62).
    while (s.elapsed < 6) steps(0.1);
    const from = s.ship.group.position.clone();
    steps(0.5);
    const plumes = sides(s, hidden(s.scene.getObjectByName('title-ship-plumes')));
    steps(1.5);
    const leaving = lie(s.scene).way.dot(s.ship.group.position.clone().sub(from).normalize());
    // The other three endings are this same scene, staged another way: the wide shot of each.
    let worlds = 0;
    s.system.group.traverse((o) => o.isMesh && worlds++);
    const solid = { smooth: window.__ship.others(s).length };
    const drawn = {};
    for (const other of ['rough', 'noHints', 'stranded']) {
      s.stage(other, []);
      s.elapsed = 0;
      s.followed = 0;
      s.ship.group.position.set(0, 0, 0);
      steps(4);
      drawn[other] = seen(s, hidden(s.ship.group));
      solid[other] = window.__ship.others(s).length;
    }
    return { ...wide, plumes, leaving, worlds, solid, drawn };
  });
  check('at the size it has in the opening, in the title’s light, its lamps lit', Math.abs(e.length - 8.7) < 0.1 && e.light === titleLight && litAlike(e.falls) && e.ship > 4000 && e.lamps > 100, `${e.length.toFixed(2)} long; ${e.ship} pixels of ship, ${e.lamps} of its lamps; ${told(e.falls)}; ${e.light === titleLight ? 'the title’s colours' : `${e.light}, and on the title ${titleLight}`}`);
  // Seen from astern (D-62), so what burns nearest the lens may lie a little past her middle in the picture: nearly all of it, not all.
  check('and it leaves nose first, its exhaust behind it', e.leaving > 0.99 && e.plumes.aft > 200 && e.plumes.ahead < e.plumes.aft / 8, `${e.leaving.toFixed(3)}; ${e.plumes.aft} pixels of plumes aft of its middle, ${e.plumes.ahead} ahead`);
  check('the other three endings show it too', Object.values(e.drawn).every((n) => n > 3000), Object.entries(e.drawn).map(([name, n]) => `${name} ${n} pixels`).join(', '));
  check('nothing else is solid in any of the four but the worlds', Object.values(e.solid).every((n) => n <= e.worlds), `${Object.entries(e.solid).map(([name, n]) => `${name} ${n}`).join(', ')}, and ${e.worlds} worlds and rings`);
  await page.context().close();
});

await section('4', 'the flight to Kethra', async () => {
  let page = await open('?tier=low');
  await inScene(page, 'TitleScene');
  const title = await model(page);
  const titlePortrait = await portrait(page);
  await page.context().close();
  page = await open('?beat=flightSeat&tier=low&coach=off');
  await aboard(page);
  await page.evaluate(() => void window.__DEBUG__.flow.director.takeFlightSeat());
  await inScene(page, 'ApproachScene');
  // From here on the test runs the scene itself, so nothing depends on how fast this machine draws.
  await page.evaluate(() => {
    const s = window.__DEBUG__.engine.getCurrentScene();
    s.onDone = null;
    const update = s.update.bind(s);
    s.update = () => {};
    window.__fly = (seconds) => {
      for (let i = 0; i < Math.round(seconds * 30); i++) {
        // Nothing hits it: a hit would throw it, and change its lights.
        s.sim.safeLeft = 0;
        for (const r of s.sim.rocks) r.struck = true;
        update(1 / 30);
      }
      s.scene.updateMatrixWorld(true);
      s.camera.updateMatrixWorld(true);
    };
    while (s.sim.phase === 'intro') window.__fly(0.1);
    window.__fly(1);
  });
  const flown = await model(page);
  check('the flight flies the same ship, vertex for vertex, and only that one', same(title, flown), against(title, flown));
  if (!same(title, flown)) throw new Error('what follows is about the ship above');
  const picture = alike(titlePortrait, await portrait(page));
  check('and it is the same to look at: alone, in one light, the same picture', picture.ok, picture.detail);
  const f = await page.evaluate((lane) => {
    const s = window.__DEBUG__.engine.getCurrentScene();
    const { seen, sides, hidden, lie } = window.__ship;
    const hull = s.scene.getObjectByName('title-ship-hull');
    const pos = hull.geometry.attributes.position;
    const V = s.camera.position.constructor;
    /** How much of the picture the hull reaches to, left, right, down and up: -1 and 1 are its edges. */
    const reach = () => {
      const v = new V();
      const box = [Infinity, -Infinity, Infinity, -Infinity];
      for (let i = 0; i < pos.count; i += 3) {
        v.fromBufferAttribute(pos, i).applyMatrix4(hull.matrixWorld).project(s.camera);
        box[0] = Math.min(box[0], v.x);
        box[1] = Math.max(box[1], v.x);
        box[2] = Math.min(box[2], v.y);
        box[3] = Math.max(box[3], v.y);
      }
      return box.map((n) => +n.toFixed(2));
    };
    const places = {};
    const put = (x, y) => {
      Object.assign(s.input, { point: true, pointX: x, pointY: y });
      window.__fly(1.2);
      return reach();
    };
    const lies = lie(s.scene);
    const out = { length: lies.length, way: lies.way.z, up: lies.up, ship: seen(s, hidden(s.ship.group)), plumes: sides(s, hidden(s.scene.getObjectByName('title-ship-plumes'))) };
    for (const [name, x, y] of [['middle', 0, 0], ['port, up', -1, 1], ['starboard, up', 1, 1], ['port, down', -1, -1], ['starboard, down', 1, -1]]) places[name] = put(x * lane[0], y * lane[1]);
    put(0, 0);
    // Kethra, five times on the way: how many pixels of the picture are its, as it is and with no rocks in front
    // of it, and where its middle is.
    const kethra = [];
    for (const at of [0.2, 0.4, 0.6, 0.8, 0.95]) {
      while (s.sim.progress < at) window.__fly(0.2);
      const middle = s.kethra.group.position.clone().project(s.camera);
      const look = { at, pixels: seen(s, hidden(s.kethra.group)), x: +middle.x.toFixed(2), y: +middle.y.toFixed(2) };
      for (const { mesh } of s.batches) mesh.visible = false;
      look.whole = seen(s, hidden(s.kethra.group));
      for (const { mesh } of s.batches) mesh.visible = true;
      kethra.push(look);
    }
    return { ...out, places, kethra };
  }, APPROACH.LANE);
  check('at the size it has in the opening and the ending, nose toward Kethra and the right way up', Math.abs(f.length - 8.7) < 0.1 && f.way < -0.99 && f.up, `${f.length.toFixed(2)} long, ${f.way.toFixed(3)}`);
  check('in the picture, its engines behind it', f.ship > 2500 && f.plumes.aft > 50, `${f.ship} of ${480 * 270} pixels; ${f.plumes.aft} of its plumes aft`);
  const out = Object.entries(f.places).filter(([, [l, r, d, u]]) => l < -1 || r > 1 || d < -1 || u > 1);
  check('and wholly in it in every corner of its lane', out.length === 0, (out.length ? out : Object.entries(f.places)).map(([name, box]) => `${name} ${box.join(' ')}`).join('; '));
  check('Kethra is in the picture all the way', f.kethra.every((k) => Math.abs(k.x) < 0.6 && Math.abs(k.y) < 1 && k.pixels > 100), JSON.stringify(f.kethra));
  check('and is bigger at every look, by a third at least', f.kethra.every((k, i) => i === 0 || k.whole > f.kethra[i - 1].whole * 1.33), f.kethra.map((k) => k.whole).join(' < '));
  await page.context().close();
});

const own = errors.filter((e) => !/GL Driver Message|KHR_parallel_shader_compile/.test(e));
check('no error on any page', own.length === 0, [...new Set(own)].slice(0, 3).join(' | '));
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
