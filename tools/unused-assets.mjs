// Files in public/ that the running game never asks for. Everything in public/ is copied into the
// build whether or not anything uses it, so an asset that only the archived game (src/archive/)
// used still ships, and still downloads for nobody. This lists them; --move puts them in
// archive/public/ (outside public/, so not served), keeping their paths.
//
//   node tools/unused-assets.mjs            list, with sizes
//   node tools/unused-assets.mjs --move     move each one to archive/public/<same path>
//
// A file counts as used when the kept source (src/ without src/archive/, plus index.html):
//   - names its own file name ('kethra_day.jpg'), for a planet map or a loose file, or
//   - loads its texture set (loadPbr('ship_floor'), applyPbr(mat, 'ship_floor'), or a path with
//     textures/ship_floor/ in it), or
//   - names its model folder as a path (models/quaternius): a kit is loaded by folder, with the
//     piece names built in code, so a kit in use is kept whole.
// src/core/textures1k.ts does not count as a use: it lists which maps have a small copy.
// Credits, licence texts, fonts and the favicon always stay. The names are matched as text, so a
// name built entirely at run time would be missed: after a --move, run tools/test-wake-flow.mjs,
// which fails on any file the game asks for and does not get.
import { readFileSync, readdirSync, statSync, mkdirSync, renameSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const norm = (p) => p.split(sep).join('/');

function walk(dir, skip = () => false) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = join(dir, e.name);
    if (skip(norm(relative(ROOT, full)))) return [];
    return e.isDirectory() ? walk(full, skip) : [full];
  });
}

const source = [join(ROOT, 'index.html'), ...walk(join(ROOT, 'src'), (p) => p === 'src/archive' || p === 'src/core/textures1k.ts')]
  .filter((f) => /\.(ts|css|html)$/.test(f))
  .map((f) => readFileSync(f, 'utf8'))
  .join('\n');
const esc = (name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const named = (name) => new RegExp(`(^|[^\\w.-])${esc(name)}([^\\w-]|$)`).test(source);
const setLoaded = (set) => new RegExp(`(loadPbr|applyPbr|loadGround)\\([^)]*['"]${esc(set)}['"]|textures/${esc(set)}/`).test(source);
const kitLoaded = (folder) => new RegExp(`models/${esc(folder)}(/|['"\`])`).test(source);

const ALWAYS = /^(fonts|licenses)\/|(^|\/)CREDITS\.md$|^favicon\.svg$/;

const unused = [];
let usedBytes = 0;
for (const file of walk(join(ROOT, 'public'))) {
  const rel = norm(relative(join(ROOT, 'public'), file));
  const parts = rel.split('/');
  const size = statSync(file).size;
  const folder = parts.length > 2 ? parts[1] : null;
  const loaded = folder !== null && folder !== 'planets' && (parts[0] === 'textures' ? setLoaded(folder) : parts[0] === 'models' && kitLoaded(folder));
  const used = ALWAYS.test(rel) || loaded || ((folder === null || folder === 'planets') && named(parts[parts.length - 1]));
  if (used) usedBytes += size;
  else unused.push({ rel, size });
}

const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
const byFolder = new Map();
for (const u of unused) {
  const key = u.rel.split('/').slice(0, 2).join('/');
  const entry = byFolder.get(key) ?? { files: 0, size: 0 };
  entry.files++;
  entry.size += u.size;
  byFolder.set(key, entry);
}
for (const [folder, e] of [...byFolder].sort((a, b) => b[1].size - a[1].size)) console.log(`${mb(e.size).padStart(9)}  ${String(e.files).padStart(4)} files  public/${folder}`);
const total = unused.reduce((n, u) => n + u.size, 0);
console.log(`\n${unused.length} unused files, ${mb(total)}; ${mb(usedBytes)} in use`);

if (process.argv.includes('--move')) {
  for (const u of unused) {
    const to = join(ROOT, 'archive', 'public', u.rel);
    mkdirSync(dirname(to), { recursive: true });
    renameSync(join(ROOT, 'public', u.rel), to);
  }
  // One git call for the lot: it records each move as a rename.
  execFileSync('git', ['add', '-A', 'public', 'archive/public'], { cwd: ROOT, stdio: 'inherit' });
  console.log(`moved to archive/public/`);
} else if (process.argv.includes('--list')) {
  for (const u of unused) console.log(u.rel);
}
