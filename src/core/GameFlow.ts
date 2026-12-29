import type { Engine } from './Engine';
import { ShipInteriorScene } from '../ship/ShipInteriorScene';
import { UIManager } from '../ui/UIManager';
import { gameState } from './GameState';
import { SaveSystem } from './SaveSystem';
import { mark, timedAsync } from './perfMarks';
import { BackgroundPrep } from './BackgroundPrep';
import { inSteps, PACE } from './prepare';
import { beatFromSave, LEVEL_STARTS, levelOf, reached } from '../ship/wake/beats';
import type { Beat } from '../ship/wake/beats';
import { WakeDirector } from '../ship/wake/WakeDirector';
import type { AwayShot } from '../ship/wake/WakeDirector';
import { Orion } from '../ship/orion/Orion';
import type { OutsideScene } from '../ship/outside/OutsideScene';
// Its styles come with the page's own, though its code comes later: a style sheet that fails to load on the way
// is not asked for again, and the crossing would have a display nobody could read.
import '../ship/eva/eva.css';
import { EndCard } from '../ui/EndCard';
import { StoryCard } from '../ui/StoryCard';
import { t } from '../content/strings';
import { OPENING } from '../content/tuning';
import { bus } from './EventBus';
import { PauseMenu } from '../ui/PauseMenu';
import { LevelCard } from '../ui/LevelCard';
import type { LevelCardEvent } from '../ui/LevelCard';
import { ZoneBeds } from '../audio/zoneBeds';
import { EngineSounds } from '../audio/engineSound';
import { LevelsReached } from './LevelsReached';

const BOX_UP_MS = 500;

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
const outsideLoadingProgress = stagedProgress('Starting the engines');

/** Scenes outside that come on by a cut, not from under the black: the way in to each is over the screen already. */
const CUT: ReadonlySet<AwayShot> = new Set(['adrift', 'graveyard', 'jump']);
/** The beats from which the outside will be wanted soon, for a game that did not begin with the opening. */
const outsideSoon = (beat: Beat): boolean => beat === 'coffee' || reached(beat, 'doorB');

/**
 * Scene-level states of a playthrough (DECISIONS D-44, D-64): the opening after the title's black hole, the
 * Wren, the outside, and the end card. Everything aboard the Wren is one state, and so are the wreck and the
 * Anchorage, which are rooms of the same scene; its beats are the ship's own, in ship/wake and ship/story.
 *
 * Whatever is seen from outside is one scene too (ship/outside), made for the opening and then put aside
 * whole, as the ship is while the outside is on the screen: neither is built twice. One transition runs at a
 * time, and only along EDGES, so a double click or a stale callback can't start a second or out-of-place one.
 */
export type FlowState = 'boot' | 'opening' | 'ship' | 'away' | 'endcard';

const EDGES: Record<FlowState, FlowState[]> = {
  boot: ['opening', 'ship'],
  opening: ['ship'],
  // ship → ship is "Restart from checkpoint" in the pause menu, and so is away → ship from a crossing.
  ship: ['ship', 'away', 'endcard'],
  away: ['ship'],
  // The end card leaves by reloading the page onto the title.
  endcard: [],
};

export class GameFlow {
  private engine: Engine;
  private shipScene: ShipInteriorScene | null = null;
  /** The Wren, preparing itself behind the opening; consumed at the handover. */
  private shipPrep: BackgroundPrep<ShipInteriorScene> | null = null;
  /** The opening ended (a held skip) while it was still being uncovered; start() goes aboard once that is done. */
  private openingEndedEarly = false;
  /** Plays the beats aboard (ship/wake). Public so the tools in tools/ can read it through __DEBUG__. */
  director: WakeDirector | null = null;
  /** The levels' title cards and the ship's background sound: made and removed with the director. Public for the tools, like it. */
  levelCard: LevelCard | null = null;
  beds: ZoneBeds | null = null;
  engineSounds: EngineSounds | null = null;

  state: FlowState = 'boot';
  private busy = false;

  /** The outside, once it is made: on the screen, or aside. Public for the tools. */
  outside: OutsideScene | null = null;
  /** The same, being made while the player is aboard. */
  private outsidePrep: Promise<BackgroundPrep<OutsideScene>> | null = null;

