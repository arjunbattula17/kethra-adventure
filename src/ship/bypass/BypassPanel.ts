import './bypass.css';
import { PanelManager } from '../../ui/PanelManager';
import { ControlsPanel } from '../../ui/ControlsPanel';
import { orionSays } from '../../ui/orion';
import { t } from '../../content/strings';
import type { StringKey } from '../../content/strings';
import { BYPASS, THEME_STATS } from '../../content/tuning';
import { BINDINGS } from '../../content/controls';
import { ShipSounds } from '../../audio/shipSounds';
import { motion, MotionScope, SPRING } from '../../motion';
import type { SpringValue } from '../../motion';
import { registerMiniGame, registerSolver } from '../../debug/hooks';
import { BypassGame, bypassConfig, seededRandom } from './rules';
import type { SparkResult } from './rules';

/**
 * Bypass, the hotwire box beside a sealed door, seen from the front with its cover swung open
 * (DECISIONS D-44). Where Relink is drawing paths, this is reading a meter and then timing a
 * spark: touch the tester's probe to each cut wire until the voltmeter shows the lock's feed (the
 * sticker inside the cover says which), then spark that wire against the lock's studs while the
 * marker on the current meter is inside the green band. Three good sparks draw the bolt.
 *
 * The rules are rules.ts; this file draws them (one SVG, so it stays sharp at any window size) and
 * turns clicks and keys into its two verbs, probe and spark. It runs on the ui clock: an open panel
 * pauses the game clock, and the marker has to keep sweeping.
 *
 * One panel per door. Closing it (Esc) keeps everything: the wire under the probe, the bolt's
 * notches, where the hint clock has got to.
 */

/** A wire's colour and the symbol that says the same thing without colour. */
type Look = 'R' | 'G' | 'B' | 'Y' | 'V';
const LOOKS: Record<Look, { color: string; symbol: 'triangle' | 'circle' | 'square' | 'star' | 'diamond' }> = {
  R: { color: '#e5484d', symbol: 'triangle' },
  G: { color: '#46c27a', symbol: 'circle' },
  B: { color: '#3d8bfd', symbol: 'square' },
  Y: { color: '#f5c518', symbol: 'star' },
  V: { color: '#a78bfa', symbol: 'diamond' },
};
/**
 * Which look each wire has, top to bottom. The live wire is a different colour in each box, so the
 * first door teaches "read the meter", not "it's the red one".
 */
const WIRE_LOOKS: Record<'A' | 'B', Look[]> = { A: ['Y', 'B', 'R', 'G'], B: ['G', 'R', 'V', 'B', 'Y'] };

/** The drawing's own units: the SVG is this size and scales with the panel. */
const VIEW = { w: 800, h: 400 };
const WIRES = { top: 96, bottom: 330, from: 250, cut: 350, tip: 370 };
const DIAL = { cx: 480, cy: 180, bezel: 86, pivotY: 222, arc: 78, needle: 66, spread: 55 };
const BAR = { x: 600, y: 162, w: 160, h: 22 };
const BOLT = { home: 676, step: 24, y: 249, w: 70, h: 22 };
const STUDS = { y: 110, left: 640, right: 700 };

/** No more bright bursts than this in any second, however fast Space is pressed. */
const BURSTS_PER_SECOND = 3;

const SVG_NS = 'http://www.w3.org/2000/svg';
function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, parent?: Element): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  parent?.appendChild(el);
  return el;
}

