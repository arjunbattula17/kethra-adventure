// The title screen, end to end: the menu and its five buttons, the 3D backdrop behind it (the ship
// over a turning Kethra, with or without a save; and the astronaut by ringed Isilthe, kept behind
// ?title=isilthe: turning, rocks drifting, breathing, the camera leaning toward the pointer), keyboard
// and mouse selection, Controls and Settings (and focus coming
// back), a quality change made from the title, New game through its black hole into the opening, Continue into the Wren, an
// unreadable save, reduced motion, and the menu held back until it can come in with the backdrop.
//
//   npx vite preview --port 4190 --strictPort   (in another terminal)
//   node tools/test-title.mjs [baseUrl] [--only=menu,newgame,continue,isilthe,unreadable,reduced,held]
//
// The parts do not depend on each other, so a slow machine can run them side by side.
import { chromium } from 'playwright';
import { takeClock } from './lib/clock.mjs';
import './lib/ts-hooks.mjs';

const { TIMELINE, shipEffort } = await import('../src/galaxy/title/singularity/timeline.ts');
const { SWALLOW } = await import('../src/content/tuning.ts');
const BASE = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'http://localhost:4190/kethra-adventure/';
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const runs = (part) => !only || only.includes(part);
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
  if (!ok) failed++;
};

/** `frames` even frames of the game's own time, undrawn: what turns or drifts, whatever this machine can draw. */
const STEP = `async (frames) => {
  window.__clock.hold();
  await window.__clock.step(frames, 1000 / 60, false);
  window.__clock.release();
}`;
const focused = (page, label) => page.waitForFunction((label) => !document.querySelector('.panel-overlay.visible') && document.activeElement?.querySelector?.('.tb-label')?.textContent === label, label, { timeout: 6000 }).then(() => true, () => false);

