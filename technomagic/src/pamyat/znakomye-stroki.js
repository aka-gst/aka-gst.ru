/*
 * ЗНАКОМЫЕ ФРАЗЫ — ДАННЫЕ (этап 15, 27.10; канон — docs/MIR.md «Герой —
 * ещё и попаданец», docs/SYUZHET.md §8 и §10 п.12).
 *
 * Герой лёг в банку у нас, а очнулся в деревне: перелитая память
 * перемешалась с чужой, и в мире он слышит фразы, которые где-то читал.
 * Здесь — какие это фразы и что он отвечает. Узнаёт — src/pamyat/znakomye.js.
 *
 * ФРАЗЫ — цитаты из заметок Сергея, которые он выбрал сам 27.10
 * (~/dev/___trash/frazy-tehnomagii-2026-10-27/kandidaty.json, slot
 * 'citaty', chuzhoe: true). Побуквенно (свод п.35а), БЕЗ АВТОРА И ИСТОЧНИКА:
 * авторов в игре не подписываем никогда — «это книги, ты их читал»
 * (SYUZHET §10 п.12). Сверка — tests/frazy-sergeya.mjs и tests/znakomye.mjs.
 *
 * Где стоит каждая (одно место на текст — копий нет, свод п.27):
 *   своё (этап 15) — текст ЗДЕСЬ, места берут его отсюда:
 *     ubezhat       надпись на стене камеры в конторе (src/derevnya2/lavka.js)
 *     mir-lovil     голос СКРЫТНОСТИ (src/rasskazchik/golosa-stroki.js)
 *     dyavol        ярлык банки памяти в Лавке прошлого (lavka.js)
 *     pomoyka       ярлык банки памяти в Лавке прошлого (lavka.js)
 *     bog-melodiya  надпись на камне капища (lavka.js)
 *     opustevshiy   первая реплика Хозяйки Лавки (lavka.js)
 *   уже были в игре до этапа 15 — текст ТАМ, здесь ссылка:
 *     nebozhiteli   рассказчик, серия уровня 4 (src/rasskazchik/stroki.js)
 *     chernoe-slovo Баба Нюра, «Ящик с пломбами» (src/kvesty/stroki.js)
 *     bditelnost    доска объявлений «Облмагсбыта», doska.5
 *                   (src/derevnya2/novye-mesta.js; узнаёт src/derevnya2/mesta.js)
 * Ещё одна выбранная цитата — мысль на карте улик (montery-pugayut-knigu,
 * src/mysli/stroki.js) — сюда пока не вписана.
 *
 * ОТВЕТ ГЕРОЯ и строка порога — ЧЕРНОВИК СЕССИИ, не голос Сергея; список —
 * docs/OZVUCHIT-GOLOSA.md («Знакомые фразы»).
 */

import { UROVEN } from '../rasskazchik/stroki.js';
import { NOVYE } from '../kvesty/stroki.js';
import { DOSKA } from '../derevnya2/novye-mesta.js';

/* Пометка у строк, которые Сергей выбрал сам (в списке озвучки — так же). */
export const POMETKA_SERGEYA = 'фраза Сергея, выбрана 27.10';

export const CITATY = {
  ubezhat: 'Да в том, что если пытаешься убежать от других, то поневоле всю жизнь идешь по их зыбким путям. Уже хотя бы потому, что продолжаешь от них убегать. Для бегства нужно твердо знать не то, куда бежишь, а откуда. Поэтому необходимо постоянно иметь перед глазами свою тюрьму',
  'mir-lovil': 'Мир ловил меня, но не поймал',
  dyavol: 'самое большое достижение дьявола за последние 200 лет, это то, что он умудрился сказать миру , что он не существует',
  pomoyka: 'Уже много лет моя главная проблема — как избавиться от всех этих мыслей и чувств самому, оставив свой так называемый внутренний мир на какой-нибудь помойке',
  'bog-melodiya': 'Я никогда не понимал, зачем Богу было являться людям в безобразном человеческом теле. По-моему, гораздо более подходящей формой была бы совершенная мелодия — такая, которую можно было бы слушать и слушать без конца',
  opustevshiy: 'Мерзкое зрелище – опустевший город',
};

/* Все знакомые фразы: id → текст. Свои — из CITATY, прежние — по ссылке.
   Функцией, а не константой: строки квестов грузят мир, мир грузит этот
   модуль — на загрузке NOVYE может быть ещё не готов (кольцо импортов). */
let vse = null;
export function vseZnakomye() {
  if (!vse) {
    vse = Object.freeze({
      ...CITATY,
      nebozhiteli: UROVEN['rasskazchik.uroven.4'].pryamo,
      'chernoe-slovo': NOVYE['yashchik.obmanul'],
      bditelnost: DOSKA.zapiski.find((z) => z.id === 'doska.5').fraza,
    });
  }
  return vse;
}

/* Ответ героя одной строкой над головой: первый раз — первая, дальше по
   кругу. ЧЕРНОВИК СЕССИИ. */
const ch = (chernovik) => ({ chernovik });
export const OTVETY = [
  ch('Знаю. Но не помню откуда'),
  ch('Где-то я это читал'),
  ch('Знакомое. Откуда — не помню'),
  ch('Опять чужие слова в голове'),
];
/* Порог Начитанности: герой понимает, что это книги. ЧЕРНОВИК СЕССИИ. */
export const POROG_STROKA = ch('Это книги. Я их читал — там, до банки');

export const tekstOtveta = (t) => (typeof t === 'string' ? t : t && t.chernovik) || '';

/*
 * Длинная фраза над местом читается страницами: куски подряд, буква в
 * букву (склейка кусков — ровно исходный текст; tests/znakomye.mjs). Режем
 * по концу предложения, длинное предложение — по запятой или пробелу.
 */
export const STRANICA_DLINA = 80;
export function stranicy(tekst, dlina = STRANICA_DLINA) {
  const s = String(tekst);
  if (s.length <= dlina) return [s];
  const predlozheniya = s.match(/[^.!?…]+[.!?…]*\s*/g) || [s];
  const kuski = [];
  for (const p of predlozheniya) {
    if (p.length <= dlina) { kuski.push(p); continue; }
    let ost = p;
    while (ost.length > dlina) {
      const zap = ost.lastIndexOf(', ', dlina);
      const prob = ost.lastIndexOf(' ', dlina);
      const rez = zap > dlina / 3 ? zap + 2 : (prob > 0 ? prob + 1 : dlina);
      kuski.push(ost.slice(0, rez));
      ost = ost.slice(rez);
    }
    if (ost) kuski.push(ost);
  }
  /* Склеить мелкие соседние куски, пока влезает. */
  const out = [];
  for (const k of kuski) {
    if (out.length && (out[out.length - 1] + k).trim().length <= dlina) out[out.length - 1] += k;
    else out.push(k);
  }
  return out;
}
