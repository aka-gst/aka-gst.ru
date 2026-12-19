/*
 * Кольцо: (б) доказательство — прогон вперёд: политики, createRun, stepRun, survives.
 */

import { update } from '../world.js';
import { KOLCO } from './konstanty.js';
import { worldFrom } from './snimok.js';

/* =========================================================
   (б) ДОКАЗАТЕЛЬСТВО: ПРОГОН ВПЕРЁД
   ========================================================= */

const IDLE = Object.freeze({ moveX: 0, moveY: 0, aimAngle: null, attack: false, charge: null });

/* Свой сид на прогон: ход живой игры (её Math.random) не трогается. */
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function toward(player, x, y) {
  const dx = x - player.x;
  const dy = y - player.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return IDLE;
  return { ...IDLE, moveX: dx / len, moveY: dy / len };
}

/* Политики: функция (мир) → намерение. Одна копия — одна политика. */
export const POLICIES = {
  /* Стоять. */
  stand: () => () => IDLE,
  /* Назад по своему следу: от свежих точек к старым. */
  retreat: (trail) => {
    const points = [...(trail || [])].reverse();
    let i = 0;
    return (world) => {
      const p = world.player;
      while (i < points.length && Math.hypot(points[i].x - p.x, points[i].y - p.y) < 10) i += 1;
      if (i >= points.length) return IDLE;
      return toward(p, points[i].x, points[i].y);
    };
  },
  /* От ближайшей угрозы: неспокойный страж, чужой снаряд, огонь. */
  flee: () => (world) => {
    const p = world.player;
    let best = null;
    let bestD = Infinity;
    const consider = (x, y) => {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < bestD) { bestD = d; best = { x, y }; }
    };
    for (const e of world.enemies) {
      if (e.alive && (e.downed || 0) <= 0 && e.state !== 'idle') consider(e.x, e.y);
    }
    for (const b of world.bullets) if (b.life > 0 && b.from !== 'player') consider(b.x, b.y);
    if (!best) return IDLE;
    return toward(p, p.x * 2 - best.x, p.y * 2 - best.y);
  },
};


/* Политика по имени — для прогона по шагам и для проверок. */
export function makePolicy(name, trail) {
  return POLICIES[name](trail);
}
export const POLICY_ORDER = Object.freeze(Object.keys(POLICIES));

/*
 * Один прогон политики, по шагам: можно гнать целиком (run(Infinity)) или
 * понемногу за кадр (ringTick). Свой сид: ход живой игры не трогается.
 * Итог: null — ещё идёт, true — прожил LOOK, false — погиб. Выход с
 * этажа — тоже жив; горящий в конце — не жив (через 0.7 с умрёт).
 */
export function createRun(state, level, policyName, trail, seed, seconds = KOLCO.LOOK, dt = KOLCO.LOOK_DT) {
  return {
    world: worldFrom(state, level),
    policy: makePolicy(policyName, trail),
    name: policyName,
    rand: seeded(seed),
    frames: Math.ceil(seconds / dt),
    dt,
    frame: 0,
    result: null,
  };
}

export function stepRun(run, budget) {
  if (run.result !== null) return 0;
  const saved = Math.random;
  Math.random = run.rand;
  let done = 0;
  try {
    while (done < budget && run.frame < run.frames) {
      update(run.world, run.dt, run.policy(run.world));
      run.frame += 1;
      done += 1;
      if (!run.world.player.alive || run.world.state === 'dead') { run.result = false; return done; }
      if (run.world.state === 'clear') { run.result = true; return done; }
    }
  } finally {
    Math.random = saved;
  }
  if (run.frame >= run.frames) {
    run.result = run.world.player.alive && !((run.world.player.burning || 0) > 0);
  }
  return done;
}

/* Прожил ли герой seconds секунд из снимка под политикой (целиком, сразу). */
export function survives(state, level, policyName, trail, seconds = KOLCO.LOOK, seed = 1, dt = KOLCO.LOOK_DT) {
  const run = createRun(state, level, policyName, trail, seed, seconds, dt);
  stepRun(run, Infinity);
  return run.result;
}
