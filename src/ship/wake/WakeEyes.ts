import { WAKE } from '../../content/tuning';
import { motion } from '../../motion';

/**
 * The player's eyelids, for waking on the deck: a dark cover over the 3D view that fades up from
 * black through a soft vignette, with two slow blinks on the way. It is a page element over the
 * canvas (under the HUD), driven from the scene's clock by the director, so it pauses with the game.
 *
 * dissolve() is the same cover used as a quick cross-fade, which is what reduced motion gets in
 * place of every camera move aboard.
 */
export class WakeEyes {
  private readonly el = document.createElement('div');

  constructor() {
    this.el.className = 'wake-eyes';
    this.el.style.opacity = '1';
    // Under the HUD and the letterbox, over the game's canvas.
    document.getElementById('ui-root')!.prepend(this.el);
  }

  /** The cover at `t` seconds after the eyes first open: the fade up, and the two blinks. */
  open(t: number): void {
    // Black to clear across the first 1.4 s, most of it early.
    const up = Math.min(1, t / WAKE.EYES_OPEN);
    let cover = 1 - (1 - (1 - up) * (1 - up));
    // Two blinks, at a third and two thirds of the way: closing to BLINK_DEPTH and opening again.
    for (const at of [WAKE.EYES_OPEN * 0.38, WAKE.EYES_OPEN * 0.82]) {
      const k = (t - at) / WAKE.BLINK_SECONDS;
      if (k > -1 && k < 1) cover = Math.max(cover, WAKE.BLINK_DEPTH * (1 - Math.abs(k)));
    }
    this.el.style.opacity = cover.toFixed(3);
    // The vignette closes in with the cover, so the view opens from the middle outward.
    this.el.style.setProperty('--wake-iris', `${Math.round(20 + 80 * up)}%`);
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
  }
}
