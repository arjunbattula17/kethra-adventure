import * as THREE from 'three';
import type { Chapter, Pose, WakeDirector } from '../wake/WakeDirector';
import type { Beat } from '../wake/beats';
import { running } from '../wake/beats';
import { DRIVE_LEVER, RUN_SPOTS, WORKBENCH } from '../interior/shipLayout';
import type { RunSpot } from '../interior/shipLayout';
import type { Fixture } from '../interior/zoneKit';
import { CraftPanel } from '../craft/CraftPanel';
import { ALWAYS } from '../craft/recipes';
import { checking, runCheck } from '../check/Check';
import type { CheckKind } from '../check/Check';
import { RunHud } from '../../ui/RunHud';
import type { AlarmLine } from '../../ui/RunHud';
import { orionSays, pause, says, speak, speaking } from '../../ui/say';
import type { Speaker } from '../../ui/say';
import { UIManager } from '../../ui/UIManager';
import { gameState } from '../../core/GameState';
import { SaveSystem } from '../../core/SaveSystem';
import { t } from '../../content/strings';
import type { StringKey } from '../../content/strings';
import { RUN } from '../../content/tuning';
import { ShipSounds } from '../../audio/shipSounds';
import { motion, ease } from '../../motion';
import { Framing, PERSON } from './framing';
import { converse, talkTo } from './talk';
import { dip } from './pods';

const EYE = 1.7;
const DEG = Math.PI / 180;

type Kind = 'breach' | 'fire' | 'dark' | 'coolant';

/** What each emergency is: where it is mended (the fire in two places, one after the other), with what, and who calls it. */
const KINDS: Record<Kind, { line: StringKey; who: Speaker; says: StringKey; steps: { spot: RunSpot; objective: StringKey; prompt: StringKey; check: CheckKind; part: 'patch' | 'fuse' | 'sealant' | null }[] }> = {
  breach: { line: 'run.breach', who: 'quill', says: 'quill.breach', steps: [{ spot: 'breach', objective: 'objective.run.breach', prompt: 'prompt.run.breach', check: 'press', part: 'patch' }] },
  fire: {
    line: 'run.fire',
    who: 'carrow',
    says: 'carrow.fire',
    steps: [
      { spot: 'vents', objective: 'objective.run.fire.vents', prompt: 'prompt.run.vents', check: 'hold', part: null },
      { spot: 'breakers', objective: 'objective.run.fire.breakers', prompt: 'prompt.run.breakers', check: 'keys', part: 'fuse' },
    ],
  },
  dark: { line: 'run.dark', who: 'quill', says: 'quill.dark', steps: [{ spot: 'dark', objective: 'objective.run.dark', prompt: 'prompt.run.fuse', check: 'keys', part: 'fuse' }] },
  coolant: { line: 'run.coolant', who: 'carrow', says: 'carrow.hot', steps: [{ spot: 'coolant', objective: 'objective.run.coolant', prompt: 'prompt.run.coolant', check: 'hold', part: 'sealant' }] },
};

interface Emergency {
  kind: Kind;
  left: number;
  of: number;
  step: number;
}

const GOOD: readonly [Speaker, StringKey][] = [['carrow', 'carrow.good.1'], ['quill', 'quill.good'], ['carrow', 'carrow.good.2'], ['carrow', 'carrow.good.3']];
/** What Mbeki says as he flies it, by the stretch and the second. */
const FLYING: readonly { beat: Beat; at: number; who: Speaker; line: StringKey }[] = [
  { beat: 'run', at: 0.6, who: 'orion', line: 'orion.run.start' },
  { beat: 'run', at: 30, who: 'mbeki', line: 'mbeki.big' },
  { beat: 'run', at: 47, who: 'mbeki', line: 'mbeki.bend1' },
  { beat: 'run2', at: 20, who: 'mbeki', line: 'mbeki.big' },
  { beat: 'run2', at: 31.5, who: 'orion', line: 'orion.run.half' },
  { beat: 'run2', at: 50, who: 'mbeki', line: 'mbeki.bend2' },
  { beat: 'run3', at: 18, who: 'orion', line: 'orion.run.minute' },
];
const STRETCH: Partial<Record<Beat, number>> = { run: 0, run2: 1, run3: 2 };

