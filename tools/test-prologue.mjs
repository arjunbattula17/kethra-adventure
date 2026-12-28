// The prologue, on a clock of the test's own (tools/lib/clock.mjs), in the running game: every number the scenes are
// timed by is a number of game seconds, so a machine that draws two frames a second sees them all the same.
//
//   coffee   the coffee machine and its arrow, and the mug
//   hint     Carrow, to somebody who has stood about at the table
//   calm     the same machine under reduced motion
//   script   the strike as written: its lines, and the doors timed by them (no page)
//   doors    the lockdown in the ship: the shutters, their beacons, who is looked at, and no word of an objective
//   trapped  a player behind each of the shutters, and under one, as it comes down
//   way      the two sealed bulkheads, and the lights going out behind the player
//   under    everything the strike and passing out show was compiled before them
//   down     passing out, the look at the lever, the white, and 02:31
//   gently   the strike and passing out under reduced motion
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-prologue.mjs [part ...]
//
// The parts do not depend on each other, so a slow machine can run them side by side.
import { chromium } from 'playwright';
import { takeClock } from './lib/clock.mjs';
import { checks } from './lib/ts-hooks.mjs';

const { PROLOGUE, COFFEE_MACHINE, LOCKDOWN, PASSING_OUT } = await import('../src/content/tuning.ts');
const { STRINGS } = await import('../src/content/strings.ts');
const { strikeScript, bulkheadDown } = await import('../src/ship/story/strikeScript.ts');
const { COFFEE, ROUND_TABLE } = await import('../src/ship/interior/shipLayout.ts');
const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const only = process.argv.slice(2);
const { check, done } = checks();
const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
});

/** Aboard at the coffee, with the first prompts out of the way, the clock held, and a few hands on the page. */
async function aboard({ reduced = false } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(takeClock, { until: null, only: null });
  await page.goto(`${BASE}?beat=coffee&tier=low&seed=7&coach=off`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__DEBUG__?.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning(), null, { timeout: 240000, polling: 200 });
  await page.evaluate(() => {
    window.__clock.hold();
    const { flow, engine } = window.__DEBUG__;
    const d = flow.director;
    d.tutorial?.dispose();
    d.tutorial = null;
    const scene = engine.getCurrentScene();
    window.T = {
      d, scene, ship: scene.ship,
      /** Runs `seconds` of the game, undrawn, calling `each` after every frame, `fps` of them a second. */
      async run(seconds, each, fps = 60) {
        for (let i = Math.round(seconds * fps); i > 0; i--) {
          await window.__clock.step(1, 1000 / fps, false);
          if (each?.() === false) return;
        }
      },
      stand(x, z, tx, tz, pitch = 0) {
        d.standAt({ x, z, eye: 1.7, yaw: Math.atan2(x - tx, z - tz), pitch });
      },
      caption: () => (document.querySelector('#cinematic-caption.visible')?.textContent ?? ''),
      objective: () => window.__DEBUG__.gameState.data.objective,
    };
  });
  return { page, errors };
}

/** The lines of the crisis as they are to be said, in their order (the brief, 5.3). */
const CRISIS = [
  ['orion', 'Wait, wait. Something’s on every channel at once.'],
  ['orion', 'That’s not me steering. I swear that’s not me.'],
  ['orion', 'Doors are closing! I can’t stop them, I can’t...'],
  ['orion', 'Pods! Everyone to the pods, go, go!'],
  ['quill', 'The signal’s spiking, it’s right on top of us!'],
  ['mbeki', 'Pods are shielded! Move!'],
  ['carrow', 'Scout, come on, don’t be a hero!'],
  ['orion', 'Not you. I need you. Follow me.'],
  ['orion', 'No. No, no. This was open a second ago.'],
  ['orion', 'Other way. There’s another way. There has to be.'],
  ['orion', 'Power’s dropping everywhere. I’m losing... I’m losing the ship.'],
  ['orion', 'It’s sealed too. I’m sorry. I’m so sorry.'],
  ['orion', 'Stay with me. Stay... Scout? Scout!'],
  ['orion', 'Mayday, mayday. This is Wren. Anybody. Anybody at all.'],
];
const SAID = CRISIS.map(([who, line]) => `${who.toUpperCase()}: ${line}`);
/** Each bulkhead, and the opening it comes down in. */
const PORTAL = { spine: 'spineCorridor', staffRoom: 'staffRoom', survey: 'survey', crewQuarters: 'crewQuarters', watch: 'passCommons', electrical: 'commonsElec', port: 'commonsPort', aft: 'commonsAft' };
const DOORS = Object.keys(PORTAL);

