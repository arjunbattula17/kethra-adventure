# AI and Asset Log

Kept current every session. It feeds the Resources and AI Reflection form and the honor statement.
Every third-party and generated asset, with source and licence, is in docs/ASSET_LICENSE_LOG.md;
this file is the record of *who did what*.
Be specific: what the AI produced, what was changed, what the team decided, and what the team
must be able to explain in the interview.

**Overall, from the git history:** 81 of the project's 88 commits (2026-08-22 → 2026-09-24)
carry a "Co-Authored-By: Claude" line, meaning an AI coding assistant (Claude Code) wrote or
co-wrote that change. The team should be ready to say which ideas, art choices and decisions
were theirs, and to explain every system in EXPLAIN_TO_TEAM.md in their own words.

---

## Session 2026-12-29 (Claude Code): the first opening, and the black hole in it

**What the team asked for:** the earlier opening back, the one that went slowly in to the crew, for its look ("the previous one had a perfect shade"; the one then live had "too much color"); and in place of going in to the crew, a slow
look to the right at a black hole coming closer to the ship, "sucking in everything in its way, like everything is warping".

**What the AI did (DECISIONS D-69):** found which of the four openings that was from the team's own words, and put its first seconds back frame for frame; wrote the turn, the hole's coming, the gas, the dust, the rocks and the asteroids that
break; put the title's lens behind the ship and the rocks, so that only the sky is bent; made the sounds in code; and rewrote the opening's tests. It decided how long each part is, what the asteroids do, that the hole does not reach
the ship, and what reduced motion shows instead.

**New assets:** none. The rocks wear the stone the title's do.

**What the AI could not do:** hear the game, or see it on a real graphics card.

