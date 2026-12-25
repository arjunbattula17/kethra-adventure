import type { Engine } from './Engine';
import { ShipInteriorScene } from '../ship/ShipInteriorScene';
import { UIManager } from '../ui/UIManager';
import { gameState } from './GameState';
import { SaveSystem } from './SaveSystem';
import { mark, timedAsync } from './perfMarks';
import { BackgroundPrep } from './BackgroundPrep';
import { inSteps, PACE } from './prepare';
import { beatFromSave, LEVEL_STARTS, levelOf } from '../ship/wake/beats';
import type { Beat } from '../ship/wake/beats';
import { WakeDirector } from '../ship/wake/WakeDirector';
import { Orion } from '../ship/orion/Orion';
import type { WakeOutroScene } from '../ship/WakeOutroScene';
import type { ApproachScene } from '../ship/approach/ApproachScene';
// Its styles come with the page's own, though its code comes later: a style sheet that fails to load on the way
// is not asked for again, and the flight would have a display nobody could read.
import '../ship/approach/approach.css';
import { EndCard } from '../ui/EndCard';
import { bus } from './EventBus';
import { IdleWatch } from './IdleWatch';
import { ENDINGS } from '../content/tuning';
import { t } from '../content/strings';
import type { StringKey } from '../content/strings';
import { chooseEnding, performanceFor, shipStatus, smoothAllowance } from '../ship/wake/performance';
import { AFT_CHECKS, aftChecked } from '../ship/wake/beats';
import type { EndingId } from '../ship/wake/performance';
import { coachShowing } from '../ui/CoachMark';
import { PanelManager } from '../ui/PanelManager';
import { PauseMenu } from '../ui/PauseMenu';
import { GuideTrail } from '../ui/GuideTrail';
import { LevelCard } from '../ui/LevelCard';
import type { LevelCardEvent } from '../ui/LevelCard';
import { ZoneBeds } from '../audio/zoneBeds';
import { EngineSounds } from '../audio/engineSound';
import { LevelsReached } from './LevelsReached';

/** How long after a lock's box is opened the scene behind its door begins to be made ready: the panel's own entrance comes first. */
const BOX_UP_MS = 500;
/** How long before the idle ending the last shot is made ready for it. */
const IDLE_LEAD_SECONDS = 60;

/** A scene's preparation stages, each with its share of the loading bar and what the bar says. */
const STAGES = {
  build: { from: 0, to: 0.35, what: '' },
  compile: { from: 0.35, to: 0.75, what: 'Preparing materials' },
  upload: { from: 0.75, to: 0.88, what: 'Loading textures onto the graphics card' },
  draw: { from: 0.88, to: 1, what: 'Warming up the graphics card' },
} as const;
type Stage = keyof typeof STAGES;

/**
 * Loading-bar progress through a scene's preparation: each stage's real progress on its share of the
 * bar, which runs from `from` to `to`; `building` names the first stage ("Waking the Wren").
 */
function stagedProgress(building: string, from = 0.05, to = 0.97): (fraction: number, stage: Stage) => void {
  return (fraction, stage) => {
    const s = STAGES[stage];
    UIManager.setLoadingProgress(from + (to - from) * (s.from + (s.to - s.from) * fraction), stage === 'build' ? building : s.what);
  };
}
const shipLoadingProgress = stagedProgress('Waking the Wren');
const flightLoadingProgress = stagedProgress('Warming the engines');
const outroLoadingProgress = stagedProgress('Waking the Wren');

/**
 * Scene-level states of a playthrough (DECISIONS D-44): the cinematic after the title's black hole,
 * the Wren, the flight to Kethra, the pull-out to the whole ship, and the end card. Everything aboard
 * the Wren is one state; its beats (waking, the puzzles, the doors) are the ship's own, in ship/wake.
 * The flight (D-59) leaves from aboard and comes back there: the ship is put aside whole meanwhile.
 * One transition runs at a time, and only along EDGES, so a double click or a stale callback can't
 * start a second or out-of-place transition.
 */
export type FlowState = 'boot' | 'intro' | 'ship' | 'flight' | 'outro' | 'endcard';

const EDGES: Record<FlowState, FlowState[]> = {
  boot: ['intro', 'ship'],
  intro: ['ship'],
  // ship → ship is "Restart from checkpoint" in the pause menu, and so is flight → ship before Kethra.
  ship: ['ship', 'flight', 'outro'],
  flight: ['ship'],
  outro: ['endcard'],
  // The end card leaves by reloading the page onto the title.
  endcard: [],
};

