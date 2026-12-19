/*
 * УБИТ ИЛИ ОГЛУШЁН — РАЗНЫЕ РЕАКЦИИ (отзыв 06.10, п.3.10)
 * =========================================================
 * Слово Сергея: «пусть когда я стражу убиваю, персонаж как-то реагирует
 * на это… разные реакции на убийство и на оглушение». До 06.10 тело и
 * спящий для всех были одним и тем же: страж, увидевший любого из них,
 * поднимал ПОИСК, житель — бежал доносить с одной скоростью.
 *
 * Теперь (только «Башня», этаж с дозором):
 *
 *   ЖИТЕЛЬ видел УБИЙСТВО — кричит («Убили! Стража!»): крик — шум
 *     SCREAM px, ближние стражи идут на него; бежит к стражу бегом
 *     (RUN_SPEED, svideteli.js) и доносит — ПОИСК.
 *   ЖИТЕЛЬ видел НАПАДЕНИЕ (усыпил, заморозил, сбил) — беспокоится
 *     («Ох… что с ним?»), не кричит, идёт к стражу шагом (WORRIED_SPEED
 *     — его легче догнать и уговорить) и доносит шёпотом. Донос тот же —
 *     ПОИСК: что случилось и где, знают оба.
 *
 *   СТРАЖ нашёл ТРУП — «Убит! Тревога!» вслух и ПОИСК сразу (как было).
 *   СТРАЖ нашёл СПЯЩЕГО — не поднимает тревогу сразу, а идёт к нему
 *     («Эй, ты чего?»), трясёт WAKE_TIME секунд и будит. Разбуженный
 *     встаёт и говорит, что его ударили, — тогда ПОИСК на том месте, и
 *     оба идут прочёсывать. Пока он идёт и трясёт — окно: спрятать
 *     спящего, перехватить будящего, уйти. Это и есть плата милосердия
 *     — время, а не тревога в ту же секунду.
 *
 * Состояние для экрана: civ.witness.mood ('panic' | 'worried'),
 * enemy.tend (кого будит) и enemy.tendPhase ('idet' | 'budit'); события
 * scream, worried, corpse-found, sleeper-found, woken и speech.
 *
 * Поломка для проверки (п.6): `REAKCII.differ = false` — житель на
 * нападение реагирует как на убийство (кричит и бежит); `REAKCII.tend =
 * false` — страж, нашедший спящего, поднимает ПОИСК сразу, как до 06.10.
 * tests/lestnica-strazhi.mjs, раздел 3.10, обязан покраснеть от каждой.
 */

import { emitNoise, noteAlarm } from '../world.js';
import { pathStep } from '../ai.js';
import { speak } from './tolchok.js';
import { startSearch } from './svideteli.js';
import { canSee } from '../vendor/stels-ii@1.0.0/vision.js';
import { sightMul, ALERT } from '../vendor/stels-ii@1.0.0/alarm.js';
import { seen as litTarget } from './svet.js';
import { krikVor, SLOVA_UO } from '../zakon/rozysk.js';

export const REAKCII = { differ: true, tend: true };
export const SCREAM = 260;
export const WORRIED_SPEED = 62;
export const WAKE_TIME = 2;
const TEND_REACH = 26;
const TEND_GIVEUP = 20;

/* Житель только что увидел преступление: как отреагировать. Возвращает
   настроение ('panic' | 'worried' | 'alarmed'). */
export function witnessReact(world, civ, crime) {
  /* Карман (src/zakon/rozysk.js): сначала орёт «Вор!», потом бежит. */
  if (crime.kind === 'karman') return krikVor(world, civ, crime);
  const kill = crime.kind === 'kill';
  const stun = crime.kind === 'assault';
  if (kill || (stun && !REAKCII.differ)) {
    emitNoise(world, civ.x, civ.y, SCREAM, 'scream');
    world.events.push({ type: 'scream', x: civ.x, y: civ.y, kind: crime.kind });
    speak(world, civ, 'Убили! Стража!', 'resident', 'scream');
    return 'panic';
  }
  if (stun) {
    world.events.push({ type: 'worried', x: civ.x, y: civ.y });
    speak(world, civ, 'Ох… что с ним?', 'resident', 'worried');
    return 'worried';
  }
  speak(world, civ, 'Эй! Ты что творишь?', 'resident', 'alarmed');
  return 'alarmed';
}

/* С какой скоростью идёт доносить. */
export function witnessSpeed(w, run) {
  return w && w.mood === 'worried' ? WORRIED_SPEED : run;
}

/* Сказать стражу при доносе. */
export function reportLine(world, civ, w) {
  if (w.mood === 'worried') speak(world, civ, 'Там человек лежит… тихо так.', 'resident', 'whisper');
  else if (w.crime && w.crime.kind === 'karman') speak(world, civ, SLOVA_UO.donos[0], 'resident', 'report');
  else speak(world, civ, 'Там убийство! Скорее!', 'resident', 'report');
}

