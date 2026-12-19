/*
 * ЛЕСТНИЦА РЕАКЦИИ СТРАЖИ (отзыв 06.10, п.3.9; до того — «толкнул
 * стражника — ударит», слой «б», 03.10.2026)
 * =========================================================
 * Слово Сергея 06.10: «почему враг меня убивает просто так при виде
 * меня? Он сначала говорит „не толкай меня, не трогай“, а уже потом —
 * если ты не отстаёшь». Ты житель; страж не бросается на тебя за то,
 * что ты прошёл мимо. Ступени — у каждого стража свои (enemy.grudge):
 *
 *   0 → 1  ПРЕДУПРЕДИЛ. Увидел в открытом месте (дозор МГС довёл
 *          внимание до конца — ai.js, watchNotice) или в него вошли
 *          ногами. Говорит («Проходи», «Не толкайся»), смотрит вслед.
 *          Ни урона, ни тревоги.
 *   1 → 2  ОТТОЛКНУЛ. Второй толчок или стоишь у него под носом
 *          (ближе APPROACH дольше LINGER секунд). Отброс на клетку с
 *          лишним, 0.7 с не свой, набранное слетает; идёт посмотреть,
 *          куда ушёл. Тревоги нет.
 *   2 → 3  БОЙ. Третий толчок или опять стоишь вплотную — погоня, крик,
 *          ТРЕВОГА МГС с местом игрока (noteAlarm 'spot').
 *
 * Обида гаснет: GRUDGE_DECAY секунд без новой ступени — на ступень
 * вниз. Отстал — через минуту снова прохожий.
 *
 * ЗАСТАВА (поле уровня `guarded`: мост у старта). Мост — не дом, но
 * и не проходной двор: страж его стережёт (урок монеты, отзыв 04.10,
 * п.15). Увидел на мосту — «Стой! Мост закрыт» и смотрит: отошёл назад
 * (на полторы клетки дальше от него) — застава снята, ты прохожий;
 * стоишь или идёшь дальше у него на виду GATE_GRACE секунд — бой.
 * Толчка здесь нет: через мост он не толкается, он стережёт. С монетой
 * он смотрит в другую сторону, и лестница не начинается вовсе.
 *
 * Что лестницу НЕ проходит, а сразу бой (как было до 06.10):
 *   * ЗАКРЫТОЕ МЕСТО (поле уровня `closed`: зал ядра, подвал, сторожка,
 *     боковой проход с устьем). Там «увидел» — вор в доме, а не
 *     прохожий; тихие пути «Башни» стоят на этом (tests/lestnica.mjs,
 *     раздел Е, отрицательные контроли);
 *   * ТРЕВОГА или ПОИСК на этаже — ищут чужого, а ты подходишь;
 *   * ЯДРО В РУКАХ — вор;
 *   * ПРЕСТУПЛЕНИЕ НА ГЛАЗАХ (убийство, нападение, поджог, взлом, кража;
 *     svideteli.js, crimeOf) — страж, видевший и тебя, гонится сразу
 *     (crimeSeen ниже).
 *
 * Слова — событие `speech` (кто, что, где, почему) и строка над головой
 * в world.marks: пузырь видно в мире, экран может нарисовать свой.
 *
 * Отброс без флага `shove`: брошенное тело разбивается о стену уже со
 * 105 px/с (world.js, moveBody), а отброшенный стражем человек должен
 * удариться и встать, а не умереть о кладку. Скорость 240 < 300 —
 * порога своего хода, — поэтому стена его просто останавливает.
 *
 * Только на этаже с дозором (world.trevoga): на старых этажах игрок
 * проходит сквозь врагов, как проходил.
 *
 * Поломка для проверки (п.6): `LADDER.on = false` — лестницы нет, как
 * 03.10: толчок сразу отбрасывает, второй за 12 с — тревога; увидел —
 * бой. Проверки tests/lestnica-strazhi.mjs обязаны от неё покраснеть.
 */

