/*
 * ОКОШКО «ОБЛМАГСБЫТА» — ВХОД ПО НОМЕРУ ДОГОВОРА (этап 17, 27.10; Сергей:
 * вход по ключу разыгрывается миром — удалённый доступ к своей банке, «введите
 * номер договора для восстановления подключения», а не меню).
 *
 * Кнопка — на экране меню прохождений (src/glavnoe/menyu.js), рядом со
 * звуком. Номер — src/final/klyuch.js. Верный номер: если на этом терминале
 * уже есть подключение — спросить (сохранения этой деревни сотрутся, п.29а);
 * потом мир заменяется миром договора, меню собирается заново. Битый —
 * вежливый отказ словами сбыта, игра не падает.
 * В счётчик — только «принят / отказ и почему» (свод п.30): ни знака номера.
 */

import { pulse } from '../pulse.js';
import { chitatNavsegda } from '../pamyat/navsegda.js';
import { razobratKlyuch, prinyatKlyuch } from '../final/klyuch.js';
import { zabytSohraneniya2 } from './derevnya.js';
import { OKNO } from '../final/stroki.js';

const ETAZH = 'derevnya2';

const CSS = `
.menyu-ryad{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.menyu-final{color:#ffd27a;font:800 11px ui-monospace,Menlo,monospace;letter-spacing:.1em}
.dogovor{position:fixed;inset:0;z-index:40;display:grid;place-items:center;padding:16px;background:#030806d9}
.dogovor[hidden]{display:none}
.dogovor .dg{width:min(520px,100%);display:grid;gap:12px;padding:18px;border:1px solid #7ffcff66;
  background:#07130f;color:#cfeee6;font:13px/1.45 ui-monospace,Menlo,monospace}
.dogovor .dg-z{font-weight:800;letter-spacing:.14em;color:#7ffcff;font-size:12px}
.dogovor input{min-height:44px;padding:8px 10px;border:1px solid #7ffcff88;background:#020605;color:#fff;
  font:800 16px ui-monospace,Menlo,monospace;letter-spacing:.08em;text-transform:uppercase;width:100%;box-sizing:border-box}
.dogovor .dg-otvet{min-height:1.4em;color:#ffd27a}
.dogovor .dg-otvet[data-ok="1"]{color:#a8ff9e}
.dogovor .dg-r{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.dogovor button{min-height:44px;border:1px solid #7ffcff88;background:#0b1f1a;color:#e8fffa;
  font:800 12px ui-monospace,Menlo,monospace;letter-spacing:.12em;cursor:pointer}
`;

let okno = null;
const ui = {};
let posle = null;
export const DOGOVOR_SOST = { otvet: null, ok: null, zhdyotZameny: false };

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/* Стиль — сразу при загрузке: ряд «ЗВУК · ДОГОВОР» в меню нужен до окошка. */
let stil = false;
function sozdatStil() {
  if (stil || typeof document === 'undefined' || !document.head) return;
  stil = true;
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.appendChild(st);
}
sozdatStil();

function sozdat() {
  if (okno) return okno;
  sozdatStil();
  okno = el('section', 'dogovor');
  okno.hidden = true;
  okno.setAttribute('role', 'dialog');
  okno.setAttribute('aria-label', OKNO.zagolovok);
  const dg = el('div', 'dg');
  ui.vvod = el('input');
  ui.vvod.type = 'text';
  ui.vvod.setAttribute('autocomplete', 'off');
  ui.vvod.setAttribute('autocapitalize', 'characters');
  ui.vvod.setAttribute('spellcheck', 'false');
  ui.vvod.placeholder = OKNO.primer;
  ui.vvod.addEventListener('keydown', (e) => { if (e.key === 'Enter') podklyuchit(); if (e.key === 'Escape') zakryt(); e.stopPropagation(); });
  ui.otvet = el('p', 'dg-otvet', '');
  ui.da = el('button', '', OKNO.podklyuchit);
  ui.da.type = 'button';
  ui.da.addEventListener('click', () => podklyuchit());
  ui.net = el('button', '', OKNO.otmena);
  ui.net.type = 'button';
  ui.net.addEventListener('click', () => zakryt());
  const r = el('div', 'dg-r');
  r.append(ui.da, ui.net);
  dg.append(el('span', 'dg-z', OKNO.zagolovok), el('p', '', OKNO.priglashenie), ui.vvod, ui.otvet, r);
  okno.append(dg);
  document.body.appendChild(okno);
  return okno;
}

function skazat(text, ok = false) {
  ui.otvet.textContent = text;
  ui.otvet.dataset.ok = ok ? '1' : '0';
  DOGOVOR_SOST.otvet = text;
  DOGOVOR_SOST.ok = ok;
}

/* Открыть окошко. store — хранилище, gotovo() — что сделать после подключения. */
export function otkrytDogovor(store, gotovo) {
  sozdat();
  posle = { store, gotovo };
  ui.vvod.value = '';
  skazat('');
  DOGOVOR_SOST.zhdyotZameny = false;
  ui.da.textContent = OKNO.podklyuchit;
  okno.hidden = false;
  try { ui.vvod.focus(); } catch (error) { /* телефон сам решит */ }
}

export function zakryt() {
  if (okno) okno.hidden = true;
}

/* Нажали ПОДКЛЮЧИТЬ (или ЗАМЕНИТЬ во второй раз). */
export function podklyuchit(tekst = null) {
  if (tekst !== null) ui.vvod.value = tekst;
  const { store, gotovo } = posle || {};
  const r = razobratKlyuch(ui.vvod.value);
  if (!r.ok) {
    skazat(OKNO.otkaz[r.pochemu] || OKNO.otkaz.summa);
    DOGOVOR_SOST.zhdyotZameny = false;
    ui.da.textContent = OKNO.podklyuchit;
    pulse('dogovor', { ok: 0, pochemu: r.pochemu });
    return false;
  }
  if (!store) { skazat(OKNO.otkaz.hranilishche); return false; }
  const est = Object.keys(chitatNavsegda(store, ETAZH)).length > 0;
  if (est && !DOGOVOR_SOST.zhdyotZameny) {
    DOGOVOR_SOST.zhdyotZameny = true;
    skazat(OKNO.zamena);
    ui.da.textContent = OKNO.zamenit;
    return false;
  }
  const p = prinyatKlyuch(ui.vvod.value, store);
  if (!p.ok) { skazat(OKNO.otkaz[p.pochemu] || OKNO.otkaz.summa); return false; }
  /* Сохранения этой деревни — от другого мира: стереть. */
  zabytSohraneniya2();
  DOGOVOR_SOST.zhdyotZameny = false;
  skazat(OKNO.ok, true);
  pulse('dogovor', { ok: 1, prohod: p.prohod });
  setTimeout(() => { zakryt(); if (gotovo) gotovo(p); }, 900);
  return true;
}
