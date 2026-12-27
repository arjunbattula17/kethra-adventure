// The in-page side of `npm run perf` (tools/perf-suite.mjs, KETHRA_PERFORMANCE_PROMPT.md §3): installed
// with page.addInitScript before the game's own code runs, it records every frame the browser
// presents and what happened inside it, labelled with the beat of the game it fell in.
//
// Per frame: the interval since the last one, draw calls and triangles (every render of the frame,
// post passes included), shader work (compileShader, linkProgram and the status queries that wait on
// them, timed at the WebGL call), texture uploads (texImage/texSubImage with data, and their time), new
// shader programs three.js created (its type and the start of its cache key: the shader tracer),
// long tasks, and the game's own performance spans (src/core/perfMarks.ts) that ended in it.
// tools/perf-suite.mjs reads it back with `window.__perf.dump()` and summarises it per beat.

/** Runs in the page, before the game. Takes no arguments: it is serialised by Playwright. */
export function installProbe() {
  if (window.__perf) return;
  const now = () => performance.now();
  // ----------------------------------------------------------------- the beat a moment belongs to
  // tools/test-story-flow.mjs sets a tag at each step it takes (`__perf.tag('walk to console')`); the tag
  // holds while the scene it was set in is current, and otherwise the label comes from the game's state.
  let tag = null;
  let tagKind = null;
  let newGame = false;
  // Counted across the reload that "Back to title" makes.
  let loops = Number(sessionStorage.getItem('__perfLoops') || 0);
  const sceneKind = () => window.__DEBUG__?.engine?.getCurrentScene?.()?.kind ?? null;
  const SHIP = { wake: 'wake', console: 'walk to the power board', lights: 'lights return', doorA: 'Turret Bay locked', bypassA: 'Turret Bay locked', turretSeat: 'to the gunner’s seat', doorB: 'Bridge locked', bypassB: 'Bridge locked', helmLog: 'to the helm', pods: 'to the Med Bay' };
  function label() {
    const kind = sceneKind();
    if (tag && kind === tagKind) return tag;
    const panel = document.querySelector('.panel-overlay.visible') !== null;
    switch (kind) {
      case null:
        return 'boot';
      case 'TitleScene':
        return newGame ? 'black hole' : loops > 0 ? 'return to title' : 'title';
      case 'OutsideScene':
        return `outside: ${window.__DEBUG__.engine.getCurrentScene().showing}`;
      case 'ShipInteriorScene': {
        const beat = window.__DEBUG__.flow.director?.beat ?? 'wake';
        if (panel && beat === 'console') return 'Relink';
        if (panel && beat === 'bypassA') return 'Bypass A';
        if (panel && beat === 'bypassB') return 'Bypass B';
        if (panel && beat === 'loop') return 'Coolant';
        if (panel && beat === 'plan') return 'Craft';
        if (document.querySelector('.end-card')) return 'end card';
        return SHIP[beat] ?? beat;
      }
      default:
        return kind;
    }
  }

  // ----------------------------------------------------------------- WebGL hooks
  const frameAcc = { drawStallMs: 0, shaderMs: 0, shaderCalls: 0, uploads: 0, uploadMs: 0, uploadBytes: 0, uploadsList: [] };
  const uploadsLog = [];
  const wrap = (proto, name, after) => {
    const orig = proto[name];
    if (!orig) return;
    proto[name] = function (...args) {
      const t0 = now();
      const r = orig.apply(this, args);
      after(now() - t0, args, r);
      return r;
    };
  };
  const shaderHook = (ms) => {
    frameAcc.shaderMs += ms;
    frameAcc.shaderCalls++;
  };
  const sizeOf = (args) => {
    // texImage2D(target, level, ifmt, w, h, border, fmt, type, src) or (target, level, ifmt, fmt, type, src);
    // texSubImage2D(target, level, x, y, w, h, fmt, type, src) or (target, level, x, y, fmt, type, src).
    const src = args[args.length - 1];
    if (src && typeof src === 'object' && 'width' in src && !ArrayBuffer.isView(src)) return [src.width, src.height, src];
    const nums = args.filter((a) => typeof a === 'number');
    return [nums[3] ?? 0, nums[4] ?? 0, src];
  };
  const uploadHook = (kind) => (ms, args) => {
    const level = args[1];
    const [w, h, src] = kind === 'sub' ? (() => {
      const s = args[args.length - 1];
      if (s && typeof s === 'object' && 'width' in s && !ArrayBuffer.isView(s)) return [s.width, s.height, s];
      return [args[4], args[5], s];
    })() : sizeOf(args);
    // A render target's storage (no pixels) is not an upload.
    if (src === null || src === undefined || (typeof src === 'number' && kind !== 'sub')) return;
    if (level !== 0) {
      frameAcc.uploadMs += ms;
      return;
    }
    frameAcc.uploads++;
    frameAcc.uploadMs += ms;
    frameAcc.uploadBytes += (w || 0) * (h || 0) * 4;
    const what = src?.constructor?.name ?? typeof src;
    frameAcc.uploadsList.push(`${w}x${h} ${what}${kind === 'sub' ? ' (sub)' : ''} ${ms.toFixed(1)}ms`);
  };
  for (const Ctx of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!Ctx) continue;
    const p = Ctx.prototype;
    for (const n of ['compileShader', 'linkProgram', 'getProgramParameter', 'getShaderParameter', 'getProgramInfoLog', 'getShaderInfoLog', 'useProgram']) {
      // useProgram is where some drivers finish a deferred link: counted only when slow.
      if (n === 'useProgram') wrap(p, n, (ms) => ms > 1 && shaderHook(ms));
      else wrap(p, n, shaderHook);
    }
    // A single draw call over 2 ms is the driver finishing something late: on ANGLE's D3D11 back end a
    // program's native shaders are built at its first draw, and a busy GPU queue blocks here too.
    for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) wrap(p, n, (ms) => ms > 2 && (frameAcc.drawStallMs += ms));
    wrap(p, 'texImage2D', uploadHook('full'));
    wrap(p, 'texSubImage2D', uploadHook('sub'));
    wrap(p, 'compressedTexImage2D', uploadHook('full'));
    wrap(p, 'texImage3D', uploadHook('full'));
  }

  // ----------------------------------------------------------------- long tasks and the game's spans
  const longTasks = [];
  const spans = [];
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) longTasks.push({ start: e.startTime, ms: e.duration, beat: label() });
    }).observe({ type: 'longtask', buffered: true });
  } catch {}
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (e.duration >= 4) spans.push({ name: e.name, start: e.startTime, ms: e.duration });
    }).observe({ type: 'measure', buffered: true });
  } catch {}

  // ----------------------------------------------------------------- frames
  // Columns, one entry per presented frame: time, interval, label index, calls, triangles, shader ms,
  // uploads, upload ms, new programs.
  const F = { t: [], dt: [], beat: [], calls: [], tris: [], shaderMs: [], uploads: [], uploadMs: [], progs: [] };
  const labels = [];
  const labelIndex = new Map();
  const programsLog = [];
  const hitchLog = [];
  const memory = [];
  let knownPrograms = new Set();
  let firstTitleFrame = null;
  let last = null;
  let lastLabel = null;
  let infoReady = false;
  const tick = (t) => {
    requestAnimationFrame(tick);
    const engine = window.__DEBUG__?.engine;
    const info = engine?.renderer?.info;
    const lab = label();
    if (lab !== lastLabel) {
      lastLabel = lab;
      if (engine) memory.push(snapshotMemory(lab, t));
    }
    if (!labelIndex.has(lab)) {
      labelIndex.set(lab, labels.length);
      labels.push(lab);
    }
    if (firstTitleFrame === null && sceneKind() === 'TitleScene') firstTitleFrame = t;
    let calls = 0;
    let tris = 0;
    let fresh = 0;
    if (info) {
      if (!infoReady) {
        info.autoReset = false;
        infoReady = true;
      }
      calls = info.render.calls;
      tris = info.render.triangles;
      info.reset();
      const progs = info.programs;
      if (progs && progs.length !== knownPrograms.size) {
        const seen = new Set();
        for (const p of progs) {
          seen.add(p);
          if (!knownPrograms.has(p)) {
            fresh++;
            programsLog.push({ t, beat: lab, afterTitle: firstTitleFrame !== null, name: p.name, key: String(p.cacheKey).slice(0, 400), owners: ownersOf(p) });
          }
        }
        knownPrograms = seen;
      }
    }
    if (last !== null) {
      const dt = t - last;
      F.t.push(t);
      F.dt.push(dt);
      F.beat.push(labelIndex.get(lab));
      F.calls.push(calls);
      F.tris.push(tris);
      F.shaderMs.push(frameAcc.shaderMs);
      F.uploads.push(frameAcc.uploads);
      F.uploadMs.push(frameAcc.uploadMs);
      F.progs.push(fresh);
      if (frameAcc.uploads && firstTitleFrame !== null) uploadsLog.push({ t, beat: lab, list: frameAcc.uploadsList.slice(0, 12), n: frameAcc.uploads, ms: frameAcc.uploadMs });
      if (dt > 50) hitchLog.push({ t, dt, beat: lab, drawStallMs: frameAcc.drawStallMs, shaderMs: frameAcc.shaderMs, newPrograms: fresh, uploads: frameAcc.uploads, uploadMs: frameAcc.uploadMs, uploadsList: frameAcc.uploadsList.slice(0, 6) });
    }
    last = t;
    frameAcc.shaderMs = 0;
    frameAcc.drawStallMs = 0;
    frameAcc.shaderCalls = 0;
    frameAcc.uploads = 0;
    frameAcc.uploadMs = 0;
    frameAcc.uploadBytes = 0;
    frameAcc.uploadsList.length = 0;
  };
  requestAnimationFrame(tick);

  /** Which meshes use a program, by name and material (for the shader tracer): up to four. */
  function ownersOf(program) {
    const engine = window.__DEBUG__?.engine;
    const scene = engine?.getCurrentScene?.()?.scene;
    const props = engine?.renderer?.properties;
    if (!scene || !props) return [];
    const out = [];
    scene.traverse((o) => {
      if (out.length >= 4 || !o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (props.get(m)?.currentProgram !== program) continue;
        let path = o.name || o.type;
        for (let q = o.parent; q && q !== scene && path.length < 80; q = q.parent) if (q.name) path = q.name + '/' + path;
        out.push(`${path} [${m.type}${m.name ? ' ' + m.name : ''}${m.transparent ? ' transparent' : ''}]`);
        break;
      }
    });
    return out;
  }

  function snapshotMemory(lab, t) {
    const info = window.__DEBUG__?.engine?.renderer?.info;
    return {
      t,
      beat: lab,
      heap: performance.memory?.usedJSHeapSize ?? null,
      geometries: info?.memory.geometries ?? null,
      textures: info?.memory.textures ?? null,
      programs: info?.programs?.length ?? null,
    };
  }

  window.__perf = {
    tag(name) {
      tag = name;
      tagKind = sceneKind();
    },
    untag() {
      tag = null;
    },
    newGame(on) {
      newGame = on;
    },
    loopDone() {
      loops++;
      sessionStorage.setItem('__perfLoops', String(loops));
      newGame = false;
      tag = null;
    },
    memory: () => snapshotMemory(label(), now()),
    label,
    dump() {
      // Spans and long tasks are matched to frames in node; times are performance.now() milliseconds.
      return { labels, frames: F, programs: programsLog, uploads: uploadsLog, hitches: hitchLog, longTasks, spans, memory, firstTitleFrame };
    },
  };
}

