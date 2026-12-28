// The opened cabinet Relink's board hangs in (src/ship/relink/cabinet.ts, DECISIONS D-67), in the running game on a clock
// of the test's own (tools/lib/clock.mjs), with a real mouse. The board's rules are tools/test-relink.mjs's.
//
//   place    at seven window sizes: the board is as large as it was without the cabinet, and not one pixel of it is
//            covered; everything round it has a place of its own, in the window
//   tight    a window with no room beside the board, and the panel opened in place of another: neither stops the page
//   door     it swings open in 0.4 s, from over the board to clear of it, and the board can be played meanwhile
//   load     BUS LOAD, the lamps and the breakers, as circuits are joined, taken out, and joined to the last
//   clicks   nothing on it does anything when clicked; the wall beside it closes the panel, as outside any other
//   moves    the loose cables sway, one sparks now and then and small, as the flash guard lets it; and none of it is drawn in 3D
//   calm     under reduced motion the door is open at once, and nothing moves until a circuit is joined
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-relink-cabinet.mjs [part ...]
//
// The parts do not depend on each other, so a slow machine can run them side by side.
import { chromium } from 'playwright';
import { takeClock } from './lib/clock.mjs';
import { checks } from './lib/ts-hooks.mjs';

const { RELINK, RELINK_CABINET } = await import('../src/content/tuning.ts');
const { BOARD } = await import('../src/ship/relink/board.ts');
const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const only = process.argv.slice(2);
const { check, done } = checks();
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});

/** Before the board in Electrical, the clock held; `run(seconds)` moves it on. */
async function aboard({ reduced = false, width = 1280, height = 720 } = {}) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(takeClock, { until: null, only: null });
  await page.addInitScript(() => (document.hasFocus = () => true));
  await page.goto(`${BASE}?beat=console&tier=low&seed=7&coach=off`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__DEBUG__?.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning(), null, { timeout: 240000, polling: 200 });
  await page.evaluate(() => {
    window.__clock.hold();
    const { flow } = window.__DEBUG__;
    flow.director.tutorial?.dispose();
    flow.director.tutorial = null;
    window.R = flow.director.relink;
  });
  const run = (seconds, draw = false) => page.evaluate(async ({ n, draw }) => {
    for (let i = 0; i < n; i++) await window.__clock.step(1, 1000 / 60, draw && i === n - 1);
  }, { n: Math.max(1, Math.round(seconds * 60)), draw });
  /** The panel up, its door open. The page's own animations are not on the clock: they are let run out. */
  const open = async () => {
    await page.evaluate(() => R.open());
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
    await run(0.1);
  };
  const grid = () => page.evaluate(() => {
    const canvas = document.querySelector('.panel-overlay.visible .relink-board');
    const r = canvas.getBoundingClientRect();
    const g = JSON.parse(canvas.dataset.grid);
    return { ...g, x: r.x + g.x, y: r.y + g.y, board: { x: r.x, y: r.y, w: r.width, h: r.height } };
  });
  /** Draws a circuit the way a player does: from one port, cell by cell, to the other. */
  const draw = async (id) => {
    const g = await grid();
    const cells = BOARD.wires.find((w) => w.id === id).solution;
    const at = ([row, col]) => [g.x + (col + 0.5) * g.cell, g.y + (row + 0.5) * g.cell];
    await page.mouse.move(...at(cells[0]));
    await page.mouse.down();
    for (const cell of cells.slice(1)) await page.mouse.move(...at(cell), { steps: 2 });
    await page.mouse.up();
  };
  return { page, errors, run, open, grid, draw, close: () => page.context().close() };
}