/** One of the five wire symbols, centred on (cx, cy) and about `r` across. */
function symbol(kind: (typeof LOOKS)[Look]['symbol'], cx: number, cy: number, r: number, parent: Element): SVGElement {
  const ring = (points: number, inner: number, turn: number) =>
    Array.from({ length: points * (inner < 1 ? 2 : 1) }, (_, i) => {
      const a = turn + (i * Math.PI * 2) / (points * (inner < 1 ? 2 : 1));
      const d = inner < 1 && i % 2 ? r * inner : r;
      return `${(cx + Math.sin(a) * d).toFixed(1)},${(cy - Math.cos(a) * d).toFixed(1)}`;
    }).join(' ');
  switch (kind) {
    case 'circle':
      return svg('circle', { cx, cy, r: r * 0.82 }, parent);
    case 'square':
      return svg('rect', { x: cx - r * 0.74, y: cy - r * 0.74, width: r * 1.48, height: r * 1.48 }, parent);
    case 'triangle':
      return svg('polygon', { points: ring(3, 1, 0) }, parent);
    case 'diamond':
      return svg('polygon', { points: ring(4, 1, 0) }, parent);
    case 'star':
      return svg('polygon', { points: ring(5, 0.45, 0) }, parent);
  }
}

/**
 * What each wire turns out to feed, for the Engineering 2 tester: the lock's own, a dead one, and
 * the rest named by how their reading compares with the lock's.
 */
function labelKey(volts: readonly number[], i: number): StringKey {
  const v = volts[i];
  if (v === BYPASS.TARGET_VOLTS) return 'bypass.label.feed';
  if (v === 0) return 'bypass.label.dead';
  const below = volts.filter((x) => x > 0 && x < BYPASS.TARGET_VOLTS).sort((a, b) => a - b);
  const above = volts.filter((x) => x > BYPASS.TARGET_VOLTS).sort((a, b) => a - b);
  if (v < BYPASS.TARGET_VOLTS) return below.indexOf(v) === 0 ? 'bypass.label.lamp' : 'bypass.label.fan';
  return above.indexOf(v) === above.length - 1 ? 'bypass.label.heater' : 'bypass.label.spare';
}

interface Drawn {
  panel: HTMLDivElement;
  status: HTMLDivElement;
  wires: SVGGElement[];
  probe: SVGPathElement;
  needle: SVGLineElement;
  reading: SVGTextElement;
  readingLabel: SVGTextElement;
  band: SVGRectElement;
  marker: SVGGElement;
  meter: SVGGElement;
  bolt: SVGRectElement;
  pips: SVGCircleElement[];
  burst: SVGGElement;
  sticker: SVGGElement;
  lamp: SVGCircleElement;
}

export class BypassPanel {
  private readonly door: 'A' | 'B';
  private readonly engineering: () => number;
  private readonly onSolved: () => void;
  private game: BypassGame | null = null;
  private drawn: Drawn | null = null;
  private scope: MotionScope | null = null;
  private needleSpring: SpringValue | null = null;
  private boltSpring: SpringValue | null = null;
  private lastTick = 0;
  private burstTimes: number[] = [];
  private undo: (() => void)[] = [];
  private isOpen = false;
  private isSolved = false;
  private reported = false;
  private disposed = false;
  /** The Engineering level this visit to the box is played at (1 with the theme layer off). */
  private level = 1;

  constructor(opts: { door: 'A' | 'B'; engineering: () => number; onSolved: () => void }) {
    this.door = opts.door;
    this.engineering = opts.engineering;
    this.onSolved = opts.onSolved;
  }

  /** Whether the lock is open. `onSolved` follows once the panel has closed. */
  get solved(): boolean {
    return this.isSolved;
  }

