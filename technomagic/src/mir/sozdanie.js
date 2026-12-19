/*
 * ТЕХНОМАГИЯ — мир, часть: sozdanie.
 *
 * Создание мира: createWorld — всё состояние этажа из описания уровня.
 *
 * Перенесено дословно из src/world.js (строки 718–993) при разрезке
 * 06.10; world.js остался фасадом и отдаёт те же имена, что и раньше.
 */

import { nalitLuzhi } from './obryv.js';
import { sozdatPosoh } from './posoh.js';
import { ENTITY, TILE_SIZE } from '../level.js';
import { buildFlowField } from '../ai.js';
import { GROUND, createField, FIRE_CATCH } from '../field.js';
import { STACK_LIMIT, ELEMENT_ORDER } from '../vendor/khimiya@1.4.1/magic.js';
import { createOperation } from '../operation.js';
/* Зрение и тревога МГС — общий модуль stels-ii (src/vendor/). Работают только на
   этажах с флагом `watchful`; остальные этажи их не видят вовсе. */
import { createAlarm } from '../vendor/stels-ii@1.0.0/alarm.js';
/* Свет МГС (light.js дословно) и наши источники — только на этаже, который
   назвал свои лампы («Башня»); остальные этажи света не получают вовсе. */
import { createLighting } from '../vospriyatie/svet.js';
/* Монета МГС — только на этаже, который назвал число монет. */
import { createCoins, layCoins } from '../vospriyatie/moneta.js';
import { nadetOberegi } from './obereg.js';
/* Свидетели, донос, кража ядра (слой «в») — только на этаже с дозором. */
import { initWitnesses } from '../vospriyatie/svideteli.js';
/* Слой «г»: жители, разговоры, задания «Башни» (src/zhiteli.js). */
import { initResidents } from '../zhiteli.js';
/* Квесты данными и записная книжка героя (src/kvesty/). */
import { nachatKvesty } from '../kvesty/dvizhok.js';
import { nachatKnizhku } from '../kvesty/knizhka.js';
import { createKarma } from '../karma.js';
import { initPodgotovka } from '../podgotovka.js';
import { BODY, rand } from './konstanty.js';
import { buildCircuits } from './pitanie.js';
import { openExit } from './smert.js';
/* Объекты (docs/OBEKTY.md, шаг 1): бочки, свечи, ящики со своей физикой.
   Этаж без `objects` получает пустой список и ведёт себя как раньше. */
import { sozdatSloy } from '../obekty/shag.js';
import { nachatDerevnyu } from '../derevnya/sled.js';
import { nachatDveri } from './dveri.js';
import { nachatPoligon } from '../poligon/ogon.js';
import { sozdatNavyki } from '../navyki/model.js';

/* =========================================================
   СОЗДАНИЕ МИРА
   ========================================================= */

