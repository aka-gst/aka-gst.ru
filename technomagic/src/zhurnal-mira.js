/*
 * ЖУРНАЛ ОТКРЫТИЙ МИРА (слова Сергея 27.10: «не обязательно подписывать у
 * предметов, что с ними можно сделать. Пусть игрок сам проверяет. Пусть
 * пополняется журнал специальный, где ты про мир узнаёшь: первый раз дверь
 * поджёг — „о, дверь можно поджигать“»).
 *
 * Запись появляется, только когда в мире это РЕАЛЬНО случилось — по
 * событиям мира за кадр (то же, из чего собирается след решения,
 * src/vendor/khimiya@1.4.1/trace.js), а не по нажатию. Кто разрушил что —
 * видно по паре событий одного места: «altered» (клетка изменилась, tile —
 * какой была) и вид последствия рядом (hay — сгорело пламенем, ugli —
 * прогорело стоя, boulder — разбито ударом, barrel — вода, maslo — масло).
 *
 * Без DOM: что открыто, хранится в книге браузера (src/book.js,
 * book.otkrytiya), «новая игра с нуля» стирает. Экран — src/glavnoe/
 * sobytiya.js (строка «ЗАПИСАНО В КНИГУ: …») и kniga.js (раздел книги).
 * Проверка — tests/ui-zhurnal-mira.mjs.
 */

import { TILE } from './level.js';

/* Что можно узнать. Слова — строчными, без точки (правило Сергея 23.10). */
export const OTKRYTIYA = [
  { id: 'dver-gorit', tekst: 'дверь можно поджечь' },
  { id: 'dver-vybit', tekst: 'дверь можно выбить' },
  { id: 'doski-goryat', tekst: 'доски сгорают в миг' },
  { id: 'seno-gorit', tekst: 'сено вспыхивает от огня' },
  { id: 'seno-veter', tekst: 'ветер разносит сено клочьями' },
  { id: 'stol-gorit', tekst: 'стол горит' },
  { id: 'stol-razbit', tekst: 'стол можно разбить' },
  { id: 'bochka-voda', tekst: 'бочку с водой можно разбить — вода разольётся' },
  { id: 'maslo-pozhar', tekst: 'бочка масла вспыхивает пожаром' },
  { id: 'maslo-luzha', tekst: 'из бочки масла растекается масло' },
  { id: 'brevna-progorayut', tekst: 'бревенчатая стена прогорает до углей' },
  { id: 'brevna-vybit', tekst: 'бревенчатую стену можно проломить' },
  { id: 'gorit-stoya', tekst: 'толстое горит стоя, не рушась сразу' },
  { id: 'valun', tekst: 'валун раскалывается' },
  { id: 'steklo', tekst: 'стекло бьётся' },
  { id: 'zhelezo', tekst: 'железную дверь можно смять камнем' },
  { id: 'shchitok', tekst: 'щиток можно замкнуть — пропадёт питание' },
  { id: 'kristall', tekst: 'кристалл разряжается' },
  { id: 'sazha', tekst: 'ветер сдувает сажу' },
  { id: 'pleten', tekst: 'плетень ломается и горит' },
  { id: 'derevo-gorit', tekst: 'деревья и кусты горят' },
  { id: 'most', tekst: 'мост можно сжечь — он рухнет в воду' },
  { id: 'tok-po-vode', tekst: 'ток бежит по воде' },
  { id: 'voda-gasit', tekst: 'вода гасит огонь' },
  { id: 'led-koletsya', tekst: 'лёд колется' },
  { id: 'led-taet', tekst: 'лёд тает от огня, а под ним вода' },
  { id: 'svecha', tekst: 'свечу можно зажечь' },
  { id: 'fonar', tekst: 'фонарь можно погасить' },
  { id: 'luzha-tok', tekst: 'молния в своей луже бьёт и тебя' },
  { id: 'veter-razduvaet', tekst: 'ветер раздувает пожар' },
  { id: 'posoh-veshch', tekst: 'посохом можно бить вещи' },
  { id: 'veshch-padaet', tekst: 'вещь можно сбить — и то, что на ней, упадёт' },
  { id: 'zashchita', tekst: 'у стражи бывает защита от стихии' },
];
const PO_ID = new Map(OTKRYTIYA.map((o) => [o.id, o]));
export const tekstOtkrytiya = (id) => (PO_ID.get(id) || {}).tekst || '';

