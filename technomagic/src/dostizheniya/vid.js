/*
 * ТЕХНОМАГИЯ — достижения на экране (06.10): текст тоста и страница книги.
 * Без DOM — строки; в страницу их кладёт src/glavnoe/kniga.js, тост
 * показывает src/glavnoe/dostizheniya.js.
 *
 * Страница: открытые — с описанием; закрытые видимые — тоже с описанием
 * (это цель, её не прячем); секретные — «???» и одна фраза-намёк, пока не
 * получены. Получено — раскрывается всё.
 */

import { DOSTIZHENIYA } from './spisok.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* Что показать в тосте. */
export function tost(def) {
  return { kicker: 'ДОСТИЖЕНИЕ', name: def.imya.toUpperCase(), note: def.opis, secret: Boolean(def.sekret) };
}

/* Строка счёта: «ДОСТИЖЕНИЙ 4/30». */
export function schet(d) {
  const n = DOSTIZHENIYA.filter((x) => x.id in d.got).length;
  return { n, total: DOSTIZHENIYA.length, text: `ДОСТИЖЕНИЙ ${n}/${DOSTIZHENIYA.length}` };
}

function stroka(def, d) {
  const got = def.id in d.got;
  if (got) {
    return `<li data-known="1" data-ach="${def.id}"><b class="tome-sign">${esc(def.imya)}</b>`
      + `<br><span class="tome-note">${esc(def.opis)}</span></li>`;
  }
  if (def.sekret) {
    return `<li data-known="0" data-sekret="1" data-ach="${def.id}"><b class="tome-sign">???</b>`
      + `<br><span class="tome-note">${esc(def.namek)}</span></li>`;
  }
  return `<li data-known="0" data-ach="${def.id}"><b class="tome-sign">${esc(def.imya)}</b>`
    + `<br><span class="tome-note">${esc(def.opis)}</span></li>`;
}

/* Разметка страницы: три списка — открытые, закрытые, секретные. */
export function stranica(d) {
  const got = DOSTIZHENIYA.filter((x) => x.id in d.got);
  const zakrytye = DOSTIZHENIYA.filter((x) => !(x.id in d.got) && !x.sekret);
  const sekretnye = DOSTIZHENIYA.filter((x) => !(x.id in d.got) && x.sekret);
  const blok = (zagolovok, spisok) => (spisok.length
    ? `<p class="tome-note">${zagolovok} · ${spisok.length}</p><ul class="tome-list">${spisok.map((x) => stroka(x, d)).join('')}</ul>`
    : '');
  return blok('ОТКРЫТЫЕ', got) + blok('ЗАКРЫТЫЕ', zakrytye) + blok('СЕКРЕТНЫЕ', sekretnye);
}
