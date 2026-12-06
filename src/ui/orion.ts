import { t, wordCount } from '../content/strings';
import type { StringKey } from '../content/strings';
import { UIManager } from './UIManager';

/**
 * ORION, the ship's computer, speaking: one caption at a time through the game's one caption
 * channel, with the speaker's name in front. The lines are `orion.*` in content/strings.ts, twelve
 * words at most; each stays up 2.5 s plus 0.35 s a word, the reading pace the intro's lines use.
 */
export function orionSays(key: StringKey): void {
  const line = t(key);
  UIManager.showCaption(`${t('orion.name')}: ${line}`, (2.5 + 0.35 * wordCount(line)) * 1000);
}
