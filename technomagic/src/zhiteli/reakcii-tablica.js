/*
 * ЖИТЕЛИ И СТРАЖА РЕАГИРУЮТ НА МИР — таблицей (26.10, матрица
 * взаимодействий; Сергей: «у нас же всё должно реагировать на всё»).
 *
 * Реакция — данные, а не код в каждом месте (подсказка Библиотекаря по
 * большим играм, ___biblio/_razbory/vyzhimka-zelda-azerothcore-2026-10-26.md;
 * чужого кода нет, только устройство). Одна строка таблицы:
 *
 *   kto    'zhitel' | 'strazh';
 *   faza   в какой фазе строка смотрит: маленький автомат
 *          спокоен → тревога (житель) / смотрит (страж) → спокоен;
 *   esli   условие: ogon — огонь (пожар на полу или горящее стоя: дом,
 *          дерево) на виду не дальше N клеток; tiho — огня на виду нет
 *          уже N секунд; pozvan — житель позвал этого стража; voda — до
 *          воды дойти можно (бочка, колодец, ров — podgotovka/poisk.js);
 *          tolknuli — герой идёт прямо в него вплотную; neSvoyUgol —
 *          огонь не в «своём углу» стража, который тушит сам (поручение
 *          podgotovka: пост у моста бежит к колодцу — так и задумано, и
 *          таблица его не перебивает: позванный «посмотреть» стоял бы у
 *          огня, а не шёл за водой, и пост не пустел);
 *   to     что делает: krik — сказать вслух СУЩЕСТВУЮЩИМ окриком (новых
 *          озвученных реплик нет — строка «Стража! Сюда!» уже есть у стражи,
 *          src/vospriyatie/tolchok.js; надпись над головой, без голоса);
 *          pozvat-strazhu — ближайший страж идёт смотреть (callGuard);
 *          bezhat — прочь от огня; idti-smotret — страж идёт к огню;
 *          tushit — поручение «тушить» (src/podgotovka/zadachi.js: к воде,
 *          черпает, плещет);
 *   faza2  в какую фазу перейти;
 *   zov    докуда слышен крик, клеток (без него — ZOV);
 *   povtor не повторять строку раньше, чем через N секунд.
 *
 * Сам огонь никого не убивает и не тушится этим файлом: здесь только кто
 * что заметил и куда пошёл. Тушит ведро (splashWater) тем же правилом
 * воды, что заклинание.
 *
 * Только на этаже с `level.reakciiMira` (деревня v2): на принятых этажах
 * поведение то же, что было.
 *
 * Поломка для проверки: REAKCII_MIRA.on = false — никто не реагирует
 * (tests/vzaimodeystviya.mjs краснеет на «житель кричит и зовёт», «страж
 * идёт смотреть», «страж тушит дом»).
 */

import { TILE_SIZE, blocksMove } from '../level.js';
import { GROUND, ogonNaKletke } from '../field.js';
import { callGuard } from './mir.js';
import { noteAlarm } from '../mir/pitanie.js';
import { speak } from '../vospriyatie/tolchok.js';
import { vidnoOgon, nearestWater, fireInArea } from '../podgotovka/poisk.js';
import { nachatTushenie } from '../podgotovka/zadachi.js';

export const REAKCII_MIRA = { on: true };

