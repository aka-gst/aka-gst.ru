/*
 * ТЕХНОМАГИЯ — достижения в игре (06.10): тост при получении и страница книги.
 * Правила — src/dostizheniya/ (без DOM); здесь только экран.
 *
 * С второго круга 27.10 (кадр полёта: «ДОСТИЖЕНИЕ / ПЕРВАЯ ИСКРА» крупно по
 * центру поверх игры, вместе с рассказчиком и подсказкой) — не плашкой
 * находки, а мелко: событием нижней строки «ДОСТИЖЕНИЕ · ПЕРВАЯ ИСКРА» в
 * общей очереди (src/glavnoe/kanaly.js) и точкой на КНИГЕ (и на ПАУЗЕ —
 * на телефоне книга за ней), пока книгу не открыли. Описание — в книге.
 * Звук — из существующих (новый без заказа не заводим, свод п.22).
 */

import { sozdat, kadr, PO_ID } from '../dostizheniya/index.js';
import { tost, stranica, schet } from '../dostizheniya/vid.js';
import { audio, ui } from './osnova.js';
import { S } from './sostoyanie.js';
import { setToast } from './ekran.js';

const d = sozdat();
const ochered = [];

export const dostizheniyaSostoyanie = () => d;

/* После каждого кадра мира (в конце drainEvents): разобрать, показать. */
export function dostizheniyaKadr() {
  /* «Комната»: достижения заморожены до показа (решение 21.11), в первую минуту
     там одна цепочка, а не тосты поверх неё (разбор Fable 27.11). */
  if (!S.world || !S.level || S.level.laboratoriya || S.level.komnata) return;
  for (const id of kadr(d, S.world)) ochered.push(id);
  if (!ochered.length) return;
  const t = tost(PO_ID[ochered.shift()]);
  setToast(`${t.kicker} · ${t.name}`, 2.6, 'dostizhenie');
  pometitKnigu(true);
  audio.sfx('pickup');
  if (navigator.vibrate) {
    try { navigator.vibrate([20, 40, 20]); } catch (error) { /* браузер против */ }
  }
}

/* Точка «новое в книге» на КНИГЕ, ПАУЗЕ и кнопке книги в паузе
   (style.css, [data-novoe="1"]). Снимает её открытие книги (kniga.js). */
export function pometitKnigu(est) {
  for (const id of ['tomeOpen', 'pauzaOpen', 'veilKniga']) {
    const b = typeof document !== 'undefined' ? document.getElementById(id) : null;
    if (b) b.dataset.novoe = est ? '1' : '0';
  }
}

/* Страница книги: список и счёт для шапки. */
export function dostizheniyaStranica() {
  if (ui.tomeDostizheniya) ui.tomeDostizheniya.innerHTML = stranica(d);
  return schet(d);
}
