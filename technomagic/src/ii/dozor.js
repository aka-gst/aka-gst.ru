/*
 * Враги: дозор — внимание по МГС (watchNotice), возврат на пост (homeStep), путь к точке
 * (pathStep), огонь впереди и осторожный шаг (flowStepToward).
 */

import { TILE_SIZE, BODY, emitNoise, tileIndex, noteAlarm } from '../world.js';
import { blocksMove } from '../level.js';
import { sightMul } from '../vendor/stels-ii@1.0.0/alarm.js';
import { GUARD } from '../vendor/stels-ii@1.0.0/tuning.js';
import { sightWarn } from '../vospriyatie/tolchok.js';
import { NEIGHBOURS } from './konstanty.js';
import { zanyato, zanyatyeKletki } from '../obekty/prepyatstviya.js';
import { hazardIndex, flowStep } from './volna.js';
import { mnozhitelZametit } from '../pamyat/proshchenie.js';

/*
 * ВНИМАНИЕ ДОЗОРНОГО — ПО МГС
 * =========================================================
 * Формула из МГС (stealth/src/guard.js, накопление notice): чтобы
 * понять, что перед ним чужой, страж должен продержать его в конусе
 * `notice` секунд на пределе дальности — и тем меньше, чем ближе, до
 * доли `noticeNear` у самого носа. Иначе пробежать у стража под носом
 * выгоднее, чем красться: он честно не успевает понять. Мелькнуть на
 * краю конуса и уйти — не преступление.
 *
 * Не видит — внимание тает со скоростью 0.8 в секунду, как в МГС.
 *
 * Понял — гонится, кричит (крик — тоже шум, он собирает соседей) и
 * ставит этаж в ТРЕВОГУ с точкой «где игрок сейчас» (noteAlarm). Пока
 * видит — каждый кадр подтверждает тревогу: её память (memory 1.3 с)
 * начинает таять, только когда игрок пропал из конусов всех стражей.
 */
export function watchNotice(world, enemy, visible, dist, dt) {
  if (!visible) {
    enemy.notice = Math.max(0, (enemy.notice || 0) - dt * 0.8);
    return;
  }
  enemy.notice = (enemy.notice || 0) + dt;
  /* Прощение (src/pamyat/proshchenie.js): где герой умер трижды, страж
     понимает дольше (×1,3) — тихо, шкал у внимания на экране нет. */
  const need = GUARD.notice * mnozhitelZametit(world)
    * Math.max(GUARD.noticeNear, Math.min(1, dist / (GUARD.sight * sightMul(world.trevoga))));
  if (enemy.notice < need) return;

  if (enemy.state !== 'chase') {
    /* Лестница реакции (06.10, п.3.9; src/vospriyatie/tolchok.js): в
       открытом месте при тишине увидевший не бросается, а говорит
       «проходи». В закрытом, при тревоге, с ядром в руках — как было. */
    if (sightWarn(world, enemy)) return;
    enemy.state = 'chase';
    enemy.lost = 0;
    emitNoise(world, enemy.x, enemy.y, 240, 'shout');
    world.events.push({ type: 'spot', x: enemy.x, y: enemy.y });
  }
  noteAlarm(world, 'spot', world.player.x, world.player.y);
}

/*
 * Шаг к своему посту по клеткам. Поиск в ширину от поста по тому, что
 * держит тело и не горит, — то же, что знает волна погони, только от
 * поста, а не от игрока. Путь кэшируется на полсекунды: двери на этаже
 * меняются (сгоревшие ворота, смятый сток), и путь, построенный однажды,
 * мог бы вести сквозь уже закрытое.
 */
export function homeStep(world, enemy) {
  const here = tileIndex(world, enemy.x, enemy.y);
  const home = tileIndex(world, enemy.home.x, enemy.home.y);
  if (here === home) return null;
  if (!enemy.homeField || world.time - enemy.homeField.at > 0.5) {
    const field = new Int16Array(world.w * world.h).fill(-1);
    const queue = new Int32Array(world.w * world.h);
    let head = 0;
    let tail = 0;
    const zan = zanyatyeKletki(world);
    field[home] = 0;
    queue[tail++] = home;
    while (head < tail) {
      const at = queue[head++];
      const ax = at % world.w;
      const ay = (at / world.w) | 0;
      for (let i = 0; i < 4; i += 1) {
        const nx = ax + NEIGHBOURS[i][0];
        const ny = ay + NEIGHBOURS[i][1];
        if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) continue;
        const idx = ny * world.w + nx;
        if (field[idx] !== -1 || blocksMove(world.tiles[idx]) || hazardIndex(world, enemy, idx) || (zan && zan.has(idx))) continue;
        field[idx] = field[at] + 1;
        queue[tail++] = idx;
      }
    }
    enemy.homeField = { at: world.time, field };
  }
  const field = enemy.homeField.field;
  const cx = here % world.w;
  const cy = (here / world.w) | 0;
  let best = field[here] < 0 ? Infinity : field[here];
  let to = null;
  for (let i = 0; i < 4; i += 1) {
    const nx = cx + NEIGHBOURS[i][0];
    const ny = cy + NEIGHBOURS[i][1];
    if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) continue;
    const value = field[ny * world.w + nx];
    if (value < 0 || value >= best) continue;
    best = value;
    to = [nx, ny];
  }
  if (!to) return null;
  /* Последний шаг — прямо в точку поста, а не в центр соседней клетки. */
  const target = best === 0 ? enemy.home : { x: (to[0] + 0.5) * TILE_SIZE, y: (to[1] + 0.5) * TILE_SIZE };
  const angle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
  return { x: Math.cos(angle), y: Math.sin(angle) };
}

