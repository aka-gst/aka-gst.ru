/*
 * КОД КОМНАТЫ, ВЕРСИЯ 7 — хвост для этажей из редактора (?redaktor, 06.10).
 * =========================================================
 * Слова Сергея: «самому расставить стражников… сделать свой квест…
 * сохранить в файл или в сид-фразу, чтобы другие могли поиграть». Шестая
 * версия несла только клетки и сущности: бочка-объект, свеча на ней и
 * маршрут стражника в ссылку не попадали, и чужой этаж открывался бы
 * голым. Седьмая дописывает после сущностей:
 *
 *   флаги          8   дозор (стелс) · выход открыт сразу · высота ·
 *                      жители (16, src/level/kod-zhiteli.js) · 4 запас
 *   объектов       7   0..127
 *   объект        26   вид 3 (VIDY_KODA) · X·4 8 · Y·4 8 · на ком стоит 7
 *                      (0 — на полу, k — на объекте k-1 выше по списку)
 *   маршрутов      7   0..127
 *   маршрут       11+  чей 7 (номер сущности-стражника) · точек 4 (1..15)
 *   точка         19   X 6 · Y 6 · взгляд 3 (восьмушка) · стоять 4 (сек)
 *   название    6+8n   байты UTF-8, до 63
 *   задание     8+8n   байты UTF-8, до 255
 *   жители         …   только при флаге 16 — src/level/kod-zhiteli.js
 *
 * Читается только при версии ≥ KOD7.s. KOD7.s — поломка для проверки
 * (п.6 свода): выставь 1 — хвост начнёт читаться у старых кодов, и
 * tests/redaktor.mjs обязан покраснеть на девяти старых этажах.
 *
 * Чего не влезло, то не режется молча, а роняет encode с объяснением
 * (п.7р): редактор ловит ошибку и пишет её словами.
 */

import { REDAKTOR_VERSION } from './format.js';
/* Жители из редактора — после задания, по флагу 16 (src/level/kod-zhiteli.js). */
import { FLAG_ZHITELI, estZhiteli, pisatZhiteley, chitatZhiteley } from './kod-zhiteli.js';

export const KOD7 = { s: REDAKTOR_VERSION };

/* Порядок видов объекта заморожен навсегда, как номера клеток. */
export const VIDY_KODA = ['bochka', 'yashchik', 'seno', 'svecha'];

/* Кто из сущностей — стражник (у кого бывает маршрут): громила, маг,
   пять носителей щита. Номера — ENTITY (src/level/plitki.js). */
export const STRAZH_TIPY = [0, 1, 7, 8, 9, 10, 11];

const LIMIT = { obekty: 127, marshruty: 127, tochki: 15, stoyat: 15, imya: 63, zadanie: 255 };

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

/* Маршруты уровня в виде, который читает игра (src/rasporyadok.js):
   schedules['straj:x,y'] = [{ at: [x, y], stay, face }, …]. */
export function marshrutyUrovnya(level) {
  const out = [];
  const sched = level.schedules || {};
  const used = new Set();
  level.entities.forEach((e, i) => {
    if (!STRAZH_TIPY.includes(e.type)) return;
    const key = `straj:${e.x},${e.y}`;
    if (!sched[key] || used.has(key)) return;
    used.add(key);
    out.push({ kto: i, tochki: sched[key] });
  });
  for (const key of Object.keys(sched)) {
    if (!used.has(key)) throw new Error(`маршрут «${key}» не принадлежит ни одному стражнику — код его не унесёт`);
  }
  return out;
}