import { noteAlarm, emitNoise, hasSight, TILE_SIZE } from '../world.js';
import { CALM, CAUTION, sightMul } from '../vendor/stels-ii@1.0.0/alarm.js';
import { canSee } from '../vendor/stels-ii@1.0.0/vision.js';
import { seen as litTarget } from './svet.js';
import { RUKA, vRuke } from '../mir/ruka.js';
/* Навык «Убеждение» (src/navyki/): на сотне стража терпит втрое дольше. */
import { terpenie } from '../navyki/model.js';
import { vRozyske } from '../zakon/rozysk.js';
import { angleDiff } from '../vendor/stels-ii@1.0.0/vision.js';
import { GUARD } from '../vendor/stels-ii@1.0.0/tuning.js';

const TOUCH = 21;          /* два тела по 9 и запас: вошёл — значит коснулся */
const INTO = 30;           /* шёл НА него, а не мимо: проекция скорости, px/с */
export const SHOVE_SPEED = 240;
export const SHOVE_STUN = 0.7;
export const REPEAT = 12;  /* старое правило (LADDER.on = false): второй толчок за столько секунд — тревога */
const COOLDOWN = 0.8;      /* один толчок — одно касание, а не каждый кадр */

export const LADDER = { on: true, crime: true };
/* «Под носом»: ближе этого к предупредившему стражу… */
export const APPROACH = 1.6 * TILE_SIZE;
/* …дольше стольких секунд подряд — следующая ступень. */
export const LINGER = 2.5;
/* Ступень гаснет за столько секунд без новой. */
export const GRUDGE_DECAY = 25;
/* Между двумя ступенями не меньше этого: толчок и бой в соседних кадрах
   читаются как одно — «убил сразу». */
const STEP_GAP = 1.0;

const SAY = {
  sight: ['Проходи. Не задерживайся.', 'Чего встал? Проходи.', 'Иди своей дорогой.'],
  gate: ['Стой! Мост закрыт.', 'Куда? Назад!'],
  gateGo: ['Сказал — назад!'],
  bump: ['Не толкайся.', 'Эй! Не трогай.', 'Смотри, куда прёшь.'],
  shove: ['Сказано — не лезь!', 'Пошёл вон!'],
  fight: ['Ну всё, допросился!', 'Стража! Сюда!'],
  crime: ['Стоять! Видел!', 'Держи его!'],
  /* Стихия в руке (06.10, src/mir/ruka.js): контролёр «Облмагсбыта» видит
     набранное — предупреждает, а не бьёт тревогу. */
  staff: ['Опусти посох! Пломбу сорву.', 'Посох — вниз. Не по договору колдуешь.', 'Убери искры, пока не оштрафовал.'],
};
let saidCounter = 0;
const pickLine = (list) => list[(saidCounter++) % list.length];

/* Сказать вслух: событие для экрана и строка над головой. */
export function speak(world, body, text, who = 'guard', why = null) {
  if (world.marks) world.marks.push({ x: body.x, y: body.y - 20, text, big: false, life: 2.4, max: 2.4, speech: true, kto: body });
  world.events.push({ type: 'speech', who, text, why, x: body.x, y: body.y });
}

function inRects(rects, x, y) {
  if (!rects) return false;
  const cx = Math.floor(x / TILE_SIZE);
  const cy = Math.floor(y / TILE_SIZE);
  return rects.some(([x0, y0, x1, y1]) => cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1);
}
/* С пропуском (деревня v2, src/derevnya/zamki.js: player.propusk) места из
   level.propuskZony — не закрытые и не застава: двор подстанции по пропуску. */
const poPropusku = (world, x, y) => Boolean(world.player && world.player.propusk)
  && inRects(world.level && world.level.propuskZony, x, y);
/* В закрытом ли месте точка (поле уровня `closed`: [x0, y0, x1, y1] в клетках). */
export const inClosed = (world, x, y) => inRects(world.level && world.level.closed, x, y) && !poPropusku(world, x, y);
/* На заставе ли (поле уровня `guarded`). */
export const inGuarded = (world, x, y) => inRects(world.level && world.level.guarded, x, y) && !poPropusku(world, x, y);
/* Сколько секунд стоять на заставе после «стой», пока страж не пойдёт навстречу. */
export const GATE_GRACE = 1.0;
/* Окрикнувший следит за тобой и спиной на столько (без стены между). */
const GATE_WATCH = 5 * TILE_SIZE;

