# Explain to the Team

For every major system: what it does, why it's built this way, the three questions a judge is
likely to ask, and plain answers. If you can't explain a system, it's too complex; say so and it
gets simplified.

---

## Adaptive quality (`src/core/Engine.ts`, `src/core/PostProcessing.ts`)
**What:** the game guesses a quality tier (high/medium/low) from the GPU name and CPU cores,
then watches real frame times. It steps the quality down if the game is genuinely slow, but
never while a scene is loading.
**Why:** judges' computers range from gaming PCs to Chromebooks. One setting can't be both pretty
and smooth everywhere.
- *"How do you know the game is slow and not just loading?"* It ignores frames while a scene
  loads and for 4 seconds after. It only drops quality if the slowest 5% of frames are over 33 ms
  AND the average is below 50 fps. One stutter doesn't count.
- *"What gets turned off first?"* Ambient occlusion (the soft contact shadows, the most
  expensive effect), then glow (bloom), then render resolution. Shadows stay, because switching
  them off forces every material to recompile, which froze the game for seconds.
- *"Can the player override it?"* Yes: Settings (O). A manual choice turns the automatic system
  off.

## Loading during the intro (`src/core/GameFlow.ts`, `src/core/BackgroundPrep.ts`, `src/core/prepare.ts`)
**What:** on a new game the intro goes up first (one hull and two starfields, about a second behind
the loading bar). The Wren then builds itself while the intro plays: its geometry and painted
textures while the opening shot holds still (up to 4 s), its shaders and first draws in small pieces
paced to fit between the intro's frames. Whatever is left when the intro ends finishes behind a short
loading bar. The same trick builds the Wren behind MG1's win, and each level behind the cruise.
**Why:** compiling ~93 shader programs on a fresh browser freezes the GPU. All at once during the
intro, that froze it for ~11 s; in small pieces, the work is spread across the intro instead.
- *"Why is the first load slow?"* The GPU compiles every shader the first time; browsers cache
  them afterwards, so the second visit is much faster.
- *"What's a shader?"* A small program the graphics card runs to draw each surface.
- *"How would you make it faster?"* Fewer distinct shaders (BACKLOG B-4).

## The intro and its text (`src/archive/galaxy/IntroScene.ts`) *(archived with D-64: the opening is now a shot of `src/ship/outside/`)*
**What:** a 24-second cinematic. The ship dies under a white sky and reboots, with four lines of
text timed to the pictures.
**Why:** a first-time player needs "where am I, what happened, what do I do" before they
move. Each line stays up 2.5 s + 0.35 s per word (reading pace).
- *"How does the light wave move along the ship?"* The ship is one 3D model with its lamps built in,
  so its shader program compares each lamp pixel's position along the ship to a moving "front" number,
  and lights the ones the front has passed.
- *"Can I skip it?"* Any time: hold Space or Enter, or press and hold the hint, for under a second.
- *"Where's the text stored?"* In `src/content/strings.ts`, so it can be edited or translated
  without touching code; the timing updates itself from the word count.

## Texture budget (`tools/texture-audit.mjs`, TEXTURE_AUDIT.md)
**What:** a tool that lists every texture on screen and measures how many texture pixels land on
each metre of surface (texel density), against a standard.
**Why:** textures that are too big waste graphics memory, which low-end machines don't have;
too small looks blurry. Measuring beats guessing.
- *"Why did the game use less memory and not look worse?"* The biggest textures (tree bark,
  planets) had 10–20× more detail than the screen could ever show. We shrank those and made
  the one texture that was too blurry (the ship walls) sharper.
- *"How did you check nothing changed?"* The same camera shots were rendered before and after
  and compared pixel by pixel.
- *"What's still wrong?"* The big rocks on Kethra are stretched, and one ground texture doesn't
  match the art style (both listed in the audit).

## Saving (`src/core/SaveSystem.ts`)
**What:** progress saves to the browser's localStorage automatically at key moments.
**Why:** a judge who reloads shouldn't start over.
- *"What if the browser blocks saving?"* The game plays without saving. This used to crash to a
  black screen; now it's tested by `npm run smoke`.
