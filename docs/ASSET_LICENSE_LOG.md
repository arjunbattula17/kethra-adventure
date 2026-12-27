# Asset License Log

Every asset in the build that isn't written from scratch in this repo, with source, license and
URL. Per-folder CREDITS.md files hold extra detail (what was re-encoded or remapped, and why).
**Attribution required** marks licenses that need visible credit in the game; the credits roll at
the end of the game carries it (`credits.*` in `src/content/strings.ts`). The audit of this log
against the project's CC0 rule, and what is in the repository but not the build, is docs/ASSETS.md.

**2026-12-05, the ship redesign (DECISIONS D-44):** the assets only the archived game used were
moved from `public/` to `archive/public/` at the same paths. They are kept in the repository and
are not in the build. In the table below those are: `models/quaternius-nature/`,
`models/kethra/tree_small.glb`, and the texture sets `metal_plate`, `forest_leaves`, `dirt_floor`,
`mossy_rock`, `bark_willow`, `ship_wall`, `ship_floor`, `ship_console` and `ship_trim`; and from
`textures/planets/`, `vessek_day.jpg`, `vessek_night.jpg`, `vessek_ring.png` and `orrun_day.jpg`
(218 files, 87.7 MB). Still in `public/` and in the build: the Modular Sci-Fi MegaKit,
`metal_plate_02`, `lichen_rock`, the planet maps the title shows (Kethra, Isilthe, the sun, the
clouds), the fonts and the licence texts. No asset was added. `node tools/unused-assets.mjs` lists
anything in `public/` that the running game does not ask for. The credits are now on the end card
(`src/ui/EndCard.ts`), from the same `credits.*` strings.

