/*
 * ТЕХНОМАГИЯ — мир, часть: магический полёт героя (этап 5 «перемещение»,
 * 27.10; план — docs/PLAN-STROYKI-2026-10-27.md, решения Сергея —
 * docs/RESHENIYA-KLASSY-2026-10-27.md, числа и образцы —
 * docs/RAZBOR-SVOIH-IGR-2026-10-27.md §2.1).
 *
 * Полёт — непрерывная высота p.polyot.h (в ступенях: пол 0, бочка 1, крыша
 * 2) поверх сетки. Пока он идёт, ОБРЫВ ТЕЛО НЕ УБИВАЕТ (src/mir/obryv.js,
 * upal): над пропастью держит магия, а не прыжок. Обычный прыжок с разбега
 * (vysota.js, p.air) магией не считается — над обрывом он по-прежнему
 * смертелен: «так и задумано» (Сергей, 26.10).
 *
 * Откуда берётся полёт (p.polyot.istochnik):
 *   potok    прыгнул с разбега (или планирует) в столб над горящим предметом
 *            (src/mir/potok.js) — несёт вверх до высоты по силе огня;
 *   krysha   ПЛАНИРОВАНИЕ: шагнул или прыгнул с высоты ≥ PLAN.sStarta
 *            (крыша), держа прыжок, — вместо падения медленное снижение
 *            PLAN.spusk ступ/с с управлением. Дальность — от высоты старта:
 *            энергию даёт высота (PAUK, glideVelocity), мотора вверх нет;
 *   veter2   ДВА ВЕТРА ПОД НОГИ (две руки — 2-е прохождение, rukDlya):
 *            длинный прыжок, ~5 клеток с места, больше с разбега;
 *   veter3   ТРИ ВЕТРА ПОД НОГИ (три руки — 3-е прохождение): «ветер под
 *            ногами» — подъём до VETER.polyot.h и VETER.polyot.derzhat с
 *            управляемого перелёта; дальше — планирование или падение.
 *            Мир маленький: это короткий перелёт, не свободный полёт.
 *   ryvok    рывок-молния (src/mir/ryvok.js) — здесь только «магия держит».
 * «Под ноги» — прицел на самом герое (ближе VETER.podNogiR) или выпуск в
 * воздухе (прыжок, полёт). Руки считаются по прохождению (world.stackLimit),
 * а не с камнем посоха: камень даёт лишний выпуск, но не полёт.
 * Платится зарядом посоха, ценой очереди (src/mir/posoh.js: 30 и 80 из 100).
 *
 * В любом полёте зажатый прыжок на снижении — планирование. Посадка — на
 * клетку, верх которой (supportHeight) достала высота; над обрывом, водой
 * и ямой опоры нет: долетел до нуля над ними — упал (обрыв — смерть, как
 * и шагом). Жёсткая посадка (быстрее POLYOT.zhestko ступ/с вниз) — шум
 * падения и LAND_TIME на ногах, как с крыши.
 *
 * СТРАЖА ВИДИТ ПОЛЁТ: летящий свистит ветром (POLYOT.shumR каждые
 * POLYOT.shumShag с) и виден на фоне неба — правило «вверх не смотрят»
 * (vysota-vzglyad.js) к нему не относится.
 *
 * ПОЛОМКИ ДЛЯ ПРОВЕРКИ (tests/polyot.mjs обязан покраснеть от каждой):
 *   POLYOT.on = false  — магии нет: поток не несёт, ветер под ноги — обычный
 *                        выстрел, обрыв убивает и планирующего;
 *   PLAN.on = false    — с крыши — падение, как до 27.10;
 *   VETER.on = false   — ветер под ноги — обычный выстрел.
 */

import { TILE, TILE_SIZE, supportHeight } from '../level.js';
import { PLAYER_SPEED } from './konstanty.js';
import { tileAt, moveBody } from './setka.js';
import { emitNoise } from './zvuk-chasticy.js';
import { killPlayer } from './smert.js';
import { upal } from './obryv.js';
import { POTOK, potokNad, potokShag } from './potok.js';
import { oplatitVypusk } from './posoh.js';
import { VYSOTA, FALL_NOISE, LAND_TIME, active, levelOf, stepSound } from './vysota.js';