export class GameFlow {
  private engine: Engine;
  private shipScene: ShipInteriorScene | null = null;
  /** The Wren, preparing itself behind the intro cinematic; consumed at the handover. */
  private shipPrep: BackgroundPrep<ShipInteriorScene> | null = null;
  /** The opening ended (a held skip) while it was still being uncovered; start() goes aboard once that is done. */
  private introEndedEarly = false;
  /** Plays the beats aboard (ship/wake). Public so the tools in tools/ can read it through __DEBUG__. */
  director: WakeDirector | null = null;
  /** The levels' title cards and the ship's background sound: made and removed with the director. Public for the tools, like it. */
  levelCard: LevelCard | null = null;
  beds: ZoneBeds | null = null;
  engineSounds: EngineSounds | null = null;
  /** ORION's walking frame (ship/orion): made and removed with the director, and public for the tools like it. */
  orion: Orion | null = null;

  state: FlowState = 'boot';
  private busy = false;

  /** The flight to Kethra, preparing itself while the player works on the lock of its door. */
  private flightPrep: Promise<BackgroundPrep<ApproachScene>> | null = null;

  /** The last shot, preparing itself while the player works on the Bridge's lock. */
  private outroPrep: Promise<BackgroundPrep<WakeOutroScene>> | null = null;

  /** The idle timer behind the secret ending. ?idle=10 in the address starts it at ten seconds. */
  private readonly idle = new IdleWatch(new URLSearchParams(location.search).has('idle') ? ENDINGS.IDLE_SECONDS_SHORT : ENDINGS.IDLE_SECONDS, () => void this.strand());

  constructor(engine: Engine) {
    this.engine = engine;
    let near = false;
    this.idle.watch(() => {
      const counts = this.idleCounts();
      const was = near;
      near = counts && this.idle.seconds - this.idle.elapsed < IDLE_LEAD_SECONDS;
      // Nobody is at the controls, and the room stands still: the last shot is made ready now, not under the
      // strike. Asked for once: one that does not arrive is asked for again by the strike itself.
      if (near && !was) this.prepareOutro().catch(() => {});
      return counts;
    });
    bus.on('wake:beat', (beat: Beat) => {
      // The title's level select offers every level reached in any run (LevelsReached).
      LevelsReached.mark(levelOf(beat));
      // For a save that resumes past the lock, or a lock opened before this was begun (below).
      if (beat === 'flightSeat') this.prepareFlight().catch(() => {});
      if (beat === 'pilot') this.prepareOutro().catch(() => {});
    });
    // The flight is made ready while its door's lock is worked on, and the last shot while the Bridge's is:
    // the panel is up and no frame of the game is drawn, so it costs none. The cut to either then has
    // nothing to wait for, and the doors open and the seats are taken with nothing else going on.
    bus.on('wake:box', (board: 'A' | 'B') => {
      const prepare = () => (board === 'A' ? this.prepareFlight() : this.prepareOutro());
      setTimeout(() => void prepare().catch(() => {}), BOX_UP_MS);
    });
  }

  private prepareFlight(): Promise<BackgroundPrep<ApproachScene>> {
    this.flightPrep ??= import('../ship/approach/ApproachScene').then(({ ApproachScene }) => new BackgroundPrep(this.engine, new ApproachScene(), PACE.background));
    // One that could not load is not kept: taking the seat asks for it again.
    this.flightPrep.then((prep) => prep.done).catch(() => (this.flightPrep = null));
    return this.flightPrep;
  }

  private prepareOutro(): Promise<BackgroundPrep<WakeOutroScene>> {
    this.outroPrep ??= import('../ship/WakeOutroScene').then(({ WakeOutroScene }) => new BackgroundPrep(this.engine, new WakeOutroScene(), PACE.background));
    // As prepareFlight: one that could not load is asked for again when it is wanted.
    this.outroPrep.then((prep) => prep.done).catch(() => (this.outroPrep = null));
    return this.outroPrep;
  }

  /**
   * Whether a moment of no input counts toward the secret ending: aboard, with the game in the
   * player's hands. Not in a cinematic, not while a tutorial prompt or a coach mark waits for the
   * player, not with the pause menu or a menu opened from it up. A puzzle left open does count.
   */
  private idleCounts(): boolean {
    const director = this.director;
    if (this.state !== 'ship' || this.busy || !director || director.cinematic || director.teaching || coachShowing()) return false;
    return !PanelManager.isOpen || PanelManager.activeId === 'relink' || PanelManager.activeId === 'bypass';
  }

