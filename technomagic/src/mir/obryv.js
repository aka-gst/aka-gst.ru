/*
 * ТЕХНОМАГИЯ — мир, часть: obryv. Край скалы и вода у колодца (06.10,
 * «Двор алхимика»).
 *
 * Слова Сергея 06.10: «почему ты постоянно огораживаешь стенами? …
 * лаборатория — домик на вершине горы, вокруг пустота, обрыв». Обрыв —
 * клетка TILE.OBRYV: край этажа, который не стена. Сам туда никто не
 * идёт (blocksMove: волна путей стражи и бот обходят край), а два тела
 * туда попадают:
 *   герой — своим ходом: шагнул за край — упал. Это опасность, а не
 *           невидимая стена;
 *   брошенное — страж, сбитый ветром (shove), и летящий труп: столкнуть
 *           стража ветром в обрыв — ещё один способ.
 * Упал — значит пропал: тела на дне нет (видно, что его унесло вниз).
 *
 * Лужа у колодца (поле уровня `luzhi`: клетки [x, y]) — вода, которая не
 * высыхает: колодец её подливает. Огонь её выпаривает (пар), мороз
 * сковывает — через `LUZHA_SNOVA` секунд колодец наливает её снова, если
 * на клетке не огонь и не лёд. Без этого пар и ток у колодца были бы
 * одноразовыми, а «войти и выйти» — два прохода мимо стражи.
 */

import { TILE, TILE_SIZE } from '../level.js';
import { GROUND } from '../field.js';
import { killPlayer, killEnemy } from './smert.js';
import { killNeutral } from './telo.js';
/* Магический полёт героя (этап 5, 27.10). */
import { POLYOT, planirovatVmestoPadeniya } from './polyot.js';

export const LUZHA_SNOVA = 2;

/* Пройдёт ли тело в эту точку, хотя обрыв для ходьбы твёрд: герой — да
   (сам шагнул), брошенный ударом — да, остальные — нет. */
export function vObryv(world, body, x, y) {
  const tx = Math.floor(x / TILE_SIZE);
  const ty = Math.floor(y / TILE_SIZE);
  if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) return false;
  if (world.tiles[ty * world.w + tx] !== TILE.OBRYV) return false;
  return body === world.player || (body.shove || 0) > 0 || body.alive === false;
}

/*
 * Тело стоит центром над обрывом — упало. Кроме героя в магическом полёте
 * (src/mir/polyot.js: поток, планирование, ветер под ноги, рывок-молния):
 * над пропастью его держит магия, а падает он, когда она кончится. Прыжок
 * с разбега магией не считается — над обрывом он смертелен (Сергей,
 * 26.10: «так и задумано»). Держит прыжок на крыше — планирует, а не
 * падает (planirovatVmestoPadeniya).
 */
export function upal(world, body) {
  const tx = Math.floor(body.x / TILE_SIZE);
  const ty = Math.floor(body.y / TILE_SIZE);
  if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) return false;
  if (world.tiles[ty * world.w + tx] !== TILE.OBRYV || body.upal) return false;
  if (body === world.player && POLYOT.on && (body.polyot || planirovatVmestoPadeniya(world, body))) return false;
  body.upal = true;
  const angle = Math.atan2(body.vy || 0, body.vx || 0);
  world.events.push({ type: 'upal', x: body.x, y: body.y, kto: body === world.player ? 'igrok' : body.alive === false ? 'telo' : 'zhivoy' });
  if (body === world.player) {
    /* Сколько раз вытащит (level.obryvRaz): прогон 15.12 — k5 сорвался трижды и
       играл бесконечно, партия не кончалась. Дальше — обычное падение. */
    const raz = world.level && world.level.obryvRaz != null ? world.level.obryvRaz : Infinity;
    if (world.level && world.level.obryvVytaskivaet && (world.vytashcheno || 0) < raz) vytashchit(world, body);
    else killPlayer(world, angle, 'obryv');
    return true;
  }
  const trupov = world.corpses.length;
  if (body.alive) {
    if (world.enemies.includes(body)) killEnemy(world, body, angle, 'obryv', { by: 'player' });
    else killNeutral(world, body, angle, 'obryv');
  }
  /* Тело унесло вниз: трупа на краю нет (и летящий труп — тоже). */
  if (world.corpses.length > trupov) world.corpses.length = trupov;
  const i = world.corpses.indexOf(body);
  if (i >= 0) world.corpses.splice(i, 1);
  body.x = -9999;
  body.y = -9999;
  return true;
}

/* Лужи у колодца: на старте — вода навсегда. */
export function nalitLuzhi(world, level) {
  if (!Array.isArray(level.luzhi)) return;
  world.luzhi = level.luzhi.map(([x, y]) => ({ at: y * world.w + x, pusto: 0 }));
  for (const l of world.luzhi) {
    world.ground[l.at] = GROUND.WATER;
    world.groundLife[l.at] = Number.POSITIVE_INFINITY;
    world.groundAge[l.at] = 0;
  }
}

/* Колодец подливает: клетка без воды (не огонь, не лёд) через LUZHA_SNOVA с. */
export function podlit(world, dt) {
  if (!world.luzhi) return;
  for (const l of world.luzhi) {
    const g = world.ground[l.at];
    if (g === GROUND.WATER) { l.pusto = 0; continue; }
    if (g === GROUND.FIRE || g === GROUND.ICE) { l.pusto = 0; continue; }
    l.pusto += dt;
    if (l.pusto < LUZHA_SNOVA) continue;
    l.pusto = 0;
    world.ground[l.at] = GROUND.WATER;
    world.groundLife[l.at] = Number.POSITIVE_INFINITY;
    world.groundAge[l.at] = 0;
  }
}

/*
 * «Комната» (level.obryvVytaskivaet, src/komnata/uroven.js): сорвался — кольцо
 * вытаскивает на старт, партия идёт. Падение стоит пути назад, а не партии:
 * прямая «старт → сторожка» идёт через люк, а квитанция «тебя сняли с линии»
 * за собственный шаг непонятна (разбор Fable 27.11, п.1: 3 из 5 партий
 * новичка кончились краем). Опасность остаётся опасностью — стоит пути.
 */
function vytashchit(world, p) {
  /* С банкой — туда, где её взял (level.vytashchitSBankoy): иначе люк у выхода
     стал телепортом мимо погони (приёмка Fable 27.11). */
  const sBankoy = world.operation && world.operation.coreTaken && world.level.vytashchitSBankoy;
  const [sx, sy] = sBankoy || [world.level.spawn.x, world.level.spawn.y];
  /* След на краю, откуда сорвался (прогон 15.12: «персонаж вдруг в другом
     месте — похоже на баг»): видно, где был край и что это событие мира. */
  if (world.marks) world.marks.push({ x: p.x, y: p.y - 18, text: 'КРАЙ', big: true, life: 4, max: 4 });
  p.x = sx * TILE_SIZE + TILE_SIZE / 2;
  p.y = sy * TILE_SIZE + TILE_SIZE / 2;
  p.vx = 0;
  p.vy = 0;
  p.upal = false;
  world.vytashcheno = (world.vytashcheno || 0) + 1;
  world.vytashchenoKuda = sBankoy ? 'storozhka' : 'start';
  if (world.fx) world.fx.ring = 1;
  world.events.push({ type: 'sorvalsya', x: p.x, y: p.y, n: world.vytashcheno, kuda: world.vytashchenoKuda });
}
