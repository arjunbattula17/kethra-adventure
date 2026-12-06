import * as THREE from 'three';
import type { Engine } from './Engine';
import { ShipInteriorScene } from '../ship/ShipInteriorScene';
import { UIManager } from '../ui/UIManager';
import { t } from '../content/strings';
import { gameState } from './GameState';
import { InputManager } from './InputManager';
import { bus } from './EventBus';
import { SaveSystem } from './SaveSystem';
import { TutorialSequence } from '../tutorial/TutorialSequence';
import { CONSOLE_SEAT, DESK_CHART_ANCHOR, MONITOR_ANCHOR, NAV_SCREEN } from '../ship/interior/console';
import { repaintDeskMap } from '../ship/interior/consoleTextures';
import { WAVE_AFT, WAVE_FORE } from '../ship/interior/power';
import { AudioSystem } from '../audio/AudioSystem';
import type { BeltRunGame } from '../ship/beltrun/BeltRunGame';
import type { PlottedCourse } from './GameState';
import { FirstLight } from '../ship/FirstLight';
import { ConsoleGuide } from '../ship/ConsoleGuide';
import { ShipLibrary } from '../journal/shipLibrary';
import { PanelManager } from '../ui/PanelManager';
import type { GameScene } from './Engine';
import { motion, MotionScope, ease } from '../motion';
import { chartTrip } from '../galaxy/planetData';
import { Chapters, CHAPTERS } from './chapters';
import { mark, timedAsync } from './perfMarks';
import { BackgroundPrep } from './BackgroundPrep';
import { GRADES, lerpGrade } from './GradeGlowPass';
import type { GradeProfile } from './GradeGlowPass';
import { PACE } from './prepare';
import type { Pace } from './prepare';

/** The levels a player travels to, with the card that names each one on arrival. */
const LEVELS: Record<string, { number: number; title: string; line: string }> = Object.fromEntries(
  CHAPTERS.filter((c) => c.id !== 'wren').map((c) => [c.id, c]),
);

/** The flag that marks each level finished: a chapter keeps an arrival from before it, never a revisit after. */
const LEVEL_DONE: Record<string, string> = { kethra: 'kethra_mechanism_solved', vessek: 'vessek_complete' };

/**
 * Longest the intro's opening shot holds for the Wren's build (IntroScene.holdOpening). On an Intel UHD
 * laptop the build takes ~2 s once its files have arrived; on a slow connection the intro starts
 * anyway, and the rest of the build shows as the odd dropped frame rather than a longer wait.
 */
const SHIP_BUILD_HOLD_MS = 4000;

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

/**
 * A level's scene: it says when the player leaves, and may show its own title on arrival (Kethra
 * does, at the end of the camera's flight down to the landing).
 */
type LevelScene = GameScene & { onDepart: (() => void) | null; namesItself?: boolean };

/**
 * A transition that failed after putting the player back where they were, with a message (a level's
 * code that wouldn't download). Any other failure leaves the player mid-transition, often on a black
 * cover, and go() shows the load-failure screen instead.
 */
class HandledFailure extends Error {}

/**
 * Scene-level states of a playthrough. One transition runs at a time, and only along EDGES, so a
 * double click or a stale callback can't start a second or out-of-place transition.
 */
export type FlowState = 'boot' | 'intro' | 'wren' | 'beltrun' | 'kethra' | 'vessek' | 'ending';

const EDGES: Record<FlowState, FlowState[]> = {
  boot: ['intro', 'wren', 'beltrun'],
  intro: ['wren'],
  wren: ['beltrun', 'kethra', 'vessek', 'ending'],
  // Belt Run is played aboard, at the console: the scene stays the Wren throughout.
  beltrun: ['wren'],
  kethra: ['wren', 'kethra'],
  vessek: ['wren', 'vessek'],
  ending: ['wren'],
};

/**
 * Whether this machine has ever finished the opening, across saves. Deliberately not part of the
 * save (a new game wipes that): it exists so the tutorial can offer its skip to a returning
 * player who starts over. try/catch because localStorage can be unavailable (privacy modes) —
 * the graceful failure is simply treating the player as new.
 */
