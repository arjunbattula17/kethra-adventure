import { mix, range, smooth, swell } from '../../cinema/timing';
import { OPENING } from '../../content/tuning';

/**
 * The opening in numbers (OutsideScene.ts, `cruise`): how far along the ship's side the eye is, how far round it has turned, and
 * how near the hole is, each worked out from the shot's clock and from nothing before it. So a slow machine shows the same film
 * as a fast one, with fewer pictures in it, and any moment of it can be asked for: reduced motion is shown four of them.
 *
 * It draws nothing, so that tools/test-opening.mjs can load it into Node.
 */
const { GLIDE, LOOK, COMES, TO, HOLE } = OPENING;
/** When the eye has turned, and when the shot is over if there is a ship to be aboard. */
export const TURNED = GLIDE + LOOK;
export const CUT = TURNED + COMES;

/** How long it has been since `from`, if it went from a standstill to full speed by `to`, as `smooth` does, and kept to that. */
const gathered = (t: number, from: number, to: number): number => {
  const x = range(t, from, to);
  return (to - from) * (x ** 3 - x ** 4 / 2) + Math.max(0, t - to);
};
/** How far past the cut the shot has been held, dying away over `seconds`. */
const held = (t: number, seconds: number): number => 1 - Math.exp(-Math.max(0, t - CUT) / seconds);

/** Where the eye is on its rail, in the rail's own seconds: at the pace it always had until it turns, and at rest once it has. */
export function glide(t: number): number {
  return t - (t > GLIDE ? gathered(t, GLIDE, TURNED) : 0);
}

/** How far round the eye has turned, 0 to 1: from rest, to rest, and in no hurry. */
export function turned(t: number): number {
  const x = range(t, GLIDE, TURNED);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

export interface Approach {
  /** Whether there is anything of it yet. */
  on: boolean;
  /** 0 to 1 at the cut: how much of its light, its pull and its bending there is where she is. */
  near: number;
  /** Its own radius against how far off it is. */
  size: number;
  /** Which way it is from the eye, in degrees, and which way the eye looks once it has turned. */
  yaw: number;
  pitch: number;
  lookYaw: number;
  lookPitch: number;
  /** How long things have been falling into it, and how far its disk has turned. */
  falling: number;
  turn: number;
  /** How fast what the ship flies through goes by her, from bow to stern; less than nothing, and it is going the other way. */
  wind: number;
}

export function approach(t: number): Approach {
  const { FROM, SIZE, HELD, YAW, PITCH, WIND } = HOLE;
  const come = smooth(range(t, FROM, CUT));
  const near = smooth(range(t, FROM + 2, CUT));
  return {
    on: t >= FROM,
    near,
    // It grows by the same share every second, as what comes at one does; and held past the cut, by less and less from that same second on.
    size: SIZE[0] * (SIZE[1] / SIZE[0]) ** (range(t, FROM, CUT) + (HELD / (CUT - FROM)) * held(t, HELD)),
    yaw: mix(YAW[0], YAW[1], come),
    pitch: mix(PITCH[0], PITCH[1], come),
    lookYaw: TO.YAW - TO.BACK * near * near,
    lookPitch: TO.PITCH,
    falling: 0.35 * Math.max(0, t - FROM) + 0.65 * gathered(t, FROM, CUT),
    // The bands of the disk wind up as it turns, and held for long would come to be too fine to draw: so then it turns more slowly.
    turn: -3 + 0.5 * Math.max(0, t - FROM) + 0.9 * (gathered(Math.min(t, CUT), FROM + 2, CUT) + 7 * held(t, 7)),
    wind: mix(WIND[0], WIND[1], smooth(range(t, FROM + 1, CUT))),
  };
}

/** Under reduced motion: which moment is shown at `t`, how long it has been, and how dark it is on the way from one to the next. */
export function still(t: number): { at: number; since: number; dark: number } {
  let shown = OPENING.STILLS[0] as readonly [number, number];
  let dark = 0;
  for (const s of OPENING.STILLS) {
    if (t >= s[0]) shown = s;
    if (s[0] > 0) dark = Math.max(dark, swell(t, s[0] - 0.55, 0.55, 0, 0.65));
  }
  return { at: shown[1], since: t - shown[0], dark };
}
