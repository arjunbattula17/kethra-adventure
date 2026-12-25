import { InputManager } from '../core/InputManager';
import './coach.css';
import { t } from '../content/strings';
import type { StringKey } from '../content/strings';
import { HUD } from '../content/tuning';
import { gameState } from '../core/GameState';
import { SaveSystem } from '../core/SaveSystem';
import { AudioSystem } from '../audio/AudioSystem';

/**
 * Coach marks: the short callouts that teach a puzzle the first time it opens. Each one is a compact
 * plate in the game's style (dark hull, amber edge, chamfered corners) with an arrow pointing at one
 * element of the puzzle, a title, a line or two, a step counter ("2 / 5"), Next (Got it on the last)
 * and a small Skip. The element pointed at gets a soft amber ring; everything else dims a little.
 *
 * While a tour is up it has the keyboard and the pointer to itself: Enter or Space is Next, Esc is
 * Skip, and nothing reaches the puzzle (or closes its panel) underneath. Puzzles pause their timers
 * and hint ladders while coachShowing() is true.
 *
 * A puzzle shows its tour once per playthrough (a flag in the save, so a new game shows it again) and
 * offers it again from a "?" button in its corner (replayButton). The strings are coach.* in
 * content/strings.ts; the fade is HUD.COACH_FADE in content/tuning.ts.
 */

export interface CoachStep {
  /** The element to point at, or a box on screen; looked up again each frame, since targets move. */
  target: () => Element | DOMRect | null;
  title: StringKey;
  body: StringKey;
}

export interface CoachOptions {
  /** The counter's numbering: this tour's first step is step `first` of `total` (door A's marks come in two parts). */
  first?: number;
  total?: number;
  /** A save flag: set when the tour ends, however it ends. */
  flag?: string;
  onEnd?: (skipped: boolean) => void;
}

let current: CoachTour | null = null;

/** Whether a coach mark is on screen: puzzles hold their clocks while it is. */
export function coachShowing(): boolean {
  return current !== null;
}

/** ?coach=off in the address: every tour counts as seen (the stress tests, which play the puzzles' keys directly). */
const OFF = new URLSearchParams(location.search).get('coach') === 'off';

/** Whether a tour flagged `flag` has been seen in this playthrough. */
export function coachSeen(flag: string): boolean {
  return OFF || gameState.hasFlag(flag);
}

/** Starts a tour, replacing any that is up. Returns it, so its owner can end it early. */
export function showCoach(steps: CoachStep[], opts: CoachOptions = {}): CoachTour {
  current?.end(true, true);
  const tour = new CoachTour(steps, opts);
  current = tour;
  return tour;
}

/** The "?" button for a panel's corner: plays `replay` (the puzzle's whole tour) again. */
export function replayButton(replay: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'coach-replay';
  b.textContent = '?';
  b.setAttribute('aria-label', t('coach.replay'));
  b.title = t('coach.replay');
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    b.blur();
    replay();
  });
  return b;
}

const GAP = 14;
const EDGE = 10;
const RING = 6;

export class CoachTour {
  private readonly steps: CoachStep[];
  private readonly opts: CoachOptions;
  private readonly layer = document.createElement('div');
  private readonly spot = document.createElement('div');
  private readonly card = document.createElement('div');
  private readonly arrow = document.createElement('div');
  private readonly titleEl = document.createElement('div');
  private readonly bodyEl = document.createElement('p');
  private readonly countEl = document.createElement('span');
  private readonly nextBtn = document.createElement('button');
  private readonly skipBtn = document.createElement('button');
  private index = 0;
  private raf = 0;
  private ended = false;
  private readonly returnFocus: Element | null;

  constructor(steps: CoachStep[], opts: CoachOptions) {
    this.steps = steps;
    this.opts = opts;
    this.returnFocus = document.activeElement;
    this.layer.className = 'coach-layer';
    this.layer.style.setProperty('--coach-fade', `${HUD.COACH_FADE}s`);
    this.spot.className = 'coach-spot';
    this.card.className = 'coach-card';
    this.card.setAttribute('role', 'dialog');
    this.card.setAttribute('aria-live', 'polite');
    this.arrow.className = 'coach-arrow';
    this.titleEl.className = 'coach-title';
    this.bodyEl.className = 'coach-body';
    this.countEl.className = 'coach-count';
    this.nextBtn.type = 'button';
    this.nextBtn.className = 'btn primary coach-next';
    this.skipBtn.type = 'button';
    this.skipBtn.className = 'coach-skip';
    this.skipBtn.textContent = t('coach.skip');
    const foot = document.createElement('div');
    foot.className = 'coach-foot';
    foot.append(this.countEl, this.skipBtn, this.nextBtn);
    this.card.append(this.titleEl, this.bodyEl, foot);
    this.layer.append(this.spot, this.arrow, this.card);
    // Nothing under the tour takes a pointer while it is up; a click on the dimmed rest does nothing.
    this.layer.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.layer.addEventListener('click', (e) => e.stopPropagation());
    this.nextBtn.addEventListener('click', () => this.next());
    this.skipBtn.addEventListener('click', () => this.end(true));
    window.addEventListener('keydown', this.onKey, true);
    window.addEventListener('keyup', this.swallow, true);
    window.addEventListener('resize', this.place);
    document.getElementById('ui-root')!.appendChild(this.layer);
    this.render();
    // Shown on the next frame, so the fade runs from nothing.
    requestAnimationFrame(() => this.layer.classList.add('shown'));
    this.follow();
  }