const T = TILE_SIZE;
/* Единица дуги прыжка (p.arc, вид) в ступенях: верх бочки — 0,78. */
const ARC_STUPEN = 0.78;

export const POLYOT = {
  on: true,
  g: 8,                 /* ступ/с² — свободное падение */
  zhestko: 5,           /* ступ/с вниз при посадке — жёстко: шум и оглушение */
  shumShag: 0.4,        /* с между двумя свистами ветра */
  shumR: 4.5 * T,       /* слышно на столько, px */
  padenieRul: 0.02,     /* доля разгона в свободном падении */
};

export const PLAN = {
  on: true,
  spusk: 1.6,           /* ступ/с — снижение */
  temp: 0.7,            /* доля PLAYER_SPEED по горизонтали */
  upravlenie: 0.35,     /* доля разгона: руль есть, но не как на земле */
  sStarta: 1.5,         /* с такой высоты без магии — планирование (крыша) */
};

export const VETER = {
  on: true,
  podNogiR: 0.6 * T,    /* прицел ближе — «под ноги» */
  pryzhok: { ruk: 2, vh: 4.4, temp: 0.85 },
  polyot: { ruk: 3, h: 2.2, vh: 4, derzhat: 0.6, temp: 0.8, upravlenie: 0.5 },
};

/* Скорость и руль по режиму: { pace, grip } для шага героя (igrok.js).
   Функцией, а не таблицей: vysota.js и этот файл импортируют друг друга,
   VYSOTA при загрузке модуля ещё не готова. */
function opora(rezhim) {
  if (rezhim === 'potok') return { pace: 0.5, grip: 0.3 };
  if (rezhim === 'plan') return { pace: PLAN.temp, grip: PLAN.upravlenie };
  if (rezhim === 'veter') return { pace: VETER.polyot.temp, grip: VETER.polyot.upravlenie };
  if (rezhim === 'pryzhok') return { pace: 1, grip: VYSOTA.airControl };
  /* Падение: руля нет — магия кончилась, тело летит, куда несло. */
  return { pace: 0.5, grip: POLYOT.padenieRul };
}

export const polyotVkl = (world) => POLYOT.on && active(world);
export const vPolyote = (p) => Boolean(p && p.polyot);
export const polyotOpora = (p) => opora(p.polyot && p.polyot.rezhim);

/* Над чем опоры нет вовсе, но в воздухе пройти можно. */
const PUSTO = new Set([TILE.OBRYV, TILE.DEEP, TILE.PIT]);

/* Высота героя сейчас, в ступенях (полёт, прыжок, ступень). */
export function vysotaGeroya(p) {
  if (p.polyot) return p.polyot.h;
  return levelOf(p) + ((p.air || 0) > 0 ? (p.arc || 0) / ARC_STUPEN : 0);
}

export function nachatPolyot(world, p, istochnik, h, vh) {
  p.polyot = {
    istochnik, rezhim: istochnik === 'potok' ? 'potok' : 'padenie', h: Math.max(0, h), vh, t: 0, shum: 0,
    ot: { x: p.x, y: p.y }, hMax: Math.max(0, h),
  };
  p.air = 0;
  p.hop = 0;
  p.arc = 0;
  p.krai = 0;
  world.events.push({ type: 'polyot', istochnik, x: p.x, y: p.y, h });
}

/*
 * Полёт вместо падения: держит прыжок и стоит выше PLAN.sStarta (крыша) —
 * планирует. Зовётся там, где герой упал бы: settle (vysota.js) и upal
 * (obryv.js). true — полёт начат, падать не надо.
 */
export function planirovatVmestoPadeniya(world, p) {
  if (!PLAN.on || !polyotVkl(world) || p !== world.player || !p.alive) return false;
  if (p.polyot || !p.derzhitPryzhok) return false;
  const h = vysotaGeroya(p);
  if (h < PLAN.sStarta) return false;
  nachatPolyot(world, p, 'krysha', h, 0);
  p.polyot.rezhim = 'plan';
  return true;
}

