/*
 * ТЕХНОМАГИЯ — мир, часть: shag.
 *
 * Шаг мира: update — порядок всего кадра; выдача ступеней «Лестницы»
 * (grantElement, raiseStack, триггеры), выход, замедление, замеченные тела.
 *
 * Перенесено дословно из src/world.js (строки 2659–2950) при разрезке
 * 06.10; world.js остался фасадом и отдаёт те же имена, что и раньше.
 */

import { TILE, TILE_SIZE, blocksMove } from '../level.js';
import { buildFlowField } from '../ai.js';
import { BY_EVENT } from '../vendor/khimiya@1.4.1/trace.js';
import { updateField } from '../field.js';
import { perekidShag } from './perekid.js';
import { grohotShag } from './grohot.js';
import { molvaShag } from '../hab/molva.js';
import { tolkiShag } from '../zhiteli/tolki.js';
import { STACK_LIMIT, ELEMENTS } from '../vendor/khimiya@1.4.1/magic.js';
import { updateOperation } from '../operation.js';
/* Зрение и тревога МГС — общий модуль stels-ii (src/vendor/). Работают только на
   этажах с флагом `watchful`; остальные этажи их не видят вовсе. */
import { updateAlarm, sightMul, CALM } from '../vendor/stels-ii@1.0.0/alarm.js';
import { canSee } from '../vendor/stels-ii@1.0.0/vision.js';
/* Свет МГС (light.js дословно) и наши источники — только на этаже, который
   назвал свои лампы («Башня»); остальные этажи света не получают вовсе. */
import { updateLighting, seen as litTarget } from '../vospriyatie/svet.js';
/* Монета МГС — только на этаже, который назвал число монет. */
import { throwCoin, stepCoins } from '../vospriyatie/moneta.js';
/* «Толкнул стражника — ударит»: только на этаже с дозором. */
import { bumpGuards } from '../vospriyatie/tolchok.js';
import { corpseSeen, noticeSleepers, REAKCII } from '../vospriyatie/reakcii.js';
import { stepSchedules } from '../rasporyadok.js';
import { shagReakciy } from '../zhiteli/reakcii-tablica.js';
import { shagObraza } from '../zhiteli/obraz.js';
/* Свидетели, донос, кража ядра (слой «в») — только на этаже с дозором. */
import { updateWitnesses } from '../vospriyatie/svideteli.js';
/* Слой «г»: жители, разговоры, задания «Башни» (src/zhiteli.js). */
import { updateResidents } from '../zhiteli.js';
import { stepKarma } from '../karma.js';
import { stepPodgotovka, fearProbe } from '../podgotovka.js';
import { SLOW_SCALE, TOUCHED_ALIVE, SLOW_WINDOW, NOT_YOURS, SLOW_TIME } from './konstanty.js';
import { tileIndex, moveBody, fling, tileAt, FLING_SPEED } from './setka.js';
import { shagKrovi } from './krov.js';
import { shagMasla, shagHimii } from '../khimiya-mir.js';
import { shagSledov, dozorPepelishcha, shagObkhoda } from './sledy-pozhara.js';
import { raiseOperationAlarm } from './pitanie.js';
import { hasSight } from './telo.js';
import { emitNoise } from './zvuk-chasticy.js';
import { WITNESS_SIGHT } from './stoikost.js';
import { runBeats } from './cepochka.js';
import { podlit } from './obryv.js';
import { zametitDvor } from '../dvor-sled.js';
import { zametitSvechu } from '../svecha-sled.js';
import { zametitKomnatu } from '../komnata/schyot.js';
import { zametitHranilishche } from '../hab/bashnya-sposoby.js';
import { zametitDerevnyu } from '../derevnya/sled.js';
import { shagDverey } from './dveri.js';
import { shagNavykov, karmanKadra } from '../navyki/rost.js';
/* Звание и вор (этап 7, 27.10): звание из навыков, карман, пломбы. */
import { shagZvaniya } from '../navyki/zvanie.js';
import { shagZnakomyh } from '../pamyat/znakomye.js';
import { shagKarmana } from '../vor/karman.js';
import { shagPlomb } from '../vor/plomby.js';
/* Шептун (этап 7, 27.10): захват разума, звери, наблюдатель поручения. */
import { shagZahvata, zakrepitZahvat } from '../sheptun/zahvat.js';
import { shagZverey } from '../sheptun/zveri.js';
import { shagNablyudateley } from '../sheptun/nablyudatel.js';
import { shagNachala } from '../derevnya2/nachalo.js';
import { splashWater } from './sled.js';
import { scorch } from './razryad.js';
import { updatePlayer } from './igrok.js';
/* Воин (этап 7): ноша над головой, тлеющее, отбитое «своё» (src/voin/). */
import { nestiShag } from '../voin/brosok.js';
import { shagVoina } from '../voin/shag.js';
import { updateEnemy } from './vrag.js';
import { updateBullets, updateLoose } from './snaryady.js';
/* Объекты (docs/OBEKTY.md): физика, толкание, огонёк. Пустой список — ничего. */
import { stepObekty } from '../obekty/shag.js';
import { shagVozvrata } from './vozvrat.js';
import { shagZakona } from '../zakon/rozysk.js';
import { shagDyry } from '../zakon/dyryavyy-karman.js';
import { shagUbezhishcha } from '../zakon/ubezhishche.js';
import { shagPodkrepleniya } from '../zakon/podkreplenie.js';
import { shagSundukov } from './sunduk.js';
import { dosobratKvesty } from '../kvesty/dvizhok.js';
import { shagMest } from '../pamyat/proshchenie.js';
/* Прошлые «я» (этап 14): запись прохождения, призраки, реплики о прошлом. */
import { shagProshlogo } from '../derevnya2/prizrak.js';
/* Часы деревни: утро, день, вечер, ночь (src/chasy.js, этап 18). */
import { shagChasov } from '../chasy.js';