const OPENING_SEEN_KEY = 'kethra_opening_seen_v1';
function hasSeenOpening(): boolean {
  try {
    return localStorage.getItem(OPENING_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}
/** How much of the view's width or height the console's centre screen takes while Belt Run plays. */
const SCREEN_FILL = 0.86;
/**
 * The grade while the view is on that screen. The interior's lifts its blacks, which suits a lit
 * room and turns a screenful of space grey; this keeps most of the way to the space scenes' own
 * (black stays black), eased in with the lean toward the screen and out with the lean away.
 */
const SCREEN_GRADE = lerpGrade(GRADES.interior, GRADES.space, 0.85, { ...GRADES.interior });

/**
 * Where the pilot's eye goes to look square at the console's centre screen, with the part of it
 * that can be seen (everything below the upper row's rail, NAV_SCREEN.hiddenTop) filling
 * SCREEN_FILL of the view: out along the screen's own normal from the middle of that part, as far
 * as the window's shape needs.
 */
function screenView(camera: THREE.PerspectiveCamera): { z: number; eye: number; pitch: number } {
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const seen = NAV_SCREEN.h * (1 - NAV_SCREEN.hiddenTop);
  const distance = Math.max(NAV_SCREEN.w / 2 / (SCREEN_FILL * tan * camera.aspect), seen / 2 / (SCREEN_FILL * tan));
  // The middle of the seen part is below the screen's own, measured down its tilted face.
  const down = (NAV_SCREEN.h - seen) / 2;
  // The screen leans back by its tilt, so its normal points that much above level.
  const up = -NAV_SCREEN.tilt;
  return {
    z: NAV_SCREEN.z + Math.sin(up) * down + Math.cos(up) * distance,
    eye: NAV_SCREEN.y - Math.cos(up) * down + Math.sin(up) * distance,
    pitch: -up,
  };
}

function markOpeningSeen(): void {
  try {
    localStorage.setItem(OPENING_SEEN_KEY, '1');
  } catch {
    // nothing to do — the skip offer is a convenience, not progress
  }
}

export class GameFlow {
  private engine: Engine;
  private shipScene: ShipInteriorScene | null = null;
  /** Live only during the opening. Public so the harnesses in tools/ can drive it through __DEBUG__. */
  tutorial: TutorialSequence | null = null;
  /** The Wren, preparing itself behind the intro cinematic; consumed at the handover. */
  private shipPrep: BackgroundPrep<ShipInteriorScene> | null = null;
  /**
   * Belt Run (MG1), from when it starts preparing under the tutorial until its picture has left the
   * console. Public so the harnesses in tools/ can read it through __DEBUG__.
   */
  beltRun: BeltRunGame | null = null;
  /** Settles when Belt Run is ready to boot: false if it could not be loaded or built. */
  private beltRunReady: Promise<boolean> | null = null;
  /** How hard Belt Run's preparation works: frugal under the tutorial, more once the player waits on it. */
  private beltRunPace: Pace = PACE.background;
  /** How far the grade has gone from the interior's (0) to the console screen's (1); see SCREEN_GRADE. */
  private screenGrade = 0;
  private readonly gradeNow: GradeProfile = { ...GRADES.interior };
  /** The markers pointing at the navigation console between MG1 and the first departure. */
  private consoleGuide: ConsoleGuide | null = null;

  /** The save as it stood when the player entered the current level: "Restart this level" returns here. */
  private levelSnapshot: { planetId: string; json: string } | null = null;

  state: FlowState = 'boot';
  private busy = false;
  /**
   * How the last transition that did not complete ended: 'handled' when its body put the player
   * back somewhere playable (HandledFailure), 'shown' when go() put up the failure screen instead.
   */
  private lastFailure: 'handled' | 'shown' | null = null;
  /** Waits run on the game clock, so they pause with the game. */
  private fx = new MotionScope('game');

  constructor(engine: Engine) {
    this.engine = engine;
    bus.on('galaxy:travel_to', (planetId: string) => void this.travelToPlanet(planetId));
    // Long-range comms is the last repair the Anchorage's alloy pays for, and the one that lets the
    // ledger go home: repairing it is what opens the ending.
    bus.on('ship:repaired', (key: string) => {
      // Use the ui clock: the repair panel has the game paused when this fires.
      if (key === 'communications' && gameState.hasFlag('vessek_alloy_given')) motion.ui.after(0.9, () => this.offerTransmit());
    });
    bus.on('ui:transmit', () => this.requestTransmit());
    // The Deep Scanner's repair is what extends the chart: after Kethra, the next world resolves.
    // Without this the repair changed nothing the player could see, and level 2 ended in a dead end.
    bus.on('ship:repaired', (key: string) => {
      if (key !== 'scanner' || gameState.data.planetsUnlocked.includes('vessek')) return;
      gameState.data.planetsUnlocked.push('vessek');
      UIManager.toast(t('toast.scanner.resolved'));
      gameState.setObjective(t('objective.afterScanner'));
    });
    for (const event of ['ship:repaired', 'level:up', 'log:unlocked', 'clue:added']) {
      bus.on(event, () => SaveSystem.save());
    }
  }

  /**
   * Runs one transition to `to` if none is running and the edge exists. Returns whether it ran.
   * All scene changes go through here.
   */
  private async go(to: FlowState, body: () => Promise<void>, force = false): Promise<boolean> {
    if (this.busy) {
      console.warn(`[flow] ignored ${this.state} → ${to}: a transition is already running`);
      return false;
    }
    if (!force && !EDGES[this.state].includes(to)) {
      console.warn(`[flow] ignored ${this.state} → ${to}: not a transition from here`);
      return false;
    }
    this.busy = true;
    this.lastFailure = null;
    try {
      await body();
      this.state = to;
      return true;
    } catch (err) {
      if (err instanceof HandledFailure) {
        // The body has already restored the player and shown an error; the state is unchanged.
        console.warn(`[flow] ${this.state} → ${to} did not complete`, err);
        this.lastFailure = 'handled';
        return false;
      }
      this.lastFailure = 'shown';
      // Anything else stopped a scene change partway, usually behind the black cover: a scene that
      // couldn't build (a file that failed every retry), or a GPU that went away. Say so plainly and
      // offer a reload rather than leaving a black screen.
      console.error(`[flow] ${this.state} → ${to} failed`, err);
      UIManager.showLoadFailure();
      return false;
    } finally {
      this.busy = false;
    }
  }

  isTransitioning(): boolean {
    return this.busy;
  }

  /**
   * For the debug harness and the tools in tools/: jump to a state through the same guarded
   * transition the game uses, skipping only the "is this an edge from here" check.
   */
  debugGo(target: 'tutorial' | 'beltrun' | 'wren' | 'kethra' | 'vessek' | 'ending'): Promise<boolean> {
    switch (target) {
      case 'tutorial':
        return this.go('wren', () => this.beginTutorialOnShip(), true);
      case 'beltrun':
        return this.go('beltrun', () => this.resumeAtConsole(), true);
      case 'wren':
        return this.go('wren', () => this.returnFromPlanet(), true);
      case 'ending':
        return this.go('ending', () => this.playEnding(), true);
      default:
        return this.go(target, () => this.enterPlanet(target), true);
    }
  }

  private wait(seconds: number): Promise<void> {
    return this.fx.wait(seconds);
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

  async start(): Promise<void> {
    if (this.state !== 'boot') return;
    const params = new URLSearchParams(location.search);
    // A save made during Belt Run has the opening flag (set as the console boots) but not
    // galaxy_revealed (set once the course is locked). On the Wren its console would stay offline
    // for good, so it resumes seated at the console. ?skipIntro sets the opening flag alone on
    // purpose, for tools.
    const midRun = gameState.hasFlag('tutorial_battle_complete') && !gameState.hasFlag('galaxy_revealed') && !params.has('skipIntro');
    if (gameState.hasFlag('tutorial_battle_complete') && !midRun) {
      // Covers players whose completed save predates the skip marker: their save already proves
      // they finished the opening, so a later "new game" should still offer the skip.
      markOpeningSeen();
      await this.go('wren', async () => {
        this.shipScene = new ShipInteriorScene();
        await this.engine.setScene(() => this.shipScene!, { onProgress: shipLoadingProgress });
        this.engine.start();
        mark('ship:playable');
      });
      void this.finishReturnToShip();
      return;
    }
    // ?skipTutorial goes straight to the console's boot, for the harnesses in tools/ that are
    // testing what comes *after* the opening and would otherwise have to drive five gated steps
    // to reach it. tools/test-tutorial-flow.mjs covers the real route. There is no player-facing
    // path here: the only way in without this parameter is the console.
    if (params.has('skipTutorial') || midRun) {
      await this.go('beltrun', () => this.resumeAtConsole());
      return;
    }
    let introLoaded = true;
    await this.go('intro', async () => {
      introLoaded = await this.bootIntro();
    });
    // If the intro chunk failed to load, go straight to the ship so the screen isn't left black.
    if (!introLoaded) await this.go('wren', () => this.beginTutorialOnShip());
  }

  /**
   * Boots straight into a level, for the chapter select: the state is already at that chapter's
   * start (Chapters.begin), and the Wren is not built first.
   */
  async startAt(planetId: 'kethra' | 'vessek'): Promise<void> {
    if (this.state !== 'boot') return;
    this.engine.start();
    // A level whose code fails to download has no ship behind it to stay on, as a failed trip does:
    // boot the Wren, which carries on from the chapter's state like any saved journey. A level that
    // fails while it builds is on the failure screen instead, and nothing is started behind it: the
    // screen and its reload stay the only thing to see and use.
    if (!(await this.go(planetId, () => this.enterPlanet(planetId), true)) && this.lastFailure === 'handled') await this.start();
  }

  /**
   * Fresh game: plays the intro scene first. It is the cheapest scene to build, so the first frame
   * appears sooner, and it pre-warms the hull Belt Run reuses. Returns false if the intro chunk
   * failed to load.
   */
  private async bootIntro(): Promise<boolean> {
    let IntroScene;
    try {
      ({ IntroScene } = await import('../galaxy/IntroScene'));
    } catch {
      return false;
    }
    const intro = new IntroScene();
    intro.onDone = () => void this.go('wren', () => this.beginTutorialOnShip());
    // The intro goes up first: one hull, two starfields and a handful of programs, about a second
    // behind the loading bar. The Wren then prepares itself while the intro plays. Its build (geometry
    // and painted textures, in pieces of up to ~200 ms) runs while the opening shot holds still
    // (IntroScene.holdOpening); its GPU work (programs, uploads, first draws) is paced to stay inside
    // the intro's frames (prepare.ts). The last time this overlapped the intro, all of the Wren's
    // programs were compiled at once and froze it for ~11 s; that is what the pacing prevents
    // (docs/PERF_LOG.md, 2026-09-28). Whatever is left when the intro ends finishes behind the
    // handover's loading bar.
    void UIManager.fadeToBlack();
    await this.engine.setScene(() => intro, { onProgress: stagedProgress('Starting the engines') });
    // The hold is in place before the first frame: the build starts only once the reveal below has
    // finished (its wipe is animated on the page's own thread), and the clock must not start first.
    let buildDone!: () => void;
    intro.holdOpening(new Promise<void>((resolve) => (buildDone = resolve)), SHIP_BUILD_HOLD_MS);
    this.engine.start();
    mark('intro:uncovered');
    await UIManager.fadeFromBlack();
    const prep = new BackgroundPrep(this.engine, new ShipInteriorScene(), PACE.playing);
    this.shipPrep = prep;
    void prep.built.then(buildDone);
    return true;
  }

  /** The intro-to-interior handover: build the ship behind a fade, then start the tutorial. */
  private async beginTutorialOnShip(): Promise<void> {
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
    this.shipScene = scene ?? new ShipInteriorScene();
    await this.engine.setScene(() => this.shipScene!, { prepared: scene !== null, onProgress: shipLoadingProgress });
    this.engine.start();
    await UIManager.fadeFromBlack();
    mark('ship:playable');
    this.tutorial = new TutorialSequence(this.shipScene, hasSeenOpening());
    this.tutorial.onComplete = () => void this.go('beltrun', () => this.beginFirstGame());
    this.tutorial.start();
    // The tutorial ends at the console, where Belt Run starts: it is made ready while the player
    // learns to walk there, so the boot has nothing to wait for.
    void this.prepareBeltRun(this.shipScene);
  }

  /**
   * The start-up benchmark on the prepared Wren, behind the handover's cover: a few hidden frames
   * decide whether this machine keeps the guessed tier. If the tier drops, the room's lights (and so
   * every program) change, and the room is warmed again before it is shown.
   */
  private async fitShipToMachine(scene: ShipInteriorScene): Promise<void> {
    const before = this.engine.getQualityTier();
    const after = await timedAsync('ship:benchmark', () => this.engine.benchmarkScene(scene));
    if (after !== before) {
      scene.adaptToTier(after);
      UIManager.showLoading();
      await this.engine.warmScene(scene, { onProgress: shipLoadingProgress });
    }
    // Still under 30 fps on Performance: a lower render resolution, chosen before the first frame.
    await timedAsync('ship:fitRenderScale', () => this.engine.fitRenderScale(scene));
  }

  // ------------------------------------------------------------------ the opening

  /**
   * The handover between the tutorial and the first game. Reached only from the console the
   * tutorial walked the player to: booting navigation is what lights its centre screen, and Belt
   * Run is what that screen then shows.
   */
  private async beginFirstGame(): Promise<void> {
    this.tutorial = null;
    const ship = this.shipScene;
    if (!ship) return;
    // Both routes here — finishing the tutorial and skipping it — count as having seen the opening.
    markOpeningSeen();

    ship.player.enabled = false;
    InputManager.exitPointerLock();
    UIManager.setLookPromptEnabled(false);
    UIManager.setCrosshairVisible(false);
    UIManager.setPrompt(null);
    gameState.setObjective('Find out where you are.');

    // The player is waiting on the game from here (a skipped tutorial leaves most of its
    // preparation still to do): finish it at the pace a cinematic allows.
    this.beltRunPace = PACE.playing;
    this.beltRun?.setPace(PACE.playing);
    const ready = this.prepareBeltRun(ship);

    // The letterbox rises while the player is guided into the pilot chair, so the sit-down reads
    // as the boot's first shot rather than a wait before it.
    UIManager.showLetterbox(true);
    await this.sitAtConsole();
    await this.wait(0.25);
    await this.bootConsole(ship, ready);
  }

  /**
   * Straight to the console with the pilot seated, and into its boot: for a save made during Belt
   * Run, and for the tools (?skipTutorial, the harness's jump). The game is made ready behind the
   * loading screen, since there was no tutorial to do it under.
   */
  private async resumeAtConsole(): Promise<void> {
    this.tutorial?.teardown();
    this.tutorial = null;
    if (!this.shipScene || this.engine.getCurrentScene() !== this.shipScene) {
      this.dropBeltRun();
      this.shipScene = new ShipInteriorScene();
      await this.engine.setScene(() => this.shipScene!, { onProgress: shipLoadingProgress });
      this.engine.start();
    }
    const ship = this.shipScene;
    InputManager.exitPointerLock();
    this.poseSeated(ship);
    UIManager.setLookPromptEnabled(false);
    UIManager.setCrosshairVisible(false);
    UIManager.setPrompt(null);
    UIManager.showLoading();
    this.beltRunPace = PACE.loading;
    this.beltRun?.setPace(PACE.loading);
    const ready = this.prepareBeltRun(ship);
    await ready;
    UIManager.hideLoading();
    UIManager.showLetterbox(true);
    await this.bootConsole(ship, ready);
  }

  /**
   * Loads Belt Run and readies it on the console of `ship`, a little per frame at beltRunPace.
   * Asked for more than once, it is the same preparation each time.
   */
  private prepareBeltRun(ship: ShipInteriorScene): Promise<boolean> {
    this.beltRunReady ??= (async () => {
      try {
        const { BeltRunGame } = await import('../ship/beltrun/BeltRunGame');
        const game = new BeltRunGame({ engine: this.engine, ship, stats: { insight: gameState.data.attributes.insight } });
        this.beltRun = game;
        await game.prepare(this.beltRunPace);
        return true;
      } catch (err) {
        // A chunk that failed to download, or a GPU that went away mid-build: bootConsole carries
        // on without the game rather than leaving the player in the chair.
        console.warn('[flow] Belt Run could not be made ready', err);
        this.beltRun?.dispose();
        this.beltRun = null;
        return false;
      }
    })();
    return this.beltRunReady;
  }

  private dropBeltRun(): void {
    this.beltRun?.dispose();
    this.beltRun = null;
    this.beltRunReady = null;
  }

  /**
   * The console's boot, with the pilot seated: power comes up along the deck to the helm, the centre
   * screen lights with the scan, the view leans in until the screen fills it, and Belt Run takes
   * over on that screen. Returns once the player has the ship.
   */
  private async bootConsole(ship: ShipInteriorScene, ready: Promise<boolean>): Promise<void> {
    // Set as the boot begins: a save made from here on resumes at the console (start()). The flag
    // also offers the desk's "Access Navigation Console", but not to a pilot who is seated: the
    // room only looks for things to interact with while the player can move.
    gameState.setFlag('tutorial_battle_complete');
    UIManager.showCaption(t('boot.caption.online'), 2600);
    if (ship.power.stage === 'emergency') {
      // Past the helm by a couple of metres, so the console's own lights have switched by the end.
      this.fx.tween({
        duration: motion.reduced ? 0.01 : 1.8,
        ease: ease.linear,
        update: (k) => ship.power.setWave(THREE.MathUtils.lerp(WAVE_AFT, WAVE_FORE - 2.5, k), 'emergency', 'navigation'),
        done: () => ship.power.apply('navigation'),
      });
    }
    const [ok] = await Promise.all([ready, this.wait(2.5)]);
    UIManager.clearCaption();
    const game = this.beltRun;
    if (!ok || !game) {
      // Without the game the boot still completes: the course is the solar chart's own, and the
      // player is not left in the chair. This runs inside the transition to 'beltrun', which would
      // refuse a nested one, so the way out starts once it has ended.
      UIManager.showLetterbox(false);
      setTimeout(() => void this.completeBeltRun(null));
      return;
    }

    game.onComplete = (course) => void this.completeBeltRun(course);
    const control = new Promise<void>((resolve) => (game.onControl = resolve));
    game.boot();
    // The two lines the scan is for, over the scan itself.
    const captions = this.fx.timeline([
      { at: 0.5, run: () => UIManager.showCaption(t('boot.caption.stranded'), 2700) },
      { at: 3.5, run: () => UIManager.showCaption(t('boot.caption.truth'), 2500) },
    ]);
    const leaned = this.leanToScreen(ship, game);
    await control;
    // A skipped boot leaves the rest of its captions unsaid; ORION's first line follows at once.
    captions.cancel();
    UIManager.showLetterbox(false);
    await leaned;
  }

  /**
   * Leans the view in from the seat until the console's centre screen fills most of it, square on,
   * and then holds it there: following the window's shape, and nudged by a hit's jolt, until
   * something else takes the camera (lookAtChart, once the run is won).
   */
  private leanToScreen(scene: ShipInteriorScene, game: BeltRunGame): Promise<void> {
    const player = scene.player;
    const camera = scene.camera;
    const from = { z: player.rig.position.z, eye: camera.position.y, pitch: player.pitch };
    const DURATION = motion.reduced ? 0.01 : 1.7;
    return new Promise<void>((resolve) => {
      let elapsed = 0;
      scene.onTick = (dt) => {
        elapsed += dt;
        const k = ease.standard(Math.min(1, elapsed / DURATION));
        const to = screenView(camera);
        this.setScreenGrade(k);
        player.rig.position.z = THREE.MathUtils.lerp(from.z, to.z, k);
        player.pitch = THREE.MathUtils.lerp(from.pitch, to.pitch, k);
        // A hit on the screen is felt in the chair: a few millimetres, gone in half a second.
        const jolt = motion.reduced ? 0 : game.jolt;
        camera.position.y = THREE.MathUtils.lerp(from.eye, to.eye, k) + Math.sin(elapsed * 61) * 0.004 * jolt;
        camera.rotation.set(player.pitch + Math.sin(elapsed * 47) * 0.004 * jolt, 0, Math.sin(elapsed * 53) * 0.003 * jolt);
        if (elapsed >= DURATION) resolve();
      };
    });
  }

  /**
   * First-person sit-down: eases the player from wherever they pressed E into the pilot chair,
   * facing the monitor bank, before the navigation-boot captions play. Runs on the scene's own
   * tick (so it pauses with the engine) while the player is disabled — PlayerController.update()
   * is a hard no-op then, so nothing fights the glide and the seated pose holds afterwards with
   * no snap-back. Position follows a quadratic bezier through a point behind the chair at
   * standing height, which turns "lerp through the furniture" into "step in, turn, settle";
   * the eye-height drop is weighted into the second half so it reads as sitting down rather
   * than a descending elevator. Reduced motion cuts to the seat behind a short fade instead.
   */
  private async sitAtConsole(): Promise<void> {
    const scene = this.shipScene;
    if (!scene) return;
    const player = scene.player;
    const camera = scene.camera;
    const seatEye = CONSOLE_SEAT.eyeY;
    const targetPitch = Math.atan2(MONITOR_ANCHOR.y - seatEye, Math.abs(MONITOR_ANCHOR.z - CONSOLE_SEAT.z));

    if (motion.reduced) {
      await UIManager.fadeToBlack();
      this.poseSeated(scene);
      await UIManager.fadeFromBlack();
      return;
    }

    const start = {
      x: player.rig.position.x,
      z: player.rig.position.z,
      eye: camera.position.y,
      yaw: player.yaw,
      pitch: player.pitch,
    };
    // Approach control point: behind the chair on the player's side, still at standing height.
    const mid = { x: CONSOLE_SEAT.x, z: CONSOLE_SEAT.z + 0.55 };
    // Shortest arc, so a player who approached facing +x doesn't spin the long way round.
    const yawDelta = THREE.MathUtils.euclideanModulo(0 - start.yaw + Math.PI, Math.PI * 2) - Math.PI;
    const DURATION = 1.8;

    await new Promise<void>((resolve) => {
      let elapsed = 0;
      scene.onTick = (dt) => {
        elapsed += dt;
        const k = Math.min(1, elapsed / DURATION);
        const t = ease.standard(k);
        const u = 1 - t;
        player.rig.position.x = u * u * start.x + 2 * u * t * mid.x + t * t * CONSOLE_SEAT.x;
        player.rig.position.z = u * u * start.z + 2 * u * t * mid.z + t * t * CONSOLE_SEAT.z;
        // The drop into the seat happens across the back half of the move.
        const sitT = ease.standard(THREE.MathUtils.clamp((k - 0.45) / 0.55, 0, 1));
        camera.position.y = THREE.MathUtils.lerp(start.eye, seatEye, sitT);
        player.yaw = start.yaw + yawDelta * t;
        player.pitch = THREE.MathUtils.lerp(start.pitch, targetPitch, t);
        player.rig.rotation.set(0, player.yaw, 0);
        camera.rotation.set(player.pitch, 0, 0);
        if (k >= 1) {
          scene.onTick = null;
          // A low, soft contact note as the seat takes the weight.
          AudioSystem.playTone(70, 0.22, 'sine', 0.05);
          resolve();
        }
      };
    });
  }

  /** The seated pose at the console, facing the screens. */
  private poseSeated(scene: ShipInteriorScene): void {
    const player = scene.player;
    player.enabled = false;
    player.rig.position.set(CONSOLE_SEAT.x, 0, CONSOLE_SEAT.z);
    player.yaw = 0;
    player.pitch = Math.atan2(MONITOR_ANCHOR.y - CONSOLE_SEAT.eyeY, Math.abs(MONITOR_ANCHOR.z - CONSOLE_SEAT.z));
    player.rig.rotation.set(0, 0, 0);
    scene.camera.position.y = CONSOLE_SEAT.eyeY;
    scene.camera.rotation.set(player.pitch, 0, 0);
  }

  /** Sets the grade `k` of the way from the interior's to the console screen's (SCREEN_GRADE). */
  private setScreenGrade(k: number): void {
    this.screenGrade = k;
    this.engine.setGrade(lerpGrade(GRADES.interior, SCREEN_GRADE, k, this.gradeNow));
  }

  private completeBeltRun(course: PlottedCourse | null): Promise<boolean> {
    return this.go('wren', () => this.finishBeltRun(course));
  }

  /**
   * After Belt Run: the view comes down from the screen to the desk chart, where the locked course
   * draws itself, and then the pilot stands. `course` is null when the game could not be loaded;
   * the trip then flies the solar chart's own figures (travelToPlanet).
   */
  private async finishBeltRun(course: PlottedCourse | null): Promise<void> {
    const game = this.beltRun;
    if (course) {
      gameState.data.course = course;
      await this.lookAtChart(course);
    }
    // "Destination reached" has stayed on the console through the look at the chart; the picture
    // leaves the screen as the pilot gets up.
    if (game) {
      void game.close().then(() => {
        if (this.beltRun !== game) return;
        this.beltRun = null;
        this.beltRunReady = null;
      });
    }
    await this.completeCalibration();
  }

  /**
   * Leans the camera over the desk chart while the locked course draws itself along it, and holds.
   * The chart lies nearly flat at chest height, so it is unreadable from the seat.
   */
  private async lookAtChart(course: PlottedCourse): Promise<void> {
    const scene = this.shipScene;
    if (!scene) return;
    const player = scene.player;
    const camera = scene.camera;
    const chart = scene.deskChart;
    const lean = { z: DESK_CHART_ANCHOR.z + 0.95, eye: 1.62 };
    const from = { z: player.rig.position.z, eye: camera.position.y, pitch: player.pitch };
    const toPitch = Math.atan2(DESK_CHART_ANCHOR.y - lean.eye, Math.abs(DESK_CHART_ANCHOR.z - lean.z));
    const DURATION = motion.reduced ? 0.01 : 1.2;
    const graded = this.screenGrade;
    await new Promise<void>((resolve) => {
      let elapsed = 0;
      scene.onTick = (dt) => {
        elapsed += dt;
        const k = ease.standard(Math.min(1, elapsed / DURATION));
        // Back to the room's own grade as the view leaves the screen.
        this.setScreenGrade(graded * (1 - k));
        player.rig.position.z = THREE.MathUtils.lerp(from.z, lean.z, k);
        camera.position.y = THREE.MathUtils.lerp(from.eye, lean.eye, k);
        player.pitch = THREE.MathUtils.lerp(from.pitch, toPitch, k);
        camera.rotation.set(player.pitch, 0, 0);
        if (elapsed >= DURATION) {
          scene.onTick = null;
          resolve();
        }
      };
    });
    // Drawn once the chart is in view, so the eye is there to follow the line out to Kethra.
    if (chart) this.fx.tween({ duration: motion.reduced ? 0.01 : 1.2, update: (k) => repaintDeskMap(chart, course, k) });
    await this.wait(1.9);
  }

  /** Sets the flags and awards a locked course brings, stands the player up and returns control. */
  private async completeCalibration(): Promise<void> {
    gameState.setFlag('galaxy_revealed');
    if (!gameState.data.planetsUnlocked.includes('kethra')) {
      gameState.data.planetsUnlocked.push('kethra');
    }
    gameState.setFlag('logs_available');
    gameState.setFlag('damage_assessed');
    // What the scan and the run through the belt showed, and the navigation figures the locked
    // course is quoted in, land in the Ship's Library with the calibration.
    ShipLibrary.award(['lib_navigation', 'lib_doppler', 'lib_spectroscopy', 'lib_kepler', 'lib_belts']);
    gameState.addAttributeXp('insight', 1);
    gameState.addAttributeXp('engineering', 1);

    await this.standFromConsole();
    UIManager.setCrosshairVisible(true);
    UIManager.setLookPromptEnabled(true);
    await this.finishReturnToShip();
  }

  /** The sit-down's mirror: rise from the chair and step back to the console approach point. */
  private async standFromConsole(): Promise<void> {
    const scene = this.shipScene;
    if (!scene) return;
    const player = scene.player;
    const camera = scene.camera;
    if (motion.reduced) {
      player.rig.position.z = -3.0;
      player.pitch = 0;
      camera.position.y = 1.7;
      camera.rotation.set(0, 0, 0);
      player.enabled = true;
      return;
    }
    const start = { z: player.rig.position.z, eye: camera.position.y, pitch: player.pitch };
    const DURATION = 1.1;
    await new Promise<void>((resolve) => {
      let elapsed = 0;
      scene.onTick = (dt) => {
        elapsed += dt;
        const k = Math.min(1, elapsed / DURATION);
        const t = ease.standard(k);
        // Rise first, step back second — the reverse weighting of the sit-down.
        const riseT = ease.standard(Math.min(1, k / 0.65));
        camera.position.y = THREE.MathUtils.lerp(start.eye, 1.7, riseT);
        player.rig.position.z = THREE.MathUtils.lerp(start.z, -3.0, t);
        player.pitch = THREE.MathUtils.lerp(start.pitch, 0, t);
        camera.rotation.set(player.pitch, 0, 0);
        if (k >= 1) {
          scene.onTick = null;
          player.enabled = true;
          resolve();
        }
      };
    });
  }

  private async finishReturnToShip(): Promise<void> {
    if (gameState.hasFlag('kethra_mechanism_solved') || gameState.hasFlag('vessek_pulse')) {
      // A continued save from later in the story: say where things stand, not the opening's list.
      gameState.setObjective(this.shipObjective());
      SaveSystem.save();
      return;
    }
    // The course is locked and drawn on the desk chart: the one thing to do next is go. Logs and
    // repairs stay on offer as a quieter second line, and the console lights up to say where.
    gameState.setObjective(t('objective.exploreKethra'), t('objective.exploreKethra.note'));
    this.guideToConsole();
    SaveSystem.save();
  }

  /** Until the first trip has left, the console lights up to say where the course is set. */
  private guideToConsole(): void {
    if (!gameState.hasFlag('galaxy_revealed') || gameState.hasFlag('left_wren') || !this.shipScene) return;
    this.consoleGuide?.dispose();
    this.consoleGuide = new ConsoleGuide(this.shipScene);
  }

  // ------------------------------------------------------------------ travel

  private async travelToPlanet(planetId: string): Promise<void> {
    if (!LEVELS[planetId]) {
      UIManager.toast('Scanner range insufficient for that destination.');
      return;
    }
    await this.go(planetId as FlowState, () => this.cruiseTo(planetId));
  }

  private async loadLevel(planetId: string): Promise<LevelScene> {
    if (planetId === 'kethra') {
      const { KethraScene } = await import('../planets/kethra/KethraScene');
      return new KethraScene();
    }
    const { VessekScene } = await import('../planets/vessek/VessekScene');
    return new VessekScene();
  }

  /**
   * Travel from the ship to a planet: the helm departure, the cruise, then the level. The level and
   * cruise chunks load while the ship is still on screen, and the level is prepared at the end of
   * the cruise.
   */
  private async cruiseTo(planetId: string): Promise<void> {
    const ship = this.shipScene;
    // The first arrival at Kethra plays the canopy descent (MG2) before the level.
    const flyCanopy = planetId === 'kethra' && !gameState.hasFlag('canopy_flown');
    let level: LevelScene;
    let CruiseScene: typeof import('../galaxy/CruiseScene').CruiseScene;
    let canopy: import('../planets/kethra/canopy/CanopyScene').CanopyScene | null = null;
    try {
      let canopyModule: typeof import('../planets/kethra/canopy/CanopyScene') | null;
      [level, { CruiseScene }, canopyModule] = await Promise.all([
        this.loadLevel(planetId),
        import('../galaxy/CruiseScene'),
        flyCanopy ? import('../planets/kethra/canopy/CanopyScene') : Promise.resolve(null),
      ]);
      if (canopyModule) canopy = new canopyModule.CanopyScene();
    } catch {
      this.guideToConsole();
      UIManager.toast('Navigation data unavailable. Check your connection and try again.', 'fail');
      throw new HandledFailure(`level ${planetId} failed to load`);
    }
    // Kethra's trip is the one the player locked in Belt Run. Any other flies what the chart quotes: it
    // used to borrow Kethra's six days, so ORION announced six for a trip the map gives as 10.4.
    const course = gameState.data.course;
    const trip = planetId === 'kethra' && course ? course : chartTrip(planetId);
    const cruise = new CruiseScene({ destination: planetId === 'vessek' ? 'vessek' : 'kethra', days: trip.days, cells: trip.cells, arrival: LEVELS[planetId] });
    // Prepared while the ship is still on screen (First light, the departure): paced to stay inside
    // its frames, as the Wren is behind the intro.
    const cruiseReady = this.engine.prepareScene(cruise, { pacer: this.engine.newPacer(PACE.playing) });
    // A failure is reported by the await below, once First light has played.
    cruiseReady.catch(() => {});
    try {
      if (ship) await (gameState.hasFlag('first_light') ? this.departure(ship) : this.firstLight(ship));
      await cruiseReady;
      gameState.setFlag('left_wren');
      await this.engine.setScene(() => cruise, { prepared: true, quiet: true });
      this.shipScene = null;
      // What comes after the cruise prepares while it flies, paced to stay inside its frames: the
      // canopy first (the cruise hands over to it), then the level. Started at the cruise's last shot
      // instead, Kethra's build held MG2's final shot ~18 s and Vessek's held the docking title ~24-29 s
      // on an Intel UHD laptop (docs/perf/journey-cold, base-0930). The cruise holds its last shot for
      // whatever of the first is left; what's left of the level carries on under MG2.
      const paced = () => ({ pacer: this.engine.newPacer(PACE.playing) });
      let arrivalStarted: Promise<void> | null = null;
      const startArrival = () => (arrivalStarted ??= this.engine.prepareScene(canopy ?? level, paced()));
      // A failure is reported through prepareArrival, below.
      startArrival().catch(() => {});
      const levelReady = canopy ? startArrival().then(() => this.engine.prepareScene(level, paced())) : null;
      // Reported where it is awaited, below.
      levelReady?.catch(() => {});
      // The cruise holds its last shot until this settles, so a failed build must still settle it:
      // rejected, the hold never ended. The failure is thrown once the cruise hands back (the catch below).
      let arrivalFailure: unknown = null;
      cruise.prepareArrival = () =>
        startArrival().catch((err: unknown) => {
          arrivalFailure = err ?? new Error('the arrival failed to prepare');
        });
      await new Promise<void>((resolve) => (cruise.onArrive = resolve));
      if (arrivalFailure) throw arrivalFailure;
      if (canopy) {
        await this.engine.setScene(() => canopy, { prepared: true, quiet: true });
        await new Promise<void>((resolve) => (canopy.onComplete = resolve));
        // Usually done by now; otherwise the rest of the build finishes on MG2's held final shot.
        await levelReady;
        gameState.setFlag('canopy_flown');
        gameState.addAttributeXp('traversal', 1);
      }
    } catch (err) {
      // A trip that fails after the departure began (a file that failed every retry) ends back
      // aboard a fresh Wren with the same message as a failed start, so the player can try again;
      // that is a failure the body has already handled, as go() understands it.
      console.warn(`[flow] the trip to ${planetId} failed`, err);
      // The trip's scenes that never reached the screen would stay in memory for the rest of the
      // session; the one on screen goes when abortTrip replaces it. A scene that failed partway
      // through its build may not dispose cleanly, which must not stop the player getting back.
      const onScreen = this.engine.getCurrentScene();
      for (const scene of [cruise, canopy, level]) {
        if (!scene || scene === onScreen) continue;
        try {
          scene.dispose();
        } catch (disposeErr) {
          console.warn('[flow] a scene from the failed trip did not dispose cleanly', disposeErr);
        }
      }
      await this.abortTrip();
      throw new HandledFailure(`the trip to ${planetId} failed`);
    }
    await UIManager.fadeToBlack();
    level.onDepart = () => void this.go('wren', () => this.returnFromPlanet());
    this.levelSnapshot = { planetId, json: gameState.toJSON() };
    if (!gameState.hasFlag(LEVEL_DONE[planetId])) Chapters.remember(planetId, this.levelSnapshot.json);
    await this.engine.setScene(() => level, { prepared: true });
    // The departure hid it (takeTheHelm); the level is first person again.
    UIManager.setCrosshairVisible(true);
    await UIManager.fadeFromBlack();
    // The arrival title gave the level's number, name and line moments ago. After MG2 a whole game
    // has passed since, so Kethra's first arrival names the level again as it begins.
    if (canopy && !level.namesItself) {
      const card = LEVELS[planetId];
      UIManager.showChapterCard({ eyebrow: `Level ${card.number}`, title: card.title, lines: [card.line] });
    }
    SaveSystem.save();
  }

  /**
   * A trip that failed after the departure began (a download died): back to a fresh Wren with the
   * HUD the departure took away, and the same message as a failed start.
   */
  private async abortTrip(): Promise<void> {
    await UIManager.fadeToBlack();
    UIManager.showLetterbox(false);
    UIManager.setCrosshairVisible(true);
    UIManager.setLookPromptEnabled(true);
    this.shipScene = new ShipInteriorScene();
    await this.engine.setScene(() => this.shipScene!);
    // Setting the course disposed the guide; a first trip that never left needs it back.
    this.guideToConsole();
    await UIManager.fadeFromBlack();
    UIManager.toast('Navigation data unavailable. Check your connection and try again.', 'fail');
  }

  /** Departures after the first: sit at the helm, then push into the viewport. */
  private async departure(ship: ShipInteriorScene): Promise<void> {
    await this.takeTheHelm(ship);
    await this.pushIntoViewport(ship);
  }

  /** The first departure: plays FirstLight at the helm, then pushes into the viewport. */
  private async firstLight(ship: ShipInteriorScene): Promise<void> {
    await this.takeTheHelm(ship);
    await new FirstLight(ship).play();
    gameState.setFlag('first_light');
    await this.pushIntoViewport(ship);
  }

  private async takeTheHelm(ship: ShipInteriorScene): Promise<void> {
    // A panel opened while the trip loaded (E at the console re-opens the map) would hand control
    // back when it closes, mid-cinematic: close it before taking control.
    if (PanelManager.isOpen) PanelManager.close();
    InputManager.exitPointerLock();
    UIManager.setLookPromptEnabled(false);
    UIManager.setCrosshairVisible(false);
    UIManager.setPrompt(null);
    UIManager.showLetterbox(true);
    ship.player.enabled = false;
    await this.sitAtConsole();
  }

  /** Moves the camera up and forward toward the viewport glass above the monitors. */
  private async pushIntoViewport(ship: ShipInteriorScene): Promise<void> {
    const player = ship.player;
    const camera = ship.camera;
    // First light leaves the view leaning over the throttle: the push comes back to the seat's line
    // and faces forward again (yaw 0, the monitors and the viewport), turning the short way round.
    const yaw0 = THREE.MathUtils.euclideanModulo(player.yaw + Math.PI, Math.PI * 2) - Math.PI;
    const from = { x: player.rig.position.x, z: player.rig.position.z, eye: camera.position.y, pitch: player.pitch, yaw: yaw0 };
    // 1.1 m on from where First light's slow push (0.12 m) left the seat: into the glass.
    const to = { x: CONSOLE_SEAT.x, z: CONSOLE_SEAT.z - 0.12 - 1.1, eye: 1.95, pitch: 0.16, yaw: 0 };
    const DURATION = motion.reduced ? 0.01 : 1.3;
    await new Promise<void>((resolve) => {
      let elapsed = 0;
      ship.onTick = (dt) => {
        elapsed += dt;
        const k = ease.accelerate(Math.min(1, elapsed / DURATION));
        const turn = ease.standard(Math.min(1, elapsed / DURATION));
        player.rig.position.x = THREE.MathUtils.lerp(from.x, to.x, turn);
        player.rig.position.z = THREE.MathUtils.lerp(from.z, to.z, k);
        camera.position.y = THREE.MathUtils.lerp(from.eye, to.eye, k);
        player.pitch = THREE.MathUtils.lerp(from.pitch, to.pitch, k);
        player.yaw = THREE.MathUtils.lerp(from.yaw, to.yaw, turn);
        player.rig.rotation.set(0, player.yaw, 0);
        camera.rotation.set(player.pitch, 0, 0);
        if (elapsed >= DURATION) {
          ship.onTick = null;
          resolve();
        }
      };
    });
  }

  private async enterPlanet(planetId: string): Promise<void> {
    const level = LEVELS[planetId];
    await UIManager.fadeToBlack();
    // Dynamic import keeps level code out of the initial chunk; the fetch happens behind the fade.
    let scene: LevelScene;
    try {
      UIManager.showLoading();
      UIManager.setLoadingProgress(0.15, `Charting ${level.title}`);
      if (planetId === 'kethra') {
        const { KethraScene } = await import('../planets/kethra/KethraScene');
        scene = new KethraScene();
      } else {
        const { VessekScene } = await import('../planets/vessek/VessekScene');
        scene = new VessekScene();
      }
    } catch {
      // A chunk that fails to load (stale deploy, dropped connection) would leave the screen black:
      // fade back in and stay on the ship.
      UIManager.hideLoading();
      await UIManager.fadeFromBlack();
      UIManager.toast('Navigation data unavailable. Check your connection and try again.', 'fail');
      throw new HandledFailure(`level ${planetId} failed to load`);
    }
    scene.onDepart = () => void this.go('wren', () => this.returnFromPlanet());
    // left_wren also hides the HUD key strip (UIManager.refreshStatusBar).
    gameState.setFlag('left_wren');
    this.levelSnapshot = { planetId, json: gameState.toJSON() };
    await this.engine.setScene(() => scene, { onProgress: stagedProgress(`Building ${level.title}`, 0.2) });
    UIManager.setLoadingProgress(1, '');
    UIManager.hideLoading();
    AudioSystem.playLevelStart();
    await UIManager.fadeFromBlack();
    if (!scene.namesItself) UIManager.showChapterCard({ eyebrow: `Level ${level.number}`, title: level.title, lines: [level.line] });
    SaveSystem.save();
  }

  /** Pause menu: put the save back to how it was on arrival, and enter the level again. */
  async restartLevel(): Promise<void> {
    if (!this.levelSnapshot) return;
    const { planetId, json } = this.levelSnapshot;
    await this.go(planetId as FlowState, async () => {
      gameState.loadFrom(json);
      await this.enterPlanet(planetId);
    });
  }

  canRestartLevel(): boolean {
    return (this.state === 'kethra' || this.state === 'vessek') && !this.busy;
  }

  private async returnFromPlanet(): Promise<void> {
    await UIManager.fadeToBlack();
    this.levelSnapshot = null;
    this.shipScene = new ShipInteriorScene();
    await this.engine.setScene(() => this.shipScene!, { onProgress: shipLoadingProgress });
    await UIManager.fadeFromBlack();
    gameState.setObjective(this.shipObjective());
    SaveSystem.save();
  }

  /** The ship objective for the current story progress. */
  private shipObjective(): string {
    if (gameState.hasFlag('ending_seen')) return 'The ledger is on its way home. Explore, or chart a course.';
    if (gameState.hasFlag('vessek_alloy_given')) return 'Repair long-range comms with the Anchorage’s alloy (repair station, right of the airlock).';
    if (gameState.data.planetsUnlocked.includes('vessek')) return 'Chart a course to the ring of ships at Vessek.';
    if (gameState.hasFlag('kethra_mechanism_solved')) return 'Use the resonant crystal to repair the Deep Scanner.';
    return 'Repair the ship, or chart a course to explore further.';
  }

  // ------------------------------------------------------------------ the ending

  /** Shows the transmit panel once comms are repaired; choosing Transmit plays the ending. */
  private offerTransmit(): void {
    if (gameState.hasFlag('ending_seen') || this.state !== 'wren') return;
    const panel = document.createElement('div');
    panel.className = 'panel';
    panel.style.width = 'min(520px, 92vw)';
    panel.innerHTML = `<div class="eyebrow">Long-range comms online</div><h2>Send the ledger home?</h2>
      <p>Sixty years of names from the Anchorage, the Wren's own logs, and a warning about the white sky. It will take the signal a long time to reach anyone. It will get there.</p>
      <div class="pause-actions" style="display:flex;gap:8px;margin-top:18px"></div>`;
    const actions = panel.querySelector('.pause-actions') as HTMLElement;
    const send = document.createElement('button');
    send.className = 'btn primary';
    send.textContent = 'Transmit';
    send.onclick = () => {
      AudioSystem.playConfirm();
      PanelManager.close('transmit');
      void this.go('ending', () => this.playEnding());
    };
    const later = document.createElement('button');
    later.className = 'btn secondary';
    later.textContent = 'Not yet';
    later.onclick = () => {
      PanelManager.close('transmit');
      gameState.setObjective('Transmit the ledger from the repair station when you’re ready.');
    };
    actions.append(send, later);
    PanelManager.open(panel, undefined, undefined, 'transmit');
    send.focus();
  }

  /** Reopens the transmit choice; the repair station offers it once comms are fixed. */
  requestTransmit(): void {
    if (gameState.data.shipSystems.communications.repaired && gameState.hasFlag('vessek_alloy_given')) this.offerTransmit();
  }

  private async playEnding(): Promise<void> {
    await UIManager.fadeToBlack();
    let EndingScene;
    try {
      ({ EndingScene } = await import('../galaxy/EndingScene'));
    } catch {
      gameState.setFlag('ending_seen');
      await UIManager.fadeFromBlack();
      UIManager.toast('Transmission sent.', 'learn');
      throw new HandledFailure('the ending failed to load');
    }
    const ending = new EndingScene();
    ending.onDone = () => void this.go('wren', () => this.finishEnding());
    await this.engine.setScene(() => ending, { onProgress: stagedProgress('Opening the channel') });
    await UIManager.fadeFromBlack();
  }

  private async finishEnding(): Promise<void> {
    gameState.setFlag('ending_seen');
    SaveSystem.save();
    await UIManager.fadeToBlack();
    this.shipScene = new ShipInteriorScene();
    await this.engine.setScene(() => this.shipScene!, { onProgress: shipLoadingProgress });
    await UIManager.fadeFromBlack();
    gameState.setObjective(this.shipObjective());
  }
}
