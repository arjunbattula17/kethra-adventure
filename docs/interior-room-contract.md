# Ship interior — measured room contract

Two parts. **The whole ship** (2026-12-09, DECISIONS D-50) is the contract for every zone beyond the
Watch Room: where they are, how a zone is built, and what a new prop must not break. **The Watch
Room** below it is the original cabin's own measured contract, still true for that room.

## The whole ship

The ship is one table, `src/ship/interior/shipLayout.ts`: twenty-four zones (rooms and halls, each an
axis-aligned box; the first sixteen on the kit's 4 m grid, the eight rooms of D-58 fitted between
them) and the openings between them. `node tools/ship-plan.mjs`
draws it (`docs/screens/ship-tour/plan.svg`) and checks it. Bow is −Z, port is −X, the deck is
y = 0. Change a size or a doorway in the table and nowhere else.

| Zone | Kind | x | z | Ceiling |
| --- | --- | --- | --- | --- |
| watch (the Watch Room) | room | −5.565 … 5.565 | −7.565 … 7.565 | 5 |
| watchPass | hall | −5.2 … −1.2 | 8.77 … 12 | 4 |
| commons | room | −25.2 … −1.2 | 12 … 36 | 9 |
| foreSpine | hall | −17.2 … −13.2 | 4 … 12 | 4 |
| foreCorridor | hall | −33.2 … −9.2 | 0 … 4 | 4 |
| bridge | room | −23.2 … −7.2 | −12 … 0 | 5 |
| turret (the Flight Bay) | room | −33.2 … −21.2 | 4 … 12 | 6 |
| portPassage | hall | −33.2 … −25.2 | 12 … 16 | 4 |
| electrical | room | −33.2 … −25.2 | 16 … 28 | 5 |
| aftSpine | hall | −17.2 … −13.2 | 36 … 52 | 4 |
| cargo | room | −23.2 … −7.2 | 52 … 68 | 6 |
| portEngine | room | −39.2 … −23.2 | 52 … 64 | 8 |
| stbdEngine | room | −7.2 … 8.8 | 52 … 64 | 8 |
| portLink | hall | −27.2 … −23.2 | 64 … 76 | 4 |
| stbdLink | hall | −7.2 … −3.2 | 64 … 76 | 4 |
| driveCore | room | −23.2 … −7.2 | 68 … 80 | 10 |
| medBay | room | −31.2 … −17.2 | 38 … 50 | 5 |
| security | room | −13.2 … −1.2 | 40 … 48 | 4 |
| staffRoom | room | −1.2 … 10.8 | 12 … 22 | 4 |
| survey | room | −1.2 … 10.8 | 22 … 32 | 4 |
| crewQuarters | room | −39.2 … −25.2 | 28 … 36 | 4 |
| lifeSupport | room | −45.2 … −33.2 | 12 … 20 | 6 |
| comms | room | −41.2 … −33.2 | −4 … 4 | 5 |
| deflectors | room | −13.2 … −6.8 | 4 … 12 | 6 |

