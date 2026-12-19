/*
 * ТЕХНОМАГИЯ — навыки: хранение (06.10).
 *
 * Навыки персонажа живут в памяти деревни: копятся между прохождениями,
 * стирает только «НОВАЯ ИГРА С НУЛЯ» (zabytVsyo в src/derevnya/prohody.js
 * снимает и этот ключ). В сохранениях они лежат внутри снимка мира
 * (world.navyki), а при загрузке и откате кольца сливаются с живыми по
 * максимуму: навык не откатывается назад ни от загрузки старой точки, ни от
 * смерти — выросшее остаётся.
 *
 * Рядом со значениями лежат очки уроков (urok, src/navyki/uchitel.js): без
 * них новое прохождение сочло бы выученное своим и дало бы звание за урок
 * (решение Сергея 27.10, вечер, п.1). Сливаются так же — по максимуму.
 *
 * Чистый модуль: хранилище передаётся снаружи (localStorage или объект).
 */

import { IDS, vkl } from './model.js';

export const KLYUCH_NAVYKOV = 'technomagic.derevnya.navyki.v1';

const chistye = (zn) => Object.fromEntries(IDS.map((id) => [id, Math.max(0, Math.min(100, Number(zn && zn[id]) || 0))]));
const chistyeUroki = (u) => Object.fromEntries(IDS.filter((id) => Number(u && u[id]) > 0).map((id) => [id, Math.min(100, Number(u[id]))]));

function chitatVsyo(store) {
  if (!store) return null;
  try {
    const raw = store.getItem(KLYUCH_NAVYKOV);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    console.warn('навыки: память не читается —', String(error && error.message || error));
    return null;
  }
}

export function chitatNavyki(store) {
  const v = chitatVsyo(store);
  return chistye(v ? v.zn : null);
}

/* Очки уроков из памяти: { навык: очков }. */
export function chitatUroki(store) {
  const v = chitatVsyo(store);
  return chistyeUroki(v ? v.urok : null);
}

export function zapisatNavyki(store, zn, urok = null) {
  if (!store) return false;
  try {
    store.setItem(KLYUCH_NAVYKOV, JSON.stringify({ v: 1, zn: chistye(zn), urok: chistyeUroki(urok) }));
    return true;
  } catch (error) {
    console.warn('навыки: память не записалась —', String(error && error.message || error));
    return false;
  }
}

export function zabytNavyki(store) {
  if (!store) return false;
  try {
    store.removeItem(KLYUCH_NAVYKOV);
    return true;
  } catch (error) {
    return false;
  }
}

/* Слияние по максимуму: в `kuda` попадает больше из двух. Для restoreInto. */
export function sliyanie(kuda, otkuda) {
  if (!kuda || !otkuda || !otkuda.zn) return kuda;
  for (const id of IDS) kuda.zn[id] = Math.max(kuda.zn[id] || 0, otkuda.zn[id] || 0);
  if (otkuda.urok) {
    kuda.urok = kuda.urok || {};
    for (const [id, v] of Object.entries(chistyeUroki(otkuda.urok))) kuda.urok[id] = Math.max(kuda.urok[id] || 0, v);
  }
  return kuda;
}

/* В мир: значения из памяти (не ниже, чем есть). Вне этажа с флагом — ничего. */
export function zagruzitNavyki(world, store) {
  if (!vkl(world)) return false;
  sliyanie(world.navyki, { zn: chitatNavyki(store), urok: chitatUroki(store) });
  return true;
}

/* Память — из мира (не ниже, чем в памяти: два окна не затирают друг друга). */
export function sohranitNavyki(world, store) {
  if (!vkl(world)) return false;
  const zn = chitatNavyki(store);
  for (const id of IDS) zn[id] = Math.max(zn[id], world.navyki.zn[id] || 0);
  const urok = chitatUroki(store);
  for (const [id, v] of Object.entries(world.navyki.urok || {})) urok[id] = Math.max(urok[id] || 0, v);
  world.navyki.gryaz = false;
  return zapisatNavyki(store, zn, urok);
}
