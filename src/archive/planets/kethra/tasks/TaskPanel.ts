import { MotionScope } from '../../../motion';
import { PanelManager } from '../../../ui/PanelManager';
import { AudioSystem } from '../../../audio/AudioSystem';
import { GLYPH_COLOUR, GLYPH_PATH } from '../glyphs';
import type { Glyph } from '../glyphs';
import { stream } from './model';

/**
 * The panel a Kindling machine opens when the player sets a hand to it: one small, quick piece of
 * work, done with the pointer (or the keyboard), then the panel closes on a clear "done" and the
 * grove changes behind it. The three tasks share this frame; each one draws its own working face
 * into the stage (roots.ts, sluice.ts, rite.ts).
 *
 * The frame is drawn the way the Kindling drew things, not the way the Wren's panels are: stone and
 * green bronze, rings and arcs, each task under its own sign and colour.
 */
export type TaskId = 'roots' | 'sluice' | 'rite';

/** The stage every task draws into: an SVG this many units across. */
export const STAGE = { w: 640, h: 380 };

export interface TaskContext {
  stage: SVGSVGElement;
  /** A repeatable random stream for this opening of the task. */
  rand: () => number;
  /** Whether the player's skill earns this task its help. */
  assist: boolean;
  /** Timers and animations that end with the panel. */
  fx: MotionScope;
  /** Says a short line under the stage: what just happened, what to do. */
  note(text: string): void;
  /** The work is finished: plays the "done" moment, then closes the panel. */
  finish(): void;
  /** A point on the screen as a point on the stage. */
  toStage(clientX: number, clientY: number): { x: number; y: number };
  /** Runs for a key pressed while the panel is open. */
  onKey(handler: (e: KeyboardEvent) => void): void;
}

export interface TaskDef {
  id: TaskId;
  glyph: Glyph;
  /** The machine's name. */
  title: string;
  /** One line: what to do. */
  how: string;
  /** What is said when it is done. */
  doneLine: string;
  /** The skill that helps, shown as a note when it does. */
  assistNote: string;
  play(ctx: TaskContext): void;
}

export interface OpenTask {
  /** Finishes the task as if the player had: for the test harness. */
  finish(): void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Makes an SVG element with its attributes set, inside `parent` if given. */
export function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, parent?: Element): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, String(value));
  parent?.appendChild(el);
  return el;
}

/** A sign, centred on (x, y) and `size` across, as a stroked path. */
export function sign(glyph: Glyph, x: number, y: number, size: number, parent: Element, colour = GLYPH_COLOUR[glyph].css): SVGPathElement {
  return svg(
    'path',
    { d: GLYPH_PATH[glyph], class: 'task-sign', stroke: colour, transform: `translate(${x - size / 2} ${y - size / 2}) scale(${size / 100})` },
    parent,
  );
}

/**
 * A focusable SVG group that acts as a button: click, Enter or Space. With `keysOnly` it leaves the
 * pointer to its caller, for a control that is dragged from.
 */
export function control(parent: Element, label: string, press: () => void, keysOnly = false): SVGGElement {
  const g = svg('g', { class: 'task-control', tabindex: 0, role: 'button', 'aria-label': label }, parent);
  if (!keysOnly) g.addEventListener('click', press);
  g.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    e.stopPropagation();
    press();
  });
  return g;
}