/* =========================================================
   ШАГ МИРА
   ========================================================= */

export function update(world, dt, intent) {
  world.events.length = 0;

  /*
   * Часы мира идут НАСТОЯЩИМ временем, а не замедленным: иначе окно, в
   * котором считаются три правила, растягивалось бы вместе с миром, и
   * замедление продлевало бы само себя.
   */
  const real = dt;
  world.clock = (world.clock || 0) + real;

  if (world.slow > 0) {
    world.slow = Math.max(0, world.slow - real);
    dt *= SLOW_SCALE;
  }

  /* Стоп-кадр в момент удара: он и делает попадание «мясным». */
  if (world.fx.hitstop > 0) {
    world.fx.hitstop -= dt;
    dt = Math.min(dt, 0.004);
  }

  world.fx.shake = Math.max(0, world.fx.shake - dt * 26);
  world.fx.flash = Math.max(0, world.fx.flash - dt * 3.2);
  world.fx.punch = Math.max(0, world.fx.punch - dt * 4);

  runBeats(world, dt);
  /* «Лаборатория»: стихии, нажатые между кадрами (src/laboratoriya.js). */
  if (world.laboratoriya) for (const primenit of world.laboratoriya.ochered.splice(0)) primenit();

  if (world.charged) {
    world.charged.life -= dt;
    if (world.charged.life <= 0) world.charged = null;
  }

  /* Огонь по помеченному горючему (src/mir/perekid.js). */
  perekidShag(world);
  /* Грохот по расписанию уровня (src/mir/grohot.js). */
  grohotShag(world);
  /* Молва деревни-хаба о пройденном месте (src/hab/molva.js). */
  molvaShag(world);
  /* Толки: житель у остывшего пепелища говорит о нём (src/zhiteli/tolki.js). */
  tolkiShag(world);

  if (world.residual) {
    world.residual.life -= dt;
    if (world.residual.life <= 0) world.residual = null;
  }

  /* Метка «бьёт током» гаснет сама — её носят живые, игрок и тела. */
  world.player.zap = Math.max(0, (world.player.zap || 0) - dt);
  for (const enemy of world.enemies) enemy.zap = Math.max(0, (enemy.zap || 0) - dt);
  for (const corpse of world.corpses) {
    if (corpse.zap) corpse.zap = Math.max(0, corpse.zap - dt);
  }

  if (world.state === 'play') world.time += dt;
  /* Часть суток сменилась — событие до всех, кто его читает в этом кадре. */
  shagChasov(world);
  /* Живые двери: кто у проёма — та открыта (src/mir/dveri.js). */
  shagDverey(world, dt);

  /* Тревога МГС распадается сама: ТРЕВОГА → ПОИСК → НАСТОРОЖЕ → тихо.
     `engaged` выводится из неё, а не хранится (см. noteAlarm). */
  if (world.trevoga) {
    updateAlarm(world.trevoga, dt);
    world.engaged = world.trevoga.state !== CALM;
  }

  /* Масло: пожар бежит по луже, вода под маслом (модуль khimiya, maslo.js). */
  shagMasla(world, dt);
  updateField(world, dt);
  /* «В крови»: смывается водой, тускнеет (src/mir/krov.js). */
  shagKrovi(world, dt);
  /* Химия предметов: горение стоя, остывание, пар (модуль khimiya, zhizn.js). */
  shagHimii(world, dt);
  /* Последствия остаются: копоть и зола на партию (src/mir/sledy-pozhara.js). */
  shagSledov(world);
  dozorPepelishcha(world, TILE_SIZE, blocksMove);
  shagObkhoda(world, dt, TILE_SIZE);
  /* Колодец подливает лужи (src/mir/obryv.js). */
  podlit(world, dt);
  /* Захват (src/sheptun/zahvat.js): ходьба и ПУСК ведут чужое тело, герою —
     пустое намерение (стоит беззащитным). Дальше по кадру все видят его. */
  intent = shagZahvata(world, dt, intent);
  updatePlayer(world, dt, intent);
  nestiShag(world, dt);
  stepObekty(world, dt, intent);
  /* Расходное (сено, кусты, бочки) возвращается не на глазах (vozvrat.js). */
  shagVozvrata(world);
  /* Дырявый карман обходчика: монета падает сама (src/zakon/). */
  shagDyry(world);
  /* Монета: бросок — намерение (точка в мире), полёт и звон — шаг мира. */
  if (world.coins) {
    if (intent && intent.throwCoin && world.player.alive) throwCoin(world, intent.throwCoin);
    stepCoins(world, dt, emitNoise, intent);
  }
  /* Карман — до свидетелей: кражу этого кадра видят в этом же кадре. */
  karmanKadra(world, intent);
  bumpGuards(world);
  runTriggers(world);
  updateOperation(world, dt);
  tryExit(world);

  world.flowTimer -= dt;
  const playerCell = tileIndex(world, world.player.x, world.player.y);
  if (world.flowTimer <= 0 || playerCell !== world.flowFrom) {
    world.flow = buildFlowField(world, world.player.x, world.player.y);
    /* Волна осторожных — только если на этаже кто-то видел, как жжёт своих. */
    const probe = fearProbe(world);
    world.flowWary = probe ? buildFlowField(world, world.player.x, world.player.y, probe) : null;
    world.flowFrom = playerCell;
    world.flowTimer = 0.2;
  }

  /* Освещённость игрока — до того, как стражи на него посмотрят. */
  updateLighting(world, dt);

  for (const enemy of world.enemies) updateEnemy(world, enemy, dt);
  /* Крыса и собака шептуна, письмо в подполе (src/sheptun/zveri.js). */
  shagZverey(world, dt);
  for (const body of [...world.civilians, ...(world.hostage ? [world.hostage] : [])]) {
    if (!body.alive) continue;
    scorch(world, body, dt);
    body.zap = Math.max(0, (body.zap || 0) - dt);
    /* Хрупкость от мороза проходит — у жителя так же, как у стража
       (vrag.js). До 06.10 житель оставался хрупким навсегда (решение
       Сергея: одинаково для всех). */
    if (body.brittle > 0) body.brittle = Math.max(0, body.brittle - dt);
  }

  updateBullets(world, dt);
  shagVoina(world, dt);
  updateLoose(world, dt);

  for (const noise of world.noises) noise.life -= dt;
  world.noises = world.noises.filter((n) => n.life > 0);

  world.marks = world.marks.filter((mark) => {
    mark.life -= dt;
    mark.y -= dt * 26;
    return mark.life > 0;
  });

  for (const corpse of world.corpses) {
    corpse.twitch = Math.max(0, corpse.twitch - dt);
    if (corpse.fall > 0) corpse.fall = Math.max(0, corpse.fall - dt);

    /* Летящее тело едет и сбивает, пока не остановится. */
    if (Math.hypot(corpse.vx || 0, corpse.vy || 0) > 4) {
      moveBody(world, corpse, corpse.vx * dt, corpse.vy * dt);
      /* Отлёт от удара (krov.js) соседей не сбивает; брошенное тело — как было. */
      if (!corpse.otlet || Math.hypot(corpse.vx, corpse.vy) >= FLING_SPEED * 2) fling(world, corpse, null);
      corpse.vx *= 0.9;
      corpse.vy *= 0.9;
    }
  }

  noticeBodies(world);
  noticeSleepers(world);
  updateWitnesses(world, dt);
  /* Разговоры и задания — после свидетелей: донос этого кадра уже виден. */
  /* Карма — до жителей: убийство этого кадра уже знают те, кто видел,
     и жители в этом же кадре отвечают на него отказом и провалом. */
  stepKarma(world);
  stepPodgotovka(world, dt);
  updateResidents(world, dt, intent);
  shagNablyudateley(world, dt);
  /* Закон UO: звон, розыск, зеваки, улики (src/zakon/rozysk.js). */
  shagZakona(world);
  /* Прощение: пройденное место забывает смерти (src/pamyat/proshchenie.js). */
  if (world.mesta) shagMest(world);
  /* Убежище у должника (src/zakon/ubezhishche.js). */
  shagUbezhishcha(world);
  /* Убил стражника — пришли трое (src/zakon/podkreplenie.js). */
  shagPodkrepleniya(world);
  /* Сундуки: искра в замке, открыли — разряд (src/mir/sunduk.js). */
  shagSundukov(world, dt);
  /* Жители и стража реагируют на огонь — таблицей (деревня v2). */
  shagReakciy(world, dt);
  /* Образ игрока у жителей: поступки, слухи, поведение (деревня v2). */
  shagObraza(world, dt);
  stepSchedules(world, dt);
  /* «Двор алхимика»: след способа — из событий этого кадра (src/dvor-sled.js). */
  zametitDvor(world);
  zametitSvechu(world);
  /* «Комната»: магия и первое заклинание для квитанции (src/komnata/schyot.js). */
  zametitKomnatu(world);
  zametitHranilishche(world);
  /* Деревня: след прохождения и камни посоха (src/derevnya/sled.js). */
  zametitDerevnyu(world, intent, splashWater);
  /* Прошлые «я» (src/derevnya2/prizrak.js): только этаж v2. */
  shagProshlogo(world, dt);
  /* Навыки: рост от последствий этого кадра (src/navyki/rost.js). */
  shagNavykov(world, dt, intent);
  shagZvaniya(world);
  /* Знакомые фразы: «знаю, но не помню откуда» (src/pamyat/znakomye.js). */
  shagZnakomyh(world, dt);
  shagKarmana(world, dt);
  shagPlomb(world);
  /* Начало деревни v2: шкала, уровни, стихии по нужде (src/derevnya2/nachalo.js). */
  shagNachala(world, dt);
  /* Замедление на серию смертей — драма боя; в «Лаборатории» её нет. */
  if (!world.laboratoriya) maybeSlow(world);

  if (world.decals.length > 420) world.decals.splice(0, world.decals.length - 420);
  /* Захваченное стоит там, куда его привёл человек (src/sheptun/zahvat.js). */
  zakrepitZahvat(world);
  /* Квесты: события, пришедшие после них, — им в следующий кадр. */
  dosobratKvesty(world);
  /* Место хаба с выходом «по делу» (src/hab/hab.js, vyhod): «Свеча» открывает
     выход, когда упавшая свеча подожгла сено, а не на входе. */
  const v = world.vyhodPo;
  if (v && !world.exitOpen && world.events.some((e) => e.type === v.type && (!v.vid || e.vid === v.vid))) {
    world.exitOpen = true;
    world.events.push({ type: 'cleared' });
  }
}

