// The opening, on a clock of the test's own (tools/lib/clock.mjs): the line it is cut to on black; the glide along the ship's side,
// held to the first build that had it (6ece653) for where the eye is and what colour the picture is; the look to the right, one slow
// move with no cut in it; the black hole there, on its way to her, and everything in its way going into it; how dark and how blue
// all of that stays; and the cut to the Commons with the player on their feet. Then the same with reduced motion, where it is four
// still pictures. What can be told from the shot's numbers alone (ship/outside/approach.ts) is told in Node, without a page.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-opening.mjs [--only=numbers,shot,pictures,reduced]
import { chromium } from 'playwright';
import { takeClock } from './lib/clock.mjs';
import { checks } from './lib/ts-hooks.mjs';

const { OPENING: O } = await import('../src/content/tuning.ts');
const { CUT, TURNED, approach, glide, still, turned } = await import('../src/ship/outside/approach.ts');
const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const runs = (part) => !only || only.includes(part);
const DEG = Math.PI / 180;
const { check, done } = checks();

/** The shot as it was first made, in 6ece653, second by second: the eye's place, and the picture's mean colour between the bars (Performance, 960 x 540). */
const FIRST = [
  { t: 1, eye: [-9.482, 2.038, 9.143], mean: [0.105, 0.118, 0.155] },
  { t: 3, eye: [-8.823, 1.85, 8.855], mean: [0.11, 0.125, 0.164] },
  { t: 5, eye: [-7.852, 1.572, 8.43], mean: [0.11, 0.128, 0.169] },
  { t: 7, eye: [-6.823, 1.342, 7.997], mean: [0.112, 0.134, 0.18] },
];

if (runs('numbers')) {
  const DT = 1 / 60;
  const steps = Array.from({ length: Math.round(O.LONGEST / DT) + 1 }, (_, i) => ({ t: i * DT, glide: glide(i * DT), turned: turned(i * DT), ...approach(i * DT) }));
  /** The hardest jolt in something's speed, a second a second. */
  const jolt = (of, from = 0) => {
    let most = 0;
    for (let i = 2; i < steps.length; i++) if (steps[i - 2].t >= from) most = Math.max(most, Math.abs(of(steps[i]) - 2 * of(steps[i - 1]) + of(steps[i - 2])) / DT / DT);
    return most;
  };
  check('the glide is the old one until the turn begins, and runs down to rest with it', steps.every((s) => s.t > O.GLIDE || s.glide === s.t) && steps.every((s, i) => !i || s.glide >= steps[i - 1].glide - 1e-9) && Math.abs(glide(TURNED) - glide(CUT)) < 1e-9 && jolt((s) => s.glide) < 0.3, `it stops ${glide(CUT).toFixed(2)} s along its way`);
  check('the turn goes from rest to rest, and never back', steps.every((s, i) => !i || s.turned >= steps[i - 1].turned) && turned(O.GLIDE) === 0 && turned(TURNED) === 1 && jolt((s) => s.turned) < 0.2);
  const shadow = (s) => Math.asin(Math.min(1, 2.598 * s.size)) / DEG;
  const [first, cut, last] = [steps.find((s) => s.on), approach(CUT), approach(O.LONGEST)];
  check('the hole comes nearer in every frame, up to the cut', steps.every((s, i) => !i || s.t < O.HOLE.FROM + DT || s.size > steps[i - 1].size), `its dark is ${(2 * shadow(first)).toFixed(1)} degrees across at first and ${(2 * shadow(cut)).toFixed(1)} at the cut: ${(cut.size / first.size).toFixed(0)} times as big`);
  check('held past the cut it comes to a stand by degrees, and does not swallow the picture', jolt((s) => Math.log(s.size), O.HOLE.FROM + 0.1) < 0.12 && shadow(last) < 17, `${(2 * shadow(last)).toFixed(1)} degrees after ${O.LONGEST} s`);
  check('what the ship flies through goes by her from bow to stern, and then the other way', approach(O.GLIDE).wind === O.HOLE.WIND[0] && cut.wind === O.HOLE.WIND[1] && O.HOLE.WIND[0] > 0 && O.HOLE.WIND[1] < 0 && jolt((s) => s.wind) < 8, `it turns round ${steps.find((s) => s.wind < 0).t.toFixed(1)} s in`);
  check('things fall faster and faster, and never stop', steps.every((s, i) => i < 2 || s.t < O.HOLE.FROM + DT * 3 || s.falling - steps[i - 1].falling >= steps[i - 1].falling - steps[i - 2].falling - 1e-9));
  const moments = O.STILLS.map(([, at]) => at);
  check('reduced motion: four moments of it in order, the first along her side and the others after the turn', moments.every((m, i) => !i || m > moments[i - 1]) && moments[0] < O.GLIDE && turned(moments[1]) > 0.98 && moments.at(-1) <= CUT);
  check('reduced motion: with a moment’s dark over each change, and none otherwise', O.STILLS.slice(1).every(([from]) => still(from).dark > 0.99) && still(4).dark === 0 && still(CUT).dark === 0);
}

