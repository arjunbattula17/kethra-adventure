import * as THREE from 'three';
import { damp } from '../../motion';
import { NAV_SCREEN } from '../interior/console';
import { INK } from './world';

/**
 * Belt Run's instrument layer: the shield bars, the distance to Kethra, the course track, the one
 * line of keys, and the messages. It is drawn inside the game's own picture (a group fixed in
 * front of the chase camera), so it is on the console's screen with everything else, under the
 * same glass.
 *
 * Laid out on a 1280 x 580 board (the screen's shape), y down, like a page. The top of the screen
 * is behind a rail (NAV_SCREEN.hiddenTop), so nothing is placed above TOP. Text is painted to small
 * canvases only when it changes; everything that moves (bars, track, fades) is a plain coloured
 * quad eased toward its target every frame, so nothing here is uploaded per frame.
 */

const W = 1280;
const H = 580;
/** The first row of the board that can be seen, with a little clearance under the rail. */
const TOP = Math.round(H * NAV_SCREEN.hiddenTop) + 8;
const DISPLAY = '"Rajdhani", "Atkinson Hyperlegible", sans-serif';
const BODY = '"Atkinson Hyperlegible", sans-serif';
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
const CYAN = hex(INK.cyan);
const PALE = hex(INK.pale);
const AMBER = hex(INK.amber);

export type Tone = 'info' | 'warn' | 'good';
const TONE: Record<Tone, number> = { info: INK.pale, warn: INK.alarm, good: INK.grove };

/** The course track along the bottom, in board pixels. */
const TRACK = { x0: 190, x1: 1090, y: 552 };
/** The screen's side edges sit behind the bank's uprights: nothing is placed outside this margin. */
const SIDE = 72;
const BAR = { x: SIDE, y: TOP + 42, w: 58, h: 10, gap: 8 };
/** The messages' plate. */
const BANNER = { x: (W - 1000) / 2, y: TOP + 92, w: 1000, h: 150 };
/** The one line the keys and the notes share: bottom left, clear of the ship, Kethra and the lane's vanishing point. */
const LINE = { x: SIDE, y: 494, w: 620, h: 40 };
const GAUGE = { x: (W - 320) / 2, y: BANNER.y + BANNER.h + 4, w: 320 };
/** How many rocks can carry a flag at once (Insight). */
const FLAGS = 5;

interface Plate {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  /** Board pixels. */
  w: number;
  h: number;
}

export class BeltHud {
  /** Add this to the chase camera. */
  readonly group = new THREE.Group();
  private readonly board = new THREE.Group();
  /** Canvas pixels per board pixel: the picture's real width over 1280. */
  private readonly scale: number;
  private readonly unit = new THREE.PlaneGeometry(1, 1);
  private readonly owned: { dispose(): void }[] = [this.unit];

  private readonly bars: { mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; level: number; on: boolean; lostAt: number }[] = [];
  private readonly number: Plate;
  private shownTenths = -1;
  private readonly fill: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly marker: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private progress = 0;
  private progressGoal = 0;
  private readonly banner: Plate;
  private bannerOn = 0;
  private bannerGoal = 0;
  private readonly note: Plate;
  private noteOn = 0;
  private noteGoal = 0;
  private noteText = '';
  private readonly keys: Plate;
  private keysOn = 0;
  private keysGoal = 0;
  private readonly gauge: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly gaugeFill: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly scan: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly flash: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private flashK = 0;
  private readonly dim: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly frame: Plate;
  private frameOn = 0;
  private frameGoal = 0;
  private readonly ring: THREE.LineLoop<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private readonly ringLabel: Plate;
  private readonly flags: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  private time = 0;