export function openTask(def: TaskDef, opts: { assist: boolean; seed: number; onClose: (finished: boolean) => void }): OpenTask {
  const fx = new MotionScope('ui');
  const colour = GLYPH_COLOUR[def.glyph].css;
  const panel = document.createElement('div');
  panel.className = `task-panel task-${def.id}`;
  panel.style.setProperty('--sign', colour);
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', def.title);

  const head = document.createElement('div');
  head.className = 'task-head';
  const medal = svg('svg', { viewBox: '0 0 100 100', class: 'task-medal', 'aria-hidden': 'true' });
  svg('circle', { cx: 50, cy: 50, r: 46, class: 'task-medal-ring' }, medal);
  sign(def.glyph, 50, 50, 60, medal);
  const titles = document.createElement('div');
  const title = document.createElement('h2');
  title.textContent = def.title;
  const how = document.createElement('p');
  how.className = 'task-how';
  how.textContent = def.how;
  titles.append(title, how);
  head.append(medal, titles);

  const stage = svg('svg', { viewBox: `0 0 ${STAGE.w} ${STAGE.h}`, class: 'task-stage' });
  const defs = svg('defs', {}, stage);
  const glowFilter = svg('filter', { id: 'task-glow', x: '-40%', y: '-40%', width: '180%', height: '180%' }, defs);
  svg('feGaussianBlur', { stdDeviation: 5, result: 'blur' }, glowFilter);
  const merge = svg('feMerge', {}, glowFilter);
  svg('feMergeNode', { in: 'blur' }, merge);
  svg('feMergeNode', { in: 'SourceGraphic' }, merge);
  // The stage's own ground: a worn stone face with the rings the Kindling cut into everything.
  for (const r of [300, 236, 172]) svg('circle', { cx: STAGE.w / 2, cy: STAGE.h / 2, r, class: 'task-groove' }, stage);

  const foot = document.createElement('div');
  foot.className = 'task-foot';
  const note = document.createElement('span');
  note.className = 'task-note';
  note.setAttribute('role', 'status');
  const baseNote = opts.assist ? def.assistNote : '';
  note.textContent = baseNote;
  const close = document.createElement('span');
  close.className = 'task-close';
  close.innerHTML = '<span class="keycap">Esc</span> step back';
  foot.append(note, close);

  panel.append(head, stage, foot);

  let finished = false;
  const keyHandlers: ((e: KeyboardEvent) => void)[] = [];
  const onKeyDown = (e: KeyboardEvent) => {
    if (finished || e.repeat) return;
    for (const handler of keyHandlers) handler(e);
  };
  window.addEventListener('keydown', onKeyDown);

  const finish = () => {
    if (finished) return;
    finished = true;
    AudioSystem.playSuccess();
    panel.classList.add('done');
    const done = document.createElement('div');
    done.className = 'task-done';
    const seal = svg('svg', { viewBox: '0 0 100 100', class: 'task-seal', 'aria-hidden': 'true' }, done);
    svg('circle', { cx: 50, cy: 50, r: 44, class: 'task-seal-ring', pathLength: 100 }, seal);
    sign(def.glyph, 50, 50, 56, seal);
    const word = document.createElement('div');
    word.className = 'task-done-word';
    word.textContent = 'Task complete';
    const line = document.createElement('div');
    line.className = 'task-done-line';
    line.textContent = def.doneLine;
    done.append(word, line);
    panel.appendChild(done);
    fx.animate(done, [{ opacity: 0 }, { opacity: 1 }], { dur: 'small', fill: 'forwards' });
    fx.animate(seal, [{ transform: 'scale(0.7)' }, { transform: 'scale(1)' }], { dur: 'medium' });
    // Long enough to read; then the panel goes and the grove answers.
    fx.after(1.5, () => PanelManager.close('task'));
  };

  const ctx: TaskContext = {
    stage,
    rand: stream(opts.seed),
    assist: opts.assist,
    fx,
    note(text) {
      note.textContent = text || baseNote;
    },
    finish,
    toStage(clientX, clientY) {
      const m = stage.getScreenCTM();
      if (!m) return { x: 0, y: 0 };
      const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
      return { x: p.x, y: p.y };
    },
    onKey(handler) {
      keyHandlers.push(handler);
    },
  };
  def.play(ctx);

  PanelManager.open(
    panel,
    () => {
      window.removeEventListener('keydown', onKeyDown);
      fx.dispose();
      opts.onClose(finished);
    },
    undefined,
    'task',
  );
  (panel.querySelector('.task-control') as SVGGElement | null)?.focus({ preventScroll: true });
  return { finish };
}
