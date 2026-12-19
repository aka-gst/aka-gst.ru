/*
 * Подготовка: поручение — назначить, вести, сорвать (автомат стража поверх тревоги МГС).
 */

import { TILE, TILE_SIZE } from '../level.js';
import { ogonNaKletke } from '../field.js';
import { hasSight, splashWater, turnToward } from '../world.js';
import { pathStep } from '../ai.js';
import { CALM, CAUTION, ALERT } from '../vendor/stels-ii@1.0.0/alarm.js';
import { RULES, SKLAD, CLOAK, DOUSE } from './konstanty.js';
import { within, nearestWater, fireInArea, centreOf, throwSpot, vidnoOgon } from './poisk.js';
import { stepSklad, setGear, wetCloak } from './snaryazhenie.js';

/* =========================================================
   ПОРУЧЕНИЕ: назначить, вести, сорвать
   ========================================================= */

function start(world, enemy, task, phase, goal) {
  enemy.task = task;
  enemy.taskPhase = phase;
  enemy.taskGoal = goal;
  enemy.taskWait = 0;
  enemy.taskStall = 0;
  world.events.push({ type: 'poruchenie', task, what: 'nachal', x: enemy.x, y: enemy.y });
}

function end(enemy) {
  enemy.task = null;
  enemy.taskPhase = null;
  enemy.taskGoal = null;
  enemy.taskWait = 0;
  enemy.carry = null;
}

/*
 * Начать тушить по реакции (src/zhiteli/reakcii-tablica.js, «страж
 * тушит»): то же поручение, что у видевшего, как жгли своего, — к воде,
 * черпает, плещет. Позвавший шум (heard) снимается: он пришёл на огонь.
 * Ответ — начал ли.
 */
export function nachatTushenie(world, enemy) {
  if (!RULES.douse || enemy.task || enemy.state === 'chase' || (enemy.downed || 0) > 0) return false;
  const water = nearestWater(world, enemy);
  if (!water) return false;
  enemy.heard = null;
  if (enemy.state !== 'idle') enemy.state = 'alert';
  start(world, enemy, 'tushit', 'k-vode', water);
  return true;
}

/* Сорвать поручение. Ведро — на пол (лужа у ног), за плащом — забыл. */
export function cancelTask(world, enemy, why) {
  if (!enemy.task) return;
  const task = enemy.task;
  if (enemy.carry === 'voda') {
    splashWater(world, enemy.x, enemy.y, TILE_SIZE * 0.6);
    world.events.push({ type: 'tushit', what: 'uronil', x: enemy.x, y: enemy.y });
  }
  if (task === 'za-plashchom') enemy.wantsCloak = false;
  end(enemy);
  world.events.push({ type: 'poruchenie', task, what: 'sorvano', why, x: enemy.x, y: enemy.y });
}

function interrupted(world, enemy) {
  if (!RULES.interrupt) return null;
  if (enemy.state === 'chase') return 'zametil';
  if (enemy.heard) return 'uslyshal';
  if (enemy.state === 'search') return 'obysk';
  const alarm = world.trevoga ? world.trevoga.state : CALM;
  if (alarm === ALERT) return 'trevoga';
  if (enemy.task === 'tushit' && alarm !== CALM && alarm !== CAUTION) return 'trevoga';
  return null;
}

function free(enemy) {
  return enemy.state === 'idle' || (enemy.state === 'alert' && !enemy.heard);
}

function assign(world, enemy) {
  if (!free(enemy) || world.time < (enemy.shockUntil || 0)) return;
  const alarm = world.trevoga ? world.trevoga.state : CALM;
  if (alarm === ALERT) return;

  /* 1. За плащом: видел горящего своего, плаща нет, склад досягаем. */
  if (enemy.wantsCloak && !enemy.cloak) {
    const s = world.sklad;
    if (s && within(world, enemy, s.stand, SKLAD.reach)) start(world, enemy, 'za-plashchom', 'k-skladu', s.stand);
    else enemy.wantsCloak = false;
    return;
  }

  /* 2. Плащ сохнет — к воде, перемочить. */
  if (enemy.cloak && enemy.cloak.wet < CLOAK.rewet && enemy.fearOf && enemy.fearOf.has('fire')) {
    const water = nearestWater(world, enemy);
    if (water) { start(world, enemy, 'mochit', 'k-vode', water); return; }
  }

  /* 3. Тушить: видел, как жгли своего, тихо, огонь в своём углу. */
  if (RULES.douse && enemy.douser && (alarm === CALM || alarm === CAUTION) && fireInArea(world, enemy) >= 0) {
    const water = nearestWater(world, enemy);
    if (water) start(world, enemy, 'tushit', 'k-vode', water);
  }
}

