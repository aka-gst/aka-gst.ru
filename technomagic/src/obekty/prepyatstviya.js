/*
 * ОБЪЕКТЫ МИРА — клетки, которые занял объект: для путей жителей и стражи.
 *
 * Отзыв Сергея 22.10 (п.21): «NPC бегают и бочки двигают туда-сюда. Почему
 * их не обходят?» Пути жителей (src/zhiteli/hodba.js, svideteli.js) и стражи
 * (src/ii/volna.js, dozor.js) строились поиском в ширину по клеткам
 * blocksMove — а бочка-объект не клетка (obekt.js), и в сетке её не было
 * вовсе: путь шёл сквозь неё, а тело упиралось и катило (vzaimodeystvie.js,
 * tolkanie). Житель пристани за сто секунд катил фонари на семь клеток,
 * свеча падала и поджигала лавку.
 *
 * Теперь клетка, через которую тело не пройдёт, не задев вещь, для пути —
 * стена. Правило «не задев»: тело (BODY) идёт по прямым между центрами
 * клеток; путь между двумя свободными центрами не ближе, чем
 * sqrt(ПОРОГ² − (T/2)²) к вещи (параллелограмм: середина отрезка), значит
 * центр, до площади вещи от которого не меньше ПОРОГ = sqrt((BODY+1)² +
 * (T/2)²) ≈ 18.9 точек, проходим с запасом в точку. Бочка в центре своей
 * клетки занимает одну клетку, на стыке — две, на углу — четыре.
 *
 * Считаются вещи на полу (opora 'pol'): свеча на бочке — над ней, бочку
 * уже посчитали; вещь в руках жителя (nesut) и в полёте — не преграда.
 * Двигает вещи только герой и стихии (tolkanie): житель и страж её
 * обходят, а если обойти нельзя — стоят и ждут (путь пуст).
 *
 * Кэш — на кадр (world.time), снаружи мира (WeakMap): в сохранение и в
 * хеш мира не попадает. Этаж без объектов — null, и ни одного вызова дальше.
 *
 * Поломка для проверки: PREPYATSTVIYA.on = false — пути снова сквозь вещи
 * (tests/derevnya2-bochki.mjs обязан покраснеть).
 */

import { TILE_SIZE } from '../level.js';
import { BODY } from '../mir/konstanty.js';

export const PREPYATSTVIYA = { on: true };

const T = TILE_SIZE;
export const POROG = Math.hypot(BODY + 1, T / 2);
const kesh = new WeakMap();

/* Расстояние от точки до площади вещи (0 — внутри). */
function doPloshchadi(o, x, y) {
  if (o.forma === 'krug') return Math.max(0, Math.hypot(x - o.x, y - o.y) - o.r);
  return Math.hypot(Math.max(0, Math.abs(x - o.x) - o.hw), Math.max(0, Math.abs(y - o.y) - o.hh));
}

/* Множество занятых клеток (индексы) на этот кадр, или null. */
export function zanyatyeKletki(world) {
  if (!PREPYATSTVIYA.on || !world.obekty || !world.obekty.length) return null;
  const k = kesh.get(world);
  if (k && k.t === world.time && k.obekty === world.obekty) return k.kletki;
  const kletki = new Set();
  for (const o of world.obekty) {
    if (!o.zhiv || o.nesut || o.opora !== 'pol') continue;
    const r = Math.max(o.r || 0, o.hw || 0, o.hh || 0) + POROG;
    const x0 = Math.max(0, Math.floor((o.x - r) / T)), x1 = Math.min(world.w - 1, Math.floor((o.x + r) / T));
    const y0 = Math.max(0, Math.floor((o.y - r) / T)), y1 = Math.min(world.h - 1, Math.floor((o.y + r) / T));
    for (let ty = y0; ty <= y1; ty += 1) {
      for (let tx = x0; tx <= x1; tx += 1) {
        if (doPloshchadi(o, (tx + 0.5) * T, (ty + 0.5) * T) < POROG) kletki.add(ty * world.w + tx);
      }
    }
  }
  kesh.set(world, { t: world.time, obekty: world.obekty, kletki });
  return kletki;
}

/* Занята ли клетка вещью (для пути, не для шага: шаг держит физика). */
export function zanyato(world, at) {
  const k = zanyatyeKletki(world);
  return Boolean(k && k.has(at));
}
