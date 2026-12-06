# Playtest Report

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