  /** The ending shortcuts (debug/endings.ts): the idle timer at ten seconds, or back at five minutes. */
  toggleShortIdle(): void {
    const short = this.idle.seconds !== ENDINGS.IDLE_SECONDS_SHORT;
    this.idle.seconds = short ? ENDINGS.IDLE_SECONDS_SHORT : ENDINGS.IDLE_SECONDS;
    this.idle.touch();
    UIManager.toast(short ? t('debug.idle.short', { n: String(ENDINGS.IDLE_SECONDS_SHORT) }) : t('debug.idle.normal', { n: String(ENDINGS.IDLE_SECONDS / 60) }));
  }

  /**
   * The ending shortcuts: plays `ending` from where the game stands, with a performance record that
   * earns it. Aboard and in the player's hands only (not during a cinematic or a scene change).
   */
  jumpToEnding(ending: EndingId): void {
    if (this.state !== 'ship' || this.busy || !this.director || this.director.cinematic) return;
    gameState.data.performance = performanceFor(ending);
    if (ending === 'stranded') void this.strand();
    else this.director.toHelm();
  }

  /**
   * Runs one transition to `to` if none is running and the edge exists. Returns whether it ran.
   * All scene changes go through here.
   */
  private async go(to: FlowState, body: () => Promise<void>): Promise<boolean> {
    if (this.busy) {
      console.warn(`[flow] ignored ${this.state} → ${to}: a transition is already running`);
      return false;
    }
    if (!EDGES[this.state].includes(to)) {
      console.warn(`[flow] ignored ${this.state} → ${to}: not a transition from here`);
      return false;
    }
    this.busy = true;
    try {
      await body();
      this.state = to;
      return true;
    } catch (err) {
      // Something stopped a scene change partway, usually behind the black cover: a scene that
      // couldn't build (a file that failed every retry), or a GPU that went away. Say so plainly and
      // offer a reload rather than leaving a black screen.
      console.error(`[flow] ${this.state} → ${to} failed`, err);
      UIManager.showLoadFailure();
      return false;
    } finally {
      this.busy = false;
      // Whoever has switched to another window meanwhile comes back to a menu, as at any other time (boot.ts,
      // blur): during the change of scene there was none to open. PauseMenu knows where there still is not.
      if (this.state === to && !document.hasFocus()) PauseMenu.request();
    }
  }

  isTransitioning(): boolean {
    return this.busy;
  }

  // ------------------------------------------------------------------ boot

  /**
   * While the title screen waits for a click: start the downloads the next scene needs, whichever
   * button it is (the Wren follows New game and Continue alike; the intro only New game). Only
   * fetching, parsing and off-thread decoding: nothing here draws, compiles or paints, so the title
   * stays responsive. Asset prep that does (building the room) waits for the click.
   */
  prefetchWhileTitleWaits(likely: 'continue' | 'newGame'): void {
    // One after the other, in the order the likely click needs them: on a slow connection, fetching
    // both at once delayed the intro's first frame by the Wren's downloads (5.9 s at 10 Mbps).
    const intro = () => import('../galaxy/IntroScene').then((m) => m.preloadIntro());
    const ship = () => ShipInteriorScene.preload();
    const [first, second] = likely === 'continue' ? [ship, intro] : [intro, ship];
    void first()
      .catch(() => {})
      .then(second)
      .catch(() => {});
  }

  /**
   * A new game plays the cinematic and wakes on the deck; a saved one resumes aboard at its last
   * checkpoint. `at` is for the tools in tools/ (?beat=): straight aboard at that beat.
   */
  async start(at: Beat | null = null): Promise<void> {
    if (this.state !== 'boot') return;
    const beat = at ?? beatFromSave((f) => gameState.hasFlag(f));
    if (beat) {
      await this.go('ship', () => this.boardAt(beat));
      return;
    }
    let introLoaded = true;
    await this.go('intro', async () => {
      introLoaded = await this.bootIntro();
    });
    // If the intro chunk failed to load, go straight to the ship so the screen isn't left black. The
    // same if the opening was skipped while it was still being uncovered: the skip is offered from
    // its first frame, and a transition asked for during another is refused.
    if (!introLoaded || this.introEndedEarly) await this.go('ship', () => this.wakeAboard());
  }

