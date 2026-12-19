/*
 * ТЕХНОМАГИЯ — мир, часть: zvuk-chasticy.
 *
 * Звук как игровая сущность (emitNoise) и частицы: брызги, искры, вспышки, кровь.
 *
 * Перенесено дословно из src/world.js (строки 598–717) при разрезке
 * 06.10; world.js остался фасадом и отдаёт те же имена, что и раньше.
 */

import { rand } from './konstanty.js';
import { KROV } from './krov.js';

/* =========================================================
   ЗВУК КАК ИГРОВАЯ СУЩНОСТЬ
   ========================================================= */

/*
 * Выстрел слышно через стены — это плата за пистолет. Кулаки почти
 * бесшумны. Шум не «оповещает всех», а даёт точку, куда враг придёт
 * смотреть: разница между «услышал» и «увидел» и есть весь стелс.
 */
export function emitNoise(world, x, y, radius, source, krome = null) {
  world.noises.push({ x, y, radius, life: 0.45, max: 0.45, source });

  /*
   * Шаги — не преступление. Пока этаж спокоен, на них никто не идёт
   * смотреть: иначе достаточно было пройти мимо, чтобы получить хвост, и
   * тихого прохода не существовало. Как только тревога поднята, шаги
   * снова слышны — тогда за тобой уже честно охотятся.
   */
  if (source === 'step' && !world.engaged) return;

  for (const enemy of world.enemies) {
    if (!enemy.alive || enemy.downed > 0) continue;
    /* Свою монету из дырявого кармана страж не слышит (src/zakon/
       dyryavyy-karman.js): «не заметил». */
    if (krome && enemy === krome) continue;

    const gap = Math.hypot(enemy.x - x, enemy.y - y);
    if (gap > radius) continue;
    if (enemy.state === 'chase') continue;

    /*
     * Услышанное место тем точнее, чем ближе слушатель. У самого звука
     * идут прямо на него; с края слышимости — примерно в ту сторону.
     * Отсюда и берётся выгода бить издалека: грохот слышали все, а куда
     * бежать, никто толком не знает, и обыск уходит мимо.
     */
    /* Треск самой ловушки ведёт в её центр точно: если страж остановится
       у края, обучающий маршрут случайно исчезнет. Остальные разовые
       звуки сохраняют обычную неопределённость направления. */
    /* Монета — тоже точно: её бросают, чтобы привести стража в точку
       (МГС, hearNoise ставит подозрение ровно в место шума). */
    const blur = source === 'hay' || source === 'coin' || source === 'grohot' ? 0 : (gap / radius) * radius * 0.5;
    const away = Math.random() * Math.PI * 2;
    enemy.heard = {
      x: x + Math.cos(away) * blur * Math.random(),
      y: y + Math.sin(away) * blur * Math.random(),
      origin: { x, y, source },
    };
    enemy.state = 'alert';
    enemy.think = 0;
    if (source === 'player') enemy.suspicion = Math.min(1, enemy.suspicion + 0.6);
  }
}


/* =========================================================
   ЧАСТИЦЫ, КРОВЬ, ГИЛЬЗЫ
   ========================================================= */

/*
 * Брызги по краю растекающейся лужи. Вода в игре — не заливка клетки, а
 * событие: без летящих капель кольцо просто меняет цвет пола, и разлив
 * читается как переключение, а не как течение.
 */
function splash(world, x, y, radius) {
  for (let i = 0; i < 7; i += 1) {
    const a = Math.random() * 6.29;
    const r = radius * (0.7 + Math.random() * 0.35);
    world.particles.push({
      x: x + Math.cos(a) * r, y: y + Math.sin(a) * r,
      vx: Math.cos(a) * 26, vy: Math.sin(a) * 26 - 12,
      life: 0.3, max: 0.3, color: '#5fd6ff', size: 1 + Math.random() * 1.6,
    });
  }
}

function spark(world, x, y, angle, spread, count, color, speed) {
  for (let i = 0; i < count; i += 1) {
    const a = angle + rand(-spread, spread);
    const v = speed * rand(0.4, 1.2);
    world.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: rand(0.2, 0.5), max: 0.5, color, size: rand(1, 2.4),
    });
  }
}

/*
 * Кольцо удара. Расходящаяся окружность в точке касания — самый дешёвый
 * способ ответить на вопрос «попал или нет»: она появляется ровно там,
 * где удар что-то нашёл, и только тогда.
 */
function pop(world, x, y, radius, colour) {
  world.pops.push({ x, y, r: radius, max: radius * 2.4, life: 0.22, span: 0.22, colour });
}

function bleed(world, x, y, angle, force) {
  /* Переключатель «КРОВЬ: ВЫКЛ» (krov.js): ни капель, ни луж. */
  if (!KROV.on) return;
  for (let i = 0; i < 22; i += 1) {
    const a = angle + rand(-0.9, 0.9);
    const v = force * rand(0.2, 1.1);
    world.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: rand(0.25, 0.6), max: 0.6, color: '#ff1450', size: rand(1.5, 3.4), wet: true,
    });
  }

  /*
   * Лужа рисуется один раз и остаётся до конца попытки. Она тут не
   * украшение, а карта: по ней видно, где ты уже был и куда идти не надо.
   */
  world.decals.push({ x, y, r: rand(11, 18), a: rand(0.6, 0.9) });
  for (let i = 0; i < 9; i += 1) {
    const a = angle + rand(-0.8, 0.8);
    const d = rand(6, 46);
    world.decals.push({
      x: x + Math.cos(a) * d, y: y + Math.sin(a) * d,
      r: rand(3, 9), a: rand(0.35, 0.7),
    });
  }
}

/* Для соседних файлов мира (src/mir/); наружу через world.js не выходят. */
export { splash, spark, pop, bleed };
