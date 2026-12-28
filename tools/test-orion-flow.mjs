// ORION's walking frame as a player meets it (DECISIONS D-65), in the real ship with real keys: followed, stood still
// in front of, walked away from, turned back to, and run past, from the Med Bay to Life Support; and followed through
// the blackout. In every frame it has to be there and awake, clear of the walls and furniture, and to have walked where
// it is: put down farther on it may be, but only where the player could not see it go or come. At the end it stands
// beside the thing, turned to them. Its rules on their own, over the whole ship, are tools/test-orion.mjs's, and its
// walk tools/test-orion-walk.mjs's.
// Then the destination marker: away for 45 seconds on one objective (30 in the run), up over 3, showing the metres,
// and away again the moment the objective changes. This part takes that long: it is the wait that is tested.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-orion-flow.mjs [--part=lit|dark|talk|marker] [--film=docs/screens/orion/orion.webm] [--tier=low] [--size=960x540]
//
// --film records the canvas while it walks (the lit part). CDP=... uses a browser already running. On a machine without a
// graphics card: SLOW=3 and a small --size; at a few frames a second nobody, ORION included, walks well.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { MARKER, ORION, PLAYER } from '../src/content/tuning.ts';
import { board, checker, openBrowser } from './lib/browser.mjs';
import { player } from './lib/player.mjs';

const opt = (name, d) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? d;
const PART = opt('part', null);
const FILM = opt('film', null);
const TIER = opt('tier', FILM ? 'high' : 'low');
const [W, H] = opt('size', FILM ? '1280x720' : '960x540').split('x').map(Number);
const { check, finish } = checker();
const browser = await openBrowser();
const near = (n, digits = 1) => Number(n.toFixed(digits));

/** Writes down, every frame, where ORION and the player are, and whether they could see it. */
const watch = (page) =>
  page.evaluate((VIEW) => {
    const S = window.__DEBUG__.engine.getCurrentScene();
    const { orion } = window.__DEBUG__.flow.director;
    const { gait, mind, nav } = orion;
    const log = (window.__log = []);
    let slips = mind.slips;
    S.addFrameHook((_elapsed, dt) => {
      const p = S.player.rig.position;
      const off = Math.atan2(-(gait.x - p.x), -(gait.z - p.z)) - S.player.yaw;
      log.push({
        t: (log[log.length - 1]?.t ?? 0) + dt, dt, x: gait.x, z: gait.z, yaw: gait.yaw, here: orion.here, awake: mind.awake, state: mind.state, mode: mind.mode, ahead: mind.ahead, slipped: mind.slips > slips,
        gap: nav.gapAt(gait.x, gait.z), px: p.x, pz: p.z, pyaw: S.player.yaw, light: orion.fixture.intensity,
        seen: !mind.blind(gait.x, gait.z) && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < VIEW,
      });
      ({ slips } = mind);
    });
  }, 0.9);
const mark = (page) => page.evaluate(() => window.__log.length);
const since = (page, from) => page.evaluate((from) => window.__log.slice(from), from);

const apart = (f) => Math.hypot(f.x - f.px, f.z - f.pz);
/** How far off facing the player it is, in radians: it reads the same from either broad face. */
const facing = (f) => {
  const off = Math.atan2(-(f.px - f.x), -(f.pz - f.z)) - f.yaw;
  return Math.abs(off - Math.PI * Math.round(off / Math.PI));
};

/** What must hold in every frame of it, whatever the player does. */
function always(where, frames) {
  const up = frames.filter((f) => f.t > frames[0].t + 1.2);
  check(`${where}: it is there and awake in every one of ${up.length} frames`, up.length > 60 && up.every((f) => f.here && f.awake === 1));
  let fastest = 0;
  const shown = [];
  for (let i = 1; i < up.length; i++) {
    if (up[i].slipped) {
      if (up[i].seen || up[i - 1].seen) shown.push(up[i].t);
    } else if (up[i].dt > 0.001) fastest = Math.max(fastest, Math.hypot(up[i].x - up[i - 1].x, up[i].z - up[i - 1].z) / up[i].dt);
  }
  check(`${where}: it walks everywhere the player can see it go`, fastest < ORION.SPEED_RUN * 1.15 && shown.length === 0, `${near(fastest)} m/s at the most; put down out of sight ${up.filter((f) => f.slipped).length} times${shown.length ? `, seen at ${shown.map((t) => near(t))} s` : ''}`);
  const tight = Math.min(...up.map((f) => f.gap));
  check(`${where}: clear of the walls and everything that stands about`, tight > 0.45, `${near(tight, 2)} m from its middle at the least; it is 0.45 to the end of its axle`);
  const touching = up.filter((f) => apart(f) < 0.45).length;
  check(`${where}: it is not in the player's face`, touching < up.length * 0.02, `${touching} frames within 0.45 m`);
}

