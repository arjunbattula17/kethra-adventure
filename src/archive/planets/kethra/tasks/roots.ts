import { AudioSystem } from '../../../audio/AudioSystem';
import { GLYPH_COLOUR } from '../glyphs';
import { RootsGame } from './model';
import { control, sign, svg, STAGE } from './TaskPanel';
import type { TaskDef } from './TaskPanel';

/** Where the two columns of sockets stand on the stage. */
const LEFT_X = 104;
const RIGHT_X = STAGE.w - 104;
const rowY = (i: number) => 62 + i * 85;
const SOCKET_R = 30;

/** The curve a root takes from (x0, y0) to (x1, y1): out level from each end, like something grown. */
const rootPath = (x0: number, y0: number, x1: number, y1: number) => {
  const reach = Math.max(60, Math.abs(x1 - x0) * 0.45);
  return `M ${x0} ${y0} C ${x0 + reach} ${y0}, ${x1 - reach} ${y1}, ${x1} ${y1}`;
};

/**
 * Light roots: four roots come in from the lantern tree on the left, four sockets lead out to the
 * lamps on the right, in a different order. Drag each root to the socket with its sign (or pick a
 * root, then a socket). A root let go on the wrong socket springs back.
 */
export const ROOTS_TASK: TaskDef = {
  id: 'roots',
  glyph: 'leaf',
  title: 'Light roots',
  how: 'Join each root to the socket with the same sign.',
  doneLine: 'The roots carry light again.',
  assistNote: 'Engineering 3: the right socket answers when you lift a root.',
  play(ctx) {
    const game = new RootsGame(ctx.rand);
    const { stage } = ctx;
    const wires = svg('g', {}, stage);
    const sockets = svg('g', {}, stage);
    const rights: SVGGElement[] = [];
    const lefts: SVGGElement[] = [];
    /** The root in hand: being dragged, or picked and waiting for a socket. */
    let held = -1;
    let dragging = false;
    let moved = false;

    const wire = game.from.map((glyph) =>
      svg('path', { class: 'task-root', stroke: GLYPH_COLOUR[glyph].css, filter: 'url(#task-glow)', visibility: 'hidden' }, wires),
    );

    const drop = () => {
      if (held === -1) return;
      if (game.joined[held] === -1) wire[held].setAttribute('visibility', 'hidden');
      lefts[held].classList.remove('held');
      for (const r of rights) r.classList.remove('hint');
      held = -1;
      dragging = false;
    };

    const lift = (root: number) => {
      drop();
      if (game.joined[root] !== -1) return;
      held = root;
      lefts[root].classList.add('held');
      wire[root].setAttribute('visibility', 'visible');
      wire[root].setAttribute('d', rootPath(LEFT_X, rowY(root), LEFT_X + 46, rowY(root)));
      if (ctx.assist) rights[game.matchFor(root)].classList.add('hint');
      AudioSystem.playUiClick();
    };

    const tryJoin = (socket: number) => {
      if (held === -1) return;
      const root = held;
      const result = game.join(root, socket);
      if (result === 'joined') {
        wire[root].setAttribute('d', rootPath(LEFT_X, rowY(root), RIGHT_X, rowY(socket)));
        wire[root].classList.add('joined');
        lefts[root].classList.add('joined');
        rights[socket].classList.add('joined');
        AudioSystem.playTone(392 + game.joined.filter((j) => j !== -1).length * 98, 0.35, 'sine', 0.1);
        held = -1;
        dragging = false;
        lefts[root].classList.remove('held');
        for (const r of rights) r.classList.remove('hint');
        ctx.note('');
        if (game.done) ctx.finish();
        return;
      }
      if (result === 'wrong') {
        AudioSystem.playError();
        ctx.note('That socket carries a different sign.');
        ctx.fx.animate(rights[socket], [{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }], { dur: 'small' });
      }
      drop();
    };

    game.from.forEach((glyph, i) => {
      // The stub of root that comes in from the tree.
      svg('path', { class: 'task-stub', d: `M 0 ${rowY(i) - 6} C 30 ${rowY(i) - 6}, 44 ${rowY(i)}, ${LEFT_X - SOCKET_R} ${rowY(i)}` }, sockets);
      const toggle = () => (held === i ? drop() : lift(i));
      const g = control(sockets, `Root ${i + 1}: ${GLYPH_COLOUR[glyph].name}`, toggle, true);
      g.classList.add('task-socket');
      svg('circle', { cx: LEFT_X, cy: rowY(i), r: SOCKET_R, class: 'task-socket-ring' }, g);
      sign(glyph, LEFT_X, rowY(i), 36, g);
      g.addEventListener('pointerdown', (e) => {
        if (game.joined[i] !== -1) return;
        // Pressing the root already in hand puts it down.
        if (held === i) {
          drop();
          return;
        }
        lift(i);
        dragging = true;
        moved = false;
        stage.setPointerCapture(e.pointerId);
      });
      lefts.push(g);
    });

    game.to.forEach((glyph, i) => {
      svg('path', { class: 'task-stub', d: `M ${RIGHT_X + SOCKET_R} ${rowY(i)} C ${STAGE.w - 44} ${rowY(i)}, ${STAGE.w - 30} ${rowY(i) + 6}, ${STAGE.w} ${rowY(i) + 6}` }, sockets);
      const g = control(sockets, `Socket ${i + 1}: ${GLYPH_COLOUR[glyph].name}`, () => tryJoin(i));
      g.classList.add('task-socket');
      svg('circle', { cx: RIGHT_X, cy: rowY(i), r: SOCKET_R, class: 'task-socket-ring' }, g);
      sign(glyph, RIGHT_X, rowY(i), 36, g);
      rights.push(g);
    });

    stage.addEventListener('pointermove', (e) => {
      if (held === -1) return;
      const p = ctx.toStage(e.clientX, e.clientY);
      if (dragging && Math.hypot(p.x - LEFT_X, p.y - rowY(held)) > 12) moved = true;
      wire[held].setAttribute('d', rootPath(LEFT_X, rowY(held), Math.max(LEFT_X + 20, p.x), p.y));
    });
    stage.addEventListener('pointerup', (e) => {
      if (!dragging) return;
      dragging = false;
      if (stage.hasPointerCapture(e.pointerId)) stage.releasePointerCapture(e.pointerId);
      // Let go without dragging: the root stays picked, and the next socket pressed takes it.
      if (!moved) return;
      const p = ctx.toStage(e.clientX, e.clientY);
      const socket = rights.findIndex((_, i) => Math.hypot(p.x - RIGHT_X, p.y - rowY(i)) < SOCKET_R + 14);
      if (socket === -1) drop();
      else tryJoin(socket);
    });
  },
};
