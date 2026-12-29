# Playtest Report

## The story, start to finish (2026-12-28, DECISIONS D-64 and D-66 to D-68)

Run against the production build with the second version of the opening and the prologue, in Chromium driven by Playwright, on a machine without a graphics card. **No person who has not seen it has
played this build**, and nobody has yet seen it on a real graphics card or heard its new sounds. Not run on a Chromebook, a Mac or Safari.

### Time per part
`node tools/test-story-flow.mjs <address> --timing`, in one go, by the game's own clock: a pretend first-time player who reads each objective (3.5 s), stays 38 s over the coffee, spends 38 s on
Relink, 26 s on each lock, 55 s at the laser and 40 s on the coolant loop, skips no scene, and goes straight from one thing to the next. Nobody who looks round, talks to the robots or reads
the notes will be as quick; the story bible asks for 20 to 25 minutes. With New game's old way into the black hole back (D-68), which is three seconds shorter, the prologue
was timed twice more, at 2:31 and 2:33: about what one run differs from the next by, so the table below stands. The first opening, back since with a black hole in it (D-69), is eight seconds longer than the one that was timed here, so
the prologue is now about 2:41 and the whole 19:48; it was not timed again. It was 19:47 with the first version of this prologue, which took 2:38 of it, and 19:36 with the prologue of 2026-12-26 (2:26).

| Part | Time |
|---|---|
| Prologue: New game and the opening (28 s), coffee (44), the doors (23), two sealed bulkheads (23), adrift (35) | 2:33 |
| Level 1 · Blackout | 1:03 |
| Level 2 · Turret | 1:49 |
| Level 3 · Bridge, the pods and the graveyard | 2:09 |
| Level 4 · Cold Restart | 2:13 |
| Level 5 · Dead Weight | 2:36 |
| Level 6 · The Price | 2:19 |
| Level 7 · Run: the workbench and the goodbye | 1:12 |
| Level 7 · Run: the run, to the lever | 2:17 |
| Epilogue, to the end card | 1:28 |
| **From New game to the end card** | **19:40** |

### What passes
Run on 2026-12-28 with the second version of the opening and the prologue (DECISIONS D-67), on a machine without a graphics card, with no console error in any. What looks only at what the game does ran
without drawing it; what looks at the picture ran with it. Everything that goes through New game was run again since its old way into the black hole is back (D-68): the rules, `test-title`, `test-opening`,
`test-opening-skip`, `test-prologue`, the story from the title to the end card in its eight parts, `stress_tests`, `test-interruptions`, `test-ship`, `test-resilience`, `test-hidden` and `smoke`. The same again on
2026-12-29, since the first opening is back with a black hole in it (D-69).

| Check | Result |
|---|---|
| The rules in Node: `test-story`, `test-orion-walk`, `test-orion`, `test-coolant`, `test-crossing`, `test-clearance`, `test-bypass`, `test-relink`, `test-engine`, `test-arcade-rules` | all 692 pass |
| `test-title`: the whole menu fades, whatever starts play; the ship turns to run, is dragged back and is whirled in; a slow machine; any key; reduced motion | all 109 pass |
| `test-opening`, `test-opening-skip`: fifty minutes earlier, the glide as it first was, the look to the right, the black hole and what goes into it, the colours; and skipping it seven ways | all 65 pass |
| `test-prologue`: the coffee, the doors with the lines, two sealed bulkheads, passing out | all 85 pass |
| `test-talk`: everybody who can be spoken to, every key and the mouse | all 80 pass |
| `test-relink-cabinet`: the opened cabinet covers none of the board at seven window sizes; its gauge, lamps and breakers; nothing on it can be clicked | all 39 pass |
| `test-story-flow`: the whole story in one go with real keys | all 72 pass |
| `test-orion-flow`: ORION followed, left, passed, talked to and kept waiting; the blackout; the marker’s wait | all 35 pass |
| `test-run-lost`: the three repairs by hand, one left too long, no hull left, the lever missed | all 20 pass |
| `stress_tests`: Continue from every checkpoint, an older save, a broken one; keys mashed; the story with reduced motion | all 276 pass |
| `test-interruptions`: menus, resets, held keys and Back in the middle of things | all 73 pass |
| `test-ship`: one ship everywhere, the opening's shot, the graveyard, the Anchorage, the relay, the spacewalk | all 48 pass |
| `test-hud-layout`: what the story puts on the screen, at five window sizes | all 28 pass |
| `test-levels`, `test-rooms`, `test-engine-room`, `test-arcade` | all 246 pass |
| `collision-check`: the Wren, the *Meridian* and the Anchorage | all 185 pass |
| `test-resilience`, `test-hidden`, `smoke` | all 69 pass |
| `test-low-merge`: what is left out of a frame cannot be seen; the Commons only, at six headings a place | all 27 pass |

