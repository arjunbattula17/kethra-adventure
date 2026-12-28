/**
 * The tuning file: numbers a designer adjusts to change how the game feels, in one place.
 * Code reads these; it doesn't redefine them.
 *
 * Careful with PLAYER: the Wren's rooms are built around these exact values (door widths, the
 * colliders' head room). After changing movement, run tools/collision-check.mjs to confirm every
 * target is still reachable.
 */
export const PLAYER = {
  EYE_HEIGHT: 1.7,
  WALK_SPEED: 3.8,
  SPRINT_SPEED: 5.6,
  CROUCH_SPEED: 1.6,
  PLAYER_RADIUS: 0.35,
  /** Standing height of the collision capsule — the eye sits just under the top of it. */
  PLAYER_HEIGHT: 1.8,
  /** Crouched capsule height. */
  CROUCH_HEIGHT: 1.1,
  /** Up or down a ladder (m/s). */
  CLIMB_SPEED: 1.8,
  /** Obstacles shorter than this are walked over rather than into. */
  STEP_OVER: 0.25,
  GRAVITY: -18,
  JUMP_SPEED: 6,
  MOUSE_SENSITIVITY: 0.0022,
  MAX_STEP_UP: 0.45,
  /** Forgiveness windows (seconds). Coyote time: a jump still works this long after walking off a
   * ledge. Jump buffer: a press this long before landing still jumps on touchdown. Neither changes
   * how high or far a jump goes, so the level layouts above are unaffected. */
  COYOTE_TIME: 0.1,
  JUMP_BUFFER: 0.12,
  /** How far the camera dips on a hard landing, and how fast it springs back. */
  LAND_DIP: 0.09,
  LAND_RECOVER: 9,
} as const;

/**
 * The theme layer (DECISIONS D-44): each puzzle solved raises a stat, and the stat changes how the
 * next puzzle plays. Off, the puzzles play the same for everyone and no stat moves.
 */
export const THEME_STATS = true;

/**
 * The beats aboard the Wren (src/ship/wake). Times are seconds of game time, lengths metres.
 * Plain data with no imports, so the tools in tools/ can load it straight into Node.
 */
export const WAKE = {
  /**
   * Waking on the deck (WakeDirector.wake), seconds from the first frame. Each beat ends at its time:
   * on the back looking at the ceiling as the eyes open (CEILING), the head rolled to the blinking
   * console (CONSOLE), then the other way to the doors (DOORS), down along your own body (BODY), pushed
   * up onto a knee (KNEEL), stood (STAND), and turned to face the console (FACE), which is seen by itself
   * for a moment before control is given (CONTROL). Hold Space to skip.
   */
  CEILING: 1.3,
  CONSOLE: 2.3,
  DOORS: 3.8,
  BODY: 4.95,
  KNEEL: 6.05,
  STAND: 6.95,
  FACE: 8.0,
  CONTROL: 8.5,
  /** The eye's height lying on the deck, with the head lifted to look along the body, and kneeling. */
  FLOOR_EYE: 0.25,
  LIFTED_EYE: 0.36,
  KNEEL_EYE: 0.9,
  /** How far the view rolls toward the top of the head when it turns to one side lying down (0 none, 1 all the way). */
  HEAD_ROLL: 0.38,
  /** The eyes open from black across the first beat. A blink closes this far, and takes this long each way. */
  EYES_OPEN: 1.3,
  BLINK_DEPTH: 0.85,
  BLINK_SECONDS: 0.32,
  /** The soft, blurred view on waking (CSS pixels of blur), clear by the end of the first beat. */
  BLUR_PX: 7,
  /** The push up: how far the view leans forward with the effort (metres) and the strain's tremor (degrees). */
  EFFORT_LEAN: 0.12,
  STRAIN_DEG: 0.9,
  /** Standing unsteadily: the sway's kick (degrees a second of roll) and its spring, which settles it. */
  SWAY_KICK_DEG: 14,
  SWAY_SPRING: { omega: 4.2, zeta: 0.32 },
  /** Under reduced motion each key pose cuts to the next behind a cross-fade this long. */
  POSE_FADE: 0.3,
  /** The console's fault lamp: blinks a second, lit for half of each. */
  LAMP_HZ: 1,
  /** "Reach the navigation console" becomes "Restore the lights" inside this distance. */
  CONSOLE_NEAR: 2.5,
  /** Every light coming back at once, under reduced motion: how long they take to come up (the scene itself has its own beats, src/ship/wake/cine/lightsOn.ts). */
  LIGHTS_SNAP: 0.5,
  /** ORION's line that both Turret Bay doors have opened, this long after the lock gives. */
  BOTH_OPEN_AFTER: 1.1,
  /** A locked door, tried: how far it shudders and for how long. */
  DOOR_SHUDDER: 0.02,
  DOOR_SHUDDER_SECONDS: 0.15,
  /** A door sliding open. */
  DOOR_OPEN_SECONDS: 1,
  /** The end card returns to the title by itself after this long with no input. */
  END_IDLE_SECONDS: 45,
} as const;

/** The two prompts after waking (src/ui/Tutorial.ts): how much of each the player must do. */
export const TUTORIAL = {
  /** Looking around: this much turning of the view, in radians. */
  LOOK: 0.6,
  /** Walking: this far, in metres. */
  MOVE: 1.2,
} as const;

/**
 * Leaving the title for the game (src/ui/titleFade.ts): all of its UI fades out together, whatever was picked. How long
 * that takes (seconds), how small it has become by the end, and how far down it has sunk (a share of the window's height).
 * New game's ship does nothing before it is over (galaxy/title/singularity/timeline.ts).
 */
export const TITLE_FADE = { SECONDS: 1.2, SMALL: 0.97, SINK: 0.012 } as const;

/**
 * New game, the ship losing its fight with the black hole (galaxy/title/singularity/shipPull.ts). Lengths are the title
 * scene's units: the ship is 12 long and starts about 31 from the hole. The beats are the event's own (timeline.ts): it
 * budges at `budge`, fights from `fight`, has lost by `shipLost`, is caught for good at `capture` and gone at `vanish`.
 */
