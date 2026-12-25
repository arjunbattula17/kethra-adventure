import * as THREE from 'three';
import { OrionSounds } from '../../audio/orionSounds';
import { BINDINGS } from '../../content/controls';
import { t } from '../../content/strings';
import type { StringKey } from '../../content/strings';
import { ORION } from '../../content/tuning';
import { gameState } from '../../core/GameState';
import { InputManager } from '../../core/InputManager';
import type { Steps } from '../../core/prepare';
import { RAYCAST_ONLY_LAYER } from '../../player/InteractionSystem';
import { coachShowing } from '../../ui/CoachMark';
import type { LevelCard } from '../../ui/LevelCard';
import { orionLine, orionSays } from '../../ui/orion';
import { OrionCard } from '../../ui/OrionCard';
import { PanelManager } from '../../ui/PanelManager';
import { SettingsPanel } from '../../ui/SettingsPanel';
import { UIManager } from '../../ui/UIManager';
import { AUTO_IDS, LOCKED_IDS, PORTALS, RELINK_TERMINAL, SEATS, STATUS_COLUMN, ZONES, ZONE_IDS, boxPoint, portal, portalApproach, portalPoint, zoneAt } from '../interior/shipLayout';
import type { DoorGuest } from '../interior/autoDoor';
import type { ShipInteriorScene } from '../ShipInteriorScene';
import { AFT_CHECKS, aftFlag, reached } from '../wake/beats';
import type { WakeDirector } from '../wake/WakeDirector';
import { OrionBody } from './body';
import { OrionGait } from './gait';
import { OrionLines, everyLine, sightsIn } from './lines';
import { OrionMind } from './mind';
import type { Ask, GoalKind, Senses } from './mind';
import { OrionNav, navPath } from './nav';

/**
 * ORION's walking frame aboard the Wren: the body (body.ts), its walk (gait.ts), its way-finding
 * (nav.ts), what it does (mind.ts) and what it says (lines.ts), joined to the game. This file is
 * the only one of them that knows the scene, the director and the HUD.
 *
 * It reads the ship as the game has it and keeps no map of its own: the rooms and openings are
 * shipLayout's, the solid things are the player's colliders, a locked door is open when its own
 * collider says so, a door that opens by itself opens for the frame when its way goes through it, and
 * what the player is to do next is the director's objective.
 *
 * It is never needed. It is no obstacle (the player's colliders do not include it; it steps out of
 * the way), E on it gives way to every other target, and while the game has the player's attention
 * (a puzzle, a seat of any kind, a cinematic, a tutorial prompt or a coach mark, a change of scene) it comes to
 * rest, offers nothing and says nothing. While another line is up it waits its turn.
 */

/**
 * A flag in the game's state for each line it says only once: `orion_said_` and the line's key.
 * Setting one writes no save: it goes into the save the next time the story writes one.
 */
const SAID = 'orion_said_';
const CARD: Record<Ask, StringKey> = { way: 'orion.card.way', lead: 'orion.card.lead', with: 'orion.card.with', stay: 'orion.card.stay' };

/** Where it is parked through the blackout: in the Commons beside Electrical's doorway, its back to the wall. */
const PARK = (() => {
  const door = portal('commonsElec');
  const out = portalApproach(door, 1, ORION.PARK_OUT);
  return { x: out.x, z: out.z + door.width / 2 + ORION.PARK_BESIDE, yaw: -Math.PI / 2 };
})();

/** Where the player stands to work the box beside a locked door. */
function boxStand(id: (typeof LOCKED_IDS)[number]): { x: number; z: number } {
  const box = boxPoint(portal(id));
  return { x: box.x + box.nx * ORION.BOX_STAND, z: box.z + box.nz * ORION.BOX_STAND };
}

/** The aft check's flags in the save, and whether one of them is still to be set. */
const AFT_FLAGS = AFT_CHECKS.map(aftFlag);
const unchecked = (flag: string): boolean => !gameState.hasFlag(flag);

/** The rooms behind doors that open by themselves (DECISIONS D-58): there to be looked round. */
const LOOK_ROUND: ReadonlySet<string> = new Set(AUTO_IDS);

const _eye = new THREE.Vector3();
const _look = new THREE.Vector3();

export class Orion {
  /** Public, like the director, so the tools in tools/ can read them through __DEBUG__. */
  readonly body = new OrionBody();
  readonly gait = new OrionGait(ORION);
  readonly nav: OrionNav;
  readonly lines = new OrionLines(Math.random, (key) => gameState.setFlag(SAID + key));
  readonly mind: OrionMind;
  readonly card = new OrionCard();
  /** What the mind was last told: the tools read it. */
  readonly senses: Senses;

