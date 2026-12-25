/**
 * What the cabinet's attract mode needs, in one module the host loads with import() while the ship
 * is built (DECISIONS D-55): the arcade adds nothing to the game's first download.
 */
export { attractStill, paintAttract } from './attract';
export { ArcadeScores } from './scores';
export { clear } from './draw';
