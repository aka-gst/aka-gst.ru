/*
 * РЕДАКТОР УРОВНЕЙ — проверка перед «ИГРАТЬ».
 *
 * Не запрет, а предупреждение словами: автор мог задумать путь через
 * смесь (ров → лёд), через крышу или через щиток — пешая достижимость
 * этого не видит, и запрещать такой этаж значило бы запретить задумку.
 *
 * Достижимость — по клеткам, четыре соседа, проходимо всё, что не
 * blocksMove (src/level/plitki.js). Объекты не учитываются: их двигают.
 */

import { TILE, ENTITY, blocksMove } from '../level.js';
import { IMENA_KLETOK, STRAZH } from './palitra.js';
import { kletkaKlyucha } from './model.js';
import { proveritZhiteley } from './zhiteli.js';

const IMYA_PO_NOMERU = Object.fromEntries(Object.entries(TILE).map(([k, v]) => [v, IMENA_KLETOK[k] || k]));

/* Карта достижимости от (x, y): Uint8Array, 1 — дойти можно. */
export function dostizhimost(st, x, y) {
  const seen = new Uint8Array(st.w * st.h);
  if (x < 0 || y < 0 || x >= st.w || y >= st.h) return seen;
  if (blocksMove(st.tiles[y * st.w + x])) return seen;
  const queue = [y * st.w + x];
  seen[queue[0]] = 1;
  for (let head = 0; head < queue.length; head += 1) {
    const at = queue[head];
    const cx = at % st.w;
    const cy = Math.floor(at / st.w);
    for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
      if (nx < 0 || ny < 0 || nx >= st.w || ny >= st.h) continue;
      const next = ny * st.w + nx;
      if (seen[next] || blocksMove(st.tiles[next])) continue;
      seen[next] = 1;
      queue.push(next);
    }
  }
  return seen;
}

const gde = (x, y) => `(${x}, ${y})`;

/* Список предупреждений: [{ kod, slovo, x?, y? }]. Пусто — можно играть. */
export function proverit(st) {
  const out = [];
  const add = (kod, slovo, x, y) => out.push({ kod, slovo, x, y });

  const vyhody = [];
  for (let i = 0; i < st.tiles.length; i += 1) if (st.tiles[i] === TILE.EXIT) vyhody.push([i % st.w, Math.floor(i / st.w)]);
  const yadra = st.entities.filter((e) => e.type === ENTITY.CORE);
  const vragi = st.entities.filter((e) => STRAZH.has(e.type));

  if (!st.spawn) {
    add('net-geroya', 'Нет героя. Поставь «Герой (вход)» — откуда начинается этаж. Без него игра поставит героя на первую свободную клетку.');
  } else if (blocksMove(st.tiles[st.spawn.y * st.w + st.spawn.x])) {
    add('geroy-v-stene', `Герой стоит в клетке «${IMYA_PO_NOMERU[st.tiles[st.spawn.y * st.w + st.spawn.x]]}» ${gde(st.spawn.x, st.spawn.y)} — он не сможет сделать шаг.`, st.spawn.x, st.spawn.y);
  }

  if (!vyhody.length) add('net-vyhoda', 'Нет выхода. Поставь клетку «Выход» — туда герой должен прийти.');
  if (st.cel === 'yadro' && !yadra.length) add('net-yadra', 'Цель «забрать ядро», а ядра на карте нет. Поставь «Ядро — цель».');
  if (st.cel === 'zachistka' && !vragi.length) add('net-vragov', 'Цель «убрать стражу», а стражи нет — выход откроется сразу.');

  const put = st.spawn ? dostizhimost(st, st.spawn.x, st.spawn.y) : null;
  if (put && vyhody.length && !vyhody.some(([x, y]) => put[y * st.w + x])) {
    add('vyhod-nedostizhim', 'Пешком от героя до выхода не дойти: путь перекрыт (стена, вода, обрыв, валун, силовая дверь…). Если задумано пройти смесью, через крышу или щиток — можно играть.', vyhody[0][0], vyhody[0][1]);
  }
  if (put && st.cel === 'yadro') {
    for (const e of yadra) {
      if (!put[e.y * st.w + e.x]) add('yadro-nedostizhimo', `Пешком до ядра ${gde(e.x, e.y)} не дойти.`, e.x, e.y);
    }
  }

  for (const e of st.entities) {
    const t = st.tiles[e.y * st.w + e.x];
    if (blocksMove(t)) add('sushchnost-v-stene', `На клетке «${IMYA_PO_NOMERU[t]}» ${gde(e.x, e.y)} стоит существо — оно застрянет.`, e.x, e.y);
  }

  const marshruty = Object.entries(st.schedules || {});
  if (marshruty.length && !st.watchful) {
    add('marshrut-bez-posta', 'У стражи есть маршруты, но «Стража на посту» выключена — без поста стражники не ходят по маршруту.');
  }
  for (const [key, tochki] of marshruty) {
    const [gx, gy] = kletkaKlyucha(key);
    const mozhet = dostizhimost(st, gx, gy);
    for (const p of tochki) {
      const [x, y] = p.at;
      if (!mozhet[y * st.w + x]) add('tochka-nedostizhima', `Стражник ${gde(gx, gy)} не дойдёт до точки маршрута ${gde(x, y)}.`, x, y);
    }
  }
  /* Жители: у задания есть цель, до неё можно дойти, награда собрана. */
  proveritZhiteley(st, put, add, (t) => IMYA_PO_NOMERU[t]);
  return out;
}
