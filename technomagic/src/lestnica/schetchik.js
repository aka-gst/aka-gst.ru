/*
 * Лестница: счётчик (события выхода), «застрял на ступени», имена путей.
 */

import { CRIME_CODE } from '../vospriyatie/svideteli.js';
import { questPulse } from '../zadaniya.js';
import { STEPS } from './shagi.js';

/* =========================================================
   СЧЁТЧИК
   =========================================================
   Пять точек выхода из финишной черты (п.5 ФИНИША v2): начало, вторая
   рука, первая двойная, изменившая мир, первая тройная, изменившая мир,
   смерть с причиной, ядро вынесено — путём и временем. Ничего про
   человека: только этаж и числа игры (правило 30).

   Чистая функция: что отправить по событию. Отправляет main.js через
   pulse.js, который молча глохнет без счётчика.
   ========================================================= */

export function createLadderMeter() {
  return { double: false, triple: false };
}

export function ladderPulses(meter, world, event) {
  const out = [];
  const sekund = Math.round(world.time);

  if (event.type === 'unlock' && event.kind === 'stack' && event.size === 2) {
    out.push(['lestnica_stack2', { sekund }]);
  }
  if (event.type === 'altered' && event.charges === 2 && !meter.double) {
    meter.double = true;
    out.push(['lestnica_first_double', { sekund, chto: event.kind }]);
  }
  if (event.type === 'altered' && event.charges === 3 && !meter.triple) {
    meter.triple = true;
    out.push(['lestnica_first_triple', { sekund, chto: event.kind }]);
  }
  if (event.type === 'death') {
    out.push(['lestnica_death', { cause: event.cause || 'unknown', sekund }]);
  }
  /* Слой «в»: житель донёс. Вид преступления — номером (1 убийство,
     2 нападение, 3 поджог, 4 щиток, 5 ядро), сколько бежал секунд и
     клеток. Ни места, ни имени (правило 30). */
  if (event.type === 'report') {
    out.push(['lestnica_witness_report', {
      sekund,
      vid: CRIME_CODE[event.kind] || 0,
      begom: Math.round(event.seconds || 0),
      kletok: Math.round(event.cells || 0),
    }]);
  }
  /* Слой «б»: монета упала — сколько стражей её услышали. */
  if (event.type === 'coin') {
    out.push(['lestnica_coin', { uslyshali: event.heard || 0, sekund }]);
  }
  /* Слой «г»: задание взято / сделано / провалено — номерами (коды в
     src/zadaniya.js), каким видом решения. */
  if (event.type === 'quest') {
    const sent = questPulse(event);
    if (sent) out.push(sent);
  }
  /* Кольцо вернуло (src/kolco.js): какой раз за попытку и на сколько
     секунд назад. Только числа. */
  if (event.type === 'ring-rewind') {
    out.push(['lestnica_ring_rewind', { n: event.n || 0, seconds_back: event.back || 0 }]);
  }
  if (event.type === 'exit' && world.operation && world.operation.coreTaken) {
    out.push(['lestnica_core_out', { route: world.route || 'none', seconds: sekund }]);
  }
  return out;
}

/*
 * ЗАСТРЯЛ НА СТУПЕНИ
 * ---------------------------------------------------------
 * Приёмка 03.10, пункт 5: ступень, которую не решили за минуту, — это
 * не «медленный игрок», а место, где подсказка не сработала. Событие
 * уходит один раз на ступень за попытку, и в нём только числа: номер
 * ступени по порядку лестницы и сколько секунд прошло. Ни строки
 * подсказки, ни места на карте — по номеру ступени место и так
 * известно, а больше про человека знать незачем (правило 30).
 *
 * Зовётся каждый кадр (main.js): застревание — это отсутствие события,
 * и по событиям мира его не поймать.
 */
export const STUCK_AFTER = 60;
/* Номер ступени — по порядку лестницы 04.10 (п.13): огонь, вода, ветер,
   две руки, молния, земля, три руки. До 04.10 земля была 4, молния 5,
   две руки 6 — события lestnica_hint_stuck до и после правки по номеру
   не сравнивать. */
export const STEP_NUMBER = { fire: 1, water: 2, wind: 3, stack2: 4, bolt: 5, earth: 6, stack3: 7 };

export function ladderTick(meter, world) {
  const hint = world.hint;
  if (!hint || world.state !== 'play') return [];
  /* Совет слоя «б» — не ступень: «застрял» по нему не шлётся. */
  if (STEPS[hint.step] && STEPS[hint.step].moment) return [];
  if (!meter.stuck) meter.stuck = new Set();
  if (meter.stuck.has(hint.step)) return [];
  const seconds = world.time - hint.since;
  if (seconds <= STUCK_AFTER) return [];
  meter.stuck.add(hint.step);
  return [['lestnica_hint_stuck', { step: STEP_NUMBER[hint.step], seconds: Math.round(seconds) }]];
}

/* Имя пути для экрана итога. */
export const ROUTE_NAMES = {
  boi: 'БОЙ — ЧЕРЕЗ СТОРОЖКУ',
  tiho: 'ТИХО — ЧЕРЕЗ ПОДВАЛ',
  hitrost: 'ХИТРОСТЬ — ЧЕРЕЗ БОКОВУЮ ДВЕРЬ',
};
