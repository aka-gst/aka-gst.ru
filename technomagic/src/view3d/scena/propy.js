/*
 * Сцена: ПРОПЫ ГЛАЗ (этап 24, 27.10 вечер; модели — assets/models/mir/,
 * где стоят — данные этажа: level.vidMira.propy (src/derevnya2/vid-mira.js),
 * level.mesta2 (src/derevnya2/novye-mesta.js), level.sheptun). Здесь печь:
 *
 *   zamenaPropov  — модель вместо процедурной фигуры клетки: полка с
 *                   запасной банкой вместо стекла (выработка, 3-е
 *                   прохождение), кристаллы жилы на клетке CRYSTAL
 *                   выработки, настенный счётчик на 1,3 м на клетке
 *                   щитка Улицы Вечности и избы;
 *   propyPech     — по куску: банки Лавки на подставках, будка Полкана,
 *                   жила по стене и по полу (вместо половика), прошлое
 *                   тело героя, крепь свода и стены выработки породой;
 *   zhilaVmestoKovra — клетка жилы: половик не рисуется (pech.js);
 *   modeliPropov, kletkiPropov — что грузить лениво и что перепечь;
 *   bankaNaReke   — пустая банка (ноша) живым узлом: плывёт набоку.
 *
 * Клеток не трогает и ничего не решает. Нет модели — прежняя фигура
 * (стекло, кристалл, щиток, половик), у поставленного — ничего.
 * Стекло банок прозрачное (альфа материала 0,32, modeli.js prozrachno).
 */

import { TILE } from '../../level.js';
import * as M from '../math.js';
import { SURF } from '../engine.js';
import { WALL_H } from '../camera.js';
import { METROV_NA_EDINICU, PROPORCII } from '../masshtab.js';
import { modelNodes } from '../modeli.js';
import { at, box, hasModel, model, MODELS, tileAt, isTall, C, T, levelOf } from './obshchee.js';
import { blob } from './predmety.js';

const ME = 1 / METROV_NA_EDINICU;
const m = (metry) => metry * ME;

/* Сторона → наружная нормаль клетки; поворот «перед в +z» лицом в d. */
const STORONA = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };
const licom = ([dx, dz]) => Math.atan2(dx, dz);
const vnutri = (r, x, y) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];
const vChunke = (x, y, ch) => x >= ch.x0 && x < ch.x1 && y >= ch.y0 && y < ch.y1;
const odna = (a, b) => a[0] === b[0] && a[1] === b[1];

/* Стена у клетки: первая сторона со стеной (порядок — как у щитка vid-mira.js). */
const ROD_STENY = (t) => t === TILE.WALL || t === TILE.LOG;
function stenaU(world, tx, ty, poryadok = ['n', 'w', 'e', 's']) {
  const k = poryadok.find((s) => ROD_STENY(tileAt(world, tx + STORONA[s][0], ty + STORONA[s][1])));
  return k ? STORONA[k] : null;
}

const propyOf = (level) => (level && level.vidMira && level.vidMira.propy) || null;
const mesta2 = (level) => (level && level.mesta2) || null;
const zapasNa = (level) => {
  const ms = mesta2(level);
  return ms && ms.prohod >= 3 && ms.vyrabotka && ms.vyrabotka.zapas ? ms.vyrabotka.zapas : [];
};

/* Цвета: дерево подставок и полок, свет банки (бирюза жидкости сна). */
const DEREVO = { color: [0.3, 0.2, 0.11], surf: SURF.WOOD };
export const SVET_BANKI = [0.35, 0.95, 0.85];
/* Кристалл выработки — в цвет молнии, как процедурный (predmety.js,
   crystal): берёт его только разряд, цвет — правило, а не украшение. */
const MOLNIYA = C('#ffd84a');

/* ---------------------------------------------------------
   ЧТО ГРУЗИТЬ И ЧТО ПЕРЕПЕЧЬ
   --------------------------------------------------------- */

