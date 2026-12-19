/*
 * ДОСКА ОБЪЯВЛЕНИЙ — КОНТРАКТЫ НА ЭКРАНЕ (этап 19, 27.10). Мир решает
 * (src/kvesty/kontrakt-doska.js), экран показывает:
 *
 *   КНОПКА   «ДОСКА: КОНТРАКТ» над рядом стихий — только пока герой стоит у
 *            доски «Облмагсбыта» на площади (world.novye.doska.ryadom).
 *            Подсказка механики — src/mehaniki.js, id 'kontrakt'.
 *   ОКНО     две части. «ПОВЕСИТЬ»: цель (вещь или житель и что с ней),
 *            способ (только те, что эту цель берут), условия (без крови,
 *            тихо, срок) → код ЗКЗ-… и «КОПИРОВАТЬ»: отдать другу.
 *            «ВВЕСТИ КОД»: код друга — контракт в мир и взят (журнал); код
 *            итога ИТГ-… — как друг сыграл твой контракт.
 *            Пока окно открыто, мир стоит (как книга: S.tomeVisible).
 *   ИТОГ     событие kontrakt-itog: строка «КАК ЗАДУМАНО · 1:42» или
 *            «ИНАЧЕ: …», код итога — в окне доски, отдать автору по желанию.
 * В счётчик — только «повесил / принял / отказ и почему» числами (свод п.30):
 * ни знака кода.
 */

import { pulse } from '../pulse.js';
import { S } from './sostoyanie.js';
import { setToast } from './ekran.js';
import { CELI, SPOSOBY, SLOVA_SPOSOBA, opisanieCeli, sposobyDlya, mozhnoLi, minSek } from '../kvesty/kontrakt.js';
import { povesit, prinyat, itog, OTKAZ } from '../kvesty/kontrakt-doska.js';
import { SROKI } from '../kvesty/generator-chasti.js';

const CSS = `
.doska-knopka{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(132px + env(safe-area-inset-bottom));z-index:30;
  min-height:44px;padding:0 16px;border:1px solid #ffd27a99;background:#1a1408e6;color:#ffd27a;
  font:800 12px ui-monospace,Menlo,monospace;letter-spacing:.12em;cursor:pointer}
.doska-knopka[hidden]{display:none}
.doska{position:fixed;inset:0;z-index:40;display:grid;place-items:center;padding:12px 16px;background:#030806d9;overflow:auto}
.doska[hidden]{display:none}
.doska .dk{width:min(560px,100%);display:grid;gap:10px;padding:16px;border:1px solid #ffd27a66;
  background:#120f07;color:#f3e6c4;font:13px/1.4 ui-monospace,Menlo,monospace;max-height:calc(100vh - 24px);overflow:auto;box-sizing:border-box}
.doska .dk-z{font-weight:800;letter-spacing:.14em;color:#ffd27a;font-size:12px}
.doska .dk-r{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.doska label{display:grid;gap:4px;font-size:11px;letter-spacing:.08em;color:#cdb98a}
.doska select,.doska input[type=text]{min-height:44px;padding:6px 8px;border:1px solid #ffd27a88;background:#070502;color:#fff;
  font:700 14px ui-monospace,Menlo,monospace;width:100%;box-sizing:border-box}
.doska input[type=text]{text-transform:uppercase;letter-spacing:.08em}
.doska .dk-g{display:flex;gap:14px;flex-wrap:wrap}
.doska .dk-g label{display:flex;align-items:center;gap:6px;min-height:44px;font-size:12px;color:#f3e6c4}
.doska input[type=checkbox]{width:22px;height:22px}
.doska button{min-height:44px;border:1px solid #ffd27a88;background:#2a200c;color:#fff4d6;
  font:800 12px ui-monospace,Menlo,monospace;letter-spacing:.1em;cursor:pointer}
.doska .dk-kod{font:800 22px ui-monospace,Menlo,monospace;letter-spacing:.1em;color:#fff;text-align:center;padding:6px;border:1px dashed #ffd27a88;user-select:all}
.doska .dk-kod:empty{display:none}
.doska .dk-otvet{min-height:1.4em;color:#ffd27a}
.doska .dk-otvet[data-ok="1"]{color:#a8ff9e}
.doska hr{border:0;border-top:1px solid #ffd27a33;margin:2px 0}
@media (max-height:520px){.doska .dk{gap:6px;padding:10px}.doska .dk-kod{font-size:18px}}
`;

