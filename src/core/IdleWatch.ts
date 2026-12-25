/**
 * The idle timer behind the secret ending (DECISIONS D-49): how long the player has given no input
 * at all. Any key press, click, mouse movement or turn of the wheel puts it back to zero; it only
 * counts while the game says it may (not in a cinematic, not while a tutorial prompt or a coach
 * mark is waiting, not with the game paused) and while the tab is in view and in front. It fires once.
 *
 * The count itself (`touch`, `tick`) has no imports and touches nothing of the page, so
 * tools/test-endings.mjs loads it straight into Node; `watch` is what wires it to a real page.
 */
export class IdleWatch {
  /** Seconds of nothing at all before `onIdle`. */
  seconds: number;
  private idle = 0;
  private fired = false;
  private readonly onIdle: () => void;

  constructor(seconds: number, onIdle: () => void) {
    this.seconds = seconds;
    this.onIdle = onIdle;
  }

  /** How long it has been, in seconds. */
  get elapsed(): number {
    return this.idle;
  }

  /** The player did something. */
  touch(): void {
    this.idle = 0;
  }

  /** `dt` seconds have passed; `counting` is whether they count. Paused, the count is held, not cleared. */
  tick(dt: number, counting: boolean): void {
    if (this.fired || !counting) return;
    this.idle += dt;
    if (this.idle < this.seconds) return;
    this.fired = true;
    this.onIdle();
  }

  /** Starts listening and counting on this page. `counting` is asked four times a second. */
  watch(counting: () => boolean): void {
    for (const type of ['keydown', 'pointerdown', 'mousemove', 'wheel']) window.addEventListener(type, () => this.touch(), { passive: true });
    let last = performance.now();
    setInterval(() => {
      const now = performance.now();
      // A tab that was hidden, or a machine that slept, comes back with one long gap: it does not count.
      const dt = Math.min(1, (now - last) / 1000);
      last = now;
      // Nor does time spent in another window with this one still in view: nobody is here to be idle.
      this.tick(dt, !document.hidden && document.hasFocus() && counting());
    }, 250);
  }
}
