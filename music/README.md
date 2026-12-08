# Music

The game plays one looping track for each section and crossfades between them
(`src/audio/Music.ts`). Until a section has a track here, the game's built-in synthesized
music plays for it instead, so tracks can be added one at a time.

## Adding a track

1. Export the track and put the file in this folder.
2. Add its line to `tracks.json`, by section name.

```json
{
  "opening": "opening.ogg",
  "ship": "ship.ogg",
  "puzzle": "puzzle.ogg",
  "asteroids": "asteroids.ogg",
  "finale": "finale.ogg"
}
```

| Section     | Plays during                                             | Brief                                             |
|-------------|----------------------------------------------------------|---------------------------------------------------|
| `opening`   | The opening space cutscene                               | Mysterious, chord-based space theme               |
| `ship`      | Walking around inside the ship                           | Sparse, simple melody on the same key notes       |
| `puzzle`    | The lights puzzle and both door-lock puzzles             | Faster, gadgety, slightly clunky                  |
| `asteroids` | The asteroid minigame                                    | The climax: loud and intense                      |
| `finale`    | The pilot chair, the last shot and the end screen        | The space chords again, stronger                  |

The finale starts a little under full volume and rises to full as the KETHRA wordmark
lights on the end screen.

## File format

- **OGG Vorbis (`.ogg`)**, 44.1 kHz stereo, is the one to use: it loops with no gap and
  the files are small. **WAV (`.wav`)** also loops with no gap but the files are large.
- Avoid MP3: the format pads each file with a few milliseconds of silence, which is heard
  as a click or a gap every time the track loops. (`.mp3` and `.m4a` will still play.)
- File names: lower case, letters, digits, `-` and `_` only, no spaces.
- Export each track so that its last sample leads straight back into its first. The game
  loops the whole file.
- Keep each loop under about 90 seconds. A track is held in memory uncompressed while the
  game runs: one minute of stereo audio is about 21 MB.
- Master every track to a similar loudness; the game does not level them.

## Optional: a loop inside the file

A track with a lead-in or a tail can name the part that repeats, in seconds, and a volume
from 0 to 1:

```json
{ "ship": { "file": "ship.ogg", "loopStart": 2.5, "loopEnd": 62.5, "gain": 0.8 } }
```

The lead-in plays once, then the part from `loopStart` to `loopEnd` repeats.

## Sound and volume in the game

The speaker button in the top right corner (or the **N** key) turns all sound off and on.
Settings (the **O** key) has separate sliders for master volume, music and effects.
