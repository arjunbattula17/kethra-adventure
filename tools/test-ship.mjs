// One ship (DECISIONS D-57): the title screen's is the Wren wherever the game shows it from outside, the
// same model in the same place it was built for, and nothing else stands in for it.
//   1. New game from the title: the black hole, then the opening. The ship there is the title's, vertex for
//      vertex and in its picture, in the title's light; it is the size it should be; all of it is in frame as it begins,
//      and its bow, with a lit window in it and people behind that, to the last; it is clear of the stars that stream
//      past, and of the rocks; and its lamps, beacons and engines are lit.
//   2. Aboard: a new game after the opening, Continue, and Restart from checkpoint never show a ship from
//      outside on the way; and two screens in the Watch Room and the Deflectors' board are painted with
//      this hull's outline.
//   3. Everything else that is seen from outside (DECISIONS D-64): the same ship at the same size, dark where it
//      should be and lit where it should be, and in the picture; in the graveyard dozens of dead ships, every
//      one turned to the glow; and the station and the relay where they are looked for.
//   4. The spacewalk: the Meridian ahead on the way out, bigger at every look, and the Wren on the way back.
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
import { HULL_PLAN } from '../src/galaxy/title/shipPlan.ts';

const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const only = (process.argv.find((a) => a.startsWith('--only='))?.slice(7) ?? '1,2,3,4').split(',');

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
};

