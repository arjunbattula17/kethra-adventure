import { TIMELINE, range } from '../galaxy/title/singularity/timeline';
import type { SingularityFrame } from '../galaxy/title/singularity/timeline';

/**
 * The title's UI leaving as New game's black hole forms (galaxy/title/singularity/singularity.ts).
 * Everything on the title (the menu's buttons, the wordmark and its orbit, the kicker and tagline, the
 * corner readouts and the scrim behind them) fades out together, as one layer, on the event's own
 * clock: from the click to the moment the explosion peaks (TIMELINE.peak, the disk at full light),
 * on an ease-out, so most of it goes early and the last of it melts away. Nothing moves, pops or is
 * cut. Only once it is gone does the ship begin to be pulled in (the singularity's drag starts at
 * the same beat).
 *
 * The event's clock holds while the lens links and speeds up when hurried, so the fade does too: it
 * always ends exactly at the peak. Under reduced motion the event runs faster and so does the fade.
 *
 * Only opacity changes from frame to frame, on one compositor layer (the title's root), so the fade
 * costs nothing to draw.
 */
export interface TitleFade {
  frame(f: SingularityFrame): void;
}

/** An ease-out (quadratic): quicker at first, settling slowly into nothing. */
const easeOut = (k: number) => 1 - (1 - k) * (1 - k);

/** How far the title's UI has faded at event time `t`: 0 at the click, 1 at the explosion's peak. */
export function titleFadeAt(t: number): number {
  return easeOut(range(t, 0, TIMELINE.peak));
}

export function createTitleFade(root: HTMLElement): TitleFade {
  root.style.willChange = 'opacity';
  // Anything the title's own CSS was animating keeps going; only the layer's opacity is ours.
  root.style.transition = 'none';
  let last = -1;
  return {
    frame(f) {
      const k = titleFadeAt(f.t);
      if (k === last) return;
      last = k;
      root.style.opacity = (1 - k).toFixed(4);
      if (k >= 1) root.style.visibility = 'hidden';
    },
  };
}
