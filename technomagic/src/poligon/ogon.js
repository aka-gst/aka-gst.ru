/*
 * Полосы вечного огня «Полигона» (src/poligon/uroven.js): начало мира
 * (src/mir/sozdanie.js) кладёт пожар на клетки level.vechnyOgon навсегда.
 * Отдельным файлом — без метрик, чтобы мир не тянул их по кругу импортов.
 */

import { GROUND } from '../field.js';

export function nachatPoligon(world, level) {
  for (const [x, y] of level.vechnyOgon || []) {
    const at = y * world.w + x;
    world.ground[at] = GROUND.FIRE;
    world.groundLife[at] = Number.POSITIVE_INFINITY;
    world.groundAge[at] = 1;
  }
}
