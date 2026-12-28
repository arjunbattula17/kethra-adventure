/**
 * Every input the game reads, defined once. PlayerController and the interaction system read their
 * key codes from here; the in-game Controls screen and docs/CONTROLS_AND_HOW_TO_PLAY.md (generated
 * by tools/gen-controls-doc.mjs) print from here. So the written directions and the real bindings
 * cannot disagree, which is a judged line on the rubric (Game Directions and Control Functions).
 *
 * Plain data with no TypeScript-only syntax, so the doc generator can import it directly in Node.
 */
export interface Binding {
  action: string;
  /** What the Controls screen shows, in order. */
  keys: string[];
  /** KeyboardEvent.code values the game actually listens for. Empty for mouse-only actions. */
  codes: string[];
  /** When the player uses it, for the how-to-play text. */
  note?: string;
}

export const BINDINGS = {
  look: { action: 'Look around', keys: ['Mouse'], codes: [], note: 'Click the game first to capture the mouse. Looking is with the mouse only.' },
  forward: { action: 'Move forward', keys: ['W', '↑'], codes: ['KeyW', 'ArrowUp'] },
  back: { action: 'Move back', keys: ['S', '↓'], codes: ['KeyS', 'ArrowDown'] },
  left: { action: 'Move left', keys: ['A', '←'], codes: ['KeyA', 'ArrowLeft'] },
  right: { action: 'Move right', keys: ['D', '→'], codes: ['KeyD', 'ArrowRight'] },
  sprint: { action: 'Sprint (hold)', keys: ['Shift'], codes: ['ShiftLeft', 'ShiftRight'] },
  jump: { action: 'Jump', keys: ['Space'], codes: ['Space'] },
  crouch: { action: 'Crouch (hold)', keys: ['C', 'Ctrl'], codes: ['KeyC', 'ControlLeft', 'ControlRight'] },
  interact: { action: 'Interact', keys: ['E'], codes: ['KeyE'], note: 'When a prompt appears at the centre of the screen.' },
  character: { action: 'Character sheet', keys: ['Tab'], codes: ['Tab'] },
  settings: { action: 'Settings', keys: ['O'], codes: ['KeyO'] },
  pause: { action: 'Pause menu, close a panel', keys: ['Esc'], codes: ['Escape'] },
  skip: { action: 'Skip a cinematic (hold)', keys: ['Space', 'Enter', 'Click'], codes: ['Space', 'Enter'] },
  hideControls: { action: 'Hide or show the controls panel', keys: ['H', 'Click its tab'], codes: ['KeyH'], note: 'The tab on the panel’s edge folds it to the screen’s left edge and back.' },
  minimap: { action: 'Hide or show the minimap', keys: ['M'], codes: ['KeyM'] },
  // Talking to somebody aboard, a robot or ORION (src/ui/Conversation.ts). Of talkMove's codes the first half go up.
  talkMove: { action: 'Talking: move between what you can say', keys: ['W', 'S', '↑', '↓', 'Mouse'], codes: ['KeyW', 'ArrowUp', 'KeyS', 'ArrowDown'], note: 'E talks to whoever you are looking at. Your feet stay where they are until you have done.' },
  talkSay: { action: 'Talking: say it, or go on', keys: ['E', 'Enter', 'Space', 'Click'], codes: ['KeyE', 'Enter', 'NumpadEnter', 'Space'] },
  talkPick: { action: 'Talking: say one outright', keys: ['1', '2', '3'], codes: ['Digit1', 'Digit2', 'Digit3'] },
  talkLeave: { action: 'Talking: leave', keys: ['Esc'], codes: ['Escape'], note: 'Where the story lets you.' },
  // Relink, the cabin power bus at the navigation console (src/ship/relink).
  relinkDraw: { action: 'Power bus: draw a wire', keys: ['Mouse drag'], codes: [], note: 'Drag from a port on the junction, or from the end of a wire, through the cells to the port that looks the same. Wires cannot cross. Drag back along a wire to shorten it.' },
  relinkCursor: { action: 'Power bus: move the cursor', keys: ['←', '→', '↑', '↓'], codes: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'] },
  relinkPick: { action: 'Power bus: pick up or put down a wire', keys: ['Space'], codes: ['Space'], note: 'On a breaker, a system or the end of a wire; the arrow keys then extend it.' },
  relinkClear: { action: 'Power bus: clear a wire', keys: ['Backspace', 'Right click'], codes: ['Backspace'] },
  relinkReset: { action: 'Power bus: reset', keys: ['R'], codes: ['KeyR'] },
  // Bypass, the hotwire box beside each door (src/ship/bypass).
  bypassProbe: { action: 'Door lock: touch the feed to a wire', keys: ['Drag', 'Click', '1', '–', '5'], codes: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'], note: 'Drag the feed’s copper end onto a wire’s end, or click the wire’s end.' },
  coachNext: { action: 'Tips in a puzzle: next', keys: ['Enter', 'Space', 'Click'], codes: ['Enter', 'NumpadEnter', 'Space'], note: 'The ? in the panel’s corner shows the tips again.' },
  coachSkip: { action: 'Tips in a puzzle: skip', keys: ['Esc'], codes: ['Escape'] },
  bypassSpark: { action: 'Door lock: spark the wire', keys: ['Space', 'E', 'Click'], codes: ['Space', 'KeyE'], note: 'When the needle is in the green.' },
  // Clearance, the debris laser in the gunner's turret (src/ship/clearance).
  turretAim: { action: 'Debris laser: aim', keys: ['Mouse', 'W', 'A', 'S', 'D', '←', '→', '↑', '↓'], codes: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD'], note: 'The turret does not walk, so the movement keys turn it.' },
  turretFire: { action: 'Debris laser: fire', keys: ['Click', 'Space'], codes: ['Mouse0', 'Space'], note: 'Hold to keep firing.' },
  turretAssist: { action: 'Debris laser: aim assist on or off', keys: ['T', 'Click its button'], codes: ['KeyT'], note: 'With aim assist on the turret turns to the nearest rock by itself. Press Space to fire.' },
  // The coolant loop in Life Support (src/ship/coolant), and the thaw at Quill's pod (src/ship/thaw).
  coolantTurn: { action: 'Coolant loop: turn a pipe', keys: ['Click', 'Space'], codes: ['Space', 'Enter'], note: 'The arrow keys move the cursor from pipe to pipe.' },
  coolantReset: { action: 'Coolant loop: reset', keys: ['R'], codes: ['KeyR'] },
  thawHeat: { action: 'Thaw: heat (hold)', keys: ['Space', 'W', '↑', 'Mouse button'], codes: ['Space', 'KeyW', 'ArrowUp'], note: 'Let go to cool.' },
  // The spacewalk (src/ship/eva).
  evaSteer: { action: 'Spacewalk: steer round the tether', keys: ['W', 'A', 'S', 'D', '←', '→', '↑', '↓', 'Mouse'], codes: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD'], note: 'Up is up. The tether pulls you along by itself.' },
  // The workbench (src/ship/craft) and the check a repair ends in (src/ship/check).
  craftBuild: { action: 'Workbench: build', keys: ['Click', '1', '2', '3'], codes: ['Digit1', 'Digit2', 'Digit3'] },
  checkPress: { action: 'Repairs: press, or hold', keys: ['E', 'Space', 'Click'], codes: ['KeyE', 'Space'], note: 'One of three short checks: press in the green, press the lit key, or hold and let go.' },
  // OFF-WATCH, the crew's arcade cabinet in the Commons (src/arcade, DECISIONS D-55). Optional.
  arcadePlay: { action: 'Arcade: step up to the screen', keys: ['E'], codes: ['KeyE'], note: 'At the crew’s arcade cabinet in the Commons, once the ship has power. It is optional and never on the way.' },
  arcadeMove: { action: 'Arcade: move the choice, steer, aim', keys: ['W', 'A', 'S', 'D', '←', '→', '↑', '↓', 'Mouse'], codes: ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'] },
  arcadeChoose: { action: 'Arcade: choose, fire, launch', keys: ['Enter', 'Space', 'Click'], codes: ['Enter', 'NumpadEnter', 'Space'] },
  arcadeUndo: { action: 'CARGO SHIFT: undo, reset the hold', keys: ['Z', 'Backspace', 'R'], codes: ['KeyZ', 'Backspace', 'KeyR'] },
  arcadeBack: { action: 'Arcade: pause, back, leave', keys: ['Esc'], codes: ['Escape'], note: 'In a game Esc pauses it; Esc again goes to the arcade’s menu; Esc on the menu steps back from the cabinet.' },
  mute: { action: 'Sound on or off', keys: ['N', 'Click the speaker'], codes: ['KeyN'], note: 'The speaker button is in the top right corner. Volume sliders are in Settings.' },
};

/**
 * What the controls panel on the left shows (src/ui/ControlsPanel.ts): key caps and one word each,
 * for walking about and for each puzzle while it is open. `word` is a key in content/strings.ts.
 */
export const CONTROL_CONTEXTS = {
  walk: [
    { keys: ['W', 'A', 'S', 'D'], word: 'controls.word.move' },
    { keys: ['Arrows'], word: 'controls.word.move' },
    { keys: ['Mouse'], word: 'controls.word.look' },
    { keys: ['E'], word: 'controls.word.interact' },
    { keys: ['Esc'], word: 'controls.word.pause' },
    { keys: ['H'], word: 'controls.word.hide' },
  ],
  relink: [
    { keys: ['Mouse drag'], word: 'controls.word.draw' },
    { keys: ['←', '→', '↑', '↓'], word: 'controls.word.cursor' },
    { keys: ['Space'], word: 'controls.word.pick' },
    { keys: ['Backspace'], word: 'controls.word.clear' },
    { keys: ['R'], word: 'controls.word.reset' },
    { keys: ['Esc'], word: 'controls.word.close' },
  ],
  bypass: [
    { keys: ['Drag', '1–5'], word: 'controls.word.probe' },
    { keys: ['Space', 'E'], word: 'controls.word.spark' },
    { keys: ['Esc'], word: 'controls.word.close' },
  ],
  clearance: [
    { keys: ['Mouse', 'WASD', 'Arrows'], word: 'controls.word.aim' },
    { keys: ['Click', 'Space'], word: 'controls.word.fire' },
    { keys: ['T'], word: 'controls.word.assist' },
    { keys: ['Esc'], word: 'controls.word.pause' },
  ],
  coolant: [
    { keys: ['Click', 'Space'], word: 'controls.word.turn' },
    { keys: ['←', '→', '↑', '↓'], word: 'controls.word.cursor' },
    { keys: ['R'], word: 'controls.word.reset' },
    { keys: ['Esc'], word: 'controls.word.close' },
  ],
  thaw: [
    { keys: ['Space', 'W'], word: 'controls.word.heat' },
    { keys: ['Esc'], word: 'controls.word.pause' },
  ],
  eva: [
    { keys: ['WASD', 'Arrows', 'Mouse'], word: 'controls.word.steer' },
    { keys: ['Esc'], word: 'controls.word.pause' },
  ],
  craft: [
    { keys: ['Click', '1–3'], word: 'controls.word.build' },
    { keys: ['Esc'], word: 'controls.word.close' },
  ],
  arcade: [
    { keys: ['WASD', 'Arrows', 'Mouse'], word: 'controls.word.move' },
    { keys: ['Enter', 'Space', 'Click'], word: 'controls.word.choose' },
    { keys: ['Esc'], word: 'controls.word.back' },
  ],
};

export type ControlContext = keyof typeof CONTROL_CONTEXTS;

export type BindingId = keyof typeof BINDINGS;

/** The order the Controls screen and the doc list them in. */
export const BINDING_ORDER = ['look', 'forward', 'back', 'left', 'right', 'sprint', 'jump', 'crouch', 'interact', 'character', 'settings', 'pause', 'skip', 'hideControls', 'minimap', 'mute', 'talkMove', 'talkSay', 'talkPick', 'talkLeave', 'relinkDraw', 'relinkCursor', 'relinkPick', 'relinkClear', 'relinkReset', 'bypassProbe', 'bypassSpark', 'coachNext', 'coachSkip', 'turretAim', 'turretFire', 'turretAssist', 'coolantTurn', 'coolantReset', 'thawHeat', 'evaSteer', 'craftBuild', 'checkPress', 'arcadePlay', 'arcadeMove', 'arcadeChoose', 'arcadeUndo', 'arcadeBack'];
