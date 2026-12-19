/*
 * ПАМЯТЬ МИРА ЦЕЛИКОМ — ОДНОЙ СТРОКОЙ (27.10, основа ключа-договора этапа
 * 17 и прошлых «я» этапа 14; сам ключ здесь не сделан — только «отдал →
 * принял даёт тот же мир», tests/pamyat-reestr.mjs).
 *
 *   otdatPamyat({ store, etazh, world })  → 'TMP1.<base64url>'
 *   prinyatPamyat(stroka, { store, etazh, world }) → { etazh, flagov }
 *
 * В строке три мешка реестра (src/pamyat/reestr.js): «навсегда» из
 * хранилища этажа, «на прохождение» и «на место» из мира (если мир дан).
 * Принять — заменить: мешок «навсегда» этажа пишется целиком (прежний
 * стирается), мешки мира — копией. Флаг без мешка в строке — не
 * принимается (громко): строку могли собрать руками.
 *
 * Только данные игры — ни имён, ни времени устройства (свод п.30): ключ
 * могут отдать другу.
 */

import { meshokFlaga, bezMeshka, flagiMeshka } from './reestr.js';
import { chitatNavsegda, zapisatNavsegda, steretNavsegda, KLYUCHI_NAVSEGDA } from './navsegda.js';

export const PRISTAVKA = 'TMP1.';

const v64 = (tekst) => {
  const b = new TextEncoder().encode(tekst);
  let s = '';
  for (let i = 0; i < b.length; i += 1) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const iz64 = (s) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const b = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) b[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(b);
};

export function otdatPamyat({ store, etazh, world = null }) {
  if (!KLYUCHI_NAVSEGDA[etazh]) throw new Error(`память мира: этажа «${etazh}» нет`);
  const dannye = { e: etazh, n: chitatNavsegda(store, etazh) };
  if (world) {
    dannye.p = flagiMeshka(world, 'prohozhdenie');
    dannye.m = flagiMeshka(world, 'mesto');
  }
  return PRISTAVKA + v64(JSON.stringify(dannye));
}

export function prinyatPamyat(stroka, { store, etazh, world = null }) {
  if (typeof stroka !== 'string' || !stroka.startsWith(PRISTAVKA)) throw new Error('память мира: это не строка памяти');
  const d = JSON.parse(iz64(stroka.slice(PRISTAVKA.length)));
  if (d.e !== etazh) throw new Error(`память мира: строка этажа «${d.e}», а принимает «${etazh}»`);
  const chistye = (flagi, meshok) => Object.fromEntries(Object.entries(flagi || {}).filter(([imya]) => {
    if (meshokFlaga(imya) === meshok) return true;
    bezMeshka(imya, `prinyatPamyat/${meshok}`);
    return false;
  }));
  const n = chistye(d.n, 'navsegda');
  steretNavsegda(store, etazh);
  if (Object.keys(n).length && !zapisatNavsegda(store, etazh, n)) throw new Error('память мира: хранилище не приняло');
  let flagov = Object.keys(n).length;
  if (world) {
    const p = chistye(d.p, 'prohozhdenie');
    if (world.zhiteli) world.zhiteli.flags = { ...p };
    world.mesta = JSON.parse(JSON.stringify(chistye(d.m, 'mesto')));
    flagov += Object.keys(p).length + Object.keys(world.mesta).length;
  }
  return { etazh, flagov };
}
