/*
 * Жители: мир — расстановка жителей (initResidents), состояния заданий, зов стража,
 * действия реплик (ACTS), с кем говорить сейчас, журнал для экрана.
 */

import { talkView as viewOf } from '../razgovory.js';
import { createQuestLog, stepQuests, questsView, STATE } from '../zadaniya.js';
import { TILE_SIZE, blocksMove } from '../level.js';
import { hasSight } from '../world.js';
import { INVESTIGATE } from '../vendor/stels-ii@1.0.0/tuning.js';
import { QUESTS, questDefs } from './zadaniya.js';
import { NAMES, TREES } from './slova.js';
import { LIE_DELAY, TALK_REACH } from './konstanty.js';
/* Жители из редактора (06.10): дерево, задание, распорядок — из данных. */
import { zadanieZhitelya, derevoZhitelya, raspisanie, privyazat, idZhitelya, vydatNagradu, GILDII } from './shablony.js';
import { nachatProsbu, DELA_S_VESHCHYU } from './prosby.js';
import { postavitFlag } from '../pamyat/reestr.js';
/* Учитель за монеты (закон UO, этап 3). */
import { dobavitUrok, urokCtx, urok } from '../navyki/uchitel.js';

/* =========================================================
   МИР
   ========================================================= */

export const cellOf = (body) => [Math.floor(body.x / TILE_SIZE), Math.floor(body.y / TILE_SIZE)];
export const centre = ([x, y]) => ({ x: (x + 0.5) * TILE_SIZE, y: (y + 0.5) * TILE_SIZE });
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/* Жители этажа: клетка карты → id. Зовётся из createWorld. */
export function initResidents(world) {
  const spec = world.level && world.level.residents;
  /* Жители из редактора: клетка → { imya, gildiya, repliki, rasporyadok, zadanie }. */
  const izRedaktora = world.level && world.level.zhiteli && Object.keys(world.level.zhiteli).length ? world.level.zhiteli : null;
  if (!spec && !izRedaktora) return;
  const defs = izRedaktora
    ? Object.entries(izRedaktora).map(([key, z]) => zadanieZhitelya(key, z)).filter(Boolean)
    : QUESTS;
  const zh = {
    flags: {},
    memory: {},
    defs,
    izRedaktora,
    svyazi: {},
    log: createQuestLog(defs),
    talk: null,
    refusal: null,
    wanted: false,
    lie: null,
    cellCause: null,
    hammer: null,
    called: {},
  };
  world.zhiteli = zh;

  /* Обязательное взято с первой секунды: о нём говорит строка этажа. */
  if (zh.log.entries.yadro) zh.log.entries.yadro = { ...zh.log.entries.yadro, state: STATE.taken, at: 0 };

  for (const civ of world.civilians) {
    const [x, y] = cellOf(civ);
    const z = izRedaktora && izRedaktora[`${x},${y}`];
    if (z) {
      const key = `${x},${y}`;
      /* Рост, сложение, пол модели — только вид (src/derevnya/zhiteli.js). */
      if (world.level && world.level.oblik && world.level.oblik[key]) civ.oblik = world.level.oblik[key];
      civ.resident = {
        id: idZhitelya(key), home: [x, y], angle: civ.angle,
        /* Имя с гильдией — его видно над разговором (talkNow берёт отсюда). */
        name: GILDII[z.gildiya] ? `${z.imya || 'Житель'} · ${GILDII[z.gildiya]}` : String(z.imya || 'Житель'),
        gildiya: GILDII[z.gildiya] ? z.gildiya : null,
        tree: derevoZhitelya(key, z, (world.level && world.level.prosby && world.level.prosby[key]) || null),
        raspisanie: raspisanie(z),
      };
      continue;
    }
    const entry = spec && spec[`${x},${y}`];
    if (!entry) continue;
    civ.resident = { id: entry.id, name: NAMES[entry.id] || entry.id, home: [x, y], angle: civ.angle };
    if (entry.witness === false) civ.witness = null;
  }

  const sb = world.level.sandbox || {};
  if (sb.hammer) zh.hammer = { cell: sb.hammer, ...centre(sb.hammer), taken: false };
  /* Что стережёт задание жителя: стражник, свеча, клетка, вещь (shablony.js). */
  if (izRedaktora) for (const [key, z] of Object.entries(izRedaktora)) zh.svyazi[key] = privyazat(world, z);
}

