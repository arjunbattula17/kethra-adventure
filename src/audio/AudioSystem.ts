/**
 * Every sound in the game, synthesized with the Web Audio API (no audio files to download, license
 * or decode). The sound family is "glass and hum" (docs/STYLE_BIBLE.md): sine and triangle tones
 * with soft attacks, all tuned to A minor pentatonic so every UI sound sits in key with the music.
 *
 * Three buses feed the master: effects (UI and world sounds), music (the per-place beds) and the
 * ambient hums, which count as music for the volume sliders.
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
/** After the master, open: what closes over everything heard as somebody goes under (muffle). */
let hearing: BiquadFilterNode | null = null;
let sfxBus: GainNode | null = null;
let musicBus: GainNode | null = null;
/** Between the music bus and the master: the ship's beds, hums and music, ducked while the arcade plays. */
let ambienceDuck: GainNode | null = null;
/** The OFF-WATCH cabinet's chip music (src/arcade): the music slider's level, and not ducked with the ship. */
let arcadeBus: GainNode | null = null;
let unlocked = false;
let muted = false;
/** Hertz: past what anybody hears, and what is left of it under water. */
const HEARING_OPEN = 22000;
const HEARING_SHUT = 210;
const volumes = { master: 0.8, music: 0.6, sfx: 0.8 };
const masterLevel = () => (muted ? 0 : volumes.master * 0.62);
let held = false;
let overScene: { ctx: AudioContext; bus: GainNode; until: number } | null = null;
const overSceneLevel = () => masterLevel() * volumes.sfx;

// A minor pentatonic, A2 up to A6.
const A_MINOR_PENT = [110, 130.81, 146.83, 164.81, 196, 220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];

function newContext(): AudioContext | null {
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return Ctor ? new Ctor() : null;
}

function getCtx(): AudioContext | null {
  if (!ctx) {
    ctx = newContext();
    if (!ctx) return null;
    master = ctx.createGain();
    master.gain.value = masterLevel();
    hearing = ctx.createBiquadFilter();
    hearing.type = 'lowpass';
    hearing.frequency.value = HEARING_OPEN;
    hearing.Q.value = 0.4;
    master.connect(hearing);
    hearing.connect(ctx.destination);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = volumes.sfx;
    sfxBus.connect(master);
    musicBus = ctx.createGain();
    musicBus.gain.value = volumes.music;
    ambienceDuck = ctx.createGain();
    musicBus.connect(ambienceDuck);
    ambienceDuck.connect(master);
    arcadeBus = ctx.createGain();
    arcadeBus.gain.value = volumes.music;
    arcadeBus.connect(master);
  }
  return ctx;
}

/**
 * A footstep's 50 ms burst of decaying noise. It used to be generated fresh on every step: a new
 * buffer and a few thousand random samples, three times a second, all garbage for the collector a
 * moment later. Four takes made once and played in turn sound the same (the burst is filtered and
 * shorter than the ear can compare) and allocate nothing while walking.
 */
const footstepTakes: AudioBuffer[] = [];
let footstepTake = 0;
function footstepNoise(c: AudioContext): AudioBuffer {
  if (footstepTakes.length === 0) {
    const size = Math.floor(c.sampleRate * 0.05);
    for (let t = 0; t < 4; t++) {
      const buffer = c.createBuffer(1, size, c.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / size);
      footstepTakes.push(buffer);
    }
  }
  footstepTake = (footstepTake + 1) % footstepTakes.length;
  return footstepTakes[footstepTake];
}

function unlockOnGesture(): void {
  if (unlocked) return;
  const c = getCtx();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
  unlocked = true;
}

function toneOutput(): { ctx: AudioContext; bus: GainNode } | null {
  if (!held) return AudioSystem.eventOutput();
  if (document.hidden) return null;
  if (!overScene) {
    const c = newContext();
    if (!c) return null;
    const bus = c.createGain();
    bus.gain.value = overSceneLevel();
    bus.connect(c.destination);
    overScene = { ctx: c, bus, until: 0 };
  }
  return overScene;
}

