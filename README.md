# TSA Video Game Design entry — team #____

A deep-space puzzle RPG that runs in the browser. A survey ship goes dark past the edge of the
charts; you wake on its deck and bring it back to life in three levels: BLACKOUT (cross the dark
ship to Electrical and restore the power), FLIGHT (hotwire the flight bay and fly the ship through
the asteroids to the planet Kethra) and BRIDGE (hotwire the bridge and take the helm). The whole ship
can be walked. About four and a half minutes. No combat: progress comes from puzzles and one flight, and
what your character learns from one changes the next.

This is the whole ship (DECISIONS D-50 to D-53), on the branch `integration/whole-ship-final`
(`feat/whole-ship` with the aft check, the readiness pass and master's two-step tutorial merged
in): the one-cabin game of the ship redesign (D-44) grown into a ship of sixteen zones. Since then it has
gained the arcade cabinet (D-55), ORION's walking frame (D-56), one ship for the title, the opening and the
ending (D-57), two engines that run with eight more rooms to look round, all optional (D-58): twenty-four
zones, and a trail of arrows on the deck that leads to the objective (D-61). The three-level planet game
before that is kept whole at the tag `archive/full-game-2026-12` and the branch `archive/full-game`, and its
source is in `src/archive/`, out of the build.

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
and on, T on the flight for ORION's guidance. **Levels** on the title starts again from any level already
reached; `?level=1`, `2` or `3` in the address does the same for testing.

Glowing arrows on the deck lead to the next thing to do, and near it a ring takes their place (DECISIONS
D-61). Settings has a switch, Guide Trail, on to begin with. How they look and behave is the `GUIDE` table
in `src/content/tuning.ts`: `SPACING`, `LENGTH`, `COLOR` and `SPEED` are the first four.

