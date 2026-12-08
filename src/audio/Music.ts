import { AudioSystem } from './AudioSystem';

/**
 * The composed music (DECISIONS D-49): one looping track for each section of the game, crossfaded
 * as the game moves between them. The tracks are the team's own files in public/music, named in
 * public/music/tracks.json (README.md there says what to export). A section with no track yet
 * falls back to the synthesized bed the game has always had, so tracks can arrive one at a time.
 *
 * A track is decoded whole and looped by the audio clock (an AudioBufferSourceNode), which is the
 * one way a browser loops without a gap. All of it goes through the music bus, so the Music slider
 * and the mute button govern it like the rest.
 */
export type MusicSection = 'opening' | 'ship' | 'puzzle' | 'asteroids' | 'finale';
const SECTIONS: MusicSection[] = ['opening', 'ship', 'puzzle', 'asteroids', 'finale'];

/** Seconds a section takes to fade in while the last one fades out. */
const CROSSFADE = 2;
/** The finale comes in under full volume, and `swell` brings it up as the end screen's wordmark lights. */
const FINALE_START = 0.7;
/** The synthesized bed a section has when it has no track; null is silence (the scene's own ambience). */
const FALLBACK: Record<MusicSection, 'wren' | null> = { opening: null, ship: 'wren', puzzle: 'wren', asteroids: 'wren', finale: null };
/** A file in public/music itself: a plain name, no folders. */
const FILE = /^[a-z0-9_-]+\.(ogg|wav|mp3|m4a)$/;

interface Track {
  buffer: AudioBuffer;
  loopStart: number;
  loopEnd: number;
  gain: number;
}

const tracks = new Map<MusicSection, Track>();
let loading: Promise<void> | null = null;
let wanted: MusicSection | null = null;
let playing: { section: MusicSection; source: AudioBufferSourceNode; gain: GainNode; level: number } | null = null;
let bed: { place: 'wren'; stop: (fadeSeconds?: number) => void } | null = null;

async function loadTracks(): Promise<void> {
  const out = AudioSystem.musicOutput();
  if (!out) return;
  const base = `${import.meta.env.BASE_URL}music/`;
  let manifest: Record<string, unknown>;
  try {
    manifest = (await (await fetch(`${base}tracks.json`)).json()) as Record<string, unknown>;
  } catch {
    return;
  }
  for (const section of SECTIONS) {
    const entry = manifest[section];
    const spec = typeof entry === 'string' ? { file: entry } : (entry as { file?: unknown; loopStart?: unknown; loopEnd?: unknown; gain?: unknown } | undefined);
    if (!spec || typeof spec.file !== 'string' || !FILE.test(spec.file)) continue;
    // One track at a time, and a bad one costs only itself: the section keeps its synthesized bed.
    try {
      const data = await (await fetch(base + spec.file)).arrayBuffer();
      const buffer = await out.ctx.decodeAudioData(data);
      const seconds = (v: unknown, fallback: number) => (typeof v === 'number' && v >= 0 && v <= buffer.duration ? v : fallback);
      tracks.set(section, {
        buffer,
        loopStart: seconds(spec.loopStart, 0),
        loopEnd: seconds(spec.loopEnd, buffer.duration),
        gain: typeof spec.gain === 'number' ? Math.max(0, Math.min(1, spec.gain)) : 1,
      });
      // The section it belongs to may already be on screen with its fallback playing.
      if (wanted === section) start(section);
    } catch (err) {
      console.warn(`[music] ${spec.file} did not load`, err);
    }
  }
}

function fadeOutPlaying(seconds: number): void {
  const out = AudioSystem.musicOutput();
  if (!playing || !out) return;
  const { source, gain } = playing;
  const now = out.ctx.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(gain.gain.value, now);
  gain.gain.linearRampToValueAtTime(0, now + seconds);
  source.stop(now + seconds + 0.05);
  playing = null;
}

/** Brings `section` in over the crossfade: its track when there is one, its synthesized bed when not. */
function start(section: MusicSection): void {
  const out = AudioSystem.musicOutput();
  if (!out) return;
  const track = tracks.get(section);
  const place = track ? null : FALLBACK[section];
  if (bed && bed.place !== place) {
    bed.stop(CROSSFADE);
    bed = null;
  }
  if (playing?.section !== section || !track) fadeOutPlaying(CROSSFADE);
  if (track && playing?.section !== section) {
    const now = out.ctx.currentTime;
    const source = out.ctx.createBufferSource();
    source.buffer = track.buffer;
    source.loop = true;
    source.loopStart = track.loopStart;
    source.loopEnd = track.loopEnd;
    const gain = out.ctx.createGain();
    const level = track.gain * (section === 'finale' ? FINALE_START : 1);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(level, now + CROSSFADE);
    source.connect(gain);
    gain.connect(out.bus);
    source.start();
    playing = { section, source, gain, level: track.gain };
  } else if (place && !bed) {
    bed = { place, stop: AudioSystem.startMusic(place) };
  }
}

export const Music = {
  /** Starts fetching and decoding the tracks named in tracks.json, in the background. */
  load(): void {
    loading ??= loadTracks();
  },

  /** The section the game is in now. Asking for the one already playing does nothing. */
  play(section: MusicSection): void {
    if (section === wanted) return;
    wanted = section;
    this.load();
    start(section);
  },

  /** Whether `section` has a composed track (a scene with its own stand-in sound asks). */
  hasTrack(section: MusicSection): boolean {
    return tracks.has(section);
  },

  /** The finale up to full volume over `seconds`: the end screen calls it as the wordmark lights. */
  swell(seconds: number): void {
    const out = AudioSystem.musicOutput();
    if (!playing || playing.section !== 'finale' || !out) return;
    const now = out.ctx.currentTime;
    playing.gain.gain.cancelScheduledValues(now);
    playing.gain.gain.setValueAtTime(playing.gain.gain.value, now);
    playing.gain.gain.linearRampToValueAtTime(playing.level, now + seconds);
  },

  /** What is playing, for the test tools (tools/test-wake-flow.mjs --music). */
  state(): { section: MusicSection | null; track: MusicSection | null; loops: boolean; level: number; bed: string | null } {
    return { section: wanted, track: playing?.section ?? null, loops: playing?.source.loop ?? false, level: playing?.gain.gain.value ?? 0, bed: bed?.place ?? null };
  },
};