  private readonly scene: ShipInteriorScene;
  private readonly director: WakeDirector;
  private readonly levelCard: LevelCard;
  private readonly away: () => boolean;
  private readonly sounds = new OrionSounds();
  private readonly proxy: THREE.Mesh;
  private readonly keepOff: Float32Array;
  private readonly mark = { x: 0, z: 0 };
  private readonly spot = { x: 0, z: 0 };
  private readonly vars: Record<string, string> = { n: '', way: '', place: '' };
  private readonly unhook: (() => void)[] = [];
  /** The locked doors: each one's collider, which is empty once the way through is clear, and how it last stood. */
  private readonly doors: { id: string; collider: THREE.Box3; open: boolean }[];
  /** What stands in its way and may yet move: the locked doors' leaves. */
  private readonly solids: ShipInteriorScene['player']['colliders'];
  /** What the doors that open by themselves are told of it. */
  private readonly guest: DoorGuest;

  private clock = 0;
  private placed = false;
  /** How long its body has gone undrawn: the body is told when it is next drawn. */
  private unseen = 0;
  /** The objective the goal was last worked out from. */
  private aimed: THREE.Vector3 | null = null;
  /** Its own line, while it is the one on screen; and until when someone else's holds it quiet. */
  private ownCaption: ChildNode | null = null;
  private hushUntil = 0;
  /** Whether E may be offered on it this frame: awake, in view, nothing in the way. */
  private reachable = false;
  private offered: readonly Ask[] | null = null;
  private choices: StringKey[] = [];
  /** How many of the dialogues the mind has begun have had their two notes. */
  private noted = 0;

  static nav(): OrionNav {
    return new OrionNav(ORION, ZONE_IDS.map((id) => ZONES[id]), PORTALS, zoneAt);
  }

  /**
   * @param away whether the game is somewhere else: not aboard, or between two scenes
   * @param nav what it finds its way with: some milliseconds of work, for a build to have in a step of its own
   */
  constructor(scene: ShipInteriorScene, director: WakeDirector, levelCard: LevelCard, away: () => boolean, nav = Orion.nav()) {
    this.nav = nav;
    this.scene = scene;
    this.director = director;
    this.levelCard = levelCard;
    this.away = away;

    // Where it does not stand about: at anything the player walks up to and uses, and where they stand to use it.
    const keep: number[] = [];
    for (const p of scene.interaction.anchorPositions()) keep.push(p.x, p.z, ORION.KEEP_OFF);
    for (const seat of [SEATS.turret, SEATS.helm]) keep.push(seat.stand.x, seat.stand.z, ORION.KEEP_OFF);
    for (const id of LOCKED_IDS) {
      const stand = boxStand(id);
      keep.push(stand.x, stand.z, ORION.KEEP_OFF);
    }
    keep.push(RELINK_TERMINAL.approachX, RELINK_TERMINAL.z, ORION.KEEP_OFF);
    this.keepOff = new Float32Array(keep);
    // The player's colliders, but for the leaves that part for it.
    const leaves = new Set(scene.ship.autos.doors.map((door) => door.collider));
    const locked = new Set(LOCKED_IDS.map((id) => scene.ship.doors[id].door.collider));
    this.solids = scene.player.colliders.filter(({ box }) => locked.has(box));
    this.nav.settle(scene.player.colliders.filter(({ box }) => !leaves.has(box) && !locked.has(box)));
    this.nav.build(this.solids, this.keepOff);
    this.doors = LOCKED_IDS.map((id) => ({ id, collider: scene.ship.doors[id].door.collider, open: false }));

    const sights = sightsIn(STATUS_COLUMN, (id) => portalPoint(portal(id)));
    this.mind = new OrionMind(ORION, this.gait, this.nav, this.lines, navPath(), navPath(), navPath(), sights, (key, n, way, place) => this.speak(key, n, way, place), Math.random);
    const place = new Map(PORTALS.map((p, i) => [p.id, i]));
    this.guest = { x: PARK.x, z: PARK.z, through: (id) => this.mind.goesBy(place.get(id)!) };
    scene.ship.autos.guest = this.guest;
    this.senses = {
      px: 0,
      pz: 0,
      powered: false,
      held: true,
      hushed: false,
      watched: false,
      goal: 'none',
      gx: 0,
      gz: 0,
      ax: 0,
      az: 0,
      errand: false,
      map: true,
      speaking: false,
      known: { reached: (beat) => reached(director.beat, beat), seen: director.map.seen },
    };
    this.mind.place(PARK.x, PARK.z, PARK.yaw, false, false);
    this.body.update(0, this.gait.pose, 'sleep', false);

    // In the scene from the start, so the room's warm-up compiles its program and uploads its skin.
    scene.scene.add(this.body.mesh);
    // What the crosshair finds: a box round the body, which no camera draws.
    const pad = 2 * ORION.TALK_PAD;
    this.proxy = new THREE.Mesh(new THREE.BoxGeometry(4 * ORION.SLAB_W + 3 * ORION.SLAB_GAP + pad, ORION.HEIGHT + pad, ORION.SLAB_D + pad), this.body.mesh.material);
    this.proxy.position.y = ORION.HEIGHT / 2;
    this.proxy.layers.set(RAYCAST_ONLY_LAYER);
    this.body.mesh.add(this.proxy);
    this.unhook.push(
      scene.interaction.register({
        object: this.proxy,
        label: () => t(this.mind.attending ? 'prompt.orion.close' : 'prompt.orion'),
        range: ORION.TALK_RANGE,
        onInteract: () => {
          if (this.mind.attending) this.mind.leave();
          else this.mind.hail(this.senses);
        },
        enabled: () => this.reachable,
        yields: true,
      }),
      scene.addFrameHook((_elapsed, dt) => this.update(dt)),
    );
  }

