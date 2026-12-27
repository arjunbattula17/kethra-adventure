import type { GameFlow } from '../core/GameFlow';
import type { EndingId } from '../ship/wake/performance';

const BY_DIGIT: EndingId[] = ['rough', 'smooth', 'noHints', 'stranded'];

/**
 * The ending shortcuts, for testing and for recording the secret ending (DECISIONS D-49). Held
 * together, Ctrl + Shift + Alt and a digit: 1 to 4 play that ending from where the game stands
 * (4 is the secret one, in full: the asteroid strike, the last shot, the end screen), and 0 switches
 * the idle timer between its five minutes and ten seconds. Three modifiers at once, so nobody
 * presses it by accident, and nothing is written on the screen when an ending is played.
 */
export function installEndingShortcuts(flow: GameFlow): void {
  window.addEventListener('keydown', (e) => {
    if (!e.ctrlKey || !e.shiftKey || !e.altKey || e.repeat) return;
    const digit = /^Digit([0-4])$/.exec(e.code)?.[1];
    if (digit === undefined) return;
    e.preventDefault();
    if (digit === '0') flow.toggleShortIdle();
    else flow.jumpToEnding(BY_DIGIT[Number(digit) - 1]);
  });
}
