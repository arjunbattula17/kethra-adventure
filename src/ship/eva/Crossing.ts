import * as THREE from 'three';
import './eva.css';
import { EVA, SPEECH } from '../../content/tuning';
import { t as text } from '../../content/strings';
import type { StringKey } from '../../content/strings';
import { InputManager } from '../../core/InputManager';
import { mulberry32 } from '../../core/rng';
import { Music } from '../../audio/Music';
import { ShipSounds } from '../../audio/shipSounds';
import type { Thrusters } from '../../audio/shipSounds';
import { registerSolver } from '../../debug/hooks';
import { PLACED_VERTEX, rockMaterial, rockTextures } from '../../galaxy/title/asteroids';
import { ease, motion } from '../../motion';
import { ControlsPanel } from '../../ui/ControlsPanel';
import { Conversation } from '../../ui/Conversation';
import { PanelManager } from '../../ui/PanelManager';
import { pause, says, speak, speaking } from '../../ui/say';
import { crewMaterial } from '../crew/Figure';
import { buildFinishes } from '../interior/fittings';
import { RockBatch, unitRock } from '../outside/rocks';
import type { OutsideScene } from '../outside/OutsideScene';
import { Hulk, Yard } from '../outside/hulks';
import { Tick } from '../robots/robots';
import { converse } from '../story/talk';
import { CrossingSim } from './sim';
import type { Piece, Steer, Way } from './sim';

/** Metres to one of the hull's own units: the Wren is about a hundred long. */
const METRES = 8.4;
/** The tether, in the scene's metres: from the Wren's bow along +X to the hatch in the Meridian's stern. */
const WREN_X = -58;
const MERIDIAN = { x: EVA.LENGTH + 66, scale: 5.4 } as const;
/** How far short of the end the last frame is: the hatch fills the view. */
const SHORT = { out: 10, back: 13 } as const;
const CLUTTER = { count: 90, lowCount: 48, near: 9, far: 90 } as const;
const CALLS: Record<Piece['side'], StringKey> = { left: 'tick.left', right: 'tick.right', above: 'tick.above', below: 'tick.below' };

/** The lens it is all seen through, but for TICK while it is spoken to (degrees). */
const WIDE = 62;

const _p = new THREE.Vector3();
const _astern = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
const _tick = new THREE.Vector3();

/**
 * The spacewalk (the story bible, level 5), as the player sees it: out of the Wren's bow along a tether to
 * the wreck of the Meridian, four hundred metres, and back again on the winch; TICK on the line ahead with its
 * lamp lit, the silent ships all round, and pieces of them coming the other way. The rules are in sim.ts.
 * It is played inside the outside's own scene (ship/outside/OutsideScene.ts), which is drawn in metres for it.
 */
export class Crossing {
  private readonly set: OutsideScene;
  private readonly group = new THREE.Group();
  private readonly tick: Tick;
  private batch!: RockBatch;
  private model!: THREE.BufferGeometry;
  private stone!: THREE.ShaderMaterial;
  private readonly hatch: Hulk;
  private readonly sign: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly line: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  private readonly mark: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly clutter: { x: number; y: number; z: number; radius: number; spin: number; seed: number }[] = [];
  private sim!: CrossingSim;
  private way: Way = 'out';
  private going = false;
  private hud: EvaHud | null = null;
  private engines: Thrusters | null = null;
  private breath = 0;
  private said = new Set<string>();
  private lastCall = -9;
  private time = 0;
  private roll = 0;
  private readonly steer: Steer = { r: 0, u: 0, dr: 0, du: 0 };
  private cursor: { x: number; y: number } | null = null;
  private undo: (() => void)[] = [];
  private playing = false;
  /** How much of the eye TICK has, and is to have: all of it while it is spoken to. */
  private near = 0;
  private nearing: 0 | 1 = 0;
  /** The lens it is seen through, in degrees. */
  private lens = WIDE;