export const SHIP_PULL = {
  /** The same struggle every time. */
  SEED: 1718436,
  /** The first tug, before anybody aboard has done anything: */
  BUDGE: {
    /** how far it lurches toward the hole (a unit is five or six metres of her), and the share of that it never gets back; */
    LURCH: 0.85,
    KEPT: 0.5,
    /** how far the nose dips and how far it rolls over (degrees), when each is farthest (seconds in), and how it is caught: how many times a second it would swing, and how soon that dies (seconds); */
    DIP: 4.3,
    ROLL: 4.6,
    FARTHEST: [0.34, 0.46],
    SWINGS: 0.85,
    CAUGHT: 0.3,
    /** the shudder that goes through the hull: how far (units, degrees), how many times a second, and how soon it dies away (the inverse of seconds). */
    SHUDDER: [0.085, 0.65],
    SHUDDER_HZ: 13,
    SHUDDER_DIES: 2.9,
  },
  /** Trying to get away: seconds it holds its heading with everything lit; then how fast it comes round (radians a second), and how far it leans into that (radians). */
  HOLD: 0.4,
  TURN: 1.15,
  BANK: 0.5,
  /** What its engines can do against the pull (units a second, a second), at an effort of 1. */
  ENGINES: 1.5,
  /** How much of the hole's pull it feels as the fight begins; all of it by the time it has lost. */
  FIRST_PULL: 0.2,
  /** How far the turning hole carries it round, against how hard it pulls it in. */
  CARRY: 0.16,
  /** How fast it tumbles once it has lost control, once it is caught, and as it goes (radians a second). */
  TUMBLE: [1.15, 1.9, 3.1],
  /** The tumble's lean: its share about each of the ship's axes (roll, yaw, pitch), all three at once so it goes over at a slant. */
  SLANT: [-0.6, -0.4, 0.66],
  /** How far the noise turns that lean about, and how many times a second it changes its mind. */
  WANDER: 1.15,
  WANDER_HZ: 0.62,
  /** How soon its spin answers what is pushing it (the inverse of seconds): a heavy thing, with momentum. */
  ANSWERS: 2,
  /** How far it is shaken off its way (units), as it loses control and as it goes, and how many times a second. */
  WOBBLE: [0.06, 0.7],
  WOBBLE_HZ: 1.25,
  /** The attitude thrusters' puffs that fail to catch it: how many, how long each is seen (seconds), and how much of its spin each takes off for a moment. */
  PUFFS: 16,
  PUFF_SECONDS: [0.5, 0.85],
  PUFF_CATCH: 0.09,
  /** Falling in: how hard the hole swings it end on (the inverse of seconds). */
  TIDE: 2.6,
  /** How far it is drawn out along the line to the hole by the end, the whole of it alike and then the near end more than the far; and how far the last of it winds round (radians). */
  STRETCH: [2, 1.3],
  WIND: 0.9,
  /** Seconds from its middle reaching the hole to the last of it going. */
  TAIL: 0.16,
  /** The camera: how much of the way it turns toward the ship, how soon it follows (the inverse of seconds), and how much closer it looks (degrees). */
  FOLLOW: 0.24,
  LAG: 1.5,
  CLOSER: 2.2,
} as const;

/**
 * The opening (src/ship/outside/OutsideScene.ts, `cruise`): a line cut to on black; then the ship from behind, in a bright
 * galaxy, and nothing wrong; a slow look to the right, past her side; and a very long way off, something that is. Seconds,
 * degrees (yaw is from the way she is heading, round to starboard), and the scene's units: the hull is 8.7 long.
 */
export const OPENING = {
  /** How long the line on black is up at the least. It goes up at once, and what the shot needs is made behind it. */
  WHEN: 2.8,
  /** Behind her, counted from when the black over it begins to lift, which takes the first second and a half; then the look to the right. */
  BEHIND: 5.1,
  LOOK: 6,
  /** Then on what is there: this long at the least, and until there is a ship to be aboard, but no longer than this for all of it. Then the cut to the Commons. */
  THERE: 2,
  LONGEST: 46,
  /** Where the eye is as it begins, and how fast it drifts forward meanwhile; once there is only the warp to look at the drift dies away over so long. */
  EYE: [-15.6, 3.3, 6.2],
  DRIFT: 0.34,
  DRIFT_DIES: 9,
  /** Where it looks before the turn and after it, and through which lens. */
  FROM: { YAW: -12, PITCH: -7.2, LENS: 44 },
  TO: { YAW: 62, PITCH: 4.5, LENS: 39 },
  /** The caption comes this long into the turn, as the warp comes into the picture, and is up for so long once it is typed: past the cut, which takes it away. */
  CAPTION_AT: 3.7,
  CAPTION_HOLD: 3.4,
  /**
   * The warp: where it is; how big, as the hole's own radius against how far off it is; how much that swells and sinks as it breathes, and how
   * long a breath is; how far round it the sky is bent (in its radii); and the light behind it that is drawn out into the ring: how far off its middle that
   * is and how wide (degrees), and how bright.
   */
  WARP: { YAW: 65.5, PITCH: 6.2, SIZE: 0.00092, BREATH: 0.24, SECONDS: 5.4, REACH: 70, RING: { OFF: 0.48, WIDE: 1.35, STRENGTH: 0.12 } },
} as const;

/** On-screen furniture: the controls panel's slide (src/ui/ControlsPanel.ts) and the coach marks' fade (src/ui/CoachMark.ts), in seconds. */
export const HUD = {
  CONTROLS_SLIDE: 0.2,
  COACH_FADE: 0.18,
  /** The pause before a puzzle's first coach mark, so the panel has finished opening. */
  COACH_DELAY: 0.35,
} as const;

/** The seven levels' cards (src/ui/LevelCard.ts), in seconds. */
export const LEVELS = {
  /** How long a card stays up: a level's name as it starts, "complete" as it ends. */
  CARD_SECONDS: { start: 2.2, complete: 1.6 },
  /** The fade out, before the next card may come in. */
  CARD_FADE: 0.3,
  /** How often a waiting card looks for an open panel to have closed. */
  PANEL_POLL: 0.15,
} as const;

/** The background sound of each part of the ship (src/audio/zoneBeds.ts). */
export const AMBIENCE = {
  /** A new zone's sound takes over only once the player has been in it this long (seconds): standing in a doorway does not flutter. */
  DWELL: 0.2,
  /** One bed fading out as the next fades in (seconds). */
  CROSSFADE: 1.4,
  /** The time constant of the beds coming up when the power returns (seconds): most of the way in about a second. */
  POWER_RISE: 0.35,
  /** With the power out: this share of the level, and nothing above this frequency (Hz). */
  DARK_LEVEL: 0.5,
  DARK_CUTOFF: 420,
  LIT_CUTOFF: 9000,
} as const;

/**
 * Day 22's signal, as Comms has it (src/ship/zones/rooms/comms.ts): long and short, the same sixteen
 * steps over and over. The oscilloscope draws it, the printer prints it and the headset plays it.
 */
export const SIGNAL = { STEPS: '1101001110100010', SECONDS: 0.12 } as const;

/** The doors that open as a player walks up (src/ship/interior/autoDoor.ts): metres and seconds. */
export const AUTO_DOOR = {
  /** They part this far out, which at a sprint is just in time, and close behind someone this far on. */
  OPEN_WITHIN: 3.3,
  SHUT_BEYOND: 4.3,
  /** A metre to one side of the doorway counts as this many metres away from it: walking past along the wall leaves it shut. */
  ASIDE: 1.6,
  SECONDS: 0.5,
} as const;

/**
 * The two engines' drives (src/ship/zones/engine). One cycle is a wave of four piston strokes running
 * fore to aft; the core flares at the end of each stroke and most at the last, the relief valves vent
 * with it, and every few cycles the pressure stack over the drive opens. Pistons, light, steam, shake
 * and sound all read one clock (engine/clock.ts), so they cannot drift apart.
 */
