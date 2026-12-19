/*
 * РАЗГОВОР — ЦВЕТ ГИЛЬДИИ И ТЕМЫ ОТВЕТОВ (этап 11, 27.10; разбор —
 * docs/RAZBOR-ARHIVA-SERGEYA-2026-10-27.md §4).
 *
 * Цвет плашки — кто говорит (гифки Сергея «диалоги 2.5» и «диалоги 3»: у
 * каждого говорящего свой цвет): житель — цвет гильдии, герой — бирюза.
 * Гильдии — те же, что в редакторе (src/zhiteli/shablony.js, GILDII).
 *
 * Тема ответа — значок слева на плашке, как кнопки-темы 80 Days: о чём
 * ответ, а не что в нём написано. Значки кодом, теми же линиями, что в
 * МЫСЛЯХ (src/mysli/znachki.js); рисованные — заказ Глазам,
 * docs/ASSETY-BRIEFY.md, раздел «Разговор».
 *
 * Тема выводится из данных выбора (src/razgovory.js: if и do), а не из
 * текста: «Берусь» берёт задание, потому что do кладёт задание, — какими
 * словами это сказано, неважно. Вопрос («…?» без действия) — тема
 * «спросить».
 */

import { ZNACHKI } from '../mysli/znachki.js';

export const CVETA = Object.freeze({
  shepty: { kraska: '#c9a2ff', fon: '#1f1430' },
  montery: { kraska: '#ffb35c', fon: '#2a1a0b' },
  sbyt: { kraska: '#ff8a7a', fon: '#2c1214' },
  '': { kraska: '#f2e6c9', fon: '#1a1812' },
  geroy: { kraska: '#7ffcff', fon: '#0b2224' },
});

export const gildiyaCveta = (g) => (CVETA[g] && g !== 'geroy' ? g : '');

const p = (d) => `<path d="${d}"/>`;
const c = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`;

/* Свои знаки разговора; остальное — из МЫСЛЕЙ. */
export const ZNAKI_TEM = Object.freeze({
  vopros: p('M-5-5Q-5-10 0-10Q6-10 6-4Q6 0 0 2V5') + c(0, 9, 1),
  moneta: c(0, 0, 9) + p('M-3-4H2Q5-4 5-1Q5 2 2 2H-3M-3-6V6M-5 4H3'),
  delo: ZNACHKI.spisok,
  prosba: ZNACHKI.ruki,
  nagrada: ZNACHKI.zvezda,
  urok: ZNACHKI.kniga,
  znanie: ZNACHKI.klyuch,
});

/* Подписи тем — для чтения с экрана и для проверки (title кнопки). */
export const IMENA_TEM = Object.freeze({
  vopros: 'спросить', moneta: 'монета', delo: 'взять дело', prosba: 'попросить',
  nagrada: 'награда', urok: 'учиться', znanie: 'знаю',
});

const spisok = (v) => (Array.isArray(v) ? v : v ? [v] : []);

/* Есть ли в условии знание: поднятый флаг (не «не»), не служебный. */
function naZnanii(cond) {
  if (!cond) return false;
  if (cond.all) return cond.all.some(naZnanii);
  if (cond.any) return cond.any.some(naZnanii);
  if (cond.not) return false;
  return typeof cond.flag === 'string' && !/^prosba:|:nagrada$/.test(cond.flag);
}

/* Тема выбора по его данным (choice из дерева: id, text, if, do). */
export function temaVybora(choice) {
  if (!choice) return null;
  const dela = spisok(choice.do);
  if (dela.some((d) => d.act === 'urok') || (choice.if && JSON.stringify(choice.if).includes('"urok"'))) return 'urok';
  if (dela.some((d) => d.act === 'nagrada')) return 'nagrada';
  if (dela.some((d) => d.quest && d.to === 'vzyato')) return 'delo';
  if (dela.some((d) => d.act === 'prosba')) return 'prosba';
  if (dela.some((d) => typeof d.coins === 'number' && d.coins < 0)) return 'moneta';
  if (naZnanii(choice.if)) return 'znanie';
  if (/\?\s*$/.test(String(choice.text || ''))) return 'vopros';
  return null;
}

/* Значок темы — SVG без цвета (обводка — цвет плашки, razgovor.css). */
export function svgTemy(tema) {
  const znak = ZNAKI_TEM[tema];
  return znak ? `<svg class="talk-znak" viewBox="-12 -12 24 24" aria-hidden="true">${znak}</svg>` : '';
}

/* Подпись без точки в конце (правило Сергея 23.10); «?», «!», «…» остаются. */
export const bezTochki = (s) => String(s || '').replace(/(?<!\.)\.\s*$/, '').trim();
