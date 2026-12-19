/*
 * ТЕХНОМАГИЯ — поле: что вещество оставляет после себя.
 *
 * Ради этого модуля затевалось скрещивание. Пока заклинание живёт только
 * до попадания, состав — это выбор снаряда; как только вещество остаётся
 * на полу, состав становится ходом: вода, вылитая пять секунд назад, — это
 * заготовка под молнию, а собственный пожар — стена, которую сам же и
 * поставил.
 *
 * Здесь хранение поля и облака; правила встречи веществ — в общем модуле
 * khimiya (pole.js). Смертей тут нет: кого убило — решает world.js, потому
 * что смерть тянет за собой счёт, трупы, тревогу и тряску кадра.
 *
 * Пожар намеренно не расползается. Расползающийся огонь превращает бой в
 * лотерею: ты уже не знаешь, где будет безопасно через секунду, и любая
 * тактика вырождается в «беги от карты». Огонь остаётся там, куда его
 * положили, — и потому им можно пользоваться как стеной.
 */

import { TILE, TILE_SIZE } from './level.js';
/* Живой мир — правила поля, встречи веществ, цепь по воде, шаг поля —
   с 26.10 в общем модуле khimiya (v1.1.0, src/vendor/khimiya@1.4.1/pole.js);
   мир игры он получает прокладкой src/khimiya-mir.js. Здесь — хранение
   поля (массивы клеток), облака и обёртки с миром игры первым
   параметром: все, кто читал поле отсюда, читают его отсюда же. */
import * as POLE from './vendor/khimiya@1.4.1/pole.js';
import * as GEOM from './vendor/khimiya@1.4.1/mir.js';
import { sozdatKhim } from './vendor/khimiya@1.4.1/kletki.js';
import { sozdatMaslo } from './vendor/khimiya@1.4.1/maslo.js';
import { naMire } from './khimiya-mir.js';

export {
  GROUND, GROUND_INFO, FIRE_CATCH, BURN_TIME, WET_TIME, SPILL, FLARE, JOLT,
  ZEMLYA_TUSHIT, KROV_PROVODIT, POL_MATERIAL,
} from './vendor/khimiya@1.4.1/pole.js';

/* Замёрзший ров держит лёд, заваленный — грязь, всегда (модуль: FIKS_POL). */
export const FIXED_GROUND = POLE.fiksPol(TILE);

/* Дальше этого цепь не перескакивает (модуль: CHAIN_HOP_KLETOK). */
export const CHAIN_HOP = TILE_SIZE * POLE.CHAIN_HOP_KLETOK;

/* Из чего пол клетки (модуль: pol.js) — по номеру клетки игры. */
const POL_KLETKI = POLE.polKletok(TILE);
export const polKletki = (tile) => POL_KLETKI[tile] || null;

export function createField(world) {
  const size = world.w * world.h;
  world.ground = new Uint8Array(size);
  world.groundLife = new Float32Array(size);

  /* Мокрое считается по клеткам отдельно от пола: под скамьёй лужи быть
     не может — она держит проход, — а мокрой скамья быть обязана. С шага 2
     химии это влага предмета (world.khim.vlaga), рядом с теплом, зарядом
     и обугленностью — одна величина в одном месте. */
  world.khim = sozdatKhim(size);

  /* Задержка на повторное срабатывание клетки. Нужна тому, что переживает
     удар: целый щиток снаряд задевает на каждом шаге полёта. */
  world.tileHold = new Float32Array(size);
  world.groundAge = new Float32Array(size);
  /* Кровь: красный лёд (флаг при GROUND.ICE) и метки на стенах (секунды). */
  world.krovLed = new Uint8Array(size);
  world.krovSten = new Float32Array(size);
  world.clouds = [];
  world.masloPol = sozdatMaslo(size);
}

export const groundIndex = naMire(POLE.groundIndex);
export const groundAt = naMire(POLE.groundAt);
export const burningIndex = naMire(POLE.burningIndex);
export const burningAt = naMire(POLE.burningAt);
export const ogonNaKletke = naMire(POLE.ogonNaKletke);
export const paint = naMire(POLE.paint);
export const conductedTiles = naMire(POLE.conductedTiles);
export const conducts = naMire(POLE.conducts);

/* Наборы клеток под формы (круг, конус, линия). */
export const tilesInCircle = naMire(GEOM.tilesInCircle);
export const tilesInCone = naMire(GEOM.tilesInCone);
export const tilesAlongLine = naMire(GEOM.tilesAlongLine);

/* =========================================================
   ОБЛАКА
   ========================================================= */

/*
 * Пар и пыль не убивают — они прячут. В игре, где враг стреляет, едва
 * увидев, «тебя не видно» стоит дороже урона, и это единственное, что
 * умеет вещество без смертельной черты.
 */
export function addCloud(world, x, y, r, kind) {
  world.clouds.push({ x, y, r, kind, life: kind === 'dust' ? 2.6 : 4.2, span: kind === 'dust' ? 2.6 : 4.2 });
}

export function cloudsBlock(world, ax, ay, bx, by) {
  if (!world.clouds.length) return false;

  for (const cloud of world.clouds) {
    if (cloud.life < 0.5) continue;      /* редеющее облако уже не прячет */

    /* Расстояние от центра облака до отрезка взгляда. */
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((cloud.x - ax) * dx + (cloud.y - ay) * dy) / len2)) : 0;
    const px = ax + dx * t;
    const py = ay + dy * t;

    if (Math.hypot(cloud.x - px, cloud.y - py) < cloud.r * 0.8) return true;
  }

  return false;
}

/* =========================================================
   ШАГ ПОЛЯ
   ========================================================= */

/* Поле живёт по правилам модуля (сохнет, тает, уходит в грязь); пятна
   крови на стенах и облака — хранение игры — после. */
export const shagPolya = naMire(POLE.shagPolya);
export function updateField(world, dt) {
  shagPolya(world, dt);

  /* Пятна крови на стенах тускнеют и пропадают. */
  const sten = world.krovSten;
  for (let i = 0; i < sten.length; i += 1) if (sten[i] > 0) sten[i] = Math.max(0, sten[i] - dt);

  for (const cloud of world.clouds) cloud.life -= dt;
  world.clouds = world.clouds.filter((cloud) => cloud.life > 0);
}