/* Идёт ли лестница прямо сейчас. Нет — прежнее правило: увидел — бой. */
export function ladderApplies(world) {
  if (!LADDER.on || !world.trevoga) return false;
  const state = world.trevoga.state;
  if (state !== CALM && state !== CAUTION) return false;
  if (world.operation && world.operation.coreTaken) return false;
  /* Розыск (src/zakon/rozysk.js): тебя ищут — увидел, значит бой. */
  if (vRozyske(world)) return false;
  return !inClosed(world, world.player.x, world.player.y);
}

function decay(world, enemy) {
  if (!(enemy.grudge > 0) || enemy.grudge >= 3) return;
  if (world.time - (enemy.grudgeAt || 0) < GRUDGE_DECAY) return;
  enemy.grudge -= 1;
  enemy.grudgeAt = world.time;
  world.events.push({ type: 'grudge', level: enemy.grudge, x: enemy.x, y: enemy.y });
}

function readyForStep(world, enemy) {
  return world.time - (enemy.grudgeAt ?? -Infinity) >= STEP_GAP;
}

/* Ступень 1: сказал. Ни урона, ни тревоги — смотрит вслед. */
function warn(world, enemy, why) {
  enemy.grudge = 1;
  enemy.grudgeAt = world.time;
  enemy.watching = 3;
  enemy.linger = 0;
  const gx = world.player.x - enemy.x;
  const gy = world.player.y - enemy.y;
  const gd = Math.hypot(gx, gy) || 1;
  enemy.gate = why === 'gate' ? { dist: gd, ux: gx / gd, uy: gy / gd } : null;
  enemy.gateLinger = 0;
  world.events.push({ type: 'warn', why, level: 1, x: enemy.x, y: enemy.y });
  speak(world, enemy, pickLine(SAY[why] || SAY.sight), 'guard', why);
}

/* Ступень 3: бой — погоня, крик, ТРЕВОГА с местом игрока. */
function fight(world, enemy, why, line = SAY.fight) {
  const p = world.player;
  enemy.grudge = 3;
  enemy.grudgeAt = world.time;
  enemy.state = 'chase';
  enemy.lost = 0;
  emitNoise(world, enemy.x, enemy.y, 240, 'shout');
  speak(world, enemy, pickLine(line), 'guard', why);
  world.events.push({ type: 'spot', x: enemy.x, y: enemy.y, cause: why });
  noteAlarm(world, 'spot', p.x, p.y);
}

/*
 * Увидел игрока и понял (ai.js, watchNotice). true — лестница ответила
 * сама (предупредил или промолчал: уже предупреждал), false — лестница
 * не про этот случай, дальше прежнее правило (бой).
 */
export function sightWarn(world, enemy) {
  if (!ladderApplies(world)) return false;
  decay(world, enemy);
  /* Стихия в руке (src/mir/ruka.js): «Опусти посох!» — та же ступень 1,
     не тревога. Уже предупреждённый говорит это один раз, без ступени. */
  const posoh = RUKA.preduprezhdenie && vRuke(world.player).size > 0
    && !inGuarded(world, world.player.x, world.player.y);
  if (!(enemy.grudge > 0)) {
    warn(world, enemy, posoh ? 'staff' : inGuarded(world, world.player.x, world.player.y) ? 'gate' : 'sight');
    if (posoh) enemy.posohSkazal = world.time;
  } else {
    enemy.watching = Math.max(enemy.watching || 0, 1);
    if (posoh && world.time - (enemy.posohSkazal ?? -Infinity) > GRUDGE_DECAY) {
      enemy.posohSkazal = world.time;
      world.events.push({ type: 'warn', why: 'staff', level: enemy.grudge, x: enemy.x, y: enemy.y });
      speak(world, enemy, pickLine(SAY.staff), 'guard', 'staff');
    }
  }
  return true;
}