let okno = null;
let knopka = null;
const ui = {};
export const DOSKA_SOST = { otkryto: false, kod: null, otvet: null, itogKod: null };

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function sozdat() {
  if (okno || typeof document === 'undefined') return;
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.appendChild(st);
  knopka = el('button', 'doska-knopka', 'ДОСКА: КОНТРАКТ');
  knopka.type = 'button';
  knopka.hidden = true;
  knopka.addEventListener('click', () => otkryt());
  okno = el('section', 'doska');
  okno.hidden = true;
  okno.setAttribute('role', 'dialog');
  okno.setAttribute('aria-label', 'Доска объявлений: контракт');
  const dk = el('div', 'dk');
  ui.cel = el('select');
  ui.sposob = el('select');
  ui.krov = el('input'); ui.krov.type = 'checkbox';
  ui.tiho = el('input'); ui.tiho.type = 'checkbox';
  ui.za = el('select');
  for (const n of [0, ...SROKI]) { const o = el('option', '', n ? `за ${minSek(n)}` : 'без срока'); o.value = String(n); ui.za.append(o); }
  ui.cel.addEventListener('change', () => zapolnitSposoby());
  ui.povesit = el('button', '', 'ПОВЕСИТЬ ОБЪЯВЛЕНИЕ');
  ui.povesit.type = 'button';
  ui.povesit.addEventListener('click', () => naPovesit());
  ui.kod = el('div', 'dk-kod', '');
  ui.kopir = el('button', '', 'КОПИРОВАТЬ КОД');
  ui.kopir.type = 'button';
  ui.kopir.hidden = true;
  ui.kopir.addEventListener('click', () => kopirovat());
  ui.vvod = el('input');
  ui.vvod.type = 'text';
  ui.vvod.placeholder = 'ЗКЗ-… или ИТГ-…';
  ui.vvod.setAttribute('autocomplete', 'off');
  ui.vvod.setAttribute('spellcheck', 'false');
  ui.vvod.addEventListener('keydown', (e) => { if (e.key === 'Enter') naPrinyat(); if (e.key === 'Escape') zakryt(); e.stopPropagation(); });
  ui.prinyat = el('button', '', 'ПРИНЯТЬ');
  ui.prinyat.type = 'button';
  ui.prinyat.addEventListener('click', () => naPrinyat());
  ui.otvet = el('p', 'dk-otvet', '');
  ui.zakryt = el('button', '', 'ОТОЙТИ ОТ ДОСКИ');
  ui.zakryt.type = 'button';
  ui.zakryt.addEventListener('click', () => zakryt());
  const pole = (podpis, x) => { const l = el('label', '', podpis); l.append(x); return l; };
  const galka = (podpis, x) => { const l = el('label'); l.append(x, el('span', '', podpis)); return l; };
  const g = el('div', 'dk-g');
  g.append(galka('без крови', ui.krov), galka('тихо', ui.tiho));
  const r1 = el('div', 'dk-r');
  r1.append(pole('СПОСОБ', ui.sposob), pole('СРОК', ui.za));
  const r2 = el('div', 'dk-r');
  r2.append(ui.kopir, ui.zakryt);
  const r3 = el('div', 'dk-r');
  r3.append(ui.vvod, ui.prinyat);
  dk.append(el('span', 'dk-z', 'ДОСКА «ОБЛМАГСБЫТА» · КОНТРАКТ'),
    el('p', '', 'Задумай дело: цель, способ, условия. Код отдай другу — он сыграет его в своей деревне'),
    pole('ЦЕЛЬ', ui.cel), r1, g, ui.povesit, ui.kod, el('hr'),
    el('span', 'dk-z', 'ВВЕСТИ КОД ДРУГА'), r3, ui.otvet, r2);
  okno.append(dk);
  document.body.append(knopka, okno);
}

function zapolnitCeli() {
  ui.cel.textContent = '';
  for (const c of CELI) {
    const o = el('option', '', opisanieCeli(c));
    o.value = c;
    /* Чего в этой деревне нет — видно, но выбрать нельзя. */
    if (S.world && !mozhnoLi({ cel: c, sposob: 'lyuboy' }, S.world.level).ok) { o.disabled = true; o.textContent += ' (не здесь)'; }
    ui.cel.append(o);
  }
  const pervaya = [...ui.cel.options].find((o) => !o.disabled);
  if (pervaya) ui.cel.value = pervaya.value;
  zapolnitSposoby();
}

function zapolnitSposoby() {
  ui.sposob.textContent = '';
  for (const s of sposobyDlya(ui.cel.value)) { const o = el('option', '', SLOVA_SPOSOBA[s]); o.value = s; ui.sposob.append(o); }
}

function skazat(text, ok = false) {
  ui.otvet.textContent = text;
  ui.otvet.dataset.ok = ok ? '1' : '0';
  DOSKA_SOST.otvet = text;
}