export const TABLICA = [
  { id: 'zhitel-vidit-pozhar', kto: 'zhitel', faza: 'spokoen', esli: { ogon: 5 }, to: ['krik', 'pozvat-strazhu', 'bezhat'], faza2: 'trevoga', krik: 'Стража! Сюда!' },
  { id: 'zhitel-bezhit', kto: 'zhitel', faza: 'trevoga', esli: { ogon: 6 }, to: ['bezhat'] },
  { id: 'zhitel-uspokoilsya', kto: 'zhitel', faza: 'trevoga', esli: { tiho: 3 }, to: [], faza2: 'spokoen' },
  { id: 'zhitel-tolknuli', kto: 'zhitel', faza: 'spokoen', esli: { tolknuli: true }, to: ['krik'], krik: 'Эй! Не трогай.', povtor: 4 },
  /* Горящий страж кричит, ближний (≤ ZOV) бежит на крик; найдёт тело — «Убит!
     Тревога!» и ПОИСК (vospriyatie/reakcii.js, corpseSeen). Засада маслом —
     решение с последствием (04.12, Рот; Dishonored: тело находят). faza '*' —
     в любой фазе. Поломка для проверки: tests/zasada-maslo.mjs, п.2. */
  { id: 'strazh-gorit', kto: 'strazh', faza: '*', esli: { gorit: true }, to: ['krik', 'pozvat-strazhu'], krik: 'Горю! Сюда!', zov: 20, povtor: 30 },
  { id: 'strazh-pozvan', kto: 'strazh', faza: 'spokoen', esli: { pozvan: true, neSvoyUgol: true }, to: ['idti-smotret'], faza2: 'smotrit' },
  { id: 'strazh-vidit-pozhar', kto: 'strazh', faza: 'spokoen', esli: { ogon: 6, neSvoyUgol: true }, to: ['idti-smotret'], faza2: 'smotrit', povtor: 8 },
  { id: 'strazh-tushit', kto: 'strazh', faza: 'smotrit', esli: { ogon: 5, voda: true }, to: ['tushit'], faza2: 'spokoen' },
  { id: 'strazh-uspokoilsya', kto: 'strazh', faza: 'smotrit', esli: { tiho: 6 }, to: [], faza2: 'spokoen' },
];

/* Как часто тело оглядывается (секунды): не каждый кадр — обход окна
   клеток на каждого жителя дорог (22.10, «подтормаживает»). */
const OGLYADKA = 0.25;
/* Дальше этого огонь не ищут вовсе, клеток. */
const DALSHE_NE_VIDIT = 8;
/* Позвать можно стража не дальше этого, клеток. */
const ZOV = 16;
const BEG = 92;

/* Ближайший огонь на виду не дальше r клеток: { at, x, y, d } или null. */
export function ogonNaVidu(world, body, r = DALSHE_NE_VIDIT) {
  const bx = Math.floor(body.x / TILE_SIZE);
  const by = Math.floor(body.y / TILE_SIZE);
  let best = null;
  for (let ty = Math.max(0, by - r); ty <= Math.min(world.h - 1, by + r); ty += 1) {
    for (let tx = Math.max(0, bx - r); tx <= Math.min(world.w - 1, bx + r); tx += 1) {
      const at = ty * world.w + tx;
      if (!ogonNaKletke(world, at)) continue;
      const x = (tx + 0.5) * TILE_SIZE;
      const y = (ty + 0.5) * TILE_SIZE;
      const d = Math.hypot(x - body.x, y - body.y) / TILE_SIZE;
      if (d > r || (best && d >= best.d)) continue;
      if (!vidnoOgon(world, body, at)) continue;
      best = { at, x, y, d };
    }
  }
  return best;
}

function podhodit(world, body, rk, row, ogon) {
  const e = row.esli;
  if (e.ogon !== undefined && !(ogon && ogon.d <= e.ogon)) return false;
  if (e.gorit && !((body.burning || 0) > 0)) return false;
  if (e.tiho !== undefined && !(rk.tiho >= e.tiho)) return false;
  if (e.pozvan && !rk.pozvan) return false;
  if (e.neSvoyUgol && tushitSam(world, body)) return false;
  if (e.tolknuli && !tolkaet(world, body)) return false;
  if (row.povtor && rk.bylo[row.id] !== undefined && world.time - rk.bylo[row.id] < row.povtor) return false;
  if (e.voda && !(world.level && world.level.adaptive && nearestWater(world, body))) return false;
  return true;
}