**What the team should be able to explain:** why the light bends (each pixel's ray is followed past the hole, step by step); how a rock can be one rock and then twenty-six (it is cut up when it is made, and the pieces only move apart later);
and why the crew does not notice (it is fifty minutes before the hole reaches them).

## Session 2026-12-28, the evening (Claude Code): the old way into the black hole

**What the team asked for:** New game's old opener back, "the one that i said looked sort of robotic". There were two it could have been; shown both side by side, the team chose the older: the ship lies still, turns right
round to run, is dragged back, and whirls round as the hole takes it.

**What the AI did (DECISIONS D-68):** found the versions in the history from the team's own words, put the first and then the chosen one back with its camera, light and sound as they were and the menu's newer fade in front
of it, and followed the ship through the old build and the new, frame by frame, to see that they are the same; tied the hole's clock to the menu's fade for slow computers; put the newer struggle away in `src/archive`; and changed the tests and these pages.

**New assets:** none.

**What the team should be able to explain:** why you would go back to a simpler version after building a more elaborate one; and how the menu is always gone before the ship moves (the black hole's clock may
never run ahead of the menu's fade).

## Session 2026-12-28, later (Claude Code): the brief's second version

**What the team asked for,** in the second version of the same brief: the menu to fade and not be pulled in; the ship to budge before it fights; the opening from behind the ship in a bright
galaxy, with a slow look to the right at a tiny warp far off; and the wiring board in an opened electrical cabinet, with a list of what is in it: the door and the three things on its inside, the
loose cables, the gauge and its steps, the breakers, the lamps, the label, the scorch, the screwdriver and the light.

**What the AI did (DECISIONS D-67):** all the code; every picture on the cabinet, drawn in code as the page opens; the sounds of the tug, the cabinet's door, its breakers and its spark, made in
code; and the tests. It wrote the five lines of Carrow's checklist. It settled what the brief left open, a line each in D-67.
It also made a quiet stand-in for the opening's music, four slow chords, because there is no track for that scene yet. **The music is the team's own part.** The stand-in is not in `public/music`, plays
on the music's own slider, and is not made at all once the team's track is there.

**New assets:** none. No model, picture, sound or font file was added.

**What the AI could not do:** as before: hear the game, or see it on a real graphics card.

**What the team should be able to explain:** why the far-off warp costs no new shader (it is the title's own lens, told that the hole is a hundredth of the size); why the ship waits for the menu
(the black hole's clock waited for the last of the menu, however slow the computer, and since D-68 it keeps pace with it); and how the gauge knows where to stand (it is told how many circuits are joined, and a spring does the rest).

## Session 2026-12-28 (Claude Code): the opening and the prologue, polished

**What the team asked for,** in a brief that settles it section by section: the menu swallowed one piece at a time, a ship that fights, "fifty minutes earlier", the arrow over the coffee machine,
the doors timed to the lines, two sealed bulkheads and the look at 02:14, every line ORION and the crew say in the crisis, the length of ORION's steps, how choosing something to say works,
the new names of the lost ships, and a picture for the look of the wiring board.

**What the AI did (DECISIONS D-66):** all the code, the sounds of the lockdown and the fall (made in code), and the tests. It wrote the coffee talks (three things to say to each of the
crew, and nine answers), one line each for MEND and Teo, and settled what the brief left open; each of those choices is a line in D-66.
The picture was used for the ports, the cables and the metal, as the brief asked. Nothing in it was copied into the game.

**New assets:** none. No model, picture, sound or font file was added.

**What the AI could not do:** hear the game, or see it on a real graphics card. Its machine draws in software, so the pictures are the game's own and the frame rates are not.

**What the team should be able to explain:** why the doors end with the last word (the times are added up from how long each line is on the screen); why ORION's feet do not slide at a run
(a step it cannot reach is crossed with its feet off the deck, not dragged); and why the ship's tumble is the same every time though it looks like chance (its noise starts from a fixed number).

## Session 2026-12-27 (Claude Code, model Claude Opus 5.6): ORION's walking frame, back

**What the team asked for:** "why did ORION's design change?", and then: "yes remove the lantern one and add back the original."

**What had happened:** two days before, the AI built the guide the story bible describes, a small floating drone, and put ORION's walking
frame in the archive to make room for it. The bible asks for the drone; that the frame had to go for it was the AI's own decision, written down and not asked about.

**What the AI did (DECISIONS D-65):** brought the frame back as it was, taught it to lead the player the way the bible has the drone do, and
put the drone in the archive. The rules for leading are new code (`src/ship/orion/mind.ts`); the body, its walk and its way-finding are the same files as before.

**New assets:** none.

**What the team should be able to explain:** why its feet do not slide (a foot on the deck is a fixed place, and the leg is worked out from it); and
why it is slower than you at a sharp doorway (it can turn only as fast as it can plant its feet).

## Session 2026-12-25 (Claude Code, model Claude Opus 5.6): the story bible

**What the team wrote:** the story. The bible, "Kessic Drift: Full Story Bible and Music Cues" (21 pages), is the team's document:
the characters and what each of them wants, every level and what is learned in it, the lines at the turning points, the robots, the
eighteen logs, the ending, the look of the first puzzle, how the guide drone behaves, and a music sheet of twenty-two cues.

**What the team asked for:** follow it directly and adapt the game around it; clean up the look of the first wiring puzzle; and leave the
music alone, which the owner is making.

**What the AI did (DECISIONS D-64):** all the code. The prologue, the seven levels and the epilogue in the existing ship; the crew, the robots
and the guide drone, modelled and animated in code; six new things to play; everything seen from outside; the two new places; the sounds,
made in code. It wrote the lines between the bible's own ones, and the text of the logs from the bible's one-line description of each. It
moved what the bible replaces to `src/archive/`. It wrote the tests that play the whole story with real keys, and what they found is listed in D-64.

**New assets:** none. No model, picture, sound or font file was added.

**What the AI could not do:** hear the game, or watch somebody play it for the first time. How hard the new games are was set with pretend players.

**What the team should be able to explain:** which lines are the bible's and which the AI wrote round them (`src/content/strings.ts` against the
document); why ORION stops at eight metres and waits (so that it is never out of sight of somebody who is reading or lost); why nothing in
the run can end the game (the story needs everybody aboard); and why what is outside is one scene kept beside the ship (a cut that has to load is not a cut).

## Session 2026-12-24 (Claude Code): every cutscene

**What the team asked for:** every cutscene brought up to the quality of the best one, the black hole after New game,
or past it. Each scene its own light, mood and moment; camera moves with build-up, impact and release; no pops,
freezes or blank frames; everything drawn live, with lighter settings for weak machines; no rapid flashing, and
reduced motion respected; the story, dialogue, skips, saves and play as before; shared effects in shared code.
The work was to be checked with captured frames and with two rounds of fresh reviewers, and then shipped.

**What the AI did (DECISIONS D-62):** compared every scene with the black hole, frame by frame, before touching any;
wrote the shared effects (`src/cinema/`) and rebuilt the opening, the five scenes aboard, the start and end of the
flight and the four endings on them; made their sounds in code; and wrote the tools that take their pictures and
time them. AI reviewers who had not seen the work judged it twice against the black hole, and read the code for
faults; what they found was put right between the rounds. No model, texture, sound or font file was added.

**What the AI could not do:** see it on a real graphics card, or hear it. The machine it worked on draws in software, so
the pictures are the game's own but the frame rates are not.

**What the team should be able to explain:** why no light is added aboard for a cutscene (the number of lights is part
of every material's program, so one more would compile them all again in the middle of the shot), and why every
scene runs on one clock of its own (so a slow frame slows the whole event together and nothing drifts out of step).

## Session 2026-12-24 (Claude Code): the guide trail

**What the team asked for:** one written brief: a trail of glowing arrows on the ground that leads to the
objective, in the spirit of an optional assist mode, because players were getting lost. It set what the trail
must do (follow a way the player can walk, show only the next stretch, fade, glide, find its way again, give
way to a marker, fall back to the old indicator, an on and off setting), what it must not (flicker, float,
block, work out the way every frame, add a dependency, touch other systems), and what to test. The owner then
asked for it to be checked for bugs, pushed to `master` and live on Vercel.

**What the AI did (DECISIONS D-61):** wrote all the code for the trail, its ring and its setting, and two
tests. It reused ORION's path-finder instead of writing one. It looked at the trail in screenshots in the dark
and the lit ship. Its own test, a player who walks at the next arrow and knows nothing else, got stuck at the
Bridge's lock box, which moved the end of every trail out from the wall. Three AI readers studied the
design rules, the tests and the deck before the work, and five AI reviewers looked for faults after it. They
found two bad ones its tests had missed: at every objective the small chevron pointed behind the player, and
beside a lock's box the arrows led into the door's frame. The test for that had been written so that it
passed by luck; it fails now if the fault is put back.

**New assets:** none. The arrows and the ring are drawn by a shader.

**What the AI decided, which the team should check:** the seven points under "Decisions to check" in D-61. Most of
all whether the trail is too strong a hint for players who like to find their own way: it is on by default, as
the brief asked.

**What the team must be able to explain:** why walking does not move the arrows, though they drift; when
a new way is looked for, and why not every frame; why nothing on the floor cuts into them. All three are in
EXPLAIN_TO_TEAM.md.

## Session 2026-12-24 (Claude Code): the flight to Kethra

**What the team asked for:** the mini game with the gun taken out, and in its place one where the player flies
the ship on the loading screen, dodges asteroids and reaches the planet Kethra. Six rules came with it: steer
only, no gun; that ship and no other; Kethra ahead and growing, with the distance left; harder on the way in
but always a gap; a hit that is felt, and a restart after too many; and the story going on afterwards as it
did. The old shooting code was to go, nothing unrelated was to change, and the game was to be played through
and photographed.

**What the AI did (DECISIONS D-59):** wrote the flight (its rules, its picture, its display and its sounds),
took the laser and its gun out, and joined the new game to the story at the same place. It wrote the lines
ORION says about it and the names Flight Bay and FLIGHT. It measured the difficulty with pretend players and
chose the numbers from that. Six AI readers mapped everything the old game touched before the work, and AI
reviewers were set to find fault after it. No model, texture, sound or font file was added: the ship, the
planet, the sky and the stone are the title screen's, and the sounds are made in code.

**What the AI decided, which the team should check:** the two new names; why the story sends the ship to Kethra
(LORE.md); that it takes four hits; that it lasts about 45 seconds; that a flight lost twice quietly comes
slower; that ORION's rings count as a hint, as aim assist did; how hard it is.

**Mistakes the AI made and caught**
- Its first version of ORION's guidance pulled the ship toward each gap, and flew the whole way by itself. It
  only points now.
- Its rule for "always a gap" forgot that a group of rocks takes time to go by. At the game's own numbers it
  made no difference. At much harder ones a few places in the lane had no way out, which showed only when the
  rule was broken on purpose to see whether its test would notice.
- That test, once written, still let seven of 41 deliberate faults through. A second reader found them, and
  there are ten more checks for it.
- It marked the rock to dodge with a yellow ring. Yellow is where to go everywhere else in the game, so it read
  as a target. It is a red diamond.
- A rock met dead centre did not throw the ship, and the lost ship could be restarted before the player had
  seen it was lost.
- Back aboard after the flight, the Watch Room had lost its shadows.
- A check that nothing on the display overlaps said all was well at every window size, because it had left out
  the column on the left.
- The engines went on rumbling under the pause menu.
- Six AI reviewers then found more. A hit was no louder than a near miss on a laptop's speakers, since most of
  its sound was too low for them. Clicking Resume sent the ship across the lane to where the button had been.
  If the browser reset the graphics, Kethra came back as a blue ocean. ORION called the hull patched at the
  moment it broke, and spoke of navigation being out in a story where nothing ever mends it. The red DEBRIS
  PROXIMITY screen stayed lit with Kethra behind it. With the look at the ship set to 0 seconds the whole
  flight was a black screen, and the test for the numbers never ended if they were made easy. All of it is put
  right, and all but the words about navigation is now checked by a test.
- Two more tried the finished build. In a window half a screen wide the distance and the hull were cut off the
  display. After the flight Kethra shone through seams in the corridor by the Flight Bay as threads of light.
  And ten of the fixes could have been undone without any test noticing. The first two are put right (of the
  light, a pixel here and there is left), and the tests were made to notice: eleven faults were put back on
  purpose, and each now fails.

**What the team must be able to explain**
- How there is always a gap, and how the test knows without trusting the code that makes them
  (EXPLAIN_TO_TEAM.md, "The flight to Kethra").
- Why the planet seems to grow slowly and then all at once.
- Which numbers make it harder, easier, longer or shorter, and where they are.

## Session 2026-12-23 (Claude Code, model Claude Opus 5.6): living engines and finished rooms

**What the team asked for:** one pasted brief ("Living engines and finished rooms"): turn both engine
rooms into working machinery, build a room behind every sealed door plus a staff room and crew
quarters, fill every thin room, all of it original, optional to visit and inside the draw budget, on a
new branch. The brief told the AI to decide what it left open and write it down, not to stop and ask.

**What the AI did (DECISIONS D-58):** wrote all the code for the two drives, their steam and their
sound; the eight rooms and everything in them; the doors that open by themselves; sitting down; the
Camera shake setting; the additions to five older rooms; a tool that measures how full each room is,
three test tools and two picture tools. It looked at every room in screenshots from several sides and
changed what looked wrong (cold cabins, a cramped corridor, fan blades that flew apart, streaks of false
sunlight on new floors), and found by measuring that small repainted screens were costing 40 to 60 ms.

Then, asked to merge `master` into the branch, it made the new rooms, the arcade cabinet and ORION's
walking frame work as one ship: ORION can be taken into every room, and its remark in each of the eight was
written by the AI in the voice it already had. Doing so it found that the draw budget was broken at the
arcade cabinet, on `master` as well; it counted the whole ship from a grid and brought all of it inside. It
also found and mended a fault that left ORION standing for good after some walks (2026-12-24).

**New assets:** none from outside. One picture file was added, `public/textures/cctv/cctv.jpg`, which is
the game's own rooms photographed by a tool. Every sign, map, print and screen is drawn in code, and
every new sound is synthesised.

**What the AI decided, which the team should check:** the twenty defaults listed in D-58. Most of all the
writing: ORION's new lines, the signs and notes in the rooms, what each cabin says about its owner, and
the use of the archived text for Mbeki's letter. These are the team's characters.

**What the team must be able to explain:** why a door that is shut saves drawing the room behind it; how
four pistons a quarter of a cycle apart make a wave; why steam is one draw call however many puffs there
are (instancing); why the rooms share sheets of lettering and pictures instead of having one each.

## Session 2026-12-24 (Claude Code): one ship

**What the team asked for:** the ship on the title screen to be the player's ship for the whole game: the
same model, not a copy; in place of the old one everywhere (a new game, play, cutscenes, menus, a loaded
save, respawning); the right size, facing the way it moves, with its camera, engines and anything else
lined up to it; as good-looking as on the title; nothing else about the game changed; and pictures from
the running game to show it.

**What the AI did (DECISIONS D-57):** found that the title and the ending flew one model and the opening
another; rebuilt the opening round the title's; deleted the old one; gave the ending the title's light;
drew the ship's real outline on two screens aboard; took a small freighter out of the view through a
window; and corrected every document that described the old ship. Three AI readers searched the game for
any other picture of a ship before the work, and three AI reviewers were set to find fault after it.
No model, texture, sound or font file was added: the ship is the one already in the
repository, built in code.

**What the AI decided, which the team should check:** the camera's path and the light in the opening; that
the emergency light turns the ship's marker lamps amber too; that the ending takes the title's warmer,
brighter light; that the small vessel outside the window goes.

**Mistakes the AI made and caught**
- It first left the ending in its own dimmer light, since that already showed the right ship. Set beside
  the title it did not look like the same ship.
- Its first camera path had the engines' three coughs at the edge of the frame, and its first light put a
  glare over the bridge's windows in the last picture. Both showed only in pictures of the running game.
- Its second camera path let the ship's near fin slide behind the caption, with empty sky above the ship.
- When the engines coughed, the launch tubes on the ship's side flashed brighter than the engines did.
- It gave the ending the title's colours, and left the light coming from the wrong side.
- Its first test for all this could be passed by a ship at half its size, or black, or flying backwards,
  and by the old ship coming back halfway. A reviewer set to break the game on purpose showed it, in
  twenty ways, and the test was rewritten until it caught every one.

**What the team must be able to explain**
- How the light sweeps along the ship: one number moves from bow to stern, and the shader compares each
  lamp's place along the hull with it.
- Why the scene has no lights: the ship's shader works out its own, from a few colours and directions the
  scene hands it.
- That the point in the 2026-10-16 entry below, "why the title's ship differs from the intro's Wren", no
  longer applies: there is one ship.

## Session 2026-12-22 to 23 (Claude Code): ORION's walking frame

**What the team asked for:** one pasted brief: build §10.5 of the design, "ORION — The Ship's
Robotic Companion" (the section came with the brief and is now in `docs/DESIGN.md` word for word),
in a cloud session, with tests that trace to the spec's lines, measured performance and a pull
request left unmerged. Later, in chat: push it to Vercel; merge it into `master` at once and go on
with the remaining fixes; and, once those were done, put them on `master` and Vercel too.

**What the AI did (DECISIONS D-56):** designed the body; wrote its walk, its way-finding, what it
does and says, its sounds, its card and its mark on the minimap; turned the spec into a checklist
of 114 rows with a check or a picture against each; wrote a Node test and a browser test; had the
finished change reviewed by a panel of AI reviewers told to find fault (51 findings), fixed the
gravest before the first merge and the rest after it, each fault in what it does with a check seen
to fail first; and had the fixes themselves reviewed the same way, which found two more to fix. No
model, texture, sound or font file was added: the body is built in code, its surface is painted at
load and its sounds are synthesized.

**What the AI decided, which the team should check:** the frame's look (four slabs, no face); that
the player can walk through it; how fast it walks and how far ahead or behind it keeps; every line
it says (`orion.*` in `src/content/strings.ts`); that it stops and turns at a sharp corner; that,
told to stay, it no longer offers help to a player who looks lost; that it has one collar lamp and
not two, which could be read as eyes.

**Mistakes the AI made and caught, or had caught for it**
- The first walk could swing into furniture when its way changed at speed, stop dead from a walk,
  and walk onto a player standing still. The review found these; each was fixed with a check that
  failed first.
- The fix for walking into a player who stands by the thing it is leading to left it stuck in a
  doorway with the player close behind it. The browser test caught that before the merge.
- Several of its first tests could not fail for what they were named for: one watched a frame of the
  game that was paused, one read the name of a lamp's state and not the lamp, and the list of the
  story's secrets repeated the rules it was to check. The review found those too.
- Two fixes made apart broke one another's check when they were put together, and a remark cut off
  by the story's own line was still counted as said. Running everything again on the whole, and
  reading it as one, found both.

**What the team must be able to explain**
- Why a planted foot cannot slide: it is kept as a place in the ship, and the leg is worked out
  from the body back to it, not the other way round.
- Where its routes come from: the ship's own rooms, doorways and colliders, read as the game runs.
  Nobody drew them.
- Why it is not solid, and why the game never needs it.


## Session 2026-12-11 to 2026-12-13 (Claude Code, model Claude Fable 5.2): the completion pass

**What the team asked for:** one pasted brief ("Final competition-ready completion"): fix the
remaining known issues rather than list them, test the whole build on every graphics tier, update
the documents, commit, and push the integration branch (no force push, no deploy).

**What the AI did (DECISIONS D-54):** found why five Performance-tier views were over the draw
budget and why the earlier regrouping was slower, and wrote a different fix (`lowMerge.ts`, with a
pixel-comparison test); modelled the Bypass lock, measured how often blind tapping opened it, and
added the trip rule with its numbers and tests; fixed a caption shown over the last shot and a
prompt under a caption; repaired one test that failed for a reason of its own; ran every suite and
three tiers of benchmarks. No new asset, model, texture, sound or font was added.

**What the AI decided, which the team should check:** the trip rule's three numbers (0.2 s, 2 s,
8 s) and its wording on the box; that a steady tapper near the needle's tempo can still open
door A; allowing 4 differing pixels a view in the new test; dropping the "fixed places" speed-up;
leaving Balanced and Quality's Commons view at the edge of its budget; reporting the frame-time
target as unconfirmed rather than re-running until a good number came up.

**What the team must be able to explain:** why one draw call per material is cheaper than many
(the cost is per draw, not per triangle); what "only the parts in view" means (a doorway is a
window; what is outside it cannot be seen); why a far-off spark is punished and a near miss is not.

## Session 2026-12-10 (Claude Code, model Claude Fable 5.2): the readiness pass

**What the team asked for:** one pasted brief ("Final competition readiness pass"): bring the
scripted run from 4:46 inside 3:30 to 4:30 without cutting gameplay or story and without touching
the timing test's player; bring the five Performance views inside budget with Quality untouched;
find out why the key-mash stress check fails sometimes, without weakening the puzzle; run every
check; update the documents; commit, and do not push, merge or deploy.

**What the AI did (DECISIONS D-52):** measured the run lap by lap and shortened waits and
animations (table in D-52); found that the lock really could be mashed open and added a 0.3 s
recharge between sparks, with a proof in the rules test; built and measured a regrouping of the
Performance tier's drawing that meets both budgets, and, because its own measurements showed
slower worst frames, left it on a side branch (`perf/low-regroup`) for the team to judge on a
real laptop. No new asset, model, texture, sound or font was added.

**What the AI decided, which the team should check:** the opening's and the wake's new lengths
(both shorten earlier choices); the walking speed (3.8 m/s); the 0.3 s recharge; keeping the
regrouping off the main branch although the brief asked for the budget to be met.

**Mistakes the AI made and caught, or had caught for it**
- Starting the opening's clock on the first frame let a held skip arrive while the scene was
  still being uncovered, and the opening then never ended. The other AI session working on
  `feat/whole-ship-ux` found it with the flow test; fixed here.
- A first cut of the regrouping sliced every wide mesh into 2 m squares: 5,209 pieces, hundreds
  drawn a frame. Counting pieces per frame showed it.
- One timed run was taken while a type-check and the other session's tests were running and came
  out 8 s slower; it was thrown away, not reported.

**What was stopped and finished later:** the stress suite in a browser, the three performance
sweeps and the last shot's capture were stopped once when the machine ran short of memory. The AI
reported that and did not restart them; the team asked for them and they were run that evening,
one browser at a time. Results are in D-52 under "Verified".

**What the team must be able to explain**
- Where the 23 seconds came from, lap by lap, and why none of it was something the player does.
- Why "one draw call" is not "one draw" when meshes are batched, and why the regrouped drawing
  was not shipped even though it meets the number.
- Why a lock that could be mashed open was a bug in the lock and not in the test.

---

## Session 2026-12-08 to 09 (Claude Code, model Claude Fable 5.2): the whole ship

**What the team asked for:** two written briefs pasted into the session. The first ("The whole
ship") set the rooms, the three levels (Blackout, Turret, Bridge), the floor plan's shape, what
each room holds, the power board's five circuits, the minimap, the performance budgets and the
checklist, and came with a picture of another game's map marked as not to be copied. The second
asked for the interrupted work to be audited, finished and verified, with nothing claimed that was
not run.

**What the AI produced:** all of the code and documents on the branch `feat/whole-ship`
(DECISIONS D-50). The main session wrote the floor-plan table, the shell and doorway builders, the
sight culling, the light pool, the Turret Bay and Bridge, the director's three levels, the
minimap, the edge chevron, the tools (plan, probe, count, collision check, tour, the flow test's
new route) and these documents. Six parallel AI workers each owned a set of files and wrote: the
Commons; the hallways and Electrical; the Cargo Hold, engine rooms and Drive Core; the power
board's whole-ship map; the level cards, level select and area sounds; the last shot's ship. A
seventh brought the stress tests up to the new layout. The main session read each worker's files,
ran the tests on the joined result and looked at the pictures before keeping any of it.

**Assets:** nothing was downloaded and nothing came from an image or audio model. Every new room
is built in code from the Quaternius Modular Sci-Fi MegaKit pieces the Watch Room already used
(docs/ASSET_LICENSE_LOG.md) and from boxes and cylinders; every new sign, screen, label and stain
is painted on a canvas in code; every new sound is synthesized (`src/audio/zoneBeds.ts`). The
picture of another game's map that came with the brief was used for nothing: the layout is the
brief's own written floor plan, and the Commons has no round tables and no button table.

**What came from the team's briefs, not the AI:** the list of rooms and which are sealed, the three
levels and their names, the order of the objectives, what each room should hold, the power board's
five circuits and their colours, the taped door's words, the budgets and the limits on each walk.

**What the AI decided, which the team should check:** the list under "Defaults chosen" in D-50
(room sizes moved to fit the 4 m grid and the walk limit, where each sealed room's door is, the
power board's layout, the sliver rule in the sight culling, the card timings, the sound of each
area, the title ship in the last shot). The AI did not merge, push or deploy the branch.

**Mistakes the AI made and caught**
- Its change to the ambient shadowing crashed the game at start-up: three.js r185's pass reads a
  buffer it has not made when it is handed a depth texture in its constructor. The parallel
  workers' own start-up checks reported it within minutes; the fix hands the texture over after
  the pass is built.
- A first version of the sight culling added a safety margin at every doorway, and four doorways
  deep the margins added up to whole rooms being drawn that had no pixel on screen. Printing the
  angle passed through each doorway showed it.
- The flow test failed one check of its own making (it looked for the last level card before the
  seat had been reached). The test was fixed to wait, not loosened.

**What the team must be able to explain**
- How one table of rooms and doorways drives the walls, the colliders, the minimap, the power
  board's plan and the tests.
- What "only draw what can be seen through the doorways" means, and why a ship this size needs it.
- Why the Quality setting got faster: the shadowing pass used to draw everything twice.
- Why there are never more than six lights on, however many lamps a room has.
- What the timing run says: every walk is inside its limit, and the whole run was 16 seconds over
  (4:23 since 2026-12-10, D-52: inside the limit).

**Critical evaluation (draft for the reflection form)**
The parallel workers were quick at dressing rooms from a written list, and each one's report was
only as good as what it had run: two reported honestly that they could not see their work because
another worker's half-saved file had broken the build, and one reported the main session's own
start-up bug. Counting draw calls per room, not guessing, is what found that the largest cost was
a post-processing pass and not the new rooms. Nothing here has been played by a person or run on a
school laptop: that is the team's to do before any of it is shown to a judge.

---

## Session 2026-12-05 (Claude Code, model Claude Fable 5.2): the ship redesign, "Wake the Ship"

**What the team asked for:** a written brief (pasted into the session) to replace everything after
the title and the black hole with one short game aboard the Wren, hide the old game without
deleting it, and delete the asteroid-dodging game. The brief set the beats, the three puzzles'
rules, the exact Relink board, the ORION lines and the checklist.

**What the AI produced:** all of the code and documents on the branch `redesign/wake-the-ship`
(DECISIONS D-44): the archive of the old game; the new game flow; the wake cinematic; the aft wall
with two doors; the gunner room and the pilot room; Relink, Bypass and Clearance (three parallel
AI workers wrote one each from the brief's rules, and the main session wired and tested them); the
objective arrow, minimap and controls panel; the last shot and end card; the sounds; the tests and
tools; these documents. Every sound and texture added is synthesized or painted in code. No asset
was downloaded or generated by an image or audio model.

**What came from the team's brief, not the AI:** the idea and the order of the beats, the three
puzzle designs, the Relink board, every ORION line and objective, the yellow arrow, which door is
first and where each box goes.

**What the AI decided, which the team should check:** the list under "Defaults chosen" in D-44
(door positions, room sizes, the seat in the glass bay, the retimed Clearance waves, the title
losing its Chapters button, and more). The AI also chose not to merge or push the work branch.

**What the team must be able to explain**
- Why hidden content is "not in the build" and how that is checked (`tools/test-hidden.mjs`).
- How one layout file drives the walls, the colliders and the minimap.
- How a stat changes a puzzle (Engineering 2 in Bypass, Perception 2 in Clearance).
- Why the turret can never be lost, and what the hint ladders do.
- What the performance table in docs/PERF_LOG.md says is over budget, and why.

**Critical evaluation (draft for the reflection form)**
The end-to-end script that plays the game with real keys found three bugs no unit test would
have: a door that could not be walked through once open, end-card buttons that could not be
clicked, and a turret whose view did not follow its aim. The AI's measurements also showed that two
of the brief's performance targets were not met by the old game either, which a claim of "done"
would have hidden. Nothing here has been played by a person or run on a school laptop: that is
the team's to do before any of it is shown to a judge.

---

## Session 2026-11-22 to 23 (Claude Code, model Claude Fable 5.2): Belt Run, then Kethra rebuilt

**Asked for by the team:** two pasted briefs. On the 22nd: replace the 3D map that the navigation
console boots into with an arcade flying game (DECISIONS D-41, docs/PROGRESS.md "Mini-game 1
replaced"). On the 23rd: "rebuild the planet Kethra section of our game from the ground up" as an
explorable planet with robot NPCs and three mini-games that "work like the tasks in Among Us",
with the land mattering most and the black hole intro as the quality bar. The brief said not to
wait for approval. The PC shut down twice mid-build; "keep going" each time.

**What the AI generated or changed (Kethra; D-42 has the design)**
- **All of the new level's code and writing:** the valley as a height field, its ground shader,
  trees and plants, the Kindling stonework and the Cistern Heart, the water, four robot "tenders"
  with their dialogue, three task panels, the arrival and wake camera flights, the level's map, its
  survey finds and its lines for ORION. About 5,500 lines under `src/planets/kethra/`.
- **Chose the three tasks:** Light roots (Fix Wiring), Sluice gates (Unlock Manifolds) and the Rite
  (Start Reactor), and tied each to a skill.
- **Downloaded three CC0 texture sets** from Poly Haven (forest_leaves_02, dirt_floor, mossy_rock)
  and re-encoded them; removed one model and two textures only the old level used
  (docs/ASSET_LICENSE_LOG.md).
- **Tests:** two new Node tests, a rewritten end-to-end test, four new stress checks, and 29 tools
  brought in line (a helper agent did that sweep from a written brief; the AI ran each one for real
  afterwards).
- **Docs:** D-42, LORE.md's Kethra, DESIGN.md's level 2, EXPLAIN_TO_TEAM, INTERVIEW_PREP, the
  controls guide, the asset records.

**Decisions the AI made that the team should confirm or reverse**
- **The Aiveth are out of the story.** The brief asked for robots and said everything on Kethra
  could be replaced; the AI removed Warden Corvenna and Fen, made the grove uninhabited, and
  rewrote LORE.md to match (the Heart asleep for 880 years; the Rite a pattern, not three colours).
  The Aiveth were the team's own idea. This is the largest thing done without asking.
- **Mini-game 3 (the Hush) is gone**, with the Wickmoth's chamber. With D-41, the game's puzzle
  content is lighter than it was. D-42 has a note for the judges' rubric.
- **Help thresholds:** Engineering 3, Perception 2, Insight 3.
- **The look of the ground:** desaturated, with dark hills round a lit valley.

**Mistakes the AI made and caught this session**
- Wrote "Engineering 2" and "Insight 2" in two help notes while the rule was 3. Caught on reading
  the code back after the shutdown, not by a test.
- Left the black bars up if the level was left during a camera flight. Caught by the helper agent
  reading `dispose()`; a stress check now fails without the fix.
- Its first end-to-end test failed four checks that were the test's own (it read the objective as
  an object, and matched a title that is set with non-breaking spaces).
- Over the Low draw-call budget at the landing by 43 until it measured from where the player
  actually starts, not from the crossing.

**What the team must be able to explain**
- Why the ground is one "height field" and how the player walks on it (`land.ts`; EXPLAIN_TO_TEAM).
- How each task maps to an Among Us task, and what each skill changes in it.
- Who the tenders are and why they are still running (LORE.md, "The tenders of Kethra").
- That the three ground textures are CC0 from Poly Haven, and everything else on Kethra is code.
- That nobody has played the new level by hand yet, and it has not run on a Chromebook.

---

## Session 2026-10-31 (Claude Code, model Claude Opus 5.5): the team's black hole, and the deploy

**Asked for by the team:** "My friend added some changes; adapt the changes that we made to that",
then deploy the site (`npx gh-pages`, the command the AI had handed over when its own deploy was
blocked by the tool's permission check on 2026-10-26). Midway: "Add riyanhirani to the contributors
list ... allow him to push", then carry on.

**What the AI generated or changed**
- **Found nothing to merge:** the teammate's black hole (8a461ce) was built on this branch's last
  commit and already deployed. So the work was the seams: smoke, the teammate's title test and the
  stress scenarios that start from the title passed on that build first.
- **Had three review agents read the black hole** (the GPU side, the flow and UI, the sound), then
  checked each finding in the code, reproduced the ones a player can meet on the teammate's build with
  a script, and looked at the event's frames where a reviewer suspected a visual fault (none was
  there, it concluded; wrong, see below). Six fixes (PROGRESS issues 65–70): O mid-event, the dark
  reload only after the event, a hidden tab, the sound on an early end, the failure screen in the dark,
  and a latent 0 × Inf in the lens shader. Two issues left for the team with reasons (71, 72).
- **Measured the event for flashing** (WCAG 2.3.1, the accessibility rule on flashes) and found it
  flashed the whole screen about 17 times a second (issue 73). It wrote probes that read every frame
  the engine draws, removed parts of the scene one at a time, froze single moments, and read the HDR
  buffers until one texel was left: swallowed embers and dust stacked on the hole's centre, which the
  lens spreads over its Einstein ring. The fix discards swallowed points in the teammate's gravity
  well; measured before and after (34 swings a second, now 4).
- **Section H of `stress_tests/s15-seams.mjs`** (19 checks, H7 the flashing), run on the teammate's
  build (6 fail) and on the fixed one (all pass); a `block` option in the stress harness so a test can
  fail files the title prefetches.
- **Invited a third collaborator, riyanhirani, with write access** to the GitHub repository, at the
  team's request (the same role as the teammate's account).
- **Pushed and deployed** at the team's request: `overhaul` and `master` fast-forwarded to b6cd13a,
  and the live site redeployed from it (gh-pages ff72451, on top of the teammate's deploy). The
  plain deploy command fails on Windows (too long a command line); it worked with
  `--remove "assets/*"`, now written in DEPLOY.md. The live link then passed smoke, the opening's
  tutorial run, the flash probe and the offline test.
- **A note in the teammate's own TITLE_DESIGN.md** on how the event now behaves at its edges, and the
  team documents brought level (CHANGELOG_FOR_TEAM, EXPLAIN_TO_TEAM, PERF_CHANGELOG_FOR_TEAM, REPORT).

**Mistakes the AI made and caught this session**
- One test command was mistyped so that it ran a scenario twice and printed neither result; it was
  rerun once with its output saved.
- Its first draft of the report said every title suite had passed on the teammate's build; it had
  run six of them (smoke, the title test, s02, s07, s14, s15), and the sentence now names them.
- A reviewer said swallowed embers would pile up at the hole's centre and flare through the lens. The
  AI looked at two stills, saw a bright glow over the hole, took it for the design, and set the
  finding aside. The glow was that pile. It was found again only by measuring the flashing.
- Its first flashing probe opened its analysis page as a second tab, which hid the game's tab and
  stopped its frames; the run hung for twenty minutes before it was stopped and rewritten. The probe's
  first result (89% of the screen "flashing") counted moving texture as flashes; it was redone on
  regions of the rule's size before any conclusion was drawn.
- Its first hide of the embers never held (the event turns them back on every frame), so for several
  runs "the embers are not the cause" looked true. Listing what the scene still drew showed it.

**What the team must be able to explain**
- Why a watchdog that starts the game when frames stop must not count a paused engine or a hidden
  tab as "stopped", and how the O key made it do exactly that.
- Why the dark reload is marked only after the event: the same New game button has two ways out.
- Why a single bright pixel can flash the whole screen: the lens magnifies the spot behind the hole
  over a ring of pixels, and bloom spreads bright pixels across the frame. And what WCAG 2.3.1 asks
  (no more than three flashes a second over a large area).

---

## Session 2026-10-25 to 26 (Claude Code, model Claude Opus 5.5): the seams between the branches

**Asked for by the team:** "Adapt all the changes you made to my teammate's changes and make it flow
together well", then check the code for bugs and fix them, stress test the game, and commit and push
to GitHub.

**What the AI generated or changed**
- **Ran the teammate's own tests on the merged build first** (title, controls, load failure, level
  caches, texture leaks, offline, resilience): all passed. Two old scripts from August had stopped
  working when the title screen arrived and were brought up to date.
- **Had four review agents read everything this branch adds on top of the teammate's last commit**,
  area by area, then checked every finding itself in the code and, where it could show, in the game.
  Thirteen held up and were fixed (PROGRESS issues 50–62): the look prompt over MG1's win, a held
  Enter on Chapters replacing the save, chapter snapshots after revisits, the first jump after a skip,
  the console guide after a failed download, Kethra's mirrored shallows, an invisible step, sinking
  into loam, two model files without the download retry, the moon's shadow repaint, the Wren's
  batching under a Settings shadow switch, the battery cap counted twice, and pow() of a rounding
  error in five shaders. The rest of the reviewers' findings were rejected or left with a reason.
- **A new stress scenario, `stress_tests/s15-seams.mjs`**, run against a build from before the fixes
  (8 of its 24 checks fail there) and after (all pass). Five of the fixes were found in the code and
  not reproduced.
- **The team's documents brought level with the code:** entries 30–34 in PERF_CHANGELOG_FOR_TEAM.md,
  an overhaul section in CHANGELOG_FOR_TEAM.md, five new sections in EXPLAIN_TO_TEAM.md and one
  corrected there (the Wren builds during the intro, not before it), the skip control labelled as a
  hold.
- **Pushed `overhaul` and `master` to GitHub** at the team's request, as fast-forwards that keep
  every one of the teammate's commits. The live site (gh-pages) was not redeployed in that session;
  the teammate's own deploy of 8a461ce on 2026-10-29 carried this work to it.

**Mistakes the AI made and caught this session**
- The day before, it had looked at all 496 screenshots of the matrix, including one with "Click to
  look around" over MG1's win, and missed it. A code reviewer found the cause.
- It told the user the new scenario had 16 checks (it had 22 then), and wrote 18, then 17 + 7, in a
  commit message before counting 24 = 16 + 8 from the log. The message was corrected before the push.
- Its first commit of the fixes would not have compiled on its own (the Wren's call to a new engine
  function was in it, the function wasn't). It was undone locally and recommitted in groups that each
  build.
- A first draft of the team changelog said Vessek's frost clock frosts the windows; it frosts the
  seedlings. Two claims in the explainer were softened to what the code shows.

**What the team must be able to explain**
- Why a scene built in the background must wait for its arrival (onEnter) before it touches the
  screen's prompts: init runs while the previous scene is still being played.
- Why a texture drawn on a canvas can come out upside down (three.js flips them by default) and how
  the shallows showed it.

---

## Session 2026-10-24 to 25 (Claude Code, model Claude Opus 5.5): integration and the overhaul's last pass

**Asked for by the team:** the overhaul brief pasted again with "continue the game overhaul", then
"keep going, work hard, think hard". Nothing was pushed: publishing was not asked for.

**What the AI generated or changed**
- **Merged the remote's 35 new commits** into `overhaul` (the live title, arrow-key look, the wall
  sweep, low-end memory work), resolving nine conflicted files, and re-applied the release pass's
  draw-call work on top (D-31). Fixed what the remote's wall sweep then found: three collision holes.
- **Fixes found by looking at the game:** the title black on High (NaN pixels under MSAA), black
  frames while a level upgrades its lighting, the camera clipping into stone in seven places, the
  HUD at the edges of ultrawide screens, the last credit hidden on short screens, a jump 10 cm short at
  30 fps, about 200 WebGL warnings per arrival on High.
- **Art pass** (D-39): MG2's canopy, the cruise's Kethra and arrival title, First light's throttle,
  the Hush lantern, the Vessek vents.
- **Performance:** Kethra inside its Low triangle budget; the Wren inside both draw-call budgets
  (D-40) by storing each part's colour, roughness and glow in its vertices so many parts can share one
  material; the frame target met in all three levels once settled.
- **Tools:** `console-scan`, `nan-scan`, `capture-journey`, `live-frames-check`, `test-frame-rates`,
  `draw-list`, and `measure-scene --settled`.

**Mistakes the AI made and caught this session**
- It reported the Wren inside its Low budget at 123 draw calls. Its own tool had averaged over
  animation frames while the engine drew only every other one; the true figure was 246. Found the
  next day when it measured after the arrival work; corrected in PROGRESS and fixed (D-40).
- A commit message (0f310bd) said Vessek's draw calls were unchanged; they rose by 4 on Low and 14 on
  High. Corrected in PROGRESS.
- Its first version of the Wren's batching changed how two see-through layers blend on the big
  screens; a side-by-side found it, and the AI kept it, documented, after judging it invisible at
  normal size (D-40).

**What the team must be able to explain**
- What a draw call is, and how the Wren's ~250 became ~140 without removing anything: parts that
  differ only in colour or shininess now share one material, with those values stored per point.
- Why the game measures frame time "settled": the first seconds in each level compile lighting
  shaders in the background.

---

## Session 2026-10-19 (Claude Code, model Claude Opus 5.5)

**Asked for by the team:** a long brief (written for a different engine, Godot) and four reference
images for the title's ship: a heavy capital ship with one dominant nose, a bulky stern that isn't
three big cylinders, a dark palette with blue-white light, detail on top and underneath, built into
the title screen. Then: more bulk, as close to the references as possible; then the stern of a third
reference (small, barely visible boosters, the middle a door rather than an engine), darker colours,
more futuristic; then commit, merge into overhaul and master, and deploy.

**What the AI generated or changed**
- `src/galaxy/title/titleShip.ts`, rewritten: the new ship, built in code. Its big shapes are
  lofted cross-sections whose faces are cut into panels, each dressed as a raised plate, a stacked
  plate, a vent, an open bay of machinery or a black recess; the markings (hull number, emblem,
  hazard bands, stencils) are painted on a canvas when the title loads. It flies the same entrance.
  TITLE_DESIGN.md, DECISIONS D-27, PERF_LOG.
- `tools/capture-title-ship.mjs`: photographs the ship from fourteen angles in the real title scene.

**What the AI found**
- The game is TypeScript and three.js, not Godot, so the brief's engine steps didn't apply; the ship
  was built the way the title's previous ship was.
- Against the live title (interleaved runs on the Intel UHD laptop, on mains power): the same frame
  rate (60 fps, p95 17 ms); the 3D scene first appears 0.05-0.15 s later.

**Mistakes the AI made and caught this session**
- Its engine chambers first rendered black: the hull's stern wall cut through them. Found in the
  renders; the wall moved forward.
- Glossy black recess floors caught the key light and read as pale ledges at the stern. Found in a
  close-up; the insides of recesses are now shaded as in shadow.
- A first benchmark, run on battery at 20 %, read +0.3 s; on mains power it was about +0.1 s.
- A JS-heap reading of 41-49 MB (live: 14-18) looked like a leak. After a forced garbage collection
  the new ship keeps 2 MB more than the old one: its geometry.

**What the team must be able to explain**
- How a ship this detailed is made without a 3D model file (cross-sections, panels, a plating sheet
  baked on the graphics card, a painted markings sheet), and that it is drawn in three calls.
- Which choices were the team's: the reference images, the bulk, a door and small boosters at the
  stern, the darker palette. The reference images guided the design only; none of them is in the game.

---

## Session 2026-10-16 to 17 (Claude Code, model Claude Opus 5.5)

**Asked for by the team:** a cinematic title screen from a reference image; after seeing it, no
ship, no tagline and no corner text. Later, a new reference image and a detailed brief: a ship like
the reference's, a visibly turning planet, slowly drifting asteroids that don't react to the mouse,
no awkward late pop-ins, nothing broken; then commit, merge into overhaul and master, and deploy.

**What the AI generated or changed**
- `src/galaxy/title/` (the 3D backdrop: planet, rocks, sky, effects) and `titleShip.ts` (the
  cruiser, built in code); `src/ui/TitleScreen.ts` and the title CSS; the start-up order in
  `src/boot.ts`; `tools/test-title.mjs` (39 checks); TITLE_DESIGN.md, DECISIONS D-27, PERF_LOG.

**What the AI found**
- The late pop-ins were timers, not slowness: the scene built itself up in eight staggered fades
  after a 3-4 s wait. Measured, two real slowdowns: the environment map doubled the title's
  preparation, and loading the Wren's assets with the scene on screen dropped 5-6 frames.

**Mistakes the AI made and caught this session**
- Its first ship was a long thin hull seen side-on; a side-by-side with the reference showed it.
- It blamed blocky coastlines on the small planet map; zooming in showed a cut in the bump shading.
- Moving the asset loading after the scene appeared made the arrival stutter; measured, reverted.
- A script's line endings silently made a timing experiment run the same order six times; caught
  because the numbers didn't move.

**What the team must be able to explain**
- Why the title no longer pops in (the scene is complete before it shows and fades in once), and
  why the title's ship differs from the intro's Wren.

---

## Session 2026-10-13, second (Claude Code, model Claude Opus 5.5): the release pass

**Asked for by the team:** a "make it safe to submit" brief and a "push the branch" brief, both
pasted with their owner decisions left blank and no words of the team's own. The AI did the first in
its stated order, took the default the brief recommends for each blank (DECISIONS D-29), and did not
push: publishing was not asked for in the team's own words. docs/REPORT_2.md is the full account.

**What the AI generated or changed**
- **Three models replaced by code.** Kethra's column, crystal cluster and moth were CC BY 4.0
  downloads. They are now geometry built by `columnGeometry`, `crystalGeometry` and `mothGeometry`
  in `src/planets/kethra/dressing.ts`: every vertex and colour computed by code the AI wrote, with
  no file, scan or texture behind it. The AI looked at the first version beside the originals,
  judged it worse, and rebuilt it (DECISIONS D-30).
- **The licence audit** (docs/ASSETS.md): each licence read at its source page on the day. It found
  the missing three.js notice, two wrong rows in the old log, a wrong font credit, and an unlicensed
  reference image in the repository, which the AI flagged and left for the team.
- **An audit of its own previous session**: a strobing sun, a black screen on a failed chapter load,
  an undercounted survey on older saves, and one of its own tests weakened in method and redone.
- **The canon review sheet** (docs/CANON_REVIEW.md) and the chapter switch (`CHAPTERS_OPEN`).
- **Draw-call work** (DECISIONS D-31): the AI measured every scene, wrote a script to see where
  each frame's draws went, and merged meshes three ways (`mergeKit`, `mergeRigid`,
  `shareTiledTextures`). Kethra, the Heart's chamber and the Anchorage are inside their budgets with
  that code; the Wren is not, and the AI stopped the pass there as the brief's order requires
  instead of starting the browser work. The code is on a branch of its own
  (`overhaul-phase2-unverified`) because the machine ran out of memory before its last test run
  finished, and the AI did not put unproven code on the main line.
- **Decisions the AI made and the team should review:** D-28, D-29 and D-30 in DECISIONS.md.

**What the team must be able to explain**
- Why three models were deleted and what replaced them: the project's own rule says CC0 only, and
  geometry written in code has no licence to honour.
- Why the planet maps and the fonts stayed although they are not CC0: the approved design keeps
  them as exceptions, credited (DESIGN §10.3).
- What "built in code" means for the column: rings of points round a profile, pushed in and out
  for the flutes and the wear, with the colour of each point worked out from its height and side.
- What a draw call is and why merging helps: the graphics card is told to draw one mesh with one
  material at a time, and each telling costs the processor. Forty trees that share a bark material
  can be one mesh. The price was memory, because each tree then needs its own copy of its points.
- Why the Wren did not get the same treatment: its walls, floors and screens are each painted
  separately, so they have nothing to share.

---

## Session 2026-10-13 (Claude Code, model Claude Opus 5.5)

**Asked for by the team:** a general "finish my unfinished game" prompt, pasted with its blanks
unfilled: analyse the project first, keep its feel, end with exactly three fully playable levels
that reward exploration, and ask no questions. The AI read it against the project instead of
taking it literally: the game already had three levels and an ending, so the work became closing
what the overhaul's own log left open and adding things to find.

**What the AI generated or changed**
- **Bugs found by reading and then running the game** (docs/PROGRESS.md, QA log): walking straight
  ahead from Kethra's landing fell into the pool; Kethra's inscriptions never showed their text;
  Dace's later conversation could not be reached; the trip to the Anchorage was announced with
  Kethra's day count; the intro ignored the reduced-motion setting; a mouse-capture error.
- **The survey** (DECISIONS D-26): ten new things to find, all of their text written by the AI
  from LORE.md, in `src/content/discoveries.ts`. Nothing was downloaded: the stepping stones, the
  scope, the chalk sky, the notes and the seed book are all built or drawn in code.
- **The ending's summary and the chapter select** (DECISIONS D-27).
- **Tests:** `tools/test-survey.mjs` and `tools/test-ending.mjs`; `tools/collision-check.mjs` and
  `tools/test-kethra-flow.mjs` brought up to date.
- **The team's documents** corrected where they still described the deleted breaker panel and
  keypad plot (EXPLAIN_TO_TEAM, INTERVIEW_PREP, DEMO_VIDEO_SHOTLIST, STORYBOARD_CHECK).
- **Decisions the AI made and the team should review:** every line of new story text and the
  canon it implies (listed in D-26); which skill each find pays; that chapters are open from the
  first launch; that the live 3D title was not built.

**What the team must be able to explain**
- Why exploring raises skills, and one route it opens (Mbeki's letter and Oshel's grove together
  reach the persuasion Varro's message deal asks for).
- How a find is made: one entry of data, one placement in its level.
- How the fall on Kethra was found (a script that held W from the spawn) and fixed (a span of stone).
- Why the stepping stones are all the same jump apart: a short first gap was tried, and the same
  jump overshot it.
- What a chapter starts from: your own arrival if you have played there, a stand-in if not.

---

## Session 2026-10-12 (Claude Code, model Claude Opus 5.5)

**Asked for by the team:** a list of assets for Kethra (two Poly Haven trees, two Poly Haven ground
textures, three Sketchfab models: a column, a crystal cluster and a moth; a Godot water shader and
Godot's volumetric fog page as references), then a written brief to work them into the level's
existing look, with the instruction "use all the models you downloaded". The team downloaded the
three Sketchfab files themselves (they need a login) and chose every asset on the list.

**What the AI generated or changed**
- **Asset rebuilding** (scripts kept outside the repo): the column and moth scans reduced to
  low-poly, vertex-coloured models; the crystal reduced; both trees rebuilt from millions of
  triangles to 24,386 and 4,974. What was done to each is in public/models/CREDITS.md.
- **Kethra dressing** (`src/planets/kethra/dressing.ts`, `props.ts`): the colonnade in the pool,
  loam banks under the tree belts, moss on the terraces, resonant crystal in the Cistern Heart's
  basin, a landmark jacaranda and eight understory trees, four resting moths, mist on the water.
- **Pool water** (`src/planets/kethra/water.ts`): written for this scene. The Godot shader on the
  list was read as a reference for technique only; none of its code or textures is used.
- **Decisions the AI made and the team should review:** where every piece stands; that the Heart
  and the Wickmoth were left as designed; using the three CC BY models although docs/BRIEF.md says
  CC0 only (DECISIONS D-25); what each quality tier drops.

**What the team must be able to explain**
- Why none of the models looks like its download page: one style per scene (ART_BIBLE.md).
- Why a million-triangle scan became 2,200 triangles and still reads as the same column.
- Why the columns stand outside the chamber, not in it (cover has to be real cover).
- What CC BY asks for and where the game gives it (the end credits).
- That this cost performance, and how much (docs/PROGRESS.md, Performance).

---

## Session 2026-10-04 (Claude Code, model Claude Opus 5.5)

**Asked for by the team:** A and D should move you left and right, not look; the mouse should be
the way to look, with the arrow keys as an option for up, down, left and right; and Space should
visibly jump. Earlier in the same session: an analysis-only inventory of every visual element on
Kethra, for replacing art one asset at a time (no files changed).

**What the AI generated or changed**
- `src/content/controls.ts`: the arrow keys are four look bindings; ↑ and ↓ no longer move.
- `src/player/PlayerController.ts`: arrow-key look up and down, and a working jump (D-26).
- The tutorial's first card, README, EXPLAIN_TO_TEAM, CHANGELOG_FOR_TEAM's controls and movement
  entries, DECISIONS D-26, the regenerated CONTROLS_AND_HOW_TO_PLAY.md, and
  `tools/test-controls.mjs`.

**What the AI found**
- A and D already stepped sideways in the live build (measured: D moved the player 2.56 m right
  and turned them 0°). The turning came from ← and →, while ↑ and ↓ moved, so arrow-key players
  read the left and right keys as "look".
- The jump had never worked: it rose 9.5 cm for one frame. No test checked jump height, so the
  new test does.

**Mistakes the AI made and caught this session**
- Its Kethra inventory quoted a code comment's 2.6 m Wickmoth wingspan; measured on the live
  model it is 3.8 m spread (2.1–2.7 m perched), and it corrected the figure.

**What the team must be able to explain**
- Why Space did nothing before (the stair-following floor snap pulled the player back down) and
  why a jump now can't carry you inside an object (colliders block from the take-off height).

**Later the same session — asked for by the team:** fix the bugs found, "like going through
walls", then commit and push without waiting for review.

**What the AI generated or changed**
- `tools/wall-sweep.mjs` (new): walks, sprints and jumps the real player into every wall in the
  three walkable places and checks the body and camera against every visible triangle, then tries
  to walk or jump back from anywhere walking can't reach.
- `src/player/PlayerController.ts`: a move out of a collider the player is already inside is
  always allowed; the crouched eye 10 cm lower; no jump without room to stand; a public
  `overlaps()` for doors.
- Vessek: a lip at each drop vent (`rooms.ts`), grow-table tops as floors, stool and reset-panel
  colliders (`dressing.ts`), colliders for Varro, Dace, the crate, the barrel and the whole pipe
  holder, and the keypad door waiting for the player (`VessekScene.ts`).
- Kethra: the root-tunnel arches lifted into the roof (`hush/chamber.ts`).
- The Wren: wall-fixture colliders up to the top of a jump (`ship/interior/collision.ts`), and the
  console's grime decals moved onto the desk (`console.ts`).
- `tools/collision-check.mjs` and `movement-check.mjs` reach Kethra again; `test-controls.mjs` has
  nine more checks. DECISIONS D-28, CHANGELOG_FOR_TEAM, EXPLAIN_TO_TEAM, README.

**What the AI found**
- Both of Vessek's drop vents trapped the player on the live build: walking out at crawl speed,
  they landed against the wall under the vent (or inside the grow table under Dace's) and no key
  moved them, measured with real key presses.
- Walking either root tunnel on the live build put the camera within 0.5 cm of the arches.
- The flow tests had never reached either problem: they teleport past the ducts' far ends.

**Mistakes the AI made and caught this session**
- Its first vent lip was a full body's radius deep; standing at its edge there was room to jump,
  and the jump put the head through the room's ceiling. The sweep caught it; the lip is now 2 cm
  short of a radius, so the wall above the vent always leaves no headroom there.
- Its first grow-table floors were a body's radius wider than the tables, which let a jump from the
  floor land on air at a table's corner. They now match the tables exactly.
- The sweep's first runs used the old crouched eye height and started players in crouch-only
  spots without the crouch a real player would be in, reporting overlaps that couldn't happen in
  play. Both were fixed before any result was used.

**What the team must be able to explain**
- Why nothing can trap the player now (moves out of a collider are always allowed, doors wait).
- Why the drop vents needed a lip (the fall began with half the body still over the wall below).
- Why the crouched view moved down (the eye was above the top of the crouched body).

---

## Session 2026-09-25 (Claude Code, model Claude Opus 5.5)

**Asked for by the team:** three briefs pasted in one message (the TSA submission brief, an
art-direction and game-feel brief, and a performance brief), with the instruction "make sure
this follows the story bible and doesn't look like AI slop and some one shot game and has good
graphics". Earlier the same day: finish the story bible, fix the game, redesign the map.

**What the AI generated or changed**
- **Level 3, Vessek Anchorage** (`src/planets/vessek/`): the hall, Harbormaster Varro and Dace,
  their dialogue (written from LORE.md's characters and voice guide), the rehearsal-pulse set
  piece, the breaker puzzle, the ledger reversal, the stat routes. It built the level the
  Session 0 docs recommended (D-4 option A) because the team said to keep going; **the team
  still has to approve it** (see below).
- **The ending** (`src/galaxy/EndingScene.ts`) and credits.
- **Characters**: the low-poly figure builder (`src/characters/Figure.ts`) that replaced the
  capsule Aiveth, and the humans of the Anchorage.
- **Kethra art**: the Wickmoth, the Cistern Heart, the lantern bloom, the shrine stele, and the
  palette tint on the kit foliage (`src/planets/kethra/grove.ts`).
- **UI and feel**: the style audit and style bible (`docs/STYLE_*.md`), the component stylesheet,
  pause menu, settings, the controls table, keyboard-only play, the scan-line transition, the
  sound family and generative music, coyote time and jump buffering.
- **Performance and resilience**: the point-light budget, the WebGL-unavailable screen,
  context-loss recovery, the throttled performance tool and browser matrix.
- **Documents** in `docs/`, most of them drafted by AI sub-agents working from this session.

**Decisions the AI made that the team should confirm or reverse**
- Built level 3 as Vessek Anchorage (D-4). The story, characters and puzzle follow LORE.md,
  which the AI also wrote from the team's premise.
- Chose a second typeface (Atkinson Hyperlegible) for body text.
- Set the browser tab title to "Kethra" to match the title screen (the name is still D-17).
- Kept only the 16 strongest of the Wren's 41 point lights, a measured ~2/255 change per pixel,
  for a boot about twice as fast.
- Made the arrow keys turn instead of strafe, for keyboard-only play.

**Mistakes the AI made and caught this session**
- It reverted one experiment with `git checkout` on a whole file and wiped an uncommitted
  improvement in the same file. It noticed from the diff, re-applied the change and committed
  more often after that.
- Its first pause menu opened on the same Esc press that closed a panel; the level-3 test caught
  it on the first run.
- Its level-up message told players to spend a skill point that the game had no way to spend
  (a gap from before this session); it added the spending before shipping the message.
- Its Anchorage window view took four passes because it adjusted by eye; the fix that worked
  came from reasoning about what the story says the ships look like.
- It could not make the WebKit test build draw the 3D view when sound is on (the same happens on
  the build from before this session). It stopped after several attempts and wrote it up as a
  check to do on a real Mac instead of claiming Safari works.

**What the team must be able to explain** (EXPLAIN_TO_TEAM.md and docs/INTERVIEW_PREP.md)
- How the breaker puzzle works and why its answer is to switch the harbormaster's lamps off.
- Why the Aiveth glow brighter as they trust you.
- Why the first load got faster (fewer lights in every shader) and how that was measured.

---

## Session 2026-09-24 (Claude Code, model Claude Opus 5.5)

**Asked for by the team:**
1. Find out why the game lagged in the browser.
2. Rework the intro.
3. A texture pass, a lore bible, and intro exposition.
4. Session 0 for the TSA competition.

**What the AI generated or changed**
- **Performance:** found and fixed the quality system mistaking loading pauses for a slow
  machine (it was dropping a fast PC to the lowest quality), and a shader-recompile freeze.
  Measured before and after.
- **Intro:** rewrote the opening cinematic (`src/galaxy/IntroScene.ts`): the white-sky event,
  the reboot choreography, four lines of exposition, and a GPU shader for the light wave.
  INTRO_DESIGN.md explains every choice.
- **Textures:** wrote a texture audit tool, set a texel-density standard, resized over-sized
  textures, and shared duplicate generated textures (−38% texture memory). TEXTURE_AUDIT.md.
- **Lore:** wrote LORE.md by expanding the team's existing story (logs, Kethra dialogue, planet
  names), and the new in-game lines in `src/content/strings.ts`.
- **Reliability:** fixed a boot crash when browser storage is blocked.
- **Session 0:** these docs, the smoke test, the tuning file, and a replacement favicon.

**Mistakes the AI made and caught (worth mentioning in the AI reflection)**
- Its first texture-resize tool shifted colours in game (a canvas colour-profile quirk, then
  transparent leaf edges turning black, then a colour map mistaken for a normal map because the
  tree is called "NormalTree"). Each was caught by before/after render comparison, not by
  eyeballing, and the tool now has a colour-drift check.
- It halved the Kethra ground texture to meet a number, and the render comparison showed the
  ground go soft. It reverted that one and wrote the standard to fit how the ground is seen.

**What the team decided (fill in)**
- [ ] Which DECISIONS.md proposals to approve: D-2 signature verb, D-4 third level (now built;
      approve or ask for changes), D-7 course plot, D-9 ground style, D-10 unused files, D-11
      lore contradictions, D-12 hosting, D-17 title.
- [ ] Whether the lore direction (the white sky is a Kindling recall signal; the Anchorage) is
      the story the team wants.

**What the team must be able to explain**
- Why the intro is 24 seconds (reading pace), and why loading now happens before it.
- What "texel density" means and why smaller textures made the game look *no worse*.
- How the game saves, and why it can't crash when saving is blocked.
- EXPLAIN_TO_TEAM.md has the judge questions and plain answers.

**Critical evaluation (draft for the reflection form)**
The AI was fastest where the answer could be measured: frame times, memory, pixel diffs. It
made its worst mistakes when it trusted its own assumptions over a measurement, and every one of
those was caught by a test it had been told to run. Taste decisions (the story direction, the
third level, the title) were left to the team.