export const ENGINE = {
  /** Seconds a cycle takes: at full power, and idling with the ship's power out. */
  CYCLE: 1.6,
  IDLE_CYCLE: 5.6,
  /** Seconds from idling to full speed once the power returns. */
  SPIN_UP: 3.5,
  /** How far a piston travels (metres), and the share of that it makes when idling. */
  STROKE: 0.5,
  IDLE_STROKE: 0.22,
  /** The starboard engine runs this share of a cycle behind the port one: from between them, a slow heartbeat. */
  OFFSET: 0.3,
  /** The pressure stack opens every this many cycles. */
  RELEASE_EVERY: 4,
  /** Most sprites of steam and dust alive at once in one engine room. */
  MAX_VAPOUR: 200,
  /**
   * The rumble in the view, at the Camera shake setting's full: how far it moves the eye beside the
   * drive (metres) and rolls it (degrees), how much of it is the steady turbine and how much each
   * stroke, how many times stronger it is as the stack opens, and the distances from the drive's axis
   * between which it fades away. All of it is slow (3 to 8 a second) and small: it is felt, not seen.
   */
  RUMBLE: { MOVE: 0.009, ROLL: 0.16, STEADY: 0.45, STROKE: 0.75, RELEASE: 2.2, NEAR: 2.6, FAR: 10 },
} as const;

/** How the engines are heard (src/audio/engineSound.ts). */
export const ENGINE_SOUND = {
  /** The whole engine's level, and each piston's knock within it. */
  LEVEL: 0.55,
  STROKE: 0.34,
  /**
   * By how many doorways stand between the listener and the engine's room: the highest frequency that
   * comes through (Hz), and how much. Past the last it is not heard at all.
   */
  WALLS: [
    { cutoff: 15000, gain: 1 },
    { cutoff: 780, gain: 0.95 },
    { cutoff: 330, gain: 0.8 },
    { cutoff: 210, gain: 0.55 },
  ],
} as const;

/**
 * Relink, the ship's power bus on the wall panel in Electrical (src/ship/relink). The board itself, its
 * breakers and the stored solution are in relink/board.ts: change that and run tools/test-relink.mjs.
 */
export const RELINK = {
  /** Seconds the panel has been open (not counting while it is closed) before each rung of help. */
  HINT_ORION: 25,
  HINT_GHOST: 45,
  HINT_BUTTON: 70,
  /** With Engineering 2 or more, the first hint comes this much sooner (a multiplier). */
  ENGINEERING_HINT: 0.8,
  /** How long a ghost wire shows. */
  GHOST_SECONDS: 3,
  /** A refused cell flashes red this long. */
  REFUSE_SECONDS: 0.12,
  /** A circuit's one pulse as it is joined. */
  JOIN_PULSE: 0.45,
  /** The panel closes by itself this long after the board is solved: once the breakers are up (RELINK_CABINET). */
  SOLVED_CLOSE: 1.5,
  /** Smallest cell on screen, in CSS pixels, and a cell's size at 1080p. */
  MIN_CELL: 48,
  CELL_PX: 112,
  /** Screen height taken by the line over the board, the line under it and the strip below for ORION's (relink.css), and the width kept clear beside it. */
  CHROME_PX: 158,
  SIDE_PX: 48,
} as const;

/** The opened cabinet Relink's board hangs in (src/ship/relink/cabinet.ts): decoration, all of it. Sizes are in the board's cells. */
export const RELINK_CABINET = {
  /** The room inside it at each side of the board, and the most of what the window has there that it may take. */
  BAY: 2.3,
  BAY_MOST: 0.53,
  /** Its door: seconds to swing open, how far (degrees), and how far off the eye is, in window widths. */
  DOOR: { SECONDS: 0.4, OPEN: 117, EYE: 1.6 },
  /**
   * The needle of BUS LOAD, from 0 to 1 across its dial: where it stands with every circuit joined, where the green
   * begins, and its spring (a second's pull back to where it is going, and how soon it stops swinging).
   */
  LOAD: { FULL: 0.93, GREEN: 0.84, STIFF: 130, DAMP: 12 },
  /** The breakers, once the board is solved: seconds to the first, between two of them, and for one to go over. */
  BREAKERS: { COUNT: 3, FIRST: 0.22, EVERY: 0.24, SECONDS: 0.11 },
  /** The loose cables: how far they swing by themselves (degrees), how long a swing is, and what the door adds as it opens. */
  SWAY: { DEGREES: 1.1, SECONDS: 3.7, DOOR: 5, DOOR_DIES: 1.1 },
  /** The one that sparks: seconds from one to the next, the least and the most, how long one lasts, and how far it throws. */
  SPARK: { EVERY: [3.4, 6.8], SECONDS: 0.24, REACH: 0.3 },
  /** Specks of dust in each side, and how often a second what moves is painted. */
  DUST: 20,
  FRAMES: 30,
} as const;

/**
 * Bypass, the hotwire box beside each door (src/ship/bypass). Voltages are the ratings of the parts
 * each copper end's wire runs to, the ends numbered left to right (art.ts draws which part that is).
 * `band` is the green arc's share of the gauge's scale; `sweep` is the seconds the needle takes to
 * cross it once.
 */
export const BYPASS = {
  TARGET_VOLTS: 12,
  /** Good sparks that open the lock. */
  SPARKS: 3,
  /**
   * Seconds a spark takes to recharge. One made sooner does nothing and starts the wait again, so
   * mashed keys cannot open a lock by luck (three sparks 0.1 s apart used to fit inside one pass of
   * the green arc). Two sparks a player means are a pass of the needle apart, 0.8 s or more.
   */
  RECHARGE: 0.3,
  /**
   * A spark that misses the green arc by no more than this many seconds of the needle's travel is a
   * slip: the bolt goes forward a notch, as a miss always did. One made further off trips the bus:
   * the bolt falls right back, and no spark counts for TRIP seconds, doubling with each trip since
   * the last good spark, up to TRIP_MAX. Someone watching the needle does not spark that far off;
   * someone tapping without looking does most of the time, and used to open door A in about six
   * tries in ten inside a minute (DECISIONS D-54, tools/test-bypass.mjs).
   */
  NEAR_MISS: 0.2,
  TRIP: 2,
  TRIP_MAX: 8,
  /** Door A, the Flight Bay's: lock solenoid, door motor, frame lamp, door display, as the picture has them. */
  A: { volts: [12, 48, 24, 5], band: 0.22, sweep: 1.1, bandMoves: false, tornSticker: false },
  /** Door B, the pilot's: one more wire, all five blackened and tangled, a narrower arc that moves, and a torn feed plate. */
  B: { volts: [15, 3, 24, 12, 9], band: 0.16, sweep: 0.85, bandMoves: true, tornSticker: true },
  /** Seconds without the right wire before the feed's plate pulses, and before the wire's end glints. */
  HINT_STICKER: 12,
  HINT_GLINT: 25,
  /** Misses in a row before the arc widens and the needle slows (never said to the player). */
  MISS_STREAK: 4,
  EASE_BAND: 1.25,
  EASE_SPEED: 0.8,
  /** Engineering 2: the green arc is this much wider. */
  ENGINEERING_BAND: 1.2,
  /** The panel closes by itself this long after the lock opens. */
  SOLVED_CLOSE: 0.9,
} as const;

