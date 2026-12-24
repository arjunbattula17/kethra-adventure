// ORION's walking frame in the real ship (DESIGN §10.5), on the game's own update loop: the built
// rooms and their colliders, the real doors, interaction system, director, captions and HUD. Where
// tools/test-orion.mjs proves the frame's logic over the layout alone, this plays it:
//
//   1. the blackout, the power board, the lights-return shot, and the frame waking and coming over;
//   2. Continue from that save;
//   3. E on it against E on the story's own things, its card and each thing the card asks for,
//      a shut door in its way, and that door opening;
//   4. the frame leading the player to every objective from the first locked door to the helm;
//   5. coach marks and the tutorial's prompts;
//   6. the same story played without touching the frame at all;
//   7. its mark on the minimap, and the setting that leaves it off;
//   8. the frame coming back into view far from the eye, after walking where it was not seen;
//   9. the frame walking with the player through the ten rooms and passages the story never
//      sends them to, from the Drive Core to the Watch Room.
//
// Real key presses hail it (E), choose from its card (1 to 3) and work the doors, boxes and seats;
// the three puzzles' insides are finished through their debug solvers (window.__kethra.solve), as
// tools/test-wake-flow.mjs does. The player is stood where a check needs them, and walked along
// behind the frame where it leads. Every frame the game draws, the page looks at the body as it is
// drawn: the mesh's own vertices against the player's colliders, and the pads that are down.
// The ids in brackets are the rows of docs/ORION_CHECKLIST.md.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/test-orion-flow.mjs [--only=1,4] [--software-gl]
//
// It fails on any console error or warning. --software-gl is for a machine with no GPU (Chrome's
// SwiftShader): it leaves out the two warnings that renderer raises on every page of the game.
import { chromium } from 'playwright';
import { ORION, PLAYER } from '../src/content/tuning.ts';
import { STRINGS, t, wordCount } from '../src/content/strings.ts';
import { ARRIVAL_LINES, ORION_LINES, ROOM_LINES } from '../src/ship/orion/lines.ts';
import { hipX } from '../src/ship/orion/gait.ts';
import { PAD_PIECE } from '../src/ship/orion/rig.ts';
import { BOX, LOCKED_IDS, PORTALS, RELINK_TERMINAL, SEATS, ZONES, ZONE_IDS, boxPoint, portal, portalApproach, zoneAt } from '../src/ship/interior/shipLayout.ts';
import { AFT_CHECKS, aftFlag, reached } from '../src/ship/wake/beats.ts';
import { leaksOf } from './lib/orion-secrets.mjs';

const args = process.argv.slice(2);
const opt = (name, d) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? d;
const BASE = process.env.BASE_URL || 'http://localhost:4180/kethra-adventure/';
const ONLY = opt('only', '1,2,3,4,5,6,7,8,9').split(',').map(Number);
const SOFTWARE_GL = args.includes('--software-gl');
const SAVE = 'kethra_save_v3_ship';
const SETTINGS = 'kethra_settings_v2';
const VIEW = { width: 640, height: 360 };

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
};

const browser = await chromium.launch({
  channel: process.env.PW_CHANNEL || undefined,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required'],
});
const errors = [];
/** What Chrome's software renderer says on every page of the game, with or without the frame. */
const SOFTWARE_NOISE = /KHR_parallel_shader_compile|GPU stall due to ReadPixels/;
const newPage = async (context) => {
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if ((m.type() === 'error' || m.type() === 'warning') && !(SOFTWARE_GL && SOFTWARE_NOISE.test(m.text()))) errors.push(m.text());
  });
  return page;
};
const SHIP = () => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'ShipInteriorScene' && !window.__DEBUG__.flow.isTransitioning() && window.__DEBUG__.flow.director?.free === true;
const aboard = async (page, query, coach = false) => {
  await page.goto(`${BASE}?${query}${coach ? '' : '&coach=off'}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(SHIP, undefined, { timeout: 240000, polling: 200 });
  await page.waitForTimeout(500);
};

// ------------------------------------------------------------------------------- in the page

/** The fastest the frame is ever told to walk, and its half-width, out to the caps on its axle: they stand 32 mm out from the slabs (body.ts, `buildShell`). */
const TOP_SPEED = Math.max(ORION.SPEED_LEAD, ORION.SPEED_FOLLOW, ORION.SPEED_MEET, ORION.SPEED_STROLL);
/** What the page's measuring is told of the frame. */
const MEASURED = { topSpeed: TOP_SPEED, lodSeconds: ORION.LOD_SECONDS, padPiece: PAD_PIECE, height: ORION.HEIGHT, swing: ORION.STRIDE_MAX, quiet: ORION.SPEAK_GAP, zones: ZONE_IDS.map((id) => ZONES[id]) };
const HALF_WIDTH = hipX(ORION, 3) + ORION.SLAB_W / 2 + 0.032;
/** The fastest it may turn: its rate on the move, or its widest twist at its quickest (made in the middle 0.76 of the twist's time, eased, so 1.5 times as quick there as if it were even). */
const SPIN_MOST = Math.min(4.5, Math.max(ORION.TURN_RATE, (1.5 * ORION.PIVOT_MAX) / (0.76 * Math.max(ORION.PIVOT_SECONDS, ORION.PIVOT_MAX / ORION.PIVOT_RATE + 0.1))));

/**
 * Installed once aboard. It notes every line the frame says and what its update costs as it
 * follows, and after each of the game's frames it looks at the frame as it then stands (`m`, read
 * and cleared by take()). It can also walk the player: along behind the frame (follow), or through
 * a list of points (walk).
 */
function instrument({ topSpeed, lodSeconds, padPiece, height, swing, quiet, zones }) {
  const D = window.__DEBUG__;
  const o = D.flow.orion;
  const scene = D.engine.getCurrentScene();
  const g = o.gait;
  const mesh = o.body.mesh;
  const pieceOf = o.body.piece;
  const rest = o.body.rest;
  const pos = o.body.position.array;
  const soles = [[], [], [], []];
  for (let v = 0; v < pieceOf.length; v++) {
    const pad = pieceOf[v] - padPiece;
    if (pad >= 0 && pad < 4 && Math.abs(rest[3 * v + 1]) < 1e-6) soles[pad].push(v);
  }
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const pairOf = (slab) => (slab === 0 || slab === 3 ? 0 : 1);

  const T = (window.__orionTest = { spoken: [], m: null, follow: null, walk: null, trail: [], soles: soles.map((s) => s.length) });
  /** Someone else's line on screen (its words), or a level's card ('card'); null when the floor is free. By the page, not by the frame. */
  const others = () => {
    if (D.flow.levelCard.showing !== null) return 'card';
    const caption = document.querySelector('#cinematic-caption.visible')?.textContent ?? '';
    return caption && !T.spoken.some((l) => l.text === caption) ? caption : null;
  };
  const speak = o.speak;
  o.speak = function (key, n, way, place) {
    const over = others();
    const seconds = speak.call(this, key, n, way, place);
    T.spoken.push({ key, text: document.querySelector('#cinematic-caption')?.textContent ?? '', beat: D.flow.director.beat, seen: [...D.flow.director.map.seen], held: o.senses.held, hushed: o.senses.hushed, card: D.flow.levelCard.showing, over, mode: o.mind.mode, at: D.motion.gameTime });
    return seconds;
  };
  // What the walk did, as it did it, and each sound its frame was asked for, by name; and for its
  // two notes, when: each time they sounded and each time E was taken on it to hail it, by the game's clock.
  T.notes = [];
  T.hails = [];
  const hailed = o.mind.hail;
  o.mind.hail = function (senses) {
    const taken = hailed.call(this, senses);
    if (taken) T.hails.push(D.motion.gameTime);
    return taken;
  };
  // How many lines it had spoken when a choice was last made from its card.
  T.asked = 0;
  const asked = o.mind.ask;
  o.mind.ask = function (what, senses) {
    T.asked = T.spoken.length;
    return asked.call(this, what, senses);
  };
  const stepped = g.step;
  g.step = function (dt, cmd) {
    stepped.call(this, dt, cmd);
    if (T.m) for (let e = 0; e < this.eventCount; e++) T.m.events[this.events[e].type] = (T.m.events[this.events[e].type] ?? 0) + 1;
  };
  for (const name of ['step', 'lift', 'servo', 'click', 'chirp']) {
    const play = o.sounds[name];
    o.sounds[name] = function (...args) {
      if (T.m) T.m.heard[name] = (T.m.heard[name] ?? 0) + 1;
      if (name === 'chirp') T.notes.push(D.motion.gameTime);
      return play.apply(this, args);
    };
  }
  // Each time the game poses its body: whether as a far one, and how far from the eye it then was.
  T.lod = { far: 0, near: 0, nearestFar: Infinity, farthestNear: 0 };
  const eye = scene.camera.position.clone();
  const posed = o.body.update;
  o.body.update = function (dt, pose, lamp, far) {
    scene.camera.getWorldPosition(eye);
    const d = Math.hypot(pose.x - eye.x, pose.z - eye.z);
    if (far) {
      T.lod.far++;
      T.lod.nearestFar = Math.min(T.lod.nearestFar, d);
    } else {
      T.lod.near++;
      T.lod.farthestNear = Math.max(T.lod.farthestNear, d);
    }
    posed.call(this, dt, pose, lamp, far);
  };
  const update = o.update;
  o.update = function (dt) {
    const t0 = performance.now();
    update.call(this, dt);
    const ms = performance.now() - t0;
    if (T.m && o.mind.mode === 'following' && !o.gait.still) T.m.cost.push(ms);
  };

  // Its lamps as they are drawn: each texel of the body's own emissive map that some part of the
  // mesh shows, with the red, green and blue the renderer is given for it. Texel 0 is bare steel.
  const glow = mesh.material.emissiveMap.image;
  const lampOf = mesh.geometry.getAttribute('uv1');
  const texels = [...new Set(Array.from({ length: lampOf.count }, (_, v) => Math.floor(lampOf.getX(v) * glow.width)))].sort((a, b) => a - b);
  T.lamps = () => texels.map((k) => [k, glow.data[4 * k], glow.data[4 * k + 1], glow.data[4 * k + 2]]);
  /** How much of the body's surface each of those texels lights, as a share of the whole. */
  T.lampArea = () => {
    const index = mesh.geometry.index.array;
    const area = {};
    let whole = 0;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
      const ux = rest[3 * b] - rest[3 * a];
      const uy = rest[3 * b + 1] - rest[3 * a + 1];
      const uz = rest[3 * b + 2] - rest[3 * a + 2];
      const vx = rest[3 * c] - rest[3 * a];
      const vy = rest[3 * c + 1] - rest[3 * a + 1];
      const vz = rest[3 * c + 2] - rest[3 * a + 2];
      const size = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
      const k = Math.floor(lampOf.getX(a) * glow.width);
      whole += size;
      area[k] = (area[k] ?? 0) + size;
    }
    return Object.fromEntries(Object.entries(area).map(([k, size]) => [k, size / whole]));
  };
  /** Pairs of lit places on one broad side that are alike and level, as it is drawn: what would read as eyes. */
  T.eyes = () => {
    const index = mesh.geometry.index.array;
    const at = mesh.geometry.getAttribute('position').array;
    // A lit place is the triangles fanned out from one corner of it.
    const places = new Map();
    for (let i = 0; i < index.length; i += 3) {
      if (Math.floor(lampOf.getX(index[i]) * glow.width) === 0) continue;
      const p = places.get(index[i]) ?? { side: Math.sign(at[3 * index[i] + 2]), x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
      for (const v of [index[i], index[i + 1], index[i + 2]]) {
        p.x0 = Math.min(p.x0, at[3 * v]);
        p.x1 = Math.max(p.x1, at[3 * v]);
        p.y0 = Math.min(p.y0, at[3 * v + 1]);
        p.y1 = Math.max(p.y1, at[3 * v + 1]);
      }
      places.set(index[i], p);
    }
    // (The lamps on its two narrow sides face apart: no eye sees both.)
    const all = [...places.values()].filter((p) => p.x1 - p.x0 > 1e-6);
    const alike = (a, b) => Math.abs(a - b) < 0.01;
    const pair = (a, b) => a.side === b.side && alike(a.x1 - a.x0, b.x1 - b.x0) && alike(a.y0, b.y0) && alike(a.y1, b.y1);
    return { places: all.length, pairs: all.filter((a, i) => all.slice(i + 1).some((b) => pair(a, b))).length };
  };
  let lit = '';

  let prev = null;
  let drawn = null;
  let unseenFor = 0;
  let writes = -1;
  let written = o.body.writes;
  let stillFor = 0;
  let noted = false;
  const serial = [0, 0];
  const planted = [0, 0, 0, 0];
  const plantedAt = [0, 0, 0, 0];
  let near = [];
  let nearAt = -1;
  let clock = 0;
  let otherAt = -Infinity;
  T.reset = () => {
    T.m = { frames: 0, unseen: 0, unseenWalk: 0, unseenMoving: 0, unseenWrites: 0, hushed: 0, pointTaken: null, seconds: 0, walked: 0, jump: -Infinity, drawnJump: -Infinity, spin: 0, slip: 0, under: 0, clip: 0, clipAt: null, cost: [], back: [], rooms: {}, lit: [], parked: [], gestures: 0, pointYaw: null, nearest: Infinity, farthest: 0, behind: 0, moving: 0, prompts: {}, cards: 0, captions: {}, lamps: {}, modes: {}, held: 0, drawnFrames: 0, stops: 0, apart: [], events: {}, heard: {} };
    prev = null;
    drawn = null;
    unseenFor = 0;
    lit = '';
    stillFor = 0;
    noted = false;
  };
  T.take = () => {
    const m = T.m;
    T.reset();
    return m;
  };
  T.reset();

  /** The shortest way a player could walk between two points, over the colliders as they stand now: its length, or -1. */
  T.route = (ax, az, bx, bz, R = 0.45) => {
    const STEP = 0.25;
    const boxes = scene.player.colliders.map((c) => c.box).filter((b) => b.min.x <= b.max.x && b.max.y > 0.25 && b.min.y < 1.8);
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const blocked = (px, pz) => {
      for (const b of boxes) {
        const dx = px - clamp(px, b.min.x, b.max.x);
        const dz = pz - clamp(pz, b.min.z, b.max.z);
        if (dx * dx + dz * dz < R * R) return true;
      }
      return false;
    };
    const start = [Math.round(ax / STEP), Math.round(az / STEP)];
    const goal = [Math.round(bx / STEP), Math.round(bz / STEP)];
    const key = (c) => c[0] * 4096 + c[1];
    const dist = new Map([[key(start), 0]]);
    const open = [[0, start]];
    const free = new Map();
    const isFree = (c) => {
      const k = key(c);
      if (!free.has(k)) free.set(k, !blocked(c[0] * STEP, c[1] * STEP));
      return free.get(k);
    };
    while (open.length) {
      let best = 0;
      for (let i = 1; i < open.length; i++) if (open[i][0] < open[best][0]) best = i;
      const [, at] = open.splice(best, 1)[0];
      const d = dist.get(key(at));
      if (at[0] === goal[0] && at[1] === goal[1]) return d;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const next = [at[0] + dx, at[1] + dz];
        const isGoal = next[0] === goal[0] && next[1] === goal[1];
        if (Math.abs(next[0] * STEP) > 60 || Math.abs(next[1] * STEP) > 100) continue;
        if (!isGoal && !isFree(next)) continue;
        if (dx && dz && (!isFree([at[0] + dx, at[1]]) || !isFree([at[0], at[1] + dz]))) continue;
        const nd = d + (dx && dz ? Math.SQRT2 : 1) * STEP;
        if (nd >= (dist.get(key(next)) ?? Infinity)) continue;
        dist.set(key(next), nd);
        open.push([nd + Math.hypot(goal[0] - next[0], goal[1] - next[1]) * STEP, next]);
      }
    }
    return -1;
  };

  const put = (x, z, yaw) => {
    scene.player.rig.position.set(x, 0, z);
    if (yaw !== undefined) scene.player.yaw = yaw;
  };
  /** Walks the player along `points` (x, z pairs) at `speed`; T.walk is null again once there. */
  T.walkTo = (points, speed) => {
    T.walk = { points, at: 0, speed };
  };
  /** Has the player come along behind the frame, on the deck it has itself walked, `gap` metres of it back. */
  T.followIt = (gap, speed) => {
    const p = scene.player.rig.position;
    T.trail = [[p.x, p.z], [g.x, g.z]];
    T.follow = { gap, speed, at: 0, along: 0 };
  };

  // The player, walked by the test: ahead of the frame's own update, as the game moves the player
  // before anything else in a frame.
  scene.animated.unshift((_elapsed, dt) => {
    if (dt <= 0) return;
    const player = scene.player.rig.position;
    if (T.walk) {
      const w = T.walk;
      let left = w.speed * dt;
      while (left > 0 && w.at < w.points.length) {
        const [tx, tz] = w.points[w.at];
        const d = Math.hypot(tx - player.x, tz - player.z);
        if (d <= left) {
          put(tx, tz);
          left -= d;
          w.at++;
        } else {
          put(player.x + ((tx - player.x) * left) / d, player.z + ((tz - player.z) * left) / d, Math.atan2(-(tx - player.x), -(tz - player.z)));
          left = 0;
        }
      }
      if (w.at >= w.points.length) T.walk = null;
    }
    // Looking back at the frame, walking or stopped, where a section asks: it is then drawn, and so measured, all the way.
    if (T.watching && Math.hypot(g.x - player.x, g.z - player.z) > 0.3) {
      scene.player.yaw = Math.atan2(-(g.x - player.x), -(g.z - player.z));
      scene.player.pitch = -0.12;
    }
    if (T.follow) {
      const f = T.follow;
      const trail = T.trail;
      const last = trail[trail.length - 1];
      if (Math.hypot(g.x - last[0], g.z - last[1]) > 0.15) trail.push([g.x, g.z]);
      // How much of the trail lies between the player and the frame.
      let ahead = -f.along;
      for (let i = f.at; i < trail.length - 1; i++) ahead += Math.hypot(trail[i + 1][0] - trail[i][0], trail[i + 1][1] - trail[i][1]);
      let left = Math.min(f.speed * dt, Math.max(0, ahead - f.gap));
      while (left > 0 && f.at < trail.length - 1) {
        const seg = Math.hypot(trail[f.at + 1][0] - trail[f.at][0], trail[f.at + 1][1] - trail[f.at][1]);
        if (f.along + left >= seg) {
          left -= seg - f.along;
          f.at++;
          f.along = 0;
        } else {
          f.along += left;
          left = 0;
        }
      }
      if (f.at < trail.length - 1) {
        const seg = Math.hypot(trail[f.at + 1][0] - trail[f.at][0], trail[f.at + 1][1] - trail[f.at][1]) || 1;
        put(trail[f.at][0] + ((trail[f.at + 1][0] - trail[f.at][0]) * f.along) / seg, trail[f.at][1] + ((trail[f.at + 1][1] - trail[f.at][1]) * f.along) / seg);
      }
      // Looking at the frame, as someone being led does.
      if (Math.hypot(g.x - player.x, g.z - player.z) > 0.3) scene.player.yaw = Math.atan2(-(g.x - player.x), -(g.z - player.z));
      scene.player.pitch = -0.12;
    }
  });

  scene.addFrameHook((_elapsed, dt) => {
    const m = T.m;
    if (dt <= 0 || !m) return;
    const p = g.pose;
    const player = scene.player.rig.position;

    m.frames++;
    m.seconds += dt;
    m.modes[o.mind.mode] = (m.modes[o.mind.mode] ?? 0) + 1;
    m.lamps[o.mind.lamp] = (m.lamps[o.mind.lamp] ?? 0) + 1;
    if (o.senses.held) m.held++;
    if (o.senses.hushed) m.hushed++;
    // The room or passage it is in, by the layout's own footprints: for how long, and for how much of that it was drawn.
    const room = zones.find((z) => p.x >= z.x0 && p.x <= z.x1 && p.z >= z.z0 && p.z <= z.z1);
    if (room) {
      const there = (m.rooms[room.id] ??= [0, 0]);
      there[0] += dt;
      if (mesh.visible) there[1] += dt;
    }
    // Whether someone else had the floor as it first raised a slab at something.
    clock += dt;
    if (others() !== null) otherAt = clock;
    if (m.pointYaw !== null) m.pointTaken ??= clock - otherAt < quiet;
    const prompt = document.querySelector('#interact-prompt.visible span:last-child')?.textContent ?? '';
    m.prompts[prompt] = (m.prompts[prompt] ?? 0) + 1;
    if (document.querySelector('.orion-card.visible')) m.cards++;
    const caption = document.querySelector('#cinematic-caption.visible')?.textContent ?? '';
    if (caption) m.captions[caption] = (m.captions[caption] ?? 0) + 1;

    let lifted = false;
    for (let e = 0; e < g.eventCount; e++) {
      const ev = g.events[e];
      if (ev.type === 'plant' && ev.pair >= 0) serial[ev.pair]++;
      if (ev.type === 'reach') m.stops++;
    }
    for (let i = 0; i < 4; i++) if (!p.planted[i]) lifted = true;
    // A slab raised while it stands: a gesture. The first of them is remembered with where it faced.
    if (lifted && g.mode === 'stand') {
      m.gestures++;
      if (o.mind.mode === 'showing' && m.pointYaw === null) m.pointYaw = p.yaw;
    }

    const dp = Math.hypot(player.x - p.x, player.z - p.z);
    if (prev) {
      const step = Math.hypot(p.x - prev.x, p.z - prev.z);
      m.walked += step;
      // Over what its top speed accounts for, and its turning over the pads that carry it (never more than a stride's half from under it).
      const turned = Math.abs(wrap(p.yaw - prev.yaw));
      m.jump = Math.max(m.jump, step - topSpeed * dt - turned * swing);
      m.spin = Math.max(m.spin, turned / dt);
      // The player walking: how far the frame keeps from them, and whether it is behind or beside.
      const pvx = (player.x - prev.px) / dt;
      const pvz = (player.z - prev.pz) / dt;
      const v = Math.hypot(pvx, pvz);
      if (v > 1 && v < 12) {
        m.moving++;
        if (((p.x - player.x) * pvx + (p.z - player.z) * pvz) / (v * Math.max(dp, 1e-6)) < 0.5) m.behind++;
        m.apart.push(Math.round(dp * 100) / 100);
      }
    }
    m.nearest = Math.min(m.nearest, dp);
    m.farthest = Math.max(m.farthest, dp);

    // Standing about: where, once it has stood for a while.
    stillFor = g.still ? stillFor + dt : 0;
    if (!g.still) noted = false;
    if (stillFor > 2.5 && !noted) {
      noted = true;
      m.parked.push([p.x, p.z, o.mind.mode, o.mind.shutDoor]);
    }

    // Out of sight: whether it is walking, and whether anything of its body was written.
    if (!mesh.visible) {
      m.unseen++;
      if (!g.still) {
        m.unseenWalk++;
        m.unseenMoving += dt;
      }
      if (o.body.writes !== written) m.unseenWrites++;
    }
    written = o.body.writes;

    // The body as it is drawn.
    if (mesh.visible) {
      m.drawnFrames++;
      // Its lamps, each time they change, by the game's clock.
      const lamps = T.lamps();
      if (lamps.join() !== lit) {
        lit = lamps.join();
        m.lit.push({ at: D.motion.gameTime, lamps });
      }
      if (o.body.writes !== writes) {
        writes = o.body.writes;
        for (let i = 0; i < 4; i++) {
          planted[i] = p.planted[i];
          plantedAt[i] = serial[pairOf(i)];
        }
      }
      const c = Math.cos(mesh.rotation.y);
      const s = Math.sin(mesh.rotation.y);
      const now = { x: mesh.position.x, z: mesh.position.z, yaw: mesh.rotation.y, planted: planted.slice(), at: plantedAt.slice(), w: [[], [], [], []] };
      for (let i = 0; i < 4; i++) {
        for (const v of soles[i]) {
          const wx = mesh.position.x + c * pos[3 * v] + s * pos[3 * v + 2];
          const wz = mesh.position.z - s * pos[3 * v] + c * pos[3 * v + 2];
          now.w[i].push(wx, wz);
          if (planted[i]) m.under = Math.max(m.under, Math.abs(pos[3 * v + 1]));
        }
        if (drawn && planted[i] && drawn.planted[i] && drawn.at[i] === plantedAt[i]) {
          for (let k = 0; k < now.w[i].length; k += 2) m.slip = Math.max(m.slip, Math.hypot(now.w[i][k] - drawn.w[i][k], now.w[i][k + 1] - drawn.w[i][k + 1]));
        }
      }
      // From where it was last drawn: no farther than it can have walked since, out of sight or in it.
      if (drawn) m.drawnJump = Math.max(m.drawnJump, Math.hypot(now.x - drawn.x, now.z - drawn.z) - topSpeed * (dt + unseenFor + lodSeconds) - Math.abs(wrap(now.yaw - drawn.yaw)) * swing);
      // Coming back into view: how far from the eye it then is, and how far it has walked since it was last drawn.
      if (drawn && unseenFor > 0) {
        scene.camera.getWorldPosition(eye);
        m.back.push([Math.hypot(p.x - eye.x, p.z - eye.z), Math.hypot(p.x - drawn.x, p.z - drawn.z)]);
      }
      unseenFor = 0;
      drawn = now;

      // Every vertex of the body against every solid thing near it.
      if (m.seconds - nearAt > 0.4 || m.seconds < nearAt) {
        nearAt = m.seconds;
        near = scene.player.colliders.map((k) => k.box).filter((b) => b.min.x <= b.max.x && b.max.y > 0.1 && b.min.y < height && b.min.x - 3 < p.x && p.x < b.max.x + 3 && b.min.z - 3 < p.z && p.z < b.max.z + 3);
      }
      for (let v = 0; v < pieceOf.length; v++) {
        const wx = mesh.position.x + c * pos[3 * v] + s * pos[3 * v + 2];
        const wy = pos[3 * v + 1];
        const wz = mesh.position.z - s * pos[3 * v] + c * pos[3 * v + 2];
        for (const b of near) {
          const depth = Math.min(wx - b.min.x, b.max.x - wx, wy - b.min.y, b.max.y - wy, wz - b.min.z, b.max.z - wz);
          if (depth > m.clip) {
            m.clip = depth;
            m.clipAt = { x: +wx.toFixed(2), y: +wy.toFixed(2), z: +wz.toFixed(2), box: [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].map((n) => +n.toFixed(2)), frame: [+p.x.toFixed(2), +p.z.toFixed(2)] };
          }
        }
      }
    } else unseenFor += dt;
    prev = { x: p.x, z: p.z, yaw: p.yaw, px: player.x, pz: player.z };
  });
}

const prepare = async (page) => {
  await page.evaluate(() => window.__DEBUG__.gameState.setFlag('tutorial_done'));
  await page.evaluate(instrument, MEASURED);
};

const snap = (page) =>
  page.evaluate(() => {
    const D = window.__DEBUG__;
    const o = D.flow.orion;
    const d = D.flow.director;
    const scene = D.engine.getCurrentScene();
    const T = window.__orionTest;
    if (!o || scene?.kind !== 'ShipInteriorScene') return { gone: true, scene: scene?.kind ?? null, spoken: T?.spoken.length ?? 0 };
    const p = scene.player.rig.position;
    const card = document.querySelector('.orion-card.visible');
    return {
      gone: false,
      time: D.motion.gameTime,
      beat: d.beat,
      free: d.free,
      cinematic: d.cinematic,
      teaching: d.teaching,
      objective: document.getElementById('objective-text')?.textContent ?? '',
      mode: o.mind.mode,
      lamp: o.mind.lamp,
      awake: o.mind.awake,
      attending: o.mind.attending,
      offering: o.mind.offering,
      waiting: o.mind.waiting,
      shut: o.mind.shutDoor,
      x: o.gait.x,
      z: o.gait.z,
      yaw: o.gait.yaw,
      axle: o.gait.pose.axle,
      still: o.gait.still,
      held: o.senses.held,
      hushed: o.senses.hushed,
      goal: o.senses.goal,
      gx: o.senses.gx,
      gz: o.senses.gz,
      ax: o.senses.ax,
      az: o.senses.az,
      px: p.x,
      pz: p.z,
      pyaw: scene.player.yaw,
      enabled: scene.player.enabled,
      visible: o.body.mesh.visible,
      prompt: document.querySelector('#interact-prompt.visible span:last-child')?.textContent ?? null,
      card: card ? [...card.querySelectorAll('.orion-row')].map((row) => [row.querySelector('.keycap')?.textContent ?? '', row.lastElementChild?.textContent ?? '']) : null,
      caption: document.querySelector('#cinematic-caption.visible')?.textContent ?? null,
      panel: document.querySelector('.panel-overlay.visible') !== null,
      coach: document.querySelector('.coach-layer.shown .coach-count')?.textContent ?? null,
      levelCard: D.flow.levelCard.showing,
      onMap: d.map.orion !== null,
      way: d.map.way ? Array.from(d.map.way.points.slice(0, 2 * d.map.way.count)) : null,
      lamps: T ? T.lamps() : null,
      lampsSent: o.body.mesh.material.emissiveMap.version,
      saidAt: T && T.spoken.length ? T.spoken[T.spoken.length - 1].at : null,
      saidText: T && T.spoken.length ? T.spoken[T.spoken.length - 1].text : null,
      spoken: T ? T.spoken.length : 0,
      lastLine: T && T.spoken.length ? T.spoken[T.spoken.length - 1].key : null,
      seen: [...d.map.seen],
    };
  });
const spoken = (page) => page.evaluate(() => window.__orionTest.spoken);
const take = (page) => page.evaluate(() => window.__orionTest.take());

async function until(page, what, test, seconds = 30) {
  const end = Date.now() + seconds * 1000;
  for (;;) {
    const s = await snap(page);
    if (test(s)) return s;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}: ${JSON.stringify({ beat: s.beat, mode: s.mode, lamp: s.lamp, held: s.held, hushed: s.hushed, prompt: s.prompt, at: s.gone ? null : [+s.x.toFixed(1), +s.z.toFixed(1)], player: s.gone ? null : [+s.px.toFixed(1), +s.pz.toFixed(1)], caption: s.caption })}`);
    await page.waitForTimeout(100);
  }
}
/** Lets the game run for `seconds` of its own clock. */
async function gameSeconds(page, seconds) {
  const from = (await snap(page)).time;
  await until(page, `${seconds} s of game time`, (s) => s.gone || s.time - from >= seconds, seconds * 12 + 20);
}
const press = async (page, code) => {
  await page.keyboard.press(code);
  await page.waitForTimeout(160);
};