/**
 * Runs in the page, before the game: a log of what the page's own DOM put on screen and when (elements
 * added, classes changed), for tools/perf-gpu-stalls.mjs to name the interface change behind a stall of
 * the browser's rasteriser. The latest 20,000 or so; each entry is a time and a short description.
 */
export function installUiLog() {
  if (window.__uiLog) return;
  const log = (window.__uiLog = []);
  const name = (el) => (el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : '')).slice(0, 90);
  const start = () => {
    new MutationObserver((records) => {
      const t = performance.now();
      for (const r of records) {
        if (log.length > 20000) log.splice(0, 5000);
        if (r.type === 'attributes') log.push([t, 'class ' + name(r.target)]);
        else for (const n of r.addedNodes) if (n.nodeType === 1) log.push([t, 'added ' + name(n)]);
      }
    }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  };
  if (document.documentElement) start();
  else document.addEventListener('readystatechange', start, { once: true });
}

// ------------------------------------------------------------------------------- node side

/** One recording from several pages (one per reload), on one time line and one list of labels. */
export function mergeDumps(dumps) {
  const out = { labels: [], frames: { t: [], dt: [], beat: [], calls: [], tris: [], shaderMs: [], uploads: [], uploadMs: [], progs: [] }, programs: [], uploads: [], hitches: [], longTasks: [], spans: [], memory: [], firstTitleFrame: null };
  let offset = 0;
  for (const d of dumps) {
    const map = d.labels.map((l) => {
      let i = out.labels.indexOf(l);
      if (i < 0) i = out.labels.push(l) - 1;
      return i;
    });
    const F = d.frames;
    for (let i = 0; i < F.t.length; i++) {
      for (const k of Object.keys(out.frames)) out.frames[k].push(k === 't' ? F.t[i] + offset : k === 'beat' ? map[F.beat[i]] : F[k][i]);
    }
    const shift = (arr, key = 't') => arr.map((e) => ({ ...e, [key]: e[key] + offset }));
    out.programs.push(...shift(d.programs));
    out.uploads.push(...shift(d.uploads));
    out.hitches.push(...shift(d.hitches));
    out.longTasks.push(...shift(d.longTasks, 'start'));
    out.spans.push(...shift(d.spans, 'start'));
    out.memory.push(...shift(d.memory));
    if (out.firstTitleFrame === null && d.firstTitleFrame !== null) out.firstTitleFrame = d.firstTitleFrame + offset;
    offset += (F.t[F.t.length - 1] ?? 0) + 1000;
  }
  return out;
}

