/*
 * Код комнаты: битовый поток (writer, reader, контрольная сумма, base64url), encode и decode.
 */

import { TILE_BITS, FORMAT_VERSION, LEGACY_VERSION, WIDE_VERSION, WIDE_TILE_BITS, REDAKTOR_VERSION, V7_TILE_BITS, V7_ENTITY_BITS, elementMask, ELEMENT_BITS, elementsFromMask, V1_ELEMENTS } from './format.js';
/* Хвост седьмой версии: объекты, маршруты, флаги, название (src/level/kod-dop.js). */
import { KOD7, pisatDop, chitatDop } from './kod-dop.js';

/* =========================================================
   БИТОВЫЙ ПОТОК
   ========================================================= */

function writer() {
  const bytes = [];
  let acc = 0;
  let used = 0;

  return {
    write(value, width) {
      for (let i = width - 1; i >= 0; i -= 1) {
        acc = ((acc << 1) | ((value >> i) & 1)) & 0xff;
        used += 1;
        if (used === 8) { bytes.push(acc); acc = 0; used = 0; }
      }
    },
    finish() {
      if (used) { bytes.push((acc << (8 - used)) & 0xff); acc = 0; used = 0; }
      return bytes;
    },
  };
}

function reader(bytes) {
  let bit = 0;

  return {
    read(width) {
      let value = 0;
      for (let i = 0; i < width; i += 1) {
        const byte = bytes[bit >> 3];
        if (byte === undefined) throw new Error('код обрывается на середине');
        value = (value << 1) | ((byte >> (7 - (bit & 7))) & 1);
        bit += 1;
      }
      return value;
    },
  };
}

/*
 * Хвостовой байт. Сложение со сдвигом, а не простая сумма: перестановка
 * двух символов в коде должна ломать контроль, иначе проверка бесполезна.
 */
function checksum(bytes) {
  let sum = 0x1f;
  for (const byte of bytes) {
    sum = (sum + byte) & 0xff;
    sum = ((sum << 1) | (sum >> 7)) & 0xff;
  }
  return sum;
}

function toBase64Url(bytes) {
  let raw = '';
  for (const byte of bytes) raw += String.fromCharCode(byte);
  return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(code) {
  const normal = code.trim().replace(/-/g, '+').replace(/_/g, '/');
  const padded = normal + '='.repeat((4 - (normal.length % 4)) % 4);
  const raw = atob(padded);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}


/* =========================================================
   КОД КОМНАТЫ
   ========================================================= */

export function encode(level) {
  const bits = writer();

  /* Пятая, пока этаж в неё влезает: см. FORMAT_VERSION. */
  let wide = false;
  for (let i = 0; i < level.tiles.length; i += 1) {
    if (level.tiles[i] >= 1 << TILE_BITS) { wide = true; break; }
  }
  /* Седьмая — только этажу из редактора (поле `redaktor`): прежние этажи
     пишутся буква в букву как раньше, даже если у них есть объекты. */
  const v7 = Boolean(level.redaktor);
  const version = v7 ? REDAKTOR_VERSION : wide ? WIDE_VERSION : LEGACY_VERSION;
  const tileBits = v7 ? V7_TILE_BITS : wide ? WIDE_TILE_BITS : TILE_BITS;
  const entityBits = v7 ? V7_ENTITY_BITS : 4;
  if (v7 && level.entities.length > 127) throw new Error(`сущностей ${level.entities.length}, код несёт до 127`);

  bits.write(version, 4);
  bits.write(elementMask(level.elements || ELEMENT_BITS), 5);
  bits.write(level.w - 1, 6);
  bits.write(level.h - 1, 6);
  bits.write(level.theme || 0, 3);
  bits.write(level.track || 0, 4);
  bits.write(level.systemic ? 1 : 0, 1);
  bits.write(level.operation ? 1 : 0, 1);
  bits.write(level.spawn.x, 6);
  bits.write(level.spawn.y, 6);
  bits.write(level.spawn.angle || 0, 3);

  /* Полы идут длинными полосами — без RLE код был бы вчетверо длиннее. */
  let run = 0;
  let value = level.tiles[0];
  for (let i = 0; i <= level.tiles.length; i += 1) {
    const tile = level.tiles[i];
    if (tile === value && run < 64 && i < level.tiles.length) { run += 1; continue; }
    bits.write(value, tileBits);
    bits.write(run - 1, 6);
    value = tile;
    run = 1;
  }

  const list = level.entities.slice(0, 127);
  bits.write(list.length, 7);
  for (const entity of list) {
    bits.write(entity.type, entityBits);
    bits.write(entity.x, 6);
    bits.write(entity.y, 6);
    bits.write(entity.angle || 0, 3);
  }

  if (v7) pisatDop(bits, level);

  const payload = bits.finish();
  return toBase64Url(payload.concat([checksum(payload)]));
}

export function decode(code) {
  let bytes;
  try {
    bytes = fromBase64Url(code);
  } catch (error) {
    throw new Error('это не похоже на код уровня');
  }
  if (bytes.length < 6) throw new Error('код слишком короткий');

  const payload = bytes.subarray(0, bytes.length - 1);
  if (checksum(payload) !== bytes[bytes.length - 1]) {
    throw new Error('код повреждён — потерялся символ при копировании');
  }

  const bits = reader(payload);
  const version = bits.read(4);
  if (version < 1 || version > FORMAT_VERSION) {
    throw new Error(`код версии ${version}, а игра понимает ${FORMAT_VERSION}`);
  }

  /* Старый код читается новой игрой: в этом весь смысл поля версии. */
  const elements = version >= 2 ? elementsFromMask(bits.read(5)) : V1_ELEMENTS;

  const w = bits.read(6) + 1;
  const h = bits.read(6) + 1;
  const theme = bits.read(3);
  const track = bits.read(4);
  const systemic = version >= 4 ? Boolean(bits.read(1)) : false;
  const operation = version >= 5 ? Boolean(bits.read(1)) : false;
  const spawn = { x: bits.read(6), y: bits.read(6), angle: bits.read(3) };

  const tiles = new Uint8Array(w * h);
  const tileBits = version >= REDAKTOR_VERSION ? V7_TILE_BITS
    : version >= 6 ? WIDE_TILE_BITS : version >= 3 ? TILE_BITS : 3;
  const entityBits = version >= REDAKTOR_VERSION ? V7_ENTITY_BITS : 4;
  let filled = 0;
  while (filled < tiles.length) {
    const tile = bits.read(tileBits);
    const run = bits.read(6) + 1;
    for (let i = 0; i < run && filled < tiles.length; i += 1) tiles[filled++] = tile;
  }

  const count = bits.read(7);
  const entities = [];
  for (let i = 0; i < count; i += 1) {
    entities.push({
      type: bits.read(entityBits),
      x: bits.read(6),
      y: bits.read(6),
      angle: bits.read(3),
    });
  }

  const out = { w, h, theme, track, systemic, operation, spawn, tiles, entities, elements };
  /* Хвост — только у седьмой: у старых кодов полей ровно столько, сколько было. */
  if (version >= KOD7.s) chitatDop(bits, out);
  return out;
}