/**
 * Clearance, the debris laser in the gunner's turret (src/ship/clearance). Angles are degrees,
 * distances metres from the turret, speeds metres a second. Only rocks: nothing here is a weapon
 * or a target that can be hurt.
 */
export const CLEARANCE = {
  /**
   * How far the turret turns each way. The flat front pane of the bay is 44 degrees to either side of
   * the seat, and the rocks come through that pane alone (WAVES, `arc`): the turret turns far enough
   * to put the crosshair on the widest of them (the halves of a split rock part a little) and no further.
   */
  YAW_LIMIT: 40,
  PITCH_LIMIT: 24,
  /** Keyboard aiming: top speed, and the seconds it takes to reach it (small corrections stay small). */
  KEY_TURN: 75,
  KEY_RAMP: 0.25,
  /** Mouse aiming, degrees per pixel. */
  MOUSE_TURN: 0.09,
  /** Seconds between shots; holding the button repeats. */
  COOLDOWN: 0.2,
  /** How long the beam is drawn. */
  BEAM_SECONDS: 0.09,
  /** The beam snaps to a rock whose edge is within this of the crosshair. */
  ASSIST: 2.5,
  /** A rock this close bumps the shield. */
  SHIELD_LINE: 6,
  /** Bumps a wave allows; the last one restarts that wave. */
  SHIELDS: 3,
  RECHARGE_SECONDS: 1.5,
  /** After this many restarts of one wave, its rocks come this much slower (never said). */
  EASE_AFTER: 2,
  EASE_SPEED: 0.7,
  /**
   * The pause between rounds, while "ROUND 2" is on screen, and the scan before the first, which is
   * as long as the line that says why the rocks have to go takes to read.
   */
  WAVE_PAUSE: 2.2,
  INTRO_SECONDS: 4.5,
  /** How long "ROUND 1" stays up, and a "+1" where a shot lands (seconds). */
  ROUND_SECONDS: 1.9,
  HIT_SECONDS: 0.75,
  /** Aim assist: how fast the turret turns itself onto the next rock (degrees a second). */
  ASSIST_TURN: 150,
  /** Aim assist is offered once this many rocks have reached the hull, or a round has been dealt again. */
  OFFER_AFTER_BUMPS: 2,
  /** How far out a rock appears. */
  SPAWN_DISTANCE: 70,
  /** Radius by size, and the hits each takes. A large rock splits into two small ones. */
  RADIUS: { small: 0.7, medium: 1.3, large: 2.2 },
  HITS: { small: 1, medium: 1, large: 2 },
  /**
   * The three rounds. Rocks arrive in groups of `group` (0.35 s apart within one), `gap` seconds
   * between groups; `arc` is the width of sky they come from, every one inside the front pane. The
   * beam is instant and reaches a rock as soon as it appears, so the game is as long as this
   * schedule: tools/test-clearance.mjs holds a competent player's run to 35 to 50 s. The third round
   * is the second with one more rock and one small one, a little faster: the playtests found the old
   * third (two fast small rocks across 140 degrees) too much.
   */
  WAVES: [
    { medium: 4, large: 0, small: 0, gap: 2, group: 1, speed: 9, smallSpeed: 9, arc: 50 },
    { medium: 4, large: 1, small: 0, gap: 5.2, group: 2, speed: 10.5, smallSpeed: 10.5, arc: 56 },
    { medium: 5, large: 1, small: 1, gap: 5, group: 2, speed: 11.5, smallSpeed: 13, arc: 60 },
  ],
  /** Most rocks and dust motes alive at once (pooled: nothing is allocated mid-game). */
  MAX_ROCKS: 30,
  MAX_DUST: 300,
} as const;

/**
 * ORION's walking frame (src/ship/orion): four slabs on one axle. Lengths are metres, angles radians,
 * times seconds of game time. The leaf modules there take this table as an argument, so
 * tools/test-orion-walk.mjs and tools/test-orion.mjs run them in Node on these same numbers.
 */