const DEYSTVIYA = {
  krik(world, body, rk, row) {
    if (row.krik) speak(world, body, row.krik, row.kto === 'strazh' ? 'guard' : 'resident', 'pozhar');
  },
  'pozvat-strazhu'(world, body, rk, row) {
    /* Горящий кричит о себе: огня рядом может и не быть — точка он сам. */
    const tochka = rk.ogon || { x: body.x, y: body.y };
    let luchshiy = null;
    for (const g of world.enemies) {
      if (g === body || !g.alive || g.downed > 0 || g.state === 'chase' || g.task) continue;
      const d = Math.hypot(g.x - body.x, g.y - body.y) / TILE_SIZE;
      if (d <= (row.zov || ZOV) && (!luchshiy || d < luchshiy.d)) luchshiy = { g, d };
    }
    if (!luchshiy) return;
    const g = luchshiy.g;
    g.reakciya = g.reakciya || novaya();
    /* Крик горящего (row.zov) — бежит сразу и с временем на дорогу: срок
       осмотра (ai.js, search) тикает и в пути, и с 15 клеток позванный
       бросал на полпути (замер 04.12: через 4 с вернулся на пост). Без
       pozvan: строка strazh-pozvan позвала бы ещё раз и сбросила срок. */
    if (row && row.zov) {
      /* Точка — край пожара в две клетки к позванному: в огонь страж не идёт
         (ii/dumat.js, «в огонь дозорный не идёт»), а с края тело видно. */
      const k = Math.min(2, luchshiy.d) * TILE_SIZE / (luchshiy.d * TILE_SIZE || 1);
      const kray = { x: tochka.x + (g.x - tochka.x) * k, y: tochka.y + (g.y - tochka.y) * k };
      if (callGuard(world, g, kray, 'gorit')) g.search += luchshiy.d * 1.5;
      /* Услышавший поднимает тревогу: ПОИСК, как по найденному телу (МГС,
         stels-ii alarm.js: знают, что чужой есть, не знают где). */
      speak(world, g, 'Тревога! Горит наш!', 'guard', 'corpse');
      if (world.trevoga) noteAlarm(world, 'body', tochka.x, tochka.y);
    } else g.reakciya.pozvan = { x: tochka.x, y: tochka.y };
    world.events.push({ type: 'reakciya', chto: 'pozval', x: body.x, y: body.y, kogo: { x: g.x, y: g.y } });
  },
  'idti-smotret'(world, body, rk) {
    const t = rk.ogon || rk.pozvan;
    if (!t || body.state === 'chase' || body.task) return;
    /* pozhar — позвал житель, pozhar-sam — увидел сам (подпись на экране,
       src/zhiteli-vid.js). */
    callGuard(world, body, { x: t.x, y: t.y }, rk.pozvan ? 'pozhar' : 'pozhar-sam');
  },
  bezhat() { /* движение — каждый кадр, в shagReakciy */ },
  tushit(world, body) {
    if (nachatTushenie(world, body)) world.events.push({ type: 'reakciya', chto: 'tushit', x: body.x, y: body.y });
  },
};

function novaya() {
  return { faza: 'spokoen', zhdat: 0, tiho: 0, ogon: null, pozvan: null, bylo: {} };
}

/* Страж, который потушит сам по поручению (src/podgotovka/zadachi.js,
   assign: douser, этаж adaptive, огонь в своём углу). */
function tushitSam(world, g) {
  return Boolean(g.douser && world.level && world.level.adaptive && fireInArea(world, g) >= 0);
}

/* Герой идёт прямо в тело вплотную (толкает плечом). */
function tolkaet(world, body) {
  const p = world.player;
  if (!p || !p.alive) return false;
  const dx = body.x - p.x;
  const dy = body.y - p.y;
  const d = Math.hypot(dx, dy);
  const v = Math.hypot(p.vx || 0, p.vy || 0);
  if (d > TILE_SIZE * 0.75 || v < 20) return false;
  return ((p.vx || 0) * dx + (p.vy || 0) * dy) / (d * v || 1) > 0.5;
}

/* Прочь от огня — на соседнюю клетку, дальнюю от него (как бегут от
   опасности на «Операции», src/operation.js). */
