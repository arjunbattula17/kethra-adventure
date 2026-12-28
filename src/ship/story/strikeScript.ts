import { t, wordCount } from '../../content/strings';
import type { StringKey } from '../../content/strings';
import { LOCKDOWN, PROLOGUE } from '../../content/tuning';
import type { Speaker } from '../../ui/say';
import type { BulkheadId } from '../zones/bulkheads';

/**
 * The strike as it is written: who says what, when, from the moment the mug is taken, and how far down each bulkhead is
 * at any moment of it. Everything follows from how long the lines take to say, so that a line changed in strings.ts
 * moves the doors with it. No game in it, so tools/test-prologue.mjs reads it straight into Node.
 */
export interface Said {
  who: Speaker;
  key: StringKey;
  at: number;
  seconds: number;
}

const ORDER = [
  ['orion', 'pro.orion.strike'],
  ['orion', 'pro.orion.course'],
  ['orion', 'pro.orion.doors'],
  ['orion', 'pro.orion.pods'],
  ['quill', 'pro.quill.spike'],
  ['mbeki', 'pro.mbeki.go'],
  ['carrow', 'pro.carrow.hero'],
  ['orion', 'pro.orion.follow'],
] as const satisfies readonly (readonly [Speaker, StringKey])[];
export type StrikeLine = (typeof ORDER)[number][1];

export interface StrikeScript {
  lines: readonly Said[];
  /** When each line begins. */
  at: Record<StrikeLine, number>;
  /** The bulkheads begin to come down as "Doors are closing!" is said... */
  closing: number;
  /** ...and the last of them is on the deck with the crew's last word. */
  shut: number;
  /** ORION's last line is over: the player has something to do. */
  over: number;
}

/** How long a line is up while all this goes on. */
export const strikeSeconds = (key: StringKey): number => LOCKDOWN.SPOKEN + LOCKDOWN.SPOKEN_WORD * wordCount(t(key));

/** The silence after the last bulkhead. */
const HUSH = 0.55;

export function strikeScript(): StrikeScript {
  const lines: Said[] = [];
  const at = {} as Record<StrikeLine, number>;
  let clock: number = PROLOGUE.FIRST_WORD;
  let shut = 0;
  for (const [who, key] of ORDER) {
    if (key === 'pro.orion.follow') {
      shut = clock - LOCKDOWN.SPOKEN_GAP;
      clock = shut + HUSH;
    }
    const seconds = strikeSeconds(key);
    lines.push({ who, key, at: clock, seconds });
    at[key] = clock;
    clock += seconds + LOCKDOWN.SPOKEN_GAP;
  }
  return { lines, at, closing: at['pro.orion.doors'], shut, over: clock - LOCKDOWN.SPOKEN_GAP };
}

/** How far down a bulkhead is, `share` of the way through the time the lines give them all: it takes a moment to get going, and stops dead. */
export function bulkheadDown(id: BulkheadId, share: number): number {
  if (id === 'aft') {
    const path = LOCKDOWN.AFT_PATH;
    if (share <= path[0][0]) return 0;
    for (let i = 1; i < path.length; i++) {
      const [x0, y0] = path[i - 1];
      const [x1, y1] = path[i];
      if (share <= x1) return y0 + ((y1 - y0) * (share - x0)) / (x1 - x0);
    }
    return 1;
  }
  const [from, to] = LOCKDOWN.DOORS[id];
  const k = Math.min(1, Math.max(0, (share - from) / (to - from)));
  const start = 0.1;
  return (k < start ? (k * k) / (2 * start) : k - start / 2) / (1 - start / 2);
}
