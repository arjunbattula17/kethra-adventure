// The cutscenes, and how to reach each: shared by tools/capture-cutscenes.mjs (their pictures) and
// tools/perf-scenes.mjs (their frames in real time). The functions run in the page.

/** In the flight: the seat is taken once the ship is there to take it in. */
const FLYING = () => {
  const d = window.__DEBUG__;
  if (d?.engine.getCurrentScene()?.kind === 'ApproachScene') return d.flow.state === 'flight';
  if (d?.flow.state === 'ship' && !d.flow.isTransitioning() && !window.__seated) {
    window.__seated = true;
    void d.flow.director.takeFlightSeat();
  }
  return false;
};
/** Every cutscene: the address it starts from, when to stop the clock, what starts it (and what has to be ready before), and its stills. */
export const SCENES = {
  blackhole: {
    seconds: 6,
    query: '',
    ready: () => !!document.querySelector('.title-screen.backdrop-live'),
    start: async () => {
      const s = window.__DEBUG__.engine.getCurrentScene();
      s.prelink?.();
      await s.singularity?.linking;
      [...document.querySelectorAll('.title-btn')].find((b) => /New game/.test(b.textContent)).click();
    },
    at: [0.3, 1.0, 1.25, 1.7, 2.65, 3.3, 4.1, 4.9, 5.5, 5.95],
    clock: () => window.__DEBUG__.engine.getCurrentScene()?.singularity?.t,
  },
  intro: {
    seconds: 20.4,
    query: 'newGame=1',
    ready: () => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'IntroScene' && window.__DEBUG__.flow.state === 'intro',
    start: () => {},
    at: [0.2, 2, 4.5, 6.2, 6.6, 6.9, 7.4, 8.4, 10, 11.1, 12.2, 13.4, 14.6, 15.4, 15.8, 17, 19, 20.3],
    clock: () => window.__DEBUG__.engine.getCurrentScene()?.elapsed,
  },
  wake: {
    seconds: 8.5,
    query: 'beat=wake',
    ready: () => !!window.__DEBUG__?.flow.director?.eyes,
    start: () => {},
    at: [0.15, 0.5, 0.9, 1.3, 2, 2.55, 3.2, 3.8, 4.7, 5.4, 6.4, 7, 7.65, 8.4],
  },
  lights: {
    seconds: 4.5,
    query: 'beat=console',
    ready: () => window.__DEBUG__?.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning(),
    settle: 1500,
    start: () => {
      const { director } = window.__DEBUG__.flow;
      director.tutorial?.dispose();
      director.tutorial = null;
      const at = director.resumePose('doorA');
      director.standAt({ ...at, yaw: Math.PI / 2, pitch: -0.12 });
      void director.lightsReturn();
    },
    at: [0.02, 0.45, 0.6, 0.85, 1.1, 1.3, 1.5, 1.8, 2.2, 2.6, 3.0, 3.4],
  },
  seat: {
    seconds: 1.6,
    query: 'beat=flightSeat',
    ready: () => window.__DEBUG__?.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning(),
    settle: 1500,
    start: () => void window.__DEBUG__.flow.director.takeFlightSeat(),
    at: [0.02, 0.5, 0.9, 1.2, 1.5],
  },
  setoff: {
    seconds: 3,
    query: 'beat=flightSeat',
    only: 'ApproachScene',
    ready: FLYING,
    start: () => {},
    at: [0.05, 0.6, 1.0, 1.15, 1.3, 1.6, 2.2, 3.0, 4.0],
  },
  arrival: {
    seconds: 4.2,
    query: 'beat=flightSeat',
    only: 'ApproachScene',
    ready: FLYING,
    start: async (step) => {
      await step(200);
      window.__kethra.solve('approach');
    },
    at: [0.05, 0.6, 1.2, 1.8, 2.4, 3.0, 3.6, 4.1],
  },
  landed: {
    seconds: 2.3,
    query: 'beat=flightSeat',
    ready: () => window.__DEBUG__?.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning(),
    settle: 1500,
    start: () => {
      const { director } = window.__DEBUG__.flow;
      const { ship } = window.__DEBUG__.engine.getCurrentScene();
      const eye = ship.turret.seat.anchor;
      director.standAt({ x: eye.x, z: eye.z, eye: 1.32, yaw: Math.PI / 2, pitch: 0 });
      director.kethraReached();
      void director.landed();
    },
    at: [0.02, 0.4, 0.8, 1.2, 1.5],
  },
  helm: {
    seconds: 5.1,
    query: 'beat=pilot',
    ready: () => window.__DEBUG__?.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning(),
    settle: 1500,
    // The last shot is ready before the seat is taken, as it is for a player who walks there.
    before: async () => void (await (await window.__DEBUG__.flow.prepareOutro()).done),
    start: () => {
      const d = window.__DEBUG__.flow.director;
      d.standAt({ ...d.resumePose('pilot'), z: d.resumePose('pilot').z - 7 });
      void d.takePilotSeat();
    },
    at: [0.05, 0.6, 1.2, 1.5, 1.9, 2.3, 2.8, 3.2, 3.6, 3.95, 4.05],
  },
  strike: {
    seconds: 5,
    query: 'ending=4',
    ready: () => !!window.__DEBUG__?.flow.director?.atHelm,
    start: () => {},
    at: [0.02, 0.1, 0.2, 0.35, 0.6, 0.9, 1.5, 2.5, 3.5, 4.3],
  },
  ...Object.fromEntries(
    ['rough', 'smooth', 'noHints', 'stranded'].map((name, i) => [
      name,
      {
        seconds: 8.2,
        query: `ending=${i + 1}`,
        only: 'WakeOutroScene',
        ready: () => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'WakeOutroScene',
        start: () => {},
        at: [0, 0.5, 1.2, 2, 3, 4, 4.8, 5.4, 6.2, 7.1, 8.5, 10],
        clock: () => window.__DEBUG__.engine.getCurrentScene()?.elapsed,
      },
    ]),
  ),
};
