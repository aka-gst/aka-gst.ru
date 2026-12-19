/*
 * Сцена: общее для печи и живой части — клетки по имени (DRAWN,
 * KNOWN_TILES), утопленные клетки (SUNKEN, levelOf), палитры этажа и
 * одежда магов, заготовки фигур (CUBE, CYL, SPHERE…), at/box, высокие
 * клетки (isTall), двор и помещение (regions), фонари на ограде, и
 * библиотека моделей на время одной печи (MODELS, MO, setBakeModels).
 * Часть src/view3d/scene.js (разрезан 06.10); снаружи — через scene.js.
 */

import { TILE, TILE_SIZE } from '../../level.js';
import * as M from '../math.js';
import { Geo, SURF } from '../engine.js';
import { bakeModel } from '../modeli.js';

export const T = TILE_SIZE;

/*
 * КЛЕТКИ ПО ИМЕНИ, А НЕ ПО НОМЕРУ
 * ---------------------------------------------------------
 * Номера живут в level.js (TILE) и растут вместе с игрой: 03.10 пришли
 * ров, пропасть, три состояния рва и нанос сажи. Отрисовка знает клетки
 * по имени — номер берётся из TILE при загрузке. Имени нет в TILE (ветка
 * без «Башни») — строка просто не участвует.
 *
 * Клетка с номером, которого отрисовка не знает, не пропадает молча: она
 * рисуется полом с лиловой меткой над ним и один раз на номер пишет
 * console.warn (свод, п.7р: молча для человека, громко для нас).
 */
const DRAWN = ['FLOOR', 'WALL', 'DOOR', 'GLASS', 'EXIT', 'TABLE', 'RUG', 'PANEL', 'BARREL', 'BOULDER',
  'CRYSTAL', 'HAY', 'METAL', 'FORCE', 'FORCE_OFF', 'WOOD', 'DEEP', 'PIT', 'FROZEN', 'MIRE', 'STONE', 'DRIFT',
  /* Высота (06.10): крыша — блок вровень со стенами, окно — проём в стене. */
  'ROOF', 'WINDOW',
  /* Химия (06.10): бревенчатая стена и бочка масла (scena/khimiya.js). */
  'LOG', 'OIL',
  /* Край вершины скалы (06.10, src/mir/obryv.js). */
  'OBRYV',
  /* Деревня и природа (06.10, scena/derevnya.js). */
  'TRAVA', 'DOROGA', 'PLETEN', 'DEREVO', 'KUST', 'MOST'];
export const KNOWN_TILES = new Set(DRAWN.filter((name) => Number.isInteger(TILE[name])).map((name) => TILE[name]));
export const warnedTiles = new Set();
export function unknownTilesWarned() { return [...warnedTiles]; }

/*
 * Утопленные клетки: ров и его состояния, пропасть. level — высота
 * поверхности (пол — 0). Откос рисуется там, где сосед выше.
 */
const SUNKEN_LOOK = {
  DEEP: { level: -0.26, color: [0.05, 0.17, 0.25], surf: SURF.MOAT },
  FROZEN: { level: -0.05, color: [0.4, 0.58, 0.68], surf: SURF.ICE },
  MIRE: { level: -0.09, color: [0.3, 0.24, 0.13], surf: SURF.MUD },
  STONE: { level: -0.015, color: [0.24, 0.2, 0.22], surf: SURF.BASALT },
  PIT: { level: -3.2, color: [0, 0, 0], surf: SURF.ABYSS, pit: true },
  /* Обрыв (06.10): край вершины скалы — дно далеко внизу, в темноте.
     Стенка — камень, к низу чёрный; кромка — светлый камень, не лиловая. */
  OBRYV: { level: -7, color: [0.01, 0.01, 0.015], surf: SURF.ABYSS, pit: true, skala: true },
};
export const SUNKEN = new Map(Object.entries(SUNKEN_LOOK).filter(([name]) => Number.isInteger(TILE[name]))
  .map(([name, look]) => [TILE[name], { name, ...look }]));
export const levelOf = (t) => (SUNKEN.has(t) ? SUNKEN.get(t).level : 0);

