import type { GradeProfile } from '../../core/GradeGlowPass';
import type { NebulaLook } from '../../cinema/nebula';
import type { Place } from '../../galaxy/outroSystem';
import type { EndingId } from '../wake/performance';

/**
 * The four endings (DECISIONS D-49, D-62). They leave the bridge by the same glass, and from there each is a
 * shot of its own: its own place to stand, its own lens, its own star and sky, and its own way of going.
 *
 *  - smooth: a sunrise. Low astern of her, over the dark edge of the giant; the star comes up over that edge,
 *    dead ahead of her, and turns her gold; a clean burn into it, and a leap.
 *  - rough: rust and dust. Close under the starboard quarter, with the engine that will not hold in the
 *    foreground: it coughs, it throws her off her line and browns out her lamps, and then it holds.
 *  - noHints: an eclipse. Abeam, on a long lens that does not move: she crosses a small white star from one side of
 *    it to the other, a black shape with the light round her edges, and it is there again when she has gone.
 *  - stranded: almost nothing. From high up, and going further: a hull turning over in its own frozen air, one amber light.
 *
 * Positions are in the scene's units, with the ship (8.7 long, nose along +X) at the middle; the status readout
 * takes the left third of the frame, so nothing that matters is put there.
 */
export interface EndingLook {
  /** The shot she leaves in: where it is seen from and toward, and the lens (degrees). */
  eye: [number, number, number];
  look: [number, number, number];
  fov: number;
  /** The five worlds in it (galaxy/outroSystem.ts): the giant, Kethra, Isilthe, the rust world, the moon. */
  worlds: [Place, Place, Place, Place, Place];
  /** Every lamp on the hull, and the glow in its engines, against what the title gives them. */
  window: number;
  engine: number;
  engineColor: number | null;
  beacons: boolean;
  /** Her steady speed once she goes, or her burn (units a second, and a second a second). */
  cruise: number;
  burn: number;
  /** A slow turn, end over end (radians a second). */
  tumble: number;
  /**
   * The star: where it stands in the shot (tangents from its middle) or dead ahead of her, its glare in the
   * lens, and the soft light of it behind everything, which is what she is seen against.
   */
  star: { at: [number, number] | 'ahead'; glare: number; corona: number; color: number };
  /** The light on the hull against the title's own: from the star's side, from behind, and from everywhere else. */
  hull: { key: number; rim: number; fill: number; bounce: number };
  sky: NebulaLook;
  gains: [far: number, gas: number, hot: number, star: number];
  grade: GradeProfile;
  /** How bright the worlds are. */
  lit: number;
  /** The camera's last move: how far it goes back, from when and until when (seconds from the cut), and how far it turns after her (radians). */
  pull: [units: number, from: number, until: number];
  follow: number;
  handheld: number;
  /** How hard the engines burn into the lens. */
  flare: number;
}

