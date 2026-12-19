/*
 * Лестница: подсказка живёт в мире (hintOf) и проводник createGuide.
 */

import { TILE_SIZE } from '../level.js';
import { ELEMENT_ORDER } from '../vendor/khimiya@1.4.1/magic.js';
import { STEPS } from './shagi.js';

/*
 * ПОДСКАЗКА ЖИВЁТ В МИРЕ, А НЕ ТОЛЬКО В СТРОКЕ
 * =========================================================
 * Приёмка 03.10, пункт 1: на телефоне 375×812 первая подсказка «СОЖГИ
 * ДЕРЕВЯННЫЕ ВОРОТА» видна, а сами ворота — в одиннадцати клетках правее
 * игрока, за краем кадра. Строка говорила «что», но не «где».
 *
 * Поэтому у каждой ступени есть цель — клетка, — и пока ступень не
 * пройдена, она лежит в мире полем `world.hint`:
 *
 *   { step, text, cell: [x, y], target: { x, y }, aim, since }
 *
 * Мир, а не main.js: её читают и отрисовка сверху (кольцо на цели или
 * стрелка у края экрана, src/ukazatel.js), и автонаводка (aim.js), и
 * будущий объёмный вид — одна правда на всех, и прогон в Node видит её
 * так же. `since` — когда ступень началась, по часам этажа: из него
 * счётчик узнаёт, что человек застрял (ladderTick ниже).
 *
 * `world` в start необязателен: проверкам строк он не нужен.
 */
function hintOf(world, stepName, text) {
  const step = STEPS[stepName];
  if (!world || !step || !step.target) return null;
  const [x, y] = step.target(world);
  return {
    step: stepName,
    text,
    cell: [x, y],
    target: { x: (x + 0.5) * TILE_SIZE, y: (y + 0.5) * TILE_SIZE },
    aim: Boolean(step.aim),
    since: world.time,
  };
}

/*
 * `options.touch` — функция «играют пальцем?» (main.js, byTouch): советам
 * слоя «б» нужна клавиша на компьютере и кнопка на телефоне, а палец
 * может появиться посреди попытки. Ступеням лестницы она не нужна.
 */
export const MOMENT_LIFE = 15;

export function createGuide(options = {}) {
  const state = { step: null };
  /* `elements` — что в руке сейчас: подсказка рва строит рецепты из них. */
  const ctx = (world = null) => ({
    touch: Boolean(options.touch && options.touch()),
    elements: world ? world.elements : ELEMENT_ORDER,
  });

  return {
    get step() { return state.step; },

    /* Начать ступень. Возвращает строку, которую надо показать. */
    start(step, world = null) {
      if (!STEPS[step]) return null;
      state.step = step;
      const text = STEPS[step].say(ctx(world));
      if (world) world.hint = hintOf(world, step, text);
      return text;
    },

    /*
     * Совет в момент нужды (moment) без ответа уходит сам через `life`
     * секунд по часам этажа: кольцо на лампе, которую игрок решил обойти,
     * не должно висеть до следующей ступени. Ступени лестницы не уходят.
     */
    expire(world, life = MOMENT_LIFE) {
      const step = STEPS[state.step];
      if (!step || !step.moment || !world || !world.hint) return false;
      if (world.time - world.hint.since < life) return false;
      state.step = null;
      world.hint = null;
      return true;
    },

    /*
     * Ответ на событие мира: { text } — показать, { hide: true } —
     * убрать, null — молчать. Мир передаётся ради набранной очереди:
     * подсказка про вторую стихию смотрит, что уже в руке. Цель на
     * экране живёт столько же, сколько ступень: успех её снимает, смена
     * строки — нет (клетка та же, меняются только слова).
     */
    feed(world, event) {
      const step = STEPS[state.step];
      if (!step) return null;

      if (step.done(event, world)) {
        state.step = null;
        if (world) world.hint = null;
        return { text: step.success, success: true };
      }

      /* Совет ответил на действие, которое не помогло (монету не услышали). */
      if (step.react) {
        const text = step.react(event, world);
        if (text) {
          if (world && world.hint) world.hint.text = text;
          return { text };
        }
      }

      if (step.next && event.type === 'charge') {
        const text = step.next(world.player.stack, world);
        if (!text) return null;
        if (world.hint) world.hint.text = text;
        return { text };
      }

      /* Выпустил, а мир не ответил — вернуть задачу на экран. Сброс
         очереди — то же самое. */
      if (event.type === 'dump' || (event.type === 'daemon' && step.next)) {
        const text = step.say(ctx(world));
        if (world && world.hint) world.hint.text = text;
        return { text };
      }

      return null;
    },
  };
}