/** Stands the player at (x, z), the crosshair on (lx, ly, lz). */
const stand = (page, x, z, lx, ly, lz) =>
  page.evaluate(({ x, z, lx, ly, lz }) => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    const yaw = Math.atan2(-(lx - x), -(lz - z));
    scene.player.teleport({ x, y: 0, z, clone() { return this; } }, yaw);
    scene.player.rig.position.set(x, 0, z);
    scene.player.yaw = yaw;
    const eye = scene.camera.getWorldPosition(scene.camera.position.clone()).y || 1.7;
    scene.player.pitch = Math.atan2(ly - eye, Math.hypot(lx - x, lz - z));
  }, { x, z, lx, ly, lz });
/**
 * Stands the player `d` metres from the frame, facing one of its broad sides where there is clear
 * deck to stand on in its own room and, if it can be had, nothing else to use in reach, the
 * crosshair on its middle (or `off` radians to one side).
 */
const faceOrion = (page, d = 2.2, off = 0) =>
  page.evaluate(({ d, off, height }) => {
    const D = window.__DEBUG__;
    const scene = D.engine.getCurrentScene();
    const o = D.flow.orion;
    const g = o.gait;
    const boxes = scene.player.colliders.map((c) => c.box).filter((b) => b.min.x <= b.max.x && b.max.y > 0.25 && b.min.y < 1.8);
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const clear = (x, z) => boxes.every((b) => Math.hypot(x - clamp(x, b.min.x, b.max.x), z - clamp(z, b.min.z, b.max.z)) > 0.5);
    const room = o.nav.roomAt(g.x, g.z);
    // E on the frame gives way to every other target: a place with one of those in reach is the second choice.
    const others = scene.interaction.interactables.filter((it) => !it.yields && (!it.enabled || it.enabled())).map((it) => ({ range: it.range, at: it.object.getWorldPosition(scene.camera.position.clone()) }));
    let at = null;
    for (const turn of [0, Math.PI, Math.PI / 2, -Math.PI / 2, Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4]) {
      const x = g.x - Math.sin(g.yaw + turn) * d;
      const z = g.z - Math.cos(g.yaw + turn) * d;
      let open = clear(x, z) && o.nav.roomAt(x, z) === room;
      for (let k = 1; open && k < 8; k++) open = clear(g.x + ((x - g.x) * k) / 8, g.z + ((z - g.z) * k) / 8) || k < 3;
      if (!open) continue;
      const free = others.every((it) => Math.hypot(it.at.x - x, it.at.z - z) > it.range);
      if (free || !at) at = { x, z };
      if (free) break;
    }
    if (!at) return false;
    const yaw = Math.atan2(-(g.x - at.x), -(g.z - at.z)) + off;
    scene.player.teleport({ x: at.x, y: 0, z: at.z, clone() { return this; } }, yaw);
    scene.player.rig.position.set(at.x, 0, at.z);
    scene.player.yaw = yaw;
    const eye = scene.camera.getWorldPosition(scene.camera.position.clone()).y || 1.7;
    scene.player.pitch = Math.atan2(height * 0.55 - eye, d);
    return true;
  }, { d, off, height: ORION.HEIGHT });
/** Test set-up, not play: stands the frame somewhere, up and already met, and forgets what was measured. */
const place = (page, x, z, yaw = 0) =>
  page.evaluate(({ x, z, yaw }) => {
    const o = window.__DEBUG__.flow.orion;
    o.mind.place(x, z, yaw, true, true);
    window.__orionTest.reset();
  }, { x, z, yaw });
