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
  'sign.door.pilot': 'HELM',
  'sign.box.label': 'LOCK BYPASS',
  'sign.flight.manual': 'MANUAL FLIGHT',
  'sign.flight.thrusters': 'THRUSTERS',
  'sign.pilot.helm': 'HELM CTRL',
  'sign.pilot.attitude': 'ATTITUDE',
  'sign.stow': 'STOW',
  'sign.sealed': 'SEALED',
  'sign.tape': 'HELM OFF. ASK ME WHY.',
  // Wayfinding, stencilled at every junction (src/ship/zones). The arrows are part of the words.
  'sign.way.bridge': 'BRIDGE ↑',
  'sign.way.turret': 'FLIGHT BAY ←',
  'sign.way.electrical': 'ELECTRICAL ←',
  'sign.way.commons': 'COMMONS ↓',
  'sign.way.watch': 'WATCH ROOM ↑',
  'sign.way.aft': 'CARGO / ENGINES ↓',
  'sign.way.cargo': 'CARGO HOLD ↓',
  'sign.way.core': 'DRIVE CORE ↓',
  'sign.way.engine.port': 'PORT ENGINE ←',
  'sign.way.engine.stbd': 'STBD ENGINE →',
  'sign.plan.here': 'YOU ARE HERE',
  'sign.fire': 'FIRE POINT',
  'sign.ark': 'ARK LTD',
  'sign.cargo.bay': 'HOLD 1',
  'sign.cargo.load': 'LOADING DOOR',
  'sign.cargo.limit': 'STACK LIMIT 2',
  'sign.engine.port': 'ENGINE 1 · PORT',
  'sign.engine.stbd': 'ENGINE 2 · STBD',
  'sign.engine.walkway': 'KEEP TO WALKWAY',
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
  'room.turret': 'FLIGHT BAY',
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
  'room.infirmary': 'INFIRMARY',
  'room.security': 'SECURITY',

  // The three levels: the card that opens each, and the one that closes it (ui/LevelCard.ts).
  'level.1': 'LEVEL 1 · BLACKOUT',
  'level.2': 'LEVEL 2 · FLIGHT',
  'level.3': 'LEVEL 3 · BRIDGE',
  'level.1.complete': 'LEVEL 1 · COMPLETE',
  'level.2.complete': 'LEVEL 2 · COMPLETE',
  'level.3.complete': 'LEVEL 3 · COMPLETE',
  'level.select': 'Levels',
  'level.select.1': 'Blackout',
  'level.select.2': 'Flight',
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

  // The objective strip, in the order the game shows them (src/ship/wake).
  'objective.console.reach': 'Route power at Electrical.',
  'objective.console.restore': 'Restore the power.',
  'objective.door.open': 'Reach the flight bay.',
  'objective.door.bypass': 'Bypass the door lock.',
  'objective.flight.seat': 'Take the flight seat.',
  'objective.approach': 'Fly to Kethra. Dodge the asteroids.',
  'objective.door.other': 'Reach the bridge.',
  'objective.pilot.seat': 'Take the pilot’s seat.',
  // The quieter line under it: the aft check, which nothing on the way to the helm needs.
  'objective.aft.note': 'Optional: check the aft systems ({n} / {of})',

  // What E does, under the crosshair.
  'prompt.console': 'Open the power board',
  'prompt.door': 'Open the door',
  'prompt.door.sealed': 'Door sealed',
  'prompt.box': 'Open the bypass panel',
  'prompt.seat.flight': 'Take the flight seat',
  'prompt.seat.pilot': 'Take the pilot’s seat',
  'prompt.aft.cargo': 'Check the hoist',
  'prompt.aft.portEngine': 'Check the port engine',
  'prompt.aft.stbdEngine': 'Check the starboard engine',
  'prompt.aft.driveCore': 'Check the drive core',
  'prompt.orion': 'Talk to ORION',
  'prompt.orion.close': 'Never mind',
  // OFF-WATCH, the crew's arcade cabinet in the Commons (src/arcade, DECISIONS D-55).
  'prompt.arcade': 'Play OFF-WATCH',
  'arcade.marquee': 'OFF-WATCH',
  'arcade.marquee.sub': 'CREW RECREATION',
  'arcade.cardReader': 'CREW ID',
  'arcade.maker': 'ARK LTD · UNIT 7',

  // ORION, the ship's computer: one caption at a time, twelve words at most. Shown with the
  // speaker's name in front (ui/orion.ts). The story is still to be written: keep these plain.
  'orion.wake': 'Power failure. Lighting offline. Navigation reports a fault.',
  'orion.wake.bus': 'Main bus is down. Electrical is aft of the commons.',
  'orion.relink.open': 'Power bus down. Wire each breaker to its system. No crossing.',
  'orion.relink.hint': 'Start with the door locks. That wire has the least room.',
  'orion.relink.solved': 'Power bus restored. Bringing the decks up.',
  'orion.door.locked': 'Door sealed. Lock has no power. Bypass panel beside it.',
  'orion.turret.both': 'Flight bay locks share a circuit. Both open.',
  'orion.bridge.early': 'Helm stays locked for now. It is not safe to leave.',
  // A sealed door, tried: one line each, twelve words at most. These rooms never open.
  'orion.sealed.infirmary': 'Infirmary sealed. No power routed there.',
  'orion.sealed.security': 'Security is locked down. Not from here.',
  'orion.sealed.survey': 'Survey office sealed. Records later.',
  'orion.sealed.lifeSupport': 'Life support runs itself. Sealed for safety.',
  'orion.sealed.comms': 'Comms room sealed. The radio works from the bridge.',
  'orion.sealed.deflectors': 'Deflector room sealed. Field is holding.',
  'orion.bypass.solved': 'Bypass holds. Door opening.',
  'orion.flight.enter': 'Rocks all around us. No autopilot for this. Fly us out.',
  'orion.approach.lost': 'Hull is patched. The rocks are still there. Ready when you are.',
  'orion.approach.done': 'Kethra. We are clear of the rocks. The bridge is forward.',
  'orion.pilot.enter': 'Helm is locked to a pilot. Take the seat.',
  // The aft check (ship/wake/beats.ts, AFT_CHECKS): asked once on the way aft, then a line for each.
  'orion.aft.ask': 'Aft sensors are dark. Check the hold, engines and core for me.',
  'orion.aft.cargo': 'That case was mid-lift when the power went. The hoist brake held.',
  'orion.aft.portEngine': 'Engine one is banked and whole. It answers when it is asked.',
  'orion.aft.stbdEngine': 'Engine two took the worst. Still whole. I can trim round it.',
  'orion.aft.driveCore': 'Core is online. Containment held through all of it.',
  // What ORION says before a puzzle, by how the one before it went (ship/wake/performance.ts,
  // `rate`): clean, with mistakes, or with a hint. Then the helm's line, by the ending.
  'orion.bypassA.clean': 'Lights back without a slip. This lock should be a breeze.',
  'orion.bypassA.mistakes': 'The lights took a few tries. Take this lock slowly.',
  'orion.bypassA.hints': 'The lights needed my help. Read the labels on this one.',
  'orion.approach.clean': 'Clean work on that lock. Fly us the same way.',
  'orion.approach.mistakes': 'That lock fought back. Rocks are simpler: do not touch them.',
  'orion.approach.hints': 'The lock needed a pointer. Out here, I can mark the gaps.',
  'orion.bypassB.clean': 'Not one rock touched us. One lock left. Easy.',
  'orion.bypassB.mistakes': 'We took a few knocks. Steady hands for this last lock.',
  'orion.bypassB.hints': 'We flew that together. Last lock: follow each wire by colour.',
  'orion.outro.smooth': 'Helm accepted. Every system green. Smooth ride home.',
  'orion.outro.rough': 'Helm accepted. A few warnings. We will manage.',
  'orion.outro.rougher': 'Helm accepted. Engine is running rough. Hold on.',
  'orion.outro.noHints': 'Helm accepted. I have no hints left. You fly.',
  'orion.strike': 'Asteroid strike. Engine is out. We are adrift.',
  'orion.name': 'ORION',
  // ORION's walking frame (src/ship/orion): the same ORION, in the four-slab frame that walks the
  // decks once the power is back. The same rule: one caption at a time, twelve words at most, with
  // any {name} filled in. It names nothing the player has not found (ship/orion/lines.ts gates each line).
  'orion.body.wake': 'Most of me is in the walls. This part walks.',
  // Stencilled on its slabs.
  'orion.stencil.name': 'ORION',
  'orion.stencil.frame': 'WALKING FRAME',
  // Asked the way: how far, which way by the ship, and through which room if the player knows it.
  'orion.way.far': '{n} metres, {way} through {place}. On your map.',
  // The same with the minimap switched off: there is no map to send them to, and it is pointing.
  'orion.way.far.nomap': '{n} metres, {way} through {place}. I am pointing.',
  'orion.way.room': '{n} metres {way}. Marked on your map.',
  'orion.way.room.nomap': '{n} metres {way}. The way I am pointing.',
  'orion.way.near': 'It is {n} metres {way}. No doors in between.',
  'orion.way.here': 'You are standing at it.',
  'orion.way.none': 'Nothing needs you this minute. Enjoy it.',
  'orion.way.shut': 'That way is locked. I cannot open it either.',
  'orion.way.lost': 'I cannot plot a way from here. Move and ask again.',
  'orion.dir.fore': 'toward the bow',
  'orion.dir.aft': 'aft',
  'orion.dir.port': 'to port',
  'orion.dir.stbd': 'to starboard',
  'orion.place.watch': 'the watch room',
  'orion.place.commons': 'the commons',
  'orion.place.electrical': 'Electrical',
  'orion.place.turret': 'the flight bay',
  'orion.place.bridge': 'the bridge',
  'orion.place.cargo': 'the hold',
  'orion.place.portEngine': 'the port engine',
  'orion.place.stbdEngine': 'the starboard engine',
  'orion.place.driveCore': 'the drive core',
  'orion.place.hall': 'the passage',
  // Leading the player somewhere, waiting for them, and what it says on getting there.
  'orion.lead.go.1': 'This way. I will set the pace.',
  'orion.lead.go.2': 'With me. I take corners slowly. It is the slabs.',
  'orion.lead.go.3': 'This way. Drop behind and I will stop.',
  'orion.lead.wait.1': 'I will wait. It is most of what I do.',
  'orion.lead.wait.2': 'Still here. Take your time.',
  'orion.lead.wait.3': 'You stopped. So did I.',
  'orion.lead.barred.1': 'The way is through you. I can wait.',
  'orion.lead.barred.2': 'You are standing on my route. No hurry.',
  'orion.lead.barred.3': 'I would go round you. There is no round.',
  'orion.lead.door.1': 'This is the door. Doors are your department.',
  'orion.lead.door.2': 'The door, as asked. I will stand to one side.',
  'orion.lead.door.3': 'That is the door. After you.',
  'orion.lead.box.1': 'That box on the wall. I do not do locks. No hands.',
  'orion.lead.box.2': 'There, on the wall. It wants fingers. I brought yours.',
  'orion.lead.box.3': 'The box is there. Small parts. Your sort of work.',
  'orion.lead.seat.1': 'That seat. I would take it, but look at me.',
  'orion.lead.seat.2': 'Your seat. I prefer to stand. I have no choice.',
  'orion.lead.seat.3': 'There is the seat. I do not bend that way.',
  'orion.lead.here': 'Here. The rest is yours.',
  'orion.with.go.1': 'I will walk with you. Not too close.',
  'orion.with.go.2': 'With you. I will stay off your heels.',
  'orion.stay.1': 'I will be right here. I am easy to find.',
  'orion.stay.2': 'Standing by. I am good at it.',
  'orion.door.wait': 'That door is shut. I will wait beside it.',
  // Offered, once in a long while, to a player who has walked a long way and got no nearer.
  'orion.lost.1': 'Going in circles? I can lead. Ask me.',
  'orion.lost.2': 'I can walk you there. Say the word.',
  // What each room is for, said once.
  'orion.room.watch': 'The watch room. Someone is always awake here. Usually.',
  'orion.room.commons': 'The commons. Everyone eats here. Nobody returns the mugs.',
  'orion.room.electrical': 'Electrical. Every wire aboard ends here. You have met the bus.',
  'orion.room.turret': 'The flight bay. We steer by eye from here. Your eyes.',
  'orion.room.bridge': 'The bridge. The best chair aboard is at the front.',
  'orion.room.cargo': 'The hold. ARK Ltd counts every case. So do I.',
  'orion.room.portEngine': 'The port engine. Half of everything that moves us.',
  'orion.room.stbdEngine': 'The starboard engine. The other half.',
  'orion.room.driveCore': 'The drive core. Stay behind the rail. It is not decorative.',
  'orion.room.hall': 'A passage. It goes places. That is the whole brief.',
  // Things it remarks on in passing, once each.
  'orion.note.column': 'That column reads the whole ship. Green is the one we like.',
  'orion.note.aft': 'My sensors stop at that bulkhead. Back here I am guessing.',
  'orion.note.self': 'Four slabs, one axle. Simpler than you. No offence.',
  // Its card, on E (ui/OrionCard.ts): what the player can ask of it.
  'orion.card.way': 'Where do I go?',
  'orion.card.lead': 'Lead me there',
  'orion.card.with': 'Walk with me',
  'orion.card.stay': 'Stay here',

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

  // Approach, the flight to Kethra from the seat in the Flight Bay (src/ship/approach).
  'approach.kethra': 'Kethra',
  'approach.km': 'km',
  'approach.hull': 'Hull',
  // Big and centred, before the rocks, one after the other: what to do, and what with. Why is ORION's to say, on the way in (orion.flight.enter).
  'approach.brief': 'Dodge the rocks.\nReach the planet Kethra.',
  'approach.brief.how': 'Steer with the mouse,\nW A S D or the arrow keys.',
  'approach.guide': 'ORION guidance',
  'approach.guide.on': 'ON',
  'approach.guide.off': 'OFF',
  'approach.guide.how': 'Guidance is on. Fly through the blue rings.',
  'approach.guide.offer': 'Having trouble? Press T for ORION guidance.',
  'approach.critical': 'One more hit and you start again.',
  'approach.lost': 'Too many hits',
  'approach.lost.how': 'The Wren falls back to patch its hull.',
  'approach.retry': 'Try again',
  'approach.reached': 'You made it.',
  // The red screen beside the flight seat, until the rocks are behind the ship.
  'approach.proximity': 'Debris proximity',

  // The theme layer (THEME_STATS in content/tuning.ts): what each puzzle teaches.
  'stat.engineering.relink': '+1 Engineering. You read circuits faster.',
  'stat.perception.bypass': '+1 Perception. You spot movement sooner.',
  'stat.engineering.approach': '+1 Engineering. You read worn labels.',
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
  'controls.word.steer': 'Steer',
  'controls.word.guide': 'Guidance',
  'controls.word.mute': 'Sound on · off',
  'controls.word.choose': 'Choose · fire',
  'controls.word.back': 'Pause · back · leave',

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
  'settings.orionMarker': 'Minimap: show ORION',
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