/* Шаг мира: склад, сушка плащей, срыв и выдача поручений. Только «Башня»
   (флаг этажа adaptive). */
export function stepPodgotovka(world, dt) {
  if (!world.level || !world.level.adaptive) return;
  stepSklad(world, dt);
  for (const enemy of world.enemies) {
    if (enemy.cloak) {
      const was = enemy.cloak.wet;
      if (RULES.dry) enemy.cloak.wet = Math.max(0, was - dt / CLOAK.dry);
      if (was > 0 && enemy.cloak.wet <= 0) world.events.push({ type: 'plashch', what: 'vysoh', x: enemy.x, y: enemy.y });
      setGear(enemy);
    }
    if (!enemy.alive || (enemy.downed || 0) > 0) {
      if (enemy.task && (RULES.interrupt || !enemy.alive)) cancelTask(world, enemy, enemy.alive ? 'leg' : 'ubit');
      continue;
    }
    if (enemy.task) {
      const why = interrupted(world, enemy);
      if (why) cancelTask(world, enemy, why);
      continue;
    }
    enemy.taskCheck = (enemy.taskCheck || 0) - dt;
    if (enemy.taskCheck > 0) continue;
    enemy.taskCheck = 0.5;
    if (enemy.wantsCloak || enemy.douser || enemy.cloak) assign(world, enemy);
  }
}

/* Строка над стражем в мире (world.marks — те же всплывающие подписи,
   что «+300 ПО ВОДЕ»): «ПЛАЩЕЙ НЕТ» видно там, где он это понял. */
function say(world, enemy, text) {
  if (world.marks) world.marks.push({ x: enemy.x, y: enemy.y - 18, text, big: false, life: 1.8, max: 1.8 });
}

/* Дошёл до цели поручения. */
function arrive(world, enemy) {
  switch (enemy.taskPhase) {
    case 'k-skladu': enemy.taskPhase = 'roetsya'; enemy.taskWait = SKLAD.take; break;
    case 'k-vode': enemy.taskPhase = 'cherpaet'; enemy.taskWait = DOUSE.fill; break;
    case 'k-ognyu': {
      const fire = nearestFireInReach(world, enemy);
      if (fire >= 0) {
        const f = centreOf(world, fire);
        enemy.angle = Math.atan2(f.y - enemy.y, f.x - enemy.x);
        splashWater(world, f.x, f.y, DOUSE.splash * TILE_SIZE);
        world.events.push({ type: 'tushit', what: 'plesnul', x: f.x, y: f.y });
      }
      enemy.carry = null;
      enemy.taskPhase = 'plesnul';
      enemy.taskWait = DOUSE.throwTime;
      break;
    }
    default: end(enemy);
  }
}

function nearestFireInReach(world, enemy) {
  let best = -1;
  let bestD = Infinity;
  for (let i = 0; i < world.ground.length; i += 1) {
    if (!ogonNaKletke(world, i)) continue;
    const c = centreOf(world, i);
    const d = Math.hypot(c.x - enemy.x, c.y - enemy.y);
    if (d > (DOUSE.reach + 0.5) * TILE_SIZE || d >= bestD) continue;
    if (!vidnoOgon(world, enemy, i)) continue;
    best = i;
    bestD = d;
  }
  return best;
}