/**
 * The run (the story bible, act 3): Carrow's workbench and the goodbye; then three stretches of the debris
 * field with the ship coming apart round the player, each emergency marked, timed and mended in a few seconds
 * by whoever gets to it; and the last of it, the lever on the Bridge with the sky going white behind.
 *
 * Nothing in it fails at once. An emergency left too long costs hull; with none left, the stretch is begun
 * again from its start.
 */
export class Run implements Chapter {
  readonly beats: readonly Beat[] = ['plan', 'run', 'run2', 'run3', 'lever'];
  private readonly d: WakeDirector;
  private readonly craft: CraftPanel;
  private hud: RunHud | null = null;
  private told = false;
  /** Seconds into the stretch, and what of it has been said and broken so far. */
  private time = 0;
  private spoken = new Set<number>();
  private begun = new Set<number>();
  private up: Emergency[] = [];
  private hull = 100;
  private knock = 4;
  private mended = 0;
  /** The pulse, in seconds, and where in the way the ship is. */
  private pulse: number = RUN.PULSE;
  private alarm = 0;
  private roll = 0;
  private dim = 1;
  private falling = false;
  private pulled = false;
  private lit = false;
  private white: HTMLElement | null = null;
  private readonly red: Fixture = { zone: 'commons', x: 0, y: 3, z: 0, color: 0xff3528, intensity: 0, distance: 13, own: true, cue: true, keep: 1e3 };
  /** Where the minimap's pulsing marks go. */
  readonly alarms: { x: number; z: number }[] = [];

  constructor(d: WakeDirector) {
    this.d = d;
    const { ship } = d.scene;
    this.craft = new CraftPanel(() => this.built());
    d.on(ship.story.bench.target, () => (this.told ? t('prompt.bench') : talkTo('carrow')), () => d.beat === 'plan' && !this.craft.done, () => (this.told ? this.craft.open() : void this.tell()), 2.9);
    d.on(ship.bridge.seat.target, t('prompt.ready'), () => d.beat === 'plan' && this.craft.done, () => void this.goodbye(), 3);
    for (const spot of Object.keys(RUN_SPOTS) as RunSpot[]) {
      const now = () => this.up.find((e) => KINDS[e.kind].steps[e.step].spot === spot);
      d.on(ship.story.broken[spot].target, () => t(now() ? KINDS[now()!.kind].steps[now()!.step].prompt : 'prompt.run.fuse'), () => running(d.beat) && !checking() && now() !== undefined, () => void this.mend(now()!), 2.8);
    }
    d.on(ship.bridge.lever.target, t('prompt.lever'), () => d.beat === 'lever' && !this.pulled, () => void this.pull(), 2.9);
  }

  stand(beat: Beat): Pose {
    if (beat === 'plan') return { x: -24.6, z: 43.6, eye: EYE, yaw: -Math.PI / 2, pitch: 0 };
    if (beat === 'run') return { x: -15.2, z: -6.7, eye: EYE, yaw: 0, pitch: 0 };
    return { x: -15.6, z: 31, eye: EYE, yaw: Math.PI, pitch: 0 };
  }

  enter(beat: Beat): void {
    const { d } = this;
    const { ship } = d.scene;
    d.rooms.held.clear();
    d.rooms.held.add('elec-bench');
    if (beat === 'plan') {
      // Whoever has come this far has at least these.
      for (const id of ALWAYS) gameState.addItem(id);
      d.helpers.pads();
      this.told = false;
      d.card('start', 7);
      if (this.craft.done) return this.ready();
      d.objective('objective.plan');
      return d.pointAt(ship.story.bench.anchor, WORKBENCH.stand);
    }
    if (beat === 'lever') return;
    this.begin(beat);
  }

  // ------------------------------------------------------------------ before

