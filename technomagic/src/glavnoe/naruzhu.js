/*
 * ТЕХНОМАГИЯ — вход снаружи: window.technomagic (и синоним window.avto)
 * для проверок и съёмки витрины (часть бывшего src/main.js).
 * Ставится при загрузке модуля, сразу после обвязки кнопок.
 */

import { CAMPAIGN } from '../levels.js';
import { createEpisodeShowcase, createShowcase, withSeed } from '../showcase.js';
import { operationResult } from '../operation.js';
import { talkTarget, talkNow, questLog } from '../zhiteli.js';
import { canvas, renderer, input, audio } from './osnova.js';
import { S } from './sostoyanie.js';
import { resize } from './kadr.js';

/*
 * Диагностический вход. Через него проверяется то, что не проверить
 * снаружи: дошло ли нажатие до мира и в каком состоянии игра. Ничего не
 * меняет — только отдаёт ссылки на живые объекты.
 */
/*
 * ВХОД СНАРУЖИ
 * =========================================================
 * Имя своё, а не общее. Раньше здесь стояло window.avto — наследство от
 * прежнего названия игры, — и ровно такое же имя оказалось у соседнего
 * проекта. Две разные игры, две разные сцены, одно имя: на разных
 * страницах это не ломается само, но тот, кто снимает шесть игр по
 * записанному рецепту, применит к одной порядок вызовов другой. Ошибка
 * будет выглядеть как «сцена не работает», а искать её станут в сцене.
 *
 * Старое имя оставлено синонимом: на него могли уже сослаться.
 */
