# Performance Log

One row per change: measure, change one thing, measure again, keep it only if it pays for itself.
Unless noted, measurements are on the dev PC (RTX 4060) with `tools/perf-run.mjs` or a one-off
Playwright script; "6×" means Chrome's CPU throttling at 6× slower. Full run data: `docs/perf/`.

## 2026-12-29 · The first opening, and a black hole in it (DECISIONS D-69)

Counted and not timed, as below. The most in any frame, looked at every half second from the first of the shot to five seconds past the cut, as if the ship were not ready:

| The opening | Performance: calls, triangles (80, 150,000) | Quality (160, 300,000) | Before (D-67) |
|---|---|---|---|
| Along her side | 24, 66k | 33, 66k | 19, 44k and 28, 44k |
| The hole coming | 35, 99k | 44, 140k | |

The room behind the window and the three people in it are back, which is the 22,000 triangles of the first line. In the second, the rocks are 72 on the wheel (40 on Performance) and up to 122 by the eye (60), in six calls; the
asteroids are one call each; the dust is one, and so is the gas.

- **What is new to pay for** is the picture of the sky that the lens bends (`bentSky.ts`): one more full-screen buffer, 13 MB at 1366 x 768 and 25 at 1920 x 1080, from the first frame to the cut. Nothing is drawn twice for it, and
  the lens itself is not worked out where the ship or a rock is in front, as it is in the title's.
- **Four samples a pixel for that picture**, as the rest of the frame has on Quality, were tried and taken out: 100 MB at 1920 x 1080, and the pictures with and without could not be told apart at twice their size.
- **Nothing is compiled while it plays:** all 55 of its things have their program before the first frame, and draw with that one to the last.
- On a machine without a graphics card a frame of it takes about half as long as one of New game's black hole: at 1366 x 768 on Performance 0.32 s in the middle and 0.45 at the slowest, against 0.83 and 0.87 (`tools/perf-cutscenes.mjs`).
- There, making it ready takes 1.8 s on Performance, from 1.2, and 2.1 on Quality, from 1.4: behind the line on black, which is up for 2.8 s at the least.
- The download is 9 KB bigger, compressed.

## 2026-12-28, the evening · The old way into the black hole (DECISIONS D-68)

Counted and not timed, as below. New game's black hole takes 28 draw calls and 106k triangles on Performance and 37 and 156k on Quality, the most in any frame of thirteen (`tools/perf-cutscenes.mjs`): one call less, for the
thrusters' puffs that are out again. Nothing is compiled once the hole has opened (`test-title`: 29 programs before it and after, from 30).

On a machine that draws under twenty frames a second the menu's fade takes longer than the hole's clock, which used to run ahead of it and then wait. It keeps pace with it now: at eight frames a second the fade takes 3 s,
and no frame of the hole goes on by less than 0.05 s while it does (`test-title`, `slow`).

## 2026-12-28, later · The brief's second version (DECISIONS D-67)

Counted and not timed, and for the same reason as in the entry below. What is drawn differently is outside the ship; aboard nothing was added, and the counts below stand.

`tools/perf-cutscenes.mjs`, the most in any frame of thirteen:

| Scene | Performance: calls, triangles (80, 150,000) | Quality (160, 300,000) | Before |
|---|---|---|---|
| New game's black hole | 29, 106k | 38, 156k | the same |
| The opening | 19, 44k | 28, 44k | 22, 92k and 31, 92k: there is no room behind a window in it now, and nobody in that |

The opening has 9,000 more stars than any other sky (5,000 on Performance): they are points in the same draw call. The band and the second colour of cloud are a few lines more in the sky's own shader,
which skips them where there is no band. Nothing is compiled once the hole has opened (`test-title`: 30 programs before it and after).

**Relink's cabinet** is not in the 3D scene, and while the board is up that is not drawn at all. Its pictures are painted once, behind the ship's loading cover, and kept until the board is solved. On this
machine with its processor held to a quarter, at 1366 x 768, opening the board takes about 100 ms of script, from 85; then both have 17 ms a frame. What moves beside the board takes half a millisecond
to paint, thirty times a second.

It turned up a mistake that would have stopped the page: with no room at all beside the board, a loop that paints rivets every so many cells of nothing never ended. `test-relink-cabinet`'s `tight` holds that.

The download is 12 KB bigger, compressed.

## 2026-12-28 · The opening and the prologue, polished (DECISIONS D-66)

Counted and not timed: this was made on a machine with no graphics card. **Frame rates on a real one are still to be measured** (`tools/perf-scenes.mjs`, `perf-wake.mjs`).

**Aboard**, `tools/budget-scan.mjs`: 950 places, 24 headings, the most from any of them. Nobody had scanned the last quiet night before (`--beat=coffee`), nor the last scene (`--beat=home`).

| | Performance: calls, triangles (150, 150,000) | Quality (350, 300,000) |
|---|---|---|
| That night, the build before | 147, 177,153: over from 9 places of the Commons | |
| That night, with all that the prologue has now | 154, 179,679: over from 22 | |
| **That night, now** | **147, 148,785** | **249, 265,734** |
| Nobody about, the build before | 147, 146,310 | 365, 273,490: over from 6 (as in the entry of 2026-12-24) |
| **Nobody about, now** | **148, 146,376** | **254, 251,272** |
| **The last scene, now** | **147, 149,711** | **256, 268,238** |

What went, and none of it can be seen:

| Change | What it is worth |
|---|---|
| Somebody across the room has a lighter body, 14,200 triangles down to 5,500 (`crew/body.ts`, `coarsely`): from 2.4 m on Performance, 6 on Quality | 26,000 triangles with three of them in view |
| Every tier leaves out a single thing no part of which can be seen (`lowMerge.ts`, `apart`), and not only Performance | on Quality about 110 calls of 365 from the fullest places; 0.07 ms a frame to work out |
| A flat sign or screen is left out from behind, and so is anything under two pixels | 4 calls on Performance from behind the counter |
| The shadows under people are one mesh | 1 to 3 calls |
| The Watch Room's status lights are drawn from within 24 m of the middle of it | 4,552 triangles and a call from the whole aft half of the ship |

`tools/test-low-merge.mjs quality` holds the second and third to the same picture, with and without: the same, but for hairlines of up to 8 pixels in a view of 590,000. It caught a mistake on
the way: a room's small parts are one mesh on Quality and were judged piece by piece for distance, which put a corner of the engine rooms out as seen from the Drive Core.

**The scenes**, `tools/perf-cutscenes.mjs`, the most in any frame of thirteen. Those outside the ship have 80 calls and 150,000 triangles on Performance, 160 and 300,000 on Quality:

| Scene | Performance: calls, triangles | Quality: calls, triangles |
|---|---|---|
| New game's black hole | 29, 106k | 38, 156k |
| The opening | 22, 92k | 31, 92k |
| The strike and the doors | 137, 142k | 226, 250k |
| Passing out, the lever, the white | 42, 22k | 80, 69k |
| Adrift | 49, 54k | 64, 97k |

Nothing is compiled once the hole has opened, nor between the mug and the look at the lever (`test-title`, `test-prologue`). Painting Relink's board takes 0.81 ms, and took 0.67.

**Still over.** In levels 4 to 6 the lost ships hang outside the windows, 30,000 triangles of them: `--beat=dock` is over from 16 places on Performance, in the Watch Room and the Commons, by up to
26,500 triangles and 3 calls. In those two rooms alone it was 17 places before this. Not part of the prologue, and left as it is.

## 2026-12-27 · ORION's walking frame in the place of the drone (DECISIONS D-65)

Counted aboard with the frame in view and then hidden: one draw call and 800 triangles, on Performance and on Quality (the drone took two calls). It casts no shadow. On top of the
fullest places of the table below that is 148 calls and 147,100 triangles on Performance (budget 150 and 150,000), and 345 and 299,000 on Quality (350 and 300,000).

The run, every frame recorded, `node tools/test-story-flow.mjs <address> --part=run --timing --perf=run.json --size=1366x768`, Intel UHD, alone on the machine:

| Build | Seconds | Median | 95th | Longest | Over 50 ms | Over 100 ms |
|---|---|---|---|---|---|---|
| With the drone (2026-12-26) | 168.8 | 17.8 ms | 18.8 ms | 466 ms | 19 | 2 |
| With the frame, running ahead of the player | 168.8 | 16.6 ms | 17.0 ms | 83 ms | 3 | 0 |

Finding a way through the ship takes it 0.5 ms as a rule and 1.7 ms at the most, four times a second.

## 2026-12-26 · The story bible (DECISIONS D-64), against the budgets of DESIGN §7

**Draw calls and triangles on Performance.** Counted, not timed: the same on any machine.

