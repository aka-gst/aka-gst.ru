/*
 * МЫСЛИ — МОДЕЛЬ КАРТЫ (этап 10, 27.10; без DOM — рисует src/mysli/svg.js,
 * показывает src/glavnoe/mysli.js). Дневник как карта мыслей, как «Мысли» в
 * Pathologic 2 (docs/RAZBOR-ARHIVA-SERGEYA-2026-10-27.md §5).
 *
 * Вход — записная книжка героя (world.knizhka, src/kvesty/knizhka.js): улики
 * uliki[id] = { nit, svyaz, status, prohod, otkuda }. Книжка переживает
 * прохождения, поэтому карта тоже.
 *
 *   uzly    найденные улики: место и знак (src/mysli/raskladka.js), статус
 *           'est' или 'ne-sbudetsya' (квест провален), proshloe — найдена в
 *           прошлом прохождении (знак прохождения на пузыре)
 *   linii   связи: обе улики найдены — сплошная ('est'; если одна «не
 *           сбудется» — 'tusk'); найдена одна — пунктир ('punktir') в пустой
 *           кружок второй: «ещё не знаю» (b: null — имя второй не отдаётся).
 *           У каждой линии — концы x1 y1 x2 y2
 *   pustye  пустые кружки на месте ненайденных, к которым ведёт пунктир.
 *           Ни текста, ни знака: незнание — пустое место, а не подсказка
 *
 * Связи — из данных квестов (все варианты прохождений) и из самой книжки:
 * связь видна с обеих сторон, кто бы её ни записал.
 *
 * Поломки для проверки (tests/mysli.mjs): MYSLI.polomka = 'bez-punktira' —
 * пунктиров нет; 'bez-proshlogo' — знака прохождения нет.
 */

import { VSE_KVESTY } from '../kvesty/vse.js';
import { kvestDlya } from '../kvesty/dannye.js';
import { WHY_FAILED } from '../zhiteli-vid.js';
import { MESTA, NITI_KARTY, PODVAL } from './raskladka.js';
import { tekstMysli, PODPISI } from './stroki.js';

export const MYSLI = { polomka: null };
const NITI = Object.keys(NITI_KARTY);
const preduprezhdeno = new Set();

/* Все варианты квеста: основа и prohod[n]. */
const varianty = (kv) => [kv, ...Object.keys(kv.prohod || {}).map((n) => kvestDlya(kv, Number(n)))];

/* Улики из данных квестов: id → { nit, svyaz: Set, kvesty: Set } (исходы и провалы, все прохождения). */
export function ulikiKvestov(spisok = VSE_KVESTY) {
  const out = new Map();
  for (const kv of spisok) {
    for (const v of varianty(kv)) {
      const vse = [...(v.ishody || []).flatMap((i) => i.uliki || []), ...(v.proval || []).flatMap((p) => p.uliki || [])];
      for (const u of vse) {
        if (!u || !u.id) continue;
        if (!out.has(u.id)) out.set(u.id, { nit: u.nit, svyaz: new Set(), kvesty: new Set() });
        const r = out.get(u.id);
        r.kvesty.add(kv.id);
        for (const s of u.svyaz || []) r.svyaz.add(s);
      }
    }
  }
  return out;
}

const para = (a, b) => (a < b ? `${a}~${b}` : `${b}~${a}`);

/* Связи без направления: из квестов и из книжки. */
export function svyazi(uliki = {}, spisok = VSE_KVESTY) {
  const pary = new Set();
  for (const [id, r] of ulikiKvestov(spisok)) for (const s of r.svyaz) if (s !== id) pary.add(para(id, s));
  for (const [id, u] of Object.entries(uliki)) for (const s of (u && u.svyaz) || []) if (s !== id) pary.add(para(id, s));
  return [...pary].sort().map((p) => p.split('~'));
}

/* Карта по книжке. prohod — текущее прохождение (знак у найденных раньше). */
export function kartaMysley(knizhka, { prohod = 1, spisok = VSE_KVESTY } = {}) {
  const uliki = (knizhka && knizhka.uliki) || {};
  const uzly = [];
  const est = {};
  for (const [id, u] of Object.entries(uliki)) {
    const m = MESTA[id];
    if (!m || !u || !NITI.includes(u.nit)) {
      /* Наша ошибка данных: у улики нет места на карте — громко, один раз (свод 7р). */
      if (!preduprezhdeno.has(id)) { preduprezhdeno.add(id); console.warn(`мысли: улике «${id}» нет места на карте (src/mysli/raskladka.js)`); }
      continue;
    }
    const proshloe = MYSLI.polomka !== 'bez-proshlogo' && (Number(u.prohod) || 1) < prohod;
    const uzel = { id, nit: u.nit, x: m.x, y: m.y, znak: m.znak, status: u.status === 'ne-sbudetsya' ? 'ne-sbudetsya' : 'est', prohod: Number(u.prohod) || 1, proshloe, otkuda: u.otkuda || null };
    uzly.push(uzel);
    est[id] = uzel;
  }
  const linii = [];
  const pustye = new Map();
  for (const [a, b] of svyazi(uliki, spisok)) {
    const A = est[a];
    const B = est[b];
    if (A && B) linii.push({ a, b, vid: A.status === 'ne-sbudetsya' || B.status === 'ne-sbudetsya' ? 'tusk' : 'est', x1: A.x, y1: A.y, x2: B.x, y2: B.y });
    else if (A || B) {
      if (MYSLI.polomka === 'bez-punktira') continue;
      const [znayu, net] = A ? [a, b] : [b, a];
      const m = MESTA[net];
      if (!m) continue;
      const Z = est[znayu];
      linii.push({ a: znayu, b: null, vid: 'punktir', x1: Z.x, y1: Z.y, x2: m.x, y2: m.y });
      if (!pustye.has(net)) pustye.set(net, { x: m.x, y: m.y });
    }
  }
  return { uzly, linii, pustye: [...pustye.values()], niti: NITI_KARTY, podval: PODVAL, pusto: uzly.length === 0, prohod };
}

/* Строка внизу книги по касанию: что, откуда, в каком прохождении. */
export function opisanie(uzel, spisok = VSE_KVESTY) {
  if (!uzel) return '';
  const kv = uzel.otkuda && uzel.otkuda.kvest ? spisok.find((k) => k.id === uzel.otkuda.kvest) : null;
  const chasti = [tekstMysli(uzel.id) || '…'];
  if (kv && kv.imya) chasti.push(kv.imya);
  chasti.push(uzel.proshloe ? PODPISI.proshloe(uzel.prohod) : PODPISI.etot);
  if (uzel.status === 'ne-sbudetsya') {
    const why = uzel.otkuda && WHY_FAILED[uzel.otkuda.proval];
    chasti.push(`${PODPISI.neSbudetsya.toUpperCase()}${why ? `: ${why}` : ''}`);
  }
  return chasti.join(' · ');
}
