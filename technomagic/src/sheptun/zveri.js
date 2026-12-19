/*
 * ШЕПТУН: ЗВЕРИ — КРЫСА И СОБАКА, ПИСЬМО В ПОДПОЛЕ (этап 7, 27.10).
 * Данные мест — level.sheptun (src/derevnya2/sheptun.js). Модели нет —
 * фигура из примитивов (src/view3d/scena/zveri.js); заказ модели и звука —
 * docs/ASSETY-BRIEFY.md, «Звери шептуна».
 *
 *   КРЫСА    сидит у дома. Её берут захватом (src/sheptun/zahvat.js,
 *            трудность 1): крыса проходит там, где человек не пройдёт, —
 *            клетки level.sheptun.lazy (решётка продуха подпола), а глубокая
 *            вода, обрыв и пропасть ей закрыты. Отпущенная бежит домой своим
 *            путём (поиск в ширину по тому, что проходимо для крысы).
 *   ПИСЬМО   лежит в подполе. Крыса (захваченная) коснулась — несёт в зубах;
 *            донесла до тела героя — письмо у героя (событие pismo, kak
 *            'krysa'). Герой сам дошёл до письма (сжёг створку) — kak 'sam'.
 *            Отпустил крысу с письмом — письмо падает, где она была.
 *   СОБАКА   «собака сменила хозяина» (UO, docs/RAZBOR-ULTIMA-ONLINE.md §4
 *            п.5): своя — сидит у будки. Прикорм — ПУСК рядом (у кого есть
 *            глагол шептуна), потом SOBAKA.priruchit с рядом (не дальше
 *            SOBAKA.kormR); отошёл — начинай заново. Прирученная идёт за
 *            героем; верность SOBAKA.vernost, минус SOBAKA.vMinutu в минуту
 *            (UO: −10 в час — у нас в минутах), кончилась — к хозяину.
 *            Видит своего прежнего хозяина ближе SOBAKA.laiR — бежит к нему,
 *            лает (шум SOBAKA.shum) и ТАЩИТ его за штанину к герою
 *            SOBAKA.tyanet с; потом отпускает (страж идёт на пост сам),
 *            снова — не раньше SOBAKA.laiKd с.
 *
 * ПОЛОМКИ ДЛЯ ПРОВЕРКИ (tests/sheptun-zveri.mjs обязан покраснеть):
 *   ZVERI.lazy = false   — решётка держит и крысу (крыса сквозь решётку — нет);
 *   SOBAKA.tyanetVkl = false — облаяла, но не тащит (страж не сдвинулся).
 */

import { TILE, TILE_SIZE, blocksMove } from '../level.js';
import { hasSight } from '../mir/telo.js';
import { moveBody } from '../mir/setka.js';
import { emitNoise } from '../mir/zvuk-chasticy.js';
import { speak } from '../vospriyatie/tolchok.js';
import { walkCivilian } from '../zhiteli/hodba.js';
import { dobavit } from '../navyki/rost.js';
import { slovoSh } from './slova.js';

const T = TILE_SIZE;

export const ZVERI = { on: true, lazy: true, krysaR: 5, beg: 150, pismoR: 0.6 * T, otdatR: 1.2 * T, samR: 0.8 * T };
export const SOBAKA = {
  priruchit: 10,      /* с рядом — UO: 9–12 с, пока решает */
  kormR: 1.6 * T,
  vernost: 100,
  vMinutu: 10,
  laiR: 6 * T,
  laiKd: 12,
  tyanet: 4,          /* с тащит за штанину */
  tyanetV: 45,        /* точек/с */
  tyanetVkl: true,
  shum: 6 * T,
  shag: 170,          /* бег собаки */
  ryadomS: 2 * T,     /* идёт за героем, если дальше */
};

const ZAKRYTO_KRYSE = new Set([TILE.DEEP, TILE.PIT, TILE.OBRYV]);
const kl = (x, y) => [Math.floor(x / T), Math.floor(y / T)];
const centr = ([x, y]) => ({ x: (x + 0.5) * T, y: (y + 0.5) * T });
const zhivo = (b) => Boolean(b && b.alive !== false && !(b.downed > 0));

