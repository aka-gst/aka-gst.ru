/*
 * ЧТО ГОРИТ ПОД КУРСОРОМ (отзыв Сергея 22.10, п.27: «надо чтобы горели не
 * клетки, а объект, на который ты навёл»).
 *
 * До 22.10 при набранной стихии жёлтые рамки обводили все подходящие клетки
 * в кадре (солома, ворота, бочки — по всему полю), а под курсором была
 * рамка клетки на полу. Теперь клетки по полю не обводятся вовсе, а горит
 * только то, на что навели (то же, во что полетит выстрел, — pickWorld,
 * src/view3d/vvod.js):
 *   объект (бочка, ящик, свеча — src/obekty/) — свечение вокруг него;
 *   фигура (житель, страж) — свечение тела;
 *   высокая клетка (бочка, копна, дверь, стена, стол) — свечение её объёма;
 *   пустая земля — маленькая метка точки попадания, без рамки клетки.
 * Подписи «что будет» у курсора с 27.10 нет (Сергей: «пусть игрок сам
 * проверяет»); подсветка говорит только, КУДА полетит.
 *
 * Без DOM и WebGL: решает здесь, рисует scena/sloi.js (cursorLayer) и
 * scena/obekty.js. Проверка — tests/navedenie.mjs.
 * NAVEDENIE.kletkiPola = true — поломка для проверки: прежние рамки по
 * всему полю и рамка клетки под курсором.
 */

import { TILE, weakTo, brokenBy } from '../../level.js';
import { cellHeight } from '../vvod.js';

export const NAVEDENIE = { kletkiPola: false };

/* Клетки, которые обводятся по всему полю при набранной стихии: с 22.10 —
   никакие. traits — свойства вещества в руке; fx, fz — середина кадра. */
export function kletkiPoPolyu(world, traits, fx, fz, reach) {
  if (!NAVEDENIE.kletkiPola || !traits) return [];
  const out = [];
  for (let ty = Math.max(0, fz - reach); ty <= Math.min(world.h - 1, fz + reach); ty += 1) {
    for (let tx = Math.max(0, fx - reach); tx <= Math.min(world.w - 1, fx + reach); tx += 1) {
      const tile = world.tiles[ty * world.w + tx];
      if (weakTo(tile) && brokenBy(tile, traits)) out.push({ tx, ty, tile });
    }
  }
  return out;
}

/*
 * Что подсветить под курсором. hit — ответ pickWorld. Ответ:
 *   { vid: 'obekt', obekt }            — свечение объекта (scena/obekty.js);
 *   { vid: 'figura', x, y, h }         — свечение тела, x/y в клетках;
 *   { vid: 'predmet', tx, ty, vysota } — свечение объёма клетки;
 *   { vid: 'tochka', x, y }            — метка точки на земле (клетки);
 *   { vid: 'kletka', tx, ty }          — только поломка: рамка клетки;
 *   null                               — ничего.
 */
export function chtoPodsvetit(world, hit, T) {
  if (!hit || hit.tx < 0 || hit.ty < 0 || hit.tx >= world.w || hit.ty >= world.h) return null;
  if (NAVEDENIE.kletkiPola) return { vid: 'kletka', tx: hit.tx, ty: hit.ty };
  if (hit.kind === 'obekt') return { vid: 'obekt', obekt: hit.target };
  if (hit.kind === 'figure') return { vid: 'figura', x: hit.x / T, y: hit.y / T, h: (hit.target && hit.target.level) || 0 };
  if (hit.kind === 'cell') {
    const vysota = cellHeight(world, hit.tx, hit.ty);
    /* Круглое (бочка, бочка масла, куст) светится цилиндром, остальное —
       объёмом клетки: стекло-коробка на бочке читалась витриной. */
    const tile = world.tiles[hit.ty * world.w + hit.tx];
    const krug = tile === TILE.BARREL || tile === TILE.OIL || tile === TILE.KUST;
    if (vysota > 0) return { vid: 'predmet', tx: hit.tx, ty: hit.ty, vysota, forma: krug ? 'krug' : 'kub' };
  }
  return { vid: 'tochka', x: hit.x / T, y: hit.y / T };
}
