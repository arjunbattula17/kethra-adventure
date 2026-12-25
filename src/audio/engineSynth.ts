/**
 * The engines' one-off sounds (DECISIONS D-58), worked out sample by sample once, off the page's thread
 * (engineSynth.worker.ts), and then only played back: the thud of a piston landing, the clank as one tops out, a relief valve's
 * hiss, the pressure stack's roar with the hull groaning under it. All of it is this game's own, made
 * here from noise and tones; nothing is recorded or taken from anywhere.
 *
 * Plain arithmetic with no Web Audio, so tools/test-engine.mjs can measure it in Node.
 */
export interface EngineSamples {
  /** A piston landing: the lighter three of the wave, and the last, which carries it. */
  thud: Float32Array;
  slam: Float32Array;
  clank: Float32Array;
  hiss: Float32Array;
  roar: Float32Array;
}

const TAU = Math.PI * 2;

/** A repeatable stream of noise, -1 to 1. */
function noise(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

/** A one-pole low-pass whose cutoff can change as it runs. */
function lowpass(rate: number): (x: number, hz: number) => number {
  let y = 0;
  return (x, hz) => {
    y += (1 - Math.exp((-TAU * hz) / rate)) * (x - y);
    return y;
  };
}

function render(rate: number, seconds: number, sample: (t: number) => number): Float32Array {
  const n = Math.floor(rate * seconds);
  const out = new Float32Array(n);
  const fade = Math.floor(rate * 0.02);
  for (let i = 0; i < n; i++) out[i] = sample(i / rate) * Math.min(1, (n - 1 - i) / fade);
  return out;
}

/** Brings a sound's loudest sample to `peak`. */
function level(samples: Float32Array, peak: number): Float32Array {
  let most = 0;
  for (const s of samples) most = Math.max(most, Math.abs(s));
  if (most > 0) for (let i = 0; i < samples.length; i++) samples[i] *= peak / most;
  return samples;
}

/** A heavy thing landing in its seat: a tone that drops as it dies, a knock of dull noise, a little drive. */
function landing(rate: number, seconds: number, from: number, to: number, ring: number, seed: number): Float32Array {
  const rnd = noise(seed);
  const dull = lowpass(rate);
  let phase = 0;
  return render(rate, seconds, (t) => {
    phase += (TAU * (to + (from - to) * Math.exp(-t / 0.045))) / rate;
    const body = Math.sin(phase) * Math.exp(-t / ring);
    const second = Math.sin(phase * 2.02) * 0.32 * Math.exp(-t / (ring * 0.5));
    const knock = dull(rnd(), 420) * 3.2 * Math.exp(-t / 0.028);
    return Math.tanh(1.7 * (body + second + knock)) * Math.min(1, t / 0.003);
  });
}

export function synthesize(rate: number): EngineSamples {
  const clankOf = (() => {
    // Partials of a struck block of steel: none is a whole multiple of another.
    const partials = [[388, 0.2, 1], [941, 0.15, 0.62], [1487, 0.11, 0.44], [2263, 0.07, 0.3], [3370, 0.04, 0.18]] as const;
    const rnd = noise(0x51a7);
    return render(rate, 0.5, (t) => {
      let sum = 0;
      for (const [hz, ring, much] of partials) sum += Math.sin(TAU * hz * t) * much * Math.exp(-t / ring);
      return (sum * 0.5 + rnd() * 0.5 * Math.exp(-t / 0.004)) * Math.min(1, t / 0.0015);
    });
  })();

  const hissOf = (() => {
    const rnd = noise(0x415);
    const low = lowpass(rate);
    const top = lowpass(rate);
    return render(rate, 0.75, (t) => {
      const n = rnd();
      // Air under pressure: everything under about 1.5 kHz taken out, the top closing as it spends itself.
      const air = top(n - low(n, 1500), 3000 + 7000 * Math.exp(-t / 0.2));
      const burst = Math.min(1, t / 0.008) * (0.8 * Math.exp(-t / 0.1) + 0.2 * Math.exp(-t / 0.3));
      return air * burst;
    });
  })();

  const roarOf = (() => {
    const rnd = noise(0x20a2);
    const low = lowpass(rate);
    const top = lowpass(rate);
    let phase = 0;
    return render(rate, 3.4, (t) => {
      const n = rnd();
      const flutter = 1 + 0.16 * Math.sin(TAU * 11.3 * t) * Math.exp(-t / 0.9);
      const air = top(n - low(n, 700), 1600 + 5200 * Math.exp(-t / 0.75)) * Math.min(1, t / 0.05) * Math.exp(-Math.max(0, t - 0.35) / 0.62) * flutter;
      // The hull taking the strain: a low note bending down, thick with overtones, swelling in late.
      phase += (TAU * (57 - 15 * Math.min(1, t / 2.2) + 1.6 * Math.sin(TAU * 3.1 * t))) / rate;
      let groan = 0;
      for (let h = 1; h <= 6; h++) groan += (Math.sin(phase * h + h) / h) * (h === 3 || h === 4 ? 1.7 : 1);
      groan *= Math.min(1, t / 0.45) ** 1.5 * Math.exp(-Math.max(0, t - 0.7) / 0.75);
      return air * 1.15 + groan * 0.3;
    });
  })();

  return {
    thud: level(landing(rate, 0.42, 128, 52, 0.085, 0x11), 0.9),
    slam: level(landing(rate, 0.8, 112, 38, 0.19, 0x2b), 1),
    clank: level(clankOf, 0.8),
    hiss: level(hissOf, 0.8),
    roar: level(roarOf, 1),
  };
}