/*
 * ЛЕСТНИЦА: СТУПЕНЬ ПРИХОДИТ У ПРЕПЯТСТВИЯ
 * =========================================================
 * Стихия и рука выдаются не по таймеру и не в меню, а там, где без них
 * дальше не пройти: вошёл в прямоугольник — получил. Это всё, что мир
 * знает о «Лестнице»; что сказать при этом игроку, решает не он
 * (src/lestnica.js), — мир только объявляет событие `unlock`.
 *
 * Выдача — функции, а не запись в поле: их же зовут и прогоны, и
 * событие должно уйти в обоих случаях одинаково.
 */
/*
 * `banner` — строка для крупной плашки (отзыв 04.10, п.16: «ТЫ УЗНАЛ
 * НОВЫЙ НАВЫК — большими буквами»). Мир её только кладёт в событие;
 * рисует экран (main.js), и не обязан ею пользоваться.
 */
const STACK_BANNER = { 2: 'ДВЕ РУКИ — СМЕШИВАЙ ДВЕ СТИХИИ', 3: 'ТРИ РУКИ — ЛУЧ, ПРОБОЙ, ВСПЫШКА' };

export function grantElement(world, element, trigger = null) {
  if (world.elements.includes(element)) return false;
  world.elements.push(element);
  world.events.push({
    type: 'unlock', kind: 'element', element, trigger,
    banner: `ТЫ УЗНАЛ НОВЫЙ НАВЫК: ${ELEMENTS[element].name} ${ELEMENTS[element].key}`,
  });
  return true;
}

