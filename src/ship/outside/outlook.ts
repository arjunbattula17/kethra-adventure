import * as THREE from 'three';
import { mulberry32 } from '../../core/rng';
import { PLACED_VERTEX, rockMaterial, rockTextures } from '../../galaxy/title/asteroids';
import { motion } from '../../motion';
import { EXTENT } from '../interior/shipLayout';
import { Fleet, Glow } from './hulks';
import { RockBatch, unitRock } from './rocks';

/**
 * What is outside the Wren's glass (DECISIONS D-64). Nothing but stars, until the player has seen where the
 * ship is: from then on the silent ships, dozens of them, turned toward a glow dead ahead of the bow. In the
 * run the debris field goes by instead, bow to stern, and at the last the sky goes white from astern.
 */
export type View = 'stars' | 'graveyard' | 'run';

/** Dead ahead: the ship was going to it as well. */
const AHEAD = new THREE.Vector3(0, 0.03, -1).normalize();
/** The middle of the ship, in plan. */
const MID = new THREE.Vector3((EXTENT.x0 + EXTENT.x1) / 2, 2, (EXTENT.z0 + EXTENT.z1) / 2);
/** Rocks in the run: how fast they come, from how far, and the way kept clear round the hull. */
const RUN = { rocks: 80, lowRocks: 52, speed: 74, ahead: 420, astern: 150, clear: 14, wide: 150, tall: 76 } as const;

const WHITE_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const WHITE_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform float uAmount;
  varying vec3 vDir;
  void main() {
    // From astern, and round.
    float near = normalize(vDir).z * 0.5 + 0.5;
    float a = smoothstep(1.02 - 1.5 * uAmount, 1.45 - 1.25 * uAmount, near);
    gl_FragColor = vec4(mix(vec3(0.6, 0.72, 0.86), vec3(1.0), a), a * min(1.0, uAmount * 1.6));
  }
