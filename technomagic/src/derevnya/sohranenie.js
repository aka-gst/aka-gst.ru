/*
 * ДЕРЕВНЯ — сохранения (06.10, ФИНИШ v3 п.4 «сохранения как надо»).
 *
 *   КОГДА   раз в SOHR.PERIOD секунд игры и при входе в зону (площадь, мост,
 *           башня). Точка пишется, только если её пропустили ОБА сита кольца
 *           (src/kolco/zapis.js, createRecorder → offer/advance): «нормальное
 *           место» сейчас и прогон вперёд, где хоть одна политика выжила, —
 *           правило Сергея «никогда не сохранять перед неизбежной смертью»
 *           одно на кольцо и сохранения. Отказ — повтор через SOHR.POVTOR с.
 *   ЧТО     снимок кольца (src/kolco/snimok.js, snapshot) — тот же формат;
 *           здесь только перевод его в строку и обратно: Map/Set/типовые
 *           массивы, общие ссылки внутри мира и ссылки в уровень (уровень
 *           общий и неизменный — по номеру в обходе). Пыль экрана (частицы,
 *           гильзы, подписи, волна погони) не пишется: волна строится заново.
 *   СКОЛЬКО последние SOHR.KEEP точек (≈30 мин), в localStorage: оглавление
 *           одним ключом, каждая точка — своим (пишется только новая).
 *   НЕЛЬЗЯ  хранилища нет (инкогнито, запрет) — sohr.store === null, меню
 *           говорит «сохранения недоступны в этом режиме браузера».
 *   ЧЬЁ     у каждой деревни свои ключи (src/derevnya/prohody.js, KLYUCHI:
 *           v1 — прежний SOHR.KLYUCH, v2 — technomagic.derevnya2.*), и точка
 *           помнит свой этаж (data.etazh): точка v2 в мир v1 не ляжет и
 *           наоборот — «сохранение другой деревни». Старые точки v1 без
 *           поля — точки v1.
 *
 * Без DOM: игра (src/glavnoe/derevnya.js) и проверка
 * (tests/derevnya-prohody.mjs) зовут одно и то же.
 */

import { TILE_SIZE } from '../level.js';
import { snapshot, restoreInto } from '../kolco/snimok.js';
import { createRecorder, offer, advance } from '../kolco/zapis.js';
import { KOLCO, hurtBy } from '../kolco/konstanty.js';
import { buildFlowField } from '../ii/volna.js';
import { variantUrovnya, etazhUrovnya, klyuchiEtazha } from './prohody.js';

export const SOHR = Object.freeze({
  PERIOD: 120,       /* с игры между автосохранениями */
  PERVOE: 5,         /* с от начала: первая точка */
  POVTOR: 3,         /* с: повтор после отказа сита */
  KEEP: 15,          /* точек (≈30 мин при PERIOD 120) */
  KLYUCH: 'technomagic.derevnya.sohraneniya.v1',   /* ключ v1; v2 — KLYUCHI.derevnya2.sohr */
  VERSIYA: 1,
});

/* =========================================================
   МЕСТО СЛОВАМИ
   ========================================================= */

const ZONY = [
  { id: 'bashnya', imya: 'Башня', r: [10, 1, 40, 9] },
  { id: 'most', imya: 'Мост', r: [24, 10, 31, 13] },
  { id: 'shchitovaya', imya: 'Щитовая', r: [14, 11, 18, 15] },
  { id: 'dvor', imya: 'Двор алхимика', r: [42, 1, 54, 11] },
  { id: 'sklad', imya: 'Склад', r: [29, 14, 35, 17] },
  { id: 'ploshchad', imya: 'Площадь', r: [22, 18, 34, 28] },
  { id: 'sheptuny', imya: 'Изба Шептунов', r: [41, 12, 54, 22] },
  { id: 'montery', imya: 'Мастерская Монтёров', r: [1, 13, 12, 24] },
  { id: 'taverna', imya: 'Таверна', r: [13, 24, 22, 28] },
  { id: 'reka', imya: 'Река', r: [0, 29, 55, 39] },
];
export const VAZHNYE = ['ploshchad', 'most', 'bashnya'];

export function zonaIgroka(world) {
  const x = Math.floor(world.player.x / TILE_SIZE);
  const y = Math.floor(world.player.y / TILE_SIZE);
  /* Деревня v2 кладёт свои зоны данными этажа (level.zony). */
  const zony = (world.level && world.level.zony) || ZONY;
  return zony.find(({ r }) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]) || { id: 'derevnya', imya: 'Деревня' };
}

/* «12 мин назад», «только что», «1 ч 5 мин назад». */
export function skolkoNazad(ms) {
  const min = Math.floor(Math.max(0, ms) / 60000);
  if (min < 1) return 'только что';
  if (min < 60) return `${min} мин назад`;
  return `${Math.floor(min / 60)} ч ${min % 60} мин назад`;
}