export function modeliPropov(level) {
  const ids = new Set();
  if (!level) return [];
  const p = propyOf(level);
  const ms = mesta2(level);
  const zveri = (level.sheptun && level.sheptun.zveri) || [];
  if (p && (p.banki || []).length) ids.add('mir/banka_lavka');
  /* «Комната» (src/komnata/uroven.js): ядро сторожки — банка начальника. */
  if (level.bankaYadro) ids.add('mir/banka_verhovnogo');
  if (zveri.some((z) => z.vid === 'sobaka')) {
    ids.add('mir/polkan_stoit'); ids.add('mir/polkan_sidit');
    if (p && p.budka) ids.add('mir/budka');
  }
  if (zveri.some((z) => z.vid === 'krysa')) { ids.add('mir/krysa_sidit'); ids.add('mir/krysa_bezhit'); }
  if (ms) {
    if ((ms.schyotchiki || []).length) ids.add('mir/schetchik_stena');
    if ((ms.zhily || []).length) { ids.add('mir/zhila_pol_1m'); ids.add('mir/zhila_stena'); }
    /* Только на 3-м прохождении (на 1-м этих байтов нет вовсе). */
    if (ms.telo) ids.add('mir/telo_geroya');
    if (zapasNa(level).length) ids.add('mir/banka_zapas');
    /* Пустая банка — если в прошлом «банка ушла рекой» (proshloe.js). */
    if (ms.reka) ids.add('mir/banka_pustaya');
    if (ms.vyrabotka && p && p.vyrabotka) {
      ids.add('mir/kristally_zhila'); ids.add('mir/stena_vyrabotki');
      if ((p.krep || []).length) ids.add('mir/krep_svoda');
    }
  }
  return [...ids];
}

/* Клетки, чей кусок перепечь, когда пропы догрузились (sozdat.js). */
export function kletkiPropov(world) {
  const level = world && world.level;
  const out = [];
  const p = propyOf(level);
  const ms = mesta2(level);
  if (p) {
    for (const k of p.banki || []) out.push(k);
    if (p.budka) out.push(p.budka.at);
    for (const k of p.krep || []) out.push([Math.floor(k.c[0]), Math.floor(k.c[1])]);
    if (p.vyrabotka && ms && ms.vyrabotka) {
      const r = p.vyrabotka;
      for (let y = r[1]; y <= r[3]; y += 1) for (let x = r[0]; x <= r[2]; x += 1) out.push([x, y]);
    }
  }
  if (ms) {
    for (const z of ms.zhily || []) out.push(z.schyotchik, ...z.kletki);
    if (ms.telo) out.push(ms.telo);
  }
  return out;
}

/* ---------------------------------------------------------
   ЗАМЕНА ВИДА КЛЕТКИ
   --------------------------------------------------------- */

/* Клетка жилы: половика нет, если есть медная жила Глаз. */
export function zhilaVmestoKovra(world, tx, ty) {
  if (!hasModel('mir/zhila_pol_1m')) return false;
  const ms = mesta2(world.level);
  return Boolean(ms && (ms.zhily || []).some((z) => z.kletki.some((k) => k[0] === tx && k[1] === ty)));
}

/* Настенный счётчик Глаз: начало координат — середина ящика, вешается на
   1,3 м; спина (−z модели, 0,07 м) — к стене, лицом в клетку. */
const SCHETCHIK = { y: 1.3, spina: 0.07, zhily: 0.142, nizZhil: 0.65 };

function schetchikNaStene(world, tx, ty) {
  const d = stenaU(world, tx, ty);
  if (!d) return null;
  const f = [-d[0], -d[1]];
  const x = tx + 0.5 + d[0] * (0.5 - m(SCHETCHIK.spina)), z = ty + 0.5 + d[1] * (0.5 - m(SCHETCHIK.spina));
  return { d, f, x, z, ry: licom(f), pravo: [f[1], -f[0]] };
}

