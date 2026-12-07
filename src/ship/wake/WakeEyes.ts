import { WAKE } from '../../content/tuning';
import { motion } from '../../motion';

/**
 * The player's eyelids, for waking on the deck: a dark cover over the 3D view that fades up from
 * black through a soft vignette, with two slow blinks on the way, and under it a blur that leaves the
 * view soft until the eyes have cleared. Both are page elements over the canvas (under the HUD),
 * driven from the scene's clock by the director, so they pause with the game.
 *
 * dissolve() is the same cover used as a quick cross-fade, which is what reduced motion gets in
 * place of every camera move aboard.
 */
export class WakeEyes {
  private readonly el = document.createElement('div');
  private readonly blur = document.createElement('div');
  private blurPx = -1;

  constructor() {
    this.el.className = 'wake-eyes';
    this.el.style.opacity = '1';
    this.blur.className = 'wake-blur';
    // Under the HUD and the letterbox, over the game's canvas: the blur first, the lids over it.
    const ui = document.getElementById('ui-root')!;
    ui.prepend(this.el);
    ui.prepend(this.blur);
  }

  /** The cover at `t` seconds after the eyes first open: the fade up, the two blinks, the blur clearing. */
  open(t: number): void {
    // Black to clear across the first beat, most of it early.
    const up = Math.min(1, t / WAKE.EYES_OPEN);
    let cover = 1 - (1 - (1 - up) * (1 - up));
    // Two slow blinks, at a third and four fifths of the way: closing to BLINK_DEPTH and opening again.
    for (const at of [WAKE.EYES_OPEN * 0.38, WAKE.EYES_OPEN * 0.8]) {
      const k = (t - at) / WAKE.BLINK_SECONDS;
      if (k > -1 && k < 1) cover = Math.max(cover, WAKE.BLINK_DEPTH * (1 - k * k));
    }
    this.el.style.opacity = cover.toFixed(3);
    // The vignette closes in with the cover, so the view opens from the middle outward.
    this.el.style.setProperty('--wake-iris', `${Math.round(20 + 80 * up)}%`);
    // Soft at first; clear by the end of the beat.
    const clear = Math.min(1, t / WAKE.CEILING);
    this.setBlur(WAKE.BLUR_PX * (1 - clear * clear * (3 - 2 * clear)));
  }

  private setBlur(px: number): void {
    const rounded = Math.round(px * 4) / 4;
    if (rounded === this.blurPx) return;
    this.blurPx = rounded;
    // None at all once clear: a zero blur still costs the compositor a pass.
    this.blur.style.backdropFilter = rounded > 0 ? `blur(${rounded}px)` : 'none';
  }

  /**
   * A cross-fade: to dark in half of `seconds`, `swap` (which moves the view), and back. On the ui
   * clock, since it stands in for a move and is over in a fraction of a second. `fresh` for a cover
   * made just for this, which starts clear and removes itself after.
   */
  async dissolve(seconds: number, swap: () => void, fresh = false): Promise<void> {
    const half = seconds / 2;
    if (fresh) this.el.style.opacity = '0';
    const from = Number(this.el.style.opacity);
    await motion.ui.animate(this.el, [{ opacity: from }, { opacity: 1 }], { dur: half, fill: 'forwards', reduced: 'keep' }).finished.catch(() => {});
    swap();
    await motion.ui.animate(this.el, [{ opacity: 1 }, { opacity: 0 }], { dur: half, fill: 'forwards', reduced: 'keep' }).finished.catch(() => {});
    if (fresh) this.dispose();
  }

  dispose(): void {
    this.el.remove();
    this.blur.remove();
  }
}