async function lit() {
  const { page, errors } = await board(browser.context, { beat: 'loop', tier: TIER, width: W, height: H });
  const play = player(page, { width: W, height: H });
  await watch(page);
  await play.capture();
  if (FILM) {
    await page.evaluate(() => {
      const canvas = document.querySelector('#app canvas, canvas');
      const rec = (window.__rec = new MediaRecorder(canvas.captureStream(30), { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 2_600_000 }));
      rec.parts = [];
      rec.ondataavailable = (e) => rec.parts.push(e.data);
      rec.start(500);
    });
  }
  const goal = (await play.state()).stand;
  const way = await play.wayTo(goal[0], goal[1]);
  check('there is a way from the Med Bay to Life Support', way !== null);
  /** Along the way to the objective, until `done`; with Shift down if `run`. */
  const follow = async (done, run = false) => {
    const left = (await play.wayTo(goal[0], goal[1])) ?? [];
    if (run) await page.keyboard.down('ShiftLeft');
    try {
      for (const [x, z] of left) {
        await play.walkTo(x, z, 0.4, 30, done);
        if (await done()) break;
      }
    } finally {
      if (run) await page.keyboard.up('ShiftLeft');
    }
  };
  const walked = async (from) => {
    const [a, b] = await page.evaluate((from) => [window.__log[from], window.__log[window.__log.length - 1]], from);
    return Math.hypot(a.px - b.px, a.pz - b.pz);
  };

  // Behind it: it keeps ahead, on the way.
  let from = await mark(page);
  await follow(async () => (await walked(from)) > 13);
  let f = await since(page, from);
  const led = f.filter((x) => x.t > f[0].t + 1.5);
  const ahead = led.map((x) => (x.x - x.px) * -Math.sin(x.pyaw) + (x.z - x.pz) * -Math.cos(x.pyaw));
  check('followed, it keeps ahead of the player', ahead.filter((n) => n > 0).length > led.length * 0.85, `ahead in ${near((100 * ahead.filter((n) => n > 0).length) / led.length, 0)} % of ${led.length} frames`);
  const usual = [...led.map(apart)].sort((a, b) => a - b)[Math.floor(led.length / 2)];
  check('about four metres ahead', usual > 2.4 && usual < 5.6, `${near(usual)} m, as a rule`);

  // Standing still: it stands too, and turns to them.
  from = await mark(page);
  await play.pass(3.6);
  f = (await since(page, from)).slice(-20);
  const still = Math.hypot(f[0].x - f[f.length - 1].x, f[0].z - f[f.length - 1].z);
  check('stood still behind, it stops and turns to them', still < 0.05 && facing(f[f.length - 1]) < 0.4 && apart(f[f.length - 1]) < ORION.LEASH_FAR, `${near(apart(f[f.length - 1]))} m off, ${near((facing(f[f.length - 1]) * 180) / Math.PI, 0)}° from facing them`);

  // The other way, back where they came from: it lets them, and stays where it can see them, turned their way.
  from = await mark(page);
  const start = (await since(page, 0))[0];
  const back = await play.wayTo(start.px, start.pz);
  for (const [x, z] of back ?? []) {
    if ((await walked(from)) > 9) break;
    await play.walkTo(x, z, 0.5);
  }
  const away = await play.state();
  await play.pass(3);
  f = await since(page, from);
  const last = f[f.length - 1];
  const sees = await page.evaluate(() => { const { orion, scene } = window.__DEBUG__.flow.director; const p = scene.player.rig.position; return orion.nav.sees(orion.gait.x, orion.gait.z, p.x, p.z); });
  // Out of its sight or too far for it, it has come back to them; otherwise it is where it was, waiting.
  check('walked away from, it does not leave: it waits in sight of them, or comes back to them', f.every((x) => apart(x) < 16) && sees && ((last.state === 'wait' && facing(last) < 0.6) || apart(last) < ORION.LEASH_FAR), `${near(Math.max(...f.map(apart)))} m apart at the most, ${near(apart(last))} m once they stop at ${near(away.x)}, ${near(away.z)}; ${last.state}, in sight: ${sees}`);

  // Turned back: it takes the lead again.
  from = await mark(page);
  await follow(async () => (await walked(from)) > 9);
  f = (await since(page, from)).slice(-30);
  check('turned back to, it leads again', f.filter((x) => (x.x - x.px) * -Math.sin(x.pyaw) + (x.z - x.pz) * -Math.cos(x.pyaw) > 0.5).length > 15, `${near(apart(f[f.length - 1]))} m off, ${f[f.length - 1].state}`);

  // Run past it: it is in front again before long.
  from = await mark(page);
  await follow(async () => (await walked(from)) > 17, true);
  f = await since(page, from);
  const ran = Math.max(...f.slice(5).map((x, i) => (x.dt > 0.001 ? Math.hypot(x.px - f[i + 4].px, x.pz - f[i + 4].pz) / x.dt : 0)));
  check('run at and past, it keeps up', f.every((x) => apart(x) < ORION.LEASH_FAR + 5) && ran > PLAYER.WALK_SPEED, `${near(Math.max(...f.map(apart)))} m apart at the most, the player at up to ${near(Math.min(ran, 9))} m/s`);

  await play.toObjective();
  await play.pass(5.2);
  f = (await since(page, 0)).slice(-1);
  const target = (await play.state()).target;
  check('at the objective it stands beside it, and turns to the player', f[0].state === 'park' && Math.hypot(f[0].x - target[0], f[0].z - target[2]) < ORION.STOP_FAR + 1.6 && facing(f[0]) < ORION.GLANCE_ANGLE + 0.1, `${near(Math.hypot(f[0].x - target[0], f[0].z - target[2]))} m from it, ${f[0].state}`);
  always('lit', await since(page, 0));

  if (FILM) {
    const film = await page.evaluate(async () => {
      const rec = window.__rec;
      const done = new Promise((r) => (rec.onstop = r));
      rec.stop();
      await done;
      const bytes = new Uint8Array(await new Blob(rec.parts).arrayBuffer());
      let text = '';
      for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(text);
    });
    mkdirSync(dirname(FILM), { recursive: true });
    writeFileSync(FILM, Buffer.from(film, 'base64'));
    console.log(`filmed ${FILM}, ${(Buffer.from(film, 'base64').length / 1048576).toFixed(1)} MB`);
  }
  check('lit: no console errors', errors.length === 0, [...new Set(errors)].slice(0, 2).join(' | '));
  await page.close();
}

