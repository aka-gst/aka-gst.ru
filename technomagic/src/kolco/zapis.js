/*
 * Кольцо: запись и откат — createRing, offer, advance, judge, pickPoint,
 * ringTick, ringRewind, stepWithRing.
 */

import { update } from '../world.js';
import { takeRingQuest } from '../zhiteli.js';
import { KOLCO, hurtBy } from './konstanty.js';
import { unsafeNow } from './mesto.js';
import { snapshot, restoreInto, osvoboditFiziku } from './snimok.js';
import { createRun, POLICY_ORDER, stepRun } from './progon.js';
import { ocenitSmert, minOtkatDlya, zapisatSmert } from '../pamyat/proshchenie.js';

/* =========================================================
   ЗАПИСЬ И ОТКАТ
   ========================================================= */

/*
 * Кольцо этажа. Только там, где этаж его даёт (`level.kolco`, «Башня»);
 * на остальных — null, и всё идёт по-старому.
 */
export function createRing(world) {
  if (!world || !world.level || !world.level.kolco) return null;
  world.kolco = { found: false, rewinds: 0, back: 0, ready: false };
  return createRecorder();
}

/*
 * Запись без кольца: те же два сита (offer/advance), но мир не трогается —
 * так деревня проверяет свои сохранения (src/derevnya/sohranenie.js):
 * «никогда не сохранять перед неизбежной смертью» — одним правилом с кольцом.
 */
export function createRecorder() {
  return {
    points: [],          /* записанные точки, от старых к свежим */
    pending: null,       /* кандидат, чей прогон вперёд ещё идёт */
    trail: [],
    trailAt: -Infinity,
    nextAt: 0,
    lastHurt: -Infinity,
    lastThaw: -Infinity,
    offered: 0,
    recorded: 0,
    rejected: {},
    lookMs: [],          /* мс прогона на кандидата (сумма по кадрам) */
    sliceMs: 0,          /* самый дорогой кадр прогона */
    slices: [],          /* мс прогона по кадрам (последние 2000) */
    /* Для отрицательных контролей (tests/kolco.mjs): выключить сито. */
    check: { predicate: true, lookahead: true },
  };
}

const now = () => (globalThis.performance || Date).now();

function reject(ring, why) {
  ring.rejected[why] = (ring.rejected[why] || 0) + 1;
  return { ok: false, why };
}

function record(ring, cand, clock, policy) {
  ring.points.push({
    clock: cand.clock, time: cand.time, state: cand.state, trail: cand.trail,
    lastHurt: cand.lastHurt, lastThaw: cand.lastThaw, policy,
  });
  ring.recorded += 1;
  ring.points = ring.points.filter((p) => clock - p.clock <= KOLCO.KEEP);
  return { ok: true, why: null, policy };
}

/*
 * Предложить нынешний мир в точку. Сито (а) — сразу; сито (б) — прогон,
 * который дальше идёт по кадрам (advance). Возвращает { ok, why }:
 * ok === null — прогон начат, итог позже.
 */
export function offer(ring, world) {
  ring.offered += 1;
  if (ring.check.predicate) {
    const why = unsafeNow(world, ring);
    if (why) return reject(ring, why);
  } else if (!world.player.alive || world.state !== 'play') {
    return reject(ring, 'mertv');
  }
  let state;
  try {
    state = snapshot(world);
  } catch (error) {
    console.warn(String(error && error.message || error));
    return reject(ring, 'kopiya');
  }
  if (!state) return reject(ring, 'cep');
  const cand = {
    clock: world.clock,
    time: world.time,
    state,
    trail: ring.trail.map((p) => ({ x: p.x, y: p.y })),
    lastHurt: ring.lastHurt,
    lastThaw: ring.lastThaw,
    seed: 0x5eed ^ Math.round(world.clock * 1000),
    next: 0,
    run: null,
    ms: 0,
  };
  if (!ring.check.lookahead) return record(ring, cand, world.clock, 'bez-progona');
  ring.pending = cand;
  return { ok: null, why: null };
}

/*
 * Двинуть прогон кандидата на budget шагов. Политики по очереди: первая
 * выжившая — точка записана; все погибли — отказ «progon».
 */
export function advance(ring, level, clock, budget = KOLCO.LOOK_BUDGET) {
  const cand = ring.pending;
  if (!cand) return null;
  const t0 = now();
  let left = budget;
  let verdict = null;
  while (left > 0 && verdict === null) {
    if (!cand.run) {
      cand.run = createRun(cand.state, level, POLICY_ORDER[cand.next], cand.trail, cand.seed + cand.next);
    }
    left -= Math.max(1, stepRun(cand.run, left));
    if (cand.run.result !== null) osvoboditFiziku(cand.run.world);
    if (cand.run.result === true) {
      verdict = record(ring, cand, clock, cand.run.name);
    } else if (cand.run.result === false) {
      cand.next += 1;
      cand.run = null;
      if (cand.next >= POLICY_ORDER.length) verdict = reject(ring, 'progon');
    }
  }
  const spent = now() - t0;
  cand.ms += spent;
  ring.sliceMs = Math.max(ring.sliceMs, spent);
  ring.slices.push(spent);
  if (ring.slices.length > 2000) ring.slices.shift();
  if (verdict) {
    ring.pending = null;
    ring.lookMs.push(cand.ms);
    if (ring.lookMs.length > 400) ring.lookMs.shift();
  }
  return verdict;
}

/* Предложить и досчитать сразу — для проверок и ручных кандидатов. */
export function judge(ring, world) {
  const first = offer(ring, world);
  if (first.ok !== null) return first;
  return advance(ring, world.level, world.clock, Infinity);
}

