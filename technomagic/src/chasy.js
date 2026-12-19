/*
 * ЧАСЫ ДЕРЕВНИ (этап 18, 27.10; разбор — docs/RAZBOR-ZELDA-I-POHOZHIE-2026-10-27.md
 * Z7 и строка Deathloop, топ-10 №2).
 *
 * ЧТО ВЫБРАНО И ПОЧЕМУ. Два образца:
 *   Majora (zeldaret/mm, include/z64schedule.h — смотрели устройство, код не
 *     переносили: лицензии нет) — часы идут непрерывно, расписание жителя —
 *     программа из ветвлений «время в окне / флаг / вещь → занятие»;
 *   Deathloop — четыре части суток, и мир меняется ТОЛЬКО на переходе.
 * Взяты оба, каждый на своё место:
 *   ЧАСЫ идут таймером от world.time (час = CHASY.sekVChas секунд игры, как у
 *     Majora: 45 с) — окно «6–9 у колодца» можно выучить и дождаться;
 *   МИР (свет сцены, зрение стражи, слово у шкалы) меняется ступенькой, когда
 *     началась новая часть суток — как в Deathloop. Свет не плывёт каждый кадр:
 *     у правила зрения четыре значения, а не бесконечность, и проверка ставит
 *     нужную часть суток одним вызовом, а не крутит мир минутами;
 *   ПЕРЕХОД ПО СОБЫТИЮ — perevesti(world, 'noch'): часы прыгают к началу части
 *     (Deathloop: время идёт, когда выходишь из района; у нас — будущее «пересидеть
 *     у костра до звона», Z10, и проверки). Ровно тот же переход, что по таймеру.
 * Почему не только Deathloop: шаг распорядка «в 6–9 у колодца» — это окно
 * внутри части суток; без часов внутри части его нечем выразить.
 *
 * Сутки (часы, [от, до)): утро 6–11, день 11–18, вечер 18–22, ночь 22–6.
 * Деревня начинается в 6:00 — первое, что видно на площади, встреча у колодца.
 * Вечер через 9 минут игры, ночь через 12, сутки — 18 минут.
 *
 *   ДАННЫЕ   level.chasy = { start?: 6 } — этаж с часами (деревня v2).
 *   МИР      world.chasy = { sdvig, chast, den } — только данные: кольцо
 *            (src/kolco/snimok.js) и сохранения копируют их как есть.
 *   СОБЫТИЕ  { type: 'chast-dnya', chast, bylo, chas, den, kak: 'tajmer'|'sobytie' }
 *   СВЕТ     svetSutok(world) — освещённость «под открытым небом» (1 днём);
 *            её читает src/vor/fonari.js (osveshchennost), а через неё — всё
 *            зрение стражи и жителей (vision.js МГС: sightReach от освещённости).
 *   УСЛОВИЕ  { chas: [6, 9] } — окно часов (через полночь: [22, 6]);
 *            { chas: 'noch' } или ['vecher', 'noch'] — часть суток;
 *            { chas: '>=9' } — сравнение (src/kvesty/usloviya.js).
 *
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: CHASY.on = false — часов нет: условие chas всегда «нет»
 * (с одним предупреждением, свод 7р), распорядок жителя — прежний круг, свет и
 * зрение — дневные. tests/chasy-derevni.mjs обязан покраснеть.
 */

import { sightReach } from './vendor/stels-ii@1.0.0/vision.js';
import { TILE_SIZE } from './level.js';

export const CHASY = { on: true, sekVChas: 45, start: 6 };

/* Части суток по порядку дня. svet — освещённость под открытым небом
   (0..1, та же шкала, что у ламп и фонарей): днём 1 — ни бита старого
   поведения; вечером страж видит на 4,7 клетки, ночью на 2,9 вместо 7,2 (vision.js:
   sight · (0,15 + 0,85 · svet)). */
export const CHASTI = [
  { id: 'utro', ot: 6, do: 11, slovo: 'УТРО', svet: 1 },
  { id: 'den', ot: 11, do: 18, slovo: 'ДЕНЬ', svet: 1 },
  { id: 'vecher', ot: 18, do: 22, slovo: 'ВЕЧЕР', svet: 0.6 },
  { id: 'noch', ot: 22, do: 6, slovo: 'НОЧЬ', svet: 0.3 },
];
const PO_ID = Object.fromEntries(CHASTI.map((c) => [c.id, c]));

/* Этаж с часами и часы включены. */
export const chasyVkl = (world) => Boolean(CHASY.on && world && world.level && world.level.chasy);

const startEtazha = (world) => {
  const s = world.level.chasy && world.level.chasy.start;
  return typeof s === 'number' ? s : CHASY.start;
};

