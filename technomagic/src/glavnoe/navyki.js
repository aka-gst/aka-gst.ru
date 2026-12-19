/*
 * ТЕХНОМАГИЯ — навыки на экране (06.10): вкладка «НАВЫКИ» в книге, тост роста,
 * сохранение в память деревни. Правила — src/navyki/ (без DOM).
 *
 *   ТОСТ      «ОГОНЬ +1 (37)» при пересечении целого, не чаще раза в 5 с, тихо
 *             (setToast звука не даёт). Шутка карманника — при неудаче.
 *   ВКЛАДКА   в книге рядом с «КНИГА»: 16 строк по группам МАГИЯ / ЛОВКОСТЬ /
 *             СИЛА И ЗНАНИЯ — имя, число, полоска, что даёт сотня. Видна только
 *             на этаже с навыками. Остальное содержимое книги не трогается —
 *             прячется стилем по data-vkl (style.css, .tome[data-vkl]).
 *   ПАМЯТЬ    значения пишутся в хранилище деревни не чаще раза в 3 с и при
 *             итоге прохождения; на новом мире — читаются (максимум из двух).
 */

import { ui } from './osnova.js';
import { S } from './sostoyanie.js';
import { setToast } from './ekran.js';
import { NAVYKI, GRUPPY, IMYA, NA_SOTNE, vkl } from '../navyki/model.js';
import { vzyatTost } from '../navyki/rost.js';
import { zagruzitNavyki, sohranitNavyki } from '../navyki/hranenie.js';
import { mysliVidny } from './mysli.js';

export const SHUTKA_KARMANNIKA = 'МАГ ВОРОВАТЬ НЕ УМЕЕТ. В СЛЕДУЮЩИХ ВЕРСИЯХ — ВОР.';

let mir = null;
let zapisanoAt = -Infinity;

/* Каждый кадр деревни (src/glavnoe/derevnya.js, derevnyaKadr). */
export function navykiKadr(store) {
  const w = S.world;
  if (!vkl(w)) return;
  if (mir !== w) {
    zagruzitNavyki(w, store);
    mir = w;
    zapisanoAt = w.clock || 0;
  }
  for (const e of w.events) {
    /* Урок у мастера: что навык умел и что умеет теперь — числом
       (src/navyki/uchitel.js, решение Сергея 27.10, вечер, п.3). */
    if (e.type === 'urok' && e.ok && e.delBylo) { setToast(`УРОК: ${e.delImya} ${e.delBylo} → ${e.delStalo}`.toUpperCase(), 3.2, 'otvet'); continue; }
    if (e.type !== 'karmannik') continue;
    if (e.ok === false) setToast(SHUTKA_KARMANNIKA, 3.2, 'otvet');
    else if (e.ok) setToast(`СТАЩИЛ: ${e.monety} МОНЕТ`, 1.6, 'otvet');
    else if (e.pusto) setToast('У НЕГО УЖЕ ПУСТО', 1.4, 'otvet');
  }
  const text = vzyatTost(w, IMYA);
  if (text) setToast(text, 1.6);
  if (w.navyki.gryaz && (w.clock || 0) - zapisanoAt >= 3) {
    sohranitNavyki(w, store);
    zapisanoAt = w.clock || 0;
  }
}

/* Итог прохождения: записать сразу. */
export function navykiItog(store) {
  if (vkl(S.world)) sohranitNavyki(S.world, store);
}

const bar = (v) => `<span class="nav-bar"><i style="width:${Math.max(0, Math.min(100, v)).toFixed(1)}%"></i></span>`;

export function renderNavyki() {
  const el = document.getElementById('tomeNavyki');
  const tabs = document.getElementById('tomeVkladki');
  if (!el || !tabs) return;
  const on = vkl(S.world);
  /* Вкладки видны, если есть навыки или мысли (этаж деревни, src/glavnoe/mysli.js). */
  const mysli = mysliVidny(S.world);
  tabs.hidden = !on && !mysli;
  for (const b of tabs.querySelectorAll ? tabs.querySelectorAll('button[data-vkl]') : []) {
    if (b.dataset.vkl === 'navyki') b.hidden = !on;
    if (b.dataset.vkl === 'mysli') b.hidden = !mysli;
  }
  if (!on) { if (ui.tome.dataset.vkl !== 'mysli' || !mysli) pokazatVkladku('kniga'); el.innerHTML = ''; return; }
  const zn = S.world.navyki.zn;
  el.innerHTML = Object.entries(GRUPPY).map(([g, imya]) => (
    `<h3 class="tome-title">${imya}</h3><ul class="tome-list nav-spisok">`
    + NAVYKI.filter((n) => n.gruppa === g).map((n) => {
      const v = zn[n.id] || 0;
      const nota = n.poka ? 'пока не пригодилось' : (n.chem ? `растёт: ${n.chem}` : '');
      return `<li data-known="${v > 0 ? 1 : 0}"><b class="tome-sign">${n.imya}</b> `
        + `<span class="nav-chislo">${Math.floor(v)}</span>${bar(v)}`
        + `<br><span class="tome-note">${nota}${n.poka ? '' : ` · на 100: ${NA_SOTNE[n.id]}`}</span></li>`;
    }).join('')
    + '</ul>'
  )).join('');
}

export function pokazatVkladku(vkl2) {
  ui.tome.dataset.vkl = vkl2;
  for (const b of ui.tome.querySelectorAll('[data-vkl]')) b.setAttribute('aria-pressed', b.dataset.vkl === vkl2 ? 'true' : 'false');
}

ui.tome.addEventListener('click', (event) => {
  const b = event.target.closest && event.target.closest('button[data-vkl]');
  if (!b) return;
  renderNavyki();
  pokazatVkladku(b.dataset.vkl);
});