export const ORION = {
  /** The body at rest: four slabs side by side, each `SLAB_W` wide with `SLAB_GAP` between, `SLAB_D` deep and `HEIGHT` tall. */
  HEIGHT: 1.56,
  SLAB_W: 0.2,
  SLAB_D: 0.26,
  SLAB_GAP: 0.012,
  /** The shared axle's height over the deck with every leg at its rest length. */
  AXLE: 1.26,
  /** How much shorter and longer than `AXLE` a leg can telescope. */
  LEG_IN: 0.24,
  LEG_OUT: 0.28,
  /** A pad's side play under its leg, and how far its turntable turns either way. */
  PAD_FLOAT: 0.04,
  PAD_TURN: 1.05,

  /**
   * Walking. How many steps a second it takes at a speed (m/s), read between the rows: at a stroll, one and a half of 1.2 m; at a run, never more than
   * two. So it goes faster by stepping longer, and a step is `speed / cadence` long, `STRIDE_MIN` at the least.
   */
  CADENCE: [[0, 1.1], [1.8, 1.5], [3.8, 1.85], [5.6, 1.96], [6.6, 2]],
  STRIDE_MIN: 0.5,
  /** The farthest its two pairs of pads are ever set apart on the deck. The rest of a longer step, if that is `GLIDE_LEAST` or more, it is off the deck: `GLIDE_SECONDS` at the most. */
  STRIDE_MAX: 1.7,
  GLIDE_LEAST: 0.06,
  GLIDE_SECONDS: 0.24,
  /** The share of the pendulum's rise and fall the axle keeps; the legs telescope for the rest. */
  VAULT: 0.25,
  /** With steps of `GLIDE_FULL` and more it rides at this height instead, dipping this much over the pads that carry it and rising as much off the deck. */
  GLIDE_FULL: 2.6,
  GLIDE_AXLE: 1.19,
  GLIDE_BOB: 0.035,
  /** A swinging pad's height at mid-swing: this, plus this much for each metre of the step, and no more than this. */
  LIFT: 0.06,
  LIFT_PER_STRIDE: 0.03,
  LIFT_MOST: 0.11,
  /** A pad in the air leaves the deck and meets it standing still over it for swings of up to so many metres of the frame's way; in longer ones it is going with the frame as it does. */
  SWING_DRAG: 1.45,
  /** The share of a step, at each end, with both pairs on the deck: less, and then none, in steps too long for the slabs to reach that far. */
  DOUBLE_SUPPORT: 0.07,
  /** The least time (seconds) a walking step may have its pads off the deck. Where a halt leaves less than that for its closing step, it comes to rest over the pads as they are and sets them square standing. */
  STEP_LEAST: 0.12,
  /** The least a whole step may take (the first and the last are half of one): a short one is taken slowly. */
  STEP_SECONDS: 0.48,
  /** It has the speed it was told in this long, and stands in this long from the speed it had, within these limits (m/s²). */
  START_SECONDS: 0.4,
  ACCEL_LEAST: 4,
  ACCEL: 12,
  STOP_SECONDS: 0.5,
  DECEL_LEAST: 3.2,
  DECEL: 9,
  /** Told to stop in a long step, it brings the pair in the air down no sooner than this after it left the deck (seconds). */
  CUT_SECONDS: 0.4,
  /** The body leans into a turn: this many radians for each radian it still has to turn, before it does, and this many for each m/s² of the turn it is making, `LEAN` at most. And this many from side to side as it steps. */
  LEAN: 0.07,
  LEAN_LEAD: 0.12,
  LEAN_TURN: 0.012,
  LEAN_RATE: 7,
  SWAY: 0.014,
  /** The speed it never drops under while a step is unfinished, so a stride always completes. */
  CREEP: 0.1,
  /** Told to stop in mid-step, the least pace it finishes that step at. */
  STEP_PACE: 0.9,
  /** Closer than this to where it was told to stop counts as there. */
  ARRIVE: 0.04,
  /** Turning on the move, round the pair that carries it: the rate at most, how fast that rate may change (rad/s²), and the sideways pull (m/s²) a turn may ask of it at speed; the side play a pad may spend, and how far one pad of a pair may sit ahead of the other. */
  TURN_RATE: 3.2,
  TURN_GAIN: 6,
  TURN_SLEW: 20,
  TURN_ACCEL: 8,
  WALK_FLOAT: 0.034,
  WALK_SKEW: 0.15,
  /** A step begun `TURN_STEP_AT` or more off its way is this share of its usual length. */
  TURN_STEP: 0.9,
  TURN_STEP_AT: 0.5,
  /** Turning on the spot: one pair holds, the other lifts and comes round. The side play one twist may spend, and the widest it may be. A twist takes a tenth of a second more than its angle at `PIVOT_RATE` would, and `PIVOT_SECONDS` at least; it is eased, so at its quickest it turns at up to about one and a half times `PIVOT_RATE`. Then the lift. */
  PIVOT_FLOAT: 0.03,
  PIVOT_MAX: 0.7,
  PIVOT_RATE: 3.3,
  PIVOT_SECONDS: 0.22,
  PIVOT_LIFT: 0.035,
  /** It turns on the spot before setting off when it faces more than this far off its way, and stops to do so when a turn on the move falls this far behind. */
  PIVOT_FIRST: 0.42,
  PIVOT_STOP: 0.85,
  /** The small bounce as it comes to rest. */
  SETTLE: { omega: 17, zeta: 0.42 },
  SETTLE_KICK: 0.05,
  /** Standing taller or shorter (speaking, parked): how fast the axle follows. */
  RISE_RATE: 7,

  /** Its lamps (body.ts): their two colours, how bright one at full is (under what blooms), and how fast one changes. */
  LAMP_AMBER: 0xd9a441,
  LAMP_COOL: 0xcfe4ff,
  LAMP_GAIN: 1.5,
  LAMP_RATE: 5,
  /** Each lamp's level in each state: the corner lamp, the side markers, the collar bar, the display's three lines, its cursor. */
  LAMPS: {
    sleep: [0.2, 0, 0, 0, 0, 0, 0],
    idle: [0.7, 0, 0.16, 0.3, 0, 0, 0.45],
    talk: [0.3, 0, 0.7, 0.85, 0.85, 0.85, 0.8],
    lead: [0.8, 0.7, 0.45, 0.55, 0.55, 0, 0.45],
    wait: [0.9, 0.7, 0.16, 0.3, 0, 0, 0.45],
  },
  /** Waiting, the corner lamp blinks this often, down to this share of its level; talking, the display's lines step this often. */
  WAIT_BLINK_HZ: 0.8,
  WAIT_BLINK_LOW: 0.25,
  TALK_STEP_HZ: 4,
  /** Farther from the eye than this, its body is stood and posed only this often (seconds), all of it at once. */
  LOD_FAR: 14,
  LOD_SECONDS: 0.05,

  /**
   * Its sounds (audio/orionSounds.ts), all quieter than the player's own footstep (0.06). How loud
   * each is close by: a pad coming down at a walk, a servo, the click as it comes to rest, the two
   * notes as it is hailed or speaks, the hum of it standing awake. They fall to half at `HEAR_HALF`
   * metres and are silent beyond `HEAR_FAR`; `PAN` is how far to one side a sound from that side sits.
   */
  SOUND: { STEP: 0.045, SERVO: 0.016, CLICK: 0.04, CHIRP: 0.028, HUM: 0.004, HEAR_HALF: 4.5, HEAR_FAR: 24, PAN: 0.7 },

  /** Its corner lamp in the dark ship: a light of its own (Orion.ts), its colour, strength and reach, and where that is: this high, and this far out from the slabs toward the player, so that it falls on the deck between them and on the slabs alike. */
  LIGHT: { COLOR: 0xffb45a, STRENGTH: 11, REACH: 9, HEIGHT: 1.3, OUT: 1.15 },
  /** Nearer the eye than this it is not drawn. */
  CLOSE: 0.55,

  /** In the game (Orion.ts). Put down by the player, it stands between these distances from them, for choice this far. */
  BOARD_NEAR: 2.5,
  BOARD_FAR: 6,
  BOARD_WANT: 4,
  /** It does not stand about within this of anything the player walks up to and uses. */
  KEEP_OFF: 1.3,
  /** E is offered on it from this far, and from farther to a player who has stopped, on a box this much bigger all round than the body. */
  TALK_RANGE: 3.2,
  TALK_FAR: 7.5,
  TALK_PAD: 0.08,

  /** Finding its way (nav.ts). The deck is read in squares this far across. */
  CELL: 0.25,
  /** The room it likes between its middle and anything solid, and the least it accepts in a tight place. Its own half-width is 0.42 to the face of an outer slab and 0.45 to the cap on the axle's end. */
  CLEAR: 0.8,
  CLEAR_TIGHT: 0.56,
  /** A way asked for from where it could not stand itself (a player between the tables) begins with the straight walk, this clear of everything, to the nearest place it could: no farther off than this. A way to such a place ends at the nearest it could stand, as near as this too. */
  START_WALK: 0.2,
  START_FAR: 6,
  /** What it can step over, and how much more than its own height it wants overhead. */
  STEP_OVER: 0.05,
  HEADROOM: 0.14,
  /** How far out from a doorway, on its centre line, it lines up to go through; how far along the wall from a shut door's edge it waits. */
  DOOR_LINEUP: 0.9,
  DOOR_BESIDE: 0.9,
  /** In a doorway: this near it on either side. */
  DOORWAY: 1.15,
  /** Where it will not stand about: this far out from any doorway and this far to each side of it, and this close to the straight line between two of a room's doorways. */
  MOUTH: 2.2,
  /** The same before a door that opens by itself: nobody's way goes through one, and in the passages a full mouth before each would leave it nowhere to stand. */
  MOUTH_AUTO: 1.1,
  MOUTH_SIDE: 0.5,
  LANE: 0.9,
  /** Choosing a place to stand: what a place against a wall is worth, and what one off the doorway-to-doorway lines is, in metres of extra distance. */
  SPOT_WALL: 1.5,
  SPOT_LANE: 2.5,

  /** What it does (mind.ts). How fast it walks at most: leading, ahead of a player who runs or has passed it, catching them up, getting out of their way, on its own errands, and where the deck is tight. */
  SPEED_LEAD: 5,
  SPEED_RUN: 6.6,
  SPEED_FOLLOW: 5,
  SPEED_MEET: 2.6,
  SPEED_STROLL: 1.8,
  SPEED_TIGHT: 2.4,
  /** An errand longer than this is walked at the leading pace. */
  STROLL_WITHIN: 9,
  /** A corner sharper than this it stops at and turns on; a gentler one it takes on the move, from this far short of it if the way across is clear. */
  CORNER: 0.5,
  CORNER_REACH: 0.6,
  /** A corner up to this sharp is rounded where there is room, `ROLL_ROOM` more than a way needs, round it and as far again past it: it leaves one leg `ROLL_LEAD` short of the corner and joins the other as far past it, given `ROLL_SPARE` more of straight way at each end. It slows to `SPEED_ROLL` for that, braking this hard (m/s²), and keeps to it until it faces within `ROLL_OFF` of its way. */
  CORNER_ROLL: 0.95,
  ROLL_LEAD: 1,
  ROLL_SPARE: 0.3,
  ROLL_ROOM: 0.15,
  SPEED_ROLL: 1.7,
  ROLL_BRAKE: 3,
  ROLL_OFF: 0.25,
  /** A turn on the move swings it wide of the line it turns onto, on the side it was going: at most `SWING` for each radian turned, and for each m/s it is doing `SWING_LAG` more and `SWING_TURN` more again for each radian. It looks this many seconds' walking down the new line. A turn that swings it under `SWING_FREE` needs no more room than its way has. */
  SWING: 0.3,
  SWING_LAG: 0.19,
  SWING_TURN: 0.5,
  SWING_SECONDS: 1.3,
  SWING_FREE: 0.1,
  /** A way found while it is walking it takes up only if the deck is clear that wide along it, and it can stop for the first sharp corner in it with this to spare. Till then it keeps to the way it has, looking again this often. */
  JOIN_SPARE: 0.3,
  JOIN_LOOK: 0.3,
  /** Standing this close to a corner, or to the end of its way, counts as at it. */
  CORNER_AT: 0.25,
  ARRIVE_BAND: 0.1,
  /** A player is in its way when its way comes nearer them than `PASS`, or than it stands now if that is nearer still, less `PASS_SPARE`: looked for this far ahead, and farther at a pace it needs more room to stop from. One standing still in its way it finds a way round, `PASS` off them; one walking, or with no room to go round, it stops `GIVE_WAY` short of. */
  GIVE_WAY_AHEAD: 3,
  PASS: 1,
  PASS_SPARE: 0.1,
  GIVE_WAY: 1.3,
  /** Seconds between looking again for the way to a player who keeps moving, and without getting nearer before it looks for another way. */
  REPLAN: 0.6,
  STUCK_SECONDS: 3,
  /** Asleep it sits this much lower; waking takes this long. */
  CROUCH: 0.16,
  WAKE_SECONDS: 2.6,
  /** Spoken to, it turns to the player when they are more than this off the way it faces; and stands this much taller. */
  ATTEND_ANGLE: 0.25,
  TALK_RISE: 0.03,
  /** Following: it sets off when the player is farther than `FOLLOW_FAR` and stops `FOLLOW_NEAR` short of them, `FOLLOW_SIDE` to one side of the way they came where there is room, so that turning back they pass it. */
  FOLLOW_NEAR: 2.1,
  FOLLOW_FAR: 3.4,
  FOLLOW_SIDE: 0.9,
  /**
   * Leading: about `LEAD_GAP` ahead of a player who is coming along, `LEAD_MORE` more for each m/s they run, making up what it is short of that
   * `LEAD_PULL` m/s faster for each metre. It stops and turns to look when they drop `LEASH_FAR` back, and goes on once they are within
   * `LEASH_NEAR`; it goes back for them when it has not seen them for `LOST_SECONDS`. With them within `THERE` of the thing it goes and stands by it.
   */
  LEAD_GAP: 4.4,
  LEAD_MORE: 0.4,
  LEAD_PULL: 1.7,
  /** Stopped, it is off again when they are within `LEAD_GAP` and as far besides as they come in this many seconds. */
  HEAD_START: 0.55,
  LEASH_FAR: 8,
  LEASH_NEAR: 5,
  LOST_SECONDS: 1.4,
  /** Stopping for them, it does not come nearer than this to do it; and it stands where it is for this long before it goes to a better place. */
  HOLD_NEAR: 2.2,
  HOLD_AFTER: 0.7,
  THERE: 4.5,
  /** Seconds between looking for the player's way again. */
  LOOK: 0.25,
  /**
   * Leading, it does not stop at corners (mind.ts, `stride`): it makes for a point `SIGHT` on along its way, and `SIGHT_MORE` more for each m/s, no
   * farther than it has a clear line to. It looks `TURN_AHEAD` on for the next turn, and as far again as it takes to slow: past one sharper than
   * `TURN_GENTLE`, or than `TURN_SHARP`, no quicker than these, and slower yet where at that pace it would swing within `CLEAR_LEAST` of something:
   * striding, it turns `TURN_MOST` rad/s at most, and at speed `TURN_FAST` less `TURN_LOSS` for each m/s, once it has come into the turn: `TURN_LATE` tenths of a second. With less than `ROOMY` round its
   * middle, as in a doorway, it does not try to go round the player. More than `STRAY` off its way it looks for another.
   */
  SIGHT: 1,
  SIGHT_MORE: 0.35,
  TURN_AHEAD: 1.4,
  TURN_GENTLE: 0.4,
  TURN_SHARP: 0.95,
  SPEED_GENTLE: 4.6,
  SPEED_SHARP: 3.6,
  SPEED_PINCH: 2.5,
  SPEED_SLOW: 1.3,
  ROOMY: 0.8,
  CLEAR_LEAST: 0.6,
  TURN_MOST: 1.15,
  TURN_FAST: 1.5,
  TURN_LOSS: 0.1,
  TURN_LATE: 3,
  STRAY: 1.5,
  /** Less than `PASSED` ahead of the player for `PASSED_SECONDS`, it is put down farther on, between these distances from them and no farther than it would wait, if there is a place there that nobody could see; otherwise it catches up on foot. `VIEW` is half of what a wide window shows of what is before them. */
  PASSED: 0.8,
  PASSED_SECONDS: 0.5,
  SLIP_NEAR: 4,
  SLIP_FAR: 8,
  VIEW: 1.05,
  /** Where it stops on bringing the player to something: this far from where they will stand, and this far off the line from there to the thing. */
  STOP_NEAR: 1.2,
  STOP_FAR: 3.2,
  STOP_WANT: 1.8,
  STOP_OFF: 0.8,
  /** Pointing something out: how far the raised slab swings and shortens, for how long, and how long it tries to get turned first. */
  SHOW_PITCH: 0.5,
  SHOW_SHORTEN: 0.1,
  SHOW_SECONDS: 2.2,
  SHOW_PATIENCE: 4,
  /** In a doorway or the like, it looks this far for a better place to stand. */
  STAY_FAR: 5,
  /** It steps aside for a player walking faster than `YIELD_SPEED` whose line passes within `YIELD_SIDE` of it, once they are `YIELD` metres off plus `YIELD_LEAD` seconds of their walking. */
  YIELD: 1.7,
  YIELD_LEAD: 1.4,
  YIELD_SPEED: 0.8,
  YIELD_SIDE: 0.8,
  /** Having stepped aside it does not again for this long, so a player walking up to it gets there. */
  YIELD_AGAIN: 4,
  /** Where it steps to, and anywhere else it chooses to stand: this far clear of the player's line as far ahead as they walk in `YIELD_AHEAD` seconds. */
  YIELD_AHEAD: 1.2,
  YIELD_TO: 1.1,
  /** It turns to a player who has been within `GLANCE`, and slower than `GLANCE_SLOW`, for `GLANCE_AFTER` seconds; and again once they are `GLANCE_ANGLE` off the way it faces. */
  GLANCE: 5,
  GLANCE_AFTER: 0.8,
  GLANCE_SLOW: 1.2,
  GLANCE_ANGLE: 0.6,
  /** Standing about, a small adjustment every so many seconds: a slight turn and back, or a slab eased up and set down. */
  FIDGET_MIN: 7,
  FIDGET_MAX: 16,
  FIDGET_SWAY: 0.1,
  FIDGET_PITCH: 0.16,
  FIDGET_SHORTEN: 0.05,
  FIDGET_SECONDS: 1.4,
  /** How often, standing about, it takes stock of where the player is. */
  CHECK_EVERY: 1,
} as const;

