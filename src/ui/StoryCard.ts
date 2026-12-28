import { MotionScope } from '../motion';
import { motion } from '../motion';

/**
 * Words the story puts on the screen by itself, on the page over the 3D view: a line typed on black
 * ("02:31."), one cut to, a caption at the foot of a shot, and the card between two acts. Each resolves when it is
 * gone. They run on the page's clock, so one goes on while a scene changes behind it.
 */
const ui = new MotionScope('ui');

function layer(cls: string): HTMLElement {
  const el = document.createElement('div');
  el.className = `story-card ${cls}`;
  el.setAttribute('role', 'status');
  document.body.appendChild(el);
  return el;
}

async function fade(el: HTMLElement, from: number, to: number, seconds: number): Promise<void> {
  const a = ui.animate(el, [{ opacity: from }, { opacity: to }], { dur: seconds, fill: 'forwards', reduced: 'keep' });
  await a.finished.catch(() => {});
}

/** Types a line letter by letter; under reduced motion it is simply there. */
async function type(el: HTMLElement, text: string, perLetter: number): Promise<void> {
  if (motion.reduced) {
    el.textContent = text;
    return;
  }
  for (let i = 1; i <= text.length; i++) {
    el.textContent = text.slice(0, i);
    await ui.wait(perLetter);
  }
}

export const StoryCard = {
  /** A line typed on black, held, and gone. The black is the card's own: it is up from the first frame, over anything, and stays until `until` is settled. */
  async black(text: string, hold = 1.7, until?: Promise<void>): Promise<void> {
    const el = layer('on-black');
    const line = document.createElement('span');
    el.appendChild(line);
    await ui.wait(0.7);
    await type(line, text, 0.16);
    await ui.wait(hold);
    await fade(line, 1, 0, 0.5);
    await until;
    if (until) await fade(el, 1, 0, 0.7);
    el.remove();
  },

  /**
   * A line on black, cut to and not faded in, over whatever is being made ready behind it. `shown` settles once it
   * has been up `seconds`; `go` takes it away, and then the black, and settles when they have gone; `drop` takes both
   * at once.
   */
  cut(text: string): { shown(seconds: number): Promise<void>; go(): Promise<void>; drop(): void } {
    const el = layer('on-black cut-to');
    const line = document.createElement('span');
    line.textContent = text;
    el.appendChild(line);
    return {
      shown: (seconds) => ui.wait(seconds),
      async go() {
        await fade(line, 1, 0, 0.45);
        await fade(el, 1, 0, 1.3);
        el.remove();
      },
      drop: () => el.remove(),
    };
  },

  /** A caption typed at the foot of a shot. */
  async foot(text: string, hold: number): Promise<void> {
    const el = layer('at-foot');
    await type(el, text, 0.028);
    await ui.wait(hold);
    await fade(el, 1, 0, 0.6);
    el.remove();
  },

  /** The card between two acts: "ACT II · WAKE THE CREW". */
  async act(text: string, hold = 2.8): Promise<void> {
    const [number, name] = text.split(' · ');
    const el = layer('act-card');
    const eyebrow = document.createElement('div');
    eyebrow.className = 'act-number';
    eyebrow.textContent = number;
    const title = document.createElement('div');
    title.className = 'act-name';
    title.textContent = name;
    el.append(eyebrow, title);
    await fade(el, 0, 1, 0.8);
    await ui.wait(hold);
    await fade(el, 1, 0, 0.8);
    el.remove();
  },
};