const browser = runs('shot') || runs('pictures') || runs('reduced') ? await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required'],
}) : null;

async function open({ reduced = false } = {}) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(takeClock, { until: null, only: null });
  // The line on black, from the first moment it is there to the last: how solid it is, and when it goes.
  await page.addInitScript(() => {
    const seen = (window.__line = []);
    const look = () => {
      const card = document.querySelector('.story-card.cut-to');
      if (card) seen.push({ at: performance.now(), text: card.textContent, line: Number(getComputedStyle(card.firstChild).opacity), black: Number(getComputedStyle(card).opacity) });
      setTimeout(look, 30);
    };
    look();
  });
  await page.goto(`${BASE}?newGame=1&tier=low&seed=7&coach=off`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'OutsideScene', null, { timeout: 120000 });
  // A key that does nothing: sound is only allowed once the player has done something.
  await page.keyboard.press('KeyZ');
  await page.waitForFunction(() => window.__DEBUG__.engine.getCurrentScene().rolling, null, { timeout: 120000, polling: 20 });
  return { page, errors };
}

/** The shot from here to `until`, in even frames of its own time, undrawn but at the moments in `pictures`; what there is to know of every sixth of them, and of those. */
const watch = (page, until, pictures = []) =>
  page.evaluate(async ({ until, pictures }) => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    window.__clock.hold();
    scene.until = () => false;
    const out = [];
    const V = scene.camera.position.constructor;
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 90;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    const DT = 1 / 60;
    const { infall, lounge } = scene;
    const hull = scene.ship.group.getObjectByName('title-ship-hull');
    hull.geometry.computeBoundingBox();
    const box = hull.geometry.boundingBox;
    const on = (p) => { const v = p.clone().applyMatrix4(scene.camera.matrixWorldInverse); const z = v.z; v.applyMatrix4(scene.camera.projectionMatrix); return [v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, z]; };
    while (scene.clock < until) {
      const next = pictures[0];
      const drawn = next !== undefined && scene.clock + 6 * DT >= next;
      const n = drawn ? Math.max(1, Math.round((next - scene.clock) / DT)) : 6;
      if (drawn && n > 1) await window.__clock.step(n - 1, 1000 * DT, false);
      if (drawn) pictures.shift();
      const picture = await window.__clock.step(drawn ? 1 : n, 1000 * DT, drawn, drawn);
      const { camera, ship, lens } = scene;
      const u = lens.uniforms;
      const shade = ship.shade;
      const middle = lounge.group.getWorldPosition(new V());
      const hole = infall.shared.uAt.value;
      const rs = infall.shared.uRs.value;
      const row = {
        t: scene.clock, showing: scene.showing, eye: camera.position.toArray(), way: camera.getWorldDirection(new V()).toArray(), fov: camera.fov,
        at: ship.group.position.toArray(), turned: ship.group.quaternion.toArray(), shaken: scene.rig.trauma,
        lamps: shade.uLampColor.value.toArray(), power: shade.uPower.value, beacons: [scene.beacons.port.mesh.visible, scene.beacons.starboard.mesh.visible],
        bent: scene.bent.shown, dark: scene.screen.fx.uniforms.uFade.value, hole: [u.uBhUv.value.x, u.uBhUv.value.y, u.uBH.value.z], rs: u.uRs.value,
        // How far across the dark is, in heights of the picture.
        size: u.uRs.value ? (2 * 2.598 * u.uRs.value) / u.uBH.value.length() / u.uTan.value.y / 2 : 0,
        off: hole.distanceTo(ship.group.position), window: on(middle), crew: lounge.group.visible,
        foot: document.querySelector('.story-card.at-foot')?.textContent ?? '', skip: !!document.querySelector('.hold-skip'),
        pad: scene.pad !== null, roar: scene.roar !== null, stars: scene.sky.group.children[1].geometry.attributes.position.count,
        falls: infall.group.visible,
        // Each asteroid: how many of its pieces are not taken in yet, how far apart they are, how far from the hole the nearest and the farthest are (in its radii), and how near the ship and the eye any of it comes.
        rocks: infall.asteroids.map(({ at, of, mesh }) => {
          const left = at.filter((p) => p.z < 1e5);
          const far = left.map((p) => p.distanceTo(hole) / rs);
          const near = left.map((p) => { const v = hull.worldToLocal(p.clone()); return Math.hypot(...['x', 'y', 'z'].map((k) => Math.max(box.min[k] - v[k], 0, v[k] - box.max[k]))) * ship.group.scale.x; });
          let apart = 0;
          for (const p of left) apart = Math.max(apart, p.distanceTo(left[0]));
          return { shown: infall.group.visible && mesh.visible, open: mesh.material.uniforms.uOpen.value, left: left.length, apart: apart / of.size, near: Math.min(...far), far: Math.max(...far), ship: Math.min(...near) - of.size * 0.5, eye: Math.min(...left.map((p) => p.distanceTo(camera.position))) / of.size };
        }),
      };
      if (drawn) {
        g.drawImage(await createImageBitmap(await (await fetch(picture)).blob()), 0, 0, canvas.width, canvas.height);
        const px = g.getImageData(0, 0, canvas.width, canvas.height).data;
        const all = { n: 0, light: 0, mean: [0, 0, 0], blue: 0, rose: 0, green: 0, warm: 0, white: 0, black: 0 };
        for (let y = 12; y < 78; y++) {
          for (let x = 0; x < canvas.width; x++) {
            const c = [0, 1, 2].map((k) => px[(y * canvas.width + x) * 4 + k] / 255);
            const [r, gr, b] = c;
            const lum = 0.2126 * r + 0.7152 * gr + 0.0722 * b;
            all.n++;
            all.light += lum;
            c.forEach((v, k) => (all.mean[k] += v));
            if (lum > 0.94) all.white++;
            if (lum < 0.1) all.black++;
            const most = Math.max(r, gr, b);
            if (most < 0.12 || (most - Math.min(r, gr, b)) / most < 0.25) continue;
            if (b === most && gr >= r * 0.85) all.blue++;
            else if (gr < r && gr < b) all.rose++;
            else if (gr === most) all.green++;
            else if (r === most && gr > b) all.warm++;
          }
        }
        row.picture = Object.fromEntries(Object.entries(all).map(([k, v]) => [k, k === 'n' ? v : k === 'mean' ? v.map((x) => x / all.n) : v / all.n]));
      }
      out.push(row);
    }
    return out;
  }, { until, pictures });