export function otkryt() {
  sozdat();
  if (!okno || !S.world) return;
  zapolnitCeli();
  ui.kod.textContent = DOSKA_SOST.itogKod || '';
  ui.kopir.hidden = !DOSKA_SOST.itogKod;
  skazat(DOSKA_SOST.itogKod ? 'Код итога — отдай автору контракта, если хочешь' : '');
  okno.hidden = false;
  DOSKA_SOST.otkryto = true;
  /* Мир стоит, пока окно открыто (как книга; Escape закрывает обоих). */
  S.tomeVisible = true;
}

export function zakryt() {
  if (okno) okno.hidden = true;
  if (DOSKA_SOST.otkryto) S.tomeVisible = false;
  DOSKA_SOST.otkryto = false;
}

function naPovesit() {
  const k = { cel: ui.cel.value, sposob: ui.sposob.value, krov: ui.krov.checked ? 1 : 0, tiho: ui.tiho.checked ? 1 : 0, za: Number(ui.za.value) || null };
  const r = povesit(S.world, k);
  if (!r.ok) { skazat(OTKAZ[r.pochemu] || OTKAZ.summa); return; }
  ui.kod.textContent = r.kod;
  ui.kopir.hidden = false;
  DOSKA_SOST.kod = r.kod;
  skazat(`${r.opisanie}. Отдай код другу`, true);
  pulse('kontrakt', { povesil: 1, cel: CELI.indexOf(k.cel), sposob: SPOSOBY.indexOf(k.sposob) });
}

function kopirovat() {
  const t = ui.kod.textContent;
  try { navigator.clipboard.writeText(t).then(() => skazat('Код скопирован', true), () => skazat('Выдели код и скопируй руками')); }
  catch (e) { skazat('Выдели код и скопируй руками'); }
}

function naPrinyat() {
  const r = prinyat(S.world, ui.vvod.value);
  if (!r.ok) {
    skazat(OTKAZ[r.pochemu] || OTKAZ.summa);
    pulse('kontrakt', { prinyal: 0, pochemu: Object.keys(OTKAZ).indexOf(r.pochemu) });
    return;
  }
  if (r.vid === 'itog') {
    skazat(`Твой контракт сыгран: ${r.kak === 'kak-zadumano' ? 'как задумано' : 'иначе'} · ${minSek(r.sek)}`, true);
    pulse('kontrakt', { itog: r.kak === 'kak-zadumano' ? 1 : 0 });
    return;
  }
  skazat(`${r.opisanie}. Взято — время пошло`, true);
  pulse('kontrakt', { prinyal: 1 });
  setToast(`${r.opisanie} · ВЗЯТО`, 3, 'zapiska');
  setTimeout(() => zakryt(), 1200);
}

/* Кнопка — над самым верхним рядом управления (стихии, ПУСК, удар), не поверх
   него: на телефоне ряды стоят в два этажа (кадр 390×844, 27.10). */
const RYADY = ['btn-fire', 'btn-water', 'btn-wind', 'btn-earth', 'btn-bolt', 'btnAttack'];
function postavitKnopku() {
  let verh = innerHeight;
  for (const id of RYADY) {
    const e = document.getElementById(id);
    if (!e || e.hidden) continue;
    const r = e.getBoundingClientRect();
    if (r.height && r.top < verh) verh = r.top;
  }
  const niz = Math.max(16, innerHeight - verh + 10);
  knopka.style.bottom = `${niz}px`;
}

/* Кадр деревни: кнопка у доски, итог контракта, Escape закрыл книгу — и окно. */
export function kontraktKadr() {
  const w = S.world;
  if (!w) return;
  sozdat();
  if (DOSKA_SOST.otkryto && !S.tomeVisible) zakryt();
  const ryadom = Boolean(w.novye && w.novye.doska && w.novye.doska.ryadom) && S.scene === 'play';
  if (knopka) {
    knopka.hidden = !ryadom || DOSKA_SOST.otkryto;
    if (!knopka.hidden) postavitKnopku();
  }
  for (const e of w.events) {
    if (e.type !== 'kontrakt-itog') continue;
    const r = itog(w, e);
    if (!r) continue;
    DOSKA_SOST.itogKod = r.kod;
    const tekst = r.kak === 'kak-zadumano' ? `КОНТРАКТ: КАК ЗАДУМАНО · ${r.vremya}` : `КОНТРАКТ: ИНАЧЕ — ${r.slova.join(', ')} · ${r.vremya}`;
    setToast(tekst.toUpperCase(), 5, 'zapiska');
    pulse('kontrakt', { vypolnen: r.kak === 'kak-zadumano' ? 1 : 0, sek: Math.round(r.sek) });
  }
}
