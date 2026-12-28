import { BINDINGS } from '../content/controls';
import { t } from '../content/strings';
import type { StringKey } from '../content/strings';
import { AudioSystem } from '../audio/AudioSystem';
import { InputManager } from '../core/InputManager';
import { MotionScope } from '../motion';
import { PanelManager } from './PanelManager';
import { UIManager } from './UIManager';

/** One thing the player can say. */
export interface Choice {
  key: StringKey;
  /** The stat behind it, on a tag beside it; without enough of it the line is there to be read and cannot be said. */
  need?: { stat: 'insight' | 'persuasion'; n: number; met: boolean };
}

/** The most that are ever on screen at once. */
export const MOST_CHOICES = 3;
/** Seconds before a key or a click counts, after something new is up: whoever is still pressing the last one has not read this. */
const SETTLE = 0.25;
/** What the page keeps for itself while people talk: the sound, and the browser's own keys. */
const PASSES = new Set(['KeyN', 'F5', 'F11', 'F12']);
const clock = new MotionScope('game');

/**
 * Talking to somebody. While it is open the game's own display is put away, the mouse is free, and every key is this
 * one's. What they say is the caption, near the foot of the screen; what can be said back stands in a column on the
 * right, up to three lines, one of them lit. The mouse lights one by pointing at it and W, S and the arrows by moving to
 * it; a click, E, Enter or Space says it, and 1 to 3 say one outright. Esc leaves, where leaving is allowed.
 *
 * What is said, by whom, and what comes of it is ship/story/talk.ts's; where the eye is meanwhile, ship/story/framing.ts's.
 */
class ConversationImpl {
  private layer: HTMLElement | null = null;
  private column: HTMLElement | null = null;
  private rows: HTMLButtonElement[] = [];
  private choices: readonly Choice[] = [];
  private at = 0;
  private answer: ((i: number) => void) | null = null;
  private heard: (() => void) | null = null;
  private since = 0;
  private mayLeave = false;
  private relock = false;
  private listening = false;
  /** Keys that went down in here: still held as it closes, they are not the game's until they have been let go. */
  private readonly spent = new Set<string>();
  /** The player has left it, or a scene has taken the screen from it: there is nothing more to be said. */
  over = true;

  get active(): boolean {
    return this.layer !== null;
  }

  /** The lines that can be said now, in order, or null: for the tools in tools/. */
  get showing(): string[] | null {
    return this.answer ? this.choices.map((c) => t(c.key)) : null;
  }

  /** Which of them is lit. */
  get lit(): number {
    return this.at;
  }

  /** Puts the game's display away and takes the keys. `leave`: Esc ends it. */
  open(leave: boolean): void {
    this.mayLeave = leave;
    this.over = false;
    if (this.layer) return;
    if (!this.listening) {
      // First in line, so that a key that says something does nothing else as well.
      window.addEventListener('keydown', this.onKey, true);
      window.addEventListener('keyup', (e) => this.spent.delete(e.code), true);
      this.listening = true;
    }
    const layer = document.createElement('div');
    layer.className = 'talk interactive';
    layer.addEventListener('click', (e) => {
      if (e.target === layer) this.hurry();
    });
    const column = document.createElement('div');
    column.className = 'talk-answers';
    column.setAttribute('role', 'listbox');
    layer.append(column);
    document.getElementById('ui-root')!.append(layer);
    this.layer = layer;
    this.column = column;
    UIManager.setTalking(true);
    this.relock = InputManager.pointerLocked;
    InputManager.exitPointerLock();
  }

  /** Gives the screen, the keys and the mouse back. */
  close(): void {
    const { layer } = this;
    this.dismiss();
    if (!layer) return;
    this.layer = null;
    this.column = null;
    UIManager.holdCaption(false);
    UIManager.setTalking(false);
    setTimeout(() => layer.remove(), 220);
    if (this.relock) InputManager.requestPointerLock();
    this.relock = false;
  }

  /** Puts the lines up; resolves with the place of the one said, or -1 if it was left. The caption stays up until then. */
  ask(choices: readonly Choice[]): Promise<number> {
    if (this.over || !this.column) return Promise.resolve(-1);
    this.choices = choices;
    this.rows = choices.map((c, i) => this.row(c, i));
    this.column.replaceChildren(...this.rows);
    this.since = performance.now();
    this.light(Math.max(0, choices.findIndex((c) => !c.need || c.need.met)), false);
    UIManager.holdCaption(true);
    return new Promise((resolve) => (this.answer = resolve));
  }