/* Часы мира, создаются лениво: старые сохранения без них не ломаются. */
function sostoyanie(world) {
  if (!world.chasy) world.chasy = { sdvig: 0, chast: null, den: 1 };
  return world.chasy;
}

/* Сколько часов прошло с начала этажа (без деления на сутки). */
function proshloChasov(world) {
  return startEtazha(world) + (world.time || 0) / CHASY.sekVChas + sostoyanie(world).sdvig;
}

/* Час суток 0..24 или null — часов на этаже нет. */
export function chas(world) {
  if (!chasyVkl(world)) return null;
  const h = proshloChasov(world) % 24;
  return h < 0 ? h + 24 : h;
}

/* Окно [от, до) в часах; через полночь, если от > до. */
export function vOkne(h, [ot, d]) {
  if (h === null || h === undefined) return false;
  return ot <= d ? h >= ot && h < d : h >= ot || h < d;
}

/* Часть суток (объект из CHASTI) или null. */
export function chastDnya(world) {
  const h = chas(world);
  if (h === null) return null;
  return CHASTI.find((c) => vOkne(h, [c.ot, c.do]));
}

/* Освещённость под открытым небом: 1 — день или часов нет. */
export function svetSutok(world) {
  const c = chastDnya(world);
  return c ? c.svet : 1;
}

/* «7:40» — для подсказки у слова и журнала. */
export function chasSlovami(world) {
  const h = chas(world);
  if (h === null) return '';
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  return `${hh}:${String(mm).padStart(2, '0')}`;
}

/* Шаг мира (src/mir/shag.js): переход части суток — событие, один раз. */
export function shagChasov(world) {
  if (!chasyVkl(world)) return;
  const st = sostoyanie(world);
  const c = chastDnya(world);
  st.den = 1 + Math.floor((proshloChasov(world) - 6) / 24);
  if (st.chast === c.id) return;
  const bylo = st.chast;
  st.chast = c.id;
  /* Первый кадр этажа — не переход, а начало: события нет. */
  if (bylo === null) return;
  world.events.push({ type: 'chast-dnya', chast: c.id, bylo, chas: chas(world), den: st.den, kak: st.kak || 'tajmer' });
  st.kak = null;
}

/*
 * Переход по событию (Deathloop): часы — к началу следующей части id.
 * Событие chast-dnya уходит тем же шагом мира, что и по таймеру (kak:
 * 'sobytie'). Без часов — громко (свод 7р: наша ошибка вызова).
 */
export function perevesti(world, id) {
  const cel = PO_ID[id];
  if (!cel) throw new Error(`часы: части суток «${id}» нет (${Object.keys(PO_ID).join(', ')})`);
  if (!chasyVkl(world)) {
    console.warn(`часы: perevesti('${id}') на этаже без часов — ничего не сделано`);
    return false;
  }
  const h = chas(world);
  let vperyod = cel.ot - h;
  if (vperyod <= 0) vperyod += 24;
  sostoyanie(world).sdvig += vperyod;
  sostoyanie(world).kak = 'sobytie';
  return true;
}

/* Условие { chas } (src/kvesty/usloviya.js): окно, часть суток или сравнение. */
export function chasSovpal(world, uslovie, sravnit) {
  const h = chas(world);
  if (h === null) return false;
  if (Array.isArray(uslovie) && uslovie.length === 2 && uslovie.every((v) => typeof v === 'number')) return vOkne(h, uslovie);
  const spisok = Array.isArray(uslovie) ? uslovie : [uslovie];
  if (spisok.every((v) => typeof v === 'string' && PO_ID[v])) return spisok.includes(chastDnya(world).id);
  if (typeof uslovie === 'string' || typeof uslovie === 'number') return sravnit(h, uslovie);
  return false;
}

/* Строка на смену части суток (src/glavnoe/sobytiya.js). Число клеток —
   из того же правила, по которому смотрит стража (vision.js МГС), а не
   написано руками: правило поменяют — строка не соврёт. Черновик сессии. */
export const kletokZreniya = (svet) => Math.round((sightReach(svet) / TILE_SIZE) * 10) / 10;
export function slovoChasti(id) {
  const c = PO_ID[id];
  if (!c) return '';
  if (id === 'utro') return 'УТРО — ДЕРЕВНЯ ПРОСНУЛАСЬ';
  if (c.svet >= 1) return c.slovo;
  const kl = String(kletokZreniya(c.svet)).replace('.', ',');
  return `${c.slovo} — СТРАЖА ВИДИТ НА ${kl} КЛ${id === 'noch' ? ', ЖИТЕЛИ ДОМА' : ''}`;
}

/* Знает ли язык условий такую часть суток (для проверки файлов квестов). */
export const CHASTI_ID = Object.keys(PO_ID);
