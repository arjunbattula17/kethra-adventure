/**
 * The Wren from above, as titleShip.ts builds it: the edge of the hull from its nose, down the starboard
 * side, to its stern, as [x, z] in hull axes (+X nose, +Z starboard). The port side is its mirror. For
 * the screens aboard that draw the ship; tools/test-ship.mjs holds it to the model.
 */
export const HULL_PLAN: ReadonlyArray<readonly [x: number, z: number]> = [
  [6.3, 0],
  [6.25, 0.65],
  [6.06, 0.88],
  [5.07, 1.06],
  [2.79, 1.18],
  [2.79, 1.59],
  [2.22, 2.36],
  [1.17, 2.95],
  [-1.34, 3.18],
  [-3.0, 4.48],
  [-3.0, 5.19],
  [-5.8, 5.19],
  [-5.8, 4.48],
  [-5.56, 4.48],
  [-4.85, 3.07],
  [-5.37, 2.89],
  [-5.37, 1.0],
  [-5.61, 0.47],
  [-5.61, 0],
];

/** Lays the plan down as a closed path, port side and all; `at` puts a point of the hull on the canvas. */
export function traceHullPlan(ctx: CanvasRenderingContext2D, at: (x: number, z: number) => [number, number]): void {
  ctx.beginPath();
  for (const [x, z] of HULL_PLAN) ctx.lineTo(...at(x, z));
  for (let i = HULL_PLAN.length - 1; i >= 0; i--) ctx.lineTo(...at(HULL_PLAN[i][0], -HULL_PLAN[i][1]));
  ctx.closePath();
}
