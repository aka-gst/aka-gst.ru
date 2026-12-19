/*
 * СТРОКИ ПОДСКАЗОК, КОТОРЫЕ ЗАВИСЯТ ОТ ЭТАЖА
 * =========================================================
 * Собраны здесь, а не в main.js, по одной причине: их можно проверить в
 * Node. «СНАЧАЛА НАБЕРИ» убрана 29.11: надписей-подсказок в игре нет
 * (Сергей 27.10) — пустой ПУСК отвечает только щелчком посоха.
 *
 * Клавиши и имена берутся из самих стихий (magic.js), список — из того,
 * что этаж дал прямо сейчас (world.elements), а не что обещал на старте.
 */

import { ELEMENTS, ELEMENT_ORDER } from './vendor/khimiya@1.4.1/magic.js';

/* Порядок — порядок клавиш, а не порядок выдачи: ← ↑ → ↓ ⇧. */
export function givenInOrder(elements) {
  return ELEMENT_ORDER.filter((id) => (elements || ELEMENT_ORDER).includes(id));
}

/* Закрытая стихия: «ещё впереди» или «не на этом этаже». */
export function lockedHint(element, later) {
  const name = ELEMENTS[element].name;
  return later ? `${name} ЕЩЁ НЕ ОТКРЫТА — ЖДЁТ ВПЕРЕДИ` : `${name} — НЕ НА ЭТОМ ЭТАЖЕ`;
}

/*
 * Пустой посох (src/mir/posoh.js, событие posoh-pust): «отключили за
 * неуплату» (docs/MIR.md) — сколько ждать и что можно сейчас: удар
 * посохом вплотную (V или кнопка УДАР).
 */
export function posohPustHint(event, touch = false) {
  const s = Math.max(1, Math.ceil(event.zhdat || 0));
  return `ОТКЛЮЧЕНО ЗА НЕУПЛАТУ — ПОДОЖДИ ${s} С · ${touch ? 'УДАР' : 'V'} — ПОСОХОМ ВПЛОТНУЮ`;
}

/* Рук меньше трёх, и очередь полна. */
export function stackFullHint(limit) {
  return limit === 1
    ? 'ПОКА ОДНА РУКА — ВТОРАЯ ВПЕРЕДИ'
    : 'ПОКА ДВЕ РУКИ — ТРЕТЬЯ ВПЕРЕДИ';
}

/*
 * Клавиша монеты (слой «б»). Одна строка на подпись кнопки, подсказку
 * «МОНЕТА: ОТВЛЕКИ ЗВОНОМ» и проверку: main.js читает её как
 * input.tookKey('KeyE'), и tests/nuzhda.mjs держит, что код и подпись
 * не разошлись.
 */
export const COIN_KEY = 'E';
