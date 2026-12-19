/*
 * ТЕХНОМАГИЯ — мир, часть: igrok.
 *
 * Шаг игрока: движение, прицел, набор очереди и выпуск (updatePlayer).
 *
 * Перенесено дословно из src/world.js (строки 2951–3072) при разрезке
 * 06.10; world.js остался фасадом и отдаёт те же имена, что и раньше.
 */

import { STACK_LIMIT, CHARGE_STEP } from '../vendor/khimiya@1.4.1/magic.js';
import { NOSHA } from '../derevnya/nosha.js';
/* «Толкнул стражника — ударит»: только на этаже с дозором. */
import { stunnedStep } from '../vospriyatie/tolchok.js';
import { PLAYER_SPEED, PLAYER_ACCEL, clamp, turnToward } from './konstanty.js';
import { TILE_SIZE } from '../level.js';
import { putPoKletkam } from '../vvod/ochered.js';
import { moveBody } from './setka.js';
import { emitNoise } from './zvuk-chasticy.js';
import { castForm, releaseStack } from './demony.js';
import { footing, scorch } from './razryad.js';
/* Высота (06.10): залезть, присесть, окно, бочка — src/mir/vysota.js. */
import { vysotaStep, crouchPace, stepSound, afterMove, aloft, VYSOTA } from './vysota.js';
/* Удар посохом (06.10, отзыв часть 7): src/mir/udar.js. */
import { staffStep } from './udar.js';
/* Заряд посоха (06.10, раздел 8) и стихия в руке (свет, треск): */
import { posohShag, oplatitVypusk } from './posoh.js';
import { rukaShag } from './ruka.js';
/* Вор (27.10, src/vor/karman.js): ПУСК с пустой очередью — втянуть, отдать,
   отмычка; украденное в кармане — ноша: шаг медленнее, шум громче. */
import { vorPusk, tempNoshi, shumNoshi, chtoSdelaetPusk } from '../vor/karman.js';
/* Воин (этап 7): поднять и швырнуть по массе (src/voin/brosok.js). */
import { voinPusk, voinPervym, tempVoina, shumVoina, veshchPodRukoy } from '../voin/brosok.js';
/* Шептун (27.10, src/sheptun/zahvat.js): ПУСК по человеку или крысе — захват. */
import { sheptunPusk } from '../sheptun/zahvat.js';
/* Перемещение (этап 5, 27.10): магический полёт и рывок-молния. */
import { polyotShag, polyotPosle, polyotOpora, vetromPodNogi } from './polyot.js';
import { ryvokShag } from './ryvok.js';

/*
 * КУДА СМОТРИТ ГЕРОЙ НА БЕГУ (отзыв Сергея 22.10, п.1: «бежит лицом к
 * прицелу, а не туда, куда бежит»). Бежит с пустыми руками — лицом по
 * ходу. Лицом к прицелу — когда целиться есть чем или человек целится
 * сам: стихия набрана или набирается, луч на замахе, в руках ноша (её
 * бросают по прицелу), правый стик или выбранная цель (intent.celitsya,
 * src/glavnoe/namerenie.js). Стоит — к прицелу, как было.
 *
 * LICO.poHodu = false — поломка для проверки (tests/lico-i-pricel.mjs):
 * прежнее «всегда к прицелу», проверка бега обязана покраснеть.
 */
/*
 * Упор (прогон pD 16.12): герой в тупике у просеки (дерево, стол, река), три
 * клавиши подряд ничего не дали — новичок решил, что ввод завис. Держишь ход,
 * а сдвинулся меньше 0,1 клетки за UPOR.sek — над героем «НЕ ПРОЙТИ», раз в
 * UPOR.pauza секунд. Кнопка без отклика — баг (свод, п.10).
 */
