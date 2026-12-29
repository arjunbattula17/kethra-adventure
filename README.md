# TSA Video Game Design entry — team #____

A deep-space puzzle RPG that runs in the browser: the story of the survey ship *Wren* and the four people
aboard her, looking for the lost freighter *Meridian* inside the Kessic Drift. A quiet night is taken away in about a minute; you wake alone on a dark
ship, bring it back to life, wake your crew one at a time, and get everybody out before the signal comes again.
A prologue, seven levels in three acts and an epilogue: about twenty minutes. No combat: progress comes from
puzzles, a spacewalk, talking to people and one frantic run, and what your character learns from one changes
the next. The whole ship can be walked, twenty-four zones of it, with an arcade cabinet in the Commons.

The story follows the team's story bible (DECISIONS D-64) and is told by the ship the earlier work built: the
whole ship (D-50), its engines and optional rooms (D-58), one hull inside and out (D-57), its cutscenes (D-62).
What it replaced (the flight to Kethra, the guide trail, the four endings) is kept in
`src/archive/`, and so is the three-level planet game before that, which is also whole at the tag
`archive/full-game-2026-12` and the branch `archive/full-game`.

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
and on, T in the turret for aim assist. **Levels** on the title starts again from any level already
reached; `?level=1` to `7` in the address does the same for testing, and `?beat=` with a name from
`src/ship/wake/beats.ts` starts at any moment of the story.

ORION, the ship's computer, has a walking frame, four slabs on one axle, and leads to the next thing to do
(`src/ship/orion/`). How far ahead it keeps, when it waits and how fast it walks are the `ORION` table in
`src/content/tuning.ts`. Somebody who has been on one objective for 45 seconds gets a small amber marker over it (`MARKER`).

## Music
The team's tracks go in `public/music/` and are listed in `public/music/tracks.json`; the README
there has the file format, the names and the section each plays in.