2149 passed, 0 failed.

### What to watch a first-time player for
Who, set-up, what to say and the questions afterwards are as in the procedure further down (question 6 becomes: "Who did you want to get home, and why?").
The moments are these:

| Moment | What to watch for | Notes |
|---|---|---|
| New game | Do they watch the ship as it turns to run? What do they say when it goes? | |
| The opening | Do they read "fifty minutes earlier", and take it that the black hole has still to reach the ship? Do they see the people behind the lit window? What do they say when the view has turned? Do they watch it to the cut or look for the skip? | |
| Coffee | Seconds until they walk to the machine. Does Carrow have to tell them? Do they talk to anybody first, and which of the three things do they say? Do they move with the mouse or the keys? | |
| The lockdown | Do they stay and listen, or run for a door? Does a door ever seem to shut in their face? Can they say afterwards who said what? | |
| Two sealed bulkheads | Do they follow ORION without being told twice? At the second one, do they think they did something wrong? | |
| Passing out, "02:31." and waking | Do they see the hand on the lever, and the clock? Do they remember it at the log on the helm? (They are meant to know they went somewhere, and not what they did) | |
| ORION's walking frame | Seconds until they follow it. Do they ever lose it? Do they press E on it, and what do they ask? Does the walk look right? Is it ever in their way? | |
| The amber diamond | Does it ever come up? Where had they got stuck? | |
| Relink | Seconds to solve. Do they read the line at the top? Do they look at the gauge? Do they try to click anything on the cabinet, or take one of its torn cables for a wire of the board's? | |
| Clearance | Do they find T? Do they stop when the last one is not a rock? What do they say? | |
| The log on the helm | Do they stand and listen? Do they know whose voice it is? | |
| The graveyard | Do they notice that every ship faces the same way? The three blinks? | |
| The coolant loop, the thaw | Seconds for each. Do they let go too late in the thaw? | |
| The first choice (Quill) | Which do they pick, and how long do they think about it? | |
| The spacewalk | Knocks. Do they look about, or only ahead? | |
| Brask | Do they read the needs on the choices? Do they know what it cost them? | |
| Teo | Do they know who it is before "Scout"? | |
| The workbench | Do they know why some parts are strong? | |
| The run | Each repair: seconds to get there, seconds to mend. Do they use the map? Does the hull ever run out? Are they frightened, or only busy? | |
| The lever | Do they get there with time to spare? | |
| The table again | Do they sit down without being told where? Do they read any of the names? | |
| "Teo is still out there." | What do they say? | |
| SWEEP-3, BREW, HAUL-9 | Do they talk to a robot by themselves? Which? | |
| Notes | How many of the eighteen? Do they know they can read them again? | |

**Results:** none yet. To be filled in by whoever runs it.

## The whole ship, combined build (2026-12-11, branch `integration/whole-ship-final`, DECISIONS D-53)

Run against the production build on the team's dev PC (Windows 11, RTX 4060), in installed Chrome
driven by Playwright. **No person has played this build**, and nothing was run on an Intel UHD
laptop, a Chromebook, a Mac or Safari. The procedure for a first-time player is below; its results
table is empty until someone runs it.

### Time per beat
`node tools/test-wake-flow.mjs <url> --timing`, run alone on the machine: the scripted median
first-time player of D-52 (3.5 s to read a line, 38 s for Relink, 25 and 30 s for the two locks,
40 s for Clearance; no cinematic skipped) [sourced: the run of 2026-12-11, 100 checks passed].