/*
 * ПРЕСТУПЛЕНИЕ НА ГЛАЗАХ. Зовётся из svideteli.js с преступлениями кадра.
 * Страж, который видит игрока в миг преступления, — гонится сразу, без
 * лестницы: это уже не «толкнул», а «убил/поджёг при мне».
 */
export function crimeSeen(world, crimes) {
  if (!LADDER.on || !LADDER.crime || !world.trevoga || !crimes.length) return 0;
  const p = world.player;
  if (!p.alive) return 0;
  const target = litTarget(world, p);
  let seenBy = 0;
  for (const guard of world.enemies) {
    if (!guard.alive || guard.downed > 0 || guard.state === 'chase') continue;
    if (!canSee(world, guard, target, sightMul(world.trevoga))) continue;
    /* Обокраденный ловит, только если смотрит на вора: чутьё спиной у
       кармана не в счёт (src/zakon/rozysk.js). */
    const zhertva = crimes.every((c) => c.kind === 'karman' && c.zhertva !== null && world.enemies[c.zhertva] === guard);
    if (zhertva && Math.abs(angleDiff(Math.atan2(p.y - guard.y, p.x - guard.x), guard.angle || 0)) > GUARD.half) continue;
    fight(world, guard, `crime-${crimes[0].kind}`, SAY.crime);
    seenBy += 1;
  }
  return seenBy;
}

/*
 * Стоит под носом у предупредившего. Шаг мира, зовётся из bumpGuards.
 * Мера — «видит и ближе APPROACH», копится, пока так; ушёл — сброс.
 */
function approachStep(world, dt) {
  const p = world.player;
  for (const enemy of world.enemies) {
    if (!enemy.alive || enemy.downed > 0 || enemy.state === 'chase') continue;
    decay(world, enemy);
    if (!(enemy.grudge > 0)) { enemy.linger = 0; continue; }
    const dist = Math.hypot(enemy.x - p.x, enemy.y - p.y);
    const sight = hasSight(world, enemy.x, enemy.y, p.x, p.y);
    const near = dist < APPROACH && sight;
    /* Застава: сказал «стой» — смотрит, послушались ли. Отошёл от него
       на полторы клетки дальше, чем был, — послушался, застава снята.
       Стоит или идёт дальше у него на виду GATE_GRACE секунд — бой:
       через мост он не толкается, он стережёт. */
    if (enemy.gate) {
      /* Окрикнувший уже не стоит столбом — он следит: видно ли в конусе
         или просто нет стены между ними ближе GATE_WATCH (пробежать у него
         за спиной впритирку — тоже «на виду»). */
      const seesNow = canSee(world, enemy, litTarget(world, p), sightMul(world.trevoga))
        || (dist < GATE_WATCH && sight);
      /* «Назад» — это назад: с моста и в ту сторону, откуда пришёл
         (по ту же сторону от стража, что и в миг окрика). Пробежать мимо
         него — не «отошёл», хоть расстояние и растёт. */
      const back = (p.x - enemy.x) * enemy.gate.ux + (p.y - enemy.y) * enemy.gate.uy > 0;
      if (back && !inGuarded(world, p.x, p.y) && dist > enemy.gate.dist + 1.5 * TILE_SIZE) {
        enemy.gate = null;
        enemy.gateLinger = 0;
      } else {
        enemy.gateLinger = seesNow ? (enemy.gateLinger || 0) + dt : Math.max(0, (enemy.gateLinger || 0) - dt);
        if (enemy.gateLinger >= GATE_GRACE * terpenie(world)) {
          enemy.gate = null;
          enemy.gateLinger = 0;
          fight(world, enemy, 'gate', SAY.gateGo);
          return;
        }
      }
    }
    enemy.linger = near ? (enemy.linger || 0) + dt : 0;
    if (enemy.linger < LINGER * terpenie(world) || !readyForStep(world, enemy)) continue;
    enemy.linger = 0;
    const dx = enemy.x - p.x;
    const dy = enemy.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    if (enemy.grudge >= 2) fight(world, enemy, 'linger');
    else shoved(world, enemy, dx / d, dy / d, 'linger');
    return;
  }
}

