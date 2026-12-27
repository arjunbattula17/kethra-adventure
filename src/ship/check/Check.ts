import './check.css';
import { BINDINGS } from '../../content/controls';
import { t } from '../../content/strings';
import { CHECK } from '../../content/tuning';
import { ShipSounds } from '../../audio/shipSounds';
import { PanelManager } from '../../ui/PanelManager';
import { registerSolver } from '../../debug/hooks';
import { gameState } from '../../core/GameState';
import { motion } from '../../motion';

/** The short check a repair ends in: a needle and a green arc, a row of lit keys, or a pressure to hold. */
export type CheckKind = 'press' | 'keys' | 'hold';

export interface CheckOpts {
  kind: CheckKind;
  /** The part being fitted is one of the better ones: one press or key fewer, or less to hold. */
  strong: boolean;
  /** Steady hands: more green. */
  coffee: boolean;
  /** Asked while it goes on: false puts it away, undone. */
  near: () => boolean;
}

const KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD'] as const;
const S = 210;

let running: (() => void) | null = null;

/** Whether a check is on screen: the player's hands are full. */
export const checking = (): boolean => running !== null;

/**
 * Puts a check up over the game, which goes on behind it, and resolves true once it is done, or false if it
 * was put away first. A miss costs a moment, never the check.
 */