export const UPOR = { on: true, sek: 0.7, pauza: 4 };
function obhodK(world, player) {
  const h = world.hint;
  const c = h && h.target;
  if (!c) return null;
  const kl = (v) => Math.floor(v / TILE_SIZE);
  const put = putPoKletkam(world, [kl(player.x), kl(player.y)], [kl(c.x), kl(c.y)]);
  if (!put || !put.length) return null;
  return put.find((q) => Math.hypot(q.x - player.x, q.y - player.y) > TILE_SIZE * 1.5) || put[put.length - 1];
}
function uporShag(world, player, dt, wish, sdvig) {
  if (!UPOR.on || !world.marks) return;
  if (wish < 0.5 || aloft(player)) { player.upor = 0; return; }
  player.upor = sdvig < TILE_SIZE * 0.1 * dt / UPOR.sek ? (player.upor || 0) + dt : 0;
  if (player.upor < UPOR.sek || (world.time - (player.uporBylo ?? -99)) < UPOR.pauza) return;
  player.uporBylo = world.time;
  world.marks.push({ x: player.x, y: player.y - 30, text: 'НЕ ПРОЙТИ — ОБОЙДИ', life: 1.6, max: 1.6 });
  /* Куда обходить (прогон pG 16.12: «НЕ ПРОЙТИ» видел, куда — нет): над
     первым поворотом пути к цели — «ОБХОД». Цели нет — только слова. */
  const obhod = obhodK(world, player);
  if (obhod) world.marks.push({ x: obhod.x, y: obhod.y - 20, text: 'ОБХОД', big: true, life: 2.4, max: 2.4 });
  world.events.push({ type: 'upor', x: player.x, y: player.y });
}

export const LICO = { poHodu: true };
/* Сколько секунд нажатие ПУСК, пришедшее в откат, ждёт его конца (tests/pusk-odin.mjs). */
export const PUSK_ZHDET = 0.4;

function poHodu(player, intent) {
  if (!LICO.poHodu) return false;
  if (intent.celitsya) return false;
  if (player.stack.length || player.chargeLeft > 0 || player.windup > 0 || player.ruki) return false;
  return true;
}