| Beat | Seconds |
|---|---|
| The opening (the ship in unknown space) | 24.0 |
| Level 1: waking on the floor | 10.3 |
| Level 1: the walk to Electrical (tutorial, reading, 12.6 s on foot) | 18.6 |
| Level 1: Relink | 40.3 |
| Level 1: the lights return | 3.3 |
| Level 2: the Turret Bay is locked | 9.5 |
| Level 2: Bypass, the Turret Bay | 32.8 |
| Level 2: the doors open | 1.0 |
| Level 2: the gunner's seat | 7.1 |
| Level 2: Clearance | 42.6 |
| Level 3: the Bridge is locked | 10.3 |
| Level 3: Bypass, the Bridge | 36.1 |
| Level 3: the Bridge door opens | 1.1 |
| Level 3: the pilot's seat | 7.1 |
| Level 3: the pull-out | 11.6 |
| The end card | 3.2 |
| **Total after the title** | **261.2 (4:21)**, target 3:30 to 4:30 |
| With every coach mark read on top | 279.7 (4:40) |

Walks between objectives, on foot: 12.6 s (the Watch Room to the power board), 5.2 s, 5.5 s and
3.2 s; the limit is 15 s each. The puzzle times are what the script was told to spend, not a
measurement of people.

**Since 2026-12-24** the flight to Kethra stands where Clearance did, and the Turret Bay is the Flight
Bay (DECISIONS D-59). The build before it and the build with it were timed one after the other on a
machine with no graphics card, where everything loads more slowly: 280.2 s and 283.4 s after the title,
so it adds 3.2 s (Clearance 42.8, the flight 46.3). On the machine of the table above that comes to about
264 s (4:24). It has not been timed there.

### What passes
DECISIONS D-53 has the table: the whole-game flow test (109 checks), the timed run (100), the
opening's skip (15), the aft check (39), the level select and cards (38), collision (74), the
title (55), resilience (8), smoke (6), the three stress scenarios, and the rule tests for the
endings and the three puzzles. No failures.

### Playtest procedure: one person who has never seen the game

**Who:** someone who has not seen the game, its documents or anyone else playing it. Not a team
member. One player at a time; three players is enough to see a pattern.

**Set-up (the observer does this before the player sits down):**
1. Use the laptop the judges are most likely to use, or the closest one to hand. Write down its
   model, screen size and browser.
2. Open the game in a new private window, so nothing is saved from an earlier run. Leave it on the
   title screen with the sound on and headphones or speakers working.
3. Have a timer and the sheet below. Start the timer when the player presses **New game**.

**What to say, and nothing more:** "This is a short game. Play it the way you would at home. I
can't answer questions while you play, but say out loud whatever you are thinking." Do not point,
explain a control, name a room or react. If the player asks for help, say "What would you try?"
once. If they are stuck in one place for **90 seconds**, write down where and what they tried,
give the smallest hint that moves them on, and mark that beat **helped**.

