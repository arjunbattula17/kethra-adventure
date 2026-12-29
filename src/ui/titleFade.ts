import { TITLE_FADE as F } from '../content/tuning';
import { motion } from '../motion';

/**
 * The title's UI going, once anything that starts play has been picked: the name, the lines, every button, the corners
 * and the sound button, together, as one sheet of glass. It fades on an ease-out, so that most of it goes early and
 * the last of it melts away, and it sinks and draws back a very little as it does. No part of it moves by itself, and
 * nothing in the picture behind it stirs until it has gone (TitleScreen.ts).
 *
 * It runs on the page's own clock and not on New game's: that one holds while the black hole's lens is linked, and a
 * fade that stopped half way would look broken. A slow frame makes it longer and never makes it jump.
 *
 * Only opacity and transform change, on the layers the title keeps for good (style.css), so it costs nothing to draw.
 * Under reduced motion it fades where it is.
 */
export interface TitleFade {
  /** Settles when there is nothing left of it. */
  readonly gone: Promise<void>;
  /** How far through it is, 0 to 1. */
  progress(): number;
  /** What is left of it plays so many times as fast. */
  hurry(rate: number): void;
  /** What is not the title's own (the sound button) is given back as it was. */
  dispose(): void;
}

/** Quicker at first, and slowly into nothing. */
const easeOut = (k: number): number => 1 - (1 - k) * (1 - k);
/** The ticker's period: shorter than any display's frame, so it fires on every one. */
const EVERY_FRAME = 1 / 240;
/** The most of it one frame takes, in seconds: after one that hung, it goes on from where it was seen to be. */
const LONGEST_FRAME = 0.05;

/** What sinks and draws back as it fades, in the title's markup; and what is behind that, which only fades. */
const SHEET = '.ts-column, .ts-hud';
const SHADE = '.ts-scrim';
/** With no backdrop yet there is only the sky the page has of its own: it goes too. */
const STAND_IN = '.ts-scrim, .ts-fallback';

interface Part {
  el: HTMLElement;
  fades: boolean;
  moves: boolean;
}

/** `besides`: what else stands on the title and goes with it. `over`: a panel's overlay, up over all of it. */
export function createTitleFade(root: HTMLElement, besides: readonly HTMLElement[] = [], over: HTMLElement | null = null): TitleFade {
  const all = (selector: string) => [...root.querySelectorAll<HTMLElement>(selector)];
  const parts: Part[] = [
    ...[...all(SHEET), ...besides].map((el) => ({ el, fades: true, moves: true })),
    ...all(root.classList.contains('backdrop-live') ? SHADE : STAND_IN).map((el) => ({ el, fades: true, moves: false })),
  ];
  if (over) {
    // The overlay darkens all of the window: moved, its edges would show. The panel in it moves with the rest.
    parts.push({ el: over, fades: true, moves: false });
    for (const el of over.querySelectorAll<HTMLElement>('.panel')) parts.push({ el, fades: false, moves: true });
  }
  // Each as it is now, which on a click in the title's first moments is still on its way in.
  const from = parts.map(({ el }) => {
    const { opacity, translate } = getComputedStyle(el);
    return { opacity: Number(opacity), translate, box: el.getBoundingClientRect() };
  });
  parts.forEach(({ el, fades, moves }, i) => {
    const { opacity, translate, box } = from[i];
    el.style.transition = el.style.animation = 'none';
    if (fades) el.style.opacity = String(opacity);
    if (!moves) return;
    el.style.translate = translate;
    // All about the middle of the window: one sheet, and not so many pieces.
    el.style.transformOrigin = `${window.innerWidth / 2 - box.left}px ${window.innerHeight / 2 - box.top}px`;
  });

  let settle!: () => void;
  const gone = new Promise<void>((resolve) => (settle = resolve));
  let k = 0;
  let rate = 1;
  let last = motion.clocks.ui.time;
  const ticker = motion.ui.every(EVERY_FRAME, () => {
    const now = motion.clocks.ui.time;
    k = Math.min(1, k + (Math.min(now - last, LONGEST_FRAME) * rate) / F.SECONDS);
    last = now;
    const e = easeOut(k);
    const where = motion.reduced ? '' : `translateY(${(window.innerHeight * F.SINK * e).toFixed(2)}px) scale(${(1 - (1 - F.SMALL) * e).toFixed(5)})`;
    parts.forEach(({ el, fades, moves }, i) => {
      if (fades) el.style.opacity = (from[i].opacity * (1 - e)).toFixed(4);
      if (moves) el.style.transform = where;
      if (k >= 1) el.style.visibility = 'hidden';
    });
    if (k < 1) return;
    ticker.cancel();
    settle();
  });

  return {
    gone,
    progress: () => k,
    hurry(faster) {
      rate = Math.max(rate, faster);
    },
    dispose() {
      ticker.cancel();
      for (const el of besides) el.removeAttribute('style');
    },
  };
}