async function dark() {
  const { page, errors } = await board(browser.context, { beat: 'console', tier: TIER, width: W, height: H });
  const play = player(page, { width: W, height: H });
  await watch(page);
  await play.capture();
  await play.toObjective();
  await play.pass(1.5);
  const f = await since(page, 0);
  always('in the blackout', f);
  const lamp = f.slice(Math.floor(f.length / 3)).map((x) => x.light);
  check('in the blackout its lamp is lit all the way', Math.min(...lamp) > ORION.LIGHT.STRENGTH * 0.4, `${near(Math.min(...lamp))} at the least, of ${ORION.LIGHT.STRENGTH}; it dips as it waits`);
  check('and it brings them to the power board', f[f.length - 1].state === 'park' && /power/i.test((await play.state()).prompt ?? ''), `${f[f.length - 1].state}, "${(await play.state()).prompt}"`);
  check('in the blackout: no console errors', errors.length === 0, [...new Set(errors)].slice(0, 2).join(' | '));
  await page.close();
}

/** E on it: it stops, stands facing them and can be spoken to; told to stay, it stays, and asked to lead, it leads. */
async function talk() {
  const { page, errors } = await board(browser.context, { beat: 'loop', tier: TIER, width: W, height: H });
  const play = player(page, { width: W, height: H });
  await watch(page);
  await play.capture();
  const at = () =>
    page.evaluate(() => {
      const { orion, scene } = window.__DEBUG__.flow.director;
      const { gait, mind, nav } = orion;
      const p = scene.player.rig.position;
      return { x: gait.x, z: gait.z, still: gait.still, mode: mind.mode, stayed: mind.stayed, far: Math.hypot(gait.x - p.x, gait.z - p.z), sees: nav.sees(gait.x, gait.z, p.x, p.z) };
    });
  /** Stops where it is in sight, as far off as it waits, looks at it and presses E. */
  const hail = async () => {
    let from = 0;
    for (let i = 0; i < 5; i++) {
      let o = await at();
      if (!o.sees || o.far > ORION.TALK_FAR - 0.5) await play.goTo(o.x, o.z, 4.5);
      await play.pass(1.3);
      o = await at();
      await play.aim(o.x, 1.15, o.z);
      if (await play.until('the prompt to talk to it', (v) => /ORION/.test(v.prompt ?? ''), 2).then(() => true, () => false)) {
        from = o.far;
        break;
      }
    }
    await play.press('KeyE');
    return { ...(await play.until('something to say to it', (v) => v.talk.length > 0, 14)), from };
  };
  const choose = async (label) => {
    const { talk: rows } = await play.state();
    const n = rows.findIndex((r) => label.test(r));
    // Read first: a key pressed the moment they come up is taken for one left over from the line before.
    await page.waitForTimeout(400);
    await play.press(`Digit${n + 1}`);
    await play.until('the talk to be over', (v) => v.talk.length === 0 && v.free, 40);
  };
  await play.pass(1.6);
  const card = await hail();
  const o = (await since(page, 0)).at(-1);
  check('stopped, and looking at it where it waits: E, and it stands turned to them with something to ask', (await at()).still && facing(o) < 0.35 && card.talk.length === 3, `from ${near(card.from)} m: ${card.talk.join(' / ')}`);
  await choose(/Stay here/);
  const from = await at();
  const goal = (await play.state()).stand;
  await play.goTo(-15.2, 40, 0.8);
  await play.pass(1.5);
  const kept = await at();
  // They go close by it on their way: it may take a step aside for them.
  check('told to stay, it stays', kept.stayed && Math.hypot(kept.x - from.x, kept.z - from.z) < 2.2, `moved ${near(Math.hypot(kept.x - from.x, kept.z - from.z), 2)} m`);
  await hail();
  await choose(/Lead me there/);
  await play.pass(1.5);
  await play.goTo(goal[0], goal[1], 0.5);
  await play.pass(1.5);
  check('asked to lead, it leads there', (await since(page, 0)).at(-1).state === 'park', (await since(page, 0)).at(-1).state);
  check('talking to it: no console errors', errors.length === 0, [...new Set(errors)].slice(0, 2).join(' | '));
  await page.close();
}