/** Walks up to the frame, looks at it and presses E: its card is up when this returns. */
async function hail(page) {
  // Being put down in front of it is not walking up to it: should the frame take it for that and
  // step out of the way, the player is stood in front of it again.
  for (let tries = 0; ; tries++) {
    await until(page, 'the frame to be at rest', (s) => s.still, 30);
    if (!(await faceOrion(page))) throw new Error('nowhere to stand to face the frame');
    // The prompt still up may be the one from where they stood before: a press then is a frame too soon.
    await gameSeconds(page, 0.1);
    try {
      await until(page, 'E to be offered on the frame', (s) => s.prompt === t('prompt.orion'), tries < 3 ? 5 : 30);
      break;
    } catch (e) {
      if (tries >= 3) throw e;
    }
  }
  await press(page, 'KeyE');
  return until(page, 'its card', (s) => s.card !== null, 6);
}
/** Presses the key beside `words` on its card. */
async function choose(page, words) {
  const s = await snap(page);
  const row = s.card?.find(([, w]) => w === words);
  if (!row) throw new Error(`"${words}" is not on its card: ${JSON.stringify(s.card)}`);
  await press(page, `Digit${row[0]}`);
}
const save = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}'), SAVE);
/** The game's state as its next save would write it (SaveSystem.save writes `gameState.toJSON()`). */
const held = (page) => page.evaluate(() => JSON.parse(window.__DEBUG__.gameState.toJSON()));
/** The lines it says once that the state, or a save, has as said. */
const saidIn = (state) => (state.flags ?? []).filter((flag) => flag.startsWith('orion_said_'));
/**
 * Looks at the game eight times over a second and a half, pressing the frame's own keys between
 * looks. (While a panel is open the scene's clock is stopped and nothing in the page is run each
 * frame, so what the frame does then can only be seen from out here.)
 */
async function looks(page, keys = ['Digit1', 'Digit2', 'Digit3']) {
  const seen = [await snap(page)];
  for (let i = 0; i < 7; i++) {
    if (i < keys.length) await press(page, keys[i]);
    else await page.waitForTimeout(160);
    seen.push(await snap(page));
  }
  return seen;
}
/** In every look: no card of its own, no prompt of its own, and the frame exactly where it was in the first. */
const unstirred = (seen) => seen.every((v) => v.card === null && v.prompt !== t('prompt.orion') && v.prompt !== t('prompt.orion.close') && v.x === seen[0].x && v.z === seen[0].z && v.yaw === seen[0].yaw);

// ------------------------------------------------------------------------------- from the layout

const half = (a) => a - Math.PI * Math.round(a / Math.PI);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** Whether a point is in the opening of a doorway that can be walked through, or within a metre of it either side. */
const inDoorway = (x, z) => PORTALS.find((p) => p.kind !== 'sealed' && Math.abs((p.axis === 'z' ? z : x) - p.at) < 1 && Math.abs((p.axis === 'z' ? x : z) - p.centre) < p.width / 2)?.id ?? null;
const boxStand = (id) => {
  const b = boxPoint(portal(id));
  return { x: b.x + b.nx * 1.2, z: b.z + b.nz * 1.2 };
};
/** Where the player stands to use each thing the story sends them to. */
const STANDS = [
  ['the power board', RELINK_TERMINAL.approachX, RELINK_TERMINAL.z],
  ['the flight seat', SEATS.turret.stand.x, SEATS.turret.stand.z],
  ['the helm', SEATS.helm.stand.x, SEATS.helm.stand.z],
  ...LOCKED_IDS.map((id) => [`the box at ${id}`, boxStand(id).x, boxStand(id).z]),
];
/** What is wrong with a place to stand about, if anything: in a doorway, or where the player stands to use something. */
function badPlace(x, z, anchors) {
  const door = inDoorway(x, z);
  if (door) return `in the doorway ${door}`;
  for (const [name, sx, sz] of STANDS) if (Math.hypot(x - sx, z - sz) < 0.9) return `where the player stands at ${name}`;
  for (const [ax, az] of anchors) if (Math.hypot(x - ax, z - az) < 0.9) return `on the thing at ${ax.toFixed(1)}, ${az.toFixed(1)}`;
  return null;
}
/** Where everything the player can press E on is, but the frame itself. */
const anchorsOf = (page) => page.evaluate(() => window.__DEBUG__.engine.getCurrentScene().interaction.interactables.filter((it) => !it.yields).map((it) => { const p = it.object.getWorldPosition(window.__DEBUG__.engine.getCurrentScene().camera.position.clone()); return [p.x, p.z]; }));
const known = (line) => ({ reached: (beat) => reached(line.beat, beat), seen: new Set(line.seen) });
/** The checks every stretch of walking is held to, from what the page measured over it. */
function walkedWell(m, where) {
  check(`[S2.9b] ${where}: it is never moved but by walking (no jump, drawn or not)`, m.jump <= 1e-6 && m.drawnJump <= 1e-6, `over its top speed and its turning by ${Math.max(m.jump, m.drawnJump).toFixed(3)} m in a frame at most; ${m.walked.toFixed(1)} m walked in ${m.frames} frames`);
  check(`[S2.9c] ${where}: it never snaps round`, m.spin <= SPIN_MOST + 0.05, `fastest ${m.spin.toFixed(2)} of ${SPIN_MOST.toFixed(2)} rad/s`);
  check(`[S2.9d] ${where}: on the mesh as drawn, a pad that is down stays where it was put and on the deck`, m.drawnFrames > 0 && m.slip < 1e-4 && m.under < 1e-4, `moved ${m.slip.toExponential(1)} m, off the deck ${m.under.toExponential(1)} m, over ${m.drawnFrames} drawn frames`);
  check(`[S2.6] ${where}: no vertex of its body is inside anything solid`, m.clip < 0.02, m.clipAt ? `${m.clip.toFixed(3)} m into ${JSON.stringify(m.clipAt)}` : 'none');
}

