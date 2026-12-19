/*
 * ПОСТ СТРАЖА — клетка, по которой его узнают квесты и события (этап 7,
 * 27.10). home у стража с маршрутом меняется на каждой точке (src/rasporyadok.js:
 * пришёл — home = точка), и сторож склада (17,41), дойдя до второй точки
 * (37,44), переставал находиться по своему посту: условие квеста
 * { strazh: [17, 41], zhiv: false } отвечало «да» — «стража нет, значит убит».
 * Пост — первая точка маршрута (она и есть клетка из STRAZHA2), без
 * маршрута — home.
 */

import { TILE_SIZE } from '../level.js';

const T = TILE_SIZE;

/* Клетка поста [x, y] или null. */
export function postStrazha(e) {
  const first = e && e.plan && e.plan.steps && e.plan.steps[0];
  if (first && Array.isArray(first.at)) return [first.at[0], first.at[1]];
  return e && e.home ? [Math.floor(e.home.x / T), Math.floor(e.home.y / T)] : null;
}

export const naPostu = (e, x, y) => {
  const p = postStrazha(e);
  return Boolean(p) && p[0] === x && p[1] === y;
};

/* «x,y» — для событий. */
export const klyuchPosta = (e) => {
  const p = postStrazha(e);
  return p ? `${p[0]},${p[1]}` : null;
};
