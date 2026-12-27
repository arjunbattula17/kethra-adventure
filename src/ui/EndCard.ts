import { t } from '../content/strings';
import type { StringKey } from '../content/strings';
import { WAKE } from '../content/tuning';
import { AudioSystem } from '../audio/AudioSystem';
import { Music } from '../audio/Music';
import { motion } from '../motion';
import { PanelManager } from './PanelManager';
import { InputManager } from '../core/InputManager';
import { playKineticTitle } from './KineticTitle';

/** The credits, in the order shown. CC BY needs its attribution on screen; the rest is courtesy. */
const CREDITS: StringKey[] = ['credits.original', 'credits.planets', 'credits.kits', 'credits.textures', 'credits.font', 'credits.three'];

/**
 * The end card (the story bible, the epilogue): on black, the wordmark, letter by letter; and then the one
 * line that is not settled. Play again, Credits and Back to title come after both; with no input for
 * WAKE.END_IDLE_SECONDS it goes back to the title by itself, so a build left running at a judging table is
 * on the title when the next person sits down.
 *
 * Leaving is a reload, as quitting from the pause menu is: everything the game keeps is then new. The save
 * was cleared before this (GameFlow.theEnd), so Continue does not reopen a finished game.
 */
export const EndCard = {
  show(): void {
    const root = document.createElement('div');
    root.className = 'end-card interactive';
    root.innerHTML = `<div class="end-card-inner"><div class="end-wordmark"></div><p class="end-line"></p><div class="end-actions"></div><div class="end-idle num"></div></div>`;
    document.body.classList.add('ending-open');
    // The game has had the mouse captured for looking around since its first panel closed. The
    // card is two buttons: the cursor comes back, and nothing here captures it again.
    InputManager.captureAllowed = false;
    InputManager.exitPointerLock();
    PanelManager.relockPointerOnClose = false;
    document.getElementById('ui-root')!.appendChild(root);
    motion.ui.animate(root, [{ opacity: 0 }, { opacity: 1 }], { dur: 0.8, fill: 'forwards', reduced: 'keep' });

    const part = (cls: string) => root.querySelector(`.${cls}`) as HTMLElement;
    const wordmark = part('end-wordmark');
    const actions = part('end-actions');
    const idle = part('end-idle');
    part('end-line').textContent = t('end.line');
    motion.ui.after(1.2, () => {
      playKineticTitle(wordmark, t('end.wordmark'));
      Music.swell(3);
    });
    motion.ui.animate(part('end-line'), [{ opacity: 0 }, { opacity: 1 }], { dur: 1.4, delay: 4.2, fill: 'backwards', reduced: 'keep' });
    motion.ui.animate(actions, [{ opacity: 0 }, { opacity: 1 }], { dur: 'large', delay: 6.6, fill: 'backwards', reduced: 'keep' });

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
    motion.ui.after(6.8, () => again.focus({ preventScroll: true }));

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
