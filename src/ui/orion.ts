import { t, wordCount } from '../content/strings';
import type { StringKey } from '../content/strings';
import { UIManager } from './UIManager';

/** The last line of ORION's put up, whoever had it said: its own element in the caption, there until another takes its place. */
export let orionLine: ChildNode | null = null;

/**
 * ORION, the ship's computer, speaking: one caption at a time through the game's one caption
 * channel, with the speaker's name in front. The lines are `orion.*` in content/strings.ts, twelve
 * words at most; each stays up 2.5 s plus 0.35 s a word, the reading pace the intro's lines use.
 * Returns how many seconds that is.
 */
export function orionSays(key: StringKey, vars?: Record<string, string>): number {
  const line = t(key, vars);
  const seconds = 2.5 + 0.35 * wordCount(line);
  UIManager.showCaption(`${t('orion.name')}: ${line}`, seconds * 1000);
  orionLine = UIManager.captionEl.firstChild;
  return seconds;
}