  constructor(set: OutsideScene) {
    this.set = set;
    const { group } = this;
    group.name = 'crossing';
    this.tick = new Tick(buildFinishes(), crewMaterial());
    this.tick.object.scale.setScalar(2.6);
    this.line = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, EVA.LENGTH + 30, 6, 1, true).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x8a6a30 }));
    this.line.position.set(EVA.LENGTH / 2, -0.95, 0);
    this.hatch = new Hulk('meridian-hatch', buildHatch());
    this.sign = new THREE.Mesh(new THREE.PlaneGeometry(13.6, 2.975), new THREE.MeshBasicMaterial({ map: stencil(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.mark = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.68, 4), new THREE.MeshBasicMaterial({ color: 0xff5b45, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, toneMapped: false }));
    this.mark.renderOrder = 10;
    group.add(this.tick.object, this.line, this.hatch.mesh, this.sign, this.mark);
  }

  async prepare(): Promise<void> {
    const { set, group } = this;
    this.stone = rockMaterial(
      PLACED_VERTEX,
      {
        sunDir: new THREE.Vector3(-0.35, 0.72, 0.5).normalize(),
        rimDir: new THREE.Vector3(1, 0.1, 0.05).normalize(),
        bounceDir: new THREE.Vector3(0, -1, 0),
        bounceColor: new THREE.Color(0x24444a).multiplyScalar(0.3),
        rimGain: 1.1,
      },
      {},
      { value: 1 },
    );
    this.model = unitRock(set.low ? 2 : 3, 0x7c, 'angular', new THREE.Vector3(1.15, 0.85, 1));
    const n = set.low ? CLUTTER.lowCount : CLUTTER.count;
    this.batch = new RockBatch(this.model, this.stone, n + 10);
    group.add(this.batch.mesh);
    const rand = mulberry32(0xe7a);
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2;
      const r = CLUTTER.near + (CLUTTER.far - CLUTTER.near) * rand() ** 1.6;
      this.clutter.push({ x: 24 + rand() * (EVA.LENGTH - 20), y: Math.sin(a) * r, z: Math.cos(a) * r, radius: 0.3 + 2.6 * rand() ** 2.4 * (0.4 + r / CLUTTER.far), spin: (rand() - 0.5) * 0.4, seed: rand() });
    }
    set.scene.add(group);
    this.hide();
    await rockTextures().ready;
  }

  hide(): void {
    this.group.visible = false;
    this.stop();
  }

  staged(way: Way) {
    return {
      seconds: Infinity,
      played: true,
      enter: () => this.enter(way),
      frame: (t: number, dt: number) => this.frame(t, dt),
      over: () => this.going && this.sim.along >= EVA.LENGTH - SHORT[way],
      leave: () => this.stop(),
    };
  }

  // ------------------------------------------------------------------ on and off

  private enter(way: Way): void {
    const { set } = this;
    this.way = way;
    this.sim = new CrossingSim(EVA, way, mulberry32(Math.floor(Math.random() * 0xffffffff)));
    this.going = false;
    this.playing = false;
    this.said.clear();
    this.time = this.roll = this.near = this.nearing = 0;
    this.breath = 1.2;
    this.lastCall = -9;
    this.group.visible = true;
    set.under(false, 0.85);
    set.sun(-0.35, 0.72, 0.5, 0.2);
    set.camera.near = 0.08;

    // The scene in metres: the Wren behind the player, the Meridian before them, and all the rest round about.
    const { ship, fleet, glow, meridian } = set;
    ship.group.scale.setScalar(METRES);
    ship.group.position.set(WREN_X, 0, 0);
    ship.group.rotation.set(0, 0, 0);
    fleet.group.visible = glow.mesh.visible = meridian.mesh.visible = true;
    fleet.group.scale.setScalar(METRES);
    fleet.shade.uHazeFar.value = 210 * METRES;
    fleet.shade.uKeyDir.value.copy(set.keyDir);
    fleet.shade.uKeyColor.value.setRGB(0.36, 0.44, 0.58);
    fleet.shade.uGlowColor.value.setRGB(0.8, 1.06, 1.04);
    meridian.mesh.scale.setScalar(MERIDIAN.scale);
    meridian.mesh.position.set(MERIDIAN.x, 0, 0);
    meridian.mesh.rotation.set(0.05, 0, 0);
    for (const { shade } of [meridian, this.hatch]) {
      shade.uKeyDir.value.copy(set.keyDir);
      shade.uKeyColor.value.setRGB(0.34, 0.4, 0.5);
      shade.uFillDir.value.set(-0.94, 0.2, 0.28).normalize();
      shade.uFillColor.value.setRGB(0.1, 0.12, 0.15);
      shade.uGlowDir.value.set(1, 0.02, 0).normalize();
      shade.uGlowColor.value.setRGB(0.8, 1.06, 1.04);
      shade.uHazeFar.value = 1500;
      shade.uLamps.value = 0;
    }
    meridian.shade.uPanel.value = 1.9;
    this.hatch.shade.uPanel.value = 0.9;
    // In the middle of her stern, between the four engines.
    this.hatch.mesh.position.set(MERIDIAN.x - 10.72 * MERIDIAN.scale, 0, 0);
    // Her name, across the back of the house over them: clear of the engines all the way in along the tether.
    meridian.mesh.updateMatrixWorld();
    this.sign.position.copy(meridian.mesh.localToWorld(_p.set(-9.275, 2.02, 0)));
    this.sign.quaternion.copy(meridian.mesh.quaternion).multiply(_astern);
    set.lamps[0].color.set(0xdfeaff);
    set.lamps[1].color.set(0xffd9a0);
    this.draw(0);
  }

  /** Its first frame on the screen: hands on, the suit's own readings, TICK. */
  private start(): void {
    this.playing = true;
    this.hud = new EvaHud(this.way);
    this.engines = ShipSounds.startThrusters();
    const move = (e: PointerEvent) => {
      if (InputManager.pointerLocked || PanelManager.isOpen) this.cursor = null;
      else this.cursor = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener('pointermove', move);
    this.undo.push(
      () => window.removeEventListener('pointermove', move),
      ControlsPanel.show('eva'),
      registerSolver('eva', () => {
        this.going = true;
        this.sim.along = EVA.LENGTH;
      }),
    );
    if (this.way === 'back') {
      this.going = true;
      says('tick', 'tick.back');
      return;
    }
    void this.meet();
  }

  /** At the door that has not opened for nine hours: TICK, which has been outside all that time. */
  private async meet(): Promise<void> {
    await pause(0.8);
    const here = () => this.playing && !this.going;
    if (!here()) return;
    await converse({
      who: 'tick',
      hello: 'tick.hello',
      framed: { begin: () => this.lookAt(1), end: () => this.lookAt(0) },
      here,
      // Nobody leaves TICK at the door: to go is to go with it.
      leave: null,
      asks: [
        { say: 'you.tick.come', reply: ['tick.come'], ends: true },
        { say: 'you.tick.who', reply: ['tick.who'] },
        { say: 'you.tick.lonely', reply: ['tick.lonely'] },
      ],
    });
    if (!here()) return;
    this.going = true;
    ShipSounds.podLatch();
    says('tick', 'tick.clip');
    await pause(3.4);
    if (this.playing) await speak('quill', 'quill.eva.start');
  }

  /** Brings the eye to TICK, while it is spoken to, or lets it go back down the line. */
  private lookAt(tick: 0 | 1): Promise<void> {
    this.nearing = tick;
    return pause(SPEECH.FRAME.SECONDS);
  }

  private stop(): void {
    // Its own, and nobody else's: this scene is made ready while the player is somewhere else, talking perhaps.
    if (this.playing) Conversation.close();
    this.playing = false;
    this.hud?.dispose();
    this.hud = null;
    this.engines?.stop();
    this.engines = null;
    for (const off of this.undo.splice(0)) off();
  }

  // ------------------------------------------------------------------ every frame

  /** The player's own frame to the scene's: ahead is +X on the way out and -X on the way back. */
  private at(ahead: number, r: number, u: number, out: THREE.Vector3): THREE.Vector3 {
    const s = this.way === 'out' ? 1 : -1;
    const x = this.way === 'out' ? this.sim.along : EVA.LENGTH - this.sim.along;
    return out.set(x + s * ahead, u, s * r);
  }

  private frame(t: number, dt: number): void {
    const { sim, set } = this;
    if (t > 0 && !this.playing) this.start();
    this.time += dt;
    if (this.going) {
      Music.play('asteroids');
      this.hands(dt);
      for (const { kind, piece } of sim.step(dt, this.steer)) {
        if (kind === 'call') {
          // The first few are all called; after that only when TICK has had time to breathe.
          if (this.said.size < 3 || this.time - this.lastCall > 4.6) {
            if (speaking() === null || speaking() === 'tick') {
              this.lastCall = this.time;
              this.said.add(`call${this.said.size}`);
              says('tick', CALLS[piece.side]);
            }
          }
          ShipSounds.rockPass(piece.side === 'left' ? -0.7 : piece.side === 'right' ? 0.7 : 0);
        } else if (kind === 'hit') this.struck();
        else set.rig.hit(0.1, { roll: 0.02 });
      }
      this.engines?.set(0.3 + 0.3 * Math.min(1, sim.speed / 10), Math.min(1, Math.hypot(sim.vr, sim.vu) / 6));
      const say = (at: number, id: string, run: () => void) => {
        if (sim.progress < at || this.said.has(id) || speaking() !== null) return;
        this.said.add(id);
        run();
      };
      if (this.way === 'out') {
        say(0.4, 'ships', () => says('quill', 'quill.eva.ships'));
        say(0.56, 'half', () => says('tick', 'tick.half'));
        say(0.84, 'there', () => says('tick', 'tick.there'));
      } else say(0.8, 'home', () => says('tick', 'tick.home'));
    }
    this.breath -= dt;
    if (this.playing && this.breath <= 0) {
      this.breath = 3.6;
      ShipSounds.suitBreath();
    }
    this.draw(dt);
    this.hud?.set(Math.max(0, EVA.LENGTH - SHORT[this.way] - sim.along), sim.progress, sim.suit, dt);
  }

  private struck(): void {
    const { sim, set } = this;
    ShipSounds.hullHit(0.7);
    ShipSounds.magnet();
    set.rig.hit(0.6, { roll: sim.vr > 0 ? 0.2 : -0.2, x: 0.2, pitch: 0.12 });
    this.hud?.hurt();
    if (sim.hits === 1) void pause(0.6).then(() => this.playing && says('quill', 'quill.eva.hit'));
  }

  /** The player's hands: keys, a captured mouse's movement, or a free cursor's place. */
  private hands(dt: number): void {
    const { steer, sim } = this;
    const down = (a: string, b: string) => (InputManager.isDown(a) || InputManager.isDown(b) ? 1 : 0);
    steer.r = down('ArrowRight', 'KeyD') - down('ArrowLeft', 'KeyA');
    steer.u = down('ArrowUp', 'KeyW') - down('ArrowDown', 'KeyS');
    const mouse = InputManager.consumeMouseDelta();
    steer.dr = steer.du = 0;
    if (InputManager.pointerLocked) {
      steer.dr = mouse.x * 0.011;
      steer.du = -mouse.y * 0.011;
    } else if (this.cursor && !steer.r && !steer.u) {
      const r = ((this.cursor.x / window.innerWidth) * 2 - 1) * 1.5 * EVA.REACH;
      const u = (1 - (this.cursor.y / window.innerHeight) * 2) * 1.3 * EVA.REACH;
      const k = 1 - Math.exp(-dt * 5);
      steer.dr = (THREE.MathUtils.clamp(r, -EVA.REACH, EVA.REACH) - sim.toR) * k;
      steer.du = (THREE.MathUtils.clamp(u, -EVA.REACH, EVA.REACH) - sim.toU) * k;
    }
    if (steer.r || steer.u) this.cursor = null;
  }

  private draw(dt: number): void {
    const { set, sim, tick, batch, mark } = this;
    const { camera } = set;
    const s = this.way === 'out' ? 1 : -1;
    const calm = motion.reduced ? 0 : 1;
    const sway = calm * 0.05;
    this.at(0, sim.r + sway * Math.sin(this.time * 0.6), sim.u + sway * Math.sin(this.time * 0.83 + 1), camera.position);
    // The look is down the line, leaning a little into where they are going.
    this.at(30, sim.r * 0.55 + sim.vr * 0.22, sim.u * 0.5 + sim.vu * 0.2 - 0.6, _p);
    camera.up.set(0, 1, 0);
    // To TICK, a little to the left of the middle, through a longer lens.
    this.near = THREE.MathUtils.clamp(this.near + ((this.nearing ? 1 : -1) * dt) / SPEECH.FRAME.SECONDS, 0, 1);
    const e = motion.reduced ? this.nearing : ease.standard(this.near);
    if (e > 0) _p.lerp(this.at(3.4, 0.62, -0.72, _tick), e);
    this.lens = WIDE * (1 - 0.4 * e);
    camera.lookAt(_p);
    this.roll += (calm * (-sim.vr * 0.024 + 0.012 * Math.sin(this.time * 0.4)) - this.roll) * Math.min(1, dt * 5);
    camera.rotateZ(this.roll);

    // TICK on the line, a few metres ahead, looking back at the start; its lamp goes before it.
    const ahead = 3.4 + 0.5 * Math.sin(this.time * 0.7);
    this.at(ahead, 0, -0.9, tick.object.position);
    tick.walk(dt, this.going ? 0.9 : 0.05);
    const yaw = (s * Math.PI) / 2;
    tick.object.rotation.set(0, this.going ? yaw : yaw + Math.PI - 0.5, 0);
    this.at(ahead + 1.1, 0, -0.45, set.lamps[1].position);
    set.lamps[1].intensity = 4;
    this.at(0.4, sim.r * 0.4 + 0.5, sim.u * 0.4 + 0.7, set.lamps[0].position);
    set.lamps[0].intensity = 5;

    // Wreckage: what is always there, and what is coming.
    batch.begin();
    for (const c of this.clutter) batch.add(c.x, c.y, c.z, c.radius, this.time * c.spin + c.seed * 6, c.seed);
    let worst: Piece | null = null;
    for (const p of sim.pieces) {
      if (!p.alive) continue;
      this.at(p.ahead, p.r, p.u, _p);
      batch.add(_p.x, _p.y, _p.z, p.radius, this.time * (0.6 + p.seed) + p.seed * 6, p.seed);
      if (!p.passed && p.called && (!worst || p.ahead / p.closing < worst.ahead / worst.closing)) worst = p;
    }
    batch.end();
    mark.visible = worst !== null;
    if (worst) {
      this.at(worst.ahead, worst.r, worst.u, mark.position);
      mark.quaternion.copy(camera.quaternion);
      const beat = motion.reduced ? 1 : 1 + 0.06 * Math.sin(this.time * 11);
      mark.scale.setScalar(Math.max(worst.radius, worst.ahead * 0.028) * beat);
    }

    set.lightUp(this.way === 'out' ? 0.4 : 0.55, 1.2);
    set.shade.uSunColor.value.setRGB(0.5, 0.9, 0.92).multiplyScalar(0.8);
    set.ship.update(this.time, 0, 0);
    set.shade.uPower.value *= 0.1;
    set.shade.uCabinColor.value.setRGB(1, 0.66, 0.32);
    set.glow.mesh.position.set(620 * METRES * 0.9, 90, 0);
    set.glow.mesh.scale.setScalar(1);
    set.glow.sized(330 * METRES * 0.9);
    set.glow.update(this.time, 0.86);
    set.starDir.set(1, 0.05, -0.05).normalize();
    set.rig.handheld = 0.22;
    set.shoot(dt, set.looks.graveyard, this.lens);
  }

  dispose(): void {
    this.stop();
    this.group.removeFromParent();
    this.batch?.dispose();
    this.model?.dispose();
    this.stone?.dispose();
    this.hatch.dispose();
    this.tick.dispose();
    for (const m of [this.line, this.sign, this.mark]) {
      m.geometry.dispose();
      (m.material as THREE.MeshBasicMaterial).map?.dispose();
      (m.material as THREE.Material).dispose();
    }
  }
}

