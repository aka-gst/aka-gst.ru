/*
 * ТЕХНОМАГИЯ — схема управления картинкой (06.10): клавиатура и мышь,
 * телефон, геймпад. Показывается
 *   — на экране звонка в режиме «Проще»: для того, чем зашли;
 *   — в книге, страницей «КАК УПРАВЛЯТЬ»: все три подряд.
 * Без мелкого текста: картинка в рамке 360 точек шириной, подписи на ней
 * 15–18 точек, на телефоне шириной 340 — один к одному. Под картинкой —
 * остальные кнопки крупным списком.
 *
 * Без DOM: отдаёт строку разметки (tests/proshe.mjs читает её в Node).
 * Слова — src/vvod/slova.js (SKHEMA).
 */

import { ELEMENTS, ELEMENT_ORDER } from '../vendor/khimiya@1.4.1/magic.js';
import { ZNAKI } from './geympad.js';
import { SKHEMA } from './slova.js';

const C = Object.fromEntries(ELEMENT_ORDER.map((id) => [id, ELEMENTS[id].colour]));
const PINK = '#ff2d95';
const LINE = '#cfe8df';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function key(x, y, w, label, colour = LINE, h = 36) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="#0b1416" stroke="${colour}" stroke-width="2"/>`
    + `<text x="${x + w / 2}" y="${y + h / 2 + 6}" text-anchor="middle" font-size="17" font-weight="800" fill="${colour}">${esc(label)}</text>`;
}

function caption(x, y, text, size = 17, anchor = 'middle', colour = '#ffffff') {
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" font-weight="800" fill="${colour}">${esc(text)}</text>`;
}

function svg(height, body, label) {
  return `<svg class="skhema-kartinka" viewBox="0 0 360 ${height}" role="img" aria-label="${esc(label)}" `
    + `font-family="ui-monospace, Menlo, monospace">${body}</svg>`;
}

function klava() {
  const body = [
    key(50, 14, 36, 'W'), key(10, 56, 36, 'A'), key(50, 56, 36, 'S'), key(90, 56, 36, 'D'),
    caption(68, 122, SKHEMA.idti),
    key(232, 14, 36, '↑', C.water), key(192, 56, 36, '←', C.fire), key(232, 56, 36, '↓', C.earth),
    key(272, 56, 36, '→', C.wind), key(192, 98, 116, '⇧', C.bolt, 30),
    caption(250, 150, SKHEMA.stihii),
    /* Мышь: корпус и колесо. */
    `<rect x="18" y="164" width="34" height="50" rx="17" fill="#0b1416" stroke="${LINE}" stroke-width="2"/>`
      + `<line x1="35" y1="164" x2="35" y2="184" stroke="${LINE}" stroke-width="2"/>`,
    caption(66, 186, `${SKHEMA.mysh} — ${SKHEMA.celitsya}`, 16, 'start'),
    caption(66, 208, SKHEMA.klik, 16, 'start', PINK),
  ].join('');
  return svg(222, body, SKHEMA.zagolovok.klava);
}

function palec() {
  const ryad = ELEMENT_ORDER.map((id, i) => `<rect x="${28 + i * 34}" y="160" width="30" height="24" rx="3" fill="#0b1416" stroke="${C[id]}" stroke-width="2"/>`).join('');
  const body = [
    `<rect x="6" y="6" width="348" height="196" rx="20" fill="#05090a" stroke="${LINE}" stroke-width="2"/>`,
    `<circle cx="78" cy="62" r="30" fill="none" stroke="${LINE}" stroke-width="2" stroke-dasharray="5 4"/>`,
    `<circle cx="78" cy="62" r="12" fill="#76ff9f55"/>`,
    caption(78, 116, SKHEMA.idti),
    `<circle cx="240" cy="58" r="28" fill="none" stroke="${LINE}" stroke-width="2" stroke-dasharray="5 4"/>`,
    `<circle cx="240" cy="58" r="11" fill="#7ffcff55"/>`,
    caption(240, 108, SKHEMA.celitsya),
    ryad,
    caption(110, 152, SKHEMA.stihii, 15),
    `<circle cx="306" cy="150" r="32" fill="#0b1416" stroke="${PINK}" stroke-width="3"/>`,
    caption(306, 156, SKHEMA.pusk, 15, 'middle', PINK),
    key(204, 158, 60, SKHEMA.stop, '#b483ff', 30),
  ].join('');
  return svg(208, body, SKHEMA.zagolovok.palec);
}

