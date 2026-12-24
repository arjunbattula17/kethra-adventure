# Performance check on real laptops (one page)

Emulation on one machine can't stand in for real hardware. Run this on as many of these as you can
find, in **Chrome** and in **Edge**, and paste the filled tables back to the person doing perf work.

| # | Machine | What counts |
|---|---|---|
| a | The oldest laptop you can find | Intel HD/UHD graphics, 4–8 GB of memory |
| b | A school Chromebook | Celeron or MediaTek, 4 GB |
| c | Any ordinary laptop | Intel Iris Xe or Ryzen graphics |
| d | A gaming laptop | RTX 3050 or better, or an Apple M-series |

## Before you start

1. Plug the laptop in. On battery below 20 % the game caps itself at 30 fps on purpose, and Windows
   slows the processor.
2. Close other tabs and apps. Use a normal window (not incognito) and the live link.
3. Open the game with `?fps` added to the link (for example
   `https://arjunbattula17.github.io/kethra-adventure/?fps`), or press the **`** key (backquote, under
   Esc) at any time. The readout in the top right shows fps, frame times (p50, p95, max), frames over
   50 ms, draw calls, the tier (Performance, Balanced or Quality), the render scale and the GPU name.
4. Leave Settings → Graphics on **Auto**. Don't change it during the run.

## During the run

Play the whole game once, normally. At each beat, glance at the readout and write down the **fps**
and the **max** frame time. Under "Stutter?", write **no**, **once** or **often** for anything you
*felt*: a freeze, a jerk when something appears, the mouse lagging.

Machine: ______________________ Browser: __________ GPU shown in the readout: ______________________

Tier the game picked (shown in the readout once you are aboard): ______________

| Beat | fps | max ms | Stutter? | Notes |
|---|---|---|---|---|
| Title (wait 10 s) | | | | |
| New game: the black hole | | | | |
| The cinematic (cold open) | | | | |
| Waking up on the floor | | | | |
| Walk to the console | | | | |
| Relink (the power board) | | | | |
| The lights come back (flicker, wave, turn) | | | | |
| Door A locked → Bypass A | | | | |
| Door A opens (the room appears) | | | | |
| Flight Bay walk, sitting down | | | | |
| The flight to Kethra: setting off, the thickest rocks, arriving | | | | |
| Standing up, door B, Bypass B | | | | |
| Door B opens, pilot room | | | | |
| The pilot's seat, the pull-out, the ship ring | | | | |
| End card → back to the title | | | | |

Longest freeze between scenes (count it in seconds): ______

Anything that looked wrong or broken: ________________________________________________

## Then

- If any beat says **often**, try once more with Settings → Graphics → **Performance** and note
  whether it went away.
- Paste the table back (a photo is fine). The perf suite (`npm run perf`) can only emulate a slow
  laptop; these tables say what judges will actually see.