const PARTS = {
  async place() {
    const { page, errors, run, open, close } = await aboard();
    await open();
    const wrong = [];
    const covered = [];
    const sizes = [[1024, 600, ''], [1280, 650, ''], [1366, 768, 'text-larger'], [1440, 1080, ''], [1920, 1080, ''], [2560, 1080, 'text-larger'], [800, 600, '']];
    for (const [width, height, text] of sizes) {
      const name = `${width}x${height}${text ? ' large text' : ''}`;
      await page.setViewportSize({ width, height });
      await page.evaluate((text) => {
        document.body.classList.remove('text-large', 'text-larger');
        if (text) document.body.classList.add(text);
        window.dispatchEvent(new Event('resize'));
      }, text);
      await run(0.2);
      const seen = await page.evaluate(() => {
        const box = (el) => {
          const r = el.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height };
        };
        const $ = (s) => document.querySelector(`.panel-overlay.visible ${s}`);
        const p = R.cabinet.plan;
        return {
          board: box($('.relink-board')), grid: JSON.parse($('.relink-board').dataset.grid),
          beside: { 'the left side': box(document.querySelectorAll('.panel-overlay.visible .relink-side')[0]), 'the right side': box(document.querySelectorAll('.panel-overlay.visible .relink-side')[1]), 'the door': box($('.relink-door')) },
          lines: { 'the line over it': box($('.relink-line')), 'the line under it': box($('.relink-foot')) },
          things: { gauge: { x: p.gauge.x - p.gauge.r, y: p.gauge.y - p.gauge.r, w: 2 * p.gauge.r, h: 2 * p.gauge.r }, 'breaker 1': p.breakers[0], 'breaker 2': p.breakers[1], 'breaker 3': p.breakers[2], lamps: p.lamps, label: p.label, conduit: { x: p.conduit.x - 0.2 * p.u, y: p.conduit.y - 0.16 * p.u, w: p.u * 0.8, h: p.u * 0.32 }, duct: p.duct, plug: p.plug },
          u: p.u,
        };
      });
      const { board, grid } = seen;
      const cell = Math.max(24, Math.floor(Math.min((width - RELINK.SIDE_PX) / 6.92, (height - RELINK.CHROME_PX) / 8.92, Math.max(RELINK.MIN_CELL, (RELINK.CELL_PX * height) / 1080))));
      if (grid.cell !== cell || Math.abs(board.w - (6 * cell + 2 * grid.x)) > 0.5) wrong.push(`${name}: a cell is ${grid.cell} px, not ${cell}`);
      const over = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.6 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.6;
      for (const [what, b] of Object.entries({ ...seen.beside, ...seen.lines })) if (over(board, b)) wrong.push(`${name}: ${what} is over the board`);
      const all = Object.entries({ ...seen.lines, ...seen.things });
      for (let i = 0; i < all.length; i++) {
        const [a, box] = all[i];
        if (box.x < 0 || box.y < 0 || box.x + box.w > width || box.y + box.h > height) wrong.push(`${name}: ${a} is past the edge`);
        if (a in seen.things && over(board, box)) wrong.push(`${name}: ${a} is over the board`);
        for (const [b, other] of all.slice(i + 1)) if (over(box, other)) wrong.push(`${name}: ${a} is over ${b}`);
      }
      // The board's opening as it is on the screen, with the cabinet and without: the same picture.
      const clip = { x: Math.ceil(board.x + grid.x), y: Math.ceil(board.y + grid.y), width: 6 * cell - 1, height: 8 * cell - 1 };
      const withIt = await page.screenshot({ clip });
      await page.evaluate(() => document.querySelectorAll('.relink-cabinet, .relink-doorway').forEach((el) => (el.style.display = 'none')));
      const without = await page.screenshot({ clip });
      await page.evaluate(() => document.querySelectorAll('.relink-cabinet, .relink-doorway').forEach((el) => el.style.removeProperty('display')));
      if (!withIt.equals(without)) covered.push(name);
    }
    check(`place: at ${sizes.length} window sizes the board is as large as it was, and everything round it has a place of its own`, wrong.length === 0, wrong.slice(0, 5).join('; '));
    check('place: not one pixel of the board is covered, tinted or lit by any of it', covered.length === 0, covered.join(', '));
    check('place: no errors', errors.length === 0, errors.slice(0, 2).join(' | '));
    await close();
  },

  async tight() {
    const { page, errors, run, open, draw, close } = await aboard();
    await open();
    const sizes = [[360, 640], [480, 900], [320, 480], [700, 1200]];
    const slow = [];
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      // A loop that never ends would hold the page here for good: it is given ten seconds.
      const ms = await Promise.race([
        page.evaluate(() => {
          const t = performance.timeOrigin + new Event('x').timeStamp;
          window.dispatchEvent(new Event('resize'));
          return performance.timeOrigin + new Event('x').timeStamp - t;
        }),
        new Promise((r) => setTimeout(() => r(null), 10000)),
      ]);
      if (ms === null || ms > 3000) slow.push(`${width}x${height}: ${ms === null ? 'the page stopped' : `${ms.toFixed(0)} ms`}`);
      if (ms === null) break;
    }
    check('tight: with no room beside the board there is only the board', slow.length === 0, slow.join(', '));
    if (slow.length) return;
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    await run(0.1);
    // Over another panel that is up: that one closes, and this one is whole at once, at its full size.
    // Esc closes the board, and gives the mouse back to the game; taking it away again pauses that, and the menu is the other panel.
    await page.keyboard.press('Escape');
    await run(0.6);
    if (await page.evaluate(() => !!document.pointerLockElement)) await page.evaluate(() => document.exitPointerLock());
    else await page.keyboard.press('Escape');
    await page.waitForSelector('#pause-panel', { timeout: 5000 });
    await run(0.6);
    const over = await page.evaluate(() => {
      const other = document.querySelector('.panel-overlay.visible .panel')?.id ?? null;
      R.open();
      const p = R.cabinet.plan;
      const canvas = document.querySelector('.relink-board');
      return { other, u: Math.round(p.u), w: p.w, off: Math.abs(p.board.x - canvas.offsetLeft) + Math.abs(p.board.y - canvas.offsetTop) };
    });
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
    await run(0.1);
    check('tight: opened in place of another panel, it is laid out for the whole window', over.other === 'pause-panel' && over.w === 1280 && over.u > 40 && over.off < 1, JSON.stringify(over));
    await draw('Y');
    check('tight: and can be played', await page.evaluate(() => R.game.isConnected('Y')));
    check('tight: no errors', errors.length === 0, errors.slice(0, 2).join(' | '));
    await close();
  },

  async door() {
    const { page, errors, run, grid, draw, close } = await aboard();
    const swing = await page.evaluate(async () => {
      R.open();
      const door = document.querySelector('.relink-door');
      const [a] = door.getAnimations();
      a.pause();
      const board = document.querySelector('.relink-board').getBoundingClientRect();
      const at = [];
      for (const k of [0, 0.25, 0.5, 0.75, 1]) {
        a.currentTime = k * a.effect.getComputedTiming().duration;
        const r = door.getBoundingClientRect();
        at.push({ k, over: Math.max(0, Math.min(r.right, board.right) - Math.max(r.left, board.left)) / board.width });
      }
      a.currentTime = 0;
      return { ms: a.effect.getComputedTiming().duration, delay: a.effect.getComputedTiming().delay, at, hinge: R.cabinet.plan.door.x, boardAt: board.left };
    });
    const over = swing.at.map((s) => +s.over.toFixed(2));
    check('door: it swings open in 0.4 s, at once', swing.ms === RELINK_CABINET.DOOR.SECONDS * 1000 && swing.ms === 400 && swing.delay === 0, `${swing.ms} ms`);
    check('door: shut over the whole board at first, clear of it at the end, and never back over it', over[0] === 1 && over.at(-1) === 0 && over.every((v, i) => !i || v <= over[i - 1]), over.join(' '));
    check('door: it is hinged at the left', swing.hinge < swing.boardAt, `${swing.hinge.toFixed(0)} px, the board from ${swing.boardAt.toFixed(0)}`);
    // Held shut, as in the first moment of it: a hand that is quicker than the door is not kept waiting.
    await run(0.05);
    await draw('Y');
    check('door: the board takes a hand while the door is still on its way', await page.evaluate(() => R.game.isConnected('Y')));
    await page.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
    await run(0.1);
    const g = await grid();
    const inside = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.className, { x: g.x + g.cell * 2.5, y: g.y + g.cell * 6.5 });
    check('door: open, there is nothing between a hand and the board', inside === 'relink-board', inside);
    check('door: no errors', errors.length === 0, errors.slice(0, 2).join(' | '));
    await close();
  },

  async load() {
    const { page, errors, run, open, grid, draw, close } = await aboard();
    await open();
    /** The needle, the colour of each lamp and of each breaker's flag, off the canvas they are painted on. */
    const read = () => page.evaluate(() => {
      const { cabinet } = R;
      const p = cabinet.plan;
      const side = p.sides[1];
      const canvas = document.querySelectorAll('.relink-side')[1];
      const k = canvas.width / side.w;
      const ctx = canvas.getContext('2d');
      const colour = (x, y) => {
        const [r, g] = ctx.getImageData(Math.round((x - side.x) * k), Math.round((y - side.y) * k), 1, 1).data;
        return r > g ? 'red' : 'green';
      };
      const step = p.lamps.w / 5;
      return {
        load: cabinet.load,
        lamps: [0, 1, 2, 3, 4].map((i) => colour(p.lamps.x + step * (i + 0.5), p.lamps.y + p.lamps.h * 0.56)),
        flags: p.breakers.map((b) => (colour(b.x + b.w * 0.5, b.y + b.h * 0.34) === 'red' ? 'down' : 'up')),
        up: cabinet.up,
      };
    });
    const { FULL, GREEN } = RELINK_CABINET.LOAD;
    const green = (n) => (s) => s.lamps.filter((c) => c === 'green').length === n && s.lamps.slice(0, n).every((c) => c === 'green');
    await run(0.5);
    let now = await read();
    check('load: with the board broken the needle sits at zero, every lamp is red and every breaker is down', now.load === 0 && green(0)(now) && now.flags.join() === 'down,down,down', JSON.stringify(now));
    const steps = [0];
    let lamps = true;
    let down = true;
    for (const [i, id] of ['Y', 'V', 'B', 'R'].entries()) {
      await draw(id);
      await run(1.6);
      now = await read();
      steps.push(now.load);
      lamps &&= green(i + 1)(now);
      down &&= now.flags.join() === 'down,down,down' && now.up === 0;
    }
    check('load: the needle goes up a step for each circuit joined, the same step every time', steps.every((v, i) => Math.abs(v - (i / 5) * FULL) < 0.01), steps.map((v) => v.toFixed(3)).join(' '));
    check('load: and with one still to go it is short of the green', steps.at(-1) < GREEN - 0.05, `${steps.at(-1).toFixed(3)}, the green from ${GREEN}`);
    check('load: a lamp goes from red to green with each', lamps, now.lamps.join(' '));
    check('load: and the breakers stay down', down);
    // Taken out again with the right button.
    const g = await grid();
    await page.mouse.click(g.x + g.cell * 3.5, g.y + g.cell * 2.5, { button: 'right' });
    await run(1.6);
    now = await read();
    check('load: a circuit taken out again takes its step and its lamp back', Math.abs(now.load - 0.6 * FULL) < 0.01 && green(3)(now), `${now.load.toFixed(3)}, ${now.lamps.join(' ')}`);
    await draw('B');
    await run(0.4);
    await draw('G');
    // From the moment it is solved, a frame at a time.
    const end = await page.evaluate(async () => {
      const { cabinet } = R;
      const from = window.__DEBUG__.motion.clocks.ui.time;
      const out = { up: [], shut: null, reached: null };
      let was = cabinet.up;
      for (let i = 0; i < 60 * 3 && out.shut === null; i++) {
        await window.__clock.step(1, 1000 / 60, false);
        const t = window.__DEBUG__.motion.clocks.ui.time - from;
        if (cabinet.up > was) out.up.push([cabinet.up, +t.toFixed(2)]);
        was = cabinet.up;
        if (out.reached === null && cabinet.load >= 0.84) out.reached = +t.toFixed(2);
        if (!R.openNow) out.shut = +t.toFixed(2);
      }
      return { ...out, load: cabinet.load };
    });
    const apart = end.up.map(([, t], i) => (i ? t - end.up[i - 1][1] : 0)).slice(1);
    check('load: solved, the needle is in the green', end.load >= GREEN && end.load <= 1 && end.reached < 0.6, `${end.load.toFixed(3)}, reached after ${end.reached} s`);
    check('load: the three breakers go up one by one', end.up.map(([n]) => n).join() === '1,2,3' && apart.every((s) => Math.abs(s - RELINK_CABINET.BREAKERS.EVERY) < 0.05), JSON.stringify(end.up));
    check('load: and are all up, for long enough to be seen, before the panel closes', end.shut !== null && end.shut - end.up.at(-1)[1] >= 0.4 && Math.abs(end.shut - RELINK.SOLVED_CLOSE) < 0.05, `the last at ${end.up.at(-1)?.[1]} s, closed at ${end.shut} s`);
    await run(1.2);
    const after = await page.evaluate(() => ({ beat: window.__DEBUG__.flow.director.beat, back: R.cabinet.back.width }));
    check('load: the lights come back, and the cabinet’s pictures are given up', after.beat === 'lights' && after.back === 0, JSON.stringify(after));
    check('load: no errors', errors.length === 0, errors.slice(0, 2).join(' | '));
    await close();
  },

  async clicks() {
    const { page, errors, run, open, grid, draw, close } = await aboard({ width: 1600, height: 900 });
    await open();
    await draw('Y');
    // Until the needle is still: whatever changes after that is a click's doing.
    await run(2.5);
    const places = await page.evaluate(() => {
      const p = R.cabinet.plan;
      const mid = (b) => [b.x + b.w / 2, b.y + b.h / 2];
      return {
        'the gauge': [p.gauge.x, p.gauge.y], 'breaker 1': mid(p.breakers[0]), 'breaker 2': mid(p.breakers[1]), 'breaker 3': mid(p.breakers[2]), 'the lamps': mid(p.lamps), 'the label': mid(p.label), 'the duct': mid(p.duct), 'the burnt connector': mid(p.plug),
        'the screwdriver': [p.hole.x + p.hole.w + p.rim * 0.56, p.h * 0.63], 'a loose cable': [p.board.x - 1.16 * p.u, p.duct.y + p.u * 2], 'the door, at the diagram': [p.door.x * 0.6, p.h * 0.35], 'the door, at the checklist': [p.door.x * 0.6, p.h * 0.75], 'the strip light': [p.w / 2, p.hole.y + 6],
      };
    });
    const state = () => page.evaluate(() => JSON.stringify([!!document.querySelector('.panel-overlay.visible .relink-panel'), ['R', 'G', 'B', 'Y', 'V'].map((id) => R.game.path(id).length), R.cabinet.load, R.cabinet.up]));
    const before = await state();
    const did = [];
    for (const [what, [x, y]] of Object.entries(places)) {
      await page.mouse.click(x, y);
      await run(0.05);
      if ((await state()) !== before) did.push(what);
      const cursor = await page.evaluate(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor, [x, y]);
      if (cursor === 'pointer') did.push(`${what} has a hand over it`);
    }
    check(`clicks: a click on any of ${Object.keys(places).length} things on the cabinet does nothing, and none of them looks as if it would`, did.length === 0, did.join(', '));
    // A wire drawn past the board's edge and let go of out there is only a wire let go of.
    const g = await grid();
    await page.mouse.move(g.x + g.cell * 0.5, g.y + g.cell * 2.5);
    await page.mouse.down();
    await page.mouse.move(g.x + g.cell * 0.5, g.y + g.cell * 3.5, { steps: 3 });
    await page.mouse.move(g.x - g.cell * 1.6, g.y + g.cell * 3.5, { steps: 4 });
    await page.mouse.up();
    await run(0.1);
    const kept = await page.evaluate(() => [!!document.querySelector('.panel-overlay.visible .relink-panel'), R.game.path('R').length]);
    check('clicks: a wire let go of over the cabinet stays as it is, and the panel stays open', kept[0] && kept[1] === 2, JSON.stringify(kept));
    const wall = await page.evaluate(() => [(R.cabinet.plan.hole.x + R.cabinet.plan.hole.w + R.cabinet.plan.rim + R.cabinet.plan.w) / 2, R.cabinet.plan.h * 0.5]);
    await page.mouse.click(...wall);
    await run(0.1);
    check('clicks: a click on the wall beside it is outside the panel, and closes it', await page.evaluate(() => !document.querySelector('.panel-overlay.visible')));
    check('clicks: no errors', errors.length === 0, errors.slice(0, 2).join(' | '));
    await close();
  },

  async moves() {
    const { page, errors, run, open, close } = await aboard();
    const calls = () => page.evaluate(async () => {
      const engine = window.__DEBUG__.engine;
      const { info } = engine.renderer;
      info.autoReset = false;
      info.reset();
      await window.__clock.step(1, 1000 / 60, true);
      const out = [info.render.calls, info.render.triangles];
      info.autoReset = true;
      return out;
    });
    await run(0.5);
    const before = await calls();
    await open();
    const during = await calls();
    check('moves: nothing of it is drawn in 3D: no more draw calls or triangles with it open', during[0] <= before[0] && during[1] <= before[1], `${before.join(' / ')} before, ${during.join(' / ')} with it`);
    const seen = await page.evaluate(async () => {
      const { cabinet } = R;
      const { motion } = window.__DEBUG__;
      const sides = [...document.querySelectorAll('.relink-side')];
      const ask = motion.requestFlash.bind(motion);
      let asked = 0;
      motion.requestFlash = () => (asked++, ask());
      const pictures = [new Set(), new Set()];
      let paints = 0;
      const paint = cabinet.paint.bind(cabinet);
      cabinet.paint = (now) => (paints++, paint(now));
      const swings = [];
      const c = cabinet.loose.find((one) => one.sparks);
      // The first seconds go to the door's stir. Then a minute.
      for (let i = 0; i < 60 * 8; i++) await window.__clock.step(1, 1000 / 60, false);
      const from = cabinet.sparks;
      const paintedFrom = paints;
      let biggest = 0;
      for (let i = 0; i < 60 * 60; i++) {
        const was = cabinet.sparks;
        await window.__clock.step(1, 1000 / 60, false);
        if (i % 30 === 0) sides.forEach((s, k) => pictures[k].add(s.toDataURL().length + s.toDataURL().slice(-400)));
        swings.push(Math.abs(cabinet.swing(c, motion.clocks.ui.time)) * (180 / Math.PI));
        if (cabinet.sparks > was && biggest === 0) {
          // How much of the window the spark lights: its frame against the one before it, at its brightest.
          const canvas = sides[0];
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          const now = motion.clocks.ui.time;
          paint(now + 0.02);
          const lit = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          const at = cabinet.sparkAt;
          cabinet.sparkAt = -1e3;
          paint(now + 0.02);
          const dark = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          cabinet.sparkAt = at;
          let n = 0;
          for (let k = 0; k < lit.length; k += 4) if (Math.abs(lit[k + 2] - dark[k + 2]) + Math.abs(lit[k + 3] - dark[k + 3]) > 25) n++;
          biggest = n / (innerWidth * innerHeight * devicePixelRatio ** 2);
        }
      }
      const minute = cabinet.sparks - from;
      // And when the guard has none to give.
      motion.requestFlash = () => false;
      const had = cabinet.sparks;
      for (let i = 0; i < 60 * 15; i++) await window.__clock.step(1, 1000 / 60, false);
      const refused = cabinet.sparks - had;
      return { minute, asked, biggest, refused, moved: pictures.map((p) => p.size), most: Math.max(...swings), paints: (paints - paintedFrom) / (60 + 15) };
    });
    check('moves: the loose cables sway, at both sides, and only slightly', seen.moved.every((n) => n > 60) && seen.most > 0.3 && seen.most < 2.5, `${seen.moved.join(' and ')} pictures of 120, ${seen.most.toFixed(2)} degrees at most`);
    check('moves: one of them sparks every few seconds', seen.minute >= 8 && seen.minute <= 18, `${seen.minute} in a minute`);
    check('moves: small: under half a hundredth of the window', seen.biggest > 0 && seen.biggest < 0.005, `${(seen.biggest * 100).toFixed(2)}%`);
    check('moves: and only when the flash guard allows it', seen.asked >= seen.minute && seen.refused === 0, `asked ${seen.asked} times; ${seen.refused} sparks when refused`);
    check('moves: it is painted no more than thirty times a second', seen.paints <= 31, `${seen.paints.toFixed(1)}`);
    check('moves: no errors', errors.length === 0, errors.slice(0, 2).join(' | '));
    await close();
  },

  async calm() {
    const { page, errors, run, draw, close } = await aboard({ reduced: true });
    const door = await page.evaluate(() => {
      R.open();
      const el = document.querySelector('.relink-door');
      const r = el.getBoundingClientRect();
      const b = document.querySelector('.relink-board').getBoundingClientRect();
      return { moving: el.getAnimations().length, clear: r.right <= b.left + 0.5, shade: getComputedStyle(document.querySelector('.relink-shade')).opacity };
    });
    check('calm: the door is open from the start', door.moving === 0 && door.clear && door.shade === '0', JSON.stringify(door));
    const picture = () => page.evaluate(() => [...document.querySelectorAll('.relink-side')].map((c) => c.toDataURL()).join());
    await run(0.4);
    const one = await picture();
    await run(12);
    const two = await picture();
    check('calm: nothing sways, sparks or drifts', one === two && (await page.evaluate(() => R.cabinet.sparks)) === 0);
    await draw('Y');
    await run(0.05);
    const load = await page.evaluate(() => R.cabinet.load);
    check('calm: a circuit joined shows at once', Math.abs(load - RELINK_CABINET.LOAD.FULL / 5) < 1e-6 && (await picture()) !== two, load.toFixed(3));
    check('calm: no errors', errors.length === 0, errors.slice(0, 2).join(' | '));
    await close();
  },
};

for (const name of only.length ? only : Object.keys(PARTS)) {
  if (!PARTS[name]) {
    check(`${name}: there is such a part`, false, Object.keys(PARTS).join(' '));
    continue;
  }
  try {
    await PARTS[name]();
  } catch (e) {
    check(`${name}: ran to its end`, false, e.message.split('\n')[0]);
  }
}
await browser.close();
done();
