/**
 * The tuning file: numbers a designer adjusts to change how the game feels, in one place.
 * Code reads these; it doesn't redefine them.
 *
 * Careful with PLAYER: level layouts are built around these exact values. Vessek's gaps assume a
 * jump apex of JUMP_SPEED^2 / (2 * |GRAVITY|) = 1 m, and the 0.45 m step-up has to clear each step
 * of Kethra's stair (src/planets/kethra/land.ts). After changing movement, run
 * tools/collision-check.mjs and tools/test-kethra-land.mjs to confirm every target is still reachable.
 */
export const PLAYER = {
  EYE_HEIGHT: 1.7,
  WALK_SPEED: 3.2,
  SPRINT_SPEED: 5.6,
  CROUCH_SPEED: 1.6,
  PLAYER_RADIUS: 0.35,
  /** Standing height of the collision capsule — the eye sits just under the top of it. */
  PLAYER_HEIGHT: 1.8,
  /** Crouched capsule height; must stay under Vessek's duct height (1.25 m inside). */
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
 * Belt Run (src/ship/beltrun), the flying game on the navigation console's centre screen. Times are
 * seconds of game time; lengths are lane units (the Wren is about 2.6 long). Where a value is a
 * pair, it is [at the start of the run, at Kethra], and the run eases from one to the other.
 *
 * Plain data with no imports, so tools/test-beltrun-sim.mjs can load it straight into Node.
 */
export const BELT_RUN = {
  /** A clean run, from the first metre to Kethra. */
  RUN_SECONDS: 54,
  /** Half the width and half the height of the lane the ship can move in. */
  HALF_W: 10,
  HALF_H: 3.2,
  /** Top sideways and vertical speed (units/s), and how fast the ship reaches it (per second). */
  STEER_X: 13,
  STEER_Y: 8.5,
  STEER_RESPONSE: 7,
  /** The ship's collision radius. */
  SHIP_RADIUS: 0.7,
  /** A rock only counts inside this fraction of its radius: its ragged edge is forgiven. */
  ROCK_HIT: 0.8,
  /** Hits the shields take; the last one overloads them. */
  SHIELDS: 3,
  /** Seconds after a hit during which nothing else can hit. */
  INVULNERABLE: 1.8,
  /** How fast the field closes on the ship (units/s). */
  SPEED: [44, 66],
  /** Seconds between rows of rocks. */
  ROW_GAP: [1.1, 0.58],
  /** Rocks in a row. */
  ROW_ROCKS: [3, 8],
  /** Smallest and largest rock radius. */
  ROCK_MIN: [0.8, 1.0],
  ROCK_MAX: [1.9, 3.3],
  /** The fastest rocks close this much faster than the field, as a fraction. */
  ROCK_RUSH: [0.1, 0.5],
  /** The fastest sideways drift (units/s). */
  ROCK_DRIFT: [0.3, 2.2],
  /** Free space kept between the clear lane's centre and the edge of any rock. */
  LANE_CLEAR: [3.6, 2.3],
  /** How fast the clear lane may wander, as a fraction of the ship's steering speed. */
  LANE_PACE: 0.42,
  /** The chance a row drops a rock where the lane was TRAIL_SECONDS earlier, so a gap already used
   * stops being safe and the lane has to be followed. */
  TRAIL_ROCKS: [0.35, 0.85],
  TRAIL_SECONDS: 1.5,
  /** Quiet seconds before the first row, and before Kethra. */
  LEAD_IN: 3.4,
  LEAD_OUT: 5,
  /** How far ahead a rock appears, in seconds of flight. */
  HORIZON: 3.4,
  /** Each recalibration makes the next run this much gentler, down to the floor. */
  EASE_STEP: 0.14,
  EASE_FLOOR: 0.58,
  /** Recalibrations before ORION offers to fly the lane. */
  AUTOPILOT_AFTER: 2,
  /** The scan and the ship's entrance, before the player has control. */
  BOOT_SECONDS: 6.2,
  /** Shields overloaded: the ship is pulled off course. */
  OVERLOAD_SECONDS: 1.7,
  /** "Recalibrating navigation": back to the start. */
  RECALIBRATE_SECONDS: 2.8,
  /** The arrival: the ship slows and Kethra fills the screen. */
  ARRIVE_SECONDS: 4.4,
  /** "Destination reached" holds this long before the console hands back. */
  WIN_HOLD: 3.2,
} as const;

/**
 * Navigation figures for the galaxy map. Orbits are in millions of km (Mkm) and match planetData's
 * orbitRadius values.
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
  /** Where Kethra is when the Wren reaches it, as x, y, z from the sun: the end of the course
   * Belt Run locks and the desk chart draws. */
  KETHRA_ARRIVAL_MKM: [27.3, 4.2, 53.3],
} as const;
