// Talking to people (src/ui/Conversation.ts, src/ship/story/talk.ts and framing.ts), in the running game on a clock of
// the test's own (tools/lib/clock.mjs), with real keys and a real mouse.
//
//   words      what can be said, and what is answered: how long it is, and what the prologue's three are (no page)
//   crew       the prologue's three: the eye, the line, three things to say, one reply; and leaving
//   keys       every way of moving to a line and of saying it, and what does nothing
//   robots     SWEEP-3, BREW, HAUL-9, MEND and ORION
//   anchorage  Brask, three things at a time, with what they take on their tags; Teo
//   calm       the same under reduced motion
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-talk.mjs [part ...]
//
// The parts do not depend on each other, so a slow machine can run them side by side.
import { chromium } from 'playwright';
import { takeClock } from './lib/clock.mjs';
import { checks } from './lib/ts-hooks.mjs';

const { STRINGS, t, wordCount } = await import('../src/content/strings.ts');
const { BINDINGS } = await import('../src/content/controls.ts');
const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const only = process.argv.slice(2);
const { check, done } = checks();
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});

/** Aboard at a beat, the first prompts out of the way, the clock held, and hands on the page. */
async function aboard(beat, { reduced = false } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(takeClock, { until: null, only: null });
  // Several of these run side by side: each is the window in front, as far as it knows.
  await page.addInitScript(() => (document.hasFocus = () => true));
  await page.goto(`${BASE}?beat=${beat}&tier=low&seed=7&coach=off`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__DEBUG__?.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning(), null, { timeout: 240000, polling: 200 });
  await page.evaluate(() => {
    window.__clock.hold();
    const { flow, engine, audio } = window.__DEBUG__;
    const d = flow.director;
    d.tutorial?.dispose();
    d.tutorial = null;
    const scene = engine.getCurrentScene();
    const ticks = { hover: 0 };
    const hover = audio.playHover.bind(audio);
    audio.playHover = () => (ticks.hover++, hover());
    const V = (x, y, z) => scene.camera.position.clone().set(x, y, z);
    window.T = {
      d, scene, ship: scene.ship, ticks,
      async run(seconds, each) {
        for (let i = Math.round(seconds * 60); i > 0; i--) {
          await window.__clock.step(1, 1000 / 60, false);
          if (each?.() === false) return;
        }
      },
      /** Stands the player by somebody, `off` metres from them, or as near to there round them as there is room, looking at them. */
      by(face, dx, dz) {
        const at = face(V(0, 0, 0));
        const far = Math.hypot(dx, dz);
        const p = { eye: 1.7, pitch: 0 };
        for (const turn of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2]) {
          p.yaw = Math.atan2(dx, dz) + turn;
          p.x = at.x + far * Math.sin(p.yaw);
          p.z = at.z + far * Math.cos(p.yaw);
          d.standAt(p);
          if (scene.player.fits(p.x, p.z)) break;
        }
        if (!scene.player.fits(p.x, p.z)) throw new Error(`nobody can stand near ${(at.x + dx).toFixed(2)}, ${(at.z + dz).toFixed(2)}`);
        d.orion.lastX = p.x;
        d.orion.lastZ = p.z;
        return d.pose();
      },
      rows: () => [...document.querySelectorAll('.talk-answer:not(.leaving)')],
      /** What is on the screen: the caption, the lines, which is lit, and whatever of the game's own display can be seen. */
      see() {
        const shown = (el) => el && Number(getComputedStyle(el).opacity) > 0.05 && getComputedStyle(el).visibility !== 'hidden' && el.getClientRects().length > 0;
        const rows = T.rows();
        return {
          caption: document.querySelector('#cinematic-caption.visible')?.textContent ?? '',
          says: rows.map((r) => r.querySelector('.talk-words').textContent),
          tags: rows.map((r) => r.querySelector('.talk-tag')?.textContent ?? null),
          barred: rows.map((r) => r.getAttribute('aria-disabled') === 'true'),
          lit: rows.findIndex((r) => r.classList.contains('on')),
          open: document.body.classList.contains('talking'),
          hud: ['.hud-left', '#status-bar', '#minimap', '#crosshair', '#interact-prompt.visible', '.look-prompt.visible', '.sound-button'].filter((s) => shown(document.querySelector(s))),
          pose: d.pose(), fov: scene.camera.fov, free: d.free, enabled: scene.player.enabled,
        };
      },
      /** Runs until there is something to say, or it is over. */
      async asked(most = 12) {
        await T.run(3, () => !document.body.classList.contains('talking'));
        await T.run(most, () => T.rows().length === 0 && document.body.classList.contains('talking'));
        await T.run(0.4);
        await new Promise((go) => setTimeout(go, 320));
        return T.see();
      },
      /** Runs until nothing is left of it. */
      async over(most = 20) {
        await T.run(most, () => document.body.classList.contains('talking') || !d.free);
        return T.see();
      },
      /** Somebody's face in the picture: where across it and up it, -1 to 1. */
      inPicture(face) {
        const p = face(V(0, 0, 0)).project(scene.camera);
        return [p.x, p.y, p.z];
      },
    };
  });
  return { page, errors };
}
const near = (a, b, by = 1e-3) => ['x', 'z', 'eye', 'yaw', 'pitch'].every((k) => Math.abs(a[k] - b[k]) < by);
const press = async (page, key) => {
  await page.keyboard.press(key);
  await page.evaluate(() => T.run(0.05));
};
/** A press that is far enough from the last thing to come up to have been meant. */
const say = async (page, key) => {
  await page.waitForTimeout(300);
  await press(page, key);
};