function lazy(world) {
  if (!world.lazyKletki) {
    world.lazyKletki = {};
    for (const [x, y] of (world.level.sheptun && world.level.sheptun.lazy) || []) world.lazyKletki[y * world.w + x] = 1;
  }
  return world.lazyKletki;
}

/* Проходима ли клетка для крысы. */
export function krysaMozhet(world, at) {
  if (at < 0 || at >= world.tiles.length) return false;
  const t = world.tiles[at];
  if (ZAKRYTO_KRYSE.has(t)) return false;
  if (ZVERI.lazy && lazy(world)[at]) return true;
  return !blocksMove(t);
}

/* Крысиный шаг: тот же расчёт углов, что у тела (moveBody), своя проходимость. */
export function idtiKryse(world, b, dx, dy) {
  const r = ZVERI.krysaR;
  const tverdo = (x, y) => !krysaMozhet(world, Math.floor(y / T) * world.w + Math.floor(x / T));
  if (dx) {
    const nx = b.x + dx;
    const e = nx + Math.sign(dx) * r;
    if (!tverdo(e, b.y - r + 1) && !tverdo(e, b.y + r - 1)) b.x = nx; else b.vx = 0;
  }
  if (dy) {
    const ny = b.y + dy;
    const e = ny + Math.sign(dy) * r;
    if (!tverdo(b.x - r + 1, e) && !tverdo(b.x + r - 1, e)) b.y = ny; else b.vy = 0;
  }
}

/* Путь крысы: поле расстояний от клетки цели (поиск в ширину). */
function poleKrysy(world, cel) {
  const N = world.w * world.h;
  const f = new Int32Array(N).fill(-1);
  const q = new Int32Array(N);
  let h = 0;
  let t = 0;
  const s = cel[1] * world.w + cel[0];
  f[s] = 0;
  q[t++] = s;
  while (h < t) {
    const a = q[h++];
    const ax = a % world.w;
    const ay = (a / world.w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = ax + dx;
      const ny = ay + dy;
      if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) continue;
      const i = ny * world.w + nx;
      if (f[i] !== -1 || !krysaMozhet(world, i)) continue;
      f[i] = f[a] + 1;
      q[t++] = i;
    }
  }
  return f;
}

/* Крыса бежит к клетке своим путём. true — добежала. */
function krysaK(world, b, cel, dt) {
  const goal = centr(cel);
  if (Math.hypot(goal.x - b.x, goal.y - b.y) < 3) { b.vx = 0; b.vy = 0; return true; }
  const key = `${cel[0]},${cel[1]}`;
  if (!b.put || b.put.key !== key || world.time - b.put.t > 1) b.put = { key, t: world.time, f: poleKrysy(world, cel) };
  const f = b.put.f;
  const [hx, hy] = kl(b.x, b.y);
  let best = f[hy * world.w + hx];
  if (best < 0) best = Infinity;
  let to = null;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const i = (hy + dy) * world.w + hx + dx;
    if (f[i] >= 0 && f[i] < best) { best = f[i]; to = [hx + dx, hy + dy]; }
  }
  const c = to ? centr(to) : goal;
  const cc = centr([hx, hy]);
  let tx = c.x;
  let ty = c.y;
  if (to && to[0] === hx && Math.abs(b.x - cc.x) > 2) tx = cc.x;
  if (to && to[1] === hy && Math.abs(b.y - cc.y) > 2) ty = cc.y;
  const d = Math.hypot(tx - b.x, ty - b.y) || 1;
  const step = Math.min(ZVERI.beg * dt, d);
  b.vx = ((tx - b.x) / d) * ZVERI.beg;
  b.vy = ((ty - b.y) / d) * ZVERI.beg;
  b.angle = Math.atan2(b.vy, b.vx);
  idtiKryse(world, b, ((tx - b.x) / d) * step, ((ty - b.y) / d) * step);
  return false;
}

