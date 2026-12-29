# Changelog for the team

Every meaningful change from the level 3 / art direction / performance session. Each entry lists
what changed, why, the rubric line it serves, and what to say to a judge in two sentences.
Measured numbers cite their files; the rest is description.

---

## The first opening is back, with a black hole in it (2026-12-29)

Details: DECISIONS D-69. On its own branch, not on `master` yet. Clip: `docs/screens/prologue-polish/3-opening-look-right.gif`.
- **The opening:** the dark blue one is back, exactly as it was: along the *Wren*'s side, a warm star behind her, toward a lit window with the crew in it. But it does not go in at the window any more. The view turns slowly to the
  right, past her bow, and there is the black hole, on its way to her: gas, dust, rocks and whole asteroids going into it, and the starlight bent round it. It gets bigger until the picture cuts to the Commons, where nobody knows.
- **The pink and gold sky is gone.** Nearly half of the old picture was pink; now less than a hundredth is.
- **It has a sound:** a low rumble that grows with the hole, asteroids going by and cracking, and then nothing at all as the picture cuts. The stand-in music goes out of tune as the hole comes.
- **How long it is:** 21 seconds (it was 13, and the first one was 30). Holding Space still skips it.
- **What did not change:** the title and its black hole, the line "fifty minutes earlier", the caption's words, and everything from the coffee on.
- **How to change it:** `OPENING` in `src/content/tuning.ts`: how long the glide, the look and the hole's coming are, how big the hole gets (`HOLE.SIZE`), and each asteroid. What is drawn round the hole is in `src/ship/outside/infall.ts`.
- **How to check it:** `node tools/test-opening.mjs`. It holds the first seconds to the original build and counts the colours in the picture.
- **Rubric line:** storytelling (you see what is coming, and the crew does not), polish.
- **To a judge, in two sentences:** "Every ray of light in that picture that passes near the black hole is bent round it by the real formula, so the ring you see is the far side of its own disk. And nothing in it is a recording: the asteroids
  come apart in code, and where each piece is at any moment is worked out from the clock, so it looks the same on a slow computer."
- **Still open:** nobody has seen it on a real graphics card or heard its sounds; they were measured. The opening still has no music of its own.

## The old way into the black hole is back (2026-12-28, the evening)

Details: DECISIONS D-68. On `master`, and live. Clip: `docs/screens/prologue-polish/2-ship-turns-and-is-whirled-in.gif`.
- **New game:** the ship does again what it did until 10 December: it lies still, lights its engines, turns right round to run, is dragged back, and then whirls round, faster and faster, as the hole takes it. The lurch, the
  flicker of its lamps and the struggle are out, and its old sounds are back with it. It is three seconds shorter: six from the click to black.
- **What did not change:** the menu still fades out whole before the ship moves; "fifty minutes earlier" and everything after it.
- **Better on a slow computer:** the black hole now keeps pace with the menu's fade, and no longer has to stop and wait for it.
- **How to change it:** the beats are in `src/galaxy/title/singularity/timeline.ts`, the ship's way in `driveShip` in `singularity.ts` beside it. The struggle is kept in `src/archive`, and its README says how to have it back.
- **How to check it:** `node tools/test-title.mjs <address> --only=newgame,slow`.
- **Rubric line:** polish.
- **To a judge, in two sentences:** "We tried two other ways for the ship to go, one where it fights the black hole, put them side by side, and went back to the first one. The menu is always gone before the ship moves, however slow the computer is,
  because the black hole's clock is tied to the menu's fade."

## A quieter way in, and an opened cabinet (2026-12-28, later the same day)

Details: DECISIONS D-67. On `master`, and live. Clips: `docs/screens/prologue-polish/`. The board, before and after: `docs/screens/relink-ports/`.
- **Leaving the title:** whatever starts play (New game, Continue or a level), the whole menu fades out together in a little over a second. Nothing is pulled into the hole any more, and nothing
  happens to the ship until the last of the menu has gone.
- **The ship budges first:** a tug, a dip of the nose, a shudder, its lamps out and on again, and it is caught. Only then does it run, lose, tumble and go in, as before. (Out again since: see above.)
- **The opening:** "fifty minutes earlier" the *Wren* is seen from behind, every light on her lit, in a galaxy full of colour. All is well. Then the view turns slowly to the right, to open
  space, where something very small and very far off is bending the stars into a ring. It does nothing to the ship. Then you are standing in the Commons.
- **The power board hangs in an opened cabinet.** Its door swings open as you press `E`. Round the board are torn cables, one of them still sparking now and then, a burnt connector, and what
  the crew left there: a wiring diagram, a warning label, Carrow's checklist, a screwdriver. A gauge, BUS LOAD, goes up a step for each pair you join and stands in the green with the last; five
  lamps go from red to green; and at the end three breakers go over one by one. The board itself is exactly as it was, and as large.
- **A little music in the opening.** There is no track for it in `public/music` yet, so it was silent. A quiet stand-in plays there until there is one, and then it is gone by itself.
- **What did not change:** the coffee, the lockdown, passing out, ORION's walk, talking and the *Meridian* were held to the brief again and left as they were. So was everything after the prologue.
- **A bug found on the way:** on a slow computer, every animation of the menus ran up to twice as fast in a slow frame. Mended for the whole game.
- **How to change it:** `TITLE_FADE`, `OPENING` (`WARP` is the thing far off) and `RELINK_CABINET` in `src/content/tuning.ts`; what is written on the cabinet is in
  `src/content/strings.ts`, under `relink.cabinet`.
- **How to check it:** `node tools/test-title.mjs <address>`, `test-opening.mjs`, `test-relink-cabinet.mjs`.
- **Rubric line:** design (the gauge tells you how far you are without a word), storytelling (it starts beautiful, and one thing in the picture is wrong), polish.
- **To a judge, in two sentences:** "The thing on the horizon in the opening is the black hole you saw when you pressed New game, drawn by the same code at a hundredth of the size. And the power
  board's cabinet is only there to be looked at: we have a test that takes the board's picture with and without it, and the two have to be the same to the pixel."
- **Still open:** as below: the frame rate on a real graphics card, and the new sounds by ear.

## The opening and the prologue, polished (2026-12-28)

Details: DECISIONS D-66. On `master`, and live. The menu, the ship's pull and the opening are different again since: see above.
- **New game:** the menu is swallowed again, one piece after another, each on its own curve into the hole. Then the ship fights: it lights its engines, holds for a
  moment, loses, tumbles, and is pulled in and drawn out until it is gone.
- **The opening:** it says that what you just saw is still to come. "Day 23, 01:40, fifty minutes earlier": the *Wren* from close by, calm, and as the camera
  goes back, a small dark spot far ahead of her that grows. Then you are standing in the Commons with the crew.
- **The coffee:** the machine glows and steams on the counter with a small arrow bouncing over it. Stand about for six seconds and Carrow tells you where it is.
- **The lockdown:** the doors come down slowly, one at a time, and the last of them shuts on the last word anybody says. You can walk about all the while, and
  no door shuts with you on the wrong side of it. Then "Follow ORION", to one sealed bulkhead and to another, with the lights going out behind you. Then the deck,
  a hand on a lever, 02:14, and white.
- **ORION's walk:** long, unhurried steps. It goes faster by stepping farther, never by shuffling.
- **Talking:** the camera goes to whoever you talk to, and what you can say stands on the right as up to three large buttons. Mouse, `W` and `S` or the arrows,
  `E`, `Enter`, `Space`, `1` to `3`, and `Esc` to leave. Each of the crew has a talk of their own over the coffee.
- **The lost freighter is the *Meridian*.** The old name did not read as a ship. The other two lost ships are the *Halcyon* and the *Vesper*.
- **The power board** has a new look: eight-sided metal ports with a lamp in them, thick rubber cables with clamps, a brushed-metal panel. The rules, the board and the hints are the same.
- **Lighter to draw:** on Quality the ship takes a third fewer draw calls than before, with the same picture, and the Commons on that night is inside the budget on both settings.
  Nobody had measured that night before, and it was over.
- **What did not change:** everything after the prologue but how talking looks and the ship's name; saves; the music.
- **How to change it:** the lines are in `src/content/strings.ts` (make one longer and the doors take longer by themselves), the numbers in `src/content/tuning.ts`:
  `OPENING`, `PROLOGUE`, `LOCKDOWN`, `PASSING_OUT`, `ORION`, `SPEECH`.
- **How to check it:** `node tools/test-title.mjs <address>`, `test-opening.mjs`, `test-prologue.mjs`, `test-talk.mjs`, `test-orion-walk.mjs`, `test-relink.mjs`.
- **Rubric line:** storytelling (you know from the first line that this night goes wrong), design (nobody is told what to do while somebody is still talking), polish.
- **To a judge, in two sentences:** "The black hole you see when you press New game is fifty minutes away from where the story starts, so you drink your coffee knowing something the crew does not.
  And the doors do not run on a timer: they run on how long the lines take to read, so nothing shuts before you have been told why."
- **Still open:** the frame rate on a real graphics card and the new sounds by ear. There was neither to check them with.

## ORION walks with you again (2026-12-27)

Details: DECISIONS D-65. On `master`.
- **What changed for a player:** ORION has its old body back, the four steel slabs on one axle, and it is the one that leads now. It walks a few
  metres ahead to whatever there is to do next, stops and turns to you when you stop, comes back if it loses you, runs when you run, and
  points the thing out when you are there. In the blackout its lamp is the light you follow. Stop, look at it and press E to ask it something, or to tell it to stay.