const yaw = (f) => Math.atan2(f.way[2], f.way[0]) / DEG;
const apart = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const keeps = (frames, key) => frames.every((f) => f[key].every((v, i) => Math.abs(v - frames[0][key][i]) < 1e-6));
const inSight = (f) => f.hole[2] < 0 && f.hole[0] > 0 && f.hole[0] < 1 && f.hole[1] > 0.12 && f.hole[1] < 0.88;
const percent = (k) => `${(k * 100).toFixed(k < 0.1 ? 1 : 0)}%`;
const CAPTION = 'ARK SURVEY SHIP WREN · SEARCHING FOR THE LOST FREIGHTER MERIDIAN';

if (runs('shot')) {
  const { page, errors } = await open();
  const line = await page.evaluate(() => window.__line);
  check('first, on black: "DAY 23 · 01:40 · FIFTY MINUTES EARLIER"', line[0]?.text === 'DAY 23 · 01:40 · FIFTY MINUTES EARLIER', line[0]?.text);
  check('cut to, not faded in', line[0]?.line === 1 && line[0]?.black === 1);
  const held = line.filter((l) => l.line > 0.99);
  check('it is up long enough to read', (held.at(-1).at - held[0].at) / 1000 >= O.WHEN - 0.1, `${((held.at(-1).at - held[0].at) / 1000).toFixed(1)} s`);

  const shot = await watch(page, CUT - 0.1);
  check('then the ship, under way', shot.every((f) => f.showing === 'cruise'));
  const before = shot.filter((f) => f.t < O.GLIDE);
  check('every lamp lit, the engines burning, her beacons blinking, and people behind a lit window in her side', shot.every((f) => f.lamps[2] > 0.9 && f.power > 0.9 && f.crew) && before.some((f) => f.beacons[0]) && before.some((f) => f.beacons[1]));
  const written = shot.filter((f) => f.foot);
  check(`the caption, as she goes by: "${CAPTION}"`, written[0].t > 2 && written[0].t < 3 && written.some((f) => f.foot === CAPTION) && written.every((f) => CAPTION.startsWith(f.foot)), `begun ${written[0].t.toFixed(1)} s in`);

  const turns = shot.slice(1).map((f, i) => ({ t: f.t, rate: (yaw(f) - yaw(shot[i])) / (f.t - shot[i].t) }));
  const fastest = Math.max(...turns.map((r) => r.rate));
  const there = shot.find((f) => f.t >= TURNED);
  check('then, in place of going in at the window, the eye turns to the right', yaw(there) - yaw(before.at(-1)) > 22 && turns.filter((r) => r.t > O.GLIDE + 1 && r.t < TURNED - 1).every((r) => r.rate > 0), `from ${yaw(before.at(-1)).toFixed(0)} to ${yaw(there).toFixed(0)} degrees off her heading`);
  check('slowly, in one move from rest to rest, with no cut in it', O.LOOK >= 6 && fastest < 10 && turns.slice(1).every((r, i) => r.t > TURNED || Math.abs(r.rate - turns[i].rate) < 1) && turns.every((r) => Math.abs(r.rate) < fastest + 0.01) && shot.slice(1).every((f, i) => apart(f.eye, shot[i].eye) < 0.12), `${fastest.toFixed(1)} degrees a second at the fastest`);
  const window = shot.filter((f) => f.t > O.GLIDE).map((f) => f.window[0]);
  check('her bow, with the lit window in it, stays in the picture beside what is coming', window.every((x) => x > 0.08 && x < 0.7), `the window is ${percent(Math.max(...window))} of the way across as the turn begins, and ${percent(window.at(-1))} at the cut`);

  const first = shot.find((f) => f.falls && inSight(f));
  check('the hole is not in the picture until the eye has begun to turn', before.every((f) => !f.falls || !inSight(f)) && first.t > O.GLIDE + 2 && first.t < TURNED, `first seen ${first.t.toFixed(1)} s in`);
  const coming = shot.filter((f) => f.t >= first.t);
  check('the sky is drawn as it always was until the hole is there to bend it', shot.every((f) => f.t < 0.4 || f.bent === f.t >= O.HOLE.FROM));
  check('and from then on it only grows', coming.slice(1).every((f, i) => f.size > coming[i].size) && coming.at(-1).size > 3.5 * first.size, `its dark is ${percent(first.size)} of the picture's height across when it is first seen, and ${percent(coming.at(-1).size)} at the cut`);
  check('it comes closer to the ship, and does not reach her', shot.filter((f) => f.falls).slice(1).every((f, i, all) => !i || f.off < all[i - 1].off) && coming.at(-1).off > 9 * coming.at(-1).rs, `from ${first.off.toFixed(0)} units off to ${coming.at(-1).off.toFixed(0)}, ${(coming.at(-1).off / 8.7).toFixed(0)} of her lengths`);
  check('she keeps her place and her heading, and her lamps are as they were', keeps(shot, 'at') && keeps(shot, 'turned') && keeps(shot.filter((f) => f.t > 2), 'lamps'));

  O.HOLE.ASTEROIDS.slice(0, 2).forEach((a, i) => {
    const seen = shot.filter((f) => f.rocks[i].shown).map((f) => ({ t: f.t, ...f.rocks[i] }));
    const whole = seen.filter((r) => r.t < a.breaks);
    const broken = seen.filter((r) => r.t > a.breaks + 0.5);
    const all = whole[0].left;
    check(`asteroid ${i + 1}: it comes by whole`, whole.every((r) => r.left === all && r.open === 0 && r.apart < 2.6) && all >= a.pieces * 0.7, `${all} pieces, put together`);
    check(`asteroid ${i + 1}: it falls toward the hole, nearer in every frame`, seen.filter((r) => r.left).slice(1).every((r, k, list) => !k || r.far < list[k - 1].far), 'by the last of its pieces');
    check(`asteroid ${i + 1}: it comes apart on the way`, Math.max(...broken.filter((r) => r.left > 3).map((r) => r.apart)) > 2.5 * whole[0].apart, `its pieces are strewn over ${(Math.max(...broken.map((r) => r.apart)) / whole[0].apart).toFixed(1)} times its size`);
    check(`asteroid ${i + 1}: and all of it is taken in`, seen.at(-1).left <= all * 0.1 && seen.slice(1).every((r, k) => r.left <= seen[k].left), `${seen.at(-1).left} of ${all} pieces left at the cut`);
  });
  const near = shot.flatMap((f) => f.rocks.filter((r) => r.shown && r.left));
  check('none of them touches the ship, or goes through the eye', near.every((r) => r.ship > 0.3 && r.eye > 1.2), `${Math.min(...near.map((r) => r.ship)).toFixed(1)} units from her at the nearest, and ${Math.min(...near.map((r) => r.eye)).toFixed(1)} times their own size from the eye`);
  check('the eye is steady until the hole is near, and then hardly shakes', shot.filter((f) => f.t < TURNED).every((f) => f.shaken < 0.1) && shot.every((f) => f.shaken < 0.5));
  check('it can be skipped, by holding Space', shot.every((f) => f.skip));
  check('something calm plays under it, as there is no track for it yet; and the hole is heard once it is there', shot.slice(3).every((f) => f.pad) && !before.some((f) => f.roar) && shot.filter((f) => f.t > O.HOLE.FROM + 0.3).every((f) => f.roar), 'audio/openingPad.ts and audio/holeSound.ts');

  // On the real clock again: what is left of it, and the cut.
  await page.evaluate(() => {
    window.__DEBUG__.engine.getCurrentScene().until = null;
    window.__wiped = false;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...a) {
      if (this.classList.contains('scan-cover') || this.classList.contains('scan-line')) window.__wiped = true;
      return animate.apply(this, a);
    };
    window.__outside = window.__DEBUG__.engine.getCurrentScene();
    window.__clock.release();
  });
  const aboard = await page.waitForFunction(() => window.__DEBUG__.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning(), null, { timeout: 200000 }).then(() => true, () => false);
  const now = await page.evaluate(() => {
    const d = window.__DEBUG__;
    const { camera } = d.engine.getCurrentScene();
    return { beat: d.flow.director?.beat, wiped: window.__wiped, bars: !!document.querySelector('.letterbox-bar.visible'), covered: document.querySelector('.scan-wipe').classList.contains('covered'), caption: !!document.querySelector('.story-card.at-foot'), eye: camera.position.y, place: d.engine.getCurrentScene().sight?.here, kept: [window.__outside.lounge, window.__outside.infall].filter(Boolean).length };
  });
  check('a cut, not a wipe, to the Commons', aboard && now.beat === 'coffee' && now.place === 'commons' && !now.wiped && !now.covered && !now.bars && !now.caption, JSON.stringify(now));
  check('on their feet', now.eye > 1.5 && now.eye < 1.9, `the eye is ${now.eye.toFixed(2)} m up`);
  check('the room behind the window, and the rocks and the dust, are let go of', now.kept === 0);
  check('no console error', errors.length === 0, errors.slice(0, 3).join(' | '));
  await page.close();
}