| Asset | Where | Source | License | Attribution required |
|---|---|---|---|---|
| Modular Sci-Fi MegaKit (Standard): ship interior walls, trims, props, textures | `public/models/quaternius/` | Quaternius — https://quaternius.com/packs/modularscifimegakit.html | CC0 1.0 | No (credited anyway) |
| Stylized Nature MegaKit (Standard): the Anchorage's plants and ferns (Kethra's trees, plants and rocks have been built in code since 2026-11-23) | `public/models/quaternius-nature/` | Quaternius — https://quaternius.com/packs/stylizednaturemegakit.html | CC0 1.0 | No (credited anyway) |
| Planet, sun, cloud and ring maps (remapped to this game's palettes) | `public/textures/planets/` | Solar System Scope — https://www.solarsystemscope.com/textures/ (based on NASA imagery) | CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/ | **Yes** |
| metal_plate | `public/textures/metal_plate/` | Poly Haven — https://polyhaven.com/a/metal_plate | CC0 1.0 | No |
| metal_plate_02 | `public/textures/metal_plate_02/` | Poly Haven — https://polyhaven.com/a/metal_plate_02 | CC0 1.0 | No |
| lichen_rock | `public/textures/lichen_rock/` | Poly Haven — https://polyhaven.com/a/lichen_rock | CC0 1.0 | No |
| forest_leaves_02 as forest_leaves (colour and normal): Kethra's leaf litter, added 2026-11-23 | `public/textures/forest_leaves/` | Poly Haven (Rob Tuytel) — https://polyhaven.com/a/forest_leaves_02 | CC0 1.0 | No |
| dirt_floor (colour and normal): Kethra's roads and trails, added 2026-11-23 | `public/textures/dirt_floor/` | Poly Haven (eye-candy.xyz) — https://polyhaven.com/a/dirt_floor | CC0 1.0 | No |
| mossy_rock (colour, normal and roughness): Kethra's banks and boulders, added 2026-11-23 | `public/textures/mossy_rock/` | Poly Haven (Rob Tuytel) — https://polyhaven.com/a/mossy_rock | CC0 1.0 | No |
| Tree Small 02, rebuilt low-poly: Kethra's understory trees, added 2026-10-12 | `public/models/kethra/tree_small.glb` | Poly Haven (Rico Cilliers) — https://polyhaven.com/a/tree_small_02 | CC0 1.0 | No (credited anyway) |
| bark_willow: the trunks of Kethra's lantern trees and the canopy's boughs | `public/textures/bark_willow/` | Poly Haven — https://polyhaven.com/a/bark_willow | CC0 1.0 | No |
| rusty_metal_04 as ship_wall: the Anchorage's walls | `public/textures/ship_wall/` | Poly Haven — https://polyhaven.com/a/rusty_metal_04 | CC0 1.0 | No |
| metal_grate_rusty as ship_floor *(unused, D-10)* | `public/textures/ship_floor/` | Poly Haven — https://polyhaven.com/a/metal_grate_rusty | CC0 1.0 | No |
| worn_shutter as ship_console *(unused, D-10)* | `public/textures/ship_console/` | Poly Haven — https://polyhaven.com/a/worn_shutter | CC0 1.0 | No |
| blue_metal_plate as ship_trim *(unused, D-10)* | `public/textures/ship_trim/` | Poly Haven — https://polyhaven.com/a/blue_metal_plate | CC0 1.0 | No |
| Rajdhani font (600, 700): display type | `public/fonts/rajdhani-*.woff2` | Indian Type Foundry via Google Fonts — https://fonts.google.com/specimen/Rajdhani | SIL Open Font License 1.1 | Licence text travels with the files: `public/fonts/OFL-Rajdhani.txt` (credited anyway) |
| Atkinson Hyperlegible (400, 400 italic, 700): body type, added 2026-09-25 | `public/fonts/atkinson-*.woff2` | Braille Institute of America, via the @fontsource/atkinson-hyperlegible npm package (latin subset woff2) — https://www.brailleinstitute.org/freefont | SIL Open Font License 1.1 | Licence text travels with the files: `public/fonts/OFL-AtkinsonHyperlegible.txt` (credited anyway) |
| three.js (rendering library, bundled into the build) | `node_modules/three` | https://threejs.org | MIT | Licence text travels with the build: `public/licenses/three.js-LICENSE.txt` (credited anyway) |

## Made in this repo (original, or generated in code)
Everything below is generated by code in this repository, so it carries no third-party licence.
Items marked *(AI-written code)* were produced with an AI coding assistant during development; see
docs/AI_AND_ASSET_LOG.md for what that means for the honor statement.
- The space sky (stars and galactic band): generated at runtime by `src/galaxy/spaceSky.ts`
  (seeded). It replaced `public/textures/space/starfield.jpg` on 2026-09-27.
- Every procedural canvas texture (ship walls, floors, screens, signage, decals, Kethra runes):
  generated at runtime by the `*Textures.ts` builders in `src/`.
- The engine rooms' drives and the eight rooms behind the self-opening doors, with every sign, print,
  map, photograph and screen in them, added 2026-12-23 (DECISIONS D-58): built and drawn in code under
  `src/ship/zones/`, with pieces of the CC0 sci-fi kit above. The crew's photographs are simple drawn
  figures, not pictures of anyone. *(AI-written code)*
- `public/textures/cctv/cctv.jpg`: twelve stills of the game's own rooms for Security's monitors, taken
  from the running game by `tools/bake-cctv.mjs`.
- All sound and music: synthesized at runtime with the Web Audio API in
  `src/audio/AudioSystem.ts` (no audio files). The music beds are generative (chords plus plucks
  picked at random from one scale), so there is no recording to license. *(AI-written code)*
- Characters (Harbormaster Varro, Dace): built from primitives in code,
  `src/characters/Figure.ts`. *(AI-written code)*
- Kethra, rebuilt 2026-11-23 (DECISIONS D-42), all generated in code under `src/planets/kethra/`:
  the land (`land.ts`, `terrain.ts`), the lantern trees, grass, ferns, glowing plants and boulders
  (`flora.ts`), the Kindling stonework, lamps, bridge, stair, three machines and the Cistern Heart
  (`kindling.ts`), the water (`water.ts`), the four robot tenders (`robots.ts`), the four signs
  (`glyphs.ts`) and the three task panels (`tasks/`). The canopy's Wickmoth and its stained-glass
  wing texture: `canopy/wickmoth.ts`. *(AI-written code)*
- Vessek Anchorage: the hall layout (from the CC0 sci-fi kit above), its painted signs, the breaker
  board face, the ledger pages and the ring plate, `src/planets/vessek/VessekScene.ts`.
  *(AI-written code)*
- The ending's transmission rings and the title logo treatment (CSS). *(AI-written code)*
- The title's 3D backdrop: the ship, Kethra close up, the moon, the belt rocks, the sky and its
  effects, built in code in `src/galaxy/title/` (2026-10-16; the ship rebuilt 2026-10-19 after
  reference images the team supplied, none of which is in the game). It reuses the planet maps and
  lichen_rock above; the ship's markings are drawn at load in the Rajdhani font above.
  *(AI-written code)*
- The Wren from outside: the title's ship above (`src/galaxy/title/titleShip.ts`), flown by the last
  shot since 2026-12-09, and by the opening and the flight to Kethra since 2026-12-24 (DECISIONS D-57, D-59). The hull it replaced,
  `src/galaxy/shipHull.ts` (2026-09-27, also built in code, in place of the CC BY "Colored Freighter"
  model), is out of the game. *(AI-written code)*
- ORION's walking frame (2026-12-22, DECISIONS D-56): the body is built in code
  (`src/archive/ship/orion/body.ts`; out of the game since D-64), its surface and stencils are painted at load, its lamps are texels of
  its own material, and its sounds are synthesized (`src/audio/orionSounds.ts`). The design is
  original. The brief named two reference pictures; neither is in the repository and nothing of
  either is in the game. *(AI-written code)*
- The guide trail (2026-12-24, DECISIONS D-61): the arrows and the ring on the deck are drawn by a shader
  (`src/ui/GuideTrail.ts`). No picture or model. The owner named the Assist Mode of a well-known platform
  game as the idea; nothing of its look is copied, and the arrow is this game's own. *(AI-written code)*
- The story bible's people, robots, ships and places (2026-12-25, DECISIONS D-64): the crew, Teo, Brask and the dwellers
  (`src/ship/crew/`), SWEEP-3, BREW, HAUL-9, MEND, TICK and ORION's Lantern (`src/ship/robots/`, `src/ship/lantern/`), the dead ships, the
  *Thrush*, the Anchorage and the relay from outside (`src/ship/outside/hulks.ts`), and the *Thrush* and the Anchorage inside
  (`src/ship/zones/away/`), all modelled and animated in code; their screens, signs, the two halves of the drawing and the photograph
  painted at load; their sounds synthesized (`src/audio/shipSounds.ts`, `lanternSounds.ts`). No file was added to `public/`. The
  pictures on Security's monitors (`public/textures/cctv/cctv.jpg`) were taken again from the game itself. The story, the characters
  and the lines the bible gives are the team's. *(AI-written code)*
- `public/favicon.svg`: drawn for this project (it replaced the Vite template logo; D-16).
- All writing: story, dialogue, logs, the Ship's Library entries, LORE.md.

## Unknown origin
None known after this audit. Any new asset gets a row here before it is committed.
