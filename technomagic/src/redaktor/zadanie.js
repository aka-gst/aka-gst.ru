/*
 * Текст задания этажа из редактора — одна функция на редактор и игру
 * (src/glavnoe/ekran.js, чужой этаж из ссылки): иначе звонок перед
 * этажом у автора и у друга разошёлся бы.
 *
 * Имя этажа и задание — только на экране. В счётчик уходит title, а он у
 * всех таких этажей один и тот же (п.30 свода: ничего, что написал человек).
 */

export const CELI = {
  vyhod: 'Дойти до выхода',
  yadro: 'Забрать ядро и выйти',
  zachistka: 'Убрать стражу — выход откроется',
};

export function celUrovnya(level) {
  return level.operation ? 'yadro' : level.openExit ? 'vyhod' : 'zachistka';
}

export function opisanieZadaniya(cel, imya, zadanie) {
  const head = imya ? `«${imya}». ` : '';
  return `${head}${zadanie || CELI[cel] || CELI.vyhod}`;
}
