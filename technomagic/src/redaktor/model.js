/*
 * РЕДАКТОР УРОВНЕЙ — состояние карты и правки (без DOM: проверяется в Node).
 *
 * Состояние — почти уровень игры: те же клетки, сущности, объекты и
 * маршруты (`schedules['straj:x,y']`, как читает src/rasporyadok.js),
 * плюс то, что выбирает автор: цель этажа, стража на посту, стихии,
 * название и задание. vUroven() превращает его в уровень, который
 * понимают createWorld и encode (версия 7, src/level/kod-dop.js).
 *
 * Край карты по умолчанию — обрыв, а не стена: слово Сергея «стенами
 * огораживай только внутри домов; по краю — обрыв, вода, камни».
 */

import { TILE, ELEMENT_BITS, blocksMove } from '../level.js';
import { STRAZH } from './palitra.js';
import { CELI, celUrovnya, opisanieZadaniya } from './zadanie.js';
/* Жители (имя, гильдия, реплики, распорядок, задание) — src/redaktor/zhiteli.js. */
import { ubratZhitelya, obrezatZhiteley, zhiteliDlyaUrovnya } from './zhiteli.js';

export { CELI, opisanieZadaniya };

export const MIN_STORONA = 4;
export const MAX_STORONA = 64;
export const MAX_TOCHEK = 15;

const zhat = (n) => Math.max(MIN_STORONA, Math.min(MAX_STORONA, Math.round(Number(n) || MIN_STORONA)));

export function novyyUroven(w = 24, h = 16) {
  w = zhat(w);
  h = zhat(h);
  const st = {
    w, h,
    tiles: new Uint8Array(w * h),
    entities: [],
    spawn: { x: 2, y: Math.floor(h / 2), angle: 0 },
    objects: [],
    schedules: {},
    zhiteli: {},
    cel: 'vyhod',
    watchful: true,
    elements: [...ELEMENT_BITS],
    imya: '',
    zadanie: '',
    schetchik: 0,
  };
  obvestiKray(st, TILE.PIT);
  return st;
}

export const vnutri = (st, x, y) => x >= 0 && y >= 0 && x < st.w && y < st.h;

export function kletka(st, x, y) {
  return vnutri(st, x, y) ? st.tiles[y * st.w + x] : null;
}

export function postavitKletku(st, x, y, tile) {
  if (!vnutri(st, x, y)) return false;
  const at = y * st.w + x;
  if (st.tiles[at] === tile) return false;
  st.tiles[at] = tile;
  return true;
}

export function pryamougolnik(st, x0, y0, x1, y1, tile) {
  let n = 0;
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y += 1) {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 1) if (postavitKletku(st, x, y, tile)) n += 1;
  }
  return n;
}

/* Заливка по четырём соседям: та же клетка, что под пальцем. */
export function zalivka(st, x, y, tile) {
  const was = kletka(st, x, y);
  if (was === null || was === tile) return 0;
  const stack = [[x, y]];
  let n = 0;
  while (stack.length) {
    const [cx, cy] = stack.pop();
    if (kletka(st, cx, cy) !== was) continue;
    st.tiles[cy * st.w + cx] = tile;
    n += 1;
    stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
  }
  return n;
}

export function obvestiKray(st, tile) {
  let n = 0;
  for (let x = 0; x < st.w; x += 1) n += postavitKletku(st, x, 0, tile) + postavitKletku(st, x, st.h - 1, tile);
  for (let y = 1; y < st.h - 1; y += 1) n += postavitKletku(st, 0, y, tile) + postavitKletku(st, st.w - 1, y, tile);
  return n;
}

export const klyuchStrazha = (x, y) => `straj:${x},${y}`;
/* Клетка стражника из ключа маршрута: 'straj:10,6' → [10, 6]. */
export const kletkaKlyucha = (key) => key.slice('straj:'.length).split(',').map(Number);

export function sushchnostNa(st, x, y) {
  return st.entities.find((e) => e.x === x && e.y === y) || null;
}

/* Объекты, чья точка лежит в клетке (x, y). */
export function obektyNa(st, x, y) {
  return st.objects.filter((o) => Math.floor(o.x) === x && Math.floor(o.y) === y);
}

function ubratSushchnost(st, e) {
  st.entities.splice(st.entities.indexOf(e), 1);
  delete st.schedules[klyuchStrazha(e.x, e.y)];
  ubratZhitelya(st, e.x, e.y);
}

/* Объект и всё, что стоит на нём (свеча на бочке), — вместе. */
function ubratObekt(st, o) {
  const ids = new Set([o.id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const other of st.objects) {
      if (other.na && ids.has(other.na) && !ids.has(other.id)) { ids.add(other.id); grew = true; }
    }
  }
  st.objects = st.objects.filter((x) => !ids.has(x.id));
}

export function postavitSushchnost(st, x, y, type) {
  if (!vnutri(st, x, y)) return false;
  const old = sushchnostNa(st, x, y);
  if (old) {
    if (old.type === type) return false;
    ubratSushchnost(st, old);
  }
  st.entities.push({ type, x, y, angle: 0 });
  return true;
}

