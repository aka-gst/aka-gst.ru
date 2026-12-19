/*
 * ДВЕРЬ В СТЕНЕ — одна правда для вида и для проверки (22.10, отзыв Сергея
 * п.15 «двери много где стоят поперёк», docs/OTZYV-2026-10-22.md).
 *
 * Створка встаёт вдоль стены, в которой стоит. Раньше вид решал это сам
 * (src/view3d/scena/predmety.js, door): «есть ли высокая клетка слева или
 * справа», а бревенчатая стена (LOG) высокой не считалась — и каждая дверь
 * в горизонтальной бревенчатой стене деревни рисовалась поперёк проёма.
 * Теперь вид и проверка (tests/derevnya2-dveri.mjs) спрашивают отсюда.
 *
 *   osDveri(tileAt, x, y) → 'x'  стена идёт вдоль x (стены слева и справа,
 *                                проход сверху и снизу);
 *                           'y'  стена вдоль y;
 *                           null дверь не в стене: в поле, в углу, в тупике.
 *   tileAt(x, y) — клетка (за краем — что угодно непроходимое).
 */

import { TILE } from './plitki.js';

/* Что такое дверь: створки всех материалов и силовые. */
export const DVERI = new Set([TILE.DOOR, TILE.WOOD, TILE.METAL, TILE.FORCE, TILE.FORCE_OFF]);

/* Что держит дверь с боков: стена любого материала, проём окна, стекло,
   плетень (калитка) и соседняя створка — двустворчатые ворота. */
export const STENA_DVERI = new Set([
  TILE.WALL, TILE.LOG, TILE.ROOF, TILE.WINDOW, TILE.GLASS, TILE.PLETEN, TILE.PANEL, ...DVERI,
]);

export function storonyDveri(tileAt, x, y) {
  const s = (dx, dy) => STENA_DVERI.has(tileAt(x + dx, y + dy));
  return { L: s(-1, 0), R: s(1, 0), U: s(0, -1), D: s(0, 1) };
}

export function osDveri(tileAt, x, y) {
  const { L, R, U, D } = storonyDveri(tileAt, x, y);
  if (L && R && !U && !D) return 'x';
  if (U && D && !L && !R) return 'y';
  return null;
}

/* Ни одной стены вокруг — не дверь, а вещь посреди двора (железная
   машина, лом свалки): вид рисует её глыбой, а не створкой в раме. */
export function odinokaya(tileAt, x, y) {
  const { L, R, U, D } = storonyDveri(tileAt, x, y);
  return !L && !R && !U && !D;
}
