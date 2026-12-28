import { Conversation, MOST_CHOICES } from '../../ui/Conversation';
import { lineSeconds, says } from '../../ui/say';
import type { Speaker } from '../../ui/say';
import { t, wordCount } from '../../content/strings';
import type { StringKey } from '../../content/strings';
import { SPEECH } from '../../content/tuning';
import { gameState } from '../../core/GameState';

/** One thing the player can say, and what is said back. */
export interface Ask {
  say: StringKey;
  reply: readonly StringKey[];
  /** A stat it takes to say it. */
  need?: { stat: 'insight' | 'persuasion'; n: number };
  /** What comes of it, once the reply has been heard. */
  after?: () => void;
  /** It ends the exchange. */
  ends?: boolean;
}

/** The eye, while somebody is spoken to: there, and back (framing.ts). */
export interface Framed {
  begin(): Promise<void>;
  end(): Promise<void>;
}

interface Exchange {
  who: Speaker;
  /** What they say as the player comes up: a line, or a few. */
  hello?: StringKey | readonly StringKey[] | null;
  asks: readonly Ask[];
  /** The way out that is offered once something has been said, if there is room for it; Esc is there all along. None: it has to be gone through with. */
  leave?: Ask | null;
  framed?: Framed | null;
  /** Asked while it goes on: whether there is still somebody to talk to. */
  here?: () => boolean;
}

/** How long a line needs to be read before the answers to it are put up under it. */
const reading = (key: StringKey): number => SPEECH.READ + SPEECH.READ_WORD * wordCount(t(key));

/** Somebody says a line, in a conversation: until it has been heard, or read, if `answered` follows it. */
export async function line(who: Speaker, key: StringKey, answered = false): Promise<void> {
  says(who, key);
  await Conversation.listen(answered ? reading(key) : lineSeconds(key) + SPEECH.GAP);
}

/** Puts some lines to say on the screen, as many as there is room for; which one was said, or null for none. */
export async function choose(asks: readonly Ask[]): Promise<Ask | null> {
  const { attributes } = gameState.data;
  const up = asks.slice(0, MOST_CHOICES);
  const i = await Conversation.ask(up.map(({ say, need }) => ({ key: say, need: need && { ...need, met: attributes[need.stat] >= need.n } })));
  return up[i] ?? null;
}

/**
 * Talking to somebody: the eye goes to them, they say something, the player chooses what to say back and is answered,
 * until there is nothing left to say, or an answer ends it, or the player leaves; and the eye goes back. Resolves with
 * the places of what was said, in order.
 */
export async function converse({ who, hello, asks, leave = { say: 'you.leave', reply: [], ends: true }, framed = null, here = () => true }: Exchange): Promise<number[]> {
  const said: number[] = [];
  let left = [...asks];
  const going = () => here() && !Conversation.over;
  // First, or the control it takes would put the conversation away again.
  void framed?.begin();
  Conversation.open(leave !== null);
  try {
    const lines = typeof hello === 'string' ? [hello] : (hello ?? []);
    for (const [i, key] of lines.entries()) if (going()) await line(who, key, i === lines.length - 1 && left.length > 0);
    while (left.length && going()) {
      const ask = await choose(leave && said.length && left.length < MOST_CHOICES ? [...left, leave] : left);
      if (!ask) break;
      if (ask !== leave) said.push(asks.indexOf(ask));
      left = left.filter((other) => other !== ask);
      const more = !ask.ends && left.length > 0;
      for (const [i, key] of ask.reply.entries()) if (going()) await line(who, key, more && i === ask.reply.length - 1);
      if (here()) ask.after?.();
      if (ask.ends) break;
    }
  } finally {
    Conversation.close();
    await framed?.end();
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
