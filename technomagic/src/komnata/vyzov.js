/*
 * «Комната»: вызов дня (разбор Fable 27.11, «Добавить»: «один сид + одно
 * условие»). Двор у всех один и тот же; условие на день выбирается датой —
 * одно на всех, кто играет в этот день. Без DOM: условие проверяется по
 * миру и итогу партии (src/komnata/schyot.js), экран — src/glavnoe/komnata.js.
 *
 * Каждое условие выполнимо хотя бы одним способом двора и проваливается
 * хотя бы одним — это доказывает tests/komnata.mjs ботом через настоящий мир.
 */

export const VYZOVY = [
  { id: 'deshevo', tekst: 'ВЫНЕСИ БАНКУ ЗА 1 кВт·ч — ОДНИМ ЗАКЛИНАНИЕМ', est: (it) => it.kvtch <= 1 },
  { id: 'bez-zhertv', tekst: 'ВЫНЕСИ БАНКУ — СТРАЖА ОСТАЁТСЯ ЖИВОЙ', est: (it, w) => w.enemies.every((e) => e.alive) },
  { id: 'bystro', tekst: 'ВЫНЕСИ БАНКУ БЫСТРЕЕ 20 СЕКУНД', est: (it) => it.sek < 20 },
  { id: 'bez-ognya', tekst: 'ВЫНЕСИ БАНКУ, НИЧЕГО НЕ ПОДЖИГАЯ', est: (it) => it.sgorelo === 0 && it.sposob !== 'ogon' && it.sposob !== 'otvlech' },
];

const DEN = 24 * 3600 * 1000;

/* Вызов на дату (по Москве: день сайта — московский). */
export function vyzovDnya(d = new Date()) {
  const msk = Math.floor((d.getTime() + 3 * 3600 * 1000) / DEN);
  return VYZOVY[((msk % VYZOVY.length) + VYZOVY.length) % VYZOVY.length];
}

/* Выполнен ли вызов: только при вынесенной банке. */
export function vypolnen(vyzov, it, world) {
  return it.ishod === 'proshel' && Boolean(vyzov.est(it, world));
}
