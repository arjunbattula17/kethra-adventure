import { loadFonts } from './core/loadFonts';
import { Engine } from './core/Engine';
import { UIManager } from './ui/UIManager';
import { PanelManager } from './ui/PanelManager';
import { GameFlow } from './core/GameFlow';
import { CharacterPanel } from './rpg/CharacterPanel';
import { SettingsPanel } from './ui/SettingsPanel';
import { gameState } from './core/GameState';
import { bus } from './core/EventBus';
import { installEndingShortcuts } from './debug/endings';
import { SoundButton } from './ui/SoundButton';
import { Music } from './audio/Music';
import { SaveSystem } from './core/SaveSystem';
import { AudioSystem } from './audio/AudioSystem';
import { setActiveEngine } from './core/EngineRegistry';
import { TitleScreen } from './ui/TitleScreen';
import { PauseMenu } from './ui/PauseMenu';
import { t } from './content/strings';
import { mulberry32 } from './core/rng';
import { motion } from './motion';
import { activeMiniGame, solve } from './debug/hooks';
import { ControlsPanel } from './ui/ControlsPanel';
import { InputManager } from './core/InputManager';
import { BEAT_ORDER, CHECKPOINTS, LEVEL_STARTS, reached } from './ship/wake/beats';
import type { Beat } from './ship/wake/beats';
import { mark, timed } from './core/perfMarks';
import { THEME_STATS } from './content/tuning';
import { LevelsReached } from './core/LevelsReached';
import type { Level } from './core/LevelsReached';

/**
 * Sound stops with the picture: in a hidden tab, and under a panel opened over a cutscene (Settings or the
 * character sheet), whose sounds are on their way already and would land on a picture standing still.
 */
function hushWhileStopped(): void {
  AudioSystem.setSuspended(document.hidden || (PanelManager.isOpen && UIManager.isCinematic()));
}

/**
 * New game's black hole ends on black; with a save loaded the page then reloads clean (onNewGame). This
 * mark carries that dark across the reload: index.html paints the empty page black, boot keeps the screen
 * covered. Session storage, so it can't outlive the tab.
 */
const VOID_MARK = 'kethra_void';
function markVoid(): void {
  try {
    sessionStorage.setItem(VOID_MARK, '1');
  } catch {
    // Without storage the reload shows the usual loading screen.
  }
}
function takeVoidMark(): boolean {
  try {
    const had = sessionStorage.getItem(VOID_MARK) === '1';
    sessionStorage.removeItem(VOID_MARK);
    return had;
  } catch {
    return false;
  }
}

/**
 * New game and the level select, with a save loaded: the page reloads clean at `search`. The menu has
 * already left this page for good, and most browsers keep a page they leave and show it again as it was on
 * Back: it makes its title afresh there, by loading again.
 */
function rebootAt(search: string): void {
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) location.reload();
  });
  location.search = search;
}

/** The state a save holds on reaching `beat`: every checkpoint before it, with what each awarded. */
function reachBeat(beat: Beat): void {
  for (const c of CHECKPOINTS) {
    if (!reached(beat, c.beat)) continue;
    gameState.setFlag(c.flag);
    if (c.award && THEME_STATS) gameState.addAttributeXp(c.award, 1);
  }
}

/**
 * A fresh game at the start of `level`, as its checkpoint saved it: the title's level select, and
 * ?level=. Returns the beat to board at.
 */
function enterLevel(level: Level): Beat {
  const beat = LEVEL_STARTS[level];
  SaveSystem.clear();
  reachBeat(beat);
  // Level 1 starts before the first checkpoint: there is nothing to save yet.
  if (beat !== 'wake') SaveSystem.save();
  return beat;
}

/**
 * Starts the game: the title screen first, then the 3D engine behind it. Called by main.ts once it has
 * checked that WebGL 2 works (which it does while this module downloads).
 */