/** The hatch in the Meridian's stern, in metres: a heavy ring, its door standing open, and the dark inside. Facing -X. */
function buildHatch(): THREE.BufferGeometry {
  const y = new Yard();
  const R = 1.5;
  y.paint(0x59616a).box(0.5, 4.8, 4.8, -0.1, 0, 0);
  y.paint(0x737c86);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    y.box(0.5, 0.42, 2 * (R + 0.2) * Math.sin(Math.PI / 16) * 1.06, -0.42, Math.sin(a) * (R + 0.2), Math.cos(a) * (R + 0.2), { rx: -a - Math.PI / 2 });
  }
  y.paint(0x030405).drum(R + 0.02, 0.06, -0.36, 0, 0, 'x', 24);
  // The door, swung out to one side on its hinge.
  y.paint(0x8a6a2c).drum(R - 0.02, 0.2, -1.15, 0, 2.75, 'z', 20);
  y.paint(0x2c3238).box(0.9, 0.3, 0.3, -0.75, 0.6, 1.85).box(0.9, 0.3, 0.3, -0.75, -0.6, 1.85);
  y.paint(0x474d53).drum(0.36, 0.3, -1.15, 0, 2.6, 'z', 12);
  // Rails to hold on to, and steps up to it that nobody has needed for a while.
  y.paint(0xb58a3a).box(0.08, 3.2, 0.08, -0.62, 0, -2.0).box(0.3, 0.08, 0.08, -0.5, 1.5, -2.0).box(0.3, 0.08, 0.08, -0.5, -1.5, -2.0);
  for (let i = 0; i < 4; i++) y.box(0.08, 0.08, 0.7, -0.62, -2.0 - i * 0.42, -0.3);
  return y.build();
}