  /**
   * Stands it where a save at the director's beat finds it: parked and asleep through the blackout;
   * with the power on, at the same place if it has still to come over and say what it is, and
   * otherwise standing about near the player. Call it with the director begun and the screen covered.
   */
  begin(): void {
    const { scene, mind, nav, lines } = this;
    for (const key of everyLine()) if (gameState.hasFlag(SAID + key)) lines.said.add(key);
    this.readDoors();
    const awake = reached(this.director.beat, 'doorA');
    const met = lines.said.has('orion.body.wake');
    const p = scene.player.rig.position;
    const at = this.spot;
    if (awake && met && (nav.spot(p.x, p.z, ORION.BOARD_NEAR, ORION.BOARD_FAR, ORION.BOARD_WANT, p.x, p.z, p.x, p.z, 0, at) || nav.refuge(p.x, p.z, ORION.BOARD_FAR, p.x, p.z, p.x, p.z, ORION.YIELD_TO, at))) {
      mind.place(at.x, at.z, Math.atan2(at.x - p.x, at.z - p.z), true, true);
    } else mind.place(PARK.x, PARK.z, PARK.yaw, awake, met);
    this.placed = true;
  }

  /**
   * Reads the deck again, and finds a way to the middle of every room and back. The first of these
   * are many times slower than those after them, while the browser compiles the code for them: they
   * are had here, before the ship is first seen, and not as a door opens or as it first sets off.
   */
  *warm(): Steps<void> {
    const { nav } = this;
    const way = navPath();
    nav.build(this.solids, this.keepOff);
    for (const id of ZONE_IDS) {
      yield;
      const x = (ZONES[id].x0 + ZONES[id].x1) / 2;
      const z = (ZONES[id].z0 + ZONES[id].z1) / 2;
      nav.route(PARK.x, PARK.z, x, z, way);
      nav.route(x, z, PARK.x, PARK.z, way);
    }
  }

  /** The locked doors as they stand: one that has opened, or shut, means the deck is read again. */
  private readDoors(): void {
    let changed = false;
    for (const door of this.doors) {
      const open = door.collider.isEmpty();
      if (open === door.open) continue;
      door.open = open;
      if (this.nav.setOpen(door.id, open)) changed = true;
    }
    if (!changed) return;
    this.nav.build(this.solids, this.keepOff);
    this.mind.changed();
  }

  /**
   * What the player is to do next, as the frame needs it: the kind of thing, where one stands to
   * use it and where it is. All from the layout, by which of the ship's anchors the director points at.
   */
  private aim(target: THREE.Vector3 | null): void {
    const { ship } = this.scene;
    const s = this.senses;
    this.aimed = target;
    let goal: GoalKind = 'none';
    let stand = { x: 0, z: 0 };
    let thing = stand;
    for (const id of LOCKED_IDS) {
      const p = portal(id);
      const { low, high } = ship.doors[id].anchors;
      if (target === low || target === high) {
        const side = target === high ? 1 : -1;
        goal = 'door';
        stand = portalApproach(p, side, ORION.DOOR_STAND);
        thing = portalApproach(p, side, 0.2);
      } else if (target === ship.boxes[id].anchor) {
        goal = 'box';
        stand = boxStand(id);
        thing = boxPoint(p);
      }
    }
    if (target === ship.turret.seat.anchor || target === ship.bridge.seat.anchor) {
      const seat = target === ship.turret.seat.anchor ? SEATS.turret : SEATS.helm;
      goal = 'seat';
      stand = seat.stand;
      thing = seat;
    } else if (target === ship.terminal.anchor) {
      goal = 'board';
      stand = { x: RELINK_TERMINAL.approachX, z: RELINK_TERMINAL.z };
      thing = RELINK_TERMINAL;
    }
    s.goal = goal;
    s.gx = stand.x;
    s.gz = stand.z;
    s.ax = thing.x;
    s.az = thing.z;
  }

