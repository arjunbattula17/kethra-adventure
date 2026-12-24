# ORION's walking frame: DESIGN §10.5, line by line

Every requirement of docs/DESIGN.md §10.5 as a row: where the code meets it, and what shows that it
does. A row's id is the one in brackets at the start of each check that enforces it, so a failing
check names its row. `node tools/test-orion.mjs` holds this file to the tests: every id on a check
is a row here, and every test and picture a row names exists.

**Shown by**

- **N**: checks in `node tools/test-orion.mjs`: the modules alone, in Node.
- **B**: checks in `node tools/test-orion-flow.mjs`: the built game in a browser, on its own update
  loop, with its colliders, interaction system and story.
- **N as** or **B as** some ids: the checks marked with those ids show this row too.
- **P**: measured by `node tools/perf-orion.mjs`; the numbers are in docs/PERF_LOG.md.
- **S**: to be seen in the pictures named, in docs/screens/orion/ (`node tools/capture-orion.mjs`).
- **R**: to be read in the code named: there is nothing to run.
- **H**: needs a person as well. No check here can say how a walk feels, how a sound sits in the
  mix, or whether a line is funny.
- **rows**: by the rows named.

## 0 · What it is

| id | DESIGN §10.5 asks | Where | Shown by |
|---|---|---|---|
| S0.1 | A fully functional, physically present robotic companion named ORION | `Orion` (ship/orion/Orion.ts), made with the ship by `GameFlow`; its body, `OrionBody`; the name stencilled on it (`paintSkin`) | N; B; S body-front.jpg |
| S0.2 | The ship's onboard mobile assistant | it speaks as the ship's ORION, in ORION's own captions (`Orion.speak`, `orionSays` in ui/orion.ts), and is seen to speak while the story does so (`Senses.speaking`); its first line is `orion.body.wake` | N as S0.1; B as S4.5 |
| S0.3 | An optional guide | nothing in `WakeDirector` waits on it, and its E target gives way to every other (`Interactable.yields`) | N as S5.6; B as S5.6 |
| S0.4 | Can physically accompany the player around the Wren when guidance is useful | `OrionMind.follow`, `OrionMind.lead` | N as A4; B as A4, S5.3 |

## 1 · Physical design

| id | DESIGN §10.5 asks | Where | Shown by |
|---|---|---|---|
| S1.R1 | Image 1 is only a standard of clarity: no layout, room or design copied from it | it has no map of its own: `OrionNav` is built from interior/shipLayout.ts, and the way it tells is drawn on the game's own `Minimap` | S which-way-minimap.png; H |
| S1.R2 | Image 2 is the reference for how it is built and how it moves | four slabs on one axle (`ORION.SLAB_W`, `SLAB_D`, `SLAB_GAP`, `AXLE`; rig.ts `PIECES`); the walk, `OrionGait` | N as S2.1; S walk-1.jpg, walk-4.jpg; H |
| S1.1 | A tall, vertically oriented rectangular body | `ORION.HEIGHT` 1.56 m; four slabs 0.2 m wide and 0.26 m deep: 0.84 × 0.26 × 1.56 m | N; S body-front.jpg, body-side.jpg |
| S1.2 | Four primary elongated mechanical segments in a compact rectangular structure | rig.ts: a sleeve, a leg and a pad to each of four slabs, and the axle (`PIECES`); body.ts `buildShell` | N; S body-three-quarter.jpg |
| S1.3 | Clearly visible mechanical joints and articulation points | body.ts `buildShell`: the axle and its end caps, each leg sliding in its sleeve, the ankle and its turntable | S body-top.jpg, body-feet.jpg |
| S1.4a | Industrial metal construction with individual panel divisions | body.ts `paintSkin`: `panel`, `seam`, and the two bands let into each sleeve (`BANDS`) | S body-front.jpg |
| S1.4b | Subtle wear | body.ts `wear`, and the cut edges worn to the steel | S body-feet.jpg; H |
| S1.4c | Realistic mechanical detailing | body.ts `fastener`, `plate`, `grille`, and a mark every five centimetres down each leg | S body-feet.jpg, body-back.jpg |
| S1.5 | Dark painted steel, in the Wren's near-black and gunmetal | body.ts `PAINT`; one `MeshStandardMaterial`, roughness 0.6, metalness 0.35 | S body-three-quarter.jpg; H |
| S1.6a | Small amber status lights integrated into the body | `ORION.LAMP_AMBER`; the corner and side lamps, and the display's cursor (body.ts `CORNER`, `MARKER`, `SIDE_LAMP`, `CURSOR`) | B; S body-top.jpg |
| S1.6b | Small cool-white status lights integrated into the body | `ORION.LAMP_COOL`; the collar lamp and the display's lines (body.ts `COLLAR`, `LINE`) | B; S card.jpg |
| S1.7 | No human face, head, eyes or humanoid proportions | body.ts builds slabs, an axle, legs and pads, and nothing else; of its lamps (`LIT`) no two are a pair side by side | B; S body-front.jpg, body-back.jpg, card.jpg |
| S1.8 | No wheels, tracks or conventional humanoid legs | it moves only by `OrionGait`: one pair of slabs planted, the other pair swung | N; S walk-2.jpg |
| S1.9 | Recognizably a four-slab walking robot, and an original one: no borrowed name, lettering, logo or lines | its markings are its own (`paintSkin`: ORION, WALKING FRAME, one to four tally marks); its lines, lines.ts | N; S body-top.jpg; H |
| S1.10 | Not a static rectangular box placed in the environment | `OrionGait.step`; standing, the small adjustments of `OrionMind.stand` (`OrionGait.raise`, `sway`) | N as A1, S2.1; S walk-3.jpg, turn-2.jpg |

