/*
 * КОД КОМНАТЫ, ВЕРСИЯ 7 — жители из редактора (06.10, шаг 2).
 * =========================================================
 * Пишется после названия и задания, только если в флагах этажа поднят бит
 * 16 («есть жители»). Коды седьмой версии, сделанные до жителей, этот бит
 * не несут — и читаются ровно как раньше: хвост на них не читается.
 *
 *   жителей        7   0..127
 *   житель:
 *     кто          7   номер сущности (житель, ENTITY.CIVIL)
 *     имя        6+8n  UTF-8, до 63 байт
 *     гильдия      2   GILDII_KOD: нет · Шептуны · Монтёры · Сбыт (с 27.10)
 *     реплик       3   0..5, каждая 8+8n (UTF-8, до 255 байт)
 *     точек дня    2   0..3, каждая X 6 · Y 6 · стоять 5 (сек, 0..31)
 *     шаблон       3   SHABLONY_KOD (0 — без задания); если есть:
 *       цель      12   X 6 · Y 6
 *       вещь      12   X 6 · Y 6 — только у «отнеси»
 *       награда    2   NAGRADY_KOD; стихия — 3 (номер в ELEMENT_BITS),
 *                      монеты — 5 (1..31), ключ — X 6 · Y 6 двери
 *
 * Чего не влезло, то не режется молча, а роняет encode с объяснением
 * (п.7р): редактор ловит ошибку и пишет её словами.
 */

import { ELEMENT_BITS } from './format.js';
import { ENTITY } from './plitki.js';

/* Порядок гильдий, шаблонов заданий и наград в коде — навсегда, как номера
   клеток. Смысл каждого — src/zhiteli/shablony.js (оттуда и импорт). */
export const GILDII_KOD = ['', 'shepty', 'montery', 'sbyt'];
export const SHABLONY_KOD = ['', 'strazh', 'zazhech', 'pogasit', 'szhech', 'otnesi', 'skhodi'];
export const NAGRADY_KOD = ['', 'stihiya', 'monety', 'klyuch'];

export const FLAG_ZHITELI = 16;
const LIMIT = { zhiteli: 127, imya: 63, repliki: 5, replika: 255, tochki: 3, stoyat: 31, monety: 31 };

function utf8(text) {
  return Array.from(new TextEncoder().encode(String(text || '')));
}

function pisatTekst(bits, text, width, limit, what) {
  const bytes = utf8(text);
  if (bytes.length > limit) throw new Error(`${what} длиннее ${limit} байт (${bytes.length}) — сократи`);
  bits.write(bytes.length, width);
  for (const b of bytes) bits.write(b, 8);
}

function chitatTekst(bits, width) {
  const n = bits.read(width);
  const bytes = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) bytes[i] = bits.read(8);
  return new TextDecoder().decode(bytes);
}

const tochka = (bits, p, what) => {
  if (!Array.isArray(p) || !(p[0] >= 0 && p[0] < 64 && p[1] >= 0 && p[1] < 64)) throw new Error(`${what}: нет клетки или она за краем карты`);
  bits.write(p[0], 6);
  bits.write(p[1], 6);
};

export const estZhiteli = (level) => Boolean(level.zhiteli && Object.keys(level.zhiteli).length);

