import * as THREE from 'three';
import { GUIDE, ORION } from '../content/tuning';
import { motion } from '../motion';
import { OrionNav, navPath } from '../ship/orion/nav';
import { GuideRoute } from '../ship/guide/route';
import { LOCKED_IDS, PORTALS, SEATS, ZONES, ZONE_IDS, zoneAt } from '../ship/interior/shipLayout';
import type { LockedId } from '../ship/interior/shipLayout';
import type { ShipInteriorScene } from '../ship/ShipInteriorScene';

/**
 * The guide trail (DECISIONS D-61): glowing arrows on the deck that lead to the objective, round walls
 * and furniture and through the doorways, and near it a ring where they end. Only the next stretch of the
 * way shows. ship/guide/route.ts says where the arrows lie; this draws them, and tells the director
 * (ship/wake) when the trail is there to be followed and when it is out of the picture.
 *
 * All of it is one mesh and one draw call: a fixed set of flat squares, each with an arrow or the ring
 * drawn on it by the shader below. The yellow, the dark edge and the lack of any lighting are the floating
 * arrow's (ObjectiveArrow.ts), for the same reason: it has to read on the pale deck of the Watch Room and
 * in the blackout alike. The glow is part of the drawing, so it is the same on every graphics setting and
 * asks nothing of the bloom.
 *
 * It lies on the deck and is hidden by whatever stands on it, as paint would be. What lies flat on the deck
 * (tread plates, sills, painted lines, stains) does not cut into it: the squares keep their place on the
 * screen, but are tested against the depth of the picture as if they lay a little higher (GUIDE.OVER).
 */

/** Half the size of an arrow's square and of the ring's, with room for the glow. */
const ARROW_X = GUIDE.HALF + GUIDE.EDGE + GUIDE.GLOW;
const ARROW_Y = (GUIDE.SWEEP + GUIDE.THICK) / 2 + GUIDE.EDGE + GUIDE.GLOW;
const RING_R = GUIDE.RING + GUIDE.RING_THICK / 2 + GUIDE.EDGE + Math.max(GUIDE.GLOW, GUIDE.RIPPLE + 0.05);
/** Fainter than this it is not drawn. */
const FAINT = 0.01;
/** Whether the trail is in the picture is asked of places on the way this far apart, inside this much of the picture. */
const PLACES = 0.5;
const IN_PICTURE = 0.94;
/** The line to one on the deck comes nearer than this to something solid: it is taken to be hidden. */
const HIDDEN = 0.2;
/** Somebody who has turned to a thing has it in this much of the picture's width, about its middle. */
const MIDDLE = 0.55;
/** Nearer than this to its mark, a thing is taken to be this much farther on (metres). */
const BEYOND = 1;
/**
 * The railings either side of the flight seat (ship/zones/turret.ts). They are drawn and are not solid: the
 * player can walk through the ends of them, but should not be led to.
 */
const RAILINGS = [-1.25, 1.25].map((side) => {
  const { x, z } = SEATS.turret;
  return { box: { min: { x: ZONES.turret.x0, y: 0, z: z + side - 0.05 }, max: { x: x + 2.48, y: 0.86, z: z + side + 0.05 } } };
});
/** The Watch Room's place in the path-finder's list of rooms. */
const WATCH = ZONE_IDS.indexOf('watch');

const glsl = (n: number): string => n.toFixed(4);