  private async tell(): Promise<void> {
    const { d } = this;
    if (this.told) return;
    this.told = true;
    d.objective('objective.plan.build');
    d.cast.get('carrow').setPose('stand', 0.4);
    d.cast.watch('carrow', d.scene.player.rig.position.clone().setY(1.65));
    const framed = new Framing(d, { at: (out) => d.cast.get('carrow').eye(out), from: [1.5, 2.1], tall: PERSON });
    await converse({ who: 'carrow', hello: ['carrow.plan.1', 'carrow.plan.2'], asks: [], framed, here: () => !d.disposed && d.beat === 'plan' });
    if (d.disposed || d.beat !== 'plan') return;
    d.cast.watch('carrow', null);
    d.cast.get('carrow').setPose('fix', 0.6);
  }

  private built(): void {
    says('carrow', 'carrow.built');
    this.ready();
  }

  private ready(): void {
    const { d } = this;
    d.objective('objective.plan.ready');
    d.pointAt(d.scene.ship.bridge.seat.anchor, { x: -14.1, z: -8.35 });
  }

  /** On the Bridge: Mbeki, and then Teo, a long way off already; and the names. */
  private async goodbye(): Promise<void> {
    const { d } = this;
    d.takeControl();
    await d.look(d.pose(), { x: -13.95, z: -8.15, eye: EYE, yaw: 0.52, pitch: -0.1 }, 1.2);
    await speak('mbeki', 'mbeki.ready');
    if (d.disposed) return;
    void d.look(d.pose(), { x: -14.4, z: -7.9, eye: EYE, yaw: 0, pitch: 0.03 }, 3);
    await pause(0.5);
    ShipSounds.squelch();
    await speak('teo', 'teo.goodbye');
    if (d.disposed) return;
    await pause(0.7);
    ShipSounds.relay();
    await speak('orion', 'orion.core');
    if (d.disposed) return;
    d.scene.ship.bridge.setHelm(1, 'cold');
    ShipSounds.powerUp(1.6);
    await speak('mbeki', 'mbeki.off');
    if (d.disposed) return;
    gameState.data.story.hull = RUN.HULL + (gameState.data.story.paid === 'half' ? RUN.BACKUP : 0);
    d.checkpoint('run_start');
    d.setBeat('run');
    d.handControl();
  }

  // ------------------------------------------------------------------ a stretch

  private begin(beat: Beat): void {
    const { d } = this;
    const { ship } = d.scene;
    this.time = 0;
    this.spoken.clear();
    this.begun.clear();
    this.up = [];
    this.knock = 3.5;
    this.falling = false;
    this.pulled = false;
    this.hull = gameState.data.story.hull;
    // The countdown is the whole run's: what the stretches before this one took is gone from it.
    const i = STRETCH[beat]!;
    this.pulse = RUN.PULSE - RUN.STRETCHES.slice(0, i).reduce((s, x) => s + x.seconds, 0);
    for (const spot of Object.keys(RUN_SPOTS) as RunSpot[]) ship.story.broken[spot].set(0);
    this.hud ??= new RunHud();
    d.outlook.set('run');
    // Quill straps in at the table; Carrow is aft with her engines.
    d.cast.hideAll();
    d.seatPilot();
    d.cast.place('quill', { x: -8.28, z: 27.88, yaw: -0.79 }, 'table', { busy: true });
    d.cast.get('quill').worry = 0.8;
    d.cast.place('carrow', { x: -5.35, z: 56.4, yaw: 2.6 }, 'fix', { busy: true });
    d.cast.get('carrow').worry = 0.6;
    ship.table.set('evening');
    const { fixtures } = ship.kit;
    if (!fixtures.includes(this.red)) fixtures.push(this.red);
    this.lit = true;
    this.next();
  }

  /** What to go to now: the emergency with the least time left, or nothing. */
  private next(): void {
    const { d } = this;
    const first = [...this.up].sort((a, b) => a.left - b.left)[0];
    this.alarms.length = 0;
    for (const e of this.up) {
      const at = RUN_SPOTS[KINDS[e.kind].steps[e.step].spot];
      this.alarms.push({ x: at.x, z: at.z });
    }
    if (!first) {
      d.objective('objective.run');
      return d.pointAt(null, null);
    }
    const step = KINDS[first.kind].steps[first.step];
    d.objective(step.objective);
    d.pointAt(d.scene.ship.story.broken[step.spot].anchor, RUN_SPOTS[step.spot].stand);
  }