- **What went away:** the small floating drone the story bible has in that place. It was in the game for a day.
- **How to change it:** how far ahead it keeps, when it waits and how fast it walks are the `ORION` table in `src/content/tuning.ts`.
- **How to check it:** `node tools/test-orion-walk.mjs` (its walk), `node tools/test-orion.mjs` (how it leads), and `node tools/test-orion-flow.mjs` (in the real ship, with real keys).
- **Rubric line:** design (a guide who is somebody, in place of an arrow), polish (its feet never slide, and it is never seen to jump).
- **To a judge, in two sentences:** "Nobody animated that walk: a foot on the deck stays where it was planted, and the legs are worked out from there every
  frame. It finds its own way from the same solid boxes that stop you, so when we move a table it walks round it."

## The story bible: from a four-minute ship to a twenty-minute story (2026-12-25)

Details: DECISIONS D-64. On `master` since 2026-12-26.
- **What changed for a player:** the game tells the Kessic Drift story from start to finish. It opens on a warm, ordinary night with
  a crew of four and takes it away in under a minute. You wake alone, bring the power back, clear the hull, and hear your own voice
  tell you what you did in the seventeen minutes you cannot remember. Then you wake the others one at a time: a thaw held steady by
  hand, a walk across open space to a dead ship, a bargain at the Anchorage where somebody you know walks in. And then all of you
  run for the edge while the ship comes apart. Seven levels, a prologue and an epilogue.
- **What leads the way:** ORION's Lantern, a small drone with a lamp (since 2026-12-27 ORION's walking frame: see above). It stays a few steps ahead, waits when you stop, lets you pass, and
  comes round again. There are no arrows any more. If you have been on one thing for 45 seconds a small amber diamond says where it is.
- **What is easier to read:** the first wiring puzzle. One dark board, plain squares, and pairs of round ports with the same colour and the same
  word. The rules are the same; the blueprint, the scorch marks, the voltages and the symbols are gone.
- **What did not change:** the title screen, the black hole, the ship and all its rooms, the arcade cabinet, how you move, saves, and the music:
  no cue was added or moved. That part is the owner's.
- **What was put away:** the flight to Kethra, ORION's walking frame (back since 2026-12-27), the arrows on the floor, the four endings and the optional check of the
  aft systems. The bible has something else where each of them was. They are whole, in `src/archive/`.
- **How to change it:** every line anybody says is in `src/content/strings.ts`, by chapter. Every number (how long the thaw is, how often the
  hull is hit, when the marker comes up) is in `src/content/tuning.ts`. The chapters are one file each in `src/ship/story/`.
- **How to check it:** `node tools/test-story-flow.mjs http://localhost:4180/kethra-adventure/` plays the whole story with real keys;
  `--part=run` plays one part, and `--timing` plays it at a person's pace.
- **Rubric line:** storytelling (a beginning, a loss, and people to bring back), design (every new puzzle is a different kind of thing to do, and
  what you learn or find in one changes a later one), polish (no loading bar between inside and outside).
- **To a judge, in two sentences:** "The first three minutes give you a crew, and the next seventeen are about getting them back. Everything you do
  on the way is used at the end: the salvage you picked up, the people you woke, and how you spoke to the one who drove the bargain."
- **Still open:** the music for the new scenes, and playtests by people who have not seen it.

## The animations run smoothly, and a hunt for bugs (2026-12-25)

Details: DECISIONS D-63. On `master`. Numbers: `docs/PERF_LOG.md`, 2026-12-25.
- **What changed for a player:** the freezes in the scenes that play by themselves are gone or far shorter, most of all in the
  opening, whose camera used to stop dead at five seconds on a slower machine. Menus, keys and jumps can no longer break a scene, the browser's Back
  button works, and Settings does what it says and goes on doing it.
- **What did not change:** how any of it looks or plays, how long it is, the story, the saves. No animation was removed, shortened or
  simplified. Pictures of the old build and the new one were compared at the same moments.
- **Why:** the owner asked for it: "My game lags badly, mostly during animations, and it has bugs."
- **What the lag was:** hardly ever the animation itself. It was other work being done under it: the whole ship was built while the opening
  played, lighting programs were compiled as the player woke, and a scene was taken down in the same frame as the next was put up. That work now goes
  between the frames in small pieces, or waits for a moment when nothing moves.
- **Not known yet:** the frame rate on a real graphics card. There was none to measure on.
- **How to check it:** on a machine with a graphics card, `npx vite preview --port 4180 --strictPort` and `node tools/perf-scenes.mjs`. After a change to a
  scene, a menu or a control, `node tools/test-interruptions.mjs` (nothing is drawn, so it runs anywhere).
- **Rubric line:** technical skill (measured before and after, one cause at a time), polish (fewer stalls in the scenes, and none of the stuck states we found).
- **To a judge, in two sentences:** "We recorded every animated scene, found that the stutter came from loading work landing in the middle of
  them, and moved that work to where nobody can see it, without touching the animations. Then we set out to break the game the way an impatient player would,
  and what we found and fixed is now a test."

## Every cutscene, brought up to the black hole (2026-12-24)

Details: DECISIONS D-62. On `master`. Pictures, before and after: `docs/screens/cutscenes/`.
- **What changed for a player:** every scene that plays by itself now has its own light and its own moment, the way
  New game's black hole does. The opening's white sky turns the Wren into a black shape, and when the dark comes
  back it is another sky with another star. Waking is seen through eyelids that will not stay open. The lights come
  back one breaker at a time and then all at once. You see Kethra from the seat before anything else happens. The
  view really goes out through the bridge's glass. And the four endings are four different shots: a sunrise, an
  engine that will not hold, an eclipse, and a hull turning over in the dark.
- **What did not change:** the story, every caption, the skips, the checkpoints and saves, the puzzles, the flight, and
  the black hole itself. The whole game still fits its 4:30.
- **Why:** the owner asked for it: next to the black hole the other scenes looked like they came from a cheaper game.
- **How to change one:** each scene aboard is a file in `src/ship/wake/cine/`, with its beats in seconds at the top. The
  endings' differences are one table, `src/ship/outro/looks.ts`. What they share is `src/cinema/`. After a change,
  `node tools/capture-cutscenes.mjs shots wake` takes its pictures on any machine, however slow, and
  `node tools/cutscene-motion.mjs shots` says whether the view jumps or the picture flashes.
- **Rubric line:** polish (one level of craft from the first click to the end card), technical skill (one screen pass
  shared by every scene, and not one light added aboard), storytelling (each ending is told by its own shot).
- **To a judge in two sentences:** "Every cutscene is drawn live by the same small toolkit: one full-screen pass, a camera
  with weight, and light borrowed from lamps that are already in the room. So each could have a moment of its own
  without costing the ship anything while you play."
- **Still open:** frame rates on a real graphics card, and how the new sounds sound to a person: they were measured
  here, on a machine with neither.

## The guide trail: arrows on the floor that lead to the objective (2026-12-24)

Details: DECISIONS D-61. Merged into `master` on 2026-12-24, so the production site has it.
- **What changed for a player:** glowing yellow arrows on the floor lead to the next thing to do, round the
  furniture and through the doorways. Walk another way and they find the way from there. Close to the thing
  they give way to a ring to stand on, with the bouncing arrow over what to use. **Guide Trail** in Settings
  turns it off, and the marks there were before come back.
- **What did not change:** the objectives, the map, ORION, and how the player moves. The arrows cannot be
  bumped into.
- **Why:** the owner saw players get lost. The old mark was a small chevron at the edge of the screen.
- **To change how it looks:** `SPACING`, `LENGTH`, `COLOR` and `SPEED` in the `GUIDE` table of
  `src/content/tuning.ts`.
- **Rubric line:** directions and usability; technical skill (path-finding over the ship's own rooms, one draw
  call however many arrows).
- **Still open:** no person has played it, so whether it is clear enough, or too much, is for a playtest to say.
  At one place in the Watch Room it makes 151 draw calls on Performance, one over the budget (`docs/PERF_LOG.md`).
- **To a judge, in two sentences:** "Players were getting lost, so the floor now shows them the way, and it is
  worked out from the same rooms and walls the ship is built from, so it is right even if we move the
  furniture. It is one draw call on a school laptop, and anyone who would rather explore can turn it off."

## The blackout can be seen in (2026-12-24)

Details: DECISIONS D-60. Pictures: `docs/screens/blackout-lighting/`.
- **What changed for a player:** from waking until the power is back, the deck, walls and furniture can be made
  out. The ship is cold blue with amber backup light, and the power board throws a red glow you can see from the
  Commons. When the lights come back, the ship goes from blue to its usual look.
- **What did not change:** the powered ship, the puzzles, the story, the controls and the draw calls.
- **Why:** the lights were turned down into the range that the colour grade flattens to one grey.
- **To a judge, in two sentences:** "Our dark ship was unreadable, and making the lights brighter only made fog. The
  real fault was a colour setting made for the lit ship, so the blackout now has its own."

## You fly the ship to Kethra: the debris laser is gone (2026-12-24)

Details: DECISIONS D-59. Branch `claude/gifted-knuth-p235ee`, merged into `master` on 2026-12-24 (pull
request 5), so the production site has it. Pictures: `docs/screens/flight/setting-off-to-kethra.jpg`.
- **What changed for a player:** the second half of Level 2 used to be a gun in a glass dome and rocks to
  shoot. Now you sit in the same seat and fly the ship. The view goes outside, behind the Wren, with rocks
  drifting past and the green planet Kethra ahead. You steer with the mouse, W A S D or the arrow keys, and
  dodge. The line at the top runs from the ship to Kethra with the kilometres left, and Kethra grows from a
  small disc until it fills the view. It starts gently and gets fast and thick with rock, but there is
  always a gap. A hit shakes the view, turns it red at the edges and takes one of four marks off the hull;
  with none left the ship goes dark and drifts, and Space starts the flight again. T has ORION mark the gaps
  with blue rings. At the end the ship swings round over the planet, as on the title screen, and you are
  back in the seat with Kethra outside the glass and the Bridge to reach. The Turret Bay is now the Flight
  Bay, and Level 2 is FLIGHT.
