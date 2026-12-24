import type { GradeProfile } from '../core/GradeGlowPass';

/**
 * The cutscenes' own colour grades (GradeGlowPass.ts). Each scene moves toward one of these and back:
 * the light and mood that is its own. A higher knee and a lower shoulder let the highlights go nearer to
 * white; a gamma over 1 and no toe let the dark be dark.
 */
export const CINE = {
  /** Struck and drifting: amber on black. */
  struck: { exposure: 1.5, knee: 0.62, shoulder: 0.8, gamma: 1.3, toe: 0, cool: [0.8, 0.9, 1.12], warm: [1.18, 0.98, 0.76], vignette: 0.45 },
  /** Every lamp in the ship at once, on eyes used to the dark. */
  dazzle: { exposure: 1.7, knee: 0.86, shoulder: 0.42, gamma: 1.06, toe: 0, cool: [0.95, 1, 1.05], warm: [1.08, 1.02, 0.92], vignette: 0.8 },
  /** Before them: the board alone, red in the black. */
  blackout: { exposure: 1.35, knee: 0.6, shoulder: 0.8, gamma: 1.3, toe: 0, cool: [0.84, 0.92, 1.08], warm: [1.1, 0.98, 0.9], vignette: 0.4 },
  /** The helm by its own screens. */
  helm: { exposure: 0.92, knee: 0.66, shoulder: 0.7, gamma: 1.42, toe: 0, cool: [0.78, 1, 1.12], warm: [0.98, 1.04, 0.98], vignette: 0.4 },
  /** In the flight seat, looking out: the cabin falls back, and space is black. */
  seat: { exposure: 1.2, knee: 0.62, shoulder: 0.8, gamma: 1.45, toe: 0, cool: [0.84, 0.97, 1.1], warm: [1.08, 1.0, 0.9], vignette: 0.45 },
  /** Coming to on the deck: cold, with one red lamp in it. */
  waking: { exposure: 1.3, knee: 0.55, shoulder: 0.85, gamma: 1.3, toe: 0, cool: [0.76, 0.92, 1.18], warm: [1.12, 0.96, 0.82], vignette: 0.42 },
  /** Kethra reached: the title's own light, warmed by a star coming up over the limb. */
  arrival: { exposure: 1.1, knee: 0.7, shoulder: 0.66, gamma: 1.08, toe: 0, cool: [0.9, 0.98, 1.08], warm: [1.1, 1.0, 0.9], vignette: 0.62 },
} satisfies Record<string, GradeProfile>;
