/*
 * СТАТУС ГЕРОЯ «ЧИСТ / РОЗЫСК / УБИЙЦА» (27.10, этап 3; разбор —
 * docs/RAZBOR-ULTIMA-ONLINE.md §3.2: «цвета героя на экране нет — игрок не
 * знает, ищут ли его»).
 *
 * Слово Сергея: одна шкала и без окна статов. Поэтому статус — маленький
 * знак (#statusGeroya, index.html), а не новая полоса и не окно: точка
 * цвета известности UO и одно слово. Розыск — с секундами до конца: таймер,
 * которого не видно, — лотерея (docs/KVESTY-KAK-DELAT.md §7, антиузор 10).
 * Пока шкалы героя нет на экране (этап 2, src/glavnoe/nachalo.js), знак
 * стоит сверху сам по себе; есть — переезжает к ней (класс u-shkaly).
 *
 * Мир решает (src/zakon/rozysk.js, statusGeroya), экран только рисует.
 * Только на этаже с законом UO (level.zakonUO, деревня v2).
 */

import { $ } from './osnova.js';
import { S } from './sostoyanie.js';
import { statusGeroya, zakonVkl } from '../zakon/rozysk.js';
/* Звание (этап 7) — в том же знаке: «ЧИСТ · ВОР» (src/glavnoe/vor.js). */
import { znakZvaniya } from './vor.js';
/* Часы деревни (этап 18): часть суток одним словом в том же знаке, после
   статуса — «● ЧИСТ  УТРО» (docs/INTERFEYS-PRAVILA.md: у шкалы, не новой плашкой). */
import { chastDnya, chasSlovami } from '../chasy.js';

export const SLOVO_STATUSA = { chist: 'ЧИСТ', rozysk: 'РОЗЫСК', ubiyca: 'УБИЙЦА' };
export const PODSKAZKA_STATUSA = {
  chist: 'Тебя не ищут',
  rozysk: 'Тебя ищут: стража берёт без предупреждения',
  ubiyca: 'Знают, что на тебе кровь: стража бьёт насмерть, двери закрыты',
};

let el = null;
let bylo = '';
let byloChas = '';

/* Слово части суток: свой <s> перед словом статуса (последним ребёнком знака
   остаётся слово статуса — его пишет statusKadr), на экране — после него. */
function chasKadr(w) {
  const c = chastDnya(w);
  let s = el.querySelector ? el.querySelector('.chas-dnya') : null;
  if (!c) {
    if (s) s.hidden = true;
    return;
  }
  if (!s && typeof document !== 'undefined' && el.lastElementChild && typeof el.insertBefore === 'function') {
    s = document.createElement('s');
    s.className = 'chas-dnya';
    el.insertBefore(s, el.lastElementChild);
  }
  if (!s) return;
  s.hidden = false;
  const k = `${c.id}|${Math.floor((w.time || 0) / 5)}`;
  if (k === byloChas) return;
  byloChas = k;
  s.textContent = c.slovo;
  s.dataset.chast = c.id;
  s.title = `${chasSlovami(w)} — ${c.slovo.toLowerCase()} по часам деревни`;
}

/* Текст знака: слово, у розыска — секунды до конца. */
export function tekstStatusa(world) {
  const s = statusGeroya(world);
  if (s === 'rozysk' && world.zakon && world.zakon.rozysk) {
    const ost = Math.max(0, Math.ceil(world.zakon.rozysk.do - (world.clock || 0)));
    return { s, tekst: `${SLOVO_STATUSA.rozysk} ${ost}` };
  }
  return { s, tekst: SLOVO_STATUSA[s] };
}

/* Кадр экрана (src/glavnoe/kadr.js). */
export function statusKadr() {
  if (!el) el = $('statusGeroya');
  if (!el) return;
  const w = S.world;
  const vidno = Boolean(w && zakonVkl(w));
  if (el.hidden === vidno) el.hidden = !vidno;
  if (!vidno) return;
  chasKadr(w);
  /* Шкала героя (src/glavnoe/nachalo.js, #nachaloShkala) есть — знак встаёт
     сразу под неё, в ту же панель задачи: «у шкалы», а не отдельно сверху. */
  const shk = $('nachaloShkala');
  const panel = $('operationHud');
  if (shk && shk.parentNode && el.previousElementSibling !== shk && typeof shk.after === 'function') {
    shk.after(el);
    el.classList.add('u-shkaly');
  } else if (!shk && panel && el.parentNode !== panel && typeof panel.appendChild === 'function') {
    /* Шкалы ещё нет — в ту же панель задачи, куда она встанет. */
    panel.appendChild(el);
    el.classList.add('u-shkaly');
  }
  const { s } = tekstStatusa(w);
  const tekst = tekstStatusa(w).tekst + znakZvaniya(w);
  const klyuch = `${s}|${tekst}`;
  if (klyuch === bylo) return;
  bylo = klyuch;
  el.dataset.status = s;
  el.title = PODSKAZKA_STATUSA[s];
  const b = el.lastElementChild;
  if (b) b.textContent = tekst;
  else el.textContent = tekst;
}