function stencil(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 224;
  const g = canvas.getContext('2d')!;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = 'rgba(222, 230, 234, 0.86)';
  const [kind, name] = text('eva.sign').split(' · ');
  g.font = '700 54px Rajdhani, sans-serif';
  g.letterSpacing = '16px';
  g.fillText(kind, 520, 34);
  g.letterSpacing = '0px';
  g.font = '700 150px Rajdhani, sans-serif';
  g.fillText(name.split('').join('\u2009'), 512, 146);
  // Eight months of grit has been at it.
  g.globalCompositeOperation = 'destination-out';
  const rand = mulberry32(0x7a);
  for (let i = 0; i < 420; i++) {
    g.globalAlpha = 0.2 + rand() * 0.5;
    g.fillRect(rand() * 1024, rand() * 224, 1 + rand() * 16, 1 + rand() * 2.4);
  }
  // Letter bridges.
  g.globalAlpha = 1;
  g.fillRect(0, 139, 1024, 5);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** The suit's readings: how far there is to go, and what is left of the plating. */
class EvaHud {
  private readonly el = document.createElement('div');
  private readonly num: HTMLElement;
  private readonly way: HTMLElement;
  private readonly suit: HTMLElement;
  private readonly how: HTMLElement;
  private readonly red: HTMLElement;
  private shown = -1;
  private left = 0;
  private up = 7.5;

  constructor(way: Way) {
    this.el.className = 'eva-hud';
    this.el.innerHTML = '<div class="eva-visor"></div><div class="eva-hurt"></div><div class="hud-frame eva-top"><b class="num"></b><span class="eva-to"></span><div class="eva-bar"><i></i></div></div><div class="hud-frame eva-suit"><span class="eyebrow"></span><div class="eva-bar"><i></i></div></div><div class="eva-how"><b></b><span></span></div>';
    const q = (s: string) => this.el.querySelector(s) as HTMLElement;
    q('.eva-to').textContent = `${text('eva.distance')} ${text(way === 'out' ? 'eva.toMeridian' : 'eva.toWren')}`;
    q('.eva-suit .eyebrow').textContent = text('eva.suit');
    q('.eva-how b').textContent = text('eva.how');
    q('.eva-how span').textContent = text('eva.how.keys');
    this.num = q('.num');
    this.way = q('.eva-top i');
    this.suit = q('.eva-suit i');
    this.how = q('.eva-how');
    this.red = q('.eva-hurt');
    document.getElementById('ui-root')!.appendChild(this.el);
    requestAnimationFrame(() => this.el.classList.add('visible'));
  }

  set(metres: number, k: number, suit: number, dt: number): void {
    const m = Math.round(metres);
    if (m !== this.shown) this.num.textContent = String((this.shown = m));
    this.way.style.transform = `scaleX(${k.toFixed(4)})`;
    this.suit.style.transform = `scaleX(${suit.toFixed(3)})`;
    this.el.classList.toggle('thin', suit <= 0.41);
    if (this.left > 0) {
      this.left -= dt;
      this.red.style.opacity = Math.max(0, this.left / 0.7).toFixed(3);
    }
    if (k > 0.004 && this.up > 0 && (this.up -= dt) <= 0) this.how.classList.add('gone');
  }

  hurt(): void {
    this.left = 0.7;
  }

  dispose(): void {
    this.el.classList.remove('visible');
    setTimeout(() => this.el.remove(), 260);
  }
}

