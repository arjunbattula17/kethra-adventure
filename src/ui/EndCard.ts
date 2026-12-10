import { t } from '../content/strings';
import type { StringKey } from '../content/strings';
import { ENDINGS, WAKE } from '../content/tuning';
import { AudioSystem } from '../audio/AudioSystem';
import { Music } from '../audio/Music';
import { motion } from '../motion';
import { PanelManager } from './PanelManager';
import { InputManager } from '../core/InputManager';
import { playKineticTitle } from './KineticTitle';
import { buildStatusReadout } from './StatusReadout';
import { ENDING_NUMBER, ENDINGS_COUNTED, shipStatus, totalMistakes } from '../ship/wake/performance';
import type { EndingId, Performance } from '../ship/wake/performance';

/** The credits, in the order shown. CC BY needs its attribution on screen; the rest is courtesy. */
const CREDITS: StringKey[] = ['credits.original', 'credits.planets', 'credits.kits', 'credits.textures', 'credits.font', 'credits.three'];

/**
 * The end screen (DECISIONS D-44, D-49): the last shot dims behind it, the wordmark lights letter by
 * letter, and under it the ending this run earned: its name, its closing line, "Ending #2 of 3
 * unlocked", why, how much of the optional aft check was done, and the ship's status readout. Play again, Credits and Back to title; with no input
 * for WAKE.END_IDLE_SECONDS it goes back to the title by itself, so a build left running at a
 * judging table is on the title when the next person sits down.
 *
 * Leaving is a reload, as quitting from the pause menu is: every tracked thing (the performance
 * record with the rest of the game's state) is then new. The save was cleared when the shot began
 * (GameFlow), so Continue does not reopen a finished game.
 */
export const EndCard = {
  show(ending: EndingId, performance: Performance, aft: { done: number; of: number }): void {
    const root = document.createElement('div');
    root.className = `end-card interactive end-${ending}`;
    root.innerHTML = `<div class="end-card-inner"><div class="end-wordmark"></div><h2 class="end-name"></h2><p class="end-line"></p><div class="end-unlocked"></div><p class="end-why"></p><div class="end-aft num"></div><div class="end-status"></div><div class="end-actions"></div><div class="end-idle num"></div></div>`;
    document.body.classList.add('ending-open');
    // The game has had the mouse captured for looking around since its first panel closed. The
    // card is two buttons: the cursor comes back, and nothing here captures it again.
    InputManager.captureAllowed = false;
    InputManager.exitPointerLock();
    PanelManager.relockPointerOnClose = false;
    document.getElementById('ui-root')!.appendChild(root);
    motion.ui.animate(root, [{ opacity: 0 }, { opacity: 1 }], { dur: 1.6, fill: 'forwards', reduced: 'keep' });

    const part = (cls: string) => root.querySelector(`.${cls}`) as HTMLElement;
    const wordmark = part('end-wordmark');
    const actions = part('end-actions');
    const idle = part('end-idle');
    part('end-name').textContent = t(`end.${ending}.name`);
    part('end-line').textContent = t(`end.${ending}.line`);
    part('end-unlocked').textContent = t('end.unlocked', { n: String(ENDING_NUMBER[ending]), of: String(ENDINGS_COUNTED) });
    // Smooth Ride with a mistake in the run: the aft check forgave it, and the card says so.
    const forgiven = ending === 'smooth' && totalMistakes(performance) > 0;
    part('end-why').textContent = forgiven ? t('end.smooth.why.forgiven') : t(`end.${ending}.why`, { n: String(totalMistakes(performance)) });
    part('end-aft').textContent = t('end.aft', { n: String(aft.done), of: String(aft.of) });
    part('end-status').appendChild(buildStatusReadout(shipStatus(ending, performance, ENDINGS.ROUGH_MISTAKES), 0.2));
    // The name once the dark has arrived, then what the run earned, a part at a time.
    motion.ui.after(1.1, () => {
      playKineticTitle(wordmark, t('title.name').toUpperCase());
      Music.swell(3);
    });
    ['end-name', 'end-line', 'end-unlocked', 'end-why', 'end-aft', 'end-status', 'end-actions'].forEach((cls, i) => {
      motion.ui.animate(part(cls), [{ opacity: 0 }, { opacity: 1 }], { dur: 'large', delay: 2.1 + i * 0.3, fill: 'backwards' });
    });

    // A reload straight into a new game: nothing of this run is left in memory or in the save.
    const playAgain = () => location.assign(`${location.pathname}?newGame=1`);
    const toTitle = () => location.assign(location.pathname);
    let left: number = WAKE.END_IDLE_SECONDS;
    const touched = () => {
      left = WAKE.END_IDLE_SECONDS;
    };
    const button = (key: StringKey, cls: string, run: () => void) => {
      const b = document.createElement('button');
      b.className = `btn ${cls}`;
      b.textContent = t(key);
      b.onclick = () => {
        AudioSystem.playConfirm();
        run();
      };
      actions.appendChild(b);
      return b;
    };
    const again = button('end.again', 'primary', playAgain);
    const credits = button('end.credits', 'secondary', () => {
      const panel = document.createElement('div');
      panel.className = 'panel title-panel';
      const h = document.createElement('h2');
      h.textContent = t('end.credits');
      panel.appendChild(h);
      for (const key of CREDITS) {
        const p = document.createElement('p');
        p.className = 'credit-line';
        p.textContent = t(key);
        panel.appendChild(p);
      }
      const hint = document.createElement('div');
      hint.className = 'panel-foot';
      hint.innerHTML = '<span class="keycap">Esc</span> close';
      panel.appendChild(hint);
      PanelManager.open(panel, () => credits.focus({ preventScroll: true }), undefined, 'credits');
    });
    button('end.title', 'secondary', toTitle);
    motion.ui.after(3.9, () => again.focus({ preventScroll: true }));

    for (const type of ['keydown', 'pointerdown', 'pointermove'] as const) window.addEventListener(type, touched);
    // Counted on the ui clock, and held while the credits are being read.
    motion.ui.every(1, () => {
      if (PanelManager.isOpen) return;
      left -= 1;
      idle.textContent = left <= 10 ? t('end.returning', { n: String(Math.max(0, left)) }) : '';
      if (left <= 0) toTitle();
    });
  },
};