Once the power is back, ORION's walking frame stands up in the Commons (DESIGN §10.5, DECISIONS
D-56). Look at it and press E for its card: 1 asks the way to the next thing to do, 2 has it walk
there ahead of you, 3 has it walk along with you; E again puts the card away. The game never
needs it. Settings has a switch for its mark on the minimap.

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
# Another port: test-wake-flow, test-title, test-resilience and smoke take the address as an argument;
# every other browser test, and the stress suite, reads the BASE_URL environment variable.
npm run smoke -- http://localhost:4180/kethra-adventure/   # every scene boots with no console errors
node tools/test-hidden.mjs      # none of the archived game is in the build
node tools/test-relink.mjs      # a puzzle's rules, in Node (also test-bypass, test-endings, and test-approach for the flight)
node tools/test-wake-flow.mjs   # all three levels with real key presses; --timing plays a median player, --music checks the tracks
node tools/test-approach-flow.mjs   # the flight to Kethra as it is played: real keys and mouse, hits, a loss and a restart, the pause, and back aboard
node tools/test-ship.mjs        # one ship, the title screen's, wherever it is seen from outside: the opening, the flight, the endings
node tools/test-levels.mjs      # the level select, the level cards, the sound bed of each area
node tools/test-opening-skip.mjs   # the opening's skip, seven ways, each ending aboard at the wake
node tools/test-aft-check.mjs   # the optional aft check: its four places, its count, its reward
node tools/test-orion.mjs       # ORION's walking frame, in Node: its walk, its routes over the ship's own layout, what it does and says
node tools/test-orion-flow.mjs  # the same in the game's own update loop: woken, asked, followed, led from the first locked door to the helm, walked with through the rest of the ship; --only=1..9 runs one section
node tools/test-guide-trail.mjs # the guide trail, in Node: when a way is looked for, what of it shows, from every room to every objective
node tools/test-guide-flow.mjs  # the same in the real ship: a player steered by the arrows alone plays the whole story; wandering off, the setting, no way; --only=1..6
node tools/collision-check.mjs  # the whole ship: where a player can walk, every doorway's width, each walk's length
node tools/test-engine.mjs      # the drives' clock and their sound, in Node
node tools/test-engine-room.mjs # the engine rooms: running, idling in the blackout, the ladders and the catwalk, the shake
node tools/test-rooms.mjs       # the eight optional rooms: their doors, everything E does in them, getting up again
node tools/test-interruptions.mjs # what goes on in the game interrupted: a menu over a cutscene, E in mid-jump, the graphics reset, Back; --only=name,name
node stress_tests/run.mjs       # saves and checkpoints, unasked-for input, reduced motion
node tools/test-title.mjs http://localhost:4180/kethra-adventure/   # the title and New game's black hole
```
Measurement and looking: `perf-wake.mjs` (draw calls, triangles and frame time for every view of
the ship, on Performance at 6× slower and on Quality), `budget-scan.mjs` (draw calls and triangles from
everywhere a player can stand, against the budgets), `ship-count.mjs` (each zone's meshes),
`ship-plan.mjs` (draws and checks the floor plan), `ship-probe.mjs` (one view, with its cost),
`capture-ship-tour.mjs` (the whole ship in pictures, lit and dark, with the title, each puzzle and
the ending: `docs/screens/ship-tour/index.html`), `capture-rooms.mjs` (the engine rooms and the eight
optional rooms: `docs/screens/engines-and-rooms/index.html`), `room-density.mjs` (how full each room
is), `bake-cctv.mjs` (the pictures on Security's monitors), `capture-outro.mjs` (the last shot, frame by
frame), `unused-assets.mjs` (files in `public/` nothing asks for), `reachable.mjs` (which source
files the game can reach), `perf-orion.mjs` (what ORION's walking frame adds to each of perf-wake's
views, against a build without it, and what its update costs a frame), `capture-orion.mjs` (the
frame in pictures: its body, a walk and a turn frame by frame, its card, a wait at a locked door:
`docs/screens/orion/`), `capture-cutscenes.mjs` (every cutscene, New game's black hole included, at the
moments asked for and in bursts of neighbouring frames, on a clock of its own, so a slow machine takes the
same pictures as a fast one), `cutscene-motion.mjs` (from those: jumps between frames, flashes a second, how
fast the view turns), `perf-cutscenes.mjs` (what each costs: draw calls, triangles, frame time, and the
renderer it was measured on), `perf-scenes.mjs` (every animated scene played in real time, on a real graphics
card: average and worst frame, stalls, and what was compiled, sent or allocated in the middle of it. It refuses a
software renderer unless `--no-draw` is given, which leaves the drawing out and times the processor's share alone).
`tools/archive/` holds the old game's scripts; they are not expected to run against this build.

## Project map
| Path | What's there |
|---|---|
| `src/core/` | engine, game flow (boot, intro, ship, flight, outro, end card), save system, quality tiers |
| `src/content/` | **string table** (`strings.ts`), **tuning file** (`tuning.ts`), **key bindings** (`controls.ts`) |
| `src/cinema/` | what every cutscene is staged with: the screen pass (shock ring, light shafts, zoom blur, focus and eyelids), the camera's weight, lens flares, a star, sparks, lit air, the clouds of a sky, the grades, shapes in time |
| `src/galaxy/` | the title's backdrop and black hole, the Wren from outside (`title/titleShip.ts`), the intro cinematic, the sky |
| `src/ship/` | the Wren: `ShipInteriorScene.ts`, the last shot (`WakeOutroScene.ts`) and the four endings' light, lens and staging (`outro/looks.ts`) |
| `src/ship/interior/` | the Watch Room's builders; `shipLayout.ts`, the whole ship's floor plan as one table; the shell, doorway, sight-culling and light-pool code every zone shares |
| `src/ship/zones/` | one file per room or kind of hall: Commons, halls, Electrical, Flight Bay, Bridge, Cargo Hold, engine rooms, Drive Core; `engine/`, the drive and its steam; `rooms/`, the eight optional rooms |
| `src/ship/rooms/` | what E does in the optional rooms: ORION's lines, sitting down and getting up |
| `src/ship/wake/` | the beats aboard and the director that plays them; `cine/`, the cutscenes aboard: waking, every light returning, taking and leaving a seat, the helm, the asteroid strike |
| `src/ship/orion/` | ORION's walking frame: its walk (`gait.ts`), its routes over the ship's own layout and colliders (`nav.ts`), what it does (`mind.ts`) and says (`lines.ts`), its body (`body.ts`, `rig.ts`), and `Orion.ts`, which puts them in the ship |
| `src/ship/guide/` | the guide trail: where its arrows lie (`route.ts`), by ORION's path-finder read for the player's body |
| `src/ship/relink/`, `bypass/` | the puzzles: rules in one file, picture in another |
| `src/ship/approach/` | the flight to Kethra: its rules (`sim.ts`), the scene, its display, and what is outside the Flight Bay's glass (`outlook.ts`) |
| `src/ui/` | title and level select, level cards, pause, settings, HUD, guide trail (`GuideTrail.ts`), objective arrow and edge chevron, minimap, controls panel, ORION's card, end card |
| `src/rpg/` | the character sheet and stats |
| `src/audio/` | every sound, synthesized; a sound bed per area (`zoneBeds.ts`) |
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