export function zamenaPropov(b, shadows, world, t, tx, ty, h, fixtures = null) {
  const level = world.level;
  const ms = mesta2(level);
  const p = propyOf(level);
  if (!ms) return false;
  const anchor = [tx + 0.5, ty + 0.5];

  /* Счётчик маны Улицы Вечности и избы — настенный, на 1,3 м; искры щитка
     (fixtures.panels) — те же, клетка — та же. */
  if (t === TILE.PANEL && hasModel('mir/schetchik_stena') && (ms.schyotchiki || []).some((k) => k[0] === tx && k[1] === ty)) {
    const s = schetchikNaStene(world, tx, ty);
    if (!s) return false;
    model('mir/schetchik_stena', at(s.x, m(SCHETCHIK.y), s.z, s.ry, ME, ME, ME), { cut: 3, anchor, prozrachno: true });
    if (fixtures) fixtures.panels.push({ x: tx + 0.5, z: ty + 0.5 });
    return true;
  }

  /* Запасные банки сбыта (3-е прохождение): стекло на клетке — полка у
     стены с банкой. Клетка та же (стекло держит и бьётся), вид — полка. */
  if (t === TILE.GLASS && hasModel('mir/banka_zapas') && zapasNa(level).some((k) => k[0] === tx && k[1] === ty)) {
    const d = stenaU(world, tx, ty) || [0, -1];
    polkaSBankoy(b, shadows, tx, ty, d, anchor);
    return true;
  }

  /* Кристаллы жилы — на клетках CRYSTAL выработки (сердце горы). */
  if (t === TILE.CRYSTAL && p && p.vyrabotka && vnutri(p.vyrabotka, tx, ty) && hasModel('mir/kristally_zhila')) {
    const x = tx + 0.5, z = ty + 0.5;
    /* Клетка Глаз — метр; наша — 1,7 м: ×1,7 по всем осям (≈1 м высотой). */
    model('mir/kristally_zhila', at(x, 0, z, h * 6.28, 1, 1, 1), { cut: 3, anchor, svetMat: 0.25, kraskaMat: { Kristall: MOLNIYA } });
    if (fixtures) {
      fixtures.crystals.push({ x, z });
      /* Свет — выше кристаллов и слабее процедурного (2,2): три клетки
         сердца рядом, и при свете у самых граней жила засвечивалась в
         сплошное жёлтое пятно (кадр этапа 24). */
      fixtures.lights.push({ pos: [x, 1.0, z], color: [1, 0.78, 0.32], power: 1.2, range: 4.5, flicker: 0.08 });
    }
    blob(shadows, x, z, 0.6);
    return true;
  }
  return false;
}

/* Полка у стены d (наружу из клетки — к стене) и запасная банка на ней. */
function polkaSBankoy(b, shadows, tx, ty, d, anchor) {
  const vdol = [Math.abs(d[1]), Math.abs(d[0])];
  const cx = tx + 0.5, cz = ty + 0.5;
  const glub = m(0.55), poly = 0.04;
  /* Середина полки: от стены на половину глубины. */
  const px = cx + d[0] * (0.5 - glub / 2), pz = cz + d[1] * (0.5 - glub / 2);
  const hx = vdol[0] * (0.5 - poly) + Math.abs(d[0]) * glub / 2, hz = vdol[1] * (0.5 - poly) + Math.abs(d[1]) * glub / 2;
  const derevo = { ...DEREVO, cut: 3, anchor }, verh = { ...DEREVO, color: DEREVO.color.map((c) => c * 1.2), cut: 3, anchor };
  const VERH = m(0.9), NIZ = m(0.3), T_DOSKI = m(0.04);
  /* Доски: нижняя и верхняя (на ней банка). */
  for (const y of [NIZ, VERH]) box(b, px - hx, y - T_DOSKI, pz - hz, px + hx, y, pz + hz, derevo, verh);
  /* Стойки по краям полки. */
  const st = m(0.05);
  for (const s of [-1, 1]) {
    const sx = px + vdol[0] * s * (hx - st), sz = pz + vdol[1] * s * (hz - st);
    box(b, sx - st, 0, sz - st, sx + st, VERH, sz + st, derevo, derevo);
  }
  model('mir/banka_zapas', at(px, VERH, pz, licom([-d[0], -d[1]]), ME, ME, ME), { cut: 3, anchor, svetMat: 0.35, prozrachno: true });
  blob(shadows, px, pz, 0.45, 0.6);
}

