/*
 * ДЕРЕВНЯ — общая сборка этажа из данных (12.10, деревня v2).
 *
 * Обе деревни — `?derevnya` (v1, src/derevnya/uroven.js) и `?derevnya2`
 * (src/derevnya2/uroven.js) — собираются ОДНОЙ функцией из своих данных:
 * рисунок, места, жители, стража, объекты, свечи. Правки те же, что делает
 * редактор (src/redaktor/model.js, src/redaktor/zhiteli.js), поэтому из
 * состояния выходит и файл редактора, и этаж (vUroven).
 *
 *   dannye = { rows, put, zhiteli, strazha, obekty, svechi, imya, zadanie }
 *   put.start — клетка входа, put.yadro — банка Верховного.
 *
 * Правила этажа сверх формата редактора (закрытые места, застава, цепи,
 * замки) кладёт каждая деревня сама — у них разная карта.
 */

import { fromAscii, TILE, ENTITY } from '../level.js';
import { ELEMENT_ORDER } from '../vendor/khimiya@1.4.1/magic.js';
import {
  izUrovnya, postavitSushchnost, postavitGeroya, postavitObekt, dobavitTochku, klyuchStrazha,
} from '../redaktor/model.js';
import { pravitZhitelya, dobavitTochkuDnya, vybratShablon, postavitTochkuZadaniya, vybratNagradu } from '../redaktor/zhiteli.js';

/* Клетка под существом: рисунок ставит туда голый пол — берём соседа. */
function podSushchestvom(st, x, y) {
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const t = st.tiles[(y + dy) * st.w + x + dx];
    if (t === TILE.TRAVA || t === TILE.DOROGA || t === TILE.FLOOR) return t;
  }
  return TILE.TRAVA;
}

export function sobratEtazh({ rows, put, zhiteli, strazha, obekty = [], svechi = [], imya, zadanie }) {
  const st = izUrovnya(fromAscii(rows, { operation: true, spawnAngle: 6, elements: [...ELEMENT_ORDER] }));
  st.imya = imya;
  st.zadanie = zadanie;
  st.cel = 'yadro';
  st.watchful = true;
  st.elements = [...ELEMENT_ORDER];
  /* Вход: лицом на север. */
  postavitGeroya(st, ...put.start);
  st.spawn.angle = 6;
  st.tiles[put.start[1] * st.w + put.start[0]] = TILE.DOROGA;

  postavitSushchnost(st, ...put.yadro, ENTITY.CORE);
  for (const [x, y] of svechi) {
    postavitSushchnost(st, x, y, ENTITY.CANDLE);
  }

  for (const s of strazha) {
    const [x, y] = s.at;
    postavitSushchnost(st, x, y, ENTITY[s.vid || 'THUG']);
    st.entities.find((e) => e.x === x && e.y === y).angle = s.vzglyad;
    if (s.marshrut) {
      const [first, ...rest] = s.marshrut;
      for (const [tx, ty, stay] of rest) dobavitTochku(st, x, y, tx, ty, stay);
      const route = st.schedules[klyuchStrazha(x, y)];
      route[0].stay = first[2];
      route[0].face = s.vzglyad;
    }
  }

  for (const z of zhiteli) {
    const [x, y] = z.at;
    postavitSushchnost(st, x, y, ENTITY.CIVIL);
    pravitZhitelya(st, x, y, { imya: z.imya, gildiya: z.gildiya, repliki: z.repliki });
    for (const [tx, ty, stoyat] of z.tochki || []) dobavitTochkuDnya(st, x, y, tx, ty, stoyat);
    const zad = z.zadanie;
    if (!zad) continue;
    vybratShablon(st, x, y, zad.shablon);
    postavitTochkuZadaniya(st, x, y, 'cel', ...zad.cel);
    if (zad.predmet) postavitTochkuZadaniya(st, x, y, 'predmet', ...zad.predmet);
    const n = zad.nagrada;
    if (n.vid === 'klyuch') postavitTochkuZadaniya(st, x, y, 'dver', ...n.dver);
    else vybratNagradu(st, x, y, n.vid, n.vid === 'monety' ? n.monety : n.stihiya);
  }

  /* massa — своя масса вещи (лёгкий ящик у старта деревни v2, src/derevnya2/pristan.js). */
  for (const o of obekty) if (postavitObekt(st, o.at[0], o.at[1], o.vid) && o.massa) st.objects[st.objects.length - 1].massa = o.massa;

  /* Под существами — трава, дорога или пол дома, как у соседей. */
  for (const e of st.entities) st.tiles[e.y * st.w + e.x] = podSushchestvom(st, e.x, e.y);
  return st;
}

/* Облик и просьбы жителей — правила этажа по клетке дома (оба этажа). */
export const oblikZhiteley = (zhiteli) => Object.fromEntries(zhiteli.filter((z) => z.oblik).map((z) => [`${z.at[0]},${z.at[1]}`, z.oblik]));
export const prosbyZhiteley = (zhiteli) => Object.fromEntries(zhiteli.filter((z) => z.prosba).map((z) => [`${z.at[0]},${z.at[1]}`, z.prosba]));