export function raiseStack(world, size, trigger = null) {
  const next = Math.min(STACK_LIMIT, size);
  if (next <= world.stackLimit) return false;
  world.stackLimit = next;
  world.events.push({
    type: 'unlock', kind: 'stack', size: next, trigger,
    banner: `ТЫ УЗНАЛ НОВЫЙ НАВЫК: ${STACK_BANNER[next] || `${next} РУКИ`}`,
  });
  return true;
}

function runTriggers(world) {
  if (!world.triggers.length || !world.player.alive) return;
  const tx = Math.floor(world.player.x / TILE_SIZE);
  const ty = Math.floor(world.player.y / TILE_SIZE);

  for (const trigger of world.triggers) {
    if (trigger.fired) continue;
    const [x0, y0, x1, y1] = trigger.rect;
    if (tx < x0 || tx > x1 || ty < y0 || ty > y1) continue;
    trigger.fired = true;
    if (trigger.grant) grantElement(world, trigger.grant, trigger.id);
    if (trigger.stack) raiseStack(world, trigger.stack, trigger.id);
    if (trigger.route && !world.route) {
      world.route = trigger.route;
      world.events.push({ type: 'route', route: trigger.route });
    }
  }
}

export function tryExit(world) {
  if (!world.exitOpen || world.state !== 'play'
    || tileAt(world, world.player.x, world.player.y) !== TILE.EXIT) return false;
  if (world.operation && !world.operation.coreTaken) return false;
  world.state = 'clear';
  if (world.operation) world.operation.escaped = true;
  world.events.push({ type: 'exit' });
  return true;
}

