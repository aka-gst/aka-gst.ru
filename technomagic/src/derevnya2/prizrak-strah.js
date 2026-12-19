/*
 * ПРОШЛЫЕ «Я» — СТРАЖ ВИДИТ ПРИЗРАКА (этап 14, 27.10). Для жителей петли
 * герой — ад и кара: страж не дерётся с призраком, а крестится и бежит.
 *
 * enemy.strah ставит src/derevnya2/prizrak.js (увидел призрака не дальше
 * VIDIT клеток, на виду; сказал вслух). Здесь — тело, из шага врага
 * (src/mir/vrag.js, до мыслей ai.js): пока страх длится, страж не думает,
 * не стреляет и не бьёт:
 *   KREST  стоит лицом к призраку (крестится — окрик над головой);
 *   BEG    бежит прочь от места, где его видел, бегом стражи.
 * Погоня за героем страх снимает: героя он боится меньше, чем прошлого.
 */

import { ENEMY_RUN, lerp, clamp } from '../mir/konstanty.js';
import { moveBody } from '../mir/setka.js';

/* Ответ — страх ведёт тело в этом кадре (шаг врага дальше не идёт). */
export function strahPrizraka(world, enemy, dt) {
  const s = enemy.strah;
  if (!s) return false;
  const t = world.time;
  if (t >= s.do || enemy.state === 'chase') { enemy.strah = null; return false; }
  let vx = 0;
  let vy = 0;
  if (t < s.krest) {
    enemy.angle = Math.atan2(s.oy - enemy.y, s.ox - enemy.x);
  } else {
    const dx = enemy.x - s.ox;
    const dy = enemy.y - s.oy;
    const d = Math.hypot(dx, dy) || 1;
    vx = (dx / d) * ENEMY_RUN;
    vy = (dy / d) * ENEMY_RUN;
  }
  enemy.vx = lerp(enemy.vx || 0, vx, clamp(dt * 9, 0, 1));
  enemy.vy = lerp(enemy.vy || 0, vy, clamp(dt * 9, 0, 1));
  moveBody(world, enemy, enemy.vx * dt, enemy.vy * dt);
  if (Math.hypot(enemy.vx, enemy.vy) > 5) enemy.angle = Math.atan2(enemy.vy, enemy.vx);
  return true;
}