const browser = process.env.CDP ? await chromium.connectOverCDP(process.env.CDP) : await chromium.launch({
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
      // In the opening its side is cut away for a lit window, and the room is in the hole: the hull itself is what is compared.
      const room = group.getObjectByName('lit-window');
      if (room) { const was = room.visible; undo.push(() => (room.visible = was)); room.visible = false; }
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
      if (u.uCut) set(u.uCut, 0);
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
      scene.traverseVisible((o) => {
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
/**
 * Holds one portrait to another: how many pixels are of the ship, and how many of them are not the same. The hull in the
 * opening is drawn by a program of its own, for the window cut in it, and the last bit of an edge can fall the other way:
 * single pixels along edges, one in five hundred of the ship at most. A change to the ship is patches.
 */
const alike = (a, b) => {
  let drawn = 0;
  let differ = 0;
  let most = 0;
  const box = [Infinity, Infinity, 0, 0];
  for (let i = 0; i < a.length; i += 3) {
    if (Math.max(a[i], a[i + 1], a[i + 2]) > 6) drawn++;
    const by = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
    if (by <= 2) continue;
    differ++;
    most = Math.max(most, by);
    const [x, y] = [(i / 3) % 480, Math.floor(i / 3 / 480)];
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x);
    box[3] = Math.max(box[3], y);
  }
  return { ok: a.length === b.length && drawn > 10000 && differ < drawn / 400, detail: `${differ} of its ${drawn} pixels differ${differ ? `, by ${most} of 255 at the most, within ${box.join(' ')}` : ''}` };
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
  await inScene(page, 'OutsideScene');
  const opening = await model(page);
  check('the opening flies the same ship, vertex for vertex, and only that one', same(title, opening), against(title, opening));
  const others = await page.evaluate(() => window.__ship.others(window.__DEBUG__.engine.getCurrentScene()).filter((name) => !/^(lit-window|crew-|infall-(rocks|wheel|asteroid))/.test(name)));
  check('and nothing else in the opening is solid but the room behind its window, rocks, and the backdrop', others.every((name) => /^(MeshStandardMaterial|person)/.test(name)), others.join(', ') || 'nothing');
  if (!same(title, opening)) throw new Error('what follows is about the ship above');
  portraits.push(await portrait(page));
  const picture = alike(...portraits);
  check('it is the same to look at: alone, in one light, the same picture', picture.ok, picture.detail);

  // The opening played through on its own clock, a twentieth of a second at a time.
  const r = await page.evaluate(() => {
    const { seen, sides, hidden, put, light, falls, lie, glow } = window.__ship;
    const s = window.__DEBUG__.engine.getCurrentScene();
    const shot = s.shots.cruise;
    s.end = () => {};
    s.update = () => {};
    const V = s.camera.position.constructor;
    const hull = s.scene.getObjectByName('title-ship-hull');
    const plumes = s.scene.getObjectByName('title-ship-plumes');
    const pos = hull.geometry.attributes.position;
    const points = [];
    const section = [];
    for (let i = 0; i < pos.count; i++) {
      if (i % 24 === 0) points.push([pos.getX(i), pos.getY(i), pos.getZ(i)]);
      section.push([pos.getY(i), pos.getZ(i)]);
    }
    const u = s.ship.shade;
    const group = s.ship.group;
    const v = new V();
    const bars = 1 - (2 * document.querySelector('.letterbox-bar.bottom').offsetHeight) / innerHeight;
    s.camera.aspect = 16 / 9;
    const heads = s.streaks.geometry.attributes.position;
    const looks = {
      3: () => ({ light: light(u), glow: glow(s), lie: lie(s.scene), along: new V(1, 0, 0).transformDirection(s.streaks.matrixWorld).dot(lie(s.scene).way), ship: seen(s, hidden(group)), lamps: seen(s, put(u, { uLampColor: 0 })), plumes: sides(s, hidden(plumes)), falls: falls(s) }),
      9: () => ({ window: seen(s, hidden(s.lounge.group)) }),
      15: () => ({ ship: seen(s, hidden(group)), window: seen(s, hidden(s.lounge.group)) }),
      20.9: () => ({ ship: seen(s, hidden(group)), window: seen(s, hidden(s.lounge.group)), way: s.shade.uFillDir.value.toArray() }),
    };
    const out = { looks: {}, steps: [], nearest: Infinity, bars };
    const box = { min: new V(Infinity, Infinity, Infinity), max: new V(-Infinity, -Infinity, -Infinity) };
    for (const p of points) { box.min.min(v.set(...p)); box.max.max(v); }
    out.rock = Infinity;
    for (let t = 0.05; t < 20.95; t += 0.05) {
      const at = +t.toFixed(2);
      const before = heads.getX(0);
      s.elapsed += 0.05;
      shot.frame(at, 0.05);
      if (at === 3) out.streamed = heads.getX(0) - before;
      s.scene.updateMatrixWorld(true);
      s.camera.updateMatrixWorld(true);
      s.camera.matrixWorldInverse.copy(s.camera.matrixWorld).invert();
      const step = { t: at, off: s.camera.position.distanceTo(group.position), power: u.uPower.value, lamp: Math.max(...u.uLampColor.value.toArray()), port: s.beacons.port.mesh.visible, starboard: s.beacons.starboard.mesh.visible };
      if (Math.round(t * 20) % 10 === 0) {
        let edge = 0;
        for (const p of points) {
          v.set(...p).applyMatrix4(hull.matrixWorld);
          out.nearest = Math.min(out.nearest, v.distanceTo(s.camera.position));
          v.applyMatrix4(s.camera.matrixWorldInverse);
          const ahead = v.z < 0;
          v.applyMatrix4(s.camera.projectionMatrix);
          edge = Math.max(edge, ahead ? Math.max(Math.abs(v.x), Math.abs(v.y) / bars) : Infinity);
        }
        step.edge = edge;
      }
      // How near a rock comes to it, from side to side: what is left between the one and a box round the other.
      for (const { place, used } of s.infall?.group.visible ? s.infall.batches : []) {
        for (let i = 0; i < used; i++) {
          v.set(place.getX(i), place.getY(i), place.getZ(i));
          hull.worldToLocal(v);
          const gap = Math.hypot(...['x', 'y', 'z'].map((k) => Math.max(box.min[k] - v[k], 0, v[k] - box.max[k]))) * group.scale.x - place.getW(i) * 1.4;
          if (gap < out.rock) { out.rock = gap; out.rockAt = at; }
        }
      }
      if (looks[at]) out.looks[at] = looks[at]();
      out.steps.push(step);
    }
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
  check('it is 8.7 long, and in the picture', Math.abs(look[3].lie.length - 8.7) < 0.1 && look[3].ship > 5000, `${look[3].lie.length.toFixed(2)} long; ${look[3].ship} pixels of 129,600 at 3 s`);
  check('it flies the right way up, with the stars streaming aft along it', look[3].lie.up && r.streamed < 0 && look[3].along > 0.9999, `a star goes ${r.streamed.toFixed(1)} along it in a twentieth of a second`);
  const framed = between(0, 6).filter((s) => s.edge !== undefined);
  check('the whole ship is in the picture, clear of the black bars, as it begins', r.bars > 0.5 && r.bars < 0.9 && framed.every((s) => s.edge < 1.02), `at most ${Math.max(...framed.map((s) => s.edge)).toFixed(2)} of the way to the edge, up to 6 s`);
  check('and its bow is still there at the last, with the hole before it', look[15].ship > 6000 && look[20.9].ship > 6000, `${look[15].ship} pixels when the camera has turned, ${look[20.9].ship} at the cut`);
  check('there is a lit window in it, from the glide to the cut', look[9].window > 60 && look[15].window > 60 && look[20.9].window > 60, `${look[9].window}, ${look[15].window} and ${look[20.9].window} pixels`);
  check('the camera never comes near its hull', r.nearest > 3, `${r.nearest.toFixed(1)} units at the nearest`);
  check('no star streams through its hull', r.throughHull === 0, `${r.throughHull} of ${r.streaks.toLocaleString('en')} sent`);
  check('no rock touches it', r.rock > 0, `${r.rock.toFixed(2)} units off at the nearest, ${r.rockAt} s in`);
  const cruise = between(0.1, 20.9);
  check('under way its two beacons blink turn about', cruise.some((s) => s.port) && cruise.some((s) => s.starboard) && !cruise.some((s) => s.port && s.starboard));
  check('under way its lamps are lit and its engines burn', look[3].glow > 1000 && look[3].lamps > 150 && look[3].plumes.aft > 600 && look[3].plumes.ahead === 0 && cruise.every((s) => s.lamp > 0.9 && s.power > 0.9), `${look[3].lamps} pixels of lamps; ${look[3].plumes.aft} of plumes aft of its middle, ${look[3].plumes.ahead} ahead`);
  check('its beacons stand on top of its two blade towers, port on the left of its nose', r.beacons.every((b) => b.gap > 0 && b.gap < 0.1 && b.aside < 0.3) && r.beacons[0].z < 0 && r.beacons[1].z > 0, r.beacons.map((b) => `${b.gap.toFixed(3)} above, ${b.aside.toFixed(2)} aside`).join('; '));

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
  await inScene(page, 'OutsideScene');
  await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().end(true));
  await until(page, () => window.__DEBUG__.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning());
  let way = await route(page);
  check('a new game goes from the opening straight aboard', way === 'OutsideScene → ShipInteriorScene', way);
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

/** Aboard, with the outside made ready; the test then runs its shots itself, so nothing depends on how fast this machine draws. */
async function outside(beat) {
  const page = await open(`?beat=${beat}&tier=low&coach=off`);
  await aboard(page);
  await page.evaluate(async () => {
    const { flow } = window.__DEBUG__;
    const { prep } = await flow.prepareOutside();
    if (prep) {
      prep.pacer.pace = { sliceMs: 40, uploadBytes: 24 << 20, programsInFlight: 3 };
      await prep.done;
    }
  });
  await page.evaluate(() => void window.__DEBUG__.flow.director.away('graveyard', () => {}));
  await until(page, () => window.__DEBUG__.engine.getCurrentScene()?.kind === 'OutsideScene' && !window.__DEBUG__.flow.isTransitioning());
  await page.evaluate(() => {
    const s = window.__DEBUG__.engine.getCurrentScene();
    s.end = () => {};
    s.update = () => {};
    /** Puts a shot up, as it is `at` seconds in. */
    window.__shoot = (shot, at) => {
      s.cue(shot);
      for (let t = 1 / 30; t <= at; t += 1 / 30) {
        s.elapsed += 1 / 30;
        s.shot.frame(t, 1 / 30);
      }
      s.camera.aspect = 16 / 9;
      s.camera.updateProjectionMatrix();
      s.scene.updateMatrixWorld(true);
      s.camera.updateMatrixWorld(true);
      s.camera.matrixWorldInverse.copy(s.camera.matrixWorld).invert();
      return s;
    };
  });
  return page;
}

await section('3', 'the rest of what is seen from outside', async () => {
  let page = await open('?tier=low');
  await inScene(page, 'TitleScene');
  const title = await model(page);
  const titlePortrait = await portrait(page);
  await page.context().close();
  page = await outside('pods');
  const there = await model(page);
  check('it is the same ship, vertex for vertex, and only that one', same(title, there), against(title, there));
  if (!same(title, there)) throw new Error('what follows is about the ship above');
  const picture = alike(titlePortrait, await portrait(page));
  check('and it is the same to look at: alone, in one light, the same picture', picture.ok, picture.detail);
  const shots = await page.evaluate(() => {
    const { seen, hidden, glow, lie } = window.__ship;
    const out = {};
    for (const [shot, at] of [['adrift', 5.5], ['graveyard', 4], ['graveyard', 16], ['dock', 6], ['jump', 1.5], ['jump', 7], ['relay', 4]]) {
      const s = window.__shoot(shot, at);
      out[`${shot} ${at}`] = { ship: seen(s, hidden(s.ship.group)), glow: glow(s), length: lie(s.scene).length };
    }
    return out;
  });
  const told = (name) => `${shots[name].ship} pixels of ship, ${shots[name].glow} it lights itself`;
  check('at the size it has on the title', Object.entries(shots).every(([name, x]) => name === 'jump 1.5' || Math.abs(x.length - 8.7) < 0.1), Object.entries(shots).map(([name, x]) => `${name} ${x.length.toFixed(2)}`).join(', '));
  check('adrift, it is in the picture, and as good as dark', shots['adrift 5.5'].ship > 1500 && shots['adrift 5.5'].glow < shots['graveyard 4'].glow / 20, told('adrift 5.5'));
  for (const name of ['graveyard 4', 'graveyard 16', 'dock 6', 'jump 1.5', 'jump 7', 'relay 4']) check(`${name.replace(' ', ', at ')} s: in the picture, with lights on`, shots[name].ship > 700 && shots[name].glow > 60, told(name));
  const dead = await page.evaluate(() => {
    const s = window.__shoot('graveyard', 16);
    const { seen, hidden } = window.__ship;
    const V = s.camera.position.constructor;
    const M = s.camera.matrixWorld.constructor;
    const glow = s.glow.mesh.position.clone().normalize();
    const out = { all: 0, inView: 0, away: 0, pixels: seen(s, hidden(s.fleet.group)), glow: seen(s, hidden(s.glow.mesh)), lit: s.fleet.shade.uLamps.value, touching: 0 };
    const v = new V();
    for (const mesh of s.fleet.group.children) {
      const m = new M();
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        out.all++;
        const way = new V(1, 0, 0).transformDirection(m);
        if (way.dot(glow) < 0.96) out.away++;
        v.setFromMatrixPosition(m);
        if (v.length() < 7) out.touching++;
        v.project(s.camera);
        if (v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 0.78) out.inView++;
      }
    }
    const t = s.meridian.mesh.position.clone().project(s.camera);
    out.meridian = seen(s, hidden(s.meridian.mesh));
    out.meridianAt = [t.x, t.y].map((n) => +n.toFixed(2));
    return out;
  });
  check('the graveyard: dozens of ships are in view', dead.inView >= 36, `${dead.inView} of ${dead.all}; ${dead.pixels} pixels`);
  check('every one of them faces the glow, and not one has a light on', dead.away === 0 && dead.lit === 0 && dead.glow > 3000, `${dead.away} turned away; the glow is ${dead.glow} pixels`);
  check('none is where the Wren is, and the Meridian is among them', dead.touching === 0 && dead.meridian > 8, `the Meridian ${dead.meridian} pixels, at ${dead.meridianAt}`);
  const places = await page.evaluate(() => {
    const { seen, hidden } = window.__ship;
    const dock = window.__shoot('dock', 7);
    const anchorage = seen(dock, hidden(dock.anchorage.mesh));
    const lamps = seen(dock, () => { const u = dock.anchorage.shade.uLamps; const was = u.value; u.value = 0; return () => (u.value = was); });
    const last = window.__shoot('relay', 4);
    return { anchorage, lamps, relay: seen(last, hidden(last.relay.mesh)), world: seen(last, hidden(last.world.group)) };
  });
  check('the Anchorage is in the picture as she comes in, with its windows lit', places.anchorage > 3500 && places.lamps > 50, `${places.anchorage} pixels, ${places.lamps} of them lit`);
  check('and at the end, the relay, over the world she left', places.relay > 250 && places.world > 30000, `${places.relay} and ${places.world} pixels`);
  await page.context().close();
});

await section('4', 'the spacewalk', async () => {
  const page = await outside('suit');
  const eva = await page.evaluate(() => {
    const { seen, hidden } = window.__ship;
    const out = { meridian: [], wren: [] };
    for (const [shot, list] of [['crossing', out.meridian], ['return', out.wren]]) {
      const s = window.__shoot(shot, 0.1);
      const { crossing } = s;
      crossing.going = true;
      for (const part of [0.02, 0.25, 0.5, 0.75, 0.95]) {
        crossing.sim.along = 400 * part;
        for (const piece of crossing.sim.pieces) piece.alive = false;
        crossing.sim.due = 99;
        s.shot.frame(1, 1 / 30);
        s.scene.updateMatrixWorld(true);
        s.camera.updateMatrixWorld(true);
        s.camera.matrixWorldInverse.copy(s.camera.matrixWorld).invert();
        const thing = shot === 'crossing' ? s.meridian.mesh : s.ship.group;
        const at = (shot === 'crossing' ? crossing.hatch.mesh.position.clone() : s.ship.group.position.clone()).project(s.camera);
        list.push({ part, pixels: seen(s, hidden(thing)), x: +at.x.toFixed(2), tick: seen(s, hidden(crossing.tick.object)) });
      }
    }
    return out;
  });
  const grows = (list) => list.every((l, i) => i === 0 || l.pixels > list[i - 1].pixels * 1.15);
  check('out: the Meridian is dead ahead, and bigger at every look', grows(eva.meridian) && eva.meridian.every((l) => Math.abs(l.x) < 0.2), eva.meridian.map((l) => l.pixels).join(' < '));
  check('back: so is the Wren', grows(eva.wren), eva.wren.map((l) => l.pixels).join(' < '));
  check('TICK is on the line ahead, all the way', [...eva.meridian, ...eva.wren].every((l) => l.tick > 60), [...eva.meridian, ...eva.wren].map((l) => l.tick).join(', '));
  await page.context().close();
});

const own = errors.filter((e) => !/GL Driver Message|KHR_parallel_shader_compile/.test(e));
check('no error on any page', own.length === 0, [...new Set(own)].slice(0, 3).join(' | '));
await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