  /**
   * Fresh game: plays the intro scene first. It is the cheapest scene to build, so the first frame
   * appears sooner. Returns false if the intro chunk failed to load.
   */
  private async bootIntro(): Promise<boolean> {
    let IntroScene;
    try {
      ({ IntroScene } = await import('../galaxy/IntroScene'));
    } catch {
      return false;
    }
    const intro = new IntroScene();
    intro.onDone = () => {
      if (this.busy) this.introEndedEarly = true;
      else void this.go('ship', () => this.wakeAboard());
    };
    // The intro goes up first: one hull, two starfields and a handful of programs, about a second
    // behind the loading bar. The Wren then prepares itself while the intro plays: its build (geometry
    // and painted textures) in pieces of a few milliseconds that fit between the intro's frames
    // (Pacer.pause), then its GPU work (programs, uploads, first draws), paced to stay inside them too
    // (prepare.ts). The first time this overlapped the intro, all of the Wren's programs were compiled at
    // once and froze it for ~11 s; that is what the pacing prevents (docs/PERF_LOG.md, 2026-09-28).
    // Whatever is left when the intro ends finishes behind the handover's loading bar.
    void UIManager.fadeToBlack();
    await this.engine.setScene(() => intro, { onProgress: stagedProgress('Starting the engines') });
    this.engine.start();
    mark('intro:uncovered');
    await UIManager.fadeFromBlack();
    this.shipPrep = new BackgroundPrep(this.engine, this.newShip(), PACE.playing);
    return true;
  }

  /** The intro-to-interior handover: the ship, built behind the intro, comes up as the player wakes. */
  private async wakeAboard(): Promise<void> {
    const prep = this.shipPrep;
    this.shipPrep = null;
    await UIManager.fadeToBlack();
    let scene: ShipInteriorScene | null = null;
    if (prep) {
      if (!prep.finished) {
        // Skipped early, or a slow machine: finish at full pace, with the bar picking up where the
        // preparation has got to.
        UIManager.showLoading();
        prep.pacer.pace = PACE.loading;
        prep.onProgress = shipLoadingProgress;
        shipLoadingProgress(prep.fraction, prep.stage);
      }
      try {
        scene = await prep.done;
        await this.fitShipToMachine(scene);
      } catch {
        // Preparation failed (a kit fetch died mid-intro) — fall through to the direct build,
        // which surfaces its own failure the same way the pre-preload boot did.
        scene = null;
      }
    }
    this.shipScene = scene ?? this.newShip();
    await this.engine.setScene(() => this.shipScene!, { prepared: scene !== null, onProgress: shipLoadingProgress });
    this.engine.start();
    // The intro left its letterbox up, and waking on the deck is the cinematic that uses it next.
    // Still behind the cover: the puzzle panels' first draw (WakeDirector.warmPanels).
    await this.director!.warmPanels('wake');
    this.director!.begin('wake');
    this.orion!.begin();
    await UIManager.fadeFromBlack();
    mark('ship:playable');
  }

  /**
   * A new Wren, with its director made as soon as the room is built: what the director draws (the
   * arrow, the rocks outside) is then compiled with the room, behind the same cover.
   */
  private newShip(): ShipInteriorScene {
    const scene = new ShipInteriorScene();
    scene.onBuilt = async (pause) => {
      this.leaveShip();
      const trailNav = GuideTrail.nav();
      await pause();
      this.director = new WakeDirector(scene, {
        onHelm: () => void this.go('outro', () => this.pullOut()),
        onFlight: (line) =>
          void this.go('flight', () => this.takeOff(line)),
      }, trailNav);
      this.levelCard = new LevelCard();
      const beds = new ZoneBeds();
      this.beds = beds;
      const engines = new EngineSounds(scene.ship.engines);
      this.engineSounds = engines;
      scene.addFrameHook((_elapsed, dt) => {
        beds.update(scene.sight.here, scene.power.stage === 'full', dt);
        engines.update(scene.camera, scene.sight.here);
      });
      await pause();
      await this.director.prepare();
      await pause();
      const orionNav = Orion.nav();
      await pause();
      const orion = new Orion(scene, this.director, this.levelCard, () => this.state !== 'ship' || this.busy, orionNav);
      this.orion = orion;
      await inSteps(orion.warm(), pause);
    };
    return scene;
  }

