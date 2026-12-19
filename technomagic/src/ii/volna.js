/*
 * Враги: опасная клетка у каждого своя (fears, hazardIndex), волна расстояний от игрока
 * (buildFlowField) и шаг по волне (flowStep).
 */

import { TILE_SIZE, tileIndex } from '../world.js';
import { blocksMove } from '../level.js';
import { burningIndex, GROUND } from '../field.js';
import { NEIGHBOURS } from './konstanty.js';
import { zanyato, zanyatyeKletki } from '../obekty/prepyatstviya.js';

/*
 * ОПАСНАЯ КЛЕТКА — СВОЯ У КАЖДОГО СТРАЖА (05.10, ответ Сергея: «чтобы они
 * видели, что творится с их коллегами, и уже тогда понимали, что не надо
 * подходить к огню»).
 *
 * Горящий пол — стена для всех, как и было. Сверх этого тот, кто ВИДЕЛ,
 * как своего жжёт (enemy.fearOf, src/podgotovka.js), держится от пламени
 * на клетку: соседняя с огнём клетка для него тоже стена, и молодой огонь
 * (ещё не разгоревшийся, FIRE_CATCH) — тоже. Видевший разряд по луже
 * обходит лужи. Тактический поиск пути из Миллингтона (§6.3: «стоимость
 * клетки растёт у огня») в самом дешёвом виде: стоимость бесконечная,
 * и обход получается без отдельной логики.
 */
export const fears = (enemy, element) => Boolean(enemy && enemy.fearOf && enemy.fearOf.has(element));

function flameNear(world, idx) {
  if (world.ground[idx] === GROUND.FIRE) return true;
  const x = idx % world.w;
  const y = (idx / world.w) | 0;
  for (const [dx, dy] of NEIGHBOURS) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) continue;
    if (world.ground[ny * world.w + nx] === GROUND.FIRE) return true;
  }
  return false;
}

export function hazardIndex(world, enemy, idx) {
  if (idx < 0) return false;
  if (burningIndex(world, idx)) return true;
  if (!enemy || !enemy.fearOf || !enemy.fearOf.size || !RULES.wary) return false;
  if (enemy.fearOf.has('fire') && flameNear(world, idx)) return true;
  if (enemy.fearOf.has('bolt') && world.ground[idx] === GROUND.WATER) return true;
  return false;
}

/* Поломка для проверки (п.6): RULES.wary = false — видевший ходит, как
   невидевший; tests/adaptaciya.mjs, раздел «обход», обязан покраснеть. */
export const RULES = { wary: true };

/*
 * Волна расстояний от игрока по проходимым клеткам. Поле маленькое
 * (тысяча клеток), поэтому проще пересчитать его целиком четыре раза в
 * секунду, чем вести и чинить пути для каждого врага.
 *
 * `who` — чьими глазами считать опасные клетки (hazardIndex): null —
 * общая волна (горящий пол), страж со страхом — волна осторожных
 * (world.flowWary, world.js).
 */
export function buildFlowField(world, x, y, who = null) {
  const size = world.w * world.h;
  const field = new Int16Array(size).fill(-1);
  const start = tileIndex(world, x, y);

  if (blocksMove(world.tiles[start])) return field;
  const zan = zanyatyeKletki(world);

  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;
  queue[tail++] = start;
  field[start] = 0;

  while (head < tail) {
    const at = queue[head++];
    const ax = at % world.w;
    const ay = (at / world.w) | 0;
    const next = field[at] + 1;

    for (let i = 0; i < 4; i += 1) {
      const nx = ax + NEIGHBOURS[i][0];
      const ny = ay + NEIGHBOURS[i][1];
      if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) continue;
      const idx = ny * world.w + nx;
      /*
       * Разгоревшийся пол для волны — та же стена. Без этого враги идут в
       * огонь по кратчайшей и умирают там пачками: этаж зачищает себя сам,
       * а пожар из инструмента превращается в кнопку «победить». Пусть
       * лучше стоят по ту сторону и ждут, пока прогорит.
       */
      /* Вещь на полу (бочка) — тоже: страж её обходит, а не катит
         (src/obekty/prepyatstviya.js, отзыв 22.10 п.21). */
      if (field[idx] !== -1 || blocksMove(world.tiles[idx]) || hazardIndex(world, who, idx) || (zan && zan.has(idx))) continue;
      field[idx] = next;
      queue[tail++] = idx;
    }
  }

  return field;
}


/* Куда шагнуть, чтобы стать ближе к игроку по волне. Видевший огонь
   ходит по своей волне (world.flowWary): у пламени не идёт. Стоит в
   опасной клетке — шагает в любую соседнюю, откуда волна есть. */
export function flowStep(world, enemy) {
  const field = (enemy.fearOf && enemy.fearOf.size && world.flowWary) ? world.flowWary : world.flow;
  const cx = Math.floor(enemy.x / TILE_SIZE);
  const cy = Math.floor(enemy.y / TILE_SIZE);
  const here = field[cy * world.w + cx];
  if (here === undefined) return null;
  if (here < 0 && field === world.flow) return null;

  let best = here < 0 ? Infinity : here;
  let bestX = 0;
  let bestY = 0;

  for (const [dx, dy] of NEIGHBOURS) {
    const nx = cx + dx;
    const ny = cy + dy;
    if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) continue;

    /* По диагонали — только если оба бока свободны: иначе врагу срезает угол сквозь косяк. */
    if (dx && dy) {
      if (blocksMove(world.tiles[cy * world.w + nx]) || zanyato(world, cy * world.w + nx)) continue;
      if (blocksMove(world.tiles[ny * world.w + cx]) || zanyato(world, ny * world.w + cx)) continue;
      /* Осторожный не срезает угол и у пламени: тело по диагонали
         цепляет соседние клетки. */
      if (field === world.flowWary && (hazardIndex(world, enemy, cy * world.w + nx)
        || hazardIndex(world, enemy, ny * world.w + cx))) continue;
    }

    const value = field[ny * world.w + nx];
    if (value < 0 || value >= best) continue;
    best = value;
    bestX = dx;
    bestY = dy;
  }

  if (!bestX && !bestY) return null;

  /* Целимся в центр соседней клетки, а не в её край — так меньше трения о стены. */
  const tx = (cx + bestX + 0.5) * TILE_SIZE;
  const ty = (cy + bestY + 0.5) * TILE_SIZE;
  const angle = Math.atan2(ty - enemy.y, tx - enemy.x);
  return { x: Math.cos(angle), y: Math.sin(angle) };
}
