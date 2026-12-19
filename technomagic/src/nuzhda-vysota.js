/*
 * ПОДСКАЗКИ ВЫСОТЫ В МОМЕНТ НУЖДЫ (06.10, «Крыша»)
 * =========================================================
 * Отзыв Сергея 06.10, 05:18 (docs/ОТЗЫВ-СЕРГЕЯ-2026-10-04.md, часть 7):
 * «Я чуть не понял, а как через стену-то перелезть? Надо бочку
 * пододвинуть или что? А как двигать бочку? … Присесть только забыл».
 * Свод, п.11: подсказка приходит в момент нужды, а не списком на старте.
 * Тот же уговор, что у src/nuzhda.js (свет, монета): здесь — только
 * КОГДА, чистыми вопросами к миру; показывает и помечает показанной
 * src/glavnoe/kadr.js, один раз за попытку (needs.shown).
 *
 *   stena    упёрся в ступень выше, чем достать (крыша с пола), дольше
 *            NUZHDA_V.press с, или прыгнул лицом в неё →
 *            «Высоко. Подкати бочку: упрись в неё и иди»;
 *   bochka   стоит вплотную у бочки, которая ведёт выше (рядом с ней
 *            ступень выше её самой — крыша), не толкает её и не идёт →
 *            «ПРОБЕЛ — прыгнуть на бочку» (X — то же);
 *   prisest  стоит (не присел) на крыше, и бодрствующий стражник ближе
 *            NUZHDA_V.guardCells клеток → «C — присесть, тише».
 *
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: NUZHDA_V.strict = false — подсказки по одному
 * соседству (любая бочка рядом, любое касание стены, любая крыша), без
 * «нужды»; tests/nuzhda-vysota.mjs, «до нужды — молчит», обязан
 * покраснеть.
 */

import { TILE, TILE_SIZE, supportHeight } from './level.js';
import { tileAt } from './mir/setka.js';
import { VYSOTA, levelOf } from './mir/vysota.js';

export const NUZHDA_V = { strict: true, press: 0.35, jumpMemory: 0.6, guardCells: 8, still: 30 };

const T = TILE_SIZE;
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const tileOf = (world, tx, ty) => tileAt(world, (tx + 0.5) * T, (ty + 0.5) * T);

/* Бочка вплотную (по стороне клетки), с которой можно дотянуться выше. */
function barrelUp(world, p) {
  const level = levelOf(p);
  const cx = Math.floor(p.x / T);
  const cy = Math.floor(p.y / T);
  for (const [dx, dy] of DIRS) {
    const bx = cx + dx;
    const by = cy + dy;
    if (tileOf(world, bx, by) !== TILE.BARREL) continue;
    if (Math.hypot((bx + 0.5) * T - p.x, (by + 0.5) * T - p.y) > T * 1.05) continue;
    if (!NUZHDA_V.strict) return true;
    const top = supportHeight(TILE.BARREL);
    if (top === null || top - level !== 1) continue;
    if (DIRS.some(([ex, ey]) => {
      const s = supportHeight(tileOf(world, bx + ex, by + ey));
      return s !== null && s > top;
    })) return true;
  }
  return false;
}

function guardClose(world, p) {
  return world.enemies.some((e) => e.alive && !(e.downed > 0)
    && Math.hypot(e.x - p.x, e.y - p.y) <= NUZHDA_V.guardCells * T);
}

/* Какая подсказка высоты нужна сейчас: 'stena', 'bochka', 'prisest' или
   null. Ничего не помечает. */
export function needVysota(needs, world) {
  if (!world.vertikal || world.state !== 'play') return null;
  const p = world.player;
  if (!p.alive || p.climb) return null;
  const shown = needs.shown;
  const level = levelOf(p);

  if (!shown.has('stena')) {
    const pressed = NUZHDA_V.strict ? (p.highPress || 0) >= NUZHDA_V.press : (p.highPress || 0) > 0;
    const jumped = world.time - (p.highJumpAt ?? -Infinity) <= NUZHDA_V.jumpMemory;
    if (pressed || jumped) return 'stena';
  }
  /* «Стоит у бочки» — не толкает её и не идёт (иначе строка ложилась бы
     посреди качения, на подходе к бочке после каждого толчка). */
  const still = !(p.push > 0) && Math.hypot(p.vx || 0, p.vy || 0) < NUZHDA_V.still;
  if (!shown.has('bochka') && level <= VYSOTA.maxStep && (!NUZHDA_V.strict || still) && barrelUp(world, p)) return 'bochka';
  /* В полёте (src/mir/polyot.js) присесть нельзя — «присесть» над ущельем
     была неправдой (кадр полёта, второй круг экрана 27.10). */
  if (!shown.has('prisest') && level >= 2 && !p.crouch && !p.polyot && !((p.air || 0) > 0) && (!NUZHDA_V.strict || guardClose(world, p))) return 'prisest';
  return null;
}

/* Слово подсказки. touch — играют пальцем (кнопки ПРЫГАТЬ, ПРИСЕСТЬ). */
export function vysotaHint(kind, touch = false) {
  if (kind === 'stena') return 'ВЫСОКО. ПОДКАТИ БОЧКУ: УПРИСЬ В НЕЁ И ИДИ';
  if (kind === 'bochka') return touch ? 'ПРЫГАТЬ — НА БОЧКУ' : 'ПРОБЕЛ — ПРЫГНУТЬ НА БОЧКУ';
  if (kind === 'prisest') return touch ? 'ПРИСЕСТЬ — ТИШЕ: СТРАЖА РЯДОМ' : 'C — ПРИСЕСТЬ, ТИШЕ: СТРАЖА РЯДОМ';
  return '';
}
