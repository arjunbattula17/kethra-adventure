# Intro — "Cold Start"

## Concept
The *Wren*, the ship the player has just seen on the title, crosses the dark with its lamps lit and
its engines burning. Then the sky goes white (light from everywhere at once, exactly as the last
travel log describes), and every system on the hull dies. The ship drifts, cold. Then it boots: the
port beacon blinks, a wave of amber emergency light sweeps its lamps bow to stern, the engine
chambers warm, a glow settles into the bridge, and the engines cough three times and die. That failure is the game's
goal. Four short lines of exposition ride those beats, one at a time, so a first-time player
finishes knowing where they are, what went wrong, and what to do.

## The ship
It is the title's (`title/titleShip.ts`), the one the last shot flies too, at the same 0.72 of its
built size and in the title's own light. Its shader lights itself, so the scene has no lights: the
star, the white sky's flood, the lamps and the front that brings them on, the light from the bridge
and the engines are all its uniforms (`HullShade`). Its two beacons (`shipBeacons.ts`) are the last
shot's as well. The white sky leaves it under another star than it found it: the light changes side
while the picture is white. Until 2026-12-24 the opening flew a hull of its own, a small freighter
(DECISIONS D-57). `tools/test-ship.mjs` checks that it is the title's ship and that each beat falls
where its hull has a lamp, a beacon or an engine.

## Length: 20.5 s of picture, then the existing 1.2 s fade
*History: 31.5 s originally, 13.2 s after the first rework, 24.1 s after the second, 20.5 s now
(DECISIONS D-52, 2026-12-10: the whole run had to come inside 4:30).*
- **Why longer than 13.2 s:** the exposition needs reading time. Each line is on screen for
  2 s + 0.28 s per word: a nine-word line is up for 4.5 s, two words a second, while the eye also
  follows the motion (it was 2.5 s + 0.35 s per word until D-52). Four lines of 9, 9, 10 and
  8 words come to 18.1 s, plus 0.2 s gaps, the white sky's own beat and a 0.6 s lead-in.
- **What D-52 took out:** nothing of the picture or the text. The first two lines and the white
  sky are where they were; everything after the white sky is the same beats about a fifth
  quicker, and the lines are up a little less long.
- **Why four lines, not three or six:** background (where, why), event (what happened), status
  (what still works), goal. Each answers one of the three questions a first-time player needs,
  and the goal gets its own line so it's the last thing read.
- **What the extra time bought visually:** the white-sky event itself. The old intro started on
  an already-dead ship; now the player sees it die, so the reboot and the engines' failure mean
  something.

## Timeline (seconds on the scene clock; all values in `LINES` / `TIMELINE` / `LEVEL` in IntroScene.ts)
The clock starts on the scene's first frame (see *Loading* below).

| t | Beat | Picture | Text (one line at a time) |
|---|------|---------|---------------------------|
| 0.0 → 1.6 | anticipation | The running ship from behind and above, the title's view from its other side: blue-white lamps, engines burning into the lens, stars streaming past, and its star beyond it in the picture, low in a blue sky, streaming round the hull. The camera begins one move along its flank (`CAMERA`, each place with its own time) and is always leaving one place for the next. It looks a little under the ship, which stays clear of the caption until the push in. | |
| 0.6 → 5.1 | background | Slow truck past the running ship; dust parallax | "Day 23 past the Kessic Drift, hunting lost ships." |
| 5.85 → 6.4 | the breath | The stars, the star and the sound draw in | |
| 6.4 → 8.8 | **the white sky** | The star opens until the whole sky is one white (rise 0.5 s easeOut, hold 0.3 s, fall 1.6 s). The ship is a black shape on it, only its lamps alight, and they stutter out. At 6.95, while there is nothing but white, the sky, its star and the light on the hull are changed for the others. The dark comes back from the far side in; what was loose on the ship hangs round it, frozen | |
| 6.55 → 11.05 | event | The dead hull under a green sky nobody has a chart of. The line is dark ink, with no scrim behind it, while the sky is white (`.intro-text.on-white`) | "Then the sky went white. The Wren went dark." |
| 11.05 | first sign of life | Port beacon's first blink + low tone | |
| 11.3 → 16.1 | status | 11.7 emergency power goes down the hull (easeInOutSine, 2.6 s), each lamp it comes to striking over-bright and settling (`STRUCK`); 13.6 a faint flame gathers at the stern + hum; 14.4 light in the bridge (easeInOutSine, 1.9 s); **15.35 engines cough three times and die**, seen from abeam: a light and a breath of ice from the stern, a shove, and every lamp browning out while it lasts, just as the reader reaches "No engines" | "Emergency power only. No engines, no charts, no familiar stars." |
| 16.3 → 20.5 | goal | In to the bridge, at last, and every other light going down until it is the one thing lit | "Get the Wren flying. Find the way home." (accent colour) |
| 20.5 | hand-off | `finish()` → GameFlow's fade to black → interior | |

