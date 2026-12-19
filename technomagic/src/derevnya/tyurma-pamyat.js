/*
 * ДЕРЕВНЯ — ТЮРЬМА: память побегов (12.10, docs/TYURMA.md). Как память
 * деревни (src/derevnya/prohody.js): копится между прохождениями, стирает
 * только «НОВАЯ ИГРА С НУЛЯ» (zabytVsyo). Хранится, какими выходами уже
 * уходил (zakryto — «решётку починили») и сколько раз сидел.
 *
 * Чистый модуль: хранилище передаётся снаружи (localStorage в игре, объект
 * в проверке); исключение хранилища — «недоступно», а не падение, но громко
 * для нас (console.warn), п.7р свода.
 */

import { SPISOK } from './tyurma.js';

export const KLYUCH_TYURMY = 'technomagic.derevnya.tyurma.v1';

const pustaya = () => ({ zakryto: [], posadok: 0 });

export function chitatTyurmu(store) {
  if (!store) return pustaya();
  try {
    const raw = store.getItem(KLYUCH_TYURMY);
    if (!raw) return pustaya();
    const p = JSON.parse(raw);
    return {
      zakryto: Array.isArray(p.zakryto) ? p.zakryto.filter((id) => SPISOK.includes(id)) : [],
      posadok: Math.max(0, p.posadok | 0),
    };
  } catch (error) {
    console.warn('тюрьма: память не читается —', String(error && error.message || error));
    return pustaya();
  }
}

/* Записать память из мира (world.tyurma): закрытые выходы и счёт посадок. */
export function zapisatTyurmu(store, tyurma) {
  if (!store || !tyurma) return false;
  try {
    const bylo = chitatTyurmu(store);
    const zakryto = [...bylo.zakryto.filter((id) => !tyurma.zakryto.includes(id)), ...tyurma.zakryto];
    store.setItem(KLYUCH_TYURMY, JSON.stringify({ zakryto, posadok: Math.max(bylo.posadok, tyurma.posadok) }));
    return true;
  } catch (error) {
    console.warn('тюрьма: память не записалась —', String(error && error.message || error));
    return false;
  }
}

/* В новый мир — что деревня помнит о побегах. */
export function vzyatPamyatTyurmy(world, pamyat) {
  const t = world.tyurma;
  if (!t || !pamyat) return false;
  t.zakryto = [...pamyat.zakryto];
  t.posadok = pamyat.posadok;
  t.pamyatVzyata = true;
  return true;
}

export function zabytTyurmu(store) {
  if (!store) return false;
  try {
    store.removeItem(KLYUCH_TYURMY);
    return true;
  } catch (error) {
    return false;
  }
}
