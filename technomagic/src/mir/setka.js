/*
 * ТЕХНОМАГИЯ — мир, часть: setka.
 *
 * Сетка: плитка под точкой, твёрдость клетки, полёт брошенного тела
 * (fling) и движение тела со скольжением вдоль стен (moveBody).
 *
 * Перенесено дословно из src/world.js (строки 152–284) при разрезке
 * 06.10; world.js остался фасадом и отдаёт те же имена, что и раньше.
 */

import { TILE, TILE_SIZE } from '../level.js';
import { GROUND, groundAt } from '../field.js';
import { clamp, BODY } from './konstanty.js';
import { slam } from './telo.js';
import { killPlayer, killEnemy } from './smert.js';
/* Высота (06.10): герою на этаже с высотой твёрдо по ступеням, остальным — как было. */
import { solidFor as tverdo, kraiDerzhit } from './vysota.js';
/* Обрыв (06.10): герой и брошенный туда проходят — и падают. */
import { vObryv, upal } from './obryv.js';

/* =========================================================
   СЕТКА
   ========================================================= */

export function tileAt(world, x, y) {
  const tx = Math.floor(x / TILE_SIZE);
  const ty = Math.floor(y / TILE_SIZE);
  if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) return TILE.WALL;
  const at = ty * world.w + tx;
  /* Живая дверь, открытая сейчас (src/mir/dveri.js), — пустой проём: на
     этом прочтении стоит всё зрение и полёт снарядов. Клетка — та же. */
  if (world.dverOtkryta && world.dverOtkryta[at]) return TILE.FLOOR;
  return world.tiles[at];
}

export function tileIndex(world, x, y) {
  const tx = clamp(Math.floor(x / TILE_SIZE), 0, world.w - 1);
  const ty = clamp(Math.floor(y / TILE_SIZE), 0, world.h - 1);
  return ty * world.w + tx;
}

/*
 * Тело двигается по осям раздельно: так оно скользит вдоль стены, а не
 * залипает в углу. Раздельность важнее точности — в дверном проёме
 * шириной в клетку игрок иначе застревает и умирает не по своей вине.
 */
/*
 * ИМПУЛЬС ЛЕТЯЩЕГО ТЕЛА
 * =========================================================
 * Тело, которое летит, — снаряд. Не «трупы от бочки сбивают соседей», а
 * общее правило: во что попало, тому и передалось. Разница
 * принципиальная. Частный случай — украшение, красивое один раз; общее
 * правило даёт игроку новый глагол — швырять врагов друг в друга, — и
 * порождает решения, которых никто не задумывал.
 *
 * Порог низкий намеренно, и это безопасно: сюда попадают только тела,
 * которые уже летят — отброшенные и мёртвые. Бегущий своим ходом враг в
 * эту ветку не заходит вовсе, поэтому случайных столкновений на бегу не
 * будет даже при скорости вдвое выше порога.
 *
 * Высокий порог пробовался первым и не работал: тело тормозит быстрее,
 * чем долетает, и к моменту касания скорость успевала упасть ниже
 * порога — снаряд честно долетал и вежливо останавливался.
 */
const FLING_SPEED = 105;

function fling(world, mover, from) {
  const speed = Math.hypot(mover.vx || 0, mover.vy || 0);
  if (speed < FLING_SPEED) return;

  const angle = Math.atan2(mover.vy, mover.vx);

  for (const body of [world.player, ...world.enemies]) {
    if (body === mover || body === from || !body.alive) continue;
    if (Math.hypot(body.x - mover.x, body.y - mover.y) > BODY * 2) continue;

    /* Половина скорости уходит дальше, в того, кого сбили. */
    body.vx = (body.vx || 0) + Math.cos(angle) * speed * 0.5;
    body.vy = (body.vy || 0) + Math.sin(angle) * speed * 0.5;
    body.stagger = Math.max(body.stagger || 0, 0.4);
    body.shove = Math.max(body.shove || 0, 0.4);

    world.fx.shake = Math.max(world.fx.shake, 5);
    world.events.push({ type: 'fling' });

    if (body === world.player) {
      killPlayer(world, angle, 'body');
    } else {
      killEnemy(world, body, angle, 'fling',
        { by: 'player', weapon: 'body', elements: [] });
    }

    /* Летящее тело тормозит о того, кого снесло. */
    mover.vx *= 0.4;
    mover.vy *= 0.4;
    return;
  }
}

/*
 * Подтяжка к проёму (прогон новичков 15.12: k6 17 ходов не мог выйти из
 * сторожки — A/D проскакивали проём, S упиралась в стену; k2, k5, k7 тоже).
 * Герой идёт прямо в стену, а в PODTYAZHKA клеток вбок — проход: сдвигаем
 * его вбок к проходу со скоростью шага. Только герой, только прямой ход.
 */
