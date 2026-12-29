# Decisions

Every significant change is sorted into one bucket and recorded here with its reasoning.
- **KEEP:** leave it alone or polish lightly.
- **UPGRADE:** right idea, execution needs work; improve in place.
- **ADD:** missing and needed.
- **CUT/REPLACE:** needs the team's explicit approval before any action, except for
  hard-constraint violations, which are fixed immediately and reported.

**Status:** *Done*, *Proposed* (waiting on the team), *Approved*, or *Rejected*. Items marked
**Team decision** are taste calls. Each one lists options with a recommendation, and work
continues on everything that doesn't depend on the answer.

---

### D-1 · KEEP · The premise, world and characters — *Done*
The stranded survey ship, the Kindling, the Aiveth, Corvenna and Fen, the four worlds. This is
the team's work and the game's identity. LORE.md was written as an expansion of it: no name,
line or fact was changed. Three contradictions in existing text are listed in LORE.md's open
questions for the team to settle (D-11).

### D-2 · UPGRADE · A signature verb carried through levels 1–3 — *Proposed, team decision*
The game's recurring idea is already *reading light*: the scan, the course plot's Doppler speed,
the spectroscopy clue, the Cistern Heart's colours, the white sky. There is no single verb the
player carries between levels yet. **Option A (recommended): "tune".** The Wren's Deep Scanner
reads and emits light frequencies. Level 1 *introduces* it (calibrate the scan to find Kethra),
level 2 *develops* it (call the Heart's three colours in order), and level 3 *twists* it (at the
Anchorage, counter-tune a white sky so a ship doesn't lose power). Stats change what the scanner
can do (D-3). **Option B:** keep separate puzzle types per level, which is simpler but less
memorable to judges. A is recommended because it turns the theme into one verb a judge can name
after playing.

### D-3 · UPGRADE · Stats are how puzzles get solved, on every level — *Proposed*
The TSA challenge requires the RPG system to be *how* puzzles are solved. Kethra already does
this (persuasion, archaeology and insight gate dialogue; perception reveals a hint). The ship
does not, engineering is never checked, and traversal does nothing. Proposal: every level's
critical-path puzzle has at least two solutions, one of them stat-gated (for example,
engineering 2 re-routes power around a dead panel; traversal 2 reaches a vantage point that
reveals the answer). Every stat opens something by the end of level 3. This follows the pattern
the team already built on Kethra, extended rather than replaced.

### D-4 · ADD · A third level: Vessek Anchorage — *Built 2026-09-25 (option A), team to approve*
The rules require three levels, and judges play through level 3. **Option A (recommended):
Vessek Anchorage.** A ring of stranded ships; a social level where persuasion and insight shine,
Harbormaster Varro bargains for the Wren's core, and the set piece is a white sky hitting the
ring mid-level (lights die deck by deck; the player restores power in the right order). It
reuses the ship-interior kit the game already has, which makes it the cheapest level to build
well. **Option B:** Orrun's Reach (a desert with buried machines; a traversal level). It needs a
new outdoor kit and weather, so it's more expensive. Option A is recommended for cost and because
it delivers the story's mid-game reversal (LORE.md).

### D-5 · ADD · Title screen with a start gate, controls screen, credits — *Done 2026-09-25*
Required by the rules (a controls screen from the menu), by licensing (CC BY attribution for the
freighter model and the planet maps), and by browsers (audio can't play before the first
click or key). A title screen with *Continue / New Game / Controls / Credits / Settings*, in the
existing panel style.

### D-6 · ADD · Level select unlocked by progress — *Proposed (pause menu's "Restart this level" covers part of it)*
Judges reload. Saves already persist (localStorage, now safe when storage is blocked). A level
select on the title screen lets a judge jump back to any level they've reached.

### D-7 · CUT/REPLACE · The course plot's typed answers — *Proposed, needs team approval*
The course plot is good maths in the wrong shape: three typed answers on a keypad read as a quiz,
which the rules exclude from counting as educational value. **Proposal:** keep the same three
calculations, but make them actions on the nav chart. Drag the Wren's course to measure the
distance, set the cruise speed and watch the day counter, then pick the arrival window on the
chart grid. The chart shows the result instead of marking an answer right or wrong. Nothing is
deleted until the new version is playable end to end on a branch and the team has tried it.

### D-8 · UPGRADE · Repairs are "collect N of X" — *Proposed*
Ship repair is currently collect-the-resource, then press repair. The rules single out
"collect ten of X to open the door" with no twist. **Proposal:** each repair becomes a small
engineering puzzle (route power through a damaged bus without overloading it), with the resource
as the entry ticket and the engineering stat unlocking shortcuts (D-3).

### D-9 · UPGRADE · Kethra's ground texture is a style outlier — *Proposed, team decision*
The grove's ground and ruins use a photo-scanned rock material (Poly Haven `lichen_rock`) under
hand-painted stylized plants. **Option A (recommended):** replace it with a stylized ground
painted to match the Quaternius plants, originals archived. **Option B:** keep the photo scan
and push the plants toward it. A is recommended: the plants are 90% of what's on screen.

### D-10 · CUT · Unused files in the build — *Proposed, needs team approval*
`public/models/quaternius-nature/glTF/*.png` (20 files, 38 MB) are copies of textures the loader
never requests, and `public/textures/ship_*` plus `bark_willow` (32 MB) are loaded by nothing.
Together that is ~70 MB of a 108 MB build. They are third-party kit files, not student-made, and
would be archived rather than deleted.

*Corrected 2026-10-13:* two of those have since come into use and must stay. `ship_wall` is the
Anchorage's walls and `bark_willow` the roots in the Heart's chamber. What is still loaded by
nothing: `ship_floor`, `ship_console` and `ship_trim` (19.7 MB) and the 20 kit PNGs (37.1 MB), of a
build that is now 98 MB (docs/ASSETS.md).

### D-11 · Team decision · Lore contradictions
Listed in LORE.md, "Conflicts in existing text". The main one: are there crew asleep aboard the
Wren (the chosen reading, which keeps "the only one aboard awake" and the log's "we") or is the
player alone? Recommendation: keep the sleepers. They give the ending a payoff.

### D-12 · Hard constraint · Names in the submission — *Partly done*
*Fixed today:* a machine user path in `tools/interior-round.workflow.mjs`. *Open, team action:*
the repository is under a personal GitHub account, and commit history carries the author name.
Recommendation: deploy through Render or Cloudflare under a project name with the team number,
and ask the advisor whether the repo itself will be shared (if so, a fresh repository without
history is the clean fix; rewriting history is destructive and needs the team's approval).

### D-13 · Hard constraint · Blocked browser storage crashed the game at boot — *Done*
Reading `localStorage` throws where a browser blocks storage. `SaveSystem.hasSave()` and the
settings panel did that unguarded at boot, leaving a black screen. Guarded; the game now plays
without saving there. Covered by `npm run smoke`.

### D-14 · UPGRADE · Texture pass, intro exposition, lore bible — *Done*
See TEXTURE_AUDIT.md, INTRO_DESIGN.md and LORE.md. Texture memory is down 38%, the intro
shows the disaster and ends on the goal, and lore now appears in five in-game places.

### D-15 · ADD · Scaffolding — *Done*
Smoke test (`npm run smoke`), string table (`src/content/strings.ts`), tuning file
(`src/content/tuning.ts`), and the docs in this folder. Build and deploy were already scripted
(`npm run build`, `render.yaml`); DEPLOY.md adds the checklist.

### D-16 · Hard constraint (originality) · Template favicon — *Done*
`public/favicon.svg` was the Vite starter template's logo, not the team's art. Replaced with an
original mark in the game's palette: an amber ring with a beacon dot. Easy to redraw; it's the
team's to change.

### D-17 · Team decision · The game's title
The browser tab still reads "tsaproject", the npm package name, and the repository is
"kethra-adventure". Judges see the tab title first. The team should pick a title; the options
depend on how the team pitches the game. The obvious candidates come from the canon: something
around the white sky, the Wren, or "Cold Start".

### D-18 · UPGRADE · Navigation map redesign, and travel restored — *Done 2026-09-25*
Clicking a planet stopped starting the trip on Aug 22 (commit 8c0f886) and nothing replaced it, so
Kethra was unreachable in normal play. The redesigned map puts travel on a Set Course button in a
dossier panel, draws Kethra's terraces to scale, and adds a survey checklist. It follows
ART_BIBLE.md, so it's an upgrade in place, not a new style.

### D-19 · ADD · The scanner repair resolves the next world — *Done, reversible*
Repairing the Deep Scanner after Kethra resolves the ring of ships at Vessek on the chart (no
landing charts yet), so level 2 no longer ends in a dead end. It anticipates D-4's recommended
third level; if the team picks Orrun instead, it's one planet id in GameFlow and one string.

### D-20 · UPGRADE · Art direction written down and applied to every screen — *Done 2026-09-25*
docs/STYLE_AUDIT.md lists what read as unfinished; docs/STYLE_BIBLE.md is the contract that
fixed it: one visual idea ("every living thing announces itself with its own light"), seven named
colours with one job each, a second typeface (Atkinson Hyperlegible) for reading, sentence case,
one component set, the scan-line transition. It extends ART_BIBLE.md rather than replacing it.

### D-21 · UPGRADE · Designed characters and set pieces replace primitive stand-ins — *Done, reversible*
The Aiveth were capsules and the Cistern Heart was an octahedron: the worst thing on screen
(STYLE_AUDIT.md). Now low-poly figures built in code (`src/characters/Figure.ts`) whose glow shows
mood, a stained-glass Wickmoth, the Heart as a Kindling machine, and Kethra's foliage tinted into
the art bible's palette. The team's models and layout are unchanged.

### D-22 · UPGRADE · Point-light budget for a faster first load — *Done, reversible (one constant)*
The Wren's 41 point lights were compiled into every shader. Keeping the 16 strongest cut a
fresh-browser boot roughly in half with the room within ~2/255 per pixel of before (docs/PERF_LOG.md).
`POINT_LIGHT_BUDGET` in `src/ship/ShipInteriorScene.ts` restores all of them if the team prefers.

### D-23 · ADD · Pause menu, fuller settings, keyboard-only play — *Done*
Esc pauses (resume, settings, controls, restart level, quit). Settings add master/music/effects
volume, reduced motion, text size and mouse sensitivity. The arrow keys now turn (A/D still step
sideways) so the whole game plays without a mouse; every key comes from `src/content/controls.ts`.

### D-24 · ADD · The ending of part one — *Done, wording is the team's*
Repairing comms with the Anchorage's alloy offers the transmission of the ledger; the ending shows
the Wren's light leaving for home, names Isilthe as next, and rolls credits (team ID and every
licensed asset only).

### D-25 · ADD · Sourced models and textures for Kethra, rebuilt to its style — *Built 2026-10-12, team to approve*
The team supplied a list of assets for Kethra: two Poly Haven trees and two ground textures (CC0),
and three Sketchfab models, a ruined column, a crystal cluster and a moth (CC BY 4.0). All are in,
none as downloaded (public/models/CREDITS.md, "kethra/"):
- **Colonnade.** The column scan became a 2,200-triangle flat-shaded piece in the chamber's cut-stone
  colour, eight of them standing in the pool to frame the gate. They are out of reach on purpose:
  inside the Heart's chamber anything that looks like cover has to be a sight block (hush/sim.ts).
- **Resonant crystal** grows in the Cistern Heart's basin, tight to the plinth and no taller than
  it, dark until the wake. The Heart and the Wickmoth themselves are unchanged (D-21).
- **Moths.** Four small moths rest by the glyph lights. They are set dressing with no name or text;
  LORE.md still has one Wickmoth. This is the piece to cut first if it reads as clutter.
- **Trees.** One jacaranda on an islet east of the plaza and eight understory trees in the open water.
  The kit's trees, including the named ones, are all still in place (DESIGN_NOTES.md).
- **Ground.** Loam banks under the belt trees and moss on the terraces, both tinted by brightness.
  This does not settle D-9: the terraces still wear the photo-scanned lichen rock.
- **Water and mist** are written for this scene (src/planets/kethra/water.ts, dressing.ts).

*Settled 2026-10-13 (D-30):* the three CC BY models are out of the build and the colonnade, the
moths and the crystal are built in code. Point (1) below is closed; point (2) is not.

**Two things for the team to decide.** (1) docs/BRIEF.md says third-party assets are CC0 only. The
three Sketchfab models are CC BY 4.0, handled the way the planet maps already are: a row in
docs/ASSET_LICENSE_LOG.md and a line in the end credits (`credits.models`). If the team wants to
hold to CC0 only, remove `column.glb`, `crystal.glb` and `moth.glb` and their callers in
`dressing.ts`. (2) Kethra was already over its Low-tier budget and this adds to it; the numbers are
in docs/PROGRESS.md.

### D-26 · ADD · The survey: things to find on every level — *Built 2026-10-13, team to approve the canon*
Every level now has optional finds, counted as that level's **survey** (the word the surface chart
already used). They are data in `src/content/discoveries.ts`: 4 aboard the Wren, 8 on Kethra, 6 at
the Anchorage. Ten are new; the other eight are finds the levels already had (Kethra's inscriptions,
shrine, valve and last carving; the Anchorage's ring plate, bent grate and Dace's question), which
now count toward the same total.

**Why these rewards.** Before this, nothing in the game raised perception, and persuasion rose only
at the very end, so the Warden's trust (persuasion 2), Varro's message deal (persuasion 3) and the
perception routes through MG2, MG3 and the ring bus could only be reached by spending the one or two
skill points a run earns. The new finds pay the stats the next gates check: the Wren's pay
perception, persuasion and insight before Kethra; Kethra's pay persuasion and perception before the
Anchorage. Looking around is how a route opens.

**What is new, level by level.**
- **The Wren** (offered once the course is plotted): Carrow's note at the workbench, which sends you
  to a key under the sub-deck hatch and so into her locker; Mbeki's unsent letter in the suit
  lockers; the dead COMMS relay, readable at engineering 2. The locker holds a spare log buffer that
  restores the corrupted day-22 travel log, which the journal had always promised and never done.
- **Kethra:** stepping stones from the east terrace's north edge out to the landmark tree, and
  Oshel's grove under it (the lantern there is dark until the Heart wakes, and the text changes with
  it); the Wickmoth's perch on the far arch, readable only once it has settled on the Heart.
- **The Anchorage:** the scope at the hall's east port; Dace's chalk sky, on the wall of her duct and
  so behind the fan circuit; the seed book behind the tanker's last grow table.

**Canon this adds, for the team to approve (LORE.md is yours, D-1).** Each is written from a line
already in LORE.md and changes nothing that exists:
- Carrow kept a spare log buffer and a key ARK told her not to keep; the COMMS relay was a known
  fault ARK would not pay to fix. (LORE: she "left notes taped inside panels".)
