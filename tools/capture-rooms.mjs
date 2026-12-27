// The engine rooms and the rooms round the ship in pictures (DECISIONS D-58): each new room from four
// angles or more, each engine room from six or more (running, at its big release of steam, and idling
// in the blackout), the Med Bay and the port engine on Performance as well as Quality, and the five
// older rooms that were filled out. It writes the pictures and a contact sheet that shows them by room.
//
//   npm run build && npx vite preview --port 4180 --strictPort     (in another terminal)
//   node tools/capture-rooms.mjs [outDir] [--only portEngine,medBay,...] [--shots med-bay-door,...] [--size 1280x720]
//     (CDP=... to use a browser already running: tools/lib/browser.mjs)
//
// --only takes some rooms again and --shots some pictures, by file name; the sheet keeps the rest.
//
// Where to stand is chosen by eye, so a room that changes shape needs its spots looked at again. The
// "before" pictures are the ship tour's (docs/screens/ship-tour), taken before any of this. The sheet's
// figures come from density.json beside it: `node tools/room-density.mjs --json`, before and after.
// For looking at, not for passing or failing: it exits 1 only on a console error.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { board, openBrowser, settled } from './lib/browser.mjs';

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const outDir = args[0] && !args[0].startsWith('--') ? args[0] : 'docs/screens/engines-and-rooms';
const only = flag('only', '').split(',').filter(Boolean);
const named = flag('shots', '').split(',').filter(Boolean);
const [width, height] = flag('size', '1280x720').split('x').map(Number);
mkdirSync(outDir, { recursive: true });

/** Long enough for a door to slide open and the lamps to move to a new room. */
const STILL = 1500;

/** Runs an engine on to a moment `after` seconds into its big release, which comes every fourth cycle. */
const release = (side, after) => `
  const e = S.ship.engines.${side};
  let n = 0;
  while (e.clock.roar() > 0 && n++ < 900) e.skip(1 / 60, S.camera);
  while (e.clock.roar() <= 0 && n++ < 2700) e.skip(1 / 60, S.camera);
  e.skip(${after}, S.camera);`;

// Each view: name, what it shows, x, z, yaw (0 the bow, 90 port, 180 aft, 270 starboard), pitch, and
// the eye's height above the deck where it is not a standing player's.
const V = (name, caption, x, z, yaw, pitch, eye = 1.7, extra = {}) => ({ name, caption, x, z, yaw, pitch, eye, ...extra });