async function open({ save, reducedMotion = false, query = '', clock = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: reducedMotion ? 'reduce' : 'no-preference' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  if (save !== undefined) await page.addInitScript((s) => localStorage.setItem('kethra_save_v3_ship', s), save);
  if (clock) await page.addInitScript(takeClock, { until: null, only: null });
  await page.goto(BASE + query);
  await page.waitForSelector('.title-screen.revealed', { timeout: 60000 });
  return { page, context, errors };
}
const labels = (page) => page.$$eval('.title-btn', (bs) => bs.map((b) => ({ label: b.querySelector('.tb-label').textContent, disabled: b.disabled, selected: b.classList.contains('is-selected'), focused: document.activeElement === b })));
/**
 * Clicks New game on a clock of the test's own, 60 even frames a second whatever this machine can draw, and
 * writes down where each piece of the title's UI is in every one of them until the title has gone. Returns
 * each piece's way into the hole, in numbers.
 */
async function newGame(page) {
  await page.evaluate(async () => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    scene.prelink?.();
    await scene.singularity.linking;
    window.__clock.hold();
  });
  // By the page's own click: nothing may wait on a frame while its clock is held.
  const atOnce = await page.evaluate(() => {
    [...document.querySelectorAll('.title-btn')].find((b) => /New game/.test(b.textContent)).click();
    const events = (sel) => getComputedStyle(document.querySelector(sel)).pointerEvents;
    return { inert: document.querySelector('.title-screen').inert, buttons: events('.title-screen .title-btn'), sound: events('.sound-button') };
  });
  const { names, home, frames, ship, programs } = await page.evaluate(async (looks) => {
    const parts = [...document.querySelectorAll('.ts-kicker, .ts-title, .ts-tagline, .title-btn, .ts-hud-track, .ts-hud-place, .ts-hud-end'), document.querySelector('.sound-button')];
    const middle = (e) => {
      const r = e.getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    };
    const out = { names: parts.map((e) => (e.classList.contains('title-btn') ? e.querySelector('.tb-label').textContent : e.classList[0])), home: parts.map(middle), frames: [] };
    const { engine } = window.__DEBUG__;
    const { singularity: hole, ship } = engine.getCurrentScene();
    const count = () => engine.renderer.info.programs.length;
    out.programs = [count()];
    out.ship = [];
    for (let i = 0; i < 1200 && !document.body.classList.contains('from-void'); i++) {
      // Drawn now and then, to see that nothing is left to compile.
      const drawn = looks.length > 0 && hole.t >= looks[0];
      if (drawn) looks.shift();
      await window.__clock.step(1, 1000 / 60, drawn);
      if (drawn) out.programs.push(count());
      if (!hole.active) continue;
      if (hole.pull) {
        const p = hole.pull.probe(hole.t);
        const nose = hole.centre.clone().set(1, 0, 0).applyQuaternion(p.quaternion);
        out.ship.push({ t: hole.t, r: p.distance, spin: p.spin.toArray(), nose: nose.toArray(), off: (nose.angleTo(hole.centre.clone().sub(p.middle)) * 180) / Math.PI, drawnOut: p.stretch, seen: ship.group.visible, flash: hole.lens.uniforms.uFlash.value });
      }
      out.frames.push({
        t: hole.t,
        hole: [hole.frameOut.x, hole.frameOut.y],
        parts: parts.map((e) => {
          const [x, y] = middle(e);
          const { transform, opacity, visibility, filter } = e.style;
          return { x, y, moved: transform !== '', m: /^matrix/.test(transform) ? transform.match(/-?[\d.]+(?:e-?\d+)?/g).map(Number) : null, op: visibility === 'hidden' ? 0 : opacity === '' ? 1 : Number(opacity), blur: Number(/blur\(([\d.]+)px/.exec(filter)?.[1] ?? 0) };
        }),
      });
    }
    window.__clock.release();
    return out;
  }, [1.2, 2.2, 2.9, 4.3, 5.2, 7.2, 7.9, 8.2, 8.7]);
  const pieces = names.map((name, i) => {
    const far = (p) => Math.hypot(p.x - p.hole[0], p.y - p.hole[1]);
    const angle = (p) => Math.atan2(p.y - p.hole[1], p.x - p.hole[0]);
    const track = frames.map((f) => ({ t: f.t, hole: f.hole, ...f.parts[i] })).filter((p) => p.moved && p.op > 0);
    const reach = Math.hypot(home[i][0] - frames[0].hole[0], home[i][1] - frames[0].hole[1]);
    const at = track[0]?.t ?? Infinity;
    const goneBy = frames.find((f) => f.parts[i].op === 0)?.t ?? Infinity;
    const third = track.filter((p) => p.t <= at + ((goneBy - at) * 2) / 3).at(-1);
    const hops = track.slice(1).map((p, k) => Math.hypot(p.x - track[k].x, p.y - track[k].y));
    return {
      name, at, goneBy, reach,
      // How far there was still to go two thirds of the way through its time, of the whole way.
      late: third ? far(third) / reach : 0,
      wound: track.slice(1).reduce((sum, p, k) => sum + Math.abs(Math.atan2(Math.sin(angle(p) - angle(track[k])), Math.cos(angle(p) - angle(track[k])))), 0),
      // How long to how wide it has been drawn: its matrix's two stretches.
      ratio: Math.max(1, ...track.filter((p) => p.m).map(({ m: [a, b, c, d] }) => {
        const sum = a * a + b * b + c * c + d * d;
        const det = Math.abs(a * d - b * c);
        return (sum + Math.sqrt(Math.max(0, sum * sum - 4 * det * det))) / 2 / det;
      })),
      blur: Math.max(0, ...track.map((p) => p.blur)),
      // Out of focus only while it fades, and the more the fainter.
      fades: track.every((p, k) => k === 0 || (p.op <= track[k - 1].op + 1e-6 && p.blur >= track[k - 1].blur - 1e-6)) && track.every((p) => p.blur < 0.5 || p.op < 1),
      nears: track.every((p, k) => k === 0 || far(p) <= far(track[k - 1]) + 0.5),
      // The biggest change of pace from one frame to the next, of the fastest it ever goes: nothing snaps.
      jolt: Math.max(0, ...hops.slice(1).map((h, k) => Math.abs(h - hops[k]))) / Math.max(1, ...hops),
      moved: Math.max(0, ...track.map((p) => Math.hypot(p.x - home[i][0], p.y - home[i][1]))) / reach,
    };
  });
  return { atOnce, frames, ship, programs, pieces: pieces.sort((p, q) => p.reach - q.reach) };
}
const selectedLabel = async (page) => (await labels(page)).find((b) => b.selected)?.label ?? null;
const backdropLive = (page) => page.waitForFunction(() => document.querySelector('.title-screen.backdrop-live') && window.__DEBUG__?.engine.getCurrentScene()?.kind === 'TitleScene', null, { timeout: 90000 }).then(() => true, () => false);

// A save as the game writes it, made in a throwaway page, from a player who has the lights back on
// (?beat=doorA holds the flags of that checkpoint).
async function makeSave() {
  const page = await browser.newPage();
  await page.goto(`${BASE}?beat=doorA`);
  await page.waitForFunction(() => window.__DEBUG__?.gameState, null, { timeout: 120000 });
  const json = await page.evaluate(() => {
    return window.__DEBUG__.gameState.toJSON();
  });
  await page.close();
  return json;
}

// 1. No save: the menu, the backdrop, selection, Controls, Settings, quality.
if (runs('menu')) {
  const { page, context, errors } = await open({ clock: true });
  const b = await labels(page);
  // Four: the Chapters button led to the archived levels and went with them (DECISIONS D-44).
  check('five buttons in order', b.map((x) => x.label).join('|') === 'Continue|New game|Levels|Controls|Settings', b.map((x) => x.label).join('|'));
  check('Continue is shown disabled without a save, with the reason', b[0].disabled && /No saved journey/.test(await page.textContent('.title-btn')));
  check('New game starts selected and focused', b[1].selected && b[1].focused);
  check('the kicker reads A deep-space survey', (await page.textContent('.ts-kicker')).trim() === 'A deep-space survey');
  check('the tagline is shown', /went dark past the edge of the charts\.\s*Wake it up\./.test(await page.textContent('.ts-tagline')));
  check('the corner labels are shown, hidden from screen readers', /Exploration/.test(await page.textContent('.ts-hud')) && (await page.getAttribute('.ts-hud', 'aria-hidden')) === 'true');
  check('the title has an accessible name', (await page.getByRole('heading', { level: 1 }).textContent()).trim() === 'Kethra');
  check('the 3D backdrop comes up behind the menu', await backdropLive(page));
  check('the game has not started (flow still at boot)', (await page.evaluate(() => window.__DEBUG__.flow.state)) === 'boot');
  check('without a save the backdrop is the ship over Kethra', await page.evaluate(() => ['title-ship', 'title-moon', 'title-asteroids', 'title-hero-surface'].every((n) => window.__DEBUG__.engine.getCurrentScene().scene.getObjectByName(n))));
  const spin = await page.evaluate(async (step) => {
    const surface = window.__DEBUG__.engine.getCurrentScene().scene.getObjectByName('title-hero-surface');
    const a = surface.rotation.y;
    await (0, eval)(`(${step})`)(60);
    return surface.rotation.y - a;
  }, STEP);
  check('Kethra turns on its own', Math.abs(spin) > 0.004 && Math.abs(spin) < 0.02, `${spin.toFixed(4)} rad in 1 s`);
  const loops = await page.evaluate(() => document.getAnimations().filter((a) => a.effect?.target?.closest?.('.title-screen') && a.effect.getComputedTiming().iterations === Infinity).length);
  check('nothing on the menu loops', loops === 0, `${loops} looping`);

  await page.evaluate(() => {
    window.__swept = false;
    document.addEventListener('animationstart', (e) => e.animationName === 'tb-sweep' && (window.__swept = true));
  });
  await page.keyboard.press('ArrowDown');
  check('ArrowDown selects Levels', (await selectedLabel(page)) === 'Levels');
  check('a light runs along the selected button', await page.waitForFunction(() => window.__swept, null, { timeout: 5000 }).then(() => true, () => false));
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  check('the selection wraps past Settings and skips disabled Continue', (await selectedLabel(page)) === 'New game');
  await page.keyboard.press('End');
  check('End selects Settings', (await selectedLabel(page)) === 'Settings');
  await page.hover('.title-btn:nth-child(3)');
  check('hovering a button selects and focuses it', (await labels(page))[2].selected && (await labels(page))[2].focused);
  await page.hover('.title-btn:nth-child(1)');
  check('hovering disabled Continue does not select it', !(await labels(page))[0].selected);

  await page.click('.title-btn:nth-child(4)');
  await page.waitForSelector('.panel-overlay.visible .title-panel', { timeout: 5000 }).catch(() => {});
  const rows = await page.$$eval('.panel-overlay.visible .controls-list dt', (d) => d.length).catch(() => 0);
  check('Controls opens the controls list', rows > 10, `${rows} actions`);
  check('the engine pauses while a panel is open', await page.evaluate(() => window.__DEBUG__.engine.paused === true));
  await page.keyboard.press('Escape');
  check('Esc closes Controls and focus returns to it', await focused(page, 'Controls'));

  await page.click('.title-btn:nth-child(5)');
  await page.waitForSelector('#settings-panel', { timeout: 5000 }).catch(() => {});
  check('Settings opens the settings panel', !!(await page.$('#settings-panel')));
  check('the panel takes the title palette', (await page.evaluate(() => getComputedStyle(document.querySelector('.panel-overlay')).getPropertyValue('--accent').trim())) === '#35bfff');
  await page.click('#settings-panel .segmented button:has-text("Performance")');
  check('a quality picked on the title reaches the engine', (await page.evaluate(() => window.__DEBUG__.engine.getQualityTier())) === 'low');
  await page.keyboard.press('Escape');
  check('Esc closes Settings and focus returns to it', await focused(page, 'Settings'));
  check('the backdrop draws again after the panel closes', await page.evaluate(() => window.__DEBUG__.engine.paused === false));

  // Every panel closes on a click outside it, and only outside it.
  await page.click('.title-btn:nth-child(5)');
  await page.waitForSelector('#settings-panel', { timeout: 5000 }).catch(() => {});
  const box = await page.$eval('#settings-panel', (p) => p.getBoundingClientRect().toJSON());
  await page.mouse.click(box.x + box.width / 2, box.y + 12);
  await page.waitForTimeout(400);
  check('a click inside Settings leaves it open', !!(await page.$('.panel-overlay.visible #settings-panel')));
  await page.mouse.click(8, 8);
  check('a click outside Settings closes it', (await focused(page, 'Settings')) && (await page.evaluate(() => window.__DEBUG__.engine.paused === false)));
  await page.click('.title-btn:nth-child(4)');
  await page.waitForSelector('.panel-overlay.visible .title-panel', { timeout: 5000 }).catch(() => {});
  await page.mouse.click(1350, 760);
  check('a click outside Controls closes it, and focus returns to it', await focused(page, 'Controls'));

  check('no errors on the page', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
}

// 2. New game: every piece of the title's UI stops taking input at once, and then goes into the black hole one
// after another, the nearest first, each winding in on a curve, quicker all the way, drawn out along its way,
// and out of focus and gone at the horizon; the last of them just before the ship begins to fight. Then the
// game loads in the dark the hole leaves.
if (runs('newgame')) {
  const { page, context, errors } = await open({ clock: true });
  await backdropLive(page);
  await page.waitForTimeout(5000);
  const { atOnce, frames, pieces, ship, programs } = await newGame(page);
  const show = (f) => pieces.map((p) => `${p.name} ${f(p)}`).join(', ');
  check('New game: the whole title stops taking clicks at once', atOnce.inert === true && atOnce.buttons === 'none' && atOnce.sound === 'none', JSON.stringify(atOnce));
  check('everything on the title goes: the name, the lines, five buttons, three corners, the speaker', pieces.length === 12 && pieces.every((p) => p.goneBy < Infinity), show((p) => p.goneBy.toFixed(2)));
  check('nothing moves or fades until the hole is open', pieces.every((p) => p.at >= TIMELINE.devour));
  const gaps = pieces.slice(1).map((p, i) => (p.at - pieces[i].at) * 1000);
  check('the nearest to the hole goes first, and each 60 to 90 ms after the one before', gaps.every((g) => g > SWALLOW.STAGGER[0] * 1000 - 17 && g < SWALLOW.STAGGER[1] * 1000 + 17) && SWALLOW.STAGGER[0] >= 0.06 && SWALLOW.STAGGER[1] <= 0.09, gaps.map((g) => Math.round(g)).join(' '));
  check('each gains speed all the way: most of its way is in the last third of its time', pieces.every((p) => p.late > 0.6), show((p) => p.late.toFixed(2)));
  check('none snaps or jitters: its pace changes little from one frame to the next', pieces.every((p) => p.jolt < 0.25), show((p) => p.jolt.toFixed(2)));
  check('none goes in a straight line: it winds round the hole as it falls', pieces.every((p) => p.wound > 0.9), show((p) => p.wound.toFixed(2)));
  check('each is drawn out 1.6 along its way and squeezed to 0.4 across it', pieces.every((p) => Math.abs(p.ratio - 4) < 0.05), show((p) => p.ratio.toFixed(2)));
  check('each goes out of focus and out as it crosses the horizon', pieces.every((p) => p.blur > 2 && p.fades), show((p) => p.blur.toFixed(1)));
  check('and none comes back: closer in every frame', pieces.every((p) => p.nears));
  const last = Math.max(...pieces.map((p) => p.goneBy));
  check('all of it is gone in 1.6 s, just before the ship begins to fight', last <= TIMELINE.devoured + 0.02 && last - TIMELINE.devour <= 1.62 && last < TIMELINE.fight, `${(last - TIMELINE.devour).toFixed(2)} s of ${frames.length} frames`);
  // The ship: it fights, loses, and falls in, as a heavy thing would, and never by turning round and sliding back.
  const T = TIMELINE;
  const during = (a, b) => ship.filter((f) => f.t >= a && f.t < b);
  const size = (v) => Math.hypot(...v);
  const between = (a, b) => (Math.acos(Math.min(1, Math.max(-1, a.reduce((s, x, i) => s + x * b[i], 0) / size(a) / size(b)))) * 180) / Math.PI;
  const before = during(T.fight, T.fight + 0.35);
  check('the ship burns more than it can keep up, holding its heading for a moment', shipEffort(T.fight + 0.5) > 1.5 && before.every((f) => size(f.spin) < 0.12), `${shipEffort(T.shipLost - 0.1).toFixed(1)} times flat out`);
  const slipped = ship[0].r - during(T.shipLost - 0.05, T.shipLost).at(-1).r;
  check('and begins to slip back all the same', slipped > 0.3 && slipped < 3, `${slipped.toFixed(1)} units of ${ship[0].r.toFixed(0)}`);
  const lost = during(T.shipLost, T.vanish);
  const share = [0, 1, 2].map((i) => lost.reduce((s, f) => s + Math.abs(f.spin[i]), 0) / 60);
  check('out of control, it turns about all three of its axes at once', Math.min(...share) > 0.45 * Math.max(...share), `roll ${share[0].toFixed(1)}, yaw ${share[1].toFixed(1)}, pitch ${share[2].toFixed(1)} rad`);
  const wander = Math.max(...lost.map((f) => between(f.spin, lost[0].spin)));
  check('about no set axis: which way it goes over keeps changing', wander > 60, `by up to ${wander.toFixed(0)} degrees`);
  const paces = [0, 1, 2, 3, 4, 5, 6].map((i) => during(T.shipLost + i * 0.5, T.shipLost + (i + 1) * 0.5)).map((w) => w.reduce((s, f) => s + size(f.spin), 0) / w.length);
  check('faster and faster', paces.every((p, i) => i === 0 || p > paces[i - 1]) && paces.at(-1) > 1.8 * paces[0], `${paces.map((p) => p.toFixed(2)).join(' ')} rad/s`);
  const snap = Math.max(...lost.slice(1).map((f, i) => size(f.spin.map((v, k) => v - lost[i].spin[k]))));
  check('and smoothly', snap < 0.12, `at most ${snap.toFixed(2)} rad/s from one frame to the next`);
  const falling = during(T.fight, T.vanish - 0.2);
  check('it is never turned round to face away from the hole', Math.max(...falling.map((f) => f.off)) < 140 && falling.at(-1).off < 40, `at most ${Math.max(...falling.map((f) => f.off)).toFixed(0)} degrees off it, ${falling.at(-1).off.toFixed(0)} as it goes in`);
  check('it never holds still on the way', lost.slice(15).every((f, i) => between(f.nose, lost[i].nose) > 4 || size(f.spin) > 0.9));
  const speeds = [0, 1, 2, 3, 4, 5].map((i) => during(T.shipLost + i * 0.6, T.shipLost + (i + 1) * 0.6)).map((w) => (w[0].r - w.at(-1).r) / (w.at(-1).t - w[0].t));
  const gains = speeds.slice(1).map((v, i) => v - speeds[i]);
  check('the nearer it comes the harder it is pulled', gains.every((g) => g > 0) && gains.at(-1) > 2 * gains[0], `${speeds.map((v) => v.toFixed(1)).join(' ')} units/s`);
  check('drawn out toward the hole before it goes, and gone with one last flash', during(T.vanish - 0.4, T.vanish).every((f) => f.drawnOut > 0.9) && during(T.vanish, T.end).every((f) => !f.seen) && during(T.vanish - 0.3, T.vanish).every((f) => f.flash < 0.01) && Math.max(...during(T.vanish, T.vanish + 0.1).map((f) => f.flash)) > 0.3);
  check('nothing is compiled once the hole has opened', programs.every((n) => n === programs[0]), programs.join(' '));
  const dark = await page.waitForFunction(() => document.body.classList.contains('from-void'), null, { timeout: 60000 }).then(() => true, () => false);
  check('it ends on black, and the title is gone', dark && !(await page.$('.title-screen')));
  const intro = await page.waitForFunction(() => performance.getEntriesByName('intro:uncovered').length > 0, null, { timeout: 120000 }).then(() => true, () => false);
  check('New game plays the opening', intro && (await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene()?.showing)) === 'cruise');
  check('the sound button is back for it', await page.waitForFunction(() => {
    const b = document.querySelector('.sound-button');
    return !b.getAttribute('style') && Number(getComputedStyle(b).opacity) === 1;
  }, null, { timeout: 30000 }).then(() => true, () => false));
  check('no errors on the page', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
}

// 3. A saved journey: Continue first, into the Wren.
if (runs('continue')) {
  const save = await makeSave();
  const { page, context, errors } = await open({ save });
  const b = await labels(page);
  check('with a save, Continue is enabled, selected and focused', !b[0].disabled && b[0].selected && b[0].focused);
  await backdropLive(page);
  check('with a save the backdrop is still the ship over Kethra', await page.evaluate(() => ['title-ship', 'title-moon', 'title-hero-surface'].every((n) => window.__DEBUG__.engine.getCurrentScene().scene.getObjectByName(n))));
  await page.keyboard.press('Enter');
  const ship = await page.waitForFunction(() => window.__DEBUG__?.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning(), null, { timeout: 180000, polling: 250 }).then(() => true, () => false);
  check('Enter on Continue resumes aboard the Wren', ship && (await page.evaluate(() => window.__DEBUG__.engine.getCurrentScene()?.kind)) === 'ShipInteriorScene');
  check('no errors on the page', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
}

// 4. The astronaut by Isilthe, kept as an alternative backdrop (?title=isilthe).
if (runs('isilthe')) {
  const { page, context, errors } = await open({ query: '?title=isilthe', clock: true });
  await backdropLive(page);
  check('?title=isilthe shows the astronaut by Isilthe: planet, rings and rocks', await page.evaluate(() => ['title-astronaut', 'title-planet-surface', 'title-rings', 'title-ring-rubble', 'title-formations', 'title-asteroids', 'title-embers'].every((n) => window.__DEBUG__.engine.getCurrentScene().scene.getObjectByName(n))));
  const moving = await page.evaluate(async (step) => {
    const s = window.__DEBUG__.engine.getCurrentScene();
    const surface = s.scene.getObjectByName('title-planet-surface');
    const bones = s.scene.getObjectByName('title-astronaut').material.uniforms.uBones.value;
    const a = surface.rotation.y;
    const rocks = s.rocks.report();
    const torso = bones[1].elements.slice();
    await (0, eval)(`(${step})`)(60);
    const after = s.rocks.report();
    return {
      spin: surface.rotation.y - a,
      rocks: after.filter((r, i) => Math.hypot(r.x - rocks[i].x, r.y - rocks[i].y) > 0.001).length,
      breath: bones[1].elements.some((v, i) => Math.abs(v - torso[i]) > 1e-5),
    };
  }, STEP);
  check('Isilthe turns on its own', Math.abs(moving.spin) > 0.008 && Math.abs(moving.spin) < 0.03, `${moving.spin.toFixed(4)} rad in 1 s`);
  check('the drifting rocks move', moving.rocks >= 8, `${moving.rocks} of 12 moved in 1 s`);
  check('the astronaut breathes', moving.breath);
  const lean = await page.evaluate(async (step) => {
    const cam = window.__DEBUG__.engine.getCurrentScene().camera;
    const before = cam.position.x;
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: window.innerWidth - 1, clientY: window.innerHeight / 2 }));
    await (0, eval)(`(${step})`)(90);
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: window.innerWidth / 2, clientY: window.innerHeight / 2 }));
    return cam.position.x - before;
  }, STEP);
  check('the camera leans toward the pointer', lean > 0.02, `${lean.toFixed(3)} units`);
  check('no errors on the page', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
}