- **What did not change:** where it comes in the story and what follows it, the checkpoints, saves made
  before it, how a slip counts toward the ending, and everything else in the game. The arcade cabinet's own
  little shooter is a different game and is still there.
- **Why:** the owner asked for it. It also puts the ship from the title screen in the player's hands, and
  gives the game's name a place you get to.
- **Always a way through:** a group of rocks is worked out before any of it is in sight, a gap first and then
  the rocks round it. A test searches every flight backwards from Kethra and finds a way through from
  everywhere in the lane, even with numbers far harder than the game's [sourced: `tools/test-approach.mjs`].
- **The numbers to change** are at the top of the `APPROACH` table in `src/content/tuning.ts`, each with what it
  does beside it. `SECONDS` is how long the flight is; longer is also harder, as the hull has to last. For how
  hard, `HITS`, `GAP_MOVE` and `GAP` change it most, then `GROUP_SECONDS` and `ROCKS`; `SPEED` changes how it
  looks and feels. Run `node tools/test-approach.mjs` after: it says whether there is still always a way
  through, and how a beginner would do. If `HITS` changed, `node tools/gen-controls-doc.mjs` writes the
  how-to-play guide again.
- **Rubric line:** game design (a flight that teaches itself, gets harder and can always be flown), technical
  skill (a fairness rule that is proved, not hoped for), polish (one ship, one planet, one sky), storytelling
  (you reach the planet the game is named after).
- **Still open:** how it feels in a person's hands, and whether the difficulty is right for them: it was set
  with pretend players (`docs/PLAYTEST_REPORT.md` asks). Frame times on a real laptop.
- **To a judge, in two sentences:** "Every group of asteroids is worked out before you can see it: the game
  picks a gap the ship has time to reach, puts the rocks round it, and takes rocks away if there is anywhere
  you could be that has no way past. Our test doesn't trust that code: it records a whole flight and searches
  backwards from the planet to prove there was a safe way from everywhere."

## Living engines and finished rooms: two working drives, the crew in cold sleep, and a room behind every door (2026-12-23)

Details: DECISIONS D-58. Branch `feat/engines-and-rooms`, from the end of `integration/whole-ship-final`
(`79c6f02`), with the arcade, ORION's walking frame and the one ship merged into it; merged into `master` on
2026-12-24, so the production site has it. Pictures: `docs/screens/engines-and-rooms/index.html`.
- **What changed for a player:** the two engine rooms have drives that run: four pistons in a wave, a
  core that flares as they land, steam, a big release every fourth cycle, a catwalk to climb to, and a
  sound that comes through the hold's doorways as a heartbeat. The six sealed doors are gone. Eight
  rooms open as you walk up to them: the Med Bay, Security, a Staff Room, the Crew Quarters, the Survey
  Office, Life Support, Comms and the Deflectors. Each has things to sit in, read or work. The Med Bay
  matters most to the story: Carrow and Mbeki are in two cold-sleep capsules and both are critical,
  and the third capsule is yours. Having seen that, the crew panel at the helm says so too.
- **With ORION and the arcade:** asked to walk along, ORION comes into the new rooms, the doors part for
  it, and it has a remark in each. It keeps quiet while the player is sitting down. The arcade cabinet
  stands by the Survey Office's door.
- **What did not change:** the three levels, their puzzles, the story's beats and the endings. No level
  needs any of these rooms, and in the blackout their doors have no power.
- **Why:** the engine rooms were one glowing drum behind bars, six doors led nowhere, and the Bridge,
  the Turret Bay, Electrical and the hold were half empty.
- **Measured on an Intel laptop:** all 30 views inside both draw budgets (worst on Performance: 148 calls of
  150, 147k triangles of 150k). On Performance the rooms that existed before run as they did, and the engine
  rooms hitch less than they did. No room is under 1.5 things to 10 m² (seven were thin). No shader is built
  once the player has control. New game takes no longer; Continue takes about 2 s longer on that laptop.
  [sourced: docs/PERF_LOG.md, 2026-12-23]
- **Still open:** no person has played it. A few frames in 200 pass 50 ms in four of the new rooms and the
  engine rooms on that laptop, as in the rest of the ship. On Quality there, the slowest frames in the aft
  half got slower. `tools/save-check.mjs` fails four checks, and did before this work.
- **Rubric line:** environment design and storytelling (the crew are now people whose cabins, mugs and
  letters can be found), sound design (made in code, no recordings), technical skill (every room inside
  the draw budget with no new permanent light).
- **For the team to check:** twenty choices the brief left open are listed in D-58. The ones most worth a
  look: the crew's cabins and what they say about each person, ORION's new lines in
  `src/content/strings.ts`, and Mbeki's letter, which reuses the archived text word for word.
- **To a judge, in two sentences:** "Every door on the ship used to be a painting of a door, so we built
  the rooms behind them and put the story in the objects: you find out how bad things are by walking up
  to two people asleep in capsules, not by reading a log. To keep that running on a school laptop, all
  eight rooms share four sheets of lettering and pictures, nothing is drawn until its door opens, and we
  wrote a tool that counts how full each room is so that none was left bare."

## One ship: the one on the title screen is the Wren from first to last (2026-12-24)

Details: DECISIONS D-57. Branch `claude/gifted-knuth-p235ee`, merged into `master` on 2026-12-24 (pull
request 4), so the production site has it. Pictures: `docs/screens/one-ship/title-opening-ending.jpg`.
- **What changed for a player:** the ship over the menu is now the ship in the game. After New game it
  is the one that crosses the dark on blue engines, goes dead under the white sky, and comes back in
  amber from bow to stern; the small grey freighter that used to do that is gone. The last shot flew
  this ship already, and now shows it in the same light as the title. Two screens in the Watch Room draw
  its real outline from above, and a small ship painted outside the Watch Room's window is gone.
- **What did not change:** how the game plays, the opening's length, its four lines, its sounds and its
  skip, and the title screen itself.
- **Why:** the owner asked for the title's ship to be "OUR ship for the entire game". Two different
  ships also made the first minute hard to follow: the one a player had just been shown was not theirs.
- **Measured:** the opening draws in 12 calls a frame on the Performance tier, where it took 18, and 22
  on Quality, where it took 28; 43,000 triangles, where it was 5,600 (both inside its budget)
  [sourced: docs/PERF_LOG.md, 2026-12-24].
- **Rubric line:** polish (one ship, one light), storytelling (the ship you wake is the one you saw).
- **Still open:** frame times of the opening on a real laptop; whether players know the ship for the one
  on the title (`docs/PLAYTEST_REPORT.md` asks).
- **To a judge, in two sentences:** "The ship behind the menu, the ship in the opening and the ship in
  the last shot are one model, built in code and lit by its own shader. When it loses power, the shader
  puts out its lamps, and brings them back by comparing each lamp's place along the hull with a front
  that moves from bow to stern."

## ORION's walking frame: the ship's companion on the deck with you (2026-12-22 and 23)