export function postavitGeroya(st, x, y) {
  if (!vnutri(st, x, y)) return false;
  const old = st.spawn;
  st.spawn = { x, y, angle: old ? old.angle : 0 };
  return !old || old.x !== x || old.y !== y;
}

function novyId(st) {
  st.schetchik = (st.schetchik || 0) + 1;
  let id = `o${st.schetchik}`;
  while (st.objects.some((o) => o.id === id)) { st.schetchik += 1; id = `o${st.schetchik}`; }
  return id;
}

/*
 * Объект — в середину клетки. «Свеча на бочке» ставит обе вещи разом;
 * просто «свеча» встаёт на верхний объект клетки, если он есть, иначе на
 * пол. На одну клетку — одна опора: вторую бочку в ту же клетку не ставим.
 */
export function postavitObekt(st, x, y, vid) {
  if (!vnutri(st, x, y)) return false;
  const tam = obektyNa(st, x, y);
  const cx = x + 0.5;
  const cy = y + 0.5;
  if (vid === 'svecha' || vid === 'svecha-na-bochke') {
    if (tam.some((o) => o.vid === 'svecha')) return false;
    let pod = tam.find((o) => !st.objects.some((v) => v.na === o.id)) || null;
    if (vid === 'svecha-na-bochke' && !pod) {
      if (tam.length) return false;
      pod = { id: novyId(st), vid: 'bochka', x: cx, y: cy };
      st.objects.push(pod);
    }
    const svecha = { id: novyId(st), vid: 'svecha', x: cx, y: cy };
    if (pod) svecha.na = pod.id;
    st.objects.push(svecha);
    return true;
  }
  if (tam.length) return false;
  st.objects.push({ id: novyId(st), vid, x: cx, y: cy });
  return true;
}

/* Ластик: сперва объект, потом сущность, потом герой, потом клетка → пол. */
export function steret(st, x, y) {
  const obekty = obektyNa(st, x, y);
  if (obekty.length) {
    const verh = obekty.find((o) => !st.objects.some((v) => v.na === o.id)) || obekty[obekty.length - 1];
    ubratObekt(st, verh);
    return true;
  }
  const e = sushchnostNa(st, x, y);
  if (e) { ubratSushchnost(st, e); return true; }
  if (st.spawn && st.spawn.x === x && st.spawn.y === y) { st.spawn = null; return true; }
  return postavitKletku(st, x, y, TILE.FLOOR);
}

/* Поворот на восьмушку по часовой: сущность или герой в клетке. */
export function povernut(st, x, y) {
  const e = sushchnostNa(st, x, y);
  if (e) {
    e.angle = ((e.angle || 0) + 1) % 8;
    const route = st.schedules[klyuchStrazha(x, y)];
    if (route && route[0]) route[0].face = e.angle;
    return true;
  }
  if (st.spawn && st.spawn.x === x && st.spawn.y === y) {
    st.spawn.angle = ((st.spawn.angle || 0) + 1) % 8;
    return true;
  }
  return false;
}

/* Восьмушка направления от a к b (0 — восток, 2 — юг, как в игре). */
export function vosmushka(ax, ay, bx, by) {
  if (ax === bx && ay === by) return 2;
  const a = Math.atan2(by - ay, bx - ax);
  return ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;
}

export function strazhNa(st, x, y) {
  const e = sushchnostNa(st, x, y);
  return e && STRAZH.has(e.type) ? e : null;
}

/*
 * Точка маршрута. Первая точка — сам стражник (там он стоит с начала
 * этажа), дальше — клики автора. Взгляд на точке — по ходу движения.
 * Возвращает число точек или 0, если не добавилось.
 */
export function dobavitTochku(st, gx, gy, x, y, stay = 3) {
  const g = strazhNa(st, gx, gy);
  if (!g || !vnutri(st, x, y)) return 0;
  const key = klyuchStrazha(gx, gy);
  if (!st.schedules[key]) st.schedules[key] = [{ at: [gx, gy], stay, face: g.angle || 0 }];
  const route = st.schedules[key];
  const last = route[route.length - 1];
  if (last.at[0] === x && last.at[1] === y) return 0;
  if (route.length >= MAX_TOCHEK) return 0;
  route.push({ at: [x, y], stay, face: vosmushka(last.at[0], last.at[1], x, y) });
  return route.length;
}

export function sbrositMarshrut(st, gx, gy) {
  const key = klyuchStrazha(gx, gy);
  if (!st.schedules[key]) return false;
  delete st.schedules[key];
  return true;
}

