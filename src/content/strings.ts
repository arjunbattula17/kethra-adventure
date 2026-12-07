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
  'credits.kits': 'Ship interior models: Modular Sci-Fi MegaKit by Quaternius (quaternius.com). CC0.',
  'credits.textures': 'Surface textures by Poly Haven (polyhaven.com). CC0.',
  'credits.font': 'Rajdhani by Indian Type Foundry, and Atkinson Hyperlegible by the Braille Institute of America. Both SIL Open Font License 1.1.',
  'credits.three': 'Rendering by three.js (threejs.org). MIT License.',
  'credits.original': 'Made by TSA team #____: code, story, characters, sound and procedural art.',

  // Painted signage aboard the Wren.
  'sign.helm.code': 'WREN-01',
  'sign.helm.label': 'HELM',
  'sign.deck.code': 'DECK 2',
  'sign.deck.label': 'WREN',
  'sign.door.gunner': 'TURRET',
  'sign.door.pilot': 'HELM',
  'sign.box.label': 'LOCK BYPASS',
  'sign.gunner.laser': 'DEBRIS LASER',
  'sign.gunner.traverse': 'TRAVERSE',
  'sign.pilot.helm': 'HELM CTRL',
  'sign.pilot.attitude': 'ATTITUDE',
  'sign.stow': 'STOW',

  // The objective strip, in the order the game shows them (src/ship/wake).
  'objective.console.reach': 'Reach the navigation console.',
  'objective.console.restore': 'Restore the lights.',
  'objective.door.open': 'Open the door.',
  'objective.door.bypass': 'Bypass the door lock.',
  'objective.gunner.seat': 'Take the gunner’s seat.',
  'objective.clearance': 'Clear the asteroids.',
  'objective.door.other': 'Open the other door.',
  'objective.pilot.seat': 'Take the pilot’s seat.',

  // What E does, under the crosshair.
  'prompt.console': 'Open the lighting board',
  'prompt.door': 'Open the door',
  'prompt.door.sealed': 'Door sealed',
  'prompt.box': 'Open the bypass panel',
  'prompt.seat.gunner': 'Take the gunner’s seat',
  'prompt.seat.pilot': 'Take the pilot’s seat',

  // ORION, the ship's computer: one caption at a time, twelve words at most. Shown with the
  // speaker's name in front (ui/orion.ts). The story is still to be written: keep these plain.
  'orion.wake': 'Power failure. Lighting offline. Navigation reports a fault.',
  'orion.relink.open': 'Power bus down. Wire each breaker to its system. No crossing.',
  'orion.relink.hint': 'Start with the screens. That wire has the least room.',
  'orion.relink.solved': 'Power bus restored. Bringing the decks up.',
  'orion.door.locked': 'Door sealed. Lock has no power. Bypass panel beside it.',
  'orion.bypass.solved': 'Bypass holds. Door opening.',
  'orion.gunner.enter': 'Debris laser offline since the event. Seat is yours.',
  'orion.clearance.start': 'Debris closing on the hull. Clear it.',
  'orion.clearance.done': 'Hull clear. One door left.',
  'orion.pilot.enter': 'Helm is locked to a pilot. Take the seat.',
  'orion.outro': 'Helm accepted. All systems answering.',
  'orion.name': 'ORION',

  // Relink, the cabin power bus in the navigation console (src/ship/relink). The header and the
  // hardware's stencils are drawn in capitals.
  'relink.header': 'Cabin power bus',
  'relink.how': 'Wire each breaker to the port that looks the same. Wires cannot cross.',
  'relink.solved': 'Cabin power bus restored',
  'relink.junction.1': 'Sub-deck',
  'relink.junction.2': 'Junction',
  'relink.navigation': 'Navigation',
  'relink.system.screens': 'Screens',
  'relink.system.radio': 'Radio',
  'relink.system.lights': 'Lights',
  'relink.system.air': 'Air plant',
  'relink.system.doors': 'Doors',
  // Each breaker's rating, on its tag and on the wiring-standard plate.
  'relink.rating.G': '5V',
  'relink.rating.V': 'Comms',
  'relink.rating.B': '24V',
  'relink.rating.Y': '12V',
  'relink.rating.R': '48V',
  'relink.plate.maker': 'ARK Ltd',
  'relink.plate.title': 'Wiring standard',
  'relink.showOne': 'Show me one wire',
  'relink.fault': 'Lighting fault',
  'relink.fault.sub': 'Bus scrambled · relink at this console',
  'relink.wire.R': 'Red, triangle',
  'relink.wire.G': 'Green, circle',
  'relink.wire.B': 'Blue, square',
  'relink.wire.Y': 'Yellow, star',
  'relink.wire.V': 'Violet, diamond',
  // Relink's one coach mark, the first time the board opens (ui/CoachMark.ts).
  'coach.relink.title': 'Matching ports',
  'coach.relink.body': 'Drag from a port on the junction to the port that looks the same.',

  // Bypass, the door lock's hotwire box (src/ship/bypass).
  'bypass.header': 'Door lock · Bypass',
  // The instruction line under the box: the step the player is on.
  'bypass.step.1': 'Step 1: connect the feed to the right part',
  'bypass.step.2': 'Step 2: pulse when the needle is green',
  // The feed's plate beside it; door B's is torn through the second digit ('_').
  'bypass.sticker': 'Feed 12V · Cabin bus',
  'bypass.sticker.torn': 'Feed 1_V · Cabin bus',
  'bypass.sticker.pencilled': 'Feed 12V · Cabin bus',
  'bypass.plate': 'Lock · 12V DC',
  'bypass.wrong': 'Wrong feed. No current to the lock.',
  'bypass.pick': 'Touch the feed to a wire first.',
  'bypass.spark': 'Spark',
  'bypass.solved': 'Lock open',
  'bypass.rating': '· {v}V',
  'bypass.part.lock': 'Lock solenoid',
  'bypass.part.motor': 'Door motor',
  'bypass.part.lamp': 'Frame lamp',
  'bypass.part.display': 'Door display',
  'bypass.diagram.feed': 'Feed',
  'bypass.diagram.lock': 'Lock',
  'bypass.diagram.motor': 'Motor',
  'bypass.diagram.lamp': 'Lamp',
  'bypass.diagram.display': 'Display',
  'bypass.tag.1': 'Lock isolated ·',
  'bypass.tag.2': 'Do not close',
  'bypass.gauge': 'Bus stability',
  'bypass.wire': 'Wire {n}',
  'bypass.wire.named': 'Wire {n}: {part}, {v}V',
  'bypass.feed': 'The feed’s copper end',
  // Bypass's coach marks (ui/CoachMark.ts): door A's five, in order, the last two once step 2 begins,
  // and door B's one. Titles are drawn in capitals.
  'coach.bypass.power.title': 'Your power',
  'coach.bypass.power.body': '12 V from the cabin bus. Drag this copper end to a wire below.',
  'coach.bypass.parts.title': 'The door’s parts',
  'coach.bypass.parts.body': 'Each part needs a different voltage. Read the plates.',
  'coach.bypass.tag.title': 'Why it’s locked',
  'coach.bypass.tag.body': 'Someone cut the lock’s power by hand.',
  'coach.bypass.timing.title': 'Timing',
  'coach.bypass.timing.body': 'The power is unstable. Press Space when the needle is in the green.',
  'coach.bypass.bolt.title': 'The bolt',
  'coach.bypass.bolt.body': 'Three clean pulses open the lock. A miss slides it back one.',
  'coach.bypass.burned.title': 'Burned wiring',
  'coach.bypass.burned.body': 'No colours here. Follow each wire with your eyes from its part to its end.',

  // The coach mark's own buttons (ui/CoachMark.ts), and the ? that plays a puzzle's marks again.
  'coach.next': 'Next',
  'coach.done': 'Got it',
  'coach.skip': 'Skip',
  'coach.step': '{n} / {of}',
  'coach.replay': 'Show the tips again',

  // Clearance, the debris laser in the gunner's turret (src/ship/clearance).
  'clearance.wave': 'Wave {n} / {of}',
  'clearance.rocks': 'Rocks',
  'clearance.shield': 'Shield',
  'clearance.recharging': 'Shield recharging…',
  'clearance.proximity': 'Debris proximity',
  'clearance.clear': 'Hull clear',

  // The theme layer (THEME_STATS in content/tuning.ts): what each puzzle teaches.
  'stat.engineering.relink': '+1 Engineering. You read circuits faster.',
  'stat.perception.bypass': '+1 Perception. You spot movement sooner.',
  'stat.engineering.clearance': '+1 Engineering. You read worn labels.',

  // The controls panel on the left (src/ui/ControlsPanel.ts): a key and one word.
  'controls.panel.title': 'Controls',
  'controls.word.move': 'Move',
  'controls.word.look': 'Look',
  'controls.word.interact': 'Interact',
  'controls.word.pause': 'Pause',
  'controls.word.hide': 'Hide controls',
  // The tab on the panel's edge (a chevron): what a click on it does.
  'controls.tab.hide': 'Hide the controls',
  'controls.tab.show': 'Show the controls',
  'controls.word.draw': 'Draw a wire',
  'controls.word.cursor': 'Move the cursor',
  'controls.word.pick': 'Pick up · put down',
  'controls.word.clear': 'Clear a wire',
  'controls.word.reset': 'Reset the board',
  'controls.word.close': 'Close',
  'controls.word.probe': 'Touch a wire',
  'controls.word.spark': 'Spark',
  'controls.word.aim': 'Aim',
  'controls.word.fire': 'Fire',

  // The pilot room's screens, and the end card (src/ui/EndCard.ts). The second line is a
  // placeholder until the story is written.
  'helm.locked': 'Helm locked',
  'helm.live': 'Helm accepted',
  'end.line': 'The Wren is awake. Where is the crew?',
  'end.credits': 'Credits',
  'end.title': 'Back to title',
  'end.returning': 'Returning to the title in {n} s',

  // Settings added with the redesign.
  'settings.controlsPanel': 'Show controls panel',
  'settings.minimap': 'Show minimap',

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