/** One objective, stood in front of and not reached: when its marker comes up, and that it goes when the objective does. */
async function marker(beat, after, next) {
  const { page, errors } = await board(browser.context, { beat, tier: 'low', width: 800, height: 450 });
  const seen = await page.evaluate(async ({ after, fade }) => {
    const S = window.__DEBUG__.engine.getCurrentScene();
    const { director } = window.__DEBUG__.flow;
    const { marker } = director;
    // By its own count of how long this objective has stood: the first one had stood a moment before this looked.
    const log = [];
    return new Promise((done) => {
      const off = S.addFrameHook(() => {
        if (!marker.has) return;
        const [t, k] = [marker.stood, marker.level];
        // Another objective since: from the beginning.
        if (log.length && t < log[log.length - 1][0]) log.length = 0;
        log.push([t, k]);
        if (k < 1 && t < after + fade + 8) return;
        off();
        const el = document.querySelector('.destination-marker');
        const box = el.querySelector('i').getBoundingClientRect();
        done({ first: log.find(([, k]) => k > 0)?.[0] ?? null, full: k >= 1 ? t : null, opacity: Number(el.style.opacity), words: el.textContent.trim(), at: [Math.round(box.left), Math.round(box.top)], inside: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight });
      });
    });
  }, { after, fade: MARKER.FADE });
  check(`${beat}: the marker stays away for ${after} s`, seen.first !== null && Math.abs(seen.first - after) < 0.4, `first seen after ${seen.first === null ? 'never' : near(seen.first)} s`);
  check(`${beat}: then comes up over ${MARKER.FADE} s`, seen.full !== null && Math.abs(seen.full - seen.first - MARKER.FADE) < 0.4 && seen.opacity > 0.95, `all there ${near((seen.full ?? 0) - (seen.first ?? 0))} s later`);
  check(`${beat}: with the metres to it, on the screen`, /^\d+ m$/.test(seen.words) && seen.inside, `"${seen.words}" at ${seen.at}`);
  if (next) {
    const gone = await page.evaluate(async (next) => {
      const { director } = window.__DEBUG__.flow;
      director.setBeat(next);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return { level: director.marker.level, opacity: Number(document.querySelector('.destination-marker').style.opacity) };
    }, next);
    check(`${beat}: and it is gone again with the objective`, gone.level === 0 && gone.opacity === 0, JSON.stringify(gone));
  }
  const arrows = await page.evaluate(() => document.querySelectorAll('.objective-arrow, .edge-chevron, .guide-trail').length + (window.__DEBUG__.engine.getCurrentScene().scene.getObjectByName('guide-trail') ? 1 : 0));
  check(`${beat}: no arrow of the old kind is left`, arrows === 0);
  check(`${beat}: no console errors`, errors.length === 0, [...new Set(errors)].slice(0, 2).join(' | '));
  await page.close();
}

const parts = { lit: () => lit(), dark: () => dark(), talk: () => talk(), marker: () => Promise.all([marker('doorA', MARKER.AFTER, 'bypassA'), marker('run', MARKER.AFTER_RUN, null)]) };
for (const [name, run] of Object.entries(parts)) {
  if (PART && PART !== name) continue;
  await run().catch((e) => check(`${name}: ran to its end`, false, String(e.message).split('\n')[0]));
}
await browser.close();
process.exit(finish());
