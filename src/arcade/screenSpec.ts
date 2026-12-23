/**
 * The OFF-WATCH cabinet's display (DECISIONS D-55): one canvas at a fixed 480 x 300 (16:10), drawn
 * in whole pixels with smoothing off and scaled up nearest-neighbour, both as the cabinet screen's
 * texture in the ship and as the page element over that screen while a game is played. Plain data.
 */
export const SCREEN_W = 480;
export const SCREEN_H = 300;

/** The cabinet's colours: a cool cyan, deliberately unlike the ship's amber ("off duty"). */
export const INK = {
  bg: '#03080c',
  panel: '#06131a',
  frame: '#2fe6ff',
  frameDim: '#0f5a6a',
  frameFaint: '#0a2f38',
  text: '#d8f6ff',
  dim: '#6fa9b8',
  amber: '#ffb43c',
  red: '#ff4a3d',
  green: '#5cff8a',
  steel: '#59636c',
  steelDark: '#2a3238',
  white: '#ffffff',
} as const;
