import { bus } from '../core/EventBus';
import { t } from '../content/strings';
import { LEVELS } from '../content/tuning';
import { PanelManager } from './PanelManager';
import type { Level } from '../ship/wake/beats';

export interface LevelCardEvent {
  kind: 'start' | 'complete';
  level: Level;
}

/**
 * The seven levels' cards: "LEVEL 1 · BLACKOUT" as a level starts, "LEVEL 1 · COMPLETE" as it ends.
 * The director says when (the 'level:card' event, WakeDirector.card); this shows them one at a time,
 * in the order they came, so a level's end and the next one's start read as one card and then the
 * other. A card never shows over a panel (a puzzle, the pause menu): it waits for the panel to close,
 * and one that a panel cut short is shown again from the start.
 *
 * It only draws: it takes no input, and the idle timer runs through it.
 */
export class LevelCard {
  private readonly el = document.createElement('div');
  private readonly eyebrow = document.createElement('div');
  private readonly title = document.createElement('div');
  private readonly queue: LevelCardEvent[] = [];
  private running = false;
  private disposed = false;
  private timer = 0;
  private wake: (() => void) | null = null;
  private readonly off: () => void;

  constructor() {
    this.el.className = 'level-card';
    this.el.setAttribute('role', 'status');
    this.el.setAttribute('aria-live', 'polite');
    this.eyebrow.className = 'lc-eyebrow';
    this.title.className = 'lc-title';
    this.el.append(this.eyebrow, this.title);
    document.getElementById('ui-root')!.appendChild(this.el);
    this.off = bus.on('level:card', (card: LevelCardEvent) => {
      this.queue.push(card);
      void this.run();
    });
  }

  /** The card on screen, or null: for the tools in tools/. */
  get showing(): string | null {
    return this.el.classList.contains('visible') ? `${this.eyebrow.textContent} · ${this.title.textContent}` : null;
  }

  /** One loop empties the queue; a card that arrives while it runs is picked up by it. */
  private async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    while (!this.disposed && this.queue.length) {
      if (PanelManager.isOpen) {
        await this.sleep(LEVELS.PANEL_POLL);
        continue;
      }
      const card = this.queue[0];
      this.show(card);
      const whole = await this.hold(LEVELS.CARD_SECONDS[card.kind]);
      this.el.classList.remove('visible');
      await this.sleep(LEVELS.CARD_FADE);
      if (whole) this.queue.shift();
    }
    this.running = false;
  }

  private show(card: LevelCardEvent): void {
    const [eyebrow, title] = t(card.kind === 'start' ? `level.${card.level}` : `level.${card.level}.complete`).split(' · ');
    this.eyebrow.textContent = title ? eyebrow : '';
    this.title.textContent = title ?? eyebrow;
    this.el.classList.toggle('is-complete', card.kind === 'complete');
    this.el.classList.add('visible');
  }

  /** Keeps the card up for `seconds`. False if a panel opened first. */
  private async hold(seconds: number): Promise<boolean> {
    const until = performance.now() + seconds * 1000;
    while (!this.disposed && performance.now() < until) {
      if (PanelManager.isOpen) return false;
      await this.sleep(Math.min(LEVELS.PANEL_POLL, (until - performance.now()) / 1000));
    }
    return !this.disposed;
  }

  private sleep(seconds: number): Promise<void> {
    return new Promise((resolve) => {
      this.wake = resolve;
      this.timer = window.setTimeout(resolve, Math.max(0, seconds) * 1000);
    });
  }

  dispose(): void {
    this.disposed = true;
    this.off();
    this.queue.length = 0;
    window.clearTimeout(this.timer);
    this.wake?.();
    this.el.remove();
  }
}
