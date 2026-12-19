/*
 * ТЕХНОМАГИЯ — мир, часть: взгляд с высотой (шаг 1 вертикали, 06.10).
 *
 * Модуль зрения стражи (src/vendor/stels-ii@*) общий и не правится: он
 * спрашивает «есть ли заслон между точками» у нашей прокладки, а та —
 * у hasSight (telo.js). Поэтому высота учитывается здесь, в нашей
 * обёртке, и страж МГС видит крышу, ничего о ней не зная.
 *
 * Пока обе точки на полу — ответ прежний, побуквенно (telo.js, старый
 * обход клеток): ни один принятый этаж не меняется. Как только одна из
 * точек выше пола (стоит на бочке или на крыше), взгляд — отрезок в
 * пространстве, и клетка заслоняет, только если отрезок над ней ниже её
 * верха:
 *
 *   глаз = высота ступени (0, 1, 3 м) + 1.6 м стоя / 0.9 м присев;
 *   верх: стена, дверь, крыша — 3 м; валун, стог, нанос — 1.8 м.
 *
 * Отсюда без единого особого случая: присевший в глубине крыши спрятан
 * её краем; стоящий у самого края виден издалека; стена под ногами того,
 * кто на крыше, его не загораживает; с крыши герой видит поверх стен.
 *
 * И одно правило поверх геометрии — «вверх не смотрят»: стоящий внизу не
 * видит того, кто выше его на две ступени, ближе LOOK_UP по земле. Взгляд
 * стража идёт вдоль улицы, а не в карниз над головой.
 */

import { TILE, TILE_SIZE } from '../level.js';
import { tileAt } from './setka.js';
import { VYSOTA, levelOf } from './vysota.js';

export const LOOK_UP = 3 * TILE_SIZE;
/* Ступени в метрах: пол, бочка, крыша. */
const LEVEL_M = [0, 1, 3];
export const EYE = 1.6;
export const EYE_CROUCH = 0.9;

/* Верх клеток, которые держат взгляд у пола (blocksSight), в метрах. */
const TOP = new Map([
  [TILE.WALL, 3], [TILE.DOOR, 3], [TILE.METAL, 3], [TILE.WOOD, 3], [TILE.ROOF, 3], [TILE.LOG, 3],
  [TILE.BOULDER, 1.8], [TILE.HAY, 1.8], [TILE.DRIFT, 1.8],
]);

/*
 * Кто смотрит из точки и с какой высоты. Точка героя узнаётся по
 * координатам: прокладка МГС передаёт числа, а не тело, — и взгляд на
 * героя (или его копию со светом, svet.js, seen) идёт из его же x, y.
 * Любая другая точка стоит на опоре своей клетки.
 */
export function eyeAt(world, x, y) {
  const p = world.player;
  if (p && x === p.x && y === p.y) {
    /* В полёте (src/mir/polyot.js) — высота полёта; летящего видно на
       фоне неба: «вверх не смотрят» к нему не относится (polyot: true). */
    if (p.polyot && Number.isFinite(p.polyot.h)) {
      const h = p.polyot.h;
      const m = h <= 1 ? h * LEVEL_M[1] : h <= 2 ? LEVEL_M[1] + (h - 1) * (LEVEL_M[2] - LEVEL_M[1]) : LEVEL_M[2] + (h - 2) * 2;
      return { level: Math.max(1, levelOf(p)), m: m + EYE, polyot: true };
    }
    const level = levelOf(p);
    return { level, m: (LEVEL_M[level] ?? 0) + (p.crouch ? EYE_CROUCH : EYE) };
  }
  const t = tileAt(world, x, y);
  const level = t === TILE.ROOF ? 2 : 0;
  return { level, m: LEVEL_M[level] + EYE };
}

/*
 * null — высота тут ни при чём (этаж без высоты или обе точки на полу):
 * пусть решает прежний обход. Иначе true/false — без учёта облаков,
 * их проверяет telo.js одинаково для обоих путей.
 */
export function sightWithHeight(world, ax, ay, bx, by) {
  if (!VYSOTA.on || !world.vertikal) return null;
  const a = eyeAt(world, ax, ay);
  const b = eyeAt(world, bx, by);
  if (a.level === 0 && b.level === 0) return null;

  const dx = bx - ax;
  const dy = by - ay;
  const dist = Math.hypot(dx, dy);
  if (VYSOTA.lookUp && b.level - a.level >= 2 && dist < LOOK_UP && !b.polyot) return false;

  const steps = Math.ceil(dist / (TILE_SIZE * 0.2));
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const top = TOP.get(tileAt(world, ax + dx * t, ay + dy * t));
    if (top === undefined) continue;
    if (a.m + (b.m - a.m) * t < top) return false;
  }
  return true;
}
