/*
 * ТЕХНОМАГИЯ — мир, часть: рывок-молния (этап 5 «перемещение», 27.10).
 *
 * Как blink в Dishonored — «забавно» (Сергей, docs/RESHENIYA-KLASSY-2026-10-27.md).
 * Образцы и числа — docs/RAZBOR-SVOIH-IGR-2026-10-27.md §2.2: готового blink
 * у Сергея нет; длительность «быстро, но не мгновенно» — зип-крюк PAUK.
 *
 *   КАК      молния в руке (вся очередь — молнии) + прыжок: маг уходит
 *            молнией по прицелу на RYVOK.dal (4 клетки) или до точки
 *            прицела, если она ближе. Очередь уходит в рывок.
 *   ПУТЬ     луч по сетке шагом RYVOK.shag: стена режет путь (стоп у стены),
 *            тело на пути — тоже; стекло и окно молния бьёт — звон на
 *            этаж, клетка становится полом; ступень выше на одну можно —
 *            встать на бочку или край крыши (подтянуться без лазания), выше —
 *            стена. Над обрывом и водой молния пролетает, но не садится:
 *            конец — последняя клетка, где тело встаёт целиком. Некуда —
 *            рывка нет, заряд цел (событие ryvok-nekuda).
 *   ЦЕНА     RYVOK.cena заряда посоха (30 из 100 — цена пары, posoh.js);
 *            не хватает — посох щёлкает, рывка нет. Договор начала деревни
 *            (src/derevnya2/nachalo.js) считает рывок выпуском.
 *   ГРОМКО   гром RYVOK.shum (как сгусток, 260) в точке ухода и в точке
 *            посадки, вспышка (world.fx.flash). Стража идёт на оба.
 *   ХИМИЯ    посадка в лужу бьёт током себя и всех в этой воде
 *            (src/mir/razryad.js, discharge): впрыгнул к стражам в луже —
 *            разрядил их, но и сам в воде.
 * Пока идёт рывок, тело в магическом полёте (p.polyot, istochnik 'ryvok'):
 * обрыв под ним не убивает (src/mir/obryv.js).
 *
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: RYVOK.stena = false — луч не видит стен;
 * tests/polyot.mjs, «рывок в стену — стоп у стены», обязан покраснеть.
 * RYVOK.on = false — рывка нет вовсе.
 */

import { TILE, TILE_SIZE, supportHeight } from '../level.js';
import { GROUND, groundAt } from '../field.js';
import { spellOf } from '../vendor/khimiya@1.4.1/magic.js';
import { BODY } from './konstanty.js';
import { tileAt } from './setka.js';
import { livingBodies } from './telo.js';
import { emitNoise, spark } from './zvuk-chasticy.js';
import { shatter } from './cepochka.js';
import { discharge } from './razryad.js';
import { oplatitVypusk } from './posoh.js';
import { active, levelOf, WINDOW_SMASH } from './vysota.js';

const T = TILE_SIZE;

export const RYVOK = {
  on: true,
  stena: true,
  dal: 4 * T,          /* дальность, px — около 4 клеток */
  cena: 30,            /* заряд посоха */
  vremya: 0.2,         /* с на полную дальность */
  shum: 260,           /* гром, радиус px (как сгусток) */
  shag: 4,             /* шаг луча, px */
};

const PUSTO = new Set([TILE.OBRYV, TILE.DEEP, TILE.PIT]);
const R = BODY - 1;
const UGLY = [[-R, -R], [R, -R], [-R, R], [R, R]];
let BOLT = null;
const molniya = () => BOLT || (BOLT = spellOf(['bolt']).substance);

export function ryvokMozhno(world) {
  const p = world.player;
  if (!RYVOK.on || !active(world) || !p.alive) return false;
  if (!p.stack.length || !p.stack.every((e) => e === 'bolt')) return false;
  if (p.climb || p.land > 0 || p.ruki || p.bezPosoha || (p.stun || 0) > 0) return false;
  return !(p.polyot && p.polyot.istochnik === 'ryvok');
}

const kletka = (world, x, y) => Math.floor(y / T) * world.w + Math.floor(x / T);

/*
 * Путь рывка от героя под углом ang не дальше D px:
 * { x, y, level, d, kletok, okna, stena } или null — встать негде.
 */
export function putRyvka(world, p, ang, D) {
  const level = levelOf(p);
  const cos = Math.cos(ang);
  const sin = Math.sin(ang);
  const okna = [];
  let best = null;
  let stena = false;
  const zhivye = livingBodies(world).filter((b) => b !== p);
  for (let d = RYVOK.shag; d <= D + 1e-6; d += RYVOK.shag) {
    const x = p.x + cos * d;
    const y = p.y + sin * d;
    let stop = false;
    let stoit = true;
    let sMin = Infinity;
    let sMax = -Infinity;
    for (const [ox, oy] of UGLY) {
      const t = tileAt(world, x + ox, y + oy);
      if (t === TILE.WINDOW || t === TILE.GLASS) {
        const at = kletka(world, x + ox, y + oy);
        if (!okna.includes(at)) okna.push(at);
        stoit = false;
        continue;
      }
      const s = supportHeight(t);
      if (s === null) {
        if (PUSTO.has(t) || !RYVOK.stena) { stoit = false; continue; }
        stop = true;
        break;
      }
      if (s > level + 1 && RYVOK.stena) { stop = true; break; }
      sMin = Math.min(sMin, s);
      sMax = Math.max(sMax, s);
    }
    if (!stop && zhivye.some((b) => Math.hypot(b.x - x, b.y - y) < BODY * 2)) stop = true;
    if (stop) { stena = true; break; }
    if (stoit && sMin === sMax && sMax <= level + 1) best = { x, y, level: sMax, d, oknaDo: okna.length };
  }
  if (!best || best.d < T * 0.5) return null;
  return { x: best.x, y: best.y, level: best.level, d: best.d, kletok: best.d / T, okna: okna.slice(0, best.oknaDo), stena };
}