`node tools/budget-scan.mjs low` stands on a 2 m grid over the Wren, the *Meridian* and the Anchorage and looks round in 24 steps: 950 places.
None is over 150 calls or 150,000 triangles. The worst are 147 calls (the Watch Room's fore starboard corner, looking aft) and 146,310 triangles
(its port corner). The first scan of the story found five places over, by one to four calls. What went:
- the fire, the leak and the escaping air were each a call with nothing in them until something breaks;
- the clocks of the prologue, a fuse box's lid, the vents' lever and the gun, drawn from rooms they cannot be made out from;
- four chairs, a lamp and a coffee stain, now one mesh with what is on the crew's table;
- the notes and the marks over them, now one mesh;
- the Watch Room's throttle, five meshes that nothing has moved since D-44, now one; and the arcade's stick, buttons and glass beyond 8 m.

Looking all the way round in 24 steps, the most of any (budget 150 and 150k; 350 and 300k):

| Where | Performance: calls, triangles | Quality: calls, triangles |
|---|---|---|
| The Commons, the crew’s table | 146, 119k | 327, 246k |
| The Commons on the last quiet night, all four there | 140, 146k | 306, 246k |
| The Commons in the run | 141, 142k | 344, 298k |
| The Commons, home | 65, 118k | 181, 175k |
| The Commons from the Watch Room passage | 138, 106k | 214, 199k |
| The Watch Room from its passage | 139, 122k | 202, 194k |
| The Watch Room | 124, 100k | 167, 192k |
| The Med Bay, somebody sitting up | 49, 82k | 72, 108k |
| The Cargo Hold | 69, 90k | 182, 196k |
| The port engine room | 60, 100k | 138, 177k |
| The Drive Core | 76, 118k | 200, 278k |
| The *Meridian* | 42, 42k | 64, 66k |
| The Anchorage | 37, 100k | 61, 133k |
| The Anchorage from its lock | 46, 117k | 69, 158k |

**Everything outside the ship** is one scene with eight shots (budget 80 calls and 150,000 triangles on Performance, 160 and 300,000 on Quality):

| Shot | Performance: calls, triangles | Quality: calls, triangles |
|---|---|---|
| Adrift, after the white | 15, 44k | 24, 44k |
| The graveyard | 21, 131k | 30, 184k |
| The tether, going | 31, 143k | 40, 216k |
| The tether, coming back | 29, 142k | 38, 215k |
| Into the Anchorage | 22, 139k | 31, 192k |
| The jump | 14, 43k | 23, 43k |
| The relay | 17, 53k | 26, 53k |

**The same views, the build before and this one**, `tools/perf-wake.mjs --tiers=low --cpu-low=4`, turning all the way round for 6 s, twice each and turn about; milliseconds, on a processor held to a
quarter of its speed:

| View | Before: median, 95th | Now: median, 95th |
|---|---|---|
| commons-middle | 55.5, 96.8 ms | 59.8, 97.9 ms |
| watch | 72.1, 133.9 ms | 75.3, 114.6 ms |
| bridge | 50.2, 86.5 ms | 40.8, 76.3 ms |
| med-bay | 53.3, 108.9 ms | 53.8, 112.4 ms |
| cargo | 54.6, 105.0 ms | 56.4, 98.8 ms |
| commons-mess | 53.2, 112.0 ms | 55.2, 117.4 ms |

The Bridge is a fifth quicker (its throttle is one mesh now); the rest are within 8 % of what they were, which is what one round differs from the next by.

**The whole story**, played at a person's pace at this laptop's own speed (Intel UHD, 1366 × 768, installed Chrome with an empty profile, the setting the game picks for itself, which is Performance):
`npm run perf -- --profiles=as-is --label=story --no-log`. Milliseconds; the screen's own rate is 16.7 to 17.8 here.

| Part | Seconds | Median | 95th | Longest | Over 50 ms | Over 100 ms |
|---|---|---|---|---|---|---|
| The title | 13 | 17.8 | 18.6 | 340 | 8 | 5 |
| The opening, with the ship being built behind it | 33 | 17.9 | 18.9 | 661 | 12 | 3 |
| Waking (its longest is the hand-over from the opening, under the black) | 9 | 18.1 | 36.4 | 662 | 2 | 1 |
| Coffee (its longest is under the black, before it is seen) | 39 | 17.9 | 18.8 | 798 | 13 | 1 |
| The strike, and lost in the dark | 43 | 17.9 | 18.7 | 54 | 2 | 0 |
| Adrift | 10 | 17.8 | 18.6 | 20 | 0 | 0 |
| Level 1: the walk in the dark, Relink | 60 | 17.8 | 18.5 | 89 | 6 | 0 |
| Level 2: to the Turret Bay | 10 | 17.8 | 18.6 | 20 | 0 | 0 |
| Level 2: its lock | 28 | 17.8 | 18.6 | 126 | 4 | 1 |
| Level 2: to the gunner’s seat | 8 | 17.9 | 18.9 | 394 | 3 | 1 |
| Level 2: the laser | 64 | 17.8 | 18.6 | 393 | 1 | 1 |
| Level 3: to the Bridge | 6 | 17.8 | 18.5 | 466 | 1 | 1 |
| Level 3: its lock | 28 | 17.8 | 18.6 | 35 | 0 | 0 |
| Level 3: the 02:14 log | 39 | 17.8 | 18.6 | 460 | 1 | 1 |
| The pods | 32 | 17.8 | 18.6 | 30 | 0 | 0 |
| The graveyard, from outside | 24 | 17.8 | 18.6 | 25 | 0 | 0 |
| Level 4: the coolant loop | 60 | 17.7 | 18.5 | 31 | 0 | 0 |
| Level 4: the thaw, Quill | 76 | 17.8 | 18.5 | 54 | 2 | 0 |
| Level 5: the suit | 20 | 17.8 | 18.5 | 26 | 0 | 0 |
| Level 5: the tether | 51 | 17.8 | 18.6 | 31 | 0 | 0 |
| Level 5: the *Meridian* | 25 | 17.8 | 18.6 | 29 | 0 | 0 |
| Level 5: back along it | 22 | 17.8 | 18.5 | 30 | 0 | 0 |
| Level 5: Carrow | 35 | 17.8 | 18.6 | 25 | 0 | 0 |
| Level 6: to the helm, and in | 33 | 17.8 | 18.6 | 29 | 0 | 0 |
| Level 6: the Anchorage | 84 | 17.8 | 18.6 | 413 | 1 | 1 |
| Level 6: Mbeki | 27 | 17.8 | 18.6 | 30 | 0 | 0 |
| Level 7: the workbench, the goodbye | 60 | 17.8 | 18.6 | 37 | 0 | 0 |
| Level 7: the run | 168 | 16.8 | 18.3 | 219 | 2 | 1 |
| The jump | 10 | 16.6 | 17.0 | 17 | 0 | 0 |
| Home | 51 | 16.6 | 16.9 | 18 | 0 | 0 |
| The relay | 8 | 16.6 | 17.0 | 18 | 0 | 0 |

16 frames over 100 ms in nineteen and a half minutes. Nine are the title, the opening and the ship loading, the two longest of them under the black between the opening and the table. Seven are in play, 0.1 to
0.5 s each: Level 2's lock closing, taking the gunner's seat, the laser's first round, the Bridge (twice), the Anchorage, the run's first alarm. Three of those fall while the engine refits the ship for the setting it has settled on
(`Engine.refit`, not changed here); what is in the others the recorder cannot say. Level 2 played by itself from its checkpoint has none of them (67 ms at the seat, 33 at the laser).

**A trap in the recorder, put right.** The first recordings showed freezes of 0.4 to 1 s wherever a walk began. They were the test player's: it worked its way out inside the page, and with a door still sliding open it searched the
whole ship three times over. `PerformanceObserver` does not report work done through `page.evaluate`, so the recorder put it down to "GPU or compositor". `tools/lib/player.mjs` works it out in Node now.

**Download:** the script is 730 KB compressed, 693 before; the whole site 18.1 MB, 18.0 before. No model, picture or font was added.

## 2026-12-25 · Every animated scene, before and after (DECISIONS D-63)

`tools/perf-scenes.mjs --no-draw`, production builds, one scene at a time on a machine doing nothing else: `c52f652` before, `master` after.
**These are not frame rates.** There is no graphics card in this sandbox, so every draw call is left out, and what is timed is the
processor's share: the game's own work, three.js, shader programs asked for, pictures sent. 16.7 ms is a frame that was on time. What a real card adds is
not measured. Each scene was played once; a single late frame with no work of the game's in it comes and goes from run to run on both builds.

Quality, the processor at a quarter of its speed:

| Scene | Average, before | after | Worst, before | after | Frames over 50 ms | Programs compiled in it |
|---|---|---|---|---|---|---|
| Title | 16.8 ms | 16.7 ms | 50 ms | 33 ms | 0 → 0 | 7 → 4 |
| New game's black hole | 16.9 ms | 16.7 ms | 83 ms | 33 ms | 1 → 0 | 1 → 3 |
| Cold Start, the opening | 28.2 ms | 20.5 ms | 650 ms | 217 ms | 40 → 21 | 74 → 77 |
| Waking on the deck | 24.7 ms | 25.0 ms | 83 ms | 50 ms | 5 → 0 | 44 → 3 |
| Every light returning | 22.0 ms | 17.3 ms | 100 ms | 83 ms | 3 → 2 | 44 → 3 |
| Taking a seat | 19.8 ms | 16.7 ms | 67 ms | 17 ms | 1 → 0 | 4 → 3 |
| Setting off | 16.7 ms | 16.7 ms | 17 ms | 17 ms | 0 → 0 | 0 → 0 |
| The flight, its first 24 s | 16.7 ms | 16.7 ms | 50 ms | 67 ms | 0 → 1 | 0 → 0 |
| Reaching Kethra | 16.7 ms | 16.7 ms | 17 ms | 17 ms | 0 → 0 | 0 → 0 |
| Back aboard | 19.5 ms | 16.7 ms | 50 ms | 17 ms | 0 → 0 | 23 → 3 |
| The helm and out through the glass | 16.7 ms | 16.7 ms | 17 ms | 33 ms | 0 → 0 | 0 → 0 |
| Smooth Ride | 17.2 ms | 16.7 ms | 283 ms | 17 ms | 1 → 0 | 0 → 0 |
| Rough Trip | 16.7 ms | 16.8 ms | 33 ms | 50 ms | 0 → 0 | 0 → 0 |
| No Hints Left | 17.9 ms | 16.8 ms | 567 ms | 83 ms | 1 → 1 | 0 → 0 |
| Stranded | 24.7 ms | 17.0 ms | 267 ms | 150 ms | 1 → 1 | 0 → 0 |
| The asteroid strike | 37.4 ms | 16.7 ms | 117 ms | 33 ms | 10 → 0 | 46 → 0 |
| Looking round aboard | 41.2 ms | 24.0 ms | 167 ms | 133 ms | 12 → 1 | 44 → 22 |

Performance, the processor at a quarter of its speed:

| Scene | Average, before | after | Worst, before | after | Frames over 50 ms | Programs compiled in it |
|---|---|---|---|---|---|---|
| Title | 16.8 ms | 16.7 ms | 50 ms | 33 ms | 0 → 0 | 7 → 1 |
| New game's black hole | 16.9 ms | 16.7 ms | 83 ms | 17 ms | 1 → 0 | 1 → 1 |
| Cold Start, the opening | 29.4 ms | 20.4 ms | 1200 ms | 183 ms | 42 → 22 | 74 → 74 |
| Waking on the deck | 19.2 ms | 18.0 ms | 67 ms | 50 ms | 2 → 0 | 44 → 0 |
| Every light returning | 19.0 ms | 16.9 ms | 50 ms | 50 ms | 0 → 0 | 44 → 0 |
| Taking a seat | 16.8 ms | 16.7 ms | 33 ms | 17 ms | 0 → 0 | 3 → 0 |
| Setting off | 16.7 ms | 16.7 ms | 17 ms | 17 ms | 0 → 0 | 0 → 0 |
| The flight, its first 24 s | 16.7 ms | 16.7 ms | 83 ms | 67 ms | 1 → 1 | 0 → 0 |
| Reaching Kethra | 16.7 ms | 16.7 ms | 17 ms | 17 ms | 0 → 0 | 0 → 0 |
| Back aboard | 16.7 ms | 16.7 ms | 17 ms | 17 ms | 0 → 0 | 25 → 0 |
| The helm and out through the glass | 16.9 ms | 16.7 ms | 33 ms | 33 ms | 0 → 0 | 0 → 0 |
| Smooth Ride | 16.9 ms | 16.7 ms | 150 ms | 17 ms | 1 → 0 | 0 → 0 |
| Rough Trip | 17.0 ms | 16.7 ms | 167 ms | 17 ms | 1 → 0 | 0 → 0 |
| No Hints Left | 16.7 ms | 16.7 ms | 17 ms | 17 ms | 0 → 0 | 0 → 0 |
| Stranded | 20.7 ms | 16.7 ms | 167 ms | 33 ms | 1 → 0 | 0 → 0 |
| The asteroid strike | 22.1 ms | 16.8 ms | 67 ms | 33 ms | 1 → 0 | 46 → 0 |
| Looking round aboard | 33.5 ms | 19.6 ms | 183 ms | 133 ms | 8 → 1 | 63 → 19 |

Quality at full speed: every scene averages 16.7 or 16.8 ms on both builds, but for the opening: 7 frames over 50 ms, the worst 150, and now none.

The strike is timed as it comes in play, with the last shot made ready in the minute before it; before, it was made during the strike. The
opening's numbers stop at its end, before the cover comes down over the change of scene.

What did it, dearest first. Counted, not timed, where it says so:

| Change | Before | After |
|---|---|---|
| The ship built in steps behind the opening (Quality, a quarter of the speed): page held for | 6,716 ms in all | 748 ms |
| Large textures sent in strips: all of the ship's pictures | 1.34 s | 0.71 s |
| The full lighting programs wait for a panel: programs compiled while waking | 44 | 0 to 3 |
| The last shot made ready before the strike: programs compiled in it | 46 | 0 |
| The cut out through the canopy: the page's work in that frame | 29 to 139 ms | 17 to 19 ms |
| Only the scene is multisampled on Quality: full-size resolves a frame (counted) | 3 to 6 | 1 |
| The same: graphics memory of the picture's buffers | 120 bytes a pixel | 68 to 76 |
| Rows behind the cutscene bars left out on Performance, 1366x768 (counted) | 768 | 640 |
| Light-shaft steps a pixel in the opening, Quality (counted) | 32 | 16 on average |
| Every room drawn once behind the loading cover: geometry sent on first sight of the rooms, Quality | 59.5 MB | 0 |
| The Relink board with four wires joined | 4.8 ms a frame | 0.4 ms |
| The engines' sounds made by a worker: the page held for | 61 ms | 4 ms |
| Things out of sight not placed again: matrix products a frame aboard | 2,776 | 214 to 476 |
| Loose things and steam in the engine rooms: garbage a frame | 272 KB | 66 KB |
| The scan-line wipe moved by transform: layouts in one wipe | 19 to 24 | 0 |
| The black hole's echo made while the title waits: worst frame at the click, a quarter of the speed | 100 ms | 17 to 33 ms |

Tried and undone, because it did not pay: a disc for the star's glare in place of a square; fewer programs in flight during the opening; compiling the sky
beyond the canopy ahead; the minimap's arrays kept from frame to frame.

**Not measured:** any frame rate. `node tools/perf-scenes.mjs` measures it on a machine with a graphics card; D-63 has the steps.

## 2026-12-24 · What the cutscenes cost to draw, beside the black hole (DECISIONS D-62)

Counted and timed in a cloud container with no graphics card, on Chrome's software renderer (SwiftShader), at
1366x768, by `tools/perf-cutscenes.mjs`. The counts are the same on any machine. **The times are not frame rates**: a
processor is doing a graphics card's work, and they only compare one scene with another. No frame rate has been measured on
a real card, and none is claimed.

Performance. New game's black hole, which is unchanged, takes 923 ms a frame here, with 28 draw calls and 106k triangles.

| Scene | Frame before | Frame now | Of the black hole's | Draw calls before | Draw calls now | Triangles now |
|---|---|---|---|---|---|---|
| Cold Start | 165 ms | 293 ms | 0.32 | 11 | 18 | 44k |
| Waking | 1,882 ms | 1,647 ms | 1.78 | 97 | 127 | 93k |
| Every light returning | 1,079 ms | 1,075 ms | 1.16 | 42 | 44 | 45k |
| Taking the flight seat | 694 ms | 921 ms | 1.00 | 16 | 19 | 10k |
| Setting off | 179 ms | 294 ms | 0.32 | 18 | 21 | 100k |
| Reaching Kethra | 1,073 ms | 1,137 ms | 1.23 | 17 | 19 | 95k |
| Back aboard | 778 ms | 813 ms | 0.88 | 30 | 35 | 21k |
| The helm | 276 ms | 349 ms | 0.38 | 22 | 24 | 7k |
| The asteroid strike | 1,601 ms | 1,389 ms | 1.50 | 44 | 52 | 23k |
| Smooth Ride | 129 ms | 259 ms | 0.28 | 19 | 29 | 84k |
| Rough Trip | | 279 ms | 0.30 | | 30 | 84k |
| No Hints Left | | 252 ms | 0.27 | | 29 | 84k |
| Stranded | | 139 ms | 0.15 | | 29 | 84k |

Medians. Aboard there are only 4 to 13 drawn frames a scene to go by, and the same build's times move by a tenth or two
from run to run; what costs there is the room. The budgets are 80 calls outside and 150 aboard.

Quality, the dearest settings:

| Scene | Frame before | Frame now | Of the black hole's (1,141 ms) | Draw calls before | Draw calls now |
|---|---|---|---|---|---|
| Cold Start | 582 ms | 637 ms | 0.56 | 21 | 28 |
| Waking | 2,354 ms | 2,567 ms | 2.25 | 141 | 143 |
| Every light returning | 1,359 ms | 1,275 ms | 1.12 | 60 | 73 |
| Smooth Ride | 234 ms | 566 ms | 0.50 | 29 | 39 |
| No Hints Left | | 568 ms | 0.50 | | 39 |

Outside a cutscene nothing of this is drawn: `tools/budget-scan.mjs low` still finds no place aboard over 150 calls or 150k triangles.

## 2026-12-24 · The guide trail: one draw call, and next to nothing a frame (DECISIONS D-61)

Counted and timed in a cloud container with no graphics card (Chrome's software renderer): the counts are the
same on any machine, the times are the processor's alone. No frame rate has been measured with it on a real one.

**Draw calls.** `tools/budget-scan.mjs`, the scan of D-58, with the trail followed at every place and drawn as
in play, and without it in the same run. The trail replaces the floating arrow (two calls) where that was in sight, so a few
views take one call fewer.

| Performance (150 calls) | Places | Over the calls | Most calls |
|---|---|---|---|
| Without the trail | 766 | 0 | 150 |
| With it | 766 | 1 | 151 |

The one is the starboard fore corner of the Watch Room, looking aft: (3.2, -4.2) at 120 degrees.

**Time.** Its whole update, with the processor at its own speed and slowed six times:

| | Mean, a frame | 99th in 100 | Longest | Building it |
|---|---|---|---|---|
| Walking along the trail | 0.01 ms | 0.1 ms | 0.2 ms | 40 to 48 ms |
| Wandering, a new way every half second | 0.02 ms | 0.4 ms | 0.8 ms | |
| Walking, six times slower | 0.06 ms | 1.4 ms | 5.1 ms | 147 to 163 ms |
| Wandering, six times slower | 0.07 ms | 1.7 ms | 4.7 ms | |

Building it is reading the deck for the player's body, once, at the end of the ship's build and behind the same
cover. It keeps about 3.6 MB. No shader is compiled in play (`tools/test-arcade.mjs` counts them).

## 2026-12-24 · Both budgets from anywhere in the ship, not only from thirty views (DECISIONS D-58)

The entry below measures thirty views, and all fit. With the arcade cabinet merged in, the place a player
stands at it was tried as well, and took 194 draw calls and 208k triangles on Performance, against 150 and
150k. `master`, without the new rooms, takes 191 and 191k there. So the whole ship was counted, not timed:
`tools/budget-scan.mjs` stands the player on a 2 m grid over every zone and draws the ship at 24 headings.

| Performance (150 calls, 150k triangles) | Places | Over the calls | Over the triangles | Most calls | Most triangles |
|---|---|---|---|---|---|
| `master` at `adc3dc3` | 560 | 47 | 45 | 210 | 195k |
| This branch before (`c7b957f`) | 766 | 47 | 53 | 205 | 212k |
| Now | 766 | 0 | 0 | 150 | 143k |

What each step took off, at the worst place left at the time (the starboard half of the Commons, looking
forward through the Watch Room's doorway and the port passage at once):

| Step | Places over the calls | Most calls | Most triangles |
|---|---|---|---|
| A room's walls count as in view only from the side its doorway is on; its one-off things only where a plan square of them shows between the jambs and under the doorway's head; the turret's idle effects hidden | 15 | 167 | 157k |
| What moves goes by its own bounds, not a guess of 2 m round where it was built | 11 | 161 | 156k |
| One draw for the painted surfaces of the whole ship | 1 | 153 | 157k |
| A plate wider than 4 m is its own part, not part of the small things beside it | 1 | 153 | 154k |
| Parts tried against the view by box, not by ball; 0.3 m of margin, from 1 m | 1 | 153 | 143k |
| A crack of a doorway under 2.5 degrees left dark, from 2 | 0 | 150 | 143k |

Finding what is in view takes 0.25 ms a frame while turning. Checked by drawing 6,192 views from 43 places
as the game does and with every room in sight whole (`tools/test-low-merge.mjs`): the same but for lines one
pixel wide between panels.

**Quality is not quite there.** Its budget is 350 calls and 300k triangles. Six of the 766 places, all in the
aft half of the Commons and the doorway behind it, looking forward, take 355 to 374 calls; `master` has
twelve of 560, up to 378. None is over the triangles (at most 264k). Seven rooms show from there at once,
two of them through a crack a degree wide, and on Quality those are drawn. `budget-scan.mjs high` fails on
these six. The game picks Quality only where the graphics card is strong.

**Frame times did not move.** Seven views, a 5 s turn each, the three builds in turn, four rounds, the last
two in the opposite order, since the laptop slows as it warms: 9.3 % of frames over 50 ms on `master`, 10.2 %
on the branch before and 10.5 % now, with medians of 24, 26 and 26 ms. On this laptop these views are
not held up by their draw calls. The budget is for machines that are.

## 2026-12-23 · Two engines that run and eight rooms more: every view still inside both budgets (DECISIONS D-58)

An Intel laptop (i5-1035G1 with its built-in Intel UHD graphics, the class of machine the Performance
setting is for), installed Chrome, headless, vsync on, 1366 × 768, `tools/perf-wake.mjs --one-page
--seconds=5`, one browser at a time. "Before" is `79c6f02`, "now" is this branch, measured the same
evening on the same machine. Each view turns a full circle. Budgets: Performance 150 calls and 150k
triangles, Quality 350 and 300k.

**Performance, at the laptop's own speed.**

| View | Calls now: avg / peak | Triangles now: avg / peak | p50 / p95 ms, before | p50 / p95 ms, now | Over 50 ms, before | Over 50 ms, now (longest) |
|---|---|---|---|---|---|---|
| watch-dark | 103 / 127 | 97k / 115k | 27 / 59 | 25 / 56 | 17/171 (78) | 16/176 (82) |
| watch | 102 / 128 | 98k / 119k | 24 / 54 | 25 / 56 | 16/183 (63) | 17/177 (75) |
| watch-pass | 72 / 148 | 70k / 139k | 22 / 60 | 25 / 64 | 19/183 (90) | 18/175 (84) |
| commons-dark | 43 / 72 | 43k / 57k | 18 / 40 | 18 / 44 | 5/248 (61) | 4/246 (65) |
| commons-entry | 65 / 147 | 65k / 142k | 21 / 62 | 22 / 60 | 15/187 (92) | 17/185 (95) |
| commons-middle | 47 / 87 | 45k / 63k | 18 / 36 | 18 / 43 | 2/248 (66) | 6/224 (73) |
| commons-aft | 49 / 70 | 50k / 106k | 19 / 45 | 18 / 42 | 8/224 (83) | 7/233 (80) |
| fore-spine | 36 / 56 | 29k / 78k | 19 / 39 | 20 / 53 | 6/222 (83) | 11/201 (89) |
| fore-corridor | 44 / 71 | 29k / 68k | 26 / 59 | 25 / 44 | 10/181 (100) | 9/184 (113) |
| fore-corridor-port | 37 / 61 | 19k / 44k | 20 / 31 | 21 / 39 | 4/219 (92) | 6/188 (111) |
| bridge | 34 / 55 | 19k / 54k | 18 / 42 | 19 / 45 | 5/228 (108) | 7/217 (120) |
| turret-bay | 41 / 50 | 31k / 38k | 20 / 34 | 23 / 47 | 3/222 (105) | 8/189 (165) |
| port-passage | 35 / 67 | 24k / 59k | 20 / 43 | 20 / 52 | 5/215 (79) | 10/200 (99) |
| electrical | 27 / 37 | 21k / 58k | 18 / 43 | 20 / 50 | 5/236 (77) | 11/209 (98) |
| aft-spine | 48 / 71 | 52k / 83k | 22 / 42 | 36 / 55 | 8/199 (92) | 9/138 (134) |
| cargo | 48 / 69 | 77k / 114k | 23 / 63 | 32 / 55 | 13/194 (91) | 10/154 (90) |
| port-engine | 47 / 66 | 81k / 122k | 19 / 53 | 34 / 43 | 13/216 (96) | 5/149 (62) |
| stbd-engine | 48 / 65 | 83k / 132k | 20 / 50 | 29 / 37 | 10/212 (116) | 1/177 (52) |
| port-link | 26 / 50 | 22k / 73k | 19 / 44 | 19 / 37 | 8/211 (124) | 2/212 (89) |
| stbd-link | 28 / 52 | 23k / 72k | 18 / 53 | 20 / 40 | 14/218 (81) | 3/205 (59) |
| drive-core | 41 / 84 | 52k / 146k | 22 / 49 | 23 / 40 | 9/195 (78) | 4/192 (73) |
| med-bay | 35 / 39 | 28k / 37k | new | 28 / 40 | new | 0/182 (50) |
| med-bay-capsules | 31 / 33 | 31k / 34k | new | 26 / 38 | new | 0/188 (46) |
| security | 26 / 30 | 20k / 21k | new | 22 / 25 | new | 0/227 (27) |
| staff-room | 35 / 58 | 44k / 74k | new | 24 / 50 | new | 9/201 (88) |
| crew-quarters | 31 / 45 | 32k / 64k | new | 21 / 42 | new | 8/212 (74) |
| survey | 36 / 61 | 41k / 82k | new | 23 / 45 | new | 8/200 (94) |
| life-support | 39 / 72 | 45k / 88k | new | 28 / 38 | new | 0/181 (48) |
| comms | 34 / 69 | 32k / 51k | new | 23 / 39 | new | 6/202 (79) |
| deflectors | 34 / 61 | 18k / 27k | new | 24 / 36 | new | 0/199 (45) |

- **Counts.** All 30 views are inside both budgets. The most calls are at the Watch Room passage (148),
  the most triangles in the Drive Core (146k). Not in the table: the outboard walkway of the starboard
  engine room draws 147k, looking through both engine rooms at once.
- **Times.** The 21 views that existed before are where they were: the middle p95 is 45.2 ms (44.7
  before) and 4.5 % of frames take over 50 ms (4.4 % before). The engine rooms draw more and hitch less:
  p95 43 and 37 ms, from 53 and 50. The aft spine got slower (p50 22 to 36 ms): from its middle the Med
  Bay and Security stand open on either side.
- **Over 50 ms.** The brief asks for no such frame in a new room or an engine room. The Med Bay,
  Security, Life Support and the Deflectors have none. The Staff Room, the Crew Quarters, the Survey
  Office and Comms have 6 to 9 in 200, as the view turns out through their door, and the engine rooms 1
  and 5. The original ship's own rooms have them at the same rate on this laptop. A processor profile
  of the slow frames at the Staff Room's door: two thirds of the time the page is waiting for the
  graphics chip, and no one piece of code stands out in the rest. So this is not met, and it was not met
  before.
- **At 6× slower.** Asked for by the brief, but on this laptop that is far slower than any school
  machine: every view of both builds runs at 4 to 20 frames a second. The counts are the same and the
  two builds are level (`p95`, Performance, the Commons' middle: 109 ms before, 97 now; the port engine
  94 and 127; the new rooms 73 to 183).

**Quality, at the laptop's own speed** (the game does not choose this setting here by itself).

| View | Calls: avg / peak | Triangles: avg / peak | p50 / p95 ms, before | p50 / p95 ms, now |
|---|---|---|---|---|
| watch-dark | 144 / 167 | 150k / 189k | 81 / 151 | 76 / 155 |
| watch | 143 / 170 | 151k / 183k | 71 / 149 | 76 / 150 |
| watch-pass | 122 / 205 | 103k / 191k | 63 / 145 | 66 / 174 |
| commons-dark | 130 / 310 | 118k / 219k | 58 / 80 | 59 / 92 |
| commons-entry | 112 / 222 | 97k / 198k | 64 / 134 | 71 / 137 |
| commons-middle | 140 / 341 | 123k / 236k | 67 / 77 | 63 / 85 |
| commons-aft | 114 / 179 | 99k / 171k | 71 / 84 | 60 / 66 |
| fore-spine | 80 / 111 | 52k / 122k | 61 / 72 | 59 / 66 |
| fore-corridor | 90 / 163 | 57k / 150k | 67 / 73 | 63 / 72 |
| fore-corridor-port | 73 / 130 | 29k / 61k | 60 / 70 | 61 / 74 |
| bridge | 67 / 126 | 33k / 78k | 51 / 73 | 65 / 80 |
| turret-bay | 66 / 88 | 42k / 51k | 58 / 66 | 62 / 70 |
| port-passage | 73 / 143 | 43k / 105k | 60 / 71 | 66 / 73 |
| electrical | 51 / 74 | 33k / 65k | 55 / 64 | 62 / 71 |
| aft-spine | 98 / 167 | 76k / 115k | 62 / 68 | 75 / 113 |
| cargo | 99 / 168 | 119k / 180k | 63 / 71 | 64 / 129 |
| port-engine | 89 / 134 | 112k / 175k | 60 / 69 | 72 / 109 |
| stbd-engine | 89 / 134 | 113k / 176k | 63 / 77 | 71 / 104 |
| port-link | 56 / 94 | 45k / 117k | 56 / 70 | 57 / 98 |
| stbd-link | 57 / 96 | 44k / 119k | 57 / 66 | 62 / 109 |
| drive-core | 92 / 184 | 96k / 263k | 61 / 68 | 61 / 122 |
| med-bay | 51 / 59 | 36k / 37k | new | 76 / 114 |
| med-bay-capsules | 45 / 47 | 34k / 34k | new | 67 / 107 |
| security | 43 / 50 | 20k / 22k | new | 61 / 70 |
| staff-room | 77 / 166 | 73k / 139k | new | 66 / 73 |
| crew-quarters | 54 / 86 | 46k / 75k | new | 64 / 72 |
| survey | 77 / 169 | 65k / 134k | new | 68 / 77 |
| life-support | 40 / 51 | 30k / 102k | new | 62 / 94 |
| comms | 68 / 153 | 44k / 93k | new | 61 / 87 |
| deflectors | 57 / 102 | 20k / 34k | new | 66 / 98 |

- All 30 views are inside both budgets. The most calls are in the Commons' middle (341; it read 352 to
  366 on 2026-12-13), the most triangles in the Drive Core (263k).
- **Slower in the aft half.** Typical frames are as they were, but the slowest 1 in 20 there now take 92 to
  131 ms, from 66 to 85 (the aft spine, the hold, the engine rooms, the links and the Drive Core; measured
  twice on each build, by turns). Switching parts off one at a time in the hold found no single cause:
  the readings drift by half as the chip heats, and hiding the steam or any one of the new meshes did
  not bring them down. Neither build is smooth on this setting here (over 85 % of frames are past 50 ms on
  both). A machine with its own graphics card, which is what the setting is for, has not been measured.

**Shader programs.** 124 on Performance, from 110: seven new kinds of surface in the game's two lighting
versions, most of them things drawn many at a time (pistons, bubbles, chains). From New game, programs are
made on the title, in the black hole, in the opening and while waking, as before, and **none once the
player has control**, including walking into all 23 rooms. The same on both builds.

**Building the ship.** Eight rooms and two engines took the zones' build from 1.3 s to about 4 s here, and
it is now about 2.5 s: merging copied each shape with `clone()`, which builds a whole default tube or
extrusion and throws it away (over a second of it); it copies the buffers now. A material's signature is
worked out once a pass, and a sign over several doors is painted once. Every still mesh is byte for byte
what it was. Continue and the level select take about 2 s longer than before (12.7 s against 10.4 s here).
New game does not: the player has control 42.9 s after the black hole starts, from 42.2 s, because the
ship is built behind the opening.

**Found by measuring.**

- A canvas that is painted again while the game runs, or drawn from, costs 40 to 60 ms each time on this
  chip if Chrome keeps it on the graphics card. The Med Bay's monitors did. They are kept in ordinary
  memory now (`PAINT_CONTEXT`).
- Just inside a door that opens by itself the whole of the room beyond was drawn: 137 calls at the Staff
  Room's door, now 59 (`zoneSight.ts`; compared pixel by pixel at every door).
- Seen here, not caused here, not fixed: 10 to 13 s after boarding the whole game stands still once for 0.8
  to 0.9 s on this laptop, on both builds, as the full lighting programs made in the background are drawn
  with for the first time (`prepare.ts`, `upgradeQuickLights`). Under load it passed 1.5 s, and the
  end-to-end test took it for a player stuck on a table.
- `perf-wake --one-page` measures all the views in one page. It presses a key at each: five minutes
  without one plays the game's secret ending, which is what stopped the first Quality sweep.

## 2026-12-13 · The Performance tier inside its count budgets in all 23 views: static meshes merged by material across the ship, drawn part by part (DECISIONS D-54)

Dev PC (RTX 4060), installed Chrome, headless, vsync on, `tools/perf-wake.mjs --seconds=4`, all 23
views, one browser at a time, commit `cba7558`; Performance with Chrome's processor throttle at
6×, Balanced and Quality unthrottled. "Before" is the 2026-12-11 table below. Over a budget is
bold: Performance 150 calls and 150k triangles (80 calls for the last shot), Balanced and Quality
350 calls and 300k triangles (160 for the last shot).

**Read the frame times with care.** Another program, a game, was running on the same graphics
card for the whole pass, and every p95 here carries it: the gunner's seat, at 25 calls, reads
26.8 ms. They are printed so the record is whole, not as evidence for or against the 33 ms target.
This is a simulation on the dev PC; no school laptop has run this build.

| View | Performance before (`ce4b3f0`): calls avg / peak | triangles avg / peak | Performance now: calls avg / peak | triangles avg / peak | p50 / p95 ms | Balanced now: calls avg / peak | triangles avg / peak | Quality now: calls avg / peak | triangles avg / peak |
|---|---|---|---|---|---|---|---|---|---|
| watch-dark | 119 / 145 | 148k / **179k** | 107 / 127 | 97k / 111k | 22.4 / 44.4 | 135 / 157 | 146k / 176k | 148 / 170 | 147k / 176k |
| watch | 120 / 144 | 149k / **172k** | 106 / 128 | 97k / 114k | 17.5 / 37.6 | 134 / 157 | 146k / 172k | 147 / 170 | 146k / 172k |
| watch-pass | 111 / **172** | 102k / **179k** | 73 / 147 | 62k / 137k | 18.9 / 46.8 | 118 / 192 | 101k / 179k | 131 / 205 | 102k / 179k |
| commons-dark | 73 / 144 | 56k / 78k | 47 / 77 | 36k / 47k | 17.8 / 29.4 | 127 / 302 | 106k / 199k | 140 / 315 | 105k / 199k |
| commons-entry | 97 / **187** | 87k / **185k** | 68 / 145 | 59k / 140k | 17.8 / 36.8 | 110 / 210 | 94k / 185k | 123 / 221 | 94k / 185k |
| commons-middle | 81 / **171** | 60k / 78k | 49 / 88 | 38k / 55k | 17.4 / 28.9 | 137 / **352** | 110k / 256k | 149 / **366** | 109k / 255k |
| commons-aft | 90 / 128 | 68k / 108k | 51 / 71 | 43k / 85k | 22.4 / 36.3 | 101 / 161 | 77k / 136k | 114 / 174 | 77k / 136k |
| fore-spine | 62 / 84 | 35k / 80k | 39 / 54 | 26k / 64k | 24.0 / 38.2 | 69 / 106 | 42k / 100k | 82 / 119 | 42k / 100k |
| fore-corridor | 72 / 134 | 32k / 75k | 46 / 78 | 25k / 57k | 18.0 / 31.2 | 80 / 170 | 46k / 148k | 92 / 165 | 45k / 120k |
| fore-corridor-port | 64 / 111 | 20k / 35k | 42 / 60 | 19k / 35k | 19.5 / 39.3 | 63 / 112 | 24k / 45k | 76 / 125 | 24k / 45k |
| bridge | 48 / 96 | 21k / 52k | 36 / 57 | 19k / 42k | 18.7 / 33.8 | 58 / 139 | 23k / 92k | 70 / 149 | 23k / 91k |
| turret-bay | 50 / 79 | 25k / 32k | 39 / 54 | 25k / 32k | 18.1 / 28.5 | 51 / 86 | 35k / 64k | 65 / 101 | 35k / 66k |
| turret | 26 / 28 | 8k / 10k | 25 / 26 | 7k / 8k | 17.6 / 26.8 | 27 / 29 | 8k / 10k | 39 / 40 | 8k / 9k |
| port-passage | 58 / 117 | 31k / 72k | 40 / 71 | 24k / 51k | 17.9 / 29.7 | 63 / 130 | 36k / 84k | 76 / 143 | 36k / 84k |
| electrical | 32 / 50 | 23k / 47k | 26 / 38 | 18k / 42k | 17.2 / 27.1 | 36 / 62 | 24k / 48k | 50 / 89 | 24k / 85k |
| aft-spine | 54 / 105 | 37k / 58k | 37 / 65 | 27k / 45k | 18.3 / 28.9 | 68 / 152 | 42k / 97k | 81 / 165 | 41k / 97k |
| cargo | 63 / 106 | 65k / 91k | 35 / 58 | 42k / 67k | 17.8 / 29.3 | 75 / 172 | 67k / 134k | 88 / 185 | 67k / 134k |
| port-engine | 44 / 79 | 32k / 59k | 26 / 40 | 25k / 53k | 17.0 / 26.2 | 53 / 102 | 39k / 87k | 66 / 115 | 39k / 86k |
| stbd-engine | 47 / 79 | 34k / 59k | 27 / 40 | 26k / 56k | 18.2 / 28.9 | 54 / 90 | 39k / 79k | 67 / 105 | 40k / 87k |
| port-link | 34 / 54 | 21k / 49k | 21 / 27 | 14k / 30k | 18.8 / 25.9 | 37 / 75 | 24k / 73k | 50 / 68 | 23k / 49k |
| stbd-link | 37 / 56 | 24k / 50k | 23 / 29 | 15k / 33k | 16.8 / 26.8 | 38 / 74 | 25k / 76k | 51 / 70 | 24k / 50k |
| drive-core | 67 / 125 | 59k / 119k | 36 / 59 | 48k / 97k | 19.5 / 34.9 | 73 / 159 | 61k / 158k | 86 / 153 | 61k / 148k |
| outro | 20 / 21 | 58k / 59k | 21 / 21 | 58k / 59k | 16.5 / 21.4 | 21 / 22 | 59k / 59k | 30 / 31 | 59k / 59k |

[sourced: six runs of `tools/perf-wake.mjs`, 2026-12-13; "before" from this file's 2026-12-11 table.]

- **Counts.** Performance: 23 of 23 views inside both budgets (five were over). Worst for calls,
  the Watch Room passage at 147; worst for triangles, entering the Commons at 140k.
- **Balanced and Quality are drawn as before** (the merge is the Performance tier's only). The
  Commons' middle reads 352 and 366 calls here against 350. The unchanged build reads 356 and 357
  with the same tool, and this build read 329 twice when that view was the first of a run: some
  frames there draw about 20 more calls and 47k more triangles than others, on both builds. It was
  under-read before (347) because the benchmark sampled earlier; see the last note.
- **Same hour, both builds, the four Watch Room views** (Performance, 6×, p95 ms; watch-dark,
  watch, watch-pass, commons-entry): unchanged build 38.9, 38.8, 41.5, 50.5; this build 40.8,
  34.5, 37.6, 35.4. Under the same load from the other program.
- **A quieter hour, the merge's first version** (2026-12-12, before the culling fixes, which draw a
  little more): 20 of 23 views at p95 23.4 ms or under; entering the Commons 44.1 ms; the two dark
  views held at 30 fps by the lighting upgrade (the tool's fault, next note).
- **Where a frame goes at 6×** (Chrome CPU profile, unminified build, entering the Commons facing
  the Watch Room, vsync off): 21.2 ms a frame; drawing 15.3 ms, of which choosing each draw's
  program 8.2 ms and sending its settings 4.5 ms; working out every object's place 1.5 ms; choosing
  the parts in view 0.9 ms. Rewriting a triangle list (up to 185k entries in a frame) did not show
  as slow frames.
- **Build cost.** `ship:lowDetail` 264 ms on the dev PC. Bringing a Quality ship down to
  Performance after the start-up benchmark: 237 ms (was 3 ms), then the same 21 to 22 s of warming
  as before, behind the loading cover.
- **The tool.** `perf-wake` now waits for the background lighting upgrade to have begun (or 5 s
  without one) before it waits for it to end. A view reached in under 4 s, the dark room, used to
  be measured during the upgrade, at the 30 fps the Performance tier holds meanwhile.

## 2026-12-11 · The combined build (D-51 + D-52 + master's tutorial): both tiers swept again (DECISIONS D-53)

Dev PC (RTX 4060), installed Chrome, headless, vsync on, `tools/perf-wake.mjs --seconds=4` with its
defaults, all 23 views, one browser at a time; Performance with Chrome's processor throttle at 6×,
Quality unthrottled. Branch `integration/whole-ship-final`. Over a budget or a target is bold:
Performance 150 calls, 150k triangles (80 calls for the last shot) and p95 33 ms; Quality 350
calls and 300k triangles (160 calls for the last shot). Quality's p95 target is 17 ms and every
view is over it (19.3 to 24.5 ms) with a 16.5 to 16.9 ms median, so its column is left plain.

| View | Performance: calls avg / peak | triangles avg / peak | p50 / p95 ms | Quality: calls avg / peak | triangles avg / peak | p50 / p95 ms |
|---|---|---|---|---|---|---|
| watch-dark | 119 / 145 | 148k / **179k** | 32.5 / **72.3** | 149 / 172 | 146k / 176k | 16.7 / 19.7 |
| watch | 120 / 144 | 149k / **172k** | 18.0 / **45.3** | 148 / 175 | 146k / 172k | 16.7 / 19.7 |
| watch-pass | 111 / **172** | 102k / **179k** | 20.2 / **40.0** | 132 / 210 | 102k / 179k | 16.7 / 19.3 |
| commons-dark | 73 / 144 | 56k / 78k | 33.4 / **57.2** | 142 / 320 | 106k / 199k | 16.7 / 21.4 |
| commons-entry | 97 / **187** | 87k / **185k** | 17.0 / **33.6** | 124 / 223 | 94k / 185k | 16.7 / 19.9 |
| commons-middle | 81 / **171** | 60k / 78k | 17.0 / 27.1 | 149 / 347 | 108k / 208k | 16.7 / 19.3 |
| commons-aft | 90 / 128 | 68k / 108k | 17.5 / **39.9** | 114 / 174 | 77k / 136k | 16.6 / 19.8 |
| fore-spine | 62 / 84 | 35k / 80k | 19.3 / **40.0** | 82 / 119 | 42k / 100k | 16.6 / 19.3 |
| fore-corridor | 72 / 134 | 32k / 75k | 17.8 / **36.6** | 92 / 165 | 46k / 120k | 16.5 / 19.3 |
| fore-corridor-port | 64 / 111 | 20k / 35k | 17.2 / 30.4 | 76 / 126 | 24k / 45k | 16.7 / 19.5 |
| bridge | 48 / 96 | 21k / 52k | 18.0 / 31.6 | 70 / 133 | 23k / 55k | 16.8 / 19.5 |
| turret-bay | 50 / 79 | 25k / 32k | 18.0 / 30.2 | 64 / 93 | 34k / 42k | 16.7 / 19.4 |
| turret | 26 / 28 | 8k / 10k | 16.9 / 24.5 | 39 / 40 | 8k / 9k | 16.9 / 22.1 |
| port-passage | 58 / 117 | 31k / 72k | 16.9 / 29.1 | 77 / 143 | 36k / 104k | 16.5 / 24.1 |
| electrical | 32 / 50 | 23k / 47k | 17.0 / 24.8 | 49 / 89 | 24k / 53k | 16.8 / 22.8 |
| aft-spine | 54 / 105 | 37k / 58k | 17.5 / **39.8** | 82 / 166 | 42k / 89k | 16.6 / 23.4 |
| cargo | 63 / 106 | 65k / 91k | 17.2 / 30.2 | 88 / 184 | 67k / 133k | 16.7 / 23.7 |
| port-engine | 44 / 79 | 32k / 59k | 17.1 / 29.4 | 66 / 113 | 39k / 95k | 16.6 / 24.2 |
| stbd-engine | 47 / 79 | 34k / 59k | 17.1 / 27.0 | 67 / 105 | 40k / 95k | 16.8 / 22.0 |
| port-link | 34 / 54 | 21k / 49k | 20.4 / **33.3** | 50 / 91 | 24k / 85k | 16.6 / 24.5 |
| stbd-link | 37 / 56 | 24k / 50k | 24.4 / **35.4** | 52 / 88 | 25k / 79k | 16.6 / 23.1 |
| drive-core | 67 / 125 | 59k / 119k | 16.8 / 26.4 | 86 / 153 | 61k / 147k | 16.6 / 24.0 |
| outro | 20 / 21 | 58k / 59k | 16.7 / 20.5 | 30 / 31 | 58k / 59k | 16.9 / 20.8 |

[sourced: five runs of `tools/perf-wake.mjs`, 2026-12-11.]
- **Performance:** triangles at the peak equal the 2026-12-10 "main" column in all 23 views; draw
  calls differ by at most 2, in five views. The same five views are over a count budget. 11 views
  are over the 33 ms p95 target in this run; 15 were in the 2026-12-10 sweep. Throttled runs vary.
- **Quality:** all 23 views inside both count budgets.
- **What this shows about D-51 and D-53:** the aft check's four crosshair targets are invisible
  and add no draw; the controls panel's move is CSS. Nothing drawn in a room changed in the merge.
- The Balanced tier was not swept again.

---

## 2026-12-10 · The Performance tier regrouped: inside both budgets, slower worst frames, kept on a side branch (DECISIONS D-52)

Dev PC (RTX 4060), installed Chrome, headless, 1366×768, vsync on, Chrome's processor throttle at
6×, `tools/perf-wake.mjs --tiers=low --seconds=4`. **This is the branch `perf/low-regroup`, not
`feat/whole-ship`:** on `feat/whole-ship` the Performance tier draws exactly as in the 2026-12-09
table below (18 of 23 views inside the budget). Quality and Balanced never run any of this code.

**What the regrouping is** (all of it only on the Performance tier, after the ship is built):

| Step | What it does | Measured |
|---|---|---|
| Small parts as boxes (`lowDetail.ts`) | A connected part of a Watch Room mesh no bigger than 4 cm and over 12 triangles becomes a 12-triangle box | Watch Room 141.8k → 130.5k triangles |
| Materials shared across the ship (`lowBatches.ts`) | Two materials that draw the same become one, so their meshes can be grouped | entering the Commons: 6 fewer calls |
| Static meshes in batches | Meshes that never move and share a material are drawn from one three.js `BatchedMesh`: 34 batches, 925 pieces | the middle of the Commons 171 → 84 calls at the peak |
| Floors drawn from their batch | The floor meshes stay in the scene, hidden, for the feet's ray | 4 to 5 fewer calls |
| Heavy meshes cut into 4 m squares | A Watch Room mesh over 1,500 triangles is cut by plan square, each square a piece | Watch Room seen from its doorway: 179k → 123k triangles |
| Pieces shown by doorway | `ZoneSight` passes on the bearings each room is seen through; a piece outside them, or outside the camera's view, is not drawn | (with the row above) |

[sourced: one-off Playwright counts at single spots and the sweeps below, 2026-12-10.] Cutting
every wide mesh into 2 m squares was tried first: 5,209 pieces, 240 to 760 of them drawn a frame;
dropped for the 925-piece version here.

**Every view, regrouped** (nothing else running; budgets 150 calls and 150k triangles):

| View | Draw calls avg / peak (budget) | Triangles avg / peak | p50 / p95 ms (target 33) | Programs |
|---|---|---|---|---|
| watch-dark | 106 / 132 (150) | 88k / 108k | 35.1 / 92.2 | 81 |
| watch | 106 / 133 (150) | 86k / 110k | 17.4 / 45.7 | 130 |
| watch-pass | 76 / 148 (150) | 59k / 123k | 18.2 / 43.1 | 130 |
| commons-dark | 43 / 71 (150) | 29k / 43k | 31.8 / 48.1 | 121 |
| commons-entry | 69 / 150 (150) | 52k / 114k | 20.7 / 55.9 | 130 |
| commons-middle | 48 / 84 (150) | 31k / 49k | 18.4 / 36.5 | 130 |
| commons-aft | 48 / 68 (150) | 34k / 62k | 17.6 / 34.0 | 130 |
| fore-spine | 40 / 54 (150) | 22k / 39k | 22.2 / 57.2 | 130 |
| fore-corridor | 46 / 71 (150) | 22k / 44k | 21.7 / 51.0 | 130 |
| fore-corridor-port | 40 / 56 (150) | 19k / 34k | 22.5 / 57.7 | 130 |
| bridge | 37 / 55 (150) | 15k / 27k | 19.8 / 42.6 | 130 |
| turret-bay | 38 / 51 (150) | 24k / 31k | 29.5 / 50.9 | 130 |
| turret | 25 / 27 (150) | 5k / 6k | 17.2 / 30.7 | 121 |
| port-passage | 38 / 64 (150) | 22k / 46k | 20.0 / 41.6 | 130 |
| electrical | 26 / 36 (150) | 16k / 33k | 17.8 / 37.8 | 130 |
| aft-spine | 34 / 61 (150) | 18k / 31k | 18.8 / 42.2 | 130 |
| cargo | 34 / 55 (150) | 33k / 47k | 18.0 / 40.7 | 130 |
| port-engine | 25 / 38 (150) | 24k / 48k | 21.2 / 47.2 | 130 |
| stbd-engine | 26 / 38 (150) | 24k / 50k | 18.1 / 35.1 | 130 |
| port-link | 21 / 26 (150) | 9k / 16k | 29.6 / 44.6 | 130 |
| stbd-link | 21 / 27 (150) | 9k / 20k | 20.7 / 48.3 | 130 |
| drive-core | 34 / 55 (150) | 38k / 75k | 27.5 / 47.1 | 130 |
| outro | 20 / 21 (80) | 58k / 59k | 16.6 / 20.8 | 127 |

- **All 23 views are inside both budgets.** Two have no room to spare: entering the Commons
  peaks at exactly 150 calls and the Watch Room's passage at 148.
- **p95 is over the 33 ms target in 21 of the 23 views** (the tool's own summary line). It was
  over in 20 on 2026-12-09, so that count alone says little; the comparison below does.
- **Programs** rise from 110 to 130: a batch needs its own variant of each shader it uses.
- **A batch is one draw call but not one draw.** three.js sends a batch as one multi-draw call
  and counts it once; Chrome on Windows (ANGLE on Direct3D 11) has no native multi-draw and
  loops over the pieces. Pieces drawn inside the batches during a turn in the Watch Room:
  126 to 131 a frame at the median, 189 at most [sourced: a one-off Playwright script that
  reads each batch's draw count per frame, four runs, 2026-12-10].

**Same hour, the two builds alternated** (one build with a temporary switch, since removed;
five views, two rounds; calls and triangles are peaks; ms are round 1 – round 2):

| View | Calls off → on | Triangles off → on | p50 off | p50 on | p95 off | p95 on |
|---|---|---|---|---|---|---|
| watch | 144 → 133 | 172k → 110k | 17.0 – 17.1 | 48.0 – 18.3 | 28.6 – 29.6 | 85.7 – 50.3 |
| watch-pass | 170 → 148 | 179k → 123k | 34.5 – 27.0 | 19.5 – 27.0 | 82.6 – 70.7 | 54.1 – 100.3 |
| commons-entry | 186–189 → 149 | 185k → 114k | 17.1 – 20.4 | 17.2 – 18.2 | 38.5 – 45.5 | 35.6 – 52.2 |
| fore-corridor | 134 → 70–71 | 75k → 44k | 18.5 – 20.5 | 29.5 – 17.4 | 36.5 – 37.0 | 57.9 – 39.7 |
| bridge | 96 → 55–56 | 52k → 27k | 16.9 – 17.4 | 17.6 – 20.8 | 27.8 – 29.1 | 40.8 – 50.4 |

[sourced: that comparison's log, 2026-12-10.]
- **Counts:** better everywhere, as designed.
- **Worst frames:** slower with the regrouping in the Watch Room, the fore corridor and on the
  Bridge in both rounds; no different, and noisy, in the other two.
- **A turn in the Watch Room, thirteen more runs** (4 s each, alternated): p95 42.3 to 57.4 ms
  with the regrouping (six runs), 30.9 to 46.1 ms without (seven runs, five of them 30.9 to 34.6).
- **Processor profile of that turn** (8 s, 6×): 333 frames with the regrouping, 469 without.
  The extra time is spread across three.js's draw loop (uniform uploads, texture binds, matrix
  updates), not in one function that could be fixed.
- **Tried, to get the cost back, none of which did:** separate materials for batches and plain
  meshes (worse: p95 60 to 67 ms); three.js's per-piece view test switched off and done in the
  one culling pass (`perObjectFrustumCulled = false`; kept, p95 unchanged); doorway culling
  only, no view test (p95 46 to 51 ms); the boxes alone, no batches (no different from off).
- **The picture:** six views shot with it on and off, and off twice. On against off: 0.02 to
  0.47 % of pixels differ by more than 24 of 255; off against off: 0.01 to 0.41 % (the moving
  dust and screens). The regrouping does not show.
- **Against the 2026-12-09 sweep below** the regrouped medians look better in several views
  (entering the Commons 41.1 → 20.7 ms, the Watch Room 34.8 → 17.4). Those sweeps are a day
  apart; "off" measured today gave a 17 ms median in the Watch Room as well, so that difference
  is the day's, not the regrouping's. The same-evening sweep of both builds is further down.

**The whole sweep, both builds, the same evening** (2026-12-10, after the memory shortage: the
two builds served side by side, five views at a time, main and regrouped taken in turn, one
browser at a time; over a budget is bold; `perf/low-regroup` was built into a scratch folder,
not merged):

| View | Calls avg / peak, main | Calls, regrouped | Triangles avg / peak, main | Triangles, regrouped | p50 / p95 ms, main | p50 / p95 ms, regrouped |
|---|---|---|---|---|---|---|
| watch-dark | 119 / 145 | 109 / 133 | 147k / **179k** | 89k / 108k | 42.0 / 69.6 | 41.0 / 85.9 |
| watch | 117 / 144 | 107 / 133 | 147k / **172k** | 86k / 110k | 17.9 / 38.2 | 16.7 / 35.0 |
| watch-pass | 93 / **170** | 78 / 148 | 81k / **179k** | 62k / 123k | 31.7 / 89.8 | 17.0 / 43.7 |
| commons-dark | 75 / 145 | 44 / 71 | 55k / 78k | 29k / 43k | 32.0 / 51.5 | 33.6 / 73.6 |
| commons-entry | 99 / **189** | 69 / 150 | 89k / **185k** | 51k / 114k | 17.1 / 37.0 | 16.7 / 34.9 |
| commons-middle | 80 / **171** | 47 / 84 | 60k / 78k | 31k / 48k | 17.0 / 28.5 | 16.8 / 29.3 |
| commons-aft | 88 / 129 | 46 / 68 | 65k / 108k | 36k / 62k | 16.9 / 34.0 | 19.1 / 65.9 |
| fore-spine | 61 / 84 | 39 / 54 | 35k / 80k | 19k / 39k | 16.7 / 25.0 | 17.7 / 55.0 |
| fore-corridor | 71 / 134 | 44 / 68 | 31k / 75k | 19k / 44k | 16.8 / 28.9 | 17.2 / 61.4 |
| fore-corridor-port | 59 / 112 | 36 / 56 | 18k / 35k | 14k / 33k | 17.3 / 33.9 | 18.5 / 58.2 |
| bridge | 48 / 96 | 37 / 55 | 21k / 52k | 15k / 27k | 25.4 / 37.4 | 17.3 / 45.7 |
| turret-bay | 52 / 79 | 39 / 51 | 25k / 32k | 24k / 32k | 20.9 / 36.0 | 17.3 / 50.3 |
| turret | 26 / 28 | 25 / 27 | 8k / 10k | 5k / 6k | 16.9 / 30.8 | 17.2 / 33.3 |
| port-passage | 61 / 117 | 40 / 64 | 34k / 72k | 24k / 46k | 20.2 / 40.6 | 17.8 / 42.3 |
| electrical | 32 / 50 | 26 / 36 | 23k / 47k | 16k / 33k | 17.1 / 25.7 | 17.4 / 42.0 |
| aft-spine | 55 / 105 | 33 / 61 | 36k / 58k | 19k / 31k | 18.4 / 40.5 | 60.8 / 122.5 |
| cargo | 63 / 106 | 31 / 55 | 65k / 91k | 32k / 47k | 18.7 / 34.0 | 35.3 / 70.4 |
| port-engine | 48 / 79 | 27 / 38 | 35k / 59k | 27k / 48k | 17.0 / 29.8 | 24.6 / 46.9 |
| stbd-engine | 48 / 79 | 26 / 38 | 36k / 59k | 23k / 50k | 17.3 / 33.2 | 16.7 / 27.3 |
| port-link | 36 / 54 | 21 / 26 | 24k / 49k | 9k / 16k | 23.3 / 34.5 | 17.0 / 41.5 |
| stbd-link | 37 / 56 | 22 / 27 | 24k / 50k | 11k / 20k | 19.1 / 33.0 | 17.0 / 34.8 |
| drive-core | 68 / 125 | 34 / 55 | 60k / 119k | 37k / 75k | 17.3 / 38.7 | 16.8 / 35.8 |
| outro | 20 / 21 | 20 / 21 | 58k / 59k | 58k / 59k | 16.7 / 18.8 | 16.7 / 20.3 |

[sourced: `tools/perf-wake.mjs --tiers=low --seconds=4 --views=…`, ten runs, 2026-12-10.]
- **Budgets:** main has 5 views over (the same five as 2026-12-09); regrouped has none.
- **Worst frames (p95):** the regrouping is slower by more than 5 ms in 13 of the 23 views,
  faster by more than 5 ms in 2 (the Watch Room's passage, 90 → 44 ms, and the starboard engine
  room), and within 5 ms in 8. p95 is at or under the 33 ms target in 8 views on main and 3
  regrouped. The corridors are the clearest: the fore corridor 29 → 61 ms, the fore spine
  25 → 55.
- **Median (p50):** about 17 ms in most views on both. The regrouping is better in the Watch
  Room's passage (32 → 17) and on the Bridge (25 → 17), and worse in the port engine room
  (17 → 25) and, in their first run only, the aft spine and the hold.
- **One pair was an outlier and was taken again:** the aft spine and the hold regrouped gave
  61 / 123 and 35 / 70 ms the first time, 16.9 / 30.9 and 16.8 / 31.9 the second (main, the
  second time: 16.6 / 20.8 and 16.8 / 24.9). The table has the first run; either way the
  regrouping is the slower.
- **The Watch Room itself did not repeat the morning's result:** p95 38 ms on main, 35 regrouped,
  where the morning's five-view comparison had 29 against 50 to 86. Frame times on this machine
  move that much between sessions; the corridor result is the one that showed both times.
- **The Quality tier is the same on both builds** (five views, each build in turn): the same
  average calls and triangles in every view (the Watch Room 148 / 146k on both) and 126
  programs on both. Peaks differ between any two runs of the same build by up to about 20 calls
  and 30k triangles (the hold peaked at 163 calls on main and 181 regrouped; the Drive Core at
  121k triangles in one main run and 140k in another), so a peak difference of that size
  between two sweeps is not a change in what is drawn.

**Balanced, every view, `feat/whole-ship`'s final build** (no throttle; held to Quality's 350
calls and 300k triangles: all inside, the closest the middle of the Commons at 334):

| View | Draw calls avg / peak | Triangles avg / peak | p50 / p95 ms | Programs |
|---|---|---|---|---|
| watch-dark | 136 / 159 (350) | 147k / 176k | 16.6 / 18.5 | 73 |
| watch | 135 / 162 (350) | 146k / 172k | 16.7 / 18.0 | 86 |
| watch-pass | 119 / 197 (350) | 102k / 179k | 16.6 / 18.5 | 90 |
| commons-dark | 129 / 307 (350) | 105k / 199k | 16.7 / 19.4 | 83 |
| commons-entry | 112 / 212 (350) | 95k / 185k | 16.7 / 17.9 | 95 |
| commons-middle | 136 / 334 (350) | 108k / 208k | 16.6 / 18.5 | 98 |
| commons-aft | 101 / 161 (350) | 77k / 136k | 16.6 / 17.9 | 101 |
| fore-spine | 69 / 106 (350) | 42k / 100k | 16.6 / 17.7 | 104 |
| fore-corridor | 79 / 152 (350) | 45k / 120k | 16.7 / 17.7 | 107 |
| fore-corridor-port | 63 / 113 (350) | 24k / 45k | 16.6 / 18.0 | 110 |
| bridge | 57 / 120 (350) | 23k / 55k | 16.7 / 18.6 | 113 |
| turret-bay | 51 / 79 (350) | 34k / 42k | 16.7 / 18.7 | 116 |
| turret | 27 / 29 (350) | 9k / 10k | 16.6 / 24.6 | 108 |
| port-passage | 64 / 146 (350) | 36k / 110k | 16.6 / 25.6 | 117 |
| electrical | 36 / 85 (350) | 24k / 78k | 16.7 / 25.3 | 117 |
| aft-spine | 68 / 148 (350) | 41k / 62k | 16.8 / 23.4 | 117 |
| cargo | 75 / 167 (350) | 67k / 126k | 16.6 / 25.1 | 117 |
| port-engine | 53 / 89 (350) | 39k / 78k | 16.6 / 23.9 | 117 |
| stbd-engine | 54 / 90 (350) | 39k / 79k | 16.7 / 22.8 | 117 |
| port-link | 37 / 55 (350) | 23k / 49k | 16.6 / 21.9 | 117 |
| stbd-link | 38 / 57 (350) | 25k / 50k | 16.7 / 23.3 | 117 |
| drive-core | 73 / 140 (350) | 61k / 140k | 16.7 / 22.6 | 117 |
| outro | 21 / 22 (160) | 58k / 59k | 16.6 / 19.8 | 114 |

**Quality, every view, `feat/whole-ship`'s final build** (budgets 350 calls and 300k triangles,
160 calls for the last shot: all inside, the closest the middle of the Commons at 347; taken as
two runs of 12 and 11 views, so "programs" starts again at the turret):

| View | Draw calls avg / peak | Triangles avg / peak | p50 / p95 ms | Programs |
|---|---|---|---|---|
| watch-dark | 149 / 172 (350) | 147k / 176k | 16.7 / 18.2 | 82 |
| watch | 148 / 175 (350) | 146k / 172k | 16.7 / 18.5 | 95 |
| watch-pass | 132 / 210 (350) | 101k / 179k | 16.7 / 18.5 | 99 |
| commons-dark | 142 / 320 (350) | 106k / 199k | 16.7 / 20.5 | 92 |
| commons-entry | 124 / 225 (350) | 94k / 185k | 16.6 / 18.8 | 105 |
| commons-middle | 150 / 347 (350) | 108k / 208k | 16.7 / 19.1 | 108 |
| commons-aft | 114 / 174 (350) | 77k / 136k | 16.7 / 18.8 | 111 |
| fore-spine | 82 / 119 (350) | 42k / 100k | 16.7 / 18.3 | 114 |
| fore-corridor | 92 / 165 (350) | 46k / 120k | 16.7 / 18.4 | 117 |
| fore-corridor-port | 76 / 125 (350) | 24k / 45k | 16.7 / 18.2 | 121 |
| bridge | 70 / 133 (350) | 23k / 55k | 16.7 / 18.1 | 125 |
| turret-bay | 65 / 93 (350) | 35k / 61k | 16.7 / 22.4 | 126 |
| turret | 39 / 40 (350) | 8k / 9k | 16.8 / 22.6 | 117 |
| port-passage | 76 / 143 (350) | 36k / 84k | 16.7 / 24.1 | 126 |
| electrical | 49 / 96 (350) | 24k / 78k | 16.6 / 26.8 | 126 |
| aft-spine | 81 / 159 (350) | 42k / 88k | 16.8 / 22.1 | 126 |
| cargo | 88 / 163 (350) | 67k / 97k | 16.5 / 26.9 | 126 |
| port-engine | 66 / 102 (350) | 39k / 78k | 16.5 / 24.6 | 126 |
| stbd-engine | 67 / 124 (350) | 40k / 99k | 16.7 / 22.6 | 126 |
| port-link | 50 / 92 (350) | 24k / 73k | 16.8 / 21.2 | 126 |
| stbd-link | 52 / 89 (350) | 25k / 75k | 16.5 / 22.9 | 126 |
| drive-core | 86 / 153 (350) | 61k / 140k | 16.7 / 22.5 | 126 |
| outro | 30 / 31 (160) | 58k / 59k | 16.7 / 21.8 | 123 |

[sourced: `tools/perf-wake.mjs --tiers=medium` and `--tiers=high`, 2026-12-10.] p50 is 16.5 to
16.8 ms in every view on both tiers; p95 is 17.7 to 25.6 ms on Balanced and 18.1 to 26.9 ms on
Quality.

**The last shot** (`tools/capture-outro.mjs`, Quality, all four endings): 575 to 582 frames
each, no one-frame brightness jump in any; the worst gap between two frames of a shot is 33 to
67 ms (67 on the smooth ending and 50 on the no-hints one, each a single frame just after the
cut outside). While the
exterior is prepared aboard: 1,116 frames, the worst 16.8 ms apart. Stills:
`docs/screens/outro-2026-12-10/`.

**Decision (D-52):** the budget is met at the cost of slower worst frames on the tier meant for
the slowest machines, by the only stand-in for such a machine available here. The regrouping is
not on `feat/whole-ship`. It should be judged on a real school laptop: play the Watch Room on
both branches with the Performance setting and compare.

## 2026-12-09 · The whole ship (DECISIONS D-50)

Dev PC (RTX 4060), installed Chrome, headless, 1366×768 at device pixel ratio 1, vsync on, with
`tools/perf-wake.mjs --seconds=4`: 23 views, one or more in every zone, each sampled for 4 s while
it turns a full circle (the turret and the last shot play as they are). Budgets are the brief's:
350 draw calls and 300k triangles on Quality, 150 and 150k on Performance, from every point.

**Where it started.** With the ship built and dressed, the worst view (the middle of the Commons,
Quality) drew 721 calls and 438k triangles, and the Watch Room alone 341 calls
[sourced: `tools/ship-probe.mjs`, 2026-12-09, before any change below].

**What was changed, one thing at a time** (same probe, same views, Quality):

| Change | Watch Room calls / triangles | Commons middle calls / triangles |
|---|---|---|
| Before | 341 / n.r. | 721 / 438k |
| Ambient shadowing reads the scene pass's depth, not a second drawing of the scene | 189 / 204k | 391 / 242k |
| Sight culling passes on the exact view through each opening (no margin per opening) and works from the camera, not the feet | 172 / 168k | 359 / 207k |
| A door's leaf, its two-sided name, its tape and its lamps drawn as one mesh each | n.r. | 347 peak (sweep below) |

"n.r.": not recorded for that step. Nothing was removed from any room to get there; the Commons'
26 meshes and 39k triangles, the hold's ten pallets and the rest are as the tour shows them.
- **The ambient shadowing was the big one.** three.js's GTAOPass draws every mesh a second time
  into its own normal and depth buffer. It now takes the depth texture the scene pass has just
  written and works normals out from it (`SceneDepthGTAOPass`, `core/PostProcessing.ts`): every
  Quality view lost about half its draw calls and triangles, and the picture is unchanged to the
  eye (looked at before and after in the Watch Room and the Commons).
- **Sight culling** had padded each opening by 0.12 rad to cover the screen's corners; four
  openings deep that drew the Bridge and the Watch Room from the Commons with no pixel of either
  on screen.

**Quality, every view, after all of it** (final build's rendering; the tour and the other tests
were running on the same machine during this sweep, so its frame times are a ceiling, not a
measurement: see the note under the table):

| View | Draw calls avg / peak (budget) | Triangles avg / peak (budget) | p50 / p95 ms (target) | Programs |
|---|---|---|---|---|
| watch-dark | 149 / 172 (350) | 147k / 176k (300k) | 16.6 / 19.0 (17) | 83 |
| watch | 148 / 175 (350) | 146k / 169k (300k) | 16.7 / 19.1 (17) | 95 |
| watch-pass | 132 / 210 (350) | 102k / 179k (300k) | 16.7 / 18.8 (17) | 98 |
| commons-dark | 143 / 320 (350) | 106k / 199k (300k) | 16.7 / 18.5 (17) | 91 |
| commons-entry | 125 / 225 (350) | 94k / 185k (300k) | 16.6 / 19.7 (17) | 103 |
| commons-middle | 149 / 347 (350) | 108k / 208k (300k) | 16.7 / 18.3 (17) | 106 |
| commons-aft | 109 / 174 (350) | 80k / 136k (300k) | 16.7 / 37.5 (17) | 108 |
| fore-spine | 81 / 119 (350) | 37k / 100k (300k) | 16.7 / 22.1 (17) | 110 |
| fore-corridor | 89 / 165 (350) | 42k / 120k (300k) | 16.6 / 26.7 (17) | 113 |
| fore-corridor-port | 76 / 126 (350) | 24k / 45k (300k) | 16.7 / 19.9 (17) | 115 |
| bridge | 70 / 133 (350) | 23k / 55k (300k) | 16.7 / 19.4 (17) | 117 |
| turret-bay | 64 / 93 (350) | 34k / 42k (300k) | 16.8 / 20.1 (17) | 119 |
| turret | 39 / 40 (350) | 8k / 9k (300k) | 16.7 / 20.3 (17) | 117 |
| port-passage | 76 / 143 (350) | 36k / 84k (300k) | 16.7 / 18.1 (17) | 126 |
| electrical | 49 / 75 (350) | 24k / 48k (300k) | 16.6 / 19.2 (17) | 126 |
| aft-spine | 81 / 147 (350) | 42k / 86k (300k) | 16.7 / 20.3 (17) | 126 |
| cargo | 86 / 163 (350) | 66k / 97k (300k) | 16.6 / 18.4 (17) | 126 |
| port-engine | 68 / 102 (350) | 40k / 78k (300k) | 16.9 / 37.4 (17) | 126 |
| stbd-engine | 67 / 103 (350) | 39k / 79k (300k) | 16.7 / 18.0 (17) | 126 |
| port-link | 50 / 72 (350) | 24k / 49k (300k) | 16.8 / 18.6 (17) | 126 |
| stbd-link | 52 / 70 (350) | 25k / 50k (300k) | 16.6 / 19.5 (17) | 126 |
| drive-core | 86 / 153 (350) | 61k / 121k (300k) | 16.7 / 18.6 (17) | 126 |
| outro | 31 / 31 (160) | 59k / 59k (300k) | 16.6 / 25.5 (17) | 101 |

- Every view is inside both budgets. The closest is the middle of the Commons at a peak of 347
  calls of 350: from there four doorways and the gallery are in view at once.
- **Frame time:** p50 is the display's 16.6 to 16.9 ms everywhere. p95 is over the 17 ms target
  in every view, as it has been in every sweep by this tool at vsync (2026-12-05 table below);
  an earlier sweep of the same views with nothing else running gave p95 17.2 to 22.7 ms and one
  250 ms hitch in the Watch Room [sourced: the sweep before the door merges, 2026-12-09].
- **Programs** end at 126 with the whole ship visited; the one-cabin game ended at 128 on Quality
  (Pilot room, table below). No shader was written for the ship.

**Performance, every view**, Chrome's processor throttle at 6× from before the page loads, nothing
else running on the machine, the final build (budgets 150 calls and 150k triangles; over is bold):

| View | Draw calls avg / peak (budget) | Triangles avg / peak (budget) | p50 / p95 ms (target) | Programs |
|---|---|---|---|---|
| watch-dark | 120 / 145 (150) | 148k / **179k** (150k) | **40.5** / 72.3 (33) | 70 |
| watch | 119 / 144 (150) | 148k / **172k** (150k) | **34.8** / 65.5 (33) | 88 |
| watch-pass | 105 / **170** (150) | 95k / **179k** (150k) | 20.1 / 42.4 (33) | 110 |
| commons-dark | 74 / 145 (150) | 55k / 78k (150k) | **35.2** / 58.4 (33) | 101 |
| commons-entry | 89 / **184** (150) | 80k / **185k** (150k) | **41.1** / 74.9 (33) | 110 |
| commons-middle | 77 / **171** (150) | 57k / 78k (150k) | **33.7** / 53.6 (33) | 110 |
| commons-aft | 87 / 128 (150) | 65k / 108k (150k) | **37.7** / 65.3 (33) | 110 |
| fore-spine | 58 / 84 (150) | 30k / 80k (150k) | 22.7 / 48.7 (33) | 110 |
| fore-corridor | 69 / 134 (150) | 30k / 75k (150k) | 32.2 / 46.2 (33) | 110 |
| fore-corridor-port | 61 / 111 (150) | 19k / 35k (150k) | **34.0** / 54.7 (33) | 110 |
| bridge | 50 / 97 (150) | 22k / 52k (150k) | 24.0 / 35.6 (33) | 110 |
| turret-bay | 48 / 78 (150) | 24k / 32k (150k) | 19.5 / 36.6 (33) | 110 |
| turret | 26 / 28 (150) | 8k / 10k (150k) | 16.6 / 23.9 (33) | 101 |
| port-passage | 51 / 117 (150) | 26k / 72k (150k) | 25.9 / 41.5 (33) | 110 |
| electrical | 32 / 50 (150) | 24k / 47k (150k) | 21.2 / 39.7 (33) | 110 |
| aft-spine | 58 / 105 (150) | 37k / 58k (150k) | 31.1 / 48.1 (33) | 110 |
| cargo | 61 / 106 (150) | 63k / 91k (150k) | 21.9 / 45.3 (33) | 110 |
| port-engine | 45 / 79 (150) | 33k / 59k (150k) | 16.9 / 25.3 (33) | 110 |
| stbd-engine | 48 / 79 (150) | 34k / 59k (150k) | 20.1 / 40.6 (33) | 110 |
| port-link | 36 / 54 (150) | 23k / 49k (150k) | 17.6 / 35.5 (33) | 110 |
| stbd-link | 37 / 56 (150) | 23k / 50k (150k) | 23.3 / 35.9 (33) | 110 |
| drive-core | 68 / 125 (150) | 60k / 119k (150k) | 30.2 / 41.1 (33) | 110 |
| outro | 20 / 21 (80) | 57k / 59k (150k) | 16.6 / 20.7 (33) | 107 |

- **Before** (same tool's probe, before any change): the Watch Room 152 calls and 160k triangles,
  the middle of the Commons 334 calls and 210k [sourced: `tools/ship-probe.mjs`, 2026-12-09].
  The Performance tier has no ambient shadowing, so the first change above gave it nothing; its
  gain is the sight culling, and on this tier sight now goes three openings deep and an opening
  must fill 2 degrees of the view to pass it on (`REACH.low`, `zoneSight.ts`).
- **Five views are still over a budget, and every one of them has the Watch Room in it.** The
  Watch Room is the old cabin: about 120 calls and 148k triangles by itself on this tier, which
  was the whole budget when it was the whole game (2026-12-05 table below: 108 to 127 calls, 135k
  to 147k). Turning in it peaks at 172k to 179k triangles; looking into it from its passage or
  from the Commons adds the passage or the Commons on top (170 to 184 calls, 179k to 185k). The
  rest of the ship, eighteen views, is inside both budgets on this tier, most at half.
- Getting the last five under means a lighter Watch Room on this tier (a simplified copy of its
  props, or an atlas for its 130-odd one-off materials). That is not done: it is the room the
  brief said to keep as it is, and removing things from it to pass was ruled out.
- **Frame time** at 6×: p50 is over the 33 ms target in the Watch Room (35 to 41 ms; it was 34 ms
  in the one-cabin game by this measure), on entering the Commons (41 ms) and at its aft end
  (38 ms), and within about 2 ms of it at the Commons' middle and one end of the fore corridor;
  everywhere else it is under. This throttle stands in for a slow laptop and is not one
  (2026-09-27 entry below).

**Balanced (the middle tier), every view**, nothing else running, no throttle. The brief gives
this tier no budget; the tool holds it to Quality's 350 calls and 300k triangles, and every view
is inside both (the closest again the middle of the Commons, a peak of 334 calls). p50 is 16.6 to
16.9 ms everywhere, p95 18.6 to 23.4 ms.

| View | Draw calls avg / peak | Triangles avg / peak | p50 / p95 ms |
|---|---|---|---|
| watch-dark | 136 / 159 | 147k / 176k | 16.7 / 18.6 |
| watch | 135 / 162 | 146k / 172k | 16.7 / 19.5 |
| watch-pass | 119 / 197 | 101k / 179k | 16.7 / 19.4 |
| commons-dark | 129 / 307 | 106k / 199k | 16.7 / 20.4 |
| commons-entry | 112 / 212 | 95k / 185k | 16.8 / 19.5 |
| commons-middle | 136 / 334 | 108k / 208k | 16.6 / 19.2 |
| commons-aft | 101 / 161 | 77k / 136k | 16.7 / 19.9 |
| fore-spine | 69 / 106 | 42k / 100k | 16.8 / 19.9 |
| fore-corridor | 79 / 152 | 45k / 120k | 16.9 / 22.7 |
| fore-corridor-port | 63 / 112 | 24k / 45k | 16.8 / 22.2 |
| bridge | 57 / 120 | 23k / 55k | 16.8 / 22.6 |
| turret-bay | 52 / 89 | 35k / 68k | 16.8 / 21.6 |
| turret | 27 / 29 | 9k / 10k | 16.7 / 21.4 |
| port-passage | 64 / 130 | 36k / 104k | 16.8 / 22.8 |
| electrical | 36 / 62 | 24k / 48k | 16.6 / 22.5 |
| aft-spine | 68 / 152 | 41k / 89k | 16.6 / 22.9 |
| cargo | 75 / 172 | 67k / 124k | 16.8 / 21.5 |
| port-engine | 53 / 89 | 39k / 78k | 16.8 / 21.4 |
| stbd-engine | 54 / 92 | 40k / 86k | 16.6 / 22.4 |
| port-link | 37 / 65 | 23k / 52k | 16.9 / 23.4 |
| stbd-link | 39 / 76 | 25k / 75k | 16.9 / 21.9 |
| drive-core | 73 / 164 | 61k / 151k | 16.9 / 21.9 |
| outro | 20 / 22 | 56k / 59k | 16.8 / 20.5 |

**Per zone** (`node tools/ship-count.mjs high`, meshes and triangles of each zone's own group
after batching): Watch Room 167 meshes / 142k; watchPass 11 / 0.7k; Commons 26 / 39k; foreSpine 14 / 1.8k;
foreCorridor 28 / 5.2k; Bridge 27 / 8.9k; Turret Bay 34 / 12.8k; portPassage 22 / 2.3k;
Electrical 21 / 7.0k; aftSpine 25 / 2.9k; Cargo Hold 17 / 36k; port engine 18 / 10.6k; starboard
engine 19 / 10.7k; portLink 13 / 2.4k; stbdLink 14 / 3.6k; Drive Core 21 / 20k. The Watch Room is the old cabin and still the heaviest thing
aboard: 132 of its meshes have a material nothing else shares.

**The last shot's build** (`node tools/capture-outro.mjs <dir> --tier high --build 2`, production
build): the exterior is prepared while the player is on the Bridge. Before, 58 frames were drawn
while it prepared and the worst gap between two was 733 ms, with init taking 1142 ms; a profile
put it in the three planet maps painted by `galaxy/outroSystem.ts` in one task. Painted a row at
a time with the pacer between rows: 217 frames, worst gap 16.8 ms, init 3066 ms, ready 3.6 s
after it started (1.7 s before). The shot itself: 589 frames, no one-frame brightness jumps.

**Not done.**
- The Watch Room's 167 meshes were not merged further: most differ by texture, and an atlas for
  them is a job of its own.
- Each kit file brings its own copy of the steel materials, so a zone can hold two meshes of
  "the same" steel: one draw call each that a material dedupe by name would save.
- Nothing here was run on the Intel UHD laptop or a Chromebook.

## 2026-12-05 · The ship redesign (DECISIONS D-44)

Dev PC (RTX 4060), installed Chrome, headless, 1366×768 at device pixel ratio 1, vsync on, with
`tools/perf-wake.mjs`: each view sampled for 6 s while it turns a full circle (the turret and the
last shot play as they are). "Performance 6×" has Chrome's processor throttle at 6× from before
the page loads. Calls and triangles are per frame drawn, average and peak; frame time is the
interval between frames drawn. "Before" is the archived game's cabin (`archive/full-game`),
measured by the same tool with `--legacy`.

| View | Tier | Draw calls avg / peak (budget) | Triangles avg / peak (budget) | p50 / p95 ms (target) | Programs |
|---|---|---|---|---|---|
| Cabin, before the redesign | Performance 6× | 103 / 135 (150) | 144k / 149k (150k) | 34.3 / 49.4 (33) | 63 |
| Cabin, lights out | Performance 6× | 109 / 138 (150) | 135k / 142k (150k) | 34.0 / 48.9 (33) | 76 |
| Cabin, lit, doors shut | Performance 6× | 108 / 136 (150) | 135k / 142k (150k) | 33.8 / 48.6 (33) | 87 |
| Cabin, both rooms open | Performance 6× | 127 / **159** (150) | 147k / **162k** (150k) | 35.1 / 55.2 (33) | 102 |
| Gunner room | Performance 6× | 73 / **187** (150) | 70k / **164k** (150k) | 34.2 / 59.9 (33) | 102 |
| Turret, Clearance running | Performance 6× | 23 / 25 (150) | 7k / 8k (150k) | 16.6 / 20.3 (33) | 103 |
| Pilot room | Performance 6× | 55 / **202** (150) | 43k / **204k** (150k) | 29.2 / 60.9 (33) | 110 |
| Last shot, outside | Performance 6× | 15 / 16 (80) | 5k / 6k (150k) | 16.6 / 19.8 (33) | 107 |
| Cabin, before the redesign | Quality | 248 / 328 (350) | 285k / 299k (300k) | 16.6 / 18.3 (17) | 75 |
| Cabin, lights out | Quality | 256 / 328 (350) | 267k / 283k (300k) | 16.7 / 18.9 (17) | 88 |
| Cabin, lit, doors shut | Quality | 254 / 330 (350) | 266k / 284k (300k) | 16.7 / 18.1 (17) | 94 |
| Cabin, both rooms open | Quality | 295 / **359** (350) | 293k / **334k** (300k) | 16.6 / 18.9 (17) | 107 |
| Gunner room | Quality | 199 / **439** (350) | 180k / **346k** (300k) | 16.6 / 18.2 (17) | 106 |
| Turret, Clearance running | Quality | 60 / 63 (350) | 15k / 18k (300k) | 16.7 / 17.6 (17) | 121 |
| Pilot room | Quality | 185 / **425** (350) | 131k / **336k** (300k) | 16.6 / 18.0 (17) | 128 |
| Last shot, outside | Quality | 25 / 26 (160) | 5k / 6k (300k) | 16.7 / 17.2 (17) | 125 |

What the table says:
- **The cabin is where it was.** Fewer triangles than before (the airlock is gone), the same draw
  calls, the same frame time.
- **The frame-time targets are missed in the cabin, before and after.** At 6× on Performance the
  engine's governor holds the cabin at 30 fps and one frame in twenty takes 49 ms; the archived
  game does the same under this tool. On Quality p95 is 18 to 19 ms against 17, both builds. The
  earlier entries in this log measured the cabin from a still view; turning it is harder.
- **A side room with the cabin in view is over budget** (bold). The rooms are small: the gunner
  room is 33 meshes and 11.7k triangles, the pilot room 25 and 8.8k. The peaks are from inside a
  room looking back through its doorway down the length of the cabin, which puts the whole cabin in
  the frame at once on top of the room.
- **Kept:** drawing a space only when it can be seen (`ShipInteriorScene.cullBySight`): a room from
  inside it or through its open doorway when the doorway is in view, the cabin likewise from a
  room. Average draw calls in the gunner room 98 → 73 and in the pilot room 99 → 55 on Performance.
  It cannot help the peak, where both are in view.
- **Kept:** the turret's parts fused to one mesh per material (`sideRooms.ts`, `fuse`): the turret
  view 28 → 23 draw calls.
- **Not tried:** dropping the cabin's 52 decal and glow overlays while the player is inside a side
  room would bring the peak to about the budget, at the price of them popping back at the doorway.
- **Programs** rose from 63 to 87 with the lit cabin on screen, and to 128 by the end of a Quality
  run. The new ones are the kit props' own materials, the rooms' glass and screens, the rocks, and
  the HUD's arrow. All are compiled behind the ship's loading cover, with the room.
- **Size:** `dist/` 108.6 MB → 17.8 MB; JavaScript 1,696 kB in 34 files → 1,400 kB in 14; CSS
  60.0 kB → 45.3 kB.
- Not measured: an Intel UHD laptop, a Chromebook, Safari.

## Earlier entries

| Change | Scene | Before | After | Result |
|---|---|---|---|---|
| Keep the 16 strongest of the Wren's 41 point lights (8 on Low), scored by intensity × reach² (`ShipInteriorScene.applyLightBudget`) | The Wren, cold boot to intro, 1×, High | 41 lights: 64.8 s | 16 lights: 30.1 s; 8 lights: 22.4 s | **Kept.** Image difference across five views: mean 2.06/255 per pixel, 0.61% of pixels changed by more than 32 levels |
| Same, measured end to end | Cold boot to intro, 6×, Low | 66 560 ms (pre-session build) | 23 278 ms | Kept |
| Vessek point lights 20 → 12 (one light per row of fixtures, fewer emergency lights, no reading lamp) | Vessek | 20 point lights | 12 point lights | **Kept** (Vessek was new this session; no earlier frame-time measurement at 20) |
| Moored hulls outside Vessek's windows 12 → 8 | Vessek, 6×, Low | 26.3 fps, 265 calls, 39 hitches (`diag-low`) | 50.3 fps, 216 calls, 5 hitches (`final-low`) | **Kept** |
| Quality governor sorts its frame window every 30 frames instead of copying and sorting it every frame | All | an array copy + sort per frame | one per 30 frames | **Kept** (removes a per-frame allocation; not separately timed) |
| Per-frame allocations removed: `PlayerController` scratch vectors, `InputManager.consumeMouseDelta` shared object | All, during play | ~8 new objects per frame [unsourced — estimate, counted from the code] | 0 | **Kept** (not separately timed) |
| Flatten small props on Low into shared plain materials so batching can merge them | The Wren, Low | 661 draw calls | 637 draw calls | **Reverted:** too small to justify the code |
| Hide transparent overlay planes on Low | The Wren, Low | 70 overlay planes drawn | would remove the window's stars | **Not applied.** Only the 29 grime decals were safe, too small a saving |
| Rebuild the environment map after a GPU context loss | The Wren, after a simulated context loss | screenshot brightness 65.0 before loss, 36.5 after restore | 67.9 after restore | **Kept** |
| `THREE.Clock` → `THREE.Timer`; `PCFSoftShadowMap` → `PCFShadowMap` | All | two console warnings on every load | none | **Kept** (three.js had already been substituting PCF, so shadows look the same) |
| Stop drawing and suspend audio in hidden tabs; pause on focus loss; cap to 30 fps below 20% battery unplugged | All | always drawing, always playing | as described | **Kept** (the battery cap needs a real laptop to verify; see TESTING_ON_A_REAL_CHROMEBOOK.md) |
| Start-up benchmark: 12 hidden frames of the ship behind the loading cover, median of the last 8; step down if over 33 ms (Performance) or over 22 ms from Quality (Balanced) (`Engine.benchmarkScene`) | Simulated Chromebook, 6×, 10 Mbps, Auto | Kethra 26.2 fps, Vessek 22.1 fps (governor kept shadows and MSAA on its way down) | Kethra 35.0 fps, Vessek 46.2 fps | **Kept.** First threshold (16 ms) wrongly moved the RTX 4060 desktop to Balanced; raised to 22 ms, desktop stays on Quality at 60 fps |
| Mid-play downgrades apply their full preset (shadows, anti-aliasing) at the next level change, behind the cover | All, Auto | "automatic Low" kept Quality's shadows and MSAA | same as choosing Performance after one transition | **Kept** |
| The Wren adapts to a benchmark downgrade (8 lights, halved canvases) and is re-warmed behind the cover | The Wren, 6×, Auto | 14.1 fps | 15.3–16.2 fps across two runs | **Kept** (within run-to-run noise; keeps Low meaning Low) |
| Heap measured after a forced GC (`--expose-gc`) | Loop through every level twice | +46% loop to loop without GC (noise) | −4.6% (desktop), −6.5% (Low), −8.1% (Chromebook sim) | Measurement fix; no leak |

## 2026-09-27: on a real Intel UHD laptop

Machine: Intel Core i5-1035G1 with Intel UHD graphics (Ice Lake G1), 16 GB, Chrome through ANGLE
D3D11, 1366×768 at device pixel ratio 1. This is the class of laptop the game has to run on, so the
GPU is real rather than simulated. Two tools, both new: `tools/perf-frames.mjs` (installed Chrome,
vsync off so a frame's interval is its real cost, the camera turning a full circle, a first pass
that includes first-sight costs and a second that is steady state, GPU timer queries) and
`tools/perf-ab.mjs`, which measures four fixed views and alternates the two versions to cancel the
laptop's thermal drift. "Frame ms" is the mean over the four views unless noted. Differences under
~5% are noise.

| Change | Scene | Before | After | Result |
|---|---|---|---|---|
| Skip the lighting maths for point and spot lights that can't reach the pixel (`src/core/shaderPatches.ts`) | The Wren, Performance | 30.5 ms | 23.8 ms (with the two rows below) | **Kept.** Image identical: 0.03/255 mean against a 0.02/255 noise floor |
| Canvas created without MSAA and depth (the composer does its own) | All | a 4× buffer the final pass never needed (~33 MB) | none | **Kept** |
| Balanced: FXAA instead of 4× MSAA on the composer | The Wren, Balanced | MSAA alone: 72.1 ms → 46.0 ms without it | 77.0 ms → 36.0 ms (with the light skip) | **Kept.** Mean 1.6/255, at edges and fine text |
| Bloom off (test) | The Wren, Balanced | 73.9 ms | 71.8 ms (−2.9%) | Not changed: noise-level |
| Opaque draw order near to far (test) | The Wren, Performance | 32.4 ms | 34.4 ms (+5.9%) | **Rejected:** more program switches cost more than the overdraw saved |
| Opaque draw order grouped by shader program | The Wren, Performance | 22.4 ms; 215 program switches for 520 draws | 20.9 ms (−6.7%); render JavaScript −7.6% | **Kept** |
| Colour grade folded into OutputPass (one full-screen pass, not two) | The Wren, Performance | grade pass 4.3% of the frame | — | **Kept.** Same maths |
| Normal maps off (test) | The Wren, Performance | 22.0 ms | 21.4 ms (−2.8%) | **Rejected:** noise-level, and the surfaces lose their detail |
| Half the point lights (test) | The Wren, Performance | 25.2 ms | 23.2 ms (−8%) | **Rejected:** a visible lighting change for 2 ms |
| Physical glass panes hidden (test) | The Wren, Performance | — | −3.4% | Not changed |
| Batching also takes instanced meshes, and merges inside interaction targets (originals kept on a raycast-only layer) | The Wren, console view | 520 draws, 215 program switches | 377 draws, 84 switches | **Kept.** Image 0.04/255. GPU time in that view barely moved (its cost is per-pixel lighting); render JavaScript fell |
| Static matrices for every mesh outside `noMerge` | The Wren | `updateMatrixWorld` 3% of the main thread | — | **Kept** |
| Warm-up frame draws the whole scene (culling off, hidden meshes shown) | First turn in each scene | worst first-sight frame: Wren 480 ms, Vessek 1,614 ms | 71 ms, 94 ms | **Kept** |
| Scenes await their images (reveal's starfield, sun and planets; Vessek's planet; `applyPbr` maps) | Galaxy reveal, first play | 2.6 s (Performance) to 5.5 s (Balanced) freeze | worst frame 16 ms | **Kept** |
| Kethra's shadow map painted once | Kethra, Balanced | ~170 extra draws and 310k extra triangles a frame | — | **Kept.** The Aiveth's shadows don't follow their breathing |
| Interaction raycast limited to the longest target range, no per-frame arrays; floor raycast reused within a frame; Kethra's per-frame `getObjectByName`; footstep noise buffers; cinematic and trail vectors | All | garbage and repeated searches every frame | none | **Kept** (not separately timed) |
| Title planet turns by transform, not `background-position` | Title screen, 3 s idle | 145 style recalculations, 192 ms of main thread, plus a repaint of the disc and its blurred shadows every frame | 0 recalculations, 7 ms | **Kept.** Screenshots match |
| GPU guess: Intel UHD/HD and ARM → Performance | Auto, first visit, New game → the Wren playable | ~85 s (Balanced built, then rebuilt for Performance at the handover: 31–33 s of it) | ~36 s | **Kept** |
| Benchmark re-measures after a step down; fits render scale on Performance | Auto | one step per boot | as many as needed | **Kept** |
| Steady 30 fps on Performance when a scene averages under ~45 fps, judged per scene | Auto, the Wren | 44–52 fps with dips to ~32 facing the console | 30 fps, worst frame 35 ms | **Kept** |

## 2026-09-29 and 30: the overhaul build, on the same Intel UHD laptop

The overhaul branched before the 2026-09-27 pass and the start-up work (`bacf042`); both were merged
into it by hand (`1dc63ee`), then the live build was profiled end to end. Tools, all new or rebuilt
for the overhaul: `tools/startup-profile.mjs` (title → New game → intro → the Wren, a fresh browser
profile per run), `tools/journey-profile.mjs` (the whole game in the player's order: the reveal and
MG1, First light, the cruise, MG2, Kethra, the docking cruise, Vessek, the ending), `--cold-gpu` on
both (a per-run term appended to every shader, so Intel's own shader cache misses too),
`tools/program-audit.mjs --keys`, `tools/cpu-profile-cut.mjs` (one cut: long tasks by function, and
any program first used on screen with the key fields that separate it from the prepared ones),
`tools/texture-leaks.mjs` (which GPU textures outlive their scene). "Cold" below means both caches
empty. The laptop throttles as it heats (the same intro ran at 57, 41 and 21 fps in three runs one
afternoon), so decisions on frame cost used interleaved A/B in one page.

| Change | Scene | Before | After | Result |
|---|---|---|---|---|
| Canvas atlas pages cropped to what they hold, painted in ordinary memory (`45c948b`) | The Wren, cold, Performance | upload stage 40.5 s; 540 MB of mostly empty 2048² pages | 3.6 s | **Kept.** Same pixels, same draw calls |
| Don't draw a scene a full cover hides (`8af1cf1`) | Intro → the Wren, cold | first draws waited 20.9 s on the GPU behind the finished intro | 0.8 s; intro end → the Wren playable 23.9 s → 3.7 s | **Kept** |
| Failed downloads retried, never cached as failed; a failed transition shows a reload screen (`d4add25`) | Any load | a dropped kit file left a black screen for the session | retried twice; reload offered | **Kept.** `tools/test-load-failure.mjs` 5/5 |
| Reveal and cruise wait for their sun and planet maps (`9ea70b0`) | Reveal, cruise | ~10 maps decoded in cinematic frames | in hand before the warm-up frame | **Kept** |
| Kethra prepares during the cruise (`3bb019e`) | MG2's last shot, cold | held ~18 s for Kethra's compile | done ~22 s into the 47 s cruise at 58.6 fps | **Kept** |
| Vessek built in paced pieces, prepared during the docking cruise | Departure → Vessek playable, cold | 74.2 s (docking title held ~24 s) | 50.1–53.7 s; worst cruise frame 333 → 166 ms | **Kept** (`docs/perf/base-0930`, `fix1-0930`, `final-0930`) |
| Moth hides its body, not its root (its light stays in the count) | Cruise → MG2 cut | 3 programs compiled in the first frame: 468 ms | 33–59 ms | **Kept** |
| Cruise keeps fog (no density in space) and the hull's engine light when the skiff drops in | Kethra cruise, entering the atmosphere | 3 unprepared programs: ~370 ms | worst cruise frame 466 → 133–150 ms | **Kept** |
| Free the replaced scene's textures the next scene doesn't use (`Engine.releaseTextures`) | GPU textures aboard after Kethra and Vessek, Performance | 409 MB (level file textures kept for the session) | 231 MB, the same as at boot; Kethra 144 → 103 MB, Vessek 339 → 224 MB | **Kept.** Returning aboard re-uploads the kit textures the Wren shares (~0.2 s behind the loading bar) |
| `TextureLibrary` maps decoded off the page's thread, capped by the tier | Vessek, Performance | ship_wall at 2048² (64 MB), decoded on the main thread | 1024² | **Kept** |
| Wren built with its batch merge paced (test) | Return aboard, cold | merge 224 ms | 503 ms, return +1 s | **Reverted** for the Wren (Vessek keeps it) |
| Real light loops instead of unrolled copies, everywhere (test) | The Wren's compile behind the intro, cold | 27.4 s | 7.7 s | Compile **kept for the first Wren only**: per frame, 6% slower in the Wren and 11–16% in Kethra (A/B, `gpu` timer queries) |
| Quick lighting programs for the first Wren, upgraded in the background (`QUICK_LIGHTS`, `upgradeQuickLights`) | Intro end → the Wren playable, cold | 6.0 s (compile 27.4 s); click → the Wren 38.0 s | 1.1–1.3 s (compile 7.0–10.1 s); click → the Wren 31.1 s; intro 59.9 fps. Unrolled programs compiled 15–35 s into the tutorial, then swapped with no frame over 67 ms | **Kept** (`start-fix1`, `start-quick`, `final-0930`) |
| The light-reach test without the unrolled copies (test) | The Wren / Kethra, per frame | — | stock three.js is 24% / 62% slower | Confirms the 2026-09-27 patch; kept |
| Spherical-harmonic fit for the environment's diffuse term (test) | The Wren / Kethra | — | 0% / −6% GPU, image unchanged | **Not applied:** no gain where it mattered |
| Same fit for the reflections too (test) | The Wren | — | compile −25% | **Rejected:** flatter metal, brighter ceiling (3.2/255 mean, 8% of pixels over 8 levels) |
| 6 point lights on Performance instead of 8 (test) | The Wren | compile ~805 ms a program | ~709 ms (−12%) | **Rejected:** the console's glow lights go, visibly |
| Post-processing cost (measurement) | The Wren, Performance | the grade, glow and output passes | ~0.5 ms of a 27–41 ms frame | Folding the grade into the output pass again would not help |
| Where the Wren's frame goes (A/B) | The Wren, Performance | — | environment map 16–28%, 85% resolution −24%, point lights 9–17%, spots −7%, directional fills −7%, fog 1%, glow 0% | The frame is per-pixel lighting |
| Governor: 85% resolution before the steady-30 cap, on the bottom tier | The Wren on Auto, vsync on | steady 30 | ~45–56 fps after the lighting upgrade; Vessek 55–60; Kethra's heaviest views still end at a steady 30 | **Kept** |
| Hidden prewarm copy of the tutorial markers in the Wren | First appearance of the markers | 2 programs compiled on screen (~130 ms) | compiled with the room | **Kept** |

## 2026-10-16: the cinematic title screen

Same Intel UHD laptop (i5-1035G1), installed Chrome through ANGLE D3D11, 1366×768, a fresh browser
profile per run, on battery. `tools/title-bench.mjs`: title buttons, the backdrop's first frame,
every frame interval from 3 s after the buttons for 8–10 s, long tasks, then one click. Baseline is
the build before (30fbd3c, a CSS-only title). "A/B" rows alternate the two builds run by run; the
laptop drifts too much between batches to compare them otherwise (`docs/perf/baseline-title`,
`title-v1`, `title-v3`, `title-final`, `*-continue`).

| Change | Measure | Before | After | Result |
|---|---|---|---|---|
| 3D backdrop behind the title (first version) | backdrop first frame; longest task; frames > 50 ms | — | 6.05 s; 1.84 s; 6 | Not good enough: the two noise bakes compiled synchronously (Direct3D: 0.5 s and 1.9 s frozen) |
| Bakes compiled in the background (`compileAsync`), drawn in strips, loop bounds as uniforms, both bakes in parallel, title maps fetched when the menu shows | backdrop first frame; longest task | 6.05 s; 1.84 s | 3.94 s; 447 ms | **Kept** |
| Sine-free hashes in the bake shaders | the nebula | visible blocks (sin() of large arguments under ANGLE/D3D) | smooth | **Kept** |
| Menu opening: opacity and translate only during start-up; no animated blur, stroke draw-on or SVG rotation; ornamental loops start after 3.6–4.5 s; static starfield | engine creation (`boot:engine`), A/B | 340–560 ms (baseline CSS title: 53–68 ms) | 28–307 ms, typically ~150 ms | **Kept.** The rest is the menu's own fade overlapping the engine's creation |
| Hull lights matched to IntroScene's rig, so the title compiles the intro's hull programs | New game → intro on screen, A/B ×3 | 2.28 s median (2.28–3.18) | 1.78 s median (1.73–1.94) | Kept until the ship was taken out of the title (row below) |
| (measurement) Continue → the Wren playable, A/B ×3 | | 11.0 s median | 11.3 s median | Within run-to-run noise |
| (measurement) Title frame pacing once settled | median / p95 frame | 16.7 / 17.0 ms | 16.7 / 17.1–17.4 ms (Performance and Balanced, 1366×768 and 1920×1080) | 60 fps. Quality (4× MSAA, bloom) ~30 fps on this GPU, as in the rest of the game; Auto picks Performance here |
| (measurement) Start-up window | frames > 50 ms; JS heap | 0; 7.8 MB | 2–4 (backdrop warm-up, ship warm-up); 15–16 MB | The menu stays responsive (longest task 236–339 ms). The heap is the backdrop's, freed on leaving |
| The ship taken out of the title (the user's call); no lights, no environment map; rocks with craters, normal-mapped lichen_rock and rims; buttons with static glow filters; frame labels and tagline removed | backdrop first frame; engine creation; New game → intro (A/B ×3); steady frame | 3.94 s; ~150 ms; 1.78 s; 16.7 / 17.1 ms | 2.59–2.85 s; 43–55 ms (baseline 35–46); 1.90 s median (baseline 1.94 in the same batch); 16.6 / 16.8–17.0 ms, no frame over 20 ms | **Kept.** New game is back to the baseline's speed (no hull programs to share). Start-up window: longest task 167–192 ms (baseline 169–198), 1–3 frames over 50 ms, heap 13 MB (baseline 7.8) |
| (measurement) First contentful paint | | 0.9–1.2 s | 1.1–3.3 s | A metric artefact: the menu's text starts at opacity 0 and fades in on the compositor, which Chrome doesn't count until the next main-thread paint. Screenshots show the wordmark at 0.5 s and the whole menu at 1.1 s, as before |

## 2026-10-16, second pass: the title with a ship, and how it arrives

Same laptop and method (cold profile per run, 1366×768, on battery, Auto picks Performance). Baseline
is the live build (9a0fb90, served from `dist`); the branch adds the cruiser, a moon and a third bake.
`tools/title-bench.mjs` rows alternate live and branch run by run (`docs/perf/title-ship/`). The
"arrival" rows count frames over 34 ms from the backdrop's first frame (the 1.2 s dissolve, then
10 s), from a per-frame probe with the engine's own marks.

| Change | Measure | Before | After | Result |
|---|---|---|---|---|
| The backdrop complete from its first frame, one 0.9 s dissolve from the menu's stand-in sky (was eight staggered fades over 2.5 s); the menu in as one piece (was kicker, wordmark, orbit, then buttons by ~1.3 s) | whole menu on screen; ornamental loops | buttons ~1-2 s after load; light sweep, comet and flare loops | menu shows from ~0.4 s, fully in by 0.77-0.91 s; nothing loops | **Kept** |
| Order of what runs while the title waits: environment map after the backdrop is on screen (was alongside it) | the title's bakes; backdrop first frame (A/B ×2) | 0.85-1.0 s; 2.85-3.30 s | 0.42-0.44 s; 2.29-2.43 s | Kept, with the next row |
| ...and the prefetch (the Wren's models and textures) moved after the backdrop too | slow frames in the dissolve | | 5-9 of up to 150 ms (prefetch alone: 5-6; environment map alone: 0-1) | **Not kept**: the arrival stuttered, which reads as lag |
| Prefetch alongside the backdrop's preparation, environment map after it (the final order) | backdrop first frame; slow frames in the dissolve; in the 10 s after | 2.37-2.62 s with neither running | 2.65-2.93 s; 0-1; 1 (100-133 ms, the environment map's last render step) | **Kept** |
| (measurement) Final branch vs live, A/B ×3 | backdrop first frame | 3.00 s median (2.80-3.66) | 2.99 s median (2.51-3.39) | Same, with more in the scene |
| (measurement) | title frames once settled: median fps, p95, share over 20 ms | 59.9-60.2; 17.0-17.1 ms; 0.7-2.7 % | 59.9-60.2; 17.1-17.4 ms; 0.2-0.7 % | Same |
| (measurement) | New game → intro on screen | 2.60 s median (2.57-2.97) | 2.56 s median (2.55-2.85) | Same |
| (measurement) Continue → the Wren playable, A/B ×1 | | 8.8 s | 8.1 s | Within run-to-run noise |
| (measurement) JS heap on the title | | 11-14 MB | 13.5-17.5 MB | The ship's geometry and the moon; freed on leaving |
| (measurement) Scene size | | | ship hull 13.4k triangles, plumes and glows one 88-triangle draw, 19 rocks 5.7k triangles in one draw; 25 programs with the post chain | |

## 2026-10-17: the environment map's frame on the title

Same Intel UHD laptop (i5-1035G1), installed Chrome through ANGLE D3D11, 1366×768, headless, a fresh
browser profile per run. Two boot orders: the live one (9a0fb90: the environment map is made while the
backdrop prepares) and the title branch's (feat/title-reference-ship, 3d02d13: the map once the
backdrop is on screen), built from this branch with only that change to boot.ts. `tools/env-map-frames.mjs`
(new) counts every frame inside the `engine:environment` span, names the generator's step drawn
last before each long one, times each step on the GPU, and hashes the finished map; builds alternate
run by run (`docs/perf/env-loop/`).

| Change | Measure | Before | After | Result |
|---|---|---|---|---|
| (measurement) The frame, title order | frames > 50 ms in the span | one of 83–217 ms in every run (8 of 8), right after the generator's first GGX draw (ggx level 1) | | A Chrome trace: one WebGL command-buffer flush holds the GPU process's main thread, which also draws the page, for 103 ms. That step is 20–34 ms of GPU time (timer queries), and a one-texel GGX draw ahead of the real steps took the whole stall onto itself (100 and 133 ms): a first-draw cost, not GPU load |
| (measurement) Why | the GGX program, alone on a page: link; first draw right after the link reports done, 24–34 ms later, 10 frames later | 0.63–0.96 s; 135–254 ms, ~97 ms, 9–11 ms | | The filter's 256-sample loop has a constant bound and ANGLE gives the HLSL compiler no `[loop]`, so it is unrolled (64 samples: 0.22 s to link). The driver goes on compiling for up to ~0.25 s after `COMPLETION_STATUS_KHR`, and the generator's first GGX draw came 0.12–0.15 s after it |
| The GGX loop bound read from a uniform (`Environment.ts`, keepSampleLoop) | link; first draw at any wait | 0.63–0.96 s; up to 254 ms | 0.08–0.18 s; 10–25 ms | **Kept** |
| (measurement) The map | every value of the 768×1024 half-float map, read back as floats | | 0 of 3,145,728 differ (alone on a page); in the game, one hash in all 32 runs that read it back, both builds, both orders | Identical |
| Same, title order, A/B ×8 (batches of 2, 3, 3) | frames > 50 ms in the span; slowest frame; the span | 26 (1–6 a run); 83–217 ms; 1.8–4.0 s | 0; 33–50 ms (two of 49.8–49.9 ms in the backdrop's first 0.3 s); 0.61–1.05 s | **Kept** |
| Same, live order, A/B ×10 (batches of 3, 4, 3), with a build that makes no map on the title (×4) | frames > 50 ms from the menu to 10 s after the backdrop; the span; map done before the backdrop; backdrop first frame | 51 in 4 runs, 44 in 3; 1.9–3.6 s; 4 of 10; 3.96 s median | 55, 45; 0.97–1.51 s; 10 of 10; 3.77 s median (no map: 60 in 4 runs, 4.05 s) | **Kept.** Here the span overlaps the backdrop's preparation, whose own frames these are: as many without the map |
| (measurement) `tools/title-bench.mjs`, A/B ×3, live order | New game → intro; idle p95; share over 20 ms; frames over 50 ms | 2.65 s median (2.61–2.67); 17.1–17.2 ms; 1.7–3.1 %; 4–6 | 2.64 s (2.53–2.76); 17.1–17.4 ms; 2.5–3.4 %; 5 | Same |
| (measurement) Same, title order | | 3.01 s (2.71–3.12); 33.0–33.2 ms; 5.0–6.4 %; 8–10 | 2.63 s (2.57–2.83); 17.2–17.3 ms; 2.6–3.4 %; 4–5 | Better: the old build ran inside the idle window. Why New game was slower after it was not looked into |
| (measurement) On the live title code (overhaul 3d02d13, the cruiser; the map made once the backdrop is up), the fix ×16 in four batches (×8 against the code unchanged), with no-map controls | the GGX frame; the span; frames > 50 ms in the span | 166–383 ms in 8 of 8 runs; 3.0–4.4 s | none in 16 of 16; 0.64–1.34 s; 0 in 6 of 16 runs, 1–3 in the rest (66–167 ms, at the span's start: the backdrop's own arrival, which the no-map build has too, and in batches run hot the map's six shader compiles overlapping it) | **Kept.** What is left comes from when the map starts, not from the map (`on-3d02d13*`) |
| (experiment) Same code, the map's programs compiled two at a time (prepare.ts pacing) | frames > 50 ms in the span; the span | 0 in 4 runs; 0.68–0.72 s | 1 in 4 runs; 0.81–0.98 s | **Not kept**: no better and slower (one cool batch) |
| (experiment) Same code, the map made alongside the backdrop's preparation again (9a0fb90's order) | map done before the backdrop; frames > 50 ms with the backdrop up during the build; frames > 50 ms over the whole wait; backdrop first frame (A/B ×4 with the map after it and with no map) | after it by design; 4 in 4 runs (1, 0, 0, 3); 37; 3.37 s median | 4 of 4; 0; 33 (no map: 32); 3.43 s (no map: 3.26) | Not applied: boot.ts is the title branch's, and it moved the map after the backdrop because the unrolled compile held the backdrop back, which no longer happens. A follow-up |
| (measurement) Tests | `tools/test-title.mjs`; `tools/smoke.mjs` | | all checks pass; 6 of 6 | |
| On overhaul with the fix merged (ec3f1ad + 25c162e), the map made alongside the backdrop's preparation again (boot.ts: in an idle callback after the prefetch's, 9a0fb90's order), A/B ×12 against the map made once the backdrop is up, with a build that makes no map on the title (rounds 4–11 one run per invocation, run again when another session's browser overlapped; `on-overhaul-order/`) | map done before the backdrop; frames > 50 ms with the backdrop up during the build; frames > 50 ms in the backdrop's first second; over the whole wait; the span | after it by design (0 of 12); 15 in 12 runs (1–3 in 9 of them); 21; 118; 1.05 s median (0.65–1.31) | 12 of 12, 0.77–1.24 s before it; 0; 16 (no map: 13); 119 (no map: 110); 1.39 s (1.14–1.82) | **Kept**: nothing of the map's build lands on the visible backdrop. The span's frames over 50 ms (63 in 12 runs) come while only the menu is up, inside the backdrop's preparation, whose own long frames the no-map build has too (110 over the whole wait against 119) |
| (measurement) Same runs, the backdrop's first frame | median; paired with the map-after build round by round | 4.10 s (3.14–5.22) | 4.33 s (3.33–5.89), no map 3.72 s; +0.28 s median over 12 rounds (−0.17 to +1.22), +0.12 s over rounds 4–11 | The order's cost, ~0.1–0.3 s, inside the run-to-run spread: the map-after and no-map builds, the same code until the backdrop, differ by −0.43 to +0.89 s (median +0.06) |
| (measurement) `tools/title-bench.mjs`, A/B ×6 (pairs in alternating order), map after the backdrop vs alongside its preparation (`bench-overhaul-*`) | New game → intro; idle p95; share over 20 ms; frames over 50 ms; backdrop first frame | 2.81 s median (2.58–3.04); 17.1–17.5 ms; 2.1 % (1.1–3.4); 2–6; 4.12 s (3.99–5.33) | 2.90 s (2.60–3.31; paired −0.34 to +0.72, median +0.06); 17.1–17.4 ms; 0.6 % (0.5–3.3); 2–3; 4.31 s (4.14–5.12; paired median +0.12) | Same click; a smoother idle title, since the map no longer builds in the idle window |
| (measurement) Tests, the new order | `tools/test-title.mjs`; `tools/smoke.mjs`; a rebuild from the committed source | | 39 of 39 pass; 6 of 6; byte-identical to the build measured | |

## 2026-10-19: the title's capital ship

Same Intel UHD laptop, installed Chrome through ANGLE D3D11, 1366×768, headless, a fresh profile per
run, on mains power. Baseline is the live build (cd1bb1c, the cruiser); the branch replaces the ship
and nothing else. `tools/title-bench.mjs` rows alternate live and branch run by run
(`docs/perf/capital-ship/`).

| Change | Measure | Before | After | Result |
|---|---|---|---|---|
| The capital ship replaces the cruiser: 41k triangles (was 13.4k) built in ~11 paced chunks, a 1024×512 markings sheet painted at load, a 58-triangle alpha-blended markings draw, 20 small boosters (plumes and glows one 440-triangle draw) | title frames once settled: median fps, p95, share over 20 ms, frames over 50 ms | 59.9-60.2; 16.9-17.0 ms; 0-0.2 %; 0 | 60.2; 16.9-17.0 ms; 0 %; 0 | **Kept.** Same |
| (measurement) | backdrop first frame | 2.97 s median (2.80-3.16) | 3.02 s median (2.91-3.02) | +0.05 s here; +0.09 and ~+0.1-0.15 s in two earlier batches of 3+3 |
| (measurement) The ship's build on the main thread (dev build, three cold loads) | longest chunk between frames | | 12-19 ms; ~75 ms in all | Each chunk yields a frame |
| (measurement) JS heap 6 s after the backdrop, after a forced garbage collection (`--js-flags=--expose-gc`), ×2 each | used heap | 11.3-11.4 MB | 13.4-13.5 MB | +2 MB, the ship's geometry. The bench's 39-42 MB readings (live 14-19) are the build's garbage before a collection |
| (measurement) Tests | `tools/test-title.mjs`; `tools/smoke.mjs` | | 41 of 41 pass; 6 of 6 | |

## 2026-12-06 · npm run perf, "baseline"

`tools/perf-suite.mjs` against http://127.0.0.1:4194/kethra-adventure/, 1 playthrough(s) per profile, cold browser profile, headless Chrome on this machine's GPU (ANGLE D3D11). Raw data: `reports/perf/2026-12-06/`.

How to read the baseline (KETHRA_PERFORMANCE_PROMPT.md §3):
- **Machine:** Intel Core i5-1035G1 with Intel UHD (Ice Lake G1), 16 GB, on mains power: the
  "old or cheap laptop" class itself. ANGLE D3D11, vsync off (frame time = real cost).
- **The Low profile (6× CPU) is harsher here than a real Chromebook.** The brief's 6× assumes a fast
  desktop processor; this laptop's is already slow, so 6× on it is roughly twice as slow as a
  Celeron N4020. Auto (4×) is closer to a school Chromebook.
- **The High profile can only be judged for hitches and compiles on this machine.** At 1920×1080 on
  High, Intel UHD is GPU-bound at 4–10 fps in the cabin. That is not a tier this laptop would ever
  get (Auto picks Low here), and the ~300 ms "long tasks" in its rows are the main thread waiting on
  the GPU. Its frame-time targets need the team's RTX 4060 PC.
- **"Back to title" reloads the page**, so memory cannot grow across playthroughs: heap at the title
  is 15–17 MB before a run and 20–21 MB on the reloaded title after it.
- The flow test's 3:00–4:30 check fails on every throttled run: the run is slower than real time.
  Every other check passed (except one High run, where the end card's button sat under the title's
  fallback for 30 s).

### Top causes of slow frames and hitches, ranked by cost (before any change)

Measured with the probe's hitch attributor (each frame over 50 ms with the shader work, texture
uploads, long tasks and game spans in it), `tools/perf-cpu-frame.mjs` and `tools/perf-panel-open.mjs`.

| # | Cause | Where | Cost |
|---|---|---|---|
| 1 | Main-thread cost of the cabin's draw calls (three.js `setProgram`, uniform uploads, `renderBufferDirect`, ~125 draws on Low) | every cabin beat | median 90–105 ms at 4×, 130–190 ms at 6×. Unthrottled: 57 fps, main thread 65% idle (GPU-bound) |
| 2 | Ship build steps run as single main-thread pieces during the cold open (`ship:batch`, `walls`/`aftWall`, `console`, `starfieldWindow`) | cold open (the intro's held opening shot) | 2–13 s frames at 6×, 0.8–1.8 s at 1× |
| 3 | First open of a puzzle panel: Chrome's GPU rasteriser builds its shaders for the panel's gradients and patterns, then the panel's DOM and style | Relink, Bypass A, Bypass B | 0.4 + 1.35 s (Relink) and 0.4 + 0.77 s (Bypass) at 1×; 3.2 + 1.1 + 1.7 s at 4×. A second open: under 0.1 s |
| 4 | The background lighting upgrade (quick → unrolled light loops) compiling ~25 programs while the player is in the cabin | Relink → door A | 70–80 s of background compiling at 4–6×; frames of 0.4–1.2 s overlap it |
| 5 | The intro's programs compiled in one frame after the black hole (under the void) | black hole → cold open | 10–13 s on High at 1080p, 1.7 s on Low |
| 6 | The outro's preparation (compile + uploads) while door B opens | door B opening, pilot room | 0.5–0.65 s frames |
| 7 | The room reveal when door A opens (a 0.6 s long task at 6×) | door A opening | 0.3–0.6 s |
| 8 | The handover's warm-up and first draws as the cabin appears | wake | 0.44 s (Low), 1.9–2.5 s (High) |
| 9 | Title warm-up and first draws on the reloaded title | return to title | 0.4–0.7 s (behind the reload) |
| 10 | Programs first used when the side rooms are seen through their doors (room kits: `MI_Trim_*`, `M_Decal_Screen`, `M_Black`) | turret room walk, sit glide | single frames of 0.1–0.2 s |

Already within budget on Low: draw calls (peak 174 against 150 only through the doorways), triangles,
heap, GPU memory, and Clearance (19 ms median at 4×, 10 draw calls).

### low (flow test: 1 check(s) failed)

| Beat | s | median | p95 | p99 | max | >33 | >50 | >100 | calls avg/peak | tris k avg/peak | new progs | uploads |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| boot | 29.5 | 7.5 | **268.8** | **796.7** | 1968 | 134 | **120** | 90 | 0/26 | 0/1 | 70 | 43 |
| black hole | 13.7 | **49.5** | **196.4** | **1011.1** | 1756 | 95 | **76** | 47 | 27/53 | 106/**212** | 5 | 0 |
| cold open | 87.6 | 20.9 | **153.6** | **902.1** | 13182 | 322 | **187** | 93 | 16/31 | 5/55 | 58 | 173 |
| wake | 9.9 | **131.4** | **296.4** | **441.5** | 442 | 58 | **56** | 49 | 106/**170** | 120/143 | 3 | 1 |
| walk to console | 6.9 | **190.7** | **400.9** | **419.6** | 420 | 34 | **32** | 32 | 129/134 | 137/141 | 3 | 0 |
| Relink | 44.7 | **22.1** | **64.1** | **90.7** | 1185 | 341 | **146** | 11 | 0/128 | 0/141 | 23 | 0 |
| lights return | 8.1 | **167.9** | **293.7** | **450.6** | 451 | 43 | **43** | 42 | 124/126 | 141/141 | 3 | 0 |
| door A locked | 19.1 | **108.2** | **246** | **374** | 757 | 144 | **134** | 88 | 87/125 | 120/**173** | 6 | 0 |
| Bypass A | 26.8 | **23** | **55.4** | **73.6** | 1450 | 294 | **65** | 3 | 0/62 | 0/105 | 0 | 0 |
| door A opening | 18.9 | **76.5** | **173.9** | **250.2** | 607 | 171 | **156** | 80 | 67/**154** | 93/**161** | 0 | 0 |
| turret room walk | 19.9 | **119.3** | **202.6** | **241** | 254 | 159 | **152** | 104 | 104/**153** | 123/**161** | 0 | 0 |
| sit glide | 2.1 | **54.1** | **181.3** | **187.2** | 187 | 28 | **18** | 3 | 28/31 | 21/21 | 0 | 0 |
| Clearance | 40.1 | **41** | **87.5** | **104.2** | 174 | 586 | **307** | 17 | 23/25 | 7/9 | 0 | 0 |
| stand up | 4.2 | **57.5** | **193.3** | **253.3** | 253 | 47 | **35** | 9 | 41/**174** | 26/**151** | 0 | 0 |
| door B | 23.3 | **99.1** | **215.1** | **303.7** | 408 | 201 | **184** | 103 | 104/**174** | 128/149 | 0 | 0 |
| Bypass B | 30.6 | 18.9 | **79.6** | **201.6** | 452 | 277 | **120** | 33 | 0/62 | 0/105 | 0 | 0 |
| door B opening | 4.2 | 10.3 | **184.6** | **647.9** | 648 | 26 | **16** | 12 | 13/85 | 18/114 | 5 | 3 |
| pilot room | 10.6 | **91.7** | **182.7** | **230.2** | 274 | 100 | **89** | 49 | 83/145 | 99/145 | 2 | 4 |
| log and helm | 5.5 | **41.5** | **84.9** | **101.1** | 110 | 80 | **43** | 2 | 19/23 | 5/6 | 0 | 9 |
| outro | 5.7 | 19.4 | **50.1** | **72.1** | 257 | 57 | **12** | 1 | 12/30 | 4/6 | 0 | 0 |
| end card | 4.1 | **33.7** | **86.9** | **125.4** | 210 | 52 | **24** | 3 | 15/16 | 5/6 | 0 | 0 |
| return to title | 2.3 | **43.3** | **106** | **435.5** | 436 | 28 | **14** | 4 | 27/53 | 108/**212** | 4 | 0 |

Programs in all: 182; compiled after the black hole started: **152**; textures uploaded after it: **195**; frames over 100 ms after the title's first frame: **827**; longest stall: 13182 ms; heap per playthrough (MB): 15 → 21; engine at the end: {"tier":"low","auto":true,"renderScale":1,"capped":false,"benchmarkMs":null}.

### auto (flow test: 1 check(s) failed)

| Beat | s | median | p95 | p99 | max | >33 | >50 | >100 | calls avg/peak | tris k avg/peak | new progs | uploads |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| boot | 22.8 | **27** | **228.7** | **1286.9** | 1979 | 115 | **91** | 68 | 0/27 | 0/1 | 70 | 43 |
| title | 2.3 | **32.5** | **83.8** | **530.5** | 531 | 26 | **9** | 1 | 26/53 | 108/**212** | 4 | 0 |
| black hole | 9.3 | **53.2** | **108.9** | **148.9** | 841 | 117 | **80** | 11 | 27/28 | 105/106 | 1 | 0 |
| cold open | 64.5 | **38.7** | **139** | **1504.4** | 7236 | 429 | **226** | 66 | 25/**426** | 14/**426** | 58 | 173 |
| wake | 6.7 | **90.9** | **158.4** | **433.6** | 434 | 67 | **61** | 28 | 124/**167** | 141/143 | 2 | 1 |
| walk to console | 5.8 | **105.4** | **155.9** | **262** | 262 | 57 | **54** | 30 | 132/134 | 141/141 | 3 | 0 |
| Relink | 43.8 | 18.4 | 31.9 | **48.8** | 549 | 73 | **22** | 1 | 0/127 | 0/141 | 25 | 0 |
| lights return | 5.5 | **98.4** | **183.6** | **511** | 511 | 49 | **46** | 22 | 124/131 | 141/141 | 2 | 0 |
| door A locked | 14 | **74** | **134.5** | **165.1** | 195 | 164 | **146** | 39 | 90/132 | 119/**174** | 6 | 0 |
| Bypass A | 26.2 | 14.7 | **42.6** | **60.4** | 968 | 174 | **28** | 1 | 0/64 | 0/105 | 0 | 0 |
| door A opening | 13.7 | **31.7** | **107.2** | **150** | 336 | 159 | **120** | 21 | 48/150 | 69/**160** | 0 | 0 |
| turret room walk | 9.5 | **66.3** | **124.6** | **191.9** | 195 | 113 | **92** | 26 | 87/**152** | 108/**162** | 0 | 0 |
| sit glide | 1.9 | 19.1 | **46.9** | **71.1** | 71 | 14 | **3** | 0 | 13/31 | 10/21 | 0 | 0 |
| Clearance | 40.2 | 19.2 | **42.7** | **67.1** | 87 | 172 | **57** | 0 | 10/25 | 3/9 | 0 | 0 |
| stand up | 3.7 | 18.3 | **88.7** | **132.3** | 163 | 28 | **16** | 6 | 18/**174** | 12/**151** | 0 | 0 |
| door B | 19.9 | **65.2** | **138.9** | **207.3** | 209 | 217 | **177** | 62 | 92/**174** | 111/149 | 0 | 0 |
| Bypass B | 30.5 | 15.1 | **33.3** | **46.1** | 496 | 91 | **12** | 2 | 0/64 | 0/105 | 0 | 0 |
| door B opening | 3.3 | 4.2 | **90.1** | **463.4** | 478 | 17 | **15** | 7 | 7/87 | 9/114 | 4 | 3 |
| pilot room | 9.8 | **66.4** | **146.3** | **161.5** | 170 | 116 | **98** | 26 | 82/145 | 101/145 | 3 | 4 |
| log and helm | 5.4 | 19.4 | **43.2** | **69.6** | 111 | 23 | **11** | 1 | 9/23 | 3/6 | 0 | 9 |
| outro | 5.6 | 12.1 | **41.4** | **68** | 166 | 39 | **7** | 1 | 12/30 | 3/6 | 0 | 0 |
| end card | 3.9 | 12 | **33.4** | **90.9** | 102 | 15 | **7** | 1 | 6/16 | 2/6 | 0 | 0 |
| return to title | 4.4 | **27** | **62.5** | **91.9** | 387 | 57 | **17** | 1 | 26/53 | 107/**212** | 4 | 0 |

Programs in all: 182; compiled after the black hole started: **148**; textures uploaded after it: **195**; frames over 100 ms after the title's first frame: **384**; longest stall: 7236 ms; heap per playthrough (MB): 16 → 20; engine at the end: {"tier":"low","auto":true,"renderScale":1,"capped":false,"benchmarkMs":null}.

### high (flow test: 1 check(s) failed)

| Beat | s | median | p95 | p99 | max | >33 | >50 | >100 | calls avg/peak | tris k avg/peak | new progs | uploads |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| boot | 19.1 | 1.5 | **26.1** | **67.9** | 6970 | 30 | **19** | 10 | 0/37 | 0/156 | 70 | 43 |
| title | 29.8 | 8.2 | **37.9** | **60.2** | 683 | 183 | **40** | 12 | 27/63 | 112/**311** | 15 | 1 |
| black hole | 26.8 | **51.7** | **160.5** | **1261.5** | 13280 | 137 | **96** | 38 | 37/38 | 156/156 | 1 | 0 |
| cold open | 78.7 | 2.2 | **29.4** | **89** | 6408 | 308 | **167** | 53 | 4/41 | 1/46 | 59 | 173 |
| wake | 13.5 | **150.9** | **354.2** | **1812.9** | 1813 | 53 | **52** | 52 | 292/**554** | 281/**482** | 12 | 3 |
| walk to console | 8.6 | **228.2** | **441.1** | **490.2** | 490 | 35 | **34** | 34 | 316/322 | 282/282 | 1 | 0 |
| Relink | 43.6 | 2 | 5.6 | **120.4** | 4536 | 118 | **113** | 110 | 0/302 | 0/282 | 4 | 0 |
| lights return | 16.7 | **175.8** | **553** | **4136.4** | 4136 | 40 | **38** | 37 | 294/296 | 281/282 | 2 | 0 |
| door A locked | 23.9 | **136.3** | **361** | **569.4** | 606 | 126 | **118** | 96 | 199/296 | 234/274 | 2 | 0 |
| Bypass A | 30.4 | 4.4 | 9.6 | 16.7 | 5186 | 6 | **4** | 2 | 0/142 | 0/206 | 3 | 0 |
| door A opening | 34.5 | 4.6 | **284.1** | **567.7** | 985 | 157 | **146** | 116 | 70/**383** | 85/**342** | 3 | 0 |
| turret room walk | 36.2 | **90.9** | **308.6** | **498.8** | 786 | 210 | **186** | 132 | 215/**367** | 237/**344** | 3 | 0 |
| sit glide | 2.6 | **29.2** | **155.5** | **284.7** | 285 | 20 | **19** | 13 | 69/74 | 61/62 | 0 | 0 |
| Clearance | 40.4 | **96.2** | **203.6** | **568.2** | 1992 | 306 | **259** | 173 | 59/63 | 15/18 | 2 | 0 |
| stand up | 9.6 | **107.7** | **849.2** | **2098.9** | 2099 | 38 | **32** | 22 | 116/**415** | 64/**303** | 0 | 0 |
| door B | 32.1 | **114.7** | **251.8** | **564.8** | 1965 | 211 | **197** | 155 | 220/**415** | 240/298 | 3 | 0 |
| Bypass B | 30.4 | 4.3 | 10.2 | 18.2 | 1292 | 13 | **8** | 5 | 0/146 | 0/206 | 3 | 0 |
| door B opening | 3.1 | 1.2 | 15.7 | **112** | 298 | 12 | **11** | 6 | 15/195 | 17/225 | 2 | 3 |
| pilot room | 16.7 | **114.5** | **328.4** | **376.4** | 384 | 100 | **89** | 68 | 197/335 | 193/284 | 2 | 0 |
| log and helm | 44.5 | **41.9** | **154.4** | **282.2** | 702 | 442 | **313** | 137 | 38/60 | 2/12 | 7 | 13 |
| outro | 6 | **42.3** | **102.5** | **140.4** | 490 | 69 | **47** | 6 | 21/73 | 3/12 | 0 | 0 |
| end card | 9.2 | **25.1** | **167.2** | **861.4** | 1236 | 52 | **28** | 14 | 19/26 | 4/6 | 0 | 0 |

Programs in all: 194; compiled after the black hole started: **154**; textures uploaded after it: **197**; frames over 100 ms after the title's first frame: **1270**; longest stall: 13280 ms; heap per playthrough (MB): 17; engine at the end: {"tier":"low","auto":true,"renderScale":1,"capped":false,"benchmarkMs":null}.

## 2026-12-06 · npm run perf, "final"

`tools/perf-suite.mjs` against http://127.0.0.1:4194/kethra-adventure/, 1 playthrough(s) per profile, cold browser profile, headless Chrome on this machine's GPU (ANGLE D3D11). Raw data: `reports/perf/2026-12-06/`.

### low (flow test: 1 check(s) failed)

| Beat | s | median | p95 | p99 | max | >33 | >50 | >100 | calls avg/peak | tris k avg/peak | new progs | uploads |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| boot | 23.5 | **32.3** | **287.5** | **940.6** | 2197 | 110 | **101** | 80 | 0/28 | 0/1 | 70 | 43 |
| title | 2.1 | **41.6** | **124.6** | **609.3** | 609 | 22 | **12** | 2 | 27/53 | 109/**212** | 4 | 0 |
| black hole | 10.8 | **81.8** | **148.6** | **179** | 1873 | 99 | **85** | 34 | 27/28 | 105/106 | 1 | 0 |
| cold open | 64.9 | **44.5** | **148.6** | **2478.8** | 9066 | 370 | **209** | 43 | 17/41 | 6/61 | 58 | 173 |
| wake | 13.2 | **131.1** | **262.9** | **3545.9** | 3546 | 62 | **61** | 50 | 117/**184** | 132/148 | 6 | 1 |
| walk to console | 7.5 | **149.1** | **320.3** | **514.9** | 515 | 44 | **41** | 32 | 132/134 | 141/141 | 3 | 0 |
| Relink | 45.3 | **32.3** | **150.1** | **341.9** | 1226 | 409 | **271** | 100 | 0/128 | 0/141 | 29 | 0 |
| lights return | 13.7 | **300.6** | **517.4** | **560.6** | 561 | 42 | **42** | 40 | 124/126 | 141/141 | 0 | 0 |
| door A locked | 17.2 | **72.1** | **245.7** | **443** | 454 | 161 | **146** | 59 | 85/126 | 122/137 | 0 | 0 |
| Bypass A | 25.7 | 21.8 | **56.7** | **86** | 569 | 285 | **84** | 4 | 0/62 | 0/105 | 0 | 0 |
| door A opening | 18.6 | **71.5** | **189** | **266.7** | 577 | 170 | **142** | 77 | 68/**160** | 95/**162** | 0 | 0 |
| turret room walk | 11.4 | **91.6** | **175.9** | **235.9** | 240 | 109 | **98** | 55 | 94/150 | 115/**162** | 0 | 0 |
| sit glide | 2 | **40.6** | **96.8** | **197.3** | 197 | 26 | **15** | 2 | 28/31 | 21/21 | 0 | 0 |
| Clearance | 40.3 | **44.9** | **99.1** | **132** | 206 | 555 | **360** | 40 | 23/25 | 7/9 | 0 | 0 |
| stand up | 4.5 | **44** | **207.2** | **298.3** | 298 | 43 | **25** | 14 | 44/**174** | 32/**152** | 0 | 0 |
| door B | 22.6 | **101.7** | **201.7** | **240.9** | 293 | 189 | **181** | 107 | 105/**174** | 128/149 | 0 | 0 |
| Bypass B | 30.5 | **25.3** | **88.9** | **126.2** | 496 | 351 | **184** | 23 | 0/60 | 0/104 | 0 | 0 |
| door B opening | 5 | **42** | **304** | **1185.5** | 1186 | 24 | **23** | 12 | 22/83 | 31/113 | 5 | 3 |
| pilot room | 13.1 | **90.3** | **248.3** | **300.6** | 321 | 96 | **91** | 59 | 73/146 | 84/145 | 2 | 4 |
| log and helm | 7.7 | **49.3** | **281.9** | **336.2** | 361 | 60 | **53** | 26 | 19/23 | 6/6 | 0 | 9 |
| outro | 5.9 | **27.1** | **53.7** | **126.5** | 426 | 62 | **13** | 3 | 13/30 | 4/6 | 0 | 0 |
| end card | 4.4 | **36.5** | **81.8** | **217.8** | 352 | 63 | **16** | 3 | 15/16 | 5/6 | 0 | 0 |
| return to title | 3.1 | 13.6 | **109.1** | **379.2** | 379 | 27 | **17** | 5 | 26/53 | 107/**212** | 4 | 0 |

Programs in all: 182; compiled after the black hole started: **148**; textures uploaded after it: **195**; frames over 100 ms after the title's first frame: **823**; longest stall: 9066 ms; heap per playthrough (MB): 15 → 22; engine at the end: {"tier":"low","auto":true,"renderScale":1,"capped":false,"benchmarkMs":null}.

### auto (flow test: 1 check(s) failed)

| Beat | s | median | p95 | p99 | max | >33 | >50 | >100 | calls avg/peak | tris k avg/peak | new progs | uploads |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| boot | 19.8 | 19 | **191.9** | **1003.1** | 1733 | 95 | **77** | 54 | 0/26 | 0/1 | 70 | 43 |
| title | 3.7 | **24** | **58.5** | **153.1** | 323 | 38 | **10** | 2 | 26/53 | 107/**212** | 4 | 0 |
| black hole | 10 | **43.1** | **120.4** | **178.2** | 1529 | 105 | **74** | 17 | 27/28 | 105/106 | 1 | 0 |
| cold open | 55.1 | **24.3** | **89** | **278** | 5395 | 338 | **147** | 40 | 23/**301** | 12/**290** | 58 | 173 |
| wake | 9.5 | **88.7** | **269.9** | **1274.5** | 1275 | 70 | **67** | 22 | 117/**167** | 133/143 | 4 | 1 |
| walk to console | 5.5 | **91.6** | **160.6** | **165.3** | 165 | 53 | **52** | 23 | 126/134 | 134/141 | 4 | 0 |
| Relink | 43.6 | 17.8 | 32.5 | **83.5** | 278 | 95 | **51** | 15 | 0/128 | 0/141 | 30 | 0 |
| lights return | 4.9 | **60.3** | **167.9** | **310** | 310 | 57 | **46** | 13 | 124/127 | 141/141 | 0 | 0 |
| door A locked | 14.6 | **47.7** | **103.2** | **160.9** | 168 | 197 | **129** | 15 | 79/125 | 107/137 | 0 | 0 |
| Bypass A | 25.4 | 13.4 | **62.1** | **121.7** | 217 | 125 | **79** | 18 | 0/64 | 0/105 | 0 | 0 |
| door A opening | 15.4 | 20.1 | **127.3** | **214.5** | 350 | 135 | **92** | 37 | 39/**151** | 55/**160** | 0 | 0 |
| turret room walk | 9.3 | **34.6** | **146.7** | **227** | 273 | 100 | **61** | 23 | 71/**157** | 89/**162** | 0 | 0 |
| sit glide | 2 | 16.9 | **56.3** | **175.8** | 176 | 13 | **6** | 2 | 12/31 | 9/21 | 0 | 0 |
| Clearance | 40.1 | 18.2 | **67.3** | **141.2** | 280 | 222 | **136** | 37 | 10/25 | 3/9 | 0 | 0 |
| stand up | 3.6 | 17.1 | **58.6** | **151** | 196 | 19 | **12** | 2 | 19/**174** | 13/**151** | 0 | 0 |
| door B | 21.8 | **49.8** | **183.9** | **372.9** | 443 | 215 | **156** | 52 | 89/**174** | 107/149 | 0 | 0 |
| Bypass B | 30.4 | 12.5 | **66.7** | **130.4** | 326 | 176 | **121** | 34 | 0/64 | 0/105 | 0 | 0 |
| door B opening | 2.9 | 1.3 | **59.5** | **202.8** | 369 | 20 | **18** | 3 | 6/87 | 8/114 | 6 | 3 |
| pilot room | 10.1 | **33.7** | **135** | **194.6** | 574 | 108 | **58** | 23 | 58/146 | 69/145 | 1 | 4 |
| log and helm | 5.6 | 18.5 | **62.8** | **127.4** | 176 | 31 | **18** | 5 | 8/23 | 2/6 | 0 | 9 |
| outro | 5.9 | 10.3 | **65** | **156** | 198 | 38 | **28** | 8 | 12/30 | 3/6 | 0 | 0 |
| end card | 3.8 | 5.6 | **36.5** | **88.2** | 123 | 23 | **8** | 2 | 4/16 | 1/6 | 0 | 0 |
| return to title | 4.9 | 17.7 | **160.3** | **236.4** | 355 | 37 | **22** | 13 | 26/53 | 107/**212** | 4 | 0 |

Programs in all: 182; compiled after the black hole started: **148**; textures uploaded after it: **195**; frames over 100 ms after the title's first frame: **428**; longest stall: 5395 ms; heap per playthrough (MB): 16 → 22; engine at the end: {"tier":"low","auto":true,"renderScale":1,"capped":false,"benchmarkMs":null}.

### high (flow test: 1 check(s) failed)

| Beat | s | median | p95 | p99 | max | >33 | >50 | >100 | calls avg/peak | tris k avg/peak | new progs | uploads |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| boot | 8.6 | 0.9 | 5.8 | **32.2** | 2208 | 11 | **7** | 5 | 0/26 | 0/1 | 40 | 24 |
| title | 5.5 | 8.9 | **76.2** | **112.4** | 437 | 38 | **34** | 4 | 36/63 | 156/**311** | 10 | 1 |
| black hole | 14.5 | **29.1** | **110.2** | **9186.4** | 9186 | 40 | **37** | 10 | 36/37 | 154/156 | 1 | 0 |
| cold open | 66.7 | 2.1 | **52** | **81.9** | 2693 | 377 | **318** | 18 | 5/41 | 1/46 | 59 | 173 |
| wake | 16.5 | **143.3** | **538.1** | **2258.4** | 2258 | 54 | **54** | 53 | 278/**554** | 268/**482** | 12 | 3 |
| walk to console | 8.3 | **224.2** | **397.1** | **398.4** | 398 | 36 | **35** | 35 | 317/322 | 282/282 | 1 | 0 |
| Relink | 43.5 | 1.9 | 5.2 | **118.8** | 1350 | 136 | **131** | 119 | 0/302 | 0/282 | 5 | 0 |
| lights return | 16.9 | **159.4** | **595.7** | **4584.5** | 4585 | 40 | **39** | 36 | 294/296 | 281/282 | 2 | 0 |
| door A locked | 20.6 | **112.7** | **268.4** | **364.3** | 412 | 127 | **116** | 94 | 200/296 | 235/274 | 2 | 0 |
| Bypass A | 25.4 | 3.8 | 6.2 | 11.7 | 747 | 21 | **21** | 15 | 0/148 | 0/209 | 3 | 0 |
| door A opening | 23.7 | 2.4 | **207** | **334.2** | 521 | 132 | **119** | 89 | 50/**381** | 60/**342** | 3 | 0 |
| turret room walk | 50 | **193.7** | **287.6** | **376.8** | 490 | 248 | **248** | 245 | 334/**363** | 286/**341** | 7 | 0 |

Programs in all: 145; compiled after the black hole started: **105**; textures uploaded after it: **181**; frames over 100 ms after the title's first frame: **717**; longest stall: 9186 ms; heap per playthrough (MB): 17; engine at the end: {"tier":"high","auto":false,"renderScale":1,"capped":false,"benchmarkMs":null}.

### Baseline → final, what moved (2026-12-06)

The final tables above are from the deployed build (52bd582). Runs on this laptop drift with heat
(Clearance, which no change touched, went 19 → 18 ms median but 0 → 37 frames over 100 ms at 4×),
and the High run overlapped a smoke test on the live link and stopped at door B (it could not turn
to a waypoint), so its whole-run counts are partial. What the changes were aimed at:

| Moment | Profile | Worst frame before → after | Frames over 100 ms before → after |
|---|---|---|---|
| Bypass A first open | Low 6× / Auto 4× / High | 1450 → 569 / 968 → 217 / 5186 → 747 ms | |
| Relink first open | Auto 4× / High | 549 → 278 / 4536 → 1350 ms | |
| Cold open | Low 6× / Auto 4× / High | 13182 → 9066 / 7236 → 5395 / 6408 → 2693 ms | 93 → 43 / 66 → 40 / 53 → 18 |

Not moved: the cabin's per-frame cost on the slowed profiles (cause 1), the background lighting
upgrade's programs (148 programs after the black hole on Low and Auto, as before), the wake's
handover frames. Whole-run frames over 100 ms after the title: Low 827 → 823, Auto 384 → 428
(within the heat drift).

## 2026-12-07 · The desktop pass (RTX 4060, i5-14400F)

A second machine: a desktop with a discrete card, where steady play was already fast (High, 1920×1080:
cabin median 4-6.5 ms with vsync off) and what was left was freezes. Tables: `reports/perf/2026-12-07/`
(`*-desk-base` before, `*-desk-after` after; the folder's date is UTC). The High "after" file's
"return to title" row holds a 25-minute stall: the PC went to sleep there, after the last beat of play.

**What the vsync-off tables overstate here.** With vsync off this card draws around a thousand frames a
second, Chrome's GPU process falls behind, and ordinary WebGL calls (`uniformMatrix4fv`,
`bindVertexArray`) wait 70-350 ms on it: the "script/GC/layout" frames in sit glide, Clearance, stand
up, log and helm and the outro. A CPU profile names them (`tools/perf-longtasks.mjs`), a trace of the
GPU process shows what it was doing (`tools/perf-gpu-stalls.mjs`). With vsync on, as a player has it,
those beats have no frame over 33 ms.

**Fixed.**

| What | Where it showed | Before → after |
|---|---|---|
| The waking blur built a shader for each new strength as the eyes opened (`warmWakeBlur`, WakeEyes.ts: each strength drawn once behind the loading cover) | The first 2 s of play, vsync on, 3 cold runs each | four freezes of 100-417 ms after the cover lifts → none after the first 0.3 s; frames drawn in the 5.7 s around the cover lifting 215-240 → 275-280 |
| The intro ship's height map was read back from the GPU while the intro's shaders were building there (shipHull.ts: a software canvas, and pixelOps' Sobel) | `IntroScene:init`, during the black hole, vsync on, 3 cold runs each | 207-210 ms → 57-66 ms, one long task each; the five canvas textures are byte-identical |
| `geometry.clone()` built a default cylinder or extrusion before copying over it (batchStaticGeometry.ts: copies the buffers only) | `ship:batch`, High / Auto 4× | 374 → 219-232 ms / 647 → 546 ms; draw calls and triangles unchanged |
| The three together | `ShipInteriorScene:init`, High / Auto 4× | 2106 → 1827-1939 ms / 4004 → 3305 ms |

The blur's warm-up adds 28 frames (and the shader builds themselves, about 0.8 s here) to the wait
behind the cover.

**Found, not changed.**

- After a pause of 10 s or more (a puzzle panel), the first three to five frames back take 35-70 ms
  with the main thread idle: the card has idled down. Redrawing the frozen frame on every display
  frame while paused prevents it; ten times a second does not (`tools/perf-resume.mjs --redraw`).
  Drawing the cabin at full rate under a puzzle would take the GPU from the panel on the Intel UHD
  laptop, so the pause stays as it is.
- When New game is the page's first click, the audio context and the black hole's noise buffers are
  made in the click's frame (36 ms and 29 ms in the profile); `prepareSingularitySound` only runs
  ahead if an earlier click turned sound on.
- The wake's handover behind the cover is still the longest wait: the warm-up frame (0.8 s with vsync
  on) and the puzzle panels' first raster (1.3 s).

## 2026-12-23 · ORION's walking frame (D-56), against the budgets of DESIGN §7

`node tools/perf-orion.mjs`: the 19 lit views `perf-wake.mjs` holds the ship to, at the last beat
with the three locked doors open (the most there is to draw), each turned a full circle in 36 steps
and judged by its peak. *Without it* is a build of `master` as it was just before (`fbda5fa`, the
arcade's cabinet already in the Commons). *With it* has the frame stood in the very direction that
view is heaviest. Draw calls and triangles a frame, counted by the renderer: the same on any GPU,
and at any resolution (these were drawn at a quarter of it, `--scale=0.25`, by a software renderer;
two views counted at both came out the same).

Budgets: Performance 150 draw calls and 150,000 triangles, Quality 350 and 300,000.

| View | Performance tier: without it | with it | Quality tier: without it | with it |
|---|---|---|---|---|
| watch | 128 / 114.3k | 129 / 115.1k | 175 / 171.2k | 176 / 172.0k |
| watch-pass | 147 / 136.7k | 148 / 137.5k | 205 / 178.9k | 206 / 179.7k |
| commons-entry | 145 / 140.6k | 146 / 141.4k | 221 / 186.1k | 221 / 186.9k |
| commons-middle | 88 / 55.4k | 89 / 56.2k | 343 / 209.4k | 344 / 210.2k |
| commons-aft | 70 / 87.2k | 71 / 87.2k | 174 / 137.7k | 175 / 137.7k |
| fore-spine | 59 / 65.6k | 60 / 66.4k | 126 / 102.9k | 127 / 103.7k |
| fore-corridor | 76 / 56.8k | 77 / 57.6k | 163 / 121.4k | 164 / 122.2k |
| fore-corridor-port | 59 / 33.3k | 60 / 33.3k | 125 / 44.8k | 126 / 45.6k |
| bridge | 63 / 44.5k | 64 / 45.3k | 140 / 57.4k | 141 / 58.2k |
| turret-bay | 53 / 32.3k | 54 / 33.1k | 91 / 41.8k | 92 / 42.6k |
| port-passage | 71 / 51.2k | 72 / 52.0k | 143 / 85.0k | 144 / 85.8k |
| electrical | 45 / 45.0k | 46 / 45.8k | 82 / 50.3k | 83 / 51.1k |
| aft-spine | 72 / 45.1k | 73 / 45.1k | 154 / 62.3k | 155 / 63.1k |
| cargo | 65 / 67.2k | 66 / 68.0k | 170 / 99.6k | 171 / 100.4k |
| port-engine | 39 / 51.2k | 40 / 52.0k | 102 / 78.2k | 103 / 79.0k |
| stbd-engine | 40 / 52.8k | 41 / 53.4k | 103 / 79.3k | 104 / 80.1k |
| port-link | 27 / 30.5k | 28 / 31.3k | 68 / 48.8k | 69 / 49.6k |
| stbd-link | 29 / 33.2k | 30 / 34.0k | 70 / 50.1k | 71 / 50.9k |
| drive-core | 66 / 98.8k | 67 / 99.6k | 160 / 123.8k | 161 / 124.6k |

It adds one draw call and at most 800 triangles to a view's peak, on both tiers; stood out of sight,
in a room no step of the turn sees, it adds nothing. Every view is inside both budgets with it. The
nearest to a limit: on Performance, the Watch Room passage, 148 of 150 draw calls, and the Commons'
entry, 141,400 triangles of 150,000; on Quality, the middle of the Commons, 344 of 350 draw calls.
The ship was as near to each without it. It has one material, no light of its own and one mesh; the
renderer holds two programs, one geometry and two textures more for it.

**Its whole update, each frame** (JavaScript only: the walk, the way, what it does, its sounds, the
pose written into its mesh), following a player who walks about the Commons and the port passage for
two rounds, in this sandbox with nothing else running:

| Tier | The processor slowed | On average | 95 frames in 100 under | At most | Frames |
|---|---|---|---|---|---|
| Performance | 6 times | 0.723 ms | 1.700 ms | 2.70 ms | 518 |
| Quality | as it is | 0.155 ms | 0.300 ms | 0.70 ms | 339 |

**Not measured.** Frame time on a real GPU: this machine has none, and a software renderer's frame
says nothing of one. `node tools/perf-wake.mjs` on the team's laptop would settle it.

## 2026-12-24 · The opening flies the title's ship (D-57)

The opening (`galaxy/IntroScene.ts`) before and after, in this sandbox: no GPU, Chrome's software
renderer. *Before* is `master` at `adc3dc3`. Counts are the renderer's own, a whole frame with its post
passes, and are the same on any GPU.

| | Budget (INTRO_DESIGN) | Before | After |
|---|---|---|---|
| Draw calls a frame, Performance tier: under way / under the white sky / adrift | 25 | 18 / 19 / 17 | 12 / 13 / 11 |
| Draw calls a frame, Quality tier | | 28 / 29 / 27 | 22 / 23 / 21 |
| Triangles a frame | | 5,600 | 43,000 |
| Shader programs, first frame and last | none compiled on the way | 18 and 18 (Performance), 24 and 24 (Quality) | 16 and 16, 22 and 22 |
| Building the scene behind the cover, median of three | | 1.17 s | 0.59 s |

The triangles are the title's ship, which every player's machine has just drawn over a planet and a belt
of rocks. The space scenes' own budget is 150,000 on Performance (`docs/DESIGN.md` §7). The times are of
this machine, with other work running on it, and are for comparing the two builds only.

**Not measured:** frame times on a real GPU. `node tools/intro-check.mjs` takes them on a laptop.

## 2026-12-24 · The flight to Kethra (D-59)

One whole flight, stepped by hand from the seat to Kethra with ORION's rings on, and the renderer's own
counts read 56 times on the way: a whole frame each time, with its post passes. This sandbox has no GPU;
counts are the same on any. The budget is the one for scenes in space (`docs/DESIGN.md` §7).

| | Draw calls a frame | Budget | Triangles a frame | Budget |
|---|---|---|---|---|
| Performance | 15 to 23 | 80 | 95,000 to 105,000 | 150,000 |
| Quality | 25 to 33 | 160 | 144,000 to 172,000 | 300,000 |

The most is about two thirds of the way there, where the rocks are thickest. The ship is 41,000 of the
triangles. No shader program is compiled between the first frame and the last, on either tier. The game's
own work each frame (the rules, the rocks, the display) takes 0.1 ms or less in 95 frames of 100.

The rooms aboard stay in memory while the flight is on screen, so that they come back at once. They are
not drawn.

**Not measured:** frame times on a real GPU, and what the two scenes together take of a small laptop's
graphics memory. `node tools/perf-wake.mjs --views=approach` takes the first on the team's laptop.