/*
 * Дно обрыва — камень и пики (деревня v2, 22.10). Сергей по кадру у моста
 * ущелья: «реки нету на карте, чернота». Сперва на дно пустили воду — он
 * поправил: «пусть это будет ущелье, река уже есть; сделай там пики, чтобы
 * было понятно, что это ущелье, а не просто чернота». На этаже с
 * `level.obryvPiki` дно обрыва — тёмный камень на DNO_USHCHELYA, из него
 * к кромке тянутся каменные пики (scena/derevnya.js, pikiUshchelya).
 * Правило не меняется — упал = пропал (src/mir/obryv.js). Соседи
 * по-прежнему меряются levelOf (−7): между клетками обрыва стенок нет.
 */
export const DNO_USHCHELYA = -3;
export const KAMEN_DNA = [0.17, 0.15, 0.14];
const OBRYV_PIKI = { ...SUNKEN_LOOK.OBRYV, name: 'OBRYV', level: DNO_USHCHELYA, color: KAMEN_DNA, surf: SURF.PLAIN, piki: true };
export function vidUtoplennoy(world, t) {
  if (t === TILE.OBRYV && world.level && world.level.obryvPiki) return OBRYV_PIKI;
  return SUNKEN.get(t);
}

/*
 * Палитры по темам этажа. Цвета взяты из THEMES в render.js (кромка,
 * ворота, ковёр, выход), но не импортом: render.js тянет за собой
 * загрузку спрайтов, а объёмному виду они не нужны.
 */
export const PALETTES = [
  { name: 'парк', yard: [0.15, 0.17, 0.13], slab: [0.17, 0.2, 0.2], wall: [0.24, 0.27, 0.25], cap: [0.08, 0.1, 0.09], lamp: '#3dffb4', gate: '#2de0ff', rug: '#10463f', exit: '#3dffb4' },
  { name: 'подстанция', yard: [0.24, 0.21, 0.17], slab: [0.27, 0.26, 0.31], wall: [0.44, 0.41, 0.42], cap: [0.17, 0.15, 0.19], lamp: '#c07bff', gate: '#c07bff', rug: '#2e2450', exit: '#7dffdc' },
];

/* Одежда магов — та же, что у плоского вида (ROBES в render.js). Игрок
   светлее всех: его надо находить в свалке мгновенно. */
export const ROBES = {
  player: { robe: '#2b5f86', robeLit: '#59a8cf', trim: '#9df9ff', hood: '#0d1c28' },
  thug: { robe: '#3a2030', robeLit: '#6b3b53', trim: '#ff6a86', hood: '#1d0f18' },
  caster: { robe: '#2a2340', robeLit: '#4d4175', trim: '#b98cff', hood: '#150f22' },
  carrier: { robe: '#20323a', robeLit: '#3a5c6c', trim: '#8fe6ff', hood: '#101d22' },
  civil: { robe: '#4a463d', robeLit: '#817667', trim: '#d7c9a7', hood: '#29261f' },
  hostage: { robe: '#3c4b45', robeLit: '#678277', trim: '#b9ffe4', hood: '#202a26' },
  dead: { robe: '#22242a', robeLit: '#2c2f36', trim: '#4a4e57', hood: '#141519' },
};

export const C = (hex) => M.rgb(hex);
export const SKIN = [0.78, 0.62, 0.52];

/* Куб, разрезанный на верх и бока: у стены они разной фактуры. */
export const CUBE = Geo.cube();
/* Два объявления, а не одно через запятую: сторож tests/importy.mjs
   видит в «export const» только первое имя. */
export const CUBE_TOP = [];
export const CUBE_SIDES = [];
for (let i = 0; i < CUBE.length; i += 18) {
  const ny = CUBE[i + 4];
  if (ny > 0.5) CUBE_TOP.push(...CUBE.slice(i, i + 18));
  else if (ny > -0.5) CUBE_SIDES.push(...CUBE.slice(i, i + 18));
}
export const CYL = Geo.cylinder(1, 1, 1, 14);
export const CYL8 = Geo.cylinder(1, 1, 1, 8);
export const CONE = Geo.cylinder(0, 1, 1, 12);
export const SPHERE = Geo.sphere(1, 8, 12);
export const SHARD = Geo.shard();
export const TORUS = Geo.torus(1, 0.09, 24, 6);
export const DISC = Geo.ring(0, 1, Math.PI * 2, 20);

