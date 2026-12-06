import type { AttributeKey } from '../../core/GameState';
import { gameState } from '../../core/GameState';
import type { DialogueNode, DialogueOption, DialogueTree } from '../../dialogue/DialogueSystem';
import type { RobotId } from './robots';

/**
 * What the four tenders say (LORE.md, "The tenders"; voice guide there). Each is written to be told
 * from the others by ear: Pip in quick short bursts, Moss slowly and drily, Tally in counts, Vesper
 * in measured, formal lines. None of them lies, and none of them knows more than a machine left in a
 * garden for 880 years would know.
 *
 * Each conversation does one job: say who the tender is, say what is broken where it stands, and say
 * how to mend it. A second pass through shows the topics again, so a line missed is not lost. Each
 * also holds one line that a skill opens, which gives a little more of the story and a point of the
 * skill it took to ask.
 */
export const ROBOT_NAME: Record<RobotId, string> = { pip: 'Pip', moss: 'Moss', tally: 'Tally', vesper: 'Vesper' };

const has = (flag: string) => gameState.hasFlag(flag);

/** An option a skill opens, that rewards the skill once. */
function skilled(text: string, next: string, attribute: AttributeKey, min: number, lockedHint: string, rewardFlag: string, reward: AttributeKey): DialogueOption {
  return {
    text,
    next,
    requires: { attribute, min },
    lockedHint,
    onChoose: () => {
      if (has(rewardFlag)) return;
      gameState.setFlag(rewardFlag);
      gameState.addAttributeXp(reward, 1);
    },
  };
}

const BYE: DialogueOption = { text: 'I’ll be going.', next: null };

function tree(id: RobotId, speaker: string, greeting: string, returning: string, topics: DialogueOption[], answers: Record<string, string>): DialogueTree {
  const met = `kethra_met_${id}`;
  const back: DialogueOption = { text: 'Something else.', next: 'topics' };
  const nodes: Record<string, DialogueNode> = {
    hello: { id: 'hello', speaker, text: greeting, options: [...topics, BYE], onEnter: () => gameState.setFlag(met) },
    topics: { id: 'topics', speaker, text: returning, options: [...topics, BYE] },
  };
  for (const [key, text] of Object.entries(answers)) nodes[key] = { id: key, speaker, text, options: [back, BYE] };
  return { id: `kethra_${id}`, startNode: has(met) ? 'topics' : 'hello', nodes };
}

export function pipTalk(onBriefed: () => void): DialogueTree {
  const t = tree(
    'pip',
    ROBOT_NAME.pip,
    'Oh! A lamp that walks. You came down in the little boat. I am Pip. I find lanterns. You are the first new one in a very long count.',
    'Still here! Good. Ask.',
    [
      { text: 'What is this place?', next: 'place' },
      { text: 'Why is it so dark?', next: 'dark' },
      { text: 'Where should I go?', next: 'way' },
      skilled('"First new one." Who came before me?', 'before', 'perception', 2, 'It said "the first new one". There is a question in that, if you were sharper.', 'kethra_pip_asked', 'perception'),
    ],
    {
      place: 'The grove. The Kindling grew it, and made us to keep it. Then the sky went white, and they were gone, and nobody said stop. So we kept keeping.',
      dark: 'The Heart is asleep. No light in the roots. No water in the steps. Three broken things, and three tenders watching them. None of us was made with hands. You were.',
      way: 'Follow the lit stones north to the crossing. Three signs hang there. Leaf is west: Moss, and the light roots. Wave is east: Tally, and the sluice. Sun is north, up the stair: Vesper, and the Heart. Do the Heart last. It will not listen while it is dark and dry.',
      before: 'Tall ones, in a ship that smelled of rust. They took the bright stones out of the lamps and did not say thank you. They left a box. East of the landing, off the little trail.',
    },
  );
  t.nodes.way.onEnter = onBriefed;
  return t;
}