  /**
   * `pictureWidth` is the picture's width in real pixels; `fov` and `aspect` are the chase camera's,
   * which the board is sized to fill exactly, one unit in front of it.
   */
  constructor(pictureWidth: number, fov: number, aspect: number, labels: { shields: string; kethra: string; wren: string; unit: string; keys: [string, string][] }) {
    this.scale = pictureWidth / W;
    const tan = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    this.group.position.z = -1;
    this.group.scale.set(tan * aspect, tan, 1);
    // The board: pixels, origin at the bottom left (place() turns a page position into this).
    this.board.position.set(-1, -1, 0);
    this.board.scale.set(2 / W, 2 / H, 1);
    this.group.add(this.board);

    this.dim = this.quad(0x000000, 0, 0, W, H, 1);
    this.flash = this.plateMesh(this.paintFlash(), 0, 0, W, H);
    this.flash.material.opacity = 0;

    this.frame = this.plate(0, 0, W, H);
    this.paintFrame(labels);
    this.frame.mesh.material.opacity = 0;

    for (let i = 0; i < 3; i++) {
      const mesh = this.quad(INK.cyan, BAR.x + i * (BAR.w + BAR.gap), BAR.y, BAR.w, BAR.h, 0);
      this.bars.push({ mesh, level: 1, on: true, lostAt: -9 });
    }
    this.number = this.plate(W - SIDE - 62 - 190, TOP + 34, 190, 46);

    this.fill = this.quad(INK.cyan, TRACK.x0, TRACK.y - 1.5, 1, 3, 0);
    this.marker = this.quad(INK.pale, TRACK.x0, TRACK.y, 11, 11, 0);
    this.marker.rotation.z = Math.PI / 4;

    this.keys = this.plate(LINE.x, LINE.y, LINE.w, LINE.h);
    this.paintKeys(labels.keys);
    this.keys.mesh.material.opacity = 0;

    this.note = this.plate(LINE.x, LINE.y, LINE.w, LINE.h);
    this.note.mesh.material.opacity = 0;
    this.banner = this.plate(BANNER.x, BANNER.y, BANNER.w, BANNER.h);
    this.banner.mesh.material.opacity = 0;
    this.gauge = this.quad(INK.cyan, GAUGE.x, GAUGE.y + 2, GAUGE.w, 2, 0);
    this.gaugeFill = this.quad(INK.pale, GAUGE.x, GAUGE.y, 1, 6, 0);
    const flag = this.paintFlag();
    for (let i = 0; i < FLAGS; i++) {
      const mesh = this.plateMesh(flag, 0, 0, 1, 1);
      mesh.material.opacity = 0;
      this.flags.push(mesh);
    }
    this.scan = this.quad(INK.cyan, 0, 0, W, 3, 0);
    this.scan.material.blending = THREE.AdditiveBlending;

    const circle: number[] = [];
    for (let i = 0; i < 64; i++) circle.push(Math.cos((i / 64) * Math.PI * 2), Math.sin((i / 64) * Math.PI * 2), 0);
    const ringGeo = new THREE.BufferGeometry();
    ringGeo.setAttribute('position', new THREE.Float32BufferAttribute(circle, 3));
    this.ring = new THREE.LineLoop(ringGeo, new THREE.LineBasicMaterial({ color: INK.grove, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
    this.ring.renderOrder = 20;
    this.ring.frustumCulled = false;
    this.board.add(this.ring);
    this.owned.push(ringGeo, this.ring.material);
    this.ringLabel = this.plate(0, 0, 120, 22);
    this.text(this.ringLabel, labels.kethra.toUpperCase(), { size: 14, font: BODY, weight: 'bold', colour: hex(INK.grove), spacing: 2.5, align: 'left' });
    this.ringLabel.mesh.material.opacity = 0;

    // The console's pane shows the picture through the picture's own alpha, and the scene leaves
    // that at whatever its clears and its additive glows made it. Drawn last, this writes no colour
    // and sets every pixel's alpha to one, so the picture is solid on the screen.
    const seal = this.quad(0x000000, 0, 0, W, H, 1);
    seal.material.blending = THREE.CustomBlending;
    seal.material.blendSrc = THREE.ZeroFactor;
    seal.material.blendDst = THREE.OneFactor;
    seal.material.blendSrcAlpha = THREE.OneFactor;
    seal.material.blendDstAlpha = THREE.ZeroFactor;
    seal.renderOrder = 1000;
  }

  // ------------------------------------------------------------------ building blocks

  /** A flat coloured quad at a page position (x, y from the top left). */
  private quad(colour: number, x: number, y: number, w: number, h: number, opacity: number): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
    const material = new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthTest: false, depthWrite: false, fog: false });
    const mesh = new THREE.Mesh(this.unit, material);
    mesh.renderOrder = 20;
    mesh.frustumCulled = false;
    this.place(mesh, x, y, w, h);
    this.board.add(mesh);
    this.owned.push(material);
    return mesh;
  }

  private place(mesh: THREE.Object3D, x: number, y: number, w: number, h: number): void {
    mesh.position.set(x + w / 2, H - (y + h / 2), 0);
    mesh.scale.set(w, h, 1);
  }