/* Мир: звери и письма появляются с первым кадром этажа, где они названы. */
function sozdat(world) {
  const sh = world.level.sheptun;
  world.zveri = (sh.zveri || []).map((z) => {
    const c = centr(z.at);
    const b = { id: z.id, vid: z.vid, imya: z.imya || null, x: c.x, y: c.y, vx: 0, vy: 0, angle: Math.PI / 2, alive: true, dom: z.at.slice() };
    if (z.vid === 'sobaka') {
      b.hozyainKletka = z.hozyain.slice();
      b.nasha = false;
      b.vernost = 0;
      b.korm = null;
      b.laiKd = 0;
      b.tyanet = null;
    }
    return b;
  });
  world.pisma = (sh.pisma || []).map((p) => ({ id: p.id, ...centr(p.at), u: null }));
}

const hozyainSobaki = (world, s) => (world.enemies || []).find((e) => e.alive && e.home
  && Math.floor(e.home.x / T) === s.hozyainKletka[0] && Math.floor(e.home.y / T) === s.hozyainKletka[1])
  /* Обходчик с распорядком: home переезжает по точкам — узнаём по посту маршрута. */
  || (world.enemies || []).find((e) => e.alive && e.plan && e.plan.steps && e.plan.steps.some((st) => st.at && st.at[0] === s.hozyainKletka[0] && st.at[1] === s.hozyainKletka[1]));

/* Собака рядом с героем, не его, — её можно прикормить (или null). */
export function sobakaRyadom(world) {
  const p = world.player;
  for (const s of world.zveri || []) {
    if (s.vid !== 'sobaka' || !zhivo(s) || s.nasha || s.korm) continue;
    if (Math.hypot(s.x - p.x, s.y - p.y) <= SOBAKA.kormR) return s;
  }
  return null;
}

/* ПУСК у собаки — начали прикармливать. */
export function kormitSobaku(world, s) {
  s.korm = { t: 0 };
  world.events.push({ type: 'sobaka', chto: 'kormit', id: s.id, x: s.x, y: s.y });
}

function shagSobaki(world, s, dt) {
  const p = world.player;
  const dom = s.dom;
  /* Верность тает всё время, пока собака твоя, — и пока тащит. */
  if (s.nasha) s.vernost -= (SOBAKA.vMinutu / 60) * dt;
  if (s.tyanet) {
    const g = s.tyanet.g;
    s.tyanet.t -= dt;
    if (!zhivo(g) || s.tyanet.t <= 0) {
      if (g) { g.tyanut = false; if (zhivo(g)) { g.state = 'idle'; g.patrolWalk = true; g.homeField = null; } }
      world.events.push({ type: 'sobaka', chto: 'otpustila', id: s.id, sdvig: g ? Math.round(Math.hypot(g.x - s.tyanet.ot.x, g.y - s.tyanet.ot.y) / T * 10) / 10 : 0, x: s.x, y: s.y });
      s.tyanet = null;
      s.laiKd = SOBAKA.laiKd;
      return;
    }
    if (!SOBAKA.tyanetVkl) return;
    const d = Math.hypot(p.x - g.x, p.y - g.y) || 1;
    if (d > 1.5 * T) {
      const vx = ((p.x - g.x) / d) * SOBAKA.tyanetV * dt;
      const vy = ((p.y - g.y) / d) * SOBAKA.tyanetV * dt;
      moveBody(world, g, vx, vy);
      g.angle = Math.atan2(s.y - g.y, s.x - g.x);
      s.x = g.x + ((p.x - g.x) / d) * 0.6 * T;
      s.y = g.y + ((p.y - g.y) / d) * 0.6 * T;
      s.angle = Math.atan2(g.y - s.y, g.x - s.x);
    }
    return;
  }
  s.laiKd = Math.max(0, s.laiKd - dt);
  if (!s.nasha) {
    if (s.korm) {
      if (!p.alive || Math.hypot(s.x - p.x, s.y - p.y) > SOBAKA.kormR) {
        world.events.push({ type: 'sobaka', chto: 'brosil', id: s.id, sek: Math.round(s.korm.t * 10) / 10, x: s.x, y: s.y });
        s.korm = null;
      } else {
        s.korm.t += dt;
        s.angle = Math.atan2(p.y - s.y, p.x - s.x);
        if (s.korm.t >= SOBAKA.priruchit) {
          world.events.push({ type: 'sobaka', chto: 'priruchena', id: s.id, sek: Math.round(s.korm.t * 10) / 10, x: s.x, y: s.y });
          s.korm = null;
          s.nasha = true;
          s.vernost = SOBAKA.vernost;
          dobavit(world, 'ubezhdenie');
        }
      }
      return;
    }
    walkCivilian(world, s, dom, dt, SOBAKA.shag * 0.5);
    return;
  }
  /* Твоя. */
  if (s.vernost <= 0) {
    s.nasha = false;
    s.vernost = 0;
    world.events.push({ type: 'sobaka', chto: 'ushla', id: s.id, x: s.x, y: s.y });
    return;
  }
  const g = hozyainSobaki(world, s);
  if (g && s.laiKd <= 0 && zhivo(g) && !g.zahvachen && Math.hypot(g.x - s.x, g.y - s.y) <= SOBAKA.laiR && hasSight(world, s.x, s.y, g.x, g.y)) {
    const d = Math.hypot(g.x - s.x, g.y - s.y);
    if (d > 0.9 * T) {
      walkCivilian(world, s, kl(g.x, g.y), dt, SOBAKA.shag);
      return;
    }
    emitNoise(world, s.x, s.y, SOBAKA.shum, 'laet');
    world.events.push({ type: 'laet', id: s.id, na: `strazh:${s.hozyainKletka.join(',')}`, svoy: true, x: s.x, y: s.y });
    speak(world, g, slovoSh('rech.sobaka.strazh'), 'guard', 'sobaka');
    g.tyanut = true;
    g.state = 'idle';
    g.heard = null;
    s.tyanet = { g, t: SOBAKA.tyanet, ot: { x: g.x, y: g.y } };
    return;
  }
  if (p.alive && Math.hypot(p.x - s.x, p.y - s.y) > SOBAKA.ryadomS) walkCivilian(world, s, kl(p.x, p.y), dt, SOBAKA.shag);
  else { s.vx = 0; s.vy = 0; }
}