/* Самая свежая точка не моложе minBack (обычно MIN_BACK) — или null. */
export function pickPoint(ring, clock, minBack = KOLCO.MIN_BACK) {
  for (let i = ring.points.length - 1; i >= 0; i -= 1) {
    const point = ring.points[i];
    if (clock - point.clock >= minBack) return point;
  }
  return null;
}

/*
 * Шаг кольца — после update() мира, до разбора событий: события, которые
 * кладёт кольцо (нашлось, задание взято), разбирает тот же drainEvents.
 */
export function ringTick(ring, world, dt) {
  if (!ring || !world.kolco) return;
  for (const event of world.events) {
    if (hurtBy(event)) ring.lastHurt = world.clock;
    if (event.type === 'moat' && event.kind === 'thaw') ring.lastThaw = world.clock;
  }
  if (world.fx && world.fx.ring > 0) world.fx.ring = Math.max(0, world.fx.ring - dt * KOLCO.FLASH_FADE);

  /* Этаж может отложить находку (деревня v2: сперва облёт камеры к башне,
     src/view3d/kamera/oblet.js, иначе плашка кольца закрывала героя ровно
     в миг возврата кадра — замечено 13.10). */
  /* Этаж с тихим кольцом («Комната», src/komnata/uroven.js): оно есть с
     начала, без плашки находки и без задания «Чьё кольцо?» — в первую
     минуту там одна цепочка, а не третья история (разбор Fable 27.11). */
  if (!world.kolco.found && world.level && world.level.kolcoTiho) { world.kolco.found = true; ring.nextAt = world.clock; }
  const naydet = (world.level && world.level.kolcoNaydet) || KOLCO.FOUND_AT;
  /* Пролог (src/hab/prolog.js): не часы, а место — ступил на мост. */
  const kolcoY = world.prolog && world.prolog.kolcoY;
  const pora = kolcoY ? world.player.y < kolcoY : world.clock >= naydet;
  if (!world.kolco.found && pora && world.player.alive) {
    world.kolco.found = true;
    world.events.push({ type: 'ring-found' });
    takeRingQuest(world);
    ring.nextAt = world.clock;
  }
  if (!world.kolco.found) return;

  if (world.player.alive && world.clock - ring.trailAt >= KOLCO.TRAIL_STEP) {
    ring.trailAt = world.clock;
    ring.trail.push({ x: world.player.x, y: world.player.y, t: world.clock });
    while (ring.trail.length && world.clock - ring.trail[0].t > KOLCO.TRAIL) ring.trail.shift();
  }

  if (ring.pending) {
    /* Большой этаж (деревня) — шаг прогона дороже: меньше шагов за кадр. */
    advance(ring, world.level, world.clock, world.level.kolcoBudget || KOLCO.LOOK_BUDGET);
  } else if (world.clock >= ring.nextAt && world.state === 'play') {
    ring.nextAt = world.clock + KOLCO.PERIOD;
    offer(ring, world);
  }
  world.kolco.ready = Boolean(pickPoint(ring, world.clock));
}

/*
 * Откат после смерти. Есть точка — мир возвращается в неё целиком,
 * вспышка, событие `ring-rewind` (счётчик — lestnica.js, ladderPulses).
 * Нет — null, и вызывающий показывает обычную смерть.
 */
export function ringRewind(ring, world) {
  if (!ring || !world.kolco || !world.kolco.found) return null;
  const clock = world.clock;
  /* Прощение (src/pamyat/proshchenie.js): смерть копится на месте; после
     третьей здесь откат длиннее — точка не ближе OTKAT_MIN, а нет такой —
     обычная. back ниже — настоящее расстояние: число не врёт. */
  const smert = ocenitSmert(world);
  const dlinnee = minOtkatDlya(smert, KOLCO.MIN_BACK);
  const point = (dlinnee > KOLCO.MIN_BACK && pickPoint(ring, clock, dlinnee)) || pickPoint(ring, clock);
  if (!point) return null;
  zapisatSmert(world, smert);
  const prichina = world.deathCause || '';
  restoreInto(world, point.state);
  ring.points = ring.points.filter((p) => p.clock <= point.clock);
  ring.pending = null;
  ring.trail = point.trail.map((p) => ({ ...p, t: point.clock }));
  ring.trailAt = point.clock;
  ring.lastHurt = point.lastHurt;
  ring.lastThaw = point.lastThaw;
  ring.nextAt = point.clock + KOLCO.PERIOD;
  const back = clock - point.clock;
  world.kolco.rewinds += 1;
  world.kolco.back = back;
  /* Куда вернуло — для пульта и проверок (main.js, technomagic.state). */
  world.kolco.at = { x: Math.round(world.player.x), y: Math.round(world.player.y), clock: point.clock };
  world.kolco.ready = Boolean(pickPoint(ring, world.clock));
  world.fx.ring = 1;
  world.events.push({ type: 'ring-rewind', n: world.kolco.rewinds, back: Math.round(back), prichina });
  return { back, point };
}

/*
 * Шаг мира с кольцом — для прогонов в Node: update, кольцо, и при смерти
 * сразу откат (в игре между смертью и откатом 0.32 с показа — main.js).
 * Возвращает итог отката, если он случился в этом шаге.
 */
export function stepWithRing(ring, world, dt, intent) {
  update(world, dt, intent);
  ringTick(ring, world, dt);
  if (world.state === 'dead' && ring && world.deathCause !== 'banka') return ringRewind(ring, world);
  return null;
}
