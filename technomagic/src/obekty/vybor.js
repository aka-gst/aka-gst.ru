/*
 * ОБЪЕКТЫ МИРА — выбор указателем по лучу в объёме (docs/OBEKTY.md, «Клик
 * по предмету»: навёл — взял именно его, и в изометрии без свободной
 * камеры тоже).
 *
 * Луч от камеры идёт сверху вниз. Его задаёт функция naVysote(h): где луч
 * на высоте h точек над полом — точка мира { x, y } (в объёме это
 * screenToGround с высотой h / TILE_SIZE, src/view3d/vvod.js, pickWorld).
 * Идём от верха самого высокого объекта вниз: первое тело, в чьём объёме
 * оказалась точка луча, — ближайшее к камере. Свеча на бочке ловится раньше
 * бочки, бочка — раньше пола за ней (точка пола под указателем лежит на
 * 0.9 клетки дальше того, во что целились, — это и было бедой «клик по
 * бочке попадает за бочку»).
 *
 * Модуль чистый: ни DOM, ни камеры — проверяется в Node.
 */

import { pokryvaet, verh } from './obekt.js';

export function obektNaLuche(world, naVysote, shag = 1) {
  if (!world.obekty || !world.obekty.length) return null;
  let top = 0;
  for (const o of world.obekty) if (o.zhiv) top = Math.max(top, verh(o));
  for (let h = top; h >= 0; h -= shag) {
    const p = naVysote(h);
    if (!p) return null;
    for (const o of world.obekty) {
      if (!o.zhiv || h < o.z || h > verh(o)) continue;
      if (pokryvaet(o, p.x, p.y)) return o;
    }
  }
  return null;
}