- *"What about old saves after an update?"* `migrateSave` in `GameState.ts` fills any new field
  with its default, so old saves still load.
- *"Where is it stored?"* In the browser, under the key `kethra_save_v1`; nothing goes to a
  server.

## RPG stats (`src/core/GameState.ts`, `src/rpg/CharacterPanel.ts`, `kethraDialogue.ts`)
**What:**
- Six skills: insight, archaeology, engineering, traversal, persuasion and perception.
- XP and levels, with a skill point each level.
- Dialogue choices that only appear if a skill is high enough.
**Why:** the TSA challenge: stats must be *how* you solve puzzles.
- *"Show me a stat solving a puzzle."* On Kethra each of the three tasks is eased by one skill:
  with engineering 3 the right socket lights when you lift a root, with perception 2 the next
  sluice gate shows itself if you hesitate, with insight 3 the Heart sings slower and asks one
  round fewer. Each robot also has one line that only a skill opens.
- *"How do skills grow?"* By using them: reading a standing stone grows archaeology, mending the
  light roots grows engineering.
- *"What's missing?"* Engineering and traversal don't unlock anything yet (BACKLOG B-7).

## Tests and tools (`tools/`)
**What:** ~50 scripts that drive the real game in a browser: `smoke.mjs` (every scene boots
without errors), `test-tutorial-flow.mjs` (36 checks through the opening), `intro-check.mjs`,
`movement-check.mjs`, `collision-check.mjs`, the texture audit.
- *"How do you know a change didn't break anything?"* Run `npm run smoke` and the flow test
  before every commit.
- *"Why test with a browser instead of unit tests?"* Most bugs here are visual or timing bugs,
  and only the real renderer shows them.
- *"How do you know you can't walk through walls?"* `wall-sweep.mjs` drives the real player into
  every wall it can reach, walking, sprinting and jumping, and checks the body and the camera
  against every visible triangle. It found Vessek's drop vents trapping the player and the camera
  passing through the root-tunnel arches on Kethra (D-28).
- *"What can't you test?"* Other browsers and real Chromebooks, until we run them by hand
  (BACKLOG B-5).

## Title screen (`src/ui/TitleScreen.ts`, `src/galaxy/title/`)
**What:** the first screen: Continue / New Game / Chapters / Controls / Settings (the credits roll at the ending). The menu
is plain HTML and CSS, so it appears instantly; behind it, a live 3D scene drawn by the game's own engine: the
Wren over Kethra at sunrise, Isilthe's rings, a moon, drifting rocks (`src/galaxy/title/TITLE_DESIGN.md`).
**Why:** the rules require a controls screen reachable from a menu; the CC BY assets need visible
credit; browsers won't play sound until the player clicks something; and the title is the first
thing a judge sees.
- *"Is the background a picture?"* No. It is rendered live every frame: the planet turns, the ship
  flies and its engines flicker, the rocks tumble. Nothing in it is an image file except the game's
  own planet and rock textures; the ship, the moon and the rocks are built in code.
- *"How does the menu show instantly if there's 3D behind it?"* The menu goes up first, over a
  stand-in night sky. The engine and the 3D scene get ready in the background (about two to three
  seconds on a school laptop, about one on a gaming PC), and the finished scene fades in once.
  Nothing waits on a timer.
- *"Is that the ship you play on?"* Yes. It is the Wren, and it is the same model wherever the game
  shows it from outside: over the menu, in the opening, on the flight to Kethra and in the last shot. It was designed after
  reference images the team chose. Until December 2026 the opening flew an older, smaller hull, which
  was taken out so that there is one ship (DECISIONS D-57).
- *"How was that ship modelled?"* In code, not in a 3D program: cross-sections are joined into the
  big shapes, every face is cut into panels, and each panel becomes a raised plate, a vent, a bay of
  machinery or a black recess. The fine seams and bolts are a texture the graphics card bakes at
  load, and the markings are painted on a canvas. The whole ship is three draw calls.
- *"Why does the ship wait for the menu to go?"* So that there is one thing to look at at a time. The black hole's clock never runs ahead of the
  menu's fade, however slow the computer is, so the last of the menu has gone before the ship lights its engines and turns to run.
