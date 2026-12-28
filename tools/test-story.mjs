// The story as data (the story bible, DECISIONS D-64), without a browser: the words that must be said are said;
// ORION is never longer than twelve words; every beat has a place in the order, every checkpoint a beat to
// come back to, every level a start and a name; the eighteen logs are all there, the three on the main path
// marked; what the workbench needs can always be got, and what makes it better can be found; the run never
// has more than two things broken at once and is as long as it says; and there are three hundred names.
//
//   node tools/test-story.mjs
import { checks } from './lib/ts-hooks.mjs';
const { STRINGS, t, wordCount } = await import('../src/content/strings.ts');
const { BEAT_ORDER, CHECKPOINTS, LEVELS_ALL, LEVEL_STARTS, beatFromSave, levelOf, reached } = await import('../src/ship/wake/beats.ts');
const { LOGS } = await import('../src/content/logs.ts');
const { RECIPES, ALWAYS } = await import('../src/ship/craft/recipes.ts');
const { RUN, MARKER, ORION, THAW, EVA, CHECK, PROLOGUE } = await import('../src/content/tuning.ts');
const { check, done } = checks();
const all = Object.entries(STRINGS);
const said = new Set(all.map(([, v]) => v));

// ---- what the bible, and the brief for the prologue after it, have somebody say, word for word.
const LINES = [
  'DAY 23 · 01:40 · FIFTY MINUTES EARLIER',
  'ARK SURVEY SHIP WREN · SEARCHING FOR THE LOST FREIGHTER MERIDIAN',
  'Third time this week. If it dies, I mutiny.',
  'It’s still repeating. Same structure. Nobody sends a signal with grammar by accident.',
  'Two more days of search, then we turn around. Whatever’s out there isn’t our job.',
  'I know why you pushed for this. I hope we find them, Scout.',
  'Signal strength rising. Probably nothing. Probably.',
  'Machine’s over there, Scout. The one I keep taping back together.',
  'Wait, wait. Something’s on every channel at once.',
  'That’s not me steering. I swear that’s not me.',
  'Doors are closing! I can’t stop them, I can’t...',
  'Pods! Everyone to the pods, go, go!',
  'The signal’s spiking, it’s right on top of us!',
  'Pods are shielded! Move!',
  'Scout, come on, don’t be a hero!',
  'Not you. I need you. Follow me.',
  'No. No, no. This was open a second ago.',
  'Other way. There’s another way. There has to be.',
  'Power’s dropping everywhere. I’m losing... I’m losing the ship.',
  'It’s sealed too. I’m sorry. I’m so sorry.',
  'Stay with me. Stay... Scout? Scout!',
  'Mayday, mayday. This is Wren. Anybody. Anybody at all.',
  '02:31.',
  'NO CHART MATCH.',
  'One crew member awake. That’s you. The others are in their pods.',
  'Main bus is down. Electrical is aft. Stay close.',
  'Two doors were locked by hand. Your access code.',
  'That’s the Meridian. Teo’s ship. It vanished eight months ago.',
  'HELM OFF. ASK ME WHY.',
  'Wren, this is Vessek Anchorage. Whatever you do, don’t start your drive.',
  'Next signal pulse in thirty-one hours.',
  'ACT II · WAKE THE CREW',
  'Dr. Quill’s thaw has to be slow. Too fast and she won’t wake.',
  '…Is everyone alive?',
  'Then let’s keep it that way.',
  'Carrow’s pod needs a new power cell. Mbeki’s needs a stabiliser we don’t carry.',
  'Abandoning ship. Anchorage took us in. If anyone comes looking, tell Scout I’m fine.',
  'You walked across space for me? I’m never letting that go.',
  'Took you long enough, Scout.',
  'I’ll fly it.',
  'Take their message home, Scout. Every name. Then come back for us.',
  'Drive’s running hot! Coolant, now!',
  'Breach in Cargo, you’ve got forty seconds of air.',
  'Hold on, big one coming!',
  'Light it!',
  'You were right to come. I’m still saying no first, next time.',
  'KESSIC DRIFT',
  'Teo is still out there.',
];
for (const line of LINES) check(`said: ${line.slice(0, 60)}`, said.has(line) || all.some(([, v]) => v.includes(line)));

// ---- ORION
const orion = all.filter(([k]) => /^(orion|pro\.orion)\./.test(k));
const long = orion.filter(([, v]) => wordCount(v) > 12);
check('ORION never says more than twelve words', long.length === 0, long.slice(0, 4).map(([k, v]) => `${k} (${wordCount(v)})`).join());
check('and has something to say', orion.length > 40, `${orion.length} lines`);

// ---- Teo has no pronoun in the bible, and gets none here.
const pronoun = all.filter(([, v]) => /\bTeo\b/.test(v) && /\b(he|she|his|her|hers|him)\b/i.test(v));
check('no line gives Teo a pronoun', pronoun.length === 0, pronoun.map(([k]) => k).join());