export function runCheck(o: CheckOpts): Promise<boolean> {
  running?.();
  const el = document.createElement('div');
  el.className = `hud-frame check-card check-${o.kind}`;
  const canvas = document.createElement('canvas');
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = canvas.height = S * ratio;
  canvas.style.width = canvas.style.height = `${S}px`;
  const g = canvas.getContext('2d')!;
  g.scale(ratio, ratio);
  const how = document.createElement('div');
  how.className = 'check-how';
  how.textContent = t(`check.${o.kind}`);
  el.append(canvas, how);
  document.getElementById('ui-root')!.appendChild(el);
  requestAnimationFrame(() => el.classList.add('visible'));
  document.body.classList.add('checking');

  const engineer = gameState.data.attributes.engineering >= 3 ? 1.12 : 1;
  const ease = (o.coffee ? CHECK.COFFEE : 1) * engineer;
  let done = 0;
  let flash = 0;
  let good = true;
  let time = 0;

  // ---- a needle, sweeping
  const need = o.kind === 'press' ? CHECK.PRESS.NEED - (o.strong ? 1 : 0) : o.kind === 'keys' ? CHECK.KEYS.NEED - (o.strong ? 1 : 0) : CHECK.HOLD.NEED * (o.strong ? CHECK.STRONG_HOLD : 1);
  const band = CHECK.PRESS.BAND * ease;
  let at = Math.random() * 0.3;
  let mid = 0.62;
  let way = 1;
  // ---- lit keys
  const row = Array.from({ length: CHECK.KEYS.NEED }, (_, i) => KEYS[(Math.floor(Math.random() * 4) + i) % 4]);
  let left = CHECK.KEYS.WAIT * ease;
  // ---- a pressure
  let level = 0.1;
  let held = false;
  const low = CHECK.HOLD.LOW - (ease - 1) * 0.12;
  const high = CHECK.HOLD.HIGH;

  return new Promise<boolean>((resolve) => {
    let over = false;
    const end = (won: boolean) => {
      if (over) return;
      over = true;
      running = null;
      unsolve();
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up, true);
      document.body.classList.remove('checking');
      if (won) {
        how.textContent = t('check.done');
        el.classList.add('won');
        ShipSounds.fixed();
      }
      setTimeout(() => el.classList.remove('visible'), won ? 420 : 0);
      setTimeout(() => el.remove(), won ? 640 : 200);
      resolve(won);
    };
    running = () => end(false);
    const unsolve = registerSolver('check', () => end(true));
    const hit = (yes: boolean) => {
      flash = 1;
      good = yes;
      if (yes) {
        done++;
        ShipSounds.ratchet(done);
        if (done >= need && o.kind !== 'hold') end(true);
      } else ShipSounds.refuse();
    };
    const press = () => {
      if (o.kind !== 'press') return;
      const yes = Math.abs(at - mid) <= band / 2;
      hit(yes);
      // Somewhere else for the next one.
      if (yes) mid = 0.2 + ((mid * 7.13 + 0.37) % 1) * 0.6;
    };
    const isPress = (e: Event) => e instanceof KeyboardEvent ? BINDINGS.checkPress.codes.includes(e.code) : (e as PointerEvent).button === 0;
    const down = (e: Event) => {
      if (PanelManager.isOpen || (e instanceof KeyboardEvent && e.repeat)) return;
      if (o.kind === 'keys') {
        if (!(e instanceof KeyboardEvent) || !(KEYS as readonly string[]).includes(e.code)) return;
        e.preventDefault();
        hit(e.code === row[done]);
        left = CHECK.KEYS.WAIT * ease;
        return;
      }
      if (!isPress(e)) return;
      e.preventDefault();
      if (o.kind === 'hold') held = true;
      else press();
    };
    const up = (e: Event) => {
      if (o.kind === 'hold' && isPress(e)) held = false;
    };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);

    let last = performance.now();
    const frame = (now: number) => {
      if (over) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!o.near()) return end(false);
      if (!PanelManager.isOpen) {
        time += dt;
        flash = Math.max(0, flash - dt * 3.2);
        if (o.kind === 'press') {
          at += (way * dt) / CHECK.PRESS.SWEEP;
          if (at >= 1) [at, way] = [1, -1];
          else if (at <= 0) [at, way] = [0, 1];
        } else if (o.kind === 'keys') {
          left -= dt;
          if (left <= 0) {
            hit(false);
            left = CHECK.KEYS.WAIT * ease;
          }
        } else {
          level = Math.max(0, Math.min(1, level + dt * (held ? CHECK.HOLD.RISE : -CHECK.HOLD.FALL)));
          const inside = level >= low && level <= high;
          if (inside) done += dt;
          else if (level > high) {
            // Over-pressed: it spits, and some of it is lost.
            done = Math.max(0, done - dt * 0.8);
            if (flash <= 0) {
              flash = 1;
              good = false;
              ShipSounds.refuse();
            }
          }
          if (done >= need) end(true);
        }
      }
      draw();
      requestAnimationFrame(frame);
    };
    const c = S / 2;
    const arc = (from: number, to: number, r: number, wide: number, colour: string) => {
      g.strokeStyle = colour;
      g.lineWidth = wide;
      g.beginPath();
      g.arc(c, c, r, Math.PI * (0.8 + 1.4 * from), Math.PI * (0.8 + 1.4 * to));
      g.stroke();
    };
    const draw = () => {
      g.clearRect(0, 0, S, S);
      g.lineCap = 'butt';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const tint = flash > 0 ? (good ? `rgba(124,191,124,${flash * 0.5})` : `rgba(208,90,76,${flash * 0.5})`) : 'rgba(0,0,0,0)';
      g.fillStyle = tint;
      g.beginPath();
      g.arc(c, c, 92, 0, Math.PI * 2);
      g.fill();
      if (o.kind === 'press') {
        arc(0, 1, 78, 16, '#2a323a');
        arc(Math.max(0, mid - band / 2), Math.min(1, mid + band / 2), 78, 16, '#5fc27e');
        const a = Math.PI * (0.8 + 1.4 * at);
        g.strokeStyle = '#f7f3e9';
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(c + Math.cos(a) * 30, c + Math.sin(a) * 30);
        g.lineTo(c + Math.cos(a) * 92, c + Math.sin(a) * 92);
        g.stroke();
        cap('E', c, c, 40, true);
        for (let i = 0; i < need; i++) dot(c + (i - (need - 1) / 2) * 20, c + 68, i < done);
      } else if (o.kind === 'keys') {
        for (let i = 0; i < need; i++) {
          const x = c + (i - (need - 1) / 2) * 39;
          cap(row[i].slice(3), x, c - 6, i === done ? 36 : 30, i === done, i < done);
        }
        g.fillStyle = '#2a323a';
        g.fillRect(c - 80, c + 36, 160, 6);
        g.fillStyle = '#d9a441';
        g.fillRect(c - 80, c + 36, 160 * Math.max(0, left / (CHECK.KEYS.WAIT * ease)), 6);
      } else {
        arc(0, 1, 78, 16, '#2a323a');
        arc(low, high, 78, 16, '#5fc27e');
        arc(high, 1, 78, 16, '#c94f42');
        arc(0, level, 78, 7, '#f7f3e9');
        cap('E', c, c, 40, held);
        g.fillStyle = '#2a323a';
        g.fillRect(c - 60, c + 62, 120, 8);
        g.fillStyle = '#5fc27e';
        g.fillRect(c - 60, c + 62, 120 * Math.min(1, done / need), 8);
      }
    };
    const dot = (x: number, y: number, on: boolean) => {
      g.fillStyle = on ? '#5fc27e' : '#2a323a';
      g.beginPath();
      g.arc(x, y, 6, 0, Math.PI * 2);
      g.fill();
    };
    const cap = (key: string, x: number, y: number, size: number, lit: boolean, past = false) => {
      const beat = lit && !motion.reduced ? 1 + 0.04 * Math.sin(time * 8) : 1;
      const w = size * beat;
      g.fillStyle = past ? '#2f5a3c' : lit ? '#d9a441' : '#1f262d';
      g.beginPath();
      g.roundRect(x - w / 2, y - w / 2, w, w, 6);
      g.fill();
      g.fillStyle = lit ? '#17130a' : '#a89e88';
      g.font = `700 ${Math.round(size * 0.58)}px Rajdhani, sans-serif`;
      g.fillText(key, x, y + 1);
    };
    requestAnimationFrame(frame);
  });
}