  /** What ran with a ship that is going: ORION's walking frame, the director, the level cards, the background sound. */
  private leaveShip(): void {
    this.orion?.dispose();
    this.orion = null;
    this.director?.dispose();
    this.director = null;
    this.levelCard?.dispose();
    this.levelCard = null;
    this.beds?.dispose();
    this.beds = null;
    this.engineSounds?.dispose();
    this.engineSounds = null;
  }

  /**
   * From the flight seat to the ship's outside, to fly it to Kethra (ship/approach). The rooms aboard are
   * put aside whole, and land() comes back to them. `line` is what ORION says as it begins.
   */
  private async takeOff(line: StringKey): Promise<void> {
    const ready = this.prepareFlight();
    let finished = false;
    void ready.then((prep) => (finished = prep.finished), () => {});
    await UIManager.fadeToBlack();
    // The seat was reached before it was ready, or before its code has come down: the rest at full pace,
    // behind the loading bar.
    if (!finished) UIManager.showLoading();
    const prep = await ready;
    if (!finished) {
      prep.pacer.pace = PACE.loading;
      prep.onProgress = flightLoadingProgress;
      flightLoadingProgress(prep.fraction, prep.stage);
    }
    const flight = await prep.done;
    this.flightPrep = null;
    flight.line = line;
    flight.onReached = () => this.director?.kethraReached();
    flight.onDone = () => void this.go('ship', () => this.land());
    await this.engine.setScene(() => flight, { prepared: true, quiet: finished, keep: true });
    await UIManager.fadeFromBlack();
  }

  /** Kethra reached: back aboard, in the flight seat, with the ship as it was left. */
  private async land(): Promise<void> {
    await UIManager.fadeToBlack();
    await this.engine.setScene(() => this.shipScene!, { prepared: true, quiet: true, onProgress: shipLoadingProgress });
    void this.director!.landed();
    await UIManager.fadeFromBlack();
  }

  /**
   * The pull-out: the helm wakes and the view pushes out through the canopy aboard, then the cut to
   * the outside, where the camera pulls away to show the whole ship. The end card follows the shot.
   */
  private async pullOut(): Promise<void> {
    const ending = chooseEnding(gameState.data.performance, false, this.smoothMistakes());
    const ready = this.prepareOutro();
    const sky = ready
      .then((prep) => prep.done)
      .then((outro) => {
        outro.stage(ending, shipStatus(ending, gameState.data.performance, ENDINGS.ROUGH_MISTAKES));
        return outro.heavens();
      });
    // Whatever stops it being ready is the cut's to report, not the sky's.
    sky.catch(() => {});
    await this.director?.helmWakes(ending, sky);
    await this.cutToOutro(ready, ending);
  }

  /** How much of the aft check this run did (ship/wake/beats.ts, AFT_CHECKS). */
  private aftDone(): number {
    return aftChecked((flag) => gameState.hasFlag(flag));
  }

  /** The mistakes Smooth Ride allows this run: one more with all of the aft checked. */
  private smoothMistakes(): number {
    return smoothAllowance(ENDINGS.SMOOTH_MAX_MISTAKES, this.aftDone() === AFT_CHECKS.length, ENDINGS.AFT_CHECK_FORGIVES);
  }

  /**
   * The secret ending: no input at all for the idle time (IdleWatch), from anywhere aboard. The
   * asteroid strike plays in the ship, then the same last shot as every ending, staged dark and adrift.
   */
  private strand(): Promise<boolean> {
    return this.go('outro', async () => {
      const ready = this.prepareOutro();
      let prep: BackgroundPrep<WakeOutroScene> | null = null;
      void ready.then((made) => (prep = made), () => {});
      await this.director?.strike();
      await UIManager.fadeToBlack();
      // Struck before the Bridge was open, the last shot may still be in the making: the rest at full pace, behind the loading bar.
      const waiting = !(prep as BackgroundPrep<WakeOutroScene> | null)?.finished;
      if (waiting) UIManager.showLoading();
      await this.cutToOutro(ready, chooseEnding(gameState.data.performance, true, this.smoothMistakes()), waiting);
      await UIManager.fadeFromBlack();
    });
  }

