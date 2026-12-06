// The console's boot must start when it is on screen, not while Belt Run is still compiling behind
// the loading cover (BUG-032, first found on the scene this replaced): its hold-to-skip (created as
// the boot starts) must never exist while the cover is up.
import { launch, openPage, check, clean, failures, until } from './lib.mjs';

const browser = await launch();
const watch = {
  fn: () => {
    window.__EARLY__ = null;
    const tick = () => {
      const D = window.__DEBUG__;
      if (document.querySelector('.hold-skip') && window.__EARLY__ === null) {
        window.__EARLY__ = { current: D?.engine.getCurrentScene()?.kind ?? null, loading: !!document.querySelector('.loading-indicator.visible') };
      }
      if (window.__EARLY__ === null) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  },
  arg: null,
};
const { page, context, errors } = await openPage(browser, '?newGame=1&skipTutorial=1&tier=low&seed=7', { init: watch });
await until(page, () => window.__EARLY__ !== null, 240000);
const early = await page.evaluate(() => window.__EARLY__);
check('BUG-032: the boot’s skip hint first appears with the console on screen, not under the loading cover', early?.current === 'ShipInteriorScene' && !early.loading, JSON.stringify(early));
check('the boot then hands over the ship', await until(page, () => window.__DEBUG__.flow.beltRun?.state().phase === 'fly', 120000));
await clean(page, errors, 'the console boot');
await context.close();
await browser.close();
console.log(failures() ? `\n${failures()} failed` : '\nall passed');
process.exit(failures() ? 1 : 0);
