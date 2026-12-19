/*
 * КОД КОНТРАКТА И КОД ИТОГА (этап 19, 27.10). Та же механика, что номер
 * договора финала (src/final/klyuch.js): поля фиксированной ширины в биты →
 * CRC-16/CCITT → base32 Крокфорда; кириллица-двойник читается как латиница,
 * дефисы и пробелы не важны. Битый код — отказ словами, не падение.
 *
 *   upakovat(polya, znach, pristavka)    → 'ЗКЗ-XXXXX-XX'
 *   raspakovat(stroka, polya, pristavka) → { ok, z } | { ok: false, pochemu }
 *   pochemu: 'znaki' | 'dlina' | 'summa' | 'versiya' | 'dogovor' (это номер
 *   договора, а не контракт) | 'chuzhoy' (другая приставка).
 *
 * В счётчик код не уходит никогда (свод п.30): ни сам код, ни его куски.
 */

import { ABC, crc16, DVOYNIKI } from '../final/klyuch.js';

export const PRISTAVKI = { kontrakt: 'ЗКЗ', itog: 'ИТГ', dogovor: 'ВЧН' };
const LAT = { ЗКЗ: 'ZKZ', ИТГ: 'ITG', ВЧН: 'VCHN' };

const kryshka = (v, bit) => Math.max(0, Math.min((2 ** bit) - 1, Math.floor(Number(v) || 0)));
const bitVsego = (polya) => polya.reduce((s, [, b]) => s + b, 0);
export const znakov = (polya) => Math.ceil((bitVsego(polya) + 16) / 5);

export function upakovat(polya, znach, pristavka) {
  const bity = [];
  for (const [imya, b] of polya) {
    const v = kryshka(znach[imya], b);
    for (let i = b - 1; i >= 0; i -= 1) bity.push((v >> i) & 1);
  }
  const crc = crc16(bity);
  for (let i = 15; i >= 0; i -= 1) bity.push((crc >> i) & 1);
  while (bity.length % 5) bity.push(0);
  let s = '';
  for (let i = 0; i < bity.length; i += 5) s += ABC[(bity[i] << 4) | (bity[i + 1] << 3) | (bity[i + 2] << 2) | (bity[i + 3] << 1) | bity[i + 4]];
  return `${pristavka}-${s.match(/.{1,5}/g).join('-')}`;
}

/* Какая приставка у строки (или null — нет приставки). */
export function pristavkaStroki(stroka) {
  const t = String(stroka || '').toUpperCase().trim();
  for (const [kir, lat] of Object.entries(LAT)) {
    if (t.startsWith(kir) || t.startsWith(lat)) return kir;
  }
  return null;
}

/* Строка человека → знаки кода без приставки (или null). */
export function ochistit(stroka) {
  if (typeof stroka !== 'string') return null;
  let t = stroka.toUpperCase().trim();
  const pr = pristavkaStroki(t);
  if (pr) t = t.slice(t.startsWith(pr) ? pr.length : LAT[pr].length);
  t = [...t].map((c) => DVOYNIKI[c] || c).join('').replace(/[\s\-–—_.]/g, '');
  if (!t || [...t].some((c) => !ABC.includes(c))) return null;
  return t;
}

export function raspakovat(stroka, polya, pristavka, versiya = null) {
  const pr = pristavkaStroki(stroka);
  if (pr === PRISTAVKI.dogovor) return { ok: false, pochemu: 'dogovor' };
  if (pr && pr !== pristavka) return { ok: false, pochemu: 'chuzhoy' };
  const t = ochistit(stroka);
  if (!t) return { ok: false, pochemu: 'znaki' };
  if (t.length !== znakov(polya)) return { ok: false, pochemu: 'dlina' };
  const vsego = bitVsego(polya);
  const bity = [];
  for (const c of t) { const v = ABC.indexOf(c); for (let i = 4; i >= 0; i -= 1) bity.push((v >> i) & 1); }
  const dannye = bity.slice(0, vsego);
  let crc = 0;
  for (let i = 0; i < 16; i += 1) crc = (crc << 1) | bity[vsego + i];
  if (crc16(dannye) !== crc || bity.slice(vsego + 16).some(Boolean)) return { ok: false, pochemu: 'summa' };
  const z = {};
  let at = 0;
  for (const [imya, b] of polya) { let v = 0; for (let i = 0; i < b; i += 1) v = (v << 1) | dannye[at + i]; z[imya] = v; at += b; }
  if (versiya !== null && z.ver !== versiya) return { ok: false, pochemu: 'versiya' };
  return { ok: true, z };
}
