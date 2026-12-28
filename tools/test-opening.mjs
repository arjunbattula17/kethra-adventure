// The opening, on a clock of the test's own (tools/lib/clock.mjs): the line it is cut to on black; the ship from behind, every
// lamp and window lit, in a sky of many colours, for about four seconds; the look to the right, one slow move with no cut in it;
// what is there, small and far off and breathing, which neither pulls at her nor bends her; the caption over that; and the cut
// to the Commons with the player on their feet. Then the same with reduced motion, where nothing turns.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-opening.mjs [--only=shot,reduced]
import { chromium } from 'playwright';
import { takeClock } from './lib/clock.mjs';
import { checks } from './lib/ts-hooks.mjs';

const { OPENING: O } = await import('../src/content/tuning.ts');
const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const runs = (part) => !only || only.includes(part);
const TURNED = O.BEHIND + O.LOOK;
const CUT = TURNED + O.THERE;
const DEG = Math.PI / 180;
const { check, done } = checks();
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required'],
});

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
  await page.waitForFunction(() => window.__DEBUG__?.flow.state === 'opening', null, { timeout: 120000 });
  // A key that does nothing: sound is only allowed once the player has done something.
  await page.keyboard.press('KeyZ');
  return { page, errors };
}

/** The shot from here to `until`, in even frames of its own time, undrawn but for the moments in `pictures`; what the eye, the ship and the lens are doing in every sixth of them. */
const watch = (page, until, pictures = []) =>
  page.evaluate(async ({ until, pictures }) => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    window.__clock.hold();
    const out = [];
    const V = scene.camera.position.constructor;
    const corners = [-5.8, 5.9].flatMap((x) => [-0.9, 1.6].flatMap((y) => [-3, 3].map((z) => new V(x, y, z))));
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 90;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    const bars = 1 - (2 * document.querySelector('.letterbox-bar.bottom').offsetHeight) / innerHeight;
    while (scene.clock < until) {
      const drawn = pictures.length > 0 && scene.clock >= pictures[0];
      if (drawn) pictures.shift();
      const picture = await window.__clock.step(drawn ? 1 : 6, 1000 / 60, drawn, drawn);
      const { camera, ship, lens } = scene;
      const u = lens.uniforms;
      // From the lens's own numbers: where the warp is seen, how big, and how far it moves the hull's nearest corner.
      const tan = u.uTan.value;
      const D = u.uBH.value.length();
      const far = (b) => (2 / b + 2.945 / (b * b)) / (1 + (b * b) / (u.uReach.value * u.uReach.value));
      let bend = 0;
      let edge = 0;
      for (const c of corners) {
        const at = ship.body.localToWorld(c.clone());
        const seen = at.clone().applyMatrix4(camera.matrixWorldInverse).normalize();
        at.project(camera);
        edge = Math.max(edge, seen.z < 0 ? Math.max(Math.abs(at.x), Math.abs(at.y) / bars) : 9);
        if (seen.z > -0.1) continue;
        const b = (D * Math.sin(seen.angleTo(u.uBH.value.clone().normalize()))) / u.uRs.value;
        bend = Math.max(bend, (far(b) / (2 * Math.atan(tan.y))) * 1080);
      }
      // Einstein's ring: where the bending is as much as the angle is.
      let ring = 60;
      for (let i = 0; i < 40; i++) ring = Math.sqrt((far(ring) * ring * D) / u.uRs.value);
      const way = camera.getWorldDirection(new V());
      const shade = ship.shade;
      const row = {
        t: scene.clock, showing: scene.showing, eye: camera.position.toArray(), way: way.toArray(), fov: camera.fov, edge,
        at: ship.group.position.toArray(), turned: ship.group.quaternion.toArray(), shaken: scene.rig.trauma,
        lamps: shade.uLampColor.value.toArray(), ports: shade.uPortTint.value.toArray(), portsLit: shade.uPortsLit.value, power: shade.uPower.value, beacons: [scene.beacons.port.mesh.visible, scene.beacons.starboard.mesh.visible],
        hole: [u.uBhUv.value.x, u.uBhUv.value.y, u.uBH.value.z], lens: lens.enabled, dark: u.uEat.value,
        size: ((2.598 * u.uRs.value) / D / tan.y) * 0.5, ring: ((ring * u.uRs.value) / D / tan.y) * 0.5, bend,
        foot: document.querySelector('.story-card.at-foot')?.textContent ?? '', skip: !!document.querySelector('.hold-skip'),
        pad: scene.pad !== null, sky: scene.sky.group.children[1].geometry.drawRange.count,
      };
      if (drawn) {
        g.drawImage(await createImageBitmap(await (await fetch(picture)).blob()), 0, 0, canvas.width, canvas.height);
        const px = g.getImageData(0, 0, canvas.width, canvas.height).data;
        const all = { n: 0, sum: 0, blue: 0, rose: 0, gold: 0 };
        for (let y = Math.ceil((canvas.height * (1 - bars)) / 2); y < canvas.height - Math.ceil((canvas.height * (1 - bars)) / 2); y++) {
          for (let x = 0; x < canvas.width; x++) {
            const [r, gr, b] = [0, 1, 2].map((k) => px[(y * canvas.width + x) * 4 + k] / 255);
            all.n++;
            all.sum += 0.2126 * r + 0.7152 * gr + 0.0722 * b;
            const most = Math.max(r, gr, b);
            if (most < 0.12 || (most - Math.min(r, gr, b)) / most < 0.18) continue;
            if (b === most && gr >= r * 0.85) all.blue++;
            else if (gr < r && gr < b) all.rose++;
            else if (r === most && gr > b) all.gold++;
          }
        }
        row.picture = { light: all.sum / all.n, blue: all.blue / all.n, rose: all.rose / all.n, gold: all.gold / all.n };
      }
      out.push(row);
    }
    return out;
  }, { until, pictures });

