/**
 * The string table: player-facing text lives here, keyed `area.item`, so a writer or translator can
 * change words without touching scene code. Story facts come from LORE.md; lines here are written
 * from it, never the other way round.
 *
 * Coverage: every string added from the lore pass on is here. Older text (tutorial cards, dialogue
 * trees, journal logs) still sits next to the code that shows it; moving it in is a backlog item.
 */
export const STRINGS = {
  // Opening cinematic. One line on screen at a time; IntroScene times each one at
  // 2.5 s + 0.35 s per word, so edits here retime the sequence automatically.
  'intro.line.background': 'Day 23 past the Kessic Drift, hunting lost ships.',
  'intro.line.event': 'Then the sky went white. The Wren went dark.',
  'intro.line.status': 'Emergency power only. No engines, no charts, no familiar stars.',
  'intro.line.goal': 'Get the Wren flying. Find the way home.',
  'skip.hold': 'Hold to skip',
  'skip.key': 'Space',

  // Shown under the spinner while a scene loads. One per load, in order.
  'loading.lore.1': 'The Wren is a survey ship: built to look, not to fight.',
  'loading.lore.2': 'Three ARK Ltd freighters went quiet in the Kessic Drift.',
  'loading.lore.3': 'ORION keeps the ship’s log. It does not sleep.',
  // Shown on the loading screen when a scene change can't finish (GameFlow.go).
  'loading.failed.title': 'Something didn’t load',
  'loading.failed.body': 'Part of the game couldn’t be loaded. Check the connection, then reload. Your journey is saved at the last checkpoint.',
  'loading.failed.reload': 'Reload',

  // Title screen. title.name is the game's working title (DECISIONS D-17): change it here.
  'title.kicker': 'A deep-space survey',
  'title.name': 'Kethra',
  'title.tagline': 'Your ship went dark past the edge of the charts.\nWake it up.',
  // The title's corner labels: decoration, not readouts. The first is split on '//'.
  'title.hudTrack': 'Exploration // Research // Survival',
  'title.hudPlace': 'Beyond the Kessic Drift',
  'title.hudPlaceSub': 'Uncharted system',
  'title.hudEnd': 'The universe awaits',
  'title.hudSignal': 'Signal // Isilthe',
  'title.continue': 'Continue',
  'title.newGame': 'New game',
  'title.controls': 'Controls',
  'title.settings': 'Settings',
  'title.menuLabel': 'Main menu',
  'title.noSave': 'No saved journey yet',
  'title.saveUnreadable': 'The saved journey could not be read',
  'title.closeHint': 'Esc to close',
  'toast.continue': 'Continuing your saved journey.',
  'pause.restart': 'Restart from checkpoint',
  'toast.saveUnreadable': 'Your saved journey could not be read. Starting a new one.',

  // Controls screen. Keep in step with the code (README.md has the same list).
  'controls.note': 'The game teaches each of these the first time you need it.',

  // Credits. Required attribution for the CC BY planet maps (docs/ASSETS.md).
  'credits.planets': 'Planet maps adapted from Solar System Scope textures (solarsystemscope.com), based on NASA imagery. CC BY 4.0.',
  'credits.kits': 'Ship interior models: Modular Sci-Fi MegaKit by Quaternius (quaternius.com). CC0.',
  'credits.textures': 'Surface textures by Poly Haven (polyhaven.com). CC0.',
  'credits.font': 'Rajdhani by Indian Type Foundry, and Atkinson Hyperlegible by the Braille Institute of America. Both SIL Open Font License 1.1.',
  'credits.three': 'Rendering by three.js (threejs.org). MIT License.',
  'credits.original': 'Made by TSA team #____: code, story, characters, sound and procedural art.',

  // Painted signage aboard the Wren.
  'sign.helm.code': 'WREN-01',
  'sign.helm.label': 'HELM',
  'sign.deck.code': 'DECK 2',
  'sign.deck.label': 'WREN',
  'sign.door.gunner': 'TURRET',
  'sign.door.pilot': 'HELM',
  'sign.box.label': 'LOCK BYPASS',
  'sign.gunner.laser': 'DEBRIS LASER',
  'sign.gunner.traverse': 'TRAVERSE',
  'sign.pilot.helm': 'HELM CTRL',
  'sign.pilot.attitude': 'ATTITUDE',
  'sign.stow': 'STOW',
  'sign.tape': 'HELM OFF. ASK ME WHY.',
  // Wayfinding, stencilled at every junction (src/ship/zones). The arrows are part of the words.
  'sign.way.bridge': 'BRIDGE ↑',
  'sign.way.turret': 'TURRET BAY ←',
  'sign.way.electrical': 'ELECTRICAL ←',
  'sign.way.commons': 'COMMONS ↓',
  'sign.way.watch': 'WATCH ROOM ↑',
  'sign.way.aft': 'CARGO / ENGINES ↓',
  'sign.way.cargo': 'CARGO HOLD ↓',
  'sign.way.core': 'DRIVE CORE ↓',
  'sign.way.engine.port': 'PORT ENGINE ←',
  'sign.way.engine.stbd': 'STBD ENGINE →',
  'sign.way.medBay': 'MED BAY →',
  'sign.way.security': 'SECURITY →',
  'sign.way.staffRoom': 'STAFF ROOM →',
  'sign.way.survey': 'SURVEY OFFICE →',
  'sign.way.crewQuarters': 'CREW QUARTERS →',
  'sign.way.lifeSupport': 'LIFE SUPPORT →',
  'sign.way.comms': 'COMMS →',
  'sign.way.deflectors': 'DEFLECTORS →',
  'sign.plan.here': 'YOU ARE HERE',
  // The Med Bay (src/ship/zones/rooms/medBay.ts).
  'sign.med.cryo': 'KEEP CLEAR · CRYO',
  'sign.med.sleep': 'COLD SLEEP',
  'sign.med.lead': 'SURVEY LEAD',
  'sign.med.carrow': 'I. CARROW · DRIVE ENGINEER',
  'sign.med.mbeki': 'H. MBEKI · PILOT',
  'sign.med.supplies': 'SUPPLIES',
  'sign.med.defib': 'HEART KIT',
  'sign.med.wash': 'WASH HANDS',
  'sign.med.waste': 'WASTE',
  'sign.med.oxygen': 'OXYGEN',
  // Security (src/ship/zones/rooms/security.ts).
  'sign.sec.lockdown': 'LOCKDOWN',
  'sign.sec.keys': 'KEYS',
  'sign.sec.evidence': 'EVIDENCE · SEALED',
  'sign.sec.lamps': 'HAND LAMPS',
  'sign.sec.monitors': 'SHIP WATCH',
  'sec.board.title': 'DOOR LOCKS',
  'sec.board.isolated': 'ISOLATED 02:14',
  'sec.board.auth': 'AUTH: SURVEY LEAD',
  'sec.board.auto': 'AUTOMATIC',
  'sec.board.fore': 'TURRET BAY · FORE',
  'sec.board.port': 'TURRET BAY · PORT',
  'sec.roster.title': 'DUTY ROSTER',
  // The Staff Room (src/ship/zones/rooms/staffRoom.ts): the crew board, and what is written on the other one.
  'staff.photo.title': 'WREN · SURVEY CREW',
  'staff.photo.carrow': 'CARROW',
  'staff.photo.mbeki': 'MBEKI',
  'staff.photo.lead': 'SURVEY LEAD',
  'staff.rota.title': 'WHOSE TURN?',
  'staff.rota.1': 'Dishes: Carrow (again)',
  'staff.rota.2': 'Mopping: Mbeki',
  'staff.rota.3': 'Snacks: all of us, always',
  'staff.rota.4': 'Days since burnt toast: 0',
  'staff.rota.5': 'Why did ORION cross the deck?',
  'staff.rota.6': 'It didn’t. It IS the deck.',
  'staff.game': 'LONG DRIFT',
  // The Crew Quarters (src/ship/zones/rooms/crewQuarters.ts). The letter is Mbeki's, never sent.
  'crew.crest': 'WREN · SURVEY 7',
  'crew.engine': 'DRIVE 1 · STAGE 2',
  'crew.chart': 'KESSIC DRIFT · EDGE',
  'crew.freighter': 'ARK FREIGHTER LINE · 20 YEARS',
  'crew.letter.to': 'To ARK Ltd,',
  'crew.letter.1': 'Three freighters gone on one run, and you want a fourth ship to go and look. I have flown freight for twenty years. Nothing out there takes a ship and leaves no wreckage, so whatever this is, it isn’t weather.',
  'crew.letter.2': 'I’ll fly it. I am saying no first so that it is written down somewhere.',
  'crew.letter.from': 'H. Mbeki',
  'crew.letter.unsent': 'NOT SENT',
  // The Survey Office (src/ship/zones/rooms/survey.ts).
  'survey.chart': 'KESSIC DRIFT',
  'survey.fragment.1': 'RECOVERED · DRIFT EDGE',
  'survey.fragment.2': 'STAR NOT ON ANY CHART',
  'survey.contract.maker': 'ARK LTD',
  'survey.contract.title': 'SURVEY CONTRACT 7',
  'survey.contract.body': 'One ship, three crew, one year. Find three freighters lost in the Kessic Drift. Come home.',
  'survey.contract.signed': 'SIGNED',
  'survey.route': 'SURVEY ROUTE · DAY 1 TO 23',
  'survey.drawers': 'CHARTS',
  'survey.samples': 'SAMPLES',
  'survey.lost': 'LOST 1 · 2 · 3',
  // Life Support (src/ship/zones/rooms/lifeSupport.ts).
  'life.tank': 'SCRUBBER',
  'life.filters': 'AIR FILTERS',
  'life.run': 'PRESS TO PURGE',
  'life.oxygen': 'OXYGEN',
  'life.water': 'WATER',
  'life.handler': 'AIR HANDLER',
  'life.plant': 'WATER ME · MON WED FRI',
  'life.air': 'CABIN AIR',
  'life.good': 'GOOD',
  // Comms (src/ship/zones/rooms/comms.ts).
  'comms.rack': 'LONG RANGE RADIO',
  'comms.scope': 'DAY 22 · REPEATING SIGNAL',
  'comms.align': 'DISH ALIGNMENT',
  'comms.patch': 'PATCH BAY',
  'comms.print': 'DAY 22 · SIGNAL LOG',
  'comms.repeating': '…REPEATING',
  // The Deflectors (src/ship/zones/rooms/deflectors.ts).
  'deflect.field': 'FIELD EMITTER',
  'deflect.banks': 'CAPACITOR BANKS',
  'deflect.push': 'PRESS TO CHARGE',
  'deflect.grid': 'HULL GRID',
  'deflect.hit': 'IMPACT · FORE PORT',
  'deflect.keep': 'STAND CLEAR · FIELD LIVE',
  'med.occupant': 'OCCUPANT',
  'med.none': 'NONE · ON WATCH',
  'med.condition': 'CONDITION',
  'med.critical': 'CRITICAL',
  'med.damaged': 'CRYO CYCLE DAMAGED',
  'med.reserve': 'RESERVE POWER',
  'med.shut': 'DO NOT OPEN',
  'med.temp': 'BODY TEMP',
  'med.pulse': 'PULSE',
  'med.ready': 'CAPSULE READY',
  'med.clock': 'SHIP TIME',
  'sign.fire': 'FIRE POINT',
  'sign.ark': 'ARK LTD',
  'sign.cargo.bay': 'HOLD 1',
  'sign.cargo.load': 'LOADING DOOR',
  'sign.cargo.limit': 'STACK LIMIT 2',
  'sign.engine.port': 'ENGINE 1 · PORT',
  'sign.engine.stbd': 'ENGINE 2 · STBD',
  'sign.engine.walkway': 'KEEP TO WALKWAY',
  // On the drives themselves, their valves and what feeds them (src/ship/zones/engine).
  'sign.drive.1': 'DRIVE 1',
  'sign.drive.2': 'DRIVE 2',
  'sign.drive.pressure': 'HIGH PRESSURE',
  'sign.drive.load.1': 'DO NOT OPEN',
  'sign.drive.load.2': 'UNDER LOAD',
  'sign.drive.control': 'DRIVE CONTROL',
  'sign.drive.breakers': 'DRIVE BREAKERS',
  'sign.drive.catwalk': 'ONE AT A TIME',
  'sign.drive.hot': 'HOT SURFACE',
  'sign.drive.intake': 'INTAKE',
  'sign.core.label': 'DRIVE CORE',
  'sign.core.coolant': 'COOLANT',
  'core.screen.standby': 'Standby',
  'core.screen.online': 'Online',
  'core.screen.containment': 'Containment',
  'core.screen.output': 'Output',
  'sign.core.rail': 'STAY BEHIND RAIL',
  'sign.elec.bus': 'ENGINEERING BUS',
  'sign.elec.hazard': 'HIGH VOLTAGE',
  'sign.elec.breakers': 'BREAKERS 1-12',
  'sign.commons.galley': 'GALLEY',
  'sign.commons.water': 'WATER',
  'sign.commons.lockers': 'CREW LOCKERS',
  'sign.commons.status': 'SHIP STATUS',
  'sign.bridge.nav': 'NAVIGATION',
  'sign.bridge.sensors': 'SENSORS',
  'sign.deck.frame': 'FRAME',

  // The ship's rooms, on their doors, over their doorways and on the map (ship/interior/shipLayout.ts).
  'room.watch': 'WATCH ROOM',
  'room.commons': 'COMMONS',
  'room.bridge': 'BRIDGE',
  'room.turret': 'TURRET BAY',
  'room.electrical': 'ELECTRICAL',
  'room.cargo': 'CARGO HOLD',
  'room.portEngine': 'PORT ENGINE',
  'room.stbdEngine': 'STBD ENGINE',
  'room.driveCore': 'DRIVE CORE',
  'room.hall': 'PASSAGE',
  'room.comms': 'COMMS',
  'room.deflectors': 'DEFLECTORS',
  'room.lifeSupport': 'LIFE SUPPORT',
  'room.survey': 'SURVEY OFFICE',
  'room.medBay': 'MED BAY',
  'room.security': 'SECURITY',
  'room.staffRoom': 'STAFF ROOM',
  'room.crewQuarters': 'CREW QUARTERS',

  // The three levels: the card that opens each, and the one that closes it (ui/LevelCard.ts).
  'level.1': 'LEVEL 1 · BLACKOUT',
  'level.2': 'LEVEL 2 · TURRET',
  'level.3': 'LEVEL 3 · BRIDGE',
  'level.1.complete': 'LEVEL 1 · COMPLETE',
  'level.2.complete': 'LEVEL 2 · COMPLETE',
  'level.3.complete': 'LEVEL 3 · COMPLETE',
  'level.select': 'Levels',
  'level.select.1': 'Blackout',
  'level.select.2': 'Turret',
  'level.select.3': 'Bridge',
  'level.select.locked': 'Not reached yet',
  'level.select.number': 'Level {n}',
  'level.select.note': 'Start again from a level you have reached. This replaces your saved journey.',

  // The Commons' notice boards and screens (src/ship/zones/commons.ts).
  'commons.rota.title': 'WATCH ROTA · WREN',
  'commons.rota.1': 'CARROW · WATCH ROOM · 00-08',
  'commons.rota.2': 'MBEKI · HELM · 08-16',
  'commons.rota.3': 'SURVEY LEAD · 16-24',
  'commons.notice.1': 'GALLEY CLOSES 2200',
  'commons.notice.2': 'STOW LOOSE KIT BEFORE BURNS',
  'commons.notice.3': 'RETURN MUGS. YES, YOU.',
  'commons.status.fault': 'MAIN BUS DOWN',
  'commons.status.ok': 'ALL SECTIONS POWERED',
  'bridge.log': '1 RECORDED LOG · 02:14',
  // The helm's crew status: the second word joins the first once the player has seen the Med Bay.
  'bridge.crew.title': 'CREW STATUS',
  'bridge.crew.carrow': 'I. CARROW',
  'bridge.crew.mbeki': 'H. MBEKI',
  'bridge.crew.lead': 'SURVEY LEAD',
  'bridge.crew.sleep': 'COLD SLEEP',
  'bridge.crew.critical': 'COLD SLEEP · CRITICAL',
  'bridge.crew.watch': 'ON WATCH',

  // The objective strip, in the order the game shows them (src/ship/wake).
  'objective.console.reach': 'Route power at Electrical.',
  'objective.console.restore': 'Restore the power.',
  'objective.door.open': 'Reach the turret bay.',
  'objective.door.bypass': 'Bypass the door lock.',
  'objective.gunner.seat': 'Take the gunner’s seat.',
  'objective.clearance': 'Clear the asteroids.',
  'objective.door.other': 'Reach the bridge.',
  'objective.pilot.seat': 'Take the pilot’s seat.',
  // The quieter line under it: the aft check, which nothing on the way to the helm needs.
  'objective.aft.note': 'Optional: check the aft systems ({n} / {of})',

  // What E does, under the crosshair.
  'prompt.console': 'Open the power board',
  'prompt.door': 'Open the door',
  'prompt.door.sealed': 'Door sealed',
  'prompt.box': 'Open the bypass panel',
  'prompt.seat.gunner': 'Take the gunner’s seat',
  'prompt.seat.pilot': 'Take the pilot’s seat',
  'prompt.aft.cargo': 'Check the hoist',
  'prompt.aft.portEngine': 'Check the port engine',
  'prompt.aft.stbdEngine': 'Check the starboard engine',
  'prompt.aft.driveCore': 'Check the drive core',
  // The rooms nobody has to visit (src/ship/zones/rooms).
  'prompt.settled': 'Get up',
  'prompt.med.pod': 'Look at the capsule',
  'prompt.med.table': 'Sit on the table',
  'prompt.med.station': 'Read the monitors',
  'prompt.sec.desk': 'Sit at the desk',
  'prompt.staff.sofa': 'Sit on the sofa',
  'prompt.staff.photo': 'Look at the crew board',
  'prompt.crew.locker': 'Open the locker',
  'prompt.survey.chart': 'Lean over the chart',
  'prompt.life.filter': 'Run the filters',
  'prompt.comms.seat': 'Put on the headset',
  'prompt.deflect.charge': 'Charge the banks',
  'prompt.crew.letter': 'Read the letter',
  'prompt.crew.bunk': 'Sit on your bunk',
  'prompt.sec.board': 'Read the lock board',

  // ORION, the ship's computer: one caption at a time, twelve words at most. Shown with the
  // speaker's name in front (ui/orion.ts). The story is still to be written: keep these plain.
  'orion.wake': 'Power failure. Lighting offline. Navigation reports a fault.',
  'orion.wake.bus': 'Main bus is down. Electrical is aft of the commons.',
  'orion.relink.open': 'Power bus down. Wire each breaker to its system. No crossing.',
  'orion.relink.hint': 'Start with the door locks. That wire has the least room.',
  'orion.relink.solved': 'Power bus restored. Bringing the decks up.',
  'orion.door.locked': 'Door sealed. Lock has no power. Bypass panel beside it.',
  'orion.turret.both': 'Turret bay locks share a circuit. Both open.',
  'orion.bridge.early': 'Helm stays locked until the hull is clear.',
  'orion.bypass.solved': 'Bypass holds. Door opening.',
  'orion.gunner.enter': 'Debris laser offline since the event. Seat is yours.',
  'orion.clearance.done': 'Hull clear. The bridge is forward.',
  'orion.pilot.enter': 'Helm is locked to a pilot. Take the seat.',
  // The aft check (ship/wake/beats.ts, AFT_CHECKS): asked once on the way aft, then a line for each.
  'orion.aft.ask': 'Aft sensors are dark. Check the hold, engines and core for me.',
  'orion.aft.cargo': 'That case was mid-lift when the power went. The hoist brake held.',
  'orion.aft.portEngine': 'Engine one is banked and whole. It answers when the helm asks.',
  'orion.aft.stbdEngine': 'Engine two took the worst. Still whole. I can trim round it.',
  'orion.aft.driveCore': 'Core is online. Containment held through all of it.',
  // The Med Bay's three capsules, and the third time either of the two asleep is tried.
  'orion.med.lead': 'Your pod. Empty since your watch began.',
  'orion.med.carrow': 'Carrow’s cryo cycle is damaged. Opening it here isn’t safe.',
  'orion.med.mbeki': 'Mbeki’s on reserve power. These pods can’t hold them forever.',
  'orion.med.third': 'They need a real med station. Not this ship.',
  // Security's door-lock board.
  'orion.sec.board': 'Someone with your access did this. You.',
  // The Staff Room's crew board.
  'orion.staff.photo': 'Crew of three. Two asleep, one on watch. You.',
  // Comms' headset, and the Deflectors' capacitor banks.
  'orion.comms.signal': 'Day 22’s signal. It never stopped.',
  'orion.deflect.charge': 'Banks charged. The fore port sector still reads the impact.',
  // Life Support's filter panel.
  'orion.life.filter': 'Air filters at full. Smells better already, I am told.',
  // The Survey Office's chart of the Drift.
  'orion.survey.chart': 'One star out there is on no chart. I checked twice.',
  // The Crew Quarters: the player's own bunk.
  'orion.crew.bunk': 'Your bunk. Not slept in for twenty-three days.',
  // What ORION says before a puzzle, by how the one before it went (ship/wake/performance.ts,
  // `rate`): clean, with mistakes, or with a hint. Then the helm's line, by the ending.
  'orion.bypassA.clean': 'Lights back without a slip. This lock should be a breeze.',
  'orion.bypassA.mistakes': 'The lights took a few tries. Take this lock slowly.',
  'orion.bypassA.hints': 'The lights needed my help. Read the labels on this one.',
  'orion.clearance.clean': 'Clean work on that lock. The laser should suit you.',
  'orion.clearance.mistakes': 'That lock fought back. Rocks are simpler: point and fire.',
  'orion.clearance.hints': 'The lock needed a pointer. Out here, I can aim for you.',
  'orion.bypassB.clean': 'Not one rock touched us. One lock left. Easy.',
  'orion.bypassB.mistakes': 'A few rocks got through. Steady hands for this last lock.',
  'orion.bypassB.hints': 'We cleared them together. Last lock: follow each wire by colour.',
  'orion.outro.smooth': 'Helm accepted. Every system green. Smooth ride home.',
  'orion.outro.rough': 'Helm accepted. A few warnings. We will manage.',
  'orion.outro.rougher': 'Helm accepted. Engine is running rough. Hold on.',
  'orion.outro.noHints': 'Helm accepted. I have no hints left. You fly.',
  'orion.strike': 'Asteroid strike. Engine is out. We are adrift.',
  'orion.name': 'ORION',

  // Relink, the ship's power bus on the wall panel in Electrical (src/ship/relink). The header and
  // the hardware's stencils are drawn in capitals.
  'relink.header': 'Ship power bus',
  'relink.how': 'Wire each breaker to the port that looks the same. Wires cannot cross.',
  'relink.solved': 'Ship power bus restored',
  'relink.junction.1': 'Engineering',
  'relink.junction.2': 'Bus',
  'relink.system.consoles': 'Consoles',
  'relink.system.radio': 'Radio',
  'relink.system.lights': 'Commons lights',
  'relink.system.air': 'Air plant',
  'relink.system.doors': 'Door locks',
  // The same systems on the board, each on a plate in its own cell of the ship's plan: the Commons'
  // name is on the plan beside its plate.
  'relink.tag.consoles': 'Consoles',
  'relink.tag.radio': 'Radio',
  'relink.tag.lights': 'Lights',
  'relink.tag.air': 'Air plant',
  'relink.tag.doors': 'Door locks',
  // Each breaker's rating, on its tag and on the wiring-standard plate.
  'relink.rating.G': '5V',
  'relink.rating.V': 'Comms',
  'relink.rating.B': '24V',
  'relink.rating.Y': '12V',
  'relink.rating.R': '48V',
  'relink.plate.maker': 'ARK Ltd',
  'relink.plate.title': 'Wiring standard',
  'relink.showOne': 'Show me one wire',
  'relink.fault': 'Power fault',
  'relink.fault.sub': 'Route power at Electrical',
  'relink.wire.R': 'Red, triangle',
  'relink.wire.G': 'Green, circle',
  'relink.wire.B': 'Blue, square',
  'relink.wire.Y': 'Yellow, star',
  'relink.wire.V': 'Violet, diamond',
  // Relink's one coach mark, the first time the board opens (ui/CoachMark.ts).
  'coach.relink.title': 'Matching ports',
  'coach.relink.body': 'Drag from a port on the junction to the port that looks the same.',

  // Bypass, the door lock's hotwire box (src/ship/bypass).
  'bypass.header': 'Door lock · Bypass',
  // The instruction line under the box: the step the player is on.
  'bypass.step.1': 'Step 1: connect the feed to the lock’s wire',
  'bypass.step.2': 'Step 2: pulse when the needle is green',
  // The feed's plate beside it; door B's is torn through the second digit ('_').
  'bypass.sticker': 'Feed 12V · Cabin bus',
  'bypass.sticker.torn': 'Feed 1_V · Cabin bus',
  'bypass.sticker.pencilled': 'Feed 12V · Cabin bus',
  'bypass.plate': 'Lock · 12V DC',
  'bypass.wrong': 'Wrong feed. No current to the lock.',
  'bypass.pick': 'Touch the feed to a wire first.',
  'bypass.fast': 'Too fast. One spark at a time.',
  'bypass.trip': 'Bus tripped. Let it settle, then spark in the green.',
  'bypass.settling': 'Still settling. Wait for the needle to come back.',
  'bypass.spark': 'Spark',
  'bypass.solved': 'Lock open',
  'bypass.rating': '· {v}V',
  'bypass.part.lock': 'Lock solenoid',
  'bypass.part.motor': 'Door motor',
  'bypass.part.lamp': 'Frame lamp',
  'bypass.part.display': 'Door display',
  'bypass.diagram.feed': 'Feed',
  'bypass.diagram.lock': 'Lock',
  'bypass.diagram.motor': 'Motor',
  'bypass.diagram.lamp': 'Lamp',
  'bypass.diagram.display': 'Display',
  'bypass.diagram.relay': 'Relay',
  'bypass.tag.1': 'Lock isolated ·',
  'bypass.tag.2': 'Do not close',
  'bypass.gauge': 'Bus stability',
  'bypass.wire': 'Wire {n}',
  'bypass.wire.named': 'Wire {n}: {part}, {v}V',
  'bypass.feed': 'The feed’s copper end',
  // Bypass's coach marks (ui/CoachMark.ts): door A's five, in order, the last two once step 2 begins,
  // and door B's one. Titles are drawn in capitals.
  'coach.bypass.power.title': 'Your power',
  'coach.bypass.power.body': '12 V from the cabin bus. Drag this copper end to a wire below.',
  'coach.bypass.parts.title': 'The door’s parts',
  'coach.bypass.parts.body': 'Each part needs a different voltage. Read the plates.',
  'coach.bypass.tag.title': 'Why it’s locked',
  'coach.bypass.tag.body': 'Someone cut the lock’s power by hand.',
  'coach.bypass.timing.title': 'Timing',
  'coach.bypass.timing.body': 'The power is unstable. Press Space when the needle is in the green.',
  'coach.bypass.bolt.title': 'The bolt',
  'coach.bypass.bolt.body': 'Three clean pulses open the lock. A near miss slides it back one. A wild one trips the bus.',
  'coach.bypass.burned.title': 'Scorched labels',
  'coach.bypass.burned.body': 'Each wire has its own colour. Follow one from its part down to its end.',

  // The coach mark's own buttons (ui/CoachMark.ts), and the ? that plays a puzzle's marks again.
  'coach.next': 'Next',
  'coach.done': 'Got it',
  'coach.skip': 'Skip',
  'coach.step': '{n} / {of}',
  'coach.replay': 'Show the tips again',

  // Clearance, the debris laser in the gunner's turret (src/ship/clearance).
  'clearance.wave': 'Round {n} / {of}',
  // Big and centred: why the rocks have to go, then each round as it starts.
  'clearance.brief': 'Rocks are drifting around the ship. Clear them so it is safe to leave.',
  'clearance.round': 'ROUND {n}',
  'clearance.hit': '+1',
  'clearance.assist': 'Aim assist',
  'clearance.assist.on': 'ON',
  'clearance.assist.off': 'OFF',
  'clearance.assist.how': 'Aim assist is on. Press Space to fire.',
  'clearance.assist.offer': 'Having trouble? Press T for aim assist.',
  'clearance.rocks': 'Rocks',
  'clearance.shield': 'Shield',
  'clearance.recharging': 'Shield recharging…',
  'clearance.proximity': 'Debris proximity',
  'clearance.clear': 'Hull clear',

  // The theme layer (THEME_STATS in content/tuning.ts): what each puzzle teaches.
  'stat.engineering.relink': '+1 Engineering. You read circuits faster.',
  'stat.perception.bypass': '+1 Perception. You spot movement sooner.',
  'stat.engineering.clearance': '+1 Engineering. You read worn labels.',
  'aft.complete': 'Aft check complete. ORION trims the engines: one mistake forgiven.',

  // The controls panel on the left (src/ui/ControlsPanel.ts): a key and one word.
  'controls.panel.title': 'Controls',
  'controls.word.move': 'Move',
  'controls.word.look': 'Look',
  'controls.word.interact': 'Interact',
  'controls.word.pause': 'Pause',
  'controls.word.hide': 'Hide controls',
  // The tab on the panel's edge (a chevron): what a click on it does.
  'controls.tab.hide': 'Hide the controls',
  'controls.tab.show': 'Show the controls',
  'controls.word.draw': 'Draw a wire',
  'controls.word.cursor': 'Move the cursor',
  'controls.word.pick': 'Pick up · put down',
  'controls.word.clear': 'Clear a wire',
  'controls.word.reset': 'Reset the board',
  'controls.word.close': 'Close',
  'controls.word.probe': 'Touch a wire',
  'controls.word.spark': 'Spark',
  'controls.word.aim': 'Aim',
  'controls.word.fire': 'Fire',
  'controls.word.assist': 'Aim assist',
  'controls.word.mute': 'Sound on · off',

  // The two prompts a new game opens with, one at a time in the middle of the screen
  // (src/ui/Tutorial.ts). Each stays until the player has done it.
  'tutorial.step': 'Step {n} of {of}',
  'tutorial.look.click': 'Click to look around',
  'tutorial.look.move': 'Now move the mouse to look around',
  'tutorial.move': 'Use W A S D to move',
  'tutorial.move.also': 'The arrow keys work too',

  // The sound button in the top right corner (src/ui/SoundButton.ts).
  'sound.on': 'Sound is on. Click to mute.',
  'sound.off': 'Sound is off. Click to turn it on.',

  // The pilot room's screens, and the end card (src/ui/EndCard.ts). The second line is a
  // placeholder until the story is written.
  'helm.locked': 'Helm locked',
  'helm.live': 'Helm accepted',
  // The four endings (ship/wake/performance.ts, `chooseEnding`): a name, the closing line, and why
  // this run earned it. "Ending #4 of 3" is the secret one, on purpose.
  'end.unlocked': 'Ending #{n} of {of} unlocked',
  'end.rough.name': 'Rough Trip',
  'end.rough.line': 'It’s going to be a rough trip home.',
  'end.rough.why': 'Mistakes along the way: {n}. The Wren flies, with a few warnings showing.',
  'end.smooth.name': 'Smooth Ride',
  'end.smooth.line': 'Smooth ride home from here.',
  'end.smooth.why': 'Every puzzle solved without a single mistake.',
  'end.smooth.why.forgiven': 'One mistake, forgiven: your aft check let ORION trim the engines.',
  'end.aft': 'Aft systems checked: {n} of {of}',
  'end.noHints.name': 'No Hints Left',
  'end.noHints.line': 'No hints to guide you home from here.',
  'end.noHints.why': 'You used every hint the ship had to give.',
  'end.stranded.name': 'Adrift',
  'end.stranded.line': 'The engine is out. The Wren drifts, and waits for rescue.',
  'end.stranded.why': 'The ship sat still too long, and a passing asteroid found it.',
  'end.again': 'Play again',
  'end.status': 'Ship status',
  'status.engine': 'Engine',
  'status.hull': 'Hull',
  'status.power': 'Power',
  'status.doors': 'Doors',
  'status.guidance': 'ORION guidance',
  'status.ok': 'OK',
  'status.warning': 'WARNING',
  'status.manual': 'MANUAL',
  'status.damaged': 'DAMAGED',
  'status.offline': 'OFFLINE',
  'status.failed': 'FAILED',
  'end.credits': 'Credits',
  'end.title': 'Back to title',
  'end.returning': 'Returning to the title in {n} s',

  // Settings added with the redesign.
  'settings.controlsPanel': 'Show controls panel',
  'settings.minimap': 'Show minimap',
  'settings.minimapNorth': 'Minimap: bow stays up',
  'settings.cameraShake': 'Camera shake',
  'settings.cameraShake.hint': 'How much the engine rooms shake the view. Reduced motion turns it off.',
  // The ending shortcuts (src/debug/endings.ts).
  'debug.idle.short': 'Idle timer: {n} seconds',
  'debug.idle.normal': 'Idle timer: {n} minutes',
  'settings.reducedMotion.os': 'On because this computer has animations turned off. Untick it to see the cutscenes move.',

} as const;

export type StringKey = keyof typeof STRINGS;

/** The string for `key`, with any `{name}` placeholders filled from `vars`. */
export function t(key: StringKey, vars?: Record<string, string>): string {
  const s: string = STRINGS[key];
  return vars ? s.replace(/\{(\w+)\}/g, (m, name: string) => vars[name] ?? m) : s;
}

/** Words in a string, for timing on-screen text by reading pace. */
export function wordCount(text: string): number {
  return text.trim().split(/\s+/).length;
}

/** The start of a text for a one-line summary, cut at a word and marked as cut. */
export function excerpt(text: string, max = 80): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 1))}…`;
}

/** A string with `{name}` placeholders filled in, e.g. format('map.data.flightValue', { days: 6, margin: 2 }). */
export function format(key: StringKey, values: Record<string, string | number>): string {
  return t(key).replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? `{${name}}`));
}
