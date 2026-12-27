/**
 * What the debug harness can do to whatever mini-game or puzzle is running: win it or fail it on
 * the spot. A game registers itself while it runs and unregisters when it ends. With no harness
 * loaded this is one variable and costs nothing.
 */
export interface MiniGameHooks {
  name: string;
  win(): void;
  fail(): void;
}

let active: MiniGameHooks | null = null;

export function registerMiniGame(hooks: MiniGameHooks): () => void {
  active = hooks;
  return () => {
    if (active === hooks) active = null;
  };
}

export function activeMiniGame(): MiniGameHooks | null {
  return active;
}

/**
 * What the automated tests may finish outright (tools/test-wake-flow.mjs plays the route with real
 * keys and solves only the puzzles' insides): `window.__kethra.solve('relink')`. A puzzle registers
 * its solver while it can be solved; solving one that is not registered does nothing and says so.
 */
export type Solvable = 'wiring' | 'relink' | 'bypass' | 'clearance' | 'coolant' | 'thaw' | 'eva' | 'craft' | 'check';
const solvers = new Map<string, () => void>();

export function registerSolver(name: Exclude<Solvable, 'wiring'>, solve: () => void): () => void {
  solvers.set(name, solve);
  return () => {
    if (solvers.get(name) === solve) solvers.delete(name);
  };
}

/** Runs a registered solver; 'wiring' is the brief's name for Relink. Returns whether one ran. */
export function solve(name: Solvable): boolean {
  const run = solvers.get(name === 'wiring' ? 'relink' : name);
  if (!run) return false;
  run();
  return true;
}