const ROOMS = [
  {
    id: 'portEngine',
    title: 'Port engine',
    about: 'A plasma-compression drive nine metres long: four pistons in a wave, a core that flares as each one lands, and a big release of steam every fourth cycle.',
    before: [['port-engine-from-cargo-lit.jpg', 'From the hold'], ['port-engine-inside-2-lit.jpg', 'From the aft end of its walkway']],
    views: [
      V('door', 'From the doorway', -24, 58, 90, 6, 1.7, { low: true }),
      V('forward', 'From the forward end, at the start of a stroke', -24.7, 53.3, 128, 8),
      V('beside', 'At the railing, by the containment rings', -26.9, 60.6, 72, 8),
      V('catwalk', 'On the catwalk, looking along the four pistons', -33.9, 63.1, 0, -6, 6.42, { low: true }),
      V('piston', 'Beside a piston, from the catwalk', -34.4, 57.6, 262, -12, 6.42),
      V('outboard', 'The outboard side, by the aft ladder', -37.5, 61.6, 315, 0),
      V('release', 'The big release, every fourth cycle: the stack opens', -24.7, 53.3, 126, 17, 1.7, { js: release('port', 0.62), low: true }),
      V('release-after', 'A second later, running out under the ceiling', -24.7, 53.3, 126, 17, 1.7, { js: release('port', 1.3) }),
      V('release-catwalk', 'The big release, from the catwalk', -33.9, 63.1, 340, 2, 6.42, { js: release('port', 0.8) }),
    ],
    dark: [
      V('dark-door', 'Idling, before the power is back', -24, 58, 90, 4),
      V('dark-catwalk', 'Idling, from the catwalk', -33.9, 63.1, 0, -6, 6.42),
    ],
  },
  {
    id: 'stbdEngine',
    title: 'Starboard engine',
    about: 'The same drive the other way round, 0.3 of a cycle behind the port one: standing between them, the two together sound like a heartbeat.',
    before: [['stbd-engine-from-cargo-lit.jpg', 'From the hold'], ['stbd-engine-inside-2-lit.jpg', 'From the aft end of its walkway']],
    views: [
      V('door', 'From the doorway', -6.4, 58, 270, 2),
      V('aft', 'From the aft end of its walkway', -5.6, 62.9, 318, 8),
      V('outboard', 'The outboard side, by the aft ladder', 7.1, 61.4, 52, 10),
      V('catwalk', 'On the catwalk, looking along the four pistons', 2.5, 63.2, 20, -8, 6.42),
      V('release', 'The big release, every fourth cycle', -5.7, 53.3, 234, 17, 1.7, { js: release('stbd', 0.7) }),
    ],
    dark: [V('dark-door', 'Idling, before the power is back', -6.4, 58, 270, 4), V('dark-aft', 'Idling, from the aft end', -5.6, 62.9, 318, 8)],
  },
  {
    id: 'medBay',
    title: 'Med Bay',
    about: 'Three cold-sleep capsules: Carrow and Mbeki asleep in two of them, both critical, and the third, the player’s own, open and empty.',
    views: [
      V('door', 'From the doorway: the three capsules', -18, 44, 90, 0, 1.7, { low: true }),
      V('capsules', 'The capsules, close to', -26, 44, 90, -4, 1.7, { low: true }),
      V('sleeper', 'One of the two asleep', -28.2, 42.2, 140, -24, 1.8, { low: true }),
      V('empty', 'The player’s own capsule, open and made up', -26.3, 46, 112, -10),
      V('mbeki', 'Mbeki’s capsule', -26.9, 41.9, 72, -10),
      V('monitors', 'Sitting at the monitors', -25, 48.62, 180, 0, 1.47, { low: true }),
      V('back', 'From the capsules, back to the door', -26.3, 46.6, 300, -6),
      V('table', 'Sitting on the examination table', -24.35, 40.55, 90, -3, 1.5),
    ],
  },
  {
    id: 'security',
    title: 'Security',
    about: 'Eight monitors going round twelve of the ship’s cameras, the door-lock board in the middle of them, and a curved desk to sit at.',
    views: [
      V('door', 'From the doorway: the camera wall', -12.4, 44, 270, 0),
      V('desk', 'Sitting at the desk', -6.05, 44.05, 270, 5, 1.27),
      V('forward', 'The forward end', -7.5, 46.6, 30, -6),
      V('aft', 'The aft end', -7.6, 41.2, 145, -8),
    ],
  },
  {
    id: 'staffRoom',
    title: 'Staff Room',
    about: 'The one warm room aboard: a wide sofa looking out of a wide window, a kitchen, books, a game nobody has finished, and the crew’s board of photographs.',
    views: [
      V('door', 'From the doorway: the sofa under the window', -0.5, 17, 270, -3),
      V('sofa', 'Sitting on the sofa', 5.78, 17, 270, 3, 1.06),
      V('kitchen', 'The kitchen', 4.9, 18.2, 55, -6),
      V('books', 'The bookshelf and the games table', 8.9, 15.3, 128, -7),
      V('board', 'The crew board', 8.75, 13.7, 0, 2, 1.78),
    ],
  },
  {
    id: 'crewQuarters',
    title: 'Crew Quarters',
    about: 'A short corridor with the ship’s crest at its end and three cabins off it, each kept the way its owner keeps it. The player’s bed has not been slept in.',
    views: [
      V('door', 'From the doorway, along the corridor', -26, 30.2, 90, -1),
      V('carrow', 'Carrow’s cabin', -27.7, 31.5, 180, -6),
      V('mbeki', 'Mbeki’s cabin', -33.2, 32.4, 205, -10),
      V('player', 'The player’s cabin', -36.8, 31.3, 180, -6),
      V('letter', 'Mbeki’s letter, unsent', -30.53, 33.67, 270, -58, 1.12),
    ],
  },
  {
    id: 'survey',
    title: 'Survey Office',
    about: 'What the ship was sent out to do: a round table with the Drift standing over it in light, and among its stars one that is on no chart.',
    views: [
      V('door', 'From the doorway: the chart table', -0.5, 26, 270, -3),
      V('chart', 'Leaning over the chart', 2.78, 26.9, 270, -12, 1.72),
      V('far', 'The desks at the far end', 3, 30, 300, -4),
      V('back', 'From the far corner, back to the door', 7.6, 24.4, 150, -6),
    ],
  },
  {
    id: 'lifeSupport',
    title: 'Life Support',
    about: 'Four tall tanks of green water that make the ship’s air, and the fans and filters that carry it round.',
    views: [
      V('door', 'From the doorway: the four tanks', -34, 14, 90, 6),
      V('tanks', 'Among the tanks', -39.8, 15.4, 100, 8),
      V('fans', 'The fan wall', -37.6, 17, 15, 0),
      V('filters', 'The filters', -36.6, 13.8, 155, -4),
    ],
  },
  {
    id: 'comms',
    title: 'Comms',
    about: 'The long-range radio, still tuned to the signal that came on day 22: drawn on the scope, printed down onto the floor, and in the headset for anyone who sits down.',
    views: [
      V('door', 'From the doorway: the radio rack', -34.1, 1.8, 84, 2),
      V('seat', 'Sitting with the headset on', -38.9, 0.7, 90, 14, 1.32),
      V('printer', 'The printer and what it has printed', -37.6, -0.6, 40, -22),
      V('back', 'From the rack, back to the door', -39.3, -2.4, 235, -2),
    ],
  },
  {
    id: 'deflectors',
    title: 'Deflectors',
    about: 'A ring turning on nothing with the deflector field standing in it, the banks that feed it, and a board of the hull with the one square something got through.',
    views: [
      V('door', 'From the doorway: the ring', -11.2, 3.3, 182, 4),
      V('banks', 'The capacitor banks', -11.6, 8.6, 300, 2),
      V('hull', 'The hull board', -8.4, 7, 85, 2),
      V('charge', 'Where the banks are charged by hand', -9.6, 6.8, 325, -4),
    ],
  },
  {
    id: 'commons',
    title: 'Commons, filled out',
    about: 'A bed of herbs under a lamp between the mess and the galley, and a small table by it.',
    before: [['commons-inside-2-lit.jpg', 'Looking forward']],
    views: [V('wide', 'From the forward starboard corner', -4.4, 14.6, 142, -4), V('herbs', 'The herb bed', -8, 31, 300, -10), V('gym', 'The aft port corner', -14.2, 28, 135, -8)],
  },
  {
    id: 'electrical',
    title: 'Electrical, filled out',
    about: 'A bench where a breaker is being mended, two drums of cable, and a battery that has been wheeled in.',
    before: [['electrical-from-commons-lit.jpg', 'From the Commons']],
    views: [V('door', 'From the Commons end', -26, 22.4, 110, -6)],
  },
  {
    id: 'bridge',
    title: 'Bridge, filled out',
    about: 'A plotting table, the ship’s gyro, and rails either side of the way to the helm. The helm’s crew panel changes once the player has seen the capsules.',
    before: [['bridge-from-fore-corridor-lit.jpg', 'From the door']],
    views: [
      V('door', 'From the door', -15.2, -0.9, 0, 2),
      V('plot', 'The plotting table', -17.4, -5.4, 127, -14),
      V('crew-before', 'The crew panel at the helm, before the Med Bay', -13.3, -9.9, 0, -16, 1.6, { js: 'S.ship.bridge.setCrew(false);' }),
      V('crew-after', 'The crew panel, once the capsules have been seen', -13.3, -9.9, 0, -16, 1.6, { js: 'S.ship.bridge.setCrew(true);' }),
    ],
  },
  {
    id: 'turret',
    title: 'Flight Bay, filled out',
    about: 'What the thrusters run on, the star tracker’s lens under repair, and the crew’s tally of rocks dodged.',
    before: [['turret-from-fore-corridor-lit.jpg', 'From the fore door']],
    views: [V('door', 'From inside the fore door', -28.6, 5.2, 215, -6), V('tally', 'The bench and the racks', -30.2, 10.8, 300, -2)],
  },
  {
    id: 'cargo',
    title: 'Cargo Hold, filled out',
    about: 'A loader by the loading door, a scale and a desk to check things off at, posts at the engine doorways and tackle on the port wall.',
    before: [['cargo-from-aft-spine-lit.jpg', 'From the aft spine']],
    views: [V('door', 'From the aft spine', -15.2, 53, 180, -4), V('loader', 'The loader', -11.6, 58.4, 216, -8), V('tackle', 'The tackle wall', -19.4, 59.4, 120, -8)],
  },
  {
    id: 'doors',
    title: 'The doors',
    about: 'Each of the eight new rooms has a door that opens by itself as a player walks up. In the blackout it has no power and stays shut.',
    views: [V('open', 'Med Bay, opening', -14.2, 44, 90, 2), V('commons', 'Two of them off the Commons', -8, 21, 270, 4)],
    dark: [V('dark', 'The same door in the blackout: shut', -14.2, 44, 90, 2)],
  },
  {
    id: 'orion',
    title: 'With ORION',
    about: 'ORION’s walking frame can be asked to come along, and the doors part for it too.',
    views: [
      V('door', 'Coming into the Med Bay behind the player', -22.6, 44.6, 277, -4, 1.7, { orion: [-18.7, 44, 90] }),
      V('staff', 'In the Staff Room', 4.4, 18.9, 62, -6, 1.7, { orion: [1.4, 19.4, 20] }),
      V('engine', 'By the port engine', -25.1, 55.2, 150, 4, 1.7, { orion: [-25.4, 59.6, 100] }),
    ],
  },
];