const vertexShader = /* glsl */ `
  attribute vec4 place;
  attribute vec4 look;
  uniform float uLift;
  varying vec2 vAt;
  varying vec3 vLook;
  void main() {
    // Metres across the arrow and along it, from its middle.
    vAt = position.xy * mix(vec2(${glsl(ARROW_X)}, ${glsl(ARROW_Y)}), vec2(${glsl(RING_R)}), look.z);
    vLook = look.xyz;
    vec2 at = place.xy + place.zw * vAt.y + vec2(-place.w, place.z) * vAt.x;
    gl_Position = projectionMatrix * viewMatrix * vec4(at.x, uLift, at.y, 1.0);
    // The same place on the screen, at the depth the line of sight has that much higher up (look.w).
    float t = min(look.w / max(cameraPosition.y - uLift, look.w), 0.5);
    gl_Position.z += projectionMatrix[3][2] * t / (1.0 - t);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uEdge;
  uniform float uRipple;
  varying vec2 vAt;
  varying vec3 vLook;

  float side(vec2 p, vec2 a, vec2 b) {
    vec2 q = p - a;
    vec2 e = b - a;
    return length(q - e * clamp(dot(q, e) / dot(e, e), 0.0, 1.0));
  }

  // How far a point is outside the arrow (inside it, less than nothing), in metres.
  float arrow(vec2 p) {
    const float HALF = ${glsl(GUIDE.HALF)};
    const float SWEEP = ${glsl(GUIDE.SWEEP)};
    const float THICK = ${glsl(GUIDE.THICK)};
    const float TIP = ${glsl((GUIDE.SWEEP + GUIDE.THICK) / 2)};
    p.x = abs(p.x);
    float d = min(side(p, vec2(0.0, TIP), vec2(HALF, TIP - SWEEP)),
              min(side(p, vec2(HALF, TIP - SWEEP), vec2(HALF, TIP - SWEEP - THICK)),
                  side(p, vec2(HALF, TIP - SWEEP - THICK), vec2(0.0, TIP - THICK))));
    float front = TIP - p.x * SWEEP / HALF;
    return p.x < HALF && p.y < front && p.y > front - THICK ? -d : d;
  }

  void main() {
    bool ring = vLook.z > 0.5;
    float r = length(vAt);
    float d = ring ? abs(r - ${glsl(GUIDE.RING)}) - ${glsl(GUIDE.RING_THICK / 2)} : arrow(vAt);
    float px = max(fwidth(d), 1e-4);
    float fill = 1.0 - smoothstep(-px, px, d);
    float edge = 1.0 - smoothstep(${glsl(GUIDE.EDGE)} - px, ${glsl(GUIDE.EDGE)} + px, d);
    float fall = clamp(1.0 - (d - ${glsl(GUIDE.EDGE)}) / ${glsl(GUIDE.GLOW)}, 0.0, 1.0);
    vec3 light = uColor * vLook.y;
    // The glow, the ring's ripple in it, the dark edge over them and the yellow over that. Colours carry their own strength (premultiplied).
    float glow = ${glsl(GUIDE.GLOW_STRENGTH)} * fall * fall;
    if (ring && uRipple >= 0.0) {
      float wave = abs(r - ${glsl(GUIDE.RING)} - ${glsl(GUIDE.RIPPLE)} * uRipple) - 0.015;
      glow = max(glow, 0.7 * (1.0 - uRipple) * (1.0 - smoothstep(0.0, px + 0.03, wave)));
    }
    vec4 c = vec4(light * glow, glow);
    c = mix(c, vec4(uEdge, 1.0), edge);
    c = mix(c, vec4(light, 1.0), fill);
    gl_FragColor = c * vLook.x;
    #include <colorspace_fragment>
  }
`;

const _v = new THREE.Vector3();
const _place = { x: 0, z: 0 };

export class GuideTrail {
  /** What it follows. Public for the tools, like the director's other parts. */
  readonly route: GuideRoute;
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  /** Whether the player has it before them, or had a moment ago: the stretch of it that shows or, near its end, the ring or the thing to use. */
  inView = false;
  /** Where to turn to while they have not: a little way along the trail or, once that has gone, that thing. */
  back: { readonly x: number; readonly z: number };

  private readonly scene: ShipInteriorScene;
  private readonly nav: OrionNav;
  private readonly place: THREE.InstancedBufferAttribute;
  private readonly look: THREE.InstancedBufferAttribute;
  private readonly bounds = new THREE.Sphere();
  private readonly ripple = { value: -1 };
  /** Where the player looks when they look at the thing. */
  private readonly aim = { x: 0, z: 0 };
  private opened = -1;
  private unseen = 0;
  private led = false;
  private clock = 0;

