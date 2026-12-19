/*
 * РЕДАКТОР УРОВНЕЙ — вкладка «ЖИТЕЛИ» (DOM). Модель — src/redaktor/zhiteli.js.
 *
 * Путь автора: поставил «Жителя» (вкладка СУЩЕСТВА) → здесь выбрал его
 * (или инструментом «Житель» тапнул по нему на карте) → имя, гильдия,
 * реплики (строка — реплика, до пяти) → «ТОЧКИ ДНЯ НА КАРТЕ» и тапы:
 * утро, день, вечер → задание из шаблона → «ЦЕЛЬ НА КАРТЕ» и тап →
 * награда. Каждая правка — одна запись в отмене.
 */

import { ENTITY, ELEMENT_BITS } from '../level.js';
import {
  zapisZhitelya, pravitZhitelya, sbrositRasporyadok, vybratShablon, vybratNagradu,
  SHABLONY, GILDII, NAGRADY, DEN, MAX_REPLIK, MAX_TOCHEK_DNYA,
} from './zhiteli.js';

const STIHII = { fire: 'ОГОНЬ', water: 'ВОДА', wind: 'ВЕТЕР', earth: 'ЗЕМЛЯ', bolt: 'МОЛНИЯ' };
const REZHIM = {
  den: 'Тапай по карте: утро, день, вечер — куда житель ходит.',
  cel: 'Тапни цель задания на карте.',
  predmet: 'Тапни вещь, которую надо нести (бочка, ящик, копна).',
  dver: 'Тапни дверь, которую откроет ключ.',
};

/* Что сказать в строке состояния при инструменте «Житель». */
export function statusZhitelya(t) {
  if (!t.zhitel) return 'Тапни жителя на карте — потом задай ему всё во вкладке ЖИТЕЛИ.';
  const z = zapisZhitelya(t.st, t.zhitel.x, t.zhitel.y);
  const imya = (z && z.imya) || 'без имени';
  return `Житель «${imya}» (${t.zhitel.x}, ${t.zhitel.y}). ${t.zhitelRezhim ? REZHIM[t.zhitelRezhim] : 'Выбери, что задать, во вкладке ЖИТЕЛИ.'}`;
}

