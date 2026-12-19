/*
 * РАЗРУШЕННОЕ ВОЗВРАЩАЕТСЯ (19.12, ФИНИШ п.3: «мир не упирается в тупик,
 * разрушенное со временем возвращается»; образцы: Ultima Online — ресурсы
 * отрастают, Far Cry 2 — выгоревшая трава отрастает).
 *
 * Только расходное — то, чем играют цепочки: копна (HAY), куст (KUST), бочка
 * воды (BARREL), бочка масла (OIL). Стены, двери, щитки, стекло — нет: это
 * решения игрока и задачки с камнями, их мир помнит.
 *
 * Возвращается не на глазах: клетка сменена дольше VOZVRAT.sek и герой дальше
 * VOZVRAT.dalshe клеток; в клетке не горит и никто не стоит. Зола и память
 * стражи остаются (src/mir/sledy-pozhara.js, «последствия остаются», 29.11):
 * world.pepel не трогается — новое сено стоит на старом пепелище.
 *
 * Только на этаже деревни v2 (level.derevnya2). Таймеры не сохраняются: после
 * загрузки отсчёт начинается заново — вернётся позже, не раньше.
 * Поломка для проверки: VOZVRAT.on = false (tests/vozvrat.mjs).
 */

import { TILE, TILE_SIZE } from '../level.js';
import { GROUND } from '../field.js';

export const VOZVRAT = {
  on: true,
  sek: 240,
  dalshe: 12,
  shag: 1,
  vidy: new Set([TILE.HAY, TILE.KUST, TILE.BARREL, TILE.OIL]),
};

const T = TILE_SIZE;

function zanyato(world, x, y) {
  const tela = [world.player, ...(world.enemies || []), ...(world.civilians || [])];
  return tela.some((b) => b && b.alive !== false && Math.floor(b.x / T) === x && Math.floor(b.y / T) === y);
}

export function shagVozvrata(world) {
  if (!VOZVRAT.on || !world.level || !world.level.derevnya2) return;
  if ((world.time - (world.vozvratProverka ?? -99)) < VOZVRAT.shag) return;
  world.vozvratProverka = world.time;
  const ish = world.level.tiles;
  if (!world.vozvratT) world.vozvratT = new Map();
  const t0 = world.vozvratT;
  const p = world.player;
  const px = p.x / T, py = p.y / T;
  for (let i = 0; i < ish.length; i += 1) {
    if (!VOZVRAT.vidy.has(ish[i])) continue;
    if (world.tiles[i] === ish[i]) { t0.delete(i); continue; }
    if (!t0.has(i)) { t0.set(i, world.time); continue; }
    if (world.time - t0.get(i) < VOZVRAT.sek) continue;
    const x = i % world.w, y = (i / world.w) | 0;
    if (Math.hypot(x + 0.5 - px, y + 0.5 - py) < VOZVRAT.dalshe) continue;
    if (world.ground && world.ground[i] === GROUND.FIRE) continue;
    if (world.khim && world.khim.gorit && world.khim.gorit[i]) continue;
    if (zanyato(world, x, y)) continue;
    world.tiles[i] = ish[i];
    t0.delete(i);
    world.events.push({ type: 'vozvrat', at: i, tile: ish[i], x: (x + 0.5) * T, y: (y + 0.5) * T });
  }
}