/** Puts the strike back to its beginning, with the player at the machine; and hands for the lockdown on the page. */
async function readyToStrike(page) {
  await page.evaluate((PORTAL) => {
    window.PORTAL = PORTAL;
    const ids = Object.keys(PORTAL);
    const pro = T.d.chapterOf('coffee');
    const doors = T.ship.story.bulkheads;
    Object.assign(T, {
      pro, doors,
      gaps: () => Object.fromEntries(ids.map((id) => [id, doors.gap(id)])),
      down: () => Object.fromEntries(ids.map((id) => [id, doors.down(id)])),
      again() {
        pro.quiet();
        doors.clear();
        T.d.setBeat('coffee');
        T.stand(-4.62, 32.1, -9, 29);
        T.d.orion.station(-11.1, 25.3, 2.55);
        pro.strike();
      },
      /** The player walks to a place, a step a frame, through whatever is in the way. */
      toward(x, z, speed = 3.8, fps = 60) {
        const { position } = T.scene.player.rig;
        const far = Math.hypot(x - position.x, z - position.z);
        const step = Math.min(far, speed / fps);
        if (far < 1e-3) return true;
        position.x += ((x - position.x) / far) * step;
        position.z += ((z - position.z) / far) * step;
        T.scene.player.yaw = Math.atan2(position.x - x, position.z - z);
        return false;
      },
    });
  }, PORTAL);
}