  open(): void {
    if (this.isOpen || this.isSolved || this.disposed) return;
    this.level = THEME_STATS ? Math.max(1, this.engineering()) : 1;
    // Math.random is seeded by ?seed= (boot.ts), so a recorded run places door B's band the same way.
    this.game ??= new BypassGame(bypassConfig(BYPASS, this.door, this.level, seededRandom(Math.floor(Math.random() * 0xffffffff))));
    this.game.setEngineering(this.level);
    const game = this.game;

    this.isOpen = true;
    this.scope = new MotionScope('ui');
    this.drawn = this.build(game);
    PanelManager.open(this.drawn.panel, () => this.closed(), undefined, 'bypass');
    this.drawn.panel.focus({ preventScroll: true });

    this.needleSpring = this.scope.spring(this.needleAngle(game.reading), SPRING.settle, (a) => this.drawn?.needle.setAttribute('transform', `rotate(${a.toFixed(2)} ${DIAL.cx} ${DIAL.pivotY})`));
    this.needleSpring.snap(this.needleAngle(game.reading));
    this.boltSpring = this.scope.spring(this.boltX(game.notches), SPRING.press, (x) => this.drawn?.bolt.setAttribute('x', x.toFixed(1)));
    this.boltSpring.snap(this.boltX(game.notches));
    this.refresh();

    // Every frame on the ui clock: the marker's sweep and the hint clock. A tween that never ends is
    // the scope's per-frame hook.
    this.lastTick = motion.clocks.ui.time;
    this.scope.tween({ duration: Number.POSITIVE_INFINITY, update: () => this.frame() });

    window.addEventListener('keydown', this.keydown);
    window.addEventListener('keyup', this.keyup);
    this.undo.push(
      () => window.removeEventListener('keydown', this.keydown),
      () => window.removeEventListener('keyup', this.keyup),
      ControlsPanel.show('bypass'),
      registerSolver('bypass', () => this.solveNow()),
      registerMiniGame({ name: 'bypass', win: () => this.solveNow(), fail: () => this.apply(game.forceMiss()) }),
    );
  }

  /** The tests' way through (debug/hooks.ts): opens the lock and plays its success, as a third good spark would. */
  solveNow(): void {
    if (this.isSolved || this.disposed) return;
    if (!this.isOpen) this.open();
    if (!this.game) return;
    this.game.forceOpen();
    this.apply('open');
  }

  dispose(): void {
    this.disposed = true;
    if (this.isOpen) PanelManager.close('bypass');
  }

  // ------------------------------------------------------------------ the two verbs

  private probe(i: number): void {
    const game = this.game;
    if (!game || this.isSolved || i < 0 || i >= game.wireCount) return;
    game.probe(i);
    ShipSounds.needle();
    const target = this.needleAngle(game.reading);
    if (motion.reduced) this.needleSpring?.snap(target);
    else this.needleSpring?.set(target);
    this.say('');
    this.refresh();
  }

  private spark(): void {
    if (!this.game || this.isSolved) return;
    this.apply(this.game.spark());
  }

  /** Shows and sounds what a spark did. Sound and picture change in the same frame as the press. */
  private apply(result: SparkResult): void {
    const game = this.game;
    const d = this.drawn;
    if (!game || !d) return;
    switch (result) {
      case 'no-wire':
        this.say(t('bypass.pick'), true);
        break;
      case 'wrong-feed':
        ShipSounds.wrongFeed();
        this.burst('dull');
        this.say(t('bypass.wrong'), true);
        break;
      case 'hit':
        ShipSounds.spark();
        ShipSounds.bolt(true);
        this.burst('hit');
        this.say('');
        break;
      case 'miss': {
        ShipSounds.fizzle();
        // The bolt only sounds when it moves: with it home there is nothing to slip.
        if (this.boltSpring && this.boltSpring.target !== this.boltX(game.notches)) ShipSounds.bolt(false);
        this.burst('miss');
        this.say('');
        break;
      }
      case 'open':
        if (this.isSolved) return;
        this.isSolved = true;
        ShipSounds.spark();
        ShipSounds.bolt(true);
        ShipSounds.relay();
        this.burst('hit');
        d.panel.classList.add('solved');
        this.say(t('bypass.solved'));
        orionSays('orion.bypass.solved');
        this.scope?.after(BYPASS.SOLVED_CLOSE, () => PanelManager.close('bypass'));
        break;
    }
    const x = this.boltX(game.notches);
    if (motion.reduced) this.boltSpring?.snap(x);
    else this.boltSpring?.set(x);
    this.refresh();
  }

  // ------------------------------------------------------------------ input

