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
  /** ORION's line that both Flight Bay doors have opened, this long after the lock gives. */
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
 * The guide trail (src/ship/guide/route.ts works it out, src/ui/GuideTrail.ts draws it, DECISIONS D-61):
 * arrows on the deck along the way to the objective, and the ring they give way to. Lengths are metres,
 * measured along the way, and times seconds of game time. The first four are its look at a glance.
 */
export const GUIDE = {
  /** From one arrow to the next. */
  SPACING: 1.4,
  /** How much of the way shows: the trail reaches this far ahead of the player. */
  LENGTH: 10,
  /** The arrows' colour and the ring's. The same yellow as every other mark for the objective. */
  COLOR: ARROW.COLOR,
  /** How fast the arrows glide toward the objective, a second. Reduced motion holds them where they are. */
  SPEED: 0.6,

  /**
   * An arrow goes out this far ahead of the player, and begins to this much farther on: as they come to it, and
   * no sooner. Where the way bends close by (out from a lock's box and round the door beside it) the nearest one
   * is what leads round the corner, and without it a player walks at the next, into the door's frame.
   */
  START: 0.3,
  FADE_NEAR: 0.6,
  /** The last of the trail's length, over which the arrows fade in. */
  FADE_FAR: 3.5,
  /** The way's own last stretch, which has no arrows on it: they would run in under the thing they lead to. */
  END: 0.9,
  /** How quickly an arrow's strength follows what it should be: nine tenths of the way in about this long. */
  FADE_SECONDS: 0.22,
  /** For a new objective the trail runs out from the player's feet, this fast (metres a second). */
  UNROLL: 16,

  /** With this much of the way left the ring and the floating arrow take the trail's place, or this near its end in a straight line, in the same room; the trail comes back this much farther off. */
  ARRIVE: 5,
  ARRIVE_STRAIGHT: 3,
  ARRIVE_BACK: 1,

  /** The player is off the way when they are this far to one side of it, and is then found another, but no more often than this (seconds). */
  STRAY: 1.2,
  REPLAN: 0.5,
  /** Somebody who has stopped for this long (seconds) this far off it may be caught on a corner it goes round: it begins at their feet again. */
  HALT_SECONDS: 0.4,
  HALT_OFF: 0.25,
  /** Higher than this over the deck (up a ladder, on an engine's catwalk) there is no way along the deck from here. */
  ABOVE_DECK: 1.5,
  /** Corners are rounded over this much of the way either side of each arrow. */
  ROUND: 0.6,
  /** When another way is found the arrows slide over to it. One that would have to go farther than this fades out where it was and comes up there instead. */
  JUMP: 1.6,

  /** An arrow: half its width, how far its arms sweep back, and how thick they are along the way. */
  HALF: 0.31,
  SWEEP: 0.34,
  THICK: 0.27,
  /** The ring: its radius to the middle of its line, and the line's width. */
  RING: 0.52,
  RING_THICK: 0.1,
  /** The dark edge round both, and how far the glow reaches past it and how strong it is there (0 to 1). */
  EDGE: 0.035,
  GLOW: 0.22,
  GLOW_STRENGTH: 0.4,
  /** How strong an arrow is at its strongest (0 to 1). */
  STRENGTH: 0.95,
  /**
   * A slow wave of light runs along the arrows the way they point: how much an arrow dims between crests,
   * the crests' distance apart, and their speed. It is what still says "this way" when nothing glides.
   */
  WAVE: 0.3,
  WAVE_LENGTH: 5.6,
  WAVE_SPEED: 4,
  /** The ring's ripple: one every so many seconds, spreading this far. */
  RIPPLE_SECONDS: 1.5,
  RIPPLE: 0.4,

  /**
   * Drawn this high over the deck, and in front of whatever lies on it up to this much higher still: treads,
   * sills, painted lines, light strips. The plates of the Watch Room's walkway stand higher than any of those.
   * No more than it has to be: the feet of whoever stands on an arrow are painted over by as much.
   */
  LIFT: 0.03,
  OVER: 0.015,
  OVER_PLATES: 0.08,
  /** Out of the picture this long (the player looks another way), the chevron at the screen's edge points back to the trail. */
  UNSEEN_SECONDS: 0.4,
  /** Where along the way that chevron points: this far ahead of the player. */
  LEAD: 3,

  /**
   * The player's body, for the path-finder ORION uses (ship/orion/nav.ts), in place of ORION's own numbers:
   * the room it likes round it, the least it takes (PLAYER_RADIUS and a little), how tight a place it may
   * set out from and how far off the nearest clear deck may be, and what it steps over and stands under.
   */
  BODY: { CLEAR: 0.6, CLEAR_TIGHT: 0.36, START_WALK: 0.25, START_FAR: 2, STEP_OVER: PLAYER.STEP_OVER, HEIGHT: PLAYER.PLAYER_HEIGHT, HEADROOM: 0 },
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
 * Approach, the Wren flown by hand through the rocks to Kethra (src/ship/approach). Where a number is a
 * pair it is [at the start, at Kethra], and goes evenly from the one to the other on the way in.
 * Distances are metres and speeds metres a second, but for DISTANCE_KM. After changing any of them run
 * tools/test-approach.mjs: it flies the flight many times over, and says whether there is still a way
 * through from everywhere and how hard it has become.
 */
export const APPROACH = {
  // ---- How long it is.
  /**
   * Seconds from setting off to Kethra, for a flight that is not begun again. With INTRO_SECONDS and
   * ARRIVE_SECONDS it comes to 45, the most the brief gives this game of a run that must end inside 4:30. Longer
   * is also harder, as HITS has to last the whole way: one more hit for about every 9 seconds keeps it as it is.
   */
  SECONDS: 38,
  /** What the distance counter starts from. The counter and Kethra's size follow it; SECONDS alone sets how long it takes. */
  DISTANCE_KM: 80000,

  // ---- How hard it is. Where there are two numbers, the first is for the start and the second for Kethra. The
  // three that change it most are HITS, GAP_MOVE and GAP. tools/test-approach.mjs says how a slow beginner does.
  /** Hits the ship takes: the last one loses it, and the flight begins again. Fewer is harder, and 1 to 8 all work. */
  HITS: 4,
  /** How fast the rocks come. This changes how the flight looks and feels, not how long it is. */
  SPEED: [38, 74],
  /**
   * Seconds from one group of rocks to the next. Shorter is harder down to about 1.6 and 0.9. Under that it gets
   * emptier and easier: with no time to reach the next gap, rocks are left out so that there is still a way past.
   */
  GROUP_SECONDS: [2.2, 1.2],
  /** Rocks in a group: at most this many, and at least one. 8 at Kethra is hardly harder than 6; 12 is, about as much as a clearly narrower GAP. */
  ROCKS: [1, 6],
  /** Their radius; each is up to 40 % more or less. Much bigger ones make it easier, as fewer fit. */
  ROCK_SIZE: [2.3, 3.2],
  /** How fast they may drift sideways as they come. No more than about 4 at the start and 6 at Kethra counts: any faster, and a gap could close as the ship goes through it. */
  DRIFT: [0, 4],
  /** Every group leaves one gap this clear on all sides of the ship. Narrower is harder. */
  GAP: [4.4, 2.2],
  /** How far that gap is from the last group's, at most: how much the ship has to move. Further is harder, up to about 18 and 13, which is as far as it can get in the time. */
  GAP_MOVE: [4, 9],
  /**
   * Lost this many times, the flight comes at EASE of its pace, and at EASE of that after the next loss, and so on
   * down to EASE_MOST (never said to the player): 0.87 is 13 % slower each time, and 1 never slower.
   */
  EASE_AFTER: 2,
  EASE: 0.87,
  EASE_MOST: 0.6,

  // ---- How it handles.
  /**
   * The ship's top speed sideways, and how long it takes to get to two thirds of it, or to stop. The way through
   * every group of rocks is proved for a ship at least this quick: 16 or more, in 0.12 or less.
   */
  STEER_SPEED: 24,
  STEER_RESPONSE: 0.1,
  /** Following the mouse: how hard the ship is drawn to where it points. Kept near half of 1 / STEER_RESPONSE it hardly swings past. */
  POINT_FOLLOW: 5,
  /** A captured mouse: how far across the lane one pixel of its movement points, at the default sensitivity. */
  POINT_PER_PIXEL: 0.03,
  /** Half the width and half the height of the lane it may fly in. Smaller is easier; over about 20 and 11 the ship leaves the view in a corner. */
  LANE: [15, 8],

  // ---- Being hit, and help.
  /** After a hit nothing can hurt the ship again for this long, and it is thrown off the rock this fast. */
  SAFE_SECONDS: 1.5,
  KNOCK: 9,
  /** A rock that goes by nearer than this is heard. */
  NEAR: 1.6,
  /** ORION's guidance, the rings that mark the gaps, is offered after this many hits. */
  OFFER_AFTER_HITS: 2,
  /** With Perception 2 the rock that will hit the ship where it is now is marked this long before it does. */
  WARN_SECONDS: 2,

  // ---- Its timing.
  /** The look at the ship before it sets off, while the line that says what to do is up. */
  INTRO_SECONDS: 3,
  /** The first rocks this long after setting off, and none for this long before Kethra. */
  FIRST_SECONDS: 3,
  CLEAR_SECONDS: 2.4,
  /** The ship lost: this long before the player may begin again. */
  DOWN_SECONDS: 1.4,
  /** At Kethra: the ship levels out over the planet for this long before the game goes back aboard. */
  ARRIVE_SECONDS: 4.2,

  // ---- What the rules measure with (the ship as drawn is 8.7 long and 7.5 across its fins).
  /** How far ahead rocks come into sight. */
  SIGHT: 340,
  /**
   * What of the ship can be hit: a bar HALF_WIDTH to each side with RADIUS more all round it, so 5.7 wide and 2.1
   * thick, and HALF_LENGTH fore and aft. Kinder than it looks: the fins' tips do not count.
   */
  SHIP: { HALF_WIDTH: 1.8, RADIUS: 1.05, HALF_LENGTH: 3.2 },
  /** The share of a rock's radius that counts. */
  ROCK_HIT: 0.9,
  /** Most rocks there can be at once (pooled: nothing is allocated in flight). */
  MAX_ROCKS: 64,
} as const;

/**
 * ORION's walking frame (src/ship/orion): four slabs on one axle. Lengths are metres, angles radians,
 * times seconds of game time. The leaf modules there take this table as an argument, so
 * tools/test-orion.mjs runs them in Node on these same numbers.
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
  LEG_IN: 0.19,
  LEG_OUT: 0.24,
  /** A pad's side play under its leg, and how far its turntable turns either way. */
  PAD_FLOAT: 0.04,
  PAD_TURN: 1.05,

  /** Walking. Half a stride is `STRIDE_BASE + STRIDE_PER_SPEED * speed`, kept between the two limits. */
  STRIDE_BASE: 0.25,
  STRIDE_PER_SPEED: 0.1,
  STRIDE_MIN: 0.25,
  STRIDE_MAX: 0.64,
  /** The share of the pendulum's rise and fall the axle keeps; the legs telescope for the rest. */
  VAULT: 0.5,
  /** A swinging pad's height at mid-swing: this, plus this much for each metre of stride. */
  LIFT: 0.045,
  LIFT_PER_STRIDE: 0.03,
  /** The share of a step, at each end, with both pairs on the deck. */
  DOUBLE_SUPPORT: 0.1,
  /** The least time (seconds) a walking step may have its pads off the deck. Where a halt leaves less than that for its closing step, it comes to rest over the pads as they are and sets them square standing. */
  STEP_LEAST: 0.08,
  ACCEL: 3,
  DECEL: 3.6,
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
  TURN_ACCEL: 6,
  WALK_FLOAT: 0.034,
  WALK_SKEW: 0.13,
  /** A step begun `TURN_STEP_AT` or more off its way is this share of its usual length. */
  TURN_STEP: 0.7,
  TURN_STEP_AT: 0.5,
  /** Turning on the spot: one pair holds, the other lifts and comes round. The side play one twist may spend, and the widest it may be. A twist takes a tenth of a second more than its angle at `PIVOT_RATE` would, and `PIVOT_SECONDS` at least; it is eased, so at its quickest it turns at up to about one and a half times `PIVOT_RATE`. Then the lift. */
  PIVOT_FLOAT: 0.03,
  PIVOT_MAX: 0.7,
  PIVOT_RATE: 2.6,
  PIVOT_SECONDS: 0.24,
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

  /**
   * In the game (Orion.ts). Through the blackout it is parked in the Commons beside Electrical's
   * doorway: this far out from the wall, and this far along it from the doorway's edge.
   */
  PARK_OUT: 0.8,
  PARK_BESIDE: 1.3,
  /** Boarding with the power on, it stands between these distances from the player, for choice this far. */
  BOARD_NEAR: 2.5,
  BOARD_FAR: 6,
  BOARD_WANT: 3.5,
  /** It does not stand about within this of anything the player walks up to and uses. */
  KEEP_OFF: 1.3,
  /** Where the player stands to use a locked door, and the box beside it: this far out from each. */
  DOOR_STAND: 1.5,
  BOX_STAND: 1.2,
  /** E is offered on it from this far, on a box this much bigger all round than the body. */
  TALK_RANGE: 3.2,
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
  /** Where it will not stand about: this far out from any doorway and this far to each side of it, and this close to the straight line between two of a room's doorways. */
  MOUTH: 2.2,
  /** The same before a door that opens by itself: nobody's way goes through one, and in the passages a full mouth before each would leave it nowhere to stand. */
  MOUTH_AUTO: 1.1,
  MOUTH_SIDE: 0.5,
  LANE: 0.9,
  /** Choosing a place to stand: what a place against a wall is worth, and what one off the doorway-to-doorway lines is, in metres of extra distance. */
  SPOT_WALL: 1.5,
  SPOT_LANE: 2.5,

  /** What it does (mind.ts). How fast it walks at most: leading, catching the player up, coming over to meet them or getting out of their way, on its own errands, and where the deck is tight. */
  SPEED_LEAD: 4.4,
  SPEED_FOLLOW: 5,
  SPEED_MEET: 2.6,
  SPEED_STROLL: 1.7,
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
  /** Coming over to the player it stops this far off, and gives up after this long. */
  MEET: 2.4,
  MEET_SECONDS: 40,
  /** Its card stays up this long and while the player is this near (hailed on the move, while they are no more than `ATTEND_RANGE - TALK_RANGE` farther from where it stops than the place they pressed E is); with it up, or speaking, it stands this much taller. */
  ATTEND_SECONDS: 14,
  ATTEND_RANGE: 4.5,
  ATTEND_ANGLE: 0.25,
  TALK_RISE: 0.03,
  /** Asked to lead or to come along, it stays turned to the player this long, for the start of its answer, before it sets off. */
  HOLD_SECONDS: 0.9,
  /** Following: it sets off when the player is farther than `FOLLOW_FAR` and stops `FOLLOW_NEAR` short of them, `FOLLOW_SIDE` to one side of the way they came where there is room, so that turning back they pass it. */
  FOLLOW_NEAR: 2.1,
  FOLLOW_FAR: 3.4,
  FOLLOW_SIDE: 0.9,
  /** Leading: it keeps about `LEAD_GAP` ahead of a player who is coming along, stops and turns to look when they drop `LEASH_FAR` back, and goes on once they are within `LEASH_NEAR`. */
  LEAD_GAP: 4,
  LEASH_FAR: 7.5,
  LEASH_NEAR: 4.5,
  /** It waits this long for a player who has stopped following, or who stands in its only way, and then stands down; the one in its way it tells so after this many seconds. */
  LEAD_PATIENCE: 60,
  PENNED_SECONDS: 2.5,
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
  /** Asked the way: nearer than this it is already there; the map shows the way for this long. */
  WAY_HERE: 2.5,
  SHOWN_SECONDS: 45,
  /** Told to stay, it finds a place within this of where it is, for choice this far off. */
  STAY_FAR: 5,
  STAY_WANT: 2.5,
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
  /** Left this far behind (metres of walking) for this long, and not told to stay, it moves to a place about `TAG_NEAR` from the player. */
  TAG_FAR: 18,
  TAG_SECONDS: 12,
  TAG_NEAR: 3.5,
  /** A player who has walked this far and got no nearer what they are to do next is offered a lead: once for each thing, and no more often than `LOST_COOLDOWN`. */
  LOST_WALK: 150,
  LOST_COOLDOWN: 180,
  /** What they walk about the aft check it asks for is not counted, up to this far: twice the round of its four places. */
  ERRAND_WALK: 250,
  /** Speaking. An answer waits this long for quiet; a pause after each line; its two notes not twice within `NOTE_GAP`, so that a hail and the line that comes with it share them; unasked remarks this far apart, to a player this near; told again that it is waiting no more often than this. */
  REPLY_PATIENCE: 4,
  /** A line it says once that another takes the place of counts as said if it has been up for this share of its time: the words are read by then, and the rest is time to spare. */
  HEARD: 0.7,
  SPEAK_GAP: 1.5,
  NOTE_GAP: 0.5,
  REMARK_GAP: 75,
  REMARK_RANGE: 9,
  WAIT_LINE_GAP: 25,
} as const;

/**
 * Navigation figures for the planets the title screen shows (galaxy/planetData.ts). Orbits are in
 * millions of km (Mkm) and match planetData's orbitRadius values.
 */
export const NAV = {
  /** Where the old game parked the Wren after the white sky. The Watch Room's desk chart still draws it there; the flight to Kethra (APPROACH) starts much nearer. */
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
