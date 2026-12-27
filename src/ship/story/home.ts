import * as THREE from 'three';
import type { Chapter, Pose, WakeDirector } from '../wake/WakeDirector';
import type { Beat } from '../wake/beats';
import { RADIO_RACK, ROUND_TABLE, WALL_SCREEN, tableSeat } from '../interior/shipLayout';
import { pause, says, speak } from '../../ui/say';
import { UIManager } from '../../ui/UIManager';
import { t } from '../../content/strings';
import { ShipSounds } from '../../audio/shipSounds';
import { motion } from '../../motion';

const EYE = 1.7;

/**
 * Home (the story bible's epilogue): the Bridge in the quiet after the jump, the Commons and the crew round
 * their table again, the names going by on the wall screen; the Wren at the relay; and, on a screen in a room
 * with nobody in it, the signal, once.
 */
export class Home implements Chapter {
  readonly beats: readonly Beat[] = ['home'];
  private readonly d: WakeDirector;
  private sat = false;

  constructor(d: WakeDirector) {
    this.d = d;
    const seat = tableSeat('player');
    const chair = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), new THREE.MeshBasicMaterial({ visible: false }));
    chair.name = 'home-chair-target';
    chair.position.set(seat.x, 0.6, seat.z);
    d.scene.scene.add(chair);
    d.on(chair, t('prompt.sit'), () => d.beat === 'home' && !this.sat, () => void this.sit(), 2.8);
  }

  stand(): Pose {
    return { x: -14.1, z: -8.6, eye: EYE, yaw: 0.1, pitch: 0.02 };
  }

  enter(): void {
    const { d } = this;
    const { cast } = d;
    this.sat = false;
    d.rooms.held.clear();
    d.standAt(this.stand());
    // All of them at the table already, by the time anybody walks in.
    cast.hideAll();
    cast.place('mbeki', tableSeat('mbeki'), 'tableMug', { solid: false });
    cast.place('quill', tableSeat('quill'), 'table', { solid: false });
    cast.place('carrow', tableSeat('carrow'), 'tableMug', { solid: false });
    d.scene.power.setMix('emergency', 'full', 0.7);
    d.scene.ship.table.lamp(1.15);
    d.helpers.pads();
    const seat = tableSeat('player');
    d.pointAt(null, null);
    void this.arrive(seat);
  }

  private async arrive(seat: { x: number; z: number }): Promise<void> {
    const { d } = this;
    d.takeControl();
    await pause(1.2);
    if (d.disposed) return;
    await speak('orion', 'orion.home');
    if (d.disposed) return;
    d.objective('objective.home');
    d.pointAt(new THREE.Vector3(ROUND_TABLE.x, 1.4, ROUND_TABLE.z), { x: seat.x - 0.7, z: seat.z + 0.55 });
    d.handControl();
    d.card('complete', 7);
  }

  private async sit(): Promise<void> {
    if (this.sat) return;
    this.sat = true;
    const { d } = this;
    const { cast } = d;
    const { ship } = d.scene;
    d.takeControl();
    const seat = tableSeat('player');
    const across = tableSeat('mbeki');
    await d.glide({ x: seat.x, z: seat.z, eye: 1.2, yaw: Math.atan2(seat.x - ROUND_TABLE.x, seat.z - (ROUND_TABLE.z - 0.25)), pitch: -0.05 }, 1.6, null, true);
    if (d.disposed) return;
    ShipSounds.seat();
    d.stage.end();
    says('quill', 'quill.sit');
    await pause(3.2);
    // Everybody has somebody to look at, and for a while that is all.
    const head = (who: 'mbeki' | 'quill' | 'carrow') => cast.get(who).eye(new THREE.Vector3());
    cast.watch('quill', head('carrow'));
    cast.watch('carrow', head('mbeki'));
    cast.watch('mbeki', new THREE.Vector3(across.x - 0.3, 0.8, across.z + 0.4));
    await pause(3.4);
    if (d.disposed) return;
    cast.watch('mbeki', null);
    await speak('mbeki', 'mbeki.home');
    if (d.disposed) return;
    await pause(0.8);
    ship.table.wall('names');
    void speak('orion', 'orion.names');
    const screen = new THREE.Vector3(-1.4, WALL_SCREEN.y, WALL_SCREEN.z);
    for (const who of ['mbeki', 'quill', 'carrow'] as const) cast.watch(who, screen);
    // The view goes round to it with theirs, and in a little, over a table with people at it.
    const from = d.pose();
    const to: Pose = { x: -10.75, z: 30.35, eye: 1.46, yaw: Math.atan2(-10.75 - screen.x, 30.35 - screen.z), pitch: 0.05 };
    await d.look(from, to, motion.reduced ? 0.6 : 5);
    // And closer, without leaving the table: all of them, and the names over them near enough to read.
    const { camera } = d.scene;
    const wide = camera.fov;
    const zoom = (fov: number) => {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    };
    const look = d.pose();
    await d.play(8.4, (k) => {
      if (motion.reduced) return;
      const e = k * k * (3 - 2 * k);
      zoom(THREE.MathUtils.lerp(wide, wide * 0.6, e));
      camera.rotation.x = THREE.MathUtils.lerp(look.pitch, look.pitch + 0.035, e);
    });
    if (d.disposed) return;
    // The last shot: the Wren at the relay, from outside; and then a room with nobody in it.
    await d.away('relay', () => {
      cast.hideAll();
      UIManager.clearCaption();
      ship.table.wall('dark');
      zoom(wide);
      // Nobody is there: nothing on the screen but the room.
      ship.story.showPads(() => false);
      d.takeControl();
      d.standAt({ x: RADIO_RACK.x + 2.35, z: RADIO_RACK.z + 0.35, eye: 1.55, yaw: Math.PI / 2, pitch: 0.02 });
    });
    if (d.disposed) return;
    await d.play(3.1, () => {});
    ship.comms.flicker();
    ShipSounds.ping();
    await d.play(2.7, () => {});
    if (!d.disposed) d.finish();
  }
}
