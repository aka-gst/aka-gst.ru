/*
 * Кольцо: (а) нормальное ли место — сейчас (unsafeNow).
 */

import { hasSight, TILE_SIZE, BODY } from '../world.js';
import { TILE } from '../level.js';
import { GROUND } from '../field.js';
import { ALERT, SEARCH } from '../vendor/stels-ii@1.0.0/alarm.js';
import { KOLCO, HOSTILE } from './konstanty.js';

/* =========================================================
   (а) НОРМАЛЬНОЕ ЛИ МЕСТО — СЕЙЧАС
   ========================================================= */

function fireNear(world, x, y, radius) {
  const cx = Math.floor(x / TILE_SIZE);
  const cy = Math.floor(y / TILE_SIZE);
  const span = Math.ceil(radius / TILE_SIZE) + 1;
  for (let dy = -span; dy <= span; dy += 1) {
    for (let dx = -span; dx <= span; dx += 1) {
      const tx = cx + dx;
      const ty = cy + dy;
      if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) continue;
      const at = ty * world.w + tx;
      if (world.ground[at] !== GROUND.FIRE) continue;
      const near = Math.hypot((tx + 0.5) * TILE_SIZE - x, (ty + 0.5) * TILE_SIZE - y);
      if (near <= radius + TILE_SIZE * 0.5) return true;
    }
  }
  return false;
}

/* Снаряд идёт в героя: ближе R и проходит мимо него ближе трёх тел. */
function boltAt(world, bullet, player) {
  if (bullet.life <= 0) return false;
  const dx = player.x - bullet.x;
  const dy = player.y - bullet.y;
  const dist = Math.hypot(dx, dy);
  if (dist > KOLCO.THREAT_R) return false;
  if (dist < BODY * 3) return true;
  const speed = Math.hypot(bullet.vx || 0, bullet.vy || 0);
  if (speed < 1) return false;
  const along = (dx * bullet.vx + dy * bullet.vy) / speed;
  if (along <= 0) return false;
  const miss = Math.abs(dx * bullet.vy - dy * bullet.vx) / speed;
  return miss < BODY * 3;
}

/*
 * Причина, по которой здесь НЕ место для точки, или null. Дёшево: один
 * проход по врагам и снарядам, окрестность 5×5 клеток.
 */
export function unsafeNow(world, ring = null) {
  const player = world.player;
  if (!player || !player.alive || world.state !== 'play') return 'mertv';
  if ((player.stun || 0) > 0 || (player.zap || 0) > 0) return 'oglushen';
  if ((player.burning || 0) > 0) return 'gorit';
  if ((player.windup || 0) > 0 || player.pending) return 'koldovstvo';
  if (ring && world.clock - ring.lastHurt < KOLCO.QUIET) return 'uron';
  if (world.beats && world.beats.length) return 'cep';

  /* Лёд рва под ногами тает: рядом только что растаял лёд (событие
     `moat` thaw), огонь ближе ICE_FIRE_R или своё огненное в полёте. */
  const at = Math.floor(player.y / TILE_SIZE) * world.w + Math.floor(player.x / TILE_SIZE);
  if (world.tiles[at] === TILE.FROZEN) {
    const flying = world.bullets.some((b) => b.life > 0 && b.from === 'player'
      && b.elements && b.elements.includes('fire'));
    const thawed = ring && world.clock - ring.lastThaw < KOLCO.QUIET;
    if (thawed || flying || fireNear(world, player.x, player.y, KOLCO.ICE_FIRE_R)) return 'lyod';
  }
  if (fireNear(world, player.x, player.y, KOLCO.FIRE_R)) return 'ogon';

  for (const bullet of world.bullets) {
    if (bullet.from === 'player') continue;
    if (boltAt(world, bullet, player)) return 'snaryad';
  }
  for (const blast of world.blasts) {
    if ((blast.life || 0) <= 0) continue;
    const reach = (blast.radius || blast.reach || 0) + KOLCO.THREAT_R;
    if (Math.hypot(blast.x - player.x, blast.y - player.y) <= reach) return 'vzryv';
  }
  for (const live of [world.charged, world.residual]) {
    if (live && Math.hypot(live.x - player.x, live.y - player.y) <= KOLCO.THREAT_R) return 'tok';
  }

  const loud = world.trevoga && (world.trevoga.state === ALERT || world.trevoga.state === SEARCH);
  for (const enemy of world.enemies) {
    if (!enemy.alive || (enemy.downed || 0) > 0) continue;
    const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
    const hostile = HOSTILE.has(enemy.state) || (loud && enemy.state !== 'idle');
    if (hostile && dist <= KOLCO.GUARD_NEAR) return 'strazh-vplotnuyu';
    if ((hostile || loud) && dist <= KOLCO.GUARD_SIGHT
        && hasSight(world, enemy.x, enemy.y, player.x, player.y)) return 'strazh-vidit';
  }
  return null;
}