/* Твёрдо ли место для летящего на высоте h (vysota.js, solidFor). */
export function polyotTverdo(world, p, x, y) {
  const tile = tileAt(world, x, y);
  if (tile === TILE.WINDOW || tile === TILE.GLASS) return true;
  const s = supportHeight(tile);
  if (s === null) return !PUSTO.has(tile);
  return s > p.polyot.h + 0.02;
}

/*
 * Шаг полёта (igrok.js, после vysotaStep): поток ловит прыгнувшего,
 * режим, высота. Горизонталь ведёт сам шаг героя (polyotOpora).
 */
export function polyotShag(world, dt, intent) {
  const p = world.player;
  p.derzhitPryzhok = Boolean(intent && intent.jumpHeld);
  if (!polyotVkl(world)) return;
  potokShag(world, dt);
  if (!p.polyot && (p.air || 0) > 0) {
    const potok = potokNad(world, p.x, p.y);
    if (potok) nachatPolyot(world, p, 'potok', vysotaGeroya(p), 0);
  }
  const f = p.polyot;
  if (!f || f.istochnik === 'ryvok') return;
  f.t += dt;
  const potok = potokNad(world, p.x, p.y);
  const v3 = VETER.polyot;
  if (potok && f.h < potok.hMax + 0.25) {
    f.rezhim = 'potok';
    f.vh += ((f.h < potok.hMax ? POTOK.podyom : 0) - f.vh) * Math.min(1, dt * 6);
    /* Столб тянет к середине того, кто не рулит: зависнуть в нём можно,
       выйти — только своим ходом (прощает недолёт, не врёт числом). */
    if (Math.hypot((intent && intent.moveX) || 0, (intent && intent.moveY) || 0) < 0.2) {
      const k = Math.min(1, dt * POTOK.k);
      moveBody(world, p, (potok.x - p.x) * k, (potok.y - p.y) * k);
    }
  } else if (f.istochnik === 'veter3' && f.t < v3.derzhat + v3.h / v3.vh) {
    f.rezhim = 'veter';
    f.vh = f.h < v3.h ? v3.vh : 0;
  } else if (f.istochnik === 'veter2' && f.vh > 0) {
    f.rezhim = 'pryzhok';
    f.vh -= POLYOT.g * dt;
  } else if (PLAN.on && p.derzhitPryzhok) {
    f.rezhim = 'plan';
    f.vh = Math.max(f.vh - POLYOT.g * dt, -PLAN.spusk);
  } else {
    f.rezhim = 'padenie';
    f.vh -= POLYOT.g * dt;
  }
  f.h = Math.max(0, f.h + f.vh * dt);
  if (f.rezhim === 'potok' && f.h > potok.hMax) f.h = potok.hMax;
  if (f.rezhim === 'veter' && f.h > v3.h) f.h = v3.h;
  f.hMax = Math.max(f.hMax, f.h);
  p.level = Math.max(0, Math.min(2, Math.floor(f.h + 1e-6)));
  p.z = f.h;
  p.arc = 0;
  f.shum -= dt;
  if (f.shum <= 0) {
    f.shum = POLYOT.shumShag;
    emitNoise(world, p.x, p.y, POLYOT.shumR, 'polyot');
  }
}

/* Итог полёта для проверок и счёта: клеток от старта, секунд, высота. */
function itog(world, p, kak) {
  const f = p.polyot;
  const kletok = Math.hypot(p.x - f.ot.x, p.y - f.ot.y) / T;
  world.events.push({
    type: 'polyot-konec', istochnik: f.istochnik, kak, kletok, vremya: f.t, hMax: f.hMax, x: p.x, y: p.y,
  });
}