  private row(c: Choice, i: number): HTMLButtonElement {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'talk-answer';
    row.tabIndex = -1;
    row.style.setProperty('--i', String(i));
    row.setAttribute('role', 'option');
    const plate = document.createElement('span');
    plate.className = 'talk-plate';
    const n = document.createElement('span');
    n.className = 'talk-n';
    n.textContent = String(i + 1);
    n.setAttribute('aria-hidden', 'true');
    const words = document.createElement('span');
    words.className = 'talk-words';
    words.textContent = t(c.key);
    plate.append(n, words);
    if (c.need) {
      const tag = document.createElement('span');
      tag.className = 'talk-tag';
      tag.textContent = t('talk.needs', { stat: t(`stat.name.${c.need.stat}`), n: String(c.need.n) });
      plate.append(tag);
      row.classList.toggle('unmet', !c.need.met);
      row.setAttribute('aria-disabled', String(!c.need.met));
    }
    row.append(plate);
    // Moved over, and not merely come up under a mouse that is lying still.
    row.addEventListener('pointermove', () => this.light(i));
    row.addEventListener('click', () => this.say(i));
    return row;
  }

  /** Lights one of the lines. */
  private light(i: number, heard = true): void {
    if (heard && i === this.at) return;
    this.at = i;
    this.rows.forEach((row, k) => {
      row.classList.toggle('on', k === i);
      row.setAttribute('aria-selected', String(k === i));
    });
    if (heard) AudioSystem.playHover();
  }

  /** Says one of them, as a click on it does. */
  say(i: number): void {
    const { answer, rows } = this;
    if (!answer || !this.choices[i]) return;
    const { need } = this.choices[i];
    if (need && !need.met) {
      this.light(i);
      AudioSystem.playCancel();
      return;
    }
    AudioSystem.playConfirm();
    this.light(i, false);
    rows.forEach((row, k) => row.classList.add(k === i ? 'said' : 'unsaid'));
    this.settle(i);
  }

  private settle(i: number): void {
    const { answer, rows } = this;
    this.answer = null;
    this.rows = [];
    UIManager.holdCaption(false);
    for (const row of rows) row.classList.add('leaving');
    setTimeout(() => rows.forEach((row) => row.remove()), 260);
    answer?.(i);
  }

  /** Somebody is speaking for `seconds`: until they have done, or the player has read it and goes on. */
  listen(seconds: number): Promise<void> {
    if (this.over) return Promise.resolve();
    this.since = performance.now();
    return new Promise((resolve) => {
      const done = () => {
        if (this.heard !== done) return;
        this.heard = null;
        wait.cancel();
        resolve();
      };
      this.heard = done;
      const wait = clock.after(seconds, done);
    });
  }

  /** On, from a line that has been read. */
  private hurry(): void {
    if (!this.answer && performance.now() - this.since > SETTLE * 1000) this.heard?.();
  }

  /** Whatever is up is put away unanswered: the player has left, or a scene needs the screen. */
  dismiss(): void {
    this.over = true;
    if (this.answer) this.settle(-1);
    this.heard?.();
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey || PASSES.has(e.code) || PanelManager.isOpen) return;
    if (!this.active) {
      if (e.repeat && this.spent.has(e.code)) e.stopImmediatePropagation();
      return;
    }
    e.stopImmediatePropagation();
    e.preventDefault();
    this.spent.add(e.code);
    if (e.repeat) return;
    const { talkMove, talkSay, talkPick, talkLeave } = BINDINGS;
    if (talkLeave.codes.includes(e.code)) {
      if (!this.mayLeave) return;
      AudioSystem.playCancel();
      UIManager.clearCaption();
      return this.dismiss();
    }
    if (!this.answer) {
      if (talkSay.codes.includes(e.code)) this.hurry();
      return;
    }
    const move = talkMove.codes.indexOf(e.code);
    if (move >= 0) {
      const n = this.choices.length;
      // The first half of them go up and the rest down.
      return this.light((this.at + (move < talkMove.codes.length / 2 ? n - 1 : 1)) % n);
    }
    if (performance.now() - this.since < SETTLE * 1000) return;
    const pick = talkPick.codes.indexOf(e.code);
    if (pick >= 0) return this.say(pick);
    if (talkSay.codes.includes(e.code)) this.say(this.at);
  };
}

export const Conversation = new ConversationImpl();
