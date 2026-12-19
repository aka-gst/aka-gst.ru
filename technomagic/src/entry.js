/*
 * ОТДЕЛЬНЫЕ ВХОДЫ
 * =========================================================
 * Этажи, которые не стоят в кампании и не приходят кодом, а открываются
 * словом в адресе — `?lestnica` или `#lestnica`, `?pesochnitsa` или
 * `#pesochnitsa`. Кампания при этом не меняется: CAMPAIGN[0] остаётся
 * операцией «Ядро», восемь старых этажей и их коды — какими были.
 *
 *   lestnica     «Башня» — одиночные → двойные → тройные (src/lestnica.js)
 *   pesochnitsa  «Пять стихий» — песочница 22.09 на шесть станций по
 *                одной стихии (src/element-sandbox.js). До 03.10 её
 *                импортировали только тесты: в игре её не было вовсе.
 *   krysha       «Крыша» — испытание вертикали 06.10: бочка, крыша, присед,
 *                окно (src/krysha.js, src/mir/vysota.js).
 *   dvor         «Двор алхимика» — сценка химии 06.10: кристалл из сарая
 *                на вершине скалы, четыре способа (src/dvor.js).
 *   komnata      «Комната на 10 минут» — 21.11, путь Б разбора: двор
 *                подстанции, банка начальника, пять способов, квитанция
 *                (src/komnata/, src/glavnoe/komnata.js).
 *   laboratoriya «Лаборатория» — витрина химии мира 06.10: предмет каждого
 *                материала и стражник в ячейке, стихия кнопкой по всем
 *                сразу (src/laboratoriya.js, docs/KHIMIYA.md).
 *   svecha       «Свеча» — испытание объектов 06.10: ветром выбить бочку
 *                из-под свечи, свеча падает в сено (src/svecha.js,
 *                src/obekty/).
 *   derevnya     «Последняя Линия» — деревня 06.10: башня подстанции,
 *                площадь, две гильдии, шесть заданий жителей, банка
 *                Верховного тремя путями (src/derevnya/, docs/DEREVNYA.md).
 *
 * Разбор адреса — здесь, без DOM, чтобы его проверял прогон в Node, а
 * не глаз в браузере.
 */

import { LESTNICA } from './lestnica.js';
import { ELEMENT_SANDBOX } from './element-sandbox.js';
import { KRYSHA } from './krysha.js';
import { LABORATORIYA } from './laboratoriya.js';
import { DVOR } from './dvor.js';
import { KOMNATA } from './komnata/uroven.js';
import { SVECHA } from './svecha.js';
import { derevnyaIzPamyati } from './derevnya/prohody.js';
import { derevnya2IzPamyati } from './derevnya2/prohody.js';
import { POLIGON } from './poligon/uroven.js';
import { decode } from './level.js';
import { parseHash } from './challenge.js';

const ENTRIES = {
  lestnica: { words: ['lestnica', 'лестница'], level: () => LESTNICA },
  pesochnitsa: { words: ['pesochnitsa', 'песочница'], level: () => ELEMENT_SANDBOX },
  krysha: { words: ['krysha', 'крыша'], level: () => KRYSHA },
  laboratoriya: { words: ['laboratoriya', 'лаборатория'], level: () => LABORATORIYA },
  dvor: { words: ['dvor', 'двор'], level: () => DVOR },
  /* «Комната на 10 минут» (21.11, путь Б): двор подстанции, банка, пять способов, квитанция. */
  komnata: { words: ['komnata', 'комната'], level: () => KOMNATA },
  svecha: { words: ['svecha', 'свеча'], level: () => SVECHA },
  /* Деревня помнит прохождения (src/derevnya/prohody.js): в этом браузере
     — то прохождение и та память, до которых дошли; без хранилища — первое. */
  derevnya: { words: ['derevnya', 'деревня'], level: () => derevnyaIzPamyati() },
  /* Деревня v2 (12.10, docs/DEREVNYA-V2.md) — отдельным этажом; `?derevnya`
     остаётся v1. Память прохождений v2 — своя (src/derevnya2/prohody.js):
     без памяти — первое прохождение, ровно DEREVNYA2. */
  derevnya2: { words: ['derevnya2', 'деревня2'], level: () => derevnya2IzPamyati() },
  /* Полигон метрик героя (26.10, src/poligon/uroven.js, docs/METRIKI-GEROYA.md). */
  poligon: { words: ['poligon', 'полигон'], level: () => POLIGON },
};

/*
 * Какой вход назван в адресе, или null. Слово должно стоять отдельным
 * параметром: `?lestnica`, `?lestnica=1`, `#lestnica`, `&lestnica` — да;
 * `?xlestnica` — нет. Кириллица в адресе приходит закодированной, поэтому
 * строка сперва раскодируется, а битая кодировка не роняет разбор.
 */
export function pickEntry(search = '', hash = '') {
  let text = `${search || ''}${hash || ''}`;
  try { text = decodeURIComponent(text); } catch (error) { /* оставить как есть */ }

  for (const [name, entry] of Object.entries(ENTRIES)) {
    for (const word of entry.words) {
      const pattern = new RegExp(`(^|[?&#])${word}([=&#]|$)`, 'i');
      if (pattern.test(text)) return name;
    }
  }
  return null;
}

/*
 * РЕДАКТОР УРОВНЕЙ (06.10) — не этаж, а режим страницы, поэтому не в
 * ENTRIES: `?redaktor` (или `?редактор`) — экран редактора вместо игры;
 * `?iz-redaktora#l=код` — игра этажа из редактора с кнопкой «НАЗАД В
 * РЕДАКТОР». Обычная ссылка друга — просто `#l=код`, без слова.
 */
const REDAKTOR = [
  ['redaktor', ['redaktor', 'редактор']],
  ['iz-redaktora', ['iz-redaktora']],
];

export function pickRedaktor(search = '', hash = '') {
  let text = `${search || ''}${hash || ''}`;
  try { text = decodeURIComponent(text); } catch (error) { /* оставить как есть */ }
  for (const [name, words] of REDAKTOR) {
    for (const word of words) {
      if (new RegExp(`(^|[?&#])${word}([=&#]|$)`, 'i').test(text)) return name;
    }
  }
  return null;
}

/*
 * СРАЗУ В ИГРУ (30.11, слово Сергея: «запускалась просто по клику и сразу
 * давала мне всё, куда можно пойти»): `?srazu` — с плитки хаба (hab.html)
 * партия начинается без письма и первого меню. Без слова — как было.
 */
export function pickSrazu(search = '', hash = '') {
  return /(^|[?&#])srazu([=&#]|$)/i.test(`${search || ''}${hash || ''}`);
}

/*
 * Этаж из редактора — его открывают в объёме, как «Башню» (вид по
 * умолчанию для всего нового, src/view3d/vvod.js): и у автора
 * (?iz-redaktora), и у друга по голой ссылке #l=код седьмой версии.
 * Возвращает 'svoy' или null; битый код — null (его объяснит levelFromHash).
 */
export function svoyEtazh(search = '', hash = '') {
  if (pickRedaktor(search, hash) === 'iz-redaktora') return 'svoy';
  const { code } = parseHash(hash);
  if (!code) return null;
  try { return decode(code).redaktor ? 'svoy' : null; } catch (error) { return null; }
}

export function entryLevel(name) {
  const entry = ENTRIES[name];
  return entry ? entry.level() : null;
}