export function pisatZhiteley(bits, level) {
  const spisok = Object.entries(level.zhiteli || {});
  if (spisok.length > LIMIT.zhiteli) throw new Error(`жителей ${spisok.length}, код несёт до ${LIMIT.zhiteli}`);
  bits.write(spisok.length, 7);
  for (const [key, z] of spisok) {
    const [x, y] = key.split(',').map(Number);
    const kto = level.entities.findIndex((e) => e.x === x && e.y === y && e.type === ENTITY.CIVIL);
    const kak = `житель «${z.imya || key}»`;
    if (kto < 0) throw new Error(`${kak}: в клетке ${key} нет жителя — код его не унесёт`);
    if (kto > 127) throw new Error(`${kak} стоит дальше 127-й сущности`);
    bits.write(kto, 7);
    pisatTekst(bits, z.imya, 6, LIMIT.imya, `имя жителя «${z.imya}»`);
    bits.write(Math.max(0, GILDII_KOD.indexOf(z.gildiya || '')), 2);
    const repliki = (z.repliki || []).filter((r) => String(r).trim());
    if (repliki.length > LIMIT.repliki) throw new Error(`${kak}: реплик ${repliki.length}, код несёт до ${LIMIT.repliki}`);
    bits.write(repliki.length, 3);
    for (const r of repliki) pisatTekst(bits, r, 8, LIMIT.replika, `${kak}: реплика`);
    const tochki = z.rasporyadok || [];
    if (tochki.length > LIMIT.tochki) throw new Error(`${kak}: точек дня ${tochki.length}, код несёт до ${LIMIT.tochki}`);
    bits.write(tochki.length, 2);
    for (const p of tochki) {
      tochka(bits, [p.x, p.y], `${kak}: точка дня`);
      bits.write(Math.max(0, Math.min(LIMIT.stoyat, Math.round(p.stoyat ?? 6))), 5);
    }
    const zad = z.zadanie;
    const sh = zad ? SHABLONY_KOD.indexOf(zad.shablon) : 0;
    if (zad && zad.shablon && sh < 0) throw new Error(`${kak}: задание «${zad.shablon}» код не знает`);
    bits.write(Math.max(0, sh), 3);
    if (sh <= 0) continue;
    tochka(bits, zad.cel, `${kak}: цель задания`);
    if (zad.shablon === 'otnesi') tochka(bits, zad.predmet, `${kak}: что нести`);
    const n = zad.nagrada || {};
    const vid = Math.max(0, NAGRADY_KOD.indexOf(n.vid || ''));
    bits.write(vid, 2);
    if (n.vid === 'stihiya') {
      const i = ELEMENT_BITS.indexOf(n.stihiya);
      if (i < 0) throw new Error(`${kak}: стихии «${n.stihiya}» нет`);
      bits.write(i, 3);
    }
    if (n.vid === 'monety') {
      const k = Math.round(n.monety || 1);
      if (k < 1 || k > LIMIT.monety) throw new Error(`${kak}: монет ${k}, код несёт 1..${LIMIT.monety}`);
      bits.write(k, 5);
    }
    if (n.vid === 'klyuch') tochka(bits, n.dver, `${kak}: дверь для ключа`);
  }
}

export function chitatZhiteley(bits, out) {
  const n = bits.read(7);
  const zhiteli = {};
  const kl = () => [bits.read(6), bits.read(6)];
  for (let i = 0; i < n; i += 1) {
    const e = out.entities[bits.read(7)];
    if (!e || e.type !== ENTITY.CIVIL) throw new Error('код повреждён — житель у несуществующей сущности');
    const z = { imya: chitatTekst(bits, 6), gildiya: GILDII_KOD[bits.read(2)] || '' };
    const r = bits.read(3);
    z.repliki = [];
    for (let k = 0; k < r; k += 1) z.repliki.push(chitatTekst(bits, 8));
    const t = bits.read(2);
    z.rasporyadok = [];
    for (let k = 0; k < t; k += 1) {
      const [x, y] = kl();
      z.rasporyadok.push({ x, y, stoyat: bits.read(5) });
    }
    const sh = SHABLONY_KOD[bits.read(3)];
    z.zadanie = null;
    if (sh) {
      const zad = { shablon: sh, cel: kl(), predmet: sh === 'otnesi' ? kl() : null, nagrada: { vid: '' } };
      const vid = NAGRADY_KOD[bits.read(2)] || '';
      zad.nagrada.vid = vid;
      if (vid === 'stihiya') zad.nagrada.stihiya = ELEMENT_BITS[bits.read(3)];
      if (vid === 'monety') zad.nagrada.monety = bits.read(5);
      if (vid === 'klyuch') zad.nagrada.dver = kl();
      z.zadanie = zad;
    }
    zhiteli[`${e.x},${e.y}`] = z;
  }
  out.zhiteli = zhiteli;
}
