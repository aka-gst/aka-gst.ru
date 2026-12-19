/*
 * ДЫРЯВЫЙ КАРМАН — первое знакомство с монетой (27.10, идея Сергея через
 * координатора, к «Пойман с поличным», src/zakon/rozysk.js).
 *
 * Обходчик площади один раз за прохождение роняет монету, проходя мимо
 * рынка, когда герой рядом и видит его. Монета падает за спиной обходчика
 * и звенит (тот же звон, что у брошенной, src/vospriyatie/moneta.js):
 *   * сам обходчик звона не слышит — идёт дальше («не заметил»);
 *   * жители в радиусе звона оборачиваются на него — и видят, кто
 *     поднимет (rozysk.js, ZVON);
 *   * герой подходит и поднимает её ПУСКом, как лежащее ведро (ногами чужую
 *     не подбирают: прохожий на дороге вором не становится), — засчёт:
 *     событие coin-picked с полем chuzhaya. Чужая монета на глазах —
 *     преступление 'karman' (svideteli.js, crimeOf), торговка орёт, розыск.
 * Так игрок в первый раз узнаёт, что монета звенит при падении и что звон
 * слышат, — через ошибку, без подсказки текстом.
 *
 * С этой монеты на этаже включается система монет (world.coins): кнопка
 * «МОНЕТА» появляется, когда монета впервые в руках, а не с первой секунды.
 *
 * Данные — level.dyryavyyKarman: { strazh: [x, y] клетка поста обходчика,
 * zona: [x0, y0, x1, y1] где он роняет, geroyKletok: дальность героя }.
 * Поломка для проверки: KARMAN_DYRA.on = false — монета не падает никогда.
 */

import { TILE_SIZE } from '../level.js';
import { hasSight } from '../mir/telo.js';

export const KARMAN_DYRA = { on: true, otstup: 0.7 * TILE_SIZE, skorost: 60 };

const vZone = (zona, body) => {
  const x = Math.floor(body.x / TILE_SIZE);
  const y = Math.floor(body.y / TILE_SIZE);
  return x >= zona[0] && x <= zona[2] && y >= zona[1] && y <= zona[3];
};

/* Обходчик этажа: страж, стоявший в первом кадре на клетке поста (пост
   потом ходит по распорядку — поэтому номер запоминается сразу). */
export function obkhodchik(world, spec) {
  if (world.dyraStrazh === undefined) {
    const [cx, cy] = spec.strazh;
    world.dyraStrazh = world.enemies.findIndex((g) => Math.floor(g.home.x / TILE_SIZE) === cx
      && Math.floor(g.home.y / TILE_SIZE) === cy);
  }
  return world.enemies[world.dyraStrazh] || null;
}

/* Уронить монету за спиной стража. Возвращает монету или null. */
export function uronitMonetu(world, g) {
  if (!world.coins) world.coins = [];
  if (world.coinsLeft === undefined) world.coinsLeft = 0;
  /* За спиной — против хода, если идёт; стоит — против взгляда. */
  const a = Math.hypot(g.vx || 0, g.vy || 0) > 5 ? Math.atan2(-(g.vy || 0), -(g.vx || 0)) : (g.angle || 0) + Math.PI;
  const c = {
    x: g.x + Math.cos(a) * KARMAN_DYRA.otstup * 0.3,
    y: g.y + Math.sin(a) * KARMAN_DYRA.otstup * 0.3,
    vx: Math.cos(a) * KARMAN_DYRA.skorost,
    vy: Math.sin(a) * KARMAN_DYRA.skorost,
    left: KARMAN_DYRA.otstup,
    landed: false,
    t: 0,
    vladelec: world.enemies.indexOf(g),
  };
  world.coins.push(c);
  world.events.push({ type: 'moneta-upala', x: c.x, y: c.y, strazh: c.vladelec });
  return c;
}

/* Шаг мира: один раз за прохождение. */
export function shagDyry(world) {
  const spec = world.level && world.level.dyryavyyKarman;
  if (!KARMAN_DYRA.on || !spec || world.dyraKarmana) return;
  const p = world.player;
  if (!p.alive || world.state !== 'play') return;
  const g = obkhodchik(world, spec);
  if (!g || !g.alive || g.downed > 0 || g.state !== 'idle') return;
  if (!vZone(spec.zona, g)) return;
  if (Math.hypot(g.x - p.x, g.y - p.y) > (spec.geroyKletok || 9) * TILE_SIZE) return;
  if (!hasSight(world, p.x, p.y, g.x, g.y)) return;
  world.dyraKarmana = { t: world.time, strazh: world.enemies.indexOf(g) };
  uronitMonetu(world, g);
}
