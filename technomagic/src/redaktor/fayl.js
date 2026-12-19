/*
 * РЕДАКТОР УРОВНЕЙ — сохранение: код в ссылке и файл .json (без DOM).
 *
 * Код — тот же, что у любого этажа (encode, версия 7): ссылку можно
 * переслать, и друг откроет этаж в игре без сервера. Файл — то же самое,
 * только читаемо: поля уровня плюс код рядом, на случай если формат
 * файла когда-нибудь разойдётся с игрой — код откроется всё равно.
 */

import { encode, decode, TILE, ENTITY } from '../level.js';
import { buildLink, parseHash } from '../challenge.js';
import { vUroven, izUrovnya, CELI } from './model.js';
import { zhiteliDlyaUrovnya } from './zhiteli.js';

export const FORMAT_FAYLA = 'technomagic-uroven';
export const VERSIYA_FAYLA = 1;


export function kodUrovnya(st) {
  return encode(vUroven(st));
}

/*
 * Код из того, что вставил человек: голый код, ссылка с `#l=…` или
 * ссылка редактора. Битый код — ошибка словами из decode.
 */
export function vytashchitKod(text) {
  const raw = String(text || '').trim();
  const hash = raw.includes('#') ? raw.slice(raw.indexOf('#')) : '';
  if (hash) {
    const parsed = parseHash(hash);
    if (parsed.code) return parsed.code;
  }
  return raw;
}

export function izKoda(text) {
  return izUrovnya(decode(vytashchitKod(text)));
}

/*
 * ФАЙЛ — НЕЙТРАЛЬНЫЙ ФОРМАТ (решение Сергея 06.10: «ссылка + файл,
 * нейтральный формат»). Ничего от внутренних номеров игры: клетки — по
 * имени (WALL, PIT…), карта — строками символов с легендой, существа — по
 * имени (THUG, CIVIL…). Такой файл читается глазами в блокноте и
 * переносится в другой движок без нашей таблицы номеров. Код рядом — для
 * игры и на случай, если формат файла когда-нибудь разойдётся с ней.
 */
/* Свой символ у каждой клетки — как в картах, нарисованных руками
   (src/level/risunok.js), чтобы файл и исходник читались одинаково.
   Клетка без своего символа (новая в TILE) берёт первый свободный. */
const SVOI = { FLOOR: '.', WALL: '#', DOOR: '+', GLASS: '|', EXIT: 'X', TABLE: '=', RUG: ',', PANEL: 'E', BARREL: 'o',
  BOULDER: 'O', CRYSTAL: '*', HAY: 'h', METAL: 'M', FORCE: 'F', FORCE_OFF: 'f', WOOD: 'W', DEEP: '~', PIT: '_',
  FROZEN: 'i', MIRE: 'm', STONE: 's', DRIFT: '%', ROOF: 'R', WINDOW: 'N', LOG: 'L', OIL: 'U', OBRYV: ':',
  TRAVA: '"', DOROGA: '-', PLETEN: '&', DEREVO: 'T', KUST: 'Y', MOST: 'H' };
const ZAPAS = 'abcdegjknpqrtuvwxyzABCDGHIJKPQSTVYZ0123456789';
const IMYA_KLETKI = Object.fromEntries(Object.entries(TILE).map(([k, v]) => [v, k]));
const IMYA_SUSHCHNOSTI = Object.fromEntries(Object.entries(ENTITY).map(([k, v]) => [v, k]));

