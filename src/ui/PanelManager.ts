import { InputManager } from '../core/InputManager';
import { motion, DUR, EXIT_FACTOR } from '../motion';

export type PanelCloseHandler = () => void;

class PanelManagerImpl {
  private overlay: HTMLDivElement;
  private content: HTMLDivElement;
  private openCallback: PanelCloseHandler | null = null;
  private escapeInterceptor: (() => void) | null = null;
  /** Clears the content once a closing panel has finished animating out. */
  private clearTimer: { cancel(): void } | null = null;
  isOpen = false;
  onOpenChange: (open: boolean) => void = () => {};
  /** Identifies which panel is currently open (e.g. 'character', 'settings') so a global toggle
   * keybinding can tell "close my own panel" apart from "switch from a different one" instead of
   * only ever seeing the single shared isOpen flag. Null when no panel, or an id-less one, is open. */
  activeId: string | null = null;
  /** Whether closing a panel hands the mouse back to the game view. Off while the title screen is
   * up: re-locking there captured the mouse behind the menu, so the cursor vanished and no title
   * button could be clicked until Esc. */
  relockPointerOnClose = true;

  constructor() {
    this.overlay = document.createElement('div');
    this.overlay.className = 'panel-overlay interactive';
    this.content = document.createElement('div');
    this.overlay.appendChild(this.content);
    // A click outside the panel (on the dimmed overlay around it) closes it, for every panel. Both the
    // press and the release must land outside, so a drag that starts inside (selecting text, moving a
    // slider) never closes it, and nor does the click that opened it.
    let pressedOutside = false;
    this.overlay.addEventListener('pointerdown', (e) => {
      pressedOutside = this.isOpen && e.target === this.overlay;
    });
    this.overlay.addEventListener('click', (e) => {
      if (pressedOutside && this.isOpen && e.target === this.overlay) this.close();
      pressedOutside = false;
    });
    document.addEventListener('keydown', (e) => {
      if (e.code !== 'Escape' || !this.isOpen) return;
      // Marked handled, so the pause menu doesn't take the same Esc as a request to open.
      e.preventDefault();
      if (this.escapeInterceptor) this.escapeInterceptor();
      else this.close();
    });
  }

  mount(): void {
    document.getElementById('ui-root')!.appendChild(this.overlay);
  }

