import type { QualityTier } from '../core/PostProcessing';
import { getActiveEngine } from '../core/EngineRegistry';
import { PanelManager } from './PanelManager';
import { AudioSystem } from '../audio/AudioSystem';
import { PlayerController } from '../player/PlayerController';
import { motion } from '../motion';
import { bus } from '../core/EventBus';
import { t } from '../content/strings';

const SETTINGS_KEY = 'kethra_settings_v2';
const LEGACY_KEY = 'kethra_settings_v1';

type TextSize = 'default' | 'large' | 'larger';

interface Settings {
  /** null = automatic: the engine's hardware guess and runtime governor decide. */
  tier: QualityTier | null;
  shadows: boolean;
  ao: boolean;
  bloom: boolean;
  master: number;
  music: number;
  sfx: number;
  /** The sound button (ui/SoundButton.ts, N): everything off. */
  muted: boolean;
  reducedMotion: boolean;
  textSize: TextSize;
  sensitivity: number;
  /** How much of any camera shake reaches the view, 0 to 1 (the engine rooms' rumble, a knock). */
  cameraShake: number;
  /** The controls panel on the left: shown at all, and folded down to its tab (H). */
  controlsPanel: boolean;
  controlsCollapsed: boolean;
  /** The minimap, bottom left (M). */
  minimap: boolean;
  /** The minimap keeps the bow at the top, and does not turn with the view. */
  minimapNorth: boolean;
  /** The minimap marks where ORION's walking frame is. */
  orionMarker: boolean;
  /** Arrows on the deck lead to the objective (ui/GuideTrail.ts). */
  guideTrail: boolean;
}

/** The settings other parts of the HUD read and flip (ControlsPanel, Minimap, GuideTrail). */
export type HudSetting = 'controlsPanel' | 'controlsCollapsed' | 'minimap' | 'minimapNorth' | 'orionMarker' | 'guideTrail';

// Mirrors Engine.ts's TIERS (shadows) and PostProcessing.ts's setQuality() (ao/bloom) — the
// preset each tier applies before a toggle is allowed to override it individually.
const TIER_DEFAULTS: Record<QualityTier, { shadows: boolean; ao: boolean; bloom: boolean }> = {
  high: { shadows: true, ao: true, bloom: true },
  medium: { shadows: true, ao: false, bloom: true },
  // Low keeps the cheap GradeGlowPass bloom; the lighting looks flat without it.
  low: { shadows: false, ao: false, bloom: true },
};

const QUALITY_OPTIONS: { key: QualityTier | null; label: string; hint: string }[] = [
  { key: null, label: 'Auto', hint: 'Picks the best look this computer can keep smooth, and adjusts if it has to.' },
  { key: 'low', label: 'Performance', hint: 'For older laptops and Chromebooks: same game, simpler light.' },
  { key: 'medium', label: 'Balanced', hint: 'Shadows and glow, lighter on the graphics card.' },
  { key: 'high', label: 'Quality', hint: 'Every effect, for a desktop or a recent laptop.' },
];

function osPrefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function defaults(): Settings {
  return {
    tier: null,
    ...TIER_DEFAULTS.high,
    master: 0.8,
    music: 0.6,
    sfx: 0.8,
    muted: false,
    reducedMotion: osPrefersReducedMotion(),
    textSize: 'default',
    sensitivity: 1,
    cameraShake: 0.6,
    controlsPanel: true,
    controlsCollapsed: false,
    minimap: true,
    minimapNorth: false,
    orionMarker: true,
    guideTrail: true,
  };
}

const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const isTier = (v: unknown): v is QualityTier => v === 'low' || v === 'medium' || v === 'high';

/**
 * Reads saved settings, field by field, so a partial or older object still loads. The try/catch is
 * load-bearing: where a browser blocks storage, touching localStorage throws, and this runs at boot.
 */
