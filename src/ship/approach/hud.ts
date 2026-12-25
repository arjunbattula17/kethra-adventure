import { t } from '../../content/strings';
import type { StringKey } from '../../content/strings';
import { BINDINGS } from '../../content/controls';

/**
 * The flight to Kethra's display (DECISIONS D-59): along the top how far there is to go, as a figure and
 * as the ship's place on a line that ends in Kethra, and what the hull still takes; under it ORION's
 * guidance switch, there while the ship is being flown, or in its place what to do before the rocks; and in
 * the middle of the view the words nobody may miss (that the ship is lost and how to try again, that Kethra
 * is reached).
 *
 * Plain DOM over the 3D view, built once and only updated in place: text is rewritten when its value
 * changes. What answers a hit (the red edge) is moved from here every frame rather than by a CSS
 * animation, so it is still there, fainter, with reduced motion on.
 */

const PLANE = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M22 12L9 7.5 3 3.5 5 12 3 20.5 9 16.5z" fill="currentColor"/></svg>`;
/** The red edge of a hit fades in this many seconds. */
const HURT_SECONDS = 0.7;
/** The distance is told to the nearest this many kilometres. */
const ROUND_KM = 100;

function el(tag: string, className: string, text = ''): HTMLElement {
  const e = document.createElement(tag);
  e.className = className;
  if (text) e.textContent = text;
  return e;
}

export class ApproachHud {
  private readonly root = el('div', 'approach-hud');
  private readonly distance = el('b', 'num');
  private readonly track = el('div', 'approach-track');
  private readonly ship = el('i', 'approach-ship');
  private readonly flown = el('i', 'approach-flown');
  private readonly pips: HTMLElement[] = [];
  private readonly guide = document.createElement('button');
  private readonly guideState = document.createElement('b');
  private readonly note = el('div', 'approach-note');
  private readonly brief = el('div', 'approach-brief');
  private readonly lost = el('div', 'approach-lost');
  private readonly retry = document.createElement('button');
  private readonly reached = el('div', 'approach-reached');
  private readonly hurt = el('div', 'approach-hurt');
  private shownDistance = -1;
  private shownHull = -1;
  private shownProgress = -1;
  private shownBrief: StringKey | null = null;
  private hurtLeft = 0;
  private hurtBy = 0;
  private noteLeft = 0;

  constructor(hits: number, on: { onGuide: () => void; onRetry: () => void }) {
    const top = el('div', 'hud-frame approach-top');
    const goal = el('span', 'approach-goal', t('approach.kethra'));
    const left = el('span', 'approach-distance');
    left.append(this.distance, ` ${t('approach.km')}`);
    this.track.setAttribute('role', 'progressbar');
    this.track.setAttribute('aria-label', t('approach.kethra'));
    this.track.setAttribute('aria-valuemin', '0');
    this.track.setAttribute('aria-valuemax', '100');
    this.ship.innerHTML = PLANE;
    this.track.append(this.flown, el('i', 'approach-world'), this.ship);
    const hull = el('span', 'approach-hull', t('approach.hull'));
    const pips = el('span', 'approach-pips');
    pips.style.setProperty('--hits', String(hits));
    for (let i = 0; i < hits; i++) {
      const pip = el('i', 'pip');
      pips.appendChild(pip);
      this.pips.push(pip);
    }
    hull.appendChild(pips);
    const figures = el('div', 'approach-figures');
    figures.append(goal, left, hull);
    top.append(figures, this.track);

    this.guide.type = 'button';
    this.guide.className = 'hud-frame approach-guide';
    this.guide.append(el('kbd', '', BINDINGS.approachGuide.keys[0]), t('approach.guide'), this.guideState);
    this.press(this.guide, on.onGuide);
    this.setGuide(false);

    this.note.setAttribute('role', 'status');
    this.brief.setAttribute('role', 'status');

    this.lost.setAttribute('role', 'alert');
    this.retry.type = 'button';
    this.retry.className = 'btn primary approach-retry';
    this.retry.append(el('kbd', '', BINDINGS.approachRetry.keys[0]), t('approach.retry'));
    this.press(this.retry, on.onRetry);
    this.lost.append(el('div', 'approach-lost-title', t('approach.lost')), el('div', 'approach-lost-how', t('approach.lost.how')), this.retry);

    this.reached.setAttribute('role', 'status');
    this.root.append(this.hurt, top, this.guide, this.note, this.brief, this.lost, this.reached);
  }

