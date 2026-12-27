// Lets Node load the game's TypeScript modules as the game imports them: './nav' for './nav.ts'. Import it
// first, then load what is wanted with `await import(...)`: a static import is resolved before this runs.
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

registerHooks({
  resolve(name, context, next) {
    if (!name.startsWith('.') || !context.parentURL?.includes('/src/')) return next(name, context);
    const file = [name, `${name}.ts`, `${name}/index.ts`].map((n) => new URL(n, context.parentURL)).find((u) => u.pathname.endsWith('.ts') && existsSync(fileURLToPath(u)));
    return next(file ? file.href : name, context);
  },
});

/** The same small generator the game seeds its streams with (src/core/rng.ts). */
export function stream(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let v = Math.imul(a ^ (a >>> 15), 1 | a);
    v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v;
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}

/** `check(name, ok, detail)`, and `done()` to report and set the exit code. */
export function checks() {
  let failed = 0;
  let run = 0;
  return {
    check(name, ok, detail = '') {
      run++;
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  -- ${detail}` : ''}`);
      if (!ok) failed++;
    },
    done() {
      console.log(failed ? `\n${failed} of ${run} failed` : `\nall ${run} passed`);
      process.exit(failed ? 1 : 0);
    },
  };
}