  private break(kind: Kind, within: number): void {
    const { d } = this;
    const { broken } = d.scene.ship.story;
    this.up.push({ kind, left: within, of: within, step: 0 });
    broken[kind === 'fire' ? 'breakers' : kind].set(1);
    if (kind === 'fire') broken.vents.set(1);
    if (kind === 'dark') this.dim = 0.16;
    this.alarm = 1;
    ShipSounds.klaxon();
    this.hit(0.75);
    const { who, says: line } = KINDS[kind];
    void pause(0.7).then(() => !d.disposed && running(d.beat) && says(who, line));
    this.next();
  }

  private async mend(e: Emergency): Promise<void> {
    const { d } = this;
    const step = KINDS[e.kind].steps[e.step];
    const { player } = d.scene;
    const strong = step.part !== null && gameState.data.story.kit[step.part] === 2;
    // Hands full: the feet stay where they are.
    player.speedLimit = 0;
    const ok = await runCheck({ kind: step.check, strong, coffee: d.helpers.coffee, near: () => !d.disposed && running(d.beat) && this.up.includes(e) && !this.falling });
    player.speedLimit = Infinity;
    if (!ok || d.disposed || !this.up.includes(e)) return;
    const { broken } = d.scene.ship.story;
    if (e.step + 1 < KINDS[e.kind].steps.length) {
      // The vents are shut: what is burning has less to burn.
      broken.vents.set(0);
      broken.breakers.set(0.45);
      ShipSounds.doorClunk();
      e.step++;
      return this.next();
    }
    this.up.splice(this.up.indexOf(e), 1);
    broken[e.kind === 'fire' ? 'breakers' : e.kind].set(0);
    if (e.kind === 'dark') this.dim = 1;
    this.hull = Math.min(100, this.hull + RUN.MEND + (strong ? RUN.MEND : 0));
    const [who, line] = GOOD[this.mended++ % GOOD.length];
    says(who, line);
    this.next();
  }

  private lost(e: Emergency): void {
    const { d } = this;
    const { broken } = d.scene.ship.story;
    this.up.splice(this.up.indexOf(e), 1);
    broken[e.kind === 'fire' ? 'breakers' : e.kind].set(0);
    broken.vents.set(0);
    if (e.kind === 'dark') this.dim = 1;
    this.hull -= RUN.MISS;
    ShipSounds.slam();
    this.hit(1);
    if (this.hull > 0) orionSays('orion.run.lost');
    this.next();
  }

  /** Something strikes the hull. */
  private hit(hard: number): void {
    const { d } = this;
    ShipSounds.hullHit(hard);
    d.scene.player.addShake(0.18 + 0.4 * hard);
    this.roll += (Math.random() < 0.5 ? -1 : 1) * 2.2 * hard;
    this.dimBy = Math.max(this.dimBy, 0.35 * hard);
  }
  private dimBy = 0;

  // ------------------------------------------------------------------ every frame

  update(dt: number): void {
    const { d } = this;
    if (d.beat === 'plan') {
      // Walking up to the bench is enough to be told.
      const p = d.scene.player.rig.position;
      if (!this.told && !this.craft.done && d.idle() && Math.hypot(p.x - WORKBENCH.x, p.z - WORKBENCH.z) < 2.9) void this.tell();
      return;
    }
    if (!this.lit) return;
    this.weather(dt);
    if (this.falling || this.pulled) return;
    this.time += dt;
    this.pulse -= dt;
    if (d.beat === 'lever') this.lastSeconds();
    else this.stretch(dt);
    const way = 1 - Math.max(0, this.pulse - RUN.LEVER * 0.25) / RUN.PULSE;
    this.hud?.set({ pulse: this.pulse, km: RUN.EDGE_KM * (1 - way), way, hull: this.hull });
    this.hud?.broken(this.up.map((e): AlarmLine => ({ key: KINDS[e.kind].line, left: e.left, of: e.of })));
    if (this.hull <= 0) void this.again();
  }

