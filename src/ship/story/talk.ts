import { TalkCard } from '../../ui/TalkCard';
import { speak } from '../../ui/say';
import type { Speaker } from '../../ui/say';
import { t } from '../../content/strings';
import type { StringKey } from '../../content/strings';
import { gameState } from '../../core/GameState';

/** One thing the player can say, and what is said back. */
export interface Ask {
  say: StringKey;
  reply: StringKey[];
  /** A stat it takes to say it. */
  need?: { stat: 'insight' | 'persuasion'; n: number };
  /** What comes of it, once the reply has been heard. */
  then?: () => void;
  /** It ends the exchange. */
  ends?: boolean;
}

/**
 * A short exchange: somebody says something, the player chooses what to say back, and is answered, until
 * there is nothing left to say, or they walk off, or an answer ends it. `near` is asked while it goes on.
 * Resolves with the places of what was said, in order.
 */
export async function converse(who: Speaker, hello: StringKey | null, asks: readonly Ask[], near: () => boolean): Promise<number[]> {
  const said: number[] = [];
  let left = asks.map((ask, i) => ({ ask, i }));
  const watch = setInterval(() => {
    if (!near()) TalkCard.dismiss();
  }, 120);
  try {
    if (hello) {
      // The answers are up while the first line still is: nobody waits to be allowed to read.
      void speak(who, hello);
    }
    while (left.length && near()) {
      const choice = await TalkCard.ask(left.map(({ ask }) => ({ key: ask.say, need: ask.need ? { ...ask.need, met: gameState.data.attributes[ask.need.stat] >= ask.need.n } : undefined })));
      if (choice < 0) break;
      const { ask, i } = left[choice];
      said.push(i);
      left = left.filter((other) => other.i !== i);
      for (const line of ask.reply) await speak(who, line);
      ask.then?.();
      if (ask.ends) break;
    }
  } finally {
    clearInterval(watch);
    TalkCard.dismiss();
  }
  return said;
}

/** A label for E: "Talk to MEND". */
export const talkTo = (who: Speaker): string => {
  const name = t(`name.${who}`);
  // People are not shouted; machines keep the capitals they are stencilled with.
  const person = who === 'mbeki' || who === 'quill' || who === 'carrow' || who === 'teo' || who === 'brask';
  return t('prompt.talk', { name: person ? name[0] + name.slice(1).toLowerCase() : name });
};
