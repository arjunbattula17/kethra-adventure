// What a line of ORION's walking frame would give away, and what the player must have found before
// it may be said (docs/DESIGN.md §10.5, part 4: it must not reveal what the player has not found
// out for themselves, nor spoil what is coming).
//
// Written from the story as the game tells it, and never from the frame's own table of gates
// (src/ship/orion/lines.ts), so that a line gated wrongly is caught: the beats, and what each door,
// box, seat and room tells the player when they come to it (src/ship/wake/beats.ts and
// src/ship/wake/WakeDirector.ts), in the game's own words for it (src/content/strings.ts). TOLD, at
// the end, holds the list to those words: tools/test-orion.mjs checks that each of the game's own
// lines would be a leak a beat, or a room, before the player hears it, and is none after.
//
// `known` is what the player has found: reached(beat) for how far the story has come, and `seen`,
// the rooms they have looked into. Where the player is told a thing part-way through a beat, it is
// theirs from the next one.

const from = (beat) => (k) => k.reached(beat);
const saw = (...rooms) => (k) => rooms.some((id) => k.seen.has(id));
const both = (a, b) => (k) => a(k) && b(k);

/** The rooms beyond the aft passage. */
const AFT = ['cargo', 'portEngine', 'stbdEngine', 'portLink', 'stbdLink', 'driveCore'];

/** [what it gives away, the words that give it away, whether the player has found it]. */
export const SECRETS = [
  // Level 1, the blackout. The frame sleeps through it.
  ['anything at all, before the lights are back', /\S/, from('doorA')],
  // Level 2. The objective is to reach the Flight Bay; that its doors will not open, that a box beside
  // each works its lock, and that the lock has no power, the player learns by trying one (tryDoor).
  ['that a door is locked, sealed or shut to them, before they have tried one', /\b(un|dead)?lock(s|ed|ing)?\b|\bseal(s|ed)?\b|\bshut\b|\bjammed\b|\bstuck\b|\b(will|does) not open\b|\bcannot open\b/i, from('bypassA')],
  ['the box that works a lock, before they have tried its door', /\bbox(es)?\b|\bbypass|\bpanel\b|\bhot-?wire|\bhands?\b|\bfingers\b/i, from('bypassA')],
  // Told by the tag inside the box, while they are at it.
  ['that the lock was cut by hand, before they have had the box open', /\bcut\b|\bby hand\b|\bon purpose\b|\bdeliberate|\bisolated\b|\bsabotage|\btamper|\bsomeone (did|has|took|pulled|closed|wanted|broke)\b/i, from('flightSeat')],
  ['that the bay\'s two locks are one circuit, before both have opened', /\bshare\b|\bcircuit\b|\bboth (doors |locks )?(are )?(now )?open/i, from('flightSeat')],
  ['the flight seat, before the bay is open', /\bseats?\b|\bcontrols\b/i, from('flightSeat')],
  // Seen from the bay's door: what the room is for, and the rocks drifting beyond the dome.
  ['that the ship is flown from there, and the rocks outside, before the Flight Bay is open and seen', /\bfl(y|ies|ying|own|ew)\b|\bsteer|\bthrusters?\b|\brocks?\b|\bdebris\b|\basteroids?\b/i, both(from('flightSeat'), saw('turret'))],
  ['where they are to fly, before they have taken the seat and been told', /\bkethra\b|\bplanet\b|\bhull\b|\bclear of\b/i, from('approach')],
  // Level 3.
  ['that the bridge is where they go next, before they have reached Kethra', /\bbridge\b|\bhelm\b|\bcockpit\b|\bforward\b/i, from('doorB')],
  ['that the bridge is locked as well, before they have tried its door', /\b(bridge|helm|another|second|other|next|last|one)\b.*\block|\block.*\b(bridge|helm|as well|left|to go)\b|\bso is the\b/i, from('bypassB')],
  ['the pilot\'s seat, before the bridge is open', /\bpilot/i, from('pilot')],
  ['what stands on the bridge, before it is seen', /\bchairs?\b|\bcanopy\b|\blocked to a pilot\b/i, both(from('pilot'), saw('bridge'))],
  // The rooms, each its own to show; what is wrong aft, ORION says in the passage there.
  ['the Watch Room, before it is seen', /\bwatch room\b/i, saw('watch')],
  ['the Commons, before it is seen', /\bcommons\b|\bcolumn\b|\bmugs?\b|\bgalley\b/i, saw('commons')],
  ['Electrical, before it is seen', /\belectrical\b|\bbreakers?\b/i, saw('electrical')],
  ['the aft sensors, before the aft passage and what is beyond it', /\bsensors?\b|\bbulkhead\b/i, both(saw('aftSpine'), saw(...AFT))],
  ['the hold, before it is seen', /\bhold\b|\bcargo\b|\bcases?\b|\bhoist\b/i, saw('cargo')],
  ['the port engine, before it is seen', /\bport engine\b|\bengine one\b|\bhalf of everything\b/i, saw('portEngine')],
  ['the starboard engine, before it is seen', /\bstarboard engine\b|\bengine two\b|\bother half\b/i, saw('stbdEngine')],
  ['the engines, before either is seen', /\bengines?\b/i, saw('portEngine', 'stbdEngine')],
  ['the drive core, before it is seen', /\bcore\b|\brail\b|\bcontainment\b/i, saw('driveCore')],
];