Details: DECISIONS D-56. The brief is DESIGN §10.5, and `docs/ORION_CHECKLIST.md` lists every line
of it with what implements it and what proves it. Branch `claude/gifted-knuth-p235ee`, merged into
`master` on 2026-12-23 in two parts (pull request 2, then the rest of its review's fixes), so the
production site has it.
- **What changed for a player:** once the power is back, a machine of four tall steel slabs stands
  up in the Commons beside Electrical's door. ORION, until now a voice in the captions, has a body.
  It walks on the slabs, two at a time, and comes over once. Look at it and press E for a small
  card: 1 asks which way the next thing is (it points and says), 2 has it walk there ahead of you,
  waiting when you fall behind, 3 has it walk along with you until you tell it to stay. E again puts
  the card away. It moves out of your way, does not stand about in doorways, shows on the minimap
  as four small bars (Settings can hide them), and the game never needs it: every door, puzzle and
  ending is the same if you never touch it.
- **Why:** the brief asks for a companion that is in the room, not only a voice. A first-time
  player who is lost has someone to ask; one who is not is left alone.
- **Put right in the second part:** told "Stay here", it stays. It no longer takes a player who is
  about the aft check for a lost one. Its card stays up when you stop it at pace. A choice from the
  card is answered at once, in the middle of whatever it was saying, and a remark cut short that way
  is made in full another time. It waits for you in the open, not in a doorway; says nothing about a
  sealed door before you have tried it; and has one collar lamp, where two could be read as eyes.
- **Measured:** the body is one draw call and 800 triangles on every tier, and all 19 lit views stay
  inside both tiers' budgets with it in them [sourced: `docs/PERF_LOG.md`, 2026-12-23]. A pad on the
  deck does not slide: 3.7e-15 m at most over eleven walks at 10 to 240 frames a second. 259
  logic checks pass in Node, and 274 in the browser test, which plays the story with the frame
  in nine sections [sourced: DECISIONS D-56, Tests].
- **Rubric line:** technical skill (a walk in which a planted foot stays planted, way-finding read
  from the ship's own layout and colliders, one draw call), game design (a guide that is optional
  and neither blocks nor spoils), polish (its own sounds and lamps).
- **Still open:** how the walk, the sounds and the lines feel to a person; frame times on a real
  laptop (D-56, Remaining).
- **To a judge, in two sentences:** "ORION's body is four slabs on one axle, and it walks by
  planting two of them and carrying itself over them, so a foot on the deck is a fixed place in the
  ship and cannot slide at any frame rate. It finds its own way from the same rooms, doorways and
  colliders the player uses, with no hand-drawn paths, and the game never needs it: it is a guide
  you can ask, not a gate."

## OFF-WATCH: the crew's arcade cabinet in the cafeteria, three original games (2026-12-16)

Details: DECISIONS D-55. Branch `claude/wonderful-heisenberg-vtqgwd`, committed, not pushed (no
GitHub access from the session that built it), not merged, not deployed.
- **What changed for a player:** in the Commons' cafeteria, against the starboard wall between the
  Survey door and the water station, stands OFF-WATCH, the crew's recreation machine. It is dark in
  the blackout and lights up with the ship. Within reach, E walks the view into its screen until the
  screen is all you see; the menu offers PERIMETER (hold a ring of hull plating against drifting
  debris), HULL BREAKER (bounce a probe to knock corroded plates off five sections of hull) and CARGO
  SHIFT (slide crates in the hold to get the PRIORITY crate onto the lift, eight holds). Each has a
  title card with its keys, a pause, an end with score and best, and a top-five table. Esc on the
  menu backs the view out to exactly where you stood. It is optional and never on the way.
- **The quiet part:** the PERIMETER table's top score is SVL's, set at 02:09 on Day 23, five minutes
  before the doors were locked. SVL is the survey lead: the player. Nothing on screen says so.
- **Why:** a believable lived-in ship (the crew had an off-duty life), a moment of play that rewards
  curiosity, and a clue for the player who reads high-score tables.
- **Measured:** 91 rule checks pass (each game's rules, all eight holds solved with their fewest moves
  3 to 15, the tables, the screen fit); the browser test plays every game through, and the camera
  comes back to within 0 of where it was. The first download grows by 7 kB; the arcade itself loads
  on first use. Draw calls in the Commons stay inside both budgets [sourced: docs/PERF_LOG.md,
  2026-12-16].
- **Rubric line:** game design (three original games with their own rules, art and sound, all made
  in code), technical skill (one canvas shown in two places for a seamless move into the screen; a
  solver proves every puzzle), story (an environmental clue).
- **Still open:** frame times on a real laptop; no person has played the games yet.
- **To a judge, in two sentences:** "The crew's arcade machine is a real object in the room: when you
  press E the camera moves into its screen, and the same canvas the machine was displaying becomes
  your full screen, so there is no menu popping up over the game. The three games are our own
  designs drawn entirely in code, every CARGO SHIFT puzzle is proved solvable by a solver that also
  sets its star targets, and the high-score table hides a clue about where the player was the night
  the ship went dark."


---

## Completion pass: the Performance setting inside its draw budget everywhere, a lock that luck seldom opens (2026-12-13)

Details: DECISIONS D-54. Branch `integration/whole-ship-final`, pushed to origin, with the local
`feat/whole-ship` moved up to it. Not merged to master, not deployed.
- **What changed for a player:** on the Performance setting the ship draws far less for the same
  picture. At a Bypass lock, sparking with the needle nowhere near the green now trips the bus:
  the bolt falls back and the box needs a couple of seconds (more each time) before it listens
  again; a near miss is still a slip of one notch. ORION's "Take the seat" no longer hangs over the
  last shot when an ending is played from its shortcut, and "Click to look around" no longer sits
  under a caption.
- **Why:** five views were over the draw budget on the setting meant for school laptops, and the
  lock could be opened by tapping Spark without looking: in a model of the rules, six to eight
  tries in ten on door A inside a minute.
- **Measured:** all 23 views inside both Performance budgets (worst 147 calls of 150, 140k
  triangles of 150k; they were 187 and 185k). Blind tapping now opens door A in 16 to 26 % of
  one-minute tries and door B in 9 to 17 %; a player within 0.08 s of the green is not tripped.
  The scripted run is 4:21 (261.5 s). Every suite passes [sourced: DECISIONS D-54's table].
- **Rubric line:** technical skill (one draw per material, only what is in view, proved identical
  pixel for pixel), puzzle design (the lock rewards watching, not tapping), polish.
- **Still open:** no person has played it and no school laptop has run it; the Performance
  setting's frame-time target could not be confirmed this pass because another program was using
  the graphics card; the credits still say "TSA team #___".
- **To a judge, in two sentences:** "The slow-laptop setting was drawing the whole first room
  whenever a corner of it showed, so we merged the ship's fixed parts by material and send the
  graphics card only the triangles in view, with a test that compares 3,000 views pixel for pixel
  to prove nothing on screen changed. We also modelled our own lock puzzle, found it could be
  opened by luck, and changed one rule so that it cannot be opened that way most of the time
  without making it harder for someone who watches the needle."

---

## One branch: both whole-ship branches and master's tutorial together, tested as one (2026-12-11)

Details: DECISIONS D-53. Branch `integration/whole-ship-final`, not pushed, not merged to master,
not deployed. `feat/whole-ship`, `feat/whole-ship-ux` and `master` were not moved.
- **What changed for a player:** the tutorial is two prompts (look, then move), as on master. With
  a puzzle open, the list of keys sits at the top left, clear of the wiring diagram on the Bypass
  box's cover, which it used to cover the top of on a 1280 × 720 screen. Everything in D-51 (the
  aft check, "Rank") and D-52 (the 4:2x run, sparks that cannot be mashed) is in.
- **Why:** the two branches had never run together, and master had moved under both.
- **Measured on the combined build:** the scripted first-time run is 4:21 (261.2 s), the first
  walk 12.6 s, and every suite passes [sourced: DECISIONS D-53's table, 2026-12-11].
- **Rubric line:** polish and usability (nothing covers a puzzle's clue), stability (the opening's
  skip is tested seven ways).
- **Still open:** no person has played it; five Performance-tier views are over the draw budget;
  the credits still say "TSA team #___".
- **To a judge, in two sentences:** "We merged three lines of work and re-ran everything on the
  result before calling it one game. Looking at it the way you would, we found the key list
  covering a puzzle's clue on a common laptop screen size, and fixed it with a check that fails if
  it comes back."

---

## Readiness pass: the run fits in 4:30, the lock can't be mashed open (2026-12-10)

Details: DECISIONS D-52. Branch `feat/whole-ship`, not merged, not pushed, not deployed.
- **The run is 4:23, was 4:46** (the scripted median player, title to end card; the brief asks
  for 3:30 to 4:30) [sourced: `tools/test-wake-flow.mjs --timing`, 2026-12-10, all checks
  passed]. Nothing to do or read was removed. What got shorter: the opening no longer holds its
  first shot for about nine seconds while the ship loads behind it, and its later beats are a
  little quicker (24 s of picture → 20.5 s); the wake is 8.5 s, was 10; you walk at 3.8 m/s, was
  3.2; doors, seat glides, the lights coming back and the last shot each lost a fraction of a
  second to four seconds. The lap-by-lap table is in D-52.
- **Please watch two things with your own eyes:** the opening's four lines (the longest is on
  screen 4.8 s, was 6) and the wake. If either feels rushed there are 7 seconds of room to give
  back; the numbers are in `IntroScene.ts` and `tuning.ts`.
- **The hotwire lock can no longer be opened by mashing.** Before, the stress
  test's key mash opened the Turret Bay lock about one run in ten, which had been written off
  as the test "failing by luck": the test was right. Now a spark made less than 0.3 s after the last one does nothing and the
  box says "Too fast. One spark at a time." Played normally (one spark each time the needle
  passes) nothing changes. Proof: 5,040 mashed runs and 300 random-key runs per door, none
  opened [sourced: `node tools/test-bypass.mjs`].
- **A bug caught on the way:** holding Space to skip the opening in its first moments could
  leave it stuck. Found by the other session's test, fixed here.
- **Performance setting, not changed on this branch.** A regrouping that brings all 23 views
  inside 150 draw calls and 150k triangles is built and measured, and it is on its own local
  branch, `perf/low-regroup`, because with the two builds measured in turn over all 23 views it
  made the slowest frames slower in 13 of them (most in the corridors) and faster in 2, under
  the slow-laptop stand-in. On this branch the
  setting is as before: 18 of 23 views inside the budget. **The team's call:** try both branches
  on a real school laptop with the Performance setting; `git merge perf/low-regroup` if it is
  better or if the budget numbers are what will be judged. Tables: `docs/PERF_LOG.md`, 2026-12-10.
- **Everything on the checklist has now run on the final build** (the stress suite, all three
  performance sweeps and the last shot were stopped once by a memory shortage and run again the
  same evening): all tests passed, the mash check six times out of six, and the full results
  are in D-52 under "Verified". Stills of the shortened last shot:
  `docs/screens/outro-2026-12-10/`. In it the status readout is on screen 5 s (was 8.3) and the
  ship is watched leaving for 2.6 s (was 5): one more thing to watch with your own eyes.
- **Rubric lines:** game play (length inside the rule; a puzzle that can't be skipped by luck),
  technical soundness (the honest performance table).
- **To say to a judge:** "Our test plays the whole game as a median player and times every part,
  so when the run was sixteen seconds over we could see where the dead time was and take it out
  without cutting anything you do. And when a stress test failed one run in ten, we found the
  lock really could be opened by mashing, and fixed the lock, not the test."

---

## The aft check, "Rank" for the character, and two small screen fixes (2026-12-10)

Details: DECISIONS D-51. Branch `feat/whole-ship-ux` (from `feat/whole-ship` at `a10294c`), not
merged and not deployed.
- **What a player meets:** once the power is back, a second, quieter line under the objective:
  "Optional: check the aft systems (0 / 4)". ORION cannot see aft of the Commons and asks you to
  look for it. Four things that were already in those rooms answer to `E`: the case hanging from
  the Cargo Hold's hoist, each engine from its walkway, the Drive Core's console. ORION says one
  line about each, the count goes up, and a small diamond on the map fills in. All four done:
  "Aft check complete. ORION trims the engines: one mistake forgiven." A run with one mistake
  then still ends in Smooth Ride, and the end screen says why. The end screen always shows "Aft
  systems checked: n of 4".
- **Why:** the hold, the engine rooms and the drive core had nothing to do in them; the brief
  asked for something with a purpose that is not filler. It is optional, has no fail state, adds
  no screen and no drawn object, and a run that skips it is exactly the run it was.
- **"Level" means one thing now.** The HUD's corner and the character sheet said "Level 1" for the
  character while the cards said "LEVEL 2 · TURRET" for the ship. The character's is now "Rank".
- **Two fixes seen in the pictures:** an ORION caption no longer lies across the heading of a menu
  opened while it is up (it waits out of sight until the menu closes); the level card's band is
  darker through the middle (0.9 to 0.97), so the COMMONS plate does not read through "LEVEL 2".
- **Rubric line:** Gameplay / player choice and replay value; UI consistency.
- **To a judge:** "The back of the ship is optional: ORION asks you to check four systems it cannot
  see, and if you do, it can forgive one mistake on the way home. It is the one place the game
  rewards exploring instead of following the arrow."
- **Tests** (this branch's build, 2026-12-10): type-check and build clean; aft check 39 of 39,
  endings 43 of 43, collision 74 of 74, levels 38 of 38, title 55 of 55, resilience 8 of 8, smoke
  6 of 6, stress 3 scripts of 3, relink 87, bypass 89, clearance 63, hidden 31, all passing
  [sourced: those runs, 2026-12-10]. **Not finished:** the whole-run flow test and its timing run
  (stopped by the machine's low memory after 19 passing checks); run them before merging.
- **Also:** a skip that ends the opening while the game is still changing scene into it is no
  longer dropped (`GameFlow`). That fix now lives on `feat/whole-ship` (D-52) and is reverted
  here, so the two branches do not both change those lines. D-51 has the story.

## The whole ship: three levels, a ship you can walk end to end (2026-12-09)

Details: DECISIONS D-50. Branch `feat/whole-ship`, not merged and not deployed: the live site is
still the one-cabin game.
- **What a player meets:** the Wren is now a whole ship. You wake in the Watch Room (the old cabin)
  and the game is three levels, each named on a card as it starts and ends. **Level 1 · Blackout:**
  cross the dark Commons to Electrical and restore the power at the board there; every light in the
  ship comes on at once. **Level 2 · Turret:** the Turret Bay has two doors on one circuit; hotwire
  either and both open, then clear the rocks. **Level 3 · Bridge:** the Bridge door is taped across
  ("HELM OFF. ASK ME WHY."), its hotwire box burned; open it and take the helm. The three puzzles
  play by the rules they had. The title, the black hole, the opening, the waking, the story text,
  the endings and the end card are as they were.
- **The ship:** a Commons in the middle (nine metres high, a status column that shows the ship's
  plan and lights bow to stern when the power returns, mess tables, a galley, lockers, a notice
  board with the crew's watch rota), seven hallways with a direction sign at every junction, the
  Bridge, the Turret Bay, Electrical (twelve breaker cabinets, one burnt out), the Cargo Hold, two
  engine rooms that mirror each other, and the Drive Core. Six more rooms are doors only, sealed,
  and ORION says why each stays shut. Nothing in the layout is taken from another game: it is the
  brief's own floor plan, drawn by `node tools/ship-plan.mjs`.
- **Finding your way:** the minimap shows the whole ship, only the parts you have seen, with a
  padlock on each locked door and a dot on the objective. When the objective is in another room a
  yellow chevron at the edge of the screen points to the doorway that leads to it. The tutorial's
  third prompt now points at that doorway, since the first objective is three rooms away.
- **The power board is a map of the ship.** Relink's rules are unchanged; its five circuits are now
  the Commons lights, the door locks, the air plant, the consoles and the radio, wired from the
  ENGINEERING BUS across the ship's own plan. It has 256 solutions
  [sourced: `node tools/test-relink.mjs`]; the old board had 112. As each circuit is joined the
  ship answers: door lamps go red, the air starts, the radio crackles.
- **Levels on the title:** a new Levels button lists the three levels; one already reached can be
  started again from its beginning. It replaces the saved journey, and says so.
- **Sound:** each part of the ship has its own background sound (Commons, halls, Electrical, engine
  rooms, Drive Core, hold, Bridge), cross-faded as you walk, and quieter and duller until the
  power is back.
- **The last shot** now shows the same ship as the title screen, not the small hull it used to.
- **Why:** the brief asked for a ship worth walking, in levels with names, with the puzzles tied to
  places.
- **Rubric lines:** game play and progression (three named levels with checkpoints), graphics and
  environment (sixteen zones in one style), directions (signs, map, chevron, level cards).
- **What it cost:** on the Quality setting the ambient shadowing no longer draws the whole scene a
  second time; it reads the depth the first drawing already made. That halved the draw calls
  everywhere, and is what pays for the bigger ship. Numbers per room: docs/PERF_LOG.md, 2026-12-09.
- **Fixed after looking at every picture in the tour:** bright patches that looked like lamps (a
  white bar on the Commons wall, a blue-white ball over a door in the hold that stayed lit in the
  blackout) were the Watch Room's own lights reaching the rest of the ship and glinting off the
  polished steel; the ship's steel, deck and glass are now less mirror-like. Names over doorways
  were being cut in two by a strap on the wall; they now sit on a plate in front of it.
- **Known and open** (also in DECISIONS D-50; the run length is closed by the entry above): a scripted median player took 4:46 from the title
  to the end card, 16 seconds over the brief's 4:30 [sourced: `tools/test-wake-flow.mjs --timing`,
  2026-12-09]; every single walk between objectives is inside its 15 seconds (the longest is 14.5).
  On the Performance setting, five views that include the Watch Room are over the draw budget;
  the rest of the ship is inside it (tables in `docs/PERF_LOG.md`).
- **To say to a judge:** "The ship is one table of rooms and doorways, and everything else is built
  from it: the walls, the map, the signs, the power board's plan, the tests that walk it. We only
  draw the rooms you can actually see through the doorways in front of you, which is how a ship
  sixteen rooms big runs like one room."
- **To see it all without playing:** open `docs/screens/ship-tour/index.html`.

---

## Second playtest pass: endings, a tutorial that waits, an easier asteroid game, music (2026-12-07)

Details: DECISIONS D-49.
- **What a player meets:** three large prompts in the middle of the screen teach looking, walking
  and the yellow arrow, and each waits until it has been done. The arrow bounces. ORION's line before
  each puzzle changes with how the last one went ("This lock should be a breeze"). The asteroid game
  now comes only through the front window, says why you are doing it, announces each round in big
  letters, shows a yellow +1 on every hit, and has an aim assist switch (T) that aims for you. The
  game ends one of four ways with its own closing shot, a ship status readout and "Ending #X of 3
  unlocked": Smooth Ride, Rough Trip, No Hints Left, and a secret one if the ship is left alone for
  five minutes. Play again starts over. A speaker button (or N) turns sound off and on.
- **Why:** the theme is branching by the player's choices; one tester never saw the corner hints or
  the arrow; the asteroid game was the hardest part of both sessions.
- **For the music:** put each track in `public/music/` as OGG Vorbis (44.1 kHz stereo, exported to
  loop cleanly) and list it in `public/music/tracks.json`. The README in that folder has the names
  and the section each one plays in. Until a track is listed, that section keeps the built-in sound.
- **For the submission video:** `Ctrl+Shift+Alt+4` plays the secret ending in full from the strike to
  the end screen with nothing extra on screen. `Ctrl+Shift+Alt+1`, `2`, `3` jump to the other
  endings; `Ctrl+Shift+Alt+0` shortens the idle timer to 10 seconds (press again for five minutes).
- **If the title's fly-in does not play on a machine:** it now plays slowly instead of not at all
  when Reduced motion is on. Reduced motion follows the computer's "animation effects" setting
  (Windows: Settings, Accessibility, Visual effects); the game's Settings screen says when that is
  what turned it on.
- **Say to a judge:** "Every puzzle keeps a record of mistakes and hints in one place. ORION's
  dialogue reads it before the next puzzle, and the ending is chosen from it, so two players see
  different lines and different endings. The tutorial will not move on until you have actually done
  each thing."

---

## Playtest pass: clearer puzzles, a real wake-up, arrow keys move (2026-12-06)

Details: DECISIONS D-48. On the branch `feat/playtest-pass`, not merged.
- **What a player meets:** New game's menu now fades away as the black hole builds instead of being
  torn apart. The controls list has a tab to fold it to the screen's edge (or press H). Relink's two
  ends of a wire are now the same round port, so pairs are obvious, and wires can be any length (the
  run meters are gone). The first time each puzzle opens, short tips point at its parts one at a
  time; the puzzle waits while they are up, and "?" shows them again. Bypass's feed can be dragged
  onto a wire, and a step line says what to do now. You wake on your back, look round, push up and
  stand in about ten seconds. The arrow keys walk; the mouse looks.
- **Why:** playtesters didn't see which ports belonged together, didn't know what to do in the
  bypass box, and expected the arrow keys to move.
- **Say to a judge:** "Every puzzle teaches itself the first time with tips that point at the real
  parts, and nothing runs while you read them. The wake-up is a camera path with spring physics: you
  look round from the floor, push yourself up and steady yourself."

---

## Bypass becomes the lock's hotwire box (2026-12-06)

Details: DECISIONS D-46. On the branch `feat/relink-blueprint`, not merged.
- **What a player meets:** a riveted box with its cover open: the wiring diagram inside the cover,
  the lock's feed hanging from the cabin bus, the door's parts on rating plates (lock solenoid 12 V,
  door motor 48 V, frame lamp 24 V, door display 5 V), a BUS STABILITY gauge and a bolt with three
  notch lamps. Touch the feed to the lock's wire, spark it while the needle is in the green, three
  times. Door B's wires are blackened and tangled and its labels burnt off.
- **Why:** the old box asked the player to probe wires with a voltmeter; this one shows what each
  wire powers, and a wrong spark makes that part answer, so the box teaches itself.
- **Say to a judge:** "The door lock is a real hotwire job: find the solenoid's wire, then time the
  spark on the stability gauge. The second door is the same box after a fire, so you have to trace
  the wire by eye."

---

## Relink becomes the cabin power bus (2026-12-06)

Details: DECISIONS D-45. On the branch `feat/relink-blueprint`, not merged.
- **What a player meets:** a blueprint of the cabin. Five breakers round a sub-deck junction, each
  to be wired to the system it powers: screens, radio, lights, air plant, doors. Wires cannot cross,
  cannot go through the junction or the two scorched cells, and each breaker has a run meter
  ("used / max") for how much cable it can lay. Joined systems light up: the screens show readouts,
  the fan spins, the light tube glows.
- **Why:** the old board (join pairs, fill every cell) was abstract; this one says what the wires do,
  and the run meters turn "find any path" into a small plan: red must go round the scorch, so the
  others must leave it room.
- **Say to a judge:** "The lighting board is a map of the cabin's power bus: you route each breaker
  to its system with limited cable. It's drawn entirely in code, and every system you power comes
  on as you do it."

---

## The ship redesign: "Wake the Ship" (2026-12-05)

The game is now one short piece, about three and a half minutes, all inside the Wren. Details:
DECISIONS D-44. It is on the branch `redesign/wake-the-ship` and is **not merged**: `master` and the
live site still have the three-level game. The whole old game is kept at the tag
`archive/full-game-2026-12` and the branch `archive/full-game`, both on GitHub.

### What a player meets now
- The title screen and New game's black hole, exactly as they were (the **Chapters** button is
  gone: it led to levels that are no longer in the game).
- The opening cinematic, then you wake lying on the deck in the dark. A red lamp blinks on the
  navigation console and a yellow arrow floats over it.
- **Relink** at the console: join five pairs of coloured terminals with wires that never cross,
  using every cell. Solving it brings the lights back in a wave along the cabin, and the view turns
  to two doors in the aft wall.
- The right-hand door is sealed. **Bypass** at the box beside it: find the 12 V wire with a tester,
  then spark it three times while a marker is in a green band.
- Behind it, a **gunner room**: a seat in a glass bay. **Clearance**: clear three waves of drifting
  rock with a debris laser. Only rocks; nothing can be lost.
- The left-hand door is sealed too. Bypass again, harder: five wires, a torn label, a moving band.
- Behind it, a **pilot room**. Sit at the helm and the camera pulls out to show the whole ship,
  then an end card with Credits and Back to title.
- On screen throughout: the objective (top left), a list of the keys you need under it (`H` hides
  it), a minimap (bottom left, `M` hides it), and the yellow arrow over the next thing to do.

### What it is for
- **Theme and challenge:** each puzzle raises a stat and the stat changes the next puzzle
  (Engineering names the wires and widens the green band; Perception marks the next rock on the
  radar). That is the "character's skills and stats solve the puzzles" line of the 2026–27 theme.
- **Rated E:** rocks only, no enemies, no way to lose.
- **Game Directions and Control Functions:** the keys are on screen while you play, in the Controls
  screen on the title and in the pause menu, and in docs/CONTROLS_AND_HOW_TO_PLAY.md, all printed
  from one table.

### What changed underneath
- The old game's code is in `src/archive/`, its assets in `archive/public/`, its tests in
  `tools/archive/` and `stress_tests/archive/`. None of it is in the build: the folder served to
  players went from 108.6 MB to 17.8 MB and its JavaScript from 1,696 kB to 1,400 kB.
- Belt Run was deleted (it is in the archive tag).
- A save from the old game is ignored. Continue only appears for a save made in this game.

### What a judge might ask, and two sentences each
- *"Where are your three levels?"* The brief for this build is one short level; the full
  three-level game is archived and can be shown from `archive/full-game`. **The team should check
  this against the event's minimum play length and level count before submitting this build.**
- *"How do stats matter?"* Solving the lighting board raises Engineering, and with Engineering 2 the
  lock's tester names each wire and the timing band is wider; the character sheet says so.
- *"How do you know nobody gets stuck?"* Every puzzle gives more help the longer it is open, the
  turret cannot be lost, and a script plays the whole game with real key presses on every build.

### Measured (dev PC, RTX 4060; nothing on a school laptop yet)
- A scripted median first-time player finishes in 4:14 after the title (the brief's window is
  3:00 to 4:30). Per beat: docs/PLAYTEST_REPORT.md.
- Frame time and draw calls: docs/PERF_LOG.md. The cabin is as it was; with a side room and the
  cabin both in view the draw-call budget is exceeded, and that is listed, not hidden.

---

## Kethra rebuilt (2026-11-23)

Level 2 is a new level. Details: DECISIONS D-42, docs/PROGRESS.md "Kethra rebuilt".

### What a player meets now
- The camera flies down out of the canopy over a dark valley, with the Cistern Heart on its hill at
  the far end, and lands at the skiff.
- **Pip**, a small floating robot, meets you and says where to go. At the crossing three glowing
  signs mark three roads.
- Each road ends at a machine with a robot beside it. `E` opens a quick task:
  **Light roots** (drag each root to its sign), **Sluice gates** (press 1 to 10 in order) and, once
  both are done, **the Rite** (repeat the Heart's growing pattern).
- Each finished task changes the valley: lamps light along the roads, the stream runs, and the
  Heart wakes and ends the level as before (3 resonant crystal).

**Rubric line:** level design, graphics, mini-games, "stats drive puzzles" (each task is eased by
one skill: Engineering 3, Perception 2, Insight 3).
**To a judge:** "Kethra is a valley you explore on foot. Four robots the builders left behind point
you to three broken machines, and mending each one visibly brings the place back to life."

### What is gone
- The Aiveth (Warden Corvenna and Fen), the valve, the shrine, the terraces.
- The Hush, the stealth mini-game in the Heart's chamber. The Wickmoth is still in the canopy.
- The `F` (hood) key.

### What you need to know before changing it
- The ground is numbers in `src/planets/kethra/land.ts`; where things stand is `places.ts`. Move
  something and run `node tools/test-kethra-land.mjs`: it tells you if it can still be walked to.
- The tasks' rules are `tasks/model.ts`; run `node tools/test-kethra-tasks.mjs`.
- `node tools/test-kethra-flow.mjs` plays the whole level with the mouse and keyboard.

### Tested
The journey 16 of 16, the stress suite 14 of 14, the console clean on Low, Medium and High, on the
dev PC. **Not** on a Chromebook, and nobody has played it by hand.

---

## New game's black hole, where it meets the rest (2026-10-31)

The team's black hole (8a461ce) checked against everything around it: three reviewers read it (the
GPU side, the flow and UI, the sound), and each finding that a player can meet was reproduced on its
build before it was fixed. Details: docs/PROGRESS.md issues 65–73, src/galaxy/title/TITLE_DESIGN.md.

### No flashing
- **What:** stuff the black hole swallows is no longer drawn once it is gone. File:
  `src/galaxy/title/singularity/gravityWell.ts`.
- **Why:** swallowed embers and dust all landed on the hole's centre and, being glowing points, piled
  up on one pixel. The lens spreads that exact spot over its Einstein ring, and the bloom spread that
  over the screen, so from about 3 s in the whole screen flashed in single frames about 17 times a
  second. The accessibility rule (WCAG 2.3.1) allows three; flashing like that can trigger seizures in
  photosensitive players, and the game is meant to be rated E. Measured before and after on this
  machine's GPU: 34 swings of brightness a second, now 4. It also looks better: the glow had been
  washing out the lensed planet and the disk.
- **Rubric:** Overall Appeal; Technical Skill.
- **Say:** "We measured the black hole frame by frame against the web's flashing guideline, found a
  pile-up of particles the lens was magnifying, and removed it. It now stays under the guideline's
  three flashes a second."

### It plays through, whatever the player does
- **What:** O (Settings) is ignored while the event runs; a tab hidden and brought back makes it wait
  instead of cutting it short; if the graphics card really stops drawing, the watchdog still starts
  the game and the sound now stops with the picture. Files: `src/ui/SettingsPanel.ts`,
  `src/ui/TitleScreen.ts` (`collapse`), `src/audio/singularitySound.ts`.
- **Why:** O opened Settings, which pauses the engine; the event's watchdog took the pause for a lost
  GPU, went black over the open panel, and the game loaded paused behind it. A hidden tab could end
  the event at 2 s of 6.75, and an early end left the drones playing over the loading for 5 s.
- **Rubric:** Technical Skill; Overall Appeal.
- **Say:** "The black hole has a watchdog that starts the game if the graphics card stops drawing.
  We made sure a settings key or switching tabs can't trip it."

### The dark reload only after the black hole
- **What:** with a saved journey, New game still reloads the page, but it opens in the black hole's
  dark only if the black hole played. File: `src/boot.ts`.
- **Why:** New game on the Isilthe backdrop, or before the ship's backdrop is up, leaves the usual
  way; its reload still opened black with the loading bar held back 3.5 s, on exactly the slow
  machines most likely to click early.
- **Rubric:** Storyline & Flow.
- **Say:** "Every way out of the title ends in one clean transition: the black hole's dark, or the
  usual loading screen, never a mix of the two."

### Two small guards
- **What:** a load failure in the dark shows its message at once (`UIManager.showLoadFailure`); the
  lens shader's far-field blend has the same clamp as the line above it, so a ray aimed exactly at the
  centre can't make a NaN pixel (`singularity/lensPass.ts`).
- **Why:** the first is a path traced in the code, not seen; the second has never drawn (those rays
  are swallowed first), but one NaN pixel through the bloom turns the frame black, as the title once did.
- **Rubric:** Technical Skill.
- **Say:** "We guard the error screen and the shader against the cases we found by reading the code,
  not only the ones we saw."

### Tested
`stress_tests/s15-seams.mjs` section H: 6 of its 19 checks fail on the team's build (H7 is the
flashing), all pass after. Open for the team (issues 71, 72): the lens's cost on Low, and small notes on
sound and look.

---

## The overhaul (2026-10-14 to 26)

The full account is docs/REPORT.md; the performance side is in PERF_CHANGELOG_FOR_TEAM.md, 30–34.

### Two new mini-games on Kethra
- **What:** MG2, the Canopy: steer the skiff and its lamp down through five layers of boughs in the
  dark; the lamp wakes seed pods, which light the boughs around them. MG3, the Hush: cross the Heart's
  chamber without the Wickmoth seeing your lantern, then breathe the Rite's three colours while it
  looks away. Files: `src/planets/kethra/canopy/`, `src/planets/kethra/hush/`.
- **Why:** the brief asks for three mini-games that differ in verb, camera and pace: MG1 plans on a
  chart, MG2 steers from a chase camera, MG3 sneaks in first person.
- **Rubric:** Creativity; Technical Skill (in the Hush, Archaeology, Insight and Perception each
  reveal part of the moth's behaviour); Overall Appeal.
- **Say:** "Each mini-game has its own verb: plan, steer, sneak. In the Hush, your skills decide how
  much of the moth's behaviour you can read."

### First light and the cruise
- **What:** setting the first course starts First light: hold Space to push the throttle through four
  ignitions while the power runs from the stern to the helm. The camera then passes out through the
  viewport into a 45-second cruise, which ends in the skiff's drop into MG2 or the docking at Vessek.
  Files: `src/ship/FirstLight.ts`, `src/galaxy/CruiseScene.ts`.
- **Why:** the ship's first flight should be something the player does; and the cruise is where the
  next level is built, so the way out has no loading screen.
- **Rubric:** Storyline & Flow; Overall Appeal.
- **Say:** "There's no loading screen between the ship and the planet: the cruise is the loading,
  and you can hold Space to skip it."

### Vessek, expanded
- **What:** four compartments joined by ducts, a ring bus of physical levers, a frost clock, and a
  docking arrival among twenty moored hulls. Files: `src/planets/vessek/`.
- **Why:** the brief asks the second level to add new mechanics, new zones and a climax.
- **Rubric:** hard constraint (judged through level 3); Technical Skill.
- **Say:** "The Anchorage's power is a ring of breakers you throw by hand, against a clock: if the
  heat isn't back in time, the seedlings frost over."

### One way to move, one title per arrival
- **What:** a single motion system (`src/motion`) for every animation; each level's arrival names its
  number and line once; the HUD stays inside a 16:9 area on ultrawide screens; the credits roll on
  short screens so the last line is never cut off.
- **Why:** the same kind of movement should feel the same everywhere, and nothing should depend on
  the screen's shape.
- **Rubric:** Overall Appeal.
- **Say:** "Every animation in the game comes from one system with one set of timings, so it feels
  like one game."

### Fixed where our two halves met (2026-10-25)
- **What:** after merging our branches, every place they touch was reviewed and thirteen issues fixed.
  The ones a player could see: "Click to look around" over MG1's win; holding Enter on Chapters
  replaced your saved journey; a chapter could open on a level already finished; the first jump after
  a skip did nothing; Kethra's shallows were painted mirror-image; an invisible step near the
  landing; stepping off the last stone sank you into the loam; a failed download lost the console's
  markers. Test: `stress_tests/s15-seams.mjs`.
- **Why:** two people built the game on two branches; the bugs were where the work joined.
- **Rubric:** Technical Skill (testing); Overall Appeal.
- **Say:** "After merging our two halves we checked every place they touch. Every bug a player could
  run into was seen on the old build and checked gone on the new one, most of them by a test."

---

## Finishing pass (2026-10-13)

### The survey: things to find on every level
- **What:** each level now counts its optional finds as its survey: 4 aboard the Wren, 8 on Kethra,
  6 at the Anchorage. Ten are new: Carrow's note, key and locker, Mbeki's letter and the dead relay
  on the Wren; the stepping stones to Oshel's grove and the Wickmoth's empty perch on Kethra; the
  scope, Dace's chalk sky and the seed book at the Anchorage. Files: `src/content/discoveries.ts`,
  `src/journal/Survey.ts`, and a `buildFinds` in each level.
- **Why:** nothing optional aboard the Wren paid anything, and nothing in the game raised
  perception, so several stat routes could not be reached in a normal run. Each find pays a skill
  the next level checks.
- **Rubric:** Technical Skill (stats drive the puzzles); Overall Appeal; Bonus.
- **Say:** "Looking around is how you get better at the game. A letter in a suit locker on the ship
  is why the Warden on the next world will listen to you."

### Kethra: the first step, and inscriptions you can read
- **What:** a span of stone joins the landing terrace to the plaza; reading an inscription, the
  shrine or the last carving shows its text on screen; the Warden remembers you; leaving the
  chamber puts the objective back.
- **Why:** walking straight ahead on arrival fell into the pool every time, and the puzzle's
  evidence was filed in a journal that only opens back on the ship.
- **Rubric:** Overall Appeal; Storyline & Flow.
- **Say:** "A script that held the W key found the fall in seven seconds. The fix is one slab."

### The ending's summary, and Chapters
- **What:** before the credits, the journey in figures that count up, the six skills, the survey
  world by world and the choices made. Chapters, on the title and after the credits, starts the
  game at any of the three levels. Files: `src/ui/JourneySummary.ts`, `src/ui/ChapterSelect.ts`,
  `src/core/chapters.ts`.
- **Why:** docs/DESIGN.md §6 planned both; a judge can now go straight to level 3.
- **Rubric:** hard constraint (three levels, judged through level 3); Overall Appeal.
- **Say:** "If you only have five minutes, Chapters takes you to any level with the skills a first
  playthrough would have by then."

---

## Story and levels

### Level 3: Vessek Anchorage
- **What:** a new level in the Lantern Bay, the oldest ship in a ring of stranded hulls.
  - Dace and Harbormaster Varro.
  - A white-sky "rehearsal pulse" that blacks out the ring deck by deck.
  - The breaker puzzle, the ledger and the conduit alloy.
  - Files: `src/planets/vessek/`.
- **Why:** the rules require three levels and judges play through level 3. LORE.md had already
  planned this one, with the story's reversal in it.
- **Rubric:** hard constraint; Storyline & Flow; Creativity.
- **Say:** "Level 3 is a stranded community where a power failure forces a choice about whose
  lights stay on. It's also where you learn that fixing Kethra's Heart made the signal worse."

### The ending
- **What:**
  - Repairing long-range comms offers "Send the ledger home?".
  - The closing cinematic shows the transmission as a ring of the Wren's amber light, then credits
    (`src/galaxy/EndingScene.ts`).
- **Why:** the story needed a payoff, and the credits must name the licensed assets.
- **Rubric:** Storyline & Flow; Overall Appeal.
- **Say:** "The last thing the player does is choose to transmit, so the ending is an action, not a
  cutscene. The light of the message is the same amber as every button you can press in the game."

### Chapter cards
- **What:** a card names each level on arrival ("Level 3 · Vessek Anchorage") and marks it complete
  with what the player gained.
- **Why:** transitions should carry context instead of just resetting.
- **Rubric:** Storyline & Flow.
- **Say:** "Between levels the game tells you where you are and what you achieved. Judges asked for
  context in transitions, and this is it."

---

## Art direction

### Designed characters instead of capsules
- **What:** `src/characters/Figure.ts` builds faceted low-poly people in the style of the Quaternius
  kits, with breathing, sway and heads that turn toward the player.
  - The Aiveth are tall, with glowing veins.
  - Varro has a work coat and her ledger.
  - Dace has a headlamp and tool pouches.
- **Why:** the audit found the Aiveth were a capsule with a sphere head. That was the screen most
  likely to read as placeholder art.
- **Rubric:** Creativity & Artisanship.
- **Say:** "Every character is built in code from a few shapes and animated so they breathe and
  look at you. The Warden's light starts dim and brightens as she trusts you, which is how the
  Aiveth 'talk' in our story."

### Kethra's set pieces and palette
- **What:** four primitive stand-ins replaced, and the grove recoloured (`src/planets/kethra/grove.ts`).
  - The Wickmoth is a moth with stained-glass wings.
  - The Cistern Heart is a Kindling machine: a basin, three colour vanes and a glass core.
  - The lantern bloom is the light you close to calm the Wickmoth.
  - A carved stele is the shrine.
  - Red autumn leaves were tinted to the art bible's sea-greens.
- **Why:** the art bible says Kethra is bioluminescent green and teal. The kit's red trees and
  purple octahedrons broke that.
- **Rubric:** Creativity & Artisanship.
- **Say:** "The grove's only strong colours are the three colours of the Rite, so your eye goes to
  the puzzle. We tinted the downloaded trees by brightness so they keep their painted detail but
  match our palette."

### Style bible and style audit
- **What:** `docs/STYLE_AUDIT.md` lists what looked unfinished on every screen. `docs/STYLE_BIBLE.md`
  sets:
  - one visual idea ("every living thing announces itself with its own light");
  - seven colours, with contrast ratios checked;
  - two fonts;
  - motion timings and the sound family;
  - the component list.
- **Why:** consistency across screens matters more than any one screen.
- **Rubric:** Creativity & Artisanship.
- **Say:** "We wrote our rules down before changing anything: amber means 'you can act here', and
  sea-green means 'you learned something'. Every screen was rebuilt to follow them."

---

## Interface

### One UI component set
- **What:**
  - Atkinson Hyperlegible for all reading text (a font designed by the Braille Institute for
    legibility) and Rajdhani for headings.
  - Sentence case, and buttons with hover, press, focus and disabled states.
  - One caption style, and toasts moved to the lower left with a coloured pip.
  - No pill shapes (`src/style.css`, `src/ui/UIManager.ts`).
- **Why:** the audit found three caption styles, Arial on buttons, and toasts covering the middle
  of the view.
- **Rubric:** Creativity & Artisanship; Overall Appeal.
- **Say:** "Every panel, button and message is built from the same small set of pieces, so the game
  looks like one thing. We picked a font made for readability, because judges play on laptops at
  arm's length."

### Scan-line transition
- **What:** scene changes use a thin amber line that sweeps down the screen (260 ms out, 300 ms in),
  replacing a 1.2 s fade out plus a 1.2 s fade in.
- **Why:** the signature transition should come from the game's own idea (the Wren's scanner reading
  a new place). It is also faster.
- **Rubric:** Creativity; Overall Appeal.
- **Say:** "When you travel, the ship's scanner line paints the new place in. It's under 600
  milliseconds, so it never makes you wait."

### Pause menu, settings, controls table
- **What:**
  - Esc opens the pause menu: resume, settings, controls, restart this level, and save and quit.
  - Settings has master, music and effects volume, and quality (Auto, Performance, Balanced,
    Quality, each explained in one line). It also has reduced motion, text size and mouse
    sensitivity. All of it is saved, and it still works where storage is blocked.
  - Every key is defined once in `src/content/controls.ts`.
- **Why:** the rubric asks for pause, volume, restart, and directions that match the real controls.
- **Rubric:** Overall Appeal; Game Directions & Controls.
- **Say:** "The controls screen and our how-to-play document are printed from the same table the
  player code reads its keys from, so they can't disagree. Settings covers comfort as well as
  graphics: reduced motion turns off head bob, shake and sweeping transitions."

### Keyboard-only play
- **What:**
  - The arrow keys look around (← → turn, ↑ ↓ look up and down) and never move you; W, A, S and
    D move, with A and D stepping sideways.
  - Number keys choose dialogue options and Rite colours.
  - Tab and Enter work every menu.
  - The map preselects the next destination, and the arrow keys change it.
- **Why:** some players can't use a mouse, and the brief requires a keyboard-only path.
- **Rubric:** Overall Appeal.
- **Say:** "You can finish the whole game without touching the mouse. We tested it by driving the
  levels with key presses only."

### Character sheet: spendable skill points
- **What:** levelling up gave points that nothing let you spend. The sheet now has a +1 button per
  stat, an XP bar, and stat descriptions that say where each stat matters.
- **Why:** it was a broken RPG promise; the TSA challenge centres on stats.
- **Rubric:** Technical Skill; theme.
- **Say:** "Skills grow when you use them, and each level also gives a point you choose where to
  spend. The sheet tells you exactly what each skill opens, so the choice means something."

### Journal, map, document reader
- **What:**
  - The journal's tabs now match the settings controls.
  - The map knows about Vessek and has its deck plan.
  - Inscriptions and the ledger open as readable documents on the spot.
- **Why:** the text a player finds should be readable when they find it, and every screen should
  use the same pieces.
- **Rubric:** Overall Appeal.
- **Say:** "When you read the Anchorage ledger, the page opens right there. It also goes into your
  journal for later."

---

### The cinematic title screen
- **What:**
  - A live 3D backdrop behind the menu (`src/galaxy/title/`), composed after a reference image the
    team chose: a heavy capital ship flies in over Kethra's day side at sunrise, banked toward us,
    with Isilthe's rings over the horizon, a small moon off the limb and belt rocks drifting past.
  - The ship is built in code (`titleShip.ts`; rebuilt 2026-10-19 after the team's reference
    images): dark gunmetal armour with cyan light strips, one heavy blunt nose, a tall head block with
    the hull number, big armoured pods with a bank of eight glowing tubes on each, thick arms with
    canted fins, and at the stern a door between two clusters of small boosters. Every face is plated,
    vented or recessed, and the underside is as detailed as the top. It is the Wren: the
    opening flies it too since 2026-12-24 (D-57).
  - Kethra up close from the game's own maps plus baked detail: coastlines, lakes and seas with a sun
    glint, greens from forest to pale terraces, clouds with their shadows, and an atmosphere that
    blazes where the sun clears the limb. It turns visibly: the ground runs back under the ship.
  - Rocks with broken faces, each tumbling and drifting on its own; a rare shooting star.
  - The menu: "A deep-space survey", the KETHRA wordmark with its orbit ring, the tagline "Your ship
    went dark past the edge of the charts. Wake it up.", four hexagonal buttons with icons and
    hover/focus/press/disabled states, arrow-key navigation, and three small corner labels
    (`src/ui/TitleScreen.ts`, `src/style.css`).
  - No waiting: the whole menu is up in under a second, and the 3D scene arrives complete and
    dissolves in once (it used to build itself up piece by piece). Nothing reacts to the mouse.
- **Why:** the title is the first ten seconds of a judge's three minutes, and it was a flat page.
- **Rubric:** Overall Appeal; Creativity & Artisanship.
- **Say:** "The title screen is a real-time scene, not a picture: that's our planet, Kethra, turning
  under a ship we built in code, rendered live with the same engine as the game. The menu works in
  under a second, and the game starts exactly as fast as it did before."

## Game feel

### Movement and feedback
- **What:**
  - Space jumps 1 m and lands with the dip and thud below. It had never left the ground: the
    floor snap caught the player on the jump's second frame and set them back down. Overhead
    colliders (duct roofs, root tunnels) stop the head, and anything that blocks walking still
    blocks mid-jump, so a jump can't carry you into an object.
  - Nothing to walk through and nowhere to get stuck (D-28): Vessek's drop vents no longer trap
    you, nothing can hold you inside a collider, the camera stays clear of Kethra's root-tunnel
    arches, and the Wren's high fixtures, Vessek's people and its furniture are solid. Crouching
    lowers the view 10 cm more, and doors wait for you to step through.
  - Coyote time (a jump still works 0.1 s after you step off a ledge) and a jump buffer (a press
    0.12 s early still counts).
  - A landing dip with a thud, and a slight lean when strafing (`src/player/PlayerController.ts`,
    values in `src/content/tuning.ts`).
- **Why:** ledge jumps on Kethra felt like they failed at random.
- **Rubric:** Overall Appeal.
- **Say:** "The game forgives a jump pressed a moment too late or too early, the way most modern
  platformers do. The jump height didn't change, so the levels still fit."

### Sound and music
- **What:**
  - One sound per kind of action (hover, confirm, cancel, collect, success, fail, level start,
    level end), all in A minor pentatonic.
  - Generative music for the Wren, Kethra, the Anchorage, the title and the ending
    (`src/audio/AudioSystem.ts`).
  - No audio files.
- **Why:** there was no music, and every action needs feedback.
- **Rubric:** Overall Appeal; Technical Skill.
- **Say:** "All our sound is made by code as it plays, tuned to one scale, so the buttons are in
  key with the music. Each place has its own music that never loops the same way twice."

### Kind, fast failure
- **What:**
  - In the breaker puzzle, an overload says exactly what happened ("asked for 8 units, the bus
    carries 6").
  - If the frost clock runs out, backup warmers give another try at once.
- **Why:** failure should be clear and cheap.
- **Rubric:** Overall Appeal.
- **Say:** "When you fail, the game tells you why in one sentence and lets you try again
  immediately. Nobody is ever hurt; the worst that happens is the plants get cold."

---

## Performance and reliability

### Point-light budget
- **What:** the Wren's interior had 41 point lights, and each one is written into every shader.
  - It now keeps the 16 strongest (8 on Performance).
  - The room's look changed by an average of 2 out of 255 per pixel across five views.
  - Throttled, New game to a playable intro dropped from 65.0 s to 21.8 s
    (`introFromNewGameMs` in docs/perf/baseline/low-tier and docs/perf/final/low-tier).
- **Why:** a judge on a fresh browser was waiting over a minute.
- **Rubric:** Technical Skill; Overall Appeal.
- **Say:** "We measured where the first load went and found 41 small lights making every shader
  huge. Keeping the 16 that matter made the first load about three times faster, and you can't
  see the difference."

### Resilience
- **What:**
  - A clear screen where WebGL 2 is switched off, instead of a black page.
  - Recovery if the browser resets the graphics card, including rebuilding the reflection map.
  - Sound stops in hidden tabs, and switching away pauses the game.
  - A 30 fps cap on a laptop below 20% battery.
  - Real loading progress, and no per-frame allocation in the governor or player controller.
- **Why:** school Chromebooks often have graphics locked, and a silent black screen is the worst
  outcome.
- **Rubric:** Technical Skill; hard constraints.
- **Say:** "If your computer can't run WebGL, the game tells you what to try instead of showing a
  black page. We test that, and a graphics reset, with an automated script."

### Tests and tools
- **What:**
  - `test-vessek-flow.mjs`: 29 checks through level 3 and the ending.
  - `test-resilience.mjs`, `browser-matrix.mjs` (four browsers), `perf-run.mjs` (a throttled
    weak-laptop profile), and `capture-screens.mjs` (before/after screenshots).
  - The Kethra flow test was updated for the new call-stone.
- **Why:** so every claim in these documents is something we measured.
- **Rubric:** Technical Skill.
- **Say:** "Scripts play each level the way a player would and fail if anything breaks. We ran them
  before every commit."