if (runs('pictures')) {
  const { page, errors } = await open();
  const shot = (await watch(page, CUT - 0.05, [1, 3, 5, 7, 10, 13, 15, 17, 19, CUT - 0.1])).filter((f) => f.picture);
  const old = FIRST.map((was) => ({ was, is: shot.find((f) => Math.abs(f.t - was.t) < 0.02) }));
  const far = Math.max(...old.map(({ was, is }) => apart(was.eye, is.eye)));
  const off = Math.max(...old.map(({ was, is }) => Math.max(...was.mean.map((v, i) => Math.abs(v - is.picture.mean[i])))));
  check('up to the turn it is the opening as it was first made: the eye is where it was', far < 0.02, `within ${far.toFixed(3)} units, second by second`);
  check('and the picture has the light and the colour it had', off < 0.006, `its mean colour is within ${(off * 255).toFixed(1)} of 255`);
  const told = (f) => `${f.t.toFixed(0)} s: light ${f.picture.light.toFixed(2)}, blue ${percent(f.picture.blue)}, rose ${percent(f.picture.rose)}, green ${percent(f.picture.green)}, white ${percent(f.picture.white)}`;
  check('and what comes after keeps to that shade: a blue night, with no rose and no green in it', shot.every((f) => f.picture.blue > 0.2 && f.picture.rose < 0.012 && f.picture.green < 0.012), shot.slice(4).map(told).join(' | '));
  check('the light in it is the white of her own star, or a little gold', shot.every((f) => f.picture.warm < 0.12), `gold in at most ${percent(Math.max(...shot.map((f) => f.picture.warm)))} of the picture`);
  check('it stays dark, for all the light in it, and none of it is burnt out', shot.every((f) => f.picture.light < 0.34 && f.picture.white < 0.04 && f.picture.black > 0.25), `at most ${Math.max(...shot.map((f) => f.picture.light)).toFixed(2)} of full light; ${percent(Math.min(...shot.map((f) => f.picture.black)))} of it black at the least`);
  check('under the stars there always were', shot.every((f) => f.stars === 3000), `${shot[0].stars.toLocaleString('en')} of them`);
  check('no console error', errors.length === 0, errors.slice(0, 3).join(' | '));
  await page.close();
}