## Checks
```
npm run build       # type-check + production build
npx vite preview --port 4180 --strictPort   # serve the build (keep running; the suites expect 4180)
# Another port: test-story-flow, test-title, test-resilience and smoke take the address as an argument;
# every other browser test, and the stress suite, reads the BASE_URL environment variable. CDP=http://127.0.0.1:9333
# has them use a Chrome already running with --remote-debugging-port=9333.
npm run smoke -- http://localhost:4180/kethra-adventure/   # every scene boots with no console errors
node tools/test-hidden.mjs      # none of the archived game is in the build
node tools/test-relink.mjs      # a puzzle's rules, in Node (also test-bypass, test-clearance, test-coolant, and test-crossing for the spacewalk)
node tools/test-story.mjs       # the story's data, in Node: beats, checkpoints, saves, lines, logs, recipes, the run's timetable
node tools/test-orion-walk.mjs  # ORION's walking frame, in Node: no foot slides, no joint leaves its range, and it finds its way wherever there is one; --part=1/4 for a share
node tools/test-orion.mjs       # what it does with the player, in Node: it leads, waits, comes back, and is never seen to jump, over the ship's own layout; --part=1/4 for a share
node tools/test-story-flow.mjs  # the whole story with real key presses; --part=night|turret|bridge|quill|carrow|mbeki|run|home plays one part, --timing at a person's pace and says how long it took
node tools/test-orion-flow.mjs  # ORION in the real ship: followed, stood behind, walked away from, run past, talked to; and when the amber marker comes up. --film=file.webm records it
node tools/test-run-lost.mjs    # the last level going wrong: repairs by hand, one left too long, no hull left, the lever not reached
node tools/test-hud-layout.mjs  # what the story puts on the screen, at five window sizes, two of them with the largest text: nothing overlaps, nothing is cut off
node tools/test-ship.mjs        # one ship, the title screen's, wherever it is seen from outside; the graveyard, the Anchorage, the relay, the spacewalk
node tools/test-levels.mjs      # the level select, the level cards, the sound bed of each area
node tools/test-opening.mjs        # the opening: the line on black, the glide held to the first build that had it, the look to the right, the hole and what goes into it, its colours, the cut
node tools/test-opening-skip.mjs   # the opening's skip, seven ways, each ending aboard in the Commons
node tools/test-prologue.mjs       # the coffee, the doors coming down with the lines, the two sealed bulkheads, passing out; name parts to run some of it
node tools/test-talk.mjs           # talking to people: who is in the picture, what can be said, every key and the mouse, leaving
node tools/test-relink-cabinet.mjs # the opened cabinet round the power board: it covers none of the board at any window size, its gauge and breakers, and that nothing on it can be clicked
node tools/collision-check.mjs  # the Wren, the Meridian and the Anchorage: where a player can walk, every save's place, every doorway's width, each walk's length
node tools/test-engine.mjs      # the drives' clock and their sound, in Node
node tools/test-engine-room.mjs # the engine rooms: running, idling in the blackout, the ladders and the catwalk, the shake
node tools/test-rooms.mjs       # the eight optional rooms: their doors, everything E does in them, getting up again
node tools/test-interruptions.mjs # what goes on in the game interrupted: a menu over a cutscene, E in mid-jump, the graphics reset, Back; --only=name,name
node stress_tests/run.mjs       # saves and checkpoints, unasked-for input, reduced motion
node tools/test-title.mjs http://localhost:4180/kethra-adventure/   # the title and New game's black hole
node tools/test-low-merge.mjs   # what is left out of a frame cannot be seen: every room from every side, with it and without, on Performance and on Quality; --spots=commons,spine for some of it
```
On a machine without a graphics card a frame can take a quarter of a second: there `SLOW=3` before the tests that walk about and play (the story, ORION, the rooms, the levels, the layout, the
interruptions, the stress suite) has them wait three times as long for everything.
Measurement and looking: `perf-wake.mjs` (draw calls, triangles and frame time for every view of
the ship, on Performance at 6× slower and on Quality), `budget-scan.mjs` (draw calls and triangles from
everywhere a player can stand, against the budgets), `ship-count.mjs` (each zone's meshes),
`ship-plan.mjs` (draws and checks the floor plan), `ship-probe.mjs` (one view, with its cost),
`capture-ship-tour.mjs` (the whole ship in pictures, lit and dark, with the title, each puzzle and
the story's places: `docs/screens/ship-tour/index.html`), `capture-rooms.mjs` (the engine rooms and the eight
optional rooms: `docs/screens/engines-and-rooms/index.html`), `room-density.mjs` (how full each room
is), `bake-cctv.mjs` (the pictures on Security's monitors), `unused-assets.mjs` (files in `public/` nothing asks for), `reachable.mjs` (which source
files the game can reach), `capture-cutscenes.mjs` (every cutscene, New game's black hole included, at the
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
| `src/core/` | engine, game flow (boot, opening, ship, away, end card), save system, quality tiers |
| `src/content/` | **string table** (`strings.ts`), **tuning file** (`tuning.ts`), **key bindings** (`controls.ts`) |
| `src/cinema/` | what every cutscene is staged with: the screen pass (shock ring, light shafts, zoom blur, focus and eyelids), the camera's weight, lens flares, a star, sparks, lit air, the clouds of a sky, the grades, shapes in time |
| `src/galaxy/` | the title's backdrop and black hole, the Wren from outside (`title/titleShip.ts`), the sky |
| `src/ship/` | the Wren: `ShipInteriorScene.ts` |
| `src/ship/story/` | the story's chapters, one file each: `prologue`, `pods`, `weight`, `price`, `run`, `home`; what the prologue is made of (`strikeScript.ts`, its lines and times; `lockdown.ts`, the doors; `glance.ts`, looking to whoever speaks; `wayOut.ts`, the two sealed bulkheads); `talk.ts` and `framing.ts`, a conversation and where the eye is in it; `helpers.ts`, the robots' talk and the logs |
| `src/ship/crew/`, `robots/` | the people aboard and the five robots |
| `src/ship/orion/` | ORION's walking frame: its body (`body.ts`), its walk (`gait.ts`), its way over the ship's own layout and colliders (`nav.ts`), and what it does with the player (`mind.ts`) |
| `src/ship/outside/` | everything seen from outside, one scene with eight shots: the opening, adrift, the graveyard, the crossings, the Anchorage, the jump, the relay; for the opening, `approach.ts` (its numbers), `infall.ts` (what goes into the black hole), `breaking.ts` (an asteroid that comes apart), `bentSky.ts` (the sky as the hole bends it, behind the ship) and `lounge.ts` (the room behind the lit window) |
| `src/ship/eva/`, `coolant/`, `thaw/`, `clearance/`, `craft/`, `check/` | the spacewalk, the coolant loop, the thaw, the debris laser, the workbench, the repair checks |
| `src/ship/interior/` | the Watch Room's builders; `shipLayout.ts`, the whole ship's floor plan as one table; the shell, doorway, sight-culling and light-pool code every zone shares |
| `src/ship/zones/` | one file per room or kind of hall: Commons, halls, Electrical, Turret Bay, Bridge, Cargo Hold, engine rooms, Drive Core; `bulkheads.ts`, the shutters over the ways out; `engine/`, the drive and its steam; `rooms/`, the eight rooms behind doors that open by themselves; `away/`, the Meridian and the Anchorage; `storyPieces.ts`, what the story adds to the rooms |
| `src/ship/rooms/` | what E does in the optional rooms: ORION's lines, sitting down and getting up |
| `src/ship/wake/` | the beats aboard and the director that plays them; `cine/`, the cutscenes aboard: waking, every light returning, taking and leaving a seat |
| `src/ship/relink/`, `bypass/` | the puzzles: rules in one file, picture in another |
| `src/ui/` | title and level select, level cards, pause, settings, HUD, captions, conversations (`Conversation.ts`), story cards, logs, destination marker, the run's panel, minimap, controls panel, end card |
| `src/rpg/` | the character sheet and stats |
| `src/audio/` | every sound, synthesized; a sound bed per area (`zoneBeds.ts`) |
| `src/archive/` | what has left the game, kept and not built (see its README) |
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
