/*
 * Подготовка: поиск клеток глазами этого стража (опасное — стена), вода, огонь в зоне,
 * место броска.
 */

import { TILE, TILE_SIZE, blocksMove } from '../level.js';
import { ogonNaKletke } from '../field.js';
import { hasSight, tileIndex } from '../world.js';
import { hazardIndex } from '../ai.js';
import { N4, DOUSE } from './konstanty.js';

/* =========================================================
   ПОИСК КЛЕТОК (глазами этого стража: опасное — стена)
   ========================================================= */

/* Ширина от стража до первой клетки, где test(idx) — да. -1 — нет. */
function nearest(world, enemy, test, limit) {
  const start = tileIndex(world, enemy.x, enemy.y);
  if (start < 0) return -1;
  const dist = new Int16Array(world.w * world.h).fill(-1);
  const queue = new Int32Array(world.w * world.h);
  let head = 0;
  let tail = 0;
  dist[start] = 0;
  queue[tail++] = start;
  while (head < tail) {
    const at = queue[head++];
    if (test(at)) return at;
    if (dist[at] >= limit) continue;
    const ax = at % world.w;
    const ay = (at / world.w) | 0;
    for (const [dx, dy] of N4) {
      const nx = ax + dx;
      const ny = ay + dy;
      if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) continue;
      const idx = ny * world.w + nx;
      if (dist[idx] !== -1 || blocksMove(world.tiles[idx]) || hazardIndex(world, enemy, idx)) continue;
      dist[idx] = dist[at] + 1;
      queue[tail++] = idx;
    }
  }
  return -1;
}

export const centreOf = (world, idx) => ({ x: ((idx % world.w) + 0.5) * TILE_SIZE, y: (((idx / world.w) | 0) + 0.5) * TILE_SIZE });

/* Клетка у воды: рядом бочка или ров (ручей). */
function byWater(world, idx) {
  const x = idx % world.w;
  const y = (idx / world.w) | 0;
  for (const [dx, dy] of N4) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) continue;
    const tile = world.tiles[ny * world.w + nx];
    if (tile === TILE.BARREL || tile === TILE.DEEP) return true;
  }
  return false;
}

export function nearestWater(world, enemy) {
  const idx = nearest(world, enemy, (at) => byWater(world, at), DOUSE.water);
  return idx < 0 ? null : centreOf(world, idx);
}

/* Огонь «в своём углу»: до DOUSE.area клеток от поста или DOUSE.near от
   себя, и виден оттуда, где страж стоит. Ближайший к нему. */
export function fireInArea(world, enemy) {
  const post = enemy.home || enemy;
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < world.ground.length; i += 1) {
    if (!ogonNaKletke(world, i)) continue;
    const c = centreOf(world, i);
    const fromPost = Math.hypot(c.x - post.x, c.y - post.y) / TILE_SIZE;
    const fromHim = Math.hypot(c.x - enemy.x, c.y - enemy.y) / TILE_SIZE;
    if (fromPost > DOUSE.area && fromHim > DOUSE.near) continue;
    if (fromHim >= bestD) continue;
    if (!vidnoOgon(world, enemy, i)) continue;
    best = i;
    bestD = fromHim;
  }
  return best;
}

/* Видно ли огонь на клетке i от точки p. Горящая стена держит взгляд
   сама — смотрим на её ближний край, а не в середину (26.10). */
export function vidnoOgon(world, p, i) {
  const c = centreOf(world, i);
  if (hasSight(world, p.x, p.y, c.x, c.y)) return true;
  const d = Math.hypot(c.x - p.x, c.y - p.y) || 1;
  const k = (TILE_SIZE * 0.55) / d;
  return hasSight(world, p.x, p.y, c.x - (c.x - p.x) * k, c.y - (c.y - p.y) * k);
}

/* Откуда плеснуть в эту клетку огня: ближайшая безопасная клетка, с
   которой до огня не дальше DOUSE.reach и его видно. */
export function throwSpot(world, enemy, fire) {
  const f = centreOf(world, fire);
  const idx = nearest(world, enemy, (at) => {
    const c = centreOf(world, at);
    return Math.hypot(c.x - f.x, c.y - f.y) <= DOUSE.reach * TILE_SIZE && vidnoOgon(world, c, fire);
  }, DOUSE.water);
  return idx < 0 ? null : centreOf(world, idx);
}

/* Дойдёт ли страж до точки не длиннее limit клеток (для «до склада дойти»). */
export function within(world, enemy, point, limit) {
  const goal = tileIndex(world, point.x, point.y);
  return nearest(world, enemy, (at) => at === goal, limit) >= 0;
}