  /** A button of the display's: a click on it is for it alone, and it does not keep the keyboard. */
  private press(button: HTMLButtonElement, act: () => void): void {
    button.addEventListener('mousedown', (e) => e.stopPropagation());
    button.addEventListener('click', () => {
      button.blur();
      act();
    });
  }

  mount(): void {
    document.getElementById('ui-root')!.appendChild(this.root);
    document.body.classList.add('flying');
  }

  /**
   * What is left to Kethra, and how much of the way is behind (0 to 1). The ship's place on the line moves
   * with the figure, half a pixel at a time, so that the page is laid out once for the two and not at all
   * on the frames between.
   */
  setDistance(km: number, progress: number): void {
    const shown = Math.ceil(km / ROUND_KM) * ROUND_KM;
    if (shown === this.shownDistance) return;
    this.shownDistance = shown;
    this.distance.textContent = shown.toLocaleString('en-US');
    const thousandth = Math.round(progress * 1000);
    if (Math.floor(thousandth / 10) !== Math.floor(this.shownProgress / 10)) this.track.setAttribute('aria-valuenow', String(Math.floor(thousandth / 10)));
    this.shownProgress = thousandth;
    this.ship.style.left = `${thousandth / 10}%`;
    this.flown.style.transform = `scaleX(${thousandth / 1000})`;
  }

  setHull(n: number): void {
    if (n === this.shownHull) return;
    this.shownHull = n;
    this.pips.forEach((pip, i) => pip.classList.toggle('on', i < n));
    this.root.classList.toggle('hull-low', n === 1);
  }

  /** What the player has to know before the rocks, a line at a time, or nothing. */
  setBrief(key: StringKey | null): void {
    if (key === this.shownBrief) return;
    this.shownBrief = key;
    if (key) this.brief.textContent = t(key);
    this.brief.classList.toggle('visible', key !== null);
  }

  setGuide(on: boolean): void {
    this.guideState.textContent = t(on ? 'approach.guide.on' : 'approach.guide.off');
    this.guide.classList.toggle('on', on);
    this.guide.setAttribute('aria-pressed', String(on));
    if (on) this.guide.classList.remove('offered');
  }

  /** The switch pulses: the player is having trouble and has not tried it. */
  offerGuide(): void {
    this.guide.classList.add('offered');
  }

  /** A line under the switch for `seconds`, or none. */
  setNote(key: StringKey | null, seconds = 0): void {
    if (key) this.note.textContent = t(key);
    this.note.classList.toggle('visible', key !== null);
    this.noteLeft = key ? seconds : 0;
  }

  /** The view's edges go red, by `strength` (0 to 1), and fade. */
  hit(strength: number): void {
    this.hurtBy = strength;
    this.hurtLeft = HURT_SECONDS;
    // While it fades it is a layer of its own, painted once; else the browser paints a gradient the size of
    // the screen again on every frame. Only then: a layer under the plates costs each of them one too.
    this.hurt.style.willChange = 'opacity';
  }

  /** The ship is lost; once `ready`, the way to begin again is offered. */
  setLost(on: boolean, ready = false): void {
    this.lost.classList.toggle('visible', on);
    this.retry.classList.toggle('ready', on && ready);
    this.root.classList.toggle('is-lost', on);
    if (on) this.setNote(null);
  }

  /** Kethra: the working display goes, and its name stands in the view. */
  /** Kethra reached: the instruments go. */
  clear(): void {
    this.setNote(null);
    this.setBrief(null);
    this.root.classList.add('arrived');
  }

  /** And its name comes up. */
  arrive(): void {
    this.reached.append(el('div', 'approach-reached-name', t('approach.kethra')), el('div', 'approach-reached-line', t('approach.reached')));
    this.reached.classList.add('visible');
    // The switch went from sight with the instruments: its pulse would go on unseen.
    this.guide.classList.remove('offered');
  }

  update(dt: number): void {
    if (this.noteLeft > 0 && (this.noteLeft -= dt) <= 0) this.setNote(null);
    if (this.hurtLeft > 0) {
      this.hurtLeft = Math.max(0, this.hurtLeft - dt);
      const k = this.hurtLeft / HURT_SECONDS;
      this.hurt.style.opacity = (this.hurtBy * k * k).toFixed(3);
      if (this.hurtLeft === 0) this.hurt.style.willChange = '';
    }
  }

  dispose(): void {
    this.root.remove();
    document.body.classList.remove('flying');
  }
}