export function mossTalk(): DialogueTree {
  const mended = has('kethra_roots_mended');
  return tree(
    'moss',
    ROBOT_NAME.moss,
    'Mm. A visitor. Mind the lilies. I am Moss. I keep the lantern tree. Eight hundred and eighty winters. It has not thanked me once.',
    mended ? 'Mm. The lamps are lit. I keep looking at them.' : 'Mm. You again. Mind the lilies.',
    [
      mended ? { text: 'The roots are mended.', next: 'thanks' } : { text: 'What is wrong with the tree?', next: 'wrong' },
      { text: 'How are the roots joined?', next: 'how' },
      skilled('Why did the white sky pull them loose?', 'why', 'engineering', 2, 'Something pulled four roots out at once. You would need to know machines to ask what.', 'kethra_moss_asked', 'archaeology'),
    ],
    {
      wrong: 'Nothing is wrong with the tree. The roots are wrong. Four light roots, out of their sockets since the sky went white. I have spades. I do not have fingers. The loom is at the trunk’s foot, under the sign.',
      how: 'Each root carries one colour and wears one sign. Each socket wears one too. Like to like. Do not force them. They sulk.',
      why: 'The white sky called every Kindling light home, all at once. The roots tried to go. Roots are loyal that way. The lamps went dark because their light left, not because anything broke.',
      thanks: 'Eight hundred and eighty winters, and a stranger does it in an evening. Mm. Thank you. The tree would say so, if it were the kind.',
    },
  );
}

export function tallyTalk(): DialogueTree {
  const open = has('kethra_sluice_open');
  return tree(
    'tally',
    ROBOT_NAME.tally,
    'Visitor number one. Of one. I am Tally. I keep the sluice: ten gates, four basins, one stream. At present, none of them running.',
    open ? 'Ten of ten. The count is closed. I am watching it run.' : 'Visitor number one, second conversation. Go on.',
    [
      open ? { text: 'The water is running.', next: 'thanks' } : { text: 'Why has the water stopped?', next: 'stopped' },
      { text: 'Where does the water go?', next: 'where' },
      skilled('You sound tired of counting.', 'tired', 'persuasion', 2, 'There is something under all that counting. You would need a way with people to reach it.', 'kethra_tally_asked', 'persuasion'),
    ],
    {
      stopped: 'The gates open in order, one to ten. The channel fills from the bottom. Open one out of turn and all ten drop. I have seen it done wrong four thousand and eleven times, by rain and falling branches. I have one arm, and it holds my rod. The board is by the pool.',
      where: 'Down to the pond, carrying light. And up the stair to the Heart. Up. The Kindling were proud of that part.',
      tired: 'Three hundred and twenty-one thousand nights. I stopped expecting the count to end. You could end it. I find I would like that.',
      thanks: 'Ten of ten. I am going to stand here and watch it for some time. Do not tell Moss I was pleased.',
    },
  );
}

export function vesperTalk(): DialogueTree {
  const awake = has('kethra_mechanism_solved');
  const ready = has('kethra_roots_mended') && has('kethra_sluice_open');
  return tree(
    'vesper',
    ROBOT_NAME.vesper,
    'Be welcome at the Heart. I am Vesper. I sang the Rite here every evening, until there was no one left to answer. I still sing. The Heart does not.',
    awake ? 'Listen. The water is climbing.' : 'Be welcome again.',
    [
      { text: 'What is the Heart?', next: 'what' },
      awake ? { text: 'It is awake.', next: 'thanks' } : { text: 'How is it woken?', next: ready ? 'how' : 'notyet' },
      skilled('Why did it go dark in the first place?', 'why', 'archaeology', 2, 'There is a history here. You have not read enough Kindling carving to ask about it.', 'kethra_vesper_asked', 'insight'),
    ],
    {
      what: 'A cistern and a lamp. It lifts the water and it lights the grove. The Kindling tuned it by breath: a pattern called, and the pattern answered. That is the Rite.',
      notyet: 'It cannot hear you yet. It needs light in its roots and water in its channels. Moss keeps the one and Tally the other. When both are mended, come to the call-stone.',
      how: 'Stand at the call-stone. The Heart sings first, a little more each time. Give each song back exactly. If you slip, it sings again. It is patient. It has had to be.',
      why: 'It answers a voice from far away, and that voice has drifted. I do not know more than that. The last carving stands behind me, by the ring. Read it before you decide to wake anything.',
      thanks: 'It is. Take what it has made: resonant crystal. It grows it for whoever answers, and nobody else is coming to collect.',
    },
  );
}
