// A player at the keyboard, for the tests that play the game (tools/test-story-flow.mjs): they turn with the
// mouse, walk with W by the way found for them over the player's own colliders, and press E. `player(page)`
// returns what they can do.

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const STEP = 0.25;
const CELL = 4;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/**
 * A way over the deck from one spot to another, round the player's own colliders (a door that is open has none) with a
 * little more room than the player needs, then straightened wherever the straight line is clear. Null if there is none.
 * Worked out here and never in the page: with a door still sliding open it looks over the whole ship first, for up to
 * three quarters of a second, and the game's frames would wait for it and be recorded as the game's.
 */
function findWay(boxes, from, to) {
  const grid = new Map();
  for (const b of boxes)
    for (let gx = Math.floor((b[0] - 1) / CELL); gx <= Math.floor((b[1] + 1) / CELL); gx++)
      for (let gz = Math.floor((b[2] - 1) / CELL); gz <= Math.floor((b[3] + 1) / CELL); gz++) {
        const key = `${gx},${gz}`;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(b);
      }
  const plan = (R) => {
    const blocked = (px, pz) => {
      for (const b of grid.get(`${Math.floor(px / CELL)},${Math.floor(pz / CELL)}`) ?? []) {
        const dx = px - clamp(px, b[0], b[1]);
        const dz = pz - clamp(pz, b[2], b[3]);
        if (dx * dx + dz * dz < R * R) return true;
      }
      return false;
    };
    const clear = (a, b) => {
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1);
      for (let i = 0; i <= n; i++) if (blocked(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)) return false;
      return true;
    };
    const start = [Math.round(from[0] / STEP), Math.round(from[1] / STEP)];
    const goal = [Math.round(to[0] / STEP), Math.round(to[1] / STEP)];
    const key = (c) => `${c[0]},${c[1]}`;
    const before = new Map([[key(start), null]]);
    const dist = new Map([[key(start), 0]]);
    const done = new Set();
    const open = [];
    const push = (f, c) => {
      let i = open.push([f, c]) - 1;
      for (let up = (i - 1) >> 1; i > 0 && open[up][0] > open[i][0]; i = up, up = (i - 1) >> 1) [open[up], open[i]] = [open[i], open[up]];
    };
    const pop = () => {
      const top = open[0];
      const last = open.pop();
      if (open.length) {
        open[0] = last;
        for (let i = 0; ; ) {
          const l = 2 * i + 1;
          const least = l + 1 < open.length && open[l + 1][0] < open[l][0] ? l + 1 : l;
          if (l >= open.length || open[least][0] >= open[i][0]) break;
          [open[least], open[i]] = [open[i], open[least]];
          i = least;
        }
      }
      return top[1];
    };
    push(0, start);
    while (open.length) {
      const at = pop();
      if (done.has(key(at))) continue;
      done.add(key(at));
      if (at[0] === goal[0] && at[1] === goal[1]) {
        const cells = [];
        for (let c = at; c; c = before.get(key(c))) cells.unshift([c[0] * STEP, c[1] * STEP]);
        cells[0] = from;
        cells[cells.length - 1] = to;
        const corners = [];
        for (let i = 0; i < cells.length - 1; ) {
          let j = cells.length - 1;
          while (j > i + 1 && !clear(cells[i], cells[j])) j--;
          corners.push(cells[j]);
          i = j;
        }
        return corners;
      }
      const d = dist.get(key(at));
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const next = [at[0] + dx, at[1] + dz];
        const isGoal = next[0] === goal[0] && next[1] === goal[1];
        // As far as the wreck and the Anchorage, which are well off to one side of the ship.
        if (Math.abs(next[0] * STEP) > 140 || Math.abs(next[1] * STEP) > 100) continue;
        if (!isGoal && blocked(next[0] * STEP, next[1] * STEP)) continue;
        if (dx && dz && (blocked((at[0] + dx) * STEP, at[1] * STEP) || blocked(at[0] * STEP, (at[1] + dz) * STEP))) continue;
        const nd = d + (dx && dz ? Math.SQRT2 : 1) * STEP;
        if (nd >= (dist.get(key(next)) ?? Infinity)) continue;
        dist.set(key(next), nd);
        before.set(key(next), at);
        push(nd + Math.hypot(goal[0] - next[0], goal[1] - next[1]) * STEP, next);
      }
    }
    return null;
  };
  // With elbow room first; through a 2 m doorway there is less to spare.
  return plan(0.6) ?? plan(0.45) ?? plan(0.37);
}