## 2 · Movement and animation

| id | DESIGN §10.5 asks | Where | Shown by |
|---|---|---|---|
| S2.1 | Walks by rotating, pivoting and repositioning its segments | `OrionGait.walk`, `beginStep`, `pass`, `solve` | N; S walk-1.jpg, walk-4.jpg |
| S2.2 | Uses its joints to change its configuration as it moves | gait.ts `solve`: each slab's swing about the axle, its leg's length, its pad's turn and tilt (`GaitPose`); rig.ts `posePieces` | N as S2.9e; S walk-2.jpg, walk-5.jpg |
| S2.3 | Believable weight, momentum and mechanical inertia | `ORION.ACCEL`, `DECEL`; the settle after a stop (`OrionGait.settle`, `ORION.SETTLE`); the axle vaulting over the planted pair (`vault`) | N; H |
| S2.4 | Accelerates and decelerates smoothly | `OrionGait.walk` brings its speed to what is asked at `ACCEL` and `DECEL`; `toRest` | N |
| S2.5 | Rotates naturally when changing direction | `OrionGait.steer` (turning as it strides: the turn gathers and sheds no faster than `ORION.TURN_SLEW`, and what the planted pads will give in a step is spent over the step), `pivot` and `beginTwist` (on the spot); `OrionNav.ease` rounds a gentle corner | N; S turn-1.jpg, turn-3.jpg |
| S2.6 | Goes through hallways, doorways and rooms without clipping | `OrionNav.build` (its clearance from the scene's colliders), `route`, `clearLine`, `ease` (a corner is rounded only with `ORION.ROLL_ROOM` to spare); `OrionMind.walk`; `OrionMind.plan`, `joins`, `swings` and `swingRoom` (a way found while it walks is taken up only if the deck its turn onto it would sweep is clear; otherwise it keeps to the way it is on, stops at the end and turns there) | N; B |
| S2.7 | Stops and turns toward the player when communicating | `OrionMind.hail`, `settle`; `ORION.ATTEND_ANGLE` | N; B |
| S2.8 | Upright and stable when stationary | `OrionGait.stand`: every slab hanging straight down at its rest length | N; S body-side.jpg |
| A1 | Idle: subtle adjustments, occasional joint movements, quiet machinery | `OrionMind.stand`: a `sway` or a slab `raise`d every `ORION.FIDGET_MIN` to `FIDGET_MAX` seconds; the hum (`OrionSounds.place`) | N; H |
| A2 | Walking: coordinated segment rotation and repositioning | `OrionGait.walk`: the pairs `OUTER` and `INNER` swing in turn | N; S walk-3.jpg, walk-6.jpg |
| A3 | Turning: deliberate mechanical pivoting | `OrionGait.pivot`, `beginTwist`; `ORION.PIVOT_MAX`, `PIVOT_RATE` | N; S turn-2.jpg |
| A4 | Following: an appropriate distance behind or beside the player | `OrionMind.follow`, `flank`, `gone`; `ORION.FOLLOW_NEAR`, `FOLLOW_FAR` | N; B |
| A5a | Guiding: moves ahead of the player | `OrionMind.lead` | N; B as S5.3 |
| A5b | Guiding: periodically checks that the player is following | `OrionMind.lead`: when the player drops `ORION.LEASH_FAR` behind, it stops, turns to look and waits until they are within `LEASH_NEAR`, for up to `LEAD_PATIENCE` seconds; where it may stand (`OrionNav.parkable`), going on to the next such place on its way if its last step has carried it into a doorway's mouth; and where its only way is through the place the player stands (`penned`), it stops short of them, tells them so and waits as long | N; B |
| A6 | Communicating: stops moving and turns a little toward the player | `OrionMind.hail`, and `update` while its card is up and while it is speaking, to a player within `ORION.REMARK_RANGE`; what it says of a thing and the slab it raises at it come together (`show`) | N; B |
| A7 | Restricted movement: at an inaccessible doorway it waits and does not try to pass | `OrionMind.blocked`, `shutDoor`; `OrionNav.besideOf` | N; B; S waiting-at-a-locked-door.jpg |
| S2.9a | All movement smoothly interpolated | `OrionGait.step` advances by the frame's own time, at any frame rate; `smooth` | N |
| S2.9b | No teleporting | it is put somewhere only by `OrionMind.place`, at boarding, behind the cover (`Orion.begin`) | N; B |
| S2.9c | No snapping | `OrionGait.pivot` eases every twist; far off, `OrionBody.update` redraws the whole body together | N; B |
| S2.9d | No sliding | `OrionGait.plant`: a planted pad keeps its place on the deck until it is lifted | N; B |
| S2.9e | No visibly disconnected segments | `OrionGait.strain` and `play` hold the walk inside the joints' travel (`ORION.LEG_OUT`, `PAD_FLOAT`, `PAD_TURN`); rig.ts `posePieces` keeps each leg in its sleeve and each pad on its ankle | N |

## 3 · Companion and navigation behaviour

| id | DESIGN §10.5 asks | Where | Shown by |
|---|---|---|---|
| S3.0 | A companion in the world, not a minimap marker or a floating interface | `OrionBody` stands in the scene; its mark on the map is a setting | N as S0.1; B as S0.1; S body-three-quarter.jpg |
| S3.1 | Objective guidance: physically leads the player to the room or thing | `OrionMind.ask` with `lead`; `OrionMind.lead` | N; B; S led-to-the-door.jpg |
| S3.2 | Optional following: the player can ask it to come along | `OrionMind.ask` with `with`; `OrionMind.follow` | N; B |
| S3.3 | Location explanations: what rooms, machinery and systems are for | lines.ts `ROOM_LINES`, `OrionLines.room`; `OrionMind.voice` | N; H |
| S3.4 | Environmental observations: occasional and relevant | the `Sight`s given to `OrionMind` (lines.ts `sightsIn`: the status column, and the bulkhead at the hold’s doorway that its sensors stop at); `OrionLines.due` | N |
| S3.5a | Player awareness: knows when the player is near | `OrionMind.track`, `meet`, `stand` | N as S3.5b; B as S0.1 |
| S3.5b | Player awareness: looks toward them when appropriate | `OrionMind.stand` turns it to a player who stops close by | N |
| S3.5c | Player awareness: keeps out of their way | `OrionMind.oncoming`, `sidestep`, `spot`; `OrionNav.spot`, `refuge`; walking, `walk` stops it `ORION.GIVE_WAY` short of a player in its way (`inWay`) and `plan` finds its way round one who stands still in it (`OrionNav.round`, `ORION.PASS`); and it is no collider | N; B as S3.5c, D8 |
| S3.6 | Idle: stays somewhere believable nearby instead of constantly following the player | `OrionMind.idle`, `rest`; `OrionNav.parkable`: it stands where it is, and left more than `ORION.TAG_FAR` behind for `TAG_SECONDS` comes to stand `TAG_NEAR` from the player; told "Stay here" it does not, and stays where it was left until asked to come along or to lead | N; B |
| S3.7a | Lost-player help: notices when the player seems to need the way | `OrionMind.lost` (`ORION.LOST_WALK`, `LOST_COOLDOWN`), of what the player walks while it stands about (`OrionMind.track`): a walk in its company is not counted, nor, up to `ORION.ERRAND_WALK`, one about the aft check it asks for (`Senses.errand`, from `Orion.update`), from which getting nearer is measured afresh | N; B |
| S3.7b | Lost-player help: offers, without interrupting play | `OrionMind.lost`: one line of `ORION_LINES.lost`, and nothing taken from the player | N; B |
| S3.8 | Knows the real layout from the game's own data, with no map of its own | `OrionNav` is given `ZONES`, `PORTALS` and `zoneAt` of interior/shipLayout.ts (Orion.ts) | N as D4 |
| S3.9a | Uses the existing room graph | `OrionNav.rooms` searches the zones and the openings between them | N as D4, S3.10a; B as S3.10a |
| S3.9b | Uses door states | `Orion.readDoors` tells `OrionNav.setOpen`; `isOpen` | N; B |
| S3.9c | Uses collision information | `OrionNav.build` reads the scene's own colliders into its grid | N as S2.6; B as S2.6, S7.4 |
| S3.9d | Uses objective locations | `Orion.aim` reads the director's objective into `Senses.goal` | B |
| S3.10a | Never guides through a locked door | `OrionNav.rooms` (a shut door is no way through), `route` (`NavPath.shut`) | N; B |
| S3.10b | Never guides into an inaccessible area | `OrionNav.route` ends at the shut door; the rooms nobody has to visit (DECISIONS D-58) have a door each, which parts for it (`AutoDoors.guest`), and are on the way to nowhere else | N |

## 4 · Personality and dialogue

| id | DESIGN §10.5 asks | Where | Shown by |
|---|---|---|---|
| S4.1 | Intelligent, composed, observant, slightly dry-witted | content/strings.ts, the keys under `orion.`; lines.ts | H |
| S4.2 | Natural and restrained: does not talk too much | `ORION.SPEAK_GAP`, `REPLY_PATIENCE`; `OrionLines.spacing`; `OrionMind.voice`, `answer`: one line at a time, but for a choice from its card, answered at once (`cut`) | N; B; H |
| S4.3 | No repeated lines | `OrionLines.next` takes its lines in turn, those on bringing the player to a thing among them (`arrival`), each giving up its turn once said (`hear`); `use`: a remark is made once, marked as said when it has had its time (`OrionMind.saying`), or `ORION.HEARD` of it if a choice or the story's own line cuts it short: a flag (`orion_said_`) that the story's next save writes | N; B |
| S4.4 | No generic assistant phrasing | content/strings.ts, the keys under `orion.` | N; H |
| S4.5 | Original lines that fit the story and its people | content/strings.ts, the keys under `orion.` | N; N as S1.9; B; H |
| S4.6a | Never says what the player has not found out | lines.ts `allowed`, `OrionLines.place`, `arrival`; tools/lib/orion-secrets.mjs | N; B |
| S4.6b | Never gives away what is coming | lines.ts `allowed`: a line is tied to the beat of the story it may first be said at; tools/lib/orion-secrets.mjs (`NEVER`, and `TOLD`, which holds the list to the story) | N |

## 5 · Integration with gameplay

| id | DESIGN §10.5 asks | Where | Shown by |
|---|---|---|---|
| S5.1 | Uses the existing E interaction | `scene.interaction.register` (Orion.ts); the prompt `prompt.orion` | N; B; S prompt.jpg |
| S5.2 | The player can ask it the way, ask its help, or dismiss it | `OrionCard`; `OrionMind.options`, `ask` | N; B; S card.jpg |
| S5.2a | Ask the way | `OrionMind.direct`; the way drawn on the minimap (`MapView.way`); with the minimap switched off (`Senses.map`, from `Orion.update`) its line speaks of no map | N; B; S which-way.jpg, which-way-minimap.png |
| S5.2b | Ask its help | `OrionMind.ask` with `lead` or `with` | N as S3.1, S3.2; B as S3.1, S3.2 |
| S5.2c | Dismiss it | E again (`OrionMind.leave`); and "Stay here" on its card while it is with the player (`OrionMind.options`, `company`: pointing the way or stepping aside it is with them still), after which it neither comes after them nor comes over with the offer of S3.7a until asked to come along or to lead | N; B |
| S5.3 | Guiding, it visibly walks through the ship | `OrionMind.lead` | B |
| S5.4a | It stops at the destination | `OrionMind.lead`, `berth` (`ORION.STOP_NEAR`, `STOP_FAR`): beside where the player will stand for the thing, or clear of them if they are standing by it already | N; B |
| S5.4b | And shows the thing to use | `OrionMind.point`, `show`: a slab raised at it; lines.ts `ARRIVAL_LINES` | N; B; S led-to-the-door.jpg |
| S5.5 | The minimap can show where it is, with a small mark of its own | ui/Minimap.ts (`MapView.orion`); the setting `orionMarker` | N; B; S which-way-minimap.png |
| S5.6 | Never needed to finish a level or a puzzle | nothing waits on it: section 6 of the browser test plays the story through without touching it | N; B |
| S5.7 | Does not interfere with the game's own moments: it is held through all of them | `Senses.held` (Orion.ts `update`); `OrionMind.update` | N |
| S5.7a | Relink | the board is worked before the power is back, while the frame is asleep, and the game is paused behind it (boot.ts) | B |
| S5.7b | Bypass | held from the frame in which the box is opened (`PanelManager.isOpen`), which puts its card away, and the game is paused behind it | B |
| S5.7c | The flight to Kethra (Clearance until D-59) | not aboard: the ship is put aside whole, and the frame with it, until the player is back (`GameFlow.takeOff`, `land`); held while the seat is taken, before and after | B |
| S5.7d | The coach marks | held while `coachShowing()` or `director.teaching` | B |
| S5.7e | Cutscenes | held while `director.cinematic`; it wakes only after the lights-return shot (`OrionMind.rouse`) | B |
| S5.8 | The story's beats and lines are kept | `Senses.hushed`: someone else's caption, or a level's card; in ship/wake/ only `map` was made readable | N; B as S5.8, D5 |
| S5.9 | In a cutscene only where it belongs | parked out of the lights-return shot (`ORION.PARK_OUT`, `PARK_BESIDE`); gone with the ship in the last one | N; B; S asleep-in-the-blackout.jpg |
| G1 | Task: its E prompt never takes an objective's or a puzzle's | `Interactable.yields`, `InteractionSystem.yielding`; `ORION.KEEP_OFF` | N; B |
| G2 | Task: moved only out of sight, never seen to jump | `Orion.begin` stands it while the screen is covered | B |
| G3 | Task: never stands in a doorway or where the player stands to use something | `OrionNav.parkable`, `disc`, `lane`: the deck kept clear | B |

## 6 · Audio and visual polish

| id | DESIGN §10.5 asks | Where | Shown by |
|---|---|---|---|
| S6.1 | Quiet joint sounds as it moves | `OrionSounds.step` on each `plant` of the walk (Orion.ts `update`) | B; H |
| S6.2 | Subtle servo sounds as segments turn or shift | `OrionSounds.lift` and `servo` on each `lift` and `pivot` | B; H |
| S6.3 | Soft clicks when it stops | `OrionSounds.click` on `reach` and `settle` | N; B; H |
| S6.4 | A restrained electronic communication sound when initiating dialogue | `OrionMind.notes`: one for each hail and each line it begins, `ORION.NOTE_GAP` apart at least; `OrionSounds.chirp` (Orion.ts `update`) | N; B; H |
| S6.5 | Its lights respond to its state | `OrionMind.lamp`; `OrionBody.light` | B |
| S6.5a | A gentle amber while idle | `ORION.LAMPS.idle` | B; H |
| S6.5b | A different, restrained light while it communicates | `ORION.LAMPS.talk`: the display's lines fill in, cool white; for its own lines and, while they are up, for those the story tells as ORION (`Senses.speaking`, from `Orion.update`) | N; B; S card.jpg; H |
| S6.6 | No real-time lights: emissive only | body.ts: the lamps are texels of an emissive map | B; P |

## 7 · Performance and technical requirements

| id | DESIGN §10.5 asks | Where | Shown by |
|---|---|---|---|
| S7.0 | Fits the budgets (DESIGN §7; the brief calls it §13) | one draw call and 800 triangles | P |
| S7.1 | Skeletal animation or efficiently updated articulated meshes | one mesh: `OrionBody.update` writes thirteen rigid pieces' vertices, and nothing while the pose is unchanged or the body out of sight | B; P |
| S7.2 | Geometry and materials reused | one geometry, one material, one skin painted once; the box the crosshair finds shares the material | B as S7.1; P |
| S7.3 | No expensive physics simulation | gait.ts is arithmetic on a pose, and the settle a damped spring worked out directly (`OrionGait.settle`); the game has no physics library | R; B as S7.8 |
| S7.4 | Light navigation and collision avoidance | `OrionNav`: a grid read once, and again when a door opens; a search over the rooms, then one across a room; the first of each, slow while the browser compiles them, had behind the loading cover (`Orion.warm`) | N; B |
| S7.5 | Pooled audio | `OrionSounds`: six voices made once (three of noise, two of tone, the hum) | B |
| S7.6 | No more real-time lights | there is no light under its mesh | B; P |
| S7.7 | Materials and shaders compiled before play | in the scene from the start (Orion.ts), so `Engine.warmScene` and the background lighting upgrade compile it with the ship | B |
| S7.8 | No frame drops while it follows | `Orion.update` | N; B; P; H |
| S7.9 | Less animation when far from the camera | past `ORION.LOD_FAR` its body is posed every `LOD_SECONDS`; unwatched, it makes no idle adjustments | N; B |

## 8 · Definition of done

| id | DESIGN §10.5 asks | Rows | Shown by |
|---|---|---|---|
| D1 | A detailed, four-slab segmented mechanical body | S1.1 to S1.10 | rows; H |
| D2 | Its locomotion convincingly reproduces the articulated walk | S2.1 to S2.5, A2, A3 | rows; H |
| D3 | Smooth idle, walking, turning, following, guiding and communication animations | A1 to A7, S2.9a to S2.9e | rows; H |
| D4 | Goes anywhere in the accessible ship, from the real layout data | S3.8 to S3.10b, S2.6 | rows; N; B |
| D5 | Guides to objectives without breaking the levels | S3.1, S5.3 to S5.4b, S5.6, S5.8 | rows; B |
| D6 | Its lines and interactions feel natural and fit the game | S4.1 to S4.6b, S5.1 to S5.2c | rows; H |
| D7 | Original mechanical sound and lamps that respond | S6.1 to S6.6 | rows; H |
| D8 | Never in the player's way; no navigation trouble | S3.5c, S3.6, G1 to G3 | rows; B |
| D9 | Meets the Low and High budgets | S7.0 to S7.9 | rows; P; H |
| D10 | Looks of a piece with the Wren, and like one of its crew | S1.4a to S1.6b, S5.9 | rows; H |