window.technomagic = {
  get world() { return S.world; },
  get scene() { return S.scene; },
  get level() { return S.level; },

  /* Ввод и отрисовка — тоже наружу. Проверить, доходит ли касание до мира
     и во что обходится кадр, иначе нечем: кадровый цикл в отладочных окнах
     не крутится, а спросить напрямую можно всегда. */
  get input() { return input; },
  get renderer() { return renderer; },

  /*
   * ЗВУК НАРУЖУ
   * ---------------------------------------------------------
   * Про звук спорят дольше всего именно потому, что его нельзя
   * предъявить: один говорит «молчит», другой «играет», и оба правы в
   * своём окне. Ручка превращает спор в команду — `technomagic.audio()`
   * отдаёт живой узел, а `.sfx(имя)` роняет в него один звук, и дальше
   * меряется выход, а не намерение.
   *
   * Заведена по просьбе соседней сессии, которая замером на бою нашла у
   * нас неработающий немой флаг. Их довод простой: у ПЕРИМЕТРА такая
   * ручка есть, и она превратила двухчасовой спор двух измерителей в
   * одну строчку.
   */
  audio() { return audio; },
  get view() { return S.lastView; },
  /* Какой вид на экране ('iso' или '2d') и пульт изометрии для проверок
     (src/view3d/igra.js, debug): точка мира → экран, что под указателем,
     ракурс, время кадра. У плоского вида пульта нет — null. */
  get vid() { return renderer.iso ? 'iso' : '2d'; },
  get iso() { return renderer.iso ? renderer.debug : null; },
  get picked() { return S.picked; },
  /* Подсказка лестницы и советы слоя «б» — для проверок: какая ступень
     идёт (guide.step) и что уже показано (needs.shown). Только чтение. */
  get guide() { return S.guide; },
  get needs() { return S.needs; },
  /* Слой «г», только чтение: что на полосе разговора (talkNow), с кем
     можно заговорить (talkTarget), журнал (questLog), какое задание
     ведёт стрелка. */
  talk() { return S.world ? talkNow(S.world) : null; },
  talkTarget() { return S.world ? talkTarget(S.world) : null; },
  quests() { return S.world ? questLog(S.world) : []; },
  get tracked() { return S.tracked; },
  get logVisible() { return S.logVisible; },
  state() {
    return {
      scene: S.scene,
      worldState: S.world?.state ?? null,
      operation: S.world ? operationResult(S.world) : null,
      coreTaken: Boolean(S.world?.core?.taken),
      candleLit: Boolean(S.world?.props.find((prop) => prop.kind === 'candle')?.lit),
      /* Ступень «Лестницы»: сколько рук, какие стихии, каким путём вошёл.
         У старых этажей — null. */
      ladder: S.world?.level?.ladder
        ? { stack: S.world.stackLimit, elements: [...S.world.elements], route: S.world.route }
        : null,
      /* Кольцо: нашлось ли, сколько раз вернуло, на сколько секунд назад
         в последний раз, сколько точек в запасе. Только чтение. */
      kolco: S.world?.kolco
        ? { ...S.world.kolco, points: S.ring ? S.ring.points.length : 0,
          player: { x: Math.round(S.world.player.x), y: Math.round(S.world.player.y), alive: S.world.player.alive } }
        : null,
    };
  },

  /*
   * СНАРЯД ДЛЯ ВИТРИНЫ
   * ---------------------------------------------------------
   * Ставит сцену и отдаёт рычаги: шаг, отрисовку, состояние. Снимает
   * другой — это разделение труда, а не лень: сцену умеет поставить
   * только тот, кто знает игру.
   *
   *   const s = window.technomagic.showcase({ width: 960, height: 540 });
   *   while (s.state().упавших < 2) s.step(1/60);
   *   s.render();                           // кадр в холсте
   *   s.stop();                             // вернуть игру
   *
   * Без аргументов сцена ещё и играет сама, с постоянным шагом: этого
   * хватает, чтобы снять петлю простым захватом холста.
   */
  showcase(options = {}) {
    const seed = options.seed || 20260830;

    /*
     * Размер холста ставит кадровый цикл — а на съёмке он молчит, и без
     * этой строки сцена рисуется в холст по умолчанию, триста на сто
     * пятьдесят. Кадр при этом выходит не пустой, а хуже: почти
     * правильный, только мелкий, и заметить это можно лишь замерив.
     * Поймано счётчиком прозрачных пикселей: их оказалось не ноль.
     *
     * Размер можно задать и прямо — снимающему обычно нужен постоянный
     * кадр, не зависящий от того, каким окном его открыли. А в скрытой
     * вкладке холст вообще не имеет размера, и спросить его не у кого.
     */
    if (options.width && options.height) {
      canvas.style.width = `${options.width}px`;
      canvas.style.height = `${options.height}px`;
      renderer.resize(options.width, options.height, options.dpr || 1);
    } else {
      resize();
    }

    const made = withSeed(seed, () => (
      options.episode
        ? createEpisodeShowcase(CAMPAIGN[0], renderer, {
          width: options.width || window.innerWidth,
          height: options.height || window.innerHeight,
        })
        : createShowcase(CAMPAIGN[0], renderer)
    ));

    document.body.classList.add('is-shooting');

    /* Каждый шаг и каждая отрисовка идут под тем же сидом: иначе искры
       и дым разойдутся на втором прогоне, и «детерминировано» окажется
       неправдой ровно там, где это важнее всего. */
    const wrapped = {
      world: made.world,
      step: (dt) => withSeed((seed + Math.round(made.state().секунд * 1000)) >>> 0,
        () => made.step(dt)),
      /*
       * Сид отрисовки свой на каждый кадр сцены, а не один на все: при
       * общем сиде искры и дуги замирали — каждый кадр рисовал ту же
       * «случайность», и остаточное электричество стояло как картинка.
       * Детерминизм не теряется: номер кадра при повторном прогоне тот же.
       */
      render: () => withSeed((seed + Math.round(made.state().секунд * 60)) >>> 0,
        () => made.render()),
      state: () => made.state(),
      stop() {
        S.shooting = null;
        document.body.classList.remove('is-shooting');
        canvas.style.width = '';
        canvas.style.height = '';
        resize();
        renderer.invalidate();
      },
    };

    /* Кадр рисует обёртка, а не сама сцена: подменять её собственный
       метод — верный способ получить бесконечную рекурсию, что и вышло
       с первой попытки. */
    S.shooting = wrapped;

    if (options.play !== false) {
      const tick = () => {
        if (S.shooting !== wrapped) return;
        wrapped.step(1 / 60);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }

    return wrapped;
  },
};


/*
 * Синоним под прежним именем — временный, до 6 сентября 2026 года.
 * Держится ради ссылок, которые могли остаться снаружи.
 *
 * Срок стоит здесь не для порядка: одна вещь под двумя именами — ровно та
 * болезнь, из-за которой это переименование и понадобилось. Синоним без
 * срока живёт вечно, и через полгода никто не помнит, какое имя
 * настоящее.
 */
window.avto = window.technomagic;

/* Пульт игры (?pult) — отдельно: src/glavnoe/pult-igry.js. */
import { ustanovitPult } from './pult-igry.js';
ustanovitPult();
