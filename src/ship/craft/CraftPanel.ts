import './craft.css';
import { t } from '../../content/strings';
import { gameState } from '../../core/GameState';
import { SaveSystem } from '../../core/SaveSystem';
import { PanelManager } from '../../ui/PanelManager';
import { ControlsPanel } from '../../ui/ControlsPanel';
import { registerSolver } from '../../debug/hooks';
import { ShipSounds } from '../../audio/shipSounds';
import { RECIPES } from './recipes';
import type { Recipe } from './recipes';

/** The three parts, drawn plainly: a riveted plate, a pack of fuses, a tube of sealant. */
const PICTURE: Record<Recipe['part'], string> = {
  patch: '<path d="M8 12 34 8l22 6 2 26-8 14-30 2L6 44Z" fill="#5f6b76"/><path d="M8 12 34 8l22 6 2 26-8 14-30 2L6 44Z" fill="none" stroke="#aab4bd" stroke-width="2"/><g fill="#d5dbe0"><circle cx="15" cy="18" r="2.4"/><circle cx="33" cy="14" r="2.4"/><circle cx="50" cy="20" r="2.4"/><circle cx="51" cy="38" r="2.4"/><circle cx="33" cy="50" r="2.4"/><circle cx="14" cy="42" r="2.4"/></g><path d="M22 32h22" stroke="#d9a441" stroke-width="6"/>',
  fuse: '<rect x="8" y="10" width="48" height="44" rx="5" fill="#39434d" stroke="#aab4bd" stroke-width="2"/><g fill="#e9e4d6"><rect x="15" y="17" width="8" height="30" rx="4"/><rect x="28" y="17" width="8" height="30" rx="4"/><rect x="41" y="17" width="8" height="30" rx="4"/></g><g fill="#d9a441"><rect x="15" y="17" width="8" height="6" rx="3"/><rect x="28" y="17" width="8" height="6" rx="3"/><rect x="41" y="17" width="8" height="6" rx="3"/><rect x="15" y="41" width="8" height="6" rx="3"/><rect x="28" y="41" width="8" height="6" rx="3"/><rect x="41" y="41" width="8" height="6" rx="3"/></g>',
  sealant: '<path d="M24 20h18v32a5 5 0 0 1-5 5h-8a5 5 0 0 1-5-5Z" fill="#c8803a" stroke="#f0c48c" stroke-width="2"/><path d="M27 20 30 8h6l3 12Z" fill="#e9e4d6"/><rect x="24" y="32" width="18" height="11" fill="#2b1f14"/><path d="M27 37.500h12" stroke="#f0c48c" stroke-width="2"/>',
};

/** Seconds a part takes to put together. */
const BUILD = 0.9;

/**
 * Carrow's workbench: three things to build for the run, side by side. Each says what it is for, what it
 * takes and whether that is to hand, and what would make it stronger; one button builds it. The bench is
 * done when all three are.
 */
export class CraftPanel {
  private readonly onBuilt: () => void;
  private undo: (() => void)[] = [];
  private finished = false;

  constructor(onBuilt: () => void) {
    this.onBuilt = onBuilt;
  }

  get done(): boolean {
    return RECIPES.every((r) => gameState.data.story.kit[r.part] > 0);
  }

  open(): void {
    if (this.finished) return;
    const panel = document.createElement('div');
    panel.className = 'panel craft-panel';
    const head = document.createElement('div');
    head.className = 'craft-head';
    const strong = document.createElement('b');
    strong.textContent = t('craft.title');
    head.append(strong, ` ${t('craft.how')}`);
    const row = document.createElement('div');
    row.className = 'craft-row';
    const buttons = RECIPES.map((recipe, i) => this.card(recipe, i, row));
    const foot = document.createElement('div');
    foot.className = 'panel-foot';
    foot.innerHTML = `<span class="keycap">Esc</span> ${t('controls.word.close')}`;
    panel.append(head, row, foot);
    const key = (e: KeyboardEvent) => {
      const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code);
      if (i >= 0 && !e.repeat && PanelManager.activeId === 'craft') buttons[i].click();
    };
    window.addEventListener('keydown', key);
    this.undo.push(
      () => window.removeEventListener('keydown', key),
      ControlsPanel.show('craft'),
      registerSolver('craft', () => {
        for (const r of RECIPES) this.make(r);
        PanelManager.close('craft');
      }),
    );
    PanelManager.open(panel, () => {
      for (const off of this.undo.splice(0)) off();
      if (!this.done || this.finished) return;
      this.finished = true;
      this.onBuilt();
    }, undefined, 'craft');
    buttons[0].focus({ preventScroll: true });
  }

  private strong(r: Recipe): boolean {
    return r.better.some((id) => gameState.hasItem(id));
  }

  private make(r: Recipe): void {
    gameState.data.story.kit[r.part] = this.strong(r) ? 2 : 1;
    SaveSystem.save();
  }

  private card(r: Recipe, i: number, row: HTMLElement): HTMLButtonElement {
    const strong = this.strong(r);
    const card = document.createElement('section');
    card.className = 'craft-card';
    card.innerHTML = `<svg viewBox="0 0 64 64" width="72" height="72" aria-hidden="true">${PICTURE[r.part]}</svg><h3></h3><p class="craft-what"></p><dl></dl><div class="craft-grade"></div><button type="button" class="btn primary"><span class="craft-fill"></span><span class="keycap">${i + 1}</span><span class="craft-word"></span></button>`;
    card.querySelector('h3')!.textContent = t(`craft.${r.part}`);
    card.querySelector('.craft-what')!.textContent = t(`craft.${r.part}.what`);
    const dl = card.querySelector('dl')!;
    const line = (label: string, id: (typeof r)['base'], have: boolean) => {
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      dd.classList.toggle('have', have);
      dd.textContent = `${have ? '✓' : '–'} ${t(`item.${id}`)}`;
      const from = document.createElement('small');
      from.textContent = have ? t(`item.${id}.from`) : t('craft.missing');
      dd.append(from);
      dl.append(dt, dd);
    };
    line(t('craft.uses'), r.base, true);
    for (const id of r.better) line(t('craft.better'), id, gameState.hasItem(id));
    const grade = card.querySelector('.craft-grade') as HTMLElement;
    const b = card.querySelector('button')!;
    const word = card.querySelector('.craft-word')!;
    const fill = card.querySelector('.craft-fill') as HTMLElement;
    const show = () => {
      const made = gameState.data.story.kit[r.part];
      const is = made ? made === 2 : strong;
      grade.textContent = t(is ? 'craft.strong' : 'craft.standard');
      grade.classList.toggle('strong', is);
      card.classList.toggle('built', made > 0);
      word.textContent = t(made ? 'craft.built' : 'craft.build');
      b.disabled = made > 0;
    };
    b.onclick = () => {
      if (b.disabled) return;
      b.disabled = true;
      word.textContent = t('craft.building');
      ShipSounds.ratchet(1);
      const a = fill.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: BUILD * 1000, easing: 'linear' });
      const beat = setInterval(() => ShipSounds.ratchet(2), 260);
      a.finished.then(() => {
        clearInterval(beat);
        this.make(r);
        ShipSounds.fixed();
        show();
        if (this.done) setTimeout(() => PanelManager.close('craft'), 750);
        else (row.querySelector('button:not(:disabled)') as HTMLButtonElement | null)?.focus({ preventScroll: true });
      }, () => clearInterval(beat));
    };
    show();
    row.append(card);
    return b;
  }

  dispose(): void {
    for (const off of this.undo.splice(0)) off();
  }
}