const PARTS = {
  async script() {
    const { lines, closing, shut, over } = strikeScript();
    const words = (key) => STRINGS[key].split(/\s+/).length;
    check('the strike’s lines are the brief’s, in its order', lines.every((l, i) => l.who === CRISIS[i][0] && STRINGS[l.key] === CRISIS[i][1]) && lines.length === 8, lines.map((l) => l.key).join(' '));
    const rest = ['pro.orion.sealed.1', 'pro.orion.other', 'pro.orion.power', 'pro.orion.sealed.2', 'pro.orion.stay', 'pro.orion.mayday'];
    check('and so are the ones after it', rest.every((key, i) => STRINGS[key] === CRISIS[8 + i][1]));
    check('none of them more than twelve words', [...lines.map((l) => l.key), ...rest].every((key) => words(key) <= 12), `${Math.max(...[...lines.map((l) => l.key), ...rest].map(words))} at most`);
    check('one at a time', lines.every((l, i) => i === 0 || l.at >= lines[i - 1].at + lines[i - 1].seconds));
    check('the doors take twelve to fifteen seconds', shut - closing >= 12 && shut - closing <= 15, `${(shut - closing).toFixed(1)} s`);
    check('from "Doors are closing!" to the end of the crew’s last line', closing === lines[2].at && Math.abs(shut - (lines[6].at + lines[6].seconds)) < 1e-9);
    check('and "Follow me" comes after them', lines[7].at > shut && over === lines[7].at + lines[7].seconds);
    // Each door against the time the lines give it.
    const when = (id, down) => { for (let k = 0; k <= 1000; k++) if (bulkheadDown(id, k / 1000) >= down) return k / 1000; return Infinity; };
    let smooth = true;
    for (const id of DOORS) for (let k = 1; k <= 1000; k++) { const step = bulkheadDown(id, k / 1000) - bulkheadDown(id, (k - 1) / 1000); if (step < 0 || step > 0.0125) smooth = false; }
    check('every one of them comes down smoothly, never up, and is shut by the end', smooth && DOORS.every((id) => bulkheadDown(id, 1) === 1 && bulkheadDown(id, 0) === 0));
    const side = ['staffRoom', 'survey', 'crewQuarters'];
    const ways = ['watch', 'electrical', 'port', 'aft'];
    check('the side rooms first, then the ways out of the Commons', Math.max(...side.map((id) => when(id, 1))) < Math.min(...ways.map((id) => when(id, 1))) && Math.max(...side.map((id) => when(id, 0.01))) < Math.min(...ways.map((id) => when(id, 0.01))), DOORS.map((id) => `${id} ${when(id, 0.01)}-${when(id, 1)}`).join(', '));
    check('the crew’s own last of all', when('aft', 1) > Math.max(...ways.slice(0, 3).map((id) => when(id, 1))));
    const pace = (id) => { let most = 0; for (let k = 5; k <= 1000; k += 5) most = Math.max(most, ((bulkheadDown(id, k / 1000) - bulkheadDown(id, (k - 5) / 1000)) * 2.8) / (0.005 * (shut - closing))); return most; };
    const seenOnes = DOORS.filter((id) => id !== 'spine' && id !== 'aft');
    check('slowly: under forty centimetres a second, and the one the crew ran for under eighty', seenOnes.every((id) => pace(id) < 0.4) && pace('aft') < 0.8, [...seenOnes, 'aft'].map((id) => `${id} ${pace(id).toFixed(2)}`).join(', '));
  },

  async doors() {
    const { page, errors } = await aboard();
    await readyToStrike(page);
    const seen = await page.evaluate(async ({ closing, shut, over }) => {
      T.again();
      const { player } = T.scene;
      T.stand(-10.5, 27.6, -9, 29);
      const beams = T.scene.scene.getObjectByName('bulkhead-beams');
      const out = { captions: [], early: 0, objective: [], jump: 0, spin: 0, spinFor: 0, soft: true, solid: true, turned: {}, free: 0, frames: 0, least: 9 };
      let last = T.gaps();
      let was = '';
      let yaw = player.yaw;
      await T.run(over + 1.5, () => {
        const { t } = T.pro.lockdown;
        const now = T.gaps();
        const said = T.caption();
        out.frames++;
        if (T.d.free) out.free++;
        if (said && said !== was) out.captions.push([said, +t.toFixed(2)]);
        was = said || was;
        if (t < closing && Object.values(T.down()).some((v) => v > 0)) out.early++;
        const objective = T.objective();
        if (objective && out.objective.at(-1)?.[0] !== objective) out.objective.push([objective, +t.toFixed(2)]);
        for (const id in now) {
          out.jump = Math.max(out.jump, last[id] - now[id]);
          const box = T.doors.openings.find((o) => o.portal === PORTAL[id]).collider;
          if (now[id] > 1.95 && !box.isEmpty()) out.soft = false;
          if (now[id] < 1.85 && box.isEmpty()) out.solid = false;
        }
        if (t > closing + 0.1 && t < shut - 0.1) { out.spinFor++; if (beams.visible) out.spin++; }
        if (Math.abs(t - shut) < 0.03) out.atShut = T.down();
        if (Math.abs(t - (shut - 1)) < 0.03) out.before = T.down();
        const d = Math.abs(Math.atan2(Math.sin(player.yaw - yaw), Math.cos(player.yaw - yaw)));
        if (d > 1e-5) out.turned[was.split(':')[0]] = (out.turned[was.split(':')[0]] ?? 0) + d;
        out.most = Math.max(out.most ?? 0, d * 60);
        yaw = player.yaw;
        last = now;
      });
      out.shut = T.pro.lockdown.shut;
      out.beat = T.d.beat;
      out.spinsAfter = beams.visible;
      out.crew = ['quill', 'mbeki', 'carrow'].map((id) => T.d.cast.isHere(id));
      return out;
    }, strikeScript());
    check('the eight lines, one after another, as they are written', JSON.stringify(seen.captions.map(([c]) => c)) === JSON.stringify(SAID.slice(0, 8)), seen.captions.map(([c, t]) => `${t} ${c}`).join(' / '));
    check('no door moves before "Doors are closing!"', seen.early === 0);
    check('they are all still coming, or only just down, a second before the crew’s last word', Object.values(seen.before).some((v) => v < 1) && seen.before.aft < 0.9, JSON.stringify(seen.before));
    check('and every one is shut as it ends', Object.values(seen.atShut).every((v) => v > 0.985) && seen.shut, JSON.stringify(seen.atShut));
    check('none of them ever drops: each frame a little lower', seen.jump < 0.04, `${(seen.jump * 100).toFixed(1)} cm in a frame at most`);
    check('there is a way under until there is not', seen.soft && seen.solid);
    check('a light spins over them all that time, and not after', seen.spin === seen.spinFor && !seen.spinsAfter);
    check('no objective until the lines are over, and then "Follow ORION."', seen.objective.length === 1 && seen.objective[0][0] === 'Follow ORION.' && Math.abs(seen.objective[0][1] - strikeScript().over) < 0.05, JSON.stringify(seen.objective));
    check('the player has their feet all the while', seen.free === seen.frames, `${seen.free} of ${seen.frames}`);
    check('the view goes to whoever speaks, each of the crew in turn, and gently', ['QUILL', 'MBEKI', 'CARROW'].filter((who) => seen.turned[who] > 0.08).length >= 2 && seen.most < 2, `${JSON.stringify(seen.turned)}, ${seen.most.toFixed(2)} rad/s at most`);
    check('the crew are in their pods', seen.crew.every((here) => !here));
    check('no console error', errors.length === 0, errors.slice(0, 3).join(' | '));

    // Looking about for themselves: the view is theirs at once.
    const own = await page.evaluate(async () => {
      T.again();
      T.stand(-10.5, 27.6, -20, 20);
      const { player } = T.scene;
      const { glance } = T.pro.lockdown;
      await T.run(20, () => !glance.turning, 60);
      const before = glance.turning;
      await T.run(0.2, () => void (player.yaw += 0.02));
      const yaw = player.yaw;
      await T.run(0.5);
      return { before, after: glance.turning, drift: Math.abs(player.yaw - yaw) };
    });
    check('and gives way to somebody looking about for themselves', own.before && !own.after && own.drift < 1e-6, JSON.stringify(own));
    await page.close();
  },

  async trapped() {
    const { page, errors } = await aboard();
    await readyToStrike(page);
    // Where the player stands as the strike comes, and where out of it is; which doors have to wait for them.
    const PLACES = [
      { name: 'the hall aft', at: [-15.2, 40.5], out: [[-15.2, 34]], waits: ['aft'] },
      { name: 'the Med Bay', at: [-20.5, 44], out: [[-17, 44], [-15.2, 43.6], [-15.2, 34]], waits: ['aft'] },
      { name: 'the Watch Room’s passage', at: [-3.2, 8], out: [[-3.2, 14.5]], waits: ['watch'] },
      { name: 'the Electrical Room', at: [-30, 22], out: [[-23, 22]], waits: ['electrical'] },
      { name: 'the corridor before the Bridge', at: [-15.2, 1.6], out: [[-15.2, 7]], waits: ['spine', 'port'] },
      { name: 'the doorway itself', at: [-15.2, 36.1], out: [[-15.2, 33.5]], waits: ['aft'] },
    ];
    for (const place of PLACES) {
      const r = await page.evaluate(async ({ place: { at, out, waits }, over }) => {
        T.again();
        T.stand(at[0], at[1], -15, 24);
        T.d.orion.mind.place(at[0] + 0.4, at[1] - 0.4, 0);
        let least = 9;
        let blocked = false;
        const solid = (id) => !T.doors.openings.find(({ portal }) => portal === PORTAL[id]).collider.isEmpty();
        await T.run(over + 5, () => {
          for (const id of waits) least = Math.min(least, T.doors.gap(id));
          blocked ||= waits.some(solid);
        }, 30);
        const down = T.down();
        const others = Object.entries(down).filter(([id]) => !waits.includes(id)).every(([, v]) => v === 1);
        let k = 0;
        await T.run(8, () => { if (k < out.length && T.toward(out[k][0], out[k][1], 3.8, 60)) k++; });
        return { least, blocked, others, arrived: k === out.length, after: T.down() };
      }, { place, over: strikeScript().over });
      check(`${place.name}: the way out waits for them`, r.least >= 1.95 && !r.blocked, `${r.least.toFixed(2)} m at the least`);
      check(`${place.name}: and shuts behind them`, r.others && r.arrived && place.waits.every((id) => r.after[id] === 1), JSON.stringify(r.after));
    }
    check('no console error', errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.close();
  },

  async way() {
    const { page, errors } = await aboard();
    await readyToStrike(page);
    const seen = await page.evaluate(async ({ over, TABLE }) => {
      T.again();
      T.stand(-10.5, 27.6, -9, 29);
      await T.run(over + 0.1, null, 30);
      // But for the one over the table, which goes by the ship's light all along.
      const lamps = T.ship.kit.fixtures.filter((f) => ['commons', 'foreSpine'].includes(f.zone) && !f.own && !(f.x === TABLE.x && f.z === TABLE.z)).map((f) => [f, f.intensity]);
      const out = { captions: [], ahead: [], light: [], objective: new Set(), opened: false, stages: [], lines: {} };
      const way = T.pro.way;
      const path = { 'to-spine': [[-13.6, 21.5], [-15.2, 13], [-15.0, 7]], 'to-port': [[-15.3, 13.6], [-19.5, 14.8], [-22.4, 14.4]] };
      let leg = 0;
      let stage = '';
      let was = '';
      const tried = {};
      await T.run(75, () => {
        if (T.pro.under) return false;
        if (way.stage !== stage) { stage = way.stage; leg = 0; out.stages.push([stage, +T.pro.lockdown.t.toFixed(1), way.dark]); }
        const p = path[stage];
        if (p && leg < p.length && T.toward(p[leg][0], p[leg][1])) leg++;
        const { x, z } = T.scene.player.rig.position;
        const { gait } = T.d.orion;
        if (p && leg > 0 && leg < p.length) out.ahead.push(Math.hypot(gait.x - x, gait.z - z));
        const said = T.caption();
        if (said && said !== was) out.captions.push(said);
        was = said || was;
        out.objective.add(T.objective());
        if (Object.values(T.down()).some((v) => v < 1)) out.opened = true;
        // The panel says no, and only then does ORION.
        const crosses = T.scene.scene.getObjectByName('panel-crosses');
        if (crosses.visible && tried.cross === undefined) tried.cross = T.pro.lockdown.t;
        if (said.includes('No. No, no.') && tried.says === undefined) tried.says = T.pro.lockdown.t;
        const last = out.light.at(-1);
        if (!last || last[0] !== way.dark) out.light.push([way.dark, x, z, +T.pro.light.toFixed(2)]);
        return true;
      });
      out.tried = tried;
      out.objective = [...out.objective];
      out.dark = lamps.filter(([f]) => f.intensity > 0).length;
      out.of = lamps.length;
      out.mix = T.scene.power.level ?? null;
      out.lamp = T.d.orion.fixture.intensity;
      out.under = !!T.pro.under;
      T.pro.quiet();
      out.back = lamps.every(([f, i]) => f.intensity === i);
      return out;
    }, { over: strikeScript().over, TABLE: { x: ROUND_TABLE.x, z: ROUND_TABLE.z } });
    check('ORION’s lines on the way, in the order they are written', JSON.stringify(seen.captions.slice(-4)) === JSON.stringify(SAID.slice(8, 12)), seen.captions.join(' / '));
    check('to the one bulkhead, and then to the other', seen.stages.map(([s]) => s).join(' ') === 'to-spine spine to-port port', JSON.stringify(seen.stages));
    check('nothing opens', !seen.opened);
    check('the panel blinks red before ORION says so', seen.tried.cross > 0 && seen.tried.says > seen.tried.cross && seen.tried.says - seen.tried.cross < 1.2, JSON.stringify(seen.tried));
    check('one objective all the way', JSON.stringify(seen.objective.filter(Boolean)) === '["Follow ORION."]', JSON.stringify(seen.objective));
    const mean = seen.ahead.reduce((n, v) => n + v, 0) / seen.ahead.length;
    check('ORION keeps a few metres off, in sight', mean > 1.5 && mean < 7, `${mean.toFixed(1)} m on average`);
    check('the lights go a part at a time, each behind the player', seen.light.map(([n]) => n).join('') === '01234', JSON.stringify(seen.light));
    check('at the end every lamp of the Commons and the hall is out, and ORION’s own is lit', seen.dark === 0 && seen.of > 6 && seen.lamp > 0.5, `${seen.dark} of ${seen.of}, ORION ${seen.lamp.toFixed(1)}`);
    check('and passing out comes of it', seen.under);
    check('the lamps are as they were, once it is over', seen.back);
    check('no console error', errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.close();
  },

  async under() {
    const { page, errors } = await aboard();
    await readyToStrike(page);
    // A drawn frame at each turn of it: everything it shows was on the card before the player had their feet.
    const programs = await page.evaluate(async ({ closing, shut, over, P }) => {
      const { renderer } = window.__DEBUG__.engine;
      const count = async (n = 2) => { await window.__clock.step(n, 1000 / 60, true); return renderer.info.programs.length; };
      // The rest of the ship is made ready in the background as the game begins: once that is done.
      let was = 0;
      for (let k = 0; k < 40 && was !== renderer.info.programs.length; k++) {
        was = await count(1);
        await T.run(0.4, null, 30);
        await new Promise((go) => setTimeout(go, 150));
        await count(1);
      }
      const out = [await count(3)];
      T.again();
      T.stand(-9.8, 25.2, -15.2, 36);
      await T.run(closing + 3, null, 30);
      out.push(await count());
      await T.run(shut - closing - 3.5, null, 30);
      out.push(await count());
      await T.run(over - shut + 1, null, 30);
      T.stand(-23, 14.4, -25.2, 14);
      T.doors.panels.port.refuse();
      out.push(await count());
      void T.pro.collapse();
      await T.run(1);
      out.push(await count());
      await T.run(P.FLICKER - 1 - 2 / 60 + 0.1);
      out.push(await count());
      out.push(T.pro.under.showing);
      await T.run(20, () => T.d.beat !== 'wake', 30);
      return out;
    }, { ...strikeScript(), P: PASSING_OUT });
    check('nothing new is compiled from the mug to the look at the lever', programs[6] === 'memory' && new Set(programs.slice(0, 6)).size === 1, programs.join(' '));
    await page.close();
  },

  async down() {
    const { page, errors } = await aboard();
    await readyToStrike(page);
    const seen = await page.evaluate(async ({ over, P, UP }) => {
      T.again();
      await T.run(over + 0.1, null, 30);
      T.stand(-23, 14.4, -25.2, 14);
      T.d.setBeat('dark');
      const { audio } = window.__DEBUG__;
      void T.pro.collapse();
      const rows = [];
      let was = '';
      const captions = [];
      const u = T.d.stage.screen.fx.uniforms;
      let t = 0;
      const film = [];
      while (T.pro.under) {
        const { under } = T.pro;
        await T.run(1 / 60);
        t += 1 / 60;
        const said = T.caption();
        if (said && said !== was) captions.push([said, +t.toFixed(2)]);
        was = said || was;
        if (!T.pro.under) break;
        const { camera, player } = T.scene;
        rows.push({ t, show: under.showing, eye: camera.position.y, roll: camera.rotation.z, x: player.rig.position.x, z: player.rig.position.z, lids: u.uLids.value.x, fade: u.uFade.value, blur: u.uBlur.value, white: Number(under.wash.style.opacity || 0), hand: T.pro.memory.group.visible, alone: document.body.classList.contains('conducting') });
        if (t > 20) break;
      }
      const card = document.querySelector('.story-card')?.textContent ?? '';
      let time = '';
      let cover = 0;
      await T.run(3, () => { const c = document.querySelector('.story-card')?.textContent ?? ''; if (c.length > time.length) time = c; cover = Math.max(cover, Number(document.querySelector('.white-sky') ? getComputedStyle(document.querySelector('.white-sky')).opacity : 0)); });
      return { rows, captions, card, time, hears: audio.hearsUpTo(), upright: T.scene.camera.rotation.z, film, helm: true, flags: { ...window.__DEBUG__.gameState.data.story?.flags }, doors: T.down(), P, UP };
    }, { ...strikeScript(), P: PASSING_OUT, UP: PROLOGUE.WHITE_UP });
    const { rows } = seen;
    const at = (t) => rows.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
    check('ORION’s last two lines over it', JSON.stringify(seen.captions.map(([c]) => c)) === JSON.stringify(SAID.slice(12, 14)), JSON.stringify(seen.captions));
    check('the game’s own display is away for all of it', rows.every((r) => r.alone));
    check('the eye sinks: to the knees, and then to the deck', at(1).eye > 1.5 && Math.abs(at(PASSING_OUT.KNEEL + 0.3).eye - PASSING_OUT.KNEEL_EYE) < 0.12 && at(PASSING_OUT.FLOOR + 0.4).eye < 0.3, `${[1, PASSING_OUT.KNEEL + 0.3, PASSING_OUT.FLOOR + 0.4].map((t) => at(t).eye.toFixed(2)).join(', ')} m`);
    check('the view swims, and closes in', Math.max(...rows.slice(0, 240).map((r) => r.blur)) > 0.006 && at(PASSING_OUT.FLOOR + 1.8).lids < 0.4);
    const dark = rows.filter((r) => r.show === 'black');
    check('then black', dark.length > 60 && dark.every((r) => r.fade === 1 && r.white === 0), `${(dark.length / 60).toFixed(1)} s of it`);
    const flicker = rows.filter((r) => r.show === 'memory');
    check('one look, four tenths of a second long', Math.abs(flicker.length / 60 - 0.4) < 0.035 && flicker.at(-1).t - flicker[0].t < 0.42, `${(flicker.length / 60).toFixed(2)} s at ${flicker[0]?.t.toFixed(1)}`);
    check('out of focus, of the hand on the lever, on the Bridge', flicker.every((r) => r.hand && r.blur > 0.004 && r.fade === 0 && r.z < -8), JSON.stringify(flicker[3]));
    check('with black before it and after it', rows[rows.indexOf(flicker[0]) - 1].fade === 1 && rows[rows.indexOf(flicker.at(-1)) + 1].fade === 1);
    check('the clock says 02:14', STRINGS['pro.memory.clock'] === '02:14');
    const white = rows.filter((r) => r.white > 0);
    const steps = white.map((r, i) => r.white - (i ? white[i - 1].white : 0));
    const full = white.find((r) => r.white >= 0.999);
    check('the white is a fade: a second and more, and never a jump', full.t - white[0].t > 1.2 && Math.max(...steps) < 0.03 && Math.min(...steps) >= 0, `${(full.t - white[0].t).toFixed(1)} s, ${Math.max(...steps).toFixed(3)} a frame at most`);
    check('it is the only thing that brightens, but for the look', rows.every((r) => r.white === 0 || r.show === 'white'));
    check('then "02:31." on black', seen.time.includes('02:31'), seen.time);
    check('the picture is put back, the bulkheads with it', seen.upright === 0);
    check('no console error', errors.length === 0, errors.slice(0, 3).join(' | '));
    const woke = await page.evaluate(async () => {
      let shot = false;
      await T.run(60, () => { const s = window.__DEBUG__.engine.getCurrentScene(); if (s !== T.scene) shot = true; return T.d.beat !== 'wake'; }, 30);
      return { beat: T.d.beat, doors: Math.max(...Object.values(T.down())), held: T.ship.autos.held.size, shot };
    });
    check('and the story goes on to the waking, every bulkhead up', woke.beat === 'wake' && woke.doors === 0 && woke.held === 0 && woke.shot, JSON.stringify(woke));
    // And back once they are on their feet again, hours later.
    const later = await page.evaluate(async () => {
      await T.run(60, () => !(T.d.beat === 'console' && T.d.free), 30);
      return { beat: T.d.beat, free: T.d.free, alone: document.body.classList.contains('conducting') };
    });
    check('and is back when they wake', later.beat === 'console' && later.free && !later.alone, JSON.stringify(later));
    await page.close();
  },

  async gently() {
    const { page, errors } = await aboard({ reduced: true });
    await readyToStrike(page);
    const seen = await page.evaluate(async ({ over }) => {
      T.again();
      T.stand(-10.5, 27.6, -9, 29);
      const { player } = T.scene;
      const yaw = player.yaw;
      let tilt = 0;
      let turned = 0;
      await T.run(over + 0.1, () => { tilt = Math.max(tilt, Math.abs(player.heel.roll)); turned = Math.max(turned, Math.abs(player.yaw - yaw)); }, 30);
      const shut = T.pro.lockdown.shut;
      T.stand(-23, 14.4, -25.2, 14);
      T.d.setBeat('dark');
      void T.pro.collapse();
      let roll = 0;
      let double = 0;
      const u = T.d.stage.screen.fx.uniforms;
      const shows = new Set();
      while (T.pro.under) {
        shows.add(T.pro.under.showing);
        roll = Math.max(roll, Math.abs(T.scene.camera.rotation.z));
        double = Math.max(double, Math.abs(u.uDouble.value.x));
        await T.run(1 / 30, null, 30);
      }
      return { tilt, turned, shut, roll, double, shows: [...shows] };
    }, strikeScript());
    check('reduced motion: nothing turns or tilts the view', seen.turned === 0 && seen.tilt < 0.003 && seen.roll === 0 && seen.double === 0, JSON.stringify(seen));
    check('reduced motion: and it all still happens', seen.shut && ['eyes', 'black', 'memory', 'white'].every((show) => seen.shows.includes(show)), seen.shows.join(' '));
    check('no console error', errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.close();
  },

  async coffee() {
    const { page, errors } = await aboard();
    const objective = await page.evaluate(() => T.objective());
    check('the objective says where the coffee is', objective === 'Grab a coffee from the galley machine.', objective);
    const start = await page.evaluate(async () => {
      await T.run(0.5);
      const { coffee } = T.ship.table;
      const { camera } = T.scene;
      const at = (v) => v.clone().project(camera).toArray();
      const head = (id) => T.d.cast.get(id).object.position.clone().setY(1.2);
      return { machine: at(coffee.middle), mbeki: at(head('mbeki')), carrow: at(head('carrow')), arrow: coffee.arrow.visible };
    });
    const seen = ([x, y, z]) => Math.abs(x) < 0.97 && Math.abs(y) < 0.97 && z < 1;
    check('from where the player begins, the crew and the coffee machine are both in the picture', seen(start.machine) && seen(start.mbeki) && seen(start.carrow) && start.arrow, JSON.stringify(start));

    const arrow = await page.evaluate(async () => {
      const { coffee } = T.ship.table;
      const { arrow } = coffee;
      T.stand(-7.2, 30.9, -4.62, 33.2);
      await T.run(0.6);
      const ys = [];
      let facing = 0;
      await T.run(4, () => {
        ys.push(arrow.position.y);
        const eye = T.scene.camera.getWorldQuaternion(arrow.quaternion.clone());
        facing = Math.max(facing, eye.angleTo(arrow.quaternion));
      });
      arrow.geometry.computeBoundingBox();
      const box = arrow.geometry.boundingBox;
      // Touchdowns: the lowest points it comes to.
      let falls = 0;
      for (let i = 1; i < ys.length - 1; i++) if (ys[i] <= ys[i - 1] && ys[i] < ys[i + 1]) falls++;
      const glow = T.scene.scene.getObjectByName('coffee-glow');
      const steam = T.scene.scene.getObjectByName('coffee-steam');
      const up = steam.material.map.offset.y;
      await T.run(1);
      const mesh = { visible: arrow.visible, over: arrow.material.depthTest === false, tall: box.max.y - box.min.y, low: Math.min(...ys), high: Math.max(...ys), falls: falls / 4, facing, glow: glow.visible, steam: steam.visible, climbs: steam.material.map.offset.y !== up };
      // Looked away from; and with the status column, or a wall, in between.
      T.stand(-7.2, 30.9, -12, 27);
      await T.run(0.6);
      mesh.away = arrow.visible;
      T.stand(-15.2, 21.4, -4.62, 33.2);
      await T.run(0.6);
      mesh.behind = arrow.visible;
      T.stand(-3.2, 22, -4.62, 33.2);
      await T.run(0.6);
      mesh.across = arrow.visible;
      return mesh;
    });
    check('an arrow stands over the machine, drawn over everything', arrow.visible && arrow.over);
    check('about 0.2 m tall', arrow.tall > 0.19 && arrow.tall < 0.24, `${arrow.tall.toFixed(3)} m with its edge`);
    check('bouncing 6 cm, 1.5 times a second', Math.abs(arrow.high - arrow.low - 0.06) < 0.004 && Math.abs(arrow.falls - 1.5) < 0.3, `${((arrow.high - arrow.low) * 100).toFixed(1)} cm, ${arrow.falls} a second`);
    check('always turned to the eye', arrow.facing < 1e-3);
    check('the machine glows, and steams', arrow.glow && arrow.steam && arrow.climbs);
    check('no arrow looking the other way, nor through the status column', !arrow.away && !arrow.behind, JSON.stringify({ away: arrow.away, behind: arrow.behind }));
    check('and there it is again from across the room', arrow.across);

    const taken = await page.evaluate(async ({ stand }) => {
      T.stand(stand.x, stand.z, -4.62, 33.3, -0.25);
      await T.run(0.4);
      const offered = document.querySelector('.interact-prompt, #interact-prompt, .prompt')?.textContent ?? '';
      const before = T.ship.table.coffee.arrow.visible;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', key: 'e', bubbles: true }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', key: 'e', bubbles: true }));
      await T.run(0.05);
      const out = { offered, before, after: T.ship.table.coffee.arrow.visible, beat: T.d.beat };
      const mug = T.scene.scene.getObjectByName('own-mug');
      const eye = () => T.scene.camera.getWorldPosition(mug.position.clone());
      await T.run(0.6);
      out.hand = mug.position.distanceTo(eye());
      await T.run(1.6);
      out.dropped = !mug.visible;
      await T.run(3);
      out.still = T.ship.table.coffee.arrow.visible;
      return out;
    }, { stand: COFFEE.stand });
    check('E at the machine takes the mug: the strike begins, and the arrow goes at once', taken.beat === 'strike' && taken.before && !taken.after && !taken.still, JSON.stringify(taken));
    check('the mug comes up in the hand, and is dropped as the ship shakes', taken.hand < 0.7 && taken.dropped, `${taken.hand.toFixed(2)} m from the eye`);
    check('no console error', errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.close();

  },

  async hint() {
    const { page, errors } = await aboard();
    const hint = await page.evaluate(async ({ table }) => {
      const words = 'Machine’s over there, Scout.';
      T.stand(-4, 20, -1.5, 21);
      await T.run(8, null, 20);
      const far = T.caption().includes(words);
      T.stand(table.x - 2.2, table.z + 1, table.x, table.z);
      let at = null;
      let t = 0;
      await T.run(9, () => {
        t += 1 / 60;
        if (at === null && T.caption().includes(words)) at = t;
      });
      const said = T.caption();
      const pose = T.d.cast.get('carrow').poseName;
      await T.run(6, null, 20);
      let again = false;
      await T.run(10, () => void (again ||= T.caption().includes(words)), 20);
      return { far, at, said, pose, again, back: T.d.cast.get('carrow').poseName };
    }, { table: ROUND_TABLE });
    check('Carrow says where it is after six seconds at the table, and not before', !hint.far && Math.abs(hint.at - PROLOGUE.HINT_AFTER) < 0.3, `${hint.at?.toFixed(1)} s: ${hint.said}`);
    check('in her own words, pointing at it', hint.said.endsWith(STRINGS['pro.carrow.machine']) && hint.pose === 'point', hint.pose);
    check('once', !hint.again && hint.back === 'mug');
    check('no console error', errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.close();
  },

  async calm() {
    const calm = await aboard({ reduced: true });
    const still = await calm.page.evaluate(async () => {
      const { arrow } = T.ship.table.coffee;
      T.stand(-7.2, 30.9, -4.62, 33.2);
      await T.run(0.6);
      const ys = [];
      await T.run(1.5, () => void ys.push(arrow.position.y));
      return { up: arrow.visible, moved: Math.max(...ys) - Math.min(...ys) };
    });
    check('reduced motion: the arrow is there and does not bounce', still.up && still.moved === 0);
    await calm.page.close();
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
