import type { Stage } from './rules';

/**
 * HULL BREAKER's five sections of hull, by hand (the brief's §5.2): each a shape of the Wren's skin,
 * not rows of colour. 'c' corroded, 'a' armoured, 'p' conduit, 'b' bolted, '.' clean hull already.
 * Sixteen plates across.
 */
export const HULL_STAGES: Stage[] = [
  {
    name: 'ACCESS HATCH',
    rows: [
      '....cccccccc....',
      '..cccccccccccc..',
      '.acccbbbbbbccca.',
      '.accb......bcca.',
      '.acb........bca.',
      '.accb......bcca.',
      '.acccbbbbbbccca.',
      '..cccccccccccc..',
      '....cccccccc....',
    ],
  },
  {
    name: 'WING ROOT',
    rows: [
      'aaaaaaaaaaaaaaaa',
      'ccccccpccpcccccc',
      '.cccccpccpccccc.',
      '..ccccpccpcccc..',
      '...cccpppppccc..',
      '....cccccccc....',
      '.....cccccc.....',
      '......bbbb......',
    ],
  },
  {
    name: 'SENSOR DOME',
    rows: [
      '......aaaa......',
      '....aaccccaa....',
      '...accppppcca...',
      '..accpccccpcca..',
      '..acpccbbccpca..',
      '.accpcb..bcpcca.',
      '.accpcb..bcpcca.',
      'aaccppppppppccaa',
      'bbb..bbbbbb..bbb',
    ],
  },
  {
    name: 'KEEL SPINE',
    rows: [
      'b......aa......b',
      'cc....caac....cc',
      'acc..ccppcc..cca',
      '.acccpbppbpccca.',
      '..aappbccbppaa..',
      '.acccpbppbpccca.',
      'acc..ccppcc..cca',
      'cc....caac....cc',
      'b......aa......b',
    ],
  },
  {
    name: 'RADIATOR BANK',
    rows: [
      'aa.aa.aa.aa.aa.a',
      'cc.cc.cc.cc.cc.c',
      'cp.cp.cp.cp.cp.c',
      'cc.cc.cc.cc.cc.c',
      'pppppppppppppppp',
      'cc.cc.bb.cc.cc.c',
      'ca.ca.bb.ac.ac.a',
      'cc.cc.cc.cc.cc.c',
      'bb.bb....bb.bb.b',
      'cccccccccccccccc',
    ],
  },
];