const pct = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : 0);

/**
 * Per beat: frames, median / p95 / p99 / max frame time, frames over 33 / 50 / 100 ms, draw calls and
 * triangles (average and peak), new programs and texture uploads. Beats keep the order they were met.
 */
export function summarise(dump) {
  const { labels, frames: F } = dump;
  const by = new Map();
  for (let i = 0; i < F.dt.length; i++) {
    const name = labels[F.beat[i]];
    let b = by.get(name);
    if (!b) by.set(name, (b = { beat: name, dts: [], calls: 0, callsPeak: 0, tris: 0, trisPeak: 0, progs: 0, uploads: 0, shaderMs: 0, uploadMs: 0, seconds: 0 }));
    b.dts.push(F.dt[i]);
    b.seconds += F.dt[i] / 1000;
    b.calls += F.calls[i];
    b.callsPeak = Math.max(b.callsPeak, F.calls[i]);
    b.tris += F.tris[i];
    b.trisPeak = Math.max(b.trisPeak, F.tris[i]);
    b.progs += F.progs[i];
    b.uploads += F.uploads[i];
    b.shaderMs += F.shaderMs[i];
    b.uploadMs += F.uploadMs[i];
  }
  const rows = [];
  for (const b of by.values()) {
    const s = [...b.dts].sort((a, c) => a - c);
    const n = s.length;
    rows.push({
      beat: b.beat,
      seconds: +b.seconds.toFixed(1),
      frames: n,
      median: +pct(s, 0.5).toFixed(1),
      p95: +pct(s, 0.95).toFixed(1),
      p99: +pct(s, 0.99).toFixed(1),
      max: +s[n - 1].toFixed(0),
      over33: s.filter((x) => x > 33.4).length,
      over50: s.filter((x) => x > 50).length,
      over100: s.filter((x) => x > 100).length,
      callsAvg: Math.round(b.calls / n),
      callsPeak: b.callsPeak,
      trisAvgK: Math.round(b.tris / n / 1000),
      trisPeakK: Math.round(b.trisPeak / 1000),
      newPrograms: b.progs,
      uploads: b.uploads,
      shaderMs: Math.round(b.shaderMs),
      uploadMs: Math.round(b.uploadMs),
    });
  }
  return rows;
}

