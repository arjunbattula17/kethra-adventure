/**
 * What is built at Carrow's workbench before the run (the story bible, act 3), what each takes, and what
 * makes it stronger. What is always there to be used is found on the way: nobody comes to the bench without
 * enough. The better of each pair is something a player has gone a little out of their way for.
 *
 * Plain data with no imports, so tools/test-story.mjs loads it straight into Node.
 */
export type ItemId = 'plating' | 'meridianPlate' | 'cells' | 'tools' | 'resin' | 'syrup';

export interface Recipe {
  part: 'patch' | 'fuse' | 'sealant';
  /** What it is made of. */
  base: ItemId;
  /** Any one of these makes it a strong one. */
  better: ItemId[];
}

export const RECIPES: readonly Recipe[] = [
  { part: 'patch', base: 'plating', better: ['meridianPlate'] },
  { part: 'fuse', base: 'cells', better: ['tools'] },
  { part: 'sealant', base: 'resin', better: ['syrup'] },
];

/** Given to anybody who has come this far without them: the story has been past each on the way. */
export const ALWAYS: readonly ItemId[] = ['plating', 'cells', 'resin'];