const yaw = (f) => Math.atan2(f.way[2], f.way[0]) / DEG;
const between = (a, b) => Math.acos(Math.min(1, a.reduce((s, v, i) => s + v * b[i], 0))) / DEG;
const inSight = (f) => f.hole[2] < 0 && f.hole[0] > 0 && f.hole[0] < 1 && f.hole[1] > 0.12 && f.hole[1] < 0.88;
const still = (frames, key) => frames.every((f) => f[key].every((v, i) => Math.abs(v - frames[0][key][i]) < 1e-6));
const CAPTION = 'ARK SURVEY SHIP WREN · SEARCHING FOR THE LOST FREIGHTER MERIDIAN';

if (runs('shot')) {
  const { page, errors } = await open();
  const line = await page.evaluate(() => window.__line);
  check('first, on black: "DAY 23 · 01:40 · FIFTY MINUTES EARLIER"', line[0]?.text === 'DAY 23 · 01:40 · FIFTY MINUTES EARLIER', line[0]?.text);
  check('cut to, not faded in', line[0]?.line === 1 && line[0]?.black === 1);
  const held = line.filter((l) => l.line > 0.99);
  check('it is up long enough to read', (held.at(-1).at - held[0].at) / 1000 >= O.WHEN - 0.1, `${((held.at(-1).at - held[0].at) / 1000).toFixed(1)} s`);

  const shot = await watch(page, CUT - 0.15, [2.5, 6.8, 12.4]);
  check('then the ship, under way', shot.every((f) => f.showing === 'cruise'));
  const before = shot.filter((f) => f.t < O.BEHIND);
  const [x, y] = before[0].eye;
  check('seen from behind, and a little above, looking forward past her', x < -8 && y > 1 && y < 6 && before.every((f) => f.way[0] > 0.95), `${(-x).toFixed(1)} units aft of her middle and ${y.toFixed(1)} up; she is 8.7 long`);
  check('all of her in the picture', before.every((f) => f.edge < 1.02), `at most ${Math.max(...before.map((f) => f.edge)).toFixed(2)} of the way to its edge`);
  check('every lamp lit, the windows warm, the engines burning, her beacons blinking', before.every((f) => f.lamps[2] > 0.9 && f.portsLit === 1 && f.ports[0] * f.lamps[0] > 2 * f.ports[2] * f.lamps[2] && f.power > 0.7) && before.some((f) => f.beacons[0]) && before.some((f) => f.beacons[1]));
  const drift = before.slice(1).map((f, i) => (f.eye[0] - before[i].eye[0]) / (f.t - before[i].t));
  // The black over it has lifted half way after a second or so (StoryCard.cut).
  check('held for about four seconds, with a slow drift forward', O.BEHIND - 1.1 >= 3.8 && O.BEHIND - 1.1 <= 4.4 && Math.max(...before.map((f) => between(f.way, before[0].way))) < 0.6 && Math.min(...drift) > 0.2 && Math.max(...drift) < 0.6, `${(O.BEHIND - 1.1).toFixed(1)} s, at ${drift[0].toFixed(2)} units a second`);
  const [ship, turning, far] = shot.filter((f) => f.picture).map((f) => f.picture);
  const told = (p) => `light ${p.light.toFixed(2)}; blue ${(p.blue * 100).toFixed(0)}%, rose ${(p.rose * 100).toFixed(0)}%, gold ${(p.gold * 100).toFixed(0)}%`;
  check('in a bright sky of many colours: blue, rose and gold', ship.light > 0.16 && [ship.blue, ship.rose, ship.gold].every((v) => v > 0.03) && far.light > 0.1 && turning.gold > 0.08, [ship, turning, far].map(told).join(' | '));
  check('and a rich field of stars', before[0].sky > 7000, `${before[0].sky.toLocaleString('en')} of them, against the 3,000 there are elsewhere`);

  const look = shot.filter((f) => f.t >= O.BEHIND && f.t <= TURNED);
  const turns = shot.slice(1).map((f, i) => ({ t: f.t, rate: (yaw(f) - yaw(shot[i])) / (f.t - shot[i].t) }));
  const fastest = Math.max(...turns.map((r) => r.rate));
  check('then the eye turns to the right, past her side to open space', Math.abs(yaw(look[0]) - O.FROM.YAW) < 1.5 && Math.abs(yaw(shot.at(-1)) - O.TO.YAW) < 1 && turns.every((r) => r.rate > -0.6), `from ${yaw(look[0]).toFixed(0)} to ${yaw(shot.at(-1)).toFixed(0)} degrees off her heading`);
  check('in one slow move of about six seconds, from rest to rest, with no cut in it', O.LOOK === 6 && fastest < 24 && turns.filter((r) => r.t < O.BEHIND + 0.3 || r.t > TURNED - 0.3).every((r) => r.rate < 4) && turns.slice(1).every((r, i) => Math.abs(r.rate - turns[i].rate) < 2.5), `${fastest.toFixed(0)} degrees a second at the fastest`);
  const first = shot.find(inSight);
  check('what is there is not in the picture until the eye has turned most of the way', !inSight(shot[0]) && first.t > O.BEHIND + O.LOOK * 0.4 && first.t < TURNED - 1, `first seen ${first.t.toFixed(1)} s in`);
  const there = shot.filter((f) => f.t >= TURNED);
  check('and is then near the middle of it', there.every((f) => inSight(f) && Math.abs(f.hole[0] - 0.5) < 0.12 && Math.abs(f.hole[1] - 0.5) < 0.12));
  check('it is tiny and far off: a dark point, and a faint ring round it', there.every((f) => f.size < 0.009 && f.ring > 0.025 && f.ring < 0.075), `the dark is ${(there[0].size * 100).toFixed(1)}% of the picture's height across its radius, the ring ${(there[0].ring * 100).toFixed(1)}%`);
  const rings = shot.filter((f) => f.t > first.t).map((f) => f.ring / Math.tan((f.fov / 2) * DEG) ** -1);
  check('it breathes, slowly', Math.max(...rings) / Math.min(...rings) > 1.12 && Math.max(...rings) / Math.min(...rings) < 1.6 && O.WARP.SECONDS >= 4, `its ring swells by ${((Math.max(...rings) / Math.min(...rings) - 1) * 100).toFixed(0)}%, once in ${O.WARP.SECONDS} s`);
  check('nothing pulls at her: she keeps her place and her heading, and the eye is not shaken', still(shot, 'at') && still(shot, 'turned') && shot.every((f) => f.shaken === 0));
  check('nothing about her lamps changes', still(shot, 'lamps') && still(shot, 'ports'));
  const both = shot.filter((f) => f.lens);
  check('and nothing bends her', both.length > 0 && Math.max(...both.map((f) => f.bend)) < 2, `at most ${Math.max(...both.map((f) => f.bend)).toFixed(2)} px of 1080 anywhere on the hull`);
  const written = shot.filter((f) => f.foot);
  check(`the caption comes with it: "${CAPTION}"`, written[0].t > first.t - 1.2 && written.at(-1).foot === CAPTION && CAPTION.startsWith(written[0].foot), `begun ${written[0].t.toFixed(1)} s in`);
  check('it can be skipped, by holding Space', shot.every((f) => f.skip));
  check('something calm plays under it, as there is no track for it yet', shot.slice(3).every((f) => f.pad), 'the stand-in of audio/openingPad.ts');

  // On the real clock again: what is left of it, and the cut.
  await page.evaluate(() => {
    window.__wiped = false;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...a) {
      if (this.classList.contains('scan-cover') || this.classList.contains('scan-line')) window.__wiped = true;
      return animate.apply(this, a);
    };
    window.__clock.release();
  });
  const aboard = await page.waitForFunction(() => window.__DEBUG__.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning(), null, { timeout: 200000 }).then(() => true, () => false);
  const now = await page.evaluate(() => {
    const d = window.__DEBUG__;
    const { camera } = d.engine.getCurrentScene();
    return { beat: d.flow.director?.beat, wiped: window.__wiped, bars: !!document.querySelector('.letterbox-bar.visible'), covered: document.querySelector('.scan-wipe').classList.contains('covered'), caption: !!document.querySelector('.story-card.at-foot'), eye: camera.position.y, place: d.engine.getCurrentScene().sight?.here };
  });
  check('a cut, not a wipe, to the Commons, and the caption goes with it', aboard && now.beat === 'coffee' && now.place === 'commons' && !now.wiped && !now.covered && !now.bars && !now.caption, JSON.stringify(now));
  check('on their feet', now.eye > 1.5 && now.eye < 1.9, `the eye is ${now.eye.toFixed(2)} m up`);
  check('no console error', errors.length === 0, errors.slice(0, 3).join(' | '));
  await page.close();
}

if (runs('reduced')) {
  const { page, errors } = await open({ reduced: true });
  const shot = await watch(page, CUT - 0.15);
  const ways = shot.map((f) => Math.round(yaw(f)));
  check('reduced motion: the eye does not turn: it is behind her, and then on the warp', new Set(ways).size === 2 && ways[0] === O.FROM.YAW && ways.at(-1) === O.TO.YAW && still(shot, 'eye'), [...new Set(ways)].join(' and '));
  const change = shot.findIndex((f, i) => i > 0 && ways[i] !== ways[i - 1]);
  check('reduced motion: with a moment of dark between the two', shot[change].dark > 0.6 && shot[change - 1].dark > 0.6 && shot[0].dark === 0 && shot.at(-1).dark === 0, `${(shot[change].dark * 100).toFixed(0)}% dark as it changes`);
  check('reduced motion: the warp is still', new Set(shot.filter((f) => f.t > TURNED).map((f) => f.ring.toFixed(6))).size === 1);
  check('reduced motion: no console error', errors.length === 0, errors.slice(0, 3).join(' | '));
  await page.close();
}
await browser.close();
done();
