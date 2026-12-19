/*
 * ТЕХНОМАГИЯ — мир, часть: точка прицела.
 *
 * Отзыв Сергея 22.10, п.13: «выбрал огонь, навёл на плитку на земле —
 * стреляет вперёд, а не в неё»; п.19: «стою на бочке, целюсь в другую
 * бочку, подсветка показывает, что попадёт, стреляю — улетает». Причина
 * одна: снаряд знал только угол. Он летел по прямой на высоте того, кто
 * выпустил, до конца своей дальности: плитку под курсором перелетал, а с
 * бочки (ступень 1) шёл поверх бочек (shotOver) и уходил за цель.
 *
 * Теперь у выстрела есть точка — то, что под курсором (src/view3d/vvod.js,
 * pickWorld; высота точки — в ступенях, как у героя): снаряд летит в неё
 * по прямой и в пространстве — высота на пути идёт от ступени героя к
 * высоте точки, — и ложится в ней, если раньше ничего не встретил. Ту же
 * прямую считает круг «где ляжет» (src/opasnost.js), поэтому подсветка и
 * полёт расходиться не могут: одна функция, одна копия (свод, п.27).
 *
 * PRICEL.tochka = false — поломка для проверки (tests/lico-i-pricel.mjs):
 * снаряд снова знает только угол.
 */

import { TILE_SIZE, blocksShot, breakable } from '../level.js';
import { shotOver } from './vysota.js';

export const PRICEL = { tochka: true };

/* Запас за точкой, когда в точке тело или объект: долететь до его края. */
const ZAPAS = 4;

/*
 * Выстрел в точку: { life, z0, z1, d } для снаряда героя ot, вылетевшего
 * из дула from со скоростью speed, или null — точки нет или поломка. life не больше
 * дальности снаряда: точка дальше — снаряд ляжет там, где ляг бы и
 * раньше, но высота на пути считается до точки.
 */
export function vystrelVTochku(cel, ot, from, z0, speed, maxLife) {
  if (!PRICEL.tochka || !cel || !(speed > 0)) return null;
  /* d — от героя (по нему считается высота на пути), срок — от дула. */
  const d = Math.hypot(cel.x - ot.x, cel.y - ot.y);
  if (!(d > 1)) return null;
  const extra = cel.kind === 'figure' || cel.kind === 'obekt' ? ZAPAS : 0;
  const ostalos = Math.max(0, Math.hypot(cel.x - from.x, cel.y - from.y));
  const life = Math.min(maxLife, (ostalos + extra) / speed);
  return { life, z0, z1: Number.isFinite(cel.h) ? cel.h : z0, d };
}

/* Высота снаряда (в ступенях) там, где он сейчас: по прямой от героя к точке. */
export function vysotaNaPuti(bullet) {
  if (bullet.z1 === undefined) return bullet.z || 0;
  const k = Math.min(1, Math.hypot(bullet.x - bullet.ox, bullet.y - bullet.oy) / (bullet.d || 1));
  return bullet.z0 + (bullet.z1 - bullet.z0) * k;
}

/* Своя клетка: с бочки не прострелить бочку под ногами. */
export function svoyaKletka(world, bullet, x, y) {
  return bullet.z1 !== undefined
    && Math.floor(x / TILE_SIZE) === Math.floor(bullet.ox / TILE_SIZE)
    && Math.floor(y / TILE_SIZE) === Math.floor(bullet.oy / TILE_SIZE);
}

/*
 * Где остановится снаряд, летящий в точку: та же прямая, тот же шаг
 * (6 точек), то же правило «держит ли клетка» (blocksShot, shotOver по
 * высоте на пути), что у полёта (snaryady.js). Тела и объекты в пути не
 * считаются: круг показывает, куда летит, а не кого заденет по дороге.
 * Ответ — { x, y, stop: 'tochka' | 'stena' | 'dalnost' }.
 */
export function kudaLyazhet(world, ox, oy, z0, cel, limit) {
  const d = Math.hypot(cel.x - ox, cel.y - oy);
  const ux = d > 0 ? (cel.x - ox) / d : 1;
  const uy = d > 0 ? (cel.y - oy) / d : 0;
  const z1 = Number.isFinite(cel.h) ? cel.h : z0;
  const end = Math.min(d, limit);
  const fake = { ox, oy, z1, z0, d };
  for (let t = 6; t < end; t += 6) {
    const x = ox + ux * t;
    const y = oy + uy * t;
    const tx = Math.floor(x / TILE_SIZE);
    const ty = Math.floor(y / TILE_SIZE);
    if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) return { x, y, stop: 'stena' };
    const tile = world.tiles[ty * world.w + tx];
    if (breakable(tile) || svoyaKletka(world, fake, x, y)) continue;
    const z = z0 + (z1 - z0) * Math.min(1, t / (d || 1));
    if (blocksShot(tile) && !shotOver(world, tile, z)) return { x, y, stop: 'stena' };
  }
  return { x: ox + ux * end, y: oy + uy * end, stop: end < d ? 'dalnost' : 'tochka' };
}
