/*
 * «Комната»: счёт партии для квитанции и счётчика — без DOM, зовётся шагом
 * мира (src/mir/shag.js) только на этаже с флагом komnata, чтобы проверка
 * (tests/komnata.mjs) читала то же, что экран.
 *
 *   spisano   единиц заряда посоха, списанных за партию (событие
 *             posoh-spisano, src/mir/posoh.js): цена каждого выпуска;
 *   vypuskov  сколько раз колдовал;
 *   pervoe    секунда мира, когда колдовал впервые (null — ни разу);
 *   sgorelo   сгорело клеток сена и брёвен; zamecheno — сколько раз заметили.
 *
 * Перевод в кВт·ч — KOMNATA_SCHYOT.kvtchNaEd: одиночное (10 ед.) = 1 кВт·ч.
 * Число условное, как и «Облмагсбыт»; важно, что дешёвая цепочка через
 * мир стоит меньше, чем спам заклинаний, — и это видно в квитанции.
 */

import { sposobDvora, ostalosSposobov, SPOSOBY } from '../dvor-sled.js';
import { podvestiCepochku } from './cepochka.js';
import { TILE } from '../level.js';

export const KOMNATA_SCHYOT = { kvtchNaEd: 0.1 };

export function zametitKomnatu(world) {
  /* Двор алхимика считает так же (11.12): вызов дня на его карточке меряет
     кВт·ч и сгоревшее, без счёта «за 1 кВт·ч» выполнялось бы всегда. */
  if (!world.level || !(world.level.komnata || world.level.dvor)) return;
  podvestiCepochku(world);
  const k = world.komnataSchyot || (world.komnataSchyot = { spisano: 0, vypuskov: 0, pervoe: null, sgorelo: 0, zamecheno: 0 });
  for (const e of world.events) {
    /* Для квитанции картинкой: сгоревшее (сено, брёвна) и сколько раз заметили. */
    if ((e.type === 'altered' && e.tile === TILE.HAY) || e.type === 'ugli') k.sgorelo += 1;
    if (e.type === 'spot') k.zamecheno += 1;
    if (e.type !== 'posoh-spisano') continue;
    k.spisano += e.cena;
    k.vypuskov += 1;
    if (k.pervoe === null) k.pervoe = world.time;
  }
}

/*
 * Откат кольцом (прощение первых минут, src/glavnoe/komnata.js) мир
 * возвращает целиком — и счёт тоже. Но заплаченное и замеченное — долг:
 * его откат не стирает. Сгоревшее берётся по миру после отката (копна снова
 * цела). Зовётся до отката (снять) и после (вернуть).
 */
export function snyatDolg(world) {
  const k = world.komnataSchyot;
  return k ? { spisano: k.spisano, vypuskov: k.vypuskov, pervoe: k.pervoe, zamecheno: k.zamecheno } : null;
}
export function vernutDolg(world, dolg) {
  if (!dolg) return;
  const k = world.komnataSchyot || (world.komnataSchyot = { spisano: 0, vypuskov: 0, pervoe: null, sgorelo: 0, zamecheno: 0 });
  k.spisano = Math.max(k.spisano, dolg.spisano);
  k.vypuskov = Math.max(k.vypuskov, dolg.vypuskov);
  k.zamecheno = Math.max(k.zamecheno || 0, dolg.zamecheno || 0);
  if (dolg.pervoe !== null) k.pervoe = k.pervoe === null ? dolg.pervoe : Math.min(k.pervoe, dolg.pervoe);
}

/* Итог партии: исход, способ, магия, время, сколько способов не пробовал. */
export function itogKomnaty(world) {
  const k = world.komnataSchyot || { spisano: 0, vypuskov: 0, pervoe: null };
  const proshel = world.state === 'clear';
  const sposob = proshel ? sposobDvora(world) || 'naprolom' : null;
  return {
    ishod: proshel ? 'proshel' : 'otklyuchen',
    sposob,
    kvtch: Math.round(k.spisano * KOMNATA_SCHYOT.kvtchNaEd * 10) / 10,
    vypuskov: k.vypuskov,
    sgorelo: k.sgorelo || 0,
    zamecheno: k.zamecheno || 0,
    pervoe: k.pervoe,
    sek: Math.round(world.time),
    eshche: ostalosSposobov(world).filter((s) => s !== sposob).length,
    ostalis: ostalosSposobov(world).filter((s) => s !== sposob),
    vsego: Object.keys(SPOSOBY).length,
  };
}
