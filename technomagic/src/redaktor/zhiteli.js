/*
 * РЕДАКТОР УРОВНЕЙ — жители (без DOM: проверяется в Node).
 *
 * Житель на карте — сущность «Житель» (ENTITY.CIVIL). Пока автор ничего
 * ему не задал, он прохожий, как до 06.10. Задал имя, реплики, распорядок
 * или задание — в `st.zhiteli['x,y']` появляется запись (формат —
 * src/zhiteli/shablony.js), и в игре он говорит, ходит и даёт задание.
 * Запись живёт по клетке, как маршрут стражника (`straj:x,y`): стёр жителя
 * — стёрлась и запись.
 */

import { TILE, ENTITY, ELEMENT_BITS, blocksMove, predmetKletki } from '../level.js';
import { SHABLONY, GILDII, dverDlyaKlyucha } from '../zhiteli/shablony.js';
import { STRAZH } from './palitra.js';

export { SHABLONY, GILDII };
export const MAX_REPLIK = 5;
export const MAX_TOCHEK_DNYA = 3;
export const DEN = ['утро', 'день', 'вечер'];
export const NAGRADY = { '': 'без награды', stihiya: 'стихия', monety: 'монеты', klyuch: 'ключ от двери' };

export const klyuchZhitelya = (x, y) => `${x},${y}`;
const vnutri = (st, x, y) => x >= 0 && y >= 0 && x < st.w && y < st.h;

export function zhitelNa(st, x, y) {
  return st.entities.some((e) => e.x === x && e.y === y && e.type === ENTITY.CIVIL);
}

export function pustoyZhitel() {
  return { imya: '', gildiya: '', repliki: [], rasporyadok: [], zadanie: null };
}

/* Запись жителя (создаётся по первой правке). null — в клетке не житель. */
export function zapisZhitelya(st, x, y, sozdat = false) {
  if (!zhitelNa(st, x, y)) return null;
  if (!st.zhiteli) st.zhiteli = {};
  const key = klyuchZhitelya(x, y);
  if (!st.zhiteli[key] && sozdat) st.zhiteli[key] = pustoyZhitel();
  return st.zhiteli[key] || null;
}

export function ubratZhitelya(st, x, y) {
  if (!st.zhiteli) return false;
  const key = klyuchZhitelya(x, y);
  if (!st.zhiteli[key]) return false;
  delete st.zhiteli[key];
  return true;
}

/* Правка полей: { imya, gildiya, repliki } — что передано, то и меняется. */
export function pravitZhitelya(st, x, y, patch) {
  const z = zapisZhitelya(st, x, y, true);
  if (!z) return false;
  if (patch.imya !== undefined) z.imya = String(patch.imya).slice(0, 40);
  if (patch.gildiya !== undefined) z.gildiya = GILDII[patch.gildiya] ? patch.gildiya : '';
  if (patch.repliki !== undefined) {
    z.repliki = (Array.isArray(patch.repliki) ? patch.repliki : String(patch.repliki).split('\n'))
      .map((r) => String(r).trim()).filter(Boolean).slice(0, MAX_REPLIK);
  }
  return true;
}

/* Точка дня: утро → день → вечер, не больше трёх; четвёртая — нет. */
export function dobavitTochkuDnya(st, zx, zy, x, y, stoyat = 6) {
  const z = zapisZhitelya(st, zx, zy, true);
  if (!z || !vnutri(st, x, y) || z.rasporyadok.length >= MAX_TOCHEK_DNYA) return 0;
  z.rasporyadok.push({ x, y, stoyat });
  return z.rasporyadok.length;
}

export function sbrositRasporyadok(st, zx, zy) {
  const z = zapisZhitelya(st, zx, zy);
  if (!z || !z.rasporyadok.length) return false;
  z.rasporyadok = [];
  return true;
}