/**
 * What it never says, whatever has been seen: how the voyage ends and what decides it; what the player
 * learns only by checking a thing aft or trying a sealed door, which nothing tells the frame they have
 * done; and what the story has not told yet.
 */
export const NEVER = new RegExp(
  [
    /\bhome\b|\badrift\b|\bdrifts\b|\brescue|\bstrand|\bending\b|\baccepted\b|\brough(er)?\b|\bsmooth ride\b|\bstrikes?\b|\bstruck\b|\bhits? (us|the ship|you)\b/,
    /\b(sat|sit|stand|stay|keep) still\b|\bstill too long\b|\bidle\b|\btimer\b|\bmistakes?\b|\bhints?\b|\bforgiven\b/,
    /\btook the worst\b|\btrim\b|\bbanked\b|\bmid-lift\b|\bbrake\b|\bthrough all of it\b/,
    /\binfirmary\b|\bsecurity\b|\bsurvey\b|\blife support\b|\bcomms\b|\bradio\b|\bdeflector|\bfield\b/,
    /\bchoir\b|\bisilthe\b|\bkindling\b|\bwhite sky\b|\bcrystal|\bcold sleep\b|\bwho cut\b|\banswer\b|\bsolution\b/,
  ]
    .map((r) => r.source)
    .join('|'),
  'i',
);

/** What saying `text` would give away to a player who knows `known`: a list, empty when nothing. */
export function leaksOf(text, known) {
  const out = [];
  for (const [what, words, found] of SECRETS) if (words.test(text) && !found(known)) out.push(what);
  if (NEVER.test(text)) out.push('something the story keeps for later');
  return out;
}

/**
 * Lines of the game's own that tell the player something, each with the beat from which it is theirs,
 * or null for one the frame may never say the like of; and the room that shows it, if one does.
 */
export const TOLD = [
  ['orion.door.locked', 'bypassA'],
  ['prompt.door.sealed', 'bypassA'],
  ['prompt.box', 'bypassA'],
  ['objective.door.bypass', 'bypassA'],
  ['orion.bypassA.clean', 'bypassA'],
  ['coach.bypass.tag.body', 'flightSeat'],
  ['orion.turret.both', 'flightSeat'],
  ['objective.flight.seat', 'flightSeat'],
  ['orion.flight.enter', 'flightSeat', 'turret'],
  ['objective.approach', 'approach'],
  ['approach.brief', 'approach'],
  ['orion.approach.done', 'doorB'],
  ['objective.door.other', 'doorB'],
  ['orion.bypassB.clean', 'bypassB'],
  ['orion.bypassB.mistakes', 'bypassB'],
  ['orion.bypassB.hints', 'bypassB'],
  ['objective.pilot.seat', 'pilot'],
  ['orion.pilot.enter', 'pilot', 'bridge'],
  ['orion.aft.ask', 'doorA', 'aftSpine'],
  ['sign.commons.galley', 'doorA', 'commons'],
  ['prompt.aft.cargo', 'doorA', 'cargo'],
  ['prompt.aft.portEngine', 'doorA', 'portEngine'],
  ['prompt.aft.stbdEngine', 'doorA', 'stbdEngine'],
  ['prompt.aft.driveCore', 'doorA', 'driveCore'],
  ['orion.aft.cargo', null],
  ['orion.aft.portEngine', null],
  ['orion.aft.stbdEngine', null],
  ['orion.aft.driveCore', null],
  ['aft.complete', null],
  ['orion.sealed.infirmary', null],
  ['orion.sealed.security', null],
  ['orion.sealed.survey', null],
  ['orion.sealed.lifeSupport', null],
  ['orion.sealed.comms', null],
  ['orion.sealed.deflectors', null],
  ['orion.outro.smooth', null],
  ['orion.outro.rough', null],
  ['orion.outro.rougher', null],
  ['orion.outro.noHints', null],
  ['orion.strike', null],
  ['end.rough.line', null],
  ['end.smooth.line', null],
  ['end.stranded.line', null],
  ['end.stranded.why', null],
];
