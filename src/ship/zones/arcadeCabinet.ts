import * as THREE from 'three';
import { ARCADE } from '../interior/shipLayout';
import { block, box3, metricBox, pipe, stencil } from '../interior/zoneKit';
import type { ZoneBuild } from '../interior/zoneKit';
import { RAYCAST_ONLY_LAYER } from '../../player/InteractionSystem';
import { PAINT_CONTEXT } from '../../core/paintCanvas';
import { SCREEN_W, SCREEN_H } from '../../arcade/screenSpec';
import { t } from '../../content/strings';

/**
 * OFF-WATCH, the crew's recreation cabinet (DECISIONS D-55), in the Commons' cafeteria against the
 * starboard wall. About 1.96 m tall on its plinth, 0.75 m wide and 0.84 m deep at the control deck,
 * the screen's middle 1.45 m off the deck (the player's eye is at 1.7 m).
 *
 * Built in its own frame, facing +Z, then turned to face into the room. The body is one extrusion of
 * the cabinet's side profile in the zones' dark steel, so it merges with the Commons' own dark steel;
 * the side panels, the niche and the plinth are kit materials too. What is new: the cyan strips, the
 * screen and its glass, the marquee and the buttons' plastic, all compiled with the ship. None of it
 * is a light: the strips glow by emissive and the existing glow pass.
 *
 * The screen is a live canvas texture (480 x 300, see arcade/screenSpec.ts): the attract mode draws on
 * it, and so does the arcade itself while the camera moves in and out (arcade/session).
 */
export interface ArcadeCabinet {
  /** The 480 x 300 canvas the screen shows. */
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  screen: THREE.Mesh;
  /** The glass's middle, its outward normal and its up, in the world; and its size in metres. */
  screenCentre: THREE.Vector3;
  screenNormal: THREE.Vector3;
  screenUp: THREE.Vector3;
  screenSize: { w: number; h: number };
  /** What the crosshair finds: the screen and the control deck. */
  target: THREE.Object3D;
  /** Where the cabinet stands, for its hum. */
  position: THREE.Vector3;
  /** 0 dark (the blackout) to 1 lit. */
  setPower(k: number): void;
}

/** The body's side profile, (depth forward, height), from the plinth's top round to the back. */
const PROFILE: [number, number][] = [
  [-0.4, 0.06],
  [0.2, 0.06],
  [0.2, 0.92],
  [0.44, 0.98],
  [0.44, 1.04],
  [0.15, 1.1],
  [0.13, 1.13],
  [0.06, 1.76],
  [0.2, 1.78],
  [0.2, 1.96],
  [-0.4, 1.96],
];
const WIDTH = 0.75;
/** The screen face: from (0.13, 1.13) up and back to (0.06, 1.76). */
const FACE = { z0: 0.13, y0: 1.13, z1: 0.06, y1: 1.76 } as const;
const TILT = Math.atan2(FACE.z0 - FACE.z1, FACE.y1 - FACE.y0);
const SCREEN = { w: 0.56, h: 0.35, y: 1.45 } as const;
/** The control deck's top, from its back (0.15, 1.10) down to its front lip (0.44, 1.04). */
const DECK = { z0: 0.15, y0: 1.1, z1: 0.44, y1: 1.04 } as const;
const DECK_SLOPE = Math.atan2(DECK.y0 - DECK.y1, DECK.z1 - DECK.z0);

function profileShape(scale = 1): THREE.Shape {
  const s = new THREE.Shape();
  PROFILE.forEach(([z, y], i) => {
    const sz = z * scale;
    const sy = 1.01 + (y - 1.01) * scale;
    if (i === 0) s.moveTo(sz, sy);
    else s.lineTo(sz, sy);
  });
  s.closePath();
  return s;
}

/** The profile extruded `width` across, centred on x = 0, with chamfered edges; uvs in metres over 4. */
function extrudeProfile(width: number, bevel: number, scale = 1): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(profileShape(scale), { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, steps: 1 });
  geo.translate(0, 0, -(width - bevel * 2) / 2);
  geo.rotateY(-Math.PI / 2);
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4, uv.getY(i) / 4);
  return geo;
}

