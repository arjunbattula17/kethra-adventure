/**
 * The ship's logs (the story bible's list, in its order): eighteen datapads and recordings, each with a
 * title, who made it and when, and what it says, in content/strings.ts as `log.<id>.title`, `.who` and
 * `.body`. The three marked `main` are on the way; the rest are there for who looks. What has been found
 * is a flag in the save, so a checkpoint keeps it.
 *
 * Plain data with no imports, so the tools in tools/ can load it straight into Node.
 */
export type LogId =
  | 'day1' | 'letter' | 'tape' | 'grammar' | 'manifest' | 'drawing' | 'drill' | '0214' | 'controllers'
  | 'coffees' | 'thaw' | 'spares' | 'last' | 'attempts' | 'brask' | 'cold' | 'gap' | 'no';

export const LOGS: readonly { id: LogId; main?: true }[] = [
  { id: 'day1' },
  { id: 'letter' },
  { id: 'tape' },
  { id: 'grammar' },
  { id: 'manifest' },
  { id: 'drawing' },
  { id: 'drill' },
  { id: '0214', main: true },
  { id: 'controllers' },
  { id: 'coffees' },
  { id: 'thaw', main: true },
  { id: 'spares' },
  { id: 'last', main: true },
  { id: 'attempts' },
  { id: 'brask' },
  { id: 'cold' },
  { id: 'gap' },
  { id: 'no' },
];

export const logFlag = (id: LogId): string => `log_${id}`;
