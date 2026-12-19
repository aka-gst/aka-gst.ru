/*
 * ТЕХНОМАГИЯ — мир, часть: восходящий поток над огнём (этап 5 «перемещение»,
 * 27.10; решение Сергея — docs/RESHENIYA-KLASSY-2026-10-27.md: «подожжённая
 * копна даёт поток; можно прыгнуть с крыши и планировать, как в Zelda»).
 *
 * Поток не рисуется отдельно, он берётся из химии: над клеткой, где ГОРИТ
 * ПРЕДМЕТ, стоит столб тёплого воздуха радиуса POTOK.r. Предмет — копна,
 * куст, стол, бочка масла: тонкое сгорает разом и лежит пламенем на полу
 * столько, сколько в нём было топлива (помечено pometitOgonPredmeta);
 * массивное (брёвна, дерево) горит само (khim.gorit). Огонь плевка на
 * голом полу потока не даёт: гореть там нечему — прыжок через горящий пол
 * (tests/pryzhok.mjs) остаётся прыжком.
 *
 *   СИЛА      сколько ещё гореть / POTOK.toplivoPolnoe, не больше 1. Свежая
 *             копна (12 с) — 1, догорающая — меньше. Куст горит 4 с — его
 *             поток слабее с первой секунды.
 *   ВЫСОТА    столб поднимает до POTOK.hMin + (hMax − hMin) × сила ступеней
 *             (крыша — 2) со скоростью POTOK.podyom ступ/с. Время — сколько
 *             горит: погас предмет — нет и потока (правило одно, особой
 *             ветки «погас» нет).
 *   ВЕТЕР     порыв через горящую клетку (src/mir/veter.js) кладёт столб по
 *             ветру на POTOK.snos и держит POTOK.snosVremya с, ослабевая.
 *             Поток можно отнести туда, где он нужен, — или оттуда, где ждёт
 *             герой.
 *
 * Кого поднимает — решает src/mir/polyot.js: героя в воздухе (прыжок с
 * разбега, планирование, полёт). Стоящий в огне горит, а не летит.
 *
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: POTOK.on = false — потока нет нигде;
 * tests/polyot.mjs, «поток поднимает над горящей копной», обязан покраснеть.
 */

import { TILE_SIZE, predmetKletki } from '../level.js';
import { GROUND } from '../field.js';

const T = TILE_SIZE;

export const POTOK = {
  on: true,
  r: T,                 /* радиус столба, px от середины клетки (со сносом) */
  k: 2.5,               /* как сильно столб тянет к середине не рулящего, 1/с */
  hMin: 1.5,            /* высота столба у почти догоревшего, ступеней */
  hMax: 4,              /* у свежего: вдвое выше крыши */
  podyom: 3.2,          /* ступ/с — как быстро несёт вверх */
  toplivoPolnoe: 12,    /* столько секунд топлива — полная сила (копна) */
  snos: 1.5 * T,        /* на сколько порыв кладёт столб, px */
  snosVremya: 4,        /* сколько держится снос, с */
};

/*
 * Пламя сгоревшего предмета. Тонкое (копна, куст, стол — не massivnoe)
 * сгорает разом и ложится пожаром на пол с жизнью = топливу предмета
 * (khimiya posledstviya.js, plamyaNaPolu); мост khimiya-mir.js метит эти
 * клетки здесь — так пожар от копны отличается от плевка огнём (у того
 * своей жизни нет), и прыжок через горящий пол остаётся прыжком.
 */
export function pometitOgonPredmeta(world, kletki, veshchestvo) {
  if (!POTOK.on || !veshchestvo || !(veshchestvo.zhizn > 0) || !veshchestvo.traits || !veshchestvo.traits.burn) return;
  if (!world.ogonPredmeta) world.ogonPredmeta = {};
  for (const at of kletki) world.ogonPredmeta[at] = { do: (world.time || 0) + veshchestvo.zhizn + 0.5 };
}

