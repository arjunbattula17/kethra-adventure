// What the story puts on the screen (DECISIONS D-64), at other window sizes and with the largest text: the run's panel and its
// alarms, the repair checks, the answers to choose from, the thaw, the workbench, the coolant loop, the suit's readings, the
// laser's, the logs and the cards. In each state everything in view is measured: nothing may lie over anything else, and
// nothing may reach past the edge of the window.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-hud-layout.mjs [run|check|talk|robot|pods|panels|tether|laser|cards ...]      (all of them by default)
//   --shots=<folder> keeps a picture of each. CDP=... uses a browser already running: tools/lib/browser.mjs
import { mkdirSync } from 'node:fs';
import './lib/ts-hooks.mjs';
import { board as boardIn, checker, openBrowser } from './lib/browser.mjs';

const { t } = await import('../src/content/strings.ts');

const args = process.argv.slice(2);
const only = args.filter((a) => !a.startsWith('--'));
const SHOTS = args.find((a) => a.startsWith('--shots='))?.slice(8) ?? null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

/** Width, height, and the page's text setting (Settings, Text size). */
const SIZES = [
  [1024, 600, ''],
  [1280, 650, ''],
  [1366, 768, 'text-larger'],
  [1920, 1080, ''],
  [2560, 1080, 'text-larger'],
];

const { check, finish } = checker();
const browser = await openBrowser();
/** The page of the part that is on: closed when the part is over, whichever way it ends. */
let open = null;
const board = async (context, opts) => {
  const boarded = await boardIn(context, opts);
  open = boarded.page;
  return boarded;
};

/** Everything in view that is a thing of its own, by its name, and where it is. Words by the room they take, not their box's. */
const inView = (page) =>
  page.evaluate(() => {
    const PARTS = {
      objective: '#objective-tracker', controls: '.controls-panel > .hud-frame', map: '.minimap', level: '#status-bar', toast: '.toast', caption: '#cinematic-caption.visible > span', prompt: '#interact-prompt.visible',
      answers: '.talk-answer:not(.leaving) .talk-plate', check: '.check-card.visible', 'run panel': '.run-hud.visible .run-top', alarm: '.run-hud.visible .run-alarm', thaw: '.thaw-card.visible', distance: '.eva-top', suit: '.eva-suit', steering: '.eva-how',
      score: '.clearance-top', 'aim assist': '.clearance-assist', briefing: '.clearance-brief.visible', note: '.clearance-note.visible', 'level card': '.level-card.visible', 'act card': '.act-card .act-name, .act-card .act-number', foot: '.story-card.at-foot', panel: '.panel-overlay.visible .panel', sound: '.sound-button',
    };
    const words = new Set(['caption', 'act card', 'foot', 'level card']);
    const out = [];
    for (const [name, selector] of Object.entries(PARTS)) {
      for (const el of document.querySelectorAll(selector)) {
        if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        let seen = 1;
        for (let e = el; e; e = e.parentElement) seen *= Number(getComputedStyle(e).opacity);
        if (seen < 0.06) continue;
        let r = el.getBoundingClientRect();
        if (words.has(name)) {
          const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          const range = document.createRange();
          const all = [];
          while (texts.nextNode()) {
            range.selectNodeContents(texts.currentNode);
            all.push(...range.getClientRects());
          }
          if (!all.length) continue;
          r = { left: Math.min(...all.map((q) => q.left)), top: Math.min(...all.map((q) => q.top)), right: Math.max(...all.map((q) => q.right)), bottom: Math.max(...all.map((q) => q.bottom)) };
          r.width = r.right - r.left;
          r.height = r.bottom - r.top;
        }
        if (r.width < 2 || r.height < 2) continue;
        // Anything inside it that is cut off by its own edge.
        const cut = [...el.querySelectorAll('*')].some((c) => c.scrollWidth > c.clientWidth + 2 && getComputedStyle(c).overflowX === 'hidden' && c.clientWidth > 0 && c.textContent.trim() && !c.children.length);
        out.push({ name, x0: r.left, y0: r.top, x1: r.right, y1: r.bottom, cut });
      }
    }
    return { w: innerWidth, h: innerHeight, out };
  });