/* ---------------------------------------------------------
   ПЕЧЬ ПО КУСКУ
   --------------------------------------------------------- */

export function propyPech(b, shadows, world, ch, fixtures = null) {
  const level = world.level;
  const p = propyOf(level);
  const ms = mesta2(level);
  if (!MODELS) return 0;
  let n = 0;
  const postavit = (id, mm, opts) => { if (model(id, mm, opts)) n += 1; };

  /* Банки памяти Лавки: подставка в углу у стен клетки ярлыка, банка на ней. */
  if (p && hasModel('mir/banka_lavka')) {
    for (const k of p.banki || []) {
      if (!vChunke(k[0], k[1], ch)) continue;
      const anchor = [k[0] + 0.5, k[1] + 0.5];
      const pol = m(0.16);
      let x = k[0] + 0.5, z = k[1] + 0.5;
      const steny = Object.values(STORONA).filter(([dx, dz]) => ROD_STENY(tileAt(world, k[0] + dx, k[1] + dz)));
      for (const [dx, dz] of steny) { x += dx * (0.5 - pol - 0.02); z += dz * (0.5 - pol - 0.02); }
      const H = PROPORCII.stol;
      box(b, x - pol, 0, z - pol, x + pol, H, z + pol, { ...DEREVO, cut: 3, anchor }, { ...DEREVO, color: DEREVO.color.map((c) => c * 1.2), cut: 3, anchor });
      const lico = steny.length ? [-steny.reduce((s, q) => s + q[0], 0), -steny.reduce((s, q) => s + q[1], 0)] : [0, 1];
      postavit('mir/banka_lavka', at(x, H, z, licom(lico), ME, ME, ME), { cut: 3, anchor, svetMat: 0.7, prozrachno: true });
      blob(shadows, x, z, 0.3, 0.6);
      if (fixtures) fixtures.lights.push({ pos: [x, H + m(0.25), z], color: SVET_BANKI, power: 0.7, range: 2.2, flicker: 0.02 });
    }
  }

  /* Будка Полкана. */
  if (p && p.budka && hasModel('mir/budka') && vChunke(p.budka.at[0], p.budka.at[1], ch)) {
    const x = p.budka.at[0] + 0.5, z = p.budka.at[1] + 0.5;
    postavit('mir/budka', at(x, 0, z, p.budka.ry || 0, ME, ME, ME), { cut: 3, anchor: [x, z] });
    blob(shadows, x, z, 0.55, 0.7);
  }

  /* Жила маны: от счётчика вниз по стене, по полу клетками жилы, в конце —
     вверх по стене (уходит к подстанции). */
  if (ms && hasModel('mir/zhila_pol_1m')) {
    for (const zh of ms.zhily || []) {
      if (!vChunke(zh.schyotchik[0], zh.schyotchik[1], ch) || !zh.kletki.length) continue;
      n += zhila(world, zh);
    }
  }

  /* Прошлое тело героя (3-е прохождение). */
  if (ms && ms.telo && p && p.telo && hasModel('mir/telo_geroya') && vChunke(ms.telo[0], ms.telo[1], ch)) {
    const x = ms.telo[0] + 0.5 + (p.telo.dx || 0), z = ms.telo[1] + 0.5 + (p.telo.dz || 0);
    postavit('mir/telo_geroya', at(x, 0.004, z, p.telo.ry || 0, ME, ME, ME), { cut: 3, anchor: [ms.telo[0] + 0.5, ms.telo[1] + 0.5] });
    blob(shadows, x, z, 0.7, 0.5);
  }

  /* Выработка: стены породой, крепь свода. */
  if (p && p.vyrabotka && ms && ms.vyrabotka) {
    const r = p.vyrabotka;
    if (hasModel('mir/stena_vyrabotki')) {
      /* Стена Глаз 2×2,5 м: на клетку (1,7 м) — по ширине ×0,5 м→ед.,
         по высоте — до верха стены игры (WALL_H) без кромки. */
      const sx = 1 / 2.0, sy = (WALL_H * 0.96) / 2.5;
      for (let y = Math.max(r[1], ch.y0); y <= Math.min(r[3], ch.y1 - 1); y += 1) {
        for (let x = Math.max(r[0], ch.x0); x <= Math.min(r[2], ch.x1 - 1); x += 1) {
          if (tileAt(world, x, y) !== TILE.WALL) continue;
          for (const d of Object.values(STORONA)) {
            const nx = x + d[0], ny = y + d[1];
            const t = tileAt(world, nx, ny);
            if (!vnutri(r, nx, ny) || isTall(t) || t === TILE.OBRYV) continue;
            const fx = x + 0.5 + d[0] * 0.5, fz = y + 0.5 + d[1] * 0.5;
            postavit('mir/stena_vyrabotki', at(fx, levelOf(t) < 0 ? levelOf(t) : 0, fz, licom(d), sx, sy, ME), { cut: 1, anchor: [x + 0.5, y + 0.5] });
          }
        }
      }
    }
    if (hasModel('mir/krep_svoda')) {
      for (const k of p.krep || []) {
        if (!vChunke(Math.floor(k.c[0]), Math.floor(k.c[1]), ch)) continue;
        /* Пролёт крепи — 2,12 м по стойкам: растянуть до стен штрека. */
        const kx = (k.prolyot * METROV_NA_EDINICU) / 2.12;
        postavit('mir/krep_svoda', at(k.c[0], 0, k.c[1], k.ry || 0, kx * ME, ME, ME), { cut: 3, anchor: [k.c[0], k.c[1]] });
      }
    }
  }
  return n;
}