/** A point on the screen face: `s` metres up it from the screen's middle, `d` out of it. */
function onFace(x: number, s: number, d: number): THREE.Vector3 {
  const k = (SCREEN.y - FACE.y0) / (FACE.y1 - FACE.y0);
  const cz = FACE.z0 + (FACE.z1 - FACE.z0) * k;
  const up = new THREE.Vector3(0, Math.cos(TILT), -Math.sin(TILT));
  const out = new THREE.Vector3(0, Math.sin(TILT), Math.cos(TILT));
  // The body's chamfer stands 8 mm proud of the profile: everything on the face starts there.
  return new THREE.Vector3(x, SCREEN.y, cz).addScaledVector(up, s).addScaledVector(out, d + 0.009);
}

/** A point on the control deck's top: `a` metres from its back edge towards the player, `d` above it. */
function onDeck(x: number, a: number, d: number): THREE.Vector3 {
  const along = new THREE.Vector3(0, -Math.sin(DECK_SLOPE), Math.cos(DECK_SLOPE));
  const up = new THREE.Vector3(0, Math.cos(DECK_SLOPE), Math.sin(DECK_SLOPE));
  return new THREE.Vector3(x, DECK.y0, DECK.z0).addScaledVector(along, a).addScaledVector(up, d);
}

function paintMarquee(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#041016';
  g.fillRect(0, 0, w, h);
  const glow = g.createLinearGradient(0, 0, 0, h);
  glow.addColorStop(0, 'rgba(47,230,255,0.10)');
  glow.addColorStop(0.5, 'rgba(47,230,255,0.22)');
  glow.addColorStop(1, 'rgba(47,230,255,0.08)');
  g.fillStyle = glow;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#2fe6ff';
  g.lineWidth = 4;
  g.strokeRect(10, 10, w - 20, h - 20);
  // Three bars either side of the name, as a ship's own signs carry them.
  g.fillStyle = '#2fe6ff';
  for (let i = 0; i < 3; i++) {
    g.fillRect(34, 50 + i * 16, 90 - i * 18, 7);
    g.fillRect(w - 124 + i * 18, 50 + i * 16, 90 - i * 18, 7);
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 96px Rajdhani, sans-serif';
  g.shadowColor = '#2fe6ff';
  g.shadowBlur = 10;
  g.fillStyle = '#c9fbff';
  g.fillText(t('arcade.marquee'), w / 2, h * 0.44);
  g.shadowBlur = 0;
  // Stencil cuts: the bridges a sprayed sign keeps across its letters.
  g.fillStyle = '#062029';
  for (const y of [h * 0.44 - 2]) g.fillRect(150, y, w - 300, 4);
  g.font = '600 30px Rajdhani, sans-serif';
  g.fillStyle = '#7fe9f7';
  g.fillText(t('arcade.marquee.sub'), w / 2, h * 0.8);
}

function paintDeck(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.fillStyle = '#1b2025';
  g.fillRect(0, 0, w, h);
  // Worn paint where hands rest: the stick on the left, the buttons on the right, the front edge.
  const wear = (cx: number, cy: number, rx: number, ry: number, a: number) => {
    const grd = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(rx, ry));
    grd.addColorStop(0, `rgba(120,128,134,${a})`);
    grd.addColorStop(1, 'rgba(120,128,134,0)');
    g.fillStyle = grd;
    g.save();
    g.translate(cx, cy);
    g.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    g.translate(-cx, -cy);
    g.fillRect(cx - Math.max(rx, ry), cy - Math.max(rx, ry), Math.max(rx, ry) * 2, Math.max(rx, ry) * 2);
    g.restore();
  };
  wear(w * 0.23, h * 0.55, 90, 60, 0.45);
  wear(w * 0.66, h * 0.5, 130, 60, 0.35);
  wear(w * 0.5, h * 0.95, w * 0.45, 22, 0.4);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.strokeStyle = 'rgba(150,158,164,0.25)';
  g.lineWidth = 1;
  for (let i = 0; i < 70; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rnd() - 0.5) * 30, y + (rnd() - 0.5) * 8);
    g.stroke();
  }
  // A thin cyan line along the deck's back edge, printed, not lit, and 1P beside the start button.
  g.fillStyle = '#2a7f8f';
  g.fillRect(0, 4, w, 3);
  g.fillStyle = 'rgba(214,208,196,0.75)';
  g.font = 'bold 22px Rajdhani, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('1P', w * 0.885, h * 0.36);
}

