/*
 * ТЕХНОМАГИЯ — очередь указаний в тактической паузе (ФИНИШ v3, п.5, слово
 * Сергея 05.10: «режим паузы надо — тогда будет удобно с телефона отдавать
 * указания»). Схема «ткнул — пошёл, ткнул в цель — действие» из UO и BG3.
 *
 * В паузе (src/vvod/taktika.js) каждое касание земли — пункт очереди, до
 * OCHERED_MAX штук:
 *   идти        ткнул в пол — героя поведёт по клеткам вокруг стен (A* по
 *               blocksMove, поиска пути у героя не было: он ходит стиком);
 *   заклинание  в руке набрана стихия, ткнул в точку или в цель — набор
 *               уходит В ПУНКТ (рука освобождается под следующий) и будет
 *               выпущен туда, как только герой дойдёт до этого пункта;
 *   говорить    ткнул в жителя — подойти и заговорить;
 *   бросить     ПУСК с ношей в руках — вылить/бросить ношу туда, куда
 *               смотрит герой (src/derevnya/nosha.js).
 * Снял паузу — герой исполняет по порядку в реальном времени. Любое ручное
 * движение или действие — очередь сбрасывается (как в BG3): человек взял
 * управление, и вести его дальше по старому плану значит отнять руль.
 * Отмена последнего пункта — Q / B / СБРОС в паузе (taktikaShag).
 *
 * Без DOM: экран (src/glavnoe/kadr.js) зовёт эти функции, прогон в Node
 * (tests/ochered.mjs) — те же.
 */

import { TILE_SIZE, blocksMove } from '../level.js';
import { burningIndex } from '../field.js';
import { targetNear } from '../aim.js';
import { tochkaVody } from './pricel-mysh.js';
import { residentOf, talkTarget, talkNow } from '../zhiteli.js';

const T = TILE_SIZE;

export const OCHERED_MAX = 5;

/* Поломка для проверки (tests/ochered.mjs): rabotaet = false — очередь
   набирается, но герой её не исполняет. Игра её не меняет. */
export const OCHERED = { rabotaet: true };

/* Сколько секунд после выхода из паузы выпуск, ПУСК и набор не считаются
   ручными: палец, который снял паузу, ещё лежит на кнопке. Ход и правый
   стик — ручные сразу. */
const LGOTA = 0.25;
/* Сколько секунд пункт может не двигаться с места, прежде чем его бросят. */
const ZASTRYAL = 1.2;

export const createOchered = () => ({ punkty: [], lgota: 0 });

const kletka = (v) => Math.floor(v / T);

/* ---------- поиск пути ---------- */

function prohodima(world, cx, cy) {
  if (cx < 0 || cy < 0 || cx >= world.w || cy >= world.h) return false;
  const at = cy * world.w + cx;
  return !blocksMove(world.tiles[at]) && !burningIndex(world, at);
}

/*
 * A* по клеткам, восемь соседей, по диагонали — только если оба бока
 * свободны (тело не режет угол, как и у стражи, src/ii/volna.js). Вернёт
 * точки-центры клеток от следующей за стартовой до цели; пусто — уже тут;
 * null — не пройти. Прямые участки склеиваются: поворот — вот и вся точка.
 */
export function putPoKletkam(world, ot, k) {
  const [sx, sy] = ot;
  const [gx, gy] = k;
  if (sx === gx && sy === gy) return [];
  if (!prohodima(world, gx, gy)) return null;
  const W = world.w;
  const size = W * world.h;
  const g = new Float32Array(size).fill(Infinity);
  const from = new Int32Array(size).fill(-1);
  const heap = [];
  const push = (f, at) => {
    heap.push([f, at]);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  const octile = (x, y) => {
    const dx = Math.abs(x - gx);
    const dy = Math.abs(y - gy);
    return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy);
  };
  const start = sy * W + sx;
  const goal = gy * W + gx;
  g[start] = 0;
  push(octile(sx, sy), start);
  while (heap.length) {
    const [, at] = pop();
    if (at === goal) break;
    const ax = at % W;
    const ay = (at / W) | 0;
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (!dx && !dy) continue;
        const nx = ax + dx;
        const ny = ay + dy;
        if (!prohodima(world, nx, ny)) continue;
        if (dx && dy && (!prohodima(world, ax + dx, ay) || !prohodima(world, ax, ay + dy))) continue;
        const n = ny * W + nx;
        const cost = g[at] + (dx && dy ? 1.4142 : 1);
        if (cost >= g[n]) continue;
        g[n] = cost;
        from[n] = at;
        push(cost + octile(nx, ny), n);
      }
    }
  }
  if (from[goal] < 0) return null;
  const cells = [];
  for (let at = goal; at !== start; at = from[at]) cells.push([at % W, (at / W) | 0]);
  cells.reverse();
  const out = [];
  let px = sx;
  let py = sy;
  for (let i = 0; i < cells.length; i += 1) {
    const [cx, cy] = cells[i];
    const next = cells[i + 1];
    const same = next && next[0] - cx === cx - px && next[1] - cy === cy - py;
    if (!same) out.push({ x: (cx + 0.5) * T, y: (cy + 0.5) * T });
    px = cx;
    py = cy;
  }
  return out;
}