export function bumpGuards(world, dt = 1 / 60) {
  if (!world.trevoga) return;
  const p = world.player;
  if (!p.alive || (p.stun || 0) > 0) return;
  for (const enemy of world.enemies) {
    if (!enemy.alive || enemy.downed > 0 || enemy.stagger > 0) continue;
    if (enemy.state === 'chase') continue;
    if ((enemy.bumpCd || 0) > world.time) continue;
    /* Стоящий на бочке или крыше в стража не входит (высота, 06.10). */
    if ((p.level || 0) > 0) continue;
    const dx = enemy.x - p.x;
    const dy = enemy.y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist > TOUCH || dist < 0.01) continue;
    const into = (p.vx * dx + p.vy * dy) / dist;
    if (into < INTO) continue;
    bumped(world, enemy, dx / dist, dy / dist);
    return;
  }
  if (LADDER.on) approachStep(world, dt);
}

/* Вошли ногами. По лестнице: сказал → оттолкнул → бой. */
function bumped(world, enemy, ux, uy) {
  enemy.bumpCd = world.time + COOLDOWN;
  enemy.bumps = (enemy.bumps || 0) + 1;
  enemy.angle = Math.atan2(-uy, -ux);
  if (!LADDER.on) { shoved(world, enemy, ux, uy, 'bump'); return; }
  decay(world, enemy);
  const level = enemy.grudge || 0;
  if (level <= 0) { warn(world, enemy, 'bump'); return; }
  if (!readyForStep(world, enemy)) return;
  if (level === 1) shoved(world, enemy, ux, uy, 'bump');
  else fight(world, enemy, 'bump');
}

function shoved(world, enemy, ux, uy, why = 'bump') {
  const p = world.player;
  const repeat = !LADDER.on && enemy.bumpAt !== undefined && world.time - enemy.bumpAt <= REPEAT;
  enemy.bumpAt = world.time;
  enemy.bumpCd = world.time + COOLDOWN;
  if (LADDER.on) {
    enemy.grudge = 2;
    enemy.grudgeAt = world.time;
  }

  /* Удар: отбросить и сбить с ног. */
  p.vx = ux * -SHOVE_SPEED;
  p.vy = uy * -SHOVE_SPEED;
  p.stun = SHOVE_STUN;
  p.stack = [];
  p.charging = null;
  p.chargeLeft = 0;
  enemy.angle = Math.atan2(-uy, -ux);
  enemy.swing = 0.16;
  world.fx.shake = Math.max(world.fx.shake, 4);

  if (!repeat) {
    /* Подозрение: развернулся и идёт посмотреть, без тревоги. */
    enemy.state = 'alert';
    enemy.heard = { x: p.x, y: p.y, origin: { x: p.x, y: p.y, source: 'shove' } };
    enemy.think = 0;
    world.events.push({ type: 'shoved', x: enemy.x, y: enemy.y, repeat: false, bumps: enemy.bumps, why });
    if (LADDER.on) speak(world, enemy, pickLine(SAY.shove), 'guard', 'shove');
    return;
  }

  /* Старое правило: второй раз — бьёт всерьёз: погоня, крик, ТРЕВОГА. */
  enemy.state = 'chase';
  enemy.lost = 0;
  emitNoise(world, enemy.x, enemy.y, 240, 'shout');
  world.events.push({ type: 'shoved', x: enemy.x, y: enemy.y, repeat: true, bumps: enemy.bumps });
  world.events.push({ type: 'spot', x: enemy.x, y: enemy.y, cause: 'shove' });
  noteAlarm(world, 'spot', p.x, p.y);
}

/*
 * Сбитый с ног: летит, тормозит, не управляется. Зовётся из updatePlayer
 * вместо обычного шага, пока `stun` не истёк. Возвращает true, если шаг
 * съеден оглушением.
 */
export function stunnedStep(world, dt, moveBody) {
  const p = world.player;
  if (!((p.stun || 0) > 0)) return false;
  p.stun = Math.max(0, p.stun - dt);
  const drag = Math.pow(0.9, dt * 60);
  p.vx *= drag;
  p.vy *= drag;
  moveBody(world, p, p.vx * dt, p.vy * dt);
  return true;
}