`;

interface Coming {
  x: number;
  y: number;
  z: number;
  radius: number;
  spin: number;
  seed: number;
}

export class Outlook {
  /** What hangs in the sky, for the ship to draw it only while there is glass in sight (ShipInteriorScene.hung). */
  readonly hung = { object: new THREE.Group(), bearing: 0, reach: Math.PI };
  private readonly out = new THREE.Group();
  private fleet: Fleet | null = null;
  private glow: Glow | null = null;
  private batch: RockBatch | null = null;
  private model: THREE.BufferGeometry | null = null;
  private stone: THREE.ShaderMaterial | null = null;
  private white: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial> | null = null;
  private readonly rocks: Coming[] = [];
  private view: View = 'stars';
  private time = 0;
  private readonly rand = mulberry32(0xd21f);

  /** Builds all of it, for the room's warm-up to compile: in `sky`, which moves with the eye, so that what hangs there is put back where it is every frame. */
  async prepare(o: { sky: THREE.Object3D; low: boolean }): Promise<void> {
    const { hung, out } = this;
    hung.object.name = 'outside';
    this.fleet = new Fleet({ count: o.low ? 34 : 54, seed: 0x5e11, glow: AHEAD, near: 120, far: 400, size: [22, 88], tall: 0.26, clear: (p, size) => Math.hypot(p.x, p.z) > 95 + size * 0.5 && !(p.z < 0 && Math.abs(p.x) < 30 + size * 0.3) });
    const { shade } = this.fleet;
    shade.uHazeFar.value = 330;
    shade.uKeyDir.value.set(-0.5, 0.8, 0.35).normalize();
    shade.uKeyColor.value.setRGB(0.42, 0.5, 0.64);
    this.fleet.group.position.copy(MID);
    this.glow = new Glow(210);
    this.glow.mesh.position.copy(MID).addScaledVector(AHEAD, 430);
    out.add(this.fleet.group, this.glow.mesh);

    this.stone = rockMaterial(
      PLACED_VERTEX,
      {
        sunDir: new THREE.Vector3(0.35, 0.72, 0.6).normalize(),
        rimDir: new THREE.Vector3(-0.3, 0.2, 0.93).normalize(),
        bounceDir: new THREE.Vector3(0, -1, 0),
        bounceColor: new THREE.Color(0x24344a).multiplyScalar(0.3),
        rimGain: 0.8,
      },
      {},
      { value: 1 },
    );
    this.model = unitRock(o.low ? 2 : 3, 0x51, 'chunky', new THREE.Vector3(1.1, 0.9, 1));
    this.batch = new RockBatch(this.model, this.stone, o.low ? RUN.lowRocks : RUN.rocks);
    for (let i = 0; i < (o.low ? RUN.lowRocks : RUN.rocks); i++) {
      const rock: Coming = { x: 0, y: 0, z: 0, radius: 1, spin: 0, seed: this.rand() };
      this.send(rock, EXTENT.z0 - RUN.ahead + this.rand() * (RUN.ahead + RUN.astern + EXTENT.z1 - EXTENT.z0));
      this.rocks.push(rock);
    }
    out.add(this.batch.mesh);

    this.white = new THREE.Mesh(
      new THREE.SphereGeometry(470, 32, 16),
      new THREE.ShaderMaterial({ vertexShader: WHITE_VERTEX, fragmentShader: WHITE_FRAGMENT, uniforms: { uAmount: { value: 0 } }, side: THREE.BackSide, transparent: true, depthWrite: false }),
    );
    this.white.frustumCulled = false;
    this.white.renderOrder = 1;
    // It goes with the eye, as the sky does.
    hung.object.add(out, this.white);
    o.sky.add(hung.object);
    this.set(this.view);
    this.setWhite(0);
    await rockTextures().ready;
  }

  set(view: View): void {
    this.view = view;
    if (!this.fleet || !this.glow || !this.batch) return;
    this.fleet.group.visible = view === 'graveyard';
    this.glow.mesh.visible = view === 'graveyard';
    if (view !== 'run') {
      this.batch.begin();
      this.batch.end();
    }
  }

  /** The white sky: 0 for none of it, 1 for nothing else. */
  setWhite(k: number): void {
    if (!this.white) return;
    this.white.visible = k > 0.002;
    this.white.material.uniforms.uAmount.value = k;
  }

  /** Puts a rock on its way at `z`, off to one side or another: never where the ship is. */
  private send(rock: Coming, z: number): void {
    const { rand } = this;
    rock.radius = 1.4 + 9 * rand() ** 2.6;
    const halfWide = (EXTENT.x1 - EXTENT.x0) / 2 + RUN.clear + rock.radius;
    const halfTall = 9 + RUN.clear + rock.radius;
    do {
      rock.x = (rand() * 2 - 1) * RUN.wide;
      rock.y = (rand() * 2 - 1) * RUN.tall;
    } while (Math.abs(rock.x) < halfWide && Math.abs(rock.y) < halfTall);
    rock.x += MID.x;
    rock.y += MID.y;
    rock.z = z;
    rock.spin = (rand() - 0.5) * 1.4;
  }

  update(dt: number, camera: THREE.Camera): void {
    const { batch, fleet, glow, out } = this;
    if (!batch || !fleet || !glow) return;
    this.time += dt;
    // What is out there stays where it is while the sky it is in goes with the eye.
    camera.getWorldPosition(out.position).negate();
    if (this.view === 'graveyard') {
      // It comes and goes with the phrase it is repeating, but slowly, and never much.
      const beat = motion.reduced ? 0 : 0.12 * Math.sin(this.time * 0.8) + 0.05 * Math.sin(this.time * 2.3);
      glow.update(this.time, 0.86 + beat);
      return;
    }
    if (this.view !== 'run') return;
    const speed = RUN.speed * (motion.reduced ? 0.45 : 1);
    batch.begin();
    for (const rock of this.rocks) {
      rock.z += speed * dt;
      if (rock.z > EXTENT.z1 + RUN.astern) this.send(rock, EXTENT.z0 - RUN.ahead - this.rand() * 40);
      batch.add(rock.x, rock.y, rock.z, rock.radius, this.time * rock.spin + rock.seed * 6, rock.seed);
    }
    batch.end();
  }

  dispose(): void {
    this.hung.object.removeFromParent();
    this.fleet?.dispose();
    this.glow?.dispose();
    this.batch?.dispose();
    this.model?.dispose();
    this.stone?.dispose();
    this.white?.geometry.dispose();
    this.white?.material.dispose();
  }
}