/** The destination marker (src/ui/DestinationMarker.ts): shown only to somebody who has not got there by now. */
export const MARKER = {
  /** Seconds on one objective before it comes up, and in the run. */
  AFTER: 45,
  AFTER_RUN: 30,
  /** How long it takes to fade in. */
  FADE: 3,
  /** How far above the thing it hangs, and how far in from the screen's edge it waits while that is out of sight (pixels). */
  ABOVE: 0.55,
  INSET: 62,
  /** The minimap's dot and the marker share a colour. */
  COLOR: 0xd9a441,
} as const;

/** The ship's rooms are seen through this lens (degrees, up and down): a scene that takes a longer one gives it back. */
export const ROOM_LENS = 62;

/** Speaking (src/ui/say.ts) and conversations (src/ui/Conversation.ts, src/ship/story): a line is up this long and this much more a word. */
export const SPEECH = {
  SECONDS: 1.9,
  PER_WORD: 0.27,
  /** Between two lines of one exchange. */
  GAP: 0.2,
  /** In a conversation, how long a line is up before what can be said to it is, under it: long enough to read. */
  READ: 0.7,
  READ_WORD: 0.13,
  /** HAUL-9's clamp is given up when the player goes this much farther off than the prompt's range. */
  LEAVE: 1.6,
  /**
   * The eye on whoever is spoken to: this long there and back (seconds), a step of this many metres at the most, a lens between these two (degrees),
   * their face this far to the left of the middle and this far above it (shares of half the picture), and how closely it goes with them if they move.
   */
  FRAME: { SECONDS: 0.5, STEP: 1.6, LENS: [26, 48], LEFT: 0.3, UP: 0.2, FOLLOW: 5 },
} as const;