function colouredCylinder(r: number, h: number, colour: number, sides = 16): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(r, r, h, sides).toNonIndexed();
  const c = new THREE.Color(colour);
  const n = geo.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(col, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.deleteAttribute('uv');
  return geo;
}

function colouredSphere(r: number, colour: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(r, 16, 10).toNonIndexed();
  const c = new THREE.Color(colour);
  const n = geo.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(col, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.deleteAttribute('uv');
  return geo;
}

/** Geometry placed on the deck: tipped to its slope at (x, a), raised `lift` above it. */
function onDeckGeo(geo: THREE.BufferGeometry, x: number, a: number, lift: number): THREE.BufferGeometry {
  const m = new THREE.Matrix4().makeRotationX(DECK_SLOPE);
  const p = onDeck(x, a, lift);
  m.setPosition(p);
  return geo.applyMatrix4(m);
}

export function buildArcadeCabinet(z: ZoneBuild): ArcadeCabinet {
  const { kit, colliders } = z;
  const { m, dark } = kit;
  const cab = new THREE.Group();
  cab.name = 'arcade-cabinet';
  cab.position.set(ARCADE.x, 0, ARCADE.z);
  cab.rotation.y = ARCADE.yaw;
  z.group.add(cab);

  // The materials only this cabinet has. Each glows by itself, so the ship's power stages leave it
  // alone (ownLight) and the cabinet powers on by setPower.
  const cyan = new THREE.MeshStandardMaterial({ color: 0x0b1d22, emissive: 0x2fe6ff, emissiveIntensity: 0, roughness: 0.4, metalness: 0.1 });
  const plastic = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.05 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xbfe9ff, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.07, depthWrite: false });
  kit.animated.add(cyan);
  kit.ownLight.add(cyan);

  // The plinth, bolted to the deck.
  block(cab, metricBox(0.92, 0.06, 0.96, [1, 1]), m.rail, 0, 0.03, 0.02);
  for (const [x, zz] of [[-0.41, -0.41], [0.41, -0.41], [-0.41, 0.45], [0.41, 0.45]]) block(cab, new THREE.CylinderGeometry(0.018, 0.018, 0.016, 8), m.rail, x, 0.066, zz);

  // The body, its two side panels (slightly proud of it, chamfered), and the strips along their front edges.
  block(cab, extrudeProfile(WIDTH - 0.04, 0.008), dark, 0, 0, 0);
  for (const side of [-1, 1]) {
    block(cab, extrudeProfile(0.022, 0.004, 1.012), m.recess, side * (WIDTH / 2 - 0.009), 0, 0);
    // Front edge, bottom to top, with the marquee's.
    for (let i = 1; i < PROFILE.length - 2; i++) {
      const [z0, y0] = PROFILE[i];
      const [z1, y1] = PROFILE[i + 1];
      const len = Math.hypot(z1 - z0, y1 - y0);
      const strip = block(cab, new THREE.BoxGeometry(0.008, len + 0.006, 0.012), cyan, side * (WIDTH / 2 + 0.004), (y0 + y1) / 2, (z0 + z1) / 2 - 0.012);
      strip.rotation.x = -Math.atan2(z1 - z0, y1 - y0);
      strip.castShadow = false;
    }
  }
  // Screw heads round each side panel's edge, in the rail steel (they batch with it: no draw of their own).
  for (const side of [-1, 1]) {
    for (const [zz, y] of [[-0.36, 0.12], [0.16, 0.12], [-0.36, 0.9], [0.16, 0.88], [-0.36, 1.9], [0.15, 1.9], [0.38, 1.02], [-0.36, 1.4], [0.04, 1.5], [-0.12, 0.5]]) {
      block(cab, new THREE.CylinderGeometry(0.008, 0.008, 0.006, 8).rotateZ(Math.PI / 2), m.rail, side * (WIDTH / 2 + 0.006), y, zz).castShadow = false;
    }
  }

  // The kick plate: dark steel with hazard stripes, scuffed by boots.
  block(cab, metricBox(WIDTH - 0.06, 0.16, 0.012, [1, 1]), m.recess, 0, 0.15, 0.206);
  const hazard = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH - 0.08, 0.13), kit.hazard);
  hazard.position.set(0, 0.15, 0.2135);
  hazard.receiveShadow = true;
  cab.add(hazard);

  // The service door under the deck, and the crew-ID reader where a coin slot would be.
  block(cab, metricBox(0.44, 0.42, 0.01, [1, 1]), m.recess, -0.08, 0.55, 0.205);
  block(cab, new THREE.BoxGeometry(0.03, 0.06, 0.012), m.rail, 0.1, 0.55, 0.212);
  block(cab, metricBox(0.15, 0.22, 0.03, [1, 1]), m.rail, 0.235, 0.62, 0.215);
  block(cab, new THREE.BoxGeometry(0.11, 0.008, 0.006), dark, 0.235, 0.66, 0.232);
  // The reader's status lamp: lit with the strips, in their cyan.
  const lamp = block(cab, new THREE.BoxGeometry(0.018, 0.018, 0.008), cyan, 0.235, 0.7, 0.232);
  lamp.castShadow = false;
  const idLabel = stencil(cab, t('arcade.cardReader'), 0.13, 0.235, 0.555, 0.2315, 0, 0.9);
  idLabel.castShadow = false;

  // The control deck: a worn plate over the body's own deck, a stick, four buttons and a 1P start.
  const deckLen = Math.hypot(DECK.z1 - DECK.z0, DECK.y1 - DECK.y0);
  const deckCanvas = document.createElement('canvas');
  deckCanvas.width = 512;
  deckCanvas.height = 192;
  paintDeck(deckCanvas.getContext('2d', PAINT_CONTEXT)!, 512, 192);
  const deckMap = new THREE.CanvasTexture(deckCanvas);
  deckMap.colorSpace = THREE.SRGBColorSpace;
  const deckPlate = new THREE.Mesh(new THREE.BoxGeometry(WIDTH - 0.05, 0.006, deckLen - 0.02), new THREE.MeshStandardMaterial({ map: deckMap, roughness: 0.6, metalness: 0.35 }));
  deckPlate.position.copy(onDeck(0, deckLen / 2, 0.003));
  deckPlate.rotation.x = DECK_SLOPE;
  deckPlate.receiveShadow = true;
  cab.add(deckPlate);

  const stick = [
    onDeckGeo(colouredCylinder(0.04, 0.01, 0x15191c, 20), -0.19, 0.14, 0.005),
    onDeckGeo(colouredCylinder(0.007, 0.075, 0x2b3035, 10), -0.19, 0.14, 0.045),
    onDeckGeo(colouredSphere(0.022, 0xc81e1e), -0.19, 0.14, 0.09),
  ];
  const joystick = new THREE.Mesh(mergeAll(stick), plastic);
  joystick.name = 'arcade-joystick';
  joystick.castShadow = true;
  cab.add(joystick);
  kit.noMerge.add(joystick);

  const buttons: THREE.BufferGeometry[] = [];
  const layout: [number, number, number][] = [
    [0.02, 0.1, 0xd42a2a],
    [0.1, 0.085, 0x2a6cd4],
    [0.18, 0.1, 0x2a6cd4],
    [0.06, 0.17, 0x2a6cd4],
  ];
  for (const [x, a, colour] of layout) {
    buttons.push(onDeckGeo(colouredCylinder(0.024, 0.008, 0x101315, 18), x, a, 0.004));
    buttons.push(onDeckGeo(colouredCylinder(0.018, 0.014, colour, 18), x, a, 0.01));
  }
  buttons.push(onDeckGeo(colouredCylinder(0.011, 0.01, 0xe8e8e8, 12), 0.27, 0.05, 0.006));
  const buttonMesh = new THREE.Mesh(mergeAll(buttons), plastic);
  buttonMesh.name = 'arcade-buttons';
  buttonMesh.castShadow = true;
  cab.add(buttonMesh);
  kit.noMerge.add(buttonMesh);
  // From across the room the stick, the buttons and the glass are a few pixels, and a draw call each.
  const eye = new THREE.Vector3();
  const own = new THREE.Vector3();
  const near = (camera: THREE.Camera) => (joystick.visible = buttonMesh.visible = pane.visible = eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(own.setFromMatrixPosition(cab.matrixWorld)) < 8);

  // The screen: its bezel, the strip round it, the picture and the glass in front.
  const bez = (w: number, h: number, x: number, s: number) => {
    const b = block(cab, new THREE.BoxGeometry(w, h, 0.03), dark, 0, 0, 0);
    b.position.copy(onFace(x, s, 0.015));
    b.rotation.x = -TILT;
  };
  bez(0.66, 0.06, 0, SCREEN.h / 2 + 0.03);
  bez(0.66, 0.06, 0, -SCREEN.h / 2 - 0.03);
  bez(0.05, SCREEN.h, -SCREEN.w / 2 - 0.025, 0);
  bez(0.05, SCREEN.h, SCREEN.w / 2 + 0.025, 0);
  const line = (w: number, h: number, x: number, s: number) => {
    const b = block(cab, new THREE.BoxGeometry(w, h, 0.004), cyan, 0, 0, 0);
    b.position.copy(onFace(x, s, 0.031));
    b.rotation.x = -TILT;
    b.castShadow = false;
  };
  line(0.6, 0.006, 0, SCREEN.h / 2 + 0.012);
  line(0.6, 0.006, 0, -SCREEN.h / 2 - 0.012);
  line(0.006, SCREEN.h + 0.03, -SCREEN.w / 2 - 0.012, 0);
  line(0.006, SCREEN.h + 0.03, SCREEN.w / 2 + 0.012, 0);

  const canvas = document.createElement('canvas');
  canvas.width = SCREEN_W;
  canvas.height = SCREEN_H;
  const g = canvas.getContext('2d', PAINT_CONTEXT)!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, SCREEN_W, SCREEN_H);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  const screenMat = new THREE.MeshBasicMaterial({ map: texture, color: 0x000000 });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), screenMat);
  screen.name = 'arcade-screen';
  screen.position.copy(onFace(0, 0, 0.004));
  screen.rotation.x = -TILT;
  screen.onBeforeRender = (_r, _s, camera) => void near(camera);
  cab.add(screen);
  kit.noMerge.add(screen);
  kit.animated.add(screenMat);
  kit.ownLight.add(screenMat);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w + 0.02, SCREEN.h + 0.02), glass);
  pane.position.copy(onFace(0, 0, 0.012));
  pane.rotation.x = -TILT;
  pane.renderOrder = 2;
  cab.add(pane);
  kit.noMerge.add(pane);

  // The marquee: OFF-WATCH, lit from behind.
  const mq = document.createElement('canvas');
  mq.width = 1024;
  mq.height = 224;
  paintMarquee(mq.getContext('2d', PAINT_CONTEXT)!, mq.width, mq.height);
  const mqMap = new THREE.CanvasTexture(mq);
  mqMap.colorSpace = THREE.SRGBColorSpace;
  const marqueeMat = new THREE.MeshStandardMaterial({ map: mqMap, emissiveMap: mqMap, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.3, metalness: 0 });
  kit.animated.add(marqueeMat);
  kit.ownLight.add(marqueeMat);
  const marquee = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH - 0.05, 0.16), marqueeMat);
  marquee.position.set(0, 1.87, 0.2105);
  cab.add(marquee);
  kit.noMerge.add(marquee);

  // The maker's stencil on the side that faces aft along the wall.
  const ark = stencil(cab, t('arcade.maker'), 0.3, WIDTH / 2 + 0.013, 0.42, -0.08, Math.PI / 2, 0.75);
  ark.castShadow = false;

  // Built into the ship: a niche of two pilasters and a header round it, the wall behind dark
  // recessed plate, and the power conduit from the cabinet's back up into the header.
  const back = -0.45;
  block(cab, metricBox(1.12, 2.32, 0.02, [1, 1]), m.recess, 0, 1.16, back + 0.01);
  for (const side of [-1, 1]) block(cab, metricBox(0.12, 2.4, 0.26, [1, 1]), m.panel, side * 0.62, 1.2, back + 0.13);
  block(cab, metricBox(1.36, 0.14, 0.3, [1, 1]), m.panel, 0, 2.47, back + 0.15);
  block(cab, new THREE.BoxGeometry(1.3, 0.02, 0.02), m.rail, 0, 2.39, back + 0.29);
  pipe(cab, m.rail, new THREE.Vector3(0.22, 1.96, -0.3), new THREE.Vector3(0.22, 2.4, -0.3), 0.022);
  block(cab, metricBox(0.1, 0.1, 0.1, [1, 1]), m.rail, 0.22, 1.99, -0.3);
  pipe(cab, m.rail, new THREE.Vector3(-0.28, 0.08, -0.38), new THREE.Vector3(-0.28, 0.08, back), 0.018);

  // What a player cannot walk into: the cabinet on its plinth, and the niche's pilasters.
  cab.updateMatrixWorld(true);
  const world = (x: number, y: number, zz: number) => new THREE.Vector3(x, y, zz).applyMatrix4(cab.matrixWorld);
  const pushBox = (x0: number, z0: number, x1: number, z1: number, h: number) => {
    const a = world(x0, 0, z0);
    const b = world(x1, h, z1);
    colliders.push(box3(a.x, 0, a.z, b.x, h, b.z));
  };
  pushBox(-0.46, back, 0.46, 0.5, 2.0);
  pushBox(-0.69, back, -0.55, back + 0.26, 2.5);
  pushBox(0.55, back, 0.69, back + 0.26, 2.5);

  // The crosshair's targets: the screen with its bezel, and the control deck.
  const target = new THREE.Group();
  target.name = 'arcade-target';
  target.position.copy(onFace(0, 0, 0.02));
  cab.add(target);
  const aimScreen = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.06), new THREE.MeshBasicMaterial({ visible: false }));
  aimScreen.rotation.x = -TILT;
  aimScreen.layers.set(RAYCAST_ONLY_LAYER);
  target.add(aimScreen);
  const aimDeck = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, deckLen + 0.04), new THREE.MeshBasicMaterial({ visible: false }));
  aimDeck.position.copy(onDeck(0, deckLen / 2, 0.03)).sub(target.position);
  aimDeck.rotation.x = DECK_SLOPE;
  aimDeck.layers.set(RAYCAST_ONLY_LAYER);
  target.add(aimDeck);
  for (const o of [target, aimScreen, aimDeck]) kit.noMerge.add(o);

  cab.updateMatrixWorld(true);
  const screenCentre = screen.getWorldPosition(new THREE.Vector3());
  const q = screen.getWorldQuaternion(new THREE.Quaternion());
  const screenNormal = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
  const screenUp = new THREE.Vector3(0, 1, 0).applyQuaternion(q);

  let shown = -1;
  return {
    canvas,
    texture,
    screen,
    screenCentre,
    screenNormal,
    screenUp,
    screenSize: { w: SCREEN.w, h: SCREEN.h },
    target,
    position: world(0, 1.2, 0),
    setPower(k) {
      const p = Math.max(0, Math.min(1, k));
      if (p === shown) return;
      shown = p;
      cyan.emissiveIntensity = 1.9 * p;
      marqueeMat.emissiveIntensity = 0.85 * p;
      screenMat.color.setScalar(0.92 * p);
    },
  };
}

function mergeAll(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  // Same attributes in every part (position, normal, color): a straight concatenation.
  let count = 0;
  for (const p of parts) count += p.getAttribute('position').count;
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const arr = new Float32Array(count * 3);
    let at = 0;
    for (const p of parts) {
      const a = p.getAttribute(name) as THREE.BufferAttribute;
      arr.set(a.array as Float32Array, at);
      at += a.count * 3;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, 3));
  }
  for (const p of parts) p.dispose();
  out.computeBoundingSphere();
  return out;
}