/* Отстоял на месте (роется, черпает, плеснул). */
function afterWait(world, enemy) {
  const phase = enemy.taskPhase;
  if (phase === 'roetsya') {
    const s = world.sklad;
    if (s && s.cloaks > 0) {
      s.cloaks -= 1;
      s.taken += 1;
      if (!s.cloaks) s.state = 'pust';
      enemy.cloak = { wet: 1 };
      setGear(enemy);
      world.events.push({ type: 'plashch', what: 'vzyal', left: s.cloaks, x: enemy.x, y: enemy.y });
      say(world, enemy, 'ВЗЯЛ ПЛАЩ');
    } else {
      world.events.push({ type: 'plashch', what: 'net', why: s ? s.state : 'net-sklada', x: enemy.x, y: enemy.y });
      say(world, enemy, 'ПЛАЩЕЙ НЕТ');
    }
    enemy.wantsCloak = false;
    end(enemy);
    return;
  }
  if (phase === 'cherpaet') {
    if (enemy.cloak) wetCloak(world, enemy);
    if (enemy.task !== 'tushit') { end(enemy); return; }
    enemy.carry = 'voda';
    const fire = fireInArea(world, enemy);
    const spot = fire >= 0 ? throwSpot(world, enemy, fire) : null;
    if (!spot) { end(enemy); return; }
    enemy.taskPhase = 'k-ognyu';
    enemy.taskGoal = spot;
    return;
  }
  if (phase === 'plesnul') {
    /* Ещё горит в своём углу — за следующим ведром. */
    const water = fireInArea(world, enemy) >= 0 ? nearestWater(world, enemy) : null;
    if (!water) { end(enemy); return; }
    enemy.taskPhase = 'k-vode';
    enemy.taskGoal = water;
    return;
  }
  end(enemy);
}

/*
 * Подпись над стражем для экрана (view3d/igra.js): что он сейчас делает
 * по поручению и что с плащом. null — подписывать нечего. Чистая
 * функция: читает только поля стража.
 */
export function taskLabel(enemy) {
  if (!enemy || !enemy.alive || (enemy.downed || 0) > 0) return null;
  if (enemy.task === 'tushit') {
    return enemy.carry === 'voda' ? { text: 'ТУШИТ · ВЕДРО', colour: '#4de1ff' } : { text: 'ТУШИТ · К ВОДЕ', colour: '#9fe8ff' };
  }
  if (enemy.task === 'za-plashchom') return { text: 'ЗА ПЛАЩОМ', colour: '#ffb347' };
  if (enemy.task === 'mochit') return { text: 'МОЧИТ ПЛАЩ', colour: '#9fe8ff' };
  if (enemy.cloak) {
    if (enemy.cloak.wet <= 0) return { text: 'ПЛАЩ СУХОЙ', colour: '#c8b89a' };
    if (enemy.cloak.wet < CLOAK.rewet) return { text: 'ПЛАЩ СОХНЕТ', colour: '#e8d8a8' };
    return { text: 'МОКРЫЙ ПЛАЩ', colour: '#4de1ff' };
  }
  return null;
}

/* Шаг поручения для ИИ (ai.js, thinkEnemy): куда идти. null — поручения
   больше нет, дальше обычная ветка состояния. */
export function taskStep(world, enemy, dt, speed) {
  if (!enemy.task) return null;
  if (enemy.taskWait > 0) {
    enemy.taskWait -= dt;
    if (enemy.taskWait <= 0) afterWait(world, enemy);
    return enemy.task ? { vx: 0, vy: 0 } : null;
  }
  const goal = enemy.taskGoal;
  if (!goal) { end(enemy); return null; }
  /* Сундук сгорел или разбит — видно издалека: рыться незачем,
     разворачивается ни с чем. Украденное видно только вблизи — роется. */
  const s = world.sklad;
  if (RULES.sklad && enemy.task === 'za-plashchom' && s && world.tiles[s.at] !== TILE.TABLE
    && Math.hypot(s.x - enemy.x, s.y - enemy.y) <= 4 * TILE_SIZE && hasSight(world, enemy.x, enemy.y, s.x, s.y)) {
    world.events.push({ type: 'plashch', what: 'net', why: s.state, x: enemy.x, y: enemy.y });
    say(world, enemy, 'ПЛАЩЕЙ НЕТ');
    enemy.wantsCloak = false;
    end(enemy);
    return null;
  }
  const gap = Math.hypot(goal.x - enemy.x, goal.y - enemy.y);
  if (gap > 10) {
    const step = pathStep(world, enemy, goal);
    if (!step) {
      enemy.taskStall = (enemy.taskStall || 0) + dt;
      if (enemy.taskStall > 2) cancelTask(world, enemy, 'net-puti');
      return enemy.task ? { vx: 0, vy: 0 } : null;
    }
    enemy.taskStall = 0;
    enemy.angle = turnToward(enemy.angle, Math.atan2(step.y, step.x), dt * 6);
    return { vx: step.x * speed.walk * 1.25, vy: step.y * speed.walk * 1.25 };
  }
  arrive(world, enemy);
  return enemy.task ? { vx: 0, vy: 0 } : null;
}