  private stretch(dt: number): void {
    const { d } = this;
    const i = STRETCH[d.beat]!;
    const { seconds, breaks } = RUN.STRETCHES[i];
    breaks.forEach((b, n) => {
      // Never more than two at once: one that is due waits for the ones that are up.
      if (this.begun.has(n) || this.time < b.at || this.up.length >= 2) return;
      this.begun.add(n);
      this.break(b.kind, b.within);
    });
    FLYING.forEach((f, n) => {
      if (f.beat !== d.beat || this.spoken.has(n) || this.time < f.at) return;
      if (speaking() !== null && this.time < f.at + 4) return;
      this.spoken.add(n);
      says(f.who, f.line);
      if (f.line === 'mbeki.big') void pause(1.5).then(() => !d.disposed && running(d.beat) && this.hit(1.3));
    });
    for (const e of [...this.up]) {
      // The clock stands still while hands are on it.
      if (!checking()) e.left -= dt;
      if (e.left <= 0) this.lost(e);
    }
    this.knock -= dt;
    if (this.knock <= 0) {
      const k = (i * 58 + this.time) / 160;
      this.knock = THREE.MathUtils.lerp(RUN.KNOCKS[0], RUN.KNOCKS[1], k) * (0.7 + Math.random() * 0.6);
      this.hull -= RUN.HIT * 0.25;
      this.hit(0.25 + Math.random() * 0.4);
    }
    // The last stretch is over as soon as the drive is sealed: there is a long way to run.
    const early = d.beat === 'run3' && this.begun.size === breaks.length && !this.up.length && this.time > 12;
    if (this.up.length || checking() || (this.time < seconds && !early)) return;
    if (d.beat === 'run3') return this.toLever();
    gameState.data.story.hull = Math.max(45, this.hull);
    d.checkpoint(d.beat === 'run' ? 'run_2' : 'run_3');
    d.setBeat(d.beat === 'run' ? 'run2' : 'run3');
  }

  private toLever(): void {
    const { d } = this;
    const { lever } = d.scene.ship.bridge;
    d.setBeat('lever');
    this.time = 0;
    this.pulse = RUN.LEVER + 6;
    lever.set(0, true);
    d.scene.ship.bridge.setHelm(1, 'jump');
    d.objective('objective.lever');
    d.pointAt(lever.anchor, DRIVE_LEVER.stand);
    says('mbeki', 'mbeki.bridge');
    ShipSounds.klaxon();
    this.spoken.clear();
  }

  private lastSeconds(): void {
    const { d } = this;
    const here = d.scene.sight.here;
    if (!this.spoken.has(0) && this.pulse <= 20.5 && speaking() === null) {
      this.spoken.add(0);
      orionSays('orion.run.twenty');
    }
    if (!this.spoken.has(1) && here === 'bridge') {
      this.spoken.add(1);
      says('mbeki', 'mbeki.light');
    }
    // Whoever has made it to the Bridge has made it.
    if (here === 'bridge') this.pulse = Math.max(this.pulse, 1.2);
    // The white, behind them: in through every window, and then into everything.
    const k = THREE.MathUtils.clamp(1 - this.pulse / (RUN.LEVER + 6), 0, 1);
    d.outlook.setWhite(k);
    this.white ??= document.body.appendChild(Object.assign(document.createElement('div'), { className: 'white-sky' }));
    this.white.style.opacity = (0.3 * k ** 2.4).toFixed(3);
    if (this.pulse <= 0) void this.again();
  }

