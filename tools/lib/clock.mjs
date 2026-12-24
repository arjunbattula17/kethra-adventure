/**
 * Takes the page's clock (page.addInitScript(takeClock, { until })): until it is held, time runs as
 * usual; held, performance.now stands still and requestAnimationFrame only queues, and step() moves
 * both on by whole frames. `until` is the source of a function that says when to hold by itself.
 * `only` names the kind of scene wanted: until the clock is held no other is drawn, only updated, so a
 * slow renderer is not kept busy with a room nobody is filming.
 *
 * step(n, dt, draw, grab) runs n frames of dt milliseconds. Undrawn frames update the game and skip
 * the picture; a drawn one is also measured (its light, its draw calls, and how long this machine took
 * over it, the card's part included), and with `grab` returned as a JPEG. Every frame's camera
 * goes in `log`, so a move can be judged from its numbers as well as from its pictures.
 */
export function takeClock({ until, only }) {
  const realNow = performance.now.bind(performance);
  const realFrame = window.requestAnimationFrame.bind(window);
  const realTimeout = window.setTimeout.bind(window);
  const ready = until ? (0, eval)(`(${until})`) : null;
  let offset = 0;
  let now = 0;
  let queue = [];
  let id = 1;
  let pumping = false;
  const schedule = () => {
    if (pumping || clock.held) return;
    pumping = true;
    realFrame(pump);
  };
  const pixel = new Uint8Array(4);
  const small = document.createElement('canvas');
  small.width = 96;
  small.height = 54;
  const g = small.getContext('2d', { willReadFrequently: true });
  const clock = (window.__clock = {
    held: false,
    log: [],
    hold() {
      if (clock.held) return;
      now = realNow() + offset;
      clock.held = true;
    },
    release() {
      offset = now - realNow();
      clock.held = false;
      schedule();
    },
    async step(n, dt, draw = true, grab = false) {
      let picture = null;
      for (let i = 0; i < n; i++) {
        now += dt;
        const engine = window.__DEBUG__?.engine;
        const post = engine?.postFx;
        if (post && !draw) post.render = () => {};
        const due = queue;
        queue = [];
        const info = draw && engine?.renderer.info;
        if (info) {
          info.autoReset = false;
          info.reset();
        }
        const began = realNow();
        for (const f of due) f.run(now);
        let cost = null;
        if (info) {
          // Until the card has finished it, not until it has been asked: a pixel read back waits for that.
          const gl = engine.renderer.getContext();
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          cost = { ms: realNow() - began, calls: info.render.calls, triangles: info.render.triangles };
          info.autoReset = true;
        }
        if (post && !draw) delete post.render;
        const scene = engine?.getCurrentScene();
        const camera = scene?.camera;
        if (camera) {
          camera.updateWorldMatrix(true, false);
          const m = camera.matrixWorld.elements;
          const row = { t: now, kind: scene.kind, p: [m[12], m[13], m[14]], f: [-m[8], -m[9], -m[10]], u: [m[4], m[5], m[6]], fov: camera.fov, e: scene.elapsed ?? null };
          if (cost) Object.assign(row, cost);
          if (draw) {
            const canvas = engine.renderer.domElement;
            g.drawImage(canvas, 0, 0, small.width, small.height);
            const px = g.getImageData(0, 0, small.width, small.height).data;
            let sum = 0;
            let bright = 0;
            for (let k = 0; k < px.length; k += 4) {
              const y = (0.2126 * px[k] + 0.7152 * px[k + 1] + 0.0722 * px[k + 2]) / 255;
              sum += y;
              if (y > 0.8) bright++;
            }
            row.mean = sum / (px.length / 4);
            row.bright = bright / (px.length / 4);
            if (grab) picture = canvas.toDataURL('image/jpeg', 0.9);
          }
          clock.log.push(row);
        }
        // Whatever waits on a promise or a timer between two frames gets its turn.
        await new Promise((resolve) => realTimeout(resolve, 0));
      }
      return picture;
    },
  });
  performance.now = () => (clock.held ? now : realNow() + offset);
  window.requestAnimationFrame = (run) => {
    queue.push({ id, run });
    schedule();
    return id++;
  };
  window.cancelAnimationFrame = (which) => {
    queue = queue.filter((f) => f.id !== which);
  };
  function pump() {
    pumping = false;
    if (clock.held) return;
    try {
      if (ready?.()) {
        clock.hold();
        return;
      }
    } catch {
      // The page is not up yet.
    }
    const due = queue;
    queue = [];
    const at = performance.now();
    const engine = window.__DEBUG__?.engine;
    const post = engine?.postFx;
    const kind = engine?.getCurrentScene()?.kind;
    const skip = post && only && kind && kind !== only;
    if (skip) post.render = () => {};
    for (const f of due) f.run(at);
    if (skip) delete post.render;
    if (queue.length) schedule();
  }
  // Polled as well: with nothing queued there is no frame to ask on.
  if (ready) {
    const poll = () => {
      if (clock.held) return;
      try {
        if (ready()) return clock.hold();
      } catch {
        // As above.
      }
      realTimeout(poll, 8);
    };
    poll();
  }
}