/** One soft enveloped tone among the effects. The building block of every UI sound. */
function tone(freq: number, start: number, dur: number, opts: { type?: OscillatorType; vol?: number; attack?: number; detune?: number; lowpass?: number } = {}): void {
  const out = toneOutput();
  if (!out) return;
  const { ctx: c, bus } = out;
  const t0 = c.currentTime + start;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.value = freq;
  if (opts.detune) osc.detune.value = opts.detune;
  const vol = opts.vol ?? 0.12;
  const attack = opts.attack ?? 0.012;
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + attack);
  gain.gain.exponentialRampToValueAtTime(0.0008, t0 + attack + dur);
  let node: AudioNode = osc;
  if (opts.lowpass) {
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = opts.lowpass;
    osc.connect(f);
    node = f;
  }
  node.connect(gain);
  gain.connect(bus);
  osc.start(t0);
  const end = t0 + attack + dur + 0.05;
  osc.stop(end);
  if (overScene) overScene.until = Math.max(overScene.until, end);
}

/** A glassy note: the fundamental plus a quiet inharmonic partial, the "glass" in glass-and-hum. */
function glass(freq: number, start: number, dur: number, vol = 0.1): void {
  tone(freq, start, dur, { type: 'sine', vol });
  tone(freq * 2.76, start, dur * 0.5, { type: 'sine', vol: vol * 0.22 });
}

let lastHover = 0;

export type MusicPlace = 'title' | 'wren' | 'kethra' | 'vessek' | 'ending';

interface MusicBed {
  root: number[];
  cutoff: number;
  pluckEvery: [number, number];
  pluckRange: [number, number];
  pluckType: OscillatorType;
  lfo: number[];
}

const BEDS: Record<MusicPlace, MusicBed> = {
  // The Wren: a low warm drone with sparse plucks, the sound of a ship keeping itself alive.
  wren: { root: [55, 82.41, 110], cutoff: 700, pluckEvery: [4.5, 9], pluckRange: [8, 15], pluckType: 'triangle', lfo: [0.05, 0.07, 0.04] },
  // Kethra: an open fifth higher up, and wind-chime plucks with long tails.
  kethra: { root: [146.83, 220, 329.63], cutoff: 2200, pluckEvery: [2.5, 6], pluckRange: [12, 20], pluckType: 'sine', lfo: [0.09, 0.06, 0.11] },
  // The Anchorage: hums at three pitches pulsing at uneven rates, every ship's grid a little
  // different, and short metallic ticks.
  vessek: { root: [110, 164.81, 196], cutoff: 1100, pluckEvery: [1.4, 4], pluckRange: [10, 17], pluckType: 'triangle', lfo: [0.13, 0.21, 0.08] },
  title: { root: [110, 164.81, 246.94], cutoff: 1400, pluckEvery: [3.5, 7], pluckRange: [11, 18], pluckType: 'sine', lfo: [0.06, 0.05, 0.07] },
  ending: { root: [110, 164.81, 220, 277.18], cutoff: 2600, pluckEvery: [2, 4.5], pluckRange: [12, 20], pluckType: 'sine', lfo: [0.05, 0.07, 0.06, 0.04] },
};