const kletkaTela = (b) => [kletka(b.x), kletka(b.y)];

/* ---------- набор очереди (пауза) ---------- */

/* Жителю ли тычок: ближайший живой житель в пределах 26 точек. */
function zhitelyaUTochki(world, at) {
  let best = null;
  let bestD = 26;
  for (const civ of world.civilians || []) {
    if (!civ.resident || !civ.alive) continue;
    const d = Math.hypot(civ.x - at.x, civ.y - at.y);
    if (d < bestD) { best = civ; bestD = d; }
  }
  return best;
}

/* Где кончается последний пункт очереди (или стоит герой): с него будет
   первый шаг следующего. */
function konets(o, world) {
  const last = o.punkty[o.punkty.length - 1];
  return last ? { x: last.x, y: last.y } : { x: world.player.x, y: world.player.y };
}

function dobavit(o, world, punkt) {
  if (o.punkty.length >= OCHERED_MAX) return { ok: false, why: 'polna' };
  o.punkty.push(punkt);
  return { ok: true, tip: punkt.tip, n: o.punkty.length };
}

/*
 * Касание поля в паузе. `at` — точка мира. Ответ: { ok, tip, n } — пункт
 * встал; { ok:false, why } — не встал (polna, stena, vysota); { ok:true,
 * tip:'cel', cel } — выбрана цель без пункта (рука пуста, а ткнули во
 * врага: идти к нему никто не просил).
 */
export function ocheredTap(t, world, at) {
  const o = t.ochered;
  const p = world.player;
  if (!p.alive) return { ok: false, why: 'stena' };
  if (o.punkty.length >= OCHERED_MAX) return { ok: false, why: 'polna' };

  const zhitel = zhitelyaUTochki(world, at);
  if (zhitel) {
    if ((p.level || 0) > 0) return { ok: false, why: 'vysota' };
    const ot = konets(o, world);
    return dobavit(o, world, {
      tip: 'govorit', id: zhitel.resident.id, x: zhitel.x, y: zhitel.y,
      put: putPoKletkam(world, [kletka(ot.x), kletka(ot.y)], kletkaTela(zhitel)) || [],
    });
  }

  /* Цель под пальцем: враг или предмет. Тесно — пальцем мимо не берём. */
  const cel = targetNear(world, at.x, at.y, 36);
  if (p.stack.length) {
    /* Ток в воду — в саму точку (src/vvod/pricel-mysh.js, TOK_V_VODU). */
    if (!cel && tochkaVody(world, at, p.stack) && !Number.isFinite(at.h)) at = { ...at, h: 0 };
    const stack = p.stack.slice();
    p.stack = [];
    p.charging = null;
    p.chargeLeft = 0;
    const tochka = cel ? { x: cel.x, y: cel.y } : { x: at.x, y: at.y };
    /* Высота точки (ступени, view3d/vvod.js pickWorld): снаряд ляжет в
       неё, а не пролетит дальше (src/mir/pricel.js; отзыв 22.10, п.13). */
    const h = !cel && Number.isFinite(at.h) ? at.h : null;
    return dobavit(o, world, { tip: 'zaklinanie', x: tochka.x, y: tochka.y, h, cel: cel || null, stack, put: [] });
  }
  if (cel) return { ok: true, tip: 'cel', cel };

  if ((p.level || 0) > 0) return { ok: false, why: 'vysota' };
  const ot = konets(o, world);
  const put = putPoKletkam(world, [kletka(ot.x), kletka(ot.y)], [kletka(at.x), kletka(at.y)]);
  if (!put) return { ok: false, why: 'stena' };
  /* Последняя точка — ровно то, куда ткнули, а не центр клетки. */
  if (put.length) put[put.length - 1] = { x: at.x, y: at.y };
  else put.push({ x: at.x, y: at.y });
  return dobavit(o, world, { tip: 'idti', x: at.x, y: at.y, put });
}

