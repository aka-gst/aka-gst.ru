/*
 * ТЕХНОМАГИЯ — переключатель «КРОВЬ: ВКЛ/ВЫКЛ» (06.10: игру дадут друзьям,
 * папе и детям). Кнопка в меню звонка и паузы рядом с «ПРОЩЕ».
 *
 * Выбор помнит браузер. Пока человек сам не выбирал — кровь ВКЛ (слово
 * Сергея 22.10: «кровь должна быть сразу включена»; до этого в «Проще» она
 * по умолчанию выключалась). Выбрал руками — его выбор.
 *
 * Без DOM: хранилище и мир-переключатель (src/mir/krov.js, KROV) передаются
 * снаружи. Хранилище бросает исключение (приватный режим) — не падаем.
 */

export const KROV_KEY = 'technomagic.krov';

/* vybor: null — не выбирал; true/false — выбрал сам. */
export function createKrov(storage) {
  let vybor = null;
  try {
    const v = storage ? storage.getItem(KROV_KEY) : null;
    if (v === '1') vybor = true;
    else if (v === '0') vybor = false;
  } catch { vybor = null; }
  return { vybor, on: true };
}

/* Итог: выбор человека, а если его нет — ВКЛ. Применяется к миру. */
export function krovPrimenit(k, prosheOn, mir) {
  k.on = k.vybor === null ? true : k.vybor;
  if (mir) mir.on = k.on;
  return k.on;
}

/* Человек переключил руками. */
export function krovStavit(k, on, prosheOn, { storage, mir } = {}) {
  k.vybor = Boolean(on);
  try { if (storage) storage.setItem(KROV_KEY, k.vybor ? '1' : '0'); } catch { /* до перезагрузки */ }
  return krovPrimenit(k, prosheOn, mir);
}