export const LOOKS: Record<EndingId, EndingLook> = {
  smooth: {
    eye: [-11.4, 1.6, 5.5],
    look: [-0.1, 1.15, -1.75],
    fov: 50,
    worlds: [
      { across: 0.36, up: -0.66, angle: 33, tilt: 0.42 },
      { across: -0.4, up: 0.24, angle: 2.9, tilt: -0.2, round: 0.5 },
      { across: 0.06, up: 0.31, angle: 1.3, tilt: 0.5, round: 0.5 },
      { across: -0.12, up: 0.16, angle: 0.75, tilt: 0.1, round: 0.5 },
      { across: 0.68, up: 0.28, angle: 0.5, tilt: 0, round: 0.55 },
    ],
    window: 1.1, engine: 0.5, engineColor: null, beacons: true, cruise: 0, burn: 1, tumble: 0,
    star: { at: 'ahead', glare: 0.95, corona: 0.6, color: 0xffd4a0 },
    hull: { key: 1, rim: 1, fill: 1, bounce: 1 },
    sky: { far: 0x0c1626, gas: 0x3a7a9c, hot: 0xffb87a, star: 0xd8702c },
    gains: [0.12, 0.22, 0.08, 0.26],
    grade: { exposure: 1.16, knee: 0.74, shoulder: 0.56, gamma: 1.05, toe: 0, cool: [0.86, 0.98, 1.1], warm: [1.12, 1.0, 0.88], vignette: 0.66 },
    lit: 1, pull: [0.5, 4.4, 9], follow: 0.12, handheld: 0.14, flare: 0.9,
  },
  rough: {
    eye: [-8.6, -1.5, 6.7],
    look: [-0.75, 0.75, -2.65],
    fov: 46,
    worlds: [
      { across: -0.24, up: 0.17, angle: 14, tilt: 0.34 },
      { across: 0.52, up: 0.2, angle: 3.1, tilt: -0.2, round: 0.55 },
      { across: 0.3, up: 0.28, angle: 1.4, tilt: 0.5, round: 0.5 },
      { across: 0.6, up: -0.2, angle: 1.0, tilt: 0.1, round: 0.5 },
      { across: 0.16, up: 0.12, angle: 0.5, tilt: 0, round: 0.5 },
    ],
    window: 0.9, engine: 0.5, engineColor: 0xffa030, beacons: true, cruise: 3.4, burn: 0, tumble: 0,
    star: { at: [0.012, 0.19], glare: 0.8, corona: 0.55, color: 0xffc49a },
    hull: { key: 0.75, rim: 1.7, fill: 0.85, bounce: 1.1 },
    sky: { far: 0x16110f, gas: 0x9a7458, hot: 0xe0905c, star: 0xe88a58 },
    gains: [0.12, 0.34, 0.14, 0.24],
    grade: { exposure: 1.12, knee: 0.66, shoulder: 0.7, gamma: 1.1, toe: 0, cool: [0.94, 0.94, 1.02], warm: [1.12, 0.99, 0.84], vignette: 0.52 },
    lit: 0.9, pull: [2.6, 6.4, 9.4], follow: 0.06, handheld: 0.6, flare: 1,
  },
  noHints: {
    eye: [-0.3, 1.0, 20.5],
    look: [-0.3, 0.32, 0],
    fov: 30,
    worlds: [
      { across: -0.27, up: 0.13, angle: 8.5, tilt: 0.3 },
      { across: 0.34, up: 0.165, angle: 1.9, tilt: -0.2, round: 0.5 },
      { across: 0.12, up: 0.17, angle: 0.8, tilt: 0.5, round: 0.5 },
      { across: 0.4, up: -0.13, angle: 0.6, tilt: 0.1, round: 0.5 },
      { across: 0.03, up: 0.08, angle: 0.3, tilt: 0, round: 0.5 },
    ],
    window: 0.75, engine: 0.5, engineColor: null, beacons: false, cruise: 4.8, burn: 0, tumble: 0,
    star: { at: [0.29, 0.004], glare: 1.1, corona: 1.05, color: 0xdfeaff },
    hull: { key: 0.1, rim: 5, fill: 0.16, bounce: 0.3 },
    sky: { far: 0x0c1220, gas: 0x51688c, hot: 0xb8d4ff, star: 0x9fc0ff },
    gains: [0.1, 0.12, 0.12, 0.26],
    grade: { exposure: 1.15, knee: 0.72, shoulder: 0.58, gamma: 1.12, toe: 0, cool: [0.86, 0.97, 1.14], warm: [1.0, 1.0, 1.02], vignette: 0.6 },
    lit: 0.85, pull: [0, 5, 9], follow: 0, handheld: 0, flare: 0.3,
  },
  stranded: {
    eye: [-7.4, 8.0, 13.2],
    look: [-1.3, 0.1, 0.2],
    fov: 46,
    worlds: [
      { across: -0.55, up: 0.3, angle: 8, tilt: 0.3 },
      { across: 0.46, up: 0.25, angle: 2.3, tilt: -0.2, round: 0.55 },
      { across: 0.14, up: 0.3, angle: 0.9, tilt: 0.5, round: 0.55 },
      { across: -0.08, up: -0.27, angle: 0.8, tilt: 0.1, round: 0.55 },
      { across: 0.64, up: 0.07, angle: 0.6, tilt: 0, round: 0.65 },
    ],
    window: 0.04, engine: 0, engineColor: null, beacons: false, cruise: 0, burn: 0, tumble: 0.05,
    star: { at: [0.56, -0.19], glare: 0.4, corona: 0.12, color: 0x9ab8e8 },
    hull: { key: 0.36, rim: 4, fill: 0.34, bounce: 0.5 },
    sky: { far: 0x070c16, gas: 0x1c4a5e, hot: 0x3f7f96, star: 0x2f5f8a },
    gains: [0.12, 0.26, 0.16, 0.24],
    grade: { exposure: 1.2, knee: 0.6, shoulder: 0.85, gamma: 1.16, toe: 0, cool: [0.8, 0.94, 1.14], warm: [1.08, 0.98, 0.86], vignette: 0.45 },
    lit: 0.7, pull: [13, 3, 9.4], follow: 0, handheld: 0, flare: 0,
  },
};