  /** The cut to the outside, with the last shot staged for `ending`; `behindBar` if a loading bar is up over it. The end screen follows the shot. */
  private async cutToOutro(ready: Promise<BackgroundPrep<WakeOutroScene>>, ending: EndingId, behindBar = false): Promise<void> {
    const prep = await ready;
    // The player is waiting on it now, if it is not done: at the pace a cinematic allows, unless none is on screen.
    prep.pacer.pace = behindBar ? PACE.loading : PACE.playing;
    if (behindBar) {
      prep.onProgress = outroLoadingProgress;
      outroLoadingProgress(prep.fraction, prep.stage);
    }
    const outro = await prep.done;
    outro.stage(ending, shipStatus(ending, gameState.data.performance, ENDINGS.ROUGH_MISTAKES));
    outro.onDone = () => void this.go('endcard', () => this.showEndCard(outro, ending));
    await this.engine.setScene(() => outro, { prepared: true, quiet: !behindBar, keep: true });
    // The cut is made in the middle of a move. The ship is taken down over the seconds after it, and what
    // ran with her once the shot's first frames are drawn: none of that is seen or heard any more.
    void this.engine.dropAsideSlowly();
    setTimeout(() => this.leaveShip(), 100);
    this.shipScene = null;
  }

  /** The end screen, over the last shot. The save goes: Continue must not reopen a finished game. */
  private async showEndCard(outro: WakeOutroScene, ending: EndingId): Promise<void> {
    SaveSystem.clear();
    outro.quiet();
    UIManager.showLetterbox(false);
    EndCard.show(ending, gameState.data.performance, { done: this.aftDone(), of: AFT_CHECKS.length });
  }

  /** Straight aboard at a beat: Continue, a restart from the checkpoint, and the tools' ?beat=. `at` may be asked for once the screen is covered. */
  private async boardAt(at: Beat | (() => Beat)): Promise<void> {
    await UIManager.fadeToBlack();
    const beat = typeof at === 'function' ? at() : at;
    // Begun again from the flight: the rooms it left aside go, as new ones are built.
    this.engine.dropAside();
    this.shipScene = this.newShip();
    await this.engine.setScene(() => this.shipScene!, { onProgress: shipLoadingProgress, onReady: () => this.fitShipToMachine(this.shipScene!) });
    this.engine.start();
    await this.director!.warmPanels(beat);
    this.director!.begin(beat);
    this.orion!.begin();
    await UIManager.fadeFromBlack();
    mark('ship:playable');
    // Boarding where a level starts (Continue, a restart, the title's level select): its title card.
    // Level 1's comes from the director, after the wake.
    const level = levelOf(beat);
    if (beat !== 'wake' && beat === LEVEL_STARTS[level]) bus.emit<LevelCardEvent>('level:card', { kind: 'start', level });
  }

  /**
   * The start-up benchmark on the prepared Wren, behind the handover's cover or the loading bar: a few
   * hidden frames decide whether this machine keeps the guessed tier. If that leaves it on Performance
   * with a room built for more (the tier can have gone down while the room was built behind the opening,
   * too), the room's lights, and so every program, change, and it is warmed again before it is shown. The
   * same if shadows were switched on or off over the opening, or the graphics reset, once it was ready.
   */
  private async fitShipToMachine(scene: ShipInteriorScene): Promise<void> {
    const tier = await timedAsync('ship:benchmark', () => this.engine.benchmarkScene(scene));
    const lower = tier === 'low' && !scene.lowered;
    if (lower || this.engine.outOfDate(scene)) {
      UIManager.showLoading();
      const pacer = this.engine.newPacer(PACE.loading);
      if (lower) for (const _step of scene.adaptToTier(tier)) await pacer.tick();
      await this.engine.warmScene(scene, { onProgress: shipLoadingProgress });
    }
    // Still under 30 fps on Performance: a lower render resolution, chosen before the first frame.
    await timedAsync('ship:fitRenderScale', () => this.engine.fitRenderScale(scene));
  }

  // ------------------------------------------------------------------ checkpoints

  /** Pause menu: back to the last checkpoint, as it was saved. */
  async restartCheckpoint(): Promise<void> {
    const saved = () => beatFromSave((f) => gameState.hasFlag(f));
    const beat = saved();
    if (!beat) return;
    // The save is read once the screen is covered: until then the scene goes on, and a rock that hit the ship
    // under the fade would be put down to the player's record as it was at the checkpoint.
    await this.go('ship', () =>
      this.boardAt(() => {
        SaveSystem.load();
        return saved() ?? beat;
      }),
    );
  }

  canRestartCheckpoint(): boolean {
    return (this.state === 'ship' || this.state === 'flight') && !this.busy;
  }
}