/* Задание по шаблону (или '' — без задания). Цель и награда — отдельно. */
export function vybratShablon(st, zx, zy, shablon) {
  const z = zapisZhitelya(st, zx, zy, true);
  if (!z) return false;
  if (!shablon) { z.zadanie = null; return true; }
  if (!SHABLONY[shablon]) return false;
  const old = z.zadanie;
  z.zadanie = { shablon, cel: old ? old.cel : null, predmet: null, nagrada: old ? old.nagrada : { vid: '' } };
  return true;
}

/* Клетка задания: 'cel' — цель, 'predmet' — что нести, 'dver' — дверь для ключа. */
export function postavitTochkuZadaniya(st, zx, zy, chto, x, y) {
  const z = zapisZhitelya(st, zx, zy);
  if (!z || !z.zadanie || !vnutri(st, x, y)) return false;
  if (chto === 'cel') z.zadanie.cel = [x, y];
  else if (chto === 'predmet') z.zadanie.predmet = [x, y];
  else if (chto === 'dver') z.zadanie.nagrada = { ...z.zadanie.nagrada, vid: 'klyuch', dver: [x, y] };
  else return false;
  return true;
}

export function vybratNagradu(st, zx, zy, vid, znach) {
  const z = zapisZhitelya(st, zx, zy);
  if (!z || !z.zadanie) return false;
  const n = { vid: NAGRADY[vid] !== undefined ? vid : '' };
  if (n.vid === 'stihiya') n.stihiya = ELEMENT_BITS.includes(znach) ? znach : 'fire';
  if (n.vid === 'monety') n.monety = Math.max(1, Math.min(31, Math.round(Number(znach) || 1)));
  if (n.vid === 'klyuch' && z.zadanie.nagrada && z.zadanie.nagrada.dver) n.dver = z.zadanie.nagrada.dver;
  z.zadanie.nagrada = n;
  return true;
}

/* После смены размера: то, что за краем, уходит. */
export function obrezatZhiteley(st) {
  if (!st.zhiteli) return;
  const in2 = (p) => p && vnutri(st, p[0], p[1]);
  for (const key of Object.keys(st.zhiteli)) {
    const [x, y] = key.split(',').map(Number);
    if (!zhitelNa(st, x, y)) { delete st.zhiteli[key]; continue; }
    const z = st.zhiteli[key];
    z.rasporyadok = z.rasporyadok.filter((p) => vnutri(st, p.x, p.y));
    if (z.zadanie) {
      if (!in2(z.zadanie.cel)) z.zadanie.cel = null;
      if (!in2(z.zadanie.predmet)) z.zadanie.predmet = null;
      if (z.zadanie.nagrada && z.zadanie.nagrada.dver && !in2(z.zadanie.nagrada.dver)) delete z.zadanie.nagrada.dver;
    }
  }
}

/* Для уровня: только записи, у которых в клетке житель. */
export function zhiteliDlyaUrovnya(st) {
  const out = {};
  for (const [key, z] of Object.entries(st.zhiteli || {})) {
    const [x, y] = key.split(',').map(Number);
    if (!zhitelNa(st, x, y)) continue;
    out[key] = JSON.parse(JSON.stringify(z));
  }
  return out;
}

/* =========================================================
   ПРОВЕРКА: у задания жителя есть достижимая цель
   =========================================================
   `put` — достижимость от героя (proverka.js, dostizhimost). Цель «можно
   сделать», если к ней можно подойти: сама клетка или соседняя достижима
   пешком. Дальше — что именно в цели (стражник, свеча, горючее…).
*/
const SOSEDI = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];

