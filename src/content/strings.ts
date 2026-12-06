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

  // The console's boot (src/core/GameFlow.ts, bootConsole), in the letterbox while the scan runs.
  'boot.caption.online': 'Navigation online. Reserve power routed to long-range scan.',
  'boot.caption.stranded': 'You are stranded, alone, in a galaxy no chart has ever mapped.',
  'boot.caption.truth': 'Somewhere out there is the truth — and a way home.',

  // MG2 Canopy (src/planets/kethra/canopy).
  'mg2.objective': 'Bring the skiff down through the canopy to the landing.',
  'mg2.eyebrow': 'Descent · layer {n} of 5',
  'mg2.hull': 'Hull',
  'mg2.key.steer': 'Steer',
  'mg2.key.lamp': 'Mouse aims the lamp',
  'mg2.key.brake': 'Brake',
  'mg2.orion.start': 'ORION: Lamp’s yours. The canopy’s asleep: wake what you need.',
  'mg2.orion.pods': 'ORION: No lantern below. Only what you light is there.',
  'mg2.orion.sway': 'ORION: Those limbs are moving. Wait for the gap.',
  'mg2.orion.moth': 'ORION: Something big under us, and it’s lighting the way.',
  'mg2.orion.drop': 'ORION: Landing lights. Narrow drop. Slow and straight.',
  'mg2.orion.climb': 'ORION: Hull’s complaining. Climbing back to where it was clear.',
  'mg2.orion.down': 'ORION: Down. Welcome to Kethra.',
  'mg2.stat.traversal': 'Traversal 2: the skiff answers faster.',
  'mg2.stat.perception': 'Perception 2: pods stay lit longer.',
  'mg2.stat.engineering': 'Engineering 2: a wider lamp.',
  // Kethra's grove (src/planets/kethra): the objective as the work goes, what the machines say
  // when touched out of turn or again, and ORION's lines as the grove wakes.
  'kethra.objective.arrive': 'Follow the lit road north to the crossing.',
  'kethra.objective.arrive.note': 'Something small is waiting by the road.',
  'kethra.objective.work': 'Mend the light roots (west) and open the sluice gates (east).',
  'kethra.objective.work.note': 'Then climb the stair to the Heart. The signs at the crossing point the way.',
  'kethra.objective.sluice': 'Open the sluice gates, east of the crossing.',
  'kethra.objective.roots': 'Mend the light roots, west of the crossing.',
  'kethra.objective.rite': 'Climb the stair and answer the Heart at the call-stone.',
  'kethra.objective.awake': 'The Heart is awake. Look around, or take the skiff back to the Wren.',
  'kethra.roots.done': 'Light roots mended. The lamps are waking along the roads. Engineering +1.',
  'kethra.roots.already': 'The roots are joined, each to its own sign. Light is moving in them.',
  'kethra.sluice.done': 'Sluice gates open. The stream is running. Perception +1.',
  'kethra.sluice.already': 'All ten gates stand open. The water is running.',
  'kethra.rite.notyet': 'The call-stone is dark and dry. The Heart needs light in its roots and water in its channels first.',
  'kethra.rite.done': 'The Cistern Heart wakes. Insight +1, Archaeology +2.',
  'kethra.rite.already': 'The dial is warm. The Heart has been answered.',
  'kethra.orion.arrive': 'ORION: Four machines are still running down here. One is coming to look at you.',
  'kethra.orion.roots': 'ORION: Lamps are lighting along every road.',
  'kethra.orion.sluice': 'ORION: Water’s moving. Some of it is going uphill.',
  'kethra.orion.ready': 'ORION: The thing on the hill has started to glow. I think it is waiting for you.',
  'kethra.orion.wake': 'ORION: The Heart’s awake. Look at the valley.',

  // First light (src/ship/FirstLight.ts).
  'firstlight.orion.plot': 'ORION: Plot holds. {cells} cells.',
  'firstlight.hold': 'Hold to fire the drive',

  // The cruise (src/galaxy/CruiseScene.ts).
  'cruise.orion.burn': 'ORION: Burn started. {days} days.',
  'cruise.orion.day3': 'ORION: Day three. Nothing to report. That’s the good kind.',
  'cruise.day': 'Day {day}',
  'cruise.title.vessek': 'Vessek Anchorage',
  'cruise.title.level': 'Level {n}',

  // MG1 Belt Run (src/ship/beltrun), on the navigation console's centre screen. The label.*, key.*,
  // *.title, *.sub and note.* lines are drawn on that screen, in capitals; the orion.* lines are captions.
  'mg1.label.shields': 'Shields',
  'mg1.label.kethra': 'Kethra',
  'mg1.label.wren': 'Wren',
  'mg1.label.unit': 'Mkm',
  'mg1.key.steer': 'Steer',
  'mg1.key.climb': 'Climb · dive',
  'mg1.boot.title': 'Navigation online',
  'mg1.boot.sub': 'Long-range scan',
  'mg1.found.title': 'Kethra located',
  'mg1.found.sub': 'Asteroid belt across the approach',
  'mg1.overload.title': 'Shields overloaded',
  'mg1.overload.sub': 'Pulled off course',
  'mg1.recal.title': 'Recalibrating navigation',
  'mg1.recal.sub': 'Returning to the start of the lane',
  'mg1.win.title': 'Destination reached',
  'mg1.win.sub': 'Kethra · course locked · {days} days · {cells} cells',
  'mg1.note.insight': 'Insight 2 · rocks on your line are flagged',
  'mg1.note.offer': 'Enter · ORION flies the lane',
  'mg1.note.auto': 'ORION has the helm',
  'mg1.orion.start': 'ORION: The belt lies between us and Kethra. Fly the approach here, and I’ll lock the course you prove.',
  'mg1.orion.hit2': 'ORION: Shields took that one. Two left.',
  'mg1.orion.hit1': 'ORION: One shield left. Give the big ones room.',
  'mg1.orion.overload': 'ORION: Shields overloaded, and we’re off the lane. No harm done.',
  'mg1.orion.again': 'ORION: Back at the start of the lane. I’ve picked a quieter line through.',
  'mg1.orion.offer': 'ORION: I can fly this one if you like. Press Enter.',
  'mg1.orion.auto': 'ORION: I have the helm. Watch the gaps I take.',
  'mg1.orion.win': 'ORION: Approach proven, course locked. You’re welcome.',

  // Shown under the spinner while a scene loads. One per load, in order.
  'loading.lore.1': 'Anchorage rule: when the sky goes white, shut everything down.',
  'loading.lore.2': 'Kethra’s tenders run on water, not light. It is why they are still running.',
  'loading.lore.3': 'Three ARK Ltd freighters went quiet in the Kessic Drift.',
  'loading.lore.4': 'No Kindling carving mentions a war. Only light, water, and home.',
  'loading.lore.5': 'The Anchorage has tried to leave four times.',
  'loading.lore.6': 'Something under Isilthe’s sea repeats the same signal on a fixed cycle.',
  // Shown on the loading screen when a scene change can't finish (GameFlow.go).
  'loading.failed.title': 'Something didn’t load',
  'loading.failed.body': 'Part of the game couldn’t be loaded. Check the connection, then reload. Your journey is saved at the last place you arrived.',
  'loading.failed.reload': 'Reload',

  // Galaxy map: clicking a world whose charts aren't compiled yet shows the scanner's note.
  'map.uncharted.vessek': 'Scanner: about twenty hulls moored in a ring. Some still have power.',
  'map.uncharted.orrun': 'Scanner: metal under the dunes, in shapes that don’t erode.',
  'map.uncharted.isilthe': 'Scanner: the repeating signal originates here, somewhere under the sea.',
  'map.uncharted.default': 'Detailed charts for this world have not been compiled yet.',
  'map.uncharted.kethra': 'Scanner: chlorophyll-analog absorption on the first orbit past the belt.',
  'map.solar.title': 'Solar Chart',
  'map.solar.subtitle': 'Uncharted system · plotted by the Wren',
  'map.hint.solar': 'Click a world to select it · Esc to close',
  'map.hint.surface': 'Scroll to zoom · Esc for the solar chart',
  'map.status.here': 'You are here',
  'map.status.inRange': 'In scanner range',
  'map.status.outOfRange': 'Out of scanner range',
  'map.contact.unresolved': 'Unresolved contact',
  'map.data.orbit': 'Orbit',
  'map.data.distance': 'From the Wren',
  'map.data.flight': 'Flight time',
  'map.data.flightValue': '{days} days + {margin} margin',
  'map.data.rings': 'Rings',
  'map.data.yes': 'Yes',
  'map.data.no': 'No',
  'map.data.unknown': '—',
  'map.action.setCourse': 'Set course',
  'map.action.surface': 'Surface chart',
  'map.action.back': 'Back to solar chart',
  'map.action.noRange': 'Out of range',
  'map.action.here': 'Already here',
  'map.action.notReady': 'No landing charts yet',
  'map.legend.surveyed': 'Surveyed world',
  'map.legend.unsurveyed': 'Unresolved contact',
  'map.legend.wren': 'The Wren',
  'map.legend.range': 'Scanner range',
  'map.legend.belt': 'Asteroid belt',
  'map.label.wren': 'WREN',
  'map.label.star': 'STAR',
  // The chart's list of places. "Survey" is kept for the count of optional finds (src/journal/Survey.ts).
  'map.survey.title': 'Sites',
  'map.survey.objective': 'Objective',
  'map.poi.unexplored': 'Unexplored site',
  'map.scale': '10 m',
  'map.kethra.region.landing': 'Landing',
  'map.kethra.region.crossing': 'The crossing',
  'map.kethra.region.hollow': 'Root Hollow',
  'map.kethra.region.sluice': 'Sluice steps',
  'map.kethra.region.heart': 'The Heart',
  'map.vessek.region.hall': 'Lantern Bay',
  'map.vessek.region.school': 'School hold',
  'map.vessek.region.tanker': 'Hydroponics tanker',
  'map.vessek.region.junction': 'Aft junction',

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
  'title.chapters': 'Chapters',
  'title.controls': 'Controls',
  'title.settings': 'Settings',
  'title.menuLabel': 'Main menu',
  'title.noSave': 'No saved journey yet',
  'title.saveUnreadable': 'The saved journey could not be read',
  'title.closeHint': 'Esc to close',
  // The chapter list (src/ui/ChapterSelect.ts).
  'chapters.note': 'Start at any level. Each one stands on its own.',
  'chapters.note.replace': 'Start at any level. Starting one replaces your saved journey.',
  'chapters.from.start': 'From the beginning',
  'chapters.from.own': 'From your own arrival',
  'chapters.from.standIn': 'With a first playthrough’s skills',
  'chapters.confirm': 'Press again to replace your saved journey',
  'toast.continue': 'Continuing your saved journey.',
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

  // The ending (EndingScene): four lines, then the credits.
  'ending.line.1': 'Every name in the Anchorage ledger, and every log the Wren kept.',
  'ending.line.2': 'Light carries them now, out past the Kessic Drift.',
  'ending.line.3': 'Under Isilthe’s sea, the Choir is still singing.',
  'ending.line.4': 'This time, someone knows how to answer it.',
  'ending.lede': 'The Wren woke up, learned to read the light of a dead civilisation, and used it to call for help. Isilthe is next.',

  // Progression.
  'toast.scanner.resolved': 'Deep Scanner online. A ring of ships resolves at 95 Mkm.',
  // Back aboard after MG1: the one thing to do next, and what's there if the player wants it.
  'objective.exploreKethra': 'Explore Kethra: set course at the navigation console.',
  'objective.exploreKethra.note': 'Optional: the travel logs, the repair station, and whatever the crew left lying around.',
  'objective.afterScanner': 'The scanner found a ring of ships near Vessek. Someone out there still has power.',

  // Painted signage aboard the Wren.
  'sign.helm.code': 'WREN-01',
  'sign.helm.label': 'HELM',

  // Journal: the pre-departure brief, the first entry in the travel logs.
  'log.brief.title': 'Contract Brief — ARK Ltd Survey 7',
  'log.brief.body':
    '"Three freighters on the Kessic Drift run have gone silent in four years: no distress calls, no wreckage. A broker in port sold us a nav fragment from the Drift’s edge showing a star where none is charted. Survey the region, record everything, and turn back at the first sign of trouble. Two crew in cold sleep for the crossing; the survey lead stands watch."',
  'log.brief.timestamp': 'Day 0',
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
