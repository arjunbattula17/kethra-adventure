import { synthesize } from './engineSynth';

self.onmessage = (e: MessageEvent<number>) => {
  const made = synthesize(e.data);
  self.postMessage(made, { transfer: Object.values(made).map((s: Float32Array) => s.buffer) });
};
