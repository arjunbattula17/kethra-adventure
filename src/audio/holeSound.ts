import { AudioSystem } from './AudioSystem';
import { cinemaHall } from './cinemaRig';
import { buffers } from './singularitySound';

/**
 * The black hole coming for the Wren in the opening (ship/outside/OutsideScene.ts, `cruise`), as it is heard: nothing, and then a
 * pressure that is there before it can be said when it began. It follows the picture and not a clock of its own (`frame`), as the
 * title's does (singularitySound.ts), so the two keep step on any machine and for however long the shot is held. Two low tones that
 * beat against each other, a rumble that opens up, the wind of everything going by, on the side the hole is on; the metal of something
 * large under strain; and dust, ticking past. It is cut dead with the picture: after it, the Commons is very quiet.
 */
export interface HoleSound {
  /** How near it is, 0 to 1 at the cut, and where it is across the picture, -1 to 1. */
  frame(near: number, side: number): void;
  stop(seconds: number): void;
}

export function startHoleSound(): HoleSound | null {
  const out = AudioSystem.eventOutput();
  if (!out || !AudioSystem.running()) return null;
  const { ctx: c, bus } = out;
  const { white, brown } = buffers(c);
  const sources: AudioScheduledSourceNode[] = [];

  const all = c.createGain();
  all.connect(bus);
  const glue = c.createDynamicsCompressor();
  glue.threshold.value = -18;
  glue.ratio.value = 4;
  glue.attack.value = 0.01;
  glue.release.value = 0.35;
  glue.connect(all);
  const hall = cinemaHall();
  const echo = c.createGain();
  echo.gain.value = hall ? 1 : 0;
  if (hall) echo.connect(hall);

  const level = (to: AudioNode, value = 0) => {
    const g = c.createGain();
    g.gain.value = value;
    g.connect(to);
    return g;
  };
  const filter = (type: BiquadFilterType, freq: number, q: number) => {
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  };
  const loop = (buffer: AudioBuffer) => {
    const s = c.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    s.start(0, Math.random() * buffer.duration);
    sources.push(s);
    return s;
  };
  const tone = (type: OscillatorType, freq: number, to: AudioNode) => {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.connect(to);
    o.start();
    sources.push(o);
    return o;
  };

  const side = c.createStereoPanner();
  side.connect(glue);
  // The pressure: two tones not quite the same, so that it comes and goes.
  const sub = level(glue);
  const subs = [tone('sine', 30, sub), tone('sine', 30.6, sub)];
  const body = filter('lowpass', 55, 0.8);
  const rumble = level(glue);
  loop(brown).connect(body).connect(rumble);
  rumble.connect(level(echo, 0.2));
  const air = filter('bandpass', 170, 0.9);
  const wind = level(side);
  loop(white).connect(air).connect(wind);
  wind.connect(level(echo, 0.5));
  const steel = filter('lowpass', 150, 0.8);
  const strain = level(side);
  steel.connect(strain);
  strain.connect(level(echo, 0.3));
  for (const f of [41.2, 43.65]) tone('sawtooth', f, steel);
  // Very high up and hardly there, and it sinks as the hole comes: what is left of the calm.
  const glass = level(echo);
  const glasses = ([880, 932.3, 1318.5] as const).map((f) => ({ f, o: tone('sine', f, glass) }));

  const set = (p: AudioParam, v: number, seconds = 0.08) => p.setTargetAtTime(v, c.currentTime, seconds);
  let last = c.currentTime;
  let stopped = false;
  /** A speck going by: from the left, where the ship is, to the side the hole is on. */
  const tick = (at: number, near: number, to: number) => {
    const s = c.createBufferSource();
    s.buffer = white;
    const f = filter('bandpass', 1400 + 4200 * Math.random(), 3.5);
    const g = c.createGain();
    const length = 0.05 + 0.12 * Math.random();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime((0.006 + 0.02 * Math.random()) * (0.4 + near), at + length * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    const p = c.createStereoPanner();
    p.pan.setValueAtTime(-0.7 + 0.8 * Math.random(), at);
    p.pan.linearRampToValueAtTime(to, at + length);
    s.connect(f).connect(g).connect(p).connect(glue);
    s.start(at, Math.random() * 1.5);
    s.stop(at + length + 0.02);
  };

  return {
    frame(near, at) {
      if (stopped) return;
      const now = c.currentTime;
      const dt = Math.min(now - last, 0.1);
      last = now;
      const loud = near ** 1.4;
      set(side.pan, Math.max(-1, Math.min(1, at)) * 0.7);
      set(sub.gain, 0.02 + 0.15 * loud);
      subs.forEach((o, i) => set(o.frequency, (30 + 9 * near) * (1 + i * (0.02 + 0.03 * near))));
      set(body.frequency, 55 + 340 * loud);
      set(rumble.gain, 0.03 + 0.34 * loud);
      set(air.frequency, 170 + 1230 * near ** 1.6);
      set(wind.gain, 0.002 + 0.085 * loud);
      set(steel.frequency, 150 + 260 * loud);
      set(strain.gain, 0.065 * near ** 2.4);
      set(glass.gain, 0.012 * Math.sin(Math.PI * Math.min(1, near * 1.15)));
      for (const { f, o } of glasses) set(o.frequency, f * 2 ** (-0.6 * near ** 2));
      for (let n = (1 + 26 * loud) * dt; n > 0; n--) if (Math.random() < n) tick(now + Math.random() * dt, near, Math.max(-1, Math.min(1, at)));
    },
    stop(seconds) {
      if (stopped) return;
      stopped = true;
      const now = c.currentTime;
      for (const g of [all.gain, echo.gain]) {
        g.cancelScheduledValues(now);
        g.setTargetAtTime(0, now, Math.max(seconds, 0.02) / 4);
      }
      for (const s of sources) s.stop(now + seconds * 2 + 0.2);
      window.setTimeout(() => {
        all.disconnect();
        echo.disconnect();
      }, (seconds * 2 + 0.4) * 1000);
    },
  };
}
