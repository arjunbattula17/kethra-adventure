import { BINDINGS } from '../content/controls';
import { t } from '../content/strings';
import type { StringKey } from '../content/strings';
import { AudioSystem } from '../audio/AudioSystem';
import { PanelManager } from './PanelManager';

/** One answer on the card. */
export interface Choice {
  key: StringKey;
  /** The stat behind it, shown beside it; without enough of it the answer is there to be read and cannot be chosen. */
  need?: { stat: 'insight' | 'persuasion'; n: number; met: boolean };
}

/**
 * What the player can say: up to four answers under the crosshair, each with the key that chooses it.
 * The game goes on behind it. One card at a time: asking again puts the last away with -1.
 */
class TalkCardImpl {
  private el: HTMLElement | null = null;
  private answer: ((i: number) => void) | null = null;
  private choices: readonly Choice[] = [];

  /** The answers on screen, in order, or null: for the tools in tools/. */
  get showing(): string[] | null {
    return this.answer ? this.choices.map((c) => t(c.key)) : null;
  }

  /** Puts the answers up; resolves with the place of the one chosen, or -1 when the card is put away. */
  ask(choices: readonly Choice[]): Promise<number> {
    this.dismiss();
    this.choices = choices;
    const el = document.createElement('div');
    el.className = 'hud-frame talk-card interactive';
    el.setAttribute('role', 'group');
    choices.forEach((c, i) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'talk-row';
      row.tabIndex = -1;
      const cap = document.createElement('span');
      cap.className = 'keycap';
      cap.textContent = BINDINGS.talkChoose.keys[i];
      const words = document.createElement('span');
      words.className = 'talk-words';
      words.textContent = t(c.key);
      row.append(cap, words);
      if (c.need) {
        const badge = document.createElement('span');
        badge.className = 'talk-need';
        badge.textContent = t('talk.needs', { stat: t(`stat.name.${c.need.stat}`), n: String(c.need.n) });
        row.append(badge);
        row.classList.toggle('unmet', !c.need.met);
        row.disabled = !c.need.met;
      }
      row.addEventListener('click', () => this.choose(i));
      el.append(row);
    });
    document.getElementById('ui-root')!.appendChild(el);
    this.el = el;
    window.addEventListener('keydown', this.onKey);
    requestAnimationFrame(() => el.classList.add('visible'));
    return new Promise((resolve) => (this.answer = resolve));
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.repeat || PanelManager.isOpen) return;
    const i = BINDINGS.talkChoose.codes.indexOf(e.code);
    if (i >= 0 && i < this.choices.length) this.choose(i);
  };

  /** Chooses an answer, as its key does. */
  choose(i: number): void {
    const need = this.choices[i]?.need;
    if (!this.answer || (need && !need.met)) {
      if (this.answer) AudioSystem.playCancel();
      return;
    }
    AudioSystem.playConfirm();
    this.away(i);
  }

  dismiss(): void {
    if (this.answer) this.away(-1);
  }

  private away(i: number): void {
    const { answer, el } = this;
    this.answer = null;
    this.el = null;
    window.removeEventListener('keydown', this.onKey);
    el?.classList.remove('visible');
    setTimeout(() => el?.remove(), 160);
    answer?.(i);
  }
}

export const TalkCard = new TalkCardImpl();
