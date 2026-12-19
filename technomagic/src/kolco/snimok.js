/*
 * Кольцо: снимок — глубокая копия мира (snapshot, worldFrom, restoreInto)
 * и поиск первого расхождения (firstDiff).
 */

/* =========================================================
   СНИМОК: глубокая копия мира
   =========================================================
   Не structuredClone: уровень (world.level) общий и неизменный, и
   ссылки в него (прямоугольники триггеров, клетка молота) обязаны
   остаться ссылками. Связи внутри мира сохраняются (ядро — и в props,
   и в world.core; цель прицела — тот же объект, что во врагах).
   Функция в мире — громкая ошибка (п.7р): значит, кто-то положил в мир
   замыкание, и снимок его не повторит.
   ========================================================= */

import { postroitFiziku } from '../obekty/fizika.js';
import { rapierGotov } from '../obekty/rapier.js';
import { sliyanie } from '../navyki/hranenie.js';

/* fizika — мир Rapier (src/obekty/fizika.js): не данные, а движок. В снимок
   не идёт; у объектов вместо тела (telo) — null, а мир из снимка строит
   физику заново по их местам (worldFrom). Поворот лежачего тела теряется —
   оно встаёт, где лежало. */
const SKIP = new Set(['level', 'kolco', 'events', 'fizika']);
const levelMemo = new WeakMap();

function sharedOf(level) {
  let memo = levelMemo.get(level);
  if (memo) return memo;
  memo = new Map();
  const walk = (v) => {
    if (v === null || typeof v !== 'object' || memo.has(v)) return;
    memo.set(v, v);
    if (v instanceof Map) for (const [k, x] of v) { walk(k); walk(x); }
    else if (v instanceof Set) for (const x of v) walk(x);
    else if (!ArrayBuffer.isView(v)) for (const k of Object.keys(v)) walk(v[k]);
  };
  walk(level);
  levelMemo.set(level, memo);
  return memo;
}

function copy(value, memo, path) {
  if (typeof value === 'function') throw new Error(`кольцо: функция в мире (${path})`);
  if (value === null || typeof value !== 'object') return value;
  if (memo.has(value)) return memo.get(value);
  let out;
  if (ArrayBuffer.isView(value)) {
    out = value.slice();
    memo.set(value, out);
    return out;
  }
  if (Array.isArray(value)) {
    out = new Array(value.length);
    memo.set(value, out);
    for (let i = 0; i < value.length; i += 1) out[i] = copy(value[i], memo, path);
    return out;
  }
  if (value instanceof Map) {
    out = new Map();
    memo.set(value, out);
    for (const [k, v] of value) out.set(copy(k, memo, path), copy(v, memo, path));
    return out;
  }
  if (value instanceof Set) {
    out = new Set();
    memo.set(value, out);
    for (const v of value) out.add(copy(v, memo, path));
    return out;
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    throw new Error(`кольцо: не простой объект в мире (${path})`);
  }
  out = {};
  memo.set(value, out);
  for (const key of Object.keys(value)) {
    out[key] = key === 'telo' && value[key] && typeof value[key] === 'object' ? null : copy(value[key], memo, `${path}.${key}`);
  }
  return out;
}

/* Снимок мира. Цепная реакция в полёте (world.beats — замыкания) —
   снимка нет: точку посреди неё не пишут (unsafeNow тоже это знает). */
export function snapshot(world) {
  if (world.beats && world.beats.length) return null;
  const memo = new Map(sharedOf(world.level));
  const state = {};
  for (const key of Object.keys(world)) {
    if (SKIP.has(key)) continue;
    state[key] = copy(world[key], memo, `world.${key}`);
  }
  state.beats = [];
  return state;
}

/* Мир из снимка — новым объектом (для прогона вперёд и проверок). */
export function worldFrom(state, level) {
  const memo = new Map(sharedOf(level));
  const world = copy(state, memo, 'snap');
  world.level = level;
  world.events = [];
  world.beats = [];
  if (world.obekty && world.obekty.length && rapierGotov()) postroitFiziku(world);
  return world;
}

/* Мир из снимка — в ТОТ ЖЕ объект: на него держат ссылки main.js,
   отрисовка и пульт. world.kolco и уровень остаются как были. */
/* Мир Rapier копии больше не нужен — отдать память WASM. */
export function osvoboditFiziku(world) {
  const f = world && world.fizika;
  if (f && f.fw && typeof f.fw.free === 'function') f.fw.free();
  if (world) world.fizika = null;
}

export function restoreInto(world, state) {
  const fresh = worldFrom(state, world.level);
  /* Навыки не откатываются: выросшее остаётся (src/navyki/hranenie.js). */
  if (world.navyki && fresh.navyki) sliyanie(fresh.navyki, world.navyki);
  /* Знание тоже не откатывается: узнанное остаётся в записной книжке
     (src/kvesty/knizhka.js). */
  if (world.knizhka && fresh.knizhka) fresh.knizhka.zapisi = { ...fresh.knizhka.zapisi, ...world.knizhka.zapisi };
  /* Память места (мешок «на место», src/pamyat/reestr.js) тоже: смерть,
     которая откатила мир, не стирает сама себя (прощение,
     src/pamyat/proshchenie.js). У мира без неё (загрузка сохранения в
     свежий мир) — та, что в снимке. */
  if (world.mesta) fresh.mesta = world.mesta;
  if (world.fizika && world.fizika !== fresh.fizika) osvoboditFiziku(world);
  for (const key of Object.keys(world)) {
    if (key === 'level' || key === 'kolco') continue;
    if (!(key in fresh)) delete world[key];
  }
  for (const key of Object.keys(fresh)) {
    if (key === 'level') continue;
    world[key] = fresh[key];
  }
  world.events = [];
  world.beats = [];
  return world;
}

/*
 * Первое расхождение двух миров (путь) или null. Для проверок: «мир после
 * отката равен снимку», «прогон из копии повторяет прогон оригинала».
 */
export function firstDiff(a, b, path = 'world', seen = new Map()) {
  if (Object.is(a, b)) return null;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') {
    return `${path}: ${String(a).slice(0, 40)} ≠ ${String(b).slice(0, 40)}`;
  }
  if (seen.get(a) === b) return null;
  seen.set(a, b);
  if (ArrayBuffer.isView(a)) {
    if (!ArrayBuffer.isView(b) || a.length !== b.length) return `${path}: длина`;
    for (let i = 0; i < a.length; i += 1) if (!Object.is(a[i], b[i])) return `${path}[${i}]: ${a[i]} ≠ ${b[i]}`;
    return null;
  }
  if (a instanceof Map || a instanceof Set) {
    const ea = [...a.entries()];
    const eb = [...b.entries()];
    if (ea.length !== eb.length) return `${path}: размер ${ea.length} ≠ ${eb.length}`;
    return firstDiff(ea, eb, path, seen);
  }
  const ka = Object.keys(a).filter((k) => !(path === 'world' && SKIP.has(k)));
  const kb = Object.keys(b).filter((k) => !(path === 'world' && SKIP.has(k)));
  const keys = new Set([...ka, ...kb]);
  for (const key of keys) {
    const d = firstDiff(a[key], b[key], `${path}.${key}`, seen);
    if (d) return d;
  }
  return null;
}