export function pisatDop(bits, level) {
  const zhiteli = estZhiteli(level);
  bits.write((level.watchful ? 128 : 0) | (level.openExit ? 64 : 0) | (level.vertikal ? 32 : 0)
    | (zhiteli ? FLAG_ZHITELI : 0), 8);

  const obekty = Array.isArray(level.objects) ? level.objects : [];
  if (obekty.length > LIMIT.obekty) throw new Error(`объектов ${obekty.length}, код несёт до ${LIMIT.obekty}`);
  bits.write(obekty.length, 7);
  const nomer = new Map();
  obekty.forEach((o, i) => {
    const vid = VIDY_KODA.indexOf(o.vid);
    if (vid < 0) throw new Error(`объект вида «${o.vid}» код не знает`);
    let na = 0;
    if (o.na) {
      if (!nomer.has(o.na)) throw new Error(`«${o.vid}» стоит на «${o.na}», а его нет выше по списку`);
      na = nomer.get(o.na) + 1;
    }
    if (o.id) nomer.set(o.id, i);
    const x = Math.round((o.x || 0) * 4);
    const y = Math.round((o.y || 0) * 4);
    if (x < 0 || x > 255 || y < 0 || y > 255) throw new Error(`объект «${o.vid}» за краем карты`);
    bits.write(vid, 3);
    bits.write(x, 8);
    bits.write(y, 8);
    bits.write(na, 7);
  });

  const marshruty = marshrutyUrovnya(level);
  if (marshruty.length > LIMIT.marshruty) throw new Error(`маршрутов ${marshruty.length}, код несёт до ${LIMIT.marshruty}`);
  bits.write(marshruty.length, 7);
  for (const { kto, tochki } of marshruty) {
    if (kto > 127) throw new Error('стражник с маршрутом стоит дальше 127-й сущности');
    if (!tochki.length || tochki.length > LIMIT.tochki) throw new Error(`у маршрута ${tochki.length} точек, код несёт 1..${LIMIT.tochki}`);
    bits.write(kto, 7);
    bits.write(tochki.length, 4);
    for (const t of tochki) {
      bits.write(t.at[0], 6);
      bits.write(t.at[1], 6);
      bits.write((t.face ?? 2) & 7, 3);
      bits.write(Math.max(0, Math.min(LIMIT.stoyat, Math.round(t.stay ?? 3))), 4);
    }
  }

  pisatTekst(bits, level.imya, 6, LIMIT.imya, 'название');
  pisatTekst(bits, level.zadanie, 8, LIMIT.zadanie, 'задание');
  if (zhiteli) pisatZhiteley(bits, level);
}

export function chitatDop(bits, out) {
  const flagi = bits.read(8);
  out.redaktor = true;
  out.watchful = Boolean(flagi & 128);
  out.openExit = Boolean(flagi & 64);
  out.vertikal = Boolean(flagi & 32);

  const n = bits.read(7);
  const objects = [];
  for (let i = 0; i < n; i += 1) {
    const vid = VIDY_KODA[bits.read(3)];
    if (!vid) throw new Error('код повреждён — неизвестный вид объекта');
    const x = bits.read(8) / 4;
    const y = bits.read(8) / 4;
    const na = bits.read(7);
    const o = { id: `o${i}`, vid, x, y };
    if (na) {
      if (na - 1 >= i) throw new Error('код повреждён — объект стоит на несуществующем');
      o.na = `o${na - 1}`;
    }
    objects.push(o);
  }
  out.objects = objects;

  const m = bits.read(7);
  const schedules = {};
  for (let i = 0; i < m; i += 1) {
    const kto = bits.read(7);
    const k = bits.read(4);
    const tochki = [];
    for (let j = 0; j < k; j += 1) {
      tochki.push({ at: [bits.read(6), bits.read(6)], face: bits.read(3), stay: bits.read(4) });
    }
    const e = out.entities[kto];
    if (!e) throw new Error('код повреждён — маршрут у несуществующего стражника');
    schedules[`straj:${e.x},${e.y}`] = tochki;
  }
  out.schedules = schedules;

  out.imya = chitatTekst(bits, 6);
  out.zadanie = chitatTekst(bits, 8);
  if (flagi & FLAG_ZHITELI) chitatZhiteley(bits, out);
}
