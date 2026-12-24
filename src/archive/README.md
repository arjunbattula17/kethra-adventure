# The archived game

Everything here was the game until the ship redesign (DECISIONS D-44, 2026-12-05): the opening
tutorial, the galaxy reveal and Intercept, the course map and the cruise, Kethra with the canopy
descent and the Hush, Vessek Anchorage, the old ending, the journal and the crew's finds.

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