/* Выбить стекло и окно на пути: стекло — правилом химии, окно — как с разбега. */
function bitStekla(world, okna) {
  for (const at of okna) {
    const x = ((at % world.w) + 0.5) * T;
    const y = (((at / world.w) | 0) + 0.5) * T;
    if (world.tiles[at] === TILE.GLASS) shatter(world, at, molniya());
    if (world.tiles[at] === TILE.WINDOW || world.tiles[at] === TILE.GLASS) {
      world.tiles[at] = TILE.FLOOR;
      world.rebake = true;
    }
    emitNoise(world, x, y, WINDOW_SMASH, 'glass');
    world.events.push({ type: 'glass' });
    world.events.push({ type: 'window-smash', x, y, ryvok: true });
  }
}

function nachat(world, p, intent) {
  const ang = intent.aimAngle !== null && intent.aimAngle !== undefined ? intent.aimAngle : (p.angle || 0);
  const doPricela = p.pricel ? Math.hypot(p.pricel.x - p.x, p.pricel.y - p.y) : 0;
  const D = doPricela >= T * 0.5 ? Math.min(RYVOK.dal, doPricela) : RYVOK.dal;
  const put = putRyvka(world, p, ang, D);
  if (!put) {
    world.events.push({ type: 'ryvok-nekuda', x: p.x, y: p.y });
    return;
  }
  if (!oplatitVypusk(world, RYVOK.cena)) return;
  p.stack = [];
  p.charging = null;
  p.chargeLeft = 0;
  if (p.kamenV) { p.kamenV = false; world.events.push({ type: 'kamen', what: 'sgorel' }); }
  p.cooldown = Math.max(p.cooldown || 0, 0.25);
  bitStekla(world, put.okna);
  p.polyot = {
    istochnik: 'ryvok', rezhim: 'ryvok', t: 0, dur: Math.max(0.06, RYVOK.vremya * (put.d / RYVOK.dal)),
    fx: p.x, fy: p.y, tx: put.x, ty: put.y, fromZ: p.z || levelOf(p), toLevel: put.level,
    h: Math.max(p.z || 0, put.level), vh: 0, ot: { x: p.x, y: p.y }, hMax: Math.max(p.z || 0, put.level),
  };
  p.air = 0;
  p.hop = 0;
  p.vx = 0;
  p.vy = 0;
  p.angle = ang;
  emitNoise(world, p.x, p.y, RYVOK.shum, 'player');
  spark(world, p.x, p.y, ang, 2.4, 14, '#9fe8ff', 220);
  world.fx.flash = Math.max(world.fx.flash, 0.25);
  world.fx.shake = Math.max(world.fx.shake, 3);
  world.events.push({ type: 'ryvok', kletok: put.kletok, cena: RYVOK.cena, stena: put.stena, okon: put.okna.length, x: p.x, y: p.y });
}

function zakonchit(world, p, f) {
  p.polyot = null;
  p.x = f.tx;
  p.y = f.ty;
  p.level = f.toLevel;
  p.z = f.toLevel;
  p.arc = 0;
  emitNoise(world, p.x, p.y, RYVOK.shum, 'player');
  spark(world, p.x, p.y, 0, 3.2, 16, '#9fe8ff', 200);
  const kletok = Math.hypot(f.tx - f.fx, f.ty - f.fy) / T;
  world.events.push({ type: 'ryvok-konec', kletok, vremya: f.t, x: p.x, y: p.y, level: p.level });
  /* Сел в воду — молния ушла в лужу: себя и всех, кто в ней. */
  if (p.level === 0 && groundAt(world, p.x, p.y) === GROUND.WATER) {
    world.events.push({ type: 'ryvok-v-luzhu', x: p.x, y: p.y });
    discharge(world, p.x, p.y, molniya());
  }
}

/*
 * Шаг героя (igrok.js, до vysotaStep): идёт рывок — тело летит по пути,
 * шаг съеден; нажат прыжок с молнией в руке — рывок начинается. true —
 * шаг съеден (ни ходьбы, ни прыжка, ни выпуска в этот кадр).
 */
export function ryvokShag(world, dt, intent) {
  const p = world.player;
  const f = p.polyot;
  if (f && f.istochnik === 'ryvok') {
    f.t += dt;
    const k = Math.min(1, f.t / f.dur);
    p.x = f.fx + (f.tx - f.fx) * k;
    p.y = f.fy + (f.ty - f.fy) * k;
    p.z = f.fromZ + (f.toLevel - f.fromZ) * k;
    p.arc = Math.sin(k * Math.PI) * 0.3;
    f.h = Math.max(p.z, f.toLevel);
    if (k >= 1) zakonchit(world, p, f);
    return true;
  }
  if (!intent || !intent.jump || !ryvokMozhno(world)) return false;
  nachat(world, p, intent);
  return true;
}