/* =========================================================
   СНИМОК ↔ СТРОКА
   ========================================================= */

/* Пыль экрана и то, что строится заново. */
const LEGKOE = ['particles', 'pops', 'decals', 'casings', 'marks', 'flow', 'flowWary'];
const TIPY = {
  Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array, Uint8ClampedArray,
};
const poryadki = new WeakMap();

/* Объекты уровня по порядку обхода — тот же обход, что делит снимок. */
function poryadok(level) {
  let p = poryadki.get(level);
  if (p) return p;
  const spisok = [];
  const index = new Map();
  const walk = (v) => {
    if (v === null || typeof v !== 'object' || index.has(v)) return;
    index.set(v, spisok.length);
    spisok.push(v);
    if (v instanceof Map) for (const [k, x] of v) { walk(k); walk(x); }
    else if (v instanceof Set) for (const x of v) walk(x);
    else if (!ArrayBuffer.isView(v)) for (const k of Object.keys(v)) walk(v[k]);
  };
  walk(level);
  p = { spisok, index };
  poryadki.set(level, p);
  return p;
}

/* PackBits: поля мира (жар, огонь, лужи) — почти сплошь нули; 15 точек
   без сжатия не влезали в 5 МБ браузера. Управляющий байт c < 128 — c+1
   байт как есть, иначе 257−c повторов следующего байта. */
function upakovat(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    let run = 1;
    while (i + run < src.length && run < 128 && src[i + run] === src[i]) run += 1;
    if (run >= 2) { out.push(257 - run, src[i]); i += run; continue; }
    const start = i;
    while (i < src.length && i - start < 128 && !(i + 1 < src.length && src[i + 1] === src[i])) i += 1;
    out.push(i - start - 1);
    for (let k = start; k < i; k += 1) out.push(src[k]);
  }
  return Uint8Array.from(out);
}
function raspakovat(src, size) {
  const out = new Uint8Array(size);
  let o = 0;
  for (let i = 0; i < src.length;) {
    const c = src[i++];
    if (c < 128) { for (let k = 0; k <= c; k += 1) out[o++] = src[i++]; } else { out.fill(src[i++], o, o + 257 - c); o += 257 - c; }
  }
  if (o !== size) throw new Error('сохранение: поле мира битое');
  return out;
}

function vBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function izBase64(text) {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i);
  return out;
}

export function vDannye(state, level) {
  const { index, spisok } = poryadok(level);
  const ids = new Map();
  const enc = (v) => {
    if (v === undefined) return { $u: 1 };
    if (typeof v === 'number') {
      if (Object.is(v, -0)) return { $n: '-0' };
      return Number.isFinite(v) ? v : { $n: String(v) };
    }
    if (v === null || typeof v !== 'object') {
      if (typeof v === 'function' || typeof v === 'bigint' || typeof v === 'symbol') throw new Error(`сохранение: ${typeof v} в снимке`);
      return v;
    }
    if (index.has(v)) return { $l: index.get(v) };
    if (ids.has(v)) return { $r: ids.get(v) };
    const id = ids.size;
    ids.set(v, id);
    if (ArrayBuffer.isView(v)) {
      if (!TIPY[v.constructor.name]) throw new Error(`сохранение: ${v.constructor.name}`);
      return { $i: id, $t: v.constructor.name, n: v.byteLength, b: vBase64(upakovat(new Uint8Array(v.buffer, v.byteOffset, v.byteLength))) };
    }
    if (Array.isArray(v)) return { $i: id, $a: v.map(enc) };
    if (v instanceof Map) return { $i: id, $m: [...v].map(([k, x]) => [enc(k), enc(x)]) };
    if (v instanceof Set) return { $i: id, $s: [...v].map(enc) };
    const o = {};
    for (const k of Object.keys(v)) o[k] = enc(v[k]);
    return { $i: id, $o: o };
  };
  const lite = { ...state };
  for (const k of LEGKOE) delete lite[k];
  return { v: SOHR.VERSIYA, etazh: etazhUrovnya(level), lvl: spisok.length, mir: enc(lite) };
}