export const at = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => M.compose([x, y, z], [rx, ry, rz], [sx, sy, sz]);

export function box(b, x0, y0, z0, x1, y1, z1, side, top = side, ry = 0) {
  const m = at((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, ry, x1 - x0, y1 - y0, z1 - z0);
  b.add(CUBE_SIDES, m, side);
  b.add(CUBE_TOP, m, top);
}

/* Затенение у пола: низ стены темнее — дешёвая замена настоящему AO. */
export const baseShade = (p) => 0.42 + 0.58 * Math.min(1, Math.max(0, p[1] / 0.75));

export const isTall = (t) => t === TILE.WALL || t === TILE.WOOD || t === TILE.METAL || t === TILE.DOOR
  || t === TILE.FORCE || t === TILE.FORCE_OFF || t === TILE.GLASS
  || t === TILE.ROOF || t === TILE.WINDOW;

/* Предмет между камерой и героем не плющится, а редеет (срез 3, см. VS):
   обёртка добавляет срез и якорь клетки к каждой фигуре предмета. */
/* Свой cut у части (крона дерева — 4, sheydery.js cutAtH) сохраняется; без него — 3. */
export const fading = (b, x, z) => ({ add: (geo, m, opts = {}) => b.add(geo, m, { ...opts, cut: opts.cut || 3, anchor: [x, z] }) });

export function tileAt(world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) return TILE.WALL;
  return world.tiles[ty * world.w + tx];
}

/*
 * Двор или помещение — по заливке от точки входа: всё, куда игрок
 * доходит, не открывая дверей, — двор (земля, трава); остальное — плиты.
 * Выводится из сетки, а не размечается руками: новый уровень получает
 * разметку сам.
 */
export function regions(world) {
  const { w, h } = world;
  const yard = new Uint8Array(w * h);
  /* Преграда двора — стена и дверь, а не всё, что держит тело: ров и
     пропасть «Башни» лежат во дворе, и за ними тоже двор. */
  const barrier = (t) => isTall(t);
  const sx = world.level.spawn.x, sy = world.level.spawn.y;
  const stack = [[sx, sy]];
  while (stack.length) {
    const [x, y] = stack.pop();
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const i = y * w + x;
    if (yard[i] || barrier(world.tiles[i])) continue;
    yard[i] = 1;
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  /* Бочка или стол во дворе — тоже двор: смотрим на соседей. */
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const t = world.tiles[y * w + x];
      if (yard[y * w + x] || isTall(t) || t === TILE.CRYSTAL) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && yard[ny * w + nx] === 1) { yard[y * w + x] = 2; break; }
      }
    }
  }
  return yard;
}

/* Фонари на ограде — ровно там же, где у плоского вида (hasLamp). */
export const hasLamp = (tx, ty) => ((tx * 7 + ty * 13) % 11) === 0;

/*
 * Модели из библиотеки (modeli.js) на время одной печи: MODELS — сама
 * библиотека (или null — всё процедурное, как до 05.10), MO — куда
 * ложатся вершины: без картинки — прямо в общий буфер этажа, с картинкой
 * — в свой буфер на картинку (scene.setModelStatics). Каждая замена ниже
 * устроена одинаково: модель есть — ставится модель, нет (не загрузилась,
 * битая, выключена) — прежняя процедурная фигура, ни одной пустой клетки.
 */
export let MODELS = null;
export let MO = null;
export const hasModel = (id) => Boolean(MODELS && MODELS.has(id));
export const model = (id, m, opts) => hasModel(id) && bakeModel(MO, MODELS, id, m, opts);
/* Средняя яркость камня Kenney (cobblestone, 64×64): тон стены этажа делится
   на неё, чтобы кладка с картинкой была той же светлоты, что процедурная. */
export const KENNEY_STONE = 0.55;
/* Печь ставит библиотеку на время одной печи и снимает после (bakeLevel):
   из другого модуля импорт не переписать, поэтому — установщиком. */
export function setBakeModels(models, mo) { MODELS = models; MO = mo; }