export const AudioSystem = {
  init(): void {
    window.addEventListener('pointerdown', unlockOnGesture, { once: true });
    window.addEventListener('keydown', unlockOnGesture, { once: true });
  },

  /** Hold the game's sound where it is (the tab hidden, a panel over a cutscene), and pick up where it left off after. */
  setSuspended(suspended: boolean): void {
    if (!ctx || (!unlocked && !held && ctx.state !== 'running')) return;
    held = suspended;
    if (suspended) {
      ctx.suspend().catch(() => {});
      return;
    }
    ctx.resume().catch(() => {});
    if (!overScene) return;
    const { ctx: own, until } = overScene;
    overScene = null;
    window.setTimeout(() => own.close().catch(() => {}), Math.max(0, until - own.currentTime) * 1000);
  },

  /** Create the context now rather than on the first sound (see IntroScene.init). */
  prepare(): void {
    getCtx();
  },

  getVolumes(): { master: number; music: number; sfx: number } {
    return { ...volumes };
  },

  setVolume(bus: 'master' | 'music' | 'sfx', v: number): void {
    volumes[bus] = Math.max(0, Math.min(1, v));
    if (bus === 'master' && master) master.gain.value = masterLevel();
    if (bus === 'music' && musicBus) {
      musicBus.gain.cancelScheduledValues(0);
      musicBus.gain.value = volumes.music;
    }
    if (bus === 'music' && arcadeBus) arcadeBus.gain.value = volumes.music;
    if (bus === 'sfx' && sfxBus) sfxBus.gain.value = volumes.sfx;
    if (overScene) overScene.bus.gain.value = overSceneLevel();
  },

  /** The music and the rooms' background turned down to `to` of their level for `seconds`, and back: for something faint to be heard over them. */
  duck(to: number, seconds: number): void {
    if (!ctx || !musicBus) return;
    const { gain } = musicBus;
    const now = ctx.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(volumes.music * to, now, 0.2);
    gain.setTargetAtTime(volumes.music, now + seconds, 0.5);
  },

  /** Everything heard as from farther and farther under: 0 as it is, 1 all but gone. */
  muffle(k: number): void {
    if (!ctx || !hearing) return;
    const to = HEARING_OPEN * (HEARING_SHUT / HEARING_OPEN) ** Math.min(1, Math.max(0, k));
    hearing.frequency.setTargetAtTime(to, ctx.currentTime, k <= 0 ? 0.02 : 0.12);
  },

  /** How far up the frequencies hearing goes now, in hertz (the test tools read it). */
  hearsUpTo(): number {
    return hearing?.frequency.value ?? HEARING_OPEN;
  },

  /** The sound button: everything off, or back at the sliders' levels. */
  setMuted(on: boolean): void {
    muted = on;
    if (master) master.gain.value = masterLevel();
    if (overScene) overScene.bus.gain.value = overSceneLevel();
  },

  /** The master bus's gain as it stands: 0 while muted (the test tools read it). */
  outputLevel(): number {
    return master?.gain.value ?? 0;
  },

  /** Whether sound can be heard yet: the player has clicked or pressed a key, and the tab is not hidden. */
  running(): boolean {
    return unlocked && ctx?.state === 'running';
  },

  /** The context and the music bus, for the composed tracks (audio/Music.ts); null without Web Audio. */
  musicOutput(): { ctx: AudioContext; bus: GainNode } | null {
    const c = getCtx();
    return c && musicBus ? { ctx: c, bus: musicBus } : null;
  },

  /**
   * The ship's sound (its beds, hums and music) brought down to `level` of itself over a third of a
   * second, or back up with 1: the OFF-WATCH cabinet plays over it at 40 % (DECISIONS D-55).
   */
  duckAmbience(level: number): void {
    const c = getCtx();
    if (!c || !ambienceDuck) return;
    ambienceDuck.gain.cancelScheduledValues(c.currentTime);
    ambienceDuck.gain.setTargetAtTime(level, c.currentTime, 0.1);
  },

  /** How far the ship's sound is ducked now (1 is not at all), for the test tools. */
  ambienceLevel(): number {
    return ambienceDuck?.gain.value ?? 1;
  },

  /** The context and the arcade's music bus; null without Web Audio. */
  arcadeOutput(): { ctx: AudioContext; music: GainNode; effects: GainNode } | null {
    const c = getCtx();
    return c && arcadeBus && sfxBus ? { ctx: c, music: arcadeBus, effects: sfxBus } : null;
  },

  setMasterVolume(v: number): void {
    this.setVolume('master', v);
  },

  /** The context and the effects bus, for a sound built elsewhere (audio/singularitySound.ts); null without Web Audio. */
  effectsOutput(): { ctx: AudioContext; bus: GainNode } | null {
    const c = getCtx();
    return c && sfxBus ? { ctx: c, bus: sfxBus } : null;
  },

  eventOutput(): { ctx: AudioContext; bus: GainNode } | null {
    const out = AudioSystem.effectsOutput();
    return unlocked || out?.ctx.state === 'running' ? out : null;
  },

  playTone(freq: number, duration: number, type: OscillatorType = 'sine', volume = 0.15): void {
    tone(freq, 0, duration, { type, vol: volume });
  },

  // ---- interaction classes (STYLE_BIBLE.md, Sound) ----

  /** Hover: a 30 ms glass tick, throttled so sweeping across a menu doesn't buzz. */
  playHover(): void {
    const now = performance.now();
    if (now - lastHover < 45) return;
    lastHover = now;
    tone(1760, 0, 0.03, { type: 'triangle', vol: 0.018 });
  },

  /** Confirm: two notes rising a fifth. */
  playConfirm(): void {
    glass(440, 0, 0.12, 0.07);
    glass(659.25, 0.06, 0.16, 0.07);
  },

  /** Cancel / close: two notes falling a fourth. */
  playCancel(): void {
    glass(440, 0, 0.1, 0.05);
    glass(329.63, 0.055, 0.14, 0.05);
  },

  /** Collect / record: a quick three-note arpeggio. */
  playCollect(): void {
    glass(880, 0, 0.18, 0.06);
    glass(1046.5, 0.07, 0.2, 0.055);
    glass(1318.51, 0.14, 0.34, 0.05);
  },

  /** Success: a bloom, an A minor triad with a slow attack and a shimmering octave. */
  playSuccess(): void {
    for (const [f, d] of [[220, 0], [261.63, 0.02], [329.63, 0.04], [440, 0.06]] as const) {
      tone(f, d, 1.6, { type: 'sine', vol: 0.06, attack: 0.18 });
    }
    tone(880, 0.25, 1.4, { type: 'sine', vol: 0.03, attack: 0.3, detune: 6 });
    tone(880, 0.25, 1.4, { type: 'sine', vol: 0.03, attack: 0.3, detune: -6 });
  },

  /** Fail: a soft, muffled low dyad. Never harsh: failing here is information, not punishment. */
  playFail(): void {
    tone(110, 0, 0.35, { type: 'triangle', vol: 0.09, lowpass: 500 });
    tone(116.54, 0.02, 0.35, { type: 'triangle', vol: 0.07, lowpass: 500 });
  },

  /** Level start: the scan line's rising filtered sweep. */
  playLevelStart(): void {
    const c = getCtx();
    if (!c || !sfxBus) return;
    const len = 0.6;
    const buffer = c.createBuffer(1, Math.floor(c.sampleRate * len), c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((i / data.length) * Math.PI);
    const src = c.createBufferSource();
    src.buffer = buffer;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 6;
    bp.frequency.setValueAtTime(220, c.currentTime);
    bp.frequency.exponentialRampToValueAtTime(2600, c.currentTime + len);
    const g = c.createGain();
    g.gain.value = 0.08;
    src.connect(bp);
    bp.connect(g);
    g.connect(sfxBus);
    src.start();
    glass(659.25, 0.45, 0.4, 0.04);
  },

  /** Level end: a resolved four-note cadence, landing home on A. */
  playLevelEnd(): void {
    [523.25, 587.33, 659.25, 880].forEach((f, i) => glass(f, i * 0.16, i === 3 ? 1.2 : 0.3, 0.07));
    tone(220, 0.48, 1.4, { type: 'sine', vol: 0.05, attack: 0.1 });
  },

  // Older names, kept pointing at the new family so every call site speaks the same language.
  playChime(): void {
    this.playCollect();
  },
  playError(): void {
    this.playFail();
  },
  playUiClick(): void {
    this.playConfirm();
  },

  /** Leaving the title for the game: the engines opening up (a rising band of noise over a low hum) and a rising fifth. */
  playLaunch(): void {
    const c = getCtx();
    if (!c || !sfxBus) return;
    const t0 = c.currentTime;
    const length = Math.floor(c.sampleRate * 1.2);
    const buffer = c.createBuffer(1, length, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const noise = c.createBufferSource();
    noise.buffer = buffer;
    const band = c.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 1.1;
    band.frequency.setValueAtTime(160, t0);
    band.frequency.exponentialRampToValueAtTime(1700, t0 + 0.9);
    const gain = c.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(0.045, t0 + 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 1.15);
    noise.connect(band);
    band.connect(gain);
    gain.connect(sfxBus);
    noise.start(t0);
    noise.stop(t0 + 1.2);
    tone(110, 0, 1.0, { type: 'sine', vol: 0.06, attack: 0.2, lowpass: 400 });
    glass(440, 0.05, 0.5, 0.05);
    glass(659.25, 0.16, 0.6, 0.045);
  },

  /** A distant signal on the title (Isilthe's Choir, TitleScene): a breath of radio static and two faint falling notes. Very quiet. */
  playSignal(): void {
    const c = getCtx();
    if (!c || !sfxBus) return;
    const t0 = c.currentTime;
    const length = Math.floor(c.sampleRate * 0.4);
    const buffer = c.createBuffer(1, length, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const noise = c.createBufferSource();
    noise.buffer = buffer;
    const band = c.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 3;
    band.frequency.value = 2400;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(0.006, t0 + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0003, t0 + 0.38);
    noise.connect(band);
    band.connect(gain);
    gain.connect(sfxBus);
    noise.start(t0);
    noise.stop(t0 + 0.4);
    tone(1318.5, 0.08, 0.35, { type: 'sine', vol: 0.01, attack: 0.02 });
    tone(987.8, 0.3, 0.6, { type: 'sine', vol: 0.008, attack: 0.03 });
  },

  playFootstep(surface: 'metal' | 'organic' = 'metal'): void {
    const c = getCtx();
    if (!c || !sfxBus) return;
    const noise = c.createBufferSource();
    noise.buffer = footstepNoise(c);
    const filter = c.createBiquadFilter();
    filter.type = surface === 'metal' ? 'highpass' : 'lowpass';
    filter.frequency.value = surface === 'metal' ? 900 : 400;
    const gain = c.createGain();
    gain.gain.value = 0.06;
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(sfxBus);
    noise.start();
  },

  /** A note of the Rite: a struck-glass tone at `freq`, with its octave below under it. */
  playBreath(freq: number): void {
    glass(freq, 0, 0.9, 0.07);
    tone(freq / 2, 0.02, 1.2, { type: 'sine', vol: 0.04, attack: 0.08 });
  },

  /** A landing thump, scaled by how far the player fell. */
  playLand(strength: number): void {
    tone(70, 0, 0.14, { type: 'sine', vol: 0.05 + 0.08 * Math.min(1, strength), lowpass: 300 });
  },

  startAmbient(baseFreq: number, volume = 0.05): () => void {
    const c = getCtx();
    if (!c || !musicBus) return () => {};
    const osc1 = c.createOscillator();
    const osc2 = c.createOscillator();
    const gain = c.createGain();
    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.value = baseFreq;
    osc2.frequency.value = baseFreq * 1.01;
    gain.gain.setValueAtTime(0, c.currentTime);
    gain.gain.linearRampToValueAtTime(volume, c.currentTime + 2);
    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(musicBus);
    osc1.start();
    osc2.start();
    let stopped = false;
    return () => {
      if (stopped) return;
      stopped = true;
      const now = c.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + 1);
      osc1.stop(now + 1.1);
      osc2.stop(now + 1.1);
    };
  },

  /**
   * A generative music bed for a place: a slowly breathing chord under a lowpass, and sparse plucks
   * picked from the pentatonic scale at irregular intervals, so it never loops audibly. Returns a
   * stop function that fades it out.
   */
  /** Starts a place's bed; the function it returns fades it out, over 2 s unless told otherwise. */
  startMusic(place: MusicPlace): (fadeSeconds?: number) => void {
    const c = getCtx();
    if (!c || !musicBus) return () => {};
    const bed = BEDS[place];
    const out = c.createGain();
    out.gain.setValueAtTime(0, c.currentTime);
    out.gain.linearRampToValueAtTime(1, c.currentTime + 4);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = bed.cutoff;
    lp.connect(out);
    out.connect(musicBus);
    // A feedback delay gives the plucks a sense of space.
    const delay = c.createDelay(2);
    delay.delayTime.value = 0.42;
    const fb = c.createGain();
    fb.gain.value = 0.32;
    delay.connect(fb);
    fb.connect(delay);
    delay.connect(out);

    const oscs: OscillatorNode[] = [];
    bed.root.forEach((f, i) => {
      for (const det of [-5, 5]) {
        const o = c.createOscillator();
        o.type = i === 0 ? 'sine' : 'triangle';
        o.frequency.value = f;
        o.detune.value = det;
        const g = c.createGain();
        g.gain.value = (i === 0 ? 0.05 : 0.022) / bed.root.length * 2;
        // Each voice breathes at its own rate.
        const lfo = c.createOscillator();
        lfo.frequency.value = bed.lfo[i % bed.lfo.length];
        const lfoGain = c.createGain();
        lfoGain.gain.value = g.gain.value * 0.6;
        lfo.connect(lfoGain);
        lfoGain.connect(g.gain);
        o.connect(g);
        g.connect(lp);
        o.start();
        lfo.start();
        oscs.push(o, lfo);
      }
    });

    let stopped = false;
    let timer = 0;
    const note = (f: number) => {
      const t0 = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = bed.pluckType;
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.028, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0006, t0 + (place === 'vessek' ? 0.35 : 2.2));
      o.connect(g);
      g.connect(lp);
      g.connect(delay);
      o.start(t0);
      o.stop(t0 + 2.4);
    };
    const pluck = () => {
      if (stopped) return;
      const [lo, hi] = bed.pluckRange;
      const f = A_MINOR_PENT[lo + Math.floor(Math.random() * (hi - lo))];
      if (c.state === 'running') note(f);
      const [a, b] = bed.pluckEvery;
      timer = window.setTimeout(pluck, (a + Math.random() * (b - a)) * 1000);
    };
    timer = window.setTimeout(pluck, 1500);

    return (fadeSeconds = 2) => {
      if (stopped) return;
      stopped = true;
      window.clearTimeout(timer);
      const now = c.currentTime;
      out.gain.cancelScheduledValues(now);
      out.gain.setValueAtTime(out.gain.value, now);
      out.gain.linearRampToValueAtTime(0, now + fadeSeconds);
      for (const o of oscs) o.stop(now + fadeSeconds + 0.1);
    };
  },
};
