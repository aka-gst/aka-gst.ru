/*
 * Враги: дальность и время взгляда (конус, чутьё, узнавание, забывание) и соседние клетки.
 */

export const SIGHT_RANGE = 300;
export const SIGHT_HALF = 0.95;   /* половина конуса, ~110° целиком */
export const FEEL_RANGE = 58;     /* за спиной, но вплотную — заметит */
export const NOTICE_TIME = 0.2;   /* столько взгляда нужно, чтобы понять */
export const FORGET_TIME = 3.5;

export const NEIGHBOURS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];