  /** What it finds its way with: some milliseconds of work, for a build to have in a step of its own. */
  static nav(): OrionNav {
    return new OrionNav({ ...ORION, ...GUIDE.BODY }, ZONE_IDS.map((id) => ZONES[id]), PORTALS, zoneAt);
  }

  constructor(scene: ShipInteriorScene, nav = GuideTrail.nav()) {
    this.scene = scene;
    // The player's own colliders, but for the leaves of the doors. The deck is read once, with every door
    // open; a locked one is known to be shut by its flag alone (GuideRoute.setDoor), and no way is found
    // through it, so nothing is read again in play as one opens.
    const leaves = new Set<THREE.Box3>(scene.ship.autos.doors.map((door) => door.collider));
    for (const id of LOCKED_IDS) leaves.add(scene.ship.doors[id].door.collider);
    this.nav = nav;
    for (const id of LOCKED_IDS) this.nav.setOpen(id, true);
    this.nav.build([...scene.player.colliders.filter(({ box }) => !leaves.has(box)), ...RAILINGS], []);
    this.route = new GuideRoute(GUIDE, this.nav, navPath());
    this.back = this.route.lead;

    const squares = this.route.arrows.length + 1;
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    // Where each lies and the way it points; how strongly it shows, how lit it is, whether it is the ring, and
    // how much higher it is tested against the depth of the picture.
    this.place = new THREE.InstancedBufferAttribute(new Float32Array(4 * squares), 4).setUsage(THREE.DynamicDrawUsage);
    this.look = new THREE.InstancedBufferAttribute(new Float32Array(4 * squares), 4).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('place', this.place);
    geometry.setAttribute('look', this.look);
    // One square, showing nothing, for the room's warm-up: its program is then compiled with the room's.
    geometry.instanceCount = 1;
    geometry.boundingSphere = this.bounds;
    const material = new THREE.ShaderMaterial({
      name: 'guide-trail',
      uniforms: { uColor: { value: new THREE.Color(GUIDE.COLOR) }, uEdge: { value: new THREE.Color(0x0b0c0f) }, uLift: { value: GUIDE.LIFT }, uRipple: this.ripple },
      vertexShader,
      fragmentShader,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.name = 'guide-trail';
    // Over every stain, stencil and pool of light on the deck, and under the floating arrow.
    this.mesh.renderOrder = 5;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.visible = false;
    scene.scene.add(this.mesh);
  }

  /** Whether there is a trail (or its ring) to follow just now, in or out of the picture. */
  get leads(): boolean {
    return this.route.found;
  }

  /**
   * @param thing what the player is to use, or null for no trail
   * @param goal where they stand to use it: the trail's end
   * @param opened the locked doors that stand open
   */
  update(dt: number, thing: { x: number; z: number } | null, goal: { x: number; z: number } | null, opened: ReadonlySet<LockedId>): void {
    const { route } = this;
    const p = this.scene.player.rig.position;
    if (opened.size !== this.opened) {
      this.opened = opened.size;
      for (const id of LOCKED_IDS) route.setDoor(id, opened.has(id));
    }
    route.update(dt, p.x, p.y, p.z, thing && goal, motion.reduced);
    this.clock += dt;
    this.ripple.value = motion.reduced ? -1 : (this.clock / GUIDE.RIPPLE_SECONDS) % 1;
    this.back = route.there ? this.aim : route.lead;
    this.draw();
    const seen = (route.near && this.marked(thing!, goal!)) || (!route.there && this.before());
    // Just begun, it has yet to come up: that is not the player looking away from it.
    this.unseen = seen || route.found !== this.led ? 0 : this.unseen + dt;
    this.led = route.found;
    this.inView = this.unseen < GUIDE.UNSEEN_SECONDS;
  }

  /**
   * Near the trail's end, whether what they have come to is before the player: the ring, or the thing to use. The ring is
   * soon under their feet and out of the picture, and the thing's mark over their heads, so for that it is enough to face
   * it: not to have it off to one side or behind them, however high it is or low they look.
   */
  private marked(thing: { x: number; z: number }, goal: { x: number; z: number }): boolean {
    const { aim, route, scene } = this;
    const { camera, player } = scene;
    const { x, z } = player.rig.position;
    aim.x = thing.x;
    aim.z = thing.z;
    if (Math.hypot(x - thing.x, z - thing.z) < BEYOND) {
      // A mark hangs a little before the thing it is for, and somebody up against a door is past the door's: this
      // near, the thing is taken to be farther on, as one comes to it from the trail's end.
      const far = BEYOND / Math.max(BEYOND / 2, Math.hypot(thing.x - goal.x, thing.z - goal.z));
      aim.x += (thing.x - goal.x) * far;
      aim.z += (thing.z - goal.z) * far;
    }
    if (this.inPicture(route.ring.x, route.ring.z)) return true;
    const off = Math.atan2(x - aim.x, z - aim.z) - player.yaw;
    const side = MIDDLE * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    return Math.cos(off) > 0 && Math.abs(Math.tan(off)) < side && this.drawn(this.nav.roomAt(thing.x, thing.z));
  }

  /** Whether any of the stretch that shows is before the player. Asked of the way and not of the arrows, which glide in and out of a short piece of it. */
  private before(): boolean {
    for (let ahead = PLACES; ahead < GUIDE.LENGTH; ahead += PLACES) if (this.route.shows(ahead, _place) && this.inPicture(_place.x, _place.z)) return true;
    return false;
  }

  /** Whether a place on the deck is in the picture, and not hidden by a wall or a piece of furniture as far as the deck's plan tells. */
  private inPicture(x: number, z: number): boolean {
    const { camera, player } = this.scene;
    // The camera's own update brings its inverse up to date as well.
    camera.updateWorldMatrix(true, false);
    _v.set(x, GUIDE.LIFT, z).applyMatrix4(camera.matrixWorldInverse);
    if (_v.z > -camera.near || !this.drawn(this.nav.roomAt(x, z))) return false;
    _v.applyMatrix4(camera.projectionMatrix);
    const { x: fromX, z: fromZ } = player.rig.position;
    return Math.abs(_v.x) < IN_PICTURE && Math.abs(_v.y) < IN_PICTURE && this.nav.clearLine(fromX, fromZ, x, z, HIDDEN);
  }

  /** A room out of sight is not drawn (interior/zoneSight.ts): arrows in it would hang in the dark. */
  private drawn(room: number): boolean {
    return room < 0 || this.scene.showAll || this.scene.sight.visible.has(ZONE_IDS[room]);
  }

  /** Hands what shows to the mesh. */
  private draw(): void {
    const { arrows, ring } = this.route;
    let n = 0;
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (let i = 0; i <= arrows.length; i++) {
      const isRing = i === arrows.length;
      const { x, z, show } = isRing ? ring : arrows[i];
      if (show < FAINT) continue;
      const room = this.nav.roomAt(x, z);
      if (!this.drawn(room)) continue;
      const over = room === WATCH ? GUIDE.OVER_PLATES : GUIDE.OVER;
      if (isRing) {
        this.place.setXYZW(n, x, z, 0, 1);
        this.look.setXYZW(n, show * GUIDE.STRENGTH, 1, 1, over);
      } else {
        this.place.setXYZW(n, x, z, arrows[i].dx, arrows[i].dz);
        this.look.setXYZW(n, show, arrows[i].lit, 0, over);
      }
      n++;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      z0 = Math.min(z0, z);
      z1 = Math.max(z1, z);
    }
    this.mesh.visible = n > 0;
    if (n === 0) return;
    this.mesh.geometry.instanceCount = n;
    this.place.needsUpdate = true;
    this.look.needsUpdate = true;
    this.bounds.center.set((x0 + x1) / 2, GUIDE.LIFT, (z0 + z1) / 2);
    this.bounds.radius = Math.hypot(x1 - x0, z1 - z0) / 2 + Math.max(Math.hypot(ARROW_X, ARROW_Y), RING_R * Math.SQRT2);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
