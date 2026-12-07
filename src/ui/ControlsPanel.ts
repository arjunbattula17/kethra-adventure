import { CONTROL_CONTEXTS, BINDINGS } from '../content/controls';
import type { ControlContext } from '../content/controls';
import { t } from '../content/strings';
import type { StringKey } from '../content/strings';
import { bus } from '../core/EventBus';
import { HUD } from '../content/tuning';
import { PanelManager } from './PanelManager';
import { SettingsPanel } from './SettingsPanel';

/**
 * The controls panel: a compact list of keys on the left, under the objective strip (DECISIONS
 * D-44). It replaces the opening tutorial: the keys a player needs are simply on screen, and while
 * a puzzle is open the list is that puzzle's keys instead.
 *
 * A tab on its right edge (a chevron: "<" while open, ">" while folded) slides it away to the screen's
 * left edge and back in 200 ms (HUD.CONTROLS_SLIDE), leaving only the tab showing; H does the same. The
 * tab takes a click while the mouse is free; while the game has the mouse captured the tab shows a
 * small H key cap instead, since H is what works then. Folded or not is remembered between sessions
 * (SettingsPanel, which keeps working where storage is blocked). Settings can still switch the panel
 * off altogether, though nobody needs to. The full list of every binding stays on the Controls screen,
 * on the title and in the pause menu.
 */
class ControlsPanelImpl {
  /** The dock: the plate and its tab, which slide together. The tab sits outside the plate, whose
   * chamfered clip would cut it off. */
  private root = document.createElement('div');
  private plate = document.createElement('div');
  private list = document.createElement('dl');
  private tab = document.createElement('button');
  private context: ControlContext | null = 'walk';
  /** Puzzles set their context while open; walking is what shows when none has. */
  private stack: ControlContext[] = [];

  init(): void {
    this.root.className = 'controls-panel';
    this.root.id = 'controls-panel';
    this.plate.className = 'hud-frame controls-plate';
    const head = document.createElement('div');
    head.className = 'eyebrow';
    head.textContent = t('controls.panel.title');
    this.list.className = 'controls-panel-list';
    this.tab.type = 'button';
    this.tab.className = 'controls-panel-tab interactive';
    // A chevron that points the way the panel will go, and the key that does the same.
    this.tab.innerHTML = `<svg class="cp-chevron" viewBox="0 0 12 20" aria-hidden="true" focusable="false"><path d="M8.5 4L3.5 10l5 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="keycap cp-key" aria-hidden="true">${BINDINGS.hideControls.keys[0]}</span>`;
    this.tab.addEventListener('click', (e) => {
      // Never the game's click: the canvas under the HUD would take it as "capture the mouse".
      e.stopPropagation();
      this.toggle();
      this.tab.blur();
    });
    this.root.style.setProperty('--cp-slide', `${HUD.CONTROLS_SLIDE}s`);
    this.plate.append(head, this.list);
    this.root.append(this.plate, this.tab);
    // Read from the document, not InputManager, which may hear this same event after this does.
    document.addEventListener('pointerlockchange', () => this.root.classList.toggle('mouse-captured', document.pointerLockElement !== null));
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
    const folded = SettingsPanel.hud('controlsCollapsed');
    this.root.classList.toggle('off', !SettingsPanel.hud('controlsPanel'));
    this.root.classList.toggle('collapsed', folded);
    this.tab.setAttribute('aria-expanded', String(!folded));
    this.tab.setAttribute('aria-label', t(folded ? 'controls.tab.show' : 'controls.tab.hide'));
    this.tab.title = `${t(folded ? 'controls.tab.show' : 'controls.tab.hide')} (${BINDINGS.hideControls.keys[0]})`;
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
