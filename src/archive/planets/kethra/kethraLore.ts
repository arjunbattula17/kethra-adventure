// Kethra's lore documents: what the Kindling cut into the grove's four standing stones (LORE.md,
// "Level 2"). The first three stand beside the roads, one near each piece of work, and each says in
// the Kindling's own words how that work is done; they are the level's instructions for anyone who
// reads before touching. The fourth stands by the Heart's ring and is the story: the Kindling's last
// carving, which Vessek's ledger later connects to (VessekScene, the kethra_kindling_record clue).
//
// `unlocked` is false on every entry: each is unlocked by reading its stone.

import type { JournalLogEntry } from '../../core/GameState';

export const KETHRA_LORE_ENTRIES: JournalLogEntry[] = [
  {
    id: 'kethra_frag_first',
    title: 'Standing stone — the water',
    body: '"First, the water. Nothing in the grove wakes dry. The steps hold ten gates, and the channel fills from the bottom: open the gates in the order they were numbered, the least first. Open one out of its turn and all ten fall shut, and the count is begun again. We built it so on purpose. Water is to be lifted with care."',
    corrupted: false,
    timestamp: 'Kindling era · by the bridge',
    unlocked: false,
  },
  {
    id: 'kethra_frag_between',
    title: 'Standing stone — the light',
    body: '"Light is carried, not made. The lantern tree makes it, and four roots carry it out to the lamps: one root to a colour, and each root wears its colour’s sign. The sockets wear the signs too. Join like to like. A root set in the wrong socket carries ▓▓▓▓ and will let go again."',
    corrupted: true,
    timestamp: 'Kindling era · the Root Hollow',
    unlocked: false,
  },
  {
    id: 'kethra_frag_last',
    title: 'Standing stone — the breath',
    body: '"When there is water in the channels and light in the roots, breathe. The Heart sings first, a little more each time. Give each song back as it was sung. It does not ask for a fine voice. It asks to know that someone is listening."',
    corrupted: false,
    timestamp: 'Kindling era · at the stair’s foot',
    unlocked: false,
  },
  {
    id: 'kethra_kindling_record',
    title: 'Last Carving Before the Silence',
    body: `"...and on the ▓▓▓▓ day the sky above every terrace turned white at once — not a fire spreading from one bough to the next, but every light in the world called home in the same breath, everywhere, together. There was no ▓▓▓▓ before it. There was no warning carved anywhere that we have found. [DATA INCOMPLETE — remaining stanzas illegible] ...if it comes again, let whoever reads this know it has happened ▓▓▓▓ before..."`,
    corrupted: true,
    timestamp: 'Kindling era · final recorded carving',
    unlocked: false,
  },
];