export function proveritZhiteley(st, put, add, imyaKletki) {
  for (const [key, z] of Object.entries(st.zhiteli || {})) {
    const [x, y] = key.split(',').map(Number);
    if (!zhitelNa(st, x, y)) continue;
    const kto = `Житель «${z.imya || 'без имени'}» (${x}, ${y})`;
    const dostupno = (cx, cy) => Boolean(put) && SOSEDI.some(([dx, dy]) => {
      const nx = cx + dx;
      const ny = cy + dy;
      return vnutri(st, nx, ny) && put[ny * st.w + nx];
    });
    if (put && (z.zadanie || (z.repliki || []).length) && !dostupno(x, y)) add('zhitel-nedostizhim', `${kto}: пешком до него не дойти — поговорить не выйдет.`, x, y);
    for (const r of z.repliki || []) if (r.length > 70) add('replika-dlinnaya', `${kto}: реплика длиннее 70 знаков — на телефоне обрежется многоточием.`, x, y);
    for (const p of z.rasporyadok || []) {
      if (blocksMove(st.tiles[p.y * st.w + p.x])) add('tochka-dnya-v-stene', `${kto}: точка дня (${p.x}, ${p.y}) в непроходимой клетке.`, p.x, p.y);
    }
    const zad = z.zadanie;
    if (!zad) continue;
    const sh = SHABLONY[zad.shablon];
    if (!zad.cel) { add('zadanie-bez-celi', `${kto}: у задания «${sh.imya}» не указана цель на карте.`, x, y); continue; }
    const [cx, cy] = zad.cel;
    const t = st.tiles[cy * st.w + cx];
    const e = st.entities.find((q) => q.x === cx && q.y === cy);
    const obekty = (st.objects || []).filter((o) => Math.floor(o.x) === cx && Math.floor(o.y) === cy);
    const net = (chto) => add('zadanie-net-celi', `${kto}: в цели задания (${cx}, ${cy}) нет ${chto}.`, cx, cy);
    if (zad.shablon === 'strazh' && !(e && STRAZH.has(e.type))) net('стражника');
    /* Свеча-объект горит с начала этажа — «зажги» её было бы сделано сразу. */
    if (zad.shablon === 'zazhech' && !(e && e.type === ENTITY.CANDLE)) net('неподвижной свечи (свеча-объект горит с самого начала)');
    if (zad.shablon === 'pogasit' && !obekty.some((o) => o.vid === 'svecha')) net('горящей свечи (объект «Свеча»)');
    if (zad.shablon === 'szhech') {
      const p = predmetKletki(t);
      if (!p || p.material.vozgoranie === null) net(`того, что горит (там «${imyaKletki(t)}»)`);
    }
    if (zad.shablon === 'otnesi') {
      if (!zad.predmet) add('zadanie-bez-veshchi', `${kto}: не указано, что нести.`, x, y);
      else {
        const [px, py] = zad.predmet;
        const vesh = (st.objects || []).some((o) => o.vid !== 'svecha' && Math.floor(o.x) === px && Math.floor(o.y) === py)
          || [TILE.BARREL, TILE.OIL].includes(st.tiles[py * st.w + px]);
        if (!vesh) add('zadanie-net-veshchi', `${kto}: в (${px}, ${py}) нет вещи, которую можно нести (бочка, ящик, копна).`, px, py);
        else if (put && !dostupno(px, py)) add('zadanie-nedostizhimo', `${kto}: пешком до вещи (${px}, ${py}) не дойти.`, px, py);
      }
    }
    if (zad.shablon === 'skhodi' && blocksMove(t)) add('zadanie-nedostizhimo', `${kto}: цель (${cx}, ${cy}) в непроходимой клетке.`, cx, cy);
    if (put && !dostupno(cx, cy)) add('zadanie-nedostizhimo', `${kto}: пешком до цели задания (${cx}, ${cy}) не дойти. Если задумано через стихии — можно играть.`, cx, cy);
    const n = zad.nagrada || {};
    if (n.vid === 'klyuch') {
      if (!n.dver) add('klyuch-bez-dveri', `${kto}: награда — ключ, а дверь на карте не указана.`, x, y);
      else if (!dverDlyaKlyucha(st.tiles[n.dver[1] * st.w + n.dver[0]])) add('klyuch-ne-dver', `${kto}: ключ указан на (${n.dver[0]}, ${n.dver[1]}), а там не дверь.`, n.dver[0], n.dver[1]);
    }
  }
}