export const residentOf = (world, id) => world.civilians.find((c) => c.resident && c.resident.id === id) || null;

export function guardAtPost(world, cell) {
  if (!cell) return null;
  return world.enemies.find((e) => e.post
    && Math.floor(e.post.x / TILE_SIZE) === cell[0] && Math.floor(e.post.y / TILE_SIZE) === cell[1]) || null;
}

function questStates(world) {
  const out = {};
  for (const [id, entry] of Object.entries(world.zhiteli.log.entries)) out[id] = entry.state;
  return out;
}

/* Видел ли житель твоё преступление и не куплен ли. */
export function sawCrime(civ) {
  const w = civ && civ.witness;
  return Boolean(w && w.crime && w.state !== 'hushed');
}

/* Снимок мира для условий разговора (razgovory.js, testCond). */
export function ctxFor(world, civ) {
  const zh = world.zhiteli;
  return {
    flags: zh.flags,
    coins: world.coinsLeft || 0,
    quests: questStates(world),
    wanted: zh.wanted,
    alarm: world.trevoga ? world.trevoga.state : 'calm',
    saw: sawCrime(civ),
    crime: civ && civ.witness && civ.witness.crime ? civ.witness.crime.kind : null,
    witness: civ && civ.witness ? civ.witness.state : null,
    urok: civ ? urokCtx(world, civ) : {},
  };
}

/* Задание: шаг журнала + события в мир. */
export function questStep(world, action) {
  const zh = world.zhiteli;
  const out = stepQuests(zh.log, { t: world.time, ...action }, zh.defs || QUESTS);
  if (out.rejected) return false;
  zh.log = out.log;
  for (const event of out.events) world.events.push(event);
  return true;
}

/*
 * Позвать стража в точку — как шум МГС, но одному стражу и без шума на
 * весь двор (ai.js, ветка alert: дойдёт, осмотрится INVESTIGATE секунд,
 * вернётся на пост). Тревога от этого не поднимается: позвали — не
 * значит «видели чужого».
 */
export function callGuard(world, guard, point, source) {
  if (!guard || !guard.alive || guard.downed > 0 || guard.state === 'chase') return false;
  guard.heard = { x: point.x, y: point.y, origin: { x: point.x, y: point.y, source } };
  guard.state = 'alert';
  guard.think = 0;
  guard.search = INVESTIGATE;
  world.events.push({ type: 'guard-called', x: point.x, y: point.y, source });
  return true;
}

export function nearestGuardTo(world, point) {
  let best = null;
  let bestD = Infinity;
  for (const g of world.enemies) {
    if (!g.alive || g.downed > 0 || g.state === 'chase') continue;
    const d = dist(g, point);
    if (d < bestD) { bestD = d; best = g; }
  }
  return best;
}