  /** Says a line in the game's one caption channel. */
  private speak(key: StringKey, n: number, way: StringKey | null, place: StringKey | null): number {
    this.vars.n = String(n);
    this.vars.way = way ? t(way) : '';
    this.vars.place = place ? t(place) : '';
    const seconds = orionSays(key, this.vars);
    this.ownCaption = UIManager.captionEl.firstChild;
    return seconds;
  }

  private update(dt: number): void {
    if (!this.placed) return;
    const { scene, director, mind, gait, nav, body } = this;
    const s = this.senses;
    this.clock += dt;
    this.readDoors();

    const p = scene.player.rig.position;
    s.px = p.x;
    s.pz = p.z;
    s.powered = scene.power.stage === 'full';
    s.held = this.away() || director.cinematic || director.teaching || !director.free || !scene.player.enabled || scene.player.held !== null || PanelManager.isOpen || coachShowing();
    // Someone else's line on screen, or a level's card: it waits, and a moment longer.
    const caption = UIManager.captionEl;
    const other = caption.classList.contains('visible') && caption.firstChild !== this.ownCaption;
    if (other || this.levelCard.showing !== null) this.hushUntil = this.clock + ORION.SPEAK_GAP;
    s.hushed = this.clock < this.hushUntil;
    s.speaking = other && caption.firstChild === orionLine;
    const target = director.objective();
    if (target !== this.aimed) this.aim(target);
    // About the aft check: some of it is still to do, and the player is aft of the Commons, where nothing else they are asked to do is.
    // Or having a look round a room nobody has to visit: that is no wandering either.
    const zone = zoneAt(p.x, p.z);
    s.errand = zone !== null && reached(director.beat, 'doorA') && (LOOK_ROUND.has(zone) || (ZONES[zone].z0 >= ZONES.commons.z1 && AFT_FLAGS.some(unchecked)));
    s.map = SettingsPanel.hud('minimap');

    // Drawn while its room is (ShipInteriorScene.cullBySight, as of the frame before).
    const room = nav.roomAt(gait.x, gait.z);
    const shown = scene.showAll || room < 0 || scene.sight.visible.has(nav.zones[room].id);
    const eye = scene.camera.getWorldPosition(_eye);
    const dx = gait.x - eye.x;
    const dz = gait.z - eye.z;
    const distance = Math.hypot(dx, dz);
    s.watched = shown && distance < ORION.LOD_FAR;

    if (mind.attending && !s.held) {
      const options = mind.options();
      for (let i = 0; i < options.length; i++) {
        if (!InputManager.wasJustPressed(BINDINGS.orionChoose.codes[i])) continue;
        mind.ask(options[i], s);
        break;
      }
    }
    mind.update(dt, s);
    this.guest.x = gait.x;
    this.guest.z = gait.z;
    if (mind.notes !== this.noted) {
      this.noted = mind.notes;
      this.sounds.chirp();
    }

    if (mind.attending) {
      const options = mind.options();
      if (options !== this.offered) {
        this.offered = options;
        this.choices = options.map((ask) => CARD[ask]);
      }
      this.card.show(this.choices);
    } else this.card.show(null);
    this.reachable = mind.offering && shown && nav.sees(p.x, p.z, gait.x, gait.z);

    // Heard from where it stands: nearer is louder, and to the side it is on.
    scene.camera.getWorldDirection(_look);
    const flat = Math.hypot(_look.x, _look.z) * Math.max(distance, 1e-6);
    this.sounds.place(distance, flat > 1e-6 ? (dx * -_look.z + dz * _look.x) / flat : 0, mind.awake > 0);
    for (let i = 0; i < gait.eventCount; i++) {
      const e = gait.events[i];
      if (e.type === 'plant') this.sounds.step(e.amount);
      else if (e.type === 'lift') this.sounds.lift();
      else if (e.type === 'pivot') this.sounds.servo(e.amount);
      else this.sounds.click();
    }

    // Far or near by where it is now stood, and posed for all the time since it was last drawn.
    body.mesh.visible = shown;
    if (shown) {
      body.update(dt + this.unseen, gait.pose, mind.lamp, Math.hypot(gait.pose.x - eye.x, gait.pose.z - eye.z) > ORION.LOD_FAR);
      this.unseen = 0;
    } else this.unseen += dt;

    // On the map once it is up, and the way it has told for as long as the mind keeps it.
    this.mark.x = gait.x;
    this.mark.z = gait.z;
    director.map.orion = mind.mode === 'asleep' ? null : this.mark;
    director.map.way = mind.shownFor > 0 ? mind.shown : null;
  }

  dispose(): void {
    for (const off of this.unhook) off();
    this.scene.ship.autos.guest = null;
    this.director.map.orion = null;
    this.director.map.way = null;
    this.card.dispose();
    this.sounds.dispose();
    this.proxy.geometry.dispose();
    this.body.dispose();
  }
}