- *"How does New Game work if there's a save?"* It reloads with `?newGame=1`, which clears the
  save, then removes that flag from the address bar so a later refresh continues instead of wiping
  progress. After the black hole the reload stays black: a mark in session storage tells the new page
  to start in the dark (`boot.ts`, `index.html`); a New game without the black hole reloads normally.
- *"Is the black hole safe for players sensitive to flashing?"* We measured it: every frame the game
  draws, checked against the web's accessibility rule for flashes (WCAG 2.3.1: no more than three a
  second over a large area). It first failed badly, about 17 a second, because swallowed glowing
  particles piled up on one pixel that the lens magnified. They are now removed when swallowed, and it
  measures under the limit. It is our own estimate, not a certified test.
- *"What if someone presses keys during the black hole?"* Any key or click after its birth plays the
  rest three times as fast. O (Settings) is ignored while it runs: a panel would pause it. If the
  graphics card stops drawing, a watchdog starts the game after 4 s, and the sound stops with the
  picture; a hidden tab doesn't count as stopped (`TitleScreen.collapse`).
- *"How do the tests skip it?"* They open the game with URL flags (`?skipIntro=1` and so on);
  any of those skip the title.
- *"Where's the text?"* `src/content/strings.ts` (`title.*`, `controls.*`, `credits.*`).

## Navigation map (`src/galaxy/MapController.ts`)
**What:** a solar chart and per-planet surface charts drawn on a canvas, with an HTML dossier
panel beside them. Set Course is how the player travels.
- *"Why canvas plus HTML?"* The chart animates every frame, which canvas is good at; text and
  buttons are easier to read and click as HTML.
- *"Where do the distances come from?"* `NAV` in `src/content/tuning.ts`: the same numbers the
  course-plot puzzle uses, so the two can't disagree.
- *"What bug did this fix?"* Travel had silently stopped working in August. We found it by writing
  a test that plays the level the way a player does.

## Level 3: Vessek Anchorage (`src/planets/vessek/`)
**What:** the Lantern Bay, town hall of a ring of stranded ships. Talk to Harbormaster Varro, and
a "rehearsal" white sky knocks the power out; bring it back before the food freezes, then read
the ledger that shows the pulse came early after you relit Kethra's Heart.
- *"How does the power puzzle work?"* `bus.ts` holds the rules and `busWorld.ts` puts them in the
  rooms: eight circuits on a bus that carries 6 units, each with a physical lever in the room it
  serves. The heaters need the pumps, everything needs the regulator, and two circuits (the dock
  lights and the hall lamps) switch themselves back on. The heaters and scrubbers need exactly 6,
  so those two have to be off and stay off: their lockout boxes are in the ducts. Each lever's tag
  is a note from a different crew, so reading the room solves it.
- *"What happens if you run out of time?"* The frost clock restarts and the bus drops back to the
  regulator. Lockouts already thrown, and everything else, are kept: failing costs seconds, never
  progress.
- *"Where do the stats matter?"* Engineering stamps each lever's load on its tag; perception marks
  the circuits that reset themselves and warns before they do; traversal opens the bent grate into
  the short duct; persuasion, insight or engineering open better bargains with Varro; archaeology
  reads the Kindling plate under the grate.
- *"What is there to find?"* Three things off the path, counted in the level's survey: the scope
  at the east port, Dace's chalk sky in her duct, and the seed book behind the last grow table
  (`src/content/discoveries.ts`).

## Characters (`src/characters/Figure.ts`)
**What:** every person in the game is built in code from simple shapes with few sides and flat
shading, so they match the low-poly model kits. They breathe, sway, and turn their heads to
follow you.
- *"What about the robots on Kethra?"* They are built the same way (`src/planets/kethra/robots.ts`):
  lathed bronze shapes, one outline each so you can tell them apart from across a clearing. They
  bob, turn to look at you, and cheer when their machine is mended. (The Aiveth, who used to live
  on Kethra, were removed with the old level; the figure builder still has their shape in it.)
