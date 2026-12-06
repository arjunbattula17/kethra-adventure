/**
 * The string table: player-facing text lives here, keyed `area.item`, so a writer or translator can
 * change words without touching scene code. Story facts come from LORE.md; lines here are written
 * from it, never the other way round.
 *
 * Coverage: every string added from the lore pass on is here. Older text (tutorial cards, dialogue
 * trees, journal logs) still sits next to the code that shows it; moving it in is a backlog item.
 */
export const STRINGS = {
  // Opening cinematic. One line on screen at a time; IntroScene times each one at
  // 2.5 s + 0.35 s per word, so edits here retime the sequence automatically.
  'intro.line.background': 'Day 23 past the Kessic Drift, hunting lost ships.',
  'intro.line.event': 'Then the sky went white. The Wren went dark.',
  'intro.line.status': 'Emergency power only. No engines, no charts, no familiar stars.',
  'intro.line.goal': 'Get the Wren flying. Find the way home.',
  'skip.hold': 'Hold to skip',
  'skip.key': 'Space',

  // Shown under the spinner while a scene loads. One per load, in order.
  'loading.lore.1': 'The Wren is a survey ship: built to look, not to fight.',
  'loading.lore.2': 'Three ARK Ltd freighters went quiet in the Kessic Drift.',
  'loading.lore.3': 'ORION keeps the ship’s log. It does not sleep.',
  // Shown on the loading screen when a scene change can't finish (GameFlow.go).
  'loading.failed.title': 'Something didn’t load',
  'loading.failed.body': 'Part of the game couldn’t be loaded. Check the connection, then reload. Your journey is saved at the last checkpoint.',
  'loading.failed.reload': 'Reload',

  // Title screen. title.name is the game's working title (DECISIONS D-17): change it here.
  'title.kicker': 'A deep-space survey',
  'title.name': 'Kethra',
  'title.tagline': 'Your ship went dark past the edge of the charts.\nWake it up.',
  // The title's corner labels: decoration, not readouts. The first is split on '//'.
  'title.hudTrack': 'Exploration // Research // Survival',
  'title.hudPlace': 'Beyond the Kessic Drift',
  'title.hudPlaceSub': 'Uncharted system',
  'title.hudEnd': 'The universe awaits',
  'title.hudSignal': 'Signal // Isilthe',
  // The corner readouts as New game's black hole forms (ui/titleDevour.ts).
  'title.void.place': 'Gravitational anomaly',
  'title.void.placeSub': 'Mass reading off scale',
  'title.void.end': 'Signal lost',
  'title.void.signal': 'Lensing // Collapse',
  'title.continue': 'Continue',
  'title.newGame': 'New game',
  'title.controls': 'Controls',
  'title.settings': 'Settings',
  'title.menuLabel': 'Main menu',
  'title.noSave': 'No saved journey yet',
  'title.saveUnreadable': 'The saved journey could not be read',
  'title.closeHint': 'Esc to close',
  'toast.continue': 'Continuing your saved journey.',
  'pause.restart': 'Restart from checkpoint',
  'toast.saveUnreadable': 'Your saved journey could not be read. Starting a new one.',

  // Controls screen. Keep in step with the code (README.md has the same list).
  'controls.note': 'The game teaches each of these the first time you need it.',

  // Credits. Required attribution for the CC BY planet maps (docs/ASSETS.md).
  'credits.planets': 'Planet maps adapted from Solar System Scope textures (solarsystemscope.com), based on NASA imagery. CC BY 4.0.',
  'credits.kits': 'Ship interior and grove models: Modular Sci-Fi MegaKit and Stylized Nature MegaKit by Quaternius (quaternius.com). CC0.',
  'credits.textures': 'Surface textures and Kethra’s small tree by Poly Haven (polyhaven.com). CC0.',
  'credits.font': 'Rajdhani by Indian Type Foundry, and Atkinson Hyperlegible by the Braille Institute of America. Both SIL Open Font License 1.1.',
  'credits.three': 'Rendering by three.js (threejs.org). MIT License.',
  'credits.original': 'Made by TSA team #____: code, story, characters, sound and procedural art.',

  // Painted signage aboard the Wren.
  'sign.helm.code': 'WREN-01',
  'sign.helm.label': 'HELM',

} as const;

export type StringKey = keyof typeof STRINGS;

/** The string for `key`, with any `{name}` placeholders filled from `vars`. */
export function t(key: StringKey, vars?: Record<string, string>): string {
  const s: string = STRINGS[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, name: string) => vars[name] ?? m) : s;
}

/** Words in a string, for timing on-screen text by reading pace. */
export function wordCount(text: string): number {
  return text.trim().split(/\s+/).length;
}

/** The start of a text for a one-line summary, cut at a word and marked as cut. */
export function excerpt(text: string, max = 80): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 1))}…`;
}

/** A string with `{name}` placeholders filled in, e.g. format('map.data.flightValue', { days: 6, margin: 2 }). */
export function format(key: StringKey, values: Record<string, string | number>): string {
  return t(key).replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? `{${name}}`));
}
