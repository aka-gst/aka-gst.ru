/*
 * ВОИН — СЛОВА (этап 7, 27.10). Каждая строка — ключ с пометкой «черновик
 * сессии» ({ chernovik }): своё слово Сергей подставит строкой вместо
 * объекта. Список — docs/OZVUCHIT-VOIN.md (tests/voin-brosok.mjs сверяет:
 * каждый ключ там есть, лишних нет). Строка звания «Силач…» — у вора,
 * src/vor/slova.js (zvanie.voin): звания говорят одним местом.
 *
 *   ekran.*         ответы на нажатие и события (нижняя строка); числа
 *                   подставляет экран: «БОЧКА 40 > СИЛА 15»
 *   podskazka.*     подсказка механики — одна, в момент нужды (src/voin/nuzhda.js)
 */

const ch = (chernovik) => ({ chernovik });

export const SLOVA_VOINA = {
  'ekran.podnyal': ch('ПОДНЯЛ'),
  'ekran.podnyat': ch('ПУСК — ПОДНЯТЬ'),
  'ekran.brosit': ch('ПУСК — ШВЫРНУТЬ ПО ПРИЦЕЛУ'),
  'ekran.tyazhelo': ch('НЕ ПОДНЯТЬ'),
  'ekran.sila': ch('СИЛА'),
  'ekran.tleet': ch('ТЛЕЕТ — БРОСЬ, ПОКА НЕ ВСПЫХНУЛО'),
  'ekran.vspyshka': ch('ВСПЫХНУЛО'),
  'ekran.otbil': ch('ОТБИЛ'),
  'ekran.otbros': ch('ОТБРОСИЛ'),
  /* Подсказки — одна короткая строка (≤ 52 знаков, без точки: правило реестра
     механик src/mehaniki.js), у телефона своя, где на ПК клавиша. */
  'podskazka.kombo': ch('V-V-V В РИТМ — ТРЕТИЙ ОТБРОСИТ В СТЕНУ ИЛИ ВОДУ'),
  'podskazka.kombo.palec': ch('УДАР-УДАР-УДАР В РИТМ — ТРЕТИЙ ОТБРОСИТ'),
  'podskazka.podnyat': ch('ПУСК У ВЕЩИ ИЛИ ЛЕЖАЧЕГО — ПОДНЯТЬ'),
  'podskazka.sila': ch('СИЛА РАСТЁТ ОТ ПОСОХА И МЕТАНИЯ, ЗВАНИЕ ВОИНА +45'),
  'podskazka.otbiv': ch('V ЗА МИГ ДО ПОПАДАНИЯ — ОТБИТЬ НАЗАД, ТОЛЬКО СПЕРЕДИ'),
  'podskazka.otbiv.palec': ch('УДАР ЗА МИГ ДО ПОПАДАНИЯ — ОТБИТЬ, ТОЛЬКО СПЕРЕДИ'),
  'podskazka.ogon': ch('ГОРЮЧЕЕ У ОГНЯ ТЛЕЕТ — ВСПЫХНЕТ, ГДЕ УПАДЁТ'),
};

/* Текст ключа: принятая строка или черновик. Нет ключа — громко (свод 7р). */
export function slovoVoina(klyuch) {
  const v = SLOVA_VOINA[klyuch];
  if (v === undefined) {
    console.warn(`воин: строки «${klyuch}» нет в src/voin/slova.js`);
    return '';
  }
  return typeof v === 'string' ? v : v.chernovik;
}
