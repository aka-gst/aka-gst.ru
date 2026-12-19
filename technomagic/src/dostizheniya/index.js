/*
 * ТЕХНОМАГИЯ — достижения: вход (06.10).
 *
 *   const d = sozdat();                  — хранилище → состояние
 *   const novye = kadr(d, world);        — после каждого шага мира; ids новых
 *
 * kadr без DOM: игра (src/glavnoe/dostizheniya.js) показывает тост и
 * страницу книги, проверка (tests/dostizheniya.mjs) читает те же ids. Один
 * мир — один трекер (по WeakMap): попытка кончилась — счёт «за попытку»
 * начинается заново, а то, что копится за всё время, лежит в хранилище.
 *
 * В счётчик pulse уходит только id (свод, п.30) — ничего про человека.
 */

import { pulse as pulseGame } from '../pulse.js';
import { IDS } from './spisok.js';
import { zagruzit, sohranit } from './hranenie.js';
import { novyTrekker, uchestSobytie } from './pravila.js';
import { uchestKadr } from './kadr.js';

export { DOSTIZHENIYA, PO_ID, IDS, tostZagolovok } from './spisok.js';
export { zagruzit as zagruzitDostizheniya, KLYUCH } from './hranenie.js';

const trekkery = new WeakMap();

export const sozdat = (store) => zagruzit(store);

/* Сколько разных реакций химии мир показал за эту попытку (для проверки и пульта). */
export function reakcii(world) {
  const t = trekkery.get(world);
  return t ? t.reakcii.size : 0;
}

export const poluchena = (d, id) => id in d.got;
export const skolko = (d) => IDS.filter((id) => id in d.got).length;

/* Выдать: только то, чего ещё нет. Возвращает true, если действительно новое. */
function vydat(d, id, novye, now, pulse) {
  if (!IDS.includes(id)) throw new Error(`достижения: id «${id}» нет в списке`);
  if (id in d.got) return false;
  d.got[id] = Math.floor(now / 1000);
  novye.push(id);
  try { pulse('dostizhenie', { id }); } catch (error) { /* счётчик не имеет права мешать игре */ }
  return true;
}

/*
 * Разобрать кадр мира. opts: { pulse, now } — подмена для проверки.
 * Не разбирает один и тот же шаг дважды (тактическая пауза, пауза, книга:
 * мир стоит, а разбор событий зовут каждый кадр).
 */
export function kadr(d, world, opts = {}) {
  const novye = [];
  if (!world || !world.player || world.level.laboratoriya) return novye;
  const pulse = opts.pulse || pulseGame;
  const now = opts.now ?? Date.now();
  let t = trekkery.get(world);
  if (!t) { t = novyTrekker(); trekkery.set(world, t); }
  if (t.vremya === world.time && t.razobrano) return novye;
  const dt = t.vremya >= 0 ? Math.min(0.25, Math.max(0, world.time - t.vremya)) : 0;
  t.vremya = world.time;
  t.razobrano = true;

  const ctx = {
    zhizn: d.zhizn,
    vydat: (id) => vydat(d, id, novye, now, pulse),
    izmeneno: () => { d.dirty = true; },
  };
  const batch = world.events;
  for (const e of batch) uchestSobytie(t, world, e, batch, ctx);
  uchestKadr(t, world, dt, ctx);

  if (novye.length || d.dirty) sohranit(d);
  return novye;
}