  constructor(engine: Engine) {
    this.engine = engine;
    bus.on('wake:beat', (beat: Beat) => {
      // The title's level select offers every level reached in any run (LevelsReached).
      LevelsReached.mark(levelOf(beat));
      if (outsideSoon(beat)) this.prepareOutside().catch(() => {});
    });
    // The Bridge's lock is worked on with its panel up, and no frame of the game drawn: whatever is made ready
    // then costs none.
    bus.on('wake:box', (board: 'A' | 'B') => {
      if (board === 'B') setTimeout(() => void this.prepareOutside().catch(() => {}), BOX_UP_MS);
    });
  }

  /** The outside, made ready behind whatever is on the screen. */
  private async prepareOutside(): Promise<{ scene: OutsideScene; prep: BackgroundPrep<OutsideScene> | null }> {
    if (this.outside) return { scene: this.outside, prep: null };
    this.outsidePrep ??= import('../ship/outside/OutsideScene').then(({ OutsideScene }) => new BackgroundPrep(this.engine, new OutsideScene(), PACE.background));
    // One that could not load is not kept: the next to need it asks again.
    this.outsidePrep.then((prep) => prep.done).then((scene) => (this.outside = scene), () => (this.outsidePrep = null));
    const prep = await this.outsidePrep;
    return { scene: prep.scene, prep };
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
      // Whoever has switched to another window meanwhile comes back to a menu, as at any other time
      // (boot.ts, blur): during the change of scene there was none to open.
      if (this.state === to && !document.hasFocus()) PauseMenu.request();
    }
  }

  isTransitioning(): boolean {
    return this.busy;
  }

  // ------------------------------------------------------------------ boot

  /**
   * While the title screen waits for a click: start the downloads the next scene needs, whichever
   * button it is (the Wren follows New game and Continue alike; the opening only New game). Only
   * fetching, parsing and off-thread decoding: nothing here draws, compiles or paints, so the title
   * stays responsive. Asset prep that does (building the room) waits for the click.
   */
  prefetchWhileTitleWaits(likely: 'continue' | 'newGame'): void {
    // One after the other, in the order the likely click needs them: on a slow connection, fetching
    // both at once delayed the opening's first frame by the Wren's downloads (5.9 s at 10 Mbps).
    const opening = () => import('../ship/outside/OutsideScene').then((m) => m.preloadOutside());
    const ship = () => ShipInteriorScene.preload();
    const [first, second] = likely === 'continue' ? [ship, opening] : [opening, ship];
    void first()
      .catch(() => {})
      .then(second)
      .catch(() => {});
  }

  /**
   * A new game plays the opening and begins at the table in the Commons; a saved one resumes aboard at its
   * last checkpoint. `at` is for the level select and the tools in tools/ (?beat=): straight aboard at that beat.
   */
  async start(at: Beat | null = null): Promise<void> {
    if (this.state !== 'boot') return;
    const beat = at ?? beatFromSave((f) => gameState.hasFlag(f));
    if (beat) {
      await this.go('ship', () => this.boardAt(beat));
      return;
    }
    let loaded = true;
    await this.go('opening', async () => {
      loaded = await this.open();
    });
    // If the opening's code failed to load, go straight to the ship so the screen isn't left black. The
    // same if it was skipped while it was still being uncovered: the skip is offered from its first frame,
    // and a transition asked for during another is refused.
    if (!loaded || this.openingEndedEarly) await this.go('ship', () => this.aboardAfterOpening());
  }

  /**
   * Fresh game: the opening first. It is the cheapest scene to build, so the first frame appears sooner.
   * Returns false if its code failed to load.
   */
  private async open(): Promise<boolean> {
    let scene: OutsideScene;
    try {
      const { OutsideScene } = await import('../ship/outside/OutsideScene');
      scene = new OutsideScene();
    } catch {
      return false;
    }
    // The opening goes up first: one hull, two starfields and a handful of programs, about a second
    // behind the loading bar. The Wren then prepares itself while it plays: its build (geometry
    // and painted textures) in pieces of a few milliseconds that fit between the opening's frames
    // (Pacer.pause), then its GPU work (programs, uploads, first draws), paced to stay inside them too
    // (prepare.ts). The first time this overlapped the opening, all of the Wren's programs were compiled at
    // once and froze it for ~11 s; that is what the pacing prevents (docs/PERF_LOG.md, 2026-09-28).
    // Whatever is left when the opening ends finishes behind the handover's loading bar.
    //
    // First a line, cut to on the black that New game leaves: the scene is built behind it.
    const when = StoryCard.cut(t('pro.when'));
    const read = when.shown(OPENING.WHEN);
    try {
      UIManager.cutToBlack();
      scene.opens = true;
      await this.engine.setScene(() => scene, { onProgress: outsideLoadingProgress });
    } catch (err) {
      when.drop();
      throw err;
    }
    this.outside = scene;
    // The last of the opening is held, the hole still coming, until there is a ship to be aboard.
    scene.until = () => this.shipPrep?.finished ?? true;
    this.engine.start();
    // The black is the line's own from here: under it the shot's first frames are drawn.
    UIManager.cutFromBlack();
    await read;
    mark('intro:uncovered');
    void scene.play().then(() => {
      if (this.busy) this.openingEndedEarly = true;
      else void this.go('ship', () => this.aboardAfterOpening());
    });
    await when.go();
    this.shipPrep = new BackgroundPrep(this.engine, this.newShip(), PACE.playing);
    return true;
  }

  /** The opening's end: a cut, to the Commons, and the player on their feet in it. */
  private async aboardAfterOpening(): Promise<void> {
    const prep = this.shipPrep;
    this.shipPrep = null;
    UIManager.cutToBlack();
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
        // Preparation failed (a kit fetch died behind the opening): fall through to the direct build,
        // which surfaces its own failure the same way.
        scene = null;
      }
    }
    this.shipScene = scene ?? this.newShip();
    await this.engine.setScene(() => this.shipScene!, { prepared: scene !== null, keep: this.outside !== null, onProgress: shipLoadingProgress });
    this.outside?.strikeSet();
    this.engine.start();
    // Still behind the cover: the puzzle panels' first draw (WakeDirector.warmPanels).
    await this.director!.warmPanels('coffee');
    this.director!.begin('coffee');
    UIManager.cutFromBlack();
    mark('ship:playable');
  }

  /**
   * A new Wren, with its director made as soon as the room is built: what the director draws (the crew,
   * ORION, what is outside the glass) is then compiled with the room, behind the same cover.
   */
  private newShip(): ShipInteriorScene {
    const scene = new ShipInteriorScene();
    scene.onBuilt = async (pause) => {
      this.leaveShip();
      const nav = Orion.nav();
      await pause();
      const director = new WakeDirector(scene, { away: (shot, back, up) => this.away(shot, back, up), finish: () => void this.go('endcard', () => this.theEnd()) }, nav);
      this.director = director;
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
      await director.prepare(pause);
      await pause();
      await inSteps(director.orion.warm(), pause);
    };
    return scene;
  }

  /** What ran with a ship that is going: the director, the level cards, the background sound. */
  private leaveShip(): void {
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
   * Out of the ship's rooms, for one of the scenes seen from outside, and back into them. The rooms are put
   * aside whole meanwhile. `up` runs as the outside is first on the screen, for whatever the caller has over
   * it; `back` once it has gone again, under the black, before the rooms are seen: told whether it was seen
   * to its end or skipped, and waited for. Settles when they are.
   */
  private async away(shot: AwayShot, back: (whole: boolean) => void | Promise<void>, up?: () => void): Promise<void> {
    const from = this.shipScene;
    let scene: OutsideScene | null = null;
    const went = await this.go('away', async () => {
      const ready = this.prepareOutside();
      let made = this.outside !== null;
      void ready.then(({ prep }) => (made ||= prep?.finished ?? true), () => {});
      await Promise.resolve();
      const cut = CUT.has(shot) && made;
      if (!cut) await UIManager.fadeToBlack();
      const { scene: outside, prep } = await ready;
      made = prep?.finished ?? true;
      if (prep && !made) {
        // Reached before it was ready: the rest of it at full pace, behind the loading bar.
        UIManager.showLoading();
        prep.pacer.pace = PACE.loading;
        prep.onProgress = outsideLoadingProgress;
        outsideLoadingProgress(prep.fraction, prep.stage);
      }
      if (prep) await prep.done;
      this.outside = scene = outside;
      this.outsidePrep = null;
      outside.cue(shot);
      await this.engine.setScene(() => outside, { prepared: true, quiet: made, keep: true });
      this.beds?.rest();
      this.engineSounds?.rest();
      this.director?.vent(false);
      up?.();
      if (!cut) void UIManager.fadeFromBlack();
    });
    if (!went || !scene) {
      // Nothing to see out there after all: the story goes on without it.
      up?.();
      await back(false);
      return;
    }
    const outside = scene as OutsideScene;
    const whole = await outside.play();
    await this.go('ship', async () => {
      await UIManager.fadeToBlack();
      UIManager.showLetterbox(false);
      await back(whole);
      await this.engine.setScene(() => from!, { prepared: true, quiet: true, keep: true, onProgress: shipLoadingProgress });
      outside.strikeSet();
      await UIManager.fadeFromBlack();
    });
  }

  /** The end card, on black. The save goes: Continue must not reopen a finished game. */
  private async theEnd(): Promise<void> {
    await UIManager.fadeToBlack();
    SaveSystem.clear();
    UIManager.showLetterbox(false);
    this.beds?.rest();
    this.engineSounds?.rest();
    this.director?.vent(false);
    // The card is its own black: the cover comes off it.
    EndCard.show();
    this.engine.setPaused(true);
    await UIManager.fadeFromBlack();
  }

  /** Straight aboard at a beat: Continue, a restart from the checkpoint, the level select, and the tools' ?beat=. `at` may be asked for once the screen is covered. */
  private async boardAt(at: Beat | (() => Beat)): Promise<void> {
    await UIManager.fadeToBlack();
    const beat = typeof at === 'function' ? at() : at;
    // Begun again from a crossing: the rooms it left aside go, as new ones are built, and the outside is kept.
    const old = this.shipScene;
    const outside = this.outside !== null && this.engine.getCurrentScene() === this.outside;
    this.shipScene = this.newShip();
    if (outside && old) {
      this.leaveShip();
      this.engine.dropAside(old);
    }
    await this.engine.setScene(() => this.shipScene!, { keep: outside, onProgress: shipLoadingProgress, onReady: () => this.fitShipToMachine(this.shipScene!) });
    if (outside) this.outside!.strikeSet();
    this.engine.start();
    await this.director!.warmPanels(beat);
    this.director!.begin(beat);
    await UIManager.fadeFromBlack();
    mark('ship:playable');
    // Boarding where one of the first levels starts (Continue, a restart, the title's level select): its
    // title card. The first comes after the wake, and the later chapters put up their own.
    const level = levelOf(beat);
    if ((level === 2 || level === 3 || level === 4) && beat === LEVEL_STARTS[level]) bus.emit<LevelCardEvent>('level:card', { kind: 'start', level });
  }

  /**
   * The start-up benchmark on the prepared Wren, behind the handover's cover or the loading bar: a few
   * hidden frames decide whether this machine keeps the guessed tier. If that leaves it on Performance
   * with a room built for more (the tier can have gone down while the room was built behind the opening,
   * too), the room's lights, and so every program, change, and it is warmed again before it is shown.
   */
  private async fitShipToMachine(scene: ShipInteriorScene): Promise<void> {
    const tier = await timedAsync('ship:benchmark', () => this.engine.benchmarkScene(scene));
    const lower = tier === 'low' && !scene.lowered;
    if (lower || this.engine.outOfDate(scene)) {
      UIManager.showLoading();
      const pacer = this.engine.newPacer(PACE.loading);
      if (lower) for (const _step of scene.adaptToTier(tier, true)) await pacer.tick();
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
    // The save is read once the screen is covered: until then the scene goes on, and whatever happened under the
    // fade would be put down to the player's record as it was at the checkpoint.
    await this.go('ship', () =>
      this.boardAt(() => {
        SaveSystem.load();
        return saved() ?? beat;
      }),
    );
  }

  canRestartCheckpoint(): boolean {
    return (this.state === 'ship' || this.state === 'away') && !this.busy;
  }
}