/** The people aboard (src/ship/crew): how fast they walk and run. */
export const CREW = { WALK: 1.45, RUN: 5.2 } as const;

/** What is drawn more simply, or not at all, from far enough off (metres, through the ROOM_LENS). */
export const FAR_OFF = {
  /** From farther than this somebody is drawn with their other body, of two fifths of the triangles: on Performance, and above it. */
  PERSON: { LOW: 2.4, FULL: 6 },
  /** Their distance has to come back by this much before they are drawn whole again. */
  PERSON_BACK: 0.2,
  /** The Watch Room's status lights, a centimetre or two each: from this near the middle of it. */
  STATUS_LIGHTS: 24,
} as const;

/** The prologue (src/ship/story/prologue.ts): seconds. */
export const PROLOGUE = {
  /** Carrow says where the coffee is to somebody who has stood this long at the table, this near its middle (seconds, metres). */
  HINT_AFTER: 6,
  HINT_WITHIN: 4,
  /** The mug: seconds to lift it off the tray, how long it is in the hand, and how long it takes to reach the deck; and where the hand has it, from the eye (metres: across, up, ahead). */
  MUG: { TAKE: 0.4, DROP: 1.15, FALL: 0.46, HAND: [0.17, -0.27, -0.46] },
  /** From the mug: the first shake, and ORION's first word. What follows goes by how long the lines take. */
  RATTLE: 0.4,
  FIRST_WORD: 1.0,
  /** How far the deck leans as the ship turns by itself, in degrees. */
  LEAN: 3.2,
  /** The white: how long it takes to fill the screen, and how long it stays before the black. */
  WHITE_UP: 1.5,
  WHITE_HOLD: 0.9,
} as const;

/**
 * The strike, the lockdown and what comes after (src/ship/story/lockdown.ts): seconds and metres. The doors are timed by
 * the lines: they begin with "Doors are closing!" and the last of them is down as the crew's last word is.
 */
export const LOCKDOWN = {
  /** How long a line is up when nobody has time for one: a moment, and a little for each word. Then the gap to the next. */
  SPOKEN: 1.15,
  SPOKEN_WORD: 0.2,
  SPOKEN_GAP: 0.12,
  /**
   * When each bulkhead starts down and when it is shut, as shares of the time the lines give them. The one before the
   * bridge corridor first, out of sight; then the rooms round the Commons; then the ways out of it, the crew's last.
   */
  DOORS: {
    spine: [0, 0.16],
    staffRoom: [0.02, 0.68],
    survey: [0.05, 0.73],
    crewQuarters: [0.09, 0.78],
    watch: [0.2, 0.92],
    electrical: [0.26, 0.95],
    port: [0.32, 0.975],
    aft: [0.46, 1],
  },
  /** The crew's door waits for them: how far down it is at each share of the time. */
  AFT_PATH: [[0.46, 0], [0.76, 0.24], [0.81, 0.3], [1, 1]],
  /** With the player on the far side of one, or under it, it stops here, this far off the deck; and comes down in this long once they are clear. */
  HELD_AT: 2.02,
  LET_GO: 1.7,
  /**
   * The look toward whoever is speaking: it turns until they are this near the middle of the view (radians), as fast as
   * the rest is far times PULL and no faster than FASTEST (radians a second), gathering and losing speed at EASE, for so
   * many seconds at most; and a player on the move no farther than WALKING. The player's own looking about (radians a
   * second) sends it away, for so long.
   */
  GLANCE: { IN_VIEW: 0.3, PULL: 2.2, FASTEST: 1.5, EASE: 5, SECONDS: 2.4, WALKING: 0.4, YIELDS_TO: 0.35, AWAY: 1.2 },
  /** The Med Bay's door opens for the crew when one of them is this near it, and shuts once the last is this far past it. */
  POD_DOOR: [3.6, 1.3],
  /** ORION at a sealed bulkhead: it is near enough to try it, the player near enough to see; and how long it waits for them, from when they could have. */
  TRY_WITHIN: 4.4,
  /** From the panel's refusal to what ORION says of it, and from that to the way to the next. */
  THEN: 0.55,
  /** The lights go out in the part of the ship this far behind the player. */
  BEHIND: 3.4,
} as const;

