import { t } from '../content/strings';
import { BINDINGS } from '../content/controls';
import { bus } from '../core/EventBus';
import { SettingsPanel } from './SettingsPanel';

const ICON_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const ICON_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16.5 9l5 6M21.5 9l-5 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

/**
 * The sound button (DECISIONS D-49): a speaker in the top right corner of every screen, the title
 * included, that turns all sound off and on. N does the same while the mouse is captured for
 * looking around. The choice is kept with the other settings; the volume sliders are in Settings.
 */
export const SoundButton = {
  init(): void {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'sound-button';
    const icon = document.createElement('span');
    const key = document.createElement('kbd');
    key.textContent = BINDINGS.mute.keys[0];
    button.append(icon, key);
    const show = () => {
      const muted = SettingsPanel.muted;
      icon.innerHTML = muted ? ICON_OFF : ICON_ON;
      button.classList.toggle('muted', muted);
      button.setAttribute('aria-pressed', String(muted));
      button.setAttribute('aria-label', t(muted ? 'sound.off' : 'sound.on'));
      button.title = t(muted ? 'sound.off' : 'sound.on');
    };
    const toggle = () => SettingsPanel.setMuted(!SettingsPanel.muted);
    // A click on it is not a click on the game under it (the look prompt, the flight's "try again").
    button.addEventListener('mousedown', (e) => e.stopPropagation());
    button.addEventListener('click', () => {
      button.blur();
      toggle();
    });
    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      if (e.code !== BINDINGS.mute.codes[0] || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
      // Not while something is being typed; a slider, which Settings opens with the focus on, takes no letters.
      if (target && ((target.tagName === 'INPUT' && (target as HTMLInputElement).type !== 'range') || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      toggle();
    });
    bus.on('settings:changed', show);
    show();
    document.body.appendChild(button);
  },
};