function pad(g) {
  const face = (x, y, label, colour) => `<circle cx="${x}" cy="${y}" r="13" fill="#0b1416" stroke="${colour}" stroke-width="2"/>`
    + `<text x="${x}" y="${y + 5}" text-anchor="middle" font-size="14" font-weight="900" fill="${colour}">${esc(label)}</text>`;
  const arm = (x, y, w, h, colour) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${colour}"/>`;
  const body = [
    /* Плечи: LB/RB и курки. */
    `<rect x="62" y="40" width="58" height="16" rx="6" fill="#0b1416" stroke="${LINE}" stroke-width="2"/>`,
    `<rect x="240" y="40" width="58" height="16" rx="6" fill="#0b1416" stroke="#b483ff" stroke-width="2"/>`,
    caption(91, 32, `${g.LT} — ${SKHEMA.prisest}`, 14),
    caption(269, 32, `${g.RT} — ${SKHEMA.stop}`, 14, 'middle', '#b483ff'),
    /* Корпус. */
    `<path d="M70 60 H290 Q340 60 344 120 L350 190 Q352 214 330 214 Q312 214 300 196 L276 164 H84 L60 196 Q48 214 30 214 Q8 214 10 190 L16 120 Q20 60 70 60 Z" fill="#05090a" stroke="${LINE}" stroke-width="2"/>`,
    /* Левый стик — ИДТИ. */
    `<circle cx="84" cy="102" r="20" fill="#0b1416" stroke="${LINE}" stroke-width="2"/><circle cx="84" cy="102" r="8" fill="#76ff9f88"/>`,
    caption(84, 146, SKHEMA.idti, 15),
    /* Крестовина — стихии. */
    arm(127, 150, 12, 13, C.water), arm(127, 175, 12, 13, C.earth), arm(112, 163, 15, 12, C.fire), arm(139, 163, 15, 12, C.wind),
    caption(133, 206, SKHEMA.stihii, 14),
    /* Правый стик — ЦЕЛИТЬСЯ. */
    `<circle cx="226" cy="168" r="18" fill="#0b1416" stroke="${LINE}" stroke-width="2"/><circle cx="226" cy="168" r="7" fill="#7ffcff88"/>`,
    caption(226, 206, SKHEMA.celitsya, 14),
    /* Кнопки справа. */
    face(282, 84, g.Y, '#ffe14d'), face(258, 106, g.X, '#4de1ff'), face(306, 106, g.B, '#ff5a6a'), face(282, 128, g.A, PINK),
    caption(318, 140, SKHEMA.pusk, 14, 'start', PINK),
  ].join('');
  return svg(222, body, SKHEMA.zagolovok.pad);
}

const RISUNOK = { klava, palec, pad };

/*
 * Одна схема: заголовок, картинка, список остального.
 * ustroystvo — 'klava' | 'palec' | 'pad'; semya — 'xbox' | 'ps' | 'nintendo'.
 */
export function skhemaHtml(ustroystvo, semya = 'xbox') {
  const g = ZNAKI[semya] || ZNAKI.xbox;
  const risunok = (RISUNOK[ustroystvo] || klava)(g);
  const spisok = (SKHEMA.spisok[ustroystvo] || SKHEMA.spisok.klava)(g)
    .map(([k, v]) => `<li><b>${esc(k)}</b><span>${esc(v)}</span></li>`).join('');
  return `<figure class="skhema" data-ustroystvo="${esc(ustroystvo)}">`
    + `<figcaption>${esc(SKHEMA.zagolovok[ustroystvo] || SKHEMA.zagolovok.klava)}</figcaption>`
    + risunok
    + `<ul class="skhema-spisok">${spisok}</ul></figure>`;
}

/* Все три — для книги. Первой — та, чем играют сейчас. */
export function vseSkhemy(pervoe = 'klava', semya = 'xbox') {
  const order = [pervoe, ...['klava', 'palec', 'pad'].filter((d) => d !== pervoe)];
  return order.map((d) => skhemaHtml(d, semya)).join('');
}