/** Each frame over 50 ms with what happened in it: shader work, uploads, long tasks and the game's spans that overlap it. */
export function attributeHitches(dump) {
  const out = [];
  for (const h of dump.hitches) {
    const from = h.t - h.dt;
    const tasks = dump.longTasks.filter((l) => l.start < h.t && l.start + l.ms > from).map((l) => Math.round(l.ms));
    const spans = dump.spans.filter((s) => s.start < h.t && s.start + s.ms > from).sort((a, b) => b.ms - a.ms).slice(0, 4).map((s) => `${s.name} ${Math.round(s.ms)}ms`);
    const causes = [];
    if (h.shaderMs > 5) causes.push(`shaders ${Math.round(h.shaderMs)}ms${h.newPrograms ? ` (${h.newPrograms} new)` : ''}`);
    else if (h.newPrograms) causes.push(`${h.newPrograms} new program(s)`);
    if (h.drawStallMs > 5) causes.push(`draw calls stalled ${Math.round(h.drawStallMs)}ms`);
    if (h.uploads) causes.push(`${h.uploads} upload(s) ${Math.round(h.uploadMs)}ms`);
    if (spans.length) causes.push(`spans: ${spans.join(', ')}`);
    if (!causes.length) causes.push(tasks.length ? `script/GC/layout (long task ${tasks.join('+')}ms)` : 'GPU or compositor (no main-thread task)');
    out.push({ t: Math.round(h.t), ms: Math.round(h.dt), beat: h.beat, causes, uploads: h.uploadsList });
  }
  return out;
}