function loadSettings(): Settings | null {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY) ?? localStorage.getItem(LEGACY_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Record<string, unknown>;
    if (!p || typeof p !== 'object') return null;
    const d = defaults();
    return {
      tier: isTier(p.tier) ? p.tier : null,
      shadows: bool(p.shadows, d.shadows),
      ao: bool(p.ao, d.ao),
      bloom: bool(p.bloom, d.bloom),
      master: num(p.master, d.master, 0, 1),
      music: num(p.music, d.music, 0, 1),
      sfx: num(p.sfx, d.sfx, 0, 1),
      muted: bool(p.muted, d.muted),
      reducedMotion: bool(p.reducedMotion, d.reducedMotion),
      textSize: p.textSize === 'large' || p.textSize === 'larger' ? p.textSize : 'default',
      sensitivity: num(p.sensitivity, 1, 0.4, 2.5),
      cameraShake: num(p.cameraShake, d.cameraShake, 0, 1),
      controlsPanel: bool(p.controlsPanel, d.controlsPanel),
      controlsCollapsed: bool(p.controlsCollapsed, d.controlsCollapsed),
      minimap: bool(p.minimap, d.minimap),
      minimapNorth: bool(p.minimapNorth, d.minimapNorth),
      orionMarker: bool(p.orionMarker, d.orionMarker),
      guideTrail: bool(p.guideTrail, d.guideTrail),
    };
  } catch {
    return null;
  }
}

function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage blocked or full: the choice still applies for this session.
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

class SettingsPanelImpl {
  private settings: Settings = defaults();

  private keyHandler = (e: KeyboardEvent) => {
    if (e.code !== 'KeyO') return;
    // New game's black hole plays through (TitleScreen.collapse): a panel would pause it, and its stall
    // watchdog would take the pause for a lost GPU and go black over the panel.
    if (document.body.classList.contains('title-collapsing')) return;
    e.preventDefault();
    // A held O auto-repeats: toggle once per press.
    if (e.repeat) return;
    // Checking activeId (not just isOpen) so O switches TO this panel from a different one
    // (e.g. Character) instead of just closing whatever else happens to be open.
    if (PanelManager.isOpen && PanelManager.activeId === 'settings') PanelManager.close();
    else this.open();
  };

  init(): void {
    window.addEventListener('keydown', this.keyHandler);
    const saved = loadSettings();
    if (saved) this.settings = saved;
    this.applyAll(saved !== null && saved.tier !== null);
  }

  /**
   * The 3D engine is created after the title screen is up (boot.ts), so a graphics choice saved from
   * an earlier visit is applied to it here, once it exists.
   */
  engineReady(): void {
    if (this.settings.tier !== null) this.applyGraphics();
  }

  /** Applies everything. The tier is only pushed to the engine when the player chose one: pushing
   * a default would switch off the automatic tier and its runtime governor for good. */
  private applyAll(applyTier: boolean): void {
    const s = this.settings;
    AudioSystem.setVolume('master', s.master);
    AudioSystem.setVolume('music', s.music);
    AudioSystem.setVolume('sfx', s.sfx);
    AudioSystem.setMuted(s.muted);
    motion.setReduced(s.reducedMotion);
    document.body.classList.toggle('text-large', s.textSize === 'large');
    document.body.classList.toggle('text-larger', s.textSize === 'larger');
    PlayerController.sensitivity = s.sensitivity;
    PlayerController.shake = s.cameraShake;
    if (applyTier) this.applyGraphics();
  }

  private applyGraphics(): void {
    const engine = getActiveEngine();
    if (!engine || !this.settings.tier) return;
    engine.setManualQualityTier(this.settings.tier);
    engine.setShadowsEnabled(this.settings.shadows);
    engine.setAOEnabled(this.settings.ao);
    engine.setBloomEnabled(this.settings.bloom);
  }

  private change(patch: Partial<Settings>, rerender = false): void {
    this.settings = { ...this.settings, ...patch };
    saveSettings(this.settings);
    this.applyAll(false);
    bus.emit('settings:changed');
    if (rerender) this.render();
  }

  /** A HUD setting as it stands; `settings:changed` on the bus says when to read it again. */
  hud(key: HudSetting): boolean {
    return this.settings[key];
  }

  /** Flips a HUD setting from its own key (H, M), and remembers it. */
  setHud(key: HudSetting, value: boolean): void {
    if (this.settings[key] !== value) this.change({ [key]: value });
  }

  get muted(): boolean {
    return this.settings.muted;
  }

