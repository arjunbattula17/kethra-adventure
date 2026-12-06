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
  WALK_SPEED: 3.2,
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
  /** Keyboard turning speed (radians per second) for playing without a mouse. */
  TURN_SPEED: 2.2,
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
  /** Waking on the deck: the eye's height lying down, and the roll of the head. */
  FLOOR_EYE: 0.25,
  FLOOR_ROLL_DEG: 8,
  /** Eyes open by, head turned to the console by, standing with control by. */
  EYES_OPEN: 1.4,
  HEAD_TURNED: 3.4,
  STANDING: 5.6,
  /** A blink closes this far, and takes this long each way. */
  BLINK_DEPTH: 0.8,
  BLINK_SECONDS: 0.18,
  /** The console's fault lamp: blinks a second, lit for half of each. */
  LAMP_HZ: 1,
  /** "Reach the navigation console" becomes "Restore the lights" inside this distance. */
  CONSOLE_NEAR: 2.5,
  /** The lights coming back: stutters, how long they take together, the wave, the turn to the doors. */
  FLICKERS: 3,
  FLICKER_SECONDS: 1.2,
  WAVE_SECONDS: 2,
  TURN_SECONDS: 1.2,
  /** A sealed door, tried: how far it shudders and for how long. */
  DOOR_SHUDDER: 0.02,
  DOOR_SHUDDER_SECONDS: 0.15,
  /** A door sliding open. */
  DOOR_OPEN_SECONDS: 1.2,
  /** The pull-out to the whole ship: the hold at the helm, the push through the glass, the arc. */
  OUTRO_HOLD: 1.5,
  OUTRO_PUSH: 2,
  OUTRO_ARC: 5.5,
  /** The end card returns to the title by itself after this long with no input. */
  END_IDLE_SECONDS: 20,
} as const;

/** The yellow objective arrow (src/ui/ObjectiveArrow.ts). */
export const ARROW = {
  COLOR: 0xffd23f,
  HEIGHT: 0.35,
  /** How far above the target's interaction point it floats, and its bounce. */
  ABOVE: 0.5,
  BOUNCE: 0.12,
  BOUNCE_HZ: 1.4,
  /** Shrinking away from one target and popping up at the next. */
  MOVE_SECONDS: 0.21,
} as const;

/**
 * Relink, the lighting board in the navigation console (src/ship/relink). The board itself, its
 * terminals and its one solution are in relink/board.ts: change that and tools/test-relink.mjs
 * must still prove one solution.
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
  /** The tangled stubs shown as the board opens, before they retract. */
  SCRAMBLE_SECONDS: 0.8,
  /** The panel closes by itself this long after the board is solved. */
  SOLVED_CLOSE: 1.2,
  /** Smallest cell on screen, in CSS pixels, and the board's size at 1080p. */
  MIN_CELL: 56,
  BOARD_PX: 480,
} as const;

/**
 * Bypass, the hotwire box beside each door (src/ship/bypass). Voltages are listed top to bottom as
 * the wires hang in the box. `band` is the green band's share of the bar; `sweep` is the seconds
 * the marker takes to cross it once.
 */
export const BYPASS = {
  TARGET_VOLTS: 12,
  /** Good sparks that open the lock. */
  SPARKS: 3,
  /** Door A, the gunner's. */
  A: { volts: [0, 5, 12, 48], band: 0.22, sweep: 1.1, bandMoves: false, tornSticker: false },
  /** Door B, the pilot's: one more wire, a narrower band that moves, and a torn sticker. */
  B: { volts: [15, 3, 24, 12, 9], band: 0.16, sweep: 0.85, bandMoves: true, tornSticker: true },
  /** The needle's swing to a reading. */
  NEEDLE_SECONDS: 0.3,
  /** Seconds without the right wire before the sticker pulses, and before the wire's end glints. */
  HINT_STICKER: 12,
  HINT_GLINT: 25,
  /** Misses in a row before the band widens and the marker slows (never said to the player). */
  MISS_STREAK: 4,
  EASE_BAND: 1.25,
  EASE_SPEED: 0.8,
  /** Engineering 2: the band is this much wider, and the tester names each wire. */
  ENGINEERING_BAND: 1.2,
  /** The panel closes by itself this long after the lock opens. */
  SOLVED_CLOSE: 1.2,
} as const;

/**
 * Clearance, the debris laser in the gunner's turret (src/ship/clearance). Angles are degrees,
 * distances metres from the turret, speeds metres a second. Only rocks: nothing here is a weapon
 * or a target that can be hurt.
 */
export const CLEARANCE = {
  /** How far the turret turns each way. */
  YAW_LIMIT: 70,
  PITCH_LIMIT: 35,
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
  /** The pause between waves, and the scan before the first. */
  WAVE_PAUSE: 1.5,
  INTRO_SECONDS: 2,
  /** How far out a rock appears. */
  SPAWN_DISTANCE: 70,
  /** Radius by size, and the hits each takes. A large rock splits into two small ones. */
  RADIUS: { small: 0.7, medium: 1.3, large: 2.2 },
  HITS: { small: 1, medium: 1, large: 2 },
  /**
   * The three waves. Rocks arrive in groups of `group` (0.35 s apart within one), `gap` seconds
   * between groups; `arc` is the width of sky they come from. The beam is instant and reaches a rock
   * as soon as it appears, so the game is as long as this schedule: tools/test-clearance.mjs holds
   * a competent player's run to 35 to 45 s.
   */
  WAVES: [
    { medium: 4, large: 0, small: 0, gap: 2, group: 1, speed: 9, smallSpeed: 9, arc: 90 },
    { medium: 4, large: 1, small: 0, gap: 5.2, group: 2, speed: 12, smallSpeed: 12, arc: 120 },
    { medium: 5, large: 1, small: 2, gap: 4.4, group: 2, speed: 14, smallSpeed: 20, arc: 140 },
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