export function vJson(st) {
  const kod = kodUrovnya(st);
  const legenda = {};
  const simvol = new Map();
  for (const t of [...new Set(st.tiles)].sort((a, b) => a - b)) {
    const key = IMYA_KLETKI[t];
    const c = SVOI[key] && !legenda[SVOI[key]] ? SVOI[key] : [...ZAPAS].find((z) => !legenda[z]);
    if (!c) throw new Error('на карте больше видов клеток, чем символов легенды');
    simvol.set(t, c);
    legenda[c] = key;
  }
  const stroki = [];
  for (let y = 0; y < st.h; y += 1) {
    let row = '';
    for (let x = 0; x < st.w; x += 1) row += simvol.get(st.tiles[y * st.w + x]);
    stroki.push(row);
  }
  const nomer = new Map(st.objects.map((o, i) => [o.id, i]));
  const uroven = {
    imya: st.imya || '',
    zadanie: st.zadanie || '',
    cel: st.cel,
    strazha_na_postu: Boolean(st.watchful),
    stihii: [...st.elements],
    shirina: st.w,
    vysota: st.h,
    legenda,
    karta: stroki,
    geroy: st.spawn ? { x: st.spawn.x, y: st.spawn.y, vzglyad: st.spawn.angle || 0 } : null,
    sushchestva: st.entities.map((e) => ({ vid: IMYA_SUSHCHNOSTI[e.type], x: e.x, y: e.y, vzglyad: e.angle || 0 })),
    obekty: st.objects.map((o) => ({ vid: o.vid, x: o.x, y: o.y, ...(o.na ? { na: nomer.get(o.na) } : {}) })),
    marshruty: Object.entries(st.schedules).map(([key, tochki]) => {
      const [x, y] = key.slice('straj:'.length).split(',').map(Number);
      return {
        strazh: st.entities.findIndex((e) => e.x === x && e.y === y),
        tochki: tochki.map((p) => ({ x: p.at[0], y: p.at[1], vzglyad: p.face ?? 2, stoyat: p.stay ?? 3 })),
      };
    }),
    /* Жители: клетка жителя, имя, гильдия, реплики, точки дня, задание. */
    zhiteli: Object.entries(zhiteliDlyaUrovnya(st)).map(([key, z]) => {
      const [x, y] = key.split(',').map(Number);
      return { x, y, ...vFayl(z) };
    }),
  };
  const head = { format: FORMAT_FAYLA, versiya: VERSIYA_FAYLA, pro: 'Уровень ТехноМагии: карта — строки, легенда — что за символ; клетка 1×1, x вправо, y вниз; взгляд — восьмушки от востока по часовой' };
  /* Читаемо глазами: строка карты — строкой, существо — строкой. */
  return JSON.stringify({ ...head, kod, uroven }, null, 1)
    .replace(/\{\n\s+([^{}[\]]*?)\n\s+\}/g, (m, inner) => `{ ${inner.replace(/\n\s+/g, ' ')} }`)
    .replace(/("[a-z_]+": )\[\n\s+([^{}[\]]*?)\n\s+\]/g, (m, key, inner) => (key === '"karta": ' || inner.length >= 80 ? m
      : `${key}[ ${inner.replace(/\n\s+/g, ' ')} ]`));
}

const kl = (p) => (p ? { x: p[0], y: p[1] } : null);
const izKl = (p) => (p && Number.isInteger(p.x) && Number.isInteger(p.y) ? [p.x, p.y] : null);

function vFayl(z) {
  const zad = z.zadanie;
  return {
    imya: z.imya || '',
    gildiya: z.gildiya || '',
    repliki: [...(z.repliki || [])],
    rasporyadok: (z.rasporyadok || []).map((p) => ({ x: p.x, y: p.y, stoyat: p.stoyat ?? 6 })),
    zadanie: zad ? {
      shablon: zad.shablon, cel: kl(zad.cel), predmet: kl(zad.predmet),
      nagrada: { ...(zad.nagrada || { vid: '' }), dver: kl(zad.nagrada && zad.nagrada.dver) || undefined },
    } : null,
  };
}

function izFayla(z) {
  const zad = z.zadanie;
  const n = zad && zad.nagrada ? { ...zad.nagrada } : { vid: '' };
  if (n.dver) n.dver = izKl(n.dver); else delete n.dver;
  return {
    imya: String(z.imya || ''),
    gildiya: z.gildiya || '',
    repliki: Array.isArray(z.repliki) ? z.repliki.map(String) : [],
    rasporyadok: Array.isArray(z.rasporyadok) ? z.rasporyadok.map((p) => ({ x: p.x, y: p.y, stoyat: p.stoyat ?? 6 })) : [],
    zadanie: zad && zad.shablon ? { shablon: zad.shablon, cel: izKl(zad.cel), predmet: izKl(zad.predmet), nagrada: n } : null,
  };
}

function nado(ok, slovo) {
  if (!ok) throw new Error(`файл не открылся: ${slovo}`);
}

