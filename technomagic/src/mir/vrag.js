/*
 * ТЕХНОМАГИЯ — мир, часть: vrag.
 *
 * Шаг врага: мысли из ai.js, движение, оружие (updateEnemy).
 *
 * Перенесено дословно из src/world.js (строки 3073–3171) при разрезке
 * 06.10; world.js остался фасадом и отдаёт те же имена, что и раньше.
 */

import { thinkEnemy } from '../ai.js';
import { ENEMY_WALK, ENEMY_RUN, lerp, clamp, BODY, WEAPONS } from './konstanty.js';
import { moveBody, fling } from './setka.js';
import { fireGun, swingMelee } from './oruzhie.js';
import { scorch, footing } from './razryad.js';
/* Прошлые «я» (этап 14): увидел призрака — крестится и бежит, без боя. */
import { strahPrizraka } from '../derevnya2/prizrak-strah.js';

function updateEnemy(world, enemy, dt) {
  if (!enemy.alive) {
    enemy.vx *= 0.8;
    enemy.vy *= 0.8;
    return;
  }

  enemy.cooldown = Math.max(0, enemy.cooldown - dt);
  enemy.brittle = Math.max(0, (enemy.brittle || 0) - dt);
  enemy.swing = Math.max(0, (enemy.swing || 0) - dt);
  enemy.flash = Math.max(0, (enemy.flash || 0) - dt);
  enemy.hitFlash = Math.max(0, (enemy.hitFlash || 0) - dt);
  enemy.blocked = Math.max(0, (enemy.blocked || 0) - dt);

  /* Сорванный щит выключает носителя на треть секунды — окно для добивания. */
  if (enemy.stagger > 0) {
    enemy.stagger -= dt;

    /*
     * Отброшенное тело тормозит медленнее оглушённого. Разница поймана
     * прогоном: на общем торможении ХВАТКА сдвигала врага на два десятка
     * пикселей — меньше собственного роста, — и найденное заклинание не
     * делало ничего заметного. Толчок обязан быть виден, иначе его незачем
     * искать.
     */
    const drag = (enemy.shove || 0) > 0 ? 0.93 : 0.82;
    enemy.shove = Math.max(0, (enemy.shove || 0) - dt);
    enemy.vx *= drag;
    enemy.vy *= drag;
    moveBody(world, enemy, enemy.vx * dt, enemy.vy * dt);

    /* Отброшенный живой — такой же снаряд, как и мёртвый. Правило одно. */
    fling(world, enemy, null);
    return;
  }

  if (enemy.downed > 0) {
    /*
     * Лежачий горит. Без этой строки обморок работал бронёй: в огне
     * лежать было безопаснее, чем стоять, потому что ветка сна
     * возвращалась раньше, чем тело успевало обуглиться. Поймано
     * тестом про копну — он единственный ставил вырубленного в
     * пожар, и мы чуть не списали его как устаревший.
     */
    scorch(world, enemy, dt);
    if (!enemy.alive) return;

    if (!enemy.unconscious) enemy.downed -= dt;
    enemy.vx *= 0.86;
    enemy.vy *= 0.86;
    moveBody(world, enemy, enemy.vx * dt, enemy.vy * dt);
    if (!enemy.unconscious && enemy.downed <= 0) {
      enemy.state = 'alert';
      enemy.heard = { x: world.player.x, y: world.player.y };
      /* Пробуждение — событие, а не тихая смена поля. Без него судьбу
         вырубленных приходится угадывать по состоянию мира в конце
         прогона, а это уже не замер, а гадание. */
      /* Флаг `subdued` отличает вырубленного стихией от сбитого с ног в
         ближнем бою: второй встаёт через две секунды и делает это
         постоянно, и объявлять каждый такой подъём — засорять экран. */
      world.events.push({ type: 'wake', kind: enemy.kind, subdued: Boolean(enemy.subdued) });
    }
    return;
  }

  const stand = footing(world, enemy);
  scorch(world, enemy, dt);
  if (!enemy.alive) return;
  if (enemy.strah && strahPrizraka(world, enemy, dt)) return;

  /* Шептун: захвачен — тело ведёт чужая воля (src/sheptun/zahvat.js); собака
     тащит за штанину (src/sheptun/zveri.js). Своего ума в этот кадр нет. */
  if (enemy.zahvachen || enemy.tyanut) return;

  /* В лаборатории химии стражники стоят: они подопытные, а не противники
     (src/laboratoriya.js). Горят, мокнут, падают — всё как везде. */
  if (world.laboratoriya) {
    enemy.vx *= 0.8;
    enemy.vy *= 0.8;
    moveBody(world, enemy, enemy.vx * dt, enemy.vy * dt);
    return;
  }

  const move = thinkEnemy(world, enemy, dt,
    { walk: ENEMY_WALK * stand.pace, run: ENEMY_RUN * stand.pace });

  enemy.vx = lerp(enemy.vx, move.vx, clamp(dt * 9 * stand.grip, 0, 1));
  enemy.vy = lerp(enemy.vy, move.vy, clamp(dt * 9 * stand.grip, 0, 1));
  moveBody(world, enemy, enemy.vx * dt, enemy.vy * dt);

  /* Тела расталкиваются, иначе толпа слипается в одну точку. */
  for (const other of world.enemies) {
    if (other === enemy || !other.alive) continue;
    const dx = other.x - enemy.x;
    const dy = other.y - enemy.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.01 && dist < BODY * 2) {
      const push = (BODY * 2 - dist) * 0.5;
      moveBody(world, enemy, (-dx / dist) * push, (-dy / dist) * push);
    }
  }

  if (move.attack) {
    const weapon = WEAPONS[enemy.weapon];
    if (weapon.kind === 'gun' && enemy.ammo > 0) fireGun(world, enemy, 'enemy');
    else if (weapon.kind === 'melee') swingMelee(world, enemy, 'enemy');
  }

  enemy.step += Math.hypot(enemy.vx, enemy.vy) * dt;
  if (enemy.step > 30) { enemy.step = 0; world.events.push({ type: 'enemystep', x: enemy.x, y: enemy.y }); }
}

/* Для соседних файлов мира (src/mir/); наружу через world.js не выходят. */
export { updateEnemy };