/*
 * Решение о замедлении принимается в конце шага, когда события кадра уже
 * все на месте. Раньше — значит судить по половине кадра: цепь по воде
 * успевает породить и «разряд», и «убил», и по первому из них ещё ничего
 * не видно.
 */
function maybeSlow(world) {
  if (!world.recent) world.recent = [];

  let живое = null;
  for (const event of world.events) {
    const rule = BY_EVENT[event.type];
    if (rule) world.recent.push({ t: world.clock, rule });
    if (TOUCHED_ALIVE.has(event.type)) живое = event;
  }

  /* Окно скользит по настоящему времени и чистится здесь же, чтобы
     список не рос весь этаж. */
  while (world.recent.length && world.clock - world.recent[0].t > SLOW_WINDOW) {
    world.recent.shift();
  }

  if (world.slow > 0) return;          /* уже идёт — не продлевать */
  if (!живое) return;                  /* обстановку ломать можно молча */
  if (!NOT_YOURS.has(живое.cause)) return;  /* в это ты целился сам */

  /*
   * Добивающий удар — третье происшествие, а не довесок к двум. В цепи
   * по воде мир делает ровно три вещи: вскрыл бочку, пустил разряд,
   * убил, — но названных правил там два, потому что у смерти своего
   * имени в словаре нет. Считать только имена значило бы требовать
   * четырёх событий вместо трёх и не срабатывать никогда: первая
   * версия так и не сработала ни разу.
   */
  const разных = new Set(world.recent.map((r) => r.rule));
  if (разных.size + 1 < 3) return;

  world.slow = SLOW_TIME;
  world.events.push({ type: 'slow', rules: [...разных], cause: живое.cause });
}