/** A lamp colour of the tuning as the renderer is given it: linear light, 0 to 1. */
const linear = (hex) => [16, 8, 0].map((shift) => ((hex >> shift) & 255) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const LAMP_COLOURS = { amber: linear(ORION.LAMP_AMBER), cool: linear(ORION.LAMP_COOL) };
/** Small lights: all those of one colour together are under a hundredth of the body's surface. */
const SMALL_LIGHTS = 0.01;
/** A lamp is lit from this share of its colour at full: under it, a texel is a byte or two of anything. */
const LIT_FROM = 0.03;
/**
 * The lamps as drawn (the page's T.lamps), read against the tuning's two colours: how brightly each
 * amber and each cool-white lamp is lit, as a share of its colour at full, by texel; and whatever is
 * lit that is neither, or is the bare steel.
 */
function lampsOf(texels) {
  const out = { amber: {}, cool: {}, other: [] };
  for (const [k, ...rgb] of texels) {
    let tint = null;
    for (const [name, colour] of Object.entries(LAMP_COLOURS)) {
      const top = colour.indexOf(Math.max(...colour));
      const level = rgb[top] / 255 / colour[top];
      if (rgb.every((v, i) => Math.abs(v - colour[i] * level * 255) <= 1.5)) tint ??= [name, level];
    }
    if (Math.max(...rgb) / 255 < LIT_FROM) continue;
    if (!tint || k === 0) out.other.push([k, ...rgb]);
    else if (tint[1] >= LIT_FROM) out[tint[0]][k] = tint[1];
  }
  return out;
}
const sum = (levels) => Object.values(levels).reduce((a, b) => a + b, 0);
/** Whether two readings of the lamps are the same, to the byte or two a texel is rounded by. */
const sameLamps = (a, b) => ['amber', 'cool'].every((tint) => Object.keys(a[tint]).length === Object.keys(b[tint]).length && Object.keys(a[tint]).every((k) => Math.abs(a[tint][k] - (b[tint][k] ?? -1)) < 0.02)) && a.other.length === b.other.length;
const shown = (look) => `amber ${JSON.stringify(Object.fromEntries(Object.entries(look.amber).map(([k, v]) => [k, +v.toFixed(2)])))}, cool white ${JSON.stringify(Object.fromEntries(Object.entries(look.cool).map(([k, v]) => [k, +v.toFixed(2)])))}${look.other.length ? `, and ${JSON.stringify(look.other)}` : ''}`;
/** How long a line of its own is spoken for: the rule its caption is held by (ui/orion.ts), 2.5 s and 0.35 s a word. */
const spokenFor = (text) => 2.5 + 0.35 * wordCount(text.slice(text.indexOf(':') + 1));
/** How many seconds of the game's clock it has had nothing to say and no card up. */
const quietFor = (v) => (v.card !== null ? 0 : v.saidAt === null ? Infinity : v.time - v.saidAt - spokenFor(v.saidText));
/**
 * The lamps as drawn standing about: read once it has been quiet for two seconds of the game's
 * clock, and again a second later; and how often they were sent to the graphics card in between.
 * (By when it last spoke and for how long a line is held, not by its caption: on a machine this
 * slow the caption's clock runs ahead of the game's.)
 */
async function quietLamps(page) {
  for (let tries = 0; ; tries++) {
    const first = await until(page, 'two seconds with nothing to say', (v) => quietFor(v) >= 2, 120);
    const second = await until(page, 'a second more', (v) => v.time - first.time >= 1, 60);
    if (second.spoken === first.spoken && second.card === null) return [lampsOf(first.lamps), lampsOf(second.lamps), second.lampsSent - first.lampsSent];
    if (tries >= 5) throw new Error('it was never quiet for three seconds');
  }
}
/** Its lamps as drawn, read again and again over `seconds` of the game's clock. */
async function lampSamples(page, seconds) {
  const looks = [];
  const from = (await snap(page)).time;
  for (;;) {
    const v = await snap(page);
    looks.push(lampsOf(v.lamps));
    if (v.time - from >= seconds) return looks;
    await page.waitForTimeout(30);
  }
}
/** Whether an amber lamp blinks over a run of readings: falls at least half of the way to the share of itself a waiting lamp drops to. */
const blinks = (looks) => [...new Set(looks.flatMap((look) => Object.keys(look.amber)))].some((k) => Math.min(...looks.map((look) => look.amber[k] ?? 0)) < (Math.max(...looks.map((look) => look.amber[k] ?? 0)) * (1 + ORION.WAIT_BLINK_LOW)) / 2);

const OBJECTIVES = { console: ['Route power at Electrical.', 'Restore the power.'], doorA: ['Reach the flight bay.'], bypassA: ['Bypass the door lock.'], flightSeat: ['Take the flight seat.'], approach: ['Fly to Kethra. Dodge the asteroids.'], doorB: ['Reach the bridge.'], bypassB: ['Bypass the door lock.'], pilot: ['Take the pilot’s seat.'] };
const says = (key) => `${t('orion.name')}: ${t(key)}`;
const section = async (n, name, run) => {
  if (!ONLY.includes(n)) return;
  console.log(`\n--- ${n}. ${name}`);
  const context = await browser.newContext({ viewport: VIEW });
  try {
    await run(context);
  } catch (e) {
    check(`${name}: ran to its end`, false, e.message.split('\n')[0]);
  }
  await context.close();
};
const turretDoor = portal('turretPort');
const bridgeDoor = portal('bridge');
const sideOf = (p) => (p.box.side === 'high' ? 1 : -1);
/** Stands the player at a locked door, or the box beside it, the crosshair on it. */
const atDoor = (page, p) => {
  const from = portalApproach(p, sideOf(p), 1.6);
  return stand(page, from.x, from.z, p.axis === 'z' ? p.centre : p.at, 1.4, p.axis === 'z' ? p.at : p.centre);
};
const atBox = (page, p) => {
  const b = boxPoint(p);
  return stand(page, b.x + b.nx * 1.7, b.z + b.nz * 1.7, b.x, BOX.y, b.z);
};
const atSeat = (page, seat) => stand(page, seat.stand.x, seat.stand.z, seat.x, 1.0, seat.z);

// ------------------------------------------------------------- 1. the blackout and the lights
let savedState = null;
await section(1, 'the blackout, the power board, the lights, and the frame waking', async (context) => {
  const page = await newPage(context);
  await aboard(page, 'beat=console');
  await prepare(page);
  const anchors = await anchorsOf(page);
  let s = await snap(page);
  const berth = { x: s.x, z: s.z };
  const elec = portal('commonsElec');
  check('[S5.9] through the blackout it is parked and asleep: drawn down, one dim lamp', s.mode === 'asleep' && s.lamp === 'sleep' && s.still && s.axle < ORION.AXLE - 0.1 && s.awake === 0, `${s.mode}, lamp ${s.lamp}, axle at ${s.axle.toFixed(2)} m`);
  check('[G3] beside Electrical’s doorway, not in it, and not where the player stands to use anything', badPlace(s.x, s.z, anchors) === null && Math.hypot(s.x - elec.at, s.z - elec.centre) < 4 && zoneAt(s.x, s.z) === 'commons', `${badPlace(s.x, s.z, anchors) ?? 'clear'}, at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
  check('[S5.5] it is not on the map before it has woken', !s.onMap);
  // What it is made of, and what the renderer already holds of it, before it has once been in view.
  const made = () =>
    page.evaluate(() => {
      const D = window.__DEBUG__;
      const mesh = D.flow.orion.body.mesh;
      const held = D.engine.renderer.properties.get(mesh.material);
      // Its meshes that a camera draws (the box the crosshair finds is on a layer of its own), and its lights.
      const eye = D.engine.getCurrentScene().camera.layers;
      const count = { drawn: 0, lights: 0 };
      mesh.traverse((c) => {
        if (c.isMesh && c.layers.test(eye)) count.drawn++;
        if (c.isLight) count.lights++;
      });
      return {
        ...count,
        materials: Array.isArray(mesh.material) ? mesh.material.length : 1,
        program: held.currentProgram?.id ?? null,
        programs: held.programs?.size ?? 0,
        skin: D.engine.renderer.properties.get(mesh.material.map).__webglTexture !== undefined,
      };
    });
  // A few seconds after boarding the engine goes from its quick lighting programs to the full
  // ones, in the background, for everything in the ship (Engine.upgradeQuickLights): waited out.
  await page.waitForFunction(() => window.__DEBUG__.engine.preparing > 0 || window.__DEBUG__.engine.upgradedKinds.size > 0, undefined, { timeout: 15000, polling: 100 }).catch(() => {});
  await page.waitForFunction(() => window.__DEBUG__.engine.preparing === 0, undefined, { timeout: 240000, polling: 250 });
  const cold = await made();
  check('[S7.7] out of sight in the Commons from where the player wakes, its shader is already compiled with the ship’s, and its skin uploaded', !s.visible && !(await snap(page)).visible && cold.program !== null && cold.skin, JSON.stringify(cold));
  check('[S7.1] its whole body is one mesh of one material: a single draw', cold.drawn === 1 && cold.materials === 1, JSON.stringify(cold));
  check('[S6.6] with no light of its own in it', cold.lights === 0);

  await faceOrion(page, 2.2);
  await gameSeconds(page, 0.3);
  s = await snap(page);
  await press(page, 'KeyE');
  const after = await snap(page);
  check('[S5.8] asleep, with the crosshair on it from two metres, E is not offered and does nothing', s.visible && s.prompt === null && after.card === null && after.mode === 'asleep' && after.spoken === 0, `prompt ${s.prompt}, then ${after.mode}`);
  // Its lamps as they are drawn, now and in the first frame it was in view.
  const asleep = lampsOf(s.lamps);
  const firstSeen = lampsOf((await page.evaluate(() => window.__orionTest.m.lit[0]?.lamps)) ?? []);
  check('[S5.9] asleep in the blackout, what is drawn of its lamps is one amber lamp and nothing else', Object.keys(asleep.amber).length === 1 && Object.keys(asleep.cool).length === 0 && asleep.other.length === 0, shown(asleep));
  check('[S5.9] and that lamp is lit from the first frame the frame is in view: it does not come on for being looked at', Object.keys(asleep.amber).length === 1 && sameLamps(firstSeen, asleep), `in its first frame in view: ${shown(firstSeen)}`);

  // The power board, as the story has it.
  await stand(page, RELINK_TERMINAL.approachX, RELINK_TERMINAL.z, RELINK_TERMINAL.x, RELINK_TERMINAL.y, RELINK_TERMINAL.z);
  await gameSeconds(page, 0.3);
  await press(page, 'KeyE');
  s = await until(page, 'the power board', (v) => v.panel, 8);
  const slept = await take(page);
  await page.waitForTimeout(600);
  let seen = await looks(page);
  let m = await take(page);
  s = await snap(page);
  check('[S5.8] the power board opens with ORION’s own line for it, as before', s.panel && s.caption === says('orion.relink.open'), `"${s.caption}"`);
  check('[S5.7a] with the power board open the frame does nothing: it is asleep, and the game is paused behind the board: no card, no prompt, no word, no step, whatever is pressed', seen.every((v) => v.panel && v.held && v.mode === 'asleep' && v.spoken === 0) && unstirred(seen) && slept.walked === 0 && m.frames === 0, `${seen.length} looks over ${(seen[seen.length - 1].time - seen[0].time).toFixed(1)} s of the game’s clock`);
  check('the board can be solved', await page.evaluate(() => window.__kethra.solve('wiring')));

  // The lights-return shot.
  await until(page, 'the lights returning', (v) => v.beat === 'lights' && v.cinematic, 15);
  await take(page);
  let hidden = true;
  let shots = 0;
  let quiet = true;
  for (;;) {
    s = await snap(page);
    if (s.beat === 'doorA' && s.free) break;
    shots++;
    if (s.mode !== 'asleep' || s.spoken !== 0 || Math.hypot(s.x - berth.x, s.z - berth.z) > 1e-6 || s.prompt !== null || s.card !== null) quiet = false;
    // From where the camera stands in Electrical, every corner of the body must be behind the wall
    // beside the doorway: its sight line crosses the wall's plane outside the opening.
    for (const [ex, ez] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const cx = s.x + (ex * ORION.SLAB_D) / 2;
      const cz = s.z + ez * HALF_WIDTH;
      const across = s.pz + ((cz - s.pz) * (elec.at - s.px)) / (cx - s.px);
      if (Math.abs(across - elec.centre) < elec.width / 2) hidden = false;
    }
    await page.waitForTimeout(120);
  }
  m = await take(page);
  check('[S5.7e] through the lights-return shot it does not stir: asleep, silent, where it was parked', quiet && shots > 5 && m.walked === 0 && m.cards === 0, `${shots} looks, ${m.frames} frames`);
  check('[S5.9] and it is out of that shot: every corner of it is behind the wall beside the doorway the camera looks through', hidden);

  // Awake.
  s = await until(page, 'the frame to wake', (v) => v.mode !== 'asleep', 20);
  check('[S5.8] it wakes only once the shot is over and the player has the game back', s.free && !s.cinematic && s.beat === 'doorA');
  s = await until(page, 'the frame to come over and speak', (v) => v.spoken > 0 && v.mode === 'idle' && v.still, 90);
  const begun = { game: await held(page), save: await page.evaluate((key) => localStorage.getItem(key), SAVE) };
  m = await take(page);
  const said = await spoken(page);
  const reach = Math.hypot(s.x - s.px, s.z - s.pz);
  check('[S0.1] with the lights back it stands up, walks to the player and stops short of them', reach > 1.2 && reach < ORION.MEET + 1.6 && m.walked > Math.hypot(s.x - berth.x, s.z - berth.z) - 0.5, `${reach.toFixed(1)} m from the player after ${m.walked.toFixed(1)} m`);
  check('[S2.7] turned to them as it speaks', Math.abs(half(s.yaw - Math.atan2(-(s.px - s.x), -(s.pz - s.z)))) < ORION.ATTEND_ANGLE + 0.15, `${((Math.abs(half(s.yaw - Math.atan2(-(s.px - s.x), -(s.pz - s.z)))) * 180) / Math.PI).toFixed(0)} degrees off`);
  check('[S4.5] its first words are its own, said once', said.length === 1 && said[0].key === 'orion.body.wake' && said[0].text === says('orion.body.wake'), JSON.stringify(said.map((l) => l.text)));
  check('[S5.8] and it kept them until the level’s cards and ORION’s other lines were done', said[0].card === null && said[0].over === null && !said[0].hushed && !said[0].held);
  check('[S4.6a] they give nothing away', leaksOf(said[0].text, known(said[0])).length === 0, leaksOf(said[0].text, known(said[0])).join(', '));
  check('[S6.5b] its lamps change while it speaks, from the amber it stands about with', (m.lamps.talk ?? 0) > 0 && (m.lamps.idle ?? 0) > 0, JSON.stringify(m.lamps));
  check('[S5.5] and now it is on the map', s.onMap);
  const warm = await made();
  check('[S7.7] woken, walked and spoken, its lamps changing, it is drawn by that same program: none was compiled for it in play', warm.program === cold.program && warm.programs === cold.programs, `${JSON.stringify(warm)} after ${JSON.stringify(cold)}`);
  check('[S7.6] and is still one draw with no light in it', warm.lights === 0 && warm.drawn === 1);
  walkedWell(m, 'from its berth through Electrical’s doorway');
  check('[G3] where it stopped is no doorway and nothing the player uses', badPlace(s.x, s.z, anchors) === null, badPlace(s.x, s.z, anchors) ?? '');
  // A line it says once is kept as said when it has had its time (ui/orion.ts gives each line its seconds), not as it
  // begins: a flag in the game's state. Saying it is no checkpoint: the save stays as the story last wrote it, and
  // what it has said goes into the save the story next writes (section 4 sees that at the first locked door).
  const introduced = (state) => saidIn(state).includes('orion_said_orion.body.wake');
  const needs = 2.5 + 0.35 * wordCount(t('orion.body.wake'));
  for (let tries = 0; tries < 300 && !introduced(await held(page)); tries++) await page.waitForTimeout(100);
  const keptAfter = (await snap(page)).time - said[0].at;
  savedState = await held(page);
  check('[S4.3] that it has introduced itself is kept once that line has had its time, and not before', !introduced(begun.game) && introduced(savedState) && keptAfter >= needs - 0.5, `${introduced(begun.game) ? 'kept as it began' : 'not kept as it began'}; ${introduced(savedState) ? `kept ${keptAfter.toFixed(1)} s on` : 'never kept'}; the line needs ${needs.toFixed(1)} s`);
  await gameSeconds(page, 1);
  const stored = await page.evaluate((key) => localStorage.getItem(key), SAVE);
  check('[S5.8] and saying it wrote no save: what is stored is what the story’s last checkpoint wrote', stored !== null && stored === begun.save && !introduced(JSON.parse(stored)), stored === begun.save ? `${stored?.length ?? 0} characters, unchanged` : `the save was written again: [${saidIn(JSON.parse(stored ?? '{}'))}] in it`);
  // Its lamps as they were drawn while it spoke its first line (the reading with most cool white
  // in it, and every reading for anything lit that is no lamp of its two colours), and as they
  // are drawn standing about once it has gone quiet: twice, a second apart.
  const [idle, later, sent] = await quietLamps(page);
  const while1 = [...m.lit, ...(await page.evaluate(() => window.__orionTest.m.lit))].filter((e) => e.at >= said[0].at && e.at <= said[0].at + spokenFor(said[0].text)).map((e) => lampsOf(e.lamps));
  const talk = while1.reduce((most, look) => (most === null || sum(look.cool) > sum(most.cool) ? look : most), null) ?? lampsOf([]);
  talk.other.push(...while1.flatMap((look) => look.other));
  const levels = (look) => [...Object.values(look.amber), ...Object.values(look.cool)];
  const area = await page.evaluate(() => window.__orionTest.lampArea());
  const share = (tint) => [asleep, idle, talk].flatMap((look) => Object.keys(look[tint])).filter((k, i, all) => all.indexOf(k) === i).reduce((a, k) => a + (area[k] ?? 0), 0);
  check('[S6.5a] standing about, what is drawn of its lamps is mostly amber, gentle (none at full) and steady', Object.keys(idle.amber).length >= 1 && sum(idle.amber) > sum(idle.cool) && levels(idle).every((v) => v < 0.99) && idle.other.length === 0 && sameLamps(idle, later), `${shown(idle)}; a second on, ${shown(later)}`);
  check('[S7.1] and lamps that stay as they are are not sent to the graphics card again', sent === 0, `${sent} times in that second`);
  check('[S6.5b] while it speaks a different light is drawn: cool-white lamps that are dark when it stands about, and still none over full', Object.keys(talk.cool).length > Object.keys(idle.cool).length && sum(talk.cool) > sum(idle.cool) && levels(talk).every((v) => v <= 1.01) && talk.other.length === 0, `${shown(talk)}; standing about, ${shown(idle)}`);
  check('[S5.9] and the one lamp it sleeps with is dimmer than the same lamp when it is up', Object.entries(asleep.amber).every(([k, v]) => v < (idle.amber[k] ?? 0)), `${shown(asleep)} asleep`);
  const eyes = await page.evaluate(() => window.__orionTest.eyes());
  check('[S1.7] none of its lamps are a pair, alike and level, that would read as eyes', eyes.places >= 10 && eyes.pairs === 0, `${eyes.places} lit places, ${eyes.pairs} pairs`);
  check('[S1.6a] its amber lights are small, and of the one amber', share('amber') > 0 && share('amber') < SMALL_LIGHTS && [asleep, idle, talk].every((look) => look.other.length === 0), `${(100 * share('amber')).toFixed(2)}% of its surface`);
  check('[S1.6b] its cool-white lights are small, and of the one cool white', share('cool') > 0 && share('cool') < SMALL_LIGHTS && (area[0] ?? 0) > 1 - 2 * SMALL_LIGHTS, `${(100 * share('cool')).toFixed(2)}% of its surface; ${(100 * (area[0] ?? 0)).toFixed(2)}% of it is unlit`);
  await page.close();
});

// ------------------------------------------------------------------------- 2. Continue
await section(2, 'Continue from a save in which it has introduced itself', async (context) => {
  // The save is the game's state as section 1 left it: what the story's next checkpoint would have written.
  if (!savedState) throw new Error('section 1 left no save to continue from');
  await context.addInitScript(({ key, json }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, json);
  }, { key: SAVE, json: JSON.stringify(savedState) });
  const page = await newPage(context);
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.title-screen.revealed', { timeout: 90000 });
  await page.getByRole('button', { name: /Continue/ }).click();
  await page.waitForFunction(SHIP, undefined, { timeout: 240000, polling: 200 });
  await prepare(page);
  const anchors = await anchorsOf(page);
  let s = await snap(page);
  const d = Math.hypot(s.x - s.px, s.z - s.pz);
  check('[S3.6] it is up and standing about near the player, not on top of them', s.mode === 'idle' && s.awake === 1 && d >= ORION.BOARD_NEAR - 0.3 && d <= ORION.BOARD_FAR + 0.5, `${s.mode}, ${d.toFixed(1)} m away`);
  check('[G3] and not in a doorway or where the player stands to use something', badPlace(s.x, s.z, anchors) === null, badPlace(s.x, s.z, anchors) ?? '');
  await gameSeconds(page, 12);
  s = await snap(page);
  const said = await spoken(page);
  check('[S4.3] it does not introduce itself a second time', !said.some((l) => l.key === 'orion.body.wake'), JSON.stringify(said.map((l) => l.key)));
  const m = await take(page);
  check('[G2] it was stood there while the screen was covered, and has not been moved since', m.jump <= 1e-6 && m.drawnJump <= 1e-6);
  await page.close();
});

// ---------------------------------------------- 3. E, the card, what it is asked, a shut door
await section(3, 'E on it and on the story’s things, its card, following, staying, a shut door', async (context) => {
  const page = await newPage(context);
  await aboard(page, 'beat=doorA');
  await prepare(page);
  const anchors = await anchorsOf(page);
  const door = turretDoor;
  const side = sideOf(door);

  // The locked door the story sends the player to, with the frame stood between them and it.
  await atDoor(page, door);
  await until(page, 'the door’s own prompt', (v) => v.prompt !== null, 15);
  let s = await snap(page);
  const doorPrompt = s.prompt;
  const between = portalApproach(door, side, 0.8);
  await place(page, between.x, between.z, 0);
  await gameSeconds(page, 0.3);
  const crossed = await page.evaluate(() => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    const ray = scene.interaction.raycaster;
    const far = ray.far;
    ray.far = 10;
    const hit = ray.intersectObject(window.__DEBUG__.flow.orion.proxy, true, []).length > 0;
    ray.far = far;
    return hit;
  });
  s = await snap(page);
  check('[G1] with the frame standing between the player and the locked door, crosshair through both, E is the door’s', crossed && doorPrompt !== t('prompt.orion') && s.prompt === doorPrompt, `the crosshair ${crossed ? 'is' : 'is not'} on the frame; prompt "${s.prompt}", the door’s is "${doorPrompt}"`);
  await press(page, 'KeyE');
  s = await until(page, 'the door to answer', (v) => v.beat === 'bypassA', 8);
  check('[G1] and pressing it moves the story on, not the frame: the door answers, no card', s.beat === 'bypassA' && s.card === null && !s.attending && s.caption === says('orion.door.locked'), `beat ${s.beat}, "${s.caption}"`);
  // The line is the story's, and ORION's: the frame is seen to say it. (Read here, and held against how it stands about further on.)
  await gameSeconds(page, 0.3);
  const telling = await snap(page);
  s = await until(page, 'the frame to move out of the doorway it was stood in', (v) => v.still && Math.hypot(v.x - between.x, v.z - between.z) > 0.8, 30);
  await gameSeconds(page, 3);
  s = await snap(page);
  check('[G3] stood in a doorway by this test, it walks out of it on its own', badPlace(s.x, s.z, anchors) === null, `now at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}: ${badPlace(s.x, s.z, anchors) ?? 'clear'}`);

  // The lock's box. The frame keeps off where the player stands at it, so this test stands it there
  // itself, the player already in place: square between them and the box, then to one side of it.
  const box = boxPoint(door);
  await atBox(page, door);
  await until(page, 'the box’s own prompt', (v) => v.prompt === t('prompt.box'), 15);
  await gameSeconds(page, 1.2);
  /** Stands the frame at a place and the crosshair on its middle; says, a moment on, whether the crosshair is on it and what E reads. */
  const eyed = async (x, z) => {
    s = await snap(page);
    await place(page, x, z, Math.atan2(-(s.px - x), -(s.pz - z)));
    await stand(page, s.px, s.pz, x, ORION.HEIGHT * 0.6, z);
    await gameSeconds(page, 0.3);
    const hit = await page.evaluate(() => {
      const ray = window.__DEBUG__.engine.getCurrentScene().interaction.raycaster;
      const far = ray.far;
      ray.far = 10;
      const on = ray.intersectObject(window.__DEBUG__.flow.orion.proxy, true, []).length > 0;
      ray.far = far;
      return on;
    });
    return { hit, prompt: (await snap(page)).prompt };
  };
  let eye = await eyed(box.x + box.nx * 0.85, box.z + box.nz * 0.85);
  check('[G1] the frame stood square between the player and the lock’s box, E is still the box’s', eye.hit && eye.prompt === t('prompt.box'), `the crosshair ${eye.hit ? 'is' : 'is not'} on the frame; prompt "${eye.prompt}"`);
  // Along the wall from the box, on the side away from the door: the crosshair on the frame alone, the box off to one side of the view.
  const along = -Math.sign(door.centre - box.x);
  eye = await eyed(box.x + (box.nz !== 0 ? along * 1.1 : box.nx * 0.9), box.z + (box.nx !== 0 ? along * 1.1 : box.nz * 0.9));
  check('[G1] and stood to one side of it, the crosshair on the frame alone, E is the box’s yet', eye.hit && eye.prompt === t('prompt.box'), `the crosshair ${eye.hit ? 'is' : 'is not'} on the frame; prompt "${eye.prompt}"`);

  // On open deck, nothing else to press.
  await place(page, -9, 26, 0);
  await faceOrion(page, 2.2);
  await gameSeconds(page, 0.3);
  s = await until(page, 'E on the frame', (v) => v.prompt !== null, 20);
  check('[S5.1] on open deck with the crosshair on it, the game’s own prompt offers it: E, Talk to ORION', s.prompt === t('prompt.orion') && (await page.evaluate(() => document.querySelector('#interact-prompt.visible .keycap')?.textContent)) === 'E', `"${s.prompt}"`);
  await faceOrion(page, 2.2, 0.7);
  await gameSeconds(page, 0.3);
  check('[G1] the crosshair off it, it is not offered: it has no claim on E from nearby', (await snap(page)).prompt === null);
  await faceOrion(page, ORION.TALK_RANGE + 1.3);
  await gameSeconds(page, 0.3);
  check('[S5.1] nor from farther off than talking distance', (await snap(page)).prompt === null);
  // Through the wall between Electrical and the Commons.
  const wall = portal('commonsElec');
  await place(page, wall.at + 1, wall.centre + wall.width / 2 + 2.2, Math.PI / 2);
  await stand(page, wall.at - 0.8, wall.centre + wall.width / 2 + 2.2, wall.at + 1, ORION.HEIGHT * 0.55, wall.centre + wall.width / 2 + 2.2);
  await gameSeconds(page, 0.3);
  s = await snap(page);
  check('[G1] nor through a wall, from 1.8 m away in the next room', s.prompt === null && Math.hypot(s.x - s.px, s.z - s.pz) < 2, `prompt ${s.prompt}`);

  // The card.
  await place(page, -9, 26, 0);
  await stand(page, -9, 20, -9, 1, 26);
  await gameSeconds(page, 1);
  s = await hail(page);
  check('[S5.2] E on it puts up a card of three things to ask: the way, to be led, to be walked with', JSON.stringify(s.card) === JSON.stringify([['1', t('orion.card.way')], ['2', t('orion.card.lead')], ['3', t('orion.card.with')]]), JSON.stringify(s.card));
  check('[S5.2] the card takes nothing from the player: no panel, the view and the legs still theirs', !s.panel && s.enabled && !s.held && s.free);
  // In a laptop's browser window, with the mouse free (a headless page cannot capture it, so
  // "Click to look around" is up) and a caption two lines deep: a copy of the caption's own
  // element, laid out by the same rules, so that the game's own is not touched.
  const size = page.viewportSize();
  await page.setViewportSize({ width: 1366, height: 657 });
  const across = await page.evaluate(async (words) => {
    const frame = () => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
    const real = document.querySelector('#cinematic-caption');
    const copy = real.cloneNode(false);
    const text = document.createElement('span');
    text.textContent = words;
    copy.appendChild(text);
    copy.classList.add('visible');
    real.after(copy);
    await frame();
    const card = document.querySelector('.orion-card.visible')?.getBoundingClientRect();
    const lines = Math.round(text.getBoundingClientRect().height / parseFloat(getComputedStyle(text).lineHeight));
    const out = [['the mouse hint', document.querySelector('.look-prompt.visible .look-prompt-inner')], ['the E prompt', document.querySelector('#interact-prompt.visible')], ['the caption', text]].filter(([, el]) => {
      if (!card || !el || getComputedStyle(el).visibility === 'hidden') return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.left < card.right && card.left < r.right && r.top < card.bottom && card.top < r.bottom;
    });
    copy.remove();
    await frame();
    return { card: !!card, lines, over: out.map(([name]) => name), inside: !!card && card.left >= 0 && card.right <= innerWidth };
  }, `ORION: ${t('orion.way.far', { n: '128', way: t('orion.dir.stbd'), place: t('orion.place.stbdEngine') })} ${t('orion.way.near', { n: '128', way: t('orion.dir.stbd') })}`);
  await page.setViewportSize(size);
  check('[S5.2] in a laptop’s browser window, the mouse free and a caption two lines deep, nothing else on screen is drawn across its card', across.card && across.lines >= 2 && across.over.length === 0 && across.inside, JSON.stringify(across));
  await gameSeconds(page, 2.5);
  s = await snap(page);
  const facing = Math.abs(half(s.yaw - Math.atan2(-(s.px - s.x), -(s.pz - s.z))));
  check('[A6] spoken to, it stands still and turns its broad face to the player', s.still && facing < ORION.ATTEND_ANGLE + 0.1, `${((facing * 180) / Math.PI).toFixed(0)} degrees off`);
  check('[S6.5b] and its lamps are the ones it talks with', s.lamp === 'talk', s.lamp);
  const asked = lampsOf(s.lamps);
  check('[S5.2c] E again reads "Never mind"', s.prompt === t('prompt.orion.close'), `"${s.prompt}"`);
  await press(page, 'KeyE');
  s = await snap(page);
  check('[S5.2c] and puts the card away with nothing asked', s.card === null && s.mode === 'idle');
  // Its lamps as they were drawn with the card up, against how they are drawn standing about.
  const [stood] = await quietLamps(page);
  const story = lampsOf(telling.lamps);
  check('[S6.5b] and as drawn while the story told ORION’s line about the door: the frame was seen to say it', telling.caption === says('orion.door.locked') && Object.keys(story.cool).length > Object.keys(stood.cool).length && sum(story.cool) > sum(stood.cool) && story.other.length === 0, `"${telling.caption}", ${shown(story)}`);
  check('[S6.5b] as drawn, with its card up cool-white lamps are lit that are dark when it stands about', Object.keys(asked.cool).length > Object.keys(stood.cool).length && sum(asked.cool) > sum(stood.cool) && asked.other.length === 0 && stood.other.length === 0, `${shown(asked)}; standing about, ${shown(stood)}`);
  // Someone else's line comes up over its card: put there by this test as the game's captions are, a
  // span in the caption's own element, once the frame's own line has gone.
  await until(page, 'its own line to be over', (v) => v.caption === null, 30);
  await hail(page);
  await page.evaluate(() => {
    const caption = document.querySelector('#cinematic-caption');
    const line = document.createElement('span');
    line.textContent = 'A line that is not the frame’s.';
    caption.replaceChildren(line);
    caption.classList.add('visible');
  });
  s = await until(page, 'it to hear the other line', (v) => v.hushed, 10);
  await gameSeconds(page, 0.5);
  s = await snap(page);
  check('[S5.2c] with someone else’s line up over its card, the card stays and E still reads "Never mind"', s.hushed && s.card !== null && s.attending && s.prompt === t('prompt.orion.close'), `hushed ${s.hushed}, card ${s.card ? 'up' : 'away'}, prompt "${s.prompt}"`);
  await press(page, 'KeyE');
  s = await snap(page);
  check('[S5.2c] and E still puts it away', s.hushed && s.card === null && !s.attending, `hushed ${s.hushed}, card ${s.card ? 'up' : 'away'}`);
  await gameSeconds(page, 0.5);
  s = await snap(page);
  check('[S5.8] and while that line is up E does not bring the card back', s.hushed && s.prompt === null && !s.offering, `prompt "${s.prompt}"`);
  await page.evaluate(() => document.querySelector('#cinematic-caption').classList.remove('visible'));
  await until(page, 'the floor to be free again', (v) => !v.hushed, 20);
  await hail(page);
  await stand(page, -9, 26 - ORION.ATTEND_RANGE - 2, -9, 1, 0);
  s = await until(page, 'the card to go when the player walks off', (v) => v.card === null, 10);
  check('[S5.2] walked away from, the card goes of itself', s.card === null && !s.attending);

  // Where do I go?
  await place(page, -9, 26, 0);
  await stand(page, -9, 20, -9, 1, 26);
  await gameSeconds(page, 1);
  await hail(page);
  const before = await snap(page);
  const expected = await page.evaluate(({ px, pz, gx, gz }) => window.__orionTest.route(px, pz, gx, gz), { px: before.px, pz: before.pz, gx: before.gx, gz: before.gz });
  await take(page);
  await choose(page, t('orion.card.way'));
  // Its answer waits for any line of its own that is still up.
  s = await until(page, 'it to say the way', (v) => /^orion\.way\./.test(v.lastLine ?? '') && v.caption !== null, 30);
  let said = await spoken(page);
  const told = said[said.length - 1];
  const parts = /^ORION: (?:It is )?(\d+) metres,? (toward the bow|aft|to port|to starboard)(?: through ([^.]+))?\./.exec(told.text);
  check('[S5.2a] asked the way, it says how far and which way by the ship', parts !== null && ['orion.way.far', 'orion.way.room', 'orion.way.near'].includes(told.key), `"${told.text}"`);
  check('[S5.2a] the distance is the walk as the deck stands, measured here over the same colliders', parts !== null && expected > 0 && Math.abs(Number(parts[1]) - expected) <= 0.15 * expected + 2, `it says ${parts?.[1]} m; the shortest walk is ${expected.toFixed(1)} m`);
  check('[S4.6a] and it names no room the player has not seen', leaksOf(told.text, known(told)).length === 0 && (parts?.[3] === undefined || told.seen.some((id) => t(`orion.place.${id}`) === parts[3] || parts[3] === t('orion.place.hall'))), `"${parts?.[3] ?? ''}" with [${told.seen}] seen`);
  s = await snap(page);
  const way = s.way;
  check('[S5.2a] the way is put on the map, from the player to where they stand for the next thing', way !== null && way.length >= 4 && Math.hypot(way[0] - before.px, way[1] - before.pz) < 0.6 && Math.hypot(way[way.length - 2] - before.gx, way[way.length - 1] - before.gz) < 0.6, way ? `${way.length / 2} corners, ending at ${way[way.length - 2].toFixed(1)}, ${way[way.length - 1].toFixed(1)}` : 'none');
  if (way) {
    const first = Math.atan2(way[2] - way[0], way[3] - way[1]);
    const word = Math.abs(Math.cos(first)) >= Math.abs(Math.sin(first)) ? (Math.cos(first) < 0 ? 'toward the bow' : 'aft') : Math.sin(first) < 0 ? 'to port' : 'to starboard';
    check('[S5.2a] and the way it says is the way that line sets off (the bow is toward -z, port to the left of it)', parts?.[2] === word, `it says "${parts?.[2]}"; the line sets off ${word}`);
    let through = null;
    for (let k = 2; k < way.length; k += 2) {
      for (const p of PORTALS) {
        if (p.kind !== 'locked') continue;
        const [a0, a1, b0, b1] = p.axis === 'z' ? [way[k - 1], way[k - 2], way[k + 1], way[k]] : [way[k - 2], way[k - 1], way[k], way[k + 1]];
        if ((a0 - p.at) * (b0 - p.at) < 0 && Math.abs(a1 + ((b1 - a1) * (p.at - a0)) / (b0 - a0) - p.centre) <= p.width / 2) through = p.id;
      }
    }
    check('[S3.10a] the way it gives goes through no locked door (all three are shut)', through === null, through ?? '');
  }
  await gameSeconds(page, ORION.SHOW_SECONDS + 1.5);
  let m = await take(page);
  check('[S5.4b] and it raises a slab along it', m.gestures > 0 && m.pointYaw !== null, `${m.gestures} frames with a slab up`);
  check('[S4.2] one line for it, no more', (await spoken(page)).length === said.length);

  // Out of the player's way. Two seconds' warning is what a machine that turns before it walks can
  // use: the player comes straight at it across open deck at a walk, from that far off, and on past.
  const warning = 2 * 3.8;
  await place(page, -18, 28, 0);
  await stand(page, -18, 28 - warning, -18, 1.2, 28);
  await gameSeconds(page, 1.5);
  await take(page);
  await page.evaluate(() => window.__orionTest.walkTo([[-18, 30]], 3.8));
  s = await until(page, 'the player to have walked through where it stood', (v) => Math.abs(v.pz - 30) < 0.1, 40);
  m = await take(page);
  check('[S3.5c] walked straight at, with two seconds’ warning, it is out of the way before the player gets there', m.nearest >= 0.75, `never nearer than ${m.nearest.toFixed(2)} m`);
  walkedWell(m, 'stepping out of the player’s way');
  s = await until(page, 'it to settle', (v) => v.still && v.mode === 'idle', 40);
  check('[G3] and where it has stepped to is no doorway and nothing the player uses', badPlace(s.x, s.z, anchors) === null, badPlace(s.x, s.z, anchors) ?? '');

  // With no warning at all it cannot be out of the way: then it is walked through, for it is nothing
  // the player collides with. The same second and a half of W, the game's own walking, with the
  // frame in the way and with it elsewhere.
  const strode = async (inTheWay) => {
    await place(page, -18, inTheWay ? 28 : 20, 0);
    await stand(page, -18, 26.4, -18, 1.2, 28);
    await gameSeconds(page, 0.5);
    await take(page);
    const a = await snap(page);
    await page.keyboard.down('KeyW');
    await until(page, 'a second and a half of walking', (v) => v.time - a.time >= 1.5, 40);
    const b = await snap(page);
    await page.keyboard.up('KeyW');
    return { went: b.pz - a.pz, seconds: b.time - a.time, nearest: (await take(page)).nearest };
  };
  const free = await strode(false);
  const barred = await strode(true);
  const col = await page.evaluate(() => {
    const scene = window.__DEBUG__.engine.getCurrentScene();
    const o = window.__DEBUG__.flow.orion;
    return scene.player.colliders.some((c) => !c.box.isEmpty() && c.box.containsPoint({ x: o.gait.x, y: 0.8, z: o.gait.z }));
  });
  check('[D8] it is no obstacle: walking into it from a step away, the player goes through where it stands and is as far on as with nothing there', free.went > 3 && barred.nearest < hipX(ORION, 3) && barred.went / barred.seconds >= (free.went / free.seconds) * 0.95 && !col, `${barred.went.toFixed(2)} m in ${barred.seconds.toFixed(2)} s, passing ${barred.nearest.toFixed(2)} m from its middle; ${free.went.toFixed(2)} m in ${free.seconds.toFixed(2)} s with the deck clear`);

  // Walk with me. The player has their back to it and walks off: across the Commons, through the
  // doorway into the port passage, and on down it.
  await place(page, -17, 27, 0);
  s = await hail(page);
  await choose(page, t('orion.card.with'));
  s = await until(page, 'it to fall in', (v) => v.mode === 'following', 6);
  await until(page, 'it to say so', (v) => ORION_LINES.withGo.includes(v.lastLine), 30);
  said = await spoken(page);
  check('[S3.2] asked to walk with the player it says so and falls in', ORION_LINES.withGo.includes(said[said.length - 1].key), said[said.length - 1].text);
  await gameSeconds(page, ORION.HOLD_SECONDS + 0.6);
  await take(page);
  const cp = portal('commonsPort');
  const route = [[-20, cp.centre + 3], [cp.at + 1.5, cp.centre], [cp.at - 2.5, cp.centre], [-31, cp.centre]];
  s = await snap(page);
  const ahead = ((route[0][0] - s.px) * (s.x - s.px) + (route[0][1] - s.pz) * (s.z - s.pz)) / (Math.hypot(route[0][0] - s.px, route[0][1] - s.pz) * Math.hypot(s.x - s.px, s.z - s.pz));
  await page.evaluate(({ route }) => window.__orionTest.walkTo(route, 3.8), { route });
  await until(page, 'the player to finish the walk', (v) => Math.hypot(v.px - route[3][0], v.pz - route[3][1]) < 0.1, 90);
  m = await take(page);
  const middle = (list) => list.slice().sort((a, b) => a - b)[list.length >> 1] ?? 0;
  check('[A4] following a player who walks off at a full walk, it keeps a few metres behind them', ahead < 0 && m.moving > 30 && middle(m.apart) > 1.2 && middle(m.apart) <= 6.5 && m.farthest <= 9 && m.nearest > 0.8, `${middle(m.apart).toFixed(1)} m in the middle of the walk, ${m.farthest.toFixed(1)} m at most, never nearer than ${m.nearest.toFixed(1)} m, over ${m.moving} frames`);
  check('[A4] behind them or beside, not out in front', m.behind / Math.max(1, m.moving) > 0.85, `${((100 * m.behind) / Math.max(1, m.moving)).toFixed(0)}% of the walk`);
  walkedWell(m, 'following through the Commons’ doorway into the port passage');
  // Its whole update in each frame of that walk, those in which it looked for its way again among them.
  // (All but the slowest one or two: in a run of a hundred this machine puts one aside in mid-frame for something else.)
  const costs = m.cost.slice().sort((a, b) => a - b);
  const mean = costs.reduce((a, b) => a + b, 0) / costs.length;
  const worst = costs[Math.floor(0.98 * (costs.length - 1))];
  check('[S7.8] following costs the game no frame: under a millisecond of one on average, and in 98 of a hundred under half of a sixtieth of a second', costs.length > 30 && mean < 1 && worst < 1000 / 60 / 2, `${mean.toFixed(3)} ms on average, 98 in a hundred under ${worst.toFixed(2)}, ${costs[costs.length - 1].toFixed(2)} at most, over ${costs.length} frames of walking after them`);
  // Its sounds over that walk. (The page's audio runs once a key has been pressed, as it has.)
  const voices = () =>
    page.evaluate(() => {
      const made = window.__DEBUG__.flow.orion.sounds;
      return { running: window.__DEBUG__.audio.running(), state: made.ctx?.state ?? null, sources: made.sources.length, level: made.level };
    });
  const pool = await voices();
  const n = (count) => count ?? 0;
  check('[S6.1] every pad that comes down in the walk is heard, and nothing is heard that did not come down', n(m.events.plant) > 10 && n(m.heard.step) === n(m.events.plant), `${n(m.heard.step)} steps heard for ${n(m.events.plant)} pads down`);
  check('[S6.2] every slab lifted and every turn on the pads has its servo', n(m.events.lift) > 10 && n(m.heard.lift) === n(m.events.lift) && n(m.heard.servo) === n(m.events.pivot), `${n(m.heard.lift)} for ${n(m.events.lift)} lifts, ${n(m.heard.servo)} for ${n(m.events.pivot)} turns`);
  check('[S7.5] all of it on six voices made once and left running: three of noise, two of tone, the hum', pool.running && pool.state === 'running' && pool.sources === 6, JSON.stringify(pool));
  let stopped = (await snap(page)).time;
  s = await until(page, 'it to come to rest by the player', (v) => v.still && v.mode === 'following' && Math.hypot(v.x - v.px, v.z - v.pz) <= ORION.FOLLOW_FAR + 0.6, 40);
  check('[A4] when they stop it is standing by them within a few seconds', s.time - stopped <= 6, `${(s.time - stopped).toFixed(1)} s after`);
  await gameSeconds(page, 3);
  m = await take(page);
  const rests = n(m.events.reach) + n(m.events.settle);
  check('[S6.3] coming to rest by them it clicks, once for each time it stops', rests >= 1 && n(m.heard.click) === rests, `${n(m.heard.click)} clicks for ${rests} stops`);
  const near = await voices();
  check('[S6.1] heard from where it stands, by the player, and no more voices made for it', near.sources === pool.sources && near.level > 0 && near.level <= 1, JSON.stringify(near));
  // Its two notes, for each dialogue begun. A hail's sound in the frame after the key; a line's in the frame it begins.
  const notes = await page.evaluate(() => ({ at: window.__orionTest.notes, hails: window.__orionTest.hails, lines: window.__orionTest.spoken.map((l) => l.at) }));
  const frame = 0.3;
  const forHail = (n, h) => n >= h && n - h <= frame;
  const unsounded = [...notes.hails.filter((h) => !notes.at.some((n) => forHail(n, h))).map((h) => `hailed at ${h.toFixed(1)} s`), ...notes.lines.filter((l) => !notes.at.some((n) => n <= l + 0.02 && l - n <= ORION.NOTE_GAP + frame)).map((l) => `a line at ${l.toFixed(1)} s`)];
  const stray = notes.at.filter((n) => !notes.hails.some((h) => forHail(n, h)) && !notes.lines.some((l) => Math.abs(n - l) <= 0.02));
  const twice = notes.at.filter((n, i) => i > 0 && n - notes.at[i - 1] < ORION.NOTE_GAP - 0.1);
  const bare = notes.hails.filter((h) => !notes.lines.some((l) => l >= h && l - h <= ORION.NOTE_GAP + frame)).length;
  check(
    '[S6.4] its two notes sound each time it is hailed and each time it begins a line, once where a line comes with the hail, and for nothing else',
    notes.hails.length >= 4 && notes.lines.length >= 3 && bare >= 1 && bare < notes.hails.length && unsounded.length === 0 && stray.length === 0 && twice.length === 0,
    `${notes.at.length} for ${notes.hails.length} hails, ${bare} of them with no line, and ${notes.lines.length} lines${unsounded.length ? `; none for ${unsounded.join(', ')}` : ''}${stray.length ? `; ${stray.length} for nothing, at ${stray.map((n) => n.toFixed(1)).join(', ')} s` : ''}${twice.length ? `; ${twice.length} twice over` : ''}`,
  );
  s = await snap(page);
  let by = Math.hypot(s.x - s.px, s.z - s.pz);
  check('[A4] near them, not on them', by > 1 && by < ORION.FOLLOW_FAR + 0.6 && zoneAt(s.x, s.z) !== null, `${by.toFixed(1)} m away, in ${zoneAt(s.x, s.z)}`);
  check('[G3] and not in the doorway they came through', inDoorway(s.x, s.z) === null, `${inDoorway(s.x, s.z) ?? 'clear'} at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
  // Its body's own update, called as the game calls it 144 times in a second: far off and near,
  // on a copy of the pose it stands in with one slab swinging, and then with nothing moving.
  const rate = await page.evaluate(() => {
    const o = window.__DEBUG__.flow.orion;
    const body = o.body;
    const pose = Object.getPrototypeOf(body).update;
    const real = o.gait.pose;
    const swung = { ...real, pitch: Float64Array.from(real.pitch) };
    const second = (far, swinging) => {
      const from = body.writes;
      for (let k = 1; k <= 144; k++) {
        if (swinging) swung.pitch[0] = real.pitch[0] + 0.001 * k;
        pose.call(body, 1 / 144, swung, o.mind.lamp, far);
      }
      return body.writes - from;
    };
    const out = { far: second(true, true), near: second(false, true), still: second(false, false) };
    pose.call(body, 0, real, o.mind.lamp, false);
    return out;
  });
  check('[S7.9] far from the eye its body is posed no oftener than twenty times a second, and near, every frame', rate.near === 144 && rate.far <= Math.ceil(1 / ORION.LOD_SECONDS) && rate.far >= 0.5 / ORION.LOD_SECONDS, `${rate.far} times in a second of 144 frames far off, ${rate.near} near`);
  check('[S7.1] and a body that has not moved is not written again', rate.still === 0, `${rate.still} times in 144 frames`);

  // The player turns round and walks back past it: out through the doorway, across the Commons, and
  // through the gap between the column and the ends of the tables. It has to turn about, and stop
  // and turn again for the furniture.
  await take(page);
  const back = [[cp.at - 2.5, cp.centre], [cp.at + 1.5, cp.centre], [-20, cp.centre], [-12, 18], [-10.4, 25.6], [-9, 26.8]];
  await page.evaluate(({ back }) => window.__orionTest.walkTo(back, 3.2), { back });
  await until(page, 'the player to finish the walk back', (v) => Math.hypot(v.px - back[5][0], v.pz - back[5][1]) < 0.1, 120);
  m = await take(page);
  check('[A4] when the player turns back past it and goes between the furniture, it turns about and is not left far behind', middle(m.apart) <= 6.5 && m.farthest <= 12, `${middle(m.apart).toFixed(1)} m in the middle of the walk, ${m.farthest.toFixed(1)} m at most`);
  walkedWell(m, 'following back through the doorway and between the column and the tables');
  stopped = (await snap(page)).time;
  s = await until(page, 'it to come to rest by the player again', (v) => v.still && v.mode === 'following' && Math.hypot(v.x - v.px, v.z - v.pz) <= ORION.FOLLOW_FAR + 0.6, 60);
  m = await take(page);
  by = Math.hypot(s.x - s.px, s.z - s.pz);
  check('[A4] and is standing by them again soon after they stop', s.time - stopped <= 10 && by > 1, `${(s.time - stopped).toFixed(1)} s after, ${by.toFixed(1)} m away`);
  walkedWell(m, 'coming up to the player between the furniture');
  // In sight and far from the eye: the player is stood across the Commons from it for a moment,
  // looking back at it, then where they were. What it was posed as is every call the game has
  // made to pose its body since the page was loaded.
  await stand(page, -22, 16, s.x, 1, s.z);
  await gameSeconds(page, 1.5);
  const afar = await snap(page);
  await stand(page, back[5][0], back[5][1], s.x, 1, s.z);
  await until(page, 'it to come back to rest by the player', (v) => v.still && Math.hypot(v.x - v.px, v.z - v.pz) <= ORION.FOLLOW_FAR + 0.6, 60);
  const lod = await page.evaluate(() => window.__orionTest.lod);
  check('[S7.9] in sight across the Commons it is posed as a far body, and close to as a near one: never the other way about', afar.visible && lod.far > 0 && lod.near > 0 && lod.nearestFar > lod.farthestNear, `far ${lod.far} times, from ${lod.nearestFar.toFixed(1)} m; near ${lod.near} times, to ${lod.farthestNear.toFixed(1)} m`);
  await take(page);
  // Back into the passage, the frame after them, for what follows.
  await page.evaluate(({ to }) => window.__orionTest.walkTo(to, 3.2), { to: [[-10.4, 25.6], [-12, 18], [-20, cp.centre], [cp.at + 1.5, cp.centre], [cp.at - 2.5, cp.centre], [-31, cp.centre]] });
  await until(page, 'the player to be back in the passage', (v) => Math.hypot(v.px + 31, v.pz - cp.centre) < 0.1, 120);

  // Stay here.
  await until(page, 'it to settle by the player', (v) => v.still && Math.hypot(v.x - v.px, v.z - v.pz) <= ORION.FOLLOW_FAR + 0.6, 60);
  s = await hail(page);
  check('[S5.2c] while it follows, the card offers to send it away', JSON.stringify(s.card.map(([, w]) => w)) === JSON.stringify([t('orion.card.way'), t('orion.card.lead'), t('orion.card.stay')]), JSON.stringify(s.card));
  await choose(page, t('orion.card.stay'));
  s = await until(page, 'it to stand down', (v) => v.mode === 'idle' || v.mode === 'moving', 6);
  await until(page, 'it to say so', (v) => ORION_LINES.stay.includes(v.lastLine), 30);
  said = await spoken(page);
  check('[S5.2c] sent away, it says so', ORION_LINES.stay.includes(said[said.length - 1].key), said[said.length - 1].text);
  const leftAt = { x: s.x, z: s.z };
  await until(page, 'it to find its place', (v) => v.still && v.mode === 'idle', 30);
  await take(page);
  // The player goes back across the Commons, farther off than it lets a player get whom it has not
  // been told to stay behind, and waits there longer than it would wait before coming after them.
  await page.evaluate(({ back }) => window.__orionTest.walkTo(back, 3.2), { back });
  await until(page, 'the player to be back across the Commons', (v) => Math.hypot(v.px - back[5][0], v.pz - back[5][1]) < 0.1, 120);
  await gameSeconds(page, ORION.TAG_SECONDS + 4 * ORION.CHECK_EVERY);
  s = await snap(page);
  m = await take(page);
  const byFoot = await page.evaluate(({ x, z, px, pz }) => window.__orionTest.route(x, z, px, pz), { x: s.x, z: s.z, px: s.px, pz: s.pz });
  check('[S3.6] told to stay, it stays where it was left, near by, and does not come after a player who has gone a long way off for a while', s.mode === 'idle' && Math.hypot(s.x - leftAt.x, s.z - leftAt.z) <= ORION.STAY_FAR + 0.5 && byFoot > ORION.TAG_FAR, `${Math.hypot(s.x - leftAt.x, s.z - leftAt.z).toFixed(1)} m from where it was told, ${byFoot.toFixed(1)} m from the player by foot, ${ORION.TAG_SECONDS + 4 * ORION.CHECK_EVERY} s after they stopped there`);
  check('[G3] its place is no doorway and nothing the player uses', badPlace(s.x, s.z, anchors) === null, badPlace(s.x, s.z, anchors) ?? '');

  // A shut door in its way: the player is put inside the Flight Bay, both of whose doors are locked.
  await stand(page, s.x, s.z + (s.z < 14 ? 2.2 : -2.2), s.x, 1, s.z);
  s = await hail(page);
  await choose(page, t('orion.card.with'));
  await until(page, 'it to fall in again', (v) => v.mode === 'following', 6);
  await gameSeconds(page, 1.2);
  const before2 = (await spoken(page)).length;
  await take(page);
  await stand(page, -27, 8, -27, 1, 0);
  s = await until(page, 'it to stop at the shut door', (v) => v.shut >= 0 && v.still, 60);
  await gameSeconds(page, 3);
  s = await until(page, 'its line about the door to be over', (v) => v.caption === null && quietFor(v) > 0, 30);
  m = await take(page);
  const shutDoor = PORTALS[s.shut];
  said = (await spoken(page)).slice(before2);
  check('[A7] with a locked door between it and the player it goes to that door and waits', shutDoor?.kind === 'locked' && zoneAt(s.x, s.z) !== 'turret' && s.still, `${shutDoor?.id}, standing in ${zoneAt(s.x, s.z)}`);
  check('[A7] beside the door, not in front of it', shutDoor && Math.abs((shutDoor.axis === 'z' ? s.x : s.z) - shutDoor.centre) >= shutDoor.width / 2 + 0.25 && Math.abs((shutDoor.axis === 'z' ? s.z : s.x) - shutDoor.at) < 3, `at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
  check('[A7] it says so once, and once it has, its lamps show it is waiting', said.filter((l) => l.key === 'orion.door.wait').length === 1 && s.lamp === 'wait', `${JSON.stringify(said.map((l) => l.key))}, lamp ${s.lamp}`);
  check('[S7.1] moving on its pads where the player cannot see it, it goes on as it would, but nothing of its body is written', m.unseenMoving >= 1 && m.unseenWrites === 0, `${m.unseen} frames out of sight, moving for ${m.unseenMoving.toFixed(1)} s of them, written in ${m.unseenWrites}`);
  check('[S3.10a] it never went through: not one frame inside the bay', m.parked.every(([x, z]) => zoneAt(x, z) !== 'turret') && m.clip < 0.02, m.clipAt ? JSON.stringify(m.clipAt) : '');
  // Its lamps as it waits there, as drawn. The player cannot see it through the shut door, so for
  // these two blinks the whole ship is drawn: the scene's own switch for photographing it.
  await until(page, 'its line about the door to be a second past', (v) => quietFor(v) >= 1 && v.shut >= 0 && v.still, 30);
  await page.evaluate(() => (window.__DEBUG__.engine.getCurrentScene().showAll = true));
  await gameSeconds(page, 0.3);
  const waits = await lampSamples(page, 2 / ORION.WAIT_BLINK_HZ);
  await page.evaluate(() => (window.__DEBUG__.engine.getCurrentScene().showAll = false));
  check('[A7] as drawn, the lamps it waits with are not the ones it stands about with, and one of them blinks', waits.length >= 6 && waits.every((look) => !sameLamps(look, stood) && look.other.length === 0) && blinks(waits), `${waits.length} readings over ${(2 / ORION.WAIT_BLINK_HZ).toFixed(1)} s, from ${shown(waits[0])} to ${shown(waits.reduce((low, look) => (sum(look.amber) < sum(low.amber) ? look : low)))}; standing about, ${shown(stood)}`);

  // The story opens that door: the box, the puzzle, and the bolts drawn. The frame's card is up as the box is opened.
  await hail(page);
  await atBox(page, door);
  await gameSeconds(page, 0.3);
  const upTo = await until(page, 'the box’s prompt', (v) => v.prompt === t('prompt.box'), 15);
  await press(page, 'KeyE');
  s = await until(page, 'the lock’s box to open', (v) => v.panel, 8);
  check('[S5.7b] its card, up as the lock’s box is opened, is put away by that: keys 1 to 3 are the puzzle’s', upTo.card !== null && upTo.attending && s.card === null && !s.attending, `the card ${upTo.card ? 'up' : 'away'} before, ${s.card ? 'up' : 'away'} once the box is open`);
  await take(page);
  const quietFrom = (await spoken(page)).length;
  await page.waitForTimeout(600);
  const seen = await looks(page);
  m = await take(page);
  s = await snap(page);
  check('[S5.7b] with the lock’s box open the frame is held: no card, no prompt, no word of its own, keys 1 to 3 not its', seen.every((v) => v.panel && v.held) && unstirred(seen) && (await spoken(page)).length === quietFrom, `${seen.length} looks, ${seen.filter((v) => v.held).length} held`);
  check('[S5.7b] and it does not stir while the box is open: the game is paused behind it', unstirred(seen) && m.frames === 0 && m.walked <= 1e-9, `moved ${Math.hypot(seen[seen.length - 1].x - seen[0].x, seen[seen.length - 1].z - seen[0].z).toExponential(1)} m between looks`);
  const built = await page.evaluate(() => {
    const nav = window.__DEBUG__.flow.orion.nav;
    const build = nav.build;
    window.__built = [];
    nav.build = function (...a) {
      const t0 = performance.now();
      build.apply(this, a);
      window.__built.push(performance.now() - t0);
    };
    return window.__kethra.solve('bypass');
  });
  check('the lock can be opened', built);
  s = await until(page, 'the door to open', (v) => v.beat === 'flightSeat' && v.free && !v.panel, 30);
  check('[S5.7b] and the puzzle done, its card has not come back and it is with the player as before', s.card === null && !s.attending && s.mode === upTo.mode, `${upTo.mode} before, ${s.mode} after`);
  await stand(page, -27, 8, -27, 1, 0);
  await take(page);
  s = await until(page, 'it to come through the opened door', (v) => zoneAt(v.x, v.z) === 'turret' && v.still, 90);
  m = await take(page);
  check('[S3.9b] the door open, it reads the deck again and comes through to the player', zoneAt(s.x, s.z) === 'turret' && Math.hypot(s.x - s.px, s.z - s.pz) < ORION.FOLLOW_FAR + 1, `${Math.hypot(s.x - s.px, s.z - s.pz).toFixed(1)} m from the player`);
  walkedWell(m, 'through the Flight Bay’s two-metre door');
  // As the door opened; and four times more, since a single timing on a busy machine is of the machine.
  const rebuilds = await page.evaluate(() => {
    const o = window.__DEBUG__.flow.orion;
    const opened = window.__built.length;
    for (let k = 0; k < 4; k++) o.nav.build(o.solids, o.keepOff);
    return { opened, ms: window.__built };
  });
  check('[S7.4] reading the deck again when a door opens takes less than half of a sixtieth of a second: quick enough to do between two frames', rebuilds.opened >= 1 && rebuilds.opened <= 3 && Math.min(...rebuilds.ms) < 1000 / 60 / 2, `${rebuilds.opened} time(s) as it opened; ${rebuilds.ms.map((v) => v.toFixed(1)).join(', ')} ms, the least of them held to ${(1000 / 60 / 2).toFixed(1)}`);
  await page.close();
});

// ------------------------------------------------- 4. led to every objective, door to helm
await section(4, 'led by the frame from the first locked door to the helm', async (context) => {
  const page = await newPage(context);
  await aboard(page, 'beat=doorA');
  await prepare(page);
  const anchors = await anchorsOf(page);
  await place(page, -22, 22, 0);
  await stand(page, -27, 22, -22, 1, 22);
  await gameSeconds(page, 1);
  // What the room is for, heard out: a line it says once. (A choice from its card would cut it short.)
  await hail(page);
  await press(page, 'KeyE');
  const [stood] = await quietLamps(page);
  const lines = [];
  const legs = [];

  /** Asks to be led, comes along behind, and checks the arrival. `pause` stops the player once on the way. */
  async function led(name, pause = false) {
    let s = await hail(page);
    await choose(page, t('orion.card.lead'));
    // Its lines from the choice on: what it has to say on being hailed waits for the line before it, and is no part of the lead.
    const first = await page.evaluate(() => window.__orionTest.asked);
    s = await until(page, `${name}: it to set off`, (v) => v.mode === 'leading', 8);
    const from = { x: s.x, z: s.z, time: s.time };
    const goal = { kind: s.goal, gx: s.gx, gz: s.gz, ax: s.ax, az: s.az };
    const walk = await page.evaluate(({ x, z, gx, gz }) => window.__orionTest.route(x, z, gx, gz), { x: s.x, z: s.z, gx: s.gx, gz: s.gz });
    await take(page);
    await page.evaluate(() => window.__orionTest.followIt(2.6, 3.4));
    if (pause) {
      // The player stops dead part of the way along.
      await until(page, `${name}: it to be well on its way`, (v) => Math.hypot(v.x - from.x, v.z - from.z) > 6, 60);
      await page.evaluate(() => (window.__orionTest.follow = null));
      s = await until(page, `${name}: it to stop for a player who has stopped`, (v) => v.waiting && v.still, 40);
      await gameSeconds(page, 2.5);
      s = await snap(page);
      const gap = Math.hypot(s.x - s.px, s.z - s.pz);
      const turned = Math.abs(half(s.yaw - Math.atan2(-(s.px - s.x), -(s.pz - s.z))));
      check(`[A5b] ${name}: when the player stops following, it stops too and turns to look for them`, s.waiting && s.still && turned < ORION.ATTEND_ANGLE + 0.15 && gap < ORION.LEASH_FAR + 6, `${gap.toFixed(1)} m ahead, ${((turned * 180) / Math.PI).toFixed(0)} degrees off facing them`);
      // As drawn, once its call to the player is a second past: over two blinks of the lamp it waits with.
      await until(page, `${name}: its call to the player to be a second past`, (v) => quietFor(v) >= 1 && v.waiting && v.still, 40);
      const called = (await snap(page)).lamp;
      check(`[S6.5] ${name}: its call to them made, its lamps show it is waiting`, called === 'wait', called);
      const waits = await lampSamples(page, 2 / ORION.WAIT_BLINK_HZ);
      check(`[S6.5] ${name}: as drawn, the lamps it waits with are not the ones it stands about with, and one of them blinks`, waits.length >= 6 && waits.every((look) => !sameLamps(look, stood) && look.other.length === 0) && blinks(waits) && (await snap(page)).waiting, `${waits.length} readings over ${(2 / ORION.WAIT_BLINK_HZ).toFixed(1)} s, from ${shown(waits[0])} to ${shown(waits.reduce((low, look) => (sum(look.amber) < sum(low.amber) ? look : low)))}; standing about, ${shown(stood)}`);
      check(`[G3] ${name}: where it waits is no doorway`, inDoorway(s.x, s.z) === null, inDoorway(s.x, s.z) ?? '');
      await page.evaluate(() => {
        const T = window.__orionTest;
        const p = window.__DEBUG__.engine.getCurrentScene().player.rig.position;
        T.trail = [[p.x, p.z], ...T.trail.slice(-1)];
        T.follow = { gap: 2.6, speed: 3.4, at: 0, along: 0 };
      });
      // The trail behind the player was dropped with the follower: join it up along the way it had walked.
      await page.evaluate(() => {
        const T = window.__orionTest;
        const o = window.__DEBUG__.flow.orion;
        T.trail = [T.trail[0], [o.gait.x, o.gait.z]];
      });
      s = await until(page, `${name}: it to go on when the player comes up`, (v) => !v.waiting && !v.still, 40);
      check(`[A5b] ${name}: and goes on once they come up`, s.mode === 'leading');
    }
    s = await until(page, `${name}: it to arrive and point`, (v) => v.mode === 'idle' && v.still, 180);
    await page.evaluate(() => (window.__orionTest.follow = null));
    const m = await take(page);
    const said = (await spoken(page)).slice(first);
    lines.push(...said);
    const stop = Math.hypot(s.x - goal.gx, s.z - goal.gz);
    const took = s.time - from.time;
    legs.push([name, walk, m.walked, took]);
    check(`[S5.3] ${name}: it walks there through the ship, ahead of the player`, m.walked > Math.max(1, walk - ORION.STOP_FAR - 1) && m.walked < walk * 1.5 + 6 && (m.modes.leading ?? 0) > 0, `${m.walked.toFixed(1)} m walked; the shortest walk is ${walk.toFixed(1)} m; ${took.toFixed(0)} s of game time`);
    check(`[S5.4a] ${name}: it stops at the place, beside where the player stands for it and not on that spot`, stop <= ORION.STOP_FAR + 0.4 && stop >= ORION.STOP_NEAR - 0.3 && badPlace(s.x, s.z, anchors) === null, `${stop.toFixed(1)} m from where the player stands; ${badPlace(s.x, s.z, anchors) ?? 'clear'}`);
    const toThing = Math.atan2(-(goal.ax - s.x), -(goal.az - s.z));
    check(`[S5.4b] ${name}: it turns to the thing itself and raises a slab at it`, m.pointYaw !== null && Math.abs(half(m.pointYaw - toThing)) < 0.2 && m.gestures > 5, m.pointYaw === null ? 'no slab raised' : `${((Math.abs(half(m.pointYaw - toThing)) * 180) / Math.PI).toFixed(0)} degrees off it, a slab up for ${m.gestures} frames`);
    // What it says on the way: the word it sets off with, the word it arrives with, and between them
    // no more than what a room it walks the player through is for, and a call to a player who stopped.
    // Its word on arriving it keeps to itself only if the story had the floor, by what was on screen,
    // as it raised the slab: it shows them the thing then, and leaves the talking to the story.
    const keys = said.map((l) => l.key);
    const spoke = keys.length >= 2 && ARRIVAL_LINES[goal.kind].includes(keys[keys.length - 1]);
    const between = keys.slice(1, spoke ? -1 : keys.length);
    const calls = between.filter((k) => ORION_LINES.leadWait.includes(k)).length;
    const rooms = between.filter((k) => Object.values(ROOM_LINES).includes(k)).length;
    const gaveWay = !spoke && m.pointTaken === true;
    check(`[S4.2] ${name}: a line as it sets off and one as it arrives (unless the story is speaking then), and no chatter between`, keys.length >= 1 && ORION_LINES.leadGo.includes(keys[0]) && (spoke || gaveWay) && calls <= (pause ? 1 : 0) && rooms <= 1 && calls + rooms === between.length, `${JSON.stringify(keys)}${spoke ? '' : `; the floor was ${m.pointTaken ? 'taken' : 'free'} as it pointed`}`);
    const after = await snap(page);
    const here = Math.hypot(after.px - goal.gx, after.pz - goal.gz);
    const steps = await page.evaluate(({ px, pz, gx, gz }) => window.__orionTest.route(px, pz, gx, gz), { px: after.px, pz: after.pz, gx: goal.gx, gz: goal.gz });
    check(`[S3.1] ${name}: the player who came along behind is at the place: a few steps’ walk from where they stand to use the thing`, here < 5.5 && steps >= 0 && steps <= 6.5, `${here.toFixed(1)} m from it, ${steps.toFixed(1)} m to walk`);
    walkedWell(m, name);
    for (const [x, z, mode] of m.parked) check(`[G3] ${name}: it stood about nowhere it should not (${mode})`, badPlace(x, z, anchors) === null, `${badPlace(x, z, anchors) ?? ''} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    return goal;
  }
  const objective = async (beat) => {
    const s = await until(page, `the objective for ${beat}`, (v) => v.beat === beat && OBJECTIVES[beat].includes(v.objective), 30);
    return s;
  };
  /** E on a story thing with the frame standing right there: the prompt must be the thing's. */
  const useIt = async (what) => {
    await gameSeconds(page, 0.3);
    const s = await until(page, `${what}’s own prompt`, (v) => v.prompt !== null && !v.hushed, 20);
    check(`[G1] ${what}: with the frame standing by, E is ${what}’s`, s.prompt !== t('prompt.orion') && s.prompt !== t('prompt.orion.close'), `"${s.prompt}"`);
    await press(page, 'KeyE');
  };

  // The first locked door.
  await objective('doorA');
  let goal = await led('to the Flight Bay’s door');
  check('[S3.9d] what it led to is the story’s own objective: a locked door of the Flight Bay', goal.kind === 'door' && Math.hypot(goal.ax - turretDoor.centre, goal.az - turretDoor.at) < 1, JSON.stringify(goal));
  await atDoor(page, turretDoor);
  await useIt('the door');
  await objective('bypassA');
  check('[D5] the door answers as it always did, and the story moves on to its lock', (await snap(page)).caption === says('orion.door.locked'));

  // The box beside it.
  goal = await led('to the lock’s box');
  check('[S3.9d] now it leads to the box', goal.kind === 'box');
  await atBox(page, turretDoor);
  await useIt('the box');
  await until(page, 'the lock’s box to open', (v) => v.panel, 8);
  const saidByThen = saidIn(await held(page));
  check('the lock can be opened', await page.evaluate(() => window.__kethra.solve('bypass')));
  await objective('flightSeat');
  const written = await save(page);
  check('[S4.3] what it had said by then goes into the save with the story’s next checkpoint, the door opening', saidByThen.length > 0 && (written.flags ?? []).includes('door_a_open') && saidByThen.every((flag) => saidIn(written).includes(flag)), `${saidByThen.length} lines said by then, ${saidByThen.filter((flag) => !saidIn(written).includes(flag)).length} of them not in the save`);
  await until(page, 'control after the lock', (v) => v.free && !v.panel && !v.held, 20);

  // The flight seat, through the door that has just opened.
  goal = await led('through the opened door to the flight seat');
  check('[S3.9b] the door the player has just opened is now on its way', goal.kind === 'seat' && zoneAt(goal.gx, goal.gz) === 'turret');
  await atSeat(page, SEATS.turret);
  await useIt('the seat');
  // Out to the flight: the ship, and the frame in it, are put aside whole until it is over (GameFlow.takeOff).
  await until(page, 'the flight', (v) => v.scene === 'ApproachScene', 60);
  await take(page);
  const quietFrom = (await spoken(page)).length;
  const restedAt = await page.evaluate(() => [window.__DEBUG__.flow.orion.gait.x, window.__DEBUG__.flow.orion.gait.z]);
  await page.waitForTimeout(4000);
  const seen = await looks(page, ['Digit1', 'Digit2', 'Digit3', 'KeyE']);
  let m = await take(page);
  const showing = await page.evaluate(() => ({ card: document.querySelector('.orion-card.visible') !== null, prompt: document.querySelector('#interact-prompt.visible') !== null }));
  check('[S5.7c] through the flight the frame waits with the ship: no prompt, no card, no word, and not one frame of its own', seen.every((v) => v.gone) && m.frames === 0 && !showing.card && !showing.prompt && (await spoken(page)).length === quietFrom, `${seen.length} looks, ${m.frames} frames aboard; ${JSON.stringify(showing)}`);
  check('Kethra can be reached', await page.evaluate(() => window.__kethra.solve('approach')));
  let s = await until(page, 'the ship again', (v) => !v.gone, 60);
  check('[S5.7c] and it stands where it was left', Math.hypot(s.x - restedAt[0], s.z - restedAt[1]) < 0.6, `${Math.hypot(s.x - restedAt[0], s.z - restedAt[1]).toFixed(2)} m from there`);
  await objective('doorB');
  await until(page, 'control after the flight', (v) => v.free && v.enabled && !v.held, 40);

  // The bridge door, a long walk: the player stops once on the way.
  goal = await led('to the bridge door', true);
  check('[S3.9d] it leads to the bridge’s door', goal.kind === 'door' && Math.hypot(goal.ax - bridgeDoor.centre, goal.az - bridgeDoor.at) < 1, JSON.stringify(goal));
  await atDoor(page, bridgeDoor);
  await useIt('the door');
  await objective('bypassB');
  goal = await led('to the bridge lock’s box');
  await atBox(page, bridgeDoor);
  await useIt('the box');
  await until(page, 'the lock’s box to open', (v) => v.panel, 8);
  check('the lock can be opened', await page.evaluate(() => window.__kethra.solve('bypass')));
  await objective('pilot');
  await until(page, 'control after the lock', (v) => v.free && !v.panel && !v.held, 20);

  // The helm.
  goal = await led('to the helm');
  check('[S3.9d] and last to the pilot’s seat on the bridge', goal.kind === 'seat' && zoneAt(goal.gx, goal.gz) === 'bridge');
  const leaks = lines.flatMap((l) => leaksOf(l.text, known(l)).map((what) => `"${l.text}" at ${l.beat}: ${what}`));
  check(`[S4.6a] in all of that it said nothing the player had not found: ${lines.length} lines`, leaks.length === 0, leaks.slice(0, 3).join('; '));
  check('[S4.3] and never the same line twice running', lines.every((l, i) => i === 0 || l.key !== lines[i - 1].key), lines.map((l) => l.key).join(' '));
  check('[S4.2] nor ever over someone else’s line or a level’s card', lines.every((l) => !l.held && !l.hushed && l.card === null && l.over === null), lines.filter((l) => l.over !== null).map((l) => `"${l.text}" over ${l.over}`).join('; '));
  await atSeat(page, SEATS.helm);
  await useIt('the seat');
  s = await until(page, 'the game to leave the ship for its ending', (v) => v.gone, 90);
  check('[D5] the story ends as it always did, at the helm, with the frame gone with the ship', s.gone && s.scene !== 'ShipInteriorScene', `scene ${s.scene}`);
  console.log(`      legs (shortest walk, walked, game seconds): ${legs.map(([n, a, b, c]) => `${n} ${a.toFixed(0)} m / ${b.toFixed(0)} m / ${c.toFixed(0)} s`).join('; ')}`);
  await page.close();
});

// ------------------------------------------------------------ 5. coach marks and the tutorial
await section(5, 'coach marks and the tutorial’s prompts', async (context) => {
  // A coach mark, on the lock's box.
  let page = await newPage(context);
  await aboard(page, 'beat=bypassA', true);
  await prepare(page);
  const bs = boxStand('turretPort');
  const b = boxPoint(turretDoor);
  await place(page, bs.x + b.nz * 2.4 + b.nx * 0.6, bs.z + b.nx * 2.4 + b.nz * 0.6, 0);
  await atBox(page, turretDoor);
  await until(page, 'the box’s prompt', (v) => v.prompt !== null && v.prompt !== t('prompt.orion'), 20);
  await press(page, 'KeyE');
  let s = await until(page, 'the first coach mark', (v) => v.coach !== null, 20);
  const first = s.coach;
  await take(page);
  const quietFrom = (await spoken(page)).length;
  await page.waitForTimeout(600);
  const seen = await looks(page, ['Digit1', 'Digit2', 'Digit3', 'KeyE']);
  let m = await take(page);
  s = await snap(page);
  check('[S5.7d] with a coach mark up the frame is held: no card, no prompt, no word, none of its keys', s.coach === first && seen.every((v) => v.coach === first && v.held) && unstirred(seen) && m.held === m.frames && m.cards === 0 && (await spoken(page)).length === quietFrom, `mark ${s.coach}, ${seen.length} looks, ${seen.filter((v) => v.held).length} held`);
  await press(page, 'Enter');
  s = await until(page, 'the next coach mark', (v) => v.coach !== first, 8);
  check('[S5.7d] and the mark goes on to the next as it always did', s.coach !== null && s.coach !== first, `${first} then ${s.coach}`);
  await page.close();

  // The tutorial's two prompts, in the dark: the frame is stood up beside the player by this test.
  page = await newPage(context);
  await aboard(page, 'beat=console', true);
  await page.evaluate(instrument, MEASURED);
  s = await snap(page);
  if (!s.teaching) {
    check('[S5.7d] the tutorial’s prompts are up at the start of a new game', false, 'director.teaching is false');
  } else {
    await place(page, s.px, s.pz - 2.2, 0);
    await stand(page, s.px, s.pz, s.px, ORION.HEIGHT * 0.55, s.pz - 2.2);
    await page.waitForTimeout(900);
    await press(page, 'KeyE');
    m = await take(page);
    s = await snap(page);
    check('[S5.7d] while the tutorial’s prompts wait for the player, the frame offers nothing even stood in front of them', s.teaching && s.held && s.prompt !== t('prompt.orion') && s.card === null && m.cards === 0, `prompt ${s.prompt}`);
  }
  await page.close();
});

// --------------------------------------------------------- 6. the story with the frame left alone
await section(6, 'the same story with the frame never touched', async (context) => {
  const page = await newPage(context);
  await aboard(page, 'beat=doorA');
  await prepare(page);
  await take(page);
  const heard = [];
  const step = async (beat) => {
    const s = await until(page, `beat ${beat}`, (v) => v.beat === beat && OBJECTIVES[beat].includes(v.objective), 40);
    return s;
  };
  const useThing = async (what) => {
    await until(page, `${what}’s prompt`, (v) => v.prompt !== null && v.prompt !== t('prompt.orion'), 20);
    await press(page, 'KeyE');
  };
  await step('doorA');
  await atDoor(page, turretDoor);
  await useThing('the door');
  let s = await step('bypassA');
  heard.push(s.caption);
  await atBox(page, turretDoor);
  await useThing('the box');
  s = await until(page, 'the lock’s box', (v) => v.panel && v.caption !== null, 8);
  heard.push(s.caption);
  await page.evaluate(() => window.__kethra.solve('bypass'));
  await step('flightSeat');
  await until(page, 'control', (v) => v.free && !v.panel, 20);
  await atSeat(page, SEATS.turret);
  await useThing('the seat');
  await until(page, 'the flight', (v) => v.scene === 'ApproachScene', 60);
  await page.waitForTimeout(2000);
  await page.evaluate(() => window.__kethra.solve('approach'));
  await step('doorB');
  await until(page, 'control', (v) => v.free && v.enabled, 40);
  await atDoor(page, bridgeDoor);
  await useThing('the door');
  await step('bypassB');
  await atBox(page, bridgeDoor);
  await useThing('the box');
  await until(page, 'the lock’s box', (v) => v.panel, 8);
  await page.evaluate(() => window.__kethra.solve('bypass'));
  await step('pilot');
  await until(page, 'control', (v) => v.free && !v.panel, 20);
  const m = await take(page);
  const said = await spoken(page);
  await atSeat(page, SEATS.helm);
  await useThing('the seat');
  s = await until(page, 'the ending', (v) => v.gone, 90);
  check('[S5.6] every objective from the locked door to the helm is done without once using the frame', s.gone && m.cards === 0, `${m.frames} frames, its card never up`);
  check('[S5.8] ORION’s lines at the door and at the lock’s box are the ones the story had', heard[0] === says('orion.door.locked') && ['orion.bypassA.clean', 'orion.bypassA.mistakes', 'orion.bypassA.hints'].some((k) => heard[1] === says(k)), JSON.stringify(heard));
  const unasked = said.filter((l) => l.key !== 'orion.body.wake');
  check('[S4.2] left alone it does not chatter: who it is at most once, and no more than two remarks nobody asked for', said.filter((l) => l.key === 'orion.body.wake').length <= 1 && unasked.length <= 2, JSON.stringify(said.map((l) => l.key)));
  const leaks = said.flatMap((l) => leaksOf(l.text, known(l)).map((what) => `"${l.text}" at ${l.beat}: ${what}`));
  check('[S4.6a] and nothing it said named what the player had not found', leaks.length === 0, leaks.join('; '));
  check('[S3.7b] nor did it ever speak over the story or while the game had the player', said.every((l) => !l.held && !l.hushed && l.card === null && l.over === null));
  await page.close();
});

// ------------------------------------------------------------------------------ 7. the map
await section(7, 'its mark on the minimap', async (context) => {
  /** How many pixels of the minimap are exactly the frame's cool white (read from a copy: reading the map's own canvas back makes the browser warn). */
  const marks = (page) =>
    page.evaluate(() => {
      const canvas = document.querySelector('#minimap canvas');
      const copy = document.createElement('canvas');
      copy.width = canvas.width;
      copy.height = canvas.height;
      const ctx = copy.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(canvas, 0, 0);
      const data = ctx.getImageData(0, 0, copy.width, copy.height).data;
      let n = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] === 0xcf && data[i + 1] === 0xe4 && data[i + 2] === 0xff && data[i + 3] === 255) n++;
      return n;
    });
  const page = await newPage(context);
  await aboard(page, 'beat=doorA');
  await prepare(page);
  await place(page, -10, 24, 0);
  await stand(page, -10, 28, -10, 1, 24);
  await gameSeconds(page, 1);
  const on = await marks(page);
  check('[S5.5] the minimap marks where it stands: four bars in a white no other mark uses', on >= 20, `${on} pixels of it`);
  // Settings (O), the switch "Minimap: show ORION", and back to the game.
  await press(page, 'KeyO');
  await page.waitForSelector('#settings-panel', { timeout: 8000 });
  const id = `#set-${t('settings.orionMarker').replace(/\W+/g, '-').toLowerCase()}`;
  const was = await page.getAttribute(id, 'aria-checked');
  await page.click(id);
  const now = await page.getAttribute(id, 'aria-checked');
  await press(page, 'Escape');
  await until(page, 'Settings to close', (v) => !v.panel, 8);
  await gameSeconds(page, 1);
  const off = await marks(page);
  const kept = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').orionMarker, SETTINGS);
  check('[S5.5] Settings has a switch for it (“Minimap: show ORION”), on to begin with', was === 'true' && now === 'false' && kept === false, `${was} then ${now}; saved as ${kept}`);
  check('[S5.5] switched off, the frame is still there and the map no longer marks it', off === 0 && (await snap(page)).onMap, `${off} pixels with the setting off`);

  // Asked the way with the minimap put away (M), and again with it back.
  const ask = async () => {
    await gameSeconds(page, ORION.SHOW_SECONDS + 1);
    const before = (await snap(page)).spoken;
    await hail(page);
    await choose(page, t('orion.card.way'));
    // (After what the room is for, if that is still to be said here: one line at a time.)
    await until(page, 'it to say the way', (v) => v.spoken > before && /^orion\.way\./.test(v.lastLine) && v.caption !== null, 40);
    const said = await spoken(page);
    return { ...said[said.length - 1], map: await page.evaluate(() => window.__DEBUG__.flow.orion.senses.map), hidden: await page.evaluate(() => document.getElementById('minimap').classList.contains('off')) };
  };
  await press(page, 'KeyM');
  const unmapped = await ask();
  await press(page, 'KeyM');
  const mapped = await ask();
  check('[S5.2a] with the minimap put away the frame is told so, and asked the way it speaks of no map', unmapped.hidden && unmapped.map === false && ['orion.way.far.nomap', 'orion.way.room.nomap'].includes(unmapped.key) && !/\bmap\b/i.test(unmapped.text), `"${unmapped.text}"`);
  check('[S5.2a] and with it back, it says the way is on it', !mapped.hidden && mapped.map === true && ['orion.way.far', 'orion.way.room'].includes(mapped.key) && /\bmap\b/.test(mapped.text), `"${mapped.text}"`);

  // The aft check, which ORION asks for and nothing needs: what the frame is told of a player who
  // is about it. Last here, since it ends by marking all four of its places looked over.
  const about = async (x, z) => {
    await stand(page, x, z, x, 1, z - 4);
    await gameSeconds(page, 0.3);
    return page.evaluate(() => window.__DEBUG__.flow.orion.senses.errand);
  };
  const passage = [(ZONES.aftSpine.x0 + ZONES.aftSpine.x1) / 2, (ZONES.aftSpine.z0 + ZONES.aftSpine.z1) / 2];
  const hold = [passage[0], ZONES.cargo.z0 + 2];
  const told = { commons: await about(-10, 28), passage: await about(...passage), hold: await about(...hold) };
  await page.evaluate((flags) => flags.forEach((flag) => window.__DEBUG__.gameState.setFlag(flag)), AFT_CHECKS.map(aftFlag));
  told.done = await about(...passage);
  check('[S3.7a] with the aft check still to do, a player aft of the Commons is about it, and the frame is told so: not in the Commons, and not once the check is done', told.commons === false && told.passage === true && told.hold === true && told.done === false, JSON.stringify(told));
  await page.close();
});

