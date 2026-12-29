# The archived game

Most of this was the game until the ship redesign (DECISIONS D-44, 2026-12-05): the opening
tutorial, the galaxy reveal and Intercept, the course map and the cruise, Kethra with the canopy
descent and the Hush, Vessek Anchorage, the old ending, the journal and the crew's finds.

The rest was in the short game aboard the Wren until the story bible put something else in its place (D-64,
2026-12-25): the opening and the last shot (`galaxy/IntroScene.ts`, `ship/WakeOutroScene.ts`, `ship/outro/`,
`ship/wake/cine/`), the flight to Kethra (`ship/approach/`), the guide trail,
the objective arrow and the edge chevron (`ship/guide/`, `ui/`), the four endings and the secret one (`debug/endings.ts`,
`core/IdleWatch.ts`). These run against the ship as it is now, but for the names of its beats: of everything here they
are the easiest to bring back.

ORION's Lantern (`ship/lantern/`, `audio/lanternSounds.ts`), the small drone that led the player in the story bible's first
build, was here for a day: ORION's walking frame has its place back (D-65). Its numbers, the `LANTERN` and `NAVIGATE`
tables, and its tests as they ran are in commit `6d8d0fe`. `ship/orion/lines.ts` is what the frame used to say of its own.

The openings between the first one and today's were not kept here. The way back from the lit window (D-66) is in
`ship/outside/OutsideScene.ts` as of commit `6a55384`; the bright sky of many colours, with the tiny warp far off (D-67), is in the
same file, `cinema/nebula.ts`, `galaxy/spaceSky.ts` and `galaxy/title/titleShip.ts` as of `1143aa8`. The way in at the window (D-64) is as of `6ece653`.

The ship's struggle with New game's black hole (`galaxy/title/singularity/shipPull.ts` and `thrusterPuffs.ts`, D-66 and D-67),
in which it lurched, fought, tumbled and was drawn out, is here since the older way in is back (D-68). Its numbers (the
`SHIP_PULL` table), its beats (`timeline.ts`), its part in `singularity.ts` and in the sound, and its tests as they ran are in
commit `4894ca0`.

It is kept, not shipped. Nothing in `src/` outside this folder imports from it, `tsconfig.json`
excludes it, and `node tools/test-hidden.mjs` fails the build's check if any of it reaches `dist/`.

Folders are as they were under `src/`, so a file's old path is its path here without `archive/`.

- `content/strings.archived.ts`: the strings these scenes show, cut from `src/content/strings.ts`.
- `style.archived.css`: their styles, cut from `src/style.css`.
- `galaxy/GalaxyRevealScene.ts`, `galaxy/intercept/`, `planets/kethra/hush/`: restored from commit
  `4c47d90`. They had been deleted before the redesign (D-41, D-42) and were written against older
  code.
- `galaxy/shipHull.ts`, the hull that the reveal, the cruise, the old ending and the Anchorage's moored
  ships are built from, is not here: it left the game on 2026-12-24 (D-57). To bring one of them back,
  bring it too, from the archive branch below: `git checkout origin/archive/full-game -- src/galaxy/shipHull.ts`.
- Their assets are in `archive/public/` at the repository root, their tests in `tools/archive/` and
  `stress_tests/archive/`.

To play the archived game as it last ran: `git switch archive/full-game`.

To bring one scene back into this game: move its files back to their old paths, move its strings
and styles back, move its assets back under `public/` (and, for the `ship_*` texture sets, add their
`.1k.jpg` entries back to `src/core/textures1k.ts`), then give `GameFlow` a state and an edge for it.
