import './run.css';
import { t } from '../content/strings';
import type { StringKey } from '../content/strings';

/** One emergency, as its line on the panel shows it. */
export interface AlarmLine {
  key: StringKey;
  /** Seconds left to mend it, and how many it began with. */
  left: number;
  of: number;
}

/**
 * The panel across the top in the run (ship/story/run.ts): how long until the pulse, how far to the Drift's
 * edge, how much hull there is; and under it what is broken now, with the time left for each.
 */
export class RunHud {
  private readonly el = document.createElement('div');
  private readonly pulse: HTMLElement;
  private readonly edge: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly hull: HTMLElement;
  private readonly hullBar: HTMLElement;
  private readonly alarms: HTMLElement;
  private rows: { key: string; el: HTMLElement; fill: HTMLElement; num: HTMLElement }[] = [];

  constructor() {
    this.el.className = 'run-hud';
    this.el.innerHTML = `<div class="hud-frame run-top">
      <div class="run-cell run-pulse"><span class="eyebrow"></span><b class="num"></b></div>
      <div class="run-cell run-edge"><span class="eyebrow"></span><div class="run-bar"><i></i></div><b class="num"></b></div>
      <div class="run-cell run-hull"><span class="eyebrow"></span><div class="run-bar"><i></i></div><b class="num"></b></div>
    </div><div class="run-alarms"></div>`;
    const q = (s: string) => this.el.querySelector(s) as HTMLElement;
    q('.run-pulse .eyebrow').textContent = t('run.pulse');
    q('.run-edge .eyebrow').textContent = t('run.edge');
    q('.run-hull .eyebrow').textContent = t('run.hull');
    this.pulse = q('.run-pulse b');
    this.edge = q('.run-edge b');
    this.bar = q('.run-edge i');
    this.hull = q('.run-hull b');
    this.hullBar = q('.run-hull i');
    this.alarms = q('.run-alarms');
    document.getElementById('ui-root')!.appendChild(this.el);
    requestAnimationFrame(() => this.el.classList.add('visible'));
  }

  set(o: { pulse: number; km: number; way: number; hull: number }): void {
    const s = Math.max(0, Math.ceil(o.pulse));
    this.pulse.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    this.el.classList.toggle('late', o.pulse <= 30);
    this.edge.textContent = `${Math.max(0, Math.round(o.km / 10) * 10).toLocaleString('en-US')} ${t('run.km')}`;
    this.bar.style.transform = `scaleX(${Math.min(1, Math.max(0, o.way)).toFixed(4)})`;
    this.hull.textContent = `${Math.max(0, Math.round(o.hull))}%`;
    this.hullBar.style.transform = `scaleX(${Math.min(1, Math.max(0, o.hull / 100)).toFixed(4)})`;
    this.el.classList.toggle('thin', o.hull <= 40);
  }

  broken(lines: readonly AlarmLine[]): void {
    const keys = lines.map((l) => l.key).join();
    if (keys !== this.rows.map((r) => r.key).join()) {
      this.alarms.replaceChildren();
      this.rows = lines.map((l) => {
        const el = document.createElement('div');
        el.className = 'hud-frame run-alarm';
        el.innerHTML = '<span></span><b class="num"></b><div class="run-bar"><i></i></div>';
        el.querySelector('span')!.textContent = t(l.key);
        this.alarms.append(el);
        return { key: l.key, el, fill: el.querySelector('i')!, num: el.querySelector('b')! };
      });
    }
    lines.forEach((l, i) => {
      this.rows[i].num.textContent = String(Math.max(0, Math.ceil(l.left)));
      this.rows[i].fill.style.transform = `scaleX(${Math.max(0, l.left / l.of).toFixed(4)})`;
      this.rows[i].el.classList.toggle('late', l.left < 12);
    });
  }

  dispose(): void {
    this.el.classList.remove('visible');
    setTimeout(() => this.el.remove(), 260);
  }
}