/** Where the player stands to talk to each of them, from where they are. */
const CREW = { carrow: [-1.8, -0.4], quill: [-1.5, -0.8], mbeki: [-1.5, -1.2] };
const ASKS = { carrow: ['you.carrow.kind', 'you.carrow.ask', 'you.carrow.joke'], quill: ['you.quill.kind', 'you.quill.ask', 'you.quill.joke'], mbeki: ['you.mbeki.kind', 'you.mbeki.ask', 'you.mbeki.joke'] };
const REPLIES = { carrow: ['carrow.kind', 'carrow.ask', 'carrow.joke'], quill: ['quill.kind', 'quill.ask', 'quill.joke'], mbeki: ['pro.mbeki.quiet', 'mbeki.ask', 'mbeki.joke'] };
const NAME = (who) => STRINGS[`name.${who}`];

const PARTS = {
  words() {
    const mine = Object.entries(STRINGS).filter(([key]) => key.startsWith('you.'));
    const long = mine.filter(([, v]) => wordCount(v) > 8);
    check(`nothing the player can say is more than eight words: ${mine.length} lines`, long.length === 0, long.map(([k, v]) => `${k}: ${v}`).join(' | '));
    for (const who of Object.keys(ASKS)) {
      check(`${NAME(who)} over the coffee: three things to say, each with a short answer of its own`, ASKS[who].every((k) => STRINGS[k]) && REPLIES[who].every((k) => wordCount(t(k)) <= 14) && new Set(REPLIES[who]).size === 3, REPLIES[who].map((k) => STRINGS[k]).join(' / '));
    }
    check('the controls list them: W, S and the arrows; E, Enter, Space and a click; 1 to 3; Esc', ['W', 'S', '↑', '↓', 'Mouse'].every((k) => BINDINGS.talkMove.keys.includes(k)) && ['E', 'Enter', 'Space', 'Click'].every((k) => BINDINGS.talkSay.keys.includes(k)) && BINDINGS.talkPick.keys.join('') === '123' && BINDINGS.talkLeave.keys.join() === 'Esc');
  },

  async crew() {
    const { page, errors } = await aboard('coffee');
    for (const [i, who] of Object.keys(CREW).entries()) {
      const start = await page.evaluate(async ([who, off]) => {
        T.face = (out) => T.d.cast.get(who).eye(out);
        const start = T.by(T.face, ...off);
        await T.run(0.3);
        return start;
      }, [who, CREW[who]]);
      // As a player does it: E, with the crosshair on them.
      const prompt = await page.evaluate(() => document.querySelector('#interact-prompt.visible')?.textContent ?? '');
      await press(page, 'KeyE');
      const way = await page.evaluate(async () => {
        // The eye on its way: how long it takes, and that it never jumps.
        const rows = [];
        let t = 0;
        await T.run(1.2, () => {
          t += 1 / 60;
          const p = T.d.pose();
          rows.push({ t, yaw: p.yaw, fov: T.scene.camera.fov });
        });
        const last = rows.at(-1);
        const there = rows.find((r) => Math.abs(r.yaw - last.yaw) < 0.01 && Math.abs(r.fov - last.fov) < 0.4);
        const jump = Math.max(...rows.slice(1).map((r, k) => Math.abs(r.yaw - rows[k].yaw)));
        return { there: there?.t ?? 9, jump, ...T.see(), at: T.inPicture(T.face) };
      });
      check(`${NAME(who)}: E, and their line is near the foot of the screen under their name`, prompt.toUpperCase().endsWith(NAME(who)) && way.open && way.caption === `${NAME(who)}: ${STRINGS[`pro.${who}`]}`, `${prompt}; ${way.caption}`);
      check(`${NAME(who)}: the eye is on them in half a second, a little to the left of the middle, and does not jump`, way.there > 0.25 && way.there < 0.75 && way.jump < 0.12 && way.at[0] < -0.12 && way.at[0] > -0.55 && Math.abs(way.at[1]) < 0.55, `${way.there.toFixed(2)} s, at ${way.at.slice(0, 2).map((v) => v.toFixed(2))}, lens ${way.fov.toFixed(0)}`);
      check(`${NAME(who)}: the player stands still, and the game’s own display is gone`, !way.enabled && !way.free && way.hud.length === 0, way.hud.join());
      const asked = await page.evaluate(() => T.asked());
      check(`${NAME(who)}: three things to say, the first of them lit, and the line still up`, JSON.stringify(asked.says) === JSON.stringify(ASKS[who].map((k) => STRINGS[k])) && asked.lit === 0 && asked.caption === way.caption, asked.says.join(' / '));
      // Left before anything was said: it can be had again.
      if (i === 0) {
        await say(page, 'Escape');
        const left = await page.evaluate(() => T.over(3));
        check('Esc leaves: the eye is back exactly where it was, the player has the game, and no menu is up', !left.open && left.free && left.enabled && near(left.pose, start) && left.fov === 62 && (await page.evaluate(() => document.querySelector('.panel-overlay.visible') === null)), JSON.stringify(left.pose));
        await page.evaluate(() => T.run(0.3));
        await press(page, 'KeyE');
        await page.evaluate(() => T.asked());
      }
      await say(page, `Digit${i + 1}`);
      const reply = await page.evaluate(async () => { await T.run(0.4); return T.see(); });
      check(`${NAME(who)}: and answers it`, reply.caption.endsWith(STRINGS[REPLIES[who][i]]) && reply.says.length === 0, reply.caption);
      const over = await page.evaluate(() => T.over());
      check(`${NAME(who)}: one exchange, and the eye goes back`, !over.open && over.free && near(over.pose, start) && over.fov === 62, JSON.stringify(over.pose));
      const again = await page.evaluate(async () => { await T.run(0.4); return document.querySelector('#interact-prompt.visible')?.textContent ?? ''; });
      check(`${NAME(who)}: once`, !again.toUpperCase().endsWith(NAME(who)), again);
    }
    check('no console error', errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.close();
  },

  async keys() {
    const { page, errors } = await aboard('coffee');
    const open = async () => {
      await page.evaluate(async () => {
        T.face = (out) => T.d.cast.get('quill').eye(out);
        T.d.chapterOf('coffee').spoken.delete('quill');
        T.by(T.face, -1.5, -0.8);
        await T.run(0.3);
        void T.d.chapterOf('coffee').chat('quill');
        await T.asked();
      });
      await page.waitForTimeout(300);
    };
    const lit = () => page.evaluate(() => [T.see().lit, T.ticks.hover]);
    const spoke = async () => page.evaluate(async () => { await T.run(0.3); const { caption } = T.see(); await T.over(); return caption; });

    await open();
    const [first, before] = await lit();
    const moves = [];
    for (const key of ['KeyS', 'ArrowDown', 'ArrowDown', 'KeyW', 'ArrowUp']) {
      await press(page, key);
      moves.push((await lit())[0]);
    }
    const [, after] = await lit();
    check('S and the down arrow go down, W and the up arrow up, round from the last to the first', first === 0 && moves.join() === '1,2,0,2,1', moves.join());
    check('each with a soft tick', after - before === 5, `${after - before}`);
    const style = await page.evaluate(async () => {
      await new Promise((go) => setTimeout(go, 400));
      const [a, b] = T.rows();
      const x = (el) => new DOMMatrix(getComputedStyle(el).transform).m41;
      const edge = (el) => getComputedStyle(el.querySelector('.talk-plate')).getPropertyValue('--edge');
      const right = T.rows().map((r) => r.getBoundingClientRect());
      return { slid: x(b) - x(a), edges: [edge(a), edge(b)], glow: getComputedStyle(b).filter, right: right.every((r) => r.left > innerWidth / 2 && r.right <= innerWidth), stacked: right.every((r, i) => i === 0 || r.top >= right[i - 1].bottom), tall: Math.min(...right.map((r) => r.height)), wide: Math.min(...right.map((r) => r.width)) };
    });
    check('the lit one is out to the left, and its edge amber', style.slid < -10 && style.edges[0] !== style.edges[1] && /217, 164, 65/.test(style.glow), JSON.stringify(style.edges));
    check('large, one under another, on the right of the screen', style.right && style.stacked && style.tall >= 60 && style.wide >= 280, `${style.wide.toFixed(0)} by ${style.tall.toFixed(0)} px`);
    const words = await page.evaluate(() => { const walk = document.createTreeWalker(document.getElementById('ui-root'), NodeFilter.SHOW_TEXT); const out = []; while (walk.nextNode()) { const el = walk.currentNode.parentElement; const s = getComputedStyle(el); let o = 1; for (let e = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); if (walk.currentNode.textContent.trim() && o > 0.05 && s.visibility !== 'hidden' && s.display !== 'none' && el.getClientRects().length) out.push(walk.currentNode.textContent.trim()); } return out; });
    check('no other words on the screen', words.every((w) => [NAME('quill'), STRINGS['pro.quill'], ...ASKS.quill.map((k) => STRINGS[k]), '1', '2', '3'].includes(w)), words.join(' | '));
    await page.keyboard.press('KeyE');
    check('E says the lit one', (await spoke()).endsWith(STRINGS['quill.ask']));

    for (const [key, n] of [['Enter', 0], ['Space', 0], ['Digit3', 2]]) {
      await open();
      await page.keyboard.press(key);
      const said = await spoke();
      check(`${key} says ${key === 'Digit3' ? 'the third' : 'the lit one'}`, said.endsWith(STRINGS[REPLIES.quill[n]]), said);
    }

    await open();
    const at = await page.evaluate(() => T.rows().map((r) => { const b = r.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }));
    await page.mouse.move(at[2][0] - 40, at[2][1]);
    await page.mouse.move(at[2][0], at[2][1], { steps: 3 });
    const over = (await lit())[0];
    await page.mouse.click(...at[2]);
    const clicked = await spoke();
    check('the mouse lights the one it is over, and a click says it', over === 2 && clicked.endsWith(STRINGS['quill.joke']), `${over}: ${clicked}`);

    // The key that opened it, still down, says nothing; nor does one that ended it open it again.
    await page.evaluate(async () => {
      T.d.chapterOf('coffee').spoken.delete('quill');
      T.by(T.face, -1.5, -0.8);
      await T.run(0.3);
    });
    await page.keyboard.down('KeyE');
    await page.evaluate(() => T.run(0.2));
    await page.evaluate(() => T.asked());
    for (let i = 0; i < 3; i++) await page.keyboard.down('KeyE');
    const holding = await page.evaluate(async () => { await T.run(0.2); return T.see(); });
    check('E held down from opening it says nothing', holding.says.length === 3, holding.caption);
    await page.keyboard.up('KeyE');
    await page.keyboard.down('KeyW');
    const p0 = await page.evaluate(() => T.see().pose);
    await page.evaluate(() => T.run(0.5));
    const p1 = await page.evaluate(() => T.see().pose);
    await page.keyboard.up('KeyW');
    check('and nobody walks anywhere', Math.hypot(p1.x - p0.x, p1.z - p0.z) < 0.02);
    for (const key of ['Tab', 'KeyO', 'KeyM', 'KeyH']) await page.keyboard.press(key);
    check('nor do the game’s other keys do anything', await page.evaluate(() => document.querySelector('.panel-overlay.visible') === null && T.rows().length === 3));
    await say(page, 'Digit1');
    // Read, and on with it.
    await page.evaluate(() => T.run(0.4));
    await page.waitForTimeout(320);
    await page.keyboard.press('Space');
    const hurried = await page.evaluate(async () => { let t = 0; await T.run(6, () => { t += 1 / 60; return document.body.classList.contains('talking'); }); return t; });
    check('a line that has been read can be gone on from', hurried < 0.2, `${hurried.toFixed(2)} s`);
    check('no console error', errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.close();
  },

  async robots() {
    const { page, errors } = await aboard('loop');
    const WHO = {
      sweep: { off: [-1.7, -0.6], says: ['you.sweep.long', 'you.sweep.saw', 'you.sweep.missed'], hello: 'sweep.hello' },
      brew: { off: [-0.4, -2.0], says: ['you.brew.one', 'you.brew.asleep'], hello: 'brew.hello' },
      haul: { off: [-1.6, -1.6], says: ['you.haul.why', 'you.haul.crate'], hello: 'haul.hello' },
      mend: { off: [1.7, -0.9], says: ['you.mend.quill', 'you.mend.others', 'you.mend.all'], hello: 'mend.hello' },
    };
    for (const [who, { off, says, hello }] of Object.entries(WHO)) {
      const start = await page.evaluate(async ([who, off]) => {
        const robot = T.ship.robots[who];
        if (who === 'haul') { window.__DEBUG__.gameState.setFlag('haul_free'); robot.free('free'); }
        T.face = (out) => robot.face(out);
        T.by(T.face, ...off);
        await T.run(0.5);
        const at = T.by(T.face, ...off);
        void T.d.helpers[who]();
        return at;
      }, [who, off]);
      const asked = await page.evaluate(async () => { const s = await T.asked(); return { ...s, at: T.inPicture(T.face) }; });
      check(`${NAME(who)}: seen, a little to the left, and has said its line`, asked.at[0] < -0.08 && asked.at[0] > -0.6 && Math.abs(asked.at[1]) < 0.7 && asked.caption.endsWith(STRINGS[hello]) && asked.hud.length === 0, `${asked.at.slice(0, 2).map((v) => v.toFixed(2))}: ${asked.caption}`);
      check(`${NAME(who)}: what can be said to it, three at the most`, JSON.stringify(asked.says) === JSON.stringify(says.map((k) => STRINGS[k])) && asked.says.length <= 3, asked.says.join(' / '));
      await say(page, 'Digit1');
      const next = await page.evaluate(() => T.asked());
      check(`${NAME(who)}: answered, and the rest is up, with a way out`, next.says.length === says.length && next.says.at(-1) === STRINGS['you.leave'], next.says.join(' / '));
      await say(page, `Digit${next.says.length}`);
      const over = await page.evaluate(() => T.over(6));
      check(`${NAME(who)}: left, and the eye is back where it was`, !over.open && over.free && near(over.pose, start, 0.02) && over.fov === 62, JSON.stringify(over.pose));
    }

    // ORION, from as far off as it can be spoken to.
    const orion = await page.evaluate(async () => {
      T.d.standAt({ x: -20.6, z: 43.8, eye: 1.7, yaw: -Math.PI / 2, pitch: 0 });
      T.d.orion.lastX = -20.6;
      T.d.orion.lastZ = 43.8;
      await T.run(3);
      const { gait } = T.d.orion;
      T.face = (out) => out.set(gait.x, 1.12, gait.z);
      const start = T.by(T.face, -3.6, 0.3);
      await T.run(0.6);
      void T.d.helpers.orion();
      const s = await T.asked();
      const facing = Math.atan2(-(start.x - gait.x), -(start.z - gait.z)) - gait.yaw;
      return { ...s, start, at: T.inPicture(T.face), turned: Math.abs(Math.atan(Math.tan(facing))) };
    });
    check('ORION: in the picture, turned to the player, with three things to say to it', orion.at[0] < -0.08 && orion.says.length === 3 && orion.turned < 0.45, `${orion.says.join(' / ')}; ${((orion.turned * 180) / Math.PI).toFixed(0)}° off`);
    await say(page, 'Digit2');
    const more = await page.evaluate(() => T.asked());
    check('ORION: after an answer, "Nothing. Carry on." is one of them', more.says.length === 3 && more.says.includes(STRINGS['you.orion.nothing']), more.says.join(' / '));
    await say(page, 'Digit1');
    const shown = await page.evaluate(async () => { const s = await T.over(6); await T.run(0.2); return { ...s, caption: T.see().caption }; });
    check('ORION: asked the way, it says how far, and the player is off', !shown.open && shown.free && /metres/.test(shown.caption), shown.caption);
    check('no console error', errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.close();
  },

  async anchorage() {
    const { page, errors } = await aboard('anchorage');
    const set = async (stats) => page.evaluate(async (stats) => {
      Object.assign(window.__DEBUG__.gameState.data.attributes, stats);
      void T.d.chapterOf('anchorage').bargain();
      return T.asked(20);
    }, stats);
    const first = await set({ insight: 1, persuasion: 1 });
    check('Brask: three things to say, and what one of them takes is on its tag', JSON.stringify(first.says) === JSON.stringify(['you.brask.insight', 'you.brask.backup', 'you.brask.deal'].map((k) => STRINGS[k])) && /^insight \d$/i.test(first.tags[0]) && first.tags[1] === null, first.says.map((s, i) => `${s}${first.tags[i] ? ` [${first.tags[i]}]` : ''}`).join(' / '));
    check('without enough of it, that one is not lit first, and cannot be said', first.barred.join() === 'true,false,false' && first.lit === 1);
    await say(page, 'Digit1');
    const still = await page.evaluate(() => T.see());
    check('said all the same, nothing comes of it', still.says.length === 3 && still.open);
    await say(page, 'Escape');
    check('nor can this one be left', (await page.evaluate(async () => { await T.run(0.5); return T.see(); })).says.length === 3);
    await say(page, 'Digit2');
    const second = await page.evaluate(() => T.asked());
    check('asked about the core, there are three more', JSON.stringify(second.says) === JSON.stringify(['you.brask.persuade', 'you.brask.why', 'you.brask.deal'].map((k) => STRINGS[k])) && /^persuasion \d$/i.test(second.tags[0]), second.says.join(' / '));
    await say(page, 'Digit2');
    const third = await page.evaluate(() => T.asked());
    check('and once her reasons are known, both stats have another chance', JSON.stringify(third.says) === JSON.stringify(['you.brask.persuade', 'you.brask.insight', 'you.brask.deal'].map((k) => STRINGS[k])), third.says.join(' / '));
    await say(page, 'Digit3');
    const teo = await page.evaluate(async () => { await T.run(16, () => T.rows().length !== 2); const s = await T.asked(); T.face = (out) => T.d.cast.get('teo').eye(out); return { ...s, at: T.inPicture(T.face), paid: window.__DEBUG__.gameState.data.story.paid }; });
    check('the deal is the whole core; and then Teo is there, with two things to say to them', teo.paid === 'whole' && JSON.stringify(teo.says) === JSON.stringify(['you.teo.line', 'you.teo.fine'].map((k) => STRINGS[k])) && teo.at[0] < 0.05 && teo.at[0] > -0.6, `${teo.says.join(' / ')}, at ${teo.at.slice(0, 2).map((v) => v.toFixed(2))}`);
    await say(page, 'Digit1');
    const map = await page.evaluate(async () => { await T.run(50, () => T.rows().length !== 2); return T.asked(); });
    check('and two more at the map', JSON.stringify(map.says) === JSON.stringify(['you.teo.come', 'you.teo.fast'].map((k) => STRINGS[k])), map.says.join(' / '));
    await say(page, 'Digit1');
    const end = await page.evaluate(() => T.over(20));
    check('after which the player has the game, through the ship’s own lens', end.free && end.fov === 62 && !end.open);
    const last = await page.evaluate(async () => {
      T.face = (out) => T.d.cast.get('teo').eye(out);
      const start = T.by(T.face, -0.6, 2.0);
      await T.run(0.4);
      return { start, prompt: document.querySelector('#interact-prompt.visible')?.textContent ?? '' };
    });
    await press(page, 'KeyE');
    const word = await page.evaluate(async () => { const s = await T.asked(); return { ...s, at: T.inPicture(T.face) }; });
    check('a last word with Teo is had the same way, with what was not said at the map', /Teo$/.test(last.prompt) && word.caption.endsWith(STRINGS['teo.again']) && word.says.join() === STRINGS['you.teo.fast'] && word.at[0] < -0.12, `${last.prompt}; ${word.says.join(' / ')}`);
    await say(page, 'Escape');
    const gone = await page.evaluate(() => T.over(3));
    check('and left', gone.free && !gone.open && near(gone.pose, last.start) && gone.fov === 62);
    check('no console error', errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.close();

    const rich = await aboard('anchorage');
    const got = await rich.page.evaluate(async () => {
      Object.assign(window.__DEBUG__.gameState.data.attributes, { insight: 6, persuasion: 6 });
      void T.d.chapterOf('anchorage').bargain();
      return T.asked(20);
    });
    await say(rich.page, 'Digit1');
    const half = await rich.page.evaluate(async () => { await T.run(9); return window.__DEBUG__.gameState.data.story.paid; });
    check('with enough insight it can be said, and half the core is the price', got.barred.join() === 'false,false,false' && got.lit === 0 && half === 'half', `${half}`);
    await rich.page.close();
  },

  async calm() {
    const { page, errors } = await aboard('coffee', { reduced: true });
    const seen = await page.evaluate(async () => {
      T.face = (out) => T.d.cast.get('carrow').eye(out);
      const start = T.by(T.face, -1.8, -0.4);
      await T.run(0.3);
      void T.d.chapterOf('coffee').chat('carrow');
      const yaws = new Set();
      await T.run(1, () => void yaws.add(T.d.pose().yaw.toFixed(2)));
      const s = await T.asked();
      const row = T.rows()[0];
      return { ...s, start, yaws: yaws.size, at: T.inPicture(T.face), moved: getComputedStyle(row).transform };
    });
    check('reduced motion: the eye is on them at once, and nothing slides', seen.yaws <= 2 && seen.at[0] < -0.1 && (seen.moved === 'none' || seen.moved === 'matrix(1, 0, 0, 1, 0, 0)'), `${seen.yaws} views, ${seen.moved}`);
    check('reduced motion: the same three things to say', seen.says.length === 3);
    await say(page, 'Digit1');
    const over = await page.evaluate(() => T.over());
    check('reduced motion: and back', over.free && near(over.pose, seen.start) && over.fov === 62);
    check('no console error', errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.close();
  },
};

for (const [name, run] of Object.entries(PARTS)) {
  if (only.length && !only.includes(name)) continue;
  try {
    await run();
  } catch (e) {
    check(`${name}: ran to its end`, false, String(e).split('\n').slice(0, 3).join(' '));
  }
}
await browser.close();
done();
