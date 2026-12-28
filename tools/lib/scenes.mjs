// The cutscenes, as the tools that film and time them play them (tools/capture-cutscenes.mjs, perf-scenes.mjs):
// where each begins, how it is started, how long it lasts, and the moments worth a picture.
const ABOARD = () => window.__DEBUG__?.flow.state === 'ship' && !window.__DEBUG__.flow.isTransitioning();
/** What is outside the ship, made beforehand as it is in play. */
const OUTSIDE = async () => {
  const { prep } = await window.__DEBUG__.flow.prepareOutside();
  await prep?.done;
};
/** A shot from outside (src/ship/outside/OutsideScene.ts), cut to from the ship at `beat`. These functions are sent to the page as text, so the shot's name is written into this one. */
const shot = (name, beat, seconds, at) => ({
  seconds,
  query: `beat=${beat}`,
  only: 'OutsideScene',
  ready: ABOARD,
  settle: 1500,
  before: OUTSIDE,
  start: new Function(`void window.__DEBUG__.flow.director.away('${name}', () => {});`),
  at,
  clock: () => window.__DEBUG__.engine.getCurrentScene()?.clock,
});
export const SCENES = {
  blackhole: {
    seconds: 9.8,
    query: '',
    ready: () => !!document.querySelector('.title-screen.backdrop-live'),
    // The ship is in, and drifting, by the time anybody has read the menu.
    start: async (step) => {
      const s = window.__DEBUG__.engine.getCurrentScene();
      await step(360);
      s.prelink?.();
      await s.singularity?.linking;
      [...document.querySelectorAll('.title-btn')].find((b) => /New game/.test(b.textContent)).click();
    },
    at: [0.3, 0.9, 1.3, 1.55, 1.8, 2.1, 2.7, 3.2, 3.8, 4.4, 5.0, 5.6, 6.2, 6.8, 7.3, 7.7, 8.1, 8.42, 8.8, 9.2],
    clock: () => window.__DEBUG__.engine.getCurrentScene()?.singularity?.t,
  },
  opening: {
    seconds: 17,
    query: 'newGame=1',
    ready: () => window.__DEBUG__?.engine.getCurrentScene()?.kind === 'OutsideScene' && window.__DEBUG__.flow.state === 'opening',
    start: () => {},
    at: [0.5, 2, 3.5, 5, 6.5, 8, 9.5, 11, 12.5, 14, 16.5],
    clock: () => window.__DEBUG__.engine.getCurrentScene()?.clock,
  },
  strike: {
    seconds: 23.5,
    query: 'beat=coffee',
    ready: ABOARD,
    settle: 1500,
    start: () => {
      const { director } = window.__DEBUG__.flow;
      director.tutorial?.dispose();
      director.tutorial = null;
      const at = { x: -4.62, z: 32.1, eye: 1.7, yaw: Math.PI, pitch: -0.2 };
      director.standAt(at);
      director.orion.lastX = at.x;
      director.orion.lastZ = at.z;
      director.chapterOf('strike').strike();
    },
    at: [0.6, 1.8, 3.4, 5.5, 8, 10.5, 12.5, 14.5, 16.5, 18.2, 19.4, 20.3, 22],
  },
  collapse: {
    seconds: 12.9,
    query: 'beat=coffee',
    ready: ABOARD,
    settle: 1500,
    // At the second bulkhead, with everything that has gone before it done.
    start: () => {
      const { director } = window.__DEBUG__.flow;
      director.tutorial?.dispose();
      director.tutorial = null;
      const prologue = director.chapterOf('strike');
      const { bulkheads } = director.scene.ship.story;
      prologue.strike();
      prologue.lockdown.t = -1;
      for (const id of ['spine', 'staffRoom', 'survey', 'crewQuarters', 'watch', 'electrical', 'port', 'aft']) bulkheads.set(id, 1);
      bulkheads.panels.port.refuse();
      director.standAt({ x: -23, z: 14.4, eye: 1.7, yaw: Math.PI / 2 - 0.16, pitch: -0.05 });
      director.orion.station(-24.1, 16.1, 1.2);
      director.setBeat('dark');
      prologue.lightTo = prologue.light = 0;
      director.failing = true;
      for (const f of director.scene.ship.kit.fixtures) if (!f.own && (f.zone === 'commons' || f.zone === 'foreSpine')) f.intensity = 0;
      void prologue.collapse();
    },
    at: [0.1, 0.8, 1.6, 2.25, 2.9, 3.7, 4.4, 5.2, 6.4, 7.4, 9.3, 9.5, 11, 11.6, 12.4],
  },
  adrift: shot('adrift', 'coffee', 20, [0.4, 1.5, 3, 5.5, 8, 11, 14, 18]),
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
    ready: ABOARD,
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
    query: 'beat=turretSeat',
    ready: ABOARD,
    settle: 1500,
    start: () => void window.__DEBUG__.flow.director.takeGunnerSeat(),
    at: [0.02, 0.5, 0.9, 1.2, 1.5],
  },
  graveyard: shot('graveyard', 'pods', 22, [0.5, 2, 4, 7, 10, 13, 16, 20]),
  crossing: shot('crossing', 'suit', 30, [0.5, 3, 7, 12, 18, 25]),
  return: shot('return', 'suit', 18, [0.5, 3, 7, 12, 17]),
  dock: shot('dock', 'dock', 12, [0.5, 2, 4, 6, 8, 11]),
  jump: shot('jump', 'lever', 11, [0.2, 0.8, 1.5, 2.5, 4, 5.5, 7, 9]),
  relay: shot('relay', 'home', 12, [0.5, 2, 4, 6, 8, 11]),
};
