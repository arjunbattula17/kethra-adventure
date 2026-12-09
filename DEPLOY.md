# Deploy Checklist

Target: under five minutes from a clean main branch to a verified live link.

## Before deploying
1. `git status`: clean, on `main`/`master`, and everything committed.
2. `npm run build`: type-checks (tsc) and builds to `dist/`. Must finish with no errors.
3. `npx vite preview` in one terminal, then `npm run smoke` in another. All cases must pass.
4. Optional, before a milestone: `node tools/test-tutorial-flow.mjs http://localhost:4173/kethra-adventure/`
   (36 checks).

## Deploy
The site is fully static: `dist/` is the whole game. No server code, no external services.
- **Render** (configured in `render.yaml`): push to the connected branch; Render runs
  `npm install && npm run build` and publishes `dist/`. `RENDER=true` makes Vite serve from the
  domain root.
- **Cloudflare Pages / Workers Builds:** build command `npm run build`, output `dist`. The
  `CF_PAGES` / `WORKERS_CI` flags switch the base path to the root automatically (see
  `vite.config.ts`).
- **GitHub Pages:** serves from `/kethra-adventure/`, which is the default base. Note: a GitHub
  Pages URL contains the account name (DECISIONS D-12). Deployed with the `gh-pages` package:
  `npx gh-pages -d dist -m "Deploy <commit>: <what changed>"`. **From Windows** that fails with
  `spawn ENAMETOOLONG`: it removes the old site by passing all ~690 file paths to one git command,
  past Windows' command-line limit. Add `--remove "assets/*"`: between deploys only the hashed
  bundles in `assets/` change name, so removing just those gives the same site (if a file under
  `public/` was deleted, remove it from the gh-pages branch too).
- **Vercel** (configured in `vercel.json`): see the next section.

## Vercel
Vercel sets `VERCEL=1` during its builds, which makes Vite serve from the domain root (see
`vite.config.ts`), the same as Render and Cloudflare. `vercel.json` pins the framework (`vite`),
the build command (`npm run build`) and the output folder (`dist`), and sets the cache headers:
hashed files in `/assets/` are cached for a year (`public, max-age=31536000, immutable`) and
`index.html` is never cached (`no-cache`), so a new deploy reaches players on their next load.

First-time setup:
1. On vercel.com, **Add New… → Project**, and import this GitHub repository.
2. Leave the build settings as Vercel reads them from `vercel.json` (no overrides in the
   dashboard; dashboard values would win over the file).
3. Set the **Production Branch** to `master` (Settings → Git).
4. Deploy. Every push to `master` then deploys to production; pushes to other branches get
   preview deployments.

To check a Vercel build locally before pushing: set `VERCEL=1`, run `npm run build`, and confirm
the asset URLs in `dist/index.html` start with `/assets/`, not `/kethra-adventure/`
(PowerShell: `$env:VERCEL='1'; npm run build; npx vite preview; Remove-Item Env:VERCEL`).
Keep `VERCEL=1` set for `vite preview` too: without it the preview serves at `/kethra-adventure/`
and the root-based build won't load there.

**Give judges the production URL** (the project's `*.vercel.app` domain or a custom domain, shown
under the project's Domains), **never a preview link**: a preview URL is tied to one commit, stops
showing later fixes, and may sit behind Vercel's deployment protection (a login wall).

## After deploying
1. Open the live link in a **private window** (a fresh profile): the game must reach the intro
   with no console errors (F12 → Console).
2. Play to the first tutorial card.
3. Reload: it continues from the save.
4. Check the link from a second device (phone hotspot or another network).
5. Record the date, link and browsers tested in PROGRESS.md.

## Headers
None needed: the game uses no threads or SharedArrayBuffer, so no cross-origin isolation headers
are required on any host. The only headers set anywhere are Vercel's cache headers in
`vercel.json` (see the Vercel section).
