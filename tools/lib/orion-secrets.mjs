// What a line of ORION's walking frame would give away, and what the player must have found before
// it may be said (docs/DESIGN.md §10.5, part 4: it must not reveal what the player has not found
// out for themselves, nor spoil what is coming).
// Written from the story, not from the frame's own table of gates (src/ship/orion/lines.ts), so
// that tools/test-orion.mjs and tools/test-orion-flow.mjs check one against the other.
//
// `known` is what the player has found: reached(beat) for how far the story has come, and `seen`,
// the rooms they have looked into.

/** [what it gives away, the words that give it away, whether the player has found it]. */
export const SECRETS = [
  ['a lock or a sealed door, before the lights', /lock|sealed|shut/i, (k) => k.reached('doorA')],
  ['the box that works a lock, before a door has been tried', /\bbox\b|bypass|hands/i, (k) => k.reached('bypassA')],
  ['the gunner\'s seat, before the bay is open', /\bseat\b/i, (k) => k.reached('gunner')],
  ['the laser and its rocks, before the Turret Bay', /laser|rock|debris|asteroid/i, (k) => k.reached('gunner') && k.seen.has('turret')],
  ['the bridge\'s chair, before the bridge', /chair|helm|pilot/i, (k) => k.reached('pilot') && k.seen.has('bridge')],
  ['the aft rooms, before they are seen', /sensors|bulkhead/i, (k) => k.seen.has('aftSpine')],
  ['the status column, before the Commons', /column/i, (k) => k.seen.has('commons')],
];

/** What the story keeps for later, whatever has been found. */
export const NEVER = /choir|kethra|sleeper|berth|strike|ending|timer|crystal|who cut|answer|solution/i;

/** What saying `text` would give away to a player who knows `known`: a list, empty when nothing. */
export function leaksOf(text, known) {
  const out = [];
  for (const [what, words, found] of SECRETS) if (words.test(text) && !found(known)) out.push(what);
  if (NEVER.test(text)) out.push('something the story keeps for later');
  return out;
}