const wanted = ROOMS.filter((r) => only.length === 0 || only.includes(r.id));
const kebab = (s) => s.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
const problems = [];
const taken = [];
const browser = await openBrowser();

/** One visit aboard at a beat and a tier, and every picture that wants it. */
async function visit({ beat, tier, pick, suffix, state }) {
  const shots = wanted.flatMap((r) => pick(r).map((v) => ({ room: r.id, file: `${kebab(r.id)}-${v.name}${suffix}`, ...v }))).filter((v) => named.length === 0 || named.includes(v.file));
  if (!shots.length) return;
  const { page, errors } = await board(browser.context, { beat, tier, width, height });
  await settled(page);
  await page.addStyleTag({ content: '#ui-root, .sound-button { visibility: hidden !important; }' });
  for (const v of shots) {
    await page.evaluate(({ v }) => {
      const S = window.__DEBUG__.engine.getCurrentScene();
      const p = S.player;
      window.__DEBUG__.motion.frozen = false;
      p.enabled = false;
      p.rig.position.set(v.x, 0, v.z);
      p.yaw = (v.yaw * Math.PI) / 180;
      p.pitch = (v.pitch * Math.PI) / 180;
      p.rig.rotation.set(0, p.yaw, 0);
      S.camera.position.set(0, v.eye, 0);
      S.camera.rotation.set(p.pitch, 0, 0);
      // ORION's walking frame goes where the player goes, and would stand in half the pictures: it is in
      // those that are of it, where they say, and out of the rest.
      const { orion } = window.__DEBUG__.flow;
      if (!orion) return;
      if (v.orion) {
        S.scene.add(orion.body.mesh);
        orion.mind.place(v.orion[0], v.orion[1], (v.orion[2] * Math.PI) / 180, true, true);
      } else orion.body.mesh.removeFromParent();
    }, { v });
    await page.waitForTimeout(STILL);
    if (v.js) {
      // One moment, held: the game's clock stops on it, and two frames later it is on the screen.
      await page.evaluate(async (code) => {
        const S = window.__DEBUG__.engine.getCurrentScene();
        window.__DEBUG__.motion.frozen = true;
        new Function('S', code)(S);
        for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
      }, v.js);
    }
    const file = `${v.file}.jpg`;
    // JPEG, as the repo keeps its screenshots (docs/PROGRESS.md, 2026-09-26).
    await page.screenshot({ path: join(outDir, file), type: 'jpeg', quality: 86 });
    taken.push({ room: v.room, file, caption: v.caption, state });
    console.log(`shot ${file}`);
  }
  problems.push(...errors);
  await page.close();
}

