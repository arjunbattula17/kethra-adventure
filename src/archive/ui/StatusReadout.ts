import { t } from '../content/strings';
import type { SystemLine, SystemState } from '../ship/wake/performance';

/** Each state's mark, so a line says what it is without its colour: a tick, a warning, a cross. */
const MARK: Record<SystemState, string> = { ok: '✓', warning: '!', manual: '!', damaged: '✕', offline: '✕', failed: '✕' };

/**
 * The ship's status readout for an ending (ship/wake/performance.ts, `shipStatus`): one line a
 * system, its state as a word and a mark as well as a colour. Shown over the last shot and again on
 * the end screen. The lines come up one after another, `stagger` seconds apart.
 */
export function buildStatusReadout(lines: SystemLine[], stagger = 0.35): HTMLElement {
  const root = document.createElement('div');
  root.className = 'ship-status';
  const title = document.createElement('div');
  title.className = 'ship-status-title';
  title.textContent = t('end.status');
  root.appendChild(title);
  lines.forEach((line, i) => {
    const row = document.createElement('div');
    row.className = `ship-status-row st-${line.state}`;
    row.style.animationDelay = `${(i * stagger).toFixed(2)}s`;
    const name = document.createElement('span');
    name.textContent = t(`status.${line.system}`);
    const state = document.createElement('b');
    const mark = document.createElement('i');
    mark.textContent = MARK[line.state];
    mark.setAttribute('aria-hidden', 'true');
    state.append(mark, t(`status.${line.state}`));
    row.append(name, state);
    root.appendChild(row);
  });
  return root;
}