/* Поступки жителей по слову разговора. */
const ACTS = {
  /* Мефодий: через LIE_DELAY крикнет стражу у сторожки, что у амбара
     шарятся. Страж уходит смотреть — разговор, а не монета. */
  'lie-guard': (world) => {
    world.zhiteli.lie = { at: world.time + LIE_DELAY };
  },
  /* Кузнец идёт к клетке и открывает её ключом. */
  'open-cell': (world, civ) => {
    const sb = world.level.sandbox || {};
    if (!sb.cell || !civ) return;
    civ.errand = { what: 'open-cell', to: sb.cell.key, back: civ.resident.home };
  },
  /* Просьба к жителю (src/derevnya/zhiteli.js, prosba): идёт к свече и
     зажигает или задувает её сам (hodba.js, поручение 'svecha'). Встаёт
     на соседнюю с целью клетку — ближнюю к себе. */
  prosba: (world, civ, effect) => {
    const p = world.level && world.level.prosby && world.level.prosby[effect.key];
    if (!p || !civ || !p.cel) return;
    /* Ящик, огонь, кувшин — src/zhiteli/prosby.js. */
    if (DELA_S_VESHCHYU.has(p.delo)) { nachatProsbu(world, civ, p); return; }
    const [cx, cy] = p.cel;
    const sosedi = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([dx, dy]) => [cx + dx, cy + dy])
      .filter(([x, y]) => x >= 0 && y >= 0 && x < world.w && y < world.h && !blocksMove(world.tiles[y * world.w + x]));
    /* Угловая клетка — на волос дальше прямой не уступает: идя по прямой
       к прямой соседке, житель пнул бы по пути то, что стоит в ряду. */
    const k = (c) => Math.hypot((c[0] + 0.5) * TILE_SIZE - civ.x, (c[1] + 0.5) * TILE_SIZE - civ.y)
      + (c[0] === cx || c[1] === cy ? 0.1 * TILE_SIZE : 0);
    const to = sosedi.sort((a, b) => k(a) - k(b))[0];
    if (!to) return;
    civ.errand = { what: 'svecha', delo: p.delo, cel: p.cel, to, back: civ.resident.home };
    world.events.push({ type: 'prosba', id: civ.resident.id, delo: p.delo, x: civ.x, y: civ.y });
  },
  /* Житель из редактора отдаёт награду (shablony.js, vydatNagradu). */
  nagrada: (world, civ, effect) => {
    vydatNagradu(world, effect.quest);
  },
  /* Урок у мастера за монеты (src/navyki/uchitel.js). */
  urok: (world, civ, effect) => {
    if (civ) urok(world, civ, effect.navyk);
  },
  /* Свидетель уговорён: не донесёт. */
  hush: (world, civ) => {
    if (!civ || !civ.witness) return;
    civ.witness.state = 'hushed';
    civ.witness.target = null;
    civ.vx = 0;
    civ.vy = 0;
    world.events.push({ type: 'hushed', id: civ.resident ? civ.resident.id : null, kind: civ.witness.crime ? civ.witness.crime.kind : null });
  },
};

export function applyEffects(world, civ, effects) {
  const zh = world.zhiteli;
  for (const effect of effects) {
    if (effect.flag) postavitFlag(world, effect.flag);
    if (effect.coins) {
      if (world.coinsLeft === undefined) world.coinsLeft = 0;
      world.coinsLeft = Math.max(0, world.coinsLeft + effect.coins);
      world.events.push({ type: 'coins', delta: effect.coins, left: world.coinsLeft });
    }
    if (effect.quest) {
      if (effect.to === 'vzyato') questStep(world, { type: 'take', id: effect.quest });
      if (effect.to === 'sdelano') questStep(world, { type: 'done', id: effect.quest, solution: effect.solution });
      if (effect.to === 'provaleno') questStep(world, { type: 'fail', id: effect.quest });
    }
    if (effect.act && ACTS[effect.act]) ACTS[effect.act](world, civ, effect);
  }
}

/* Кого из жителей можно сейчас позвать к разговору (для кнопки). */
export function talkTarget(world) {
  if (!world.zhiteli || !world.player.alive) return null;
  let best = null;
  let bestD = TALK_REACH;
  for (const civ of world.civilians) {
    if (!civ.resident || !civ.alive || civ.downed > 0) continue;
    const d = dist(civ, world.player);
    if (d > bestD) continue;
    if (!hasSight(world, world.player.x, world.player.y, civ.x, civ.y)) continue;
    best = civ;
    bestD = d;
  }
  return best ? best.resident.id : null;
}

export function treeFor(civ) {
  const w = civ.witness;
  if (w && (w.state === 'run' || w.state === 'talk')) return TREES.svidetel;
  /* Урок у мастера (src/navyki/uchitel.js) — в то дерево, что сейчас у
     жителя: движок квестов (src/kvesty/dvizhok.js) пересобирает деревья. */
  dobavitUrok(civ);
  return civ.resident.tree || TREES[civ.resident.id];
}

/* Что показать сейчас: разговор (имя, строка, выборы) или null. */
export function talkNow(world) {
  const zh = world.zhiteli;
  if (!zh || !zh.talk) return null;
  const civ = residentOf(world, zh.talk.with);
  if (!civ) return null;
  const view = viewOf(zh.talk, treeFor(civ), ctxFor(world, civ));
  /* Бегущий свидетель говорит общим деревом, но имя у него своё. */
  return view ? { ...view, name: civ.resident.name } : null;
}

/* Журнал для экрана. */
export function questLog(world) {
  return world.zhiteli ? questsView(world.zhiteli.log, questDefs(world.zhiteli)) : [];
}