function bezhatOt(world, body, ogon, dt) {
  const cx = Math.floor(body.x / TILE_SIZE);
  const cy = Math.floor(body.y / TILE_SIZE);
  const mozhno = (x, y) => x >= 0 && y >= 0 && x < world.w && y < world.h
    && !blocksMove(world.tiles[y * world.w + x]) && world.ground[y * world.w + x] !== GROUND.FIRE;
  const varianty = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => [cx + dx, cy + dy])
    .filter(([x, y]) => mozhno(x, y))
    .map(([x, y]) => ({ x: (x + 0.5) * TILE_SIZE, y: (y + 0.5) * TILE_SIZE }))
    .sort((a, b) => Math.hypot(b.x - ogon.x, b.y - ogon.y) - Math.hypot(a.x - ogon.x, a.y - ogon.y));
  const cel = varianty[0];
  if (!cel || Math.hypot(cel.x - ogon.x, cel.y - ogon.y) <= Math.hypot(body.x - ogon.x, body.y - ogon.y)) {
    body.vx = 0; body.vy = 0; return;
  }
  const dx = cel.x - body.x;
  const dy = cel.y - body.y;
  const gap = Math.hypot(dx, dy) || 1;
  const shag = Math.min(BEG * dt, gap);
  const nx = body.x + (dx / gap) * shag;
  const ny = body.y + (dy / gap) * shag;
  if (mozhno(Math.floor(nx / TILE_SIZE), cy)) body.x = nx;
  if (mozhno(Math.floor(body.x / TILE_SIZE), Math.floor(ny / TILE_SIZE))) body.y = ny;
  body.vx = (dx / gap) * BEG;
  body.vy = (dy / gap) * BEG;
  body.angle = Math.atan2(-(ogon.y - body.y), -(ogon.x - body.x));
}

/* Занят ли житель тем, что важнее огня рядом (донос, поручение, разговор). */
function zanyat(world, body, kto) {
  if (kto === 'zhitel') {
    if (body.witness && (body.witness.state === 'run' || body.witness.state === 'talk')) return true;
    if (body.errand) return true;
    if (world.zhiteli && world.zhiteli.talk && body.resident && world.zhiteli.talk.with === body.resident.id) return true;
    return false;
  }
  /* Страж на поручении (тушит, за плащом) — его ведёт podgotovka. */
  return body.state === 'chase' || Boolean(body.tend) || Boolean(body.task);
}

/* Шаг мира (src/mir/shag.js, после жителей, до распорядка). */
export function shagReakciy(world, dt) {
  if (!REAKCII_MIRA.on || !world.level || !world.level.reakciiMira || dt <= 0) return;
  const tela = [
    ...world.civilians.filter((c) => c.resident).map((b) => ['zhitel', b]),
    ...world.enemies.map((b) => ['strazh', b]),
  ];
  for (const [kto, body] of tela) {
    /* Горящего огонь сбивает с ног — кричать он при этом может (strazh-gorit). */
    if (!body.alive || (body.downed > 0 && !((body.burning || 0) > 0))) { if (body.reakciya) body.reakciya.faza = 'spokoen'; continue; }
    const rk = body.reakciya || (body.reakciya = novaya());
    rk.zhdat -= dt;
    if (rk.faza === 'trevoga' && rk.ogon) bezhatOt(world, body, rk.ogon, dt);
    if (rk.zhdat > 0) continue;
    rk.zhdat = OGLYADKA;
    if (zanyat(world, body, kto) && !((body.burning || 0) > 0)) continue;
    const ogon = ogonNaVidu(world, body);
    rk.tiho = ogon ? 0 : rk.tiho + OGLYADKA;
    rk.ogon = ogon || (rk.faza === 'spokoen' ? null : rk.ogon);
    const row = TABLICA.find((r) => r.kto === kto && (r.faza === rk.faza || r.faza === '*') && podhodit(world, body, rk, r, ogon));
    if (!row) continue;
    rk.bylo[row.id] = world.time;
    for (const d of row.to) DEYSTVIYA[d](world, body, rk, row);
    if (row.faza2 && row.faza2 !== rk.faza) {
      world.events.push({ type: 'reakciya', chto: 'faza', kto, id: row.id, faza: row.faza2, x: body.x, y: body.y });
      rk.faza = row.faza2;
    }
    if (row.esli.pozvan) rk.pozvan = null;
    if (rk.faza === 'spokoen') { rk.ogon = null; if (kto === 'zhitel') { body.vx = 0; body.vy = 0; } }
  }
}

/* Для распорядка (src/rasporyadok.js): житель в тревоге — не до дел. */
export const vTrevoge = (body) => Boolean(body && body.reakciya && body.reakciya.faza === 'trevoga');
