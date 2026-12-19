/*
 * ПАМЯТЬ МИРА — МЕШОК «НАВСЕГДА» В ХРАНИЛИЩЕ (27.10, реестр —
 * src/pamyat/reestr.js). Один ключ этажа вместо трёх разрозненных:
 *
 *   technomagic.<этаж>.navsegda.v1 = { v: 1, flagi: { имя: значение } }
 *
 * Было (до 27.10): память деревни technomagic.<этаж>.pamyat.v1, книжка
 * technomagic.<этаж>.knizhka.v1, придуманное прошлое
 * technomagic.derevnya2.vydumka.v1. Старые ключи у людей в браузере
 * читаются, пока нового нет (переносятся как есть — читатели чистят их
 * теми же правилами, что раньше), и не трогаются до первой записи; новая
 * игра стирает и их. Поведение памяти то же — tests/pamyat-do-posle.mjs.
 *
 * Хранилище передаётся снаружи (localStorage в игре, объект в проверке);
 * нет его — пусто и «не записано»; исключение хранилища — громко в
 * консоль и «не записано», а не падение (свод 7р).
 */

import { meshokFlaga, bezMeshka } from './reestr.js';

export const KLYUCHI_NAVSEGDA = Object.freeze({
  derevnya: 'technomagic.derevnya.navsegda.v1',
  derevnya2: 'technomagic.derevnya2.navsegda.v1',
});
/* Старые ключи — только чтобы прочитать и стереть. */
export const STARYE_KLYUCHI = Object.freeze({
  derevnya: Object.freeze({ pamyat: 'technomagic.derevnya.pamyat.v1', knizhka: 'technomagic.derevnya.knizhka.v1' }),
  derevnya2: Object.freeze({ pamyat: 'technomagic.derevnya2.pamyat.v1', knizhka: 'technomagic.derevnya2.knizhka.v1', vydumka: 'technomagic.derevnya2.vydumka.v1' }),
});

function klyuch(etazh) {
  const k = KLYUCHI_NAVSEGDA[etazh];
  if (!k) throw new Error(`память мира: этажа «${etazh}» нет (есть ${Object.keys(KLYUCHI_NAVSEGDA).join(', ')})`);
  return k;
}

/* Старые записи → флаги (как лежали: чистят читатели). Битая — пропуск. */
function izStaryh(store, etazh) {
  const st = STARYE_KLYUCHI[etazh];
  const flagi = {};
  const razobrat = (k) => {
    const raw = store.getItem(k);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (error) {
      console.warn(`память мира: старая запись ${k} не читается —`, String(error && error.message || error));
      return null;
    }
  };
  const p = razobrat(st.pamyat);
  if (p && typeof p === 'object') {
    for (const pole of ['prohod', 'puti', 'stihii', 'istoriya']) if (p[pole] !== undefined) flagi[`derevnya.${pole}`] = p[pole];
  }
  const kn = razobrat(st.knizhka);
  if (kn && typeof kn === 'object') {
    for (const [id, z] of Object.entries(kn.zapisi || {})) flagi[`znanie:${id}`] = z;
    for (const [id, u] of Object.entries(kn.uliki || {})) flagi[`ulika:${id}`] = u;
  }
  if (st.vydumka) {
    const v = razobrat(st.vydumka);
    if (v !== null) flagi['proshloe.vydumka'] = v;
  }
  return flagi;
}

/*
 * Флаги «навсегда» этажа — объектом (копия: правка не уходит в хранилище
 * без zapisatNavsegda). Нет ни нового ключа, ни старых — {}.
 */
export function chitatNavsegda(store, etazh) {
  const k = klyuch(etazh);
  if (!store) return {};
  try {
    const raw = store.getItem(k);
    if (!raw) return izStaryh(store, etazh);
    const z = JSON.parse(raw);
    return (z && typeof z.flagi === 'object' && z.flagi) || {};
  } catch (error) {
    console.warn('память мира: не читается —', String(error && error.message || error));
    return {};
  }
}

/*
 * Записать изменения: { имя: значение }, undefined — убрать. zamenitSemyi —
 * приставки, чьи прежние флаги убираются целиком (книжка пишет себя всю).
 * Имя не из мешка «навсегда» — не пишется, громко. Ответ — записано ли.
 */
export function zapisatNavsegda(store, etazh, izmeneniya, { zamenitSemyi = [] } = {}) {
  const k = klyuch(etazh);
  if (!store) return false;
  try {
    const flagi = chitatNavsegda(store, etazh);
    for (const imya of Object.keys(flagi)) {
      if (zamenitSemyi.some((s) => imya.startsWith(s))) delete flagi[imya];
    }
    for (const [imya, znachenie] of Object.entries(izmeneniya)) {
      if (meshokFlaga(imya) !== 'navsegda') { bezMeshka(imya, 'zapisatNavsegda'); continue; }
      if (znachenie === undefined) delete flagi[imya];
      else flagi[imya] = znachenie;
    }
    for (const imya of Object.keys(flagi)) if (flagi[imya] === undefined) delete flagi[imya];
    store.setItem(k, JSON.stringify({ v: 1, flagi }));
    return true;
  } catch (error) {
    console.warn('память мира: не записалась —', String(error && error.message || error));
    return false;
  }
}

/* Убрать флаги по приставкам (и старый ключ того же). Ничего не осталось —
   ключ убирается, а не переписывается пустым. */
export function zabytNavsegda(store, etazh, pristavki, staryKlyuch = null) {
  const k = klyuch(etazh);
  if (!store) return false;
  try {
    const flagi = chitatNavsegda(store, etazh);
    for (const imya of Object.keys(flagi)) if (pristavki.some((p) => imya.startsWith(p))) delete flagi[imya];
    const st = staryKlyuch && STARYE_KLYUCHI[etazh] && STARYE_KLYUCHI[etazh][staryKlyuch];
    if (st) store.removeItem(st);
    if (!Object.keys(flagi).length) {
      store.removeItem(k);
      for (const s of Object.values(STARYE_KLYUCHI[etazh] || {})) store.removeItem(s);
    } else {
      store.setItem(k, JSON.stringify({ v: 1, flagi }));
    }
    return true;
  } catch (error) {
    console.warn('память мира: не забылось —', String(error && error.message || error));
    return false;
  }
}

/* «НОВАЯ ИГРА С НУЛЯ»: мешок этажа и старые ключи — целиком. */
export function steretNavsegda(store, etazh) {
  const k = klyuch(etazh);
  if (!store) return false;
  try {
    store.removeItem(k);
    for (const st of Object.values(STARYE_KLYUCHI[etazh] || {})) store.removeItem(st);
    return true;
  } catch (error) {
    return false;
  }
}
