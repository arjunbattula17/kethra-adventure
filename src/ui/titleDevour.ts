import { TIMELINE, clamp01, range, smooth } from '../galaxy/title/singularity/timeline';
import type { SingularityFrame } from '../galaxy/title/singularity/timeline';
import { SWALLOW } from '../content/tuning';
import { cubicBezier } from '../motion/ease';

/**
 * The title's UI going into New game's black hole (galaxy/title/singularity/singularity.ts). It is DOM over
 * the 3D view, so the lens cannot bend it: it is moved instead, on the event's own clock and round the hole's
 * place on the screen, which the scene reports every frame.
 *
 * Each piece (the kicker, the wordmark with its orbit, the tagline, each button, each corner readout, the
 * sound button) goes whole, the nearest to the hole first and the next a moment later. It leaves from rest
 * and gains speed all the way: a curve that winds in, never a straight line. It is drawn out along the way it
 * is going and squeezed across it, turns a little with the winding, and blurs and fades over the last of the
 * way to the horizon. All of them are gone at TIMELINE.devoured, just before the ship starts to fight.
 *
 * Only transform, opacity and filter change from frame to frame, each piece on a layer of its own. They get
 * their layers at the click, in the beat of silence before the hole opens, where the one repaint that costs
 * goes unseen: given them for as long as the title is up, they cost the idle title frames (docs/PERF_LOG.md).
 *
 * Under reduced motion nothing winds: every piece fades where it is, drawing a little toward the hole.
 */
export interface TitleDevour {
  frame(f: SingularityFrame): void;
  /** Called as each piece sets off: where across the screen it is, -1 to 1, and how big, 0 to 1. */
  onGo: ((pan: number, size: number) => void) | null;
  /** The title is gone: what is not its own (the sound button) is put back as it was. */
  dispose(): void;
}

/** What goes, in the title's markup, each as one piece. */
const PIECES = '.ts-kicker, .ts-title, .ts-tagline, .title-btn, .ts-hud-track, .ts-hud-place, .ts-hud-end';

/** From rest, and quicker all the way to the end. */
const DRAWN = cubicBezier(0.5, 0, 0.88, 0.42);
/** It winds the way the disk turns: against the clock, as seen. */
const WIND = -1;

interface Piece {
  el: HTMLElement;
  /** The middle of it on the screen, and the shift its own style already gives it. */
  cx: number;
  cy: number;
  bx: number;
  by: number;
  size: number;
  filter: string;
  /** When it sets off; and where from, round the hole as it was then. */
  at: number;
  r: number;
  a: number;
  going: boolean;
  gone: boolean;
}