/* Горит ли на клетке предмет или его пламя, и сколько в нём силы (0..1). */
export function silaOgnya(world, at) {
  const m = world.ogonPredmeta && world.ogonPredmeta[at];
  if (m) {
    if (world.ground[at] === GROUND.FIRE && (world.time || 0) < m.do) {
      return Math.max(0, Math.min(1, world.groundLife[at] / POTOK.toplivoPolnoe));
    }
    if ((world.time || 0) >= m.do) delete world.ogonPredmeta[at];
  }
  const k = world.khim;
  if (!k || !k.gorit || !k.gorit[at]) return 0;
  const pr = predmetKletki(world.tiles[at]);
  if (!pr || !pr.material || !(pr.material.toplivo > 0)) return 0;
  const ostalos = pr.material.toplivo - (k.sgorelo ? k.sgorelo[at] : 0);
  return Math.max(0, Math.min(1, ostalos / POTOK.toplivoPolnoe));
}

/* Середина столба над клеткой at: клетка плюс снос ветром. */
export function seredinaPotoka(world, at) {
  const cx = ((at % world.w) + 0.5) * T;
  const cy = (((at / world.w) | 0) + 0.5) * T;
  const s = world.potokSnos && world.potokSnos[at];
  if (!s || !(s.t > 0)) return { x: cx, y: cy };
  const k = s.t / POTOK.snosVremya;
  return { x: cx + s.dx * k, y: cy + s.dy * k };
}

/*
 * Столб над точкой (x, y): { at, sila, hMax, x, y } самого сильного из тех,
 * в чей радиус точка попала, или null. Ищет в квадрате 5×5 клеток вокруг —
 * дальше снос не уносит (POTOK.snos < 2 клеток).
 */
export function potokNad(world, x, y) {
  if (!POTOK.on || !world.khim) return null;
  const tx = Math.floor(x / T);
  const ty = Math.floor(y / T);
  let best = null;
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const cx = tx + dx;
      const cy = ty + dy;
      if (cx < 0 || cy < 0 || cx >= world.w || cy >= world.h) continue;
      const at = cy * world.w + cx;
      const sila = silaOgnya(world, at);
      if (!(sila > 0)) continue;
      const c = seredinaPotoka(world, at);
      if (Math.hypot(x - c.x, y - c.y) > POTOK.r) continue;
      if (best && best.sila >= sila) continue;
      best = { at, sila, hMax: POTOK.hMin + (POTOK.hMax - POTOK.hMin) * sila, x: c.x, y: c.y };
    }
  }
  return best;
}

/*
 * Порыв прошёл по горящим клеткам `goryat` от (ox, oy) — столбы ложатся по
 * ветру. Зовётся из src/mir/veter.js (razdutPozhar) до того, как пламя
 * перекинется: снос — свойство порыва, а не того, занялся ли сосед.
 */
export function naklonitPotoki(world, goryat, ox, oy) {
  if (!POTOK.on || !goryat || !goryat.length) return 0;
  if (!world.potokSnos) world.potokSnos = {};
  let n = 0;
  for (const at of goryat) {
    if (!(silaOgnya(world, at) > 0)) continue;
    const cx = ((at % world.w) + 0.5) * T;
    const cy = (((at / world.w) | 0) + 0.5) * T;
    const d = Math.hypot(cx - ox, cy - oy);
    const ang = d > 1 ? Math.atan2(cy - oy, cx - ox) : (world.player ? world.player.angle || 0 : 0);
    world.potokSnos[at] = { dx: Math.cos(ang) * POTOK.snos, dy: Math.sin(ang) * POTOK.snos, t: POTOK.snosVremya };
    n += 1;
  }
  return n;
}

/* Снос слабеет и проходит (шаг героя, src/mir/polyot.js). */
export function potokShag(world, dt) {
  const s = world.potokSnos;
  if (!s) return;
  for (const key of Object.keys(s)) {
    s[key].t -= dt;
    if (!(s[key].t > 0)) delete s[key];
  }
}