// ------------------------------------------------- 8. back into view, far from the eye
await section(8, 'coming back into view far from the eye, after walking unseen', async (context) => {
  const page = await newPage(context);
  await aboard(page, 'beat=doorA');
  await prepare(page);
  // Asked to walk with the player at the aft end of the aft passage. The player is then stood at
  // the fore end of the ship's spine, forty metres off, looking back down it through two doorways
  // at the frame coming after them.
  await place(page, -15.2, 46, 0);
  await stand(page, -15.2, 43, -15.2, 1, 46);
  await gameSeconds(page, 1);
  await hail(page);
  await choose(page, t('orion.card.with'));
  await until(page, 'it to fall in', (v) => v.mode === 'following', 6);
  await gameSeconds(page, ORION.HOLD_SECONDS + 0.6);
  await stand(page, -15.2, 6, -15.2, 1.7, 46);
  await until(page, 'it to set off after the player, in view', (v) => !v.still && v.visible, 20);
  /**
   * Turns the player's view (aft, at the frame, or forward, away from it) and runs the game for
   * `n` frames of a sixtieth of a second each, on the clock's own stepping: this machine's frames
   * are longer than `ORION.LOD_SECONDS`, and a far body is posed in every one of those.
   */
  const run = (aft, n) =>
    page.evaluate(async ({ aft, n }) => {
      const D = window.__DEBUG__;
      const T = window.__orionTest;
      D.engine.getCurrentScene().player.yaw = aft ? Math.PI : 0;
      D.motion.frozen = true;
      const end = T.m.frames + n;
      for (let k = 0; k < n; k++) D.motion.step();
      while (T.m.frames < end) await new Promise((res) => requestAnimationFrame(res));
    }, { aft, n });
  // It stands clear of the Med Bay's and Security's doors there, and turns before it walks: a second and a
  // quarter on it is at its pace.
  await run(true, 75);
  await take(page);
  // Looked at, looked away from, looked back at: four times, a frame longer in view each time, so
  // that it goes out of sight at every point between two posings of a far body.
  const TURNS = 4;
  const AWAY = 24;
  for (let k = 0; k < TURNS; k++) {
    await run(true, 9 + k);
    await run(false, AWAY);
  }
  await run(true, 9);
  const m = await take(page);
  await page.evaluate(() => (window.__DEBUG__.motion.frozen = false));
  const s = await snap(page);
  const nearest = Math.min(...m.back.map(([d]) => d));
  const least = Math.min(...m.back.map(([, moved]) => moved));
  check('[S2.9b] coming back into view far from the eye after walking unseen, its body is drawn where it has walked to: not where it was last seen, to jump from there', m.back.length === TURNS && nearest > ORION.LOD_FAR && least > TOP_SPEED * (1 / 60 + ORION.LOD_SECONDS) && m.unseenWalk >= TURNS * (AWAY - 4) && m.drawnJump <= 1e-6, `back in view ${m.back.length} times, ${m.back.map(([d, moved]) => `${d.toFixed(1)} m off having walked ${moved.toFixed(1)} m unseen`).join('; ')}; drawn over its top speed and its turning by ${m.drawnJump.toFixed(3)} m in a frame at most, over ${m.drawnFrames} drawn frames of ${m.frames}`);
  check('[S2.9d] and in all of that a pad that is down is drawn where it was put, and on the deck', m.drawnFrames > 0 && m.slip < 1e-4 && m.under < 1e-4, `moved ${m.slip.toExponential(1)} m, off the deck ${m.under.toExponential(1)} m`);
  check('[S7.1] nothing of its body was written while it was out of sight', m.unseen >= TURNS * (AWAY - 4) && m.unseenWrites === 0, `${m.unseen} frames out of sight, written in ${m.unseenWrites}`);
  check('[S3.2] and it was walking with the player all the while', s.mode === 'following', s.mode);
  await page.close();
});