function updatePlayer(world, dt, intent) {
  const player = world.player;
  if (!player.alive) return;
  /* Облёт с моста (src/hab/prolog.js, mostObzor; Сергей 18.12 «Да,
     останавливать»): пока камера у башни, герой стоит — ввод движения пуст.
     Нажатие режет облёт и снимает стоп (src/view3d/kamera/oblet.js). */
  if (world.prolog && world.prolog.stoyatDo > world.time) intent = { ...intent, moveX: 0, moveY: 0 };
  /* Подоконник (src/mir/vysota.js, VYSOTA.podokonnik): после окна с крыши ход
     снова — только после того, как отпустил. */
  if (player.zhdatOtpuska) {
    if (Math.hypot(intent.moveX || 0, intent.moveY || 0) < 0.3) player.zhdatOtpuska = false;
    else intent = { ...intent, moveX: 0, moveY: 0 };
  }

  /*
   * Набор демона стоит скорости, замах луча — почти всей. Это и есть та
   * ставка, ради которой очередь вообще нужна: чем длиннее, тем дольше
   * стоишь на виду.
   */
  /* В прыжке с разбега пол не держит, не жжёт и не мочит (vysota.js). */
  const air = aloft(player);
  const stand = player.polyot ? polyotOpora(player)
    : air ? { pace: 1, grip: VYSOTA.airControl } : footing(world, player);
  scorch(world, player, dt, air);
  if (!player.alive) return;
  /* Удар посохом (udar.js): замах, удар, сбитые жители встают. Шаг не
     съедает; на подъёме, после падения и сбитым — не замахнуться. */
  staffStep(world, dt, intent);
  /* Заряд копится и тогда, когда героя сбили или он лезет. */
  posohShag(world, dt);

  /* Сбит с ног стражем (src/vospriyatie/tolchok.js): летит и не свой. */
  if (stunnedStep(world, dt, moveBody)) return;

  /* Рывок-молния (ryvok.js): идёт — шаг съеден; прыжок с молнией в руке — начат. */
  if (ryvokShag(world, dt, intent)) return;

  /* Лезет, пролезает в окно или встаёт после падения — шаг съеден. */
  if (vysotaStep(world, dt, intent)) return;
  /* Полёт (polyot.js): поток ловит прыгнувшего, планирование, высота. */
  polyotShag(world, dt, intent);

  const pace = (player.windup > 0 ? 0.35 : (player.chargeLeft > 0 ? 0.55 : 1)) * stand.pace
    * crouchPace(world, player) * (player.ruki ? NOSHA.tempRuki : 1) * tempNoshi(player) * tempVoina(player);
  const speed = PLAYER_SPEED * pace;

  const wish = Math.hypot(intent.moveX, intent.moveY);
  const targetX = wish > 0.001 ? (intent.moveX / Math.max(1, wish)) * speed : 0;
  const targetY = wish > 0.001 ? (intent.moveY / Math.max(1, wish)) * speed : 0;

  const accel = PLAYER_ACCEL * stand.grip;
  player.vx += clamp(targetX - player.vx, -accel * dt, accel * dt);
  player.vy += clamp(targetY - player.vy, -accel * dt, accel * dt);

  const before = Math.hypot(player.vx, player.vy);
  const x0 = player.x, y0 = player.y;
  moveBody(world, player, player.vx * dt, player.vy * dt);
  uporShag(world, player, dt, wish, Math.hypot(player.x - x0, player.y - y0));
  afterMove(world, dt, intent, before);
  polyotPosle(world);

  if (!aloft(player)) player.step += Math.hypot(player.vx, player.vy) * dt;
  if (player.step > 26) {
    player.step = 0;
    /* Шаг по полу — 58 'step', как было; присев — тише, стоя по крыше —
       гул, который слышно внизу (vysota.js, stepSound). */
    const [radius, source] = stepSound(world, player);
    emitNoise(world, player.x, player.y, radius * shumNoshi(player) * shumVoina(player), source);
    world.events.push({ type: 'step' });
  }

  /* Точка прицела (отзыв 22.10, п.13 и 19): снаряд ляжет в неё, а не
     пролетит дальше (demony.js, spawnDaemon). Без точки — как раньше. */
  player.pricel = intent.aimAngle !== null && intent.aimAngle !== undefined && intent.aimPoint
    ? intent.aimPoint : null;
  if (intent.aimAngle !== null && intent.aimAngle !== undefined && !(wish > 0.1 && poHodu(player, intent))) {
    player.angle = intent.aimAngle;
  } else if (wish > 0.1) {
    player.angle = turnToward(player.angle, Math.atan2(player.vy, player.vx), dt * 14);
  }

  player.cooldown = Math.max(0, player.cooldown - dt);
  player.swing = Math.max(0, player.swing - dt);
  player.swingHit = Math.max(0, (player.swingHit || 0) - dt);
  player.flash = Math.max(0, (player.flash || 0) - dt);

  /* Луч на замахе: линию уже видно, отменить нельзя. */
  if (player.windup > 0) {
    player.windup -= dt;
    if (player.windup <= 0 && player.pending) {
      const pending = player.pending;
      player.pending = null;
      castForm(world, pending);
    }
    return;
  }

  /* Сброс набранного: время уже потрачено, но выпустить не туда — хуже. */
  if (intent.dump && (player.stack.length || player.chargeLeft > 0)) {
    if (player.kamenV) { player.kamenV = false; world.events.push({ type: 'kamen', what: 'sgorel' }); }
    player.stack = [];
    player.charging = null;
    player.chargeLeft = 0;
    world.events.push({ type: 'dump' });
  }

  /* Стихии, которой этаж не даёт, у игрока просто нет. Молча — плохо:
     он решит, что кнопка не сработала, а не что стихия не его. */
  /* Посох в сундуке улик (тюрьма деревни, src/derevnya/tyurma.js): колдовать
     нечем — и это говорится, а не молчит. */
  if (intent.charge && player.bezPosoha) {
    world.events.push({ type: 'bez-posoha' });
    intent.charge = null;
  }
  if (intent.charge && !world.elements.includes(intent.charge)) {
    /* «Ещё не открыта» и «не на этом этаже» — разные обещания: первое
       говорит, что она впереди, второе — что искать незачем. Отличает их
       то, ждёт ли эту стихию какой-нибудь ещё не сработавший триггер. */
    const later = world.triggers.some((trigger) => !trigger.fired && trigger.grant === intent.charge);
    world.events.push({ type: 'locked', element: intent.charge, later });
    intent.charge = null;
  }

  /* Руки кончились. Молча — плохо по той же причине, что и с закрытой
     стихией: игрок решит, что кнопка не сработала. Говорится только там,
     где рук меньше трёх, — на старых этажах полная очередь не новость. */
  /* Камень в посохе (деревня, src/derevnya/sled.js): набор сверх рук при
     камне в кармане вставляет его — на один выпуск рукой больше. */
  if (intent.charge && player.stack.length >= world.stackLimit && player.chargeLeft <= 0
      && !player.kamenV && (player.kamni || 0) > 0 && world.stackLimit < STACK_LIMIT) {
    player.kamni -= 1;
    player.kamenV = true;
    world.events.push({ type: 'kamen', what: 'v-posohe', left: player.kamni });
  }
  const ruk = world.stackLimit + (player.kamenV ? 1 : 0);
  if (intent.charge && player.stack.length >= ruk && player.chargeLeft <= 0
      && world.stackLimit < STACK_LIMIT) {
    world.events.push({ type: 'stack-full', limit: ruk });
  }

  if (intent.charge && player.stack.length < ruk && player.chargeLeft <= 0) {
    player.charging = intent.charge;
    player.chargeLeft = CHARGE_STEP;
    world.events.push({ type: 'charge-start', element: intent.charge });
  }

  if (player.chargeLeft > 0) {
    player.chargeLeft -= dt;
    if (player.chargeLeft <= 0) {
      player.stack.push(player.charging);
      player.charging = null;
      world.events.push({ type: 'charge', size: player.stack.length, element: player.stack[player.stack.length - 1] });
    }
  }

  /* Стихия в руке: молния трещит (ruka.js). После набора — тем же кадром. */
  rukaShag(world, dt);

  /* С ношей в руках (деревня, src/derevnya/nosha.js) ПУСК — вылить или
     бросить её: колдовать нечем, руки заняты. */
  /* Воин с ношей (src/voin/brosok.js): ПУСК — швырнуть по прицелу; новое
     нажатие, не удержание того, которым поднял. */
  /* Нажатие, пришедшее в откат, ждёт его конца до PUSK_ZHDET с (приёмка Fable
     27.11: второе касание через 0,3 с после первого терялось молча). */
  if (intent.attack && !player.voinPuskBylo) player.puskV = world.time;
  player.voinPuskBylo = Boolean(intent.attack);
  const puskNovyy = player.puskV != null && world.time - player.puskV <= PUSK_ZHDET && player.cooldown <= 0;
  if (puskNovyy || (player.puskV != null && world.time - player.puskV > PUSK_ZHDET)) player.puskV = null;
  if (puskNovyy && player.cooldown <= 0 && player.ruki && player.ruki.voin) voinPusk(world);
  if ((intent.attack || puskNovyy) && player.cooldown <= 0 && !player.ruki) {
    /*
     * Удар при наборе бросает недобранную стихию и выпускает то, что уже
     * есть: остаться без ответа из-за собственного набора — худшее, что
     * тут может случиться.
     */
    if (player.chargeLeft > 0) {
      player.chargeLeft = 0;
      player.charging = null;
    }

    if (player.stack.length) {
      /* Пустой посох (posoh.js): щёлкнул, очередь осталась в руке. */
      /* Ветер под ноги (polyot.js) — взлёт вместо выстрела; оплата там же. */
      if (vetromPodNogi(world, intent)) { /* съеден полётом */ } else if (oplatitVypusk(world)) releaseStack(world);
    } else if (!puskNovyy) {
      /* Пустая рука — только новым нажатием (разбор Fable 27.11, п.3): касание
         длится 100–200 мс, а откат выпуска 0,12 с — удержание того же касания
         после выпуска давало второе действие («НАБЕРИ СТИХИЮ», «ВТЯНУЛ ОГОНЬ»).
         Поломка для проверки: tests/pusk-odin.mjs. */
    } else if (voinPervym(world) && voinPusk(world)) {
      /* Воин: поднял (src/voin/brosok.js) — у воина первым. */
    } else if (veshchPodRukoy(world, Boolean(chtoSdelaetPusk(world))) && voinPusk(world)) {
      /* Под рукой лёгкая вещь (и со стихией — горящий, мокрый, заряженный ящик,
         khimiya, nositeli.js) — её берут раньше шептуна и вора: «взять и
         кинуть» (Рот 29.11, вариант А; tests/brosok-nositelya.mjs). */
    } else if (!world.hab && sheptunPusk(world, intent, Boolean(chtoSdelaetPusk(world)))) {
      /* Шептун: захват, отказ или прикорм собаки (src/sheptun/zahvat.js).
         В хабе — нет: пустой ПУСК там «захватывал жителя» и отвечал «ДАЛЕКО —
         НЕ ДОТЯНУТЬСЯ» (Сергей 07.12: «не понимаю, как ПУСК работает»); у ПУСКа
         в хабе три смысла — выпустить набранное, втянуть у источника, поднять. */
    } else if (vorPusk(world)) {
      /* Глагол вора: отдал, отмычка или втянул (src/vor/karman.js). */
    } else if (!voinPervym(world) && voinPusk(world)) {
      /* Поднять лёгкое может каждый (src/voin/brosok.js). */
    } else {
      /* Пустая очередь — единственный случай, когда удар ничего не делает. */
      player.cooldown = 0.18;
      /* Посох в уликах (тюрьма) — не «пусто, набери», а «посоха нет». */
      world.events.push({ type: player.bezPosoha ? 'bez-posoha' : 'dry' });
    }
  }

}

/* Для соседних файлов мира (src/mir/); наружу через world.js не выходят. */
export { updatePlayer };
