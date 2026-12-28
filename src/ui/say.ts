import { t, wordCount } from '../content/strings';
import type { StringKey } from '../content/strings';
import { SPEECH } from '../content/tuning';
import { MotionScope } from '../motion';
import { UIManager } from './UIManager';

/** Everyone who is heard (content/strings.ts, `name.*`). */
export type Speaker = 'orion' | 'mbeki' | 'quill' | 'carrow' | 'teo' | 'brask' | 'log' | 'meridian' | 'radio' | 'sweep' | 'brew' | 'haul' | 'mend' | 'tick';

/** Exchanges run on the game's clock: they stop while the game is paused. */
const clock = new MotionScope('game');
let last: Speaker | null = null;

/** How long a line is up: a moment, and a little more for each word. */
export function lineSeconds(key: StringKey, vars?: Record<string, string>): number {
  return SPEECH.SECONDS + SPEECH.PER_WORD * wordCount(t(key, vars));
}

/**
 * Somebody speaking: one line at a time through the game's one caption channel, with their name in
 * front in their own colour. Returns how many seconds the line is up.
 */
export function says(who: Speaker, key: StringKey, vars?: Record<string, string>): number {
  const seconds = lineSeconds(key, vars);
  last = who;
  UIManager.showCaption(t(key, vars), seconds * 1000, { name: t(`name.${who}`), id: who });
  return seconds;
}

/** Somebody speaking for exactly `seconds`: where lines are timed to something else, or it to them. */
export function saysFor(who: Speaker, key: StringKey, seconds: number): void {
  last = who;
  UIManager.showCaption(t(key), seconds * 1000, { name: t(`name.${who}`), id: who });
}

/** Says a line and waits until it has been up for its time. */
export function speak(who: Speaker, key: StringKey, vars?: Record<string, string>): Promise<void> {
  return clock.wait(says(who, key, vars) + SPEECH.GAP);
}

/** A pause on the game's clock. */
export function pause(seconds: number): Promise<void> {
  return clock.wait(seconds);
}

/** Runs `then` after `seconds` of game time. */
export function later(seconds: number, then: () => void): { cancel(): void } {
  return clock.after(seconds, then);
}

/** Who has a line up now, or null: their mouth moves with it, and ORION's frame lights the lamps it talks with. */
export function speaking(): Speaker | null {
  return UIManager.captionUp ? last : null;
}

/** ORION, the ship's computer: twelve words at most. */
export function orionSays(key: StringKey, vars?: Record<string, string>): number {
  return says('orion', key, vars);
}