// 5. An unreadable save: Continue stays off and says why.
if (runs('unreadable')) {
  const { page, context } = await open({ save: '{not json' });
  const b = await labels(page);
  check('an unreadable save leaves Continue disabled, with the reason', b[0].disabled && /could not be read/.test(await page.textContent('.title-btn')));
  await context.close();
}

// 6. Reduced motion.
if (runs('reduced')) {
  const { page, context, errors } = await open({ reducedMotion: true, clock: true });
  check('reduced motion: the backdrop still comes up', await backdropLive(page));
  const still = await page.evaluate(async () => {
    const cam = window.__DEBUG__.engine.getCurrentScene().camera;
    const a = cam.position.clone();
    await new Promise((r) => setTimeout(r, 800));
    return a.length() < 1e-6 && cam.position.length() < 1e-6;
  });
  check('reduced motion: the camera holds still', still);
  const { pieces } = await newGame(page);
  check('reduced motion: New game’s pieces fade and shrink a little way toward the hole, without winding or stretching', pieces.every((p) => p.moved > 0.03 && p.moved < 0.12 && p.wound < 0.05 && p.ratio < 1.01 && p.blur === 0 && p.fades && p.goneBy < TIMELINE.fight), pieces.map((p) => `${p.name} ${p.moved.toFixed(2)}`).join(', '));
  check('no errors on the page', errors.length === 0, errors.slice(0, 3).join(' | '));
  await context.close();
}

