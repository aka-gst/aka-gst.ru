/*
 * ТЕХНОМАГИЯ — навыки: карманник (06.10, слова владельца через координатора).
 *
 * Новых кнопок нет. «ГОВОРИТЬ» (F) у жителя или стражи СЗАДИ — не разговор, а
 * попытка стащить (src/glavnoe/namerenie.js спрашивает tselKarmana и кладёт
 * intent.stash). У мага шанс маленький — 10%, растёт навыком до 70%
 * (model.js, shansKarmana).
 *
 *   УДАЧА   монеты в кошель (world.coinsLeft, 1–3); цель обчищена — второй раз
 *           пусто (событие karmannik { pusto }, без вреда и без роста).
 *   НЕУДАЧА тебе бьют по морде: оглушение KARMAN.udar секунд; стража
 *           настораживается и идёт на шум, жители шумят — их слышно.
 *           Экран шутит: «МАГ ВОРОВАТЬ НЕ УМЕЕТ. В СЛЕДУЮЩИХ ВЕРСИЯХ — ВОР.»
 *   КЛЮЧ    у цели ключа нет: в игре ключи — награды заданий, не карманы.
 *           Если у тела появится поле `nesyot.klyuch` — оно уйдёт в событие.
 *
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: KARMAN.on = false — F сзади снова только говорит;
 * tests/navyki.mjs, «карманник: удача и неудача», обязан покраснеть.
 */

import { TILE_SIZE } from '../level.js';
import { emitNoise } from '../mir/zvuk-chasticy.js';
import { shansKarmana, vkl } from './model.js';
import { ukrastObereg } from '../mir/obereg.js';

export const KARMAN = {
  on: true,
  dosyag: TILE_SIZE * 1.1,   /* от героя до цели */
  szadi: 2.2,                /* рад: цель смотрит не на героя — угол больше этого */
  pauza: 1.5,                /* с между попытками */
  udar: 1,                   /* с оглушения при неудаче */
  shum: 90,                  /* точек: шум драки */
  monety: [1, 3],
};

const delta = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/* Кто стоит спиной в досягаемости: { body, kind } или null. */
export function tselKarmana(world) {
  if (!KARMAN.on || !vkl(world) || !world.player.alive || (world.player.stun || 0) > 0) return null;
  const p = world.player;
  let best = null;
  let bestD = KARMAN.dosyag;
  const kandidaty = [
    ...world.civilians.map((body) => [body, 'zhitel']),
    ...world.enemies.map((body) => [body, 'strazh']),
  ];
  for (const [body, kind] of kandidaty) {
    if (!body.alive || (body.downed || 0) > 0 || body.state === 'chase') continue;
    const d = Math.hypot(body.x - p.x, body.y - p.y);
    if (d >= bestD) continue;
    const toPlayer = Math.atan2(p.y - body.y, p.x - body.x);
    if (delta(body.angle || 0, toPlayer) < KARMAN.szadi) continue;
    best = { body, kind };
    bestD = d;
  }
  return best;
}

/* Попытка (из шага навыков; dobavit передаётся снаружи — нет кольца импортов). */
export function popytkaKarmana(world, dobavit) {
  const n = world.navyki;
  const now = world.clock || 0;
  if (now < (n.popytka || 0)) return null;
  const cel = tselKarmana(world);
  if (!cel) return null;
  const { body, kind } = cel;
  const p = world.player;
  n.popytka = now + KARMAN.pauza;
  if (body.obokran) {
    world.events.push({ type: 'karmannik', ok: null, pusto: true, kind });
    return 'pusto';
  }
  if (Math.random() < shansKarmana(world)) {
    const [lo, hi] = KARMAN.monety;
    const monety = lo + Math.floor(Math.random() * (hi - lo + 1));
    world.coinsLeft = (world.coinsLeft || 0) + monety;
    body.obokran = true;
    /* Оберег Шептунов (src/mir/obereg.js) уходит вместе с монетами. */
    const obereg = ukrastObereg(world, body);
    dobavit(world, 'karmannik', 1.5);
    world.events.push({
      type: 'karmannik', ok: true, monety, kind, klyuch: (body.nesyot && body.nesyot.klyuch) || null,
      /* Чей карман — для закона (src/zakon/rozysk.js): обокраденный ловит только конусом. */
      strazh: kind === 'strazh' ? world.enemies.indexOf(body) : null,
      obereg,
    });
    return 'ok';
  }
  /* Бьют по морде: оглушение, шум; стража — сюда. */
  p.stun = Math.max(p.stun || 0, KARMAN.udar);
  p.vx = 0;
  p.vy = 0;
  world.fx.shake = Math.max(world.fx.shake || 0, 5);
  emitNoise(world, p.x, p.y, KARMAN.shum, 'player');
  if (kind === 'strazh') {
    body.heard = { x: p.x, y: p.y, origin: { x: p.x, y: p.y, source: 'player' } };
    body.state = 'alert';
    body.think = 0;
    body.suspicion = Math.min(1, (body.suspicion || 0) + 0.6);
  }
  dobavit(world, 'karmannik', 0.3);
  world.events.push({ type: 'karmannik', ok: false, kind });
  return 'proval';
}