export function risovatZhiteley(pane, { el, btn, pole, t, rezhim }) {
  const s = t.st;
  const zhiteli = s.entities.filter((e) => e.type === ENTITY.CIVIL);
  pane.append(el('div', { class: 'rd-hint', text: 'Житель ставится во вкладке СУЩЕСТВА. Здесь — имя, гильдия, реплики, распорядок дня и задание с наградой.' }));
  if (!zhiteli.length) {
    pane.append(el('div', { class: 'rd-hint', text: 'На карте пока нет ни одного жителя.' }));
    return;
  }
  for (const e of zhiteli) {
    const z = zapisZhitelya(s, e.x, e.y);
    const vybran = t.zhitel && t.zhitel.x === e.x && t.zhitel.y === e.y;
    const podpis = `${(z && z.imya) || 'Житель'} (${e.x}, ${e.y})${z && z.zadanie ? ' · задание' : ''}`;
    pane.append(el('button', { type: 'button', class: 'rd-item', 'aria-pressed': String(Boolean(vybran)),
      on: { click: () => rezhim({ x: e.x, y: e.y }, null) } }, el('span', { class: 'rd-sw round', text: 'ж' }), el('span', { text: podpis })));
  }
  if (!t.zhitel || !zhiteli.some((e) => e.x === t.zhitel.x && e.y === t.zhitel.y)) return;
  const { x, y } = t.zhitel;
  const z = zapisZhitelya(s, x, y) || { imya: '', gildiya: '', repliki: [], rasporyadok: [], zadanie: null };
  const pravka = (fn) => t.pravka((st) => { fn(st); });

  const imya = el('input', { type: 'text', maxlength: 40, value: z.imya || '', placeholder: 'Например: Фёкла' });
  imya.addEventListener('change', () => pravka((st) => pravitZhitelya(st, x, y, { imya: imya.value })));
  const gildii = el('div', { class: 'rd-row' });
  for (const [id, name] of [['', 'НЕТ'], ...Object.entries(GILDII).map(([k, v]) => [k, v.toUpperCase()])]) {
    gildii.append(btn(name, () => pravka((st) => pravitZhitelya(st, x, y, { gildiya: id })), { 'aria-pressed': String((z.gildiya || '') === id) }));
  }
  const repliki = el('textarea', { placeholder: `Реплики: строка — реплика, до ${MAX_REPLIK}. Первый разговор — первая строка.` });
  repliki.value = (z.repliki || []).join('\n');
  repliki.addEventListener('change', () => pravka((st) => pravitZhitelya(st, x, y, { repliki: repliki.value })));

  const tochki = z.rasporyadok || [];
  const den = el('div', { class: 'rd-row' },
    el('span', { class: 'rd-hint', text: tochki.length ? tochki.map((p, i) => `${DEN[i]} (${p.x}, ${p.y})`).join(' → ') : 'Стоит на месте.' }),
    btn('ТОЧКИ ДНЯ НА КАРТЕ', () => rezhim({ x, y }, 'den'), { disabled: tochki.length >= MAX_TOCHEK_DNYA }),
    btn('СБРОСИТЬ', () => pravka((st) => sbrositRasporyadok(st, x, y)), { disabled: !tochki.length }));

  const zad = z.zadanie;
  const shablony = el('div', { class: 'rd-row' });
  shablony.append(btn('БЕЗ ЗАДАНИЯ', () => pravka((st) => vybratShablon(st, x, y, '')), { 'aria-pressed': String(!zad) }));
  for (const [id, sh] of Object.entries(SHABLONY)) {
    shablony.append(btn(sh.imya.toUpperCase(), () => pravka((st) => vybratShablon(st, x, y, id)), { 'aria-pressed': String(Boolean(zad && zad.shablon === id)) }));
  }
  pane.append(
    pole('Имя', imya),
    el('div', { class: 'rd-field' }, el('span', { text: 'Гильдия' }), gildii),
    pole('Реплики', repliki),
    el('div', { class: 'rd-field' }, el('span', { text: 'Распорядок (утро, день, вечер — по кругу)' }), den),
    el('div', { class: 'rd-field' }, el('span', { text: 'Задание' }), shablony),
  );
  if (!zad) return;
  const sh = SHABLONY[zad.shablon];
  const gde = (p) => (p ? `(${p[0]}, ${p[1]})` : 'не указана');
  pane.append(el('div', { class: 'rd-row' },
    el('span', { class: 'rd-hint', text: `Цель — ${sh.cel}: ${gde(zad.cel)}` }),
    btn('ЦЕЛЬ НА КАРТЕ', () => rezhim({ x, y }, 'cel'))));
  if (sh.predmet) {
    pane.append(el('div', { class: 'rd-row' },
      el('span', { class: 'rd-hint', text: `Что нести: ${gde(zad.predmet)}` }),
      btn('ВЕЩЬ НА КАРТЕ', () => rezhim({ x, y }, 'predmet'))));
  }
  const n = zad.nagrada || { vid: '' };
  const nagrady = el('div', { class: 'rd-row' });
  for (const [id, name] of Object.entries(NAGRADY)) {
    nagrady.append(btn(name.toUpperCase(), () => pravka((st) => vybratNagradu(st, x, y, id, id === 'monety' ? n.monety || 3 : n.stihiya)),
      { 'aria-pressed': String((n.vid || '') === id) }));
  }
  pane.append(el('div', { class: 'rd-field' }, el('span', { text: 'Награда (отдаёт житель, когда вернёшься)' }), nagrady));
  if (n.vid === 'stihiya') {
    const row = el('div', { class: 'rd-row' });
    for (const id of ELEMENT_BITS) row.append(btn(STIHII[id], () => pravka((st) => vybratNagradu(st, x, y, 'stihiya', id)), { 'aria-pressed': String(n.stihiya === id) }));
    pane.append(row);
  }
  if (n.vid === 'monety') {
    const k = el('input', { type: 'number', min: 1, max: 31, value: n.monety || 1, 'aria-label': 'Монет' });
    k.addEventListener('change', () => pravka((st) => vybratNagradu(st, x, y, 'monety', k.value)));
    pane.append(pole('Монет (1–31)', k));
  }
  if (n.vid === 'klyuch') {
    pane.append(el('div', { class: 'rd-row' },
      el('span', { class: 'rd-hint', text: `Дверь: ${gde(n.dver)}` }),
      btn('ДВЕРЬ НА КАРТЕ', () => rezhim({ x, y }, 'dver'))));
  }
}
