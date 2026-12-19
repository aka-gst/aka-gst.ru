/*
 * ОБЪЕКТЫ МИРА — шаг за кадр (зовёт src/mir/shag.js, update).
 *
 * Порядок: тела упираются (сила в объекты) → физика (Rapier: тяжесть,
 * опора, трение, стены, тела друг о друга) → тела выталкиваются из
 * объектов → огонь и влага → сломанные уходят из списка и из физики.
 *
 * Этаж без объектов (вся кампания, «Башня», «Крыша») не делает здесь
 * ничего: ни шага, ни случая, ни события. Это проверяется побайтно
 * (tests/obekty.mjs, «д»): хеш мира с этим шагом и без него один.
 */

import { FIZIKA, shagFiziki, postroitFiziku, ubratTelo } from './fizika.js';
import { tolkanie, razdvinutTela, shagOgnya, razbit } from './vzaimodeystvie.js';
import { sozdatObekty } from './obekt.js';
import { shagPlotika } from './plotik.js';

/* Выключатель всего слоя объектов — для проверки «д»: мир, где слоя нет
   вовсе (createWorld кладёт пустой список, шаг не идёт), против мира со
   слоем. */
export const OBEKTY = { on: true };

/* Объекты этажа и их физика (зовёт createWorld). Этаж без `objects` —
   пустой список, без Rapier и без единого вызова в него. */
export function sozdatSloy(world, level) {
  if (!OBEKTY.on) return [];
  world.obekty = sozdatObekty(level);
  if (world.obekty.length) postroitFiziku(world);
  return world.obekty;
}

export function stepObekty(world, dt, intent = null) {
  if (!OBEKTY.on) return;
  if (!world.obekty || !world.obekty.length) {
    /* Поломки для проверки «старые этажи не тронуты»: шаг, который
       оставляет след там, где объектов нет, — событием или случаем. */
    if (FIZIKA.pustoyShag === 'sobytie') world.events.push({ type: 'obekty-pusto' });
    if (FIZIKA.pustoyShag === 'sluchay') Math.random();
    return;
  }
  if (!(dt > 0)) return;
  /* Куда герой хочет идти — им он и упирается (vzaimodeystvie.js, upor). */
  const mx = intent ? intent.moveX || 0 : 0, my = intent ? intent.moveY || 0 : 0;
  const m = Math.hypot(mx, my);
  world.player.hochet = m > 0.1 ? [mx / m, my / m] : null;
  tolkanie(world, dt);
  /* Ящик, столкнутый героем в глубокую воду, — плотик (plotik.js). */
  shagPlotika(world);
  shagFiziki(world, dt, razbit);
  razdvinutTela(world);
  shagOgnya(world, dt);
  if (world.obekty.some((o) => !o.zhiv)) {
    for (const o of world.obekty) if (!o.zhiv) ubratTelo(world, o);
    world.obekty = world.obekty.filter((o) => o.zhiv);
  }
}