/** @param slow how many times longer than usual to wait for anything: a cold, throttled machine */
export function player(page, { width: W = 1280, height: H = 720, slow: SLOW = Number(process.env.SLOW ?? 1) } = {}) {
const state = () =>
  page.evaluate(() => {
    const d = window.__DEBUG__;
    const scene = d?.engine.getCurrentScene();
    const p = scene?.player;
    const director = d?.flow.director;
    return {
      flow: d?.flow.state ?? null,
      busy: d?.flow.isTransitioning() ?? true,
      kind: scene?.kind ?? null,
      /** The game's own clock, in seconds: it stands still when the machine does. */
      time: d?.motion?.gameTime ?? 0,
      beat: director?.beat ?? null,
      free: director?.free ?? false,
      objective: d?.gameState.data.objective ?? '',
      x: p?.rig.position.x ?? 0,
      z: p?.rig.position.z ?? 0,
      yaw: p?.yaw ?? 0,
      pitch: p?.pitch ?? 0,
      eye: scene?.camera?.getWorldPosition(scene.camera.position.clone()).y ?? 0,
      enabled: p?.enabled ?? false,
      target: (() => {
        const t = director?.objectiveAt();
        return t ? [t.x, t.y, t.z] : null;
      })(),
      /** Where the player is to stand for it: what ORION leads to, where it leads at all (not to the coffee). */
      stand: (() => {
        const g = director?.orion.goal;
        const t = director?.objectiveAt();
        return t && g.tx === t.x && g.tz === t.z ? [g.x, g.z] : null;
      })(),
      prompt: document.querySelector('#interact-prompt.visible')?.textContent.trim() ?? null,
      talk: [...document.querySelectorAll('.talk-answer:not(.leaving) .talk-words')].map((b) => b.textContent),
      panel: document.querySelector('.panel-overlay.visible') !== null,
    };
  });

async function until(what, test, seconds = 60) {
  const end = Date.now() + seconds * 1000 * SLOW;
  for (;;) {
    const s = await state();
    if (test(s)) return s;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what} (beat ${s.beat}, flow ${s.flow}, at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}, prompt ${s.prompt})`);
    await page.waitForTimeout(80);
  }
}

/** Captures the mouse as a player does, with a click on the game, if it is not captured already. With several pages open the browser may give it to another: clicked again. */
/** Lets the game take up what the hands have just done: `ms` at the least, and two of its frames, which on a slow machine are longer than that. A turn judged before it is seen is made twice. */
const felt = (ms) => Promise.all([page.waitForTimeout(ms), page.evaluate(() => new Promise((seen) => requestAnimationFrame(() => requestAnimationFrame(seen))))]);

async function capture() {
  const held = () => page.evaluate(() => !!document.pointerLockElement);
  for (let i = 0; i < 6; i++) {
    if (await held()) return;
    if (i) await page.bringToFront().catch(() => {});
    await page.mouse.click(W / 2, H / 2);
    await page.waitForFunction(() => !!document.pointerLockElement, undefined, { timeout: 2500 }).catch(() => {});
  }
  if (!(await held())) throw new Error('the mouse could not be captured');
}

/**
 * Turns with the mouse until the view faces (x, z). The mouse is captured, so each move is felt as
 * its movement alone; a move is sent as the browser sends one under pointer lock (a mousemove with
 * movementX), since a real cursor would run into the window's edge on a long turn.
 */
async function face(x, z, tolerance = 0.07) {
  await capture();
  for (let i = 0; i < 60; i++) {
    const s = await state();
    const want = Math.atan2(-(x - s.x), -(z - s.z));
    const off = wrap(want - s.yaw);
    if (Math.abs(off) < tolerance) return;
    // 0.0022 rad a pixel at the default sensitivity: move by most of the turn, then look again.
    const px = Math.max(-500, Math.min(500, Math.round((-off / 0.0022) * 0.85)));
    await page.evaluate((dx) => document.dispatchEvent(new MouseEvent('mousemove', { movementX: dx, movementY: 0, bubbles: true })), px || Math.sign(-off));
    await felt(60);
  }
  throw new Error(`could not turn to face ${x}, ${z}`);
}

/** Turns to (x, z) and tips the view up or down until the crosshair is on height `y` there. */
async function aim(x, y, z) {
  await face(x, z, 0.04);
  for (let i = 0; i < 40; i++) {
    const s = await state();
    const off = Math.atan2(y - s.eye, Math.hypot(x - s.x, z - s.z)) - s.pitch;
    if (Math.abs(off) < 0.03) return;
    const px = Math.max(-300, Math.min(300, Math.round((-off / 0.0022) * 0.85)));
    await page.evaluate((dy) => document.dispatchEvent(new MouseEvent('mousemove', { movementX: 0, movementY: dy, bubbles: true })), px || Math.sign(-off));
    await felt(60);
  }
  throw new Error(`could not look at ${x}, ${y}, ${z}`);
}

/** The way a player would walk from where they stand to (x, z): corners to turn at. */
async function wayTo(x, z) {
  const { boxes, from } = await page.evaluate(() => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    const { colliders, rig } = scene.player;
    // A door that opens by itself is a way through: its leaves part as somebody walks up.
    const leaves = new Set((scene.ship.autos.doors ?? []).map((d) => d.collider));
    const solid = colliders.map((c) => c.box).filter((b) => !leaves.has(b) && b.min.x <= b.max.x && b.max.y > 0.25 && b.min.y < 1.8);
    return { boxes: solid.map((b) => [b.min.x, b.max.x, b.min.z, b.max.z]), from: [rig.position.x, rig.position.z] };
  });
  return findWay(boxes, from, [x, z]);
}

/** Walks to (x, z) by the way found for it, corner by corner. */
async function goTo(x, z, near = 0.4) {
  let corners = await wayTo(x, z);
  // A door that has just been opened takes a second to be out of the way.
  for (let i = 0; !corners && i < 10; i++) {
    await page.waitForTimeout(400);
    corners = await wayTo(x, z);
  }
  if (!corners) throw new Error(`no way to ${x}, ${z} from where the player stands`);
  let again = 0;
  for (let i = 0; i < corners.length; i++) {
    try {
      await walkTo(corners[i][0], corners[i][1], i === corners.length - 1 ? near : 0.35, 40);
    } catch (e) {
      // Up against a door's frame, having cut the corner before it: they step round it, as anybody would.
      if (!/^stuck/.test(e.message) || again++ >= 2) throw e;
      corners = (await wayTo(x, z)) ?? [];
      i = -1;
    }
  }
}

/** Moves the view by `off` radians with the mouse, as much of it as one movement can. */
const nudge = (off, share) => {
  const px = Math.max(-500, Math.min(500, Math.round((-off / 0.0022) * share)));
  return px ? page.evaluate((dx) => document.dispatchEvent(new MouseEvent('mousemove', { movementX: dx, movementY: 0, bubbles: true })), px) : Promise.resolve();
};

/** Walks to within `near` of (x, z) with W, turning to it first and steering all the way, as a hand on the mouse does. Stops short once `enough` says so. */
async function walkTo(x, z, near = 0.4, seconds = 30, enough = null) {
  const end = Date.now() + seconds * 1000 * SLOW;
  let s = await state();
  if (Math.hypot(x - s.x, z - s.z) <= near) return;
  await face(x, z, 0.1);
  await page.keyboard.down('KeyW');
  let stuckAt = null;
  let closest = Infinity;
  try {
    for (;;) {
      await felt(50);
      s = await state();
      const left = Math.hypot(x - s.x, z - s.z);
      if (left <= near || (enough && (await enough()))) return;
      // At ten frames a second a step is as long as that: come close and gone by is there too, or they would turn about it for good.
      closest = Math.min(closest, left);
      if (closest < near + 0.3 && left > closest + 0.05) return;
      if (!s.free || !s.enabled) throw new Error(`the walk to ${x}, ${z} was taken out of their hands`);
      const off = wrap(Math.atan2(-(x - s.x), -(z - s.z)) - s.yaw);
      // Past it, or well off line: stand still and turn before going on.
      if (Math.abs(off) > 0.9) {
        await page.keyboard.up('KeyW');
        await face(x, z, 0.1);
        await page.keyboard.down('KeyW');
        stuckAt = null;
      } else if (Math.abs(off) > 0.02) await nudge(off, 0.7);
      if (Date.now() > end) throw new Error(`could not walk to ${x}, ${z}: stopped at ${s.x.toFixed(2)}, ${s.z.toFixed(2)}`);
      // Not moving: something solid is in the way.
      if (stuckAt && Math.hypot(s.x - stuckAt.x, s.z - stuckAt.z) < 0.02) {
        if (s.time - stuckAt.t > 1.2) throw new Error(`stuck at ${s.x.toFixed(2)}, ${s.z.toFixed(2)} on the way to ${x}, ${z}`);
      } else stuckAt = { x: s.x, z: s.z, t: s.time };
    }
  } finally {
    await page.keyboard.up('KeyW');
  }
}

const press = async (code) => {
  await page.keyboard.press(code);
  await page.waitForTimeout(120);
};

/** Walks to where the objective is used from, and puts the crosshair on it. */
async function toObjective() {
  const s = await until('something to go to', (v) => v.free && v.enabled && v.stand !== null && v.target !== null, 30);
  await goTo(s.stand[0], s.stand[1], 0.45);
  await aim(...s.target);
  return s;
}

/** Waits for the prompt to say something like `label`, and presses E. A note lying in front of the thing ("Read: …") is not it, whatever it is called. */
async function use(label, seconds = 6) {
  const s = await until(`the prompt ${label}`, (v) => v.prompt !== null && label.test(v.prompt) && !/^E?\s*Read:/.test(v.prompt), seconds);
  await press('KeyE');
  return s;
}

/** Waits until `seconds` of the game's own time have gone by, which on a slow machine is longer than that. */
async function pass(seconds) {
  const now = () => window.__DEBUG__.motion.clocks.game.time;
  const until = (await page.evaluate(now)) + seconds;
  await page.waitForFunction((t) => window.__DEBUG__.motion.clocks.game.time >= t, until, { timeout: seconds * 12000 * SLOW + 5000, polling: 50 });
}

return { state, until, capture, face, aim, wayTo, goTo, walkTo, press, toObjective, use, pass };
}