// 7. The menu, held back until it comes in with the backdrop.
if (runs('held')) {
  // Before the backdrop: only the dark sky, nothing on the menu visible or reachable.
  const context2 = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page2 = await context2.newPage();
  const errors2 = [];
  page2.on('pageerror', (e) => errors2.push(String(e)));
  page2.on('console', (m) => m.type() === 'error' && errors2.push(m.text()));
  await page2.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page2.waitForSelector('.title-btn', { state: 'attached', timeout: 60000 });
  const early = await page2.evaluate(() => ({ live: !!document.querySelector('.title-screen.backdrop-live'), shown: Number(getComputedStyle(document.querySelector('.ts-column')).opacity) > 0.01, inert: document.querySelector('.title-screen').inert }));
  check('before the backdrop, the menu is held back and out of reach', !early.live && !early.shown && early.inert, JSON.stringify(early));
  await page2.keyboard.press('ArrowDown');
  // Both arrive in the same frame.
  const together = await page2.waitForFunction(() => {
    const el = document.querySelector('.title-screen');
    return el.classList.contains('backdrop-live') ? el.classList.contains('revealed') : null;
  }, null, { timeout: 60000, polling: 'raf' }).then((h) => h.jsonValue(), () => false);
  const at = await page2.evaluate(() => Math.round(performance.now()));
  check('the menu and the backdrop come in together', together, `at ${at} ms`);
  check('a key pressed before then changed nothing; New game is selected and focused', (await selectedLabel(page2)) === 'New game' && (await labels(page2))[1].focused);
  check('no errors on the page', errors2.length === 0, errors2.slice(0, 3).join(' | '));
  await context2.close();
}

await browser.close();
console.log(failed ? `\n${failed} check(s) failed` : '\nall title checks passed');
process.exit(failed ? 1 : 0);
