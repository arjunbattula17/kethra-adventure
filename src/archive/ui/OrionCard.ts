import './orion.css';
import { BINDINGS } from '../content/controls';
import { t } from '../content/strings';
import type { StringKey } from '../content/strings';

/**
 * What ORION's walking frame (ship/orion) can be asked: up to three choices in a strip under the
 * interaction prompt, each with the key that chooses it. It only draws: the frame reads the keys,
 * and the game goes on behind it.
 */
export class OrionCard {
  private readonly el = document.createElement('div');
  private readonly rows: HTMLElement[] = [];
  private shown: readonly StringKey[] | null = null;

  constructor() {
    this.el.className = 'hud-frame orion-card';
    this.el.setAttribute('role', 'status');
    const name = document.createElement('div');
    name.className = 'eyebrow';
    name.textContent = t('orion.name');
    this.el.appendChild(name);
    for (const key of BINDINGS.orionChoose.keys) {
      const row = document.createElement('div');
      row.className = 'orion-row';
      const cap = document.createElement('span');
      cap.className = 'keycap';
      cap.textContent = key;
      const words = document.createElement('span');
      row.append(cap, words);
      this.rows.push(words);
      this.el.appendChild(row);
    }
    document.getElementById('ui-root')!.appendChild(this.el);
  }

  /** The choices on screen, in order, or null with the card away: for the tools in tools/. */
  get showing(): string[] | null {
    return this.shown ? this.rows.map((row) => row.textContent ?? '') : null;
  }

  /** Puts the card up with these choices, one for each of its keys, or away with null. The same list again changes nothing. */
  show(choices: readonly StringKey[] | null): void {
    if (choices === this.shown) return;
    this.shown = choices;
    this.el.classList.toggle('visible', choices !== null);
    if (choices) this.rows.forEach((row, i) => (row.textContent = t(choices[i])));
  }

  dispose(): void {
    this.el.remove();
  }
}