- *"Why not download character models?"* The free models that fit were either creatures or needed
  animation rigs; building them in code kept one style and one licence (our own).

## The style bible and the scan line (`docs/STYLE_BIBLE.md`, `src/style.css`, `UIManager.ts`)
**What:** one written rulebook for colour, type, motion and sound, and one transition used for
every scene change: an amber line sweeps down the screen like the Wren's scanner.
- *"Why is amber used so little?"* It's reserved for "you can act on this": the main button, the
  E key, the focus ring. Sea-green means "you learned something". A colour always means one thing.
- *"Why that body font?"* Atkinson Hyperlegible was designed by the Braille Institute so letters
  that look alike (I, l, 1) can't be confused, which helps on a laptop at arm's length.

## Sound (`src/audio/AudioSystem.ts`)
**What:** every sound is made in code with the Web Audio API: no audio files. UI sounds are soft
tones in one musical scale (A minor pentatonic), so they're always in key with the music, which
is generated live: a slow chord plus notes picked at random, different for each place.
- *"Why generate the music?"* No files to download or license, it never loops audibly, and each
  place can have its own mood from a few numbers (the `BEDS` table).

## Pause, settings, keyboard-only (`src/ui/PauseMenu.ts`, `SettingsPanel.ts`, `src/content/controls.ts`)
- *"How does Esc pause when the browser uses Esc to release the mouse?"* The browser swallows that
  Esc, so the game listens for the mouse being released instead (`InputManager.onUserUnlock`).
- *"Can you play without a mouse?"* Yes: the arrow keys look around while W, A, S and D move,
  number keys pick dialogue options, Enter presses the focused button, Tab moves between buttons
  in menus.
- *"Where do the controls come from?"* One table, `controls.ts`, read by the player code, the
  Controls screen and the how-to-play document, so they can never disagree.

## The first load and the light budget (`ShipInteriorScene.applyLightBudget`)
- *"Why did the first load get faster?"* The graphics card has to compile a small program
  (a shader) for every material, and three.js writes every light into every shader. The Wren had
  41 lights. We kept the 16 that light the most of the room; the screenshots differ by about
  2 out of 255 brightness levels per pixel, and a fresh browser reaches the game about twice as
  fast (docs/PERF_LOG.md has the numbers).

