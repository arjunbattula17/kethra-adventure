import { CONTROL_CONTEXTS, BINDINGS } from '../content/controls';
import type { ControlContext } from '../content/controls';
import { t } from '../content/strings';
import type { StringKey } from '../content/strings';
import { bus } from '../core/EventBus';
import { PanelManager } from './PanelManager';
import { SettingsPanel } from './SettingsPanel';

/**
 * The controls panel: a compact list of keys on the left, under the objective strip (DECISIONS
 * D-44). It replaces the opening tutorial: the keys a player needs are simply on screen, and while
 * a puzzle is open the list is that puzzle's keys instead.
 *
 * H folds it down to a small tab and back; Settings can switch it off altogether. Both are
 * remembered (SettingsPanel). The full list of every binding stays on the Controls screen, on the
 * title and in the pause menu.
 */
class ControlsPanelImpl {
  private root = document.createElement('div');
  private list = document.createElement('dl');
  private tab = document.createElement('button');
  private context: ControlContext | null = 'walk';
  /** Puzzles set their context while open; walking is what shows when none has. */
  private stack: ControlContext[] = [];

  init(): void {
    this.root.className = 'hud-frame controls-panel';
    this.root.id = 'controls-panel';
    const head = document.createElement('div');
    head.className = 'eyebrow';
    head.textContent = t('controls.panel.title');
    this.list.className = 'controls-panel-list';
    this.tab.type = 'button';
    this.tab.className = 'controls-panel-tab interactive';
    this.tab.innerHTML = `<span class="keycap">${BINDINGS.hideControls.keys[0]}</span><span></span>`;
    (this.tab.lastElementChild as HTMLElement).textContent = t('controls.panel.title');
    this.tab.addEventListener('click', () => this.toggle());
    this.root.append(head, this.list, this.tab);
    // In the left column, under the objective strip: the column stacks, so the two never overlap.
    document.querySelector('.hud-left')!.appendChild(this.root);

    window.addEventListener('keydown', (e) => {
      if (!BINDINGS.hideControls.codes.includes(e.code) || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      // On the title, or with a menu up, H is not the game's key.
      if (document.body.classList.contains('title-open') || (PanelManager.isOpen && this.context === 'walk')) return;
      this.toggle();
    });
    bus.on('settings:changed', () => this.refresh());
    this.render();
    this.refresh();
  }

  /**
   * A puzzle's keys in place of the walking keys, while it is open. Returns the call that puts back
   * whatever was showing before it.
   */
  show(context: ControlContext): () => void {
    this.stack.push(context);
    this.setContext(context);
    return () => {
      const i = this.stack.lastIndexOf(context);
      if (i >= 0) this.stack.splice(i, 1);
      this.setContext(this.stack[this.stack.length - 1] ?? 'walk');
    };
  }

  /** Hides the panel altogether (a cinematic), or shows it again. */
  setVisible(visible: boolean): void {
    this.root.classList.toggle('held', !visible);
  }

  private setContext(context: ControlContext): void {
    if (this.context === context) return;
    this.context = context;
    this.render();
  }

  private toggle(): void {
    if (!SettingsPanel.hud('controlsPanel')) return;
    SettingsPanel.setHud('controlsCollapsed', !SettingsPanel.hud('controlsCollapsed'));
  }

  private refresh(): void {
    this.root.classList.toggle('off', !SettingsPanel.hud('controlsPanel'));
    this.root.classList.toggle('collapsed', SettingsPanel.hud('controlsCollapsed'));
  }

  private render(): void {
    this.list.innerHTML = '';
    for (const row of CONTROL_CONTEXTS[this.context ?? 'walk']) {
      const dt = document.createElement('dt');
      for (const key of row.keys) {
        const cap = document.createElement('span');
        cap.className = 'keycap';
        cap.textContent = key;
        dt.appendChild(cap);
      }
      const dd = document.createElement('dd');
      dd.textContent = t(row.word as StringKey);
      this.list.append(dt, dd);
    }
  }
}

export const ControlsPanel = new ControlsPanelImpl();