export function izJson(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    throw new Error('файл не открылся: это не JSON');
  }
  nado(raw && raw.format === FORMAT_FAYLA, 'это не уровень ТехноМагии');
  const u = raw.uroven;
  if (!u && raw.kod) return izKoda(raw.kod);
  nado(u && Number.isInteger(u.shirina) && Number.isInteger(u.vysota) && u.shirina >= 1 && u.vysota >= 1
    && u.shirina <= 64 && u.vysota <= 64, 'размер карты');
  const w = u.shirina;
  const h = u.vysota;
  nado(Array.isArray(u.karta) && u.karta.length === h, `строк карты ${u.karta && u.karta.length}, а высота ${h}`);
  nado(u.legenda && typeof u.legenda === 'object', 'нет легенды карты');
  const tiles = [];
  u.karta.forEach((row, y) => {
    const chars = Array.from(String(row));
    nado(chars.length === w, `в строке ${y} клеток ${chars.length}, а ширина ${w}`);
    for (const c of chars) {
      const key = u.legenda[c];
      nado(key !== undefined, `символа «${c}» нет в легенде`);
      nado(TILE[key] !== undefined, `клетки ${key} в игре нет`);
      tiles.push(TILE[key]);
    }
  });
  const sushchestva = u.sushchestva || [];
  const entities = sushchestva.map((e, i) => {
    nado(ENTITY[e.vid] !== undefined, `существа ${e.vid} в игре нет`);
    nado(Number.isInteger(e.x) && Number.isInteger(e.y) && e.x >= 0 && e.y >= 0 && e.x < w && e.y < h, `существо ${i} за краем карты`);
    return { type: ENTITY[e.vid], x: e.x, y: e.y, angle: (e.vzglyad || 0) & 7 };
  });
  const obekty = (u.obekty || []).map((o, i) => {
    const out = { id: `f${i}`, vid: o.vid, x: o.x, y: o.y };
    if (o.na !== undefined && o.na !== null) {
      nado(Number.isInteger(o.na) && o.na < i, `объект ${i} стоит на несуществующем`);
      out.na = `f${o.na}`;
    }
    return out;
  });
  const schedules = {};
  for (const m of u.marshruty || []) {
    const e = entities[m.strazh];
    nado(e, `маршрут у стражника ${m.strazh}, а его нет`);
    schedules[`straj:${e.x},${e.y}`] = (m.tochki || []).map((p) => ({ at: [p.x, p.y], face: (p.vzglyad ?? 2) & 7, stay: p.stoyat ?? 3 }));
  }
  const zhiteli = {};
  for (const z of u.zhiteli || []) {
    nado(Number.isInteger(z.x) && Number.isInteger(z.y) && entities.some((e) => e.x === z.x && e.y === z.y && e.type === ENTITY.CIVIL),
      `житель (${z.x}, ${z.y}) записан, а в клетке нет существа CIVIL`);
    zhiteli[`${z.x},${z.y}`] = izFayla(z);
  }
  const g = u.geroy;
  const st = izUrovnya({
    w, h, tiles, entities,
    spawn: g ? { x: g.x, y: g.y, angle: g.vzglyad || 0 } : null,
    objects: obekty,
    schedules,
    zhiteli,
    operation: u.cel === 'yadro',
    openExit: u.cel === 'vyhod' || !CELI[u.cel],
    watchful: u.strazha_na_postu,
    elements: u.stihii,
    imya: u.imya,
    zadanie: u.zadanie,
  });
  /* Проверка, что игра его унесёт: код из прочитанного обязан собраться. */
  kodUrovnya(st);
  return st;
}

/* Ссылка «играть» для друзей — обычный чужой этаж (#l=код). */
export function ssylkaIgry(base, kod) {
  return buildLink(base, kod, null);
}

/* Ссылка «из редактора»: та же игра плюс кнопка «НАЗАД В РЕДАКТОР». */
export function ssylkaIzRedaktora(base, kod) {
  return `${base}?iz-redaktora#l=${encodeURIComponent(kod)}`;
}

export function ssylkaRedaktora(base, kod) {
  return kod ? `${base}?redaktor#l=${encodeURIComponent(kod)}` : `${base}?redaktor`;
}