/* Одна жила: стена под счётчиком, пол клетками, стена в конце. */
function zhila(world, zh) {
  const [cxk, cyk] = zh.schyotchik;
  const s = schetchikNaStene(world, cxk, cyk);
  if (!s) return 0;
  let n = 0;
  const ok = (id, mm, anchor) => { if (model(id, mm, { cut: 3, anchor })) n += 1; };
  /* Куда идёт: от клетки счётчика к клеткам жилы (они — вдоль стены). */
  const last = zh.kletki[zh.kletki.length - 1];
  const u0 = [Math.sign(last[0] - cxk), Math.sign(last[1] - cyk)];
  const u = Math.abs(u0[0]) >= Math.abs(u0[1]) ? [u0[0] || 1, 0] : [0, u0[1] || 1];
  /* Жила счётчика с той стороны, куда идёт по полу. */
  const storona = M.dot([s.pravo[0], 0, s.pravo[1]], [u[0], 0, u[1]]) >= 0 ? 1 : -1;
  const sx = s.x + s.pravo[0] * m(SCHETCHIK.zhily) * storona, sz = s.z + s.pravo[1] * m(SCHETCHIK.zhily) * storona;
  const anchor0 = [cxk + 0.5, cyk + 0.5];
  if (hasModel('mir/zhila_stena')) ok('mir/zhila_stena', at(sx, 0, sz, s.ry, ME, m(SCHETCHIK.nizZhil), ME), anchor0);
  /* По полу: от стены под счётчиком до дальнего края последней клетки. */
  const konec = [last[0] + 0.5 + u[0] * 0.5, last[1] + 0.5 + u[1] * 0.5];
  const L = (konec[0] - sx) * u[0] + (konec[1] - sz) * u[1];
  if (L <= 0) return n;
  const kusov = Math.max(1, Math.round(L * METROV_NA_EDINICU));
  const dl = L / kusov;
  for (let i = 0; i < kusov; i += 1) {
    const px = sx + u[0] * dl * (i + 0.5), pz = sz + u[1] * dl * (i + 0.5);
    ok('mir/zhila_pol_1m', at(px, 0, pz, licom(u), ME, ME, dl), [Math.floor(px) + 0.5, Math.floor(pz) + 0.5]);
  }
  /* В конце — вверх по стене, метр: к подстанции. */
  const ex = sx + u[0] * L, ez = sz + u[1] * L;
  if (hasModel('mir/zhila_stena')) ok('mir/zhila_stena', at(ex, 0, ez, s.ry, ME, ME, ME), [Math.floor(ex) + 0.5, Math.floor(ez) + 0.5]);
  return n;
}

