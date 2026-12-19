/*
 * ПРОШЛЫЕ «Я» — ЗАПИСЬ ПРОХОЖДЕНИЯ (этап 14, 27.10; канон — docs/MIR.md,
 * «Прошлые „я“», docs/SYUZHET.md §10: на 2-м прохождении по деревне ходит
 * призрак героя из 1-го и повторяет то, что тот делал; на 3-м — оба).
 *
 * Свою запись, а не журнал теста (src/zhurnal.js): журнал пишет всё для
 * разбора и уходит человеку файлом, а призраку нужно два ряда — путь и
 * дела, — и они обязаны пережить «отдал/принял строкой» (src/pamyat/
 * stroka.js, основа ключа-договора этапа 17). Журнал при этом не трогается.
 *
 *   ПУТЬ  точка раз в SHAG с часов мира (world.time — идут только в игре:
 *         пауза и книга точек не плодят). Пишется сразу строкой: на точку
 *         три знака — сдвиг по x и y в четвертях клетки (−31…+31, знак из
 *         64) и высота (p.z × 2, цифра). Скачок дальше 31 (кольцо, загрузка)
 *         — «!x.y.z» с абсолютными координатами base36. Строка в мире
 *         копируется кольцом ссылкой, а не поэлементно.
 *   ДЕЛА  [время в десятых с, вид, …]:
 *           L  вещество легло (land, src/mir/sled.js — одна дверь для
 *              снаряда, выдоха, луча, вспышки, ноши вора): стихии, точка,
 *              клетки. Это то, на что мир отвечает: поджог, разряд, лужа.
 *           V  выпуск (поворот посоха) — замах призрака;
 *           U  удар посохом по телу; K  кража (карман, находка);
 *           B  банка взята.
 *
 * ОБЪЁМ. Путь ≤ MAX_SEK с (25 мин) — ≤ 3000 точек, ≤ ~9 КБ; обычное
 * прохождение ботом — замер в tests/prizrak.mjs (в отчёте). Дел ≤ MAX_DEL,
 * клеток у одного «легло» ≤ MAX_KLETOK. Хранятся две последние записи
 * (флаги proshloe.zapis:<n> мешка «навсегда», src/pamyat/reestr.js).
 *
 * Ничего о человеке (свод п.30): только клетки этажа и время игры.
 * Модуль чистый: ни DOM, ни хранилища; world — данными.
 */

import { TILE_SIZE } from '../level.js';

export const ZAPIS = { on: true, SHAG: 0.5, MAX_SEK: 1500, MAX_DEL: 240, MAX_KLETOK: 40 };
/* Призрак сейчас повторяет дело (src/derevnya2/prizrak.js): его «легло» не
   пишется в запись — иначе прошлое переписывало бы себя. */
export const IGRAET = { on: false };

const Q = TILE_SIZE / 4;
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const IZ_ABC = new Map([...ABC].map((c, i) => [c, i - 31]));
const vZ = (z) => String(Math.max(0, Math.min(9, Math.round((z || 0) * 2))));

export function novayaZapis() {
  return { n: 0, p: '', lx: null, ly: null, d: [] };
}

/* Точка пути строкой (и сдвиг последней точки). */
function tochka(z, x, y, h) {
  const qx = Math.round(x / Q);
  const qy = Math.round(y / Q);
  const dx = z.lx === null ? 99 : qx - z.lx;
  const dy = z.ly === null ? 99 : qy - z.ly;
  if (Math.abs(dx) <= 31 && Math.abs(dy) <= 31) z.p += ABC[dx + 31] + ABC[dy + 31] + vZ(h);
  else z.p += `!${qx.toString(36)}.${qy.toString(36)}.${vZ(h)}`;
  z.lx = qx;
  z.ly = qy;
}

function delo(world, d) {
  const z = world.zapisProshlogo;
  if (!z || z.d.length >= ZAPIS.MAX_DEL) return;
  z.d.push([Math.round(world.time * 10), ...d]);
}

/*
 * Вещество легло (зовёт land, src/mir/sled.js). Не на этаже v2, не идёт
 * игра или повторяет призрак — не пишется.
 */
export function zapisatPadenie(world, tiles, substance, at) {
  if (IGRAET.on || !ZAPIS.on || !world || !world.zapisProshlogo || !substance || world.state !== 'play') return;
  const kl = [...tiles].slice(0, ZAPIS.MAX_KLETOK);
  if (!kl.length) return;
  const cx = at ? at.x : ((kl[0] % world.w) + 0.5) * TILE_SIZE;
  const cy = at ? at.y : (Math.floor(kl[0] / world.w) + 0.5) * TILE_SIZE;
  delo(world, ['L', (substance.elements || []).join('+'), Math.round(cx / Q), Math.round(cy / Q), kl.map((i) => i.toString(36)).join('.')]);
}

/* Шаг записи (src/derevnya2/prizrak.js, shagProshlogo): путь и дела кадра. */
export function shagZapisi(world) {
  if (!ZAPIS.on) return;
  const z = world.zapisProshlogo || (world.zapisProshlogo = novayaZapis());
  if (world.state !== 'play') return;
  const p = world.player;
  for (const e of world.events) {
    if (e.type === 'daemon') delo(world, ['V', Math.round((p.angle || 0) * 100)]);
    else if (e.type === 'staff' && e.hit) delo(world, ['U', Math.round(e.x / Q), Math.round(e.y / Q)]);
    else if (e.type === 'karmannik' || e.type === 'nahodka') delo(world, ['K', Math.round((e.x ?? p.x) / Q), Math.round((e.y ?? p.y) / Q)]);
    else if (e.type === 'core-taken') delo(world, ['B']);
  }
  while (z.n * ZAPIS.SHAG <= world.time && z.n * ZAPIS.SHAG <= ZAPIS.MAX_SEK) {
    tochka(z, p.x, p.y, p.z);
    z.n += 1;
  }
}