/*
 * Шаг к произвольной точке по клеткам — тот же поиск в ширину, что домой
 * (homeStep), только от точки обыска. Кэш на полсекунды и на точку.
 */
export function pathStep(world, enemy, point) {
  const here = tileIndex(world, enemy.x, enemy.y);
  const goal = tileIndex(world, point.x, point.y);
  if (here === goal) return { x: (point.x - enemy.x) / (Math.hypot(point.x - enemy.x, point.y - enemy.y) || 1), y: (point.y - enemy.y) / (Math.hypot(point.x - enemy.x, point.y - enemy.y) || 1) };
  if (!enemy.searchField || enemy.searchField.goal !== goal || world.time - enemy.searchField.at > 0.5) {
    const field = new Int16Array(world.w * world.h).fill(-1);
    const queue = new Int32Array(world.w * world.h);
    let head = 0;
    let tail = 0;
    const zan = zanyatyeKletki(world);
    field[goal] = 0;
    queue[tail++] = goal;
    while (head < tail) {
      const at = queue[head++];
      const ax = at % world.w;
      const ay = (at / world.w) | 0;
      for (let i = 0; i < 4; i += 1) {
        const nx = ax + NEIGHBOURS[i][0];
        const ny = ay + NEIGHBOURS[i][1];
        if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) continue;
        const idx = ny * world.w + nx;
        if (field[idx] !== -1 || blocksMove(world.tiles[idx]) || hazardIndex(world, enemy, idx) || (zan && zan.has(idx))) continue;
        field[idx] = field[at] + 1;
        queue[tail++] = idx;
      }
    }
    enemy.searchField = { at: world.time, goal, field };
  }
  const field = enemy.searchField.field;
  const cx = here % world.w;
  const cy = (here / world.w) | 0;
  let best = field[here] < 0 ? Infinity : field[here];
  let to = null;
  for (let i = 0; i < 4; i += 1) {
    const nx = cx + NEIGHBOURS[i][0];
    const ny = cy + NEIGHBOURS[i][1];
    if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) continue;
    const value = field[ny * world.w + nx];
    if (value < 0 || value >= best) continue;
    best = value;
    to = [nx, ny];
  }
  if (!to) return null;
  const target = best === 0 ? point : { x: (to[0] + 0.5) * TILE_SIZE, y: (to[1] + 0.5) * TILE_SIZE };
  const angle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
  return { x: Math.cos(angle), y: Math.sin(angle) };
}

/* Горит ли пол там, куда страж ступит следующим шагом. Щуп — тот же,
   что у упора в стену (flowStepToward): тело плюс десять пикселей. Для
   видевшего огонь «горит» — и клетка у пламени (hazardIndex). */
export function fireAhead(world, enemy, step) {
  const probeX = enemy.x + step.x * (BODY + 10);
  const probeY = enemy.y + step.y * (BODY + 10);
  return hazardIndex(world, enemy, tileIndex(world, probeX, probeY));
}

export const wary = (enemy) => Boolean(enemy.fearOf && enemy.fearOf.size);

/* Опасно ли бежать по прямой в эту сторону: щуп на шаг и на клетку. */
export function lineHazard(world, enemy, angle) {
  for (const reach of [BODY + 10, TILE_SIZE * 1.1]) {
    const at = tileIndex(world, enemy.x + Math.cos(angle) * reach, enemy.y + Math.sin(angle) * reach);
    if (hazardIndex(world, enemy, at)) return true;
  }
  return false;
}

/* Волна построена от игрока, а к точке шума враг идёт по прямой со скольжением. */
export function flowStepToward(world, enemy, point, watch = false) {
  const angle = Math.atan2(point.y - enemy.y, point.x - enemy.x);
  const ahead = { x: Math.cos(angle), y: Math.sin(angle) };

  const probeX = enemy.x + ahead.x * (BODY + 10);
  const probeY = enemy.y + ahead.y * (BODY + 10);
  const probe = tileIndex(world, probeX, probeY);
  /* Впереди вещь (бочка), а не стена — обойти её своим путём к точке, а
     не катить (src/obekty/prepyatstviya.js, отзыв 22.10 п.21). Путь пуст —
     встать. */
  if (!blocksMove(world.tiles[probe]) && zanyato(world, probe)) return pathStep(world, enemy, point);
  const blocked = blocksMove(world.tiles[probe]);
  if (!blocked) return ahead;

  /*
   * Дозорный, упёршийся в стену по дороге на шум, дальше не идёт — встаёт
   * и смотрит туда (ветка alert). Обход ниже ведёт по волне, а волна
   * построена от ИГРОКА: страж, услышавший сток через стену подвала,
   * шёл не к стоку, а прямиком к спрятавшемуся игроку — через сток, двор
   * и половину карты. Это всеведение, а не слух; на обычных этажах оно
   * осталось как было.
   */
  if (watch) return null;

  /* Упёрся — пробуем обойти по волне, она знает про двери. */
  const step = flowStep(world, enemy);
  if (step) return step;

  const side = angle + (enemy.home.x % 2 ? 1.2 : -1.2);
  return { x: Math.cos(side), y: Math.sin(side) };
}