  private keydown = (e: KeyboardEvent): void => {
    if (!this.isOpen || PanelManager.activeId !== 'bypass') return;
    const wire = BINDINGS.bypassProbe.codes.indexOf(e.code);
    if (wire >= 0) {
      e.preventDefault();
      if (!e.repeat) this.probe(wire);
      return;
    }
    if (BINDINGS.bypassSpark.codes.includes(e.code)) {
      // Space on a focused button would otherwise click it as well.
      e.preventDefault();
      if (!e.repeat) this.spark();
    }
  };

  /** Some browsers click a focused button on Space's release: one press must be one spark. */
  private keyup = (e: KeyboardEvent): void => {
    if (this.isOpen && e.code === 'Space') e.preventDefault();
  };

  // ------------------------------------------------------------------ each frame

  private frame(): void {
    const game = this.game;
    const d = this.drawn;
    if (!game || !d) return;
    const now = motion.clocks.ui.time;
    // A tab left and come back to is one long frame: the marker must not jump the bar.
    const dt = Math.min(0.1, now - this.lastTick);
    this.lastTick = now;
    const hintsBefore = (game.stickerPulse ? 1 : 0) + (game.glint === null ? 0 : 2);
    game.tick(dt);
    const x = BAR.x + game.marker * BAR.w;
    d.marker.setAttribute('transform', `translate(${x.toFixed(1)} 0)`);
    if ((game.stickerPulse ? 1 : 0) + (game.glint === null ? 0 : 2) !== hintsBefore) this.refresh();
  }

  /** Everything that changes on an event rather than every frame. */
  private refresh(): void {
    const game = this.game;
    const d = this.drawn;
    if (!game || !d) return;
    const selected = game.selected;
    d.wires.forEach((w, i) => {
      w.classList.toggle('selected', i === selected);
      w.classList.toggle('glint', i === game.glint);
      w.setAttribute('aria-pressed', String(i === selected));
    });
    d.sticker.classList.toggle('pulse', game.stickerPulse);

    if (selected === null) {
      d.probe.setAttribute('d', `M ${DIAL.cx - 60} 262 q -22 40 -52 46`);
      d.probe.classList.remove('on');
    } else {
      const y = this.wireY(selected, game.wireCount);
      d.probe.setAttribute('d', `M ${DIAL.cx - 60} 262 C ${DIAL.cx - 96} 300 ${WIRES.tip + 40} ${y + 26} ${WIRES.tip + 4} ${y}`);
      d.probe.classList.add('on');
    }
    d.reading.textContent = selected === null ? '–' : t('bypass.volts', { v: String(game.reading) });
    // Engineering 2 (the theme layer): the tester names what the wire feeds as well.
    d.readingLabel.textContent = selected !== null && this.level >= 2 ? t(labelKey(BYPASS[this.door].volts, selected)) : '';

    const [from, to] = game.bandRange;
    d.band.setAttribute('x', (BAR.x + from * BAR.w).toFixed(1));
    d.band.setAttribute('width', ((to - from) * BAR.w).toFixed(1));
    // The meter wakes with the probe on any wire: it does not say which wire is the right one.
    d.meter.classList.toggle('idle', selected === null);
    d.pips.forEach((p, i) => p.classList.toggle('on', i < game.notches));
    d.lamp.classList.toggle('open', game.solved);
  }

  private say(text: string, nudge = false): void {
    const status = this.drawn?.status;
    if (!status) return;
    status.textContent = text;
    if (!nudge) return;
    status.classList.remove('nudge');
    void status.offsetWidth;
    status.classList.add('nudge');
  }

  /**
   * The spark between the studs: bright for a good one, small for a miss, a dull smoulder for the
   * wrong wire. It is a few centimetres of the panel, never the screen; even so, no more than
   * three bright ones are drawn in a second.
   */
  private burst(kind: 'hit' | 'miss' | 'dull'): void {
    const burst = this.drawn?.burst;
    if (!burst) return;
    const now = motion.clocks.ui.time;
    this.burstTimes = this.burstTimes.filter((at) => now - at < 1);
    if (this.burstTimes.length >= BURSTS_PER_SECOND) return;
    this.burstTimes.push(now);
    burst.classList.remove('hit', 'miss', 'dull');
    // Restart the one-shot animation even if the last one is still running.
    void burst.getBoundingClientRect();
    burst.classList.add(kind);
  }