/* Простые: событие → открытие. */
const PO_SOBYTIYU = {
  vspyhnul: 'gorit-stoya',
  chain: 'tok-po-vode',
  doused: 'voda-gasit',
  raskololsya: 'led-koletsya',
  'led-razorval': 'led-koletsya',
  plunge: 'led-taet',
  'candle-lit': 'svecha',
  lamp: 'fonar',
  'shocked-self': 'luzha-tok',
  razdul: 'veter-razduvaet',
  tresnul: 'posoh-veshch',
  'obekt-upal': 'veshch-padaet',
  resist: 'zashchita',
  crystal: 'kristall',
  drift: 'sazha',
  'hay-scatter': 'seno-veter',
};

const mesto = (e) => `${Math.round(e.x)},${Math.round(e.y)}`;

/* Клетка изменилась: что это было и как ушло (по последствию на том же месте). */
function poKletke(e, vid) {
  const t = e.tile;
  const ogon = vid.has(`hay@${mesto(e)}`) || vid.has(`maslo-ogon@${mesto(e)}`);
  if (e.kind === 'panel') return 'shchitok';
  if (t === TILE.DOOR) return ogon ? 'dver-gorit' : 'dver-vybit';
  if (t === TILE.WOOD) return ogon ? 'doski-goryat' : 'dver-vybit';
  if (t === TILE.HAY) return ogon ? 'seno-gorit' : 'seno-veter';
  if (t === TILE.TABLE) return ogon ? 'stol-gorit' : 'stol-razbit';
  if (t === TILE.BARREL) return 'bochka-voda';
  if (t === TILE.OIL) return vid.has(`maslo-ogon@${mesto(e)}`) ? 'maslo-pozhar' : 'maslo-luzha';
  if (t === TILE.LOG) return vid.has(`ugli@${mesto(e)}`) || ogon ? 'brevna-progorayut' : 'brevna-vybit';
  if (t === TILE.BOULDER) return 'valun';
  if (t === TILE.GLASS) return 'steklo';
  if (t === TILE.METAL) return 'zhelezo';
  if (t === TILE.CRYSTAL) return 'kristall';
  if (t === TILE.DRIFT) return 'sazha';
  if (t === TILE.PLETEN) return 'pleten';
  if (t === TILE.DEREVO || t === TILE.KUST) return ogon ? 'derevo-gorit' : null;
  if (t === TILE.MOST) return 'most';
  return null;
}

/*
 * Что узнано из событий одного кадра (без повторов, порядок — как в мире).
 * ЖУРНАЛ_МИРА.on = false — поломка для проверки: ничего не узнаётся.
 */
export const ZHURNAL_MIRA = { on: true };
export function uznatIzSobytiy(events) {
  if (!ZHURNAL_MIRA.on || !events || !events.length) return [];
  const vid = new Set();
  for (const e of events) {
    if (e.type === 'hay' || e.type === 'ugli' || e.type === 'boulder' || e.type === 'barrel') vid.add(`${e.type}@${mesto(e)}`);
    if (e.type === 'maslo' && e.ogon) vid.add(`maslo-ogon@${mesto(e)}`);
  }
  const out = [];
  const dobavit = (id) => { if (id && PO_ID.has(id) && !out.includes(id)) out.push(id); };
  for (const e of events) {
    if (e.type === 'altered' && e.kind !== 'doused') dobavit(poKletke(e, vid));
    else if (e.type === 'staff' && e.veshch) dobavit('posoh-veshch');
    else if (e.type === 'glass' || e.type === 'window-smash') dobavit('steklo');
    else if (e.type === 'maslo' && e.ogon) dobavit('maslo-pozhar');
    else dobavit(PO_SOBYTIYU[e.type]);
  }
  return out;
}

/* Записать в книгу новое. Ответ — новые открытия этого кадра (по порядку). */
export function zapisatOtkrytiya(book, events) {
  if (!book) return [];
  if (!book.otkrytiya) book.otkrytiya = new Set();
  const novye = uznatIzSobytiy(events).filter((id) => !book.otkrytiya.has(id));
  for (const id of novye) book.otkrytiya.add(id);
  return novye;
}
