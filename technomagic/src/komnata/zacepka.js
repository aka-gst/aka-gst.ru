/*
 * «Комната»: зацепка на квитанции — к одному способу, которого ещё не было
 * (мерка свода п.31б и разбора Мозга: «начал вторую партию сам», «из пятерых
 * — не меньше трёх разных способов»). Не инструкция, а наблюдение двора
 * (свод п.12: что разгадывать — не объяснять): те же слова, что подсказки
 * двора в момент нужды (src/nuzhda-dvor.js) и реплики жителя.
 *
 * Без DOM. Наблюдение способа, которым только что прошёл, не повторяется
 * (ток и пар держатся на одной луже). Какой из неиспользованных — по номеру
 * партии, чтобы зацепка менялась от партии к партии.
 */

import { PODSKAZKI, ZHITEL } from '../nuzhda-dvor.js';

export const ZACEPKI = {
  otvlech: PODSKAZKI.svecha,
  tok: PODSKAZKI.luzha,
  par: PODSKAZKI.luzha,
  ogon: `ЖИТЕЛЬ: ${ZHITEL[0].toUpperCase()}`,
  obryv: PODSKAZKI.lyuk,
  /* Пролом (11.12): наблюдение, не инструкция — стену видно, чем её взять,
     игрок решает сам. Только тому, у кого земля есть (NUZHNO). */
  prolom: 'ЗАДНЯЯ СТЕНА САРАЯ — В ОДНО БРЕВНО',
};
/* Способ, которому нужна стихия: без неё зацепка звала бы к недоступному. */
/* Ток по луже — молния; пар — связка огонь+вода (одним огнём лужа пара не
   даёт, замер 11.12). В хабе до воды и молнии «СТРАЖИ СТОЯТ В ЛУЖЕ» звало
   к недоступному. */
export const NUZHNO = { prolom: 'earth', tok: 'bolt', par: 'water' };
export const dostupny = (ostalis, elements = []) => ostalis.filter((s) => !NUZHNO[s] || elements.includes(NUZHNO[s]));

/* Текст зацепки или null (испробовано всё). ostalis — способы, которых не было. */
export function zacepka(sposob, ostalis, nomer = 1) {
  const svoya = sposob ? ZACEPKI[sposob] : null;
  const mozhno = ostalis.filter((s) => ZACEPKI[s] && ZACEPKI[s] !== svoya);
  if (!mozhno.length) return null;
  return ZACEPKI[mozhno[(Math.max(1, nomer) - 1) % mozhno.length]];
}
