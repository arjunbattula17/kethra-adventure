// The archived game is not in the build (DECISIONS D-44). Three checks, none needing a browser:
//
//   1. No import chain from src/main.ts reaches src/archive/ (tools/reachable.mjs --check).
//   2. No line of the archived game's code or text is in dist/: one string per archived module,
//      each checked to exist in src/archive/ first, so a marker that has gone stale fails loudly
//      instead of passing for nothing. Belt Run was deleted, not archived; its markers and the old boot
//      flags are checked against dist/ alone.
//   3. No file under archive/public/ has a copy in dist/.
//
//   npm run build && node tools/test-hidden.mjs
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const norm = (p) => p.split(sep).join('/');
function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
}

let failed = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
  if (!ok) failed++;
}

// 1. The import graph.
const reach = spawnSync(process.execPath, [join(ROOT, 'tools', 'reachable.mjs'), '--check'], { encoding: 'utf8' });
check('no archived module is reachable from src/main.ts', reach.status === 0, reach.stdout.trim().split('\n').pop());

// 2. The bundle's text.
/** [what it is, a string only that module has]. */
const ARCHIVED = [
  ['the opening tutorial', 'Emergency reboot complete. Life support: online.'],
  ['the tutorial panel ("Find your footing")', 'Find your footing'],
  ['the galaxy reveal', 'reveal.caption.stranded'],
  ['MG1 Intercept', 'intercept-instrument'],
  ['the course map', 'map-chart'],
  ['the solar chart', 'Solar Chart'],
  ['the cruise', 'Burn started'],
  ['First light, the departure', 'Hold to fire the drive'],
  ['Kethra', 'Cistern Heart'],
  ['Kethra’s task panels', 'task-medal-ring'],
  ['MG2 Canopy', 'Bring the skiff down'],
  ['MG3 the Hush', 'hush-panel'],
  ['Vessek Anchorage', 'Lantern Bay'],
  ['the old ending', 'Light carries them now'],
  ['the journey summary', 'Days in flight'],
  ['the chapter select', 'Start at any level'],
  ['the chapter store', 'kethra_chapters_v1'],
  ['the crew’s finds', 'Read the note taped to the bench'],
  ['the survey list', 'The spare log buffer'],
  ['the journal', 'Evidence board'],
  ['the dialogue system', 'End conversation.'],
  ['the repair interface', 'repair-row'],
  // Retired with the story bible (DECISIONS D-64).
  ['the opening "Cold Start"', 'intro-scrim'],
  ['the flight to Kethra', 'approach-hud'],
  ['the card ORION’s frame used to show', 'orion-row'],
  ['the guide trail', 'guide-trail'],
  ['the bouncing arrows', 'objective-arrow'],
  ['the chevron at the screen’s edge', 'edge-chevron'],
  ['the endings’ last shot', 'outro-status'],
  // The drone that led for a day (D-65).
  ['ORION’s Lantern', 'lantern-pool'],
];
/** Deleted outright, or boot flags that used to start the old levels. */
const GONE = [
  ['Belt Run', 'Recalibrating navigation'],
  ['Belt Run’s tuning', 'LANE_CLEAR'],
  ['the old save key', 'kethra_save_v1'],
  ['?skipTutorial', 'skipTutorial'],
  ['?unlockKethra', 'unlockKethra'],
  ['?unlockVessek', 'unlockVessek'],
  ['?chapter', "get('chapter')"],
  ['the old hull', 'wren-hull'],
  ['the old hull’s stencils', 'ARK LTD  SURVEY 9'],
  ['the freighter painted outside the Watch Room’s window', 'rgba(24,30,40,0.95)'],
  ['?ending', "get('ending')"],
  ['?idle', "has('idle')"],
];

const archiveText = walk(join(ROOT, 'src', 'archive')).map((f) => readFileSync(f, 'utf8')).join('\n');
const distFiles = walk(join(ROOT, 'dist'));
if (!distFiles.length) {
  check('dist/ exists (run npm run build first)', false);
} else {
  const bundle = distFiles.filter((f) => /\.(js|css|html)$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');
  for (const [what, marker] of ARCHIVED) {
    if (!archiveText.includes(marker)) check(`${what}: the marker is still in src/archive/`, false, `"${marker}" not found there: pick another`);
    else check(`${what} is not in the bundle`, !bundle.includes(marker), bundle.includes(marker) ? `found "${marker}"` : '');
  }
  for (const [what, marker] of GONE) check(`${what} is not in the bundle`, !bundle.includes(marker), bundle.includes(marker) ? `found "${marker}"` : '');

  // 3. The assets.
  const archived = walk(join(ROOT, 'archive', 'public')).map((f) => norm(relative(join(ROOT, 'archive', 'public'), f)));
  const shipped = archived.filter((rel) => existsSync(join(ROOT, 'dist', rel)));
  check(`none of the ${archived.length} files in archive/public/ is in dist/`, shipped.length === 0, shipped.slice(0, 5).join(', '));
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
