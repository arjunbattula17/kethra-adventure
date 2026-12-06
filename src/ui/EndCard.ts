import { t } from '../content/strings';
import type { StringKey } from '../content/strings';
import { WAKE } from '../content/tuning';
import { AudioSystem } from '../audio/AudioSystem';
import { motion } from '../motion';
import { PanelManager } from './PanelManager';
import { InputManager } from '../core/InputManager';
import { playKineticTitle } from './KineticTitle';

/** The credits, in the order shown. CC BY needs its attribution on screen; the rest is courtesy. */
const CREDITS: StringKey[] = ['credits.original', 'credits.planets', 'credits.kits', 'credits.textures', 'credits.font', 'credits.three'];

/**
 * The end card (DECISIONS D-44): the last shot fades to the game's Void, the wordmark lights letter
 * by letter, and one line sits under it. Two buttons, Credits and Back to title; with no input for
 * WAKE.END_IDLE_SECONDS it goes back to the title by itself, so a build left running at a judging
 * table is on the title when the next person sits down.
 *
 * Leaving is a reload onto the title, as quitting from the pause menu is: the game's state is then
 * new for whoever plays next. The save was cleared when the pilot took the seat (GameFlow), so
 * Continue does not reopen a finished game.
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
    motion.ui.animate(root, [{ opacity: 0 }, { opacity: 1 }], { dur: 1.6, fill: 'forwards', reduced: 'keep' });

    const wordmark = root.querySelector('.end-wordmark') as HTMLElement;
    const line = root.querySelector('.end-line') as HTMLElement;
    const actions = root.querySelector('.end-actions') as HTMLElement;
    const idle = root.querySelector('.end-idle') as HTMLElement;
    line.textContent = t('end.line');
    // The name once the dark has arrived, the line once the name has.
    motion.ui.after(1.1, () => playKineticTitle(wordmark, t('title.name').toUpperCase()));
    motion.ui.animate(line, [{ opacity: 0 }, { opacity: 1 }], { dur: 'large', delay: 2.1, fill: 'backwards' });
    motion.ui.animate(actions, [{ opacity: 0 }, { opacity: 1 }], { dur: 'large', delay: 2.6, fill: 'backwards' });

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
    const back = button('end.title', 'primary', toTitle);
    motion.ui.after(2.7, () => back.focus({ preventScroll: true }));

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