  // ------------------------------------------------------------------ geometry

  private wireY(i: number, count: number): number {
    return WIRES.top + ((WIRES.bottom - WIRES.top) * i) / (count - 1);
  }

  /** The dial reads to the next ten above the box's highest wire. */
  private dialMax(): number {
    return Math.ceil((Math.max(...BYPASS[this.door].volts) + 1) / 10) * 10;
  }

  private needleAngle(volts: number): number {
    return -DIAL.spread + (Math.min(volts, this.dialMax()) / this.dialMax()) * DIAL.spread * 2;
  }

  private boltX(notches: number): number {
    return BOLT.home - notches * BOLT.step;
  }

  // ------------------------------------------------------------------ the drawing

  private build(game: BypassGame): Drawn {
    const panel = document.createElement('div');
    panel.className = `panel bypass-panel door-${this.door.toLowerCase()}`;
    panel.tabIndex = -1;
    const title = document.createElement('h2');
    title.textContent = t('bypass.header');
    const how = document.createElement('p');
    how.className = 'bypass-how';
    how.textContent = t('bypass.how');
    const stage = document.createElement('div');
    stage.className = 'bypass-stage';
    const status = document.createElement('div');
    status.className = 'bypass-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.textContent = game.selected === null ? t('bypass.pick') : '';
    const actions = document.createElement('div');
    actions.className = 'bypass-actions';
    const sparkBtn = document.createElement('button');
    sparkBtn.type = 'button';
    sparkBtn.className = 'btn primary bypass-spark';
    sparkBtn.innerHTML = `<span class="keycap">${BINDINGS.bypassSpark.keys[0]}</span><span></span>`;
    (sparkBtn.lastElementChild as HTMLElement).textContent = t('bypass.spark');
    sparkBtn.addEventListener('click', () => this.spark());
    actions.appendChild(sparkBtn);
    const foot = document.createElement('div');
    foot.className = 'panel-foot';
    foot.innerHTML = `<span class="keycap">Esc</span><span></span>`;
    (foot.lastElementChild as HTMLElement).textContent = t('controls.word.close');
    panel.append(title, how, stage, status, actions, foot);

    const root = svg('svg', { viewBox: `0 0 ${VIEW.w} ${VIEW.h}`, class: 'bypass-box', role: 'group', 'aria-label': t('bypass.header') }, stage);
    const defs = svg('defs', {}, root);
    const stripes = svg('pattern', { id: `bypass-stripes-${this.door}`, width: 24, height: 24, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(-45)' }, defs);
    svg('rect', { width: 24, height: 24, class: 'bx-stripe-dark' }, stripes);
    svg('rect', { width: 12, height: 24, class: 'bx-stripe-warn' }, stripes);

    // The cover, swung open on its hinges to the left, with the maintenance sticker on its inside.
    svg('rect', { x: 12, y: 30, width: 158, height: 340, rx: 5, class: 'bx-cover' }, root);
    svg('rect', { x: 22, y: 40, width: 138, height: 320, rx: 3, class: 'bx-cover-inner' }, root);
    for (const y of [78, 300]) svg('rect', { x: 166, y, width: 18, height: 26, rx: 3, class: 'bx-hinge' }, root);
    // Pressed ribs under the sticker, so the cover reads as sheet metal rather than a blank.
    for (const y of [236, 262, 288, 314]) svg('line', { x1: 40, y1: y, x2: 142, y2: y, class: 'bx-cover-rib' }, root);
    const sticker = this.buildSticker(root);

    // The box: a rim with warning stripes along the top, the recess the hardware sits in.
    svg('rect', { x: 180, y: 18, width: 608, height: 364, rx: 6, class: 'bx-body' }, root);
    svg('rect', { x: 190, y: 26, width: 588, height: 22, rx: 2, fill: `url(#bypass-stripes-${this.door})` }, root);
    svg('rect', { x: 400, y: 26, width: 168, height: 22, class: 'bx-rim-plate' }, root);
    const rimText = svg('text', { x: 484, y: 42, class: 'bx-rim-text', 'text-anchor': 'middle' }, root);
    rimText.textContent = t('sign.box.label').toUpperCase();
    svg('rect', { x: 196, y: 58, width: 576, height: 308, rx: 4, class: 'bx-inner' }, root);
    for (const [x, y] of [[188, 26], [780, 26], [188, 374], [780, 374]]) svg('circle', { cx: x, cy: y, r: 2.6, class: 'bx-rivet' }, root);
    const lamp = svg('circle', { cx: 752, cy: 76, r: 8, class: 'bx-lamp' }, root);

    // The cut wires, top to bottom: number key, insulation with its symbol, bare copper end.
    const wires: SVGGElement[] = [];
    const count = game.wireCount;
    const rowH = (WIRES.bottom - WIRES.top) / (count - 1);
    for (let i = 0; i < count; i++) {
      const y = this.wireY(i, count);
      const look = LOOKS[WIRE_LOOKS[this.door][i]];
      const g = svg('g', { class: 'bx-wire', role: 'button', tabindex: 0, 'aria-pressed': 'false', 'aria-label': `${i + 1}: ${t(`relink.wire.${WIRE_LOOKS[this.door][i]}` as StringKey)}` }, root);
      svg('rect', { x: 200, y: y - rowH / 2 + 2, width: 186, height: rowH - 4, rx: 4, class: 'bx-wire-hit' }, g);
      svg('rect', { x: 206, y: y - 12, width: 24, height: 24, rx: 3, class: 'bx-key' }, g);
      const key = svg('text', { x: 218, y: y + 5.5, class: 'bx-key-text', 'text-anchor': 'middle' }, g);
      key.textContent = String(i + 1);
      const bend = i % 2 ? -9 : 9;
      svg('circle', { cx: WIRES.from - 6, cy: y, r: 7, class: 'bx-grommet' }, g);
      svg('path', { d: `M ${WIRES.from} ${y} C ${WIRES.from + 30} ${y + bend} ${WIRES.cut - 34} ${y - bend} ${WIRES.cut} ${y}`, class: 'bx-insulation', stroke: look.color }, g);
      svg('line', { x1: WIRES.cut, y1: y, x2: WIRES.tip, y2: y, class: 'bx-copper' }, g);
      svg('circle', { cx: WIRES.from + 46, cy: y, r: 13, class: 'bx-badge' }, g);
      symbol(look.symbol, WIRES.from + 46, y, 8.5, g).setAttribute('fill', look.color);
      svg('circle', { cx: WIRES.tip - 3, cy: y, r: 11, class: 'bx-glint' }, g);
      g.addEventListener('click', () => this.probe(i));
      g.addEventListener('keydown', (e) => {
        if (e.code !== 'Enter' && e.code !== 'NumpadEnter') return;
        e.preventDefault();
        this.probe(i);
      });
      wires.push(g);
    }

    // The tester: a round voltmeter, its probe lead, and the reading printed under the dial.
    const max = this.dialMax();
    svg('circle', { cx: DIAL.cx, cy: DIAL.cy, r: DIAL.bezel, class: 'bx-bezel' }, root);
    svg('circle', { cx: DIAL.cx, cy: DIAL.cy, r: DIAL.bezel - 7, class: 'bx-face' }, root);
    const at = (volts: number, radius: number): [number, number] => {
      const a = ((-DIAL.spread + (volts / max) * DIAL.spread * 2) * Math.PI) / 180;
      return [DIAL.cx + Math.sin(a) * radius, DIAL.pivotY - Math.cos(a) * radius];
    };
    const minor = max >= 40 ? 5 : 2;
    for (let v = 0; v <= max; v += minor) {
      const major = v % 10 === 0;
      const [x1, y1] = at(v, DIAL.arc);
      const [x2, y2] = at(v, DIAL.arc - (major ? 10 : 5));
      svg('line', { x1: x1.toFixed(1), y1: y1.toFixed(1), x2: x2.toFixed(1), y2: y2.toFixed(1), class: major ? 'bx-tick major' : 'bx-tick' }, root);
      if (!major) continue;
      const [lx, ly] = at(v, DIAL.arc + 11);
      const label = svg('text', { x: lx.toFixed(1), y: (ly + 4).toFixed(1), class: 'bx-tick-text', 'text-anchor': 'middle' }, root);
      label.textContent = String(v);
    }
    // The dial's unit is whatever the reading's own string puts after the number.
    const unit = svg('text', { x: DIAL.cx, y: DIAL.pivotY - 22, class: 'bx-unit', 'text-anchor': 'middle' }, root);
    unit.textContent = t('bypass.volts', { v: '' }).trim();
    const needle = svg('line', { x1: DIAL.cx, y1: DIAL.pivotY, x2: DIAL.cx, y2: DIAL.pivotY - DIAL.needle, class: 'bx-needle' }, root);
    svg('circle', { cx: DIAL.cx, cy: DIAL.pivotY, r: 6, class: 'bx-pivot' }, root);
    svg('rect', { x: DIAL.cx - 66, y: 284, width: 132, height: 54, rx: 3, class: 'bx-readout' }, root);
    const reading = svg('text', { x: DIAL.cx, y: 310, class: 'bx-reading', 'text-anchor': 'middle' }, root);
    const readingLabel = svg('text', { x: DIAL.cx, y: 330, class: 'bx-reading-label', 'text-anchor': 'middle' }, root);
    const probe = svg('path', { d: '', class: 'bx-probe' }, root);

    // The lock: two copper studs to spark against, the current meter, the bolt and its three notches.
    svg('rect', { x: 612, y: 84, width: 116, height: 52, rx: 4, class: 'bx-block' }, root);
    for (const x of [STUDS.left, STUDS.right]) svg('circle', { cx: x, cy: STUDS.y, r: 10, class: 'bx-stud' }, root);
    const burst = svg('g', { class: 'bx-burst', transform: `translate(${(STUDS.left + STUDS.right) / 2} ${STUDS.y})` }, root);
    svg('polygon', { points: '0,-26 6,-8 24,-12 11,2 22,18 4,10 -3,27 -8,9 -25,13 -12,-1 -23,-15 -6,-9', class: 'bx-burst-outer' }, burst);
    svg('polygon', { points: '0,-13 3,-4 12,-6 6,1 11,9 2,5 -2,13 -4,4 -12,6 -6,0 -11,-8 -3,-5', class: 'bx-burst-core' }, burst);

    const meter = svg('g', { class: 'bx-meter', role: 'button', 'aria-label': t('bypass.spark') }, root);
    svg('rect', { x: BAR.x - 6, y: BAR.y - 14, width: BAR.w + 12, height: BAR.h + 28, rx: 3, class: 'bx-meter-hit' }, meter);
    svg('rect', { x: BAR.x, y: BAR.y, width: BAR.w, height: BAR.h, class: 'bx-bar' }, meter);
    const band = svg('rect', { x: BAR.x, y: BAR.y, width: 0, height: BAR.h, class: 'bx-band' }, meter);
    const marker = svg('g', { class: 'bx-marker', transform: `translate(${(BAR.x + game.marker * BAR.w).toFixed(1)} 0)` }, meter);
    svg('line', { x1: 0, y1: BAR.y - 4, x2: 0, y2: BAR.y + BAR.h + 4 }, marker);
    svg('polygon', { points: `-6,${BAR.y - 12} 6,${BAR.y - 12} 0,${BAR.y - 3}` }, marker);
    meter.addEventListener('click', () => this.spark());

    svg('rect', { x: 596, y: 226, width: 168, height: 68, rx: 4, class: 'bx-lock' }, root);
    svg('rect', { x: 744, y: BOLT.y - 6, width: 16, height: BOLT.h + 12, class: 'bx-keeper' }, root);
    const bolt = svg('rect', { x: this.boltX(game.notches), y: BOLT.y, width: BOLT.w, height: BOLT.h, rx: 2, class: 'bx-bolt' }, root);
    const pips: SVGCircleElement[] = [];
    for (let i = 0; i < game.notchesToOpen; i++) pips.push(svg('circle', { cx: 612 + i * 16, cy: 282, r: 4.5, class: 'bx-pip' }, root));

    // Door B: the box's own label plate, riveted in the corner. The torn sticker's answer is here.
    if (BYPASS[this.door].tornSticker) {
      svg('rect', { x: 630, y: 318, width: 136, height: 34, rx: 2, class: 'bx-plate' }, root);
      for (const x of [637, 759]) svg('circle', { cx: x, cy: 335, r: 2.2, class: 'bx-rivet' }, root);
      const plate = svg('text', { x: 698, y: 340, class: 'bx-plate-text', 'text-anchor': 'middle' }, root);
      plate.textContent = t('bypass.plate').toUpperCase();
    }

    return { panel, status, wires, probe, needle, reading, readingLabel, band, marker, meter, bolt, pips, burst, sticker, lamp };
  }

  /**
   * The maintenance sticker: stencilled, one character to a cell so a missing one leaves a gap of
   * its own width. Door B's is torn through its second digit; from Engineering 3 (the theme layer)
   * someone has pencilled the digit back in on the bare metal behind the tear.
   */
  private buildSticker(root: SVGElement): SVGGElement {
    const torn = BYPASS[this.door].tornSticker;
    const text = t(torn ? 'bypass.sticker.torn' : 'bypass.sticker').toUpperCase();
    const hole = torn ? text.indexOf('_') : -1;
    const g = svg('g', { class: 'bx-sticker', transform: 'translate(91 150) rotate(-4)' }, root);
    const cell = 8.6;
    const half = (text.length * cell) / 2 + 6;
    svg('rect', { x: -half, y: -30, width: half * 2, height: 60, rx: 2, class: 'bx-paper' }, g);
    svg('line', { x1: -half + 6, y1: -17, x2: half - 6, y2: -17, class: 'bx-paper-rule' }, g);
    svg('line', { x1: -half + 6, y1: 17, x2: half - 6, y2: 17, class: 'bx-paper-rule' }, g);
    const cx = (i: number) => -half + 6 + cell * (i + 0.5);
    [...text].forEach((ch, i) => {
      if (i === hole || ch === ' ') return;
      const c = svg('text', { x: cx(i).toFixed(1), y: 6, class: 'bx-paper-text', 'text-anchor': 'middle' }, g);
      c.textContent = ch;
    });
    if (hole >= 0) {
      // The tear: a ragged bite out of the paper from its lower edge up through the digit.
      const x = cx(hole);
      svg('polygon', { points: `${x - 7},31 ${x - 8},14 ${x - 5},3 ${x - 7},-9 ${x - 2},-13 ${x + 3},-10 ${x + 7},-12 ${x + 6},2 ${x + 9},12 ${x + 7},31`, class: 'bx-tear' }, g);
      if (THEME_STATS && this.level >= 3) {
        const pencilled = t('bypass.sticker.pencilled').toUpperCase();
        const digit = svg('text', { x: (x + 0.5).toFixed(1), y: 7, class: 'bx-pencil', 'text-anchor': 'middle', transform: `rotate(-8 ${x} 2)` }, g);
        digit.textContent = pencilled[hole] ?? '';
      }
    }
    return g;
  }

  // ------------------------------------------------------------------ closing

  /** The panel has closed (Esc, a click outside, another panel, or its own success). Progress stays in `game`. */
  private closed(): void {
    this.isOpen = false;
    for (const undo of this.undo.splice(0)) undo();
    this.scope?.dispose();
    this.scope = null;
    this.needleSpring = null;
    this.boltSpring = null;
    this.drawn = null;
    if (this.isSolved && !this.reported && !this.disposed) {
      this.reported = true;
      this.onSolved();
    }
  }
}