export function createWorld(level) {
  const world = {
    level,
    w: level.w,
    h: level.h,
    tiles: Uint8Array.from(level.tiles),

    /* Какие стихии даёт этаж. Не свойство игрока, а свойство комнаты:
       чужой этаж по ссылке обязан открыться так же, как у автора. */
    elements: level.elements && level.elements.length ? [...level.elements] : [...ELEMENT_ORDER],

    /*
     * Сколько рук. Раньше это была константа на всю игру, и стихии
     * открывались, а глубина — нет: тройное заклинание было доступно с
     * первой секунды. Теперь у этажа может быть своя ступень, и её можно
     * поднять посреди этажа (см. триггеры ниже). Этаж, который молчит,
     * получает три, как и раньше.
     */
    stackLimit: Math.max(1, Math.min(STACK_LIMIT, level.stack ?? STACK_LIMIT)),

    /* Прямоугольники «вошёл — получил». Срабатывают один раз за попытку:
       копия на мир, а не флаг на уровне, иначе перезапуск начинал бы
       этаж уже со всеми руками. */
    triggers: (level.triggers || []).map((trigger) => ({ ...trigger, fired: false })),
    route: null,

    /* Сколько стихий было в очереди, чьё действие идёт прямо сейчас:
       двойное это изменило мир или тройное — видно только здесь. */
    casting: 0,

    player: {
      x: level.spawn.x * TILE_SIZE + TILE_SIZE / 2,
      y: level.spawn.y * TILE_SIZE + TILE_SIZE / 2,
      vx: 0, vy: 0,
      angle: (level.spawn.angle || 0) * (Math.PI / 4),
      alive: true,
      cooldown: 0,
      swing: 0,
      step: 0,

      /* Очередь демонов: что набрано, что набирается, что вот-вот вылетит. */
      stack: [],
      charging: null,
      chargeLeft: 0,
      windup: 0,
      pending: null,

      /* Высота (src/mir/vysota.js): ступень опоры, видимая высота для
         отрисовки, присед. Читается только на этаже с `vertikal`. */
      level: 0,
      z: 0,
      crouch: false,

      /* Заряд посоха (src/mir/posoh.js): лимит по договору с «Облмагсбытом». */
      posoh: sozdatPosoh(level),
    },

    enemies: [],
    civilians: [],
    hostage: null,
    core: null,
    props: [],
    bullets: [],
    particles: [],
    pops: [],
    blasts: [],
    decals: [],
    casings: [],
    noises: [],
    corpses: [],

    /*
     * Этаж спит, пока смерть не заметили. Не «пока никто не умер»: убитый
     * в стороне, которого никто не видел и не слышал, тревоги не поднимает.
     * Именно это и делает тихую фазу игрой, а не паузой перед боем — см.
     * witnessed() ниже и thinkEnemy: до тревоги враги не гонятся.
     */
    engaged: false,

    /*
     * Тревога МГС — только на этаже с дозором (см. noteAlarm). На
     * остальных null, и каждая ветка, которая о ней спрашивает, молча
     * идёт старым путём: восемь этажей кампании ведут себя как вели.
     */
    trevoga: level.watchful ? createAlarm() : null,
    /* Этаж с высотой: крыши, окна, бочку можно катать (src/mir/vysota.js). */
    vertikal: Boolean(level.vertikal),

    time: 0,
    kills: 0,
    total: 0,
    state: 'play',
    exitOpen: false,
    alarm: 0,
    systemic: level.systemic ? { actions: 0, last: '' } : null,
    operation: createOperation(level.operation),
    /* Навыки (src/navyki/): только на этаже с флагом `navyki` (деревня). */
    navyki: level.navyki ? sozdatNavyki() : null,

    flow: null,
    flowTimer: 0,
    flowFrom: -1,

    fx: { shake: 0, hitstop: 0, flash: 0, punch: 0 },
    beats: [],
    charged: null,

    /* Питание этажа. Пока есть — силовые двери держат. */
    powered: true,

    /*
     * Всплывающие подписи прямо в мире: «+300 ПО ВОДЕ» там, где это
     * случилось. Ответ на вопрос «а это вообще засчиталось?» должен
     * приходить в момент действия и на месте действия — в углу экрана
     * его читают уже после того, как перестали смотреть.
     */
    marks: [],
    events: [],
  };

  /* Носители: те же громилы, но со своей стихией — она их и защищает. */
  const SHIELD_BY_TYPE = { 7: 'fire', 8: 'water', 9: 'wind', 10: 'earth', 11: 'bolt' };

  for (const entity of level.entities) {
    const x = entity.x * TILE_SIZE + TILE_SIZE / 2;
    const y = entity.y * TILE_SIZE + TILE_SIZE / 2;

    if (entity.type === ENTITY.CIVIL || entity.type === ENTITY.HOSTAGE) {
      const body = {
        kind: entity.type === ENTITY.CIVIL ? 'civil' : 'hostage',
        x, y, vx: 0, vy: 0,
        angle: (entity.angle || 0) * (Math.PI / 4),
        alive: true,
        downed: 0,
        burning: 0,
        zap: 0,
        wet: 0,
        radius: BODY,
        released: false,
        rescued: false,
      };
      if (entity.type === ENTITY.CIVIL) world.civilians.push(body);
      else world.hostage = body;
      continue;
    }

    if (entity.type === ENTITY.CORE || entity.type === ENTITY.CANDLE) {
      const prop = {
        kind: entity.type === ENTITY.CORE ? 'core' : 'candle',
        x, y,
        radius: entity.type === ENTITY.CORE ? 11 : 7,
        taken: false,
        lit: false,
      };
      world.props.push(prop);
      if (entity.type === ENTITY.CORE) world.core = prop;
      continue;
    }

    if (SHIELD_BY_TYPE[entity.type]) {
      world.enemies.push({
        kind: 'carrier',
        weapon: 'bat',
        ammo: 0,
        hp: 2,
        element: SHIELD_BY_TYPE[entity.type],
        resist: SHIELD_BY_TYPE[entity.type],
        x, y, vx: 0, vy: 0,
        home: { x, y },
        angle: (entity.angle || 0) * (Math.PI / 4),
        alive: true,
        downed: 0,
        stagger: 0,
        state: 'idle',
        think: rand(0, 1.2),
        heard: null,
        suspicion: 0,
        windup: 0,
        cooldown: rand(0, 0.5),
        step: 0,
      });
      world.total += 1;
      continue;
    }

    if (entity.type === 0 || entity.type === 1) {
      /*
       * Стихия дальнобойного берётся из его клетки, а не из случая: этаж
       * должен выглядеть одинаково при каждом заходе, иначе выученная
       * комната перестаёт быть выученной.
       */
      /*
       * Стихия дальнобойного берётся из стихий этажа, а не из всех пяти:
       * иначе на первом этаже в игрока летит молния, которой он ещё не
       * видел, и цвет снаряда перестаёт быть инструкцией.
       */
      const palette = world.elements;
      const element = palette[(entity.x + entity.y * 2) % palette.length];

      world.enemies.push({
        kind: entity.type === 0 ? 'thug' : 'caster',
        weapon: entity.type === 0 ? 'bat' : 'hex',
        element: entity.type === 0 ? null : element,
        /* Своя стихия не берёт: чем светится, тем его не убить. */
        resist: entity.type === 0 ? null : element,
        ammo: 99,
        x, y, vx: 0, vy: 0,
        home: { x, y },
        angle: (entity.angle || 0) * (Math.PI / 4),
        alive: true,
        downed: 0,
        stagger: 0,
        state: 'idle',
        think: rand(0, 1.2),
        heard: null,
        suspicion: 0,
        windup: 0,
        cooldown: rand(0, 0.5),
        step: 0,
      });
      world.total += 1;
      continue;
    }

    /* Типы 3 и 4 — оружие на полу из старых кодов. Подбирать нечего,
       поэтому они просто пропускаются: чужой код всё равно откроется. */
  }

  /*
   * Пост дозорного. На этаже с дозором страж не бродит взглядом наугад,
   * а держит направление, с которым поставлен (угол сущности на карте),
   * — как пост без осмотра в МГС. Отошёл на шум — вернётся сюда же и
   * повернётся туда же: иначе после первой приманки этаж расползается,
   * и выученная комната перестаёт быть выученной.
   */
  if (world.trevoga) {
    for (const enemy of world.enemies) {
      enemy.post = { x: enemy.home.x, y: enemy.home.y, angle: enemy.angle };
      /* Оглядка поста (lestnica.js, GLANCES): раз в минуту назад, на то,
         что стережёт спиной. Берётся у сущности карты на той же клетке. */
      const spec = level.entities.find((e) => e.glance
        && (e.x + 0.5) * TILE_SIZE === enemy.home.x && (e.y + 0.5) * TILE_SIZE === enemy.home.y);
      if (spec) enemy.post.glance = { ...spec.glance, angle: spec.glance.angle * (Math.PI / 4) };
    }
    initWitnesses(world);
    /* Обереги Шептунов на стражниках (src/mir/obereg.js). */
    nadetOberegi(world, level);
  }

  /* Пустая комната — задача на материал и путь, а не на несуществующую
     зачистку. Выход всё равно отделён реальными препятствиями карты. */
  if (world.operation || level.openExit) world.exitOpen = true;
  else if (world.total === 0) openExit(world);

  createField(world);
  /* Лаборатория химии (src/laboratoriya.js): ячейки для кнопок стихий, и
     стражники в ней стоят — они подопытные. Поле только у неё: у прочих
     этажей мир тот же, что был. */
  /* Очередь стихий — своя у каждого мира: кнопка жмётся между кадрами,
     а события мира в начале кадра стираются; стихия, применённая мимо
     кадра, ломала бы предметы без звука и подписи. Мир применяет её
     внутри кадра (shag.js). */
  if (level.laboratoriya) world.laboratoriya = { ...level.laboratoriya, ochered: [] };
  /* Лужи у колодца (src/mir/obryv.js): вода, которую колодец подливает. */
  nalitLuzhi(world, level);
  /* Стража, которая тушит огонь в своём углу (поручение «тушить»,
     src/podgotovka/), — с начала этажа, а не после того, как при ней
     сожгли своего («Двор алхимика»: копна загорелась — бегут с ведром). */
  if (level.tushat) for (const e of world.enemies) e.douser = true;
  /* Деревня: камни посоха и память прошлых прохождений (src/derevnya/sled.js). */
  if (level.derevnya) nachatDerevnyu(world, level);
  /* Живые двери — открываются, когда к ним подошли (src/mir/dveri.js). */
  nachatDveri(world, level);
  /* Полигон метрик героя: полосы вечного огня (src/poligon/uroven.js). */
  if (level.poligon) nachatPoligon(world, level);
  world.obekty = sozdatSloy(world, level);
  buildCircuits(world, level);
  if (Array.isArray(level.lamps)) createLighting(world, level);
  if (level.coins || level.coinSpots) createCoins(world, level.coins || 0);
  if (level.coinSpots) layCoins(world, level.coinSpots);

  /*
   * Огонь, который горит, пока его не зальют. Обычный пожар гаснет сам
   * через шесть секунд, и преграду из него можно переждать — такая
   * преграда не учит воде ничему. Этот держится вечно и уходит ровно от
   * того, что гасит любой пожар: вода, пар, грязь, мороз (field.js, meet).
   */
  for (const [x, y] of level.fires || []) {
    const at = y * world.w + x;
    world.ground[at] = GROUND.FIRE;
    world.groundLife[at] = Number.POSITIVE_INFINITY;
    world.groundAge[at] = FIRE_CATCH + 1;
  }

  /* Жители «Башни» (слой «г»): у кого какие слова и задания. Этаж без
     `residents` — как был. */
  /* Карма (src/karma.js): на любом этаже, пусть пустая, — экран читает её всегда. */
  world.karma = createKarma();
  /* Записная книжка героя — до квестов: их условия видят и её. */
  nachatKnizhku(world);
  if (level.residents || level.zhiteli) {
    initResidents(world);
    nachatKvesty(world);
  }
  /* Склад плащей (src/podgotovka.js): только этаж с `sklad`. */
  initPodgotovka(world);

  world.flow = buildFlowField(world, world.player.x, world.player.y);
  world.flowWary = null;
  return world;
}
