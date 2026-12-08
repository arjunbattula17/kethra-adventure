# TSA Video Game Design entry — team #____

A deep-space puzzle RPG that runs in the browser. A survey ship goes dark past the edge of the
charts; you wake on its deck and bring it back to life: the lights, two sealed doors, the debris
laser, the helm. About three and a half minutes. No combat: progress comes from puzzles, and what
your character learns from one changes the next.

This is the ship redesign (DECISIONS D-44), on the branch `redesign/wake-the-ship`. The
three-level game it replaces is kept whole at the tag `archive/full-game-2026-12` and the branch
`archive/full-game`, and its source is in `src/archive/`, out of the build.

## Play locally
```
npm install
npm run play        # builds and opens the production version
```
Development with live reload: `npm run dev`.

## Controls
Every key is defined once in `src/content/controls.ts`; the in-game Controls screen and
docs/CONTROLS_AND_HOW_TO_PLAY.md (regenerate with `node tools/gen-controls-doc.mjs`) print from it.
Mouse to look (looking is mouse only), W/A/S/D or the arrow keys to move, Space to jump, E to
interact, Tab for the character sheet, O for settings, Esc to pause, H (or the tab on its edge) to
fold the on-screen list of keys, M to hide the minimap, N (or the speaker button) to turn sound off
and on, T in the turret for aim assist.

## Music
The team's tracks go in `public/music/` and are listed in `public/music/tracks.json`; the README
there has the file format, the names and the section each plays in.

## Endings and the recording shortcuts
The game ends one of four ways (DECISIONS D-49). `Ctrl+Shift+Alt+1` to `4` jump to each ending from
aboard the ship (4 is the secret one, played in full), and `Ctrl+Shift+Alt+0` shortens the idle
timer behind the secret ending from five minutes to ten seconds.

## Checks
```
npm run build       # type-check + production build
npx vite preview --port 4180 --strictPort   # serve the build (keep running; the suites expect 4180)
npm run smoke -- http://localhost:4180/kethra-adventure/   # every scene boots with no console errors
node tools/test-hidden.mjs      # none of the archived game is in the build
node tools/test-relink.mjs      # the three puzzles' rules, in Node (also test-bypass, test-clearance, test-endings)
node tools/test-wake-flow.mjs   # the whole game with real key presses; --timing plays a median player, --music checks the tracks
node tools/collision-check.mjs  # where a player can and cannot walk, doors shut and open
node stress_tests/run.mjs       # saves and checkpoints, unasked-for input, reduced motion
node tools/test-title.mjs http://localhost:4180/kethra-adventure/   # the title and New game's black hole
```
Measurement and looking: `perf-wake.mjs` (draw calls, triangles and frame time for every view, on
Performance at 6× slower and on Quality), `capture-wake.mjs` (every wall of the cabin's aft end and
both rooms), `capture-wake-beats.mjs` (each beat as the player sees it), `unused-assets.mjs` (files
in `public/` nothing asks for), `reachable.mjs` (which source files the game can reach).
`tools/archive/` holds the old game's scripts; they are not expected to run against this build.

## Project map
| Path | What's there |
|---|---|
| `src/core/` | engine, game flow (boot, intro, ship, outro, end card), save system, quality tiers |
| `src/content/` | **string table** (`strings.ts`), **tuning file** (`tuning.ts`), **key bindings** (`controls.ts`) |
| `src/galaxy/` | the title's backdrop and black hole, the intro cinematic, the hull and sky |
| `src/ship/` | the Wren: `ShipInteriorScene.ts`, the last shot (`WakeOutroScene.ts`) |
| `src/ship/interior/` | the cabin, the aft wall and its doors, the gunner room and the pilot room; `layout.ts` holds every size |
| `src/ship/wake/` | the beats aboard and the director that plays them |
| `src/ship/relink/`, `bypass/`, `clearance/` | the three puzzles: rules in one file, picture in another |
| `src/ui/` | title, pause, settings, HUD, objective arrow, minimap, controls panel, end card |
| `src/rpg/` | the character sheet and stats |
| `src/audio/` | every sound, synthesized |
| `src/archive/` | the three-level game, kept and not built (see its README) |
| `public/` | models, textures, fonts (see docs/ASSET_LICENSE_LOG.md) |
| `archive/public/` | the archived game's assets, not served |
| `tools/`, `stress_tests/` | tests, audits, capture scripts |
| `docs/` | the submission documents (below), screenshots, performance data |

## Documents
- STATE_OF_PLAY.md: honest assessment against the rubric
- DECISIONS.md: every significant change and its bucket
- DESIGN.md: the finished game
- BACKLOG.md: ordered work
- PROGRESS.md: session log
- LORE.md: story source
- ART_BIBLE.md: look
- TEXTURE_AUDIT.md: texture standard and audit
- docs/ASSET_LICENSE_LOG.md: licenses
- docs/AI_AND_ASSET_LOG.md: AI use record
- EXPLAIN_TO_TEAM.md: interview prep
- DEPLOY.md: deploy checklist
- docs/REPORT.md: the finishing pass: what the game was, what changed, how it was verified

Submission documents in `docs/`: AUDIT, PLAN, CHANGELOG_FOR_TEAM, CONTROLS_AND_HOW_TO_PLAY,
STORYBOARD_CHECK, DEMO_VIDEO_SHOTLIST, INTERVIEW_PREP, PLAYTEST_REPORT; art direction:
STYLE_AUDIT, STYLE_BIBLE, DESIGN_NOTES, UI_CHANGELOG_FOR_TEAM, screens/before and screens/after;
performance: PERF_AUDIT, PERF_LOG, PERF_REPORT, PERF_CHANGELOG_FOR_TEAM,
TESTING_ON_A_REAL_CHROMEBOOK, perf/.
