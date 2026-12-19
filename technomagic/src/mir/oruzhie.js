/*
 * ТЕХНОМАГИЯ — мир, часть: oruzhie.
 *
 * Оружие врагов: выстрел порчей (fireGun) и взмах битой (swingMelee).
 *
 * Перенесено дословно из src/world.js (строки 994–1109) при разрезке
 * 06.10; world.js остался фасадом и отдаёт те же имена, что и раньше.
 */

import { colourOf } from '../vendor/khimiya@1.4.1/magic.js';
import { WEAPONS, rand, BULLET_LIFE, BODY, angleDelta } from './konstanty.js';
import { hasSight } from './telo.js';
import { spark, emitNoise } from './zvuk-chasticy.js';
import { resisted, knockDown } from './stoikost.js';
import { killPlayer, killEnemy } from './smert.js';
import { muzzle } from './demony.js';
import { levelOf } from './vysota.js';

/* =========================================================
   ОРУЖИЕ
   ========================================================= */

function fireGun(world, shooter, from) {
  const weapon = WEAPONS[shooter.weapon];
  const angle = shooter.angle + rand(-weapon.spread, weapon.spread) * (from === 'enemy' ? 2.4 : 1);
  const start = muzzle(world, shooter.x, shooter.y, shooter.angle);

  world.bullets.push({
    x: start.x,
    y: start.y,
    vx: Math.cos(angle) * weapon.speed,
    vy: Math.sin(angle) * weapon.speed,
    from,
    weapon: shooter.weapon,
    /* Порча летит своей стихией: по цвету снаряда видно, чем этого не взять.
       Заодно она не убивает союзника той же стойкости — и это честно. */
    elements: shooter.element ? [shooter.element] : [],
    colour: shooter.element ? colourOf(shooter.element) : null,
    life: BULLET_LIFE,
  });

  shooter.ammo -= 1;
  shooter.cooldown = weapon.cooldown;
  shooter.flash = 0.06;

  world.casings.push({
    x: shooter.x, y: shooter.y,
    vx: Math.cos(angle - 1.6) * rand(50, 90),
    vy: Math.sin(angle - 1.6) * rand(50, 90),
    angle: rand(0, 6.28), spin: rand(-14, 14), life: 0.6,
  });

  spark(world, shooter.x + Math.cos(shooter.angle) * 16, shooter.y + Math.sin(shooter.angle) * 16,
    shooter.angle, 0.4, 6, '#ffe06b', 260);

  emitNoise(world, shooter.x, shooter.y, weapon.noise, from);
  world.fx.shake = Math.max(world.fx.shake, from === 'player' ? 3.5 : 2);
  world.events.push({ type: 'shot', from });
}

/*
 * Удар — не снаряд, а мгновенная проверка сектора. Так он честно
 * попадает по тому, кого игрок видел на экране в момент нажатия.
 */
function swingMelee(world, attacker, from) {
  const weapon = WEAPONS[attacker.weapon];
  attacker.cooldown = weapon.cooldown;
  attacker.swing = 0.16;
  emitNoise(world, attacker.x, attacker.y, weapon.noise, from);
  world.events.push({ type: 'swing', from, lethal: weapon.lethal });

  /* С пола битой до крыши не достать (высота, src/mir/vysota.js): на
     бочке — достать, на крыше — нет. */
  const candidates = from === 'player'
    ? world.enemies.filter((e) => e.alive)
    : [world.player].filter((p) => p.alive && levelOf(p) < 2);

  attacker.swingHit = 0;

  /*
   * Взмах достаётся одному — ближайшему в секторе.
   *
   * Раньше он доставал всем сразу, и это поймал прогон: бита выносила
   * троих за один кадр, а очередь демонов, стоящая почти секунду
   * уязвимости, оказывалась строго хуже бесплатного удара. Толпа обязана
   * быть проблемой, которую решают чем-то другим, — иначе это «другое»
   * незачем набирать.
   */
  let target = null;
  let best = Infinity;

  for (const candidate of candidates) {
    const dist = Math.hypot(candidate.x - attacker.x, candidate.y - attacker.y);
    if (dist > weapon.reach + BODY || dist >= best) continue;
    const toTarget = Math.atan2(candidate.y - attacker.y, candidate.x - attacker.x);
    if (Math.abs(angleDelta(attacker.angle, toTarget)) > weapon.arc / 2) continue;
    if (!hasSight(world, attacker.x, attacker.y, candidate.x, candidate.y)) continue;
    best = dist;
    target = candidate;
  }

  const connected = Boolean(target);

  if (target) {
    const toTarget = Math.atan2(target.y - attacker.y, target.x - attacker.x);

    if (target === world.player) {
      killPlayer(world, toTarget, 'melee');
    } else if (!resisted(world, target, toTarget)) {
      /* Лежачего добивают даже кулаком — иначе сбитый враг бессмысленен. */
      if (weapon.lethal || target.downed > 0) {
        killEnemy(world, target, toTarget, 'melee', {
          by: from,
          weapon: attacker.weapon,
          execution: target.downed > 0,
        });
      } else {
        knockDown(world, target, toTarget);
      }
    }
  }

  /*
   * Попадание должно ощущаться иначе, чем промах, — и не одним звуком.
   * Кадр замирает, экран вздрагивает, камера коротко наезжает, а дуга
   * удара наливается белым. Промах не делает ничего из этого.
   */
  if (connected) {
    world.fx.hitstop = Math.max(world.fx.hitstop, 0.08);
    world.fx.shake = Math.max(world.fx.shake, 7);
    world.fx.punch = 1;
    attacker.swingHit = 0.2;
    world.events.push({ type: 'impact', lethal: weapon.lethal, from });
  }
}

/* Для соседних файлов мира (src/mir/); наружу через world.js не выходят. */
export { fireGun, swingMelee };