/* После движения (igrok.js, за afterMove): посадка или падение. */
export function polyotPosle(world) {
  const p = world.player;
  const f = p.polyot;
  if (!f || f.istochnik === 'ryvok' || !p.alive) return;
  const tile = tileAt(world, p.x, p.y);
  const s = supportHeight(tile);
  if (s !== null) {
    if (f.h > s + 1e-3) return;
    const zhestko = f.vh < -POLYOT.zhestko;
    itog(world, p, zhestko ? 'zhestko' : 'myagko');
    p.polyot = null;
    p.level = s;
    p.z = s;
    if (zhestko) {
      p.land = LAND_TIME;
      p.vx = 0;
      p.vy = 0;
      if (VYSOTA.fallNoise) emitNoise(world, p.x, p.y, FALL_NOISE, 'fall');
      world.fx.shake = Math.max(world.fx.shake, 4);
      world.events.push({ type: 'fall', from: Math.round(f.hMax), to: s, x: p.x, y: p.y });
    } else {
      const [radius, source] = stepSound(world, p);
      emitNoise(world, p.x, p.y, radius, source);
      world.events.push({ type: 'land', x: p.x, y: p.y, polyot: true });
    }
    return;
  }
  if (f.h > 0) return;
  /* Опоры нет: обрыв, вода, яма. Магия кончилась над пустотой. */
  itog(world, p, 'upal');
  p.polyot = null;
  p.level = 0;
  p.z = 0;
  if (tile === TILE.OBRYV) { upal(world, p); return; }
  killPlayer(world, Math.atan2(p.vy || 0, p.vx || 0), tile === TILE.PIT ? 'yama' : 'voda');
}

/* Сколько рук по прохождению (не с камнем): ступень этажа. */
const ruk = (world) => world.stackLimit || 1;

/*
 * Ветер под ноги (igrok.js, выпуск): очередь только из ветров, рук по
 * прохождению хватает, прицел на герое или герой в воздухе. true — выпуск
 * съеден здесь (взлетел или посох щёлкнул пустым), false — пусть летит
 * обычный выстрел.
 */
export function vetromPodNogi(world, intent) {
  const p = world.player;
  if (!VETER.on || !polyotVkl(world)) return false;
  const n = p.stack.length;
  if (n < VETER.pryzhok.ruk || !p.stack.every((e) => e === 'wind')) return false;
  if (ruk(world) < VETER.pryzhok.ruk) return false;
  const vVozduhe = (p.air || 0) > 0 || Boolean(p.polyot);
  const podNogi = p.pricel && Math.hypot(p.pricel.x - p.x, p.pricel.y - p.y) <= VETER.podNogiR;
  if (!vVozduhe && !podNogi) return false;
  if (p.polyot && p.polyot.istochnik === 'ryvok') return false;
  if (!oplatitVypusk(world)) return true;
  const polyot = n >= VETER.polyot.ruk && ruk(world) >= VETER.polyot.ruk;
  const h = vysotaGeroya(p);
  p.stack = [];
  if (p.kamenV) { p.kamenV = false; world.events.push({ type: 'kamen', what: 'sgorel' }); }
  p.cooldown = 0.3;
  emitNoise(world, p.x, p.y, polyot ? 260 : 170, 'player');
  world.fx.shake = Math.max(world.fx.shake, 3);
  world.events.push({ type: 'veter-pod-nogi', ruk: polyot ? 3 : 2, x: p.x, y: p.y });
  p.polyot = null;
  if (polyot) {
    nachatPolyot(world, p, 'veter3', h, VETER.polyot.vh);
    p.polyot.rezhim = 'veter';
    return true;
  }
  nachatPolyot(world, p, 'veter2', h, VETER.pryzhok.vh);
  p.polyot.rezhim = 'pryzhok';
  /* Толчок вперёд: по ходу, а стоя — куда смотрит; разбег сохраняется. */
  const wish = Math.hypot((intent && intent.moveX) || 0, (intent && intent.moveY) || 0);
  const ang = wish > 0.2 ? Math.atan2(intent.moveY, intent.moveX) : (p.angle || 0);
  const v = Math.max(Math.hypot(p.vx || 0, p.vy || 0), PLAYER_SPEED * VETER.pryzhok.temp);
  p.vx = Math.cos(ang) * v;
  p.vy = Math.sin(ang) * v;
  return true;
}
