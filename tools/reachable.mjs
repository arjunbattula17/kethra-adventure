// Which source modules the game can reach: everything imported, statically or with import(), starting
// from src/main.ts. Vite bundles exactly this set, so a module that is not listed is not in the build.
//
//   node tools/reachable.mjs                 the reachable modules, one per line
//   node tools/reachable.mjs --why <file>    the import chain that reaches <file>
//   node tools/reachable.mjs --check         exit 1 if anything under src/archive/ is reachable
//
// The archived game (src/archive/, see DECISIONS D-44) must never be reachable: --check is what
// says so, and tools/test-hidden.mjs runs it before it looks inside the built bundle.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, resolve, relative, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ENTRY = join(ROOT, 'src', 'main.ts');
// A static import or re-export (which may run over several lines), or a dynamic import().
const IMPORT = /(?:^|[^\w.])(?:import|export)\s+(?:type\s+)?(?:[^'"();]*?\sfrom\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
const TYPE_ONLY = /^(?:import|export)\s+type\s/;

function resolveImport(from, spec) {
  if (!spec.startsWith('.')) return null;
  const base = resolve(dirname(from), spec);
  for (const candidate of [base, `${base}.ts`, join(base, 'index.ts')]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

/** The modules a file imports at run time: `import type` lines are erased by the compiler. */
function importsOf(file) {
  if (!file.endsWith('.ts')) return [];
  const out = [];
  const source = readFileSync(file, 'utf8')
    // Comments first: a commented-out import is not an import.
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    // `typeof import('x')` and `import('x').TypeName` are types, erased by the compiler.
    .replace(/typeof\s+import\([^)]*\)/g, '')
    .replace(/import\([^)]*\)\.[A-Z]\w*/g, '');
  for (const m of source.matchAll(IMPORT)) {
    if (m[1] !== undefined && TYPE_ONLY.test(m[0].replace(/^[^\w]*/, ''))) continue;
    const target = resolveImport(file, m[1] ?? m[2]);
    if (target) out.push(target);
  }
  return out;
}

const parent = new Map([[ENTRY, null]]);
const queue = [ENTRY];
while (queue.length) {
  const file = queue.shift();
  for (const next of importsOf(file)) {
    if (parent.has(next)) continue;
    parent.set(next, file);
    queue.push(next);
  }
}

const rel = (f) => relative(ROOT, f).replaceAll('\\', '/');
const args = process.argv.slice(2);
if (args[0] === '--why') {
  const target = resolve(ROOT, args[1] ?? '');
  if (!parent.has(target)) {
    console.log(`${rel(target)} is not reachable from src/main.ts`);
  } else {
    const chain = [];
    for (let f = target; f; f = parent.get(f)) chain.unshift(rel(f));
    console.log(chain.join('\n  -> '));
  }
} else if (args[0] === '--check') {
  const archived = [...parent.keys()].map(rel).filter((f) => f.startsWith('src/archive/'));
  for (const f of archived) {
    const chain = [];
    for (let g = resolve(ROOT, f); g; g = parent.get(g)) chain.unshift(rel(g));
    console.log(`REACHABLE  ${chain.join(' -> ')}`);
  }
  console.log(archived.length ? `\n${archived.length} archived module(s) reachable` : `ok: ${parent.size} modules reachable, none archived`);
  process.exit(archived.length ? 1 : 0);
} else {
  console.log([...parent.keys()].map(rel).sort().join('\n'));
}