  /** The sound button and its key. */
  setMuted(muted: boolean): void {
    if (this.settings.muted !== muted) this.change({ muted });
  }

  open(): void {
    this.render();
  }

  private render(): void {
    const s = this.settings;
    const panel = el('div', 'panel');
    panel.id = 'settings-panel';
    panel.append(el('div', 'eyebrow', 'Options'), el('h2', '', 'Settings'));
    panel.appendChild(el('p', 'subtitle', 'Changes apply at once and are remembered on this computer.'));

    // Sound
    const sound = el('section', 'settings-section');
    sound.appendChild(el('div', 'eyebrow', 'Sound'));
    for (const [key, label] of [['master', 'Master volume'], ['music', 'Music'], ['sfx', 'Effects']] as const) {
      sound.appendChild(this.slider(label, s[key], 0, 1, 0.05, (v) => {
        this.change({ [key]: v });
        if (key === 'sfx') AudioSystem.playHover();
      }, (v) => `${Math.round(v * 100)}%`));
    }
    panel.appendChild(sound);

    // Graphics
    const gfx = el('section', 'settings-section');
    gfx.appendChild(el('div', 'eyebrow', 'Graphics'));
    const current = QUALITY_OPTIONS.find((o) => o.key === s.tier) ?? QUALITY_OPTIONS[0];
    const row = el('div', 'settings-row');
    row.appendChild(el('div', 'label', 'Quality'));
    row.appendChild(this.segmented(QUALITY_OPTIONS.map((o) => o.label), QUALITY_OPTIONS.indexOf(current), (i) => {
      const tier = QUALITY_OPTIONS[i].key;
      if (tier) {
        this.change({ tier, ...TIER_DEFAULTS[tier] }, true);
        this.applyGraphics();
      } else {
        // Back to automatic takes effect on the next load, when the engine makes its own guess.
        this.change({ tier: null }, true);
      }
    }));
    row.appendChild(el('div', 'hint', current.hint + (s.tier === null ? ` Running now: ${this.tierName()}.` : '')));
    gfx.appendChild(row);
    if (s.tier) {
      const adv = el('details', 'advanced');
      adv.appendChild(el('summary', '', 'Individual effects'));
      for (const [key, label] of [['shadows', 'Shadows'], ['ao', 'Contact shadows (ambient occlusion)'], ['bloom', 'Glow (bloom)']] as const) {
        adv.appendChild(this.switchRow(label, s[key], (v) => {
          this.change({ [key]: v });
          this.applyGraphics();
        }));
      }
      gfx.appendChild(adv);
    }
    panel.appendChild(gfx);

    // Accessibility
    const a11y = el('section', 'settings-section');
    a11y.appendChild(el('div', 'eyebrow', 'Comfort and access'));
    a11y.appendChild(this.switchRow('Reduced motion', s.reducedMotion, (v) => this.change({ reducedMotion: v }), `No head bob, camera shake, zooms or sweeping camera moves; transitions become short fades.${s.reducedMotion && osPrefersReducedMotion() ? ` ${t('settings.reducedMotion.os')}` : ''}`));
    const text = el('div', 'settings-row');
    text.appendChild(el('div', 'label', 'Text size'));
    const sizes: TextSize[] = ['default', 'large', 'larger'];
    text.appendChild(this.segmented(['Default', 'Large', 'Larger'], sizes.indexOf(s.textSize), (i) => this.change({ textSize: sizes[i] }, true)));
    a11y.appendChild(text);
    a11y.appendChild(this.slider('Mouse sensitivity', s.sensitivity, 0.4, 2.5, 0.1, (v) => this.change({ sensitivity: v }), (v) => `${Math.round(v * 100)}%`));
    a11y.appendChild(this.slider(t('settings.cameraShake'), s.cameraShake, 0, 1, 0.05, (v) => this.change({ cameraShake: v }), (v) => `${Math.round(v * 100)}%`, t('settings.cameraShake.hint')));
    panel.appendChild(a11y);

    // The trail to the objective, and the HUD's two optional parts, each of those with its own key as well.
    const hud = el('section', 'settings-section');
    hud.appendChild(el('div', 'eyebrow', 'On screen'));
    hud.appendChild(this.switchRow(t('settings.guideTrail'), s.guideTrail, (v) => this.change({ guideTrail: v }), t('settings.guideTrail.hint')));
    hud.appendChild(this.switchRow(t('settings.controlsPanel'), s.controlsPanel, (v) => this.change({ controlsPanel: v }), 'The list of keys on the left. H folds it away while you play.'));
    hud.appendChild(this.switchRow(t('settings.minimap'), s.minimap, (v) => this.change({ minimap: v }), 'The map of the ship in the lower left. M hides it while you play.'));
    hud.appendChild(this.switchRow(t('settings.minimapNorth'), s.minimapNorth, (v) => this.change({ minimapNorth: v }), 'Off, the map turns so that the way you face is up. On, the bow of the ship stays at the top.'));
    hud.appendChild(this.switchRow(t('settings.orionMarker'), s.orionMarker, (v) => this.change({ orionMarker: v }), 'Four small bars on the map where ORION’s walking frame stands.'));
    panel.appendChild(hud);

    const foot = el('div', 'panel-foot');
    foot.innerHTML = '<span class="keycap">O</span> or <span class="keycap" style="margin-left:.5em">Esc</span> close';
    panel.appendChild(foot);

    const controls = (p: ParentNode) => [...p.querySelectorAll<HTMLElement>('button, input')];
    if (PanelManager.isOpen && PanelManager.activeId === 'settings') {
      // Drawn again for a choice made in it: it stays scrolled where it was, with the focus on that choice.
      const before = document.getElementById('settings-panel')!;
      const scrolled = before.scrollTop;
      const at = controls(before).indexOf(document.activeElement as HTMLElement);
      PanelManager.setContent(panel);
      panel.scrollTop = scrolled;
      if (at >= 0) controls(panel)[at].focus();
    } else {
      PanelManager.open(panel, undefined, undefined, 'settings');
      controls(panel)[0].focus({ preventScroll: true });
    }
  }

