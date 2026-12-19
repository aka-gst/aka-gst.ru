/*
 * ВОР И ЗВАНИЯ — СЛОВА (этап 7, 27.10). Каждая строка — ключ с пометкой
 * «черновик сессии» ({ chernovik }): своё слово Сергей подставит позже
 * строкой вместо объекта. Список на озвучку — docs/OZVUCHIT-VOR.md
 * (tests/vor-zvanie.mjs сверяет: каждый ключ там есть, лишних нет).
 *
 *   zvanie.<id>      житель говорит над головой, когда деревня дала звание
 *   ekran.*          строки экрана (нижняя строка, подпись под ногами) — не
 *                    озвучиваются, но тоже черновик: слово можно поменять
 */

const ch = (chernovik) => ({ chernovik });

export const SLOVA_VORA = {
  'zvanie.vor': ch('Гляди-ка, ловкие руки. Вор ты, вот кто, — так и скажу всем'),
  'zvanie.mag': ch('Опять искрит. Маг, значит. Сено своё я сам потушу, спасибо'),
  'zvanie.voin': ch('Силач. Таких сбыт для грязной работы нанимает, смотри'),
  'zvanie.shepot': ch('Ты с людьми говоришь, как Шептуны с духами. Шептун и есть'),
  'ekran.zovyot': ch('ДЕРЕВНЯ ЗОВЁТ ТЕБЯ'),
  'ekran.glagol.vor': ch('ПУСК У ОГНЯ, ТОКА, ВОДЫ ИЛИ ЛЬДА — ВТЯНУТЬ; ЕЩЁ РАЗ — ОТДАТЬ'),
  'ekran.vtyanul': ch('ВТЯНУЛ'),
  'ekran.derzhitsya': ch('ДЕРЖИТСЯ'),
  'ekran.otdal': ch('ОТДАЛ'),
  'ekran.pogaslo': ch('В КАРМАНЕ ПОГАС'),
  'ekran.karman': ch('КАРМАН'),
  'ekran.pusk.vtyanut': ch('ПУСК — ВТЯНУТЬ'),
  'ekran.pusk.otdat': ch('ПУСК — ОТДАТЬ'),
  'ekran.pusk.otmychka': ch('ПУСК — ОТМЫЧКА, НЕ СПЕША'),
  'ekran.otmychka.speshka': ch('СПЕШИШЬ — ГРЕМИТ'),
  'ekran.plomba.chisto': ch('ПЛОМБА СНЯТА ЧИСТО'),
  'ekran.plomba.sorvana': ch('ПЛОМБА СОРВАНА — ЭТО ВИДНО'),
  'ekran.plomba.hrupkaya': ch('ПЛОМБА ОТ МОРОЗА ХРУПКАЯ: ТРОНЕШЬ — ЛОПНЕТ'),
  'ekran.plomba.zamechena': ch('СТРАЖ УВИДЕЛ СОРВАННУЮ ПЛОМБУ'),
  'ekran.fonar.temno': ch('ФОНАРЬ ПОГАС — ТЕМНО'),
};

/* Текст ключа: принятая строка или черновик. Нет ключа — громко (свод 7р). */
export function slovo(klyuch) {
  const v = SLOVA_VORA[klyuch];
  if (v === undefined) {
    console.warn(`вор: строки «${klyuch}» нет в src/vor/slova.js`);
    return '';
  }
  return typeof v === 'string' ? v : v.chernovik;
}