  /** The ship under them: the deck heeling as she is thrown about, the red light going round, the lamps failing. */
  private weather(dt: number): void {
    const { d } = this;
    const { scene } = d;
    const { player, power, sight } = scene;
    const time = motion.gameTime;
    this.roll *= Math.exp(-dt * 1.7);
    const bank = Math.sin(time * 0.62) * 1.5 + Math.sin(time * 0.37 + 1) * 1.2;
    const shiver = motion.reduced ? 0 : 0.0016 + 0.0016 * this.alarm;
    player.heel.roll = motion.reduced ? 0 : (bank + this.roll) * DEG * 0.9;
    player.heel.x = Math.sin(time * 33) * shiver;
    player.heel.y = Math.sin(time * 29 + 1) * shiver;
    this.dimBy = Math.max(0, this.dimBy - dt * 1.5);
    const stutter = motion.reduced ? 0 : this.dimBy * (Math.sin(time * 39) * Math.sin(time * 17) > 0 ? 1 : 0.25);
    this.level += (this.dim - this.level) * Math.min(1, dt * 3);
    power.setMix('emergency', 'full', THREE.MathUtils.clamp(0.72 * this.level - stutter, 0, 1));
    // One red lamp, going round over whoever is running under it: a turn and a half in two seconds, never a flash.
    this.alarm += ((this.up.length || d.beat === 'lever' ? 1 : 0.25) - this.alarm) * Math.min(1, dt * 2);
    const p = player.rig.position;
    const a = time * 4.4;
    this.red.zone = sight.here;
    this.red.x = p.x + Math.cos(a) * 1.7;
    this.red.z = p.z + Math.sin(a) * 1.7;
    this.red.y = 2.9;
    this.red.intensity = this.alarm * (motion.reduced ? 6 : 6 + 4 * Math.sin(a));
  }
  private level = 1;

  // ------------------------------------------------------------------ begun again, or done

  private async again(): Promise<void> {
    if (this.falling) return;
    this.falling = true;
    const { d } = this;
    const beat = d.beat === 'lever' ? 'run3' : d.beat;
    ShipSounds.shipLost();
    orionSays('orion.run.again');
    d.takeControl(false);
    await pause(1.3);
    if (d.disposed) return;
    await dip(() => {
      this.clearWhite();
      gameState.data.story.hull = Math.max(70, gameState.data.story.hull);
      SaveSystem.save();
      this.dim = 1;
      d.scene.ship.bridge.lever.set(0, false);
      d.scene.ship.bridge.setHelm(1, 'cold');
      d.standAt(this.stand(beat));
      d.setBeat(beat);
    }, 0.6);
    if (!d.disposed) d.handControl();
  }

  private clearWhite(): void {
    this.white?.remove();
    this.white = null;
    this.d.outlook.setWhite(0);
  }

  /** "Light it!": both hands, all the way over; and the ship goes. */
  private async pull(): Promise<void> {
    if (this.pulled) return;
    this.pulled = true;
    const { d } = this;
    const { lever } = d.scene.ship.bridge;
    d.takeControl();
    UIManager.clearCaption();
    await d.look(d.pose(), { x: DRIVE_LEVER.stand.x, z: DRIVE_LEVER.stand.z, eye: 1.62, yaw: -0.18, pitch: -0.3 }, 0.35);
    ShipSounds.lever();
    const wash = this.white;
    await d.play(0.75, (k) => {
      const e = ease.standard(k);
      lever.set(e, true);
      if (wash) wash.style.opacity = (Number(wash.style.opacity) * (1 - k) + k * 0.62).toFixed(3);
    });
    ShipSounds.jump();
    if (d.disposed) return;
    await d.play(1.0, (k) => {
      if (wash) wash.style.opacity = (0.62 + 0.38 * k * k).toFixed(3);
    });
    if (d.disposed) return;
    d.checkpoint('home');
    await d.away('jump', () => {
      this.over();
      d.applyShip('home');
      d.helpers.settle();
    }, () => {
      // What is outside is as white: the page's own lets go of it.
      wash?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, fill: 'forwards' });
    });
    if (d.disposed) return;
    d.setBeat('home');
  }

  /** The run's own things put away. */
  private over(): void {
    this.lit = false;
    this.hud?.dispose();
    this.hud = null;
    this.up = [];
    this.alarms.length = 0;
    this.clearWhite();
    const { fixtures } = this.d.scene.ship.kit;
    const i = fixtures.indexOf(this.red);
    if (i >= 0) fixtures.splice(i, 1);
    const { heel } = this.d.scene.player;
    heel.x = heel.y = heel.roll = 0;
    this.d.scene.player.speedLimit = Infinity;
  }

  dispose(): void {
    this.over();
    this.craft.dispose();
  }
}
