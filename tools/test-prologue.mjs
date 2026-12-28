// The prologue, on a clock of the test's own (tools/lib/clock.mjs), in the running game: every number the scenes are
// timed by is a number of game seconds, so a machine that draws two frames a second sees them all the same.
//
//   coffee   the coffee machine and its arrow, and the mug
//   hint     Carrow, to somebody who has stood about at the table
//   calm     the same machine under reduced motion
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-prologue.mjs [part ...]
//
// The parts do not depend on each other, so a slow machine can run them side by side.
import { chromium } from 'playwright';
import { takeClock } from './lib/clock.mjs';
import { checks } from './lib/ts-hooks.mjs';

const { PROLOGUE, COFFEE_MACHINE } = await import('../src/content/tuning.ts');
const { STRINGS } = await import('../src/content/strings.ts');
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

const PARTS = {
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
