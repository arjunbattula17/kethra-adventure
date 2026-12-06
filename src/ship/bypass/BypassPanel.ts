import './bypass.css';
import { PanelManager } from '../../ui/PanelManager';
import { ControlsPanel } from '../../ui/ControlsPanel';
import { orionSays } from '../../ui/orion';
import { t } from '../../content/strings';
import { BYPASS, THEME_STATS } from '../../content/tuning';
import { BINDINGS } from '../../content/controls';
import { ShipSounds } from '../../audio/shipSounds';
import { motion, MotionScope, SPRING } from '../../motion';
import type { SpringValue } from '../../motion';
import { registerMiniGame, registerSolver } from '../../debug/hooks';
import { BypassGame, bypassConfig, seededRandom } from './rules';
import type { SparkResult } from './rules';
import { BOLT, DOORS, FEED, GAUGE, arcPath, buildArt, buildLive, endsFor, feedPaths, needleAngle, wirePath } from './art';
import type { Art, Live, Pt } from './art';

/**
 * Bypass, the hotwire box beside a sealed door, seen from the front with its cover swung open
 * (DECISIONS D-44, D-46). The lock's feed hangs from the cabin bus at the top centre of the box. The
 * door's parts stand along the bottom, each over its rating plate, with their wires cut and rising
 * to bare copper ends. Touch the feed to the lock's wire, then spark it while the BUS STABILITY
 * gauge's needle is in the green. Each good spark draws the bolt back a notch and lights a lamp, and
 * the third opens the lock.
 *
 * The rules are rules.ts: a wire is a copper end, numbered left to right, and its reading is the
 * rating of the part it runs to. The picture is art.ts. This file turns clicks and keys into the two
 * verbs, touch and spark, and plays the result. It runs on the ui clock: an open panel pauses the
 * game clock, and the needle has to keep sweeping.
 *
 * One panel per door. Closing it (Esc) keeps everything: the wire under the feed, the bolt's
 * notches, where the hint clock has got to.
 */

/** No more bright bursts than this in any second, however fast Space is pressed. */
const BURSTS_PER_SECOND = 3;
/** How long a part answers a wrong spark (the motor jerks, the lamp flashes), in seconds. */
const REACT_SECONDS = 0.5;

interface Drawn {
  panel: HTMLDivElement;
  status: HTMLDivElement;
  art: Art;
  live: Live;
}

export class BypassPanel {
  private readonly door: 'A' | 'B';
  private readonly engineering: () => number;
  private readonly onSolved: () => void;
  private game: BypassGame | null = null;
  private drawn: Drawn | null = null;
  private scope: MotionScope | null = null;
  private feedX: SpringValue | null = null;
  private feedY: SpringValue | null = null;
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

    const tip = this.feedTarget(game.selected);
    this.feedX = this.scope.spring(tip.x, SPRING.settle, () => this.drawFeed());
    this.feedY = this.scope.spring(tip.y, SPRING.settle, () => this.drawFeed());
    this.feedX.snap(tip.x);
    this.feedY.snap(tip.y);
    this.boltSpring = this.scope.spring(this.boltX(game.notches), SPRING.press, (x) => this.drawn?.live.bolt.setAttribute('transform', `translate(${x.toFixed(1)} 0)`));
    this.boltSpring.snap(this.boltX(game.notches));
    this.refresh();
    this.drawNeedle();

