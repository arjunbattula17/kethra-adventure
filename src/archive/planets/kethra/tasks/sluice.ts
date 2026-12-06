import { AudioSystem } from '../../../audio/AudioSystem';
import { GATES, SluiceGame } from './model';
import { control, sign, svg } from './TaskPanel';
import type { TaskDef } from './TaskPanel';

const KEY_R = 41;
/** Two rows of five keys, each row bowed like the board they stand on. */
const keyAt = (i: number) => {
  const col = i % 5;
  const row = Math.floor(i / 5);
  return { x: 96 + col * 112, y: 172 + row * 118 - Math.sin((col / 4) * Math.PI) * 16 };
};

/** How long the player may hesitate before the next key shows itself, for those whose perception earns it. */
const HINT_AFTER = 1.6;

/**
 * Sluice gates: ten bronze keys, numbered one to ten and scattered. Press them in order. Each one
 * lifts a gate and the channel across the top fills by a tenth. A key out of turn drops every gate
 * shut and the count starts again.
 */
export const SLUICE_TASK: TaskDef = {
  id: 'sluice',
  glyph: 'wave',
  title: 'Sluice gates',
  how: 'Open the gates in order, 1 to 10.',
  doneLine: 'The water is running.',
  assistNote: 'Perception 2: the next gate shows itself if you hesitate.',
  play(ctx) {
    const game = new SluiceGame(ctx.rand);
    const { stage } = ctx;

    // The channel: ten cells that fill as the gates open.
    const channel = svg('g', {}, stage);
    sign('wave', 62, 52, 34, channel);
    const cells: SVGRectElement[] = [];
    for (let i = 0; i < GATES; i++) cells.push(svg('rect', { x: 100 + i * 47, y: 42, width: 41, height: 20, rx: 10, class: 'task-cell' }, channel));

    const keys: SVGGElement[] = [];
    let hint: { cancel(): void } | null = null;
    const armHint = () => {
      hint?.cancel();
      for (const k of keys) k.classList.remove('hint');
      if (!ctx.assist || game.done) return;
      hint = ctx.fx.after(HINT_AFTER, () => keys[game.keys.indexOf(game.next)]?.classList.add('hint'));
    };

    const press = (number: number) => {
      const result = game.press(number);
      if (result === 'ignored') return;
      if (result === 'reset') {
        AudioSystem.playError();
        for (const k of keys) k.classList.remove('open');
        for (const c of cells) c.classList.remove('full');
        ctx.note('Out of turn: the gates drop shut. Start again from 1.');
        ctx.fx.animate(stage, [{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { dur: 'small' });
        armHint();
        return;
      }
      keys[game.keys.indexOf(number)].classList.add('open');
      cells[number - 1].classList.add('full');
      AudioSystem.playTone(262 * 2 ** ((number - 1) / 12 * 1.6), 0.22, 'sine', 0.1);
      ctx.note('');
      if (result === 'done') ctx.finish();
      else armHint();
    };

    game.keys.forEach((number, i) => {
      const { x, y } = keyAt(i);
      const g = control(stage, `Gate ${number}`, () => press(number));
      g.classList.add('task-gate');
      svg('circle', { cx: x, cy: y, r: KEY_R, class: 'task-gate-ring' }, g);
      svg('circle', { cx: x, cy: y, r: KEY_R - 9, class: 'task-gate-face' }, g);
      // The number as the Kindling counted it: that many beads round the rim.
      for (let b = 0; b < number; b++) {
        const a = -Math.PI / 2 + (b / GATES) * Math.PI * 2;
        svg('circle', { cx: x + Math.cos(a) * (KEY_R - 4.5), cy: y + Math.sin(a) * (KEY_R - 4.5), r: 2.3, class: 'task-gate-bead' }, g);
      }
      const label = svg('text', { x, y: y + 11, class: 'task-gate-number', 'text-anchor': 'middle' }, g);
      label.textContent = String(number);
      keys.push(g);
    });

    // The number keys press the gates too: 1 to 9, and 0 for the tenth.
    ctx.onKey((e) => {
      if (!/^[0-9]$/.test(e.key)) return;
      e.preventDefault();
      press(e.key === '0' ? 10 : Number(e.key));
    });
    armHint();
  },
};