/*
 * ПУСК в паузе с ношей в руках: «вылить/бросить туда» — пункт, а не выход
 * из паузы. Правда, если нести нечего, ПУСК остаётся пуском (false).
 */
export function ocheredPusk(t, world, intent) {
  const p = world.player;
  if (!intent.fired || !p.ruki || !p.alive) return null;
  const o = t.ochered;
  if (p.ruki.vid === 'banka') return { ok: false, why: 'banka' };
  const ugol = intent.aimAngle !== null && intent.aimAngle !== undefined ? intent.aimAngle : p.angle;
  const ot = konets(o, world);
  return dobavit(o, world, { tip: 'brosit', x: ot.x + Math.cos(ugol) * 2 * T, y: ot.y + Math.sin(ugol) * 2 * T, ugol, put: [] });
}

/* Отмена последнего пункта (СБРОС: Q / B). Набор заклинания возвращается
   в руку. true — что-то снято. */
export function ocheredOtmena(t, world) {
  const o = t.ochered;
  const p = o.punkty.pop();
  if (!p) return false;
  if (p.tip === 'zaklinanie' && p.stack && !p.nabrano) world.player.stack = p.stack.concat(world.player.stack).slice(0, world.stackLimit || 5);
  return true;
}

/* Выход из паузы: пальцу на кнопке ПУСК даём секунду-другую не мешать. */
export function ocheredVyshli(t) { t.ochered.lgota = LGOTA; }

/* ---------- исполнение (реальное время) ---------- */

/* Взял ли человек управление в этом кадре. */
function ruchnoe(o, intent, raw) {
  if (Math.hypot(intent.moveX || 0, intent.moveY || 0) > 0.2) return true;
  if (raw && raw.aimStick !== null && raw.aimStick !== undefined) return true;
  if (o.lgota > 0) return false;
  return Boolean(intent.fired || intent.jump || intent.crouch || intent.strike || intent.dump
    || intent.charge || intent.throwCoin || intent.stash);
}

function idtiK(world, intent, to, ostanovitsya) {
  const p = world.player;
  const dx = to.x - p.x;
  const dy = to.y - p.y;
  const d = Math.hypot(dx, dy);
  /* Последняя точка — тормозим пропорционально, чтобы встать на ней, а не
     пролететь (ускорение героя 3600 против скорости 252). */
  const mag = ostanovitsya ? Math.min(1, d / 18) : 1;
  intent.moveX = (dx / (d || 1)) * mag;
  intent.moveY = (dy / (d || 1)) * mag;
  return d;
}

/*
 * Один кадр исполнения: вызывается с намерением человека до update().
 * Правит намерение (ход, прицел, выпуск, разговор). Ответ: 'sbros' —
 * человек перехватил, очередь снята; 'gotovo' — последний пункт сделан;
 * null.
 */