/* ---------------------------------------------------------
   ЖИВЫЕ УЗЛЫ
   --------------------------------------------------------- */

/* Узлы модели с прозрачными частями (альфа материала) и пометкой частей
   по имени материала (письмо у крысы — прятать). */
export function uzlyPropa(lib, id) {
  const root = modelNodes(lib, id);
  const e = lib && lib.entry(id);
  if (!root || !e) return null;
  e.flat.parts.forEach((part, i) => {
    const mat = e.doc.materials[part.material];
    const c = root.children[i];
    if (!c || !mat) return;
    c.imya = mat.name;
    if (mat.color[3] < 0.99) c.material.alpha = mat.color[3];
    if (mat.emissive) c.material.emissive = mat.emissive * 0.5;
  });
  return root;
}

/*
 * Пустая банка на реке (ноша, src/derevnya/nosha.js; узор 32 «что уплыло»).
 * Плывёт — набоку на воде, покачивается; на берегу — лежит набоку.
 * Возврат — узел банки (или null: нет модели — metki.js рисует прежний цилиндр).
 */
export function sozdatBankuNaReke() {
  const uzly = new WeakMap();
  return function bankaNaReke(world, lib, root, v, time) {
    if (v.vid !== 'banka-pustaya' || !lib || !lib.has('mir/banka_pustaya')) return null;
    let n = uzly.get(v);
    if (!n) { n = uzlyPropa(lib, 'mir/banka_pustaya'); if (!n) return null; uzly.set(v, n); }
    const tx = Math.floor(v.x / T), ty = Math.floor(v.y / T);
    const voda = tileAt(world, tx, ty) === TILE.DEEP;
    const r = m(0.117);
    const kach = voda ? Math.sin(time * 1.7 + v.x * 0.05) : 0;
    /* Набоку: ось банки (y модели) — по течению (x мира), середина — над водой. */
    /* Начало координат банки — середина дна: на полдлины назад, чтобы
       середина банки была там, где ноша. */
    n.position = [v.x / T - m(0.2), voda ? levelOf(TILE.DEEP) + r * 0.35 + 0.012 * kach : r, v.y / T];
    n.rotation = [0.25 * kach, 0, -Math.PI / 2];
    n.scale = [ME, ME, ME];
    root.add(n);
    return n;
  };
}

/*
 * Ядро-банка («Комната», флаг level.bankaYadro): банка Верховного на тумбе
 * вместо светящегося шара. Узел один на мир, переиспользуется из кадра в
 * кадр. Модели нет (не догрузилась, node) — null, и рисуется прежний шар.
 */
export function sozdatBankuYadra() {
  let uzel = null;
  return function bankaYadra(world, lib, root, x, z, time, lights) {
    if (!world.level || !world.level.bankaYadro || !lib || !lib.has('mir/banka_verhovnogo')) return null;
    if (!uzel) { uzel = uzlyPropa(lib, 'mir/banka_verhovnogo'); if (!uzel) return null; }
    uzel.position = [x, 0.5, z];
    uzel.rotation = [0, 0.4 + Math.sin(time * 0.5) * 0.05, 0];
    uzel.scale = [ME, ME, ME];
    root.add(uzel);
    lights.push({ pos: [x, 0.9, z], color: [0.35, 0.95, 0.85], power: 1.6, range: 5 });
    return uzel;
  };
}