if (runs('reduced')) {
  const { page, errors } = await open({ reduced: true });
  const shot = await watch(page, CUT - 0.15);
  const ways = shot.map((f) => yaw(f).toFixed(2));
  check('reduced motion: the eye neither glides nor turns: it is along her side, and then before the hole', new Set(ways).size === O.STILLS.length && shot.slice(1).filter((f, i) => apart(f.eye, shot[i].eye) > 0.05).length === 1, `it looks ${[...new Set(ways)].join(', then ')} degrees off her heading`);
  const changes = shot.slice(1).filter((f, i) => ways[i + 1] !== ways[i]);
  check('reduced motion: a moment of dark over each change', changes.length === O.STILLS.length - 1 && changes.every((f) => f.dark > 0.75) && shot[5].dark === 0 && shot.at(-1).dark === 0, changes.map((f) => `${percent(f.dark)} dark at ${f.t.toFixed(1)} s`).join(', '));
  const sizes = new Set(shot.filter((f) => f.falls).map((f) => f.size.toFixed(5)));
  check('reduced motion: in each picture the hole stands still, nearer than in the one before', sizes.size === O.STILLS.length - 1 && [...sizes].every((s, i, all) => !i || Number(s) > Number(all[i - 1])));
  check('reduced motion: nothing shakes', shot.every((f, i) => !i || ways[i] !== ways[i - 1] || apart(f.way, shot[i - 1].way) < 1e-6));
  check('reduced motion: no console error', errors.length === 0, errors.slice(0, 3).join(' | '));
  await page.close();
}
await browser?.close();
done();
