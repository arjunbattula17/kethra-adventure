import { synthesize } from './engineSynth';

/** The engines' one-off sounds, worked out off the page's thread (engineSound.ts asks): a rate comes in, the five go back. */
self.onmessage = (e: MessageEvent<number>) => {
  const made = synthesize(e.data);
  self.postMessage(made, { transfer: Object.values(made).map((s: Float32Array) => s.buffer) });
};