export function startGame(): void {
  mark('boot:start');
  const params = new URLSearchParams(location.search);
  // ?seed=N makes every random stream repeatable (the debug harness and the capture tools use it).
  const seedParam = params.get('seed');
  if (seedParam !== null) Math.random = mulberry32(Number(seedParam) || 1);
  loadFonts();
  const appEl = document.getElementById('app')!;

  UIManager.init();
  // Back from New game's black hole with a save to clear (onNewGame below): the dark it left carries on
  // through the reload, and the game fades up out of it.
  if (params.has('newGame') && takeVoidMark()) UIManager.enterVoid();
  PanelManager.mount();
  AudioSystem.init();
  CharacterPanel.init();
  SettingsPanel.init();
  ControlsPanel.init();
  SoundButton.init();
  // The puzzles' solvers, for the automated tests (debug/hooks.ts).
  (window as any).__kethra = { solve };

  // The test and capture tools boot with these flags and skip the title screen; so does New Game
  // from the title itself, which reboots with ?newGame=1 when a save is loaded.
  const bootFlags = ['newGame', 'beat', 'level', 'ending'].some((k) => params.has(k));
  // load() returns false on unreadable JSON. It used to be called for its side effect and the success
  // toast shown regardless, so a corrupt save told the player their journey had been restored and
  // then dropped them into a fresh game. The toast now waits for the player to press Continue.
  let savedJourney: 'none' | 'loaded' | 'unreadable' = 'none';
  // ?beat=<name> starts a fresh game aboard at that beat (src/ship/wake/beats.ts), with the state a
  // save would hold there: for the tools in tools/, which test one beat without playing up to it.
  // ?level=1 to 3 starts a fresh game at that level's first beat, saved as its checkpoint: what the
  // title's level select does when a save is loaded, and a shortcut for the tools.
  // ?ending=1 to 4 goes straight to that ending (the same as the key shortcut in debug/endings.ts),
  // from a fresh game at the pilot room.
  const levelParam = ([1, 2, 3] as const).find((n) => String(n) === params.get('level')) ?? null;
  const endingParam = (['rough', 'smooth', 'noHints', 'stranded'] as const)[Number(params.get('ending')) - 1] ?? null;
  const beatParam = endingParam ? 'pilot' : params.get('beat');
  const startBeat = levelParam ? LEVEL_STARTS[levelParam] : (BEAT_ORDER.find((b) => b === beatParam) ?? null);
  if (params.get('newGame') || startBeat) {
    if (levelParam) enterLevel(levelParam);
    else {
      SaveSystem.clear();
      if (startBeat) reachBeat(startBeat);
    }
    // Drop the flag from the address bar, so a later reload continues instead of wiping progress.
    params.delete('newGame');
    params.delete('beat');
    params.delete('level');
    params.delete('ending');
    history.replaceState(null, '', location.pathname + (params.size ? `?${params}` : '') + location.hash);
  } else if (SaveSystem.hasSave()) {
    savedJourney = SaveSystem.load() ? 'loaded' : 'unreadable';
  }
  // Pins the quality tier for this session, bypassing both the hardware guess and the runtime
  // downgrade monitor. For the capture/trace harnesses in tools/ (the GPU-aware guess correctly
  // classifies their software renderer as 'low', which would strip bloom from every screenshot)
  // and for anyone who wants to force a tier from the URL.
  const tierParam = params.get('tier');

  /**
   * The 3D engine: the WebGL context, the shared environment lighting, post-processing. On a first visit
   * to an Intel UHD laptop that was over a second of work, and it used to run before anything was on
   * screen, so the title appeared a second or more late (docs/PERF_LOG.md, 2026-09-28). The title is
   * plain DOM and needs none of it: it goes up first. The engine is made when the title has been up a
   * moment and the browser is idle, or at the first click that needs it, whichever comes first.
   * Everything that needs the engine (the flow, the pause menu, a saved graphics choice) is set up with it.
   */
  let engine!: Engine;
  let flow!: GameFlow;
  let engineStarted = false;
  function ensureEngine(): void {
    if (engineStarted) return;
    engineStarted = true;
    engine = timed('boot:engine', () => new Engine(appEl));
    setActiveEngine(engine);
    // Every panel (map, journal, character sheet, dialogue, repair) opens through PanelManager, and
    // its overlay sits over the 3D view at only partial opacity with a CSS blur -- it was never fully
    // hiding the scene, just fading it. But nothing was pausing the *engine* underneath: the full
    // render pipeline (shadows, GTAO, bloom) kept running every frame at real cost while completely
    // invisible-to-irrelevant behind a menu, since mouse-look/movement are already disabled the moment
    // a panel opens (PanelManager.open() calls exitPointerLock()). Pausing here freezes the last frame
    // in place -- visually identical under a static blur, since nothing was meant to keep animating
    // behind a panel the player's actually looking at -- and stops paying for it.
    const uiOnOpenChange = PanelManager.onOpenChange;
    PanelManager.onOpenChange = (open) => {
      uiOnOpenChange(open);
      engine.setPaused(open);
      hushWhileStopped();
    };
    SettingsPanel.engineReady();
    if (tierParam === 'low' || tierParam === 'medium' || tierParam === 'high') {
      engine.setManualQualityTier(tierParam);
    }
    flow = new GameFlow(engine);
    InputManager.mouseLookWanted = () => engine.getCurrentScene()?.mouseLook !== false;
    PauseMenu.init({
      // Not during a scene change either: the ship is current for some seconds behind the loading
      // cover before the wake begins, and an Esc then opened the menu where nobody could see it.
      canPause: () => !document.body.classList.contains('title-open') && !document.body.classList.contains('ending-open') && !UIManager.isCinematic() && !!engine.getCurrentScene() && !flow.isTransitioning(),
      canRestart: () => flow.canRestartCheckpoint(),
      restart: () => void flow.restartCheckpoint(),
      quitToTitle: (evenIfUnsaved) => {
        if (!SaveSystem.save() && !evenIfUnsaved) return false;
        location.assign(location.pathname);
        return true;
      },
    });
    // A read-only probe for the test tools (tools/*.mjs). The interactive harness only loads with ?debug.
    (window as any).__DEBUG__ = { engine, flow, gameState, bus, audio: AudioSystem, music: Music, motion, miniGame: activeMiniGame };
    installEndingShortcuts(flow);
    if (params.has('debug')) void import('./debug/DebugHarness').then(({ startDebugHarness }) => startDebugHarness(engine, flow));
    // The performance readout for any machine (debug/PerfOverlay.ts): the backquote key toggles it,
    // ?fps opens it at load. Loaded on first use; closed, it costs nothing.
    const togglePerf = () => void import('./debug/PerfOverlay').then(({ togglePerfOverlay }) => togglePerfOverlay(engine));
    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      if (e.code === 'Backquote' && !e.repeat && !(target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable))) togglePerf();
    });
    if (params.has('fps') || params.has('perf')) togglePerf();
  }

  if (bootFlags) {
    ensureEngine();
    if (savedJourney === 'loaded') UIManager.toast(t('toast.continue'));
    void flow.start(startBeat).then(() => {
      if (endingParam) flow.jumpToEnding(endingParam);
    });
  } else {
    document.body.classList.add('title-open');
    TitleScreen.show({
      hasSave: savedJourney === 'loaded',
      saveState: savedJourney,
      onContinue: () => {
        mark('title:continue');
        document.body.classList.remove('title-open');
        UIManager.toast(t('toast.continue'));
        ensureEngine();
        void flow.start();
      },
      onNewGame: () => {
        mark('title:newGame');
        document.body.classList.remove('title-open');
        // Nothing loaded: start fresh right here. A loaded save is already in memory, so reboot clean.
        if (savedJourney === 'none') {
          ensureEngine();
          void flow.start();
        } else {
          // Only after the black hole, which ends in UIManager.enterVoid: a New game that left the usual
          // way (Isilthe's backdrop, or the ship's not up yet) reloads to the usual loading screen.
          if (document.body.classList.contains('from-void')) markVoid();
          rebootAt('?newGame=1');
        }
      },
      reached: LevelsReached.highest(),
      onLevel: (level) => {
        mark('title:level');
        document.body.classList.remove('title-open');
        // As New game: with nothing loaded the level starts right here; a loaded save is already in
        // memory, so reboot clean at the level.
        if (savedJourney === 'none') {
          const beat = enterLevel(level);
          ensureEngine();
          void flow.start(beat);
        } else rebootAt(`?level=${level}`);
      },
    });
    mark('title:shown');
    // While the title waits, each when the browser is idle: the engine and the title's 3D backdrop
    // (TitleScreen.startBackdrop), and alongside it the downloads the first scene needs
    // (GameFlow.prefetchWhileTitleWaits), then the environment map (Engine.ensureEnvironment), which
    // only the game's scenes use. Both decode or compile, and on an Intel UHD laptop either one running
    // with the backdrop on screen hitched it (docs/PERF_LOG.md, 2026-10-16 and 17): the prefetch
    // dropped 5-6 frames of 120-150 ms through the backdrop's arrival, and the map, made once the
    // backdrop was up, put frames over 50 ms on it in most runs. Made here, the map is done 0.8-1.2 s
    // before the backdrop's first frame, at the cost of that frame coming ~0.1-0.3 s later. The map
    // used to wait for the backdrop because, made alongside it, it doubled the backdrop's bakes: that
    // was its GGX filter's unrolled compile, which Environment.ts no longer has. None of them starts the
    // game: only a click on the title does, and a click that comes first simply finds them still to do.
    // The engine waits ~0.6 s: made at once, it spent ~0.4 s blocked on the GPU process, which is still
    // setting up the WebGL context main.ts created (glContext.ts).
    const whenIdle = (run: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 1500 }) : setTimeout(run, 300));
    setTimeout(
      () =>
        whenIdle(() => {
          ensureEngine();
          void TitleScreen.startBackdrop(engine);
          whenIdle(() => {
            flow.prefetchWhileTitleWaits(savedJourney === 'loaded' ? 'continue' : 'newGame');
            whenIdle(() => void engine.ensureEnvironment());
          });
        }),
      600,
    );
  }
  if (savedJourney === 'unreadable') UIManager.toast(t('toast.saveUnreadable'));

  // A hidden tab stops drawing (browsers already pause requestAnimationFrame) and stops making sound.
  document.addEventListener('visibilitychange', hushWhileStopped);
  // Switching away mid-play pauses, so the player comes back to a menu rather than a moving game.
  window.addEventListener('blur', () => PauseMenu.request());
}