  get step(): number {
    return this.index;
  }

  /** Ends the tour: `skipped` for Skip or Esc. `quiet` ends it without its flag or its callback (replaced, or its panel gone). */
  end(skipped: boolean, quiet = false): void {
    if (this.ended) return;
    this.ended = true;
    if (current === this) current = null;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('keydown', this.onKey, true);
    window.removeEventListener('keyup', this.swallow, true);
    window.removeEventListener('resize', this.place);
    const layer = this.layer;
    layer.classList.remove('shown');
    layer.classList.add('leaving');
    window.setTimeout(() => layer.remove(), HUD.COACH_FADE * 1000 + 40);
    if (quiet) return;
    if (this.opts.flag && !gameState.hasFlag(this.opts.flag)) {
      gameState.setFlag(this.opts.flag);
      SaveSystem.save();
    }
    if (this.returnFocus instanceof HTMLElement && this.returnFocus.isConnected) this.returnFocus.focus({ preventScroll: true });
    this.opts.onEnd?.(skipped);
  }

  private next(): void {
    if (this.ended) return;
    AudioSystem.playUiClick();
    if (this.index >= this.steps.length - 1) {
      this.end(false);
      return;
    }
    this.index++;
    this.render();
  }

  /** Enter and Space are Next, Esc is Skip; every other key stops here, short of the puzzle. */
  private onKey = (e: KeyboardEvent): void => {
    if (this.ended) return;
    e.stopImmediatePropagation();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) this.next();
    } else if (e.code === 'Escape') {
      e.preventDefault();
      this.end(true);
    } else if (e.code !== 'Tab') e.preventDefault();
  };

  /** A key let go of while the tour is up stops here too, so it is let go of by hand: held from before the panel, it would stay down. */
  private swallow = (e: KeyboardEvent): void => {
    if (this.ended) return;
    e.stopImmediatePropagation();
    InputManager.release(e.code);
  };

  private render(): void {
    const step = this.steps[this.index];
    const first = this.opts.first ?? 1;
    const total = this.opts.total ?? this.steps.length;
    const last = this.index === this.steps.length - 1;
    this.titleEl.textContent = t(step.title);
    this.bodyEl.textContent = t(step.body);
    this.countEl.textContent = t('coach.step', { n: String(first + this.index), of: String(total) });
    this.nextBtn.textContent = t(last ? 'coach.done' : 'coach.next');
    this.card.setAttribute('aria-label', `${t(step.title)}. ${t(step.body)}`);
    this.nextBtn.focus({ preventScroll: true });
    this.place();
  }

  /** Keeps the ring and the card on their target as it moves (the feed's copper end springs about). */
  private follow = (): void => {
    if (this.ended) return;
    this.place();
    this.raf = requestAnimationFrame(this.follow);
  };

  private rect(): DOMRect | null {
    const target = this.steps[this.index]?.target();
    if (!target) return null;
    const r = target instanceof DOMRect ? target : target.getBoundingClientRect();
    return r.width > 0 || r.height > 0 ? r : null;
  }

  private last = '';

  private place = (): void => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const r = this.rect() ?? new DOMRect(vw / 2 - 1, vh / 2 - 1, 2, 2);
    const cw = this.card.offsetWidth;
    const ch = this.card.offsetHeight;
    const key = `${r.x.toFixed(1)},${r.y.toFixed(1)},${r.width.toFixed(1)},${r.height.toFixed(1)},${vw},${vh},${cw},${ch}`;
    if (key === this.last) return;
    this.last = key;
    Object.assign(this.spot.style, { left: `${r.left - RING}px`, top: `${r.top - RING}px`, width: `${r.width + RING * 2}px`, height: `${r.height + RING * 2}px` });
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const ring = { left: r.left - RING, top: r.top - RING, right: r.right + RING, bottom: r.bottom + RING };
    // Below the target if it fits, else above, else beside it (the side with more room).
    let side: 'below' | 'above' | 'right' | 'left';
    if (ring.bottom + GAP + ch <= vh - EDGE) side = 'below';
    else if (ring.top - GAP - ch >= EDGE) side = 'above';
    else side = vw - ring.right > ring.left ? 'right' : 'left';
    let x: number;
    let y: number;
    if (side === 'below' || side === 'above') {
      x = Math.min(Math.max(cx - cw / 2, EDGE), vw - cw - EDGE);
      y = side === 'below' ? ring.bottom + GAP : ring.top - GAP - ch;
    } else {
      x = side === 'right' ? ring.right + GAP : ring.left - GAP - cw;
      x = Math.min(Math.max(x, EDGE), vw - cw - EDGE);
      y = Math.min(Math.max(cy - ch / 2, EDGE), vh - ch - EDGE);
    }
    this.card.style.left = `${Math.round(x)}px`;
    this.card.style.top = `${Math.round(y)}px`;
    // The arrow on the card's edge facing the target, as near the target's middle as the edge allows.
    const a = 9;
    let ax: number;
    let ay: number;
    if (side === 'below' || side === 'above') {
      ax = Math.min(Math.max(cx, x + 18), x + cw - 18);
      ay = side === 'below' ? y - a : y + ch + a;
    } else {
      ax = side === 'right' ? x - a : x + cw + a;
      ay = Math.min(Math.max(cy, y + 18), y + ch - 18);
    }
    this.arrow.dataset.side = side;
    this.arrow.style.left = `${Math.round(ax)}px`;
    this.arrow.style.top = `${Math.round(ay)}px`;
  };
}
