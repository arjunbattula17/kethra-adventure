import type { GameId } from './scoreRules';
import { previewCargo, previewHull, previewPerimeter } from './previews';

/** The three games as the menu and the attract mode name them (DECISIONS D-55). */
export interface GameInfo {
  id: GameId;
  title: string;
  /** One line under the title. */
  line: string;
  /** What the score counts, in the high-score table ('' for points). */
  unit: string;
  preview: (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, t: number) => void;
}

export const GAMES: GameInfo[] = [
  { id: 'perimeter', title: 'PERIMETER', line: 'BREAK THE DEBRIS. HOLD THE RING.', unit: '', preview: previewPerimeter },
  { id: 'hullBreaker', title: 'HULL BREAKER', line: 'KNOCK THE CORRODED PLATES LOOSE.', unit: '', preview: previewHull },
  { id: 'cargoShift', title: 'CARGO SHIFT', line: 'SLIDE THE PRIORITY CRATE ONTO THE LIFT.', unit: ' ★', preview: previewCargo },
];

export const gameInfo = (id: GameId): GameInfo => GAMES.find((g) => g.id === id)!;