export const PODTYAZHKA = { kletok: 0.6, kDveri: 2.5 };
function podtyanut(world, body, os, edge, shag, solidFor) {
  const r = BODY, T = TILE_SIZE;
  const dver = (x, y) => world.tiles[Math.floor(y / T) * world.w + Math.floor(x / T)] === TILE.DOOR;
  for (let s = 2; s <= Math.max(PODTYAZHKA.kletok, PODTYAZHKA.kDveri) * T; s += 2) {
    for (const z of [1, -1]) {
      const c = (os === 'x' ? body.x : body.y) + z * s;
      const svobodno = os === 'x'
        ? !solidFor(world, body, c - r + 1, edge) && !solidFor(world, body, c + r - 1, edge)
        : !solidFor(world, body, edge, c - r + 1) && !solidFor(world, body, edge, c + r - 1);
      if (!svobodno) continue;
      /* Дальше kletok — только к двери (проём сруба), не к любой щели. */
      if (s > PODTYAZHKA.kletok * T && !(os === 'x' ? dver(c, edge) : dver(edge, c))) continue;
      const d = z * Math.min(s, shag);
      const ok = os === 'x'
        ? !solidFor(world, body, body.x + d + Math.sign(d) * r, body.y - r + 1) && !solidFor(world, body, body.x + d + Math.sign(d) * r, body.y + r - 1)
        : !solidFor(world, body, body.x - r + 1, body.y + d + Math.sign(d) * r) && !solidFor(world, body, body.x + r - 1, body.y + d + Math.sign(d) * r);
      if (!ok) return false;
      if (os === 'x') body.x += d; else body.y += d;
      return true;
    }
  }
  return false;
}

function moveBody(world, body, dx, dy) {
  const r = BODY;
  /* Обрыв героя пускает — кроме края крыши, который держит (vysota.js). */
  const solidFor = (w, b, x, y) => tverdo(w, b, x, y) && !(vObryv(w, b, x, y) && !kraiDerzhit(w, b));
  const было = Math.hypot(body.vx || 0, body.vy || 0);
  let вСтену = false;

  if (dx) {
    const nx = body.x + dx;
    const edge = nx + Math.sign(dx) * r;
    if (!solidFor(world, body, edge, body.y - r + 1) && !solidFor(world, body, edge, body.y + r - 1)) {
      body.x = nx;
    } else if (body === world.player && Math.abs(dy) < Math.abs(dx) * 0.3 && podtyanut(world, body, 'y', edge, Math.abs(dx), solidFor)) {
      /* сдвинут к проёму */
    } else {
      if (Math.abs(body.vx || 0) > 1) вСтену = true;
      body.vx = 0;
    }
  }

  if (dy) {
    const ny = body.y + dy;
    const edge = ny + Math.sign(dy) * r;
    if (!solidFor(world, body, body.x - r + 1, edge) && !solidFor(world, body, body.x + r - 1, edge)) {
      body.y = ny;
    } else if (body === world.player && Math.abs(dx) < Math.abs(dy) * 0.3 && podtyanut(world, body, 'x', edge, Math.abs(dy), solidFor)) {
      /* сдвинут к проёму, шаг вперёд — со следующего кадра */
    } else {
      if (Math.abs(body.vy || 0) > 1) вСтену = true;
      body.vy = 0;
    }
  }

  /*
   * Стена — то же тело, только неподвижное. Летящий в неё получает то же,
   * что получил бы, влетев в живого: правило одно, иначе стена оказалась
   * бы мягче человека.
   *
   * Отсюда и берётся смысл льда. До сих пор скольжение отнимало
   * управление и больше ничего: съехал — и съехал. Теперь замороженный
   * пол плюс толчок дают связку, которой никто не задумывал: разогнать
   * врага в стену, ни разу его не коснувшись.
   *
   * А вот порог не тот же, и первая попытка на этом и легла. Я взял
   * общий порог с тела в тело и убил игрока о первую же стену: своим
   * ходом он идёт двести пятьдесят два, вдвое выше порога. Бот погибал
   * на каждом этаже, не сделав ни выстрела.
   *
   * Считается не скорость, а то, **своим ли ходом** тело её набрало.
   * Брошенному хватает общего порога; идущему сам — нужна скорость,
   * какой он не развивает никогда.
   */
  if (upal(world, body)) return;

  const брошено = (body.shove || 0) > 0;
  const скользит = body !== world.player && groundAt(world, body.x, body.y) === GROUND.ICE;
  if (вСтену && было >= ((брошено || скользит) ? FLING_SPEED : 300)) {
    slam(world, body, было);
  }
}

/* Для соседних файлов мира (src/mir/); наружу через world.js не выходят. */
export { FLING_SPEED, fling, moveBody };