export function izDannyh(data, level) {
  const { spisok } = poryadok(level);
  if (data && (data.etazh || 'derevnya') !== etazhUrovnya(level)) {
    throw new Error(`сохранение другой деревни (${data.etazh || 'derevnya'}, а этаж ${etazhUrovnya(level)})`);
  }
  if (!data || data.v !== SOHR.VERSIYA || data.lvl !== spisok.length) {
    throw new Error('сохранение от другой версии игры');
  }
  const ids = new Map();
  const reg = (v, out) => { ids.set(v.$i, out); return out; };
  const dec = (v) => {
    if (v === null || typeof v !== 'object') return v;
    if ('$u' in v) return undefined;
    if ('$n' in v) return v.$n === '-0' ? -0 : Number(v.$n);
    if ('$l' in v) {
      if (!(v.$l in spisok)) throw new Error('сохранение: ссылка мимо уровня');
      return spisok[v.$l];
    }
    if ('$r' in v) {
      if (!ids.has(v.$r)) throw new Error('сохранение: ссылка вперёд');
      return ids.get(v.$r);
    }
    if ('$t' in v) {
      const Tip = TIPY[v.$t];
      if (!Tip) throw new Error(`сохранение: ${v.$t}`);
      const bytes = raspakovat(izBase64(v.b), v.n);
      return reg(v, new Tip(bytes.buffer, 0, bytes.byteLength / Tip.BYTES_PER_ELEMENT));
    }
    if ('$a' in v) { const out = reg(v, []); for (const x of v.$a) out.push(dec(x)); return out; }
    if ('$m' in v) { const out = reg(v, new Map()); for (const [k, x] of v.$m) out.set(dec(k), dec(x)); return out; }
    if ('$s' in v) { const out = reg(v, new Set()); for (const x of v.$s) out.add(dec(x)); return out; }
    if ('$o' in v) { const out = reg(v, {}); for (const k of Object.keys(v.$o)) out[k] = dec(v.$o[k]); return out; }
    throw new Error('сохранение: неизвестная запись');
  };
  const state = dec(data.mir);
  for (const k of ['particles', 'pops', 'decals', 'casings', 'marks']) state[k] = [];
  state.flow = null;
  state.flowWary = null;
  return state;
}

/* Мир — из данных точки, в ТОТ ЖЕ объект (как откат кольца). */
export function vosstanovit(world, data) {
  restoreInto(world, izDannyh(data, world.level));
  world.flow = buildFlowField(world, world.player.x, world.player.y);
  world.flowTimer = 0;
  world.flowFrom = -1;
  return world;
}

/* =========================================================
   ХРАНИЛИЩЕ: оглавление + точка на ключ
   ========================================================= */

const klyuchOglavleniya = (etazh) => klyuchiEtazha(etazh).sohr;
const klyuchTochki = (id, etazh) => `${klyuchOglavleniya(etazh)}.${id}`;

export function chitatOglavlenie(store, etazh = 'derevnya') {
  const klyuch = klyuchOglavleniya(etazh);
  if (!store) return [];
  try {
    const raw = store.getItem(klyuch);
    const o = raw ? JSON.parse(raw) : null;
    return o && o.v === SOHR.VERSIYA && Array.isArray(o.tochki) ? o.tochki : [];
  } catch (error) {
    console.warn('сохранения: оглавление не читается —', String(error && error.message || error));
    return [];
  }
}

function pisatOglavlenie(store, tochki, etazh) {
  store.setItem(klyuchOglavleniya(etazh), JSON.stringify({ v: SOHR.VERSIYA, tochki }));
}

export function chitatTochku(store, id, etazh = 'derevnya') {
  const raw = store.getItem(klyuchTochki(id, etazh));
  if (!raw) throw new Error('точки нет в хранилище');
  return JSON.parse(raw);
}

/* Стереть все сохранения («НОВАЯ ИГРА С НУЛЯ»). */
export function steretSohraneniya(store, etazh = 'derevnya') {
  if (!store) return false;
  try {
    for (const t of chitatOglavlenie(store, etazh)) store.removeItem(klyuchTochki(t.id, etazh));
    store.removeItem(klyuchOglavleniya(etazh));
    return true;
  } catch (error) {
    return false;
  }
}

/* =========================================================
   АВТОСОХРАНЕНИЕ
   ========================================================= */

export function sozdatSohraneniya(store, etazh = 'derevnya') {
  klyuchiEtazha(etazh);
  return {
    store,
    etazh,
    tochki: chitatOglavlenie(store, etazh),
    rec: createRecorder(),
    nextAt: SOHR.PERVOE,
    povtorAt: 0,
    zona: null,
    hochet: null,
    kandidat: null,
    zapisano: 0,
    oshibka: store ? null : 'net-hranilishcha',
  };
}