/* Запись мира — для памяти (флаг proshloe.zapis:<n>). */
export function szhatZapis(world) {
  const z = world && world.zapisProshlogo;
  if (!z || !z.p) return null;
  return { v: 1, sh: ZAPIS.SHAG, p: z.p, d: z.d.map((x) => [...x]), k: Math.round((world.time || 0) * 10) };
}

/* Строка пути → точки [x, y, z] в пикселях. Битая строка — исключение. */
function tochkiIz(p) {
  const out = [];
  let lx = 0;
  let ly = 0;
  let i = 0;
  while (i < p.length) {
    if (p[i] === '!') {
      const a = p.indexOf('.', i + 1);
      const b = p.indexOf('.', a + 1);
      if (a < 0 || b < 0) throw new Error('скачок без конца');
      const sx = p.slice(i + 1, a);
      const sy = p.slice(a + 1, b);
      if (!/^[0-9a-z]+$/.test(sx) || !/^[0-9a-z]+$/.test(sy) || !/[0-9]/.test(p[b + 1] || '')) throw new Error(`скачок ${i}`);
      lx = parseInt(sx, 36);
      ly = parseInt(sy, 36);
      out.push(lx * Q, ly * Q, Number(p[b + 1]) / 2);
      i = b + 2;
    } else {
      const dx = IZ_ABC.get(p[i]);
      const dy = IZ_ABC.get(p[i + 1]);
      if (dx === undefined || dy === undefined || !/[0-9]/.test(p[i + 2] || '')) throw new Error(`знак ${i}`);
      lx += dx;
      ly += dy;
      out.push(lx * Q, ly * Q, Number(p[i + 2]) / 2);
      i += 3;
    }
    if (!Number.isFinite(lx) || !Number.isFinite(ly)) throw new Error('координата');
  }
  return out;
}

/* Хеш записи — для ключа варианта уровня (src/derevnya2/prohody.js). */
export function heshZapisi(sz) {
  const s = `${sz.p}|${JSON.stringify(sz.d)}|${sz.k}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

const skazanoBitaya = new Set();
/*
 * Сжатая запись → то, по чему ходит призрак: { tochki: [x,y,z,…] px, sh,
 * dela: [{ t, vid, … }], konec, hesh }. Битая (принята строкой от друга,
 * старая версия) — null и одно предупреждение: без призрака, а не падение.
 */
export function razobratZapis(sz) {
  if (!sz || typeof sz !== 'object' || sz.v !== 1 || typeof sz.p !== 'string') return null;
  try {
    const tochki = tochkiIz(sz.p);
    const dela = (Array.isArray(sz.d) ? sz.d : []).map((d) => {
      const [t, vid, ...r] = d;
      const o = { t: Number(t) / 10, vid };
      if (vid === 'L') Object.assign(o, { stihii: String(r[0] || '').split('+').filter(Boolean), x: r[1] * Q, y: r[2] * Q, kletki: String(r[3] || '').split('.').filter(Boolean).map((s) => parseInt(s, 36)) });
      else if (vid === 'V') o.ugol = Number(r[0]) / 100;
      else if (vid === 'U' || vid === 'K') Object.assign(o, { x: r[0] * Q, y: r[1] * Q });
      return o;
    }).filter((o) => Number.isFinite(o.t) && 'LVUKB'.includes(o.vid) && (o.vid !== 'L' || (o.stihii.length && o.kletki.every(Number.isFinite))));
    dela.sort((a, b) => a.t - b.t);
    const sh = Number(sz.sh) > 0 ? Number(sz.sh) : ZAPIS.SHAG;
    const konec = Number.isFinite(sz.k) ? sz.k / 10 : (tochki.length / 3) * sh;
    return { tochki, sh, dela, konec, hesh: heshZapisi(sz), vydumano: Boolean(sz.vydumano) };
  } catch (error) {
    const k = String(error && error.message);
    if (!skazanoBitaya.has(k)) { skazanoBitaya.add(k); console.warn('прошлые «я»: запись не читается —', k); }
    return null;
  }
}

/* Где был призрак в момент t: { x, y, z, ugol } (между точками — прямая). */
export function gdeV(zap, t) {
  const n = zap.tochki.length / 3;
  if (!n) return null;
  const k = Math.max(0, Math.min(n - 1, t / zap.sh));
  const i0 = Math.floor(k);
  const i1 = Math.min(n - 1, i0 + 1);
  const f = k - i0;
  const T = zap.tochki;
  const x = T[i0 * 3] + (T[i1 * 3] - T[i0 * 3]) * f;
  const y = T[i0 * 3 + 1] + (T[i1 * 3 + 1] - T[i0 * 3 + 1]) * f;
  const z = T[i0 * 3 + 2] + (T[i1 * 3 + 2] - T[i0 * 3 + 2]) * f;
  const dx = T[i1 * 3] - T[i0 * 3];
  const dy = T[i1 * 3 + 1] - T[i0 * 3 + 1];
  return { x, y, z, ugol: Math.hypot(dx, dy) > 1 ? Math.atan2(dy, dx) : null };
}

/* Объём сжатой записи в байтах (строкой) — для замера. */
export const obyomZapisi = (sz) => (sz ? JSON.stringify(sz).length : 0);