  /**
   * Shows panels once, unseen, so the browser has drawn their kind of picture before a player opens
   * one. The first time Chrome draws a panel's gradients and patterns on the GPU it builds its own
   * shaders for them, and that froze the screen for 0.8-1.9 s on an Intel UHD laptop when the Relink
   * board or a Bypass box first opened; the second open of the same panel took under 0.1 s
   * (tools/perf-panel-open.mjs). Call it behind a cover. The panels sit above everything at an opacity
   * that rounds to nothing on screen: under the cover, the compositor would skip drawing them at all.
   * `onFrame` runs each frame they are up (a canvas panel paints itself there).
   */
  async warm(panels: HTMLElement[], frames = 4, onFrame: () => void = () => {}): Promise<void> {
    if (!panels.length) return;
    const host = document.createElement('div');
    host.setAttribute('aria-hidden', 'true');
    host.inert = true;
    Object.assign(host.style, { position: 'fixed', inset: '0', zIndex: '2147483000', opacity: '0.003', pointerEvents: 'none', overflow: 'hidden' });
    for (const panel of panels) {
      // One overlay each, as a real open has: the panels' CSS keys on `.panel-overlay:has(...)`.
      const overlay = document.createElement('div');
      overlay.className = 'panel-overlay visible';
      overlay.style.position = 'absolute';
      const wrap = document.createElement('div');
      wrap.appendChild(panel);
      overlay.appendChild(wrap);
      host.appendChild(overlay);
    }
    document.body.appendChild(host);
    try {
      for (let i = 0; i < frames; i++) {
        onFrame();
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
    } finally {
      host.remove();
    }
  }

  /**
   * onEscape: when provided, Escape calls this instead of close() — used for multi-level UIs
   * (e.g. planet map -> solar system map) where Escape should navigate back a level rather
   * than exit entirely. The interceptor is responsible for calling close() itself when the
   * back-navigation reaches the top level.
   *
   * Opening over another panel closes that one first, so its own close handler runs (its render
   * loop stops, a conversation ends properly) instead of being silently dropped.
   */
  open(panelHtml: HTMLElement, onClose?: PanelCloseHandler, onEscape?: () => void, id?: string): void {
    const replacing = this.isOpen;
    if (replacing) {
      const previous = this.openCallback;
      this.openCallback = null;
      previous?.();
    }
    this.clearTimer?.cancel();
    this.clearTimer = null;
    if (replacing) this.morphTo(panelHtml);
    else {
      this.content.innerHTML = '';
      this.content.appendChild(panelHtml);
      motion.ui.animate(panelHtml, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { dur: 'medium' });
    }
    this.overlay.classList.add('visible');
    this.isOpen = true;
    this.activeId = id ?? null;
    this.openCallback = onClose ?? null;
    this.escapeInterceptor = onEscape ?? null;
    InputManager.exitPointerLock();
    if (!replacing) this.onOpenChange(true);
  }

  /** Swap the panel's content in place (a new page of the same panel): no entrance replayed. */
  setContent(panelHtml: HTMLElement): void {
    this.morphTo(panelHtml);
  }

  /**
   * Shows `next` in place of the current content: the frame grows or shrinks from the old size to
   * the new while the new content fades up, so the panel never leaves and re-enters.
   */
  private morphTo(next: HTMLElement): void {
    const from = (this.content.firstElementChild as HTMLElement | null)?.getBoundingClientRect();
    this.content.innerHTML = '';
    this.content.appendChild(next);
    for (const child of next.children) motion.ui.animate(child, [{ opacity: 0 }, { opacity: 1 }], { dur: 'small', delay: DUR.micro, fill: 'backwards' });
    if (!from?.width) return;
    const to = next.getBoundingClientRect();
    if (Math.abs(from.width - to.width) < 1 && Math.abs(from.height - to.height) < 1) return;
    // One as large as the window has no frame to grow: it is there whole, and may measure itself at once.
    if (to.width >= window.innerWidth && to.height >= window.innerHeight) return;
    next.style.overflow = 'hidden';
    const a = motion.ui.animate(
      next,
      [
        { width: `${from.width}px`, height: `${from.height}px` },
        { width: `${to.width}px`, height: `${to.height}px` },
      ],
      { dur: 'small', ease: 'standard' },
    );
    const done = () => next.style.removeProperty('overflow');
    a.finished.then(done, done);
  }

  /**
   * Closes the open panel. With an id, only that panel: a timer set by one panel can't close
   * whatever the player opened on top of it since. The state changes at once (the game resumes);
   * the panel's picture animates out and is removed after.
   */
  close(id?: string): void {
    if (!this.isOpen) return;
    if (id !== undefined && this.activeId !== id) return;
    this.overlay.classList.remove('visible');
    const leaving = this.content.firstElementChild;
    if (leaving) motion.ui.animate(leaving, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(4px)' }], { dur: 'medium', exit: true, fill: 'forwards' });
    this.clearTimer = motion.ui.after(DUR.medium * EXIT_FACTOR, () => {
      if (!this.isOpen) this.content.innerHTML = '';
      this.clearTimer = null;
    });
    this.shut();
  }

  /**
   * Closes the open panel as close() does, but leaves its picture up and out of reach, for somebody who takes it away
   * along with more than the panel (the title, leaving). `clear` puts the overlay back as it was, empty.
   */
  handOver(): { overlay: HTMLElement; clear(): void } | null {
    if (!this.isOpen) return null;
    const { overlay } = this;
    overlay.classList.remove('visible');
    Object.assign(overlay.style, { transition: 'none', opacity: '1' });
    this.shut();
    return {
      overlay,
      clear: () => {
        overlay.removeAttribute('style');
        if (!this.isOpen) this.content.innerHTML = '';
      },
    };
  }

  /** Everything about closing but the picture. */
  private shut(): void {
    const callback = this.openCallback;
    this.isOpen = false;
    this.activeId = null;
    this.escapeInterceptor = null;
    this.openCallback = null;
    if (this.content.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    this.onOpenChange(false);
    callback?.();
    // The callback may have opened the next panel; only hand the mouse back if nothing did.
    if (!this.isOpen && this.relockPointerOnClose) InputManager.requestPointerLock();
  }
}

export const PanelManager = new PanelManagerImpl();