// ---- beats, checkpoints, levels
const has = (flags) => (f) => flags.includes(f);
check('every checkpoint comes back to a beat', CHECKPOINTS.every((c) => BEAT_ORDER.includes(c.beat)));
check('checkpoints are in the story’s order', CHECKPOINTS.every((c, i) => i === 0 || BEAT_ORDER.indexOf(c.beat) >= BEAT_ORDER.indexOf(CHECKPOINTS[i - 1].beat)));
check('a save resumes at the last checkpoint it has', CHECKPOINTS.every((c, i) => beatFromSave(has(CHECKPOINTS.slice(0, i + 1).map((x) => x.flag))) === c.beat));
check('a save with nothing in it is a new game', beatFromSave(() => false) === null);
check('seven levels, each with a start and a name', LEVELS_ALL.length === 7 && LEVELS_ALL.every((n) => BEAT_ORDER.includes(LEVEL_STARTS[n]) && levelOf(LEVEL_STARTS[n]) === n && t(`level.${n}`) !== `level.${n}` && t(`level.select.${n}`) !== `level.select.${n}`));
check('the prologue is before the first level', levelOf('coffee') === 0 && !reached('coffee', 'wake'));
check('every level can be begun from its own checkpoint', LEVELS_ALL.every((n) => CHECKPOINTS.some((c) => c.beat === LEVEL_STARTS[n])));

// ---- logs
check('eighteen logs', LOGS.length === 18 && new Set(LOGS.map((l) => l.id)).size === 18);
check('three of them on the main path', LOGS.filter((l) => l.main).length === 3, LOGS.filter((l) => l.main).map((l) => l.id).join());
for (const { id } of LOGS) {
  const body = t(`log.${id}.body`);
  const sentences = (body.match(/[.!?…]+(\s|$|”)/g) ?? []).length;
  check(`log ${id}: a title, a speaker, a few sentences`, t(`log.${id}.title`).length > 2 && t(`log.${id}.who`).length > 1 && sentences >= 2 && sentences <= (id === 'manifest' ? 14 : 9), `${sentences}`);
}

// ---- the workbench
check('three things to build', RECIPES.map((r) => r.part).sort().join() === 'fuse,patch,sealant');
check('nobody comes to the bench without enough', RECIPES.every((r) => ALWAYS.includes(r.base)));
check('each can be made stronger, with something else', RECIPES.every((r) => r.better.length > 0 && r.better.every((b) => !ALWAYS.includes(b))));

// ---- the run
const seconds = RUN.STRETCHES.reduce((n, s) => n + s.seconds, 0);
check('the run is about three minutes', seconds + RUN.LEVER >= 170 && seconds + RUN.LEVER <= 200, `${seconds + RUN.LEVER} s`);
check('the pulse is not due before the end of it', RUN.PULSE >= seconds + RUN.LEVER * 0.25, `${RUN.PULSE}`);
check('two checkpoints on the way', CHECKPOINTS.filter((c) => c.beat === 'run2' || c.beat === 'run3').length === 2);
for (const [i, s] of RUN.STRETCHES.entries()) {
  let most = 0;
  for (let at = 0; at < s.seconds + 60; at++) most = Math.max(most, s.breaks.filter((b) => at >= b.at && at < b.at + b.within).length);
  check(`stretch ${i + 1}: never more than two at once`, most <= 2 && s.breaks.length > 0, `${most}`);
}
check('all four kinds of trouble are met', new Set(RUN.STRETCHES.flatMap((s) => s.breaks.map((b) => b.kind))).size === 4);
check('missing one is never the end', RUN.MISS < RUN.HULL / 2);

// ---- the numbers the bible gives
check('the marker waits 45 s, and 30 in the run, and takes 3 to come', MARKER.AFTER === 45 && MARKER.AFTER_RUN === 30 && MARKER.FADE === 3);
check('ORION: 3 to 5 ahead, 8 behind, four looks a second at most', ORION.LEAD_GAP >= 3 && ORION.LEAD_GAP <= 5 && ORION.LEASH_FAR === 8 && ORION.LOOK >= 0.25);
check('the thaw is held for thirty seconds', THAW.SECONDS === 30);
check('the Meridian is four hundred metres off', EVA.LENGTH === 400);
check('a check is short', CHECK.PRESS.NEED <= 4 && CHECK.KEYS.NEED <= 6 && CHECK.HOLD.NEED <= 5);
check('the clock the player does not remember: when the helm was locked', t('pro.memory.clock') === '02:14' && t('pro.time') === '02:31.');

// ---- the lost ships
const FIRST = ['pro.caption', 'loading.lore.2', 'survey.contract.body', 'survey.lost', 'clearance.slab', 'orion.meridian.off', 'objective.eva', 'eva.sign', 'room.meridianSpine', 'log.manifest.title', 'log.manifest.body', 'log.last.title'];
check('wherever the Meridian is first met, it is said to be a freighter', FIRST.every((key) => /freighter/i.test(t(key)) && /meridian/i.test(t(key))), FIRST.filter((key) => !/freighter/i.test(t(key))).join());
check('its hull is stencilled as asked', t('clearance.slab') === 'ARK FREIGHTER · MERIDIAN · HULL 07');
check('the other two have names', ['survey.contract.body', 'survey.lost', 'loading.lore.2'].every((key) => /halcyon/i.test(t(key)) && /vesper/i.test(t(key))));

const { gameState } = await import('../src/core/GameState.ts');
gameState.loadFrom(JSON.stringify({ inventory: ['plating', 'oldNamePlate'] }));
check('a save that has its hull plate under another name keeps it', gameState.hasItem('meridianPlate') && gameState.data.inventory.length === 2, gameState.data.inventory.join());

// ---- three hundred names
const given = t('names.given').split(/\s+/);
const family = t('names.family').split(/\s+/);
check('names enough for three hundred', new Set(given).size === given.length && new Set(family).size === family.length && given.length * family.length >= 300, `${given.length} x ${family.length}`);
done();