**What to write down as they play** (a tick, a time, or the player's own words):

| Moment | What to watch for | Notes |
|---|---|---|
| Title | Do they find **New game** without help? | |
| The opening | Do they watch it or skip it? Do they find the skip? Do they know the ship for the one on the title? | |
| The two prompts (look, move) | Seconds from the first prompt to walking freely | |
| Leaving the Watch Room | Do they see the arrows on the floor, and follow them without being told? Or do they wander? Seconds to reach Electrical | |
| The arrows on the floor | Anywhere they lose the trail, or walk against something following it. Do they know what the ring means? Do they say the arrows are too much? | |
| Relink (the power board) | Seconds to solve. Do they read the plate? Do they open the hint (?)? Mistakes | |
| The lights return | Do they understand the power is back and what to do next? | |
| The locked Flight Bay door | Do they find the box beside the door? | |
| Bypass, first lock | Seconds. Do they notice the diagram on the cover? Do they understand the spark? | |
| The flight to Kethra | Seconds, and times turned back. What do they steer with? Do they notice ORION's guidance (T)? Do they know what a hit did? | |
| Bypass, second lock | Seconds. Do they work out the burned labels? | |
| The helm and the ending | Do they understand which ending they got and why? | |
| The aft check (optional) | Do they notice the line under the objective? Do they go aft? How many of 4? | |
| ORION | Any line they repeat, laugh at, or say they did not understand | |
| ORION's walking frame | Do they notice it? Do they press E on it, and which choice? Does the walk look right (a foot sliding, a jerk, a slab through furniture)? Is it ever in their way? Can they hear it, and is it too loud? | |
| Anywhere | Each place they stop for more than 20 s; each key they press that does nothing | |

**Afterwards, ask these and write the answers down as said:**
1. What were you trying to do, in one sentence?
2. Was there a moment you did not know what to do next? Where?
3. Which puzzle felt fair, and which did not? Why?
4. Did the controls ever get in your way?
5. Did it feel finished? What would you change first?
6. Was the ending satisfying? Would you play again for a different one?

**Record for each player:** total time from New game to the end card; the ending reached and the
mistakes shown on it; each beat marked **helped**; the answers above. A beat where two of three
players were helped, or stopped for more than 20 s, is a usability problem to fix before
submission; then run the procedure again with a new player.

**Results:** none yet. This section is to be filled in by whoever runs it.

## The ship redesign (2026-12-05, branch `redesign/wake-the-ship`, DECISIONS D-44)

Everything in this section was run against the production build (`npm run build`, served by
`npx vite preview --port 4180 --strictPort`) on the team's dev PC (Windows 11, RTX 4060), in
installed Chrome driven by Playwright. **No person has played this build**, and nothing was run on
an Intel UHD laptop, a Chromebook, a Mac or Safari. The sections below this one describe the
archived three-level game.

### Time per beat
`node tools/test-wake-flow.mjs --timing`: a scripted median first-time player. It skips no
cinematic, walks with real key presses at walking speed, waits 3.5 s to read at each new objective,
and holds each puzzle open for the time the brief expects of a first-time player (Relink 42 s,
Bypass 25 s and 30 s, Clearance 40 s) before finishing it through its debug solver.

| Beat | Brief's target | Measured |
|---|---|---|
| S1 the ship in unknown space (includes about 4 s of loading) | 12–20 s | 28.3 s |
| S2 waking on the floor | 6 s | 5.5 s |
| S3 the walk to the console | 8 s | 4.5 s |
| S4 Relink | 35–50 s | 43.4 s |
| S5 the lights return | 7 s | 4.1 s |
| S6 door A is sealed | 6 s | 7.3 s |
| S7 Bypass, door A | 20–30 s | 31.3 s |
| S8 door A opens (and a try of door B) | 4 s | 6.3 s |
| S9 the gunner's seat | 5 s | 12.2 s |
| S10 Clearance | 35–45 s | 43.5 s |
| S11 door B is sealed | 8 s | 9.2 s |
| S12 Bypass, door B | 25–35 s | 36.4 s |
| S13 door B opens | 4 s | 1.2 s |
| S14 the pilot's seat | 5 s | 6.8 s |
| S15 the pull-out | 8–10 s | 11.2 s |
| S16 the end card | 10–15 s | 3.0 s |
| **Total after the title** | **3:00–4:30** | **4:14 (254.1 s)** |

- Inside the window, 16 s under its top. The beats that take a puzzle's time are what the script
  was told to spend, not a measurement of people.
- S1 is over its target: the cinematic is the old one, untrimmed, 24 s. It can be skipped by
  holding Space. Trimming it is the first place to look if real players run long.
- The same script without `--timing` (cinematics skipped, puzzles solved at once) takes 1:17, which
  is the floor for a player who knows the game.
- **For the team:** TSA's minimum play length and level count should be checked against a game of
  this length before this build is submitted.

### What passes
| Check | Result |
|---|---|
| `npm run build` (type-check and build) | clean |
| `npm run smoke` | 6 of 6: title, intro, ship dark, ship lit, both rooms open, storage blocked |
| `tools/test-hidden.mjs` | all pass: no archived module reachable, 22 archived markers and 7 deleted ones absent from `dist/`, none of 218 archived assets in `dist/` |
| `tools/test-relink.mjs` | 70 pass: the brief's board has exactly one solution; a crossing is refused; an unfilled board is not solved; hints at 25, 45 and 70 s on a fake clock |
| `tools/test-bypass.mjs` | 89 pass, both doors, on the shipped numbers |
| `tools/test-clearance.mjs` | 58 pass: waves, bumps, no game over, a wave restarts and then slows; a scripted player finishes in 37.2 to 38.6 s over 60 seeds |
| `tools/test-wake-flow.mjs` | all pass: every beat in order with real keys, the objective strip matches §6.4, the arrow is on each objective, no console error or warning and no missing file from the title to the title |
| `tools/collision-check.mjs` | all pass: nothing reachable past a shut door or through a wall, both rooms and both seats reachable, a door shut on a player cannot trap them |
| `stress_tests/run.mjs` | 3 of 3: Continue at each of five checkpoints, an old save ignored, an unreadable save, restart from checkpoint; keys mashed through the wake, Esc in each puzzle, H and M, no HUD overlap at 1280×720, 1920×1080 and 2560×1440; the whole game with reduced motion |
| `tools/test-title.mjs` | all pass: the title, its four buttons, New game through the black hole, Continue |

### Found by these runs and fixed
- The door's leaf left a collider where it stood shut, so an open doorway could not be walked
  through.
- The end card's buttons could not be clicked: the mouse was still captured from the game.
- In the turret the barrels turned with the aim and the view did not.

### Not checked
- A person playing it, at any skill.
- Any machine but the dev PC; any browser but Chrome.
- The look of every wall of the two rooms by eye: `tools/capture-wake.mjs` takes the pictures, and
  only a handful were looked at.
- Sound: every sound is wired and none was listened to.

---

# The archived three-level game (2026-09-25 and after)

The evidence for the definition of done. Every result below comes from a script in `tools/` run
against the production build (`npm run build`, served by `npx vite preview`) on the team's dev PC
(Windows 11, RTX 4060), on 2026-09-25. Nothing here was tested on a Mac, a Chromebook or a phone;
those are listed as open.

## Build and run
- **One command from a fresh clone:** `npm install`, then `npm run play` (builds and opens the
  game). `npm run build` alone type-checks and writes `dist/`.
- **Offline:** `tools/test-offline.mjs` blocks every request that isn't to the local server and
  plays title → new game → the Wren → Kethra → Vessek → the ending: **0 external requests, 0 console
  errors.** Fonts, models, textures and sound are all local.
- **From a local folder:** the game has to be served (browsers refuse to load its modules and
  model files straight from `file://`). With no internet, `npm run play` or any static file server
  pointed at `dist/` works; this is what the semifinal laptop should use.

## Load time
| | Title | Playable (intro) | Source |
|---|---|---|---|
| Desktop, fresh browser | 0.8 s | 32.8 s | docs/perf/final/desktop |
| Desktop, second visit | 0.19 s | **3.9 s** | tools/warm-load.mjs |
| Simulated Chromebook (6× CPU, 10 Mbps), fresh browser, Auto | 1.8 s | 60.1 s | docs/perf/final/chromebook-sim |
| Same, pinned to Performance | 1.3 s | 26.6 s | docs/perf/final/low-tier |

The first visit is dominated by the graphics card compiling shaders, which browsers then keep; the
loading screen shows real progress throughout. **Not met:** "under five seconds on a mid-range
laptop" holds only on a second visit. Open the game once on the presentation laptop beforehand.

## Three levels, timed
Scripted player-path tests, through the real controls (E to interact, number keys and clicks in
panels, the map's Set Course button), with teleports between sites:

| Test | Covers | Checks | Wall time |
|---|---|---|---|
| `test-tutorial-flow.mjs` | title-less new game → intro → the five tutorial steps → galaxy reveal → course plot → returning-player cases | 36/36 | 182 s |
| `test-kethra-flow.mjs` | Set Course → both Aiveth → three inscriptions → valve, shrine → the Wickmoth → the Rite → the carving → home → repairs → the scanner resolves Vessek | 18/18 | 43 s |
| `test-vessek-flow.mjs` | Set Course → Dace → Varro and the stat gates → the pulse → an overload trip → a frost-out retry → the solution → the ledger → the alloy → home → comms → transmit → the ending → credits → keep exploring | 29/29 | 74 s |

Together that is about 5 minutes of machine play with every walk skipped, so a full run is longer
than three minutes even at the fastest possible pace. A first-time human playthrough will be much
longer [unsourced — estimate: 12–20 minutes]; nobody has timed one yet (BACKLOG B-30).

## Non-negotiables
| Rule | Status | Evidence |
|---|---|---|
| Rated E | ✓ | No weapons or combat anywhere; the dangers are darkness, cold and distance. The only fail states are a fall on Kethra (you scramble back) and the frost clock (the backup warmers buy another try). |
| Original or permissively licensed, logged | ✓ | docs/ASSET_LICENSE_LOG.md; both CC BY assets credited in the ending's credits. |
| Plain URL, four browsers, Windows and macOS | ~ | Chromium 151, Edge 153, Firefox 153: every level, 0 errors. WebKit 26.5 (the Windows test build of Safari's engine): every level, 0 errors, but the 3D view stays black while sound plays (also true of the build from before this session). **macOS Safari untested.** docs/perf/browser-matrix.json |
| Offline from a local folder | ✓ | test-offline above. |
| Level 3 reachable and completable | ✓ | test-vessek-flow. |
| Run longer than 3 minutes | ✓ (scripted floor) | above. |
| Nothing identifies the team | ~ | In the game and its files: only "team #____" in the ending's credits. The repository account and commit author names are D-12, a team action. |
| Keeps working through Nationals | ✓ | Static files, no services, no expiring keys; Render/Cloudflare/GitHub Pages all work (DEPLOY.md). |

## Resilience (`tools/test-resilience.mjs`, 8/8)
- WebGL disabled: a clear explanation screen, no errors (docs/screens/after/90-no-webgl.png).
- GPU context lost mid-play: the game keeps running and draws again at full brightness
  (65.0 before, 67.9 after, mean screen brightness).
- Browser storage blocked: settings still apply for the session, no errors.
- Hidden tab: sound suspends; the loop stops with the browser's own frame pausing.

## Browser and OS matrix
| Browser | OS | Every level | Console errors | 3D view |
|---|---|---|---|---|
| Chromium 151 | Windows 11 | ✓ | 0 | ✓ |
| Edge 153 | Windows 11 | ✓ | 0 | ✓ |
| Firefox 153 | Windows 11 | ✓ | 0 | ✓ |
| WebKit 26.5 (Playwright's Windows build) | Windows 11 | ✓ | 0 | ✗ black while sound plays |
| Safari | macOS | not tested | | |
| Chrome | ChromeOS | not tested | | |

## Rubric lines
Justifications, criterion by criterion, are in docs/AUDIT.md with the specific screens and files
each one points at. Summary [opinion]: Creativity & Artisanship and Overall Appeal moved the most
(designed characters, one visual idea across every screen, pause/settings/keyboard play, game
feel); Technical Skill is supported by the tools and the measured performance work; Storyline and
Flow now has a reversal and an ending.

## Controls agree word for word
The Controls screen (title and pause menu) and docs/CONTROLS_AND_HOW_TO_PLAY.md both print
`src/content/controls.ts`, the same table `PlayerController` reads its keys from; the doc is
regenerated by `node tools/gen-controls-doc.mjs`.

## Open before submission
- Time a first-time human playthrough (B-30).
- Run docs/TESTING_ON_A_REAL_CHROMEBOOK.md on a school Chromebook and on a Mac with Safari (B-29).
- The Wren below 30 fps on a slow CPU (B-28); total download above 20 MB (B-32).
- D-12 (names in the repository), D-17 (the title), D-7 (the course plot's typed answers).