await visit({ beat: 'helmLog', tier: 'high', pick: (r) => r.views, suffix: '', state: 'Quality' });
await visit({ beat: 'console', tier: 'high', pick: (r) => r.dark ?? [], suffix: '', state: 'the blackout · Quality' });
await visit({ beat: 'helmLog', tier: 'low', pick: (r) => r.views.filter((v) => v.low), suffix: '-low', state: 'Performance' });
await visit({ beat: 'console', tier: 'low', pick: (r) => (r.id === 'portEngine' ? [r.dark[0]] : []), suffix: '-low', state: 'the blackout · Performance' });
await browser.close();

// The contact sheet: the pictures already on disk, by room (a run with --only keeps the rest).
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const listPath = join(outDir, 'shots.json');
let all = taken;
if (existsSync(listPath)) {
  const before = JSON.parse(readFileSync(listPath, 'utf8')).filter((b) => existsSync(join(outDir, b.file)) && !taken.some((t) => t.file === b.file));
  all = [...before, ...taken];
}
writeFileSync(listPath, JSON.stringify(all, null, 1));

const densityPath = join(outDir, 'density.json');
const density = existsSync(densityPath) ? JSON.parse(readFileSync(densityPath, 'utf8')) : null;
const figure = (src, caption, state, cls = '') => `<figure${cls ? ` class="${cls}"` : ''}><a href="${src}"><img loading="lazy" src="${src}" alt="${esc(caption)}"></a><figcaption>${esc(caption)}<small>${esc(state)}</small></figcaption></figure>`;
const TOUR = '../ship-tour';
const order = (r) => [...r.views, ...(r.dark ?? [])].map((v) => v.name);
const sections = ROOMS.map((r) => {
  const rank = order(r);
  const at = (t) => {
    const name = t.file.replace(`${kebab(r.id)}-`, '').replace('.jpg', '');
    return rank.indexOf(name.replace(/-low$/, '')) + (name.endsWith('-low') ? 100 : 0);
  };
  const shots = all.filter((t) => t.room === r.id).sort((a, b) => at(a) - at(b));
  if (!shots.length) return '';
  const was = density?.before?.[r.id];
  const now = density?.after?.[r.id];
  const figures = now ? `<p class="figures">Things to 10 m²: ${was ? `${was.per.toFixed(2)}, now ` : ''}<b>${now.per.toFixed(2)}</b> · largest empty patch: ${was ? `${was.empty.toFixed(1)} m², now ` : ''}<b>${now.empty.toFixed(1)} m²</b></p>` : '';
  const old = (r.before ?? []).filter(([file]) => existsSync(join(outDir, TOUR, file))).map(([file, caption]) => figure(`${TOUR}/${file}`, caption, 'before', 'was'));
  return `<section id="${r.id}"><h2>${esc(r.title)} <span>${shots.length}</span></h2><p>${esc(r.about)}</p>${figures}<div class="grid">${old.join('')}${shots.map((t) => figure(t.file, t.caption, t.state)).join('')}</div></section>`;
}).join('\n');
writeFileSync(join(outDir, 'index.html'), `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Wren: engines and rooms</title>
<style>
  body { margin: 0; padding: 32px; background: #0b0c0f; color: #d9dce2; font: 15px/1.45 system-ui, sans-serif; }
  h1 { margin: 0 0 4px; font-size: 26px; letter-spacing: 0.04em; }
  p { margin: 0 0 12px; color: #a3abb8; max-width: 76ch; }
  nav { display: flex; flex-wrap: wrap; gap: 6px 16px; margin: 18px 0 0; }
  a { color: #f2b13c; }
  h2 { margin: 40px 0 10px; padding-bottom: 6px; border-bottom: 1px solid #f2b13c55; color: #f2b13c; font-size: 17px; letter-spacing: 0.06em; }
  h2 span { color: #8b93a1; font-weight: 400; }
  .figures b { color: #d9dce2; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); gap: 14px; }
  figure { margin: 0; background: #14161b; border: 1px solid #23262e; }
  figure.was { opacity: 0.75; border-style: dashed; border-color: #4a505c; }
  img { display: block; width: 100%; height: auto; }
  figcaption { padding: 8px 10px 10px; }
  small { display: block; color: #8b93a1; }
</style>
<h1>The Wren: engines and rooms</h1>
<p>${all.length} pictures, taken by tools/capture-rooms.mjs from the built game. Click one for its full size. A dashed frame is the room before.</p>
<nav>${ROOMS.filter((r) => all.some((t) => t.room === r.id)).map((r) => `<a href="#${r.id}">${esc(r.title)}</a>`).join('')}</nav>
${sections}
</html>
`);
console.log(`\n${taken.length} pictures taken, ${all.length} on the sheet: ${join(outDir, 'index.html')}`);
if (problems.length) {
  console.log(`\n${problems.length} console error(s):\n  ${[...new Set(problems)].slice(0, 8).join('\n  ')}`);
  process.exitCode = 1;
}