/** Passing out at the second bulkhead (src/ship/wake/cine/passingOut.ts), in seconds from when the view begins to swim. */
export const PASSING_OUT = {
  /** The knees go, and reach the deck; then the rest of the body does. */
  KNEES: 1.7,
  KNEEL: 2.3,
  FALL: 4.0,
  FLOOR: 4.55,
  /** ORION's last two lines. */
  STAY: 1.9,
  MAYDAY: 5.0,
  /** Everything is black by here. */
  BLACK: 7.9,
  /** One hard, short look at something that is not remembered: when it comes, how long it is. Then black again, and the white begins to come up. */
  FLICKER: 9.2,
  FLICKER_SECONDS: 0.4,
  WHITE: 10.5,
  /** The eye's height on the knees and on the deck, in metres. */
  KNEEL_EYE: 0.92,
  FLOOR_EYE: 0.2,
  /** Where the hand on the lever is seen from, and what the eye is on: the Bridge, in the ship's metres. */
  MEMORY: { EYE: [-13.7, 1.55, -9.22], LOOK: [-13.5, 1.14, -10.02] },
} as const;

/** The coffee machine on the prologue's quiet night (src/ship/zones/coffeeMachine.ts): metres and seconds. */
export const COFFEE_MACHINE = {
  /** The arrow over it: how tall, how far its tip is above the counter, how high it bounces and how often a second, and how long it takes to come and go. */
  ARROW: { TALL: 0.2, ABOVE: 1.14, BOUNCE: 0.06, HZ: 1.5, FADE: 0.18 },
  /** Its steam: how wide and tall, how thick, and how fast it climbs (times its own height, a second). */
  STEAM: { WIDE: 0.8, TALL: 1.25, STRENGTH: 2.4, CLIMB: 0.2 },
} as const;

/** The levels' statistics on a talk card: what an answer needs (src/ship/story/price.ts). */
export const TALK_STATS = { PERSUADE: 3, INSIGHT: 3 } as const;

/** The coolant loop (src/ship/coolant): see its board for the pipes themselves. */
export const COOLANT = {
  CELL_PX: 88,
  MIN_CELL: 44,
  TURN_SECONDS: 0.14,
  /** Seconds before ORION's hint, a pipe that is wrong glows, and "show me one" is offered. */
  HINT_GLOW: 40,
  HINT_BUTTON: 60,
  SOLVED_CLOSE: 1.6,
} as const;

/** The thaw (src/ship/thaw): a temperature held on a curve that drifts. Degrees Celsius, seconds. */
export const THAW = {
  SECONDS: 30,
  FROM: -4,
  TO: 36.6,
  /** Half the band's width, in degrees: out of it the count stops. */
  BAND: 3.4,
  /** Degrees a second heat adds and leaving it takes away, and how quickly either comes on. */
  HEAT: 6.2,
  COOL: 4.6,
  RESPONSE: 2.6,
  /** The curve wanders by this much, this slowly. */
  DRIFT: 3.2,
  DRIFT_SECONDS: 7,
  /** Outside the band for this long, the curve waits for the player. */
  PATIENCE: 0.6,
  /** With Engineering at 3 the band is this much wider. */
  ENGINEERING: 1.2,
} as const;

/** The spacewalk (src/ship/eva): along the tether between the ships, metres and seconds. */
export const EVA = {
  LENGTH: 400,
  /** Seconds across on the way out, and back on the winch. */
  OUT: 46,
  BACK: 24,
  /** How far from the tether the player can swing, and how fast. */
  REACH: 4.2,
  STEER: 6.5,
  RESPONSE: 0.28,
  /** Debris: seconds between pieces at the start and at the end, their size, and how fast one drifts across. */
  EVERY: [2.5, 1.55],
  EVERY_BACK: [1.6, 1.25],
  SIZE: [0.8, 1.7],
  DRIFT: 1.1,
  /** A knock: how long nothing else can touch the player, and how much of the suit it costs. The suit never fails: at its last it stops counting. */
  SAFE: 1.5,
  KNOCK: 0.2,
  /** TICK calls a piece out this long before it arrives. */
  CALL: 2.6,
} as const;

/** The check a repair ends in (src/ship/check): three kinds, all short. */
export const CHECK = {
  /** A needle and a green arc: presses to make, seconds the needle takes across, and the arc's share of the dial. */
  PRESS: { NEED: 3, SWEEP: 1.15, BAND: 0.24 },
  /** Lit keys, one after another: how many, and how long each waits. */
  KEYS: { NEED: 5, WAIT: 2.2 },
  /** Holding a pump's pressure: seconds in the green, and how fast it rises and falls. */
  HOLD: { NEED: 3.2, RISE: 0.62, FALL: 0.5, LOW: 0.52, HIGH: 0.86 },
  /** A strong part: one press or key fewer, this much less holding. Coffee: this much more green. */
  STRONG_HOLD: 0.62,
  COFFEE: 1.35,
} as const;

/** Coffee from BREW: steady hands for this long, in seconds. */
export const COFFEE_SECONDS = 240;

/**
 * The run (src/ship/story/run.ts): three stretches with a checkpoint at the start of each, then the lever.
 * `AT` is seconds from the stretch's start. Never more than two emergencies are up at once.
 */
export const RUN = {
  /** The pulse's countdown and the way to the Drift's edge when it begins. */
  PULSE: 180,
  EDGE_KM: 9000,
  /** Each stretch's length, and what breaks in it: which, when, and how long there is to mend it. */
  STRETCHES: [
    { seconds: 58, breaks: [{ kind: 'breach', at: 7, within: 44 }] },
    { seconds: 58, breaks: [{ kind: 'fire', at: 4, within: 48 }, { kind: 'dark', at: 27, within: 40 }] },
    { seconds: 44, breaks: [{ kind: 'coolant', at: 3, within: 42 }] },
  ],
  /** The lever: the last twenty seconds, and the player has this long to get to it before the stretch is run again. */
  LEVER: 20,
  /** Hull strength: what it starts at, and what an emergency left too long takes off. A backup drive core gives one more. */
  HULL: 100,
  MISS: 34,
  HIT: 4,
  MEND: 6,
  BACKUP: 20,
  /** A knock on the hull every so many seconds, at the start and at the end. */
  KNOCKS: [9, 5],
} as const;

/**
 * Navigation figures for the planets the title screen shows (galaxy/planetData.ts). Orbits are in
 * millions of km (Mkm) and match planetData's orbitRadius values.
 */
export const NAV = {
  /** Where the old game parked the Wren after the white sky. The Watch Room's desk chart still draws it there; the story leaves the planets to the title. */
  SHIP_ORBIT_MKM: 12,
  CRUISE_MKM_PER_DAY: 8,
  MARGIN_DAYS: 2,
  DAYS_PER_CELL: 2,
  /** The asteroid belt Kethra orbits just past, drawn on the solar chart. */
  BELT_INNER_MKM: 38,
  BELT_OUTER_MKM: 47,
  /** Where Kethra is when the Wren reaches it, as x, y, z from the sun. */
  KETHRA_ARRIVAL_MKM: [27.3, 4.2, 53.3],
} as const;
