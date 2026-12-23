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
   * console (CONSOLE), then the other way to the doors (DOORS), down at your own body (BODY), pushed
   * up onto a knee (KNEEL), stood (STAND), and turned to face the console, where control is given
   * (CONTROL). Hold Space to skip.
   */
  CEILING: 1.3,
  CONSOLE: 2.55,
  DOORS: 3.8,
  BODY: 4.7,
  KNEEL: 6.4,
  STAND: 7.65,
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
  /**
   * Every light coming back at once: the silence after the board closes, the stutters and how long
   * they take together, the snap to full, the turn to the doorway, and the status column lighting
   * bow to stern.
   */
  LIGHTS_SILENCE: 0.4,
  FLICKERS: 3,
  FLICKER_SECONDS: 0.75,
  LIGHTS_SNAP: 0.5,
  TURN_SECONDS: 1.2,
  COLUMN_SECONDS: 1.6,
  /** ORION's line that both Turret Bay doors have opened, this long after the lock gives. */
  BOTH_OPEN_AFTER: 1.1,
  /** A locked door, tried: how far it shudders and for how long. */
  DOOR_SHUDDER: 0.02,
  DOOR_SHUDDER_SECONDS: 0.15,
  /** A door sliding open. */
  DOOR_OPEN_SECONDS: 1,
  /** The pull-out to the whole ship: the hold at the helm, the push through the glass, the arc. */
  OUTRO_HOLD: 1.0,
  OUTRO_PUSH: 1.7,
  OUTRO_ARC: 4.6,
  /** The end card returns to the title by itself after this long with no input. */
  END_IDLE_SECONDS: 45,
} as const;

/**
 * The endings (src/ship/wake/performance.ts decides which; src/ui/EndCard.ts shows it).
 */
export const ENDINGS = {
  /** Seconds with no key, click or mouse movement before the secret ending (src/core/IdleWatch.ts). */
  IDLE_SECONDS: 300,
  /** The same, shortened for recording it (the ending shortcuts, src/debug/endings.ts). */
  IDLE_SECONDS_SHORT: 10,
  /** Smooth Ride: at most this many mistakes in the whole run. */
  SMOOTH_MAX_MISTAKES: 0,
  /** The aft check's reward (src/ship/wake/beats.ts, AFT_CHECKS): with all of it done, Smooth Ride allows this many more. */
  AFT_CHECK_FORGIVES: 1,
  /** Rough Trip: from this many mistakes the engine shows a warning too, and ORION says so at the helm. */
  ROUGH_MISTAKES: 6,
  /** The secret ending aboard: the jolt, then the dark, before the cut outside (seconds). */
  STRIKE_SHAKE: 0.9,
  STRIKE_HOLD: 3.6,
  /** The last shot: when the status readout comes up, and how long the ship's leaving (or drifting) is watched after the camera settles. */
  OUTRO_STATUS_AT: 2.2,
  OUTRO_DEPART: 2.6,
} as const;

/** The two prompts after waking (src/ui/Tutorial.ts): how much of each the player must do. */
export const TUTORIAL = {
  /** Looking around: this much turning of the view, in radians. */
  LOOK: 0.6,
  /** Walking: this far, in metres. */
  MOVE: 1.2,
} as const;

/** On-screen furniture: the controls panel's slide (src/ui/ControlsPanel.ts) and the coach marks' fade (src/ui/CoachMark.ts), in seconds. */
export const HUD = {
  CONTROLS_SLIDE: 0.2,
  COACH_FADE: 0.18,
  /** The pause before a puzzle's first coach mark, so the panel has finished opening. */
  COACH_DELAY: 0.35,
} as const;

/** The three levels' cards (src/ui/LevelCard.ts), in seconds. */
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

/** The yellow objective arrow (src/ui/ObjectiveArrow.ts). */
export const ARROW = {
  COLOR: 0xffd23f,
  HEIGHT: 0.35,
  /**
   * How far above the target's interaction point it floats, and its bounce: thrown up `BOUNCE` metres
   * and falling back as a ball does, `BOUNCE_HZ` times a second. Reduced motion keeps this share of it.
   */
  ABOVE: 0.5,
  /** The chevron at the screen's edge, shown while the objective is out of sight: its size in pixels, and how far in from the edge it sits. */
  EDGE_SIZE: 30,
  EDGE_INSET: 56,
  BOUNCE: 0.3,
  BOUNCE_HZ: 1.15,
  BOUNCE_REDUCED: 0.4,
  /** Shrinking away from one target and popping up at the next. */
  MOVE_SECONDS: 0.21,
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
  REFUSE_SECONDS: 0.15,
  /** The port a dragged wire is heading for pulses this many times a second. */
  TARGET_PULSE_HZ: 0.9,
  /** The tangled stubs shown as the board opens, before they retract. */
  SCRAMBLE_SECONDS: 0.8,
  /** The panel closes by itself this long after the board is solved. */
  SOLVED_CLOSE: 0.9,
  /** Smallest cell on screen, in CSS pixels, and a cell's size at 1080p. */
  MIN_CELL: 56,
  CELL_PX: 84,
  /** Screen height the panel's own furniture takes (header, footer, padding, and the strip kept
   * clear above it for ORION's captions: relink.css), in CSS pixels. */
  CHROME_PX: 230,
  /** Screen width the panel's sides take, and the wiring-standard plate beside the board. */
  SIDE_PX: 100,
  PLATE_PX: 230,
  /** Below this window width the plate goes under the board (relink.css has the same number), and
   * the height it takes there. */
  STACK_BELOW: 900,
  PLATE_STACKED_PX: 120,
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
  /** Door A, the gunner's: lock solenoid, door motor, frame lamp, door display, as the picture has them. */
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
 * Navigation figures for the planets the title screen shows (galaxy/planetData.ts). Orbits are in
 * millions of km (Mkm) and match planetData's orbitRadius values.
 */
export const NAV = {
  /** Where the Wren is parked after the white sky. */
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