- Mbeki wrote, and never sent, an objection to the contract. (LORE: "the one who argued against
  taking the contract".)
- The restored day-22 log fills its three gaps with "a tone on long-range scan", "on a fixed cycle"
  and "ORION to take apart". (LORE: the rehearsal is "a hum on long-range scanners".) The final
  log, with its "we were never supposed to—", is left corrupted: that reading is still yours.
- Oshel's grove is the islet under the old tree. Oshel is still never seen.
- The Aiveth's marks on the far arch stop short of the moth's perch. This says only what LORE
  already says, that the Wickmoth predates the Aiveth; open question 5 stays open.
- The Anchorage has a scope (the ledger's "Scope:" entries), and from it Kethra is now the brightest
  thing in the sky. Dace draws other stars from stories. The hydroponics crop came from the ships'
  galley stores; the Six Sisters "brought the songs".

**Also fixed here, because the finds depend on them.** Reading an inscription, the shrine or the last
carving on Kethra now shows its text on screen. Before, each showed a one-line toast and filed the
text in a journal that only opens aboard the Wren, so the Rite's order could not be read where it is
needed.

**To undo:** delete the entries in `src/content/discoveries.ts` and their placements
(`src/ship/interior/finds.ts`, `KethraScene.buildFinds`, `VessekScene.buildFinds`); the stepping
stones are `STEPPING_STONES` in `src/planets/kethra/dressing.ts`.

### D-27 · ADD · The ending's summary, and a chapter select — *Built 2026-10-13; closes D-6*
The two pieces of docs/DESIGN.md §6 that were still missing from the ending.
- **Summary.** Before the credits: days in flight, survey finds and level as three figures that count
  up; the six skills; the survey world by world; and the choices the save recorded (the deal with
  Varro, whether the Wickmoth ever caught your light, what was recovered).
- **Chapters**, on the title and at the end of the credits. Each of the three levels can be started
  directly. A chapter starts from your own save as it stood when you arrived there, if you have
  been; otherwise from a stand-in with the flags and stats a first playthrough has by then
  (`src/core/chapters.ts`). **Starting a chapter replaces the saved journey**, and with a journey
  saved the first press only arms the row.

**One thing to decide.** Chapters are open from the first launch, so that a judge can go straight to
level 3 without playing levels 1 and 2. If the team would rather a chapter unlock only once reached,
filter `CHAPTERS` in `ChapterSelect.open()` by `Chapters.hasOwn`.

**Not built:** the live 3D title with a match cut into the intro (DESIGN §1). The title is still the
DOM screen. It changes the boot path, the game's least-tested and most timing-sensitive code, and
wants a cold-cache check on real hardware; it is the first item in docs/REPORT.md's next steps.

### D-28 · FIX · The cruise's sun laps the hull at most six times — *Done 2026-10-13, reversible (one constant)*
Found auditing the previous pass. In transit the sun circles the hull once per day of the trip. The
trip to the Anchorage used to borrow Kethra's six days; flying it at the chart's eleven (the fix in
d5bffe9) put eleven laps into the same ten seconds, so the hull went from lit to dark and back about
once a second. The laps are now capped at six, the count the sequence was tuned and looked at with
(`SUN_LAPS_MAX`, src/galaxy/CruiseScene.ts). The day counter and ORION's line still say eleven.
- **What this gives up:** on a trip longer than six days the sun no longer turns exactly once a day.
  The counter is what tells the player the days; the sun is the mood.
- **Kethra's trip is unchanged** (six days, six laps).
- **To undo:** raise `SUN_LAPS_MAX`, or lengthen the transit beat for long trips instead.

### D-29 · Team decision · Four answers the release brief left blank — *Defaults taken 2026-10-13, each reversible*
The brief for the release pass asked the owner four questions and arrived with all four unanswered.
It also said not to stop and ask. Each took the choice that is easiest to undo, and the one the brief
itself recommended where it recommended one.
- **Team number: left as the placeholder.** The credits still read "team #____"
  (`credits.original` in `src/content/strings.ts`), and so does the first line of README.md. A made-up
  number would be worse than a blank one.
- **Chapters: open, behind a flag.** Every chapter can be started from the first launch, so a judge
  can go straight to level 3. `CHAPTERS_OPEN` in `src/core/chapters.ts` is the switch: set it to
  `false` and a chapter is offered only once the player has arrived there, in the list and by its
  `?chapter=` address alike; the Wren always is. `tools/test-ending.mjs` checks both settings of the
  rule. This is the choice D-27 left open.
- **The survey's story text (D-26): not yet approved, kept.** It stays in the game, and every new
  line is set beside its source in docs/CANON_REVIEW.md for the team to mark keep, change or cut.
  That file opens with four places where the text goes past LORE.md.
- **Deadline: none assumed.** The work ran in the brief's order and stopped where docs/REPORT_2.md
  says it stopped.

**One more, not in the brief's list.** A second brief asked for this branch to be pushed and a pull
request opened, with its own questions also blank. Nothing was pushed. Publishing cannot be taken
back, and it was not asked for in the owner's own words.

### D-30 · REPLACE · Kethra's column, moths and crystal are built in code — *Done 2026-10-13; settles D-25 (1)*
docs/BRIEF.md says third-party assets are CC0 only, and D-25 left three CC BY 4.0 models in the
build for the team to rule on. The release brief ruled: replace them. A licence the project's own
rule forbids is a hard constraint, so this was done without waiting (see the buckets at the top).
- **What changed.** `column.glb`, `moth.glb` and `crystal.glb` are deleted. `columnGeometry`,
  `mothGeometry` and `crystalGeometry` in `src/planets/kethra/dressing.ts` build the same three
  things: a fluted column with a square plinth, a moulded base and a top broken on a slant; a moth
  at rest with its wings open; a cluster of seven six-sided shards. Each keeps the size and
  placement its model had, so nothing in the level moved. Their credit line is gone from the ending.
- **What it gives up.** The column was a scan of a real ruin and carried a real ruin's wear. The
  code-built one is plainer: a shaft worn a little out of true, one slanted break, and moss and
  mottling painted into its vertices. The crystal lost its painted edge highlights; its facets are
  shaded in the geometry instead, and its shards are thinner. The moth's wings are a simpler shape
  with a band and a spotted margin. Before and after are in docs/screenshots/release/ (`p1-*`).
  The first version of each was weaker than this and was redone after being looked at beside the
  model it replaced (docs/REPORT_2.md, Phase 1).
- **What stays, on purpose.** The planet maps (CC BY 4.0) and the two fonts (SIL OFL 1.1) are the
  exceptions docs/DESIGN.md §10.3 approved on 2026-09-27. The release brief's "no non-CC0 asset
  remains" would remove them too; the project's rule wins where the two disagree, so they are kept
  and listed in docs/ASSETS.md as approved exceptions for the team to confirm.
- **Found by the same audit.**
  - The built game no longer carried three.js's licence notice, which its MIT licence asks to
    travel with copies. The text now ships as `public/licenses/three.js-LICENSE.txt`.
  - `reference/bar.png` and its ten crops are a commercial game's promotional image. It is not in
    the build and nothing was copied from it, but the repository is public and the project has no
    licence for it. **Left in place for the team to remove** (docs/ASSETS.md says why).
  - Two rows of the licence log called textures unused that two levels load (corrected under D-10).
- **To undo:** `git revert` this commit restores the three files, their loader and their credit.

### D-31 · UPGRADE · Draw calls: three levels brought inside budget, the Wren not — *Built 2026-10-13 on the branch `overhaul-phase2-unverified`; not yet on `overhaul`*
Four views were over docs/DESIGN.md §7's draw-call budgets on both presets: the Wren, Kethra, the
Heart's chamber and the Anchorage. Three are now inside. The Wren is closer and still over.

| View | Low: before → after (budget) | High: before → after (budget) |
|---|---|---|
| Kethra | 231 → **122** (160) | 471 → **253** (450) |
| The Heart's chamber | 141 → **91** (120) | 301 → **202** (300) |
| The Anchorage | 221 → **176** (180) | 450 → **360** (400) |
| The Wren | 271 → 246 (**150**) | 550 → 500 (**350**) |

- **What was done.** Nothing was removed and nothing looks different: the before and after
  screenshots match to within the things that move. Kethra's plants and rocks were an instanced mesh
  per species and are now a mesh per material (`mergeKit`); its terraces and ramps are one mesh per
  stone colour. Figures, fans, the valve, the carving and the pillars are a mesh per material in
  each part that moves as a unit (`mergeRigid`). The shared batcher now lets surfaces share a
  material when they differ only in how one image tiles (`shareTiledTextures`).
- **What it cost.** Kethra holds 22.7 MB of vertex data where it held 11.9: every tree now owns a
  copy of its vertices. Nothing else grew.
- **What it bought, measured.** Kethra on Low at 6× CPU, three runs of each build in turn: the
  median frame went from 29–31 ms to 20–22 ms. The Anchorage: about 2 ms better. The Wren: no
  difference that survives the noise.
- **Why the Wren is still over.** Its 241 scene draws on Low are: 69 surfaces that each carry their
  own tiling colour, normal and roughness maps (63 of them painted on canvases at start-up); 50
  small painted decals, glows and labels, 35 of them transparent; 66 untextured parts, 26 of which
  glow and are dimmed one by one by the power stages; 29 atlas pages; 17 instanced props; ten
  others. The first three kinds cannot share a material by the means used here. Getting to 150 needs
  either texture arrays for the painted surfaces (a custom shader on every surface of the game's
  best-looking room) or fewer distinct painted surfaces (an art decision). Both are larger than a
  release pass should take on blind.
- **One cheaper thing for High only, not done.** On High every mesh is drawn a second time for the
  ambient-occlusion pass (240 of the Wren's 500). Drawing one merged stand-in in that pass instead
  would bring the Wren's High count near 300. It does nothing for Low, which is the tier that matters
  on a school laptop.
- **Where the code is.** On the local branch `overhaul-phase2-unverified`, one commit ahead of
  `overhaul`. Its journey run was cut off at 9 of 16 (all passing) when the machine ran out of
  memory, and a commit goes on `overhaul` only once it has passed all 16. docs/REPORT_2.md has the
  three commands that finish the job.
- **What follows from that.** The release brief's phases are strictly ordered and Phase 2's exit
  is "every scene within its budget". It is not met, so Phases 3 and 4 (WebKit, the throttled
  playthrough, the screenshot matrix, the live title) were **not started**. docs/REPORT_2.md says
  exactly where the work stopped and what the team can choose next.
- **The frame target is a separate matter and is not met either.** DESIGN §7 asks for p95 ≤ 33 ms on
  Low at 6× CPU. Measured after this work: Kethra 37–39 ms, the Anchorage 34–42 ms, the Wren 50–71 ms.
- **To undo:** each of the three techniques is one function and one call site.

### D-32 · Team decision · The remote branch has fifteen commits this one lacks — *Found 2026-10-13; nothing merged, nothing pushed*
Found at the very end of the release pass, by the first check of the push brief (a fetch). On the
remote, `overhaul` and `master` both stand at `30fbd3c`: fifteen commits by a second author, dated
2026-09-27 to 09-30, that this branch has never had. This branch has commits the remote has never
had. The two part at `ca4e4b2` (2026-09-29).
- **What the remote's commits hold**, by their own summary (docs/PERF_CHANGELOG_FOR_TEAM.md on that
  branch): performance work measured on a laptop with Intel UHD graphics. Fewer lights in the Wren
  and the Anchorage, the Wren's instanced pieces merged, textures freed between scenes, each level
  prepared during its cruise, a retry for dropped downloads, recovery from a graphics reset, and a
  hands-on MG1. One commit message reports the Wren at a steady 30 fps on that laptop where it had
  been 16 to 20.
- **What that means for this pass.** Every figure in docs/REPORT_2.md was measured on a build
  without that work. Things the pass lists as open may be closed there: the arrival stall on Kethra
  (issue 22), and "no real weak machine was measured". The Wren's draw calls, where this pass
  stopped (D-31), are something the remote also worked on, by a different route.
- **What that means for a push.** This branch cannot be pushed as it stands. Git would refuse it,
  because it is fifteen commits behind; forcing it would delete the other author's work, which the
  push brief forbids and nobody asked for.
- **A merge conflicts in fourteen files:** DECISIONS.md, docs/PROGRESS.md, src/boot.ts,
  src/core/Engine.ts, src/core/GameFlow.ts, src/core/InputManager.ts, src/galaxy/IntroScene.ts,
  src/planets/kethra/KethraScene.ts, src/planets/kethra/kit.ts, src/planets/vessek/VessekScene.ts,
  src/player/PlayerController.ts, src/ship/ShipInteriorScene.ts, src/ship/interior/kit.ts,
  tools/test-mg3-flow.mjs. Both sides also use the decision number D-25 for different decisions.
- **Recommended.** Merge `origin/overhaul` into this branch on this machine, resolve the fourteen
  by hand with both authors' intent in view, renumber the decisions that collide, run every suite,
  measure every scene again, and only then push. The remote's MG1 differs from the one this
  branch's tests play, so expect test work too. That is a day of careful work on someone else's
  code and a choice between ways of doing it, so it was not started without the team's word.
- **Not done, on purpose:** no merge, no rebase, no push, no force.

### D-33 · UPGRADE · Performance pass measured on a real Intel UHD laptop — *Done 2026-09-27, reversible*
*Numbered D-25 where it was written, on the remote branch: the commits, docs/PERF_REPORT.md and
docs/PERF_CHANGELOG_FOR_TEAM.md call it that. This branch had already used D-25 for the Kethra
dressing, so it took the next free number when the two were merged (2026-10-14).*
Measured on an i5-1035G1 laptop with Intel UHD graphics, the class of machine the game has to run
on (docs/PERF_REPORT.md, "2026-09-27"). Most changes leave the picture identical (image diff at the
noise floor); two change it slightly and are the team's to reverse:
- **Balanced uses FXAA instead of 4x MSAA.** Multisampling was 36% of a Balanced frame on this GPU.
  Edges and the smallest screen text are a touch softer (mean 1.6/255 per pixel). Quality keeps MSAA.
  Revert: `Engine.samplesFor` and the `fxaaPass` line in `PostProcessing.setQuality`.
- **Kethra paints its shadow map once** (as Vessek and the Wren already did). The two Aiveth's
  shadows no longer follow their breathing and head turns, which the map could barely resolve.
  Revert: remove `staticShadows` from `KethraScene`.
Automatic behaviour that changed, all under Settings → Quality → Auto only: Intel UHD/HD and ARM
Chromebook graphics start on Performance; the start-up benchmark re-measures after stepping down and
can lower the render resolution before the first frame; and on Performance a scene that averages
under ~45 fps is held at a steady 30 fps (judged per scene). Choosing a tier by hand turns all of it
off, as before.

### D-34 · Team decision · A failed trip ends back aboard the Wren — *Chosen by the team 2026-10-14; validated on integration/A-validation*
When the remote's fifteen commits were merged (D-32), the two sides had tested opposite behaviour for
one failure: a level file that never loads after the departure. The remote ended the trip on the
"Something didn't load" screen with a reload; this branch (BUG-008) put the player back aboard. The
team chose **back aboard**: a fresh Wren, the player in control, "Navigation data unavailable. Check
your connection and try again.", and the trip can be flown again once the file loads.
- **What changed to hold to it.**
  - `GameFlow.cruiseTo` catches a failed trip, frees the trip's scenes that never reached the screen
    (the remote's design reloaded, so it never needed to), and puts the player back aboard.
  - A **chapter start** whose level fails while it builds now stays on the failure screen with
    nothing started behind it. Before, the Wren booted underneath and covered it. A chapter whose
    level *code* fails to download still lands aboard the Wren with the chapter's progress, as
    before. (`go()` records whether a failure was handled; only a handled one falls back.)
- **Tests.** Check 4 of the remote's `tools/test-load-failure.mjs` expected the failure screen. It
  now expects the recovery above and a successful retry. `stress_tests/s09-failures.mjs` (BUG-008) is
  kept as the regression test for the same thing. `tools/test-ending.mjs` gains the chapter case;
  with the old fallback it fails, as it should.
- **To reverse:** candidate `candidate/merge-B-failure-screen` holds the other choice.

### D-35 · FIX · Jumping works again — *Found and fixed 2026-10-14*
Found validating the merge, when the stepping-stone test passed on one build and failed on another.
A frame-by-frame trace showed that **every jump was cancelled on its first airborne frame**. The
floor snap that walks the player up and down steps also caught a player who was rising, if the floor
was within 1.45 m: at 60 fps a jump's first frame is 0.1 m up, so the player was put straight back
down. Measured on this branch, the merged branch and the remote alike: 0.095 m, held or tapped. It
only worked below about 22 fps, which is likely why nobody noticed. The code is the same as the first
commit's (2026-08-22).
- **The fix:** the snap only applies while not rising (`PlayerController.update`). A standing jump
  now peaks at 0.95 m on Kethra and 0.90 m aboard the Wren, against the 1 m every layout was designed
  for (tuning.ts, "a jump apex of ... 1 m").
- **What it changes for a player:** Space jumps. The stepping stones are crossed by jumping, as
  designed, instead of by sliding down their flared sides, which is what had made that test pass.
- **Not checked by a person yet:** places a working jump now reaches that it didn't before (the top
  of furniture, a shortcut). The layout tests assume the 1 m jump and pass. Both collision checks
  pass with the same counts as before (the Wren 1,757 of 1,757 cells, Kethra 11 targets), but they
  model walking, not jumping, so they do not look for what a jump newly reaches.
- **The remote fixed the same bug independently** (D-36, 2026-10-04), by skipping the floor snap for
  the whole of a jump (`!this.jumping`). That guard makes this fix's condition redundant, so the
  2026-10-24 merge kept the remote's code and comment alone; the behaviour is the same.

### D-36 · UPGRADE · The arrow keys look, W/A/S/D move, and Space jumps — *Done 2026-10-04*
*Numbered D-26 where it was written, on the remote branch (its commits and team changelog call it that). This branch already used D-26, so it took the next free number when the two were merged (2026-10-24).*
Asked for by the team. The mouse looks; the arrow keys are its keyboard stand-in (← → turn, ↑ ↓
look up and down) and no longer move the player, so ↑ and ↓ stop duplicating W and S. A and D
already stepped sideways. Space never left the ground: the floor snap that keeps the player on
stairs caught a jump on its second frame and set it back down, so the jump was one 10 cm frame. A
jump now rises the 1 m the tuning file always assumed and lands with the existing dip and thud.
Overhead colliders (Vessek's ducts, Kethra's root tunnels) stop the head, and anything that blocks
walking still blocks mid-jump, so a jump can't carry the player over a waist-high object and set
them down inside it. Floors up to 1.45 m above the take-off become reachable by jumping, which
nothing on the critical path depends on. Covered by `tools/test-controls.mjs`.

### D-37 · UPGRADE · A cinematic title screen with a live 3D backdrop — *Done 2026-10-16, reversible*
*Numbered D-27 where it was written, on the remote branch (its commits and team changelog call it that). This branch already used D-27, so it took the next free number when the two were merged (2026-10-24).*
The title is now a heavy capital ship over Kethra's day side at sunrise, rendered live
behind the menu, with a new wordmark and glowing hexagonal buttons; the menu is up at once and the
backdrop arrives complete, in one dissolve (src/galaxy/title/TITLE_DESIGN.md). Choices the team can
reverse:
- **The title has its own palette.** Deep-space blues with cyan marking what can be picked, instead
  of the game's amber and sea-green; Controls and Settings take it while the title is up. Revert: the
  token block at the top of the Title screen section of `src/style.css` and the
  `body.title-open .panel-overlay` rule.
- **Continue is shown disabled, with the reason, when there is no usable save** (it used to be
  hidden), so the menu always has the same four rows. Revert: skip the `add('title.continue', …)`
  call in `TitleScreen.show` when `opts.hasSave` is false.
- **A ship, the tagline and corner labels, after a new reference** (2026-10-16, second pass, at the
  user's request; an earlier pass that day had taken all three out). The ship is a new model built
  for the title to match the reference (`titleShip.ts`), not the Wren hull the intro flies, so the
  two ships differ. *(2026-12-24: they no longer do. The title's ship is the Wren wherever it is seen
  from outside, D-57.)* Rebuilt 2026-10-19 after the team's reference images: heavier, dark gunmetal
  with cyan light, a door and small boosters at the stern.
  The kicker reads "A deep-space survey" and the tagline "Your ship went dark past
  the edge of the charts. Wake it up." (`title.kicker`, `title.tagline`). The corner labels are
  decoration in the game's own terms ("Beyond the Kessic Drift / Uncharted system" where the
  reference had a made-up station and sector; `title.hud*`). Revert: drop `buildTitleShip` from
  `TitleScene.init`; empty `.ts-tagline`; remove the `.ts-hud` block from `TitleScreen.show`.
- **The world keeps its own time.** Nothing in the backdrop follows the pointer or the menu (the
  camera used to lean toward the pointer and the sunrise to swell on each selection), nothing on the
  menu loops, and there is no staged opening: the menu fades in as one piece and the backdrop arrives
  whole. Reduced motion holds the camera still and stops the meteors.
The backdrop can be switched off entirely by not calling `TitleScreen.startBackdrop` in `boot.ts`:
the menu then runs over its CSS starfield, as it does on any machine where the 3D fails to build.

### D-38 · UPGRADE · Nothing to walk through, nowhere to get stuck — *Done 2026-10-04*
*Numbered D-28 where it was written, on the remote branch (its commits and team changelog call it that). This branch already used D-28, so it took the next free number when the two were merged (2026-10-24).*
`tools/wall-sweep.mjs` drives the real player into every wall it can reach in the Wren, on Kethra
and on Vessek (walking, sprinting and jumping, at 60 fps and at the engine's 10 fps floor) and
checks the body and the camera against every visible triangle. What it found, now fixed:
- **Vessek's drop vents trapped the player** (live build). Crawling out of either one left them
  wedged against the wall under the vent, or inside the grow table under Dace's vent, and no key
  moved them; the tanker is reached that way during the crisis. Each drop vent has an unseen lip,
  so the fall starts clear of the wall, and the grow tables' tops are floors to land on.
- **Nothing can hold the player inside a collider any more.** Whatever leaves them overlapping one
  (a door, a fall), a move that takes them out of it is always allowed. The junction's keypad door
  also waits while someone stands in it instead of shutting on them.
- **The camera went through the root-tunnel arches** in the Heart's chamber: they hung at head
  height, and walking a tunnel passed through each one. They're lifted into the roof and show as
  braces where they meet the walls; the tunnels' size and the Wickmoth's sight lines are unchanged.
- **The Wren's wall fixtures above 2.1 m had no collision**, which a jump reached; colliders now
  cover everything up to the top of a jump.
- **Crouched, the eye sat above the top of the body**, so a crouched jump under a duct roof put
  the camera in the roof. The crouched view is 10 cm lower (1.0 m, still above the stealth mounds'
  0.82 m), and there's no jumping where there's no room to stand.
- **Vessek pieces with no collision:** Varro and Dace, the crate and barrel by the desk, the
  4 m pipe holder (only its middle 0.8 m was solid), the school stools and the junction's reset
  panel.
- **Two grime decals on the Wren's console** still sat where the old, smaller room had its desk,
  and hung in the air 1.2 m in front of it.
Covered by `tools/test-controls.mjs` (22 checks) and the sweep.

### D-39 · UPGRADE · The whole-game art pass: the weakest scenes first — *Done 2026-10-24, reversible*
A capture of the whole journey on the real GPU (`tools/capture-journey.mjs`, 62 shots) was ranked by
visual quality and the weakest brought up, one at a time, each looked at before and after:
- **The title was black on High** (a P1 found by the capture, not by any test): the ship's plumes and
  the shooting stars wrote NaN pixels under 4x MSAA and the bloom spread them (69463fc).
  `tools/nan-scan.mjs` now checks every scene.
- **MG2's canopy** (b7547d3): broad faceted leaves instead of soft blobs, Kethra's cold moon above,
  bark on the boughs, amber running lights on the skiff. Gameplay unchanged. Revert: the commit.
- **The cruise into Kethra** (5fefe8a): the title's planet (`heroPlanet`) replaces the cruise's
  Kethra, lit from the side for a crescent and terminator; the living lights below read; the arrival
  title is the design's 88 px, low in the frame, in each world's light. **A team call:** the title and
  the cruise now show the same Kethra; reverting to the old cruise planet is the commit's
  `CruiseScene.ts` hunk.
- **First light** (2fb3c42): the view leans over the throttle; its rim is a ring round the grip.
- **The Hush lantern** (a976a27): matcap brass instead of flat colour.
- **Back aboard after MG1** (cad35c0): the Wren builds under the win; no loading screen.
- **Not changed, on purpose:** the return trip from a planet still shows the loading screen. Building
  the Wren while the planet is resident would hold both levels' textures for several seconds, which
  the 8 GB school laptop is the wrong machine to risk. MG1's charter is left as the team redesigned
  it (DESIGN §4, 2026-09-28 and 29): height is deliberately never the player's problem, so it does not
  pass the brief's "could this be 2D?" test; the original 3D concept (1A) is the way back if the team
  wants it.

### D-40 · UPGRADE · The Wren inside both draw-call budgets — *Done 2026-10-25, reversible*
The opening level drew 246 calls on Low against DESIGN §7's 150 and 500 on High against 350 (D-31
left it there; a halved measurement on 2026-10-24 made Low look inside, corrected in 7ded32c). Now 138
and 334 (134bbd8). Nothing was removed; four changes to how the room's static geometry batches:
- **On Low, shadow flags don't split batches.** Low draws no shadows, so a mesh's cast and receive
  flags change nothing there; 26 draws were one material split by them. A batch casts and receives if
  any part did, which is what a player who switches to High mid-visit sees (until the next visit
  rebuilds the room).
- **Surfaces fold into vertex attributes** (`mergeSurfaces`): opaque lit materials that differ only in
  colour, roughness, metalness and glow share one material, with each part's values in the vertices
  and a small shader patch reading them. Glows are grouped by the power role that dims them, so the
  emergency and navigation stages look as before (checked: 0.02% of pixels differ by more than 8/255).
- **The atlas packs across tints**: canvases that differ in tint, opacity or roughness share a page,
  each keeping its own values for the passes above to fold.
- **envMapIntensity is ignored where three.js ignores it** (a material with no env map of its own
  draws with the scene's environment intensity).
- **What it cost:** 10 more shader programs (82; a longer compile on a cold cache, issue 22), 5 MB
  more vertex data, and merged batches cull as one (149.5k triangles at the spawn view against 150k;
  other views 141k). On the big screens, two transparent layers now blend in another order: a faint
  brightening under the bezel glint, visible only side by side. Every other view matches the old
  build within its own run-to-run noise.
- **What it bought:** Low at 6× CPU, settled, p95 27–29 ms where the old build measured 32–45 in the
  same session; the design's 33 ms target is now met in all three levels once each has settled (issue
  42).
- **Vessek is unchanged:** the surface folding is opt-in (`batchStaticGeometry(..., { surfaces: true })`)
  because it replaces materials, and every material changed after the build must first be registered
  as animated. The Wren's were audited (one was missing: the deck strip). Vessek's were not.
- **To undo:** pass `{}` instead of the options in `ShipInteriorScene.ts`.

### D-41 · CHANGE · Mini-game 1 is Belt Run, flown on the console's own screen — *Done 2026-11-22, reversible*
Asked for by the team: booting the navigation console now starts a flying game where the 3D system
map and its course plot (the reveal and MG1 Intercept, D-7's successor) used to be.
- **What it is:** an arcade run seen from a chase camera. The player steers the Wren's approach
  through the asteroid belt to Kethra (`A` `D` / `←` `→`, `W` `S` / `↑` `↓`). Kethra is in sight from
  the first moment and grows; the field thickens and quickens toward it; about 54 s flown clean.
- **Three hits, no loss:** each hit costs one of three shields with a jolt, a flicker and 1.8 s in
  which nothing else can hit. The third overloads them: the ship is pulled off the lane, "Recalibrating
  navigation" winds the run back to its start, and the next field is gentler (14% a time, to a floor).
  After two recalibrations ORION offers to fly it (`Enter`), so nobody is stuck in the chair.
- **Always winnable:** every field is laid out around a clear lane the ship can follow at under half
  its steering speed (`src/ship/beltrun/sim.ts`; `tools/test-beltrun-sim.mjs` proves it for 40 fields
  at five levels of relief, at 20 to 144 fps).
- **In the room, not over the page:** the game is its own small scene drawn each frame into a texture
  on the console's centre screen. No second scene, no black cover, no DOM overlay: the screen fades
  up through the boot's scan, the view leans in until the screen fills it, and leans out to the desk
  chart when the run is won.
- **The story it tells:** ORION has the pilot prove the approach on the console before it will lock
  a course. So the trip itself is still First light and the cruise, unchanged, and the win still
  leaves a course (six days, four cells, now drawn through the belt) on the desk chart.
- **What went:** `GalaxyRevealScene`, `src/galaxy/intercept/` (the game, its model, its chart layer and
  props), their strings, styles and tuning, `tools/test-intercept-sim.mjs` and the four capture tools
  that existed for the reveal. The desk chart's buoy went with them.
- **What it keeps from before:** the two captions of the reveal now play over the scan; the awards
  (+1 insight, +1 engineering, the five library entries); a save made mid-game resumes at the
  console; Insight 2 still helps (it flags the rocks on the ship's line).
- **What it costs:** on the dev PC (RTX 4060, 1366×768) about 0.5 ms a frame on Low and 1.3 ms on
  Medium over the room alone. Not measured on an Intel UHD laptop or a Chromebook.
- **For the judges' rubric:** MG1 is now a test of reflexes, not of reasoning; the puzzle-first
  theme rests on MG3, the levels and the dialogue. Worth a line in the interview notes.
- **To undo:** `git revert` this change; nothing else in the game was built on it.

### D-42 · CHANGE · Kethra is rebuilt: a valley to walk, four tenders, three tasks — *Done 2026-11-23, reversible*
Asked for by the team: level 2 rebuilt from the ground up as an explorable planet with robot NPCs
and three quick mini-games that work like the tasks in Among Us. Everything that was on Kethra
went; the rest of the game is as it was.
- **The land:** a real valley on a height field (`land.ts`), not slabs over water. The skiff lands
  in the south; a paved road runs north over a bridge to a crossing where three signs glow over
  three roads: leaf west to the Root Hollow, wave east to the sluice steps, sun north up a stair to
  the Cistern Heart, which is in view from the landing. One model of the land is both what is drawn
  and what is walked on, so the picture and the footing cannot disagree.
- **Finding your way without being told:** the first arrival flies the camera down over the whole
  valley (8.5 s, hold `Space` to skip); each road's lamps and pavers carry the sign of what is at
  its end; each machine has its sign turning over it until it is mended; the objective names one
  thing at a time. No tutorial text.
- **The robots:** the game's canon had none. They are the **tenders**, machines the Kindling left to
  keep the grove, which run on water and so outlived the White Sky (LORE.md). Pip floats at the
  landing and gives the roads; Moss, Tally and Vesper each stand by one machine. Each has its own
  build, its own way of talking, and one line that a skill opens.
- **The three tasks** (each a panel over the game, one hands-on action, a "Task complete" seal,
  then the valley changes behind it):
  1. **Light roots**, modelled on Fix Wiring: drag each of four roots to the socket with its sign.
     Lamps wake along every road, outward from the hollow.
  2. **Sluice gates**, modelled on Unlock Manifolds: press ten scattered keys in order, 1 to 10; one
     out of turn drops them all. The stream runs, and climbs the stair's channels.
  3. **The Rite**, modelled on Start Reactor: the Heart shows a pattern on six petals, one longer
     each round, and the player gives it back; a slip replays the round. It opens only once the
     other two are done, and it wakes the Heart and ends the level.
  All three work with the mouse or the number keys, and `Esc` steps back with nothing lost.
- **Stats still drive it** (the competition's RPG rule): each task is eased by one skill and raises
  it. Engineering 3 shows the right socket; Perception 2 shows the next gate after a pause; Insight
  3 slows the Heart's song and asks a round fewer. Everyone arrives with engineering and insight at
  2, so the help is earned by a point spent or a find made, not handed out.
- **What the rest of the game needed, kept:** the flag `kethra_mechanism_solved`, 3 resonant crystal
  (navigation and the Deep Scanner), the last Kindling carving and its clue (Vessek's ledger
  connects to it), the three inscription flags, a Heart that is "relit" (Vessek's story), the
  skiff's way home, the canopy descent before it.
- **What went:** the Hush mini-game and the Wickmoth's chamber (`src/planets/kethra/hush/`), the
  two Aiveth (Warden Corvenna, Fen Larkspur), the valve, the shrine, Oshel's grove, the perch, the
  terraces and stepping stones (`grove.ts`, `dressing.ts`, `collision.ts`, `canopyCeiling.ts`), the
  `hood` and `rite` key bindings, the jacaranda model and two ground textures only it used, and
  `tools/test-mg3-flow.mjs`, `test-hush-sim.mjs`, `test-kethra.mjs`. The survey of Kethra is 6 finds,
  was 8.
- **A change to the story, made on the team's behalf:** the Aiveth are out of it. Nobody lives in
  the grove; its Heart has been asleep since the White Sky (880 years), not dimming for three
  seasons; the Rite is a pattern given back, not three colours in order. LORE.md is rewritten to
  match. Nothing in Vessek or the ending named the Aiveth, so nothing there changed. If the team
  wants the Aiveth back, they would be added to this valley, not this valley removed.
- **For the judges' rubric:** with D-41, mini-games 1 and 2 are flying games and level 2's three
  tasks are quick puzzles (match, order, remember), each well under a minute. The old MG3 was a
  five-minute stealth puzzle; what replaced it is lighter and easier. The puzzle-first theme now
  rests on Vessek's ring bus, the tasks, the standing stones that explain them and the dialogue.
  Worth deciding whether "three mini-games" in the entry means Belt Run, the canopy and the tasks
  together, or the three tasks.
- **What it costs:** on the dev PC (RTX 4060) from the landing, 149 draw calls and 219k triangles on
  Low (budgets 160 and 320k) and 167 and 663k on High (450 and 900k), `tools/measure-scene.mjs`.
  Tenders and machines more than 60 m away are not drawn, which is what brought Low under its
  budget (it was 203). Three new CC0 texture sets from Poly Haven, 2.5 MB together. Not measured on
  an Intel UHD laptop or a Chromebook.
- **To undo:** `git revert` this change. The working tree before it is also kept at
  `refs/checkpoints/before-kethra-rebuild`.

### D-43 · CHANGE · The canopy descent looks like the valley it lands in — *Done 2026-11-24, reversible*
Asked for by the team, on seeing it after the rebuild: "this is so low quality, make it look way
better". The descent (mini-game 2) had been left as it was by D-42, as part of "the rest of the
game", and it is the first thing a player sees of Kethra. How it plays is unchanged: the same five
layers, gaps, pods, hull, lamp and stat help (`canopy/layout.ts` is untouched).
- **What was wrong:** flat pale-mint leaves bleached by the lamp, pure black round them with no
  distance in it, and a landing (a black disc, square amber lights) that looked nothing like the
  valley the player walks a minute later.
- **The air:** the valley's own haze (`GROVE_HAZE`, now shared from `materials.ts`) for the fog and
  behind everything, so far boughs fade instead of vanishing; spores adrift round the skiff, which
  the fall is measured against; the lamp's beam drawn faintly in the air.
- **The forest:** the valley's great trees (the same trunk shape, to the height of the fall), nine
  round the column and more in the haze; crowns of leaves beyond the boughs at every layer with
  sleeping lantern pods under them; creepers hanging from the boughs.
- **The leaves:** a deeper green running to sea-green tips, long leaves hanging under each clump,
  and the pods' glow cut to a third and kept to the veins, which is what had turned leaves and
  boughs to pale paper. The lamp falls off slowly, so it finds a gap a layer below without
  bleaching what is beside it.
- **The pods and the lantern:** the valley's lantern-pod shape, some warm and most sea-green, dim
  embers asleep, each with a halo when woken; the lantern over the first gap is one of the valley's
  lamp glasses on a chain.
- **The landing:** leaf litter and grass, the valley's paved pad with the ring sign cut in it and
  twelve amber studs, five of the valley's lamps (dim until the skiff is down, then they wake),
  boulders, pods hanging under the lowest boughs. Pip, who "meets whoever lands", floats out to the
  skiff at touchdown, which is where the level's first line from ORION picks up.
- **Found on the way:** the new beam's shader took `pow()` of a value that can run negative between
  samples; the bloom spread the result over the whole frame and the flight went blank. Clamped.
- **What it costs** (dev PC, RTX 4060, from above the first layer): Low 56 draw calls and 219k
  triangles (was 34 and 198k; budget 120 and 250k), High 67 and 268k (was 46 and 208k; budget 300
  and 600k). Not measured on an Intel UHD laptop or a Chromebook.
- **Verified:** `test-canopy-layout`, `test-mg2-flow`, `test-cruise-flow`, `test-kethra-flow`, stress
  s08 `canopy`, `console-scan` clean on Low and High.
- **To undo:** revert `canopy/CanopyScene.ts`, `canopy/fronds.ts` and remove `canopy/scenery.ts`.

### D-44 · CHANGE · The game is one short piece aboard the Wren: "Wake the Ship" — *Done 2026-12-05 on its own branch, not merged, reversible*
Asked for by the team, in a written brief (`KETHRA_SUPER_PROMPT.md` in the session; its sections are
cited below as §n). The title screen and New game's black hole stay exactly as they were. Everything
after them is replaced by one sequence of about three and a half minutes inside the Wren: wake on
the deck in the dark, mend the lighting board at the navigation console, hotwire a sealed door,
clear the rocks off the hull from the gunner's turret, hotwire the second door, take the pilot's
seat, and the camera pulls out to show the whole ship.
- **The base** (§1): the brief expected a dozen worktrees on the Desktop. There is one checkout, this
  one, on `overhaul` at `4c47d90` (equal to `origin/overhaul` and `origin/master`), with Belt Run
  (D-41), the Kethra rebuild (D-42) and the canopy's new look (D-43) uncommitted in it. That
  uncommitted work was committed on its own branch, `wip/pre-ship-redesign` (`2e488a5`,
  "wip: snapshot before the ship redesign"), and is the base: it is the newest code and it has the
  black hole. It built clean and passed `npm run smoke` 6 of 6 before anything else was done.
- **The archive** (§1): the annotated tag `archive/full-game-2026-12` and the branch
  `archive/full-game`, both at `2e488a5`, both pushed to `origin`. The whole three-level game comes
  back with `git switch archive/full-game`.
- **The work branch:** `redesign/wake-the-ship`, from `2e488a5`.
- **Hidden, not deleted** (§2.2, §2.4): the old game's source is in `src/archive/` with its folders
  as they were (tutorial, planets, journal, dialogue, characters, and the cut files of galaxy, ship,
  ui, core and content). `tsconfig.json` excludes it, nothing imports it, and Vite bundles only what
  is imported. Its strings are in `src/archive/content/strings.archived.ts`, its styles in
  `src/archive/style.archived.css`, its tests in `tools/archive/` and `stress_tests/archive/`.
- **Three things the brief asked to hide were already gone:** the galaxy reveal and Intercept
  (deleted by D-41) and the Hush (deleted by D-42), before the snapshot. They were put back from
  `4c47d90` into `src/archive/` (and their tests into `tools/archive/`), so "the files stay" holds
  for them too. They were written against September's code and are not expected to compile as is.
- **Deleted** (§2.3; *2026-12-24: a flight through asteroids to Kethra is back, as Level 2, D-59*): Belt Run,
  the game where the ship dodges asteroids: `src/ship/beltrun/`
  (`BeltRunGame.ts`, `hud.ts`, `sim.ts`, `world.ts`), `tools/capture-beltrun.mjs`,
  `tools/test-beltrun-sim.mjs`, the `BELT_RUN` table in `content/tuning.ts` and its `mg1.*` strings.
  All of it is in the archive snapshot. MG2 Canopy is a different game and is archived, not deleted.
- **Assets** (§2.4.4): 218 files, 87.7 MB, moved from `public/` to `archive/public/` (not served):
  the Quaternius nature kit (50.1 MB), the four `ship_*` photo texture sets (31.9 MB, used only by
  the archived levels), Kethra's four texture sets and its small tree, Vessek's `metal_plate` set,
  and the planet maps the title does not show (Vessek's three, Orrun's). `public/` is 16 MB. `tools/unused-assets.mjs`
  made the list and is how to check it again.
- **Saves** (§2.4.6): the key is `kethra_save_v3_ship`. A save from the three-level game is under
  `kethra_save_v1`, which nothing reads now: it is ignored, not migrated, and Continue is offered
  only for a save made in this game. Nothing writes `kethra_chapters_v1`.
- **The flow** (§2.4.2): `GameFlow`'s states are `boot`, `intro`, `ship`, `outro` and `endcard`, and
  the beats aboard are the ship's own (`src/ship/wake/beats.ts`). The old edges are gone, not
  dormant. The boot flags that started old levels (`skipIntro`, `skipTutorial`, `unlockKethra`,
  `unlockVessek`, `jump`, `chapter`) are gone; `?beat=<name>` starts aboard at a beat, for the tools.
- **How it is checked:** `node tools/test-hidden.mjs` after a build: no import chain reaches
  `src/archive/`, one string from each archived module is absent from `dist/`, and no file under
  `archive/public/` is in `dist/`.
- **Where the brief did not fit, and what was done** (each a default the team should look at):
  - The title's **Chapters** button led to the hidden levels, so it is removed. That is the one
    change to the title screen.
  - The cinematic after the black hole (§3 S1) shows the Wren alone already: no planet, course or
    map. It was left untrimmed. It runs 24 s against the brief's 12 to 20 s.
  - The brief's snapshot of `origin/master` and this base differ where D-41 to D-43 changed the
    game; the real code was followed.
- **What was built** (all on `redesign/wake-the-ship`, 2026-12-05):
  - `src/ship/wake/`: the beats (`beats.ts`), the director that plays them (`WakeDirector.ts`), the
    waking eyelids and the console's fault lamp and screen.
  - `src/ship/interior/`: `layout.ts` (every size, which the walls, colliders and minimap share),
    `aftWall.ts` (two doorways, sliding doors, lamps, hotwire boxes), `slidingDoor.ts`,
    `sideRooms.ts` (the gunner room and the pilot room, both new), `roomKit.ts`.
  - `src/ship/relink/`, `src/ship/bypass/`, `src/ship/clearance/`: the three puzzles, each with its
    rules apart from its picture and a Node unit test (`tools/test-relink.mjs`, `test-bypass.mjs`,
    `test-clearance.mjs`). Relink's board is the brief's, and the test proves it has one solution.
  - `src/ship/WakeOutroScene.ts` and `src/ui/EndCard.ts`: the pull-out and the end card.
  - `src/ui/ObjectiveArrow.ts`, `Minimap.ts`, `ControlsPanel.ts`, `orion.ts`; `src/audio/shipSounds.ts`.
- **Checked by:** `tools/test-wake-flow.mjs` (the whole game with real keys; `--timing` plays as a
  median first-time player), `tools/collision-check.mjs`, `tools/test-hidden.mjs`,
  `stress_tests/run.mjs` (checkpoints, input, reduced motion), `tools/test-title.mjs`, `npm run smoke`.
  Numbers: docs/PLAYTEST_REPORT.md and docs/PERF_LOG.md, both dated 2026-12-05.
- **Defaults chosen, one line each, for the team to look at:**
  - Door centres are at x = ±3.0, not the brief's "about ±2.75": the kit's 4 m wall bay then fits
    exactly between them. Each doorway is a steel portal built to measure, 1.8 by 2.6 m clear; the
    kit's frame would have needed scaling to 0.37, far past the brief's 0.8.
  - The rooms are 5.6 by 5.7 by 4 m (the brief: about 6 by 6 by 4). The gunner's seat stands in the
    mouth of a three-pane glass bay, so the turret's whole 140 degree sweep is glass.
  - The lockers, hose reel and crates that stood where the doors now are moved to the bay between
    them. A straight walk from one door to the other along the wall goes round them.
  - Sitting or standing at the console: standing (the brief's default).
  - ORION's lines are shown with "ORION:" in front, as the game's captions always were.
  - The minimap is north-up with the console end at the top. The doors are not marked before the
    lights return (§3.2); a hotwire box is marked once its door has been tried.
  - Relink: after the 45 s ghost wire, a ghost returns every 10 s; "Show me one wire" stays for
    further presses.
  - Bypass: the current meter wakes for whichever wire is selected, not only the live one, or
    clicking through the wires would give the answer away and "Wrong feed" could never be seen. The
    live wire is a different colour on each door.
  - Clearance: the brief's wave table, played by a competent scripted player, ran 24 s, because the
    beam is instant. Rocks now come in groups with longer gaps (`CLEARANCE.WAVES`), 37 to 39 s.
    Shield pips refill at each new wave. Without pointer lock the beam follows the free cursor.
  - The third stat award (Clearance, Engineering 3) says "You read worn labels." The four stats the
    game does not use yet say so on the character sheet.
  - "Restart from checkpoint" rebuilds the ship at the last checkpoint, like Continue.
  - `?beat=<name>` works in a production build. It reaches only this game's beats.
  - The sign between the doors is stencilled "WREN / DECK 2" (the kit's logo decal reads
    "ASTRANOVA", which is not the lore's ARK Ltd, so it was not used).
  - The throttle lever, the repair station and the journal terminal stay as set dressing, with
    nothing to press.
  - Performance was measured with a new tool, `tools/perf-wake.mjs`, not `perf-frames.mjs` and
    `perf-run.mjs`: those drove the old levels and are in `tools/archive/` (73 scripts in all).
- **Not met, and said plainly:**
  - With a side room and the whole cabin in view through a doorway, a frame is over the Wren's
    budget: up to 202 draw calls and 204k triangles on Performance (budget 150 and 150k), 439 and
    346k on Quality (350 and 300k). The rooms themselves are 25 to 33 meshes and 9 to 12k
    triangles each; the rest is the cabin, which alone uses 138 of its 150. Frame time did not move.
  - The frame-time targets are not met in the cabin on either build: at 6× slower on Performance,
    p95 is 49 ms now and 49 ms in the archived game measured the same way (target 33); on Quality
    18 to 19 ms both (target 17).
  - Shader programs: 87 with the lit cabin on screen, 63 in the archived game; up to 128 after
    every room and the last shot have been seen. The brief asked for none where a material could
    be reused; the kit's props bring materials the cabin did not have.
  - Nothing here was run on an Intel UHD laptop, a Chromebook or Safari, and nobody has played it
    by hand.
- **Not merged.** `master` and `overhaul` are untouched: the brief's own rule is to merge only when
  its checklist passes, and the lines above do not. `redesign/wake-the-ship` was pushed to GitHub
  as its own branch on 2026-12-05, at the team's request; the live site still serves the old game.
- **To undo:** `git switch archive/full-game`.

### D-45 · CHANGE · Relink is the cabin power bus: breakers, systems and run meters on a blueprint of the cabin — *Done 2026-12-06 on branch feat/relink-blueprint, not merged, reversible*
Asked for by the user, with a reference picture for the look and an exact board. The picture set the
style only; the layout is the user's.
- **The board:** 6 columns by 7 rows, every cell the same size. The sub-deck junction fills (3,2)
  and (3,3); (4,0) and (4,4) are scorched. Five breaker taps sit round the junction: green (3,4),
  violet (2,3), blue (3,1), yellow (4,2), red (4,3). Each is wired to its system: SCREENS (0,2),
  RADIO (2,0), LIGHTS (5,0), AIR PLANT (1,5), DOORS (6,3). Wires snap cell to cell, as before.
- **The rules changed:** no wire may enter the junction or a scorched cell, and each breaker lays at
  most its **run** of cable (steps from cell to cell). Solved means every breaker reaches its
  system; cells may stay empty (the old "use every cell" rule is gone).
- **The runs are our choice** (the user's board gave none): green 7, violet 3, blue 3, yellow 3,
  red 7. Red's 7 is exactly its one way round the scorch, down through (5,3) and up the right-hand
  column, so the two traps are yellow taking (5,3) and green taking that column. Blue, yellow and
  violet have nothing to spare. The board has 5 answers, which differ only in green's route.
  `tools/test-relink.mjs` proves all of this.
- **On screen:** the header reads CABIN POWER BUS. A run meter under each breaker reads "used / max",
  turns amber when the run is spent and flashes red when a step is refused for want of cable; the
  status line then says so. Each breaker has a tag (CB-1 5V … CB-5 48V). The systems are drawn as
  hardware with stencilled plates, in the margins round the grid (screens on the navigation
  console, the radio and a wall light on the port side, the air plant's fan on the starboard side,
  the two aft doors); each lights up, spins or reads out once its wire is joined. ARK Ltd's wiring
  standard is a riveted plate beside the board (a DOM element, so it reads crisply at any size).
  Everything is drawn in code (`src/ship/relink/art.ts`); the reference picture is not used.
- **Hints:** ORION's hint now names the air plant, and the hints offer red, yellow, blue, violet,
  green in that order.
- **Size:** a cell is 84 px at 1080p and never under 56 px; at 1366 × 768 it is 58 px. While the
  board is open, ORION's caption moves to the top edge of the screen and the panel keeps that strip
  clear. The unchanging art is painted once into a cached layer; only wires, lights and meters are
  drawn per frame.
- **Checked:** `node tools/test-relink.mjs` all pass; `tools/test-wake-flow.mjs` all pass;
  `npm run smoke` 6 of 6. `stress_tests/s02-input.mjs` passes every Relink check and then times out
  starting at `?beat=bypassA`; it does the same on an untouched build of `origin/master` (8841489),
  so that is not this change. Screens checked at 1366 × 768 and 1920 × 1080 in headless Chrome.
- **To undo:** revert the branch's commit; `src/ship/relink/` is self-contained.

### D-46 · CHANGE · Bypass is redrawn as the lock's hotwire box: the feed, the door's parts on rating plates, the BUS STABILITY gauge — *Done 2026-12-06 on branch feat/relink-blueprint, not merged, reversible*
Asked for by the user, with a reference picture for the look and its component layout, and three
stated differences from it. Built in code (`src/ship/bypass/art.ts`); the picture is not used.
- **What the player does now:** the lock's feed hangs from the cabin bus at the top centre of the
  box. The door's parts stand along the bottom, each over a stencilled rating plate, with their wires
  cut and rising to bare copper ends. Keys 1 to 4 (5 on door B), or a click on a copper end, touch the
  feed to that wire; Space, E, the Spark button or a click on the gauge sparks it. A good spark, with
  the BUS STABILITY needle in the green, draws the bolt back a notch and lights one of its three
  lamps; the third opens the lock.
- **The user's three differences from the picture:** the feed's copper end starts at the top centre,
  at the centre of a circle that the wires' copper ends sit on, so it is equally far from every wire.
  The green arc sits mid-scale, so the needle crosses it on both swings. The spark at the joint is
  the success state: the open box holds the feed on the lock's wire, crackling blue-white, until it
  closes.
- **Door A, the teaching door:** lock solenoid 12 V, door motor 48 V, frame lamp 24 V, door display
  5 V, as the picture has them (`BYPASS.A.volts` = 12, 48, 24, 5). The lock's wire is the feed's
  yellow, on purpose. Every plate names its part, and the cover's diagram names them too. This
  replaces the brief's 0, 5, 12, 48: its dead 0 V wire is now the 24 V frame lamp.
- **Door B:** five wires, all blackened, crossing on their way down (copper ends 1 to 5 run to the
  motor, the display, the lamp, the solenoid and the relay). The plates' names and the cover's
  diagram are burnt off; only the ratings survive. The feed plate is torn through its second digit
  ("FEED 1_V"), and both 12 V and 15 V are on the board; the lock's own plate ("LOCK · 12V DC") under
  the bolt settles it, and from Engineering 3 the digit is pencilled back in, as before.
  `BYPASS.B` is unchanged.
- **Kept from D-44:** the rules (`rules.ts`) and every tuning number except door A's ratings; the
  hint ladder (the feed plate pulses at 12 s, the lock's copper end glints at 25 s); the gauge wakes
  for any wire, not only the right one.
- **Changed:** the voltmeter and its probe are gone; the rating plates say what each wire carries.
  Engineering 2 no longer names wires (the plates do); it still widens the green arc. A wrong spark
  now makes the part on that wire answer (the motor jerks, the lamp or screen flashes) as well as
  saying "Wrong feed". The wire under the feed is lifted over the others with a warm edge, so it can
  be followed through door B's tangle.
- **Size:** both layers are SVG on one 1160 × 560 grid, so text stays sharp at any size. At 1280 ×
  720 the smallest label is 14 px on screen and the panel fits the window; ORION's caption moves to
  the top edge while the box is open, as for Relink. The needle, the feed's lead, the bolt and the
  spark are a separate layer from the still picture, so the per-frame sweep never repaints it.
- **Checked:** `node tools/test-bypass.mjs` all pass (door A's expected ratings updated);
  `tools/test-wake-flow.mjs` all pass; `npm run smoke` 6 of 6. Both boxes were also driven by hand in
  headless Chrome at 1280 × 720: keys mashed, wrong and right copper ends clicked, a real spark timed
  into the green, Esc and back with the notch kept, no page errors. `stress_tests/s02-input.mjs`
  still times out starting at `?beat=bypassA`, before the box opens (pre-existing, D-45).
- **To undo:** revert the commit; `src/ship/bypass/` is self-contained, plus door A's line in
  `BYPASS` and the `bypass.*` strings.

### D-47 · CHANGE · Performance pass "smooth on any laptop": `npm run perf`, panels warmed behind the cover, a longer held opening shot — *Done 2026-12-06 on branch perf/smooth-everywhere, reversible*

- **Measuring:** `npm run perf` (`tools/perf-suite.mjs`) plays the whole game on the brief's Low, High
  and Auto profiles with a per-frame probe (`tools/lib/perf-probe.mjs`); results per beat in
  `docs/PERF_LOG.md` and `reports/perf/`. Baseline, ranked causes and what was done in PERF_LOG.
- **Read for this machine:** the brief's 6× Low profile assumes a desktop processor; on the Intel UHD
  laptop it is about twice as slow as a school Chromebook. High at 1080p is GPU-bound on that GPU
  and can only be judged there for compiles and hitches.
- **Kept:** the three puzzle panels drawn once, invisibly, behind the ship's loading cover
  (`PanelManager.warm`); the intro's held opening shot waits up to 8 s for the ship's build (was 4 s).
- **Dropped after measuring:** pacing the mesh merge; building the outro behind the ship's cover.
- **Not done:** the brief's "zero programs after the black hole" is not met by design: the cabin's
  lighting upgrade still compiles in the background during play (quick light loops first, unrolled
  after; compiling all of them up front cost ~27 s cold on Intel UHD). Draw-call cost per frame on
  the 6× profile is still the largest item (see PERF_LOG).
- **To undo:** revert the commits on the branch; each change is its own commit.

### D-48 · CHANGE · Playtest pass: the title fades out, the controls panel folds to a tab, Relink's ports match and its run rule is gone, coach marks teach the puzzles, a ten-second wake, arrow keys move — *Done 2026-12-06 on branch feat/playtest-pass, not merged, reversible*

- **Black hole (ui/titleDevour.ts, singularity):** New game no longer tears the menu apart. Every piece
  of the title's UI stops taking clicks at once and fades out together, as one layer, on the event's
  own clock: from the click to the explosion's peak (new beat `TIMELINE.peak`, 2.65 s, the disk at
  full light), quadratic ease-out. Only from the peak is the ship dragged toward the hole. The corner
  readouts' "signal lost" swap and its flicker are gone (they cut). A key or click still hurries the
  event, and the fade still ends exactly at the peak.
- **Controls panel (ui/ControlsPanel.ts):** a chevron tab on its edge slides it to the screen's left
  edge and back in 0.2 s (`HUD.CONTROLS_SLIDE`); H does the same. The tab takes clicks while the
  mouse is free and shows a small H key cap while it is captured. Remembered through SettingsPanel
  (safe with storage blocked). The left HUD column now sits over the look prompt's click catcher so
  the tab can be clicked; panel overlays sit over the HUD, and the objective strip steps aside while
  a panel is open (ORION's caption moves there).
- **Relink:** one round connector (`port()` in art.ts) at both ends of every wire, differing only by
  colour and its symbol, so a breaker's port and its system's port are identical; the square bezel at
  the systems and the run meters are gone. The maximum-run rule is removed entirely ('long' refusal,
  `run` on the board). Rules now: no crossing, overlapping, junction, scorched cell or other colour's
  port; solved when all five are joined. The board has **112** distinct solutions (every one shares
  yellow's route; red's only way up is the right-hand column). The port a dragged wire is heading
  for pulses (`RELINK.TARGET_PULSE_HZ`). Hints start with the screens (ORION at 25 s: "Start with the
  screens. That wire has the least room.").
- **Coach marks (ui/CoachMark.ts):** a reusable callout (hull plate, amber edge, chamfers, arrow,
  title, a line or two, "2 / 5", Next/Got it, Skip; amber ring on the target, the rest dimmed).
  Enter/Space = Next, Esc = Skip, nothing reaches the puzzle underneath; puzzles stop their timers
  and hint ladders while one is up. Once per playthrough (save flags `coach_*`), "?" replays them.
  Relink: one mark at a breaker's port. Bypass door A: three as it opens, two more once the feed is
  first on the lock's wire; door B: one ("Burned wiring"); its "?" replays door A's five too.
  `?coach=off` skips them (the stress tests).
- **Bypass, made easier to understand, not easier:** the feed's copper end can be dragged onto a
  wire's end (click and 1-5 still work). It pulses during step 1; while dragged every wire end lights
  as a drop target, the one under it brightest. The instruction line under the box shows the step
  ("Step 1: connect the feed to the right part" / "Step 2: pulse when the needle is green").
- **Wake (WakeDirector.wake, WAKE in tuning.ts):** ten seconds on the motion module's CameraPath
  through key poses with springs for the effort's lean and the standing sway: on the back looking up
  (soft, blurred, two slow blinks, a heavy breath), head rolled to the blinking console, then to the
  doors, down at the body, pushed up onto a knee (lean, tremor, effort breath), stood with a sway that
  settles, turned to the console with control. ORION over the head-rolls. Hold Space to skip.
  Reduced motion: the same poses at the same times through short cross-fades, no roll.
- **Keys:** arrow-key looking is removed; the arrow keys move exactly as W A S D do. Inside panels
  they keep their panel jobs; the turret aims with the mouse, W A S D or the arrows.
- **Checked by:** `tools/test-relink.mjs` (board solvable, 112 solutions, stored solution valid,
  crossings/blocked cells/other ports refused, no length refusal), `tools/test-bypass.mjs`
  (unchanged rules), `tools/test-wake-flow.mjs` (wake = 10.0 s of game time; the tab, H, arrow
  keys; every coach mark, the timers held under them; the feed dragged), `tools/test-title.mjs`
  (input off at once, a steady fade, gone by the peak, nothing moves), `npm run smoke`,
  `stress_tests/s01` and `s03`. `--timing`: 4:19 after the title with tips read inside each puzzle's
  time (4:37 with them on top), on the Intel UHD laptop.
- **Open:** `stress_tests/s02-input.mjs` still times out booting `?beat=bypassA` as its third page
  (also on master before this pass). The Relink hint names the screens as the wire with the least
  room; by the solver, yellow (doors) is the most constrained (1 route in all 112 answers; green has
  8). Ports keep their wire's symbol for colour-blind players.
- **To undo:** revert the branch's commit.

### D-49 · CHANGE · Second playtest pass: tracked performance, branching lines and four endings, a gated tutorial, the asteroid game through the front window with aim assist, music playback and a sound button — *Done 2026-12-07 on branch perf/full-pass, reversible*

From two playtests (one player at home with mouse games, one who never plays games) and the team's
decisions. The standing rule for this pass: a judge may be older, may have limited vision and may
never have played a game, so anything essential is large, centred, high contrast and cannot be
skipped past.

- **Where things were handled before this pass.** Puzzle completion: each puzzle called its
  `onSolved` and the director set a checkpoint. Hints: Relink's ladder (RelinkPanel), Bypass's timed
  nudges (BypassPanel). Mistakes: counted nowhere; each puzzle only reacted on the spot.
- **Tracking (ship/wake/performance.ts, core/GameState.ts `performance`).** One record per puzzle,
  saved with the checkpoints: `mistakes`, `hintsUsed`, `hintsOffered`, `solved`. Dialogue and endings
  both read it and nothing else.
  - *Mistake:* Relink, a move the board refuses (once per refused cell); Bypass, the feed on a wrong
    wire or a pulse outside the band; Clearance, a rock that reaches the shield.
  - *Hints:* Relink has three (ORION's line, the ghost wire, "Show me one wire"); each Bypass box has
    two (the feed plate's pulse, the glint on the correct wire). Clearance had no hint system, so aim
    assist is its one hint.
- **Branching lines.** ORION's line before each puzzle after the first is one of three, by how the
  puzzle before it went (`rate`: any hint, else any mistake, else clean): at door A's box (after the
  lights), in the gunner's seat (after door A), at door B's box (after the rocks). The line at the helm
  follows the ending.
- **Endings (`chooseEnding`), checked in this order, first match wins:**
  1. *Secret, "Adrift", shown as Ending #4 of 3:* no key, click, mouse movement or wheel for
     `ENDINGS.IDLE_SECONDS` (300 s) while the player has control of the ship.
  2. *No Hints Left (#3):* every hint of every puzzle used.
  3. *Smooth Ride (#2):* total mistakes ≤ `ENDINGS.SMOOTH_MAX_MISTAKES` (0).
  4. *Rough Trip (#1):* every other run. From `ENDINGS.ROUGH_MISTAKES` (6) mistakes its closing line
     and readout are the rougher ones (the engine shows a warning too).
- **The idle timer (core/IdleWatch.ts, GameFlow.idleCounts).** It counts only aboard the ship with
  the player in control. It is held, not reset, during cutscenes and transitions, while a tutorial
  prompt or a coach mark is waiting, while the pause or settings menu is open, and while the tab is
  hidden. It counts while a puzzle is open (the brief's example is never turning on the lights). Any
  input resets it.
- **Each ending closes differently (ship/WakeOutroScene.ts `LOOKS`, ui/StatusReadout.ts, ui/EndCard.ts).**
  The same last shot, staged four ways: Smooth Ride flies off cleanly, all systems OK in green; Rough
  Trip limps on a flickering amber engine with WARNING beside each system whose puzzle had mistakes;
  No Hints Left leaves with its beacons off and GUIDANCE: MANUAL; Adrift is dark and slowly tumbling,
  one amber light blinking, ENGINE FAILED, HULL DAMAGED, the rest OFFLINE. Every line carries a mark
  and a word as well as its colour. The end screen has the ending's name, its line, "Ending #X of 3
  unlocked", why, the readout, and Play again (a reload into a new game, so every record is new).
- **The strike (WakeDirector.strike).** A thud, a short shake (none under reduced motion), the lights
  drop to emergency, ORION: "Asteroid strike. Engine is out. We are adrift." Nothing breaks apart and
  nobody is hurt.
- **Gated tutorial (ui/Tutorial.ts).** Two cards in the middle of the screen, one at a time: click
  to look around (then move the mouse), W A S D to move (walking is off until the first is done).
  A third, "The yellow arrow marks your objective", was taken out on 2026-12-10 at the user's request;
  the arrow itself is unchanged. Once per playthrough. The corner
  list stays, larger and at full contrast, and is drawn over the puzzles' dimming.
- **The arrow** bounces as a thrown ball does (`ARROW.BOUNCE`, `BOUNCE_HZ`); less under reduced motion.
- **Asteroid game** *(2026-12-24: replaced by the flight to Kethra, D-59)*. Rocks come only inside the front pane (arcs 50/56/60°, turret limits 40°/24°).
  A subtitle and ORION give the reason before the first rock. "ROUND n" in large white letters at the
  start of each round. A yellow "+1" at every hit. Round 3: five medium, one large, one small (was
  more and faster). Aim assist: an always-visible switch (or T); the turret turns to the next rock and
  the player presses Space; offered by itself after `CLEARANCE.OFFER_AFTER_BUMPS` rocks get through.
- **Door B's box.** Each wire its own colour and four crossings instead of a knot; the diagram's boxes
  are labelled in large stencil; the smudges are off the information; the torn corner is ringed with a
  "?" so it reads as a clue; step 1 now says "connect the feed to the lock's wire"; both instruction
  lines are the same brightness.
- **The fly-in "regression".** The title's fly-in plays on a cold load. It was skipped when Reduced
  motion was on, and Reduced motion follows the computer's own "animation effects" setting, so on such
  a machine it never played; the same setting held the opening's camera still and cut the stand-up
  into stills. Now the fly-in plays slowly under reduced motion (`FLIGHT.reducedPace`), and Settings
  says when the computer's setting is what turned Reduced motion on.
- **Opening cutscene.** Stars stream past the running ship from the first frame and stop when the sky
  goes white (IntroScene `STREAK`).
- **Stand-up.** One continuous camera move: the keys are joined by a monotone curve that never comes
  to rest between poses.
- **Pilot-seat zoom-out.** Five worlds behind the ship (galaxy/outroSystem.ts): a ringed gas giant,
  Kethra, Isilthe, a rust world and a moon.
- **Music (audio/Music.ts, public/music/README.md).** One looping track per section (opening, ship,
  puzzle, asteroids, finale), two-second crossfades, the finale rising to full as KETHRA lights on
  the end screen. Tracks are listed in `public/music/tracks.json`; a section with none keeps the
  built-in synthesized sound, so nothing is asked for that is not there. OGG Vorbis, 44.1 kHz stereo.
- **Sound button (ui/SoundButton.ts).** Top right on every screen; N does the same.
- **Debug.** `Ctrl+Shift+Alt+1`…`4` jump to an ending (4 plays the strike in full, with no debug text);
  `Ctrl+Shift+Alt+0` or `?idle` shortens the idle timer to 10 s; `?ending=1..4` does the same from the
  address bar.
- **Changed from the brief, and why.** Smooth Ride allows hints (the brief defines it by mistakes
  alone). "A lot of mistakes" is not a gate on Rough Trip, because the brief also makes it the default;
  the threshold changes how rough it looks. The brief's "teammate asked why is this here" item had its
  subject left blank and its attachments did not arrive, so it is not done.
- **Verified.** `tools/test-endings.mjs`, `test-clearance.mjs`, `test-relink.mjs`, `test-bypass.mjs`;
  `tools/test-wake-flow.mjs` (now through the tutorial, with the branching line, the ending and the
  sound button checked, and `--music` for the composed tracks); `test-title.mjs`, `smoke.mjs`,
  `test-resilience.mjs`, `intro-check.mjs`, `test-hidden.mjs`.
- **To undo:** revert the pass's commit.

### D-50 · CHANGE · The whole ship: a hub, hallways, a bridge, a turret bay, Electrical, a hold, two engine rooms and a drive core — *Done 2026-12-09 on branch feat/whole-ship (not merged, not deployed), reversible*

The brief ("KETHRA — The whole ship") turns the one cabin and its two side rooms into a ship to walk
through, in three levels: BLACKOUT (wake in the Watch Room, walk to Electrical, Relink, every light
comes on), TURRET (hotwire either turret bay door, Clearance; *2026-12-24: since D-59 FLIGHT, the Flight Bay
and the flight to Kethra*) and BRIDGE (hotwire the bridge door, take the helm, the ending). The puzzles' rules and looks, the wake, the title, the black hole, the
cold open, the story text and the end card stay as they are. A second brief ("Resume, audit,
complete and verify") asked for the interrupted work to be audited, finished and proved; what it
found is under "Audit" below.

- **The plan is the brief's own floor plan (its section 3), not any other game's.** The reference
  picture that came with the brief is another game's map; nothing is taken from it but the list of
  room types the brief itself names. Rooms, hallways, openings and door types are one table,
  `src/ship/interior/shipLayout.ts`; `node tools/ship-plan.mjs` draws it
  (`docs/screens/ship-tour/plan.svg`) and checks it.
- **The Watch Room stays on the origin**, built by the builders it always had. The rest of the ship
  hangs off one doorway in its aft wall, where door A was (now 2.2 m wide, no leaf). Door B's place
  is wall.
- **Sizes moved to fit the walk limit (45 m, 15 s) and the kit's 4 m bays.** Commons 24 x 24 x 9 as
  asked. Electrical 12 x 8 (asked: 12 x 10) and the Turret Bay 12 x 8 (asked: 12 x 10), so both sit
  between the hallways either side of them. The fore corridor is 24 m (asked: about 28), stopping
  short of the Watch Room's hull. The Watch Room's passage enters the Commons at its forward
  starboard corner. Walks by the table: Watch Room to Electrical 42 m; Electrical to the nearer
  turret door 17 m; turret to the bridge door 23 m.
- **Reused:** every Watch Room builder; `roomKit.ts` (the kit's four materials, metric boxes, lamps);
  the kit's flat wall bays, caps, short panels, columns, lights, vents, rails, crates, barrels and
  chests; the sliding door, the hotwire box and the status lamp from the old aft wall; the turret,
  its seat and glass bay, and the helm desk, chair and screens from the old side rooms; the stencil
  and chevron textures; `batchStaticGeometry` per zone; the power stages; the space sky.
- **New:** a shell builder that raises walls, deck and ceiling for any zone in the table and cuts its
  openings; doors that can face any of the four ways; the six sealed doors; the Commons' status
  column and mess; Electrical's breaker banks and Relink terminal; the hold's cargo; the engine
  housings; the drive core; direction signs; drawing only what can be seen through the openings; a
  fixed pool of moving lights; the whole-ship minimap; Relink's whole-ship board; level cards and a
  level select; a sound bed per area.
- **One table drives everything.** `shipLayout.ts` holds the sixteen zones and twenty-four
  openings. The shell builder, the colliders, the minimap, the status column's plan, the power
  board's plan, the sight culling, the collision check, the flow test's route and the tour's camera
  spots all read it. Walls are 0.1 m thick and stand just inside each zone's edge
  (`zoneShell.ts`, `SKIN`); `docs/interior-room-contract.md` has the rules for adding to a room.
- **The beats are the ones the game had**, in the same order (`wake, console, lights, doorA,
  bypassA, gunner, clearance, doorB, bypassB, pilot`), so the saves, the endings and the puzzles'
  hand-offs did not change. A level is a run of beats: Level 1 starts at `wake`, Level 2 at
  `doorA`, Level 3 at `doorB` (`beats.ts`, `LEVEL_STARTS`). The director raises a card at each
  level's start and end; `ui/LevelCard.ts` shows them one at a time and never over an open puzzle.
- **Level select.** The furthest level reached is kept apart from the save
  (`core/LevelsReached.ts`, `kethra_levels_v1`), so finishing the game, which clears the save,
  leaves all three levels open. Picking one starts a new journey at that level's first beat with
  the ship as that checkpoint leaves it, and says that it replaces the saved journey.
- **The Turret Bay's two doors share a circuit:** hotwiring either opens both. The Bridge door
  cannot be hotwired before the rocks are cleared; ORION says why. The six sealed doors
  (Infirmary, Security, Survey Office, Life Support, Comms, Deflectors) shudder, show a red lamp
  and each have a line of their own.
- **Finding the way.** The arrow floats over the objective when it is in sight. When it is not, a
  chevron at the screen's edge points to the next doorway on the way there (the route is worked
  out over the openings, not as the crow flies). The minimap shows the whole ship, only zones the
  player has seen into, a padlock on each locked door, the objective's dot; it turns with the
  player unless Settings keeps the bow up; M hides it. *(2026-12-24: a trail of arrows on the deck leads
  there now, D-61. The floating arrow waits for its end, and the chevron stands in where there is no trail,
  or the player is looking away from it.)*
- **Level 1's card comes after the tutorial**, not with it. Both stand in the upper middle of the
  screen, and a quick player had the second prompt drawn over the card. With the tutorial already
  seen, the card comes as control is given, as before.
- **The tutorial's third prompt** ("The yellow arrow points to your objective. Turn until you are
  facing it") now asks for the doorway the chevron points to, because the first objective is three
  rooms away and no arrow is on screen. Its closing "Follow the arrow" card is gone for the same
  reason: the prompt ends when the player faces the way out.
- **Relink's board is the ship's power map** (`src/ship/relink/board.ts`): six columns by eight
  rows over the ship's own plan, the ENGINEERING BUS junction aft of the Commons, five circuits
  (consoles green, radio violet, Commons lights blue, door locks yellow, air plant red). The rules
  are untouched. It has 256 solutions against the old board's 112
  [sourced: `node tools/test-relink.mjs`, 2026-12-09]. Each circuit joined answers in the ship
  while the board is still open (`relink/shipLive.ts`): door lamps go red, the ventilation starts,
  the radio crackles, a relay closes. The plan is drawn a little wide for its length so rooms land
  on whole cells; it is not to the minimap's proportions.
- **Sound.** Seven beds (Commons, hall, Electrical, engine, core, hold, Bridge;
  `audio/zoneBeds.ts`), all synthesized, cross-faded over 1.4 s after 0.2 s in a new zone, at half
  level and closed down to 420 Hz until the power returns. The Watch Room keeps the bed it had.
- **The last shot shows the title's ship** (`galaxy/title/titleShip.ts`, reused at 0.72 scale),
  not the Wren's small hull: the ship the player walked is the one they saw before New game. The
  wide shot, its timing and each ending's departure are as before. The hull is lit by its own
  shader; each ending's lamp level and engine colour are set through its uniforms, and its white
  marker lamps now follow the lamp level so the stranded ship's go dark. *(2026-12-24: the opening
  flies it too, both in the title's light, and the small hull is gone, D-57.)*

**Performance (the numbers are in docs/PERF_LOG.md, 2026-12-09).**
- **Only what can be seen is drawn** (`zoneSight.ts`). From the camera's own position, each opening
  in view narrows the view to itself and passes it on, up to four openings deep; a shut door passes
  nothing. The view passed on is exact, and past the first opening one narrower than 0.01 rad
  (about eight pixels of a 1280-wide screen) passes nothing. An earlier version padded every
  opening by 0.12 rad, which four openings deep drew rooms with no pixel on screen.
  On the Performance tier sight goes three openings deep and an opening must take up 2 degrees
  (`REACH.low`), so a far room seen through a crack of a doorway is left as the dark beyond it.
- **Quality's ambient shadowing no longer draws the scene twice.** three.js's GTAOPass renders
  every mesh a second time for normals and depth. It now reads the depth texture of the buffer
  the scene pass has just filled and works normals out from that depth
  (`core/PostProcessing.ts`, `SceneDepthGTAOPass`). That alone took the Commons' worst view from
  721 draw calls to 391, and the Watch Room from 341 to 189
  [sourced: `tools/ship-probe.mjs`, 2026-12-09, same views before and after]. The pass is given
  its depth texture after it is built: in r185, given one in its constructor it reads a buffer it
  has not made and throws.
- **Each zone is batched on its own** (`finishZone`), without regard to shadow flags (the one
  shadow-casting light covers the Watch Room alone). A door's leaf, its two-sided name, its tape
  and its pair of lamps are one mesh each.
- **Lights are never added or removed.** Six point lights (four on Performance) hop between the
  fixtures nearest the player (`lightPool.ts`).
- **No new shader program was written.** The merged door leaves use the batcher's existing
  merged-surface patch; the ambient shadowing uses GTAOPass's own depth-normal variant.
- **Not done:** no baked ambient occlusion (Quality's is screen-space; Performance has none); the
  "short bloom" when the lights return is the bloom Quality always had; no shadows beyond the
  Watch Room; the top-down overview in the tour is the drawn plan, not a render.

**Found by looking at the tour's pictures, and fixed.**
- **Glare that looked like lamps.** The Watch Room's three directional lights (its key, its bounce,
  the starlight through its window) light every zone, because a three.js light cannot be kept to a
  room. On the kit's polished fastener steel each made a patch bright enough to bloom: a white bar
  along the Commons' port wall, a white blaze over the hold's forward door, and a blue-white ball
  over the door to the Drive Core that was as bright in the blackout, since the starlight does not
  dim. Found by switching lights off one kind at a time and hiding the hold's meshes one by one.
  The zones now use their own copy of that steel at roughness 0.5 with a flat roughness map (the
  same shader, so no new program), the deck's burnished patches stop at 0.5, and the zones' window
  glass is 0.3, not 0.06. The lights and the Watch Room are untouched.
- **Names cut in two.** The upper wall bays have a strap down their middle, 0.08 m proud, and a
  doorway under the middle of a bay had its name stencilled behind it (SURVEY OFFICE, COMMONS, the
  power board's ENGINEERING BUS, the way signs in the Commons). Names over doorways now sit on a
  dark plate 0.1 m off the wall (`zoneKit.ts`, `nameplate`).
- **Bare walls facing the Drive Core's two side doors.** Whoever stepped out into a link hallway
  faced a blank bay; each now carries a sign to its engine room and the hold. Three direction
  strings nothing used are gone from `strings.ts`.
- **A level card over a lit sign.** Level 2 starts facing the COMMONS nameplate, which showed
  through the card's band under "LEVEL 2"; the band is darker (0.74 to 0.9).
- **A 0.7 s freeze on the Bridge.** The last shot's exterior is built while the player walks to
  the helm, and its three painted planet maps (code from D-49) were painted in one go: one frame
  733 ms long on the production build. They are now painted a row at a time between frames
  (`galaxy/outroSystem.ts`): worst frame while it builds 16.8 ms; the build takes 3.6 s in the
  background where it took 1.7 [sourced: `tools/capture-outro.mjs --build`, before and after].
- **The tour itself** stood its camera inside the engines (the middle of an engine room is the
  engine) and photographed the first tutorial prompt three times. Both fixed in the tool.

**Audit of the interrupted work (the second brief).** The first session ran out of usage with six
workers part-way through. Found on resuming, and what was done:
- `ui/LevelCard.ts`, `core/LevelsReached.ts`, `audio/zoneBeds.ts`, and the changes to
  `GameFlow.ts`, `boot.ts`, `TitleScreen.ts`, `AudioSystem.ts`: written and type-checked but never
  run. Read, then run with `tools/test-levels.mjs` once the board compiled again: all pass.
- `relink/board.ts` had been rewritten against an old `relink/art.ts`: four type errors and a
  crash at boarding (`paintHardware`). The board's worker was resumed and finished it.
- The flow test called two helpers that did not exist (`levelSelect`, `cardShown`). Written.
- `tools/test-title.mjs` still expected four title buttons. Updated to five.
- The stress tests still stood the player at the one-cabin game's coordinates. Rewritten for the
  ship's layout. They found that an Esc pressed while the ship was still loading behind its cover
  opened the pause menu where nobody could see it; pausing now waits for the scene change to end
  (`boot.ts`, `canPause`).
- `tools/capture-wake.mjs` and `capture-wake-beats.mjs` photographed the two rooms that no longer
  exist. Deleted; `tools/capture-ship-tour.mjs` replaces them.
- `src/style.css` tripped the session's design gate on eleven pure black and white values and two
  title-button gradients, all older than this branch. Moved onto named tokens (`--ink-bright`,
  `--abyss`, `--ts-sheen`, `--ts-frost`, `--ts-frost-lit`): the alpha masks are pixel-identical,
  the whites are a warm off-white. The gate itself was not touched.

**Defaults chosen (the briefs left these open).**
- The Watch Room's doorway has no leaf, so the dark ship is in view from the first step.
- Where each sealed room's door is: Comms and Deflectors at the ends of the fore corridor, Life
  Support off the port passage, Survey Office on the Commons' starboard wall, Infirmary and
  Security either side of the aft spine.
- The hotwire boxes: the Turret Bay's on the outside of each door, the Bridge's on the corridor
  side to starboard of the door.
- Card timings: a level's name stays 2.2 s, "complete" 1.6 s, 0.3 s to fade.
- Mess tables are long with fixed stools in straight rows; the Commons has no round tables and no
  button table.
- The engine rooms are one description mirrored; each engine's heart pulses at about 0.3 Hz and is
  an ember in the blackout. The Drive Core's column pulses between 0.18 and 0.48 Hz with the power.
- Cargo is at most 1.3 m high, marked ARK LTD, under nets or straps; the loading door is sealed and
  decorative.
- The SEALED placard on a sealed door is 1.1 m wide (it was 0.7 and hard to read from a hall).

**Verified** (2026-12-09, on the production build served by `vite preview`):
- `npx tsc --noEmit -p .` and `npm run build`: clean.
- `node tools/test-relink.mjs`: all passed (87 checks, 256 solutions).
- `node tools/test-levels.mjs`: all passed.
- `node tools/collision-check.mjs`: all passed. Walks: waking to the power board 44.5 m, 13.9 s;
  the power board to the Turret Bay 20.2 m, 6.3 s; the turret seat to the Bridge door 19.7 m,
  6.2 s; the Bridge door to the helm 10.2 m, 3.2 s (limits: 45 m, 15 s). Every doorway at least
  2.0 m clear.
- `node tools/test-wake-flow.mjs`: all passed (2:23 after the title with its skips). `--timing`:
  one failure, the run length (Open, below). `tools/test-title.mjs`, `smoke.mjs` (6 of 6),
  `test-bypass.mjs`, `test-clearance.mjs`, `test-endings.mjs`, `test-hidden.mjs`: all passed.
  `stress_tests/run.mjs`: all 3 scenarios passed.
- The tour (`docs/screens/ship-tour/index.html`) was looked at picture by picture, twice: 123
  pictures; what the first look found is listed above and was gone in the second. The 18
  "Playing it" pictures were shot again after Level 1's card moved behind the tutorial and looked
  at: no prompt overlaps a card, and Level 2's card is in its picture.

**Open.** (2026-12-10: the run length and the mashed lock are closed by D-52; the Performance
tier is answered there on a side branch.)
- **Run length.** `tools/test-wake-flow.mjs --timing` (a scripted median player) takes 4:46 from
  the title to the end card against the brief's 3:30 to 4:30, twice running [sourced: those runs,
  2026-12-09]; the one-cabin game took 4:19 (D-48, on the Intel UHD laptop). The 27 s between
  them is about what is now spent on foot (30.5 s in all; the four walks are 14.5, 6.1, 6.2 and
  3.7 s, each inside its 15 s). Closing the gap means shortening something the brief says to
  keep (the opening is 31 s, the three puzzles 154 s) or the layout's longest walk: a decision
  for the team. The check is left failing, not loosened.
- **Performance tier.** Eighteen of the sweep's 23 views are inside 150 draw calls and 150k
  triangles; the five that are not all have the Watch Room in view (peaks of 170 to 184 calls
  and 172k to 185k triangles), and the Watch Room alone is the whole budget, as it was when it
  was the whole game. Getting under means a lighter Watch Room on that tier, which was not
  done. Frame time at the 6× throttle is over 33 ms at the median in the Watch Room and on
  entering the Commons (35 to 41 ms). Tables in `docs/PERF_LOG.md`, 2026-12-09.
- **Quality's frame times** were measured with other tests running; the calls and triangles
  are exact, the milliseconds are a ceiling. The middle tier, swept alone afterwards, is inside
  Quality's budgets in every view with p95 of 18.6 to 23.4 ms.
- **One stress check can fail by luck:** `s02` mashes keys at the Turret Bay lock, and about one
  run in ten that mash solves it [sourced: the stress worker's ten probe runs, 2026-12-09]. The
  lock's code is unchanged since `a0c883e`.
- **No lint step exists** in this project (no ESLint config, no script), so none was run.
- **The flow test's wake-length check is tight.** It failed once in three runs on the final
  build (9.5 s against "at least 9.5", with a dev server also running on the machine) and passed
  at 10.0 s before and after. The wake's code did not change between them.
- Nothing here has been played by a person or run on a school laptop.
- **To undo:** the branch is three commits on top of `a0c883e` plus this session's; `master` and
  the live site are untouched.

### D-51 · CHANGE · The aft check: the hold, the engines and the drive core get one optional job; the character's "Level" becomes "Rank" — *Done 2026-12-10 on branch feat/whole-ship-ux (from `a10294c`; not merged, not deployed), reversible*

A third brief ("take the three-level game to a competition-ready release") named five things. Two
of them (the run's length and the first walk) were in another session's hands on `feat/whole-ship`
while this was written, so this entry covers the other three, done on a branch of their own so the
two sets of changes could not land in each other's files half-made.

- **One word for one thing.** The HUD's corner read "Level 1" (the character's, which a whole run
  never moves: a run earns 30 XP of the 100 a level needs) while the cards read "LEVEL 2 · TURRET"
  (the ship's). On screen "level" now only ever means one of the ship's three. The character's is
  a **rank**: the HUD strip, the character sheet's heading and its one sentence, and the toast on
  gaining one. Code names (`data.level`, `.hud-level`) are unchanged: nothing a player reads.
- **The aft rooms had nothing to do in them.** The hold, both engine rooms and the drive core are
  329 m² of deck a player can walk [sourced: `tools/collision-check.mjs`, 144.8 + 49.1 + 48.6 +
  86.3] and no level sends the player there. They now carry the game's one
  optional job, the **aft check**:
  - *What:* four fixtures that were already there: the case hanging from the hold's hoist, each
    engine's heart seen from its walkway, and the drive core's console. Walk up, `E`
    ("Check the hoist", "Check the port engine", …), and ORION says in one line what it finds.
  - *Why it belongs:* the story already has ORION half-blind after the event; it asks, once, as
    the player first steps into the aft spine with the power on ("Aft sensors are dark. Check the
    hold, engines and core for me."). The lines are written to what each room shows: the case
    stopped mid-lift, the engines banked, the core's console reading ONLINE.
  - *How the player knows:* a quieter second line under the objective, "Optional: check the aft
    systems (n / 4)", from the moment the lights are back until all four are done; a small
    diamond on the map at each, hollow until it has been looked over, shown once its room has
    been seen. Nothing answers in the blackout (Level 1 stays one job: find the power).
  - *What it earns:* with all four done ORION "trims the engines", and **one mistake is
    forgiven**: Smooth Ride allows one mistake instead of none (`ENDINGS.AFT_CHECK_FORGIVES`,
    `performance.ts` `smoothAllowance`). A toast says so when the fourth is checked, the end
    screen's reason line says so when it was what made the difference, and the end screen always
    shows "Aft systems checked: n of 4", so a player who never went aft learns there was
    something there. The other three endings, their order and the status readout are untouched.
  - *What it does not do:* no new puzzle, no new screen, no timer, no fail state, nothing the
    main path waits on. It is kept by the save (`aft_cargo`, `aft_portEngine`, `aft_stbdEngine`,
    `aft_driveCore`). It draws nothing new: each fixture's crosshair target is an invisible box
    (`zoneKit.ts` `aimTarget`), so no view's draw calls or triangles change.
  - *What it costs a run:* nothing unless chosen. The scripted median run does not go aft, so
    the timing check measures the same path as before.
  - *Rejected:* a fourth puzzle aft (the brief: "do not add meaningless filler", and the run is
    already over its length); collectibles or logs to read (nothing in the game reads text for
    its own sake); making it required (it would add about a minute of walking
    [unsourced — estimate] to a run that is too long).
- **A caption across a menu's heading.** ORION's line, when a menu was opened while it was up,
  moved to the top of the screen (the rule that keeps it clear of the two puzzle panels) and lay
  across the character sheet's heading. Under a menu (the sheet, Settings, pause) the caption is
  now out of sight until the menu closes; over the two puzzles it sits where it did.
- **The level card over the COMMONS plate.** Starting Level 2 from the level select stands the
  card's band in front of the Commons' name plate. `5ca97ad` took the band from 0.74 to 0.9; it
  is now 0.97 through its middle, so nothing of the plate reads through the level's name.
- **A skip that could strand the opening.** If the opening ends (a held skip) while the scene
  change into it is still running, `GameFlow.go` refuses the hand-over and nothing asks again: the
  opening stays up for good. It showed three times running in the other session's in-progress
  build, where the skip is offered earlier (my flow runs reached its server by mistake; see the
  session report). `GameFlow` now remembers an opening that ended early and `start()` hands over
  once the first change is done. **Not proven on the early path:** on this branch the skip is
  offered after that change has finished, and the flow run that would have exercised the rest was
  stopped by the machine running out of memory after 19 passing checks (the ordinary hand-over
  among them). It was a commit of its own here (`0584e91`) and is reverted on this branch: the other
  session took the same change into `feat/whole-ship` (D-52), where the plain flow test passes
  with it, the held skip included [sourced: that session's message, 2026-12-10].

**Verified** (this branch's build, 2026-12-10; counts are checks passed of checks run).
`npx tsc --noEmit` clean and `npm run build` clean. `node tools/test-aft-check.mjs` 39 of 39 (new;
each check is a sentence above). `node tools/test-endings.mjs` 43 of 43 (the allowance, and that
no other ending moves). `node tools/collision-check.mjs` 74 of 74 (each of the four can be stood
at with the Turret Bay still shut). `test-levels` 38 of 38, `test-title` 55 of 55,
`test-resilience` 8 of 8, `smoke` 6 of 6, `stress_tests/run.mjs` 3 scripts of 3, and without a
browser `test-relink` 87, `test-bypass` 89, `test-clearance` 63, `test-hidden` 31, all passing.
The browser runs were on the build before the skip change above; the stress run before the
band's last change (CSS only).

**Open.**
- **The whole-run flow test and its `--timing` have not finished on this branch.** One flow run
  passed its first 19 checks and was stopped by the machine (low memory, with the other session's
  performance sweeps running). Run `node tools/test-wake-flow.mjs <url>` (the URL is an argument,
  not `BASE_URL`) before this is merged anywhere.
- The run's length and the first walk are the other session's work on `feat/whole-ship`
  (D-52); nothing here changes either.
- Not played by a person. Whether one forgiven mistake is the right size of reward is a guess
  until someone plays for it; it is one number in `tuning.ts`.
- This branch and `feat/whole-ship`'s uncommitted work both touch `tuning.ts`, `strings.ts`,
  `WakeDirector.ts` and `GameFlow.ts`; they have not been put together or tested together.

**To undo:** revert this branch's commits; the flags are ignored by a build without them.

### D-52 · CHANGE · Final readiness pass: the run inside 4:30, mashed sparks open nothing, the Performance tier's regrouping measured and kept off this branch — *Done 2026-12-10 on branch feat/whole-ship (not merged, not pushed, not deployed), reversible*

The brief ("Final competition readiness pass") named three things left open by D-50: the scripted
run was 4:46 against 3:30 to 4:30, five Performance-tier views were over the draw budget, and one
stress check failed by luck. (D-51 is the other session's entry, on `feat/whole-ship-ux`; that
branch is not merged here.)

**1. Run length: 4:46 → 4:23.** `node tools/test-wake-flow.mjs --timing`, run alone on the final
build: 262.8 s after the title, every check passed [sourced: that run, 2026-12-10]. The test's
player (3.5 s to read a line, 38 s for Relink, 25 and 30 s for the two locks, 40 s for Clearance)
and its limits are unchanged; only the game got shorter. Nothing a player does or reads was
taken out.

| Lap | D-50 (s) | Now (s) | What changed |
|---|---|---|---|
| The opening | 31.3 | 24.0 | Its clock starts on the first frame (it used to hold the first shot until the ship behind it had finished building: about 9 s of a still picture on the dev PC). The beats after the white sky are about a fifth quicker, and a line is up for 2 s + 0.28 s a word (was 2.5 + 0.35). 24.1 s of picture → 20.5 s. |
| Waking | 11.9 | 10.4 | The wake is 8.5 s (was 10): the same beats, each a little shorter. |
| The walk to Electrical | 22.9 | 20.8 | Walking speed 3.2 → 3.8 m/s. |
| Relink | 40.6 | 40.4 | The solved panel closes after 0.9 s (was 1.2). |
| The lights return | 4.3 | 3.4 | The flicker, the status column and the silence before them are shorter. |
| To the Turret Bay door | 10.1 | 9.3 | Walking speed. |
| Bypass, Turret Bay | 33.1 | 32.7 | Solved panel 0.9 s. |
| The doors open | 2.4 | 1.0 | Both leaves open together after 1.1 s (was 2.4); a door takes 1.0 s (was 1.2). |
| The gunner's seat | 8.0 | 7.2 | The glide into the seat is 1.3 s (was 1.8). |
| Clearance | 43.5 | 42.6 | The "clear" hold is 1.3 s (was 1.8); standing up 1.2 s (was 1.6). |
| To the Bridge door | 10.6 | 10.1 | Walking speed. |
| Bypass, Bridge | 36.6 | 36.1 | Solved panel 0.9 s. |
| The Bridge door opens | 2.0 | 1.0 | Door 1.0 s. |
| The pilot's seat | 7.5 | 6.8 | Walking speed; seat glide 1.3 s. |
| The pull-out | 15.9 | 11.5 | Hold 1.0 s (1.5), push 1.7 s (2), arc 4.6 s (5.5), departure 2.6 s (5). |
| The end card | 3.5 | 3.3 | |
| **Total** | **285.7** | **262.8** | |

[sourced: the two `--timing` runs, 2026-12-09 and 2026-12-10.] The four walks are now 12.4, 5.1,
5.4 and 3.0 s (limit 15 s each).
- **Two earlier decisions are changed by this, and the team should look at both.** The opening
  was set at 24.1 s for reading time (`src/galaxy/INTRO_DESIGN.md`); the longest line, ten words,
  is now up for 4.8 s, not 6. The wake was 10 s (D-44). If either reads as rushed to a person,
  the numbers are in `LINES`/`TIMELINE` (IntroScene.ts) and `WAKE` (tuning.ts), and there are
  7 s of room under 4:30 to give back.
- **The opening no longer waits for the ship.** The ship is still built behind it in paced
  pieces; the first five seconds are a slow drift and one line, and the clock only waits (at
  5.0 s) if the build is still going then. What is left at the end finishes behind the
  handover's loading bar.
- **A bug this made, found by the other session and fixed here:** with the clock running from
  the first frame, the skip could be held while the scene was still being uncovered; the
  hand-over was refused ("a transition is already running") and the opening never ended.
  `GameFlow` now remembers that the opening ended early and goes aboard as soon as the uncover
  is done (`introEndedEarly`).
- **The flow test's wake check** follows the new length (between 8 and 9.5 s of game time; it was
  "at least 9.5" of a 10 s wake). That is the same check at the new number, not a looser one.
- **The timed run must be alone on the machine.** One run of these same settings came out at
  273.7 s while a type-check and another session's browser tests were running; it is not counted.

**2. The Turret Bay lock and mashed keys.**
- **What was wrong.** The stress test mashes keys at the lock and expects it to stay shut. Door
  A's live wire is key 1, and three sparks a tenth of a second apart fit inside one pass of the
  green band: a model of the rules opened door A in 45 to 72 % of 2,000 mashed starts, depending
  on the pace [sourced: the rules model run this session, 2026-12-10]. So the test was right and
  the lock was wrong: it could be opened without playing it.
- **The rule added.** A spark made less than 0.3 s after the last one does nothing (the box says
  "Too fast. One spark at a time.") and starts the wait again (`BYPASS.RECHARGE`, `rules.ts`).
  Of any burst of sparks, one at most counts. Every other rule of the lock is as it was; nothing
  about what counts as a good spark was loosened.
- **Proof, in `node tools/test-bypass.mjs`** (all passed, 2026-12-10): for each door, keys mashed
  for 30 s from every start of the needle and at every pace from one a frame to just inside the
  recharge, with both stats: 5,040 runs, none opened, the bolt never past its first notch; and
  300 seeded runs of random keys, 30 s each: none opened.
- **What a median player loses:** nothing measured. The timed run's player sparks once a pass;
  the two locks took 32.7 and 36.1 s (33.1 and 36.6 before).
- **Still true, and meant:** sparks more than 0.3 s apart are the game being played. Someone
  pressing at random at that pace can still land three good ones by luck; that is a slow guess,
  not a mash, and the stability gauge punishes the misses.
- **The stress test** (`stress_tests/s02-input.mjs`) now also checks that a mash moves the bolt
  one notch at most; six browser runs, all passed (see "Verified").

**3. The Performance tier: budgets met on a side branch, at a cost in slow frames; this branch is unchanged (18 of 23).**
- **What was built** (Performance tier only; Quality and Balanced never run it): materials that
  draw the same are shared across the whole ship; meshes that do not move and share a material
  are drawn from one three.js `BatchedMesh` each (34 batches, 925 pieces); the Watch Room's heavy
  meshes are cut into 4 m squares so that only the squares seen through a doorway are drawn; the
  doorway culling passes on which bearings each room is seen through; and parts of the Watch
  Room smaller than 4 cm become boxes. Nothing is removed from any room.
- **What it does to the counts:** all 23 views inside 150 draw calls and 150k triangles
  [sourced: `tools/perf-wake.mjs --tiers=low`, 2026-12-10, table in `docs/PERF_LOG.md`]. The
  five that were over: Watch Room 179k → 108k and 172k → 110k triangles, its passage 170 → 148
  calls, entering the Commons 184 → 150 calls (exactly the budget), the middle of the Commons
  171 → 84. Pictures with it on and off differ by no more than two pictures of the same build do
  (six views compared).
- **What a draw call means here.** A batch is one call to three.js and to WebGL, but the
  graphics driver still draws each visible piece (Chrome on Windows turns the one call back into
  a loop). In a turn in the Watch Room the driver draws 126 to 131 pieces a frame inside the
  batches at the median and 189 at most, on top of the calls left outside them: more for the
  driver than the 119 calls without the regrouping, not fewer. The count goes down; the work
  does not.
- **What it does to frame time** (6× throttle, same machine, same hour, the two builds
  alternated, five views twice each): the slowest 5 % of frames are slower in the Watch Room
  (29 ms → 50 to 86 ms), on the Bridge (28 to 29 → 41 to 50) and in the fore corridor (37 →
  40 to 58), and no different on entering the Commons or in the Watch Room's passage (both
  noisy, 36 to 100 ms either way). The median frame moves between 17 and 48 ms from run to run
  in both builds and shows no clear difference. A processor profile of a turn in the Watch
  Room: 333 frames in 8 s with the regrouping, 469 without. Four attempts to remove that cost
  (no per-piece view test inside three.js, one pass for all batches, separate materials for
  batches, doorway culling only) did not.
- **The whole sweep, both builds, taken in turn the same evening** (all 23 views; table in
  `docs/PERF_LOG.md`): the regrouping's slowest 5 % of frames are slower by more than 5 ms in 13
  views, faster by more than 5 ms in 2, and within 5 ms in 8; p95 meets the 33 ms target in 8
  views without it and 3 with it. The corridors show it both times it was measured (the fore
  corridor 29 → 61 ms). The Watch Room itself did not repeat (38 ms without, 35 with), and the
  median is about 17 ms on both in most views. The decision below rests on this sweep.
- **Decision:** the budget stands in for frame time on a weak laptop, and the one stand-in
  available says the weakest tier's worst frames get worse. That is not something to put in
  front of testers the day before. The work is on the local branch `perf/low-regroup` (one commit
  on top of this branch), type-checked, built and swept, **not** played through on the
  Performance tier. If the team's school laptop shows it helps, `git merge perf/low-regroup`
  brings it in; if the budget is what is judged, the same.
- **So on this branch the Performance tier is as D-50 left it:** 18 of 23 views inside the
  budget, the five with the Watch Room in view over it.

**Verified** (2026-12-10, production build served by `vite preview`, this branch's final code;
every browser test run one at a time, and everything in this list run twice, the second time
that evening after the team asked for the runs a memory shortage had stopped):
`npx tsc --noEmit` clean; `npm run build` OK; `test-wake-flow.mjs --timing`, alone: all passed,
262.8 s and 262.6 s; `test-wake-flow.mjs`, `test-bypass.mjs`, `test-relink.mjs`,
`test-clearance.mjs`, `smoke.mjs` (6 of 6), `test-title.mjs`, `test-hidden.mjs`,
`test-levels.mjs`, `test-endings.mjs`: all passed; `collision-check.mjs`: all passed (walks
11.7, 5.3, 5.2 and 2.7 s at 3.8 m/s).
- **Stress:** `node stress_tests/run.mjs`: all 3 scenarios passed. `s02-input`, which holds the
  mash check, run six times in all: 34 of 34 checks each time, and the mash left the bolt at 0
  notches with the lock shut every time (it failed about one run in ten before the rule).
- **Performance, all three tiers, all 23 views** (`docs/PERF_LOG.md`, 2026-12-10): Quality 23 of
  23 inside 350 calls and 300k triangles (closest 347 calls); Balanced 23 of 23 inside the same
  (334); Performance 18 of 23 inside 150 and 150k on this branch, 23 of 23 on
  `perf/low-regroup`. The side branch does not change Quality (five views, both builds: the
  same calls, triangles and programs).
- **The last shot** (`tools/capture-outro.mjs`, all four endings; stills in
  `docs/screens/outro-2026-12-10/`): looked at. The cut outside, the turn, the wide shot with the
  status readout, the ship leaving (or adrift and dark, for the stranded ending) and the end
  card are all there and in order; no one-frame flash in any of the four; one frame of 50 to
  67 ms just after the cut on two endings. What the shorter shot costs: the status readout is
  up for 5 s before the fade (8.3 s before), and the ship is watched leaving for 2.6 s (5 s).
  The tool's last two stills (7.5 and 9.5 s) now land on the fade and the end card, since the
  shot ends at 7.2 s.

**Open.**
- The opening and the wake at their new lengths have not been seen by a person.
- The other session's `feat/whole-ship-ux` (D-51) is not merged with this and the two have not
  been tested together; both change `GameFlow.ts`.
- Nothing here has been played by a person or run on a school laptop. No lint step exists.
- **To undo:** each part is its own commit on `feat/whole-ship`.

### D-53 · CHANGE · One branch: D-51 and D-52 merged with master's two-step tutorial; the controls panel clear of the Bypass diagram; the opening's skip tested seven ways — *Done 2026-12-11 on branch integration/whole-ship-final (not pushed, not merged to master, not deployed)*

The brief ("Final competition readiness mission") asked for the two whole-ship branches to become
one, tested together, and looked at as a judge would. `origin/master` had also moved overnight: a
teammate's `7a5469e` takes the tutorial's third card out and gives the title ship a new tumble
into the black hole. So three lines were put together, on a new branch in its own worktree;
`feat/whole-ship`, `feat/whole-ship-ux` and `master` were not moved.

**1. The merges.**

| Step | Commit | Conflicts | How each was settled |
|---|---|---|---|
| `feat/whole-ship-ux` (D-51, `0631ef3`) into `feat/whole-ship` (D-52, `4ef414b`) | `28bac5a` | `DECISIONS.md`, `docs/CHANGELOG_FOR_TEAM.md`: both branches had added an entry in the same place | Both entries kept (D-51 then D-52). The code merged by itself in `strings.ts`, `tuning.ts`, `GameFlow.ts`, `WakeDirector.ts`. |
| `origin/master` (`7a5469e`, with `8a1f6a9` and `dfac0c7` under it) into that | `7567f31` | `strings.ts`, `tuning.ts`, `WakeDirector.ts`, `tools/test-wake-flow.mjs`, the controls doc: all where the arrow card was | The card goes, as on master: its two strings, `TUTORIAL.ARROW_*`, and in `WakeDirector` the camera and target passed to `Tutorial`, with `pointedAt()` and `wayPoint`, which only that card used. Kept from the whole-ship side: every D-52 timing (walking 3.8 m/s, the wake's beats, `OUTRO_DEPART` 2.6, `BYPASS.RECHARGE` 0.3), and `teach(then)`, so Level 1's card still follows the tutorial's last prompt. `tutorial.css` keeps `--ink-bright` where master has `#fff`. The flow test takes master's two-step checks. |

After the second merge the tour script and the controls doc's generator say "two prompts", and the
tour's third tutorial picture is deleted. Nothing from `perf/low-regroup` is in (the user said to
leave it out, D-52).

**2. Found by looking, and fixed: the controls panel covered the answer to Bypass.** At 1280 × 720
(a 1920 × 1080 laptop at 150 % scaling) the controls panel sat under the hidden objective strip
and across the first row of the wiring diagram on the Bypass box's cover, on both doors. The
diagram is the answer to the puzzle. With a puzzle open the panel now takes the strip's place at
the top of the column, and ORION's caption is centred in the room between the panel and the sound
button. Measured with the three longest lines ORION can say over a puzzle, at 1280 × 720,
1366 × 768 and 1024 × 768: the caption touches neither the panel, its tab nor the sound button,
and the panel touches no part of the diagram [sourced: a scratch probe, 2026-12-11]. The flow
test now checks both at each Bypass box; the two diagram checks fail on the stylesheet as it was.

**3. The opening's skip (the blocker D-52 fixed) has its own test.** `tools/test-opening-skip.mjs`
starts a new game seven times and ends each aboard at the wake: the skip held from the moment it
is offered; held while the opening is still being uncovered (the dropped hand-over D-52 fixed,
forced by slowing the page's animations: the test records that a transition was running at the
hold); held from before it is offered, then pressed again; tapped three times, then left to play
to its own end; let go and held again; held late with Enter; held with the mouse. 15 checks.

**4. What ran, all on the final build** (`c0571c8`'s code; dev PC, RTX 4060, installed Chrome
driven by Playwright, one browser at a time, served by `vite preview` on port 4192)
[sourced: the runs of 2026-12-11, logs kept in the session's scratch folder]:

| Check | Result |
|---|---|
| `tsc --noEmit` | no errors |
| `npm run build` | built |
| `test-wake-flow.mjs` (the whole game, three levels) | 109 passed, 0 failed |
| `test-wake-flow.mjs --timing` (run alone) | 100 passed, 0 failed; **261.2 s (4:21)** after the title; walks 12.6, 5.2, 5.5 and 3.2 s |
| `test-opening-skip.mjs` | 15 passed |
| `test-aft-check.mjs` | 39 passed |
| `test-levels.mjs` | 38 passed |
| `collision-check.mjs` | 74 passed |
| `test-title.mjs` | 55 passed |
| `test-resilience.mjs` | 8 passed |
| `smoke.mjs` | 6 passed |
| `stress_tests/run.mjs` | 3 scenarios of 3 |
| `test-endings`, `test-relink`, `test-bypass`, `test-clearance`, `test-hidden` | 43, 87, 101, 63, 31 passed |

The run is 4:21 with the arrow card gone; D-52 measured 4:23 with it.

**5. Performance on the combined build** (`perf-wake.mjs --seconds=4`, all 23 views; tables in
docs/PERF_LOG.md):
- **Performance tier, processor slowed 6×:** triangles at the peak are the same as D-52's table
  in all 23 views and draw calls within 2; the same five views are over 150 calls or 150k
  triangles (the Watch Room dark and lit, its passage, entering the Commons, the middle of the
  Commons). 11 views had a p95 over 33 ms this run (15 in D-52's sweep of the same code path;
  these throttled runs vary from one to the next). The aft check adds nothing drawn.
- **Quality tier:** all 23 inside 350 calls and 300k triangles (the most: 347 calls and 208k in
  the middle of the Commons). p95 was 19.3 to 24.5 ms against the 17 ms target, with a 16.7 ms
  median in every view.
- The Balanced tier was not swept again; D-52's sweep of it stands for the same drawing code.

**6. Looked at and left alone** (each needs a person's decision, or is not a fault a player can reach):
- **The credits and the README say "TSA team #___".** The number is not in the repository.
- **Four of the six skills on the character sheet read "Nothing aboard asks for it yet."** Only
  Engineering and Perception change a puzzle. It is honest, and a judge reading the sheet will
  see it.
- **The title takes 1.5 to 5.0 s to appear** on a fresh load on the dev PC (four loads); the menu
  is inert until then. The first retake of the tour's pictures clicked during that wait and showed
  a blank title and a cropped menu: the script's fault (it now waits), not something a click can do.
- **Space held from before the skip is offered does nothing** until it is let go and pressed
  again: the hint counts a fresh press, not a held one. The opening still plays through.
- With the mouse free, the "Click to look around" pill and ORION's caption share the foot of the
  screen. In play the mouse is captured and the pill is not there.

**Open.**
- **No person has played this build**, and it has not run on a school laptop. docs/PLAYTEST_REPORT.md
  has the procedure for a first-time player.
- Five Performance-tier views are over the count budget, as in D-50 and D-52. `perf/low-regroup`
  brings all 23 inside and made the worst frames slower in 13; whether to take it is the user's call.
- `feat/whole-ship` still points at `4ef414b`. This branch contains it, so it can be moved here
  with a fast-forward when the user says so.
- **To undo:** the two merges and each fix are their own commits on `integration/whole-ship-final`.

### D-54 · CHANGE · Completion pass: every Performance-tier view inside its draw budget by a real merge, a lock that tapping without looking seldom opens, two interface fixes — *Done 2026-12-13 on branch integration/whole-ship-final; pushed to origin, and the local `feat/whole-ship` (which has no branch on origin) fast-forwarded to it; not merged to master, not deployed*

The brief ("Final competition-ready completion") asked for the known issues to be fixed rather
than written down, the whole build tested, and the result pushed. Started from `ce4b3f0` (D-53),
checked to contain `4ef414b`, `0631ef3` and `7a5469e` and not `750156f`.

**1. The Performance tier: all 23 views inside both count budgets (five were over).**
- **Why they were over** [sourced: a per-frame list of draws on `ce4b3f0`, 2026-12-12]. The Watch
  Room is one group of about 132 draw calls, 127 materials and 142k triangles, and all of it was
  drawn whenever any of it showed through its doorway (entering the Commons: 186 calls, 184k
  triangles). The rest of the ship is built from about 14 kit materials, and every zone drew its
  own copy of each (the Commons' middle: 171 calls over seven zones).
- **Why `perf/low-regroup` met the budget and had worse slow frames** (D-52). It put each
  material's pieces in a three.js BatchedMesh. That is counted as one call, but the graphics driver
  still draws the pieces one after another, with a lookup per piece, and it added 20 shader
  variants. A processor profile at the 6× throttle shows where a frame goes: entering the Commons
  facing the Watch Room, 21.2 ms a frame, of which 15.3 ms is drawing, 8.2 ms of that choosing each
  draw's program and 4.5 ms sending its settings [sourced: Chrome CPU profile of an unminified
  build, 2026-12-12]. The cost is per real draw, and the regrouping did not remove real draws.
- **What is built instead** (`src/ship/interior/lowMerge.ts`, Performance tier only). Materials
  that draw alike are shared across the whole ship. Every static, opaque mesh of one material,
  from every zone, becomes one mesh with its vertices already in place. Its triangle list is kept
  part by part (a part is one source mesh, or a 4 m square of a mesh over 1,500 triangles): 32
  merged meshes of about 900 parts. Each frame the parts in view are found, by the window ZoneSight
  already works out for each zone and by the camera's view, and when that set changes the list
  sent to the graphics card is rewritten with those parts only. So: one real draw per material, of
  only the triangles in view. Transparent things are not merged (their order matters). What is
  left of the Watch Room (things that move, one-off things) is taken off the camera's layer thing
  by thing when out of view. From the side branch: the Watch Room's parts of 4 cm or less drawn as
  boxes (`lowDetail.ts`). The helm's throttle went from ten draw calls to four on every tier
  (its rails, its arm and grip, and its four pod lamps are one mesh each; the lamps read their
  glow from a 4 × 1 texture, so each still lights by itself).
- **Result** [sourced: `tools/perf-wake.mjs`, 2026-12-13, table in docs/PERF_LOG.md]. Worst view
  for calls: the Watch Room passage, 147 of 150 (was 172). Worst for triangles: entering the
  Commons, 140k of 150k (was 185k). No view is over either budget.
- **Nothing drawn changes, and a test holds it to that.** `tools/test-low-merge.mjs` draws 3,168
  views twice in the same instant (22 spots, 24 bearings, 3 tilts, both ways of reaching the
  tier), as played and with every zone in sight drawn whole, and compares the pixels. The first
  runs found real faults, now fixed: a door frame or beam that touches its zone's wall shows beside
  the doorway and was being left out (100 to 1,400 pixels); the doorway's hole is a few centimetres
  wider than its plan. What is left is 0 to 3 pixels in a view, where the room behind shows
  through a hairline gap between two wall panels; the test allows 4 and says why.
- **Found by the collision test, and fixed.** The Watch Room's decks were among the things taken
  off the camera's layer when out of view, and the ray that finds the player's feet reads that
  layer: from elsewhere in the ship the Watch Room had no deck to stand on. Decks are never taken
  off it.
- **Tried and dropped.** Working out each fixed object's place once instead of every frame (1.5 ms
  of the 21.2 at 6×). The broad version stopped the stars beyond the window turning; the safe
  version covered 25 objects of 1,450. Not worth its risk.
- **Costs.** 0.26 s more to build the ship on this tier, and 0.24 s when the start-up benchmark
  brings a ship built for Quality down to it (was 0.003 s), behind the loading cover in both cases;
  the 21 s of warming that follows is unchanged [sourced: a timing probe, dev PC, 2026-12-13].
- **Frame times are not confirmed on this build.** Every timed reading this pass was taken with
  another program, a game, running on the same graphics card (not ours to close), and it moved the
  numbers more than the change did: the gunner's seat, at 25 calls, read p95 26.8 ms. On the four
  Watch Room views the unchanged build and this one, measured back to back under that load, read
  p95 38.9, 38.8, 41.5, 50.5 ms against 40.8, 34.5, 37.6, 35.4 ms. An earlier sweep the same day,
  in a quieter hour and before the culling fixes, had 20 of 23 views at p95 23.4 ms or under. So:
  the counts are met; the 33 ms target at 6× is neither shown met nor shown missed. All of it is
  a simulation on the dev PC; no school laptop has run this build.
- **The benchmark was measuring the dark views at the wrong moment.** The engine's background
  lighting upgrade starts 4 s after a scene arrives, and the Performance tier holds 30 fps while it
  runs. `perf-wake` waited for it to end but not for it to begin, so views reached in under 4 s
  were timed during it. It now waits for both.
- **Seen with the corrected benchmark, not caused here, not fixed:** on Balanced and Quality the
  Commons' middle peaks at 352 to 366 calls against 350 in some frames (329 in others); the
  unchanged build reads 356 to 357 with the same tool. Those tiers draw as they did.

**2. Bypass: tapping Spark without looking no longer opens the lock more often than not.**
- **What was wrong** [sourced: a model of the shipped rules, 2,000 seeded runs a case,
  2026-12-12]. With the feed on the lock's wire, sparks at moments that have nothing to do with the
  needle (0.3 to 1.5 s apart) opened door A in 62 to 81 % of one-minute tries and door B in 40 to
  67 %. A miss only cost one notch, the bolt could not go below zero, and four misses in a row
  widened the green arc.
- **The rule added** (`rules.ts`; `BYPASS.NEAR_MISS`, `TRIP`, `TRIP_MAX`). A spark with the needle
  more than 0.2 s of its travel from the green trips the bus: the bolt falls right back and no
  spark counts for 2 s, doubling with each trip since the last good spark, up to 8 s. A miss
  nearer than that is the slip of one notch it always was. A trip also starts the run of misses
  that eases the box off again: the box eases off for someone who is trying. The box says "Bus
  tripped. Let it settle, then spark in the green.", and the needle and the Spark button fade until
  a spark counts again. The bolt's coach mark now ends "A wild one trips the bus."
- **After** [sourced: `node tools/test-bypass.mjs`, 2026-12-13]: door A 16 and 26 % (Engineering
  1 and 2), door B 9 and 17 %. The test fails above one try in three.
- **What a player who watches the needle pays:** nothing measured. Sparking within about 0.08 s of
  the green's middle: always opens, median 2.8 to 3.3 s, 2 trips in 2,000 runs. The timed run's two
  locks are unchanged in the flow test.
- **Not chosen:** a miss that empties the bolt (it halves the luck and hurts everyone who slips);
  a longer wait (3 to 12 s takes door A to 10 to 17 % and makes a poor-timing player's median 2 s
  longer); a needle that jumps after each good spark (it changes door A, the teaching door).
- **Still true:** someone who taps steadily at close to the needle's own tempo (about 1.0 to 1.2 s
  on door A) is in time with it whether they look or not, and usually opens it (72 to 85 % in the
  model). A player whose timing is off by 0.18 s or more is tripped about once a lock and takes a
  few seconds longer (model medians 10.9 against 9.3 s on door A, 19.3 against 14.8 s on door B).

**3. Two things on the screen.**
- **ORION's "Take the seat" over the last shot.** The Bridge's entry line waited for the first
  frame on the Bridge. The ending shortcuts put the player straight into the seat, so it came
  after the ending's own line, replaced it, and stayed up over the ship seen from outside. It is
  not said once the seat is taken. In a played game the line is said at the door and the ending's
  line replaces it at the seat, so only the shortcuts showed it [sourced: `tools/capture-outro.mjs`
  stills of all four endings, looked at, 2026-12-13].
- **"Click to look around" under a caption.** The two shared one strip at the foot of the screen
  (ORION's first lines, before the first click). The prompt now stands above a caption while one
  is up; measured clear of the caption and of the interact prompt at 1366 × 768 and 1024 × 600.

**4. Looked at and left as they are.** The controls panel is clear of the Bypass diagram (D-53's
fix, seen again in this pass's pictures). The four endings and their end cards play and read
correctly in stills at nine moments each, with no one-frame brightness jump in 580 frames a shot.
The collision check, the opening's skip and the tutorial pass their tests (below).

**5. One test was failing for a reason of its own.** `tools/test-opening-skip.mjs`, "held while the
opening is still being uncovered", failed in about half its runs, on this build and on `ce4b3f0`
alike. It slowed every animation on the page through the debugger so that the hold fell inside the
uncovering; putting the rate back left the cover's animation six minutes before its own start in
some runs, so the cover never lifted. The game was not stuck: with the animation's own rate
slowed instead, the case passes every time, and it still asserts the same thing.

**Verified** (dev PC, production build, one browser at a time; code at `0d4f06e`, this entry's
commit adds only documents and the test repair above).

| Check | Result |
|---|---|
| `npx tsc --noEmit -p .`, `npm run build` | clean, built |
| `test-wake-flow.mjs` on the default tier, `--tier low`, `--tier medium`, `--tier high` | 109 passed each |
| `test-wake-flow.mjs --timing` (at `cba7558`; the commit after it changes one sentence of a coach mark) | 100 passed; **261.5 s (4:21)** from the title to the end card |
| `test-bypass.mjs` | 129 passed (28 new) |
| `test-relink.mjs`, `test-clearance.mjs`, `test-endings.mjs`, `test-hidden.mjs` | 87, 63, 43, 31 passed |
| `test-low-merge.mjs` (new) | 48 passed; most pixels differing in any view: 3 |
| `test-opening-skip.mjs` | 15 passed, twice |
| `test-levels.mjs`, `collision-check.mjs`, `test-aft-check.mjs` | 38, 74, 39 passed |
| `test-title.mjs`, `test-resilience.mjs`, `smoke.mjs` | 55, 8, 6 passed |
| `stress_tests/run.mjs` | 3 of 3 scenarios |
| `perf-wake.mjs`, 23 views, all three tiers (at `cba7558`) | Performance: 23 of 23 inside both count budgets. Balanced and Quality: counts as before, one view at the edge (above). Frame times: see above |

**Remaining.**
- No person has played this build and no school laptop has run it; every performance number is
  the dev PC with Chrome's 6× processor throttle.
- The Performance tier's frame-time target is unconfirmed on this build (another program was on
  the graphics card all pass). To settle it: `node tools/perf-wake.mjs --tiers=low --seconds=4`
  with nothing else running.
- Two Performance views have little room: the Watch Room passage (147 of 150 calls) and entering
  the Commons (145). The Watch Room's remaining 105 or so draws are 105 different materials, most
  with a painted texture of their own; merging those needs a texture atlas for tiled surfaces.
- Balanced and Quality: the Commons' middle is at 352 to 366 calls against 350 in some frames.
- The credits and README still say "TSA team #___"; the number is not in the repository.
- `master` and the live sites are not touched. Production is still the one-cabin game.
- **To undo:** each part is its own commit (`76afb4d` the merge, `8b1fdde` and `0d4f06e` the
  lock, `cba7558` the two interface fixes). The lock's rule alone: set `BYPASS.NEAR_MISS` to
  `Infinity` in `src/content/tuning.ts`.

---

### D-55 · ADD · OFF-WATCH: the crew's arcade cabinet in the Commons' cafeteria, with three original games — *Done 2026-12-16 on branch claude/wonderful-heisenberg-vtqgwd; pushed 2026-12-22 and merged into `master` (a fast-forward from `79c6f02`), so Vercel's production site has it; GitHub Pages not redeployed; reversible*

The brief (`KETHRA_ARCADE_PROMPT.md`, given in chat, its images "references you may use or not")
asked for one optional arcade cabinet aboard, a first-person move into its screen, a menu, three
original games and a high-score table carrying a quiet clue. Asked in chat while it was being
built: "the arcade should be placed somewhere in the cafeteria".

**Where it stands.** The Commons' cafeteria half, on the starboard wall between the Survey door and
the water station, facing the mess tables (`ARCADE` in `shipLayout.ts`: x −1.75, z 28.2). The brief
asked for "near the galley"; every stretch of wall touching the galley is either the galley's own
counters or the open ends of its serving aisle, so this is the nearest wall that blocks nothing: 2 m
of open deck in front, off the routes every level walks (the nearest, Watch Room passage to
Electrical, passes 12 m away). The fire extinguisher that hung there moved 3.8 m aft along the same
wall (z 28.4 to 32.2), between the water station and the galley counter.

**The cabinet** (`src/ship/zones/arcadeCabinet.ts`). 1.96 m tall on a bolted plinth, 0.75 m wide,
0.84 m deep at the control deck, screen middle 1.45 m off the deck, set in a niche of two pilasters
and a header with a conduit into it. The body is one extrusion of an arcade side profile in the
zones' own dark steel (it batches with the Commons'), the side panels kit plate with screw heads, a
hazard-striped kick plate, an ARK LTD · UNIT 7 stencil, a worn deck plate (paint gone where hands
rest), a red-ball stick, four buttons and a 1P start, a CREW ID reader with a status lamp in place of
a coin slot, and the marquee: OFF-WATCH / CREW RECREATION. New materials: the cyan strips, the
screen (a live 480 × 300 canvas), its glass, the marquee and the buttons' plastic. No light was
added; the strips glow by emissive and the glow pass. Dark and silent in the blackout (no prompt, E
does nothing); when the ship reaches full power the strips come up over 0.7 s and the tube opens
from a line into the attract mode.

**Decisions to check.**
- **Screen 16:10, 480 × 300 logical pixels**, drawn in whole pixels with smoothing off and scaled
  nearest-neighbour (the brief's example was 960 × 600; half of it keeps a 5 × 7 pixel font readable
  across the room and makes the canvas upload trivial).
- **The tube's power-on line is drawn on the screen at the start of the move**, where a player can see
  the machine wake, and the hand-off itself is a 150 ms cross-fade with a faint flare (only if the
  flash guard allows one; none under reduced motion). Leaving: the picture collapses to a line, then a
  dot, as the camera backs away.
- **The camera stops 30 cm from the glass at 62° and any 16:9 window**: `fitDistance` in
  `session/fit.ts`, d = max(h / (2 tan(fov/2)), w / (2 tan(fov/2) · aspect)) × 1.03, which leaves 3 %
  of bezel on the limiting side. On windows wider than 16:10 the cabinet's own bezel shows either side
  (pillarboxed); the page element is put exactly over the screen's projected rectangle.
- **Esc during the move in** is remembered and the visit turns straight round once the screen is up.
- **Initials are asked for whenever a score makes a top five.** HULL BREAKER's and CARGO SHIFT's
  tables have room (three and two crew scores), so any finished run makes them. CARGO SHIFT keeps one
  entry for the player, raised in place as stars are earned; the initials are asked for only the
  first time.
- **A player's score is stamped "D24 · hh:mm"** (Day 24, the day after the event, at the clock's time).
- **The scores are the machine's, not the playthrough's**: saved under their own key
  (`kethra_arcade_v1`, through `SaveSystem.readArcade`/`writeArcade`, safe when storage is blocked),
  so a new game keeps them.
- **The clue.** SVL is the survey lead (the player, LORE.md). SVL's PERIMETER run at 02:09 on Day 23,
  five minutes before the doors were locked, is first in the table and on the attract mode twice a
  round. Nothing explains it.
- **CARGO SHIFT's lift catches only the PRIORITY crate**; plain crates slide over it as over deck.
  Holds unlock in order; stars are 3 at the fewest moves, 2 within three more, 1 otherwise.
- **The eight holds were laid out by hand from layouts a solver-guided search turned up**
  (random layouts improved one change at a time towards a longer shortest solution), then chosen for
  a steady climb: 3, 4, 6, 7, 9, 11, 13 and 15 moves, each re-solved by the unit test.
- **PERIMETER: debris reaching a broken segment damages the nearest whole one beside it** (the brief
  leaves it open), so a breach spreads rather than being safe. Holding fire keeps firing at the
  0.18 s rate. Kits come every 38 to 52 s after the first at 35 s.
- **HULL BREAKER**: the bounce leaves the sled at up to 62° from straight up at its very end; the
  probe starts at 170 px/s and gains 2.2 px/s a plate to 330; a conduit's chain breaks armoured
  neighbours outright.
- **Mouse in PERIMETER aims the emitter at the pointer**; the keys turn it and take over until the
  mouse moves again.

**Input** (`InputManager`): an arcade context. While it is on, a capture-phase listener on the window
takes every key first and gives it to the arcade alone (Ctrl/⌘ shortcuts and F5, F11, F12 still reach
the browser); mouse buttons and movement do not reach the game; the mouse is never captured. The pause
menu refuses to open in it. Clicks land on a full-window layer over the game and act only inside the
screen. Losing window focus pauses a running game. Leaving restores the context, clears held keys and
owed mouse movement.

**Loading.** The arcade itself (menu, games, sound, the move) is a 53 kB chunk loaded on first E, or
quietly 8 s after the ship has power. The cabinet's builder and the attract mode are their own chunks
too, fetched while the title waits and the ship builds behind its cover. The first download grows by
7.0 kB (the host, the input context, the strings): 1,444.6 kB to 1,451.6 kB, measured from the build
manifest.

**Tests** (all run on this sandbox's software renderer):
| Check | Result |
|---|---|
| `node tools/test-arcade-rules.mjs` (new) | 91 passed: the three games' rules, the eight holds solved with their fewest moves, the score tables and the clue, the screen fill at four window shapes |
| `node tools/test-arcade.mjs` (new) | see the summary in this entry's last table; screenshots in `docs/screens/arcade/` |
| `npx tsc --noEmit -p .`, `npm run build` | clean |
| `test-bypass`, `test-relink`, `test-clearance`, `test-endings`, `test-hidden` | all passed |

**Performance.** No real-time light was added. The attract mode is painted at most ten times a second
and only while the Commons is drawn, within 26 m and inside the view. While a game is up the 3D view
is paused (its last frame stays); the arcade's drawing allocates nothing per frame. Every program
the cabinet needs is compiled with the ship: a whole visit compiles none (the test waits for the
ship's own background upgrade of its lights' shaders to settle, then counts). Draw calls and
triangles for the Commons views with the cabinet are in `docs/PERF_LOG.md` (2026-12-16) against the
same views on the commit before it. Frame times could not be judged here: the software renderer
takes 0.5 to 2 s a frame for the ship with or without the arcade, so "no frame over 50 ms entering or
exiting" needs a real laptop.

**Remaining.**
- The first pushes were refused (`403`) until the Claude GitHub App could reach the repository;
  the branch was pushed on 2026-12-22 and fast-forwarded into `master` for Vercel's production build.
- No frame-time measurement on real hardware (above), and no person has played the games.
- **To undo:** revert the D-55 commits; the cabinet alone is `5e50af9` (and the extinguisher's move
  with it).

### D-56 · ADD · ORION's walking frame: the ship's companion on the deck with the player (DESIGN §10.5) — *Done 2026-12-22 and 23 on branch claude/gifted-knuth-p235ee; merged into `master` on 2026-12-23 at the owner's request in two parts (pull request 2, merge `8fbf20e`; then the rest of its review's fixes), so Vercel's production site has it; reversible*

The brief is §10.5 of `docs/DESIGN.md`, added there word for word by this work: a robotic companion
that is physically present, walks on four articulated slabs, finds its own way, guides when asked
and is never needed. The brief named two reference pictures (a map of a ship's rooms, and a model
of a slab-built robot for how such a body moves). Neither is in the repository, and the frame is
its own design: no borrowed name, lettering, logo or line. ORION was already the ship's voice
(the captions the director puts up through `orionSays`); this gives it a body.

**The body** (`src/ship/orion/body.ts`, `rig.ts`). Four slabs of dark painted steel side by side on
one axle, each 0.2 m wide, 0.26 m deep and 1.56 m tall, the axle 1.26 m off the deck. A slab is a
sleeve that swings about the axle, a leg that slides out of the sleeve, and a flat pad on the leg's
ankle: thirteen rigid pieces. No head, face or hands; what it is doing shows in how it stands, in a
few small lamps (amber, cool white) and in a display the size of a hand. It is one mesh with one
material: one draw call and 800 triangles on every tier. The lamps are not lights: lighting one is
writing a texel of an eight-texel strip that the lamp faces read as emissive.

**The walk** (`gait.ts`). The outer pair of slabs and the inner pair take turns as legs. A pad that
is on the deck is kept as a place in the ship and never worked out again while it stays down; the
body is carried over it, and that leg's angle and length are whatever reaches it from the axle. So
a planted pad cannot slide at any speed or frame rate (the test measures the slip over eleven walks
at 10 to 240 frames a second: 3.7e-15 m at most, which is rounding). The pair in the air comes
forward by how far the body has come, not by the clock. It gathers and sheds speed (`ACCEL` 3,
`DECEL` 3.6 m/s²), turns on the move where the deck it would swing over is clear, and otherwise
stops and turns on the spot.

**The way** (`nav.ts`). Nothing is drawn by hand. Which rooms to go through, and by which openings,
comes from `shipLayout`'s own zones and portals; a shut door is never one of them. How to cross each
room comes from a grid of 0.25 m squares laid over the deck at run time from the player's own
colliders, each square knowing how far it is from the nearest solid thing. A way keeps 0.8 m off
walls and furniture where there is a way that does, 0.56 m where there is not, and goes through a
doorway on its centre line. When a locked door opens the grid is built again. The first few readings
and routes of a session, slow while the browser compiles the code for them, are made behind the
loading cover. The arcade cabinet that master gained while this was being made needed no change
here: its colliders are in the same list.

**What it does** (`mind.ts`). It sleeps through the blackout in the Commons beside Electrical's
doorway, stands up when the ship has full power, comes over once, and after that stands about
nearby. Look at it and press E for its card: **1** Where do I go? (it points and says which way),
**2** Lead me there (it walks ahead, about 4 m in front, stops and looks back when the player drops
7.5 m behind, goes on when they are within 4.5 m, and at the place steps to one side and shows the
thing), **3** Walk with me (it follows, stopping 2.1 m short and to one side). Following or leading,
the card offers Stay here, and there it stays until it is asked for something else. E again puts
the card away. It steps out of the way of a player walking
at it, does not stand about in doorways or where the player stands to use something, and offers a
lead, once for each thing, to a player who has walked 150 m and come no nearer what they are to do
next; what they walk in its company, or about the aft check it asks for, is not counted. Where its
only way on is through the place the player stands, it stops short of them and says so.

**What it says** (`lines.ts`, the `orion.*` strings). Twelve words at most, like the rest of
ORION's. A line that names something is held back until the player has found that thing for
themselves: each is gated on the story's beat or on the rooms the minimap has seen, and the test
holds every line it can say, by every route, against a list of the story's secrets written from the
story and not from those gates. One line at a time, and a choice from its card is answered at once,
in the place of what it was saying. A remark it makes once is counted as said when it has been up
for most of its time, not when it begins; the flag for it goes into the save the story next writes,
and saying it writes none.

**Sound** (`src/audio/orionSounds.ts`). Synthesized like the rest of the game's: a pad coming down,
a servo as a slab lifts or the frame turns, a click at rest, two soft notes as it is hailed or
speaks and a faint hum awake, on the effects bus and placed where the frame stands.

**Joined to the game** (`Orion.ts`, the only file of these that knows the scene). The existing
files it touches, each by a few lines: `InteractionSystem` (a target may now say it `yields`: it is
offered only when nothing else is), `controls.ts` (1, 2, 3 for the card), `GameFlow` (makes and
removes it with the director), `WakeDirector` (its minimap view is readable), `Minimap` and
`SettingsPanel` (four small bars where it stands, and a switch for them), `src/ui/orion.ts`
(`orionSays` returns how long its line is up).

**Decisions to check.**
- **It is not a collider.** The player can walk through it. It keeps out of the way instead, so it
  can never trap anyone in a doorway. A solid companion that the player has to push past was judged
  the worse fault in a game with no jump over it.
- **It stops and turns at a sharp corner** rather than cut it, and takes a rounded corner at
  1.7 m/s. Following a player who doubles back, that costs it time; it does not cost the player any.
- **A player standing in its way it goes round, 1 m off, when there is room; one walking, or with
  no room to pass, it stops 1.3 m short of.** It looks for a way round only when they are in the
  way it would have taken.
- **E on it gives way to every other target**, so with the frame between the player and a door,
  E is the door's.
- **Told to stay, it keeps its offer of help to itself as well**: the offer would walk it across the
  ship to the player. And while the aft check is unfinished, a player aft of the Commons is taken to
  be about it, not lost, for the first 250 m they walk there (twice the round of its four places).
- **A choice from its card is answered at once**, in the middle of whatever it was saying. A remark it
  makes once, cut short so before most of it has been read, it makes in full another time.
- **It has one collar lamp, over its display.** It had two, level and alike, which could be read as a
  pair of eyes, and the brief asks for none.
- **The story's own ORION lines are the frame's too, to look at**: while one is up, wherever it was
  said from, the frame shows the lamps it talks with.
- **While the game has the player's attention** (a puzzle, a seat, a cinematic, a tutorial prompt
  or coach mark, a change of scene, the arcade) it comes to rest, offers nothing and says nothing;
  while another line is up it waits its turn.
- **Far from the eye** (over 14 m) the body is posed twenty times a second, the whole of it
  together, and out of sight not at all.
- **Every line of §10.5 is a row** of `docs/ORION_CHECKLIST.md` (114 rows), with the symbol that
  implements it and the check or picture that proves it; the last check of
  `tools/test-orion.mjs` fails if the two drift apart.
- The brief's "§13" for the budgets is §7 of `docs/DESIGN.md` (Performance tier 150 draw calls and
  150,000 triangles; Quality 350 and 300,000). The branch is the one this session was given, not
  the `feature/orion-companion` the brief suggested.

**Review.** The finished change was reviewed against every line of the spec by a panel set to find
fault: 51 findings, 49 confirmed, one refuted, one left to judgement (the collar lamps, above). The
gravest were fixed before the first merge: the walk swinging into what stood beside it when its way
changed at speed; braking straight on into the status column; walking onto a standing player when
following; a dead stop from walking speed; on/off turning; "That way is locked" said with no door in
the way; a player standing by the thing it led to being walked into.

The rest were fixed after it, each fault in what it does with a check seen to fail first: "Stay
here" not kept to; a player about the aft check, or walking in its company, taken for lost; its card
lost when it was hailed at pace; a remark cut off by its own answer and never made again; waiting in
the mouth of a doorway; a word about sealed doors before the player had tried one; the body drawn
late on coming back into view; pads passing through one another in a turn; a leg asked for more than
its travel; places that could be reached and were said not to be. A dozen findings were about the
tests themselves, which could not fail for what they were named for: a puzzle check that watched a
paused game, lamp checks that read the name of a state, a list of secrets that repeated the rules it
was to hold to account.

The fixes, put together, were then reviewed the same way by four more, each with an angle of its own
(what it does, the walk and the way, its words and the rules, whether the tests tell the truth).
They found faults the fixes had brought or left: a lead asked for by a player in its way dropped as
it began, once a session was a minute old; a choice from its card kept waiting behind its own
remark; a slab raised in silence and lowered before the words came; a turn that wound up and stopped
dead as it came to rest. Those are fixed too, and held to checks.

**Tests** (this sandbox, software renderer):
| Check | Result |
|---|---|
| `node tools/test-orion.mjs` (new) | 259 pass, 0 fail: the walk at four frame rates, the way over the ship's own layout, what it does with a player to mind, what it may say, and that this decision's checklist and its checks agree |
| `tools/test-orion-flow.mjs --software-gl` (new; the real game in a browser, nine sections) | 274 pass, 0 fail |
| `npx tsc --noEmit -p .`, `npm run build` | clean |
| `test-relink`, `test-bypass`, `test-clearance`, `test-endings`, `test-arcade-rules`, `test-hidden` | all passed |
| `smoke`, `test-arcade`, `collision-check`, `test-resilience`, `test-title` | all passed |
| `test-wake-flow` (the whole story, opening to end screen, with the frame aboard), `test-aft-check`, `test-opening-skip` | 108, 38 and 14 pass; one check fails in each, "no console warning", on the software renderer's own messages, as it does without the frame |
| `test-levels` | 37 pass, 1 fail: the room hum it should not hear in the Watch Room is read before this machine has drawn that room. Given two seconds of play it has stopped. The build from before the frame fails the same check |
| `test-low-merge` | its half for the ship built for the Performance tier: 22 pass, 2 fail, two views 1 and 14 pixels over its limit at the size it was run (below), the same two by the same number on the build from before the frame. Its other half was not run to the end |
| `stress_tests` | saves and reduced motion: 58 pass, and the console check as above. The input scene passes its first 8 checks; its fourth page then never gets through loading here, the first three still open and drawing in the same one software renderer. The build from before the frame stops at the same line |

The older browser tests give the game fixed numbers of real seconds, and this machine draws about
one frame of it a second. Those that need it were run, unchanged, with the page's pixel ratio at a
quarter or a tenth: the same page and the same game, in fewer pixels. So were six of the new browser
test's nine sections; the other three, the one that reads the minimap's pixels among them, were run
at full size.

**Performance** (`docs/PERF_LOG.md`, 2026-12-23, against a build of `master` from before it). One
draw call and at most 800 triangles more in a view, on both tiers, and every one of the 19 lit views
inside both budgets with it: the nearest to a limit is the Watch Room passage on the Performance
tier, 148 draw calls of 150, which was 147. Its whole update takes 0.723 ms of a frame on average
while it follows, on a processor slowed 6 times.

**Remaining.**
- Nobody has judged by eye or ear how the walk feels, how it sounds or how its lines read, and
  frame time needs a real GPU: `docs/PLAYTEST_REPORT.md` has a row for it.
- **To undo:** revert the second merge, then `git revert -m 1 8fbf20e`.

### D-57 · CHANGE · One ship: the title screen's is the Wren wherever it is seen from outside; the old freighter hull is out of the game — *Done 2026-12-24 on branch claude/gifted-knuth-p235ee; merged into master the same day (pull request 4); reversible*

The owner asked for it: "a ship model loads in on the loading screen, before you click New Game. [...]
I really like this model and want it to be OUR ship for the entire game. Right now, when you start
playing, you get a different ship that looks bad. Remove that old ship completely and use the loading
screen model as the player's main ship instead." Until now the title and the ending flew one ship
(`galaxy/title/titleShip.ts`, D-37, D-50) and the opening another (`galaxy/shipHull.ts`, a small grey
freighter with a long spine and four engine pods).

**What changed.** Pictured in `docs/screens/one-ship/title-opening-ending.jpg`.
- **The opening** (`galaxy/IntroScene.ts`) builds the title's ship, with the same function. The old hull's
  file is deleted; nothing else in the game used it.
- **It is lit as on the title**, by its own shader in the title's colours: a key and a rim from a star
  behind it, a cool fill from our side. The scene has no lights any more. The white sky floods the hull
  from every side and leaves it under another star, the light changing side while the picture is white.
- **Every beat falls on something this hull has.** Its lamps and boosters run and die; the port beacon
  blinks from its blade tower; amber sweeps its lamps from bow to stern; a faint flame gathers at its
  boosters; a light settles in its bridge; the boosters cough three times. When each happens, the four
  lines, the sounds and the skip are as they were. Its launch tubes, which as built glow with the engines,
  stay dark on emergency power: they face the camera, and their flash hid the coughs. Its exhaust runs on
  a clock of its own, so it burns on while the story waits for the interior to be built.
- **Size, way and camera.** It is flown at 0.72 of its built size, as in the ending: 8.7 long, 7.5
  across the fins, 3.3 tall. Nose first, along its own long axis. The camera starts behind the ship and
  above it, as on the title but on its other side, runs along the flank with the whole ship in the
  picture, and goes in to the bridge. It looks a little under the ship, which so stays clear of the
  caption until then. The stars that stream past keep clear of the fins.
- **The hull's shader** has four more controls, at rest on the title: a front the lamps come on behind,
  the colour of its marker lamps, light spilling from the bridge, and how much of the engines' glow the
  launch tubes share. The title's ship is drawn as before to the last byte, cruising and under thrust.
- **The ending** flew this ship already, in a dimmer and bluer light of its own, from our side. It has the
  title's colours now, and its key comes from above and beyond the ship, as on the title, so the flank
  toward us lies in the shade its lamps need: 60 of 255 under decks at 148, and on the title 68 under
  144. How far each ending is dimmed, its lamps, engines and beacons are as they were. The two beacons
  are one piece of code for both scenes (`galaxy/shipBeacons.ts`).
- **Two screens in the Watch Room** (HULL DIAGNOSTIC on the console, HULL on the hanging array) drew
  outlines that were no ship's. Both draw this one from above, from a plan traced off the model
  (`galaxy/title/shipPlan.ts`).
- **A small vessel painted into the view through the Watch Room's window** is gone: a long spar with a
  block at its end, the nearest thing left aboard to the old freighter.

**Where there was nothing to change.** The game is played inside the ship. Continue, the level select
and Restart from checkpoint go straight aboard and show no ship from outside. The only part of it seen
through a window is the turret's own barrels, which the title's ship has. *(Later the same day: the flight
to Kethra shows the ship from outside, and the barrels are gone, D-59.)* The minimap, the status column,
the deck screens and the Relink board are plans of the rooms, with no hull drawn round them. No
collision, interaction point or route aboard depends on the hull.

**Decisions to check.**
- **New game's black hole swallows this ship on the title, and the opening then shows it under way.** The
  two were different ships before. Nothing was changed.
- **This hull does not carry the name.** It is marked AR-07, HULL 2291-07 and 07; the old one had WREN on
  its flanks. The model was asked for as it is. Inside, the signs still say Wren.
- **It has small turrets and launch tubes**, and a loading line says the Wren was "built to look, not to
  fight".
- **Section 4-B's breach** is on two screens and in the story; the hull shows no damage outside. The old
  one had a patch there.

**Tests** (this sandbox, software renderer):
| Check | Result |
|---|---|
| `node tools/test-ship.mjs` (new; the real game in a browser, three sections) | all passed. The opening and the ending fly the title's model, vertex for vertex; photographed alone, from one place and in one light, it is the same picture on the title, in the opening and in the ending (1 pixel of 20,258 differs). Every beat of the opening shows in the picture, judged by drawing the frame with and without that light. Continue and Restart from checkpoint show no ship from outside. The two screens are painted with this hull's outline, 98% the same as the hull from above. The title's ship is held to the one the owner chose, by its triangles and a small portrait taken from the game before this change. On that game the test reports that the opening flies another model. In review the game was broken on purpose in twenty ways, most of which the first version of this test let through; this one catches each |
| `npx tsc --noEmit -p .`, `npm run build` | clean |
| `test-hidden` (three new rows: the old hull, its stencils and the vessel outside the window are not in the build), `test-title`, `smoke`, `pixel-ops-check`, `test-orion` | all passed |
| `test-wake-flow` (the whole story, opening to end screen), `test-opening-skip` | 108 and 14 pass; one check fails in each, "no console warning", on the software renderer's own messages, as it does on the build before |

**Performance** (`docs/PERF_LOG.md`, 2026-12-24). The opening takes 12 draw calls a frame on the
Performance tier (18 before) and 22 on Quality (28), and 43,000 triangles (5,600). No program is
compiled after its first frame. Building it takes about half as long here as it did.

**Remaining.**
- Frame times on a real GPU have not been taken for the opening since 2026-09-24.
- On the Balanced and Performance tiers, which draw without multisampling, the thinnest lamps (the near
  fin's edge, one at the bow) shimmer a little as the camera closes in, from 16.5 s. The title's ship does
  the same there against a dark sky. Fading a lamp as it turns edge-on was tried and made no difference.
- On a 4:3 screen the near wing tip leaves the picture at 10 s, before the push in.
- **To undo:** revert the commits of 2026-12-24 that name D-57 or the ship; the old hull is also on
  `archive/full-game`.

### D-58 · CHANGE · Living engines and finished rooms: two working drives, a Med Bay with the crew in it, and a room behind every door — *Done 2026-12-23 and 24 on branch feat/engines-and-rooms (from `79c6f02`); `master` was merged into it twice (the arcade, D-55, and ORION's frame, D-56; then one ship, D-57), and it was merged into `master` on 2026-12-24 at the owner's request, for Vercel's production build; reversible. Its commits before that day call this D-55*

The brief ("Living engines and finished rooms") asks for the two engine rooms to become machinery
and for every sealed, empty or thin room to be finished, all of it optional to visit. This is the
plan as written after inspecting the ship, then what was built, what was decided on the way and what
was measured.

**What was there.** Sixteen zones from one table (`shipLayout.ts`). Each engine was one static
glowing drum behind bars, looked at from a railed strip. Six doors (Infirmary, Security, Survey
Office, Life Support, Comms, Deflectors) were sealed with nothing behind them. There was no staff
room and no crew quarters. `KETHRA_SHIP_POLISH_PROMPT.md` is not in the repository and nothing of
it had been built. The brief also leans on a "helm crew-status panel at the end (from the
storyline)": no such panel existed (nothing in `src/` says COLD SLEEP), so it is built here.

**Reused.** The layout table and everything that reads it (shell, colliders, sight, minimap, power
board, tools); the kit's bays, rails, lamps, crates and its four materials; the shell builder, the
batching, the power stages, the light pool, `screen()`, the sliding door's timing, the nameplate;
the Watch Room's chamfered box and its painted textures; the one caption channel for ORION.

**Upgraded.** `zones/engines.ts` (rewritten), the six sealed doorways (they open), the light pool
(a fixture can ask to be kept), the zone sound beds, the settings panel, the player controller (a
seat to sit in, a rumble to feel).

**New.** The drive; steam; the engines' own sound; eight rooms; doors that open on approach; a
sheet that all the new rooms' lettering, prints and still screens share, so eight rooms cost three
textures; `tools/room-density.mjs`; `tools/capture-rooms.mjs`.

**The floor plan.** The new rooms, on the layout table's grid:

| Zone | x | z | Ceiling | Door |
| --- | --- | --- | --- | --- |
| medBay (was the Infirmary) | −31.2 … −17.2 | 38 … 50 | 5 | aft spine, port side |
| security | −13.2 … −1.2 | 40 … 48 | 4 | aft spine, starboard side |
| staffRoom | −1.2 … 10.8 | 12 … 22 | 4 | Commons, starboard wall, forward |
| survey | −1.2 … 10.8 | 22 … 32 | 4 | Commons, starboard wall |
| crewQuarters | −39.2 … −25.2 | 28 … 36 | 4 | Commons, port wall, by the crew lockers |
| lifeSupport | −45.2 … −33.2 | 12 … 20 | 6 | port passage, its port end |
| comms | −41.2 … −33.2 | −4 … 4 | 5 | fore corridor, its port end |
| deflectors | −13.2 … −6.8 | 4 … 12 | 6 | fore corridor, aft side, starboard end |

**What was built.**

- *The drives.* A cycle is a wave of four piston strokes 1.6 s long. The core flares as each lands,
  most at the last, and every fourth cycle the pressure stack opens: steam to the ceiling, a surge in
  the sound and in the view. Steam is one instanced mesh of 200 sprites at most to a room. With the
  ship's power out a drive idles at 5.6 s a cycle with a fifth of its stroke, and never vents. The
  engines have a voice made in code: a turbine, a knock per stroke and the release, muffled more by
  each doorway in between, and silent on the Bridge.
- *The rooms.* Med Bay (Carrow and Mbeki asleep and critical; the third capsule is the player's own,
  open), Security, Staff Room, Crew Quarters, Survey Office, Life Support, Comms and Deflectors, each
  with a landmark lit from its doorway and one to five things to press E at. Looking at a capsule sets
  `medbay_seen`, and the crew panel at the helm then reads COLD SLEEP · CRITICAL.
- *The older rooms.* The new density tool found seven thin: the Bridge, the Turret Bay, Electrical,
  the hold and both engine rooms by their count, the Commons by a 60 m² empty floor. All were filled
  (`zones/dressing.ts`), with one thing to read in each.

**Defaults chosen.** The brief said to choose, note it and carry on. For the team to check:

1. The drives lie fore and aft, not across: the room is entered from its side, and this shows the whole
   machine from the doorway.
2. The starboard engine runs 0.3 of a cycle behind the port one, so that from the hold between them
   the two are a heartbeat, as the brief asked.
3. The catwalk can be walked, with a ladder at each end. A ladder is climbed only by facing it, so
   walking past its foot does nothing.
4. The Camera shake slider scales every shake in the game, not only the engine rooms'. It starts at
   60 %. Reduced motion turns shake off whatever it says.
5. In the blackout an engine's core still glows faintly: it is the one thing aboard with its own fuel.
6. No door is sealed any more. The eight new ones have no power in the blackout and are shut and dark;
   with the power back they open to anyone who walks up.
7. The Infirmary's sign now reads MED BAY.
8. The Deflectors' door moved from the end of the fore corridor to its aft wall, so that the room fits
   beside the fore spine. The corridor's fire point moved to the end wall.
9. The Commons' fourteen crew lockers are seven: the Crew Quarters' door is where the others stood.
10. The Crew Quarters are 14 × 8 m with cabins about 4.5 × 3.7 m, smaller than first planned, to clear
    the Med Bay.
11. Carrow's capsule is the middle one. The capsules are built a tenth larger than life: at true size
    they looked small from the doorway.
12. The brief speaks of a helm crew-status panel "from the storyline". There was none, so it is new.
13. "Brings its screen to the front" (Med Bay, Survey Office, Security, Comms) is done by moving the
    player's eye up to the thing, not by a panel over the view. E or any walking key gets up.
14. Mbeki's letter is the archived one, word for word.
15. The ship's clock starts at 23 · 06:12, day 23 of the voyage.
16. Security's eight monitors go round twelve stills taken from the finished rooms
    (`tools/bake-cctv.mjs`). None is live: each live one would cost a second drawing of a room.
17. New lines for ORION where the brief gave none: the staff board, the bunk, the chart, the filters,
    the deflector banks, the herbs, the breaker, the plot, the tally and the loader. All are in
    `content/strings.ts` under `orion.` and are short.
18. The two doors off the aft spine face each other, so both open as a player passes between them.
19. How density is counted: things over 0.3 m across, pieces that touch counted as one, against the
    floor's area; and the largest empty rectangle once two metres of lane is kept from every doorway
    to every other. The tool's header has the whole rule.
20. A door that opens by itself has half its frame in each room. From a step inside, only what the
    doorway really shows is drawn (`zoneSight.ts`): the Staff Room's view fell from 137 draw calls to 59.

**Measured** [sourced: docs/PERF_LOG.md, 2026-12-23, an Intel UHD laptop].

| | Before | Now |
| --- | --- | --- |
| Views inside the Performance budget (150 calls, 150k triangles) | 21 of 21 | 30 of 30 (worst 148 and 147k) |
| Views inside the Quality budget (350 calls, 300k triangles) | the Commons' middle at its edge | 30 of 30 (worst 341 and 263k) |
| Of the places a player can stand, on a 2 m grid, over the Performance budget (2026-12-24, below) | 47 of 560 (worst 210 and 195k) | none of 766 (worst 150 and 143k) |
| The same, over the Quality budget | 12 of 560 (worst 378 and 245k) | 6 of 766 (worst 374 and 264k) |
| Frames over 50 ms in the views that existed before, Performance | 4.4 % | 4.5 % |
| Shader programs made once the player has control, from New game | 0 | 0 |
| New game: control after the black hole starts | 42.2 s | 42.9 s |
| Continue, or a level from the title | 10.4 s | 12.7 s |

How full each room is (`tools/room-density.mjs`; thin is under 1.5 things to 10 m², or more than 30 m²
empty in one piece):

| Room | Things to 10 m²: before, now | Largest empty patch, m²: before, now |
| --- | --- | --- |
| Watch Room | 2.14, 2.14 | 18.0, 18.0 |
| Commons | 2.52, 2.59 | **60.0**, 24.8 |
| Bridge | **0.83**, 1.51 | **47.5**, 16.9 |
| Turret Bay | **0.73**, 1.87 | **40.3**, 16.5 |
| Electrical | **0.94**, 1.56 | 27.0, 10.1 |
| Cargo Hold | **1.05**, 1.52 | 15.0, 13.8 |
| Port and starboard engine | **0.26**, 1.93 | 4.0, 7.3 |
| Drive Core | 2.45, 2.45 | 20.1, 20.1 |
| Med Bay | new, 1.85 | new, 20.2 |
| Security | new, 1.77 | new, 14.6 |
| Staff Room | new, 2.25 | new, 14.4 |
| Crew Quarters | new, 2.05 | new, 25.4 |
| Survey Office | new, 1.75 | new, 22.3 |
| Life Support | new, 1.77 | new, 8.0 |
| Comms | new, 1.88 | new, 13.1 |
| Deflectors | new, 2.73 | new, 9.8 |

**Checked on the finished build**, with the arcade, ORION and the one ship in it (2026-12-24). Types and
build clean. `collision-check` 140 of 140 (every room's floor can be reached and left, every seat got up
from), `test-rooms` 118 (ORION taken into every new room and out again), `test-engine-room` 25,
`test-engine` 19, `test-aft-check` 39, `test-wake-flow` 109, `test-levels`, `test-title` 55, `test-ship` 43,
`test-opening-skip` 15, `test-resilience` 8, `test-hidden` 34, `test-arcade` 67 and its rules 91,
`test-orion` 267, `test-orion-flow` 279, `test-low-merge` 90, `budget-scan`, the three puzzles'
rules, `test-endings` 43, smoke 6 of 6 and the stress suite 3 of 3, with no console error.

- One of ORION's is a time limit, [S7.4]: finding it a way may take 1.39 ms. On this laptop that is just
  about what the dearest of 1,952 takes, so it passes run alone and fails with other tests beside it.

- On this laptop two or three tests that go by the clock failed once when others ran beside them, and passed
  when run alone. They are counted as passing.
- `test-low-merge` first reported the engine rooms: it judged their small parts from the ship's origin,
  not from the eye. The test was wrong and is corrected. `perf-wake` and the stress suite were changed
  as well (all the views in one page; one game at a time).
- `save-check` fails four of its fourteen checks, and fails the same four on `79c6f02`: it opens the game
  at `?beat=doorA` and expects that link to load a save, which it no longer does. Left for the team.
- `test-wake-flow --timing` reads 4:44 on this laptop, over the 4:30 it allows (4:21 on the team's
  desktop for the build before). The walks are all inside their 15 s. The owner's answer, 2026-12-23: only
  a minimum matters.

**Together with the arcade and ORION's walking frame.** `master` gained both while this was being made
(83 commits). What had to change for the three to be one ship:

- *ORION goes into the eight rooms.* A door that opens by itself parts for the frame when its way goes
  through it, and waits for it to be clear; it does not open for its only standing by, which would show
  and draw the room behind for nothing (`AutoDoors.guest`, `OrionMind.goesBy`).
- *It knows the rooms*: a name for each, and one remark in each, said only once the player has seen in
  (`orion.place.*`, `orion.room.*`). None says anything of the two asleep, the locks or the signal.
- *While the player is settled in a seat it says and offers nothing*, as in the helm's or the gunner's,
  so E is theirs to get up with. Looking round a room nobody has to visit is not taken for being lost.
- *Somewhere to stand*: in the passages the eight doorways left it none, so it keeps half as far off
  those as off the others (`ORION.MOUTH_AUTO`).
- *Reading the deck again as a door opens takes 4 ms here, from 7 on `master`* (and 9 before this): what
  never moves is read once (`OrionNav.settle`). The same map, square for square.
- *The arcade* stands beside the Survey Office's door with nothing in the way: the herb bed moved 1.3 m
  aft to leave the deck before it clear.
- *A fault in ORION's following, there on `master` too, mended*: where it came to rest on a corner it was
  rounding, it never looked for another way, and stood there however far the player went. Round the end of
  the mess tables 14 walks in 300 left it behind (`OrionMind.rounding`).
- *One ship (D-57).* The Deflectors' board drew a hull of its own from above. It draws the Wren's, as the
  Watch Room's two screens do, and the impact is still fore on the port side.
- *Tests.* `test-orion` asked about sealed doors, and tried every set of rooms a player could have seen,
  which eight more rooms made 166,000: each optional room is now put to the least and the most of the
  rest. It can be run in parts (`--part=1/4`), and has a check for the fault above. Three browser tests
  read the page before what they looked for had happened, on a slow machine or with doors now beside it,
  and three walks of the player's went through furniture that is new.

**The Performance budget, from anywhere.** The thirty views measured until then all fitted. Standing at the
arcade cabinet did not: the Watch Room, Electrical and the Turret Bay show at once through their doorways,
194 draw calls and 208k triangles against 150 and 150k (191 and 191k on `master`). So the whole ship was
counted from a 2 m grid at 24 headings (`tools/budget-scan.mjs`): 47 places were over, and none is now. All
of what went was drawn and never seen, or a dark crack at the far end of a hall (docs/PERF_LOG.md):

- a room seen through a doorway is drawn only between its jambs and below the line over its head, its
  one-off things as well, and those that move by the bounds three.js keeps for them;
- a part is tried against the camera's view by its box, not a ball round it; and a deck plate as wide as the
  room no longer makes the small parts next to it count as that wide;
- the plain painted surfaces, the same in every room, share one draw for the whole ship;
- the turret's bolt, sparks and shield start hidden: from a save made after that level they were drawn,
  unseen, for good;
- a crack of a doorway under 2.5 degrees wide is left dark on Performance, from 2.

`tools/test-low-merge.mjs` draws 6,192 views from 43 places both ways: the same pictures, but for lines a
pixel wide where two panels meet. It also showed a slot at the corner of the fore corridor and the fore
spine, open to space since the hallways were built. A post closes it.

For the team to check here: the eight remarks ORION makes in the new rooms, which are written in its voice.

**Not met, or not done.**

- "No frame over 50 ms" in the Staff Room, the Crew Quarters, the Survey Office, Comms and the engine
  rooms, on this laptop: 1 to 9 frames in 200. The original ship's rooms have them at the same rate.
- The Quality budget from anywhere: 6 of 766 places, looking forward from the aft half of the Commons, take
  355 to 374 draw calls against 350 (`master`: 12 of 560, up to 378).
- On Quality, on this laptop, the slowest 1 in 20 frames in the aft half take 92 to 131 ms, from 66 to 85.
  Typical frames are unchanged, and the game does not pick that setting here. Not measured on a machine
  with its own graphics card.
- Found, and there before: on this laptop the game stands still once, for 0.8 to 0.9 s, 10 to 13 s after
  boarding, as the full lighting is switched on (docs/PERF_LOG.md). Not changed.
- No person has played it.
- LORE.md still puts the cold-sleep berths in "section 4-B (sealed behind the breach)". The brief puts them
  in the Med Bay. LORE.md is the team's and was not changed.
- **To undo:** `git revert -m 1` of the commit on `master` named "merge: living engines and finished rooms
  (D-58), into master" takes all of it out at once, and leaves the arcade, ORION and the one ship.

### D-59 · CHANGE · The flight to Kethra: the player flies the Wren through the asteroids to the planet, in place of the debris laser — *Done 2026-12-24 on branch claude/gifted-knuth-p235ee; merged into `master` the same day at the owner's word (pull request 5), for Vercel's production build; reversible*

The owner asked for it: "In my game Kethra, there's a mini game where you shoot asteroids with a gun. Find
it and replace it with a new mini game where you fly our ship, dodge asteroids and try to reach planet
Kethra." With it came six rules: steer to dodge, no gun; the ship on the loading screen, not a new one;
Kethra ahead and growing, with the distance left; manageable at first, harder on the way in, but always a
gap to get through; a hit damages the ship with a shake, a flash and a sound, and too many begin it again;
and reaching Kethra goes on with the story the way finishing the old game did. The controls were to be
smooth, to work with every input the game has, and to look and sound like the rest of it; the old shooting
code was to go if nothing else used it, and nothing unrelated was to change.

**What changed.** Pictured in `docs/screens/flight/setting-off-to-kethra.jpg`.
- **Approach** (`src/ship/approach/`) takes the place of Clearance, at the same point in Level 2 and from
  the same seat. `sim.ts` is the rules, with no imports, so Node can fly them; `ApproachScene.ts` the
  picture and the player's hands; `hud.ts` the display; `rocks.ts` the pools of rocks and sparks;
  `outlook.ts` what is outside the ship's glass before and after. Every number is in `APPROACH`
  (`src/content/tuning.ts`), the ones for length and difficulty first.
- **What is seen is the title screen's**: its ship, Kethra, sky and stone, built by the same functions and
  lit for a view from behind. Kethra is drawn as big as a world 6,000 km in radius looks from the distance on
  the counter, and the flight ends on the title's own view of it.
- **It is steered** with W A S D or the arrow keys, a captured mouse, or a free cursor where a browser will
  not give the mouse up to the game. A key held always has the ship.
- **There is always a gap.** Rocks are dealt in whole groups before they are in sight: a gap first, within
  reach of the last one, then rocks round it. A group that would leave any place in the lane without a way
  past gives up rocks until none is left without. The first rock of a group is put at the last gap and the
  second where the ship is, if the new gap leaves room for them: a ship that stays put is hit more and more often
  on the way in, and hardly ever reaches Kethra (about one flight in five hundred does).
- **A hit** takes one of four marks off the hull and is a mistake on the record, as a rock at the shield
  was. The last mark turns the ship's lamps amber and the edge of the view red. With none left the ship goes
  dark and drifts, whole, and Space, Enter or a click begins the flight again. From the second loss on it
  comes a little slower each time; the game never says so.
- **Help.** ORION's guidance (T, or its switch) marks the gaps with blue rings, and is the flight's one hint,
  as aim assist was the laser's. Perception 2, which the first lock teaches, marks in red the rock that will
  hit the ship where it is; it used to mark one on the laser's radar.
- **The rooms aboard are put aside whole** while the flight is on screen and brought back after
  (`Engine.setScene`, `keep`; `GameFlow.takeOff`, `land`), so there is no loading on the way back. The flight
  is made ready while the player works the lock of its door. The ship's low hum goes on under it: the pilot is
  still aboard.
- **After it** everything is as it was after the laser: the checkpoint, LEVEL 2 · COMPLETE, up out of the
  seat, the Bridge. The checkpoint is now saved as Kethra is reached, before the last look at it.
- **The Turret Bay is the Flight Bay and Level 2 is FLIGHT.** The gun outside its dome, its two signs and
  its text are gone. Rocks drift beyond the dome until the flight; after it Kethra hangs there instead.

**What went:** `src/ship/clearance/`, `tools/test-clearance.mjs`, the `CLEARANCE` table, its strings, the
sounds only it used, the gun and the code that aimed it. **What stayed:** the beats' order, the checkpoints
and their flags, the record of mistakes and hints, the stat it teaches, the endings, the music section
`asteroids`. A save made before this resumes where it was: the flag is still `hull_clear`, the room's id is
still `turret`, and the old game's record is read as the flight's. OFF-WATCH's PERIMETER, a retro shooter on
the crew's arcade cabinet, is a different, optional game and was left alone.

**Decisions to check.**
- **The new names**, Flight Bay and FLIGHT. The owner did not ask for them by name; they follow from the gun
  going. They are eight strings (`src/content/strings.ts`).
- **The story text in LORE.md** is new: no autopilot will thread loose rock, so the ship is steered by eye from
  the Flight Bay, which cannot set a course; the way home is a course, so the Bridge comes next. Two of ORION's
  older lines were changed to fit: at the Bridge door it no longer speaks of rocks nobody has seen yet, and
  engine one no longer waits for the helm.
- **Kilometres.** The counter starts at 80,000 km. The archived game's charts have Kethra millions of
  kilometres away, and the Watch Room's desk chart still draws the Wren there. At that distance Kethra would
  be too small to see.
- **How long it is.** 38 s of flight and 45.2 with its beginning and its end, 46.3 as timed with the changes of
  scene: a second over the 35 to 45 the brief gives this game. The whole run still ends inside 4:30. `SECONDS`
  changes it.
- **The last shot** still shows Kethra as one small world among five. It was to stay as it is.
- **This brings back the kind of game D-44 took out** (Belt Run), at the owner's request, outside the ship and
  with the title's ship. None of Belt Run's code was used.

**Tests** (this sandbox, software renderer):
| Check | Result |
|---|---|
| `node tools/test-approach.mjs` (new; the rules in Node, 6 s) | all 72 pass. Every rock of a flight is written down and the lane searched backwards from Kethra: there is a way through from everywhere in it, after every group, with the ship sliding at half its top speed; and so there is with numbers far harder than these. Pretend players fly it, 40 flights each: a ship that sits still does not get there; a slow beginner does on the first try 78 times in 100, an ordinary player every time, and one who goes from gap to gap is never touched. The rules were broken on purpose in more than fifty ways, and what the first version of this test let through it now catches. It was run on 48 other tables of numbers: it says which play differently, and calls none of them broken |
| `node tools/test-approach-flow.mjs` (new; the running game in a browser, with real keys and a real mouse, in five parts) | all pass: to Kethra on the keys, and what follows; sitting still, a hit, the loss and the three ways to begin again; the mouse captured, free and refused, the pause, a restart from the checkpoint; reduced motion, how a hit sounds beside a near miss, and the display at ten window sizes (a half-screen one among them) and two text sizes; the ship put aside and brought back with its shadows, and a graphics context lost in mid flight. Nine of its fixes were undone on purpose, and it noticed each |
| `node tools/test-ship.mjs` (a new section) | all pass. The ship flown is the title's, vertex for vertex, and photographed alone it is the same picture (0 of 20,258 pixels differ); it is wholly in view in every corner of its lane, and Kethra is bigger at every look |
| A second search of the rocks, written separately and with the ship's own inertia | 1,728 groups, each from 46,207 places and speeds: none shuts the ship in. The worst needs 1.0 s of warning, and there is always at least 0.25 s more than that |
| The rest of the game against the build before, on a clock that makes every frame repeatable | the title, the opening and all four endings are the same to the last pixel; aboard, only the room's name, the rocks or Kethra outside, and the warning screen differ |
| The whole story, saves made by the build before at each checkpoint, unasked-for input, the aft check, the title, ORION's walking frame, collisions, every puzzle's rules | all pass. The software renderer's own two messages fail the "no console warning" line of some suites here, and one check of `test-levels` (the sound of the Watch Room) fails, on the build before as well |

**Performance** (`docs/PERF_LOG.md`, 2026-12-24). 15 to 23 draw calls a frame on the Performance tier and 25 to
33 on Quality, at most 105,000 and 172,000 triangles; the budgets for a scene in space are 80 and 160 calls,
150,000 and 300,000 triangles. No program is compiled after its first frame.

**How long the game is.** The build before and this one, timed one after the other here, came to 280.2 s and
283.4 s after the title. The flight adds 3.2 s. On the team's PC, where the old game ran 4:21, that is about 4:24,
inside the brief's 4:30; it has not been timed there.

**Together with the engines and rooms (D-58).** `master` gained them while this was being made, and was merged
into this branch on 2026-12-24. What had to change for the two to be one ship:
- *The Turret Bay's new fittings* stay, and serve the Flight Bay. The bank by the wall and the coolant are the
  thrusters', with the sign over them; the lens on the bench is the star tracker's; the tally on the wall is of
  rocks dodged, and ORION's line about it no longer speaks of a laser. Security's door board, its camera stills
  and the way signs name the Flight Bay.
- *Kethra is outside the new glass too*: over the capsules in the Med Bay, once the ship is there. It is drawn
  only while a room with glass is in sight that way (`ShipInteriorScene.hung`), so the budget holds as it did on
  `master`: none of 766 places over, the worst 150 calls and 143,588 triangles (`tools/budget-scan.mjs low`).
- *Seams.* The dark plates that keep Kethra from showing as a line of light are inside the walls now, as there
  are rooms beyond them, and both spines and the hold have them too; the leaves of the doors that open by
  themselves have a seal along the top. From every standing place in the halls, the hold and Electrical, in eight
  directions and at three eye heights, what is left of it is specks: five pixels of 262,144 in a view at the most.
- *The Camera shake setting* reaches a hit in flight: as before at its default of 60 %, and none at 0.

**Remaining.**
- How hard it is was set with pretend players. It wants a few real ones (`docs/PLAYTEST_REPORT.md`), and so do
  its sounds, which were measured and not heard.
- Frame times on a real GPU have not been taken.
- `docs/DESIGN.md` and older entries here still name Clearance and the turret, as records of their time.
- **To undo:** `git revert -m 1` of the commit on `master` that merged pull request 5 takes all of it out at once, and
  leaves the engines and rooms.

### D-60 · CHANGE · The blackout can be seen in: a colour grade of its own, more fill, amber backup light, and a red glow at the power board — *Done 2026-12-24 on `master` at the owner's request; reversible.*

The owner's report: from loading in until the power is back, the ship is too dark to see in, and it is
frustrating instead of atmospheric.

- **What was making it dark: two things that met.** The emergency stage (`power.ts`) kept 30% of the room's
  fill and 12% of the lamps' light, which put nearly every surface under about 4% luminance. The interior's
  colour grade, tuned for the lit room, has a shadow toe of 0.035 under that same 4%: it lifts black more than
  it lifts dark grey, by enough to turn the order round. So walls, deck and furniture all came out as one flat
  grey: in the Commons and Electrical the middle half of the picture lay between levels 24 and 36 of 255.
  Raising the lights alone still looked like fog; changing the grade alone had shape and was too dark.
- **What changed, on emergency power only:**
  - a grade of its own, `GRADES.blackout`: hardly any toe, no gamma, shadows pushed blue. The scene's grade
    follows the power, so it crosses to the interior's as the lights flicker back;
  - the room's fill from 0.3 to 0.42;
  - the moving lights from 0.12 to 0.42 (`BACKUP_LAMPS`), in amber, as backup light. The lamps' own lenses, the
    screens and the strips stay as they were, because they are what says the power is out;
  - the power board's red falls on the wall and deck round it while the fault stands. It is a fixture in the
    light pool, taken off the list with the fault.
- **What did not:** with the power on, the pictures are the ones from before (under 0.4% of pixels differ, all of
  them things that move). No light, mesh or shader program was added. The puzzles, story, controls and other
  scenes are untouched. The Stranded ending's drop to emergency power aboard uses the same stage, so it has the
  same look.
- **Deliberate choices kept:** the strips at deck level in amber, no light added or removed at runtime (D-50), and
  Level 1 asking one thing, to find the power.
- **Brighter or darker:** `GRADES.blackout.exposure` (`src/core/GradeGlowPass.ts`, 0.94) for all of it;
  `emergency.room` and `BACKUP_LAMPS` (`src/ship/interior/power.ts`) for the walls and for the light on the deck.
  Keep the toe under about 0.02, or the shadows go flat again.
- **Pictures:** `docs/screens/blackout-lighting/`, the same spots with the power out and on, before and after.
- **To undo:** revert the commit.

### D-61 · ADD · The guide trail: glowing arrows on the deck that lead to the objective — *Done 2026-12-24, merged into `master` at the owner's request, for Vercel's production build; reversible*

The owner asked for it: "When players get an objective, the game points them in a direction, but it isn't
clear and they get lost. I want something like the optional guidance in Super Mario Odyssey's Assist Mode:
markers on the ground that a clueless player can follow without thinking."

**What was there.** A floating yellow arrow over the objective, drawn only when its room is in view, and
otherwise a chevron 30 pixels across at the screen's edge that points at the next doorway (D-50). ORION's
frame leads whoever asks it to (D-56).

**What was built.**
- **Arrows on the deck**, from just ahead of the player's feet to 10 m along the way, round furniture and
  through doorways. They come up ahead, go out as the player reaches them, and glide slowly toward the
  objective with a wave of light running along them. For a new objective they run out from the player's feet.
- **The way is found, not drawn by hand.** It is ORION's path-finder (`ship/orion/nav.ts`), with a second
  copy of it read for the player's body (`GUIDE.BODY`): ORION is wider, and read for ORION it began some
  ways through a gap of 0.25 m between the mess tables. It is looked for when the objective changes, and when the
  player is 1.2 m off the way or has stopped beside it, at most twice a second; never because they walked along it.
- **Near the end** (5 m to walk, or 3 in a straight line) a ring on the deck shows where to stand, and the floating
  arrow comes up over the thing to use. The arrows go once nothing is left to walk round on the way there. Both
  marks go when it is done.
- **The old marks stand in** where there is no trail: with the setting off, or no way along the deck (up on
  an engine's catwalk), they are as they were.
- **Settings has a switch**, Guide Trail, on to begin with and saved with the others.
- **It is one mesh and one draw call** (`ui/GuideTrail.ts`): a fixed set of squares, with the arrow, its dark
  edge and its glow drawn by a small shader. The glow is in the drawing, not the bloom, so it is the same on
  every graphics setting.

**Where to change it.** The `GUIDE` table in `src/content/tuning.ts`: `SPACING` (between arrows), `LENGTH`
(how far ahead the trail reaches), `COLOR` and `SPEED` (of the glide) come first.

**Decisions to check.**
1. While the trail shows, the chevron and the floating arrow are away. The chevron comes back when the player
   looks away from the trail for 0.4 s, and points to it: someone facing the wrong way would otherwise see
   nothing at all. At the end of the trail it comes back for someone who has not turned to the thing itself: a
   lock's box, as a rule, whose door they have just tried.
2. The trail ends where the player stands to use a thing, not at the thing: 1.5 m out from a door, 1.2 m from
   its box, behind a chair. At the box itself, the frame of the door beside it caught someone walking straight
   at the ring.
3. The arrows are the objective arrow's yellow. The style bible gives the objective marker amber; the game has
   used this yellow since D-44, and amber lines already run down every hall.
4. Under reduced motion the arrows stand still and only the light moves along them. A still mark was missed in
   the playtests (D-49).
5. It points to the objective only, never to the aft check or the rooms nobody has to visit.
6. The switch is called Guide Trail, as the owner wrote it; the other labels are in sentence case.
7. The railings either side of the flight seat are drawn and are not solid. The trail goes round them; the
   player can still walk through their ends, as before.

**Found on the way.** A test in which a player walks at the next arrow and knows nothing else played the whole
story, and moved the end of every trail out from the wall (2). Five AI reviewers, set to find fault, ran the
ship's own code and found among them that the chevron pointed behind anyone standing at an objective, that it
blinked as arrows glided through a doorway, that arrows behind furniture counted as seen, that arrows still
slid under reduced motion, that they were painted over ORION's feet, and the railings (7). Beside a lock's
box the arrows went out so far ahead of the player that the nearest left was already through the door, and
whoever walked at it met the door's frame, which stops the player dead: one start in eight was held up there.
They now go out only as the player comes to them, and the trail begins at the feet again of anyone who has
stopped beside it. And with a locked door just tried, nothing in the picture pointed to the box beside it. All
are mended, and all but ORION's feet and the furniture have a check of their own.

**Tests** (this sandbox, software renderer):

| Check | Result |
| --- | --- |
| `tools/test-guide-trail.mjs`: the route, in Node, over the ship's layout: 1,071 ways from every room to every objective | all pass |
| `tools/test-guide-flow.mjs`: the real ship, six parts: a new objective, the whole story by the arrows alone, wandering off, the setting, no way, reduced motion | all 76 pass |
| Somebody dropped anywhere in the ship who turns to the nearest arrow and holds W, 420 walks and 16.5 km to all the objectives (a one-off, the game's own player and rooms in Node) | every one arrives, never stopped for more than 0.2 s. In 490 walks before that, two were stopped for 1.4 and 1.9 s at one corner of the Survey Office |
| The same from beside each lock's box, 360 starts | all through the door, 2 held up for more than 0.7 s, 0.9 s at most |
| From every place a player can reach, a quarter of a metre apart, to all nine objectives (a one-off count) | no way from 7 of 26,900; once the Flight Bay is open from 56 of 29,633, 49 of them in the railings beside its seat. The old marks show there |
| `tools/test-wake-flow.mjs`, the game from title to end card | 108 pass; the "no console warning" line fails on the software renderer's own messages, as it does here on `master` |
| `smoke`, `test-title`, `test-resilience`, `test-levels`, `test-endings`, `test-hidden`, `test-arcade`, `test-orion`; and but for that same line `test-opening-skip`, `test-aft-check` and the three stress tests | all pass |

**Performance** (`docs/PERF_LOG.md`, 2026-12-24). One draw call in a view the trail is in; about 0.01 ms a frame;
40 to 50 ms more to build the ship here, behind the loading cover.

**Not met, or not done.**
- No person has played it. Whether it is clear enough, and whether it is too much, is for a playtest.
- With the trail in view, one place of 766 takes 151 draw calls on Performance against the budget of 150: the
  starboard fore corner of the Watch Room, looking aft. `tools/budget-scan.mjs` does not see it, because it
  takes the player's controls away and the trail goes with them. Quality was not counted again: it is one call
  there too, where six places were already over (D-58).
- Frame rates on a real graphics card have not been measured with it.
- **To undo:** `git revert -m 1` of the commit on `master` that merged it takes all of it out at once.

### D-62 · CHANGE · Every cutscene brought up to New game's black hole — *Done 2026-12-24 on `master`, at the owner's word; reversible*

The owner asked for it: "Bring every cutscene in this game up to the quality of our best one, or past it." The
best one is the ship pulled into the black hole after New game (`src/galaxy/title/singularity/`). Side by side
with it, no cutscene was to look like it came from a cheaper game; each was to have a light, a mood and a moment
of its own, and no black holes pasted into the others; camera moves were to feel directed; and the story, the
captions, the skips, the saves and the play were to stay as they were. The black hole itself is untouched but for
one word: its sound's buffers are exported, so that the others can be made of the same noise and the same hall.

**What they were next to it, and what each is now.** Pictured before and after in `docs/screens/cutscenes/`.

| Scene | Its biggest gap | Its own moment now |
|---|---|---|
| Cold Start, the opening | Grey ship on a black sky with no light source in it; the white sky was a wash | The sky opens to one white and the Wren is a black shape on it. When the dark comes back it is another sky, green, with another star. The engines' three coughs are seen, and the last move goes in to the one lit window |
| Waking on the deck | A CSS blur over a dark room | Eyelids that open unevenly on a doubled picture; cold light from the window against one red lamp; the lamp overhead spits as the head rolls under it; the console breathing red, by itself, before the game begins |
| Every light returning | A fade up in one frame | The breakers throw themselves down the wall, each harder than the last, and leave their cabinets lit. The view comes to rest on a dark doorway, nothing happens for a moment, and then every lamp in the ship strikes |
| Taking and leaving a seat | A slide from one place to another | A body doing it: the head first, the weight dropped the last of the way. Out of the Flight Bay's dome there are rocks close enough to have a size, under the flight's own blue sky, and after the flight, Kethra, seen before anything else happens |
| Setting off and reaching Kethra | The engines were already lit; the planet was a green wall with its name on it from the first frame | The engines idle, draw a breath and catch, and she goes before the camera does. At Kethra a star comes up over the edge of the world, the light on the ship turns gold, and the name comes up with it |
| The helm and out through the glass | Three screens changing colour, then a cut | The screens wake one after another and light the room; the last shot's own sky comes up beyond the glass; the view goes through the pane, and the cut lands inside the move |
| Smooth Ride | One shot, one light, one move for all four endings | A sunrise over the dark edge of the giant; it turns her gold; she draws out into a line of light and is gone into it |
| Rough Trip | (the same) | Low by the engine that will not hold: it coughs, it throws her off her line and browns out every lamp, and then it catches |
| No Hints Left | (the same) | An eclipse, on a long lens that does not move: she crosses a small white star, black, and it is there again when she has gone |
| Stranded | (the same) | From high up and going further: a hull turning over in its own frozen air, one amber light |
| The asteroid strike | The camera shook | A lamp torn out of the ceiling swings on its cable and its light goes back and forth over the deck; the bridge's readout loses the engine as ORION says so; the stars begin to turn. It can find the player anywhere aboard, so it looks for room to fall in and the view is thrown round to it |

**How it is made.**
- **`src/cinema/`** is what they share: one screen pass before the bloom, in the slot the black hole's own pass
  uses (a shock ring, light shafts, zoom blur, focus and eyelids: `cinePass.ts`); the camera's weight
  (`cameraRig.ts`); lens flares, a star that whatever stands before it hides, sparks, lit air and the clouds of a
  sky, each one or two draws, moved by the card; the grades; and shapes in time. Every scene runs on one clock
  of its own, as the black hole does.
- **`src/ship/wake/cine/`** is the scenes aboard, one file each, on one `ShipStage` made with the ship. No light is
  added aboard: the number of lights is compiled into every material, so a scene borrows the ship's own
  (`Fixture.cue`, `lightPool.ts`) and gives them back.
- **`src/ship/outro/looks.ts`** is the four endings' differences in one table: where the camera stands, its lens, its
  star, its sky, the worlds and the grade.
- **Lighter settings.** The pass takes 12 steps on Performance, 18 on Balanced and 32 on Quality, judged as each
  scene begins; sparks, dust and smoke are fewer on Performance. All of it is compiled and first drawn behind
  the cover that was there already, and none of it is drawn outside a cutscene.
- **Flashes.** One at the strike, one as the lights return, one at the white sky, each a single swell, asked for through
  `motion.requestFlash` aboard. Under reduced motion the views hold or cross-fade as they did, and nothing shakes,
  zooms, flickers or bends.

**Decisions to check.**
- **The camera and the light of the four endings.** They now differ in more than how she leaves. All four still have
  the five worlds, with Kethra one small green one among them, and the readout in the left third.
- **The level cards** come up a little later: LEVEL 1 · COMPLETE once the status column is whole, LEVEL 2 · COMPLETE once
  Kethra has been seen from the seat. Their plates have soft edges, and the letterbox is true black.
- **The name over Kethra** comes up as the star does, nearly three seconds after the planet is reached, not at once
  (at once still under reduced motion).
- **A narrow window** sees the opening and the endings from further off instead of losing their sides
  (`src/cinema/lens.ts`), as the flight already did.
- **What else is seen from the ship and in the flight** changed a little for the shots' sake. Kethra outside the glass
  is lit from the side the flight has its star on, has air at its edge, and is 22 degrees in radius, from 25, so that all of
  it is in the picture. There are 24 rocks out there, from 6, three of them near. In the flight Kethra's night side
  glows less, and the water on it catches less of the sun. The jacket on the pilot's chair is darker and hangs closer:
  in the shot it read as somebody sitting there.
- **`Engine.setScene` draws a cut's own first frame** when nothing covers the screen. The warm-up's picture used to be
  what was shown for that one frame. And the start-up benchmark no longer measures the ship through the pass of
  whatever scene is on screen.
- **The blackout's grade (D-60) and the guide trail (D-61)** landed on `master` while this was being made, and are merged: a scene aboard starts from
  the grade the ship has at that moment and gives that one back.
- **Two checks in `tools/test-ship.mjs` were restated**, not relaxed. "Nothing else is solid" no longer counts light
  that writes no depth (flares, clouds) as a solid thing. "Its exhaust behind it" is measured in a shot from astern
  now, where the ship's own nose is far off and small. `tools/test-approach-flow.mjs` waits longer for Kethra's name,
  which comes up 2.7 s of the game's time later: on a machine drawing a frame or two a second that is most of a minute.

**Tests** (this sandbox, software renderer, production build):

| Check | Result |
|---|---|
| The rules in Node: `test-relink`, `test-bypass`, `test-approach`, `test-endings`, `test-engine`, `test-arcade-rules`, `test-hidden`, `test-orion`, `test-guide-trail` | all pass |
| `test-ship.mjs`: the opening, the flight and the four endings fly the title's ship, and every beat of the opening falls where it did | all four sections pass |
| `test-approach-flow.mjs`: the flight as it is played | all pass (parts 1, 3 and 4 run by themselves: with four suites at once this machine is too slow for three checks that time a real second) |
| `test-guide-flow.mjs`: the guide trail in the real ship, with these scenes in it | all 75 pass |
| `test-title`, `test-engine-room`, `collision-check`, `test-arcade`, `test-resilience`, `smoke` | all pass |
| `budget-scan.mjs low`: draw calls and triangles from every place a player can stand | passes: nothing of this is drawn outside a cutscene |
| `test-aft-check`, `test-opening-skip`, `stress_tests/run.mjs` (saves and checkpoints, unasked-for input, reduced motion) | every check passes but "no console warning", which the software renderer's own two messages fail, before this work as well |
| `test-wake-flow.mjs`, the whole story with real key presses | 107 checks pass, from the title to the end card and back. Two fail, and fail the same way on the build before: the software renderer's messages, and the second tutorial prompt, which waits on a mouse movement this machine draws too slowly. Run with five times the patience: the waking alone takes 20 to 25 real seconds here, on both builds |
| `test-levels`, `test-rooms`, `test-orion-flow` | one check each fails here. The Watch Room's sound bed and the Bridge plot's line fail on the build before too; ORION's mark on the minimap passes once the page is drawn at full size |
| `test-low-merge.mjs`, 5,000 pictures | the first 13 places of 86 pass; it was stopped at 25 minutes |
| `cutscene-motion.mjs` over closely spaced frames of every scene | no jump of the view between frames that is not a cut, and no second with a flash in it |

**How long the game is.** The scenes are 4.8 s longer than they were, added up from their own numbers: every light
returning 1.3, taking and leaving the seats 1.7, the helm 0.8, the last shot 1.0. On the team's PC, where the run was
put at about 4:24 (D-59), that is about 4:29, inside the brief's 4:30 with little to spare. It has not been timed
there. `OUTRO_DEPART` (`src/content/tuning.ts`) and `LIGHTS` (`cine/lightsOn.ts`) are the first places to take time back from.

**Performance** (`docs/PERF_LOG.md`, 2026-12-24). On this machine's software renderer a frame of the opening, the helm, the endings or the setting off takes a quarter
to two fifths of what a frame of the black hole takes on Performance, and about half on Quality; they were cheaper still before. Aboard, a scene
costs what the room it plays in costs, within a tenth or so. **No frame rate was measured on a real graphics card**: there is
none here.

**Remaining.**
- Frame rates on a real card, a laptop's and a phone's among them, and a person's ear on the new sounds.
- *Seen on the way and left alone:* the helm's screens wake from right to left, and the comment beside them says left to
  right; ORION's caption can stay up over the start of the next scene; in the reduced-motion wake, a skip in the
  middle of a cross-fade can leave the player facing the wrong way.
- **To undo:** `git revert` the commits that name D-62, newest first. `330a741` is `master` as it was before them.


### D-63 · FIX · The animations run smoothly, and end as they should — *Done 2026-12-25 on `master`, at the owner's word; reversible*

The owner asked for it: "My game lags badly, mostly during animations, and it has bugs. Make it run smoothly and fix
the bugs without changing how it looks or plays." Nothing was to be taken out, shortened or simplified for speed.

**What was wrong.** Nine read-only audits of the code and a recorder that plays every animated scene in real time
(`tools/perf-scenes.mjs`) agreed on the causes. None of them was the animations' own work on the processor: that is
half a millisecond a frame outside, and two aboard. It was everything else that was made to happen under them.

| Under which animation | What happened | What happens now |
|---|---|---|
| The opening | The whole ship was built on the page's thread, in about 57 lumps, each of them a freeze | The same ship in pieces of a few milliseconds, between the frames; large textures go to the card in strips |
| The opening, on a slower machine | Its clock waited at 5 s for that build, so the camera stopped dead for up to 3 s | It plays from the first frame to the last |
| Waking on the deck | 44 lighting programs were compiled in the middle of it, and on Performance the scene was held at 30 frames a second while they were | They wait until Relink (or any panel) is open, when nothing of the ship is drawn |
| The cut out through the canopy | In one frame the ship was taken down, the canvas made again and the last shot drawn twice | The cut does nothing but cut; the ship goes over the next four seconds |
| Everything on Quality | Every effect after the scene was drawn into a buffer four samples deep, and averaged down again behind it | Only the scene is; the effects take turns with two plain buffers |
| Every scene with bars | A quarter of the picture was drawn behind the black bars | It is left out while they are in place |
| A machine that was struggling | A step down in quality emptied the frame just drawn: a blank flicker, at the worst moment | It is taken before the next frame is worked out |
| The flight's landing, and the strike | The next scene was made ready as a door opened, and in the middle of the strike | Behind the lock's own panel, or a minute before it can be needed |
| Walking into a room for the first time | Its geometry went to the card at that moment, up to 10.7 MB in one frame on Quality | It went with the ship, behind the loading cover |
| The Relink board | Every wire painted again in full, blur and all, on every frame | Only what moves by itself |
| The scan-line wipe, the flight's display, the objective strip, the screen-edge arrow | Laid out and painted by the page on every frame | Moved or faded as layers, which the browser does by itself |
| Every scene aboard | Thousands of hidden things given a place, lights that reach nothing worked out at every pixel, 270 KB of garbage a frame in the engine rooms | None of it: about 66 KB a frame there |

**How each was judged.** Measured, one thing changed, measured again, kept only if it paid (`docs/PERF_LOG.md`,
2026-12-25). Two builds were compared at the same moments on a clock of the tools' own, and the ship as it stands
when it is built was compared mesh by mesh and texture by texture.

**The bugs.** `tools/test-interruptions.mjs` plays them as a player would meet them; its checks failed on the build before the fix.
Some are older than this work; some were made by it and found by the hunt that followed it.

- **A menu over a cutscene.** Settings over the opening: Enter and Space went to the skip behind it, its sounds ran on while the
  picture stood still, and clicks in it were silent or came all at once on closing. A menu opened as a scene comes on showed the
  loading picture behind it.
- **Stuck keys.** A key let go of behind a coach mark or the arcade's pause stayed down: the player walked off by themselves.
  Space pressed just before landing outlived a cutscene. Enter held on Levels started a level over the save.
- **The body.** E at a power box, a seat or the arcade in mid-jump, or crouched: the view dropped up to a metre in one frame, or
  the jump was finished on getting up. Changing Reduced motion while sitting froze the player. Skipping the reduced-motion wake in the
  middle of a cross-fade left them facing the wrong way.
- **Animations that ended wrong.** The opening's camera stopped at 5 s. Kethra came up with a jump of the view and a dead stop. The deflector
  banks snapped into place half-way. A door's lamp stayed red once it was open. ORION's line was lost under a menu.
- **Another window in front** counted as the player sitting still: the secret ending, and the save deleted.
- **Blank or black pictures.** An empty frame at each automatic step of quality and at a resize; a black hold with no loading bar
  after the strike; a black page if the game's file did not arrive, or on the browser's Back button after New game or a level.
- **Settings that did not hold.** The automatic quality overrode one picked by hand; a hand-picked one did not lift the 30-frame
  cap; shadows did not really go off, and came back without most of the Watch Room; a glow switched off came back; the
  panel jumped to its top after a choice low down in it.
- **The graphics reset** (a driver update, a laptop changing cards) during the opening: the ship was played without its reflected light,
  or was never made ready at all.
- **Sound.** Notes saved up in a hidden tab, or before the first click, all sounded at once. A cutscene's sounds were cut off by a long look at
  Settings. New game over a save went on sounding behind another tab. N did nothing while a slider had the focus.
- **The title.** Enter did nothing after Settings was opened and closed; in a very low window the name was squashed flat and the last button cut off.

Others were made by this work itself, and found and put right before it was pushed: over a minute of loading bar after Performance was chosen in the
flight; clicks that came all at once; a cutscene's sounds cut off; two single black frames at the cut to the last shot; no shadows after Quality was chosen
over the opening; a glow switched off that came back; pictures left in a corner of their old room on the card; a ship that did not come back whole from
Performance; and a wipe that blacked out the wrong half where Chrome has no graphics card.

**Decisions to check.**
- **The opening no longer waits for the ship.** It held at five seconds until the ship was built. Now it plays, and if the ship is still
  not ready when it ends, the usual loading screen says so. With the processor slowed to a
  quarter, that was 5.5 s of loading screen here (none at full or half speed); before, the camera stood still in the middle and the scene ran 7 s long.
  The wait for the game is about the same.
- **Aboard, the first minutes are drawn with the quick lighting programs** until the first panel opens (Relink, or any menu). They draw the
  same picture (checked: 0 of 255), and cost 6 to 16% more a frame (`docs/PERF_LOG.md`, 2026-09-27).
- **Waking on Performance is no longer held at a steady 30.** The hold was there to hide the compiling, which has gone from it. A weak
  laptop now shows what it can: worth a look on one.
- **A step down in quality waits for a cutscene to end,** unless the frames are dreadful (50 ms). It used to change in the shot.
- **A lower quality reaches the ship itself** at the next panel: fewer lights, no shadows, merged meshes, as a ship built at that quality has.
  Before, it kept the higher one's until the end of the run. Chosen higher again, it gets them all back; the parts kept for that take about 73 MB of
  ordinary memory while the ship is drawn the simpler way.
- **On Quality the contact shadows are not the same to the last bit:** at most 16 of 255 on a pixel, 0.19 on average, which is less than two launches
  of the game before differ by. Everything else in the picture was held to 1 or 2 of 255.
- **Performance with Shadows switched on by hand** gains the shadows that were missing on the aft deck.
- **Two checks were restated**, not relaxed: `test-approach` asks that the slide dies away within a second of Kethra, not at once; `test-ship` and
  `test-opening-skip` no longer ask the opening to wait for the ship.

**Tests.**
Production build, this sandbox. Every draw call was left out, but for the suites that look at the picture.

| Check | Result |
|---|---|
| The rules in Node: `test-relink`, `test-bypass`, `test-approach`, `test-endings`, `test-engine`, `test-arcade-rules`, `test-hidden`, `test-orion`, `test-guide-trail` | all 789 pass |
| `test-interruptions`, new: every bug above, as a player meets it | all 75 pass |
| `test-wake-flow`: the whole story with real key presses, title to end card | 108 pass; one fails, see below |
| `test-ship`, `test-resilience`, with drawing on | all 56 pass |
| `test-title`, `test-levels`, `test-rooms`, `test-engine-room`, `test-arcade`, `test-guide-flow`, `collision-check`, `smoke`, `test-orion-flow` (nine sections), `budget-scan low` | all pass |
| `test-approach-flow` | all 101 checks pass with drawing on. With it left out five fail, on the build before this work too: the test reads the page before the game's next frame |
| `test-aft-check`, `test-opening-skip`, `stress_tests/run.mjs` | every check passes but the one below |

The one that fails in four of them is "no console error or warning": it lists the software renderer's own two messages (`KHR_parallel_shader_compile` not
supported, and a stall on ReadPixels), as it did before this work. The game adds none of its own.

**Remaining.**
- **No frame rate has been measured.** There was no graphics card. Sixty frames a second on the target laptop is what this is for, and is not shown yet. To show it:
  1. In Chrome, open `chrome://gpu`. "WebGL" must say "Hardware accelerated", and the renderer must be the laptop's own card, not SwiftShader.
  2. `npm run build`, then `npx vite preview --port 4180 --strictPort`, and leave that running. Plug the laptop in and close everything else.
  3. In a second terminal, `node tools/perf-scenes.mjs` (every scene; about eight minutes). `--tier=low`, `--tier=medium` or `--tier=high` picks the quality, and
     `node tools/perf-scenes.mjs intro wake` runs two scenes only.
  4. For the scene that is worst: open the game in Chrome, F12, Performance, press record just before the scene, stop just after, and save the profile (the arrow pointing down).
- On Performance in the opening's handover, and wherever a weak card is the limit, only a real one can say what is left. Two things that would help and were not done, since
  they change the picture: a limit on the picture's size on dense screens (slightly softer), and the flight at 85% resolution on machines that cannot hold it.
- The largest picture still sent in the middle of a scene is the status column as the lights return.
- From one exact spot in the Survey doorway on Quality, looking square down the room, the sky shows through a wall joint. It takes standing within a ten-millionth
  of a metre of it.
- *Seen on the way and left alone:* the strike's parting colours are never drawn, because the dying blur takes their place; the helm's screens wake from right to left.
- **To undo:** `git revert` the commits after `d4e97ce` up to the one that adds this entry, newest first. `d4e97ce` is `master` as it was before them.

### D-64 · CHANGE · The story bible: a prologue, seven levels in three acts and an epilogue, told by a crew of four — *Built 2026-12-25 and 26 on `feat/story-bible`, on top of `7fa5483`; on `master` since 2026-12-26; reversible*

The owner handed over the team's story bible ("Kessic Drift: Full Story Bible and Music Cues", 21 pages) and
asked: "Follow the storyline directly and adapt the game around it, clean the wiring game aesthetics in the
beginning, and IGNORE music cues for now." Errors in the document were to be ignored. No music was touched:
`src/audio/Music.ts` and `public/music/` are as they were.

**What the player plays now.** `src/ship/wake/beats.ts` lists every beat; the chapters are in `src/ship/story/`.

| Part | What happens | Where it is |
|---|---|---|
| Prologue | The opening goes in through the Commons' window to four people at a table. Coffee, and one line from each of them. The signal, the drill, the crew running, the helm. Lost in the dark, bulkheads falling, 02:14. White. "02:31." The ship tumbling. "NO CHART MATCH." | `prologue.ts` |
| 1 Blackout, 2 Turret, 3 Bridge | The wake, Relink, the Turret Bay's lock, the debris laser and the slab off the *Meridian*, the Bridge's lock, the 02:14 log, the pods, the graveyard | `WakeDirector.ts`, `pods.ts` |
| 4 Cold Restart | The coolant loop, the thaw, Quill | `pods.ts` |
| 5 Dead Weight | Across 400 m on a tether, the *Meridian*, back; Carrow | `weight.ts` |
| 6 The Price | Vessek Anchorage, Brask, Teo; Mbeki | `price.ts` |
| 7 Run | The workbench, the goodbye, the run through the debris with the ship breaking, the lever | `run.ts` |
| Epilogue | The table again, the names, the relay, the flicker, the end card | `home.ts` |

**What is new.**
- **People** (`src/ship/crew/`): Mbeki, Quill, Carrow, Teo, Brask, three dwellers and a child, built and posed in
  code, one skinned mesh each. They walk, run, sit, sit up in a pod, drink and point.
- **Robots** (`src/ship/robots/`): SWEEP-3, BREW, HAUL-9, MEND and TICK, each with its job, its story and what it gives.
- **ORION's Lantern** (`src/ship/lantern/`; since D-65 ORION's walking frame, `src/ship/orion/`, leads instead): the drone that leads. `mind.ts` is its rules, with nothing of the
  picture in it, so Node can walk it round the ship's own floor plan (`tools/test-lantern.mjs`).
- **The destination marker** (`src/ui/DestinationMarker.ts`): an amber diamond with the metres, after 45 seconds
  on one objective (30 in the run).
- **Six things to play**: the coolant loop (`coolant/`), the thaw (`thaw/`), the spacewalk (`eva/`), the workbench
  (`craft/`), the repair checks (`check/`) and the run itself. Clearance, the debris laser, is back from `79c6f02`.
- **What is seen from outside** (`src/ship/outside/`): one scene with eight shots, kept beside the ship's rooms, so a cut
  between them loads nothing. The graveyard is ninety ships on Performance and a hundred and fifty above it,
  from six hulls, every one of them facing the glow.
- **Two places that are not the Wren** (`src/ship/zones/away/`): the *Meridian* and the Anchorage, on the same floor plan
  but well off to starboard, with print sheets of their own.
- **Talking** (`src/ui/say.ts`, `TalkCard.ts`): short captions with the speaker's name, and a card of numbered choices.
  Persuasion 3 or Insight 3 halves what Brask takes; half a core left aboard gives the run 20 more hull.
- **Eighteen logs** (`src/content/logs.ts`), with a page of their own in the pause menu.
- **Relink's look**, to the bible's own list: one dark background, plain cells, identical round ports in five
  colour-blind-safe colours with one word each, thick wires, one line over the board and one under it. The rules did not
  change. Before and after: `docs/screens/relink-redesign/`.

**What went to the archive**, because the bible has something else in its place (`src/archive/`, `tools/archive/`):
- the flight to Kethra (D-59). Level 2 is the turret and its laser again, as the bible has it;
- ORION's walking frame (D-56), for the Lantern: back in its place since D-65;
- the guide trail, the bouncing arrow and the edge chevron (D-61), for the Lantern and the marker;
- the four endings, the secret idle one and "Ending #2 of 3" (D-49, D-62): there is one ending;
- the aft check (D-51): HAUL-9 has the hoist now;
- the old opening and the last shot (`IntroScene`, `WakeOutroScene`).

**Decisions to check.**
- **The title screen still says KETHRA** (the bible says "title screen (unchanged)") and the end card says KESSIC DRIFT
  (it says that too). The title's name is one string, `title.name`.
- **The survey lead has no name, face or gender**, and Teo is only ever "Teo" or "your sibling": the bible gives neither a pronoun.
- **Lost in the dark has one way through.** The bulkheads fall in front of the player, not behind only, so the way
  forward is found by turning when ORION says to; nobody can go wrong for long.
- **Nothing in the run can fail for good.** A thing left too long costs 34 of 100 hull; at none the stretch begins again.
- **The opening's last shot waits for the ship**, at the table, in place of a loading bar.
- **Saves from before this** resume where they stood: the old checkpoints kept their names.
- **LORE.md's planets** (Kethra's grove, Orrun's Reach, Isilthe) are not in this story and were not taken out of the
  document; what the running game says is in its first section now. Its harbourmaster was Ilse Varro; the bible's is Odile Brask.

**What testing found**, and what was done about it:
- *The Act II card was missing.* Every line the bible puts in quotes was then looked up in the game's text by a script; all are there.
- *Notes could be read but not seen* after Continue, a restart or the level select: they were laid out before the beat was known.
- *A school exercise on Brask's desk took the E that was meant for her.* It lies on the bench under the long window now. The test
  player refuses a note where the story has something to use, so another like it would fail.
- *The last walk in the dark* ended short of its own trigger.
- *The Lantern* fell behind a running player, and gave itself up as stuck when it was the player who was standing still.
- *The third sleeper looked at* got the line meant for all three instead of their own.
- *ACT III came up over LEVEL 6 · COMPLETE*; the end card hid under the cover it came in by; Comms' last shot had the HUD over it.
- *The fire in Electrical* did not read as one.
- *In a browser window wider than 16:9*, which is most laptops once the browser's own bars are taken off, the run's panel slid over the objective with
  the countdown under it; captions landed on the alarms during a repair; the laser's score, the spacewalk's distance and the thaw's chart ran into their
  neighbours in a low window. Each keeps clear of the rest now, and `tools/test-hud-layout.mjs` measures every state at five window sizes, two of them
  with the largest text.
- *Teo's answers* came up a moment before Teo's own line had gone.
- *Draw calls* on Performance went over the budget in five places. What was off or could not be made out was being drawn: an empty
  fire, clocks not lit, the gun from across the ship, four chairs apart from their table, the Watch Room's throttle in five pieces.

**Tests.** Run on 2026-12-26, no more than two browser suites at a time (more of them at once starve each other on this laptop, and fail for it), with no console error in any. What a later edit could touch was run again after it: the story, the run going
wrong, the Lantern, the window sizes, the input, the smoke test. The rest stand from the build of a few hours before, which differs from the last one in where some pieces sit on the screen, sixteen rocks fewer past the windows on Quality, and unused
names taken out.

| Check | Result |
|---|---|
| The rules in Node: `test-story`, `test-lantern`, `test-coolant`, `test-crossing`, `test-clearance`, `test-bypass`, `test-relink`, `test-engine`, `test-arcade-rules` | all 560 pass |
| `test-story-flow`: the whole story with real keys | all 82 pass |
| `test-lantern-flow`: the Lantern followed, left, passed and kept waiting; the marker’s wait | all 29 pass |
| `test-run-lost`: the three repairs by hand, one left too long, no hull left, the lever missed | all 20 pass |
| `stress_tests`: Continue from every checkpoint, an older save, a broken one; keys mashed; the story with reduced motion | all 278 pass |
| `test-interruptions`: menus, resets, held keys and Back in the middle of things | all 73 pass |
| `test-ship`: one ship everywhere, the graveyard, the Anchorage, the relay, the spacewalk | all 48 pass |
| `test-hud-layout`: what the story puts on the screen, at five window sizes | all 26 pass |
| `test-opening-skip` | all 17 pass |
| `test-title`, `test-levels` | all 113 pass |
| `test-rooms`, `test-engine-room`, `test-arcade` | all 200 pass |
| `collision-check`: the Wren, the *Meridian* and the Anchorage | all 185 pass |
| `test-resilience`, `test-hidden`, `smoke` | all 68 pass |
| `test-low-merge`: the lowest setting draws the same picture | all 104 pass |

**Performance** (`docs/PERF_LOG.md`, 2026-12-26). Everything is inside the budgets of DESIGN §7. Aboard: no more than 147 draw calls and 147,000 triangles anywhere on Performance (150 and 150,000), 344 and 298,000 on
Quality (350 and 300,000). Outside: 31 and 143,000 (80 and 150,000), 40 and 216,000 (160 and 300,000). In the views both builds have, frames take what they took before. The whole story, played at this laptop's own
speed, runs at the screen's rate: median 17.8 ms, 95th 18.6. The download grew by 37 KB of script, compressed.

**Length.** 19:36 from New game to the end card for a pretend first-time player who goes straight from one objective to the next and skips no scene; exploring is on top of that. The bible asks for 20 to 25.
Part by part: `docs/PLAYTEST_REPORT.md`.

**Remaining.**
- **The music.** Every cue of the bible's sheet is the owner's. The sections the game asks for are as before
  (`public/music/tracks.json`): new moments play under the section nearest them.
- **Playtests.** How hard the laser, the spacewalk and the run are was set with pretend players and by hand.
- The new sounds were measured, not listened to.
- **To undo:** `git revert` the commits after `7fa5483` up to the one that adds this entry, newest first.

### D-65 · CHANGE · ORION walks again: its four-slab frame leads the player, and the drone is put away — *Built 2026-12-27 on `feat/story-bible`, on top of `6d8d0fe`; on `master` since the same day; reversible*

The story bible gives ORION a guide that floats, "the Lantern". D-64 built it, and put ORION's walking frame (D-56) in the archive to
make room: the builder's choice, not the owner's. Asked about it, the owner answered: "yes remove the lantern one and add back the
original." So the frame is back aboard, and does what the bible asks of what leads the player.

**What is as it was in D-56.** The body, its stencils and lamps, its sounds, how it walks and how it finds its way: `body.ts`, `rig.ts`,
`gait.ts` and `nav.ts` are the same files, back in their place (`nav.ts` can now also say whether a spot can be walked out of). A foot on the deck stays where it
was planted; the legs do the rest.

**What is new: it leads** (`mind.ts`; every number is in the `ORION` table of `src/content/tuning.ts`).

| The player | ORION |
|---|---|
| comes along | keeps about 4.6 m ahead at their pace, and up to 6 m ahead of somebody running, whom it can outrun on the straight |
| stops, or falls 8 m behind | stops too, at the nearest place on the way that is in no doorway and in their sight, and turns to them |
| goes out of its sight, or far off | comes back until it can see them; not for somebody already on their way to it |
| runs past it | runs to be in front again. Out of their sight it may be put down farther on, only where they could see it neither go nor come |
| gets there | stands beside the thing, off the line to it, points it out with one slab, and turns to them |
| stops and looks at it | can be spoken to with E from where it waits: where do I go, what happened, stay here, lead me there |

- **It takes corners without stopping.** In D-56 it stopped at a sharp one and turned on the spot. Now it makes for a point a little way
  ahead on its way. Coming to a turn it works out the next second of its own walk, and slows down only as far as it takes to come round clear of
  everything; where nothing would fit, it stops and turns as before. It can still turn only as fast as it can plant its feet, so at a right-angled
  doorway it gives up about three metres of its lead and makes them up after. It says so itself: "I take corners slowly. It is the slabs."
- **Somebody who comes to a doorway with it goes first.** On open deck it goes round them.
- **"Stay here" lasts until there is something new to do.** Then it leads to that.
- **In the blackout and in the run its lamp lights the deck** between it and the player. In the run it says "Follow me", and goes.
- **It moves quicker than it did**: 7.5 m/s² where it was 3, and a turn on the spot of 3.3 rad/s where it was 2.6, the most the old test lets pass for a turn and not a snap.
- **It does not make conversation.** What it used to say of its own (`src/archive/ship/orion/lines.ts`) stays put away: the story's lines are
  ORION's voice now. The first time it is asked something it says what it is: "Most of me is in the walls. This part walks."
- **The drone** is in `src/archive/ship/lantern/`, its tests in `tools/archive/`.

**What building it found.**
- Told to wait only where it may stand about, it went on through two doorways to find such a place, thirteen metres from somebody who had not moved, and came back, and
  went again. It now picks the nearest place that is in their sight, on ahead or back.
- It judged how tight the deck was by where it stood, not by the doorway it was coming to, and once cut the Bridge's doorpost. Told to stop at a run, it braked in a
  straight line where its way went round a table. It looks ahead now, and brakes along its way.
- Put down behind somebody in Electrical, it was in a pocket behind the racks that it could only leave through them. It is put down only on deck it can walk off.
- E on it worked from 3.2 m, and it waited at 4.6: one could hardly ever speak to it. Somebody who has stopped can, from where it waits.
- Its lamp, over its own head, burned the tops of the slabs white and left the deck dark.

**Decisions to check.**
- It is not about in the prologue, on the *Meridian*, at the Anchorage or in the last scene at the table, as the drone was not. ORION is a voice there.
- The bible's guide is a drone, and this is not: that is the owner's choice. None of the lines the bible gives names it. Two of the lines written round them did, and now read
  "Pulse in three minutes. Follow me." and, under the first objective, "Follow ORION."

**Tests.** Run on 2026-12-27 on the build this entry describes, no more than two browser suites at a time, with no console error in any. Three checks failed in the
round and pass run again by themselves: the change to Performance, the shadows painted again, and the arcade's clock, each of them a wait that ran out on a busy laptop.

| Check | Result |
|---|---|
| The rules in Node: `test-story`, `test-orion-walk`, `test-orion`, `test-coolant`, `test-crossing`, `test-clearance`, `test-bypass`, `test-relink`, `test-engine`, `test-arcade-rules` | all 667 pass |
| `test-story-flow`: the whole story with real keys, ORION leading | all 82 pass |
| `test-orion-flow`: ORION followed, left, passed, talked to and kept waiting; the blackout; the marker’s wait | all 35 pass |
| `test-run-lost`: the three repairs by hand, one left too long, no hull left, the lever missed | all 20 pass |
| `stress_tests`: Continue from every checkpoint, an older save, a broken one; keys mashed; the story with reduced motion | all 278 pass |
| `test-interruptions`: menus, resets, held keys and Back in the middle of things | all 73 pass |
| `test-ship`: one ship everywhere, the graveyard, the Anchorage, the relay, the spacewalk | all 48 pass |
| `test-hud-layout`: what the story puts on the screen, at five window sizes | all 26 pass |
| `test-opening-skip` | all 17 pass |
| `test-title`, `test-levels` | all 113 pass |
| `test-rooms`, `test-engine-room`, `test-arcade` | all 205 pass |
| `collision-check`: the Wren, the *Meridian* and the Anchorage | all 185 pass |
| `test-resilience`, `test-hidden`, `smoke` | all 69 pass |
| `test-low-merge`: the lowest setting draws the same picture | all 104 pass |

Beside those, and not kept: ORION and a player who goes any way they like, for a hundred seconds at a time, 180 times over (60 on the bare floor plan, 120
among the ship's own walls and furniture, taken from the running game). It never slid a foot, was never seen to jump, and came no nearer to anything than half a metre from its middle; it is 0.45 m to
the end of its axle. Along the seven ways the story sends the player, it is in sight ahead of somebody walking for about nine tenths of the way, and of somebody running for about eight.

**Performance.** One draw call and 800 triangles, on either setting; the drone took two calls. The fullest places come to 148 calls and 147,100 triangles on Performance (150 and
150,000) and 345 and 299,000 on Quality (350 and 300,000). The run, recorded frame by frame on this laptop at a player's pace: median 16.6 ms, 95th 17.0, none over 100 ms in 169 seconds; the build
before it 17.8, 18.8 and two.

**To undo:** `git revert` the commits after `6d8d0fe` up to the one that adds this entry, newest first.

### D-66 · UPGRADE · The opening and the prologue, polished — *Built 2026-12-28 on `feat/prologue-polish`, on top of `6ece653`; on `master` since the same day; reversible*
The owner's brief of 2026-12-28 (branch `feat/prologue-polish`), one section to a commit. This entry holds, a line each, what the brief left open and how it was settled.
(Its menu and what is round Relink's board are D-67's since; the ship's pull is out again, D-68; and the opening is D-69's.)

**New game: the menu goes in.**
- The sound button goes in with the rest, being on the title's screen, and comes back as the opening fades up. The dark behind the menu fades as it goes.
- The pieces are 60-90 ms apart as asked; with twelve of them and 1.6 seconds for them all, each has about 0.8 s for its own way.

**The ship's pull.**
- It starts out nose toward the hole, nearly, so it comes round to port to get away, about fifty degrees of a turn it never finishes.
- Its engines are left out of the sum wherever they would push it toward the hole: the glare reads as a struggle, not as a dive.
- It goes in nose first: the tide swings it end on. Stern first would have been the old half turn over again.
- The big rocks along the bottom of the title go into the hole before the fight begins. They used to drift across the ship.
- The whole way out is 9.6 s, 1.6 of the menu, 5.5 of the ship and the rest of the camera's own fall. Any key still plays it three times as fast.
- Under reduced motion the ship does not tumble: it is drawn in where it is.

**The opening.**
- The line on black ("FIFTY MINUTES EARLIER") goes up the moment New game's dark is complete, and the scene is made behind it; it is up 2.8 s at the least.
- It starts at the lit window the old opening ended in, now with three at the table and a chair to spare: the fourth is up for a coffee, and is the player.
- The way back is paced by how big the ship looks, so that it shrinks evenly to the eye. Twelve seconds of it, then the caption is read, and at 17 s the cut; if the
  ship's rooms are not made by then, the wide shot is held, up to 46 s, with the hole still growing.
- The hole has no bright disk here and no ring: a dark spot with the cloud behind it bent round its edge. Its reach is kept short, so the ship's lines move by a pixel at most.
- The cut to the Commons is a cut and not the scan line's wipe.

**Grab a coffee.**
- The machine was a dark box on the back counter, behind the serving counter. It is a machine of its own now, taped up, at the mess end of the serving counter, where the
  whole of the Commons can see it and the player takes the mug without going round behind.
- The player begins at the head of the table, where the crew and the machine with its arrow are in one look, and Carrow stands by the table and not at the machine, so that
  "over there" is somewhere.
- "At the table" is within four metres of its middle, which takes in where the player begins; the six seconds do not run while a tutorial prompt is up.
- The mug comes up in the hand and is dropped as the ship shakes: it used to rattle where it stood and walk off the counter.

**The strike, the lockdown and passing out.**
- The doors are timed by the captions and not by a number: `strikeScript.ts` adds up how long the eight lines are on screen, and the shutters start with "Doors are closing!" and end with
  Carrow's last word, 13.4 s apart. A line made longer in `strings.ts` makes the doors slower by itself.
- The bulkheads are roller shutters of eight slats now and not panels that drop. The order: the one before the bridge corridor (out of sight), the three side rooms, then the Watch
  Room's passage, Electrical and the port passage, and the crew's own last. The way into the hall toward the Bridge has no shutter: it is the way to the first checkpoint.
- "Never trap the player" is taken to mean anywhere: a shutter with the player beyond it or under it stops two metres off the deck for as long as that takes, and shuts once they are
  clear. It waits for ORION's frame too.
- The crew run into the Med Bay through its door and to their own pods. They used to be taken away in the hall, which a player who ran with them could see.
- The look toward whoever speaks turns no faster than 1.5 radians a second, stops once they are in the picture, hardly turns somebody who is walking, and lets go at the first
  movement of the mouse. None under reduced motion.
- ORION's frame is aboard from the coffee on: it stands by the table, comes over to say "Not you", and leads. It used to be first seen after the wake.
- The two bulkheads are the one between the hall and the bridge corridor, and the one from the Commons to the Turret Bay. The old run through the Turret Bay to the helm door is gone,
  and with it the small clocks along it.
- The times before 02:09 on the wall screen are gone too: the opening says 01:40 and the screen said 01:58.
- The look at the lever is of the Bridge's drive lever, with every screen behind it reading HELM LOCKED, out of focus. It is made with the ship and never drawn at another time.
- Hearing closes over (`AudioSystem.muffle`) by one filter after everything, music too: the music itself is not touched.

**ORION's walk.**
- The brief's numbers for a sprint (1.7 m a step, two a second at most) come to 3.4 m/s, and the player sprints at 5.6 with ORION to lead them. The two pairs of pads are never set
  more than 1.7 m apart and it never takes more than two steps a second; what is left of the way it crosses with both pairs off the deck, for a quarter of a second at the most, low and
  level. A stroll is 1.2 m a step and one and a half a second, as asked; a player's walk 2 m and 1.85; a sprint 2.9 m and 1.96. It used to be 4.4 a second at a sprint.
- Its top speed is 6.6 m/s, down from 7.4: enough to catch up with somebody who sprints, a metre a second.
- It has no head to lead into a turn with: it leans into one before it makes it, four degrees at the most, and sways less than one as it steps.
- With long steps it turns less quickly, so it looks farther ahead for walls and slows sooner for a sharp doorway. Somebody who sprints through one can pass it there, and it catches up.
- Out of the player's sight it may still be put down farther on, but no farther ahead than it would wait: 8 m, not 18.
- Three habits came to light and are gone: it walked back a step whenever the player paused, it could pace to and fro in front of one who stood still by a doorway, and a small room it
  had followed the player into stayed open for as long as it stood by the door.

**Talking to people.**
- Esc leaves every talk but four that the story waits on: TICK at the airlock, Quill as she wakes, Brask, and Teo when they come in. After the first answer, "I'll leave you to it." is one of
  the three as well, where there is room for it.
- Walking away used to end a talk. The feet are still now, so it ends when it is over or is left. A coffee talk left before anything was said can be had again.
- The camera comes a step or two nearer at the most, and does the rest with a longer lens, so it never goes through a table. Whoever speaks stands a little to the left, as what can be said
  is on the right. In the scenes that have the camera already it is framed by the same rule, between the bars.
- E, Enter, Space and a click also go on from a line that has been read. Nothing on the screen says so; the numbers on the buttons are the only hint at the keys.
- Brask had four answers to choose from and has three at a time: first Insight, the backup or the deal; asked about the core, Persuasion comes up in its place; and once her reasons are known,
  both. Either stat still halves the price.
- Mbeki's quiet line about why they came is his answer to the kind thing to say. It is the same exchange from the chair across from him.
- MEND opens with a line now (it used to wait for a question in silence), and Teo has one for a player who comes back to the map.
- A small notice (a rank, something found, a stat) that comes up during a talk waits for the end of it. N still mutes.

**The lost freighter.**
- It is the *Meridian* now: the old name read as a bird. The other two ships had no names in the game, only "two others"; they are the *Halcyon* and the *Vesper* on the contract and the
  route in the Survey Office and in a loading line.
- Its name comes with what it is on the opening's caption, the loading line, the contract, the slab, ORION's line about where it lies, the objective, its hatch, its walls and its first
  room. After that it is "the Meridian".
- ORION's line about the slab says whose ship it is and no longer who Teo is, so the line at the bunk does: "Name on the bunk: Teo. Navigator. Your sibling."
- The name over the hatch was hidden behind the engines. It is on the house above them, and can be read from a hundred metres down the tether.
- The files, the rooms and the item are renamed with it. A save from before keeps its hull plate.

**Relink's look.** The rules, the board and the hints are untouched; `art.ts` draws it, and `docs/screens/relink-ports/` has it before and after (since D-67, in its cabinet).
- The cells no wire can take are the panel's vents. They used to be hatched. So all that is metal on the board says "not here", and nothing on it is only for show but the four screws.
- A cable is a quarter of a cell wide, where a wire was more than half: with sheen, shadow and clamps on it a wider one hid the board. It is clamped on the way out of each bend and every
  third cell of a straight run, and goes into its port through a collar.
- A cable that is not joined yet is duller, has no light round it, and ends in a plug.
- The word under a port is on a tag across the foot of its housing. The lamp's light falls on the housing and not on the lamp itself, which would wash its colour out.
- The frame takes its room from the cells: 103 pixels each at 1080p, from 111, and 49 in the smallest window it is tested at.

**Inside the budgets.** The first scan of that night anybody has made found the Commons over from 22 places on Performance, by up to four draw calls and 29,700 triangles; nine of them, by up
to 27,200, were over before any of this. Quality was over by up to 15 calls from six places, as D-58 had left it. Everything is inside now, and none of what went can be seen:
- Somebody across the room is drawn with a lighter body, of two fifths of the triangles: from 2.4 m off on Performance and from 6 on Quality. The lines of the face are kept, or the brows
  sink into it.
- The shadows under the people are one mesh.
- A single thing no part of which can be seen through a doorway is left out on every tier; it was only on Performance. So is a flat sign seen from behind, and anything under two pixels.
  On Quality the ship takes 256 draw calls at the most, and took 365.
- The Watch Room's status lights, a centimetre or two each, are not drawn from more than 24 m off.

**Length.** 19:47 from New game to the end card, played in one go by the same pretend first-time player as before (it was 19:36); 2:38 of it is the prologue. Part by part: `docs/PLAYTEST_REPORT.md`.

**Tests.** Run on 2026-12-28 on the build this entry describes, with no console error in any. It was a machine without a graphics card, where a frame takes a quarter of a second or more, so whatever
looks only at what the game does ran with its draw calls going nowhere, as `test-interruptions` always has; what looks at the picture ran with it drawn. Some tests waited by the clock on the wall
and failed there on the build before as well: they wait by the game's own now, or longer when told to (`SLOW`).

| Check | Result |
|---|---|
| The rules in Node: `test-story`, `test-orion-walk`, `test-orion`, `test-coolant`, `test-crossing`, `test-clearance`, `test-bypass`, `test-relink`, `test-engine`, `test-arcade-rules` | all 690 pass |
| `test-title`: the menu swallowed, the ship's struggle, any key, reduced motion | all 75 pass |
| `test-opening` (new), `test-opening-skip` | all 33 pass |
| `test-prologue` (new): the coffee, the doors with the lines, two sealed bulkheads, passing out | all 85 pass |
| `test-talk` (new): everybody who can be spoken to, every key and the mouse | all 80 pass |
| `test-story-flow`: the whole story in one go, at a player's pace, with real keys | all 72 pass |
| `test-orion-flow`: ORION followed, left, passed, talked to and kept waiting; the blackout; the marker's wait | all 35 pass |
| `test-run-lost` | all 20 pass |
| `stress_tests`: every checkpoint, an older save, a broken one; keys mashed; the story with reduced motion | all 278 pass |
| `test-interruptions` | all 73 pass |
| `test-ship`: one ship everywhere, the opening's shot, the graveyard, the relay, the spacewalk | all 46 pass |
| `test-hud-layout`: at five window sizes | all 28 pass |
| `test-levels`, `test-rooms`, `test-engine-room`, `test-arcade` | all 251 pass |
| `collision-check` | all 185 pass |
| `test-resilience`, `test-hidden`, `smoke` | all 69 pass |
| `test-low-merge`: what is left out of a frame cannot be seen, on Performance and now on Quality | all 111 pass |

**Performance** (`docs/PERF_LOG.md`, 2026-12-28). Counted and not timed. That night: at most 147 draw calls and 148,785 triangles on Performance (150 and 150,000), 249 and 265,734 on Quality (350 and
300,000). Nothing is compiled after the hole opens. The download is 27 KB bigger, compressed.

**Remaining.**
- Nobody has seen this on a real graphics card, or heard its new sounds. The sounds were measured, not listened to.
- **The music** is as it was, and the owner's: the opening's section plays under the new opening.
- **Two sevens.** The slab says HULL 07, as asked, and the *Wren* has had 07 and AR-07 painted on her since she was built for the title. Nobody in the story remarks on it.
- Levels 4 to 6 are over the budget on Performance from sixteen places, for the lost ships outside the windows, as they were before.
- **To undo:** `git revert` the commits after `6ece653` up to the one that adds this paragraph, newest first.

### D-67 · CHANGE · The opening and the prologue, second version: the menu only fades, the ship budges first, the distant warp, the opened cabinet — *Built 2026-12-28 on `feat/prologue-polish`, on top of `6a55384`; on `master` since the same day; reversible*
The owner's second version of the brief behind D-66 (same branch), one section to a commit. What it says again and D-66 already does was checked against it and left alone; this entry
holds, a line each, what it left open and how that was settled. (The ship's pull is out again since D-68, and the opening is D-69's; the rest stands.)

**Leaving the title.**
- The swallowed menu of D-66 is gone. One fade (`ui/titleFade.ts`) begins every way out, New game, Continue and a level alike, and the level list goes with the title it is open over.
- It is one sheet drawing back about the middle of the window, so nothing in it seems to head for the hole; it sinks a little, which is away from it.
- The sound button goes with the rest, being on the title's screen, and comes back with whatever is next.
- Continue takes 1.2 s to leave, from 0.6: the backdrop goes to black as the menu goes and not before it.
- The page's clock was counted twice in any frame longer than a tenth of a second, so every animation of the interface jumped on a slow machine. Mended (`motion/core.ts`): the new test
  caught the menu losing a third of itself in one frame.

**The ship's pull.**
- The first tug comes 0.6 s after the hole opens and 0.2 s after the last of the menu: 1.5 s of it, then the fight, the tumble and the fall as long as the brief has them (1.5, 2.5, 1.5).
  The whole way out is 9.9 s, from 9.6.
- "A few metres" is 0.85 of the title's units, five metres or so of the *Wren*. She gets half of it back.
- She rolls to the side the hole is on, and the nose dips though the hole is above it: the brief's dip, and it reads as a blow and not as a turn toward it.
- What catches her is three puffs of her thrusters, two under the nose and one at a wing. Her main engines stay dark until she runs: they point the wrong way to hold her.
- The lights go out, come nearly back and dip once more, in 0.4 s: one flicker to the eye. Small lamps, so the flash guard is not asked.
- On a machine too slow to have faded the menu by then, the hole waits for it, so the order holds at any frame rate.

**The opening.**
- "The earlier version" is the opening of D-64 (`6ece653`): her stern, the camera behind and above her, a blue night with a warm star in it. Its place and its colours are back, brighter; the lit window
  with the crew behind it, and the way back from it, are out.
- The hold behind her is 5.1 s on the clock, because the black is still lifting over the first of them: about 4 s are seen. Then 6 s of turning, eased from rest to rest, and 2 s on the warp: the cut comes at 13.1 s.
- If the ship is not built by then it holds on the warp until she is (46 s at the very most), the drift dying away: the still picture of the brief's 2 s, only longer.
- The search caption goes with the cut. A caption that outlives its picture was the old way, and the Commons should come up clean.
- "Warm windows" are her own ports, lit, and gold where they are blue everywhere else: somebody is up in there.
- The bright band is the galaxy the stars were already strewn along, now with a glow, dust lanes and a warm middle; there are two colours of cloud and 9,000 more stars (5,000 on Performance).
  All of it is this shot's alone: every sky after the signal is as it was.
- The warp is the title's lens at about a hundredth of the size (`LensPass`, no new shader). The faint ring is a light behind it, bent round by that same lens, and it breathes 24% in and out over 5.4 s.
- The rest of the picture is untouched by it, and the ship is out of the frame before it is in the middle: her lights, her heading and the camera are what they would be without it.
- There was no music under the opening: the track for it is not in `public/music` yet, and the music is the owner's. `audio/openingPad.ts` keeps its place with four slow chords, on the music's own
  slider, with the signal's phrase all but lost under the last one; it is not heard, or made, once `tracks.json` has an `opening`.
- The room behind the window (`ship/outside/lounge.ts`) is in `src/archive`.
- Under reduced motion there is no turn: the view from behind her, a moment's dark, and the view of the warp, which does not breathe.

**Relink's cabinet.** The board, its rules, its hints, its ports and its cables are as D-66 left them, and it is as large as it was in every window (`tools/test-relink-cabinet.mjs`).
- The cabinet fills the window: the board had no room to give up above and below, so the player has their face in it, and the two lines of words are on small dark plates over its back.
- It is several pictures in the same panel and not one canvas (`cabinet.ts`): the back of it painted once for a window's size, the door turned by the page itself, and two narrow canvases beside the
  board for what moves, thirty times a second. The board's own canvas is only painted when the board changes, as before, and there is nothing more in the 3D scene: that is not drawn at all with a panel up.
- The door opens 117 degrees, so that the brief's three things on its inside are in the window at 16:9 and most of the way at 4:3. The board takes a hand while it is still swinging.
- The gauge is in the corner, and the breakers and the lamps under it: beside it there is the board. There are five lamps, one to a circuit, and the needle goes up a fifth of its way with each: the fifth is the green.
- The breakers go over at 0.22, 0.46 and 0.70 s after the last circuit, and the panel closes at 1.5 s, from 0.9: they would not have been seen.
- The sparking cable is the one that was in the burnt connector under it, and it has marked the board's frame beside it. It asks the flash guard before each spark, though it lights less than half a hundredth of the window.
- Nothing on the cabinet is in a circuit's own colour but the faded lines of the diagram, which is a schematic: it says which circuits there are, and nothing of how a wire runs on the board.
- A click on any of it does nothing. A click on the wall at its right closes the panel, as one beside any other panel does.
- Three small sounds: the door, each breaker, and the spark, which is hardly there.
- Carrow's checklist is ours. She has not found her screwdriver.
- Under reduced motion the door is open from the start, and nothing sways, sparks or drifts.
- A panel as large as the window no longer grows from the size of the one it takes the place of (`PanelManager.ts`): it measured itself while it was still small.

**Held to the brief again, and left as D-66 has them:** the coffee machine and Carrow's hint, the doors that come down with the lines, the two bulkheads, the fall, 02:14 and 02:31, ORION's walk, talking, and
the *Meridian*. Every line the brief has somebody say was compared with `strings.ts`, and every number it gives with `tuning.ts`. The old names of the three ships are nowhere in the repository.
- One thing mended on the way: from the Med Bay or the Crew Quarters to Life Support, the door ORION leads you out of was a third open when it got there, and its slabs brushed the leaves. It was so on the live
  build too. The door hears of it as they set off now (`orion/mind.ts`), and `test-orion` goes every way out of the eight rooms that have such a door.

**Length.** 19:40 from New game to the end card, in one go (it was 19:47); 2:33 of it is the prologue, from 2:38. Part by part: `docs/PLAYTEST_REPORT.md`.

**Tests.** Run on 2026-12-28 on the build this entry describes, with no console error in any, on a machine without a graphics card, as for D-66: what looks only at what the game does ran with its draw calls
going nowhere, and what looks at the picture ran with it drawn.

| Check | Result |
|---|---|
| The rules in Node: `test-story`, `test-orion-walk`, `test-orion`, `test-coolant`, `test-crossing`, `test-clearance`, `test-bypass`, `test-relink`, `test-engine`, `test-arcade-rules` | all 692 pass |
| `test-title`: the fade of whatever starts play, the budge, the struggle, any key, reduced motion | all 111 pass |
| `test-opening`, `test-opening-skip` | all 46 pass |
| `test-prologue` | all 85 pass |
| `test-talk` | all 80 pass |
| `test-relink-cabinet` (new): at seven window sizes, the door, the gauge, clicks, what moves, reduced motion | all 39 pass |
| `test-story-flow --timing`: the whole story in one go, at a player's pace, with real keys | all 72 pass |
| `test-orion-flow` | all 35 pass |
| `test-run-lost` | all 20 pass |
| `stress_tests`: every checkpoint, an older save, a broken one; keys mashed; the story with reduced motion | all 276 pass |
| `test-interruptions` | all 73 pass |
| `test-ship` | all 46 pass |
| `test-hud-layout`: at five window sizes | all 28 pass |
| `test-levels`, `test-rooms`, `test-engine-room`, `test-arcade` | all 246 pass |
| `collision-check` | all 185 pass |
| `test-resilience`, `test-hidden`, `smoke` | all 69 pass |
| `test-low-merge` | the Commons only, at six headings a place, in all three ways: all 27 pass. All of it takes hours without a graphics card, and nothing it looks at has changed since D-66 |

**Performance** (`docs/PERF_LOG.md`, 2026-12-28, later). Counted and not timed. The opening takes at most 19 draw calls and 44,000 triangles on Performance and 28 and 44,000 on Quality, less than the one before
it. Aboard nothing is added: the Commons on that night has at most 147 calls and 148,785 triangles on Performance, as before, and 249 and 252,568 on Quality. Nothing is compiled after the hole opens.
The download is 12 KB bigger, compressed.

**Remaining.**
- Nobody has seen this on a real graphics card, or heard its new sounds: the first tug, the cabinet's door, its breakers and its spark, and the stand-in under the opening. They were measured, not listened to.
- **The music** is the owner's, and the opening has none of its own yet: `public/music/tracks.json` lists nothing. With an `opening` track in it the stand-in is gone.
- **To undo:** `git revert` the commits after `6a55384` up to the one that adds this paragraph, newest first. The opened cabinet alone: `ecdb54f`.

### D-68 · REVERT · New game's oldest way into the black hole is back: the ship lies still, turns right round to run, is dragged back, and is whirled in — *Built 2026-12-28 on `feat/prologue-polish`, on top of `4894ca0`; on `master` since the same day; reversible*
The owner, the evening D-67 went live: "can you bring our opener from way before? the one that i said looked sort of robotic?" It could be either of two, which are the same until the ship's engines fail: the one up to
`6ece653`, where it then slides in, turning over slowly ("robotic" is section 2 of the brief of D-66, on that one), and the one before 2026-12-10, `dfac0c7`, where it whirls round one axis, faster and faster. The first was put
back; shown the two side by side, the owner took the second. That is what is here.

- The beats, the ship's way, the pull on it, the camera, the rocks, the light and the sound are that build's own. Followed in both builds from the same instant, in every one of 402 frames, where the ship is, how it lies, the
  pull on it and the camera are the same numbers.
- The menu is not the old one: it goes whole in 1.2 s, as D-67 has it, where it used to thin out until 2.6 s, over the ship already turning. The brief asks for that apart from the ship, and the ship's first
  move, 1.3 s after the click, is just after it.
- That is only a tenth of a second after it, so the hole's clock now keeps pace with the menu's fade (`until`, in `TitleScreen.collapse`). Before, it ran ahead on a machine that draws under twenty frames a second
  and then stood still until the fade had caught up. With the old beats that would have been just as the hole opens.
- Also kept: a New game clicked before the ship has flown in brings it in at once, any key plays the rest three times as fast, and the opening after it, "fifty minutes earlier", is untouched.
- From click to black it is 6.05 s, from 9.35, and 6.75 in all.
- The one that slides in, fitted to today's title, is `git show 904238a:src/galaxy/title/singularity/singularity.ts`. The struggle of D-66 and D-67 is put away and not deleted: `src/archive/README.md` says where all of it is.

**Tests.** Run on the evening of 2026-12-28, on a machine without a graphics card and as for D-67, with no console error in any: everything that goes through New game, and the story after it. All of it ran on the build with
the ship sliding in. The build with it whirled in differs from that in one file of its 32, the title's own, and on it all that starts from the title ran again: `test-title`, `test-opening`, `test-opening-skip`, the story as far
as the first level, `test-interruptions`, `test-resilience`, `test-hidden` and `smoke`. What is aboard and nowhere near it (the cabinet, talking, the rooms, the arcade, collisions) is as D-67 left it and was not run again.

| Check | Result |
|---|---|
| `test-title`: the fade, the ship's way in step by step, eight frames a second, any key (which nothing had checked), reduced motion | all 109 pass |
| `test-opening`, `test-opening-skip` | all 46 pass |
| `test-prologue` | all 85 pass |
| `test-story-flow`: from the title to the end card, in its eight parts | all 85 pass |
| `stress_tests` | all 276 pass |
| `test-interruptions` | all 73 pass |
| `test-ship` | all 46 pass |
| `test-resilience`, `test-hidden`, `smoke` | all 69 pass |
| The rules in Node | all 692 pass |

The prologue came to 2:31 and 2:33 in two runs, from 2:33: the three seconds saved are about what one run differs from the next by. The black hole has 28 draw calls and 106,000 triangles on Performance and 37 and 156,000 on Quality, one call less without the thrusters' puffs, and nothing
is compiled once it has opened.

**Remaining.** What D-67 says of a real graphics card and of the new sounds still holds, but for this way in: it was live up to the 10th of December, and the owner has seen it.

**To undo:** `git revert` the commits after `4894ca0` up to the one that says this way in is back, newest first. The last two alone give the one that slides in.


### D-69 · CHANGE · The opening as it was first made is back, and in place of going in at the window the eye turns to the right, to a black hole on its way to the ship — *Built 2026-12-29 on `claude/amazing-albattani-hqwbha`, on top of `1143aa8`; on `master` since the same day; reversible*
The owner, of the opening of D-67: "I want that previous cutscene, but instead of zooming into the crew, just slowly look right to see a black hole coming closer to the ship, sucking in everything in its way, like everything is
warping. [...] The one right now is clean and impressive, but its too much color. The previous one had a perfect shade." The previous one is the opening of D-64 (`6ece653`), the one that went in at the Commons' window.

**The first seven and a half seconds are that one, frame for frame.** Its sky, its star, its light on the ship, its grade, its camera's way and pace, the lit window with people behind it. Held to a build of `6ece653` second by second,
the eye is in the same place to a hundredth of a unit and the picture has the same mean colour to 0.3 of 255 (`test-opening`, `pictures`). The bright sky of D-67 is out, with what it added to `nebula.ts`, `spaceSky.ts` and `titleShip.ts`:
the three files are as they were.

**Then, where it went on to the window,** the glide runs down and the eye turns 24 degrees to the right in seven and a half seconds, seven degrees a second at the fastest. Her bow and the lit window stay at the left of the picture. From the
right comes the hole: 1.2 degrees across when it is first there, out of the picture, and 16 at the cut, six seconds after the turn. It is 21 s in all, from 13.1 (D-67) and 30.2 (D-64).

What the owner left open, a line each:
- **It is the title's hole**, by the same lens (`lensPass.ts`), in this scene's colours: a white disk, a little gold on the side that turns away, and the blue of the night round it. No rose and no green anywhere: nearly half of the
  picture was rose in D-67. At its brightest, at the cut, the picture has a quarter of full light, and until its last two seconds it has less than a fifth.
- **"Everything in its way"** (`src/ship/outside/infall.ts`): the gas of the nebula wound into a wheel, 900 specks of dust (420 on Performance) streaming in along it, rocks, and three asteroids that come by the eye, one of them from right under
  it, crack, and go in piece by piece. What the ship flies through slows, stands still, and goes the other way.
- **Each asteroid is one rock** (`breaking.ts`), cut along rough lines when it is made and put together again, so there is nothing to see until it breaks. The light on it, from the side of the disk that comes this way, grows as the hole does. The small rocks are the ones the game had.
- **What is nearer than the hole is not bent by it** (`bentSky.ts`). The title's lens is laid over the finished picture and bends all of it, as if everything were behind the hole; the rocks were pushed away from it, the wrong way.
  So here the sky, the gas and the dust go into a picture of their own, the lens stands behind the ship and the rocks with that picture, bent, and they are drawn over it as they are. What a rock hides from us is still there to be seen
  round the other side of the hole. (Marking the rocks in one picture was tried first. It left a ghost of each rock's outline in the ring, and a smear where nobody knew what was behind it.) That picture is taken with the scene's own draw and not with its update: taken with
  the update it went on behind the black cover after a skip, where nothing else is drawn so that the ship can be made ready, and on a slow machine kept her waiting; `test-opening-skip`, `late`, caught it. The title's own black hole is as it was.
- **She is not touched.** The hole gets to ten of her lengths from her. She keeps her place, her heading and her lamps; its light comes round her bow, and no rock comes within half a unit of her. It is fifty minutes before any of it
  reaches her, and nobody aboard knows. The next thing seen is the crew over their coffee.
- **It is worked out, not simulated** (`approach.ts`): where everything is comes from the shot's clock alone, so a slow computer shows the same film with fewer pictures in it. If the ship is not built by the cut, the hole comes to a stand by
  degrees over a few seconds, and what is falling goes on falling.
- **Three at the table, not four:** the window is D-66's, where the fourth is up for a coffee and is the player.
- **Sound** (`holeSound.ts`): two low tones beating, a rumble, the wind of it all going by, on the side the hole is on; each asteroid going by, and breaking. All of it stops dead with the picture. The stand-in for the music (`openingPad.ts`)
  sinks out of tune as the hole nears. The music itself is still the owner's.
- **Reduced motion** has no glide and no turn: four still pictures, one along her side and three of the hole, each nearer than the last, with a moment's dark between two.

**Tests.** Run on 2026-12-29 on a machine without a graphics card, with no console error in any. What looks only at what the game does ran without drawing it, and what looks at the picture ran with it. Everything that goes through
the opening, or is seen from outside the ship, or shares a file with this; the rest of what is aboard (talking, the cabinet, the rooms, the arcade, collisions) is as D-68 left it and was not run again.

| Check | Result |
|---|---|
| `test-opening`, written anew: its numbers; the shot; the picture held to `6ece653`, and its colours counted; reduced motion | all 50 pass |
| `test-opening-skip`: the skip, seven ways | all 15 pass |
| `test-ship`: one ship everywhere, and every shot from outside | all 48 pass |
| `test-title` | all 109 pass |
| `test-prologue` | all 85 pass |
| `test-story-flow`: from the title to the end card, in its eight parts | all 85 pass |
| `stress_tests` | all 276 pass |
| `test-interruptions` | all 73 pass |
| `test-resilience`, `test-hidden`, `smoke` | all 69 pass |
| The rules in Node | all 692 pass |

One check of `test-interruptions`, which gives the sound a quarter of a second to stop when Settings opens over the opening, was missed once with another suite running beside it, and held in the seven runs after that.
The shot was also gone through frame by frame (`cutscene-motion`): no jump in it anywhere, and no flash. And looked at in windows of 21:9, 16:9, 4:3 and upright, on all three settings, and held for ten seconds past its end.

**Performance** (`docs/PERF_LOG.md`, 2026-12-29). Counted and not timed: at most 35 draw calls and 99,000 triangles on Performance (a frame may have 80 and 150,000) and 44 and 140,000 on Quality (160 and 300,000). Nothing is compiled while it plays.
The download is 9 KB bigger, compressed.

**Remaining.**
- Nobody has seen this on a real graphics card, or heard its sounds. They were measured, not listened to.
- **The music** is the owner's, and the opening has none of its own yet; the stand-in is gone the moment there is an `opening` track. It should be 21 seconds long, and its turn comes at 7.5.
- **The prologue is eight seconds longer** than with D-67's opening. `OPENING` in `tuning.ts` has each part's length by itself: `GLIDE`, `LOOK`, `COMES`.

**To undo:** `git revert` the commits after `1143aa8` up to the one that adds this paragraph, newest first: D-67's opening is back, bright sky and all.