/*
 * Страж увидел тело. Труп — крик и ПОИСК сразу. Спящий — идёт будить
 * (REAKCII.tend), без тревоги. Возвращает true, если реакция случилась
 * (тело увидено).
 */
export function corpseSeen(world, guard, body) {
  if (body.reacted) return false;
  body.reacted = true;
  world.events.push({ type: 'corpse-found', x: body.x, y: body.y });
  speak(world, guard, 'Убит! Тревога!', 'guard', 'corpse');
  /* Крик-шум (emitNoise) здесь НЕ ставится: тревога и так поднята
     (ПОИСК), а шум стягивал бы всех в радиусе к видевшему — проверено
     прогоном пути «бой»: со стягиванием 19/20 (зерно 5 гибнет у ядра),
     без него 20/20. Разница с оглушённым — тревога сразу, а не «будить». */
  return true;
}

export function sleeperSeen(world, guard, sleeper) {
  if (!REAKCII.tend) return false;
  if (sleeper.tendedBy && sleeper.tendedBy.alive && !(sleeper.tendedBy.downed > 0)) return true;
  if (guard.tend) return true;
  guard.tend = sleeper;
  guard.tendPhase = 'idet';
  guard.tendWait = 0;
  guard.tendSince = world.time;
  sleeper.tendedBy = guard;
  world.events.push({ type: 'sleeper-found', x: sleeper.x, y: sleeper.y });
  speak(world, guard, 'Эй, ты чего?', 'guard', 'sleeper');
  return true;
}

function dropTend(guard) {
  if (guard.tend && guard.tend.tendedBy === guard) guard.tend.tendedBy = null;
  guard.tend = null;
  guard.tendPhase = null;
  guard.tendWait = 0;
}

/*
 * Шаг будящего для ИИ (ai.js, thinkEnemy). null — будить больше некого
 * (сорвали, разбудил, спящий умер), дальше обычная ветка состояния.
 */
export function tendStep(world, guard, dt, speed) {
  const sleeper = guard.tend;
  if (!sleeper) return null;
  if (!sleeper.alive || !(sleeper.downed > 0) || guard.state === 'chase'
    || world.time - (guard.tendSince || 0) > TEND_GIVEUP) {
    dropTend(guard);
    return null;
  }
  const gap = Math.hypot(sleeper.x - guard.x, sleeper.y - guard.y);
  if (guard.tendPhase === 'idet') {
    if (gap > TEND_REACH) {
      const step = pathStep(world, guard, sleeper);
      if (!step) { dropTend(guard); return null; }
      guard.angle = Math.atan2(step.y, step.x);
      return { vx: step.x * speed.walk * 1.25, vy: step.y * speed.walk * 1.25, attack: false };
    }
    guard.tendPhase = 'budit';
    guard.tendWait = WAKE_TIME;
  }
  guard.angle = Math.atan2(sleeper.y - guard.y, sleeper.x - guard.x);
  guard.tendWait -= dt;
  if (guard.tendWait > 0) return { vx: 0, vy: 0, attack: false };
  wake(world, guard, sleeper);
  return null;
}

function wake(world, guard, sleeper) {
  dropTend(guard);
  sleeper.downed = 0;
  sleeper.unconscious = false;
  sleeper.state = 'alert';
  sleeper.heard = null;
  sleeper.vx = 0;
  sleeper.vy = 0;
  world.events.push({ type: 'woken', x: sleeper.x, y: sleeper.y, by: 'guard' });
  world.events.push({ type: 'wake', kind: sleeper.kind, subdued: Boolean(sleeper.subdued) });
  speak(world, sleeper, 'Меня ударили… ищи!', 'guard', 'woken');
  /* Теперь знают: чужой был здесь. ПОИСК на месте, двое прочёсывают. */
  noteAlarm(world, 'body', sleeper.x, sleeper.y);
  startSearch(world, { x: sleeper.x, y: sleeper.y }, guard);
}

/* Видно ли будящего снаружи (для экрана): «БУДИТ» над головой. */
export function tendLabel(guard) {
  if (!guard || !guard.tend) return null;
  return guard.tendPhase === 'budit' ? 'БУДИТ' : 'К СПЯЩЕМУ';
}

/*
 * Обход раз в кадр (world.js, после noticeBodies): кто из стражей видит
 * спящего своего. В отличие от трупа (noticeBodies), спящих ищут и во
 * время ПОИСКА и НАСТОРОЖЕ — будить своих надо и тогда; при ТРЕВОГЕ не
 * до того.
 */
export function noticeSleepers(world) {
  if (!world.trevoga || !REAKCII.tend || world.trevoga.state === ALERT) return;
  for (const guard of world.enemies) {
    if (!guard.alive || guard.downed > 0 || guard.state === 'chase' || guard.tend) continue;
    for (const other of world.enemies) {
      if (other === guard || !other.alive || !(other.downed > 0)) continue;
      if (other.tendedBy && other.tendedBy.alive && !(other.tendedBy.downed > 0)) continue;
      if (!canSee(world, guard, litTarget(world, other), sightMul(world.trevoga))) continue;
      sleeperSeen(world, guard, other);
      break;
    }
  }
}