function shagKrysy(world, b, dt) {
  if (b.zahvachen) return;
  if (b.domoy) {
    if (krysaK(world, b, b.dom, dt)) b.domoy = false;
  }
}

function shagPisem(world) {
  const p = world.player;
  for (const pis of world.pisma || []) {
    if (pis.u === 'geroy') continue;
    if (pis.u) {
      const kr = (world.zveri || []).find((z) => z.id === pis.u);
      if (!kr) { pis.u = null; continue; }
      pis.x = kr.x;
      pis.y = kr.y;
      /* Отпущенная с письмом — роняет. */
      if (!kr.zahvachen) { pis.u = null; world.events.push({ type: 'pismo', chto: 'uronila', id: pis.id, x: pis.x, y: pis.y }); continue; }
      if (p.alive && Math.hypot(p.x - kr.x, p.y - kr.y) <= ZVERI.otdatR) {
        pis.u = 'geroy';
        world.events.push({ type: 'pismo', chto: 'u-geroya', kak: 'krysa', id: pis.id, x: p.x, y: p.y });
      }
      continue;
    }
    const kr = (world.zveri || []).find((z) => z.vid === 'krysa' && z.zahvachen && Math.hypot(z.x - pis.x, z.y - pis.y) <= ZVERI.pismoR);
    if (kr) { pis.u = kr.id; world.events.push({ type: 'pismo', chto: 'v-zubah', id: pis.id, x: pis.x, y: pis.y }); continue; }
    if (p.alive && Math.hypot(p.x - pis.x, p.y - pis.y) <= ZVERI.samR) {
      pis.u = 'geroy';
      world.events.push({ type: 'pismo', chto: 'u-geroya', kak: 'sam', id: pis.id, x: p.x, y: p.y });
    }
  }
}

/* Шаг мира (src/mir/shag.js, после стражи). */
export function shagZverey(world, dt) {
  if (!ZVERI.on || !world.level || !world.level.sheptun || dt <= 0) return;
  if (!world.zveri) sozdat(world);
  for (const z of world.zveri) {
    if (!zhivo(z)) continue;
    if (z.vid === 'sobaka') shagSobaki(world, z, dt);
    else if (z.vid === 'krysa') shagKrysy(world, z, dt);
  }
  shagPisem(world);
}

/* Письмо у героя (для квеста и экрана). */
export const pismoUGeroya = (world, id) => Boolean((world.pisma || []).find((p) => p.id === id && p.u === 'geroy'));
