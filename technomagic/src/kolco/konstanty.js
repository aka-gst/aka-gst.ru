/*
 * Кольцо: числа KOLCO (дальность взгляда, шаг прогона, пределы отката), опасные
 * состояния стражи, что считается уроном.
 */

import { TILE_SIZE } from '../world.js';

export const KOLCO = Object.freeze({
  FOUND_AT: 3,                 /* с от начала этажа: кольцо находит героя */
  PERIOD: 1,                   /* с: раз в столько предлагается точка */
  QUIET: 2,                    /* N, с: без урона */
  THREAT_R: 6 * TILE_SIZE,     /* R: снаряд, взрыв, ток */
  FIRE_R: 1.5 * TILE_SIZE,     /* огонь на полу ближе — не точка */
  ICE_FIRE_R: 3 * TILE_SIZE,   /* лёд рва под ногами тает, если огонь ближе */
  GUARD_SIGHT: 12 * TILE_SIZE, /* страж в тревоге видит героя ближе — не точка */
  GUARD_NEAR: 1.5 * TILE_SIZE, /* неспокойный страж вплотную — не точка */
  LOOK: 3.5,                   /* T, с: прогон вперёд */
  /* Шаг прогона — 1/30: мир с переменным шагом даёт тот же исход при 30
     и 60 кадрах (навык progony, «детерминированный сценарий»), а прогон
     вдвое дешевле. Проверка в tests/kolco.mjs идёт своим шагом 1/60. */
  LOOK_DT: 1 / 30,
  /* Сколько шагов прогона за кадр игры: прогон размазан по кадрам, а не
     встаёт столбом раз в секунду (0.15–0.2 мс шаг на компьютере). */
  LOOK_BUDGET: 6,
  MIN_BACK: 3,                 /* откат не ближе, с */
  KEEP: 15,                    /* и не дальше, с */
  TRAIL: 6,                    /* с следа для политики «назад по следу» */
  TRAIL_STEP: 0.25,
  FLASH_FADE: 1.4,             /* вспышка отката гаснет за 1/1.4 с */
});

/* Состояния стражи, в которых он опасен, если видит. */
export const HOSTILE = new Set(['chase', 'alert', 'search']);

/* Что считается уроном для QUIET: события мира, задевшие героя. */
export function hurtBy(event) {
  if (!event) return false;
  if (event.type === 'ignite' || event.type === 'plunge') return Boolean(event.player);
  return event.type === 'shoved' || event.type === 'shocked-self' || event.type === 'death'
    || event.type === 'backfire';
}
