/*
 * Уровни, нарисованные руками: экранный словарь (CHAR_TILE, CHAR_ENTITY) и fromAscii.
 */

import { TILE, ENTITY } from './plitki.js';
import { ELEMENT_BITS } from './format.js';

/* Экранный словарь для рисования уровней руками. */
const CHAR_TILE = {
  '#': TILE.WALL,
  '.': TILE.FLOOR,
  ',': TILE.RUG,
  '+': TILE.DOOR,
  '|': TILE.GLASS,
  '=': TILE.TABLE,
  'X': TILE.EXIT,
  'o': TILE.BARREL,
  'O': TILE.BOULDER,
  '*': TILE.CRYSTAL,
  'h': TILE.HAY,
  'E': TILE.PANEL,
  'M': TILE.METAL,
  'F': TILE.FORCE,
  'W': TILE.WOOD,
  '~': TILE.DEEP,
  '_': TILE.PIT,
  '%': TILE.DRIFT,
  /* Высота (06.10): крыша и окно в стене. */
  'R': TILE.ROOF,
  'N': TILE.WINDOW,
  /* Химия (06.10): бревенчатая стена и бочка масла. */
  'L': TILE.LOG,
  'U': TILE.OIL,
  /* Край вершины скалы (06.10): пустота вниз, а не стена. */
  ':': TILE.OBRYV,
  /* Деревня и природа (06.10): трава, дорога, плетень, дерево, куст, мост. */
  '"': TILE.TRAVA,
  '-': TILE.DOROGA,
  '&': TILE.PLETEN,
  'T': TILE.DEREVO,
  'Y': TILE.KUST,
  'H': TILE.MOST,
};

const CHAR_ENTITY = {
  t: ENTITY.THUG,
  s: ENTITY.SHOOTER,
  b: ENTITY.W_BAT,
  p: ENTITY.W_PISTOL,
  f: ENTITY.CARRIER_FIRE,
  w: ENTITY.CARRIER_WATER,
  v: ENTITY.CARRIER_WIND,
  e: ENTITY.CARRIER_EARTH,
  l: ENTITY.CARRIER_BOLT,
  c: ENTITY.CIVIL,
  z: ENTITY.HOSTAGE,
  k: ENTITY.CORE,
  i: ENTITY.CANDLE,
};

/* =========================================================
   УРОВНИ, НАРИСОВАННЫЕ РУКАМИ
   ========================================================= */

/*
 * Карта пишется картинкой, а не массивом чисел: этаж видно глазами, и
 * ошибка в планировке заметна раньше, чем игра запустится.
 */
export function fromAscii(rows, meta = {}) {
  const h = rows.length;
  const w = rows[0].length;
  for (const row of rows) {
    if (row.length !== w) throw new Error('строки карты разной длины');
  }

  const tiles = new Uint8Array(w * h);
  const entities = [];
  let spawn = null;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const char = rows[y][x];

      if (char === '@') {
        spawn = { x, y, angle: meta.spawnAngle ?? 6 };
        tiles[y * w + x] = TILE.FLOOR;
        continue;
      }

      if (char in CHAR_ENTITY) {
        entities.push({ type: CHAR_ENTITY[char], x, y, angle: 0 });
        tiles[y * w + x] = TILE.FLOOR;
        continue;
      }

      const tile = CHAR_TILE[char];
      if (tile === undefined) throw new Error(`неизвестный символ карты: ${char}`);
      tiles[y * w + x] = tile;
    }
  }

  if (!spawn) throw new Error('на карте нет входа игрока (@)');

  return {
    w, h, tiles, entities, spawn,
    theme: meta.theme || 0,
    track: meta.track || 0,
    systemic: Boolean(meta.systemic),
    operation: Boolean(meta.operation),
    /* Этаж, ничего не сказавший про стихии, даёт все: молчание автора
       не должно означать запрет. Кампания говорит про каждый этаж. */
    elements: meta.elements || [...ELEMENT_BITS],
    title: meta.title || '',
    call: meta.call || '',

    /*
     * Лестница внутри этажа (с 03.10). Всё необязательное: этаж, который
     * об этом молчит, ведёт себя ровно как раньше — три руки и все свои
     * стихии с первой секунды. В код комнаты эти поля не уходят: правила
     * этажа «Лестница» живут в игре, а не в ссылке (см. src/lestnica.js).
     *
     *   stack     сколько рук дано на старте (по умолчанию STACK_LIMIT);
     *   triggers  прямоугольники, которые срабатывают один раз при входе
     *             игрока: выдают стихию, руку или метят маршрут;
     *   circuits  отдельные цепи питания: свой щиток — свои силовые;
     *   fires     клетки, где огонь горит, пока его не зальют.
     */
    stack: meta.stack ?? null,
    triggers: meta.triggers || null,
    circuits: meta.circuits || null,
    fires: meta.fires || null,
  };
}