/*
 * ТЕЛО НА ПОЛУ ВИДНО ОСТАЛЬНЫМ
 * =========================================================
 * До сих пор мир не замечал тел вовсе: можно было положить пятерых на
 * глазах у шестого, и он ходил дозором мимо. Тревогу поднимала только
 * увиденная смерть — сам миг, — а всё, что осталось лежать после,
 * становилось частью обстановки.
 *
 * Правило одно и на труп, и на лежачего: разбирать их было бы враньём
 * в очевидную сторону — вырубленного замечают, а убитого нет.
 *
 * Оно же назначает цену вырубанию. Оглушённый лежит на виду девять
 * секунд, и всё это время он — улика. Убитый лежит вечно, но убийство
 * слышно сразу. Один способ платит шумом сейчас, другой — сроком
 * потом, и оба остаются в ходу.
 */
function noticeBodies(world) {
  /* Манекены «Лаборатории» тел не замечают. */
  if (world.engaged || world.laboratoriya) return;

  for (const enemy of world.enemies) {
    if (!enemy.alive || enemy.downed > 0) continue;
    if (enemy.state === 'chase') continue;
    /* Захваченный шептуном смотрит чужими глазами — тревогу не поднимает. */
    if (enemy.zahvachen) continue;

    /* Видит ли этот страж тело. На этаже с дозором — конусом МГС, как и
       игрока; на остальных — прежним кругом. */
    const seesBody = (тело) => {
      if (world.trevoga) return canSee(world, enemy, litTarget(world, тело), sightMul(world.trevoga));
      const gap = Math.hypot(enemy.x - тело.x, enemy.y - тело.y);
      return gap <= WITNESS_SIGHT && hasSight(world, enemy.x, enemy.y, тело.x, тело.y);
    };

    for (const тело of world.corpses) {
      if (!seesBody(тело)) continue;
      /* «Башня»: труп — крик «Убит! Тревога!» (06.10, п.3.10, reakcii.js). */
      if (world.trevoga) corpseSeen(world, enemy, тело);
      raiseOperationAlarm(world, 'body', true, тело.x, тело.y);
      return;
    }

    for (const другой of world.enemies) {
      if (другой === enemy || !другой.alive || !(другой.downed > 0)) continue;
      if (!seesBody(другой)) continue;
      /* «Башня»: спящего не объявляют, а идут будить (reakcii.js,
         noticeSleepers ниже по кадру); тревога — когда разбудят. */
      if (world.trevoga && REAKCII.tend) continue;
      raiseOperationAlarm(world, 'body', true, другой.x, другой.y);
      return;
    }
  }
}