    // Every frame on the ui clock: the needle's sweep and the hint clock. A tween that never ends is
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
    // The success is the feed on the lock's wire, so the feed goes there first.
    if (!this.game.onLiveWire) this.touch(this.game.liveWire);
    this.game.forceOpen();
    this.apply('open');
  }

  dispose(): void {
    this.disposed = true;
    if (this.isOpen) PanelManager.close('bypass');
  }

  // ------------------------------------------------------------------ the two verbs

  /** Touches the feed's copper end to wire `i`'s. */
  private touch(i: number): void {
    const game = this.game;
    if (!game || this.isSolved || i < 0 || i >= game.wireCount || i === game.selected) return;
    game.probe(i);
    ShipSounds.needle();
    const tip = this.feedTarget(i);
    if (motion.reduced) {
      this.feedX?.snap(tip.x);
      this.feedY?.snap(tip.y);
    } else {
      this.feedX?.set(tip.x);
      this.feedY?.set(tip.y);
    }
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
        // The current goes somewhere: the part on the end of that wire answers, and the lock does not.
        ShipSounds.wrongFeed();
        this.burst('dull');
        this.react(game.selected);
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
      if (!e.repeat) this.touch(wire);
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
    if (!game || !this.drawn) return;
    const now = motion.clocks.ui.time;
    // A tab left and come back to is one long frame: the needle must not jump the scale.
    const dt = Math.min(0.1, now - this.lastTick);
    this.lastTick = now;
    const hintsBefore = (game.stickerPulse ? 1 : 0) + (game.glint === null ? 0 : 2);
    game.tick(dt);
    this.drawNeedle();
    if ((game.stickerPulse ? 1 : 0) + (game.glint === null ? 0 : 2) !== hintsBefore) this.refresh();
  }

  private drawNeedle(): void {
    const game = this.game;
    const live = this.drawn?.live;
    if (!game || !live) return;
    const turn = `rotate(${needleAngle(game.marker).toFixed(2)} ${GAUGE.cx} ${GAUGE.cy})`;
    live.needle.setAttribute('transform', turn);
    live.needleShadow.setAttribute('transform', turn);
  }

  /** Redraws the feed's lead from where its two springs have its copper end. */
  private drawFeed(): void {
    const live = this.drawn?.live;
    if (!live || !this.feedX || !this.feedY) return;
    const tip = { x: this.feedX.value, y: this.feedY.value };
    // Pointing straight down at rest, and along the line out from rest once it has moved: the
    // blend keeps the turn smooth as it leaves.
    const away = { x: tip.x - FEED.rest.x, y: tip.y - FEED.rest.y };
    const lean = Math.max(0, 24 - Math.hypot(away.x, away.y));
    const dx = away.x;
    const dy = away.y + lean;
    const len = Math.hypot(dx, dy) || 1;
    const p = feedPaths(tip, { x: dx / len, y: dy / len });
    for (const path of [live.feed.edge, live.feed.body, live.feed.shine]) path.setAttribute('d', p.cable);
    live.feed.copper.setAttribute('d', p.copper);
    live.feed.strands.setAttribute('d', p.strands);
  }

  /** Everything that changes on an event rather than every frame. */
  private refresh(): void {
    const game = this.game;
    const d = this.drawn;
    if (!game || !d) return;
    const { live, art } = d;
    const selected = game.selected;
    const ends = endsFor(game.wireCount);
    live.ends.forEach((g, i) => {
      g.classList.toggle('selected', i === selected);
      g.setAttribute('aria-pressed', String(i === selected));
    });
    // The wire under the feed is lifted over the others, so it can be followed down to its part.
    const doorArt = DOORS[this.door];
    const lifted = [live.lift.edge, live.lift.body, live.lift.shine];
    if (selected === null) {
      for (const p of lifted) p.setAttribute('d', '');
    } else {
      const path = wirePath(this.door, selected);
      for (const p of lifted) p.setAttribute('d', path);
      live.lift.body.setAttribute('stroke', doorArt.parts[doorArt.endToPart[selected]].colour);
    }
    const glint = game.glint;
    live.glint.classList.toggle('on', glint !== null);
    if (glint !== null) {
      live.glint.setAttribute('cx', ends[glint].x.toFixed(1));
      live.glint.setAttribute('cy', ends[glint].y.toFixed(1));
    }
    art.feedPlate.classList.toggle('pulse', game.stickerPulse);

    // The joint the spark jumps: where the feed meets the wire it is on.
    const joint = selected === null ? FEED.rest : ends[selected];
    const place = `translate(${joint.x.toFixed(1)} ${joint.y.toFixed(1)})`;
    live.burst.setAttribute('transform', place);
    live.joint.setAttribute('transform', place);

    const [from, to] = game.bandRange;
    live.arc.setAttribute('d', arcPath(from, to));
    // The gauge wakes with the feed on any wire: it does not say which wire is the right one.
    d.panel.classList.toggle('idle', selected === null);
    live.lights.forEach((c, i) => c.classList.toggle('on', i < game.notches));
    live.lamp.classList.toggle('open', game.solved);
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
   * The spark at the joint: bright for a good one, small for a miss, a dull smoulder for the wrong
   * wire. It is a few centimetres of the panel, never the screen; even so, no more than three bright
   * ones are drawn in a second.
   */
  private burst(kind: 'hit' | 'miss' | 'dull'): void {
    const burst = this.drawn?.live.burst;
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

  /** The part at the end of wire `i` answers a wrong spark: the motor jerks, a lamp or screen flashes. */
  private react(i: number | null): void {
    const d = this.drawn;
    if (!d || i === null) return;
    const part = d.art.parts[DOORS[this.door].endToPart[i]];
    if (!part) return;
    part.classList.remove('react');
    void part.getBoundingClientRect();
    part.classList.add('react');
    this.scope?.after(REACT_SECONDS, () => part.classList.remove('react'));
  }

  // ------------------------------------------------------------------ geometry

  /** Where the feed's copper end goes: resting at the centre, or just touching wire `i`'s end. */
  private feedTarget(i: number | null): Pt {
    if (i === null) return FEED.rest;
    const e = endsFor(BYPASS[this.door].volts.length)[i];
    return { x: e.x + e.ux * 2, y: e.y + e.uy * 2 };
  }

  private boltX(notches: number): number {
    return BOLT.home - notches * BOLT.step;
  }

  // ------------------------------------------------------------------ the panel

  /**
   * The box as open() would show it, for PanelManager.warm behind the ship's loading cover. Built for a
   * game of its own (a fixed seed, so the run's own random draws are untouched) and thrown away after.
   */
  warmPanel(): HTMLElement | null {
    if (this.isOpen || this.isSolved || this.disposed) return null;
    const level = THEME_STATS ? Math.max(1, this.engineering()) : 1;
    const level0 = this.level;
    this.level = level;
    try {
      return this.build(new BypassGame(bypassConfig(BYPASS, this.door, level, seededRandom(1)))).panel;
    } finally {
      this.level = level0;
    }
  }

  private build(game: BypassGame): Drawn {
    const panel = document.createElement('div');
    panel.className = `panel bypass-panel door-${this.door.toLowerCase()}`;
    panel.tabIndex = -1;
    panel.setAttribute('aria-label', t('bypass.header'));

    const volts = BYPASS[this.door].volts;
    const art = buildArt(this.door, volts, {
      torn: BYPASS[this.door].tornSticker,
      // Engineering 3 (the theme layer): someone has pencilled the torn digit back in.
      pencilled: THEME_STATS && this.level >= 3,
    });
    const doorArt = DOORS[this.door];
    const label = (i: number): string => {
      const part = doorArt.parts[doorArt.endToPart[i]];
      return part.name ? t('bypass.wire.named', { n: String(i + 1), part: t(part.name), v: String(volts[i]) }) : t('bypass.wire', { n: String(i + 1) });
    };
    const live = buildLive(this.door, label, t('bypass.spark'));
    const stage = document.createElement('div');
    stage.className = 'bypass-stage';
    stage.append(art.root, live.root);

    live.ends.forEach((g, i) => {
      g.addEventListener('click', () => this.touch(i));
      g.addEventListener('keydown', (e) => {
        if (e.code !== 'Enter' && e.code !== 'NumpadEnter') return;
        e.preventDefault();
        this.touch(i);
      });
    });
    live.parts.forEach((g, j) => g.addEventListener('click', () => this.touch(doorArt.endToPart.indexOf(j))));
    live.gauge.addEventListener('click', () => this.spark());

    // Under the box: what to do and what just happened, the spark button, and Esc.
    const row = document.createElement('div');
    row.className = 'bypass-row';
    const words = document.createElement('div');
    words.className = 'bypass-words';
    const how = document.createElement('p');
    how.className = 'bypass-how';
    how.textContent = t('bypass.how');
    const status = document.createElement('div');
    status.className = 'bypass-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    status.textContent = game.selected === null ? t('bypass.pick') : '';
    words.append(how, status);
    const sparkBtn = document.createElement('button');
    sparkBtn.type = 'button';
    sparkBtn.className = 'btn primary bypass-spark';
    sparkBtn.innerHTML = `<span class="keycap">${BINDINGS.bypassSpark.keys[0]}</span><span></span>`;
    (sparkBtn.lastElementChild as HTMLElement).textContent = t('bypass.spark');
    sparkBtn.addEventListener('click', () => this.spark());
    const close = document.createElement('div');
    close.className = 'bypass-close';
    close.innerHTML = `<span class="keycap">Esc</span><span></span>`;
    (close.lastElementChild as HTMLElement).textContent = t('controls.word.close');
    row.append(words, sparkBtn, close);
    panel.append(stage, row);
    return { panel, status, art, live };
  }

  // ------------------------------------------------------------------ closing

  /** The panel has closed (Esc, a click outside, another panel, or its own success). Progress stays in `game`. */
  private closed(): void {
    this.isOpen = false;
    for (const undo of this.undo.splice(0)) undo();
    this.scope?.dispose();
    this.scope = null;
    this.feedX = null;
    this.feedY = null;
    this.boltSpring = null;
    this.drawn = null;
    if (this.isSolved && !this.reported && !this.disposed) {
      this.reported = true;
      this.onSolved();
    }
  }
}