// ------------------------------------------- 9. with the player through the rest of the ship
await section(9, 'walking with the player through the ten rooms and passages no other section has it in', async (context) => {
  const page = await newPage(context);
  await aboard(page, 'beat=doorA');
  await prepare(page);
  await place(page, -17, 27, 0);
  await hail(page);
  await choose(page, t('orion.card.with'));
  await until(page, 'it to fall in', (v) => v.mode === 'following', 6);
  await gameSeconds(page, ORION.HOLD_SECONDS + 0.6);
  // The player's walk, in legs: each ends where they stop and wait for the frame. Down the aft
  // passage and through the Cargo Hold; out through the port engine room and down the passage
  // beyond it; into the Drive Core and round behind the core; up the starboard passage and
  // through the starboard engine room; back to the Commons; forward into the fore passage; and into
  // the Watch Room. They look back at the frame all the way, so that it is drawn, and its body
  // measured, in every room.
  const TEN = ['aftSpine', 'cargo', 'portEngine', 'portLink', 'driveCore', 'stbdLink', 'stbdEngine', 'foreSpine', 'watchPass', 'watch'];
  const LEGS = [
    ['down the aft passage into the Cargo Hold', [[-15.2, 29], [-15.2, 34], [-15.2, 54], [-15.2, 58], [-19, 58]]],
    ['through the port engine room into the passage beyond it', [[-25.2, 58], [-25.2, 63], [-25.2, 70]]],
    ['into the Drive Core and round behind the core', [[-25.2, 74], [-22, 74], [-20.7, 76], [-19.7, 78.2], [-17.5, 79], [-12.9, 79], [-10.7, 78.2], [-9.7, 76]]],
    ['up the starboard passage into the starboard engine room', [[-8.5, 74], [-5.4, 74], [-5.4, 66], [-5.2, 63], [-4.7, 56]]],
    ['back through the Cargo Hold and the aft passage to the Commons', [[-5.2, 58], [-9, 58], [-15.2, 58], [-15.2, 54], [-15.2, 34], [-15.2, 28.5]]],
    ['across the Commons and up the fore passage', [[-17.5, 15], [-15.2, 13.5], [-15.2, 5.5]]],
    ['back across the Commons and through the short passage into the Watch Room', [[-15.2, 13.5], [-6, 14], [-3.2, 13.2], [-3.2, 9.5], [-3.1, 6.6], [-2.5, 5], [-1, 1]]],
  ];
  await page.evaluate(() => (window.__orionTest.watching = true));
  const rooms = {};
  const tight = [];
  let clip = 0;
  for (const [name, points] of LEGS) {
    let s = await snap(page);
    // Only where a player can walk: every step of the leg clear of the ship's colliders by the player's own radius.
    const blocked = await page.evaluate(({ points, radius }) => {
      const boxes = window.__DEBUG__.engine.getCurrentScene().player.colliders.map((c) => c.box).filter((b) => b.min.x <= b.max.x && b.max.y > 0.25 && b.min.y < 1.8);
      const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
      for (let i = 1; i < points.length; i++) {
        const [ax, az] = points[i - 1];
        const [bx, bz] = points[i];
        const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.05);
        for (let k = 0; k <= steps; k++) {
          const x = ax + ((bx - ax) * k) / steps;
          const z = az + ((bz - az) * k) / steps;
          if (boxes.some((b) => Math.hypot(x - clamp(x, b.min.x, b.max.x), z - clamp(z, b.min.z, b.max.z)) < radius)) return [+x.toFixed(2), +z.toFixed(2)];
        }
      }
      return null;
    }, { points: [[s.px, s.pz], ...points], radius: PLAYER.PLAYER_RADIUS });
    if (blocked) tight.push(`${name} at ${blocked}`);
    await take(page);
    const end = points[points.length - 1];
    await page.evaluate(({ points, speed }) => window.__orionTest.walkTo(points, speed), { points, speed: PLAYER.WALK_SPEED });
    s = await until(page, `${name}: the player to finish the walk`, (v) => Math.hypot(v.px - end[0], v.pz - end[1]) < 0.1, 180);
    const stopped = s.time;
    s = await until(page, `${name}: it to come to rest by the player`, (v) => v.still && v.mode === 'following' && Math.hypot(v.x - v.px, v.z - v.pz) <= ORION.FOLLOW_FAR + 0.6, 90);
    const m = await take(page);
    for (const [id, [there, seen]] of Object.entries(m.rooms)) {
      rooms[id] ??= [0, 0];
      rooms[id][0] += there;
      rooms[id][1] += seen;
    }
    clip = Math.max(clip, m.clip);
    const by = Math.hypot(s.x - s.px, s.z - s.pz);
    check(`[A4] ${name}: it comes after the player all the way, and when they stop it is soon standing near them, not on them`, s.time - stopped <= 10 && by > 1 && zoneAt(s.x, s.z) !== null, `${(s.time - stopped).toFixed(1)} s after they stop, ${by.toFixed(1)} m away, in ${zoneAt(s.x, s.z)}; ${m.walked.toFixed(1)} m walked, ${(m.apart.slice().sort((p, q) => p - q)[m.apart.length >> 1] ?? 0).toFixed(1)} m from them in the middle of the walk and ${m.farthest.toFixed(1)} m at most`);
    check(`[G3] ${name}: where it stops is no doorway`, inDoorway(s.x, s.z) === null, `${inDoorway(s.x, s.z) ?? 'clear'} at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
    walkedWell(m, name);
  }
  const spent = TEN.map((id) => `${id} ${(rooms[id]?.[0] ?? 0).toFixed(1)} s (${(rooms[id]?.[1] ?? 0).toFixed(1)} s drawn)`).join(', ');
  check('[D4] walking with the player over the ship’s own colliders, it goes into every room and passage the story does not: all ten, aft to the Drive Core and forward to the Watch Room', tight.length === 0 && TEN.every((id) => (rooms[id]?.[0] ?? 0) > 0), tight.length ? `the player’s own walk is blocked: ${tight.join('; ')}` : spent);
  check('[S2.6] and in each of the ten it was drawn, its body measured there against everything solid: no vertex inside any of it', TEN.every((id) => rooms[id] && rooms[id][1] >= 0.9 * rooms[id][0]) && clip < 0.02, `${clip.toFixed(3)} m at most; ${spent}`);
  await page.close();
});

await browser.close();
const unique = [...new Set(errors)];
check(`no console error or warning${SOFTWARE_GL ? ' (but the software renderer’s own two)' : ''}`, unique.length === 0, unique.slice(0, 6).join(' | '));
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