  private plateMesh(texture: THREE.Texture, x: number, y: number, w: number, h: number): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
    const mesh = this.quad(0xffffff, x, y, w, h, 1);
    mesh.material.map = texture;
    this.owned.push(texture);
    return mesh;
  }

  /** A canvas of `w` x `h` board pixels, drawn at the picture's own resolution. */
  private plate(x: number, y: number, w: number, h: number): Plate {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(w * this.scale);
    canvas.height = Math.ceil(h * this.scale);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(this.scale, this.scale);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    return { mesh: this.plateMesh(texture, x, y, w, h), canvas, ctx, texture, w, h };
  }

  /** One line of text on a plate, replacing what was there. */
  private text(plate: Plate, line: string, o: { size: number; font: string; weight: string; colour: string; spacing: number; align: 'left' | 'center' | 'right'; y?: number; keep?: boolean }): void {
    const { ctx } = plate;
    if (!o.keep) ctx.clearRect(0, 0, plate.w, plate.h);
    ctx.font = `${o.weight} ${o.size}px ${o.font}`;
    ctx.fillStyle = o.colour;
    ctx.textBaseline = 'middle';
    ctx.textAlign = o.align;
    // Tracking, where the browser's canvas has it; without, the text is only a little tighter.
    if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${o.spacing}px`;
    const x = o.align === 'left' ? 0 : o.align === 'right' ? plate.w : plate.w / 2 + o.spacing / 2;
    ctx.fillText(line, x, o.y ?? plate.h / 2);
    plate.texture.needsUpdate = true;
  }

  /** The fixed parts: corner brackets, labels, the course track with a tick per day of the trip. */
  private paintFrame(labels: { shields: string; kethra: string; wren: string; unit: string }): void {
    const { ctx } = this.frame;
    ctx.strokeStyle = CYAN;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2;
    const inset = SIDE - 20;
    const arm = 26;
    for (const [x, y, sx, sy] of [[inset, TOP, 1, 1], [W - inset, TOP, -1, 1], [inset, H - 14, 1, -1], [W - inset, H - 14, -1, -1]] as const) {
      ctx.beginPath();
      ctx.moveTo(x + sx * arm, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + sy * arm);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    const label = (s: string, x: number, y: number, align: CanvasTextAlign) => {
      ctx.font = `bold 14px ${BODY}`;
      ctx.fillStyle = AMBER;
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '2.5px';
      ctx.fillText(s.toUpperCase(), x, y);
    };
    label(labels.shields, BAR.x, TOP + 26, 'left');
    label(labels.kethra, W - SIDE, TOP + 26, 'right');
    ctx.font = `bold 13px ${BODY}`;
    ctx.fillStyle = PALE;
    ctx.globalAlpha = 0.75;
    ctx.textAlign = 'right';
    ctx.fillText(labels.unit.toUpperCase(), W - SIDE, TOP + 62);
    ctx.globalAlpha = 1;
    // Empty sockets under the shield bars, so a lost shield leaves its place showing.
    ctx.strokeStyle = CYAN;
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) ctx.strokeRect(BAR.x + i * (BAR.w + BAR.gap) + 0.5, BAR.y + 0.5, BAR.w - 1, BAR.h - 1);

    // The course track: the Wren on the left, Kethra on the right, a tick for each day between.
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    ctx.moveTo(TRACK.x0, TRACK.y + 0.5);
    ctx.lineTo(TRACK.x1, TRACK.y + 0.5);
    for (let day = 0; day <= 6; day++) {
      const x = Math.round(TRACK.x0 + ((TRACK.x1 - TRACK.x0) * day) / 6) + 0.5;
      ctx.moveTo(x, TRACK.y - 5);
      ctx.lineTo(x, TRACK.y + 6);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    label(labels.wren, TRACK.x0 - 16, TRACK.y, 'right');
    label(labels.kethra, TRACK.x1 + 16, TRACK.y, 'left');
    this.frame.texture.needsUpdate = true;
  }

  /** The one line of keys: a keycap group, then what it does, twice. */
  private paintKeys(keys: [string, string][]): void {
    const { ctx } = this.keys;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const cap = (s: string, x: number) => {
      ctx.font = `bold 15px ${BODY}`;
      const w = ctx.measureText(s).width + 18;
      ctx.strokeStyle = CYAN;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 0.5, 6.5, w, 27);
      ctx.globalAlpha = 1;
      ctx.fillStyle = PALE;
      ctx.fillText(s, x + 9, 21);
      return x + w + 8;
    };
    const word = (s: string, x: number) => {
      ctx.font = `bold 14px ${BODY}`;
      ctx.fillStyle = AMBER;
      if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '2px';
      ctx.fillText(s.toUpperCase(), x + 4, 21);
      const end = x + 4 + ctx.measureText(s.toUpperCase()).width + 34;
      if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
      return end;
    };
    let x = 0;
    for (const [caps, action] of keys) {
      for (const c of caps.split(' ')) x = cap(c, x);
      x = word(action, x);
    }
    this.keys.texture.needsUpdate = true;
  }

  /** The mark Insight puts on a rock in the ship's way: amber corner brackets. */
  private paintFlag(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 6;
    for (const [x, y, sx, sy] of [[5, 5, 1, 1], [91, 5, -1, 1], [5, 91, 1, -1], [91, 91, -1, -1]] as const) {
      ctx.beginPath();
      ctx.moveTo(x + sx * 24, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + sy * 24);
      ctx.stroke();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  /** The hit vignette: clear in the middle, alarm orange at the edges. */
  private paintFlash(): THREE.Texture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 116;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createRadialGradient(128, 58, 60, 128, 58, 150);
    g.addColorStop(0, 'rgba(224,85,47,0)');
    g.addColorStop(0.6, 'rgba(224,85,47,0.04)');
    g.addColorStop(1, 'rgba(224,85,47,0.5)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 116);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  // ------------------------------------------------------------------ what the game sets

  /** How many shields are left. A bar that goes out flickers once on its way. */
  setShields(have: number): void {
    this.bars.forEach((bar, i) => {
      const on = i < have;
      if (bar.on && !on) bar.lostAt = this.time;
      bar.on = on;
    });
  }

  /** A hit: the edges of the screen glow once. */
  pulse(): void {
    this.flashK = 1;
  }

  /** Distance to Kethra, in Mkm, to a tenth. Each digit has its own cell so the figure doesn't jitter. */
  setDistance(mkm: number): void {
    const tenths = Math.max(0, Math.round(mkm * 10));
    if (tenths === this.shownTenths) return;
    this.shownTenths = tenths;
    const { ctx, w, h } = this.number;
    ctx.clearRect(0, 0, w, h);
    ctx.font = `600 40px ${DISPLAY}`;
    ctx.fillStyle = PALE;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    const text = (tenths / 10).toFixed(1);
    let x = w - 11;
    for (let i = text.length - 1; i >= 0; i--) {
      const cell = text[i] === '.' ? 11 : 22;
      ctx.fillText(text[i], x - cell / 2 + 11, h / 2 + 1);
      x -= cell;
    }
    this.number.texture.needsUpdate = true;
  }

  /** 0 at the Wren, 1 at Kethra. */
  setProgress(k: number, snap = false): void {
    this.progressGoal = Math.min(1, Math.max(0, k));
    if (snap) this.progress = this.progressGoal;
  }

  /** A message in the middle of the screen: a title, and a quieter line under it. */
  showBanner(title: string, sub: string, tone: Tone): void {
    this.text(this.banner, title.toUpperCase(), { size: 52, font: DISPLAY, weight: '700', colour: hex(TONE[tone]), spacing: 7, align: 'center', y: 54 });
    if (sub) this.text(this.banner, sub.toUpperCase(), { size: 17, font: BODY, weight: 'bold', colour: PALE, spacing: 3, align: 'center', y: 112, keep: true });
    this.bannerGoal = 1;
  }

  hideBanner(): void {
    this.bannerGoal = 0;
  }

  /** The small line at the top of the screen (a skill at work, ORION's offer), or '' for none. */
  setNote(line: string, tone: Tone = 'good'): void {
    if (line && line !== this.noteText) this.text(this.note, line.toUpperCase(), { size: 15, font: BODY, weight: 'bold', colour: hex(TONE[tone]), spacing: 2.5, align: 'left' });
    this.noteText = line || this.noteText;
    this.noteGoal = line ? 1 : 0;
  }

  setKeys(shown: boolean): void {
    this.keysGoal = shown ? 1 : 0;
  }

  /** The bars, labels and track: off while the console boots, on for the flight. */
  setFrame(shown: boolean): void {
    this.frameGoal = shown ? 1 : 0;
  }

  /** The progress gauge under a message (the scan, the recalibration): 0 to 1, or null for none. */
  setGauge(k: number | null): void {
    const on = k !== null;
    this.gauge.material.opacity = on ? 0.35 : 0;
    this.gaugeFill.material.opacity = on ? 0.95 : 0;
    if (on) {
      const w = Math.max(1, GAUGE.w * Math.min(1, Math.max(0, k)));
      this.place(this.gaugeFill, GAUGE.x, GAUGE.y, w, 6);
    }
  }

  /** The scan line: a bright line at `k` of the way down the screen (0 to 1), or null for none. */
  setScan(k: number | null): void {
    this.scan.material.opacity = k === null ? 0 : 0.6 * Math.sin(Math.min(1, Math.max(0, k)) * Math.PI);
    if (k !== null) this.place(this.scan, 0, k * H, W, 3);
  }

  /** Black over the whole picture, 0 (clear) to 1. */
  setDim(k: number): void {
    this.dim.material.opacity = Math.min(1, Math.max(0, k));
  }

  /** Marks Kethra with a ring and its name, at (x, y) in -1..1 with `radius` as a share of half the height. */
  markKethra(x: number, y: number, radius: number, opacity: number): void {
    const r = Math.max(14, (radius * H) / 2 + 12);
    const cx = ((x + 1) / 2) * W;
    const cy = ((1 - y) / 2) * H;
    this.ring.position.set(cx, H - cy, 0);
    this.ring.scale.set(r, r, 1);
    this.ring.material.opacity = 0.7 * opacity;
    this.place(this.ringLabel.mesh, cx + r + 10, cy - 11, this.ringLabel.w, this.ringLabel.h);
    this.ringLabel.mesh.material.opacity = opacity;
  }

  /**
   * Flags rocks (Insight): brackets round each of `marks`, given as x and y from -1 to 1 (y up) and
   * a radius as a share of half the picture's height. The rest of the flags are put away.
   */
  setFlags(marks: { x: number; y: number; radius: number }[]): void {
    this.flags.forEach((mesh, i) => {
      const mark = marks[i];
      mesh.material.opacity = mark ? 0.95 : 0;
      if (!mark) return;
      const size = Math.max(26, mark.radius * H + 14);
      this.place(mesh, ((mark.x + 1) / 2) * W - size / 2, ((1 - mark.y) / 2) * H - size / 2, size, size);
    });
  }

  // ------------------------------------------------------------------ per frame

  /** Eases everything toward what was last set. */
  update(dt: number): void {
    this.time += dt;
    this.frameOn = damp(this.frameOn, this.frameGoal, 5, dt);
    this.frame.mesh.material.opacity = this.frameOn;
    this.number.mesh.material.opacity = this.frameOn;

    for (const bar of this.bars) {
      bar.level = damp(bar.level, bar.on ? 1 : 0, 9, dt);
      // Going out: three soft blinks over under a second, then gone.
      const since = this.time - bar.lostAt;
      const blink = !bar.on && since < 0.9 ? 0.55 * (0.5 + 0.5 * Math.cos(since * Math.PI * 2 * 2.6)) * (1 - since / 0.9) : 0;
      bar.mesh.material.opacity = Math.max(bar.level, blink) * this.frameOn;
      bar.mesh.material.color.setHex(bar.on ? INK.cyan : INK.alarm);
    }

    this.progress = damp(this.progress, this.progressGoal, 6, dt);
    const x = TRACK.x0 + (TRACK.x1 - TRACK.x0) * this.progress;
    this.place(this.fill, TRACK.x0, TRACK.y - 1.5, Math.max(1, x - TRACK.x0), 3);
    this.fill.material.opacity = 0.9 * this.frameOn;
    this.marker.position.set(x, H - TRACK.y, 0);
    this.marker.material.opacity = this.frameOn;

    this.bannerOn = damp(this.bannerOn, this.bannerGoal, this.bannerGoal ? 7 : 10, dt);
    this.banner.mesh.material.opacity = this.bannerOn;
    // Rises a few pixels into place.
    this.place(this.banner.mesh, BANNER.x, BANNER.y + (1 - this.bannerOn) * 10, BANNER.w, BANNER.h);

    this.noteOn = damp(this.noteOn, this.noteGoal, 6, dt);
    this.note.mesh.material.opacity = this.noteOn;
    this.keysOn = damp(this.keysOn, this.keysGoal, 5, dt);
    this.keys.mesh.material.opacity = this.keysOn;

    this.flashK = damp(this.flashK, 0, 5, dt);
    this.flash.material.opacity = this.flashK;
  }

  dispose(): void {
    for (const thing of this.owned) thing.dispose();
    this.group.removeFromParent();
  }
}