**Openings.** A plain doorway is 3.2 m wide and 2.8 m high (the Watch Room's own is 2.2 × 2.6, the
fore spine meets the fore corridor at the hall's full 4 × 4). The three locked doors (Bridge, and
the Flight Bay's fore and port doors) and the eight that open by themselves (`auto` in the table)
are 2.0 × 2.6. A door frame's jambs stand about 0.6 m into the room on each side of the opening:
leave that clear.

**Doors that open by themselves** (`autoDoor.ts`). With the ship's power out they are shut, dark and
solid. With it on they part when a player comes within 3.3 m and close again past 4.3 m, and the room
behind is neither drawn nor lit until its door has moved. Each has half its frame in each zone.

**Walls.** A zone's walls are 0.1 m thick (`SKIN` in `zoneShell.ts`) and stand just inside its
edge, so the room-facing surface is 0.1 m in from the table's number on every side. Mount with
`wallPoint(wall, along, y, out)`, where `out` is measured from that surface, not from the zone
edge. Anything placed on the table's own line is inside the wall and will not be seen.

**How a zone is built.** `shipBuild.ts` starts a group per zone, calls the zone's builder
(`src/ship/zones/*.ts`), puts a frame or door in each opening, then batches the group on its own
(`finishZone`). A builder gets a `ZoneBuild` and adds to four things:

- `z.group`: meshes. Everything is static and will be merged unless it is in `kit.noMerge`.
- `z.colliders`: a `Box3` for anything a player must not walk through.
- `z.ticks`: per-frame work, run only while the zone is drawn.
- `kit.fixtures`: lamps the light pool may light (see below). Never add a `THREE.Light`.

Rules a new prop must keep:

1. **Use the shared materials** (`kit.m.*`, `kit.dark`, `kit.paint`, `kit.hazard`, `kit.lens`,
   `kit.led`) and the helpers (`block`, `stencil`, `screen`, `deckStripe`). A new material is a
   new draw call in every view of the room; a new canvas is one more texture. Text goes through
   `stencil()`; a live display through `screen()`, one per room where it can be shared.
2. **Glow comes from the power stage.** A material that glows must be one ShipPower knows (the
   kit's lens and LED, a `screen()`, a `lamp()`), or be registered in `kit.ownLight` and driven by
   the room's own `setPower`. A constant emissive stays lit in the blackout.
3. **No lights at runtime.** The ship has a fixed pool of six point lights (four on Performance)
   that hop between the fixtures nearest the player (`lightPool.ts`). Register a fixture; do not
   add or remove a light.
4. **Keep the walks.** Each walk between objectives is at most 45 m and 15 s; Level 1's (wake to
   the power board) is within a metre of that. Nothing may stand in the line from the Watch Room's
   passage to Electrical's doorway, or in any doorway's 2 m of clear width.
   `node tools/collision-check.mjs` measures all of it. ORION's walking frame (D-56) finds its own way
   round whatever has a collider, and needs 1.15 m between two of them: `tools/test-rooms.mjs` takes it
   into every room behind a self-opening door and out again.
5. **Stay in the budget.** On Quality a mesh in view is a draw call (350 in all, 300,000
   triangles); on Performance the same against 150 and 150,000. A room's own dressing has stayed
   under about 30 meshes. `node tools/ship-count.mjs high` lists each zone's meshes;
   `node tools/perf-wake.mjs` measures every view, and `node tools/budget-scan.mjs low` counts from everywhere a
   player can stand: run it after adding anything that shows through a doorway.
6. **Nothing taller than its room, nothing through a wall.** A hall's ceiling is 4 m; a prop's
   collider goes back to the wall if the gap behind it is under 1 m, so no one can be wedged.
7. **Things to use** (the rooms behind the self-opening doors, and one in each older room). Call
   `use(z, id, at, size, { prompt, range, lines, settle, press })` (`zones/rooms/common.ts`).
   `settle` is somewhere to sit or lean: an eye height, a way to face, and a clear spot on the deck to
   get up to, which `collision-check.mjs` stands a player on. Nothing on the way to the helm may
   depend on one.
8. **Lettering, prints and still screens share four sheets** (`fittings.ts`, `Sheet`). A room asks for
   a rectangle and draws in it; a sheet that is full throws while the ship is being built, so give a
   print no more pixels than it is seen at. A canvas that is drawn again while the game runs must be
   made with `PAINT_CONTEXT`: one kept on the graphics card costs 40 to 60 ms each time on a laptop.
9. **Fill** (`node tools/room-density.mjs`): 1.5 to 4 things to 10 m², and no empty rectangle over
   30 m² outside the walking lanes. The map draws what a room is known by (`LANDMARKS` in the table).
10. **Signs.** Every junction has a direction sign that reads correctly from the way it is
   approached (`way()` in `halls.ts` swaps the arrow per placement). A room's name is over each
   doorway on the side that leads into it.

**What is drawn.** Only zones that can be seen through the openings in front of the camera
(`zoneSight.ts`), up to four openings deep; a shut door passes nothing. A zone's small parts can be
kept for whoever is near it (`z.lod`, used by the engine rooms). A zone is a few merged
meshes the size of its room, so it is all or nothing: a tall prop seen through a doorway costs the
whole room it stands in.

To look at a change: `node tools/ship-probe.mjs <outDir> --beat pilot --tier high name:x:z:yaw:pitch`
for one view, `node tools/capture-ship-tour.mjs` for the whole tour, `node tools/capture-rooms.mjs`
for the engine rooms and the eight rooms of D-58 (`docs/screens/engines-and-rooms/index.html`).

## The Watch Room

Every number here was measured, not guessed: kit-piece bounds come from
`node tools/kit-bounds.mjs <Category>/<Piece>` (raw glTF POSITION accessors), and placed-object
bounds come from `node tools/interior-audit.mjs reports/interior-nobatch.json` (world AABB of every
mesh in the live scene, with `?nobatch=1` so batching doesn't fuse them).

### Room shell (after the walls.ts corner/end-wall fix)

Room is `ROOM_W=12` (X), `ROOM_D=16` (Z), `ROOM_H=5` (Y), centred on the origin. The deck is at
y=0, the ceiling structure starts around y=4.4.

The **room-facing wall surfaces** — the planes props must sit in front of, never behind:

**The wall is stepped at y = 3.** The lower bay (`WallAstra_Straight`, y 0–3.02) and the upper cap
(`TopAstra_Straight` / `TopCables_Corner_Square_Inner`, y 3–5) are different pieces with different
face offsets, so there is a 0.35 m recess above waist height. Mount against the surface for the
height you are actually at:

| Wall | Lower surface (y 0–3.02) | Upper surface (y 3–5) | Hull side |
| --- | --- | --- | --- |
| left (-X) | `x = -5.565` | `x = -5.914` | out to `x = -6.77` |
| right (+X) | `x = +5.565` | `x = +5.914` | out to `x = +6.77` |
| console (-Z) | `z = -7.565` | `z = -7.914` | out to `z = -8.77` |
| aft, the two doors (+Z) | `z = +7.565` | `z = +7.914` | out to `z = +8.77` |

Anything at `|x| > 5.565` or `|z| > 7.565` **below y = 3** is inside the solid wall bay and will not
be visible at all. Above y = 3 the same coordinate is in the recess and is fine down to 5.914.
This is the trap that catches fixtures placed against `HALF_W = 6` / `HALF_D = 8`: mounting at
`|x| = 5.88` puts a fixture 0.03 proud of the upper wall but 0.32 *buried inside* the lower one, so
it reads as a fixture that vanishes below chest height. A wall-mounted prop of depth `d` sits
centred at `surface - d/2` on the room side of whichever surface its height selects.

Columns (`Column_Astra`) stand proud of the side walls at `x = ±5.45`, occupying
`x ∈ [-6.29, -5.08]` / `[5.08, 6.29]` at `z = ±2`. They are the only structure that legitimately
crosses the wall line; props must not overlap their `±0.48` protrusion.

The aft wall (since 2026-12-08, DECISIONS D-50) carries one doorway with no leaf, 2.2 m wide and
2.6 m high, centred on `x = -3.2`; the rest of the ship hangs off it (`aftWall.ts`). The wall is
1.2 m thick, from `z = 7.565` to `z = 8.77`. Where the second doorway was (`x = +3`) is wall. The
side walls run straight to the aft end (there are no corner pieces at `+Z`).

## Ceiling / floor

- Deck slab: `y ∈ [-0.2, 0]`, walkable surface `y = 0`.
- Ceiling slab: `y ∈ [4.88, 5.0]`. Beams, ducts and conduits hang below it.
- A prop taller than `y = 4.4` in open floor will hit ceiling structure.

## Player constraints (do not break these)

- Spawn `(0, 1.7, 4)`; the console is at `z ≈ -4.8`. Eye height is 1.7.
- Nothing new may block the walk from spawn to the console, and nothing may occupy eye height
  (`y ≈ 1.4–2.0`) over open floor along that lane.
- Keep every `ctx.interaction.register(...)` call working.

## Kit piece authoring convention

Kit wall pieces are authored in the **-X/-Z quadrant** of their tile, not centred:

    WallAstra_Straight             x [-2.774, -1.565]  z [-2, 2]      y [0, 3.02]
    TopAstra_Straight              x [-2.000, -1.914]  z [-2, 2]      y [3, 5]
    WallAstra_Corner_Square_Inner  x [-4.774,  0]      z [-4.774, 0]  y [0, 3.02]
    TopCables_Corner_Square_Inner  x [-4.169,  0]      z [-4.169, 0]  y [3, 5]
    Door_Frame_Square              x [-2.427, 2.427]   z [-0.253, 0.253]  y [0, 5]
    Door_DarkMetal                 x [-2.106,  0]      z [-0.102, 0.102]  y [0, 4.05]

So an unrotated straight bay is a **-X wall** (face at local `x = -1.565`) and an unrotated square
inner corner is the **-X/-Z corner**. `Door_DarkMetal` is a **single leaf covering half the
opening** — one placement leaves the other half of the doorway empty.

Yaw for a piece of this family is *not* `atan2(nx, nz)`: that spins the piece's local +Z, which is
its 4-unit length axis, not its face normal. Use the axis-aligned quarter turns in `walls.ts`.

## Tools

    node tools/kit-bounds.mjs Walls/WallAstra_Straight     # raw glTF bounds, per material
    node tools/interior-audit.mjs reports/interior-nobatch.json
    node tools/probe-pixel.mjs "<camX,camZ,yaw,pitch>" "<px,py>"   # what is at this screen pixel
    node tools/capture-room-sweep.mjs renders/<dir>        # yaw sweep from 6 standing spots
    node tools/imgtool.mjs crop <in.png> <out.png> <x> <y> <w> <h>

The dev server must be running on `http://localhost:5180/kethra-adventure/` for the browser tools.
