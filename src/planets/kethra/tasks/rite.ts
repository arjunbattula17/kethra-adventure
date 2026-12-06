import { AudioSystem } from '../../../audio/AudioSystem';
import { GLYPH_COLOUR } from '../glyphs';
import type { Glyph } from '../glyphs';
import { PETALS, RiteGame } from './model';
import { control, sign, svg, STAGE } from './TaskPanel';
import type { TaskDef } from './TaskPanel';

const CX = STAGE.w / 2;
const CY = STAGE.h / 2 + 8;
/** The petals' signs round the dial, as on the call-stone itself. */
const PETAL_SIGN: Glyph[] = ['sun', 'wave', 'leaf', 'sun', 'wave', 'leaf'];
/** One note to a petal, a five-note scale and its octave, so any pattern is a tune. */
const NOTE = [392, 440, 523.25, 587.33, 659.25, 783.99];

/** Rounds of the Rite, and how long each shown note is held and the gap after it (seconds). */
const FULL = { rounds: 5, hold: 0.42, gap: 0.18 };
/** For those whose insight earns it: a round fewer, and the Heart sings slower. */
const EASED = { rounds: 4, hold: 0.58, gap: 0.24 };

/** A petal: a leaf shape pointing out from the dial's middle, drawn pointing up and then turned. */
const PETAL_PATH = 'M 0 -52 C 34 -74, 40 -128, 0 -152 C -40 -128, -34 -74, 0 -52 Z';

/**
 * The Rite: the Heart shows a pattern on the dial's six petals, one note longer each round, and the
 * player gives it back. A wrong note is not a failure: the Heart shows that round again.
 */
export const RITE_TASK: TaskDef = {
  id: 'rite',
  glyph: 'sun',
  title: 'The Rite',
  how: 'Watch the Heart’s pattern, then give it back.',
  doneLine: 'The Heart has heard you.',
  assistNote: 'Insight 3: the Heart sings slower, and asks one round fewer.',
  play(ctx) {
    const pace = ctx.assist ? EASED : FULL;
    const game = new RiteGame(ctx.rand, pace.rounds);
    const { stage } = ctx;

    const pips: SVGCircleElement[] = [];
    for (let i = 0; i < game.rounds; i++) pips.push(svg('circle', { cx: CX - (game.rounds - 1) * 13 + i * 26, cy: 22, r: 6, class: 'task-pip' }, stage));

    const dial = svg('g', { class: 'task-dial' }, stage);
    svg('circle', { cx: CX, cy: CY, r: 162, class: 'task-dial-ring' }, dial);
    const petals: SVGGElement[] = [];
    let listening = true;

    const light = (petal: number, seconds: number) => {
      petals[petal].classList.add('lit');
      AudioSystem.playBreath(NOTE[petal]);
      ctx.fx.after(seconds, () => petals[petal].classList.remove('lit'));
    };

    const status = svg('text', { x: CX, y: CY + 7, class: 'task-dial-word', 'text-anchor': 'middle' }, stage);
    const say = (word: string) => (status.textContent = word);

    /** The Heart sings this round; then it is the player's turn. */
    const show = () => {
      listening = true;
      dial.classList.add('listening');
      say('Listen');
      const notes = game.shown;
      notes.forEach((petal, i) => ctx.fx.after(0.5 + i * (pace.hold + pace.gap), () => light(petal, pace.hold)));
      ctx.fx.after(0.5 + notes.length * (pace.hold + pace.gap), () => {
        listening = false;
        dial.classList.remove('listening');
        say('Answer');
      });
    };

    const press = (petal: number) => {
      if (listening || game.done) return;
      light(petal, 0.22);
      const result = game.press(petal);
      if (result === 'good') return;
      if (result === 'wrong') {
        listening = true;
        AudioSystem.playError();
        ctx.note('Not that one. The Heart sings the round again.');
        ctx.fx.animate(dial, [{ transform: 'rotate(0deg)' }, { transform: 'rotate(-3deg)' }, { transform: 'rotate(3deg)' }, { transform: 'rotate(0deg)' }], { dur: 'small' });
        ctx.fx.after(0.9, show);
        return;
      }
      pips[game.round - 2]?.classList.add('full');
      ctx.note('');
      if (result === 'done') {
        ctx.finish();
        return;
      }
      listening = true;
      say('');
      ctx.fx.after(0.7, show);
    };

    for (let i = 0; i < PETALS; i++) {
      const glyph = PETAL_SIGN[i];
      const turn = i * (360 / PETALS);
      const g = control(dial, `Petal ${i + 1}: ${GLYPH_COLOUR[glyph].name}`, () => press(i));
      g.classList.add('task-petal');
      g.style.setProperty('--petal', GLYPH_COLOUR[glyph].css);
      svg('path', { d: PETAL_PATH, class: 'task-petal-leaf', transform: `translate(${CX} ${CY}) rotate(${turn})` }, g);
      const a = ((turn - 90) * Math.PI) / 180;
      sign(glyph, CX + Math.cos(a) * 104, CY + Math.sin(a) * 104, 30, g);
      const key = svg('text', { x: CX + Math.cos(a) * 142, y: CY + Math.sin(a) * 142 + 5, class: 'task-petal-key', 'text-anchor': 'middle' }, g);
      key.textContent = String(i + 1);
      petals.push(g);
    }
    svg('circle', { cx: CX, cy: CY, r: 44, class: 'task-dial-boss' }, dial);
    stage.appendChild(status);

    const again = control(stage, 'Hear the round again', () => {
      if (!listening && !game.done) {
        game.given = 0;
        show();
      }
    });
    again.classList.add('task-again');
    svg('rect', { x: STAGE.w - 158, y: STAGE.h - 44, width: 146, height: 32, rx: 16, class: 'task-again-plate' }, again);
    const againWord = svg('text', { x: STAGE.w - 85, y: STAGE.h - 23, class: 'task-again-word', 'text-anchor': 'middle' }, again);
    againWord.textContent = 'Hear it again';

    ctx.onKey((e) => {
      const n = Number(e.key);
      if (!Number.isInteger(n) || n < 1 || n > PETALS) return;
      e.preventDefault();
      press(n - 1);
    });
    show();
  },
};
