import { PanelManager } from './PanelManager';
import { InputManager } from '../core/InputManager';
import { gameState } from '../core/GameState';
import { AudioSystem } from '../audio/AudioSystem';
import { Logs } from './Logs';
import { SettingsPanel } from './SettingsPanel';
import { TitleScreen } from './TitleScreen';
import { t } from '../content/strings';
import { LOGS } from '../content/logs';

interface PauseOptions {
  /** Whether pausing makes sense right now (not on the title, not mid-cinematic). */
  canPause: () => boolean;
  /** Whether "Restart from checkpoint" applies (aboard or away from the ship, with no scene change running). */
  canRestart: () => boolean;
  restart: () => void;
  /** Saves and leaves for the title. If the save fails it stays and returns false, unless
   * `evenIfUnsaved`. */
  quitToTitle: (evenIfUnsaved: boolean) => boolean;
}

/**
 * The pause menu: Esc during play. Opening a panel already stops the engine (main.ts pauses it
 * whenever PanelManager has a panel up), so pausing is simply this panel. Resume hands the mouse
 * back to the game; the other buttons open the same Settings and Controls screens as the title.
 */
export const PauseMenu = {
  opts: null as PauseOptions | null,

  init(opts: PauseOptions): void {
    this.opts = opts;
    InputManager.onUserUnlock = () => this.request();
    window.addEventListener('keydown', (e) => {
      // Esc with nothing open and the mouse already free (keyboard-only play) also pauses.
      // PanelManager's own Esc handler runs first and closes an open panel instead.
      if (e.code === 'Escape' && !e.defaultPrevented && !PanelManager.isOpen && !document.pointerLockElement) this.request();
    });
  },

  request(): void {
    // At the OFF-WATCH cabinet the arcade has its own pause (src/arcade): the game's never opens there.
    if (!this.opts?.canPause() || PanelManager.isOpen || InputManager.context !== 'game') return;
    this.open();
  },

  open(): void {
    const opts = this.opts!;
    AudioSystem.playCancel();
    const panel = document.createElement('div');
    panel.className = 'panel';
    panel.id = 'pause-panel';
    panel.innerHTML = `<h2>Paused</h2><div class="pause-objective"></div><div class="pause-actions"></div><div class="panel-foot"><span class="keycap">Esc</span> resume</div>`;
    (panel.querySelector('.pause-objective') as HTMLElement).textContent = gameState.data.objective;
    const actions = panel.querySelector('.pause-actions') as HTMLElement;
    const add = (label: string, cls: string, run: () => void) => {
      const b = document.createElement('button');
      b.className = `btn ${cls}`;
      b.textContent = label;
      b.onclick = () => {
        AudioSystem.playConfirm();
        run();
      };
      actions.appendChild(b);
      return b;
    };
    add('Resume', 'primary', () => PanelManager.close());
    add(`${t('logs.title')} · ${t('logs.count', { n: String(Logs.found), of: String(LOGS.length) })}`, 'secondary', () => Logs.open(() => this.open())).dataset.action = 'logs';
    add('Settings', 'secondary', () => SettingsPanel.open());
    add('Controls', 'secondary', () => TitleScreen.showControls());
    if (opts.canRestart()) add(t('pause.restart'), 'secondary', () => {
      PanelManager.close();
      opts.restart();
    });
    let unsaved = false;
    const quit = add('Save and quit to title', 'quiet', () => {
      if (opts.quitToTitle(unsaved)) return;
      // The save failed (its toast says why): a second press quits anyway.
      unsaved = true;
      quit.textContent = 'Quit without saving';
    });
    PanelManager.open(panel, undefined, undefined, 'pause');
    (actions.firstChild as HTMLButtonElement).focus();
  },
};
