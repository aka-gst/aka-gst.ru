/*
 * ЯЩИК В ВОДУ — ПЛОТИК (18.12, ФИНИШ п.2: способ без стихий; Рот — «новой
 * механикой, толкнуть/бросить/ударить»). Образцы: Zelda (столкнуть ящик —
 * ступенька), BG3/DOS2 (окружение как инструмент).
 *
 * Герой толкает ящик к кромке глубокой воды (TILE.DEEP) — ящик сваливается
 * и ложится плотиком: клетка воды становится настилом (TILE.MOST), по нему
 * ходят. Два ящика — мосток в две клетки (островок в пруду Деда Матвея,
 * src/derevnya2/zhiteli.js OBEKTY2).
 *
 * Только руками героя (o.tolkayut — толкал в этот шаг, vzaimodeystvie.js):
 * ветер и взрыв ящик к воде прижмут, но в воду не столкнут — иначе пожар у
 * причала строил бы мосты через реку сам.
 *
 * Поломка для проверки: PLOTIK.on = false — ящик упирается в воду, как в
 * стену (tests/derevnya2-zadachki.mjs, островок, TM_SLOMAT_PLOTIK=1).
 */

import { TILE, TILE_SIZE } from '../level.js';

const T = TILE_SIZE;

export const PLOTIK = {
  on: true,
  vidy: new Set(['yashchik']),
  /* Насколько дальше края ящика смотреть на кромку, доля клетки. */
  kromka: 0.35,
};

const polushirina = (o) => (o.forma === 'krug' ? o.r : Math.max(o.hw || 0, o.hh || 0));

export function shagPlotika(world) {
  if (!PLOTIK.on) return;
  const d = world.player && world.player.hochet;
  if (!d) return;
  for (const o of world.obekty) {
    if (!o.zhiv || !o.tolkayut || !PLOTIK.vidy.has(o.vid)) continue;
    const s = polushirina(o) + T * PLOTIK.kromka;
    const x = Math.floor((o.x + d[0] * s) / T), y = Math.floor((o.y + d[1] * s) / T);
    if (x < 0 || y < 0 || x >= world.w || y >= world.h) continue;
    const at = y * world.w + x;
    if (world.tiles[at] !== TILE.DEEP) continue;
    o.zhiv = false;
    world.tiles[at] = TILE.MOST;
    world.events.push({ type: 'plotik', id: o.id, vid: o.vid, x: (x + 0.5) * T, y: (y + 0.5) * T });
  }
}