  private tierName(): string {
    const tier = getActiveEngine()?.getQualityTier();
    return QUALITY_OPTIONS.find((o) => o.key === tier)?.label ?? 'Quality';
  }

  private slider(label: string, value: number, min: number, max: number, step: number, onInput: (v: number) => void, fmt: (v: number) => string, hint?: string): HTMLElement {
    const row = el('div', 'settings-row');
    const id = `set-${label.replace(/\W+/g, '-').toLowerCase()}`;
    const lab = el('label', '', `${label}: ${fmt(value)}`);
    lab.htmlFor = id;
    const input = el('input', 'slider');
    input.type = 'range';
    input.id = id;
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    input.oninput = () => {
      const v = Number(input.value);
      lab.textContent = `${label}: ${fmt(v)}`;
      onInput(v);
    };
    row.append(lab, input);
    if (hint) row.appendChild(el('div', 'hint', hint));
    return row;
  }

  private segmented(labels: string[], selected: number, onPick: (i: number) => void): HTMLElement {
    const group = el('div', 'segmented');
    group.setAttribute('role', 'group');
    labels.forEach((label, i) => {
      const b = el('button', '', label);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(i === selected));
      b.onclick = () => {
        AudioSystem.playConfirm();
        onPick(i);
      };
      group.appendChild(b);
    });
    return group;
  }

  private switchRow(label: string, value: boolean, onChange: (v: boolean) => void, hint?: string): HTMLElement {
    const row = el('div', 'settings-row');
    const id = `set-${label.replace(/\W+/g, '-').toLowerCase()}`;
    const lab = el('label', '', label);
    lab.htmlFor = id;
    const sw = el('button', 'switch');
    sw.type = 'button';
    sw.id = id;
    sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-checked', String(value));
    sw.onclick = () => {
      const v = sw.getAttribute('aria-checked') !== 'true';
      sw.setAttribute('aria-checked', String(v));
      AudioSystem.playConfirm();
      onChange(v);
    };
    row.append(lab, sw);
    if (hint) row.appendChild(el('div', 'hint', hint));
    return row;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.keyHandler);
  }
}

export const SettingsPanel = new SettingsPanelImpl();