**Text rules, enforced in code:** each line's hide time is computed from its own word count
(`readSeconds`), so rewording a line in `src/content/strings.ts` retimes it automatically.
`tools/intro-check.mjs` checks one-line-at-a-time, word counts (at most 12 per line, 36 total
against a 70 limit) and on-screen time on every run.

**Text motion:** words rise in with a 45 ms stagger (ease-out), an amber rule draws in above the
line, and the line leaves by easing out upward (ease-in). That is the same easing family as the
picture's entrances and settles. A soft radial scrim in the lower-left guarantees contrast over
anything, including the white-sky beat, without slowing the animation.

## Color, light, type
- **Dominant:** two skies with the same clouds in them (`cinema/nebula.ts`): blue, with a warm star, until
  the white; then turned right round, green and violet, with a cold one. The ship is dark against both, its
  edges and deck picked out by whichever star is behind it and a low cool fill from our side.
- **Accent:** the game's amber (`--accent #d9a441`). The lamps run blue-white under normal
  power, then answer in `#ffb45a` emergency amber after the reboot; the light in the bridge, the text
  rule and the goal line are also amber.
- **Event colour:** the white sky, the only time the frame goes light. It swells once and dies away once;
  nothing in it flickers.
- **Type:** Rajdhani 600, sentence case, 2.7 vh (clamped 18–48 px), lower-left inside the
  letterbox picture area. Checked at 1280×720, 1024×768 (4:3), 1440×900 (16:10), 1920×1080,
  2560×1080 (21:9) and 3840×2160.
- **Grade:** three of its own (`LOOK`): the running ship, the white, and the cold after it.
- **Depth:** the sky, its clouds and its stars (far), the streaks that stream past while the ship runs, a sparse
  near dust layer the camera trucks through (parallax), then the hull.

## Loading
The ship is built behind this scene, in paced pieces (`GameFlow.bootIntro`, `BackgroundPrep`,
`core/prepare.ts`). The clock runs through that from the first frame: the opening's first five
seconds are a slow drift and one line of text, which a stalled frame or two does not hurt. Only if
the build is still going at 5.0 s (`TIMELINE.buildHold`) does the clock wait there, up to
`SHIP_BUILD_HOLD_MS`. Until D-52 the clock did not start until the build was done and frames had
been steady for a third of a second: 9.1 s of the same held shot with nothing said, measured on
the dev PC. The skip is offered from the first frame; one made while the scene is still being
uncovered is carried out as soon as that is done (`GameFlow.introEndedEarly`). Whatever is left
of the ship's preparation when the opening ends finishes behind the handover's loading bar.

## Performance budget (low tier = the reference low-end target)
Measured with `tools/intro-check.mjs` on the production build, Chrome, 1920×1080, on the dev
machine (RTX 4060). The low-tier row adds 4x CPU throttling as a stand-in for a weak laptop. No
integrated-GPU hardware was available, so GPU cost on a UHD 620 class part is an estimate from
draw/triangle counts, not a measurement.

The frame times are from 2026-09-24, with the ship of that time, and have not been taken again. The
counts are of the title's ship, 2026-12-24 (`docs/PERF_LOG.md`).

| Item | Budget | Result | Why it fits |
|------|--------|--------|-------------|
| Frame time, low, 4x CPU | ≤16.6 ms, no spike >33 ms | p50 16.7, p95 18.2, p99 32.7 ms, no long tasks | 12 draw calls, 43k triangles |
| Frame time, low, 1x CPU | same | p50 16.7 ms, no long tasks; scattered 34–66 ms frames | These land at different beats run to run with no main-thread work behind them, matching this machine's measured vsync jitter, not intro content |
| Draw calls | ≤25 on low | 12 on low, 22 on high (+1 for the white shell during its 2.4 s, +1 while a beacon is lit) | The ship is three draws; the shell is hidden outside its beat |
| Programs | no compile mid-sequence | all built in the warm-up frame | There are no lights to add: only uniforms change after that |
| Full-screen post | ≤2 passes on low | Low: grade + output (bloom/AO off), and until 8.4 s the screen pass before them (`cinema/cinePass.ts`: 12 taps on low, 18 on medium, 32 on high) | It is taken out of the chain while it would change nothing |
| Particles | hard cap | Dust: 90 on low, 220 on high, static buffer | No per-frame CPU work; motion comes only from the camera |
| Sky texture | no 4K on low | None: the sky is made in code (`spaceSky.ts`) | |
| Fonts / audio | no first-use hitch | `displayFontsReady()` awaited and `AudioSystem.prepare()` called in `init()` | The lazy AudioContext cost ~30–50 ms on the first tone |
| Per-frame allocation | 0 | Scratch vectors, a shared matrix uniform, index-pointer beat cues, text elements pre-built in `init()` (the update path only toggles classes) | |
