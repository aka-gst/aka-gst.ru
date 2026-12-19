/*
 * ТЕХНОМАГИЯ — мир, часть: ветер раздувает пожар (26.10, матрица
 * взаимодействий: «ветер × пожар на полу — ничего»; Сергей: «ветер
 * сдувает лёгкое, сено разлетается и разносит огонь»).
 *
 * Правило одно и про черту, а не про стихию: вещество, которое ДУЕТ
 * (gust) и при этом не мочит, не морозит, не вяжет и не давит (вода, мороз,
 * грязь, земля пламя глушат), над горящей клеткой гонит пламя на соседнюю
 * клетку ПО ВЕТРУ — от того, кто дул, через горящую клетку дальше. Туда
 * огонь ложится той же дверью, что пламя предмета (layDown + FLARE): лужа
 * на пути шипит паром, грязь не горит, горючий предмет на пути получает
 * тепло одного огня (progret) — плетень за пожаром занимается.
 *
 * Пожар по-прежнему не расползается сам (field.js): его гонит только тот,
 * кто дунул, на одну клетку за порыв, и только туда, куда дул. Это ход, а
 * не лотерея.
 *
 * Поломка для проверки: VETER_RAZDUVAET.on = false (tests/vzaimodeystviya.mjs).
 */

import { TILE_SIZE, blocksMove, predmetKletki } from '../level.js';
import { FLARE, burningIndex } from '../field.js';
import { goryuchee } from '../vendor/khimiya@1.4.1/pravila-slabosti.js';
import { CHISLA } from '../vendor/khimiya@1.4.1/sostoyaniya.js';
import { naklonitPotoki } from './potok.js';

export const VETER_RAZDUVAET = { on: true };

/* Дует ли вещество так, что раздувает, а не глушит. */
export function razduvaet(traits) {
  return Boolean(traits && traits.gust && !traits.wet && !traits.douse && !traits.freeze
    && !traits.mire && !traits.crush && !traits.steam);
}

/*
 * Порыв прошёл по клеткам `tiles`; откуда дул — (ox, oy). Возвращает,
 * сколько клеток пламя заняло. `polozhit` и `progret` — двери мира
 * (sled.js, cepochka.js), переданы, чтобы не завязывать кольцо импортов.
 */
export function razdutPozhar(world, tiles, traits, ox, oy, { polozhit, progret }) {
  if (!VETER_RAZDUVAET.on || !razduvaet(traits)) return 0;
  const goryat = tiles.filter((i) => i >= 0 && i < world.ground.length && burningIndex(world, i));
  if (!goryat.length) return 0;
  /* Восходящий поток над горящим предметом ложится по ветру (src/mir/potok.js). */
  naklonitPotoki(world, goryat, ox, oy);
  const kuda = new Set();
  for (const i of goryat) {
    const cx = ((i % world.w) + 0.5) * TILE_SIZE;
    const cy = (((i / world.w) | 0) + 0.5) * TILE_SIZE;
    const d = Math.hypot(cx - ox, cy - oy);
    /* Своя клетка дующего: направления нет — дует от себя по взгляду. */
    const ang = d > 1 ? Math.atan2(cy - oy, cx - ox) : (world.player ? world.player.angle || 0 : 0);
    const nx = (i % world.w) + Math.round(Math.cos(ang));
    const ny = ((i / world.w) | 0) + Math.round(Math.sin(ang));
    if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) continue;
    kuda.add(ny * world.w + nx);
  }
  let zanyalos = 0;
  for (const n of kuda) {
    const pr = predmetKletki(world.tiles[n]);
    if (pr && goryuchee(pr.material) && !world.khim.gorit[n]) progret(world, n, CHISLA.TEPLO_UDARA, FLARE);
    if (blocksMove(world.tiles[n]) || burningIndex(world, n)) continue;
    polozhit(world, [n], FLARE);
    zanyalos += 1;
  }
  if (zanyalos) {
    const c = goryat[0];
    world.events.push({ type: 'razdul', kletok: zanyalos, x: ((c % world.w) + 0.5) * TILE_SIZE, y: (((c / world.w) | 0) + 0.5) * TILE_SIZE });
  }
  return zanyalos;
}