/* Новый размер: то, что влезло, остаётся на месте (от левого верхнего угла). */
export function razmer(st, w, h) {
  w = zhat(w);
  h = zhat(h);
  if (w === st.w && h === st.h) return false;
  const tiles = new Uint8Array(w * h);
  for (let y = 0; y < Math.min(h, st.h); y += 1) {
    for (let x = 0; x < Math.min(w, st.w); x += 1) tiles[y * w + x] = st.tiles[y * st.w + x];
  }
  const in2 = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  st.entities = st.entities.filter((e) => in2(e.x, e.y));
  for (const key of Object.keys(st.schedules)) {
    const [x, y] = kletkaKlyucha(key);
    const pts = st.schedules[key].filter((p) => in2(p.at[0], p.at[1]));
    if (!in2(x, y) || !pts.length) delete st.schedules[key];
    else st.schedules[key] = pts;
  }
  const lost = st.objects.filter((o) => !in2(Math.floor(o.x), Math.floor(o.y)));
  for (const o of lost) if (st.objects.includes(o)) ubratObekt(st, o);
  if (st.spawn && !in2(st.spawn.x, st.spawn.y)) st.spawn = null;
  st.w = w;
  st.h = h;
  st.tiles = tiles;
  obrezatZhiteley(st);
  return true;
}

/* Где поставить героя, если автор не поставил: первая проходимая клетка. */
function zapasnoyVhod(st) {
  for (let i = 0; i < st.tiles.length; i += 1) {
    if (!blocksMove(st.tiles[i])) return { x: i % st.w, y: Math.floor(i / st.w), angle: 0 };
  }
  return { x: 0, y: 0, angle: 0 };
}

/* Состояние → уровень игры (createWorld, encode версии 7). */
export function vUroven(st) {
  /* Высота нужна крыше и окну, плетню (перелезть пробелом) и кусту
     (присесть в нём — присед есть только на этаже с высотой, vysota.js). */
  const vertikal = st.tiles.some((t) => t === TILE.ROOF || t === TILE.WINDOW || t === TILE.PLETEN || t === TILE.KUST);
  const imya = String(st.imya || '').trim();
  const zadanie = String(st.zadanie || '').trim();
  return {
    redaktor: true,
    w: st.w,
    h: st.h,
    tiles: Uint8Array.from(st.tiles),
    entities: st.entities.map((e) => ({ type: e.type, x: e.x, y: e.y, angle: e.angle || 0 })),
    spawn: st.spawn ? { ...st.spawn } : zapasnoyVhod(st),
    theme: 0,
    track: 0,
    systemic: false,
    operation: st.cel === 'yadro',
    openExit: st.cel === 'vyhod',
    watchful: Boolean(st.watchful),
    vertikal,
    elements: st.elements.length ? [...st.elements] : [...ELEMENT_BITS],
    objects: st.objects.map((o) => ({ ...o })),
    schedules: JSON.parse(JSON.stringify(st.schedules)),
    zhiteli: zhiteliDlyaUrovnya(st),
    imya,
    zadanie,
    title: 'СВОЙ ЭТАЖ',
    call: opisanieZadaniya(st.cel, imya, zadanie),
  };
}

/* Уровень (из кода, файла или встроенного этажа) → состояние редактора. */
export function izUrovnya(level) {
  const cel = celUrovnya(level);
  const st = {
    w: level.w,
    h: level.h,
    tiles: Uint8Array.from(level.tiles),
    entities: level.entities.map((e) => ({ type: e.type, x: e.x, y: e.y, angle: e.angle || 0 })),
    spawn: level.spawn ? { x: level.spawn.x, y: level.spawn.y, angle: level.spawn.angle || 0 } : null,
    objects: (level.objects || []).map((o) => ({ ...o })),
    /* Только маршруты стражи: распорядок жителей живёт в их записи. */
    schedules: Object.fromEntries(Object.entries(JSON.parse(JSON.stringify(level.schedules || {})))
      .filter(([key]) => key.startsWith('straj:'))),
    zhiteli: JSON.parse(JSON.stringify(level.zhiteli || {})),
    cel,
    watchful: level.watchful !== undefined ? Boolean(level.watchful) : true,
    elements: level.elements && level.elements.length ? [...level.elements] : [...ELEMENT_BITS],
    imya: level.imya || '',
    zadanie: level.zadanie || '',
    schetchik: 0,
  };
  /* id объектов — заново и по порядку: в коде они не хранятся. */
  const ren = new Map();
  st.objects.forEach((o, i) => {
    const id = `o${i + 1}`;
    if (o.id) ren.set(o.id, id);
    o.id = id;
  });
  for (const o of st.objects) if (o.na) o.na = ren.get(o.na) || null;
  for (const o of st.objects) if (!o.na) delete o.na;
  st.schetchik = st.objects.length;
  return st;
}

/* Снимок для отмены и черновика: строка, а не ссылка. */
export function snimok(st) {
  return JSON.stringify({ ...st, tiles: Array.from(st.tiles) });
}

export function izSnimka(text) {
  const raw = JSON.parse(text);
  if (!raw || !Array.isArray(raw.tiles) || raw.tiles.length !== raw.w * raw.h) throw new Error('снимок карты повреждён');
  return { ...raw, tiles: Uint8Array.from(raw.tiles) };
}