export function ocheredShag(t, world, intent, raw, dt) {
  const o = t.ochered;
  if (o.lgota > 0) o.lgota = Math.max(0, o.lgota - dt);
  if (!o.punkty.length) return null;
  const p = world.player;
  if (!p.alive || world.state !== 'play') { o.punkty.length = 0; return null; }
  if (ruchnoe(o, intent, raw)) {
    /* Заклинание, которое не начали выпускать, возвращается в руку: набор
       стоил времени паузы, и терять его молча нельзя. */
    const nabor = o.punkty.find((q) => q.tip === 'zaklinanie' && !q.nabrano);
    if (nabor && !p.stack.length) p.stack = nabor.stack.slice(0, world.stackLimit || 5);
    o.punkty.length = 0;
    return 'sbros';
  }
  if (!OCHERED.rabotaet) return null;
  /* Разговор открыт — очередь ждёт: отвечают словами, а не ногами. */
  if (talkNow(world)) return null;

  const it = o.punkty[0];
  it.t = (it.t || 0) + dt;
  const sdelan = () => {
    o.punkty.shift();
    return o.punkty.length ? null : 'gotovo';
  };

  if (it.tip === 'idti' || it.tip === 'govorit') {
    let cel = { x: it.x, y: it.y };
    if (it.tip === 'govorit') {
      const civ = residentOf(world, it.id);
      if (!civ || !civ.alive) return sdelan();
      cel = { x: civ.x, y: civ.y };
      const d = Math.hypot(civ.x - p.x, civ.y - p.y);
      if (talkTarget(world) === it.id || d < 0.9 * T) {
        intent.talk = it.id;
        return sdelan();
      }
      if (it.t > 25) return sdelan();
    }
    /* Путь — от того места, где герой стоит сейчас: мир мог измениться
       (бочку сдвинули, огонь), а прежний путь — расчёт на пустую комнату. */
    it.perescet = (it.perescet || 0) - dt;
    if (!it.zhivoy || it.perescet <= 0) {
      const put = putPoKletkam(world, kletkaTela(p), [kletka(cel.x), kletka(cel.y)]);
      if (!put) return sdelan();
      if (it.tip === 'idti') {
        if (put.length) put[put.length - 1] = { x: it.x, y: it.y };
        else put.push({ x: it.x, y: it.y });
      }
      it.zhivoy = put;
      it.put = put;
      it.perescet = it.tip === 'govorit' ? 0.4 : 1.5;
    }
    while (it.zhivoy.length) {
      const wp = it.zhivoy[0];
      const poslednyaya = it.zhivoy.length === 1 && it.tip === 'idti';
      if (Math.hypot(wp.x - p.x, wp.y - p.y) < (poslednyaya ? 4 : 7)) it.zhivoy.shift();
      else break;
    }
    if (!it.zhivoy.length) {
      if (it.tip === 'idti') return sdelan();
      return null;
    }
    const wp = it.zhivoy[0];
    const d = idtiK(world, intent, wp, it.zhivoy.length === 1 && it.tip === 'idti');
    /* Стоит на месте и не идёт — упёрся: пересчёт, а на второй раз — бросить. */
    if (it.tip === 'idti') {
      if (it.dalshe === undefined || d < it.dalshe - 3) { it.dalshe = d; it.zastryal = 0; } else it.zastryal = (it.zastryal || 0) + dt;
      if (it.zastryal > ZASTRYAL) {
        it.zastryal = 0;
        it.dalshe = undefined;
        it.zhivoy = null;
        it.srywov = (it.srywov || 0) + 1;
        if (it.srywov >= 2) return sdelan();
      }
    }
    return null;
  }

  if (it.tip === 'zaklinanie') {
    const cel = it.cel && it.cel.alive !== false ? it.cel : null;
    const to = cel ? { x: cel.x, y: cel.y } : { x: it.x, y: it.y };
    intent.aimAngle = Math.atan2(to.y - p.y, to.x - p.x);
    if (!cel && it.h !== null && it.h !== undefined) intent.aimPoint = { x: it.x, y: it.y, h: it.h, kind: 'tochka' };
    if (!it.nabrano) {
      /* В руке чужой набор (набрали уже после выхода) — дать ему уйти. */
      if (p.stack.length && it.t < 0.8) return null;
      p.stack = it.stack.slice();
      p.charging = null;
      p.chargeLeft = 0;
      it.nabrano = true;
      it.t = 0;
      return null;
    }
    if (p.stack.length) intent.attack = true;
    else if (!(p.windup > 0)) return sdelan();
    if (it.t > 3) { p.stack = []; return sdelan(); }
    return null;
  }

  if (it.tip === 'brosit') {
    if (!p.ruki) return sdelan();
    intent.aimAngle = it.ugol;
    it.kadr = (it.kadr || 0) + 1;
    /* Кадр на поворот, потом нажатие — ПУСК ноши берётся по фронту. */
    if (it.kadr >= 2) { intent.attack = true; if (it.kadr >= 3) return sdelan(); }
    return null;
  }

  return sdelan();
}

/*
 * То, что рисуют обе отрисовки (world.ochered): пункты с номерами и
 * ломаная пути от героя через все пункты. null — очереди нет.
 */
export function ocheredVid(t, world) {
  const o = t && t.ochered;
  if (!o || !o.punkty.length || !world || !world.player.alive) return null;
  const punkty = [];
  let ot = { x: world.player.x, y: world.player.y };
  o.punkty.forEach((it, i) => {
    const put = (i === 0 && it.zhivoy ? it.zhivoy : it.put) || [];
    const cel = it.tip === 'zaklinanie' && it.cel && it.cel.alive !== false ? it.cel : null;
    const x = it.tip === 'govorit' || cel ? (cel || residentOf(world, it.id) || it).x : it.x;
    const y = it.tip === 'govorit' || cel ? (cel || residentOf(world, it.id) || it).y : it.y;
    punkty.push({ n: i + 1, tip: it.tip, x, y, ot, put: put.map((q) => ({ x: q.x, y: q.y })), element: it.stack ? it.stack[0] : null });
    if (it.tip === 'idti' || it.tip === 'govorit') ot = { x, y };
  });
  return { punkty };
}
