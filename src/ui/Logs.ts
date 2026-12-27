import { LOGS, logFlag } from '../content/logs';
import type { LogId } from '../content/logs';
import { t } from '../content/strings';
import { gameState } from '../core/GameState';
import { SaveSystem } from '../core/SaveSystem';
import { AudioSystem } from '../audio/AudioSystem';
import { PanelManager } from './PanelManager';
import { UIManager } from './UIManager';

const has = (id: LogId): boolean => gameState.hasFlag(logFlag(id));

/** The ship's logs: finding one, reading it, and the tab in the pause menu that keeps them. */
export const Logs = {
  get found(): number {
    return LOGS.filter(({ id }) => has(id)).length;
  },

  has,

  /** Keeps a log, without putting it on screen: the ones that are heard. True the first time. */
  keep(id: LogId): boolean {
    if (has(id)) return false;
    gameState.setFlag(logFlag(id));
    SaveSystem.save();
    AudioSystem.playCollect();
    UIManager.toast(t('logs.found', { title: t(`log.${id}.title`) }), 'learn');
    return true;
  },

  /** Picks a log up: it is kept, and its page is open to read. */
  read(id: LogId, onClose?: () => void): void {
    this.keep(id);
    const panel = document.createElement('div');
    panel.className = 'panel doc-panel log-page';
    panel.append(page(id));
    panel.insertAdjacentHTML('beforeend', `<div class="panel-foot"><span class="keycap">Esc</span> ${t('logs.foot')}</div>`);
    PanelManager.open(panel, onClose, undefined, 'log');
  },

  /** The Logs tab: every one found on the left, the one picked open on the right. */
  open(back?: () => void): void {
    const panel = document.createElement('div');
    panel.className = 'panel logs-panel';
    const head = document.createElement('div');
    head.className = 'logs-head';
    head.innerHTML = '<h2></h2><span class="logs-count num"></span>';
    head.querySelector('h2')!.textContent = t('logs.title');
    head.querySelector('.logs-count')!.textContent = t('logs.count', { n: String(this.found), of: String(LOGS.length) });
    const body = document.createElement('div');
    body.className = 'logs-body';
    const list = document.createElement('div');
    list.className = 'logs-list';
    const open = document.createElement('div');
    open.className = 'logs-open';
    body.append(list, open);
    const buttons: HTMLButtonElement[] = [];
    const show = (id: LogId, b: HTMLButtonElement) => {
      for (const other of buttons) other.setAttribute('aria-current', String(other === b));
      open.replaceChildren(page(id));
    };
    LOGS.forEach(({ id }, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'logs-pick';
      b.disabled = !has(id);
      const n = document.createElement('span');
      n.className = 'num';
      n.textContent = String(i + 1).padStart(2, '0');
      const name = document.createElement('span');
      name.textContent = has(id) ? t(`log.${id}.title`) : t('logs.missing');
      b.append(n, name);
      b.onclick = () => {
        AudioSystem.playConfirm();
        show(id, b);
      };
      buttons.push(b);
      list.append(b);
    });
    const first = LOGS.findIndex(({ id }) => has(id));
    if (first >= 0) show(LOGS[first].id, buttons[first]);
    else {
      const none = document.createElement('p');
      none.className = 'subtitle';
      none.textContent = t('logs.none');
      open.append(none);
    }
    panel.append(head, body);
    panel.insertAdjacentHTML('beforeend', `<div class="panel-foot"><span class="keycap">Esc</span> ${t('logs.foot')}</div>`);
    PanelManager.open(panel, undefined, back, 'logs');
    (buttons[Math.max(0, first)] ?? panel).focus({ preventScroll: true });
  },
};

function page(id: LogId): DocumentFragment {
  const f = document.createDocumentFragment();
  const who = document.createElement('div');
  who.className = 'eyebrow';
  who.textContent = t(`log.${id}.who`);
  const h = document.createElement('h2');
  h.textContent = t(`log.${id}.title`);
  const p = document.createElement('p');
  p.className = 'doc-body';
  p.textContent = t(`log.${id}.body`);
  f.append(who, h, p);
  return f;
}