## The motion system (`src/motion`)
**What:** one module for everything that moves: springs and damping for anything that follows a
target, tweens and timelines for anything authored, and a shared set of durations and easing curves
(the tokens) that the CSS uses too. Its conductor can hide the HUD, and it calms the background motion
during a big moment (the Heart waking, the cruise's title).
**Why:** one way to move, so the same kind of movement feels the same on every screen
(docs/DESIGN.md §3).
- *"Why does the jump feel the same on a slow laptop?"* The physics steps are written so the result
  doesn't depend on the frame rate: `tools/test-frame-rates.mjs` jumps at 30, 60 and 144 frames a
  second, and the peak is 1.000 m every time.
- *"What does reduced motion do?"* Settings → Reduced motion: no head bob, camera shake, zooms or
  sweeping camera moves; transitions become short fades.
- *"What does 'nothing animated for its own sake' mean?"* Things that loop are things you can act
  on (a button you can press, a beacon to walk to); the rest moves only when something happens.

## Kethra's mini-games (`src/planets/kethra/canopy/`, `src/planets/kethra/tasks/`)
**What:** MG2, the Canopy: the skiff drops through five layers of boughs in the dark; you steer it
and its lamp, and the lamp wakes the seed pods it touches, which light the boughs around them for a
few seconds (Shift brakes the fall). Then, on the ground, three tasks that work like the tasks in
Among Us: walk up to a machine, press E, a panel opens over the game, do one quick thing, and it
closes on "Task complete" while the valley changes behind it.
- **Light roots** (like Fix Wiring): drag each root to the socket with the same sign.
- **Sluice gates** (like Unlock Manifolds): press the ten gates in order, 1 to 10.
- **The Rite** (like Start Reactor): watch the Heart's pattern of lights and give it back; it grows
  by one each round. It only opens when the other two are done, and it ends the level.

**Why:** the team asked for Kethra to be rebuilt as a planet you explore, with robots to talk to
and tasks that are quick and instantly readable (DECISIONS D-42). The old third mini-game, the
Hush (a stealth game in the Heart's chamber), was removed with the old level.
- *"Do the stats matter here?"* Yes: Engineering 3, Perception 2 and Insight 3 each ease one task,
  and each task raises its skill by one.
- *"What happens if you fail?"* Nothing is lost. A root on the wrong socket springs back, a gate out
  of turn drops them all and you start from 1, a wrong note makes the Heart sing the round again.
  Esc steps back from any task. In the canopy the skiff climbs back to the last layer it passed.
  Tested by `test-mg2-flow.mjs` and `test-kethra-flow.mjs`.
- *"Where are the rules?"* `canopy/layout.ts` (the boughs) and `tasks/model.ts` (the three tasks),
  separate from the drawing, so `test-canopy-layout.mjs` and `test-kethra-tasks.mjs` check them
  without a browser. `land.ts` is the ground as numbers, and `test-kethra-land.mjs` checks that
  every machine, robot and find can be walked to.

## First light and the cruise (`src/ship/FirstLight.ts`, `src/galaxy/CruiseScene.ts`)
**What:** setting the first course starts First light: the cabin drops to emergency light and you
hold Space (or the mouse button) to push the throttle through four ignitions while a wave of power
runs from the stern to the helm; let go and it spools back to the last lit engine. Then the camera
passes out through the viewport into the cruise: the launch, the trip, the planet, and the skiff's
drop into the canopy (Kethra) or the docking (Vessek).
**Why:** the first time the ship flies should be something you do, not a cutscene; and the cruise is
where the next level is built, so there is no loading screen on the way out.
- *"Can I skip the cruise?"* Hold Space or Enter for under a second.
- *"Why 45 seconds?"* It covers the next level's build on a slow laptop; its last shot holds until
  the level is ready.
- *"How does it reach MG2 without a cut?"* The cruise's last shot eases onto MG2's opening framing,
  so the skiff keeps its place and size across the change.

## Fewer draw calls in the Wren (`src/ship/interior/batchStaticGeometry.ts`, `materialMerge.ts`)
**What:** the Wren is built from about 1,800 small meshes (every bolt, cable and light is its own
piece). After the room is built, pieces that look the same are merged into one, and pieces that
differ only in colour, shininess or glow share one material, with those values stored per vertex.
**Why:** each separate piece costs the graphics card a "draw call", and a school laptop runs out of
time for them first. On Performance the Wren went from 246 draw calls to 138 (budget 150), on Quality
from 500 to 334 (350) (DECISIONS D-40).
- *"Does it look different?"* The same 56 views rendered before and after differ about as much as
  the old build differs from itself between runs (0.1–0.2% of pixels), with one faint local
  difference on the big screens (D-40).
- *"What can't be merged?"* Anything that moves or that you interact with (the console's targets,
  the finds), and anything whose look animates on its own (flickering lights, the throttle).
- *"What if shadows are on?"* Merged pieces would share shadow settings, so on a machine drawing
  shadows the pieces are kept apart by their shadow settings as well.

## The story (`src/ship/story/`, `src/ship/wake/beats.ts`)
**What:** the prologue, the seven levels and the epilogue of the story bible (DECISIONS D-64). `beats.ts` is the list of what the
player is doing, in order. Each chapter is one file: `prologue`, `pods` (Quill), `weight` (Carrow), `price` (Mbeki), `run`, `home`.
**Why:** one list means that a save, the level select, ORION, the map and the tests all agree on where the player is.
- *"How does the game know where to put me when I continue?"* A save holds flags. The last checkpoint flag it has names a beat,
  and each beat knows where the player stands, which doors are open, who is awake and what is broken. `stress_tests/s01-checkpoints.mjs`
  continues from every one of them and looks.
- *"Can I get stuck by saying the wrong thing?"* No. Every answer goes on; two of the harbourmaster's need a stat and say so. What you say
  changes what it costs, not whether it happens.
- *"Why does the story start fifty minutes before the black hole?"* So that you drink your coffee knowing something the crew does not. New game shows
  you the end of the night; the first words after it say how long is left.
- *"How do the doors know when everybody has finished talking?"* They are not told: it is worked out first. Each line is on the screen for as long as it takes to
  read, by its number of words. `strikeScript.ts` adds those up, and the doors are given that long to come down. Write a longer line and they are slower.
- *"What if I am standing in the doorway?"* That door waits, two metres off the deck, until you are out from under it and on the side you can go on from. The rest go on without it.
- *"What are the hand and the clock?"* The one thing in the story you are shown before you can understand it: at 02:14 you got up and locked the helm. You find out when you play the log on the Bridge.
- *"What do the levels have to do with each other?"* What you pick up in one is what you build the repair kit from in the last. How you talk in
  one decides whether you can talk Brask down. And half a core left aboard is more hull when you run.

## The power board and its cabinet (`src/ship/relink/`)
**What:** the first puzzle: join five pairs of ports, and no wire may cross another. The board hangs in an opened electrical cabinet, with torn cables, a gauge, breakers and what
the crew have left in there.
**Why:** the cabinet says without a word that something was torn out here; and its gauge, BUS LOAD, says how far you are.
- *"Is anything on the cabinet part of the puzzle?"* No. It stands beside the board and never over it, and a click on it does nothing. `tools/test-relink-cabinet.mjs` takes a picture of the
  board with the cabinet and one without, at seven window sizes, and the two must be the same.
- *"Who painted it?"* It is drawn in code when the ship loads, once, on a canvas behind the board. Only two narrow strips at the sides are drawn again, for the cables that sway, the needle and the spark.
- *"How does the needle move?"* It is told how many circuits are joined, and a spring takes it there: that is the small swing past the mark and back.

## ORION's walking frame (`src/ship/orion/`)
**What:** ORION, the ship's voice, has a body: four steel slabs on one axle. It walks a few metres ahead of you to whatever there is
to do next. `body.ts` draws it, `gait.ts` walks it, `nav.ts` finds its way, `mind.ts` decides what it does, and `Orion.ts` joins them to the game.
**Why:** an arrow tells you where to go; somebody a few steps ahead who waits for you does it without being read.
- *"How does it walk without its feet sliding?"* A pad that is on the deck is kept as a fixed place in the ship. Each frame the body moves,
  and the leg's angle and length are worked out from the body back to that place. Playing a walk animation and sliding the body along does
  it the other way round, which is why feet skate. The slabs take turns in pairs, outer and inner.
- *"How does it know the way?"* From the data the ship is built from. The rooms and doorways in `shipLayout.ts` say which rooms to go through,
  and a grid read from the same solid boxes that stop the player says how to cross each one. Nobody drew its paths. It looks again at most
  four times a second.
- *"What if I go the wrong way?"* It lets you. It stops at about eight metres, turns to face you and blinks; if it cannot see you it comes
  back until it can.
- *"Why does it not scurry when I run?"* It is never allowed more than two steps a second, or to set its feet more than 1.7 metres apart. To go faster it steps farther, and
  when that is not enough it crosses the rest with all its feet off the deck for a quarter of a second, the way anybody running does.
- *"What if I run?"* It runs too, faster than you can on the straight. At a sharp doorway it is slower, because it can only turn as fast
  as it can plant its feet, so it gives up some of its lead there and makes it up after. If you do get past it, it may be put down again
  farther on, but only somewhere you could not see it go or come.
- *"How do you know it never disappears?"* `tools/test-orion-flow.mjs` follows it with real keys, stands still, walks off, turns back and
  runs past it, and checks every frame. `tools/test-orion.mjs` does the same over the whole ship without drawing it, some of it at
  random, and `tools/test-orion-walk.mjs` holds its feet to the deck.
- *"What if it gets in the way?"* It is not solid, it steps aside when you walk at it, it does not stand about in doorways, and E on it
  gives way to anything else you could use. While a puzzle or a scene has you, it stands still.

## What is outside the ship (`src/ship/outside/`)
**What:** everything you see of the *Wren* from outside: the opening, adrift, the graveyard, the two crossings, the Anchorage, the jump, the relay.
**Why:** it is one scene with eight shots, made once for the opening (or, in a game you continue, while you work on the Bridge's lock) and then kept beside
the ship. So a cut between inside and outside loads nothing.
- *"How are there so many ships in the graveyard?"* Six hulls, used over and over: the graphics card is told "this shape, in all of these places" once for each.
  Ninety ships on the lowest setting, a hundred and fifty above it, and the whole shot is about twenty draw calls.
- *"Is that the same ship as on the title?"* Yes, vertex for vertex. `tools/test-ship.mjs` compares them.
- *"Is the black hole in the opening a video?"* No: it is New game's, drawn by the same code. For every pixel near it the ray of light is followed past the hole in small steps and bent by gravity at each. Some fall in: that is the black
  part. Some come round from behind, which is why you see the far side of the glowing disk above the hole and below it at the same time. That is what a gravitational lens does.
- *"Why is the ship not bent as well?"* (`bentSky.ts`) It is nearer to us than the hole is, so its light comes straight to us. The sky is drawn first, by itself, into a picture nobody sees; the black hole is drawn from that picture, and looks
  up in it where each bent ray ends; and then the ship and the rocks are drawn on top, as they are.
- *"How does everything fall into it?"* (`infall.ts`) By one formula. Something that falls to a hole from far away has, at every moment, a distance to the power one and a half that shrinks evenly with time. So nothing has to be
  simulated: give it the time and it says where each speck and rock is, slow far out and very fast near the hole.
- *"How does the asteroid break?"* (`breaking.ts`) It is broken from the start. It is cut into 26 pieces as it is made, with rough faces inside, and they are drawn together so that no crack shows. Later the side nearer the hole is sent off first.
- *"Why does the ship not fall in?"* It is fifty minutes too early. The hole stops ten ship lengths away, and the scene cuts to people who have no idea.

## Talking to people (`src/ui/Conversation.ts`, `src/ship/story/talk.ts`, `framing.ts`)
**What:** look at somebody and press E: the camera goes to them, they say something, and up to three things you can say back stand on the right.
**Why:** a choice you scroll through is read; a line of small print saying "press 1 to 3" is not. And everybody aboard works the same way, so it is learned once.
- *"Why does the camera come closer?"* So that you see who is speaking, not where you happened to be looking. It takes a step at the most and a longer lens for the rest, or it would go through the table.
- *"What stops a key I am still holding from picking an answer?"* A key only counts if it was pressed after the answers came up, and a quarter of a second later at that.
- *"How is it tested?"* `tools/test-talk.mjs` talks to everybody with real keys and a real mouse, and measures that the camera is there in half a second and puts you back exactly where you stood.

## The run (`src/ship/story/run.ts`, `src/ship/check/`)
**What:** three stretches of the debris field with things breaking, and the lever at the end. Every time in it is in the `RUN` table of `src/content/tuning.ts`.
**Why:** it should feel out of control and never be unfair.
- *"What stops it getting impossible?"* Never more than two things at once: one that is due waits for the others. While your hands are on a repair its clock stands still.
  A miss costs a moment. Hull gone, the stretch begins again with at least 70 of 100.
- *"Is it random?"* The breakages are not: the same ones at the same seconds, so it can be tuned. The knocks on the hull are.
- *"What did you test?"* `tools/test-story-flow.mjs --part=run` plays it going right; `tools/test-run-lost.mjs` plays it going wrong, and does all three kinds of
  repair with real keys, clumsily.

## The flight to Kethra (`src/archive/ship/approach/`) *(archived with D-64: the debris laser is back)*
**What:** the second half of Level 2. From the seat in the Flight Bay the player flies the Wren, seen from
behind, through the asteroids to the planet Kethra. `sim.ts` holds the rules and knows nothing about the
screen; `ApproachScene.ts` draws what they say and feeds them the player's hands; `hud.ts` is the display;
every number is in the `APPROACH` table in `src/content/tuning.ts`.
**Why:** the owner asked for it in place of the debris laser (DECISIONS D-59): no gun, the title screen's own
ship, a planet that grows, and always a way through.
- *"How do you know there is always a gap?"* Rocks come in groups, and a whole group is worked out before any
  of it is in sight. First a gap is chosen that the ship has time to reach, then rocks are put round it. If
  there is anywhere the ship could be from which it could not get past, the group gives up rocks until
  there is not. `tools/test-approach.mjs` checks that without trusting the code that does it: it writes down
  every rock of a flight, then searches backwards from Kethra for the places from which some way of steering
  still gets there untouched. It finds all of them, even with numbers far harder than the game's.
- *"How does it get harder?"* Speed, the time between groups, how many rocks, their size, their drift, how
  wide the gap is and how far it is from the last one each go evenly from one number at the start to
  another at Kethra. In the last third three times as many rocks go by as in the first.
- *"Which number would you change to make it easier?"* More `HITS`, or a smaller `GAP_MOVE`, which is how far
  each gap is from the last. Not `SPEED`: slower rocks hardly help. To make it harder, the same two the other
  way, or a narrower `GAP`. `GROUP_SECONDS` cut by much does the opposite of what one would think: with no time
  to reach the next gap the game leaves rocks out, and the flight gets emptier.
- *"Why does the planet grow slowly and then all at once?"* It is drawn as big as a world that size looks
  from the distance on the counter. Things do that when you drive towards them too.
- *"Is it the same planet and ship as the title's?"* Yes, and the same sky and the same stone: the code that
  builds each is called again, with the light turned for a view from behind. The flight ends on the title
  screen's view of Kethra.
- *"What happens to the inside of the ship meanwhile?"* It is put aside whole and brought back afterwards, so
  there is no loading on the way back (`Engine.setScene`, `keep`).
- *"How hard is it?"* Pretend players of several kinds fly it in the test: one who sits still hardly ever gets
  there (about one flight in five hundred), a slow beginner does on the first try about three times in four,
  and one who goes from gap to gap is never touched. A flight lost twice comes a little slower, and slower
  again each time after; the game never says so.

## The guide trail (`src/archive/ship/guide/`, `src/archive/ui/GuideTrail.ts`) *(archived with D-64)*
**What:** arrows on the floor that lead to the objective. `route.ts` works out where they lie, and
`GuideTrail.ts` draws them.
**Why:** players got lost with only a small chevron at the edge of the screen to go by (DECISIONS D-61).
- *"How does it know the way?"* It asks the path-finder ORION walks by. The rooms and doorways say which
  rooms to go through, and a grid over the player's own colliders says how to cross each one. It keeps a
  copy of its own because the player is narrower than ORION and fits where it does not.
- *"Doesn't that cost a lot?"* It asks only when the objective changes or the player has left the way, at
  most twice a second. In between, each frame only moves ten arrows a little, and they are the same ten
  every time: none is made or thrown away while you play.
- *"Why don't the arrows slide along with you?"* Each one's place is counted from the *end* of the way, not
  from the player. So walking does not move it: it only drifts slowly toward the objective, to show which way
  that is.
- *"Why don't they flicker where they touch the floor?"* Two surfaces at one height fight over which is in
  front. The arrows are drawn 3 cm up and compared with the floor as if they were a little higher still
  (over the Watch Room's raised plates, 11 cm), so nothing lying flat on the deck can cut into them, and a
  wall or a crate still hides them.

## The seams test (`stress_tests/s15-seams.mjs`)
**What:** the stress scenario for where the two branches' work met (2026-10-25): no look prompt
over MG1's win, a held Enter on Chapters not replacing your save, the first jump after a skip,
chapter snapshots, Kethra's step and loam, the quality switched mid-room, the ` readout, and the
console guide after a failed download. Section H (2026-10-31) does the same for New game's black hole:
O pressed mid-event, the reload into the dark with a save and the usual one without the event, frames
stopping, a hidden tab, nothing loading after it, and flashing.
- *"Why a separate test?"* Its checks for the bugs failed on the build before the fixes and pass
  after, so they keep the bugs from coming back; the rest guard things that already worked.