export function createTitleDevour(root: HTMLElement, gentle: boolean, besides: readonly HTMLElement[] = []): TitleDevour {
  const T = TIMELINE;
  const S = SWALLOW;
  const scrim = root.querySelector<HTMLElement>('.ts-scrim');
  const all = [...root.querySelectorAll<HTMLElement>(PIECES), ...besides];
  const pieces: Piece[] = [];
  for (const el of all) {
    // Moved every frame from here on: nothing of its own may smooth or override that.
    el.style.transition = 'none';
    el.style.animation = 'none';
    el.style.willChange = 'transform, opacity, filter';
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const own = getComputedStyle(el);
    const shift = own.transform === 'none' ? null : new DOMMatrixReadOnly(own.transform);
    pieces.push({
      el,
      cx: r.left + r.width / 2,
      cy: r.top + r.height / 2,
      bx: shift?.e ?? 0,
      by: shift?.f ?? 0,
      size: Math.min(1, Math.sqrt(r.width * r.height) / 260),
      filter: own.filter === 'none' ? '' : `${own.filter} `,
      at: Infinity,
      r: 0,
      a: 0,
      going: false,
      gone: false,
    });
  }

  const step = pieces.length > 1 ? Math.min(S.STAGGER[1], Math.max(S.STAGGER[0], S.SPREAD / (pieces.length - 1))) : 0;
  const fall = gentle ? S.GENTLE.SECONDS : T.devoured - T.devour - step * (pieces.length - 1);
  let ordered = false;
  let left = pieces.length;

  const go = (p: Piece, f: SingularityFrame): void => {
    p.going = true;
    p.r = Math.hypot(p.cx - f.x, p.cy - f.y);
    p.a = Math.atan2(p.cy - f.y, p.cx - f.x);
    devour.onGo?.(Math.max(-1, Math.min(1, (p.cx / window.innerWidth) * 2 - 1)), p.size);
  };
  /** Where a piece is, `u` of the way in, from the hole's place; and how far from it. */
  const spot = { x: 0, y: 0, r: 0 };
  const place = (p: Piece, u: number, f: SingularityFrame): typeof spot => {
    spot.r = p.r * (1 - u) + f.horizon * S.INSIDE * u;
    const a = p.a + WIND * S.SWING * u * (0.4 + 0.6 * u);
    spot.x = Math.cos(a) * spot.r;
    spot.y = Math.sin(a) * spot.r;
    return spot;
  };
  const end = (p: Piece): void => {
    p.gone = true;
    p.el.style.opacity = '0';
    p.el.style.visibility = 'hidden';
    if (--left === 0) root.style.visibility = 'hidden';
  };

  const devour: TitleDevour = {
    onGo: null,

    frame(f) {
      const { t } = f;
      if (t < T.devour || left === 0) return;
      if (!ordered) {
        ordered = true;
        const far = (p: Piece) => Math.hypot(p.cx - f.x, p.cy - f.y);
        [...pieces].sort((p, q) => far(p) - far(q)).forEach((p, i) => (p.at = T.devour + i * (gentle ? 0 : step)));
      }
      if (scrim) scrim.style.opacity = (1 - smooth(range(t, T.devour, T.devoured))).toFixed(3);
      for (const p of pieces) {
        if (p.gone) continue;
        const k = clamp01((t - p.at) / fall);
        if (k <= 0) continue;
        if (!p.going) go(p, f);
        const { style } = p.el;
        if (gentle) {
          const e = smooth(k);
          const s = 1 - (1 - S.GENTLE.SMALL) * e;
          style.transform = `translate(${(p.bx - Math.cos(p.a) * p.r * S.GENTLE.MOVE * e).toFixed(2)}px, ${(p.by - Math.sin(p.a) * p.r * S.GENTLE.MOVE * e).toFixed(2)}px) scale(${s.toFixed(4)})`;
          style.opacity = (1 - e).toFixed(3);
          if (k >= 1) end(p);
          continue;
        }
        const u = DRAWN(k);
        // The way it is going: from here to a little farther on.
        const on = place(p, Math.min(1, u + 0.004), f);
        const [nx, ny] = [on.x, on.y];
        const { x, y, r } = place(p, u, f);
        const way = u < 0.996 ? Math.atan2(ny - y, nx - x) : Math.atan2(-y, -x);
        const drawn = smooth(u / 0.8);
        const small = 1 - (1 - S.SMALL) * smooth(u);
        const long = (1 + (S.LONG - 1) * drawn) * small;
        const thin = (1 - (1 - S.THIN) * drawn) * small;
        // Turned a little, and then drawn out along its way: R(way) S(long, thin) R(-way) R(turn).
        const c = Math.cos(way);
        const s = Math.sin(way);
        const xx = c * c * long + s * s * thin;
        const xy = c * s * (long - thin);
        const yy = s * s * long + c * c * thin;
        const turn = WIND * S.SWING * S.TURN * u;
        const ct = Math.cos(turn);
        const st = Math.sin(turn);
        const m = [xx * ct + xy * st, xy * ct + yy * st, -xx * st + xy * ct, -xy * st + yy * ct];
        style.transform = `matrix(${m.map((v) => v.toFixed(5)).join(', ')}, ${(f.x + x - p.cx + p.bx).toFixed(2)}, ${(f.y + y - p.cy + p.by).toFixed(2)})`;
        // Over the last of the way it goes out of focus and out.
        const crossing = 1 - clamp01((r - f.horizon) / (f.horizon * S.EDGE));
        if (crossing > 0) {
          style.filter = `${p.filter}blur(${(S.BLUR * crossing).toFixed(2)}px)`;
          style.opacity = (1 - smooth(crossing)).toFixed(3);
        }
        if (k >= 1) end(p);
      }
    },

    dispose() {
      for (const el of besides) el.removeAttribute('style');
    },
  };
  return devour;
}