/** The state the page is in, at every size. `again` puts back what goes by itself (a caption, an alarm's clock). */
async function sizes(page, name, again = async () => {}, expect = []) {
  const wrong = [];
  for (const [width, height, text] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.evaluate((text) => {
      document.body.classList.remove('text-large', 'text-larger');
      if (text) document.body.classList.add(text);
    }, text);
    await page.waitForTimeout(260);
    await again();
    await page.waitForTimeout(260);
    let { w, h, out } = await inView(page);
    // On a slow machine a thing that fades in is not there yet, or one that goes by itself has gone: asked for again, and looked for again.
    for (let i = 0; i < 4 && expect.some((part) => !out.some((o) => o.name === part)); i++) {
      await again();
      await page.waitForTimeout(260);
      ({ w, h, out } = await inView(page));
    }
    const at = `${width}x${height}${text ? ' large text' : ''}`;
    for (const a of out) {
      if (a.x0 < -1 || a.y0 < -1 || a.x1 > w + 1 || a.y1 > h + 1) wrong.push(`${at}: ${a.name} past the edge (${[a.x0, a.y0, a.x1, a.y1].map(Math.round).join(', ')})`);
      if (a.cut) wrong.push(`${at}: ${a.name} cut off`);
    }
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const [a, b] = [out[i], out[j]];
        // A puzzle's page is laid over the walking HUD, which is dimmed under it.
        if (a.name === 'panel' || b.name === 'panel') continue;
        const x = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
        const y = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
        if (x > 2 && y > 2) wrong.push(`${at}: ${a.name} and ${b.name} overlap by ${Math.round(x)} x ${Math.round(y)}`);
      }
    }
    for (const part of expect) if (!out.some((o) => o.name === part)) wrong.push(`${at}: no ${part} in view`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name.replace(/\W+/g, '-')}-${width}.jpg`, type: 'jpeg', quality: 80 });
  }
  check(`${name}: nothing over anything else, nothing past the edge, at ${SIZES.length} sizes`, wrong.length === 0, wrong.slice(0, 6).join('; ') + (wrong.length > 6 ? `; and ${wrong.length - 6} more` : ''));
}

/** A line in the caption's place, as somebody says it (ui/UIManager.ts, showCaption). */
const line = (page, who, key) =>
  page.evaluate(({ who, name, words }) => {
    const put = () => {
      const el = document.querySelector('#cinematic-caption');
      if (el.classList.contains('visible') && el.dataset.held === words) return;
      el.dataset.held = words;
      el.innerHTML = '';
      const span = document.createElement('span');
      const b = document.createElement('b');
      b.className = `who-${who}`;
      b.textContent = `${name}:`;
      span.append(b, words);
      el.append(span);
      el.classList.add('visible');
    };
    // The game's own lines come and go under it: held for as long as it is looked at.
    clearInterval(window.held);
    window.held = setInterval(put, 40);
    put();
  }, { who, name: t(`name.${who}`), words: t(key) });
const hush = (page) => page.evaluate(() => { clearInterval(window.held); document.querySelector('#cinematic-caption').classList.remove('visible'); });
/** Stands the player at what they are to do next, looking at it, and presses E. */
async function use(page) {
  await page.evaluate(() => {
    const { director } = window.__DEBUG__.flow;
    const { goal } = director.orion;
    const at = director.objectiveAt();
    director.standAt({ x: goal.x, z: goal.z, eye: 1.7, yaw: Math.atan2(goal.x - at.x, goal.z - at.z), pitch: Math.atan2(at.y - 1.7, Math.hypot(at.x - goal.x, at.z - goal.z)) });
    window.__DEBUG__.engine.getCurrentScene().player.enabled = true;
  });
  await until(page, () => document.querySelector('#interact-prompt.visible') !== null, 5);
  await page.keyboard.press('KeyE');
}

/** Runs a body in the page with the director and a chapter of the story (by one of its beats) in hand. */
const make = (page, beat, body) => page.evaluate(({ beat, body }) => new Function('director', 'chapter', `return (async () => { ${body} })()`)(window.__DEBUG__.flow.director, window.__DEBUG__.flow.director.chapterOf(beat)), { beat, body });
const until = (page, test, seconds = 40) => page.waitForFunction(test, undefined, { timeout: seconds * 1000, polling: 80 });

const PARTS = {
  /** The most there can be at once: two things broken, somebody calling one of them, and the objective. */
  async run() {
    const { page, errors } = await board(browser.context, { beat: 'run2' });
    await until(page, () => window.__DEBUG__.flow.director.chapterOf('run').up.length === 1);
    await make(page, 'run', "chapter.break('breach', 40);");
    const keep = () => make(page, 'run', 'for (const e of chapter.up) e.left = 38; chapter.hull = 88;');
    await keep();
    await sizes(page, 'the run, two things broken', async () => { await keep(); await line(page, 'carrow', 'carrow.fire'); }, ['run panel', 'alarm', 'objective', 'caption', 'map']);
    return { page, errors };
  },
  /** Hands on a repair, with somebody talking: the check, the alarms, the caption. */
  async check() {
    const { page, errors } = await board(browser.context, { beat: 'run2' });
    await until(page, () => window.__DEBUG__.flow.director.chapterOf('run').up.length === 1);
    await make(page, 'run', "chapter.break('breach', 40);");
    const keep = () => make(page, 'run', 'for (const e of chapter.up) e.left = 38; chapter.hull = 88;');
    for (const [kind, what] of [['fire', 'hold'], ['breach', 'press']]) {
      await make(page, 'run', `void chapter.mend(chapter.up.find((e) => e.kind === '${kind}'));`);
      await until(page, () => document.querySelector('.check-card.visible') !== null, 5);
      await sizes(page, `a repair, the check that is ${what === 'hold' ? 'held' : 'pressed'}`, async () => { await keep(); await line(page, 'mbeki', 'mbeki.bend2'); }, ['check', 'run panel', 'alarm', 'caption']);
    }
    return { page, errors };
  },
  /** What can be said to the harbourmaster, one line of it with what it takes; and to a robot: with what they have just said still up, and nothing of the game's own. */
  async talk() {
    const { page, errors } = await board(browser.context, { beat: 'anchorage' });
    await make(page, 'anchorage', 'void chapter.bargain();');
    await until(page, () => document.querySelectorAll('.talk-answer:not(.leaving)').length === 3, 60);
    await sizes(page, 'talking to Brask', async () => {}, ['answers', 'caption']);
    await page.waitForTimeout(300);
    await page.keyboard.press('Digit2');
    await until(page, () => [...document.querySelectorAll('.talk-answer:not(.leaving)')].length === 3 && document.querySelector('.talk-answer:not(.leaving) .talk-tag')?.textContent.startsWith('Persuasion'), 60);
    await sizes(page, 'talking to Brask, the second time', async () => {}, ['answers', 'caption']);
    return { page, errors };
  },
  async robot() {
    const { page, errors } = await board(browser.context, { beat: 'helmLog' });
    await page.evaluate(() => {
      const { director } = window.__DEBUG__.flow;
      const { brew } = window.__DEBUG__.engine.getCurrentScene().ship.robots;
      const at = brew.target.getWorldPosition(brew.target.position.clone());
      director.standAt({ x: at.x - 1.2, z: at.z - 1.9, eye: 1.7, yaw: Math.atan2(-1.2, -1.9), pitch: 0 });
      void director.helpers.brew();
    });
    await until(page, () => document.querySelectorAll('.talk-answer:not(.leaving)').length >= 2, 10);
    await sizes(page, 'talking to BREW', async () => {}, ['answers', 'caption']);
    const seen = (await inView(page)).out.map((o) => o.name);
    check('talking to somebody, the rest of the display is away', seen.every((name) => name === 'answers' || name === 'caption'), seen.join(', '));
    return { page, errors };
  },
  /** The thaw and the coolant loop. */
  async pods() {
    const { page, errors } = await board(browser.context, { beat: 'thaw' });
    await make(page, 'thaw', 'void chapter.startThaw();');
    await until(page, () => document.querySelector('.thaw-card.visible') !== null, 10);
    await sizes(page, 'the thaw', () => line(page, 'mend', 'mend.thaw.hot'), ['thaw', 'caption']);
    return { page, errors };
  },
  async panels() {
    const { page, errors } = await board(browser.context, { beat: 'loop' });
    await make(page, 'loop', 'chapter.coolant.open();');
    await until(page, () => document.querySelector('.panel-overlay.visible .panel') !== null, 10);
    await sizes(page, 'the coolant loop', async () => {}, ['panel']);
    await page.keyboard.press('Escape');
    await until(page, () => document.querySelector('.panel-overlay.visible') === null, 10);
    await make(page, 'run', 'chapter.craft.open();');
    await until(page, () => document.querySelector('.panel-overlay.visible .panel') !== null, 10);
    await sizes(page, 'the workbench', async () => {}, ['panel']);
    await page.keyboard.press('Escape');
    await until(page, () => document.querySelector('.panel-overlay.visible') === null, 10);
    // With the mouse captured it is the browser that Esc speaks to, by letting it go; with it free, the game.
    await page.evaluate(() => document.exitPointerLock());
    await page.waitForTimeout(400);
    if (!(await page.evaluate(() => document.querySelector('#pause-panel') !== null))) await page.keyboard.press('Escape');
    await until(page, () => document.querySelector('[data-action="logs"]') !== null, 10);
    await sizes(page, 'the pause menu', async () => {}, ['panel']);
    await page.click('[data-action="logs"]');
    await until(page, () => document.querySelector('.panel-overlay.visible .logs-panel') !== null, 10);
    await sizes(page, 'the logs', async () => {}, ['panel']);
    return { page, errors };
  },
  /** On the tether, and at the laser. */
  async tether() {
    const { page, errors } = await board(browser.context, { beat: 'suit' });
    await make(page, 'suit', 'void chapter.suitUp();');
    // TICK first, and then the way over.
    await until(page, () => document.querySelectorAll('.talk-answer:not(.leaving)').length > 0, 90);
    await sizes(page, 'talking to TICK', async () => {}, ['answers', 'caption']);
    await page.keyboard.press('Digit1');
    await until(page, () => !document.body.classList.contains('talking') && document.querySelector('.eva-top')?.checkVisibility({ opacityProperty: true }) === true, 60);
    await page.waitForTimeout(300);
    await sizes(page, 'on the tether', () => line(page, 'tick', 'tick.left'), ['distance', 'suit', 'caption']);
    return { page, errors };
  },
  async laser() {
    const { page, errors } = await board(browser.context, { beat: 'turretSeat' });
    await use(page);
    await until(page, () => document.querySelector('.clearance-top')?.checkVisibility({ opacityProperty: true }) === true, 40);
    await sizes(page, 'at the laser', async () => {}, ['score']);
    return { page, errors };
  },
  /** The longest of the cards, with the HUD as it is under them. */
  async cards() {
    const { page, errors } = await board(browser.context, { beat: 'loop' });
    for (const [kind, level] of [['start', 4], ['complete', 7]]) {
      await until(page, () => document.querySelector('.level-card.visible') === null, 20);
      await page.evaluate(({ kind, level }) => window.__DEBUG__.bus.emit('level:card', { kind, level }), { kind, level });
      await until(page, () => document.querySelector('.level-card.visible') !== null, 10);
      // It goes by itself in a couple of seconds, which a slow machine can take over one size: a copy of it, that stays, is measured.
      await page.evaluate(() => {
        const card = document.querySelector('.level-card.visible');
        const held = card.cloneNode(true);
        held.classList.add('held');
        held.style.transition = 'none';
        card.after(held);
        card.style.display = 'none';
      });
      await sizes(page, `LEVEL ${level}, its ${kind === 'start' ? 'name' : 'end'}`, async () => {}, ['level card']);
      await page.evaluate(() => {
        document.querySelector('.level-card.held').remove();
        document.querySelector('.level-card').style.display = '';
      });
    }
    for (const act of ['act.2', 'act.3']) {
      const [number, name] = t(act).split(' · ');
      await page.evaluate(({ number, name }) => {
        document.querySelectorAll('.act-card').forEach((e) => e.remove());
        const el = document.createElement('div');
        el.className = 'story-card act-card';
        el.style.opacity = '1';
        el.innerHTML = `<div class="act-number">${number}</div><div class="act-name">${name}</div>`;
        document.body.append(el);
        document.querySelectorAll('.hud-left, .minimap, #status-bar, .level-card, #cinematic-caption, #toast-stack, .sound-button').forEach((e) => (e.style.visibility = 'hidden'));
      }, { number, name });
      await sizes(page, `${number}, its card`, async () => {}, ['act card']);
    }
    return { page, errors };
  },
};

for (const name of only.length ? only : Object.keys(PARTS)) {
  try {
    const { errors } = await PARTS[name]();
    check(`${name}: no console errors`, errors.length === 0, [...new Set(errors)].slice(0, 2).join(' | '));
  } catch (e) {
    check(`${name}: played`, false, String(e.message ?? e).split('\n')[0]);
  }
  await open?.close().catch(() => {});
  open = null;
}
await browser.close();
process.exit(finish());