/* Записать точку (из прогона кольца) в хранилище. */
function zapisat(s, point, world, now) {
  const meta = {
    id: `${now.toString(36)}-${Math.round(point.clock * 1000).toString(36)}`,
    kogda: now,
    clock: point.clock,
    time: point.time,
    mesto: s.kandidat ? s.kandidat.imya : zonaIgroka(world).imya,
    ...variantUrovnya(world.level),
  };
  let dannye;
  try {
    dannye = JSON.stringify(vDannye(point.state, world.level));
  } catch (error) {
    console.warn(String(error && error.message || error));
    s.oshibka = 'kopiya';
    return null;
  }
  if (!s.store) return null;
  /* Мир другой деревни в чужие сохранения не пишется (ошибка вызова). */
  if (etazhUrovnya(world.level) !== s.etazh) {
    console.warn(`сохранения: мир ${etazhUrovnya(world.level)} в сохранения ${s.etazh} не пишется`);
    s.oshibka = 'etazh';
    return null;
  }
  const tochki = [...s.tochki, meta];
  for (;;) {
    try {
      s.store.setItem(klyuchTochki(meta.id, s.etazh), dannye);
      while (tochki.length > SOHR.KEEP) s.store.removeItem(klyuchTochki(tochki.shift().id, s.etazh));
      pisatOglavlenie(s.store, tochki, s.etazh);
      s.tochki = tochki;
      s.zapisano += 1;
      s.oshibka = null;
      return meta;
    } catch (error) {
      /* Места нет — старейшая точка уходит; и её нет — сдаёмся вслух. */
      if (tochki.length <= 1) {
        console.warn('сохранения: места в браузере нет —', String(error && error.message || error));
        s.oshibka = 'mesto';
        try { s.store.removeItem(klyuchTochki(meta.id, s.etazh)); } catch (e) { /* пусто */ }
        return null;
      }
      try { s.store.removeItem(klyuchTochki(tochki.shift().id, s.etazh)); } catch (e) { /* пусто */ }
    }
  }
}

/*
 * Шаг сохранений — после update() мира. Возвращает meta записанной точки,
 * { otkaz } при отказе сита или null.
 */
export function shagSohraneniy(s, world, dt, now = Date.now()) {
  const rec = s.rec;
  for (const e of world.events) {
    if (hurtBy(e)) rec.lastHurt = world.clock;
    if (e.type === 'moat' && e.kind === 'thaw') rec.lastThaw = world.clock;
  }
  if (world.player.alive && world.clock - rec.trailAt >= KOLCO.TRAIL_STEP) {
    rec.trailAt = world.clock;
    rec.trail.push({ x: world.player.x, y: world.player.y, t: world.clock });
    while (rec.trail.length && world.clock - rec.trail[0].t > KOLCO.TRAIL) rec.trail.shift();
  }
  if (world.state !== 'play') { rec.pending = null; return null; }

  const z = zonaIgroka(world);
  if (z.id !== s.zona) {
    if (s.zona !== null && VAZHNYE.includes(z.id)) s.hochet = 'zona';
    s.zona = z.id;
  }
  if (world.clock >= s.nextAt && !s.hochet) s.hochet = 'vremya';

  let verdict = null;
  if (rec.pending) {
    verdict = advance(rec, world.level, world.clock);
  } else if (s.hochet && world.clock >= s.povtorAt) {
    s.kandidat = z;
    verdict = offer(rec, world);
    if (verdict.ok === null) verdict = null;
  }
  if (!verdict) return null;
  if (!verdict.ok) {
    s.povtorAt = world.clock + SOHR.POVTOR;
    return { otkaz: verdict.why };
  }
  const point = rec.points.pop();
  rec.points.length = 0;
  s.hochet = null;
  s.nextAt = world.clock + SOHR.PERIOD;
  return zapisat(s, point, world, now);
}

/* Сохранить сейчас (проверка, кнопка): оба сита сразу, без растяжки по кадрам. */
export function sohranitSeychas(s, world, now = Date.now()) {
  const rec = s.rec;
  s.kandidat = zonaIgroka(world);
  let v = offer(rec, world);
  if (v.ok === null) v = advance(rec, world.level, world.clock, Infinity);
  if (!v.ok) return { otkaz: v.why };
  const point = rec.points.pop();
  rec.points.length = 0;
  return zapisat(s, point, world, now);
}

/* После загрузки: сита начинают заново, следующая точка — через PERIOD. */
export function posleZagruzki(s, world) {
  s.rec = createRecorder();
  s.hochet = null;
  s.kandidat = null;
  s.zona = zonaIgroka(world).id;
  s.nextAt = world.clock + SOHR.PERIOD;
  s.povtorAt = 0;
}

/*
 * После отката кольца (src/kolco/zapis.js, ringRewind): кандидат, чей прогон
 * шёл, — из отменённого будущего, его не пишем; герой только что погиб —
 * QUIET секунд тишины, как после урона. Очередь «хочу сохраниться» остаётся.
 */
export function posleOtkata(s, world) {
  s.rec.pending = null;
  s.rec.points.length = 0;
  s.rec.lastHurt = world.clock;
  s.rec.trail = s.rec.trail.filter((p) => p.t <= world.clock);
  s.rec.trailAt = world.clock;
}

/* Снимок нынешнего мира — для сверки «сохранил → загрузил» (проверка). */
export const snimokMira = (world) => snapshot(world);
