/*
 * ДЕРЕВНЯ — три своих слота сохранения (06.10, ФИНИШ v3 п.4: «последние
 * ~30 мин … + 3 своих слота, переживает закрытие вкладки»).
 *
 *   КТО     человек, из паузы: «СОХРАНИТЬ В СЛОТ 1/2/3». Автосохранения
 *           (src/derevnya/sohranenie.js) живут рядом и слоты не трогают:
 *           у слота свой ключ, автоточки по KEEP не вытесняют его.
 *   КОГДА   только если пропустили ОБА сита кольца — то же правило, что у
 *           автосохранений и кольца: «никогда не сохранять перед
 *           неизбежной смертью». Отказ — ответ { otkaz }, слот прежний.
 *   ЧТО     тот же снимок и та же строка (vDannye), что у автосохранений;
 *           метка — место словами, время партии, вариант прохождения.
 *   ГДЕ     localStorage, ключ на слот; хранилища нет — null, без падений.
 *           У каждой деревни свои слоты (src/derevnya/prohody.js, KLYUCHI):
 *           v1 — прежний SLOTY.KLYUCH, v2 — technomagic.derevnya2.slot.v1.
 *
 * Без DOM: игра (src/glavnoe/derevnya.js) и проверка
 * (tests/derevnya-sloty.mjs) зовут одно и то же.
 */

import { createRecorder, offer, advance } from '../kolco/zapis.js';
import { vDannye, zonaIgroka } from './sohranenie.js';
import { variantUrovnya, etazhUrovnya, klyuchiEtazha } from './prohody.js';

export const SLOTY = Object.freeze({
  N: 3,
  KLYUCH: 'technomagic.derevnya.slot.v1',   /* ключ v1; v2 — KLYUCHI.derevnya2.slot */
});

const klyuchSlota = (n, etazh = 'derevnya') => `${klyuchiEtazha(etazh).slot}.${n}`;
const verno = (n) => Number.isInteger(n) && n >= 1 && n <= SLOTY.N;

/* Метки всех слотов: [meta | null] × N. Битый слот — null, с голосом. */
export function spisokSlotov(store, etazh = 'derevnya') {
  klyuchiEtazha(etazh);
  const out = [];
  for (let n = 1; n <= SLOTY.N; n += 1) {
    let meta = null;
    if (store) {
      try {
        const raw = store.getItem(klyuchSlota(n, etazh));
        const z = raw ? JSON.parse(raw) : null;
        meta = z && z.meta && z.dannye ? z.meta : null;
      } catch (error) {
        console.warn(`слот ${n} не читается —`, String(error && error.message || error));
      }
    }
    out.push(meta);
  }
  return out;
}

/* Сохранить нынешний мир в слот n. Ответ: meta | { otkaz } | { oshibka }. */
export function sohranitVSlot(store, n, world, now = Date.now()) {
  if (!verno(n)) throw new Error(`слот ${n}: слотов ${SLOTY.N}`);
  if (!store) return { oshibka: 'net-hranilishcha' };
  const rec = createRecorder();
  let v = offer(rec, world);
  if (v.ok === null) v = advance(rec, world.level, world.clock, Infinity);
  if (!v.ok) return { otkaz: v.why };
  const point = rec.points.pop();
  const meta = {
    slot: n,
    kogda: now,
    clock: point.clock,
    time: point.time,
    mesto: zonaIgroka(world).imya,
    ...variantUrovnya(world.level),
  };
  let tekst;
  try {
    tekst = JSON.stringify({ meta, dannye: vDannye(point.state, world.level) });
  } catch (error) {
    console.warn(String(error && error.message || error));
    return { oshibka: 'kopiya' };
  }
  try {
    store.setItem(klyuchSlota(n, etazhUrovnya(world.level)), tekst);
  } catch (error) {
    console.warn('слот: места в браузере нет —', String(error && error.message || error));
    return { oshibka: 'mesto' };
  }
  return meta;
}

/* Прочитать слот: { meta, dannye } или исключение (пусто, битый). */
export function chitatSlot(store, n, etazh = 'derevnya') {
  if (!verno(n)) throw new Error(`слот ${n}: слотов ${SLOTY.N}`);
  if (!store) throw new Error('хранилища нет');
  const raw = store.getItem(klyuchSlota(n, etazh));
  if (!raw) throw new Error('слот пуст');
  const z = JSON.parse(raw);
  if (!z || !z.meta || !z.dannye) throw new Error('слот битый');
  return z;
}

/* «НОВАЯ ИГРА С НУЛЯ» стирает и слоты. */
export function steretSloty(store, etazh = 'derevnya') {
  if (!store) return false;
  try {
    for (let n = 1; n <= SLOTY.N; n += 1) store.removeItem(klyuchSlota(n, etazh));
    return true;
  } catch (error) {
    return false;
  }
}
