/*
 * Сцена: деревня и природа (06.10, редактор — деревню собирают в нём).
 * Трава и дорога — пол своего цвета; плетень, дерево, куст — простые
 * фигуры поверх пола; мост — настил над тем, что под ним (вода или
 * обрыв). И край скалы: стенка обрыва — камень уступами, уходящий вниз в
 * темноту, а не гладкая яма.
 * Часть печи этажа (pech.js, bakeLevel); снаружи — через scene.js.
 *
 * Проверено только кодом и счётом вершин (tests/derevnya.mjs): в браузере
 * этот слой не смотрели.
 */

import { PROPORCII } from '../masshtab.js';
import { TILE } from '../../level.js';
import * as M from '../math.js';
import { SURF } from '../engine.js';
import { at, box, CYL8, SPHERE, CONE, tileAt } from './obshchee.js';
import { blob } from './predmety.js';

/* Пол деревни: трава (зелень пятнами, у каждого угла свой тон) и дорога. */
export function derevnyaPol(b, world, tx, ty, t) {
  if (t === TILE.TRAVA) {
    const corner = (cx, cz) => {
      const v = M.hash2(cx * 7 + 3, cz * 13 + 1);
      return [0.09 + v * 0.05, 0.2 + v * 0.1, 0.07 + v * 0.03];
    };
    b.floorQuad(tx, ty, 0, [corner(tx, ty), corner(tx, ty + 1), corner(tx + 1, ty + 1), corner(tx + 1, ty)], { surf: SURF.YARD });
    /* Пучок травинок в половине клеток — трава читается травой и сбоку. */
    const h = M.hash2(tx * 3 + 11, ty * 5 + 7);
    /* Травинки — плоские клинья по 6 вершин: клетка травы на телефоне
       должна стоить почти как клетка пола (деревня 64×64 — 4096 клеток). */
    if (h > 0.5) {
      const x = tx + 0.2 + h * 0.6, z = ty + 0.25 + M.hash2(tx, ty * 3) * 0.5;
      const low = [0.12, 0.26, 0.08], tip = [0.25, 0.45, 0.15];
      for (let i = 0; i < 3; i += 1) {
        const a = h * 9 + i * 2.1, dx = Math.cos(a) * 0.035, dz = Math.sin(a) * 0.035;
        const bx = x + (i - 1) * 0.06, lean = (i - 1) * 0.04;
        b.quad4([[bx - dx, 0, z - dz], [bx + dx, 0, z + dz], [bx + lean, 0.17, z], [bx + lean, 0.17, z]], [dz, 0, -dx],
          [low, low, tip, tip], { surf: SURF.STRAW });
      }
    }
    return true;
  }
  if (t === TILE.DOROGA) {
    const corner = (cx, cz) => {
      const v = M.hash2(cx * 5 + 2, cz * 9 + 4);
      return [0.27 + v * 0.05, 0.22 + v * 0.04, 0.15 + v * 0.03];
    };
    b.floorQuad(tx, ty, 0, [corner(tx, ty), corner(tx, ty + 1), corner(tx + 1, ty + 1), corner(tx + 1, ty)], { surf: SURF.MUD });
    return true;
  }
  return false;
}

const plet = (world, tx, ty) => tileAt(world, tx, ty) === TILE.PLETEN;

/* Плетень: колья и три пояса лозы по линии соседних плетней. */
export function pleten(b, shadows, world, tx, ty, h) {
  const x = tx + 0.5, z = ty + 0.5;
  const wood = [0.42 + h * 0.05, 0.3, 0.16];
  const loza = [0.5, 0.37, 0.2];
  /* Кол 1,15 м, верхняя жердь 1 м (src/view3d/masshtab.js; до 27.10 — 1,1 и 0,85). */
  const st = PROPORCII.pletenStolb, vj = PROPORCII.pletenVerh;
  b.add(CYL8, at(x, st / 2, z, h, 0.05, st, 0.05), { color: wood.map((c) => c * 0.8), surf: SURF.WOOD });
  const gor = plet(world, tx - 1, ty) || plet(world, tx + 1, ty);
  const ver = plet(world, tx, ty - 1) || plet(world, tx, ty + 1);
  const ryady = [vj * 0.33, vj * 0.62, vj - 0.04];
  if (gor || !ver) {
    for (const y of ryady) box(b, tx, y - 0.04, z - 0.035, tx + 1, y + 0.04, z + 0.035, { color: loza, surf: SURF.STRAW });
  }
  if (ver) {
    for (const y of ryady) box(b, x - 0.035, y - 0.04, ty, x + 0.035, y + 0.04, ty + 1, { color: loza, surf: SURF.STRAW });
  }
  blob(shadows, x, z, 0.45, 0.6);
}

/* Дерево: ствол и крона из двух шаров; размер и наклон — от клетки. */
export function derevo(b, shadows, tx, ty, h) {
  const x = tx + 0.5, z = ty + 0.5;
  /* Ширина кроны — как была (клетка); высота — 5–9 м по хешу клетки
     (src/view3d/masshtab.js; до 27.10 — 3–4 м, ниже двухэтажного дома). */
  const s = 0.85 + h * 0.3;
  const sv = (PROPORCII.derevoMin + (PROPORCII.derevoMax - PROPORCII.derevoMin) * h) / 2.13;
  b.add(CYL8, at(x, 0.55 * sv, z, h * 4, 0.1, 1.1 * sv, 0.1), { color: [0.3, 0.2, 0.11], surf: SURF.WOOD });
  /* Крона — срез 4: редеет над героем (приёмка 04.12, sheydery.js cutAtH). */
  b.add(SPHERE, at(x, 1.35 * sv, z, h * 6, 0.62 * s, 0.55 * sv, 0.6 * s), { color: [0.1, 0.27 + h * 0.06, 0.1], surf: SURF.STRAW, cut: 4 });
  b.add(SPHERE, at(x + 0.15, 1.75 * sv, z - 0.1, h * 3, 0.4 * s, 0.38 * sv, 0.4 * s), { color: [0.13, 0.33 + h * 0.05, 0.12], surf: SURF.STRAW, cut: 4 });
  blob(shadows, x, z, 0.75);
}

/* Куст: три низких шара — ниже пояса, чтобы присевший в нём читался спрятанным. */
export function kust(b, shadows, tx, ty, h) {
  const x = tx + 0.5, z = ty + 0.5;
  const leaf = [0.14, 0.34 + h * 0.06, 0.13];
  b.add(SPHERE, at(x - 0.18, 0.28, z + 0.05, h * 5, 0.32, 0.3, 0.3), { color: leaf, surf: SURF.STRAW });
  b.add(SPHERE, at(x + 0.17, 0.3, z - 0.08, h * 7, 0.3, 0.32, 0.3), { color: leaf.map((c) => c * 1.1), surf: SURF.STRAW });
  b.add(SPHERE, at(x, 0.42, z + 0.12, h * 2, 0.26, 0.26, 0.26), { color: leaf.map((c) => c * 0.9), surf: SURF.STRAW });
  blob(shadows, x, z, 0.6);
}

/*
 * ПИКИ УЩЕЛЬЯ (22.10, слово Сергея: «сделай там пики, чтобы было понятно,
 * что это ущелье, а не просто чернота»). Из каменного дна обрыва
 * (DNO_USHCHELYA, scena/obshchee.js) тянутся острые скалы: в клетке
 * 0–3 пика, высота 1,1–2,6 (верхушки — у самой кромки, их видно сверху),
 * тон светлеет к острию — низ уходит в тень. Расклад — от хеша клетки:
 * кадр повторяется. Клеток обрыва в деревне v2 ~2000 — пика три грани по
 * 12 сторон, печь кусками (igra/kuski.js) это держит.
 */
const PIK_KAMEN = [0.3, 0.27, 0.24];
export function pikiUshchelya(b, tx, ty, dno) {
  const n = Math.floor(M.hash2(tx * 7 + 1, ty * 3 + 2) * 4);
  for (let k = 0; k < n; k += 1) {
    const hx = M.hash2(tx * 11 + k, ty * 5);
    const hz = M.hash2(tx * 3, ty * 13 + k);
    const hh = M.hash2(tx + k * 17, ty + k * 29);
    const h = 1.1 + hh * 1.5;
    const r = 0.16 + M.hash2(tx * 19 + k, ty * 23) * 0.2;
    const x = tx + 0.2 + hx * 0.6;
    const z = ty + 0.2 + hz * 0.6;
    const ton = PIK_KAMEN.map((c) => c * (0.8 + hh * 0.4));
    b.add(CONE, at(x, dno + h / 2, z, hx * 6, r, h, r * (0.8 + hz * 0.4)), { color: ton, surf: SURF.PLAIN });
  }
}

const POD = new Set([TILE.DEEP, TILE.FROZEN, TILE.MIRE, TILE.PIT, TILE.OBRYV]);
/* Над чем висит мост: первый сосед-вода или обрыв; иначе вода. */
export function podMosta(world, tx, ty) {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const n = tileAt(world, tx + dx, ty + dy);
    if (POD.has(n)) return n;
  }
  return TILE.DEEP;
}

/* Настил моста: доски поперёк хода, два бруса по краям, сваи вниз. */
export function mostNastil(b, world, tx, ty, h) {
  const vdolZ = tileAt(world, tx, ty - 1) === TILE.MOST || tileAt(world, tx, ty + 1) === TILE.MOST;
  const wood = [0.4, 0.27, 0.14];
  for (let k = 0; k < 5; k += 1) {
    const o = 0.04 + k * 0.19;
    const tone = wood.map((c) => c * (0.88 + M.hash2(tx * 5 + k, ty * 3) * 0.24));
    if (vdolZ) box(b, tx + 0.04, -0.02, ty + o, tx + 0.96, 0.03, ty + o + 0.16, { color: tone, surf: SURF.WOOD });
    else box(b, tx + o, -0.02, ty + 0.04, tx + o + 0.16, 0.03, ty + 0.96, { color: tone, surf: SURF.WOOD });
  }
  const brus = wood.map((c) => c * 0.7);
  if (vdolZ) {
    box(b, tx, -0.06, ty, tx + 0.07, 0.08, ty + 1, { color: brus, surf: SURF.WOOD });
    box(b, tx + 0.93, -0.06, ty, tx + 1, 0.08, ty + 1, { color: brus, surf: SURF.WOOD });
  } else {
    box(b, tx, -0.06, ty, tx + 1, 0.08, ty + 0.07, { color: brus, surf: SURF.WOOD });
    box(b, tx, -0.06, ty + 0.93, tx + 1, 0.08, ty + 1, { color: brus, surf: SURF.WOOD });
  }
  for (const [px, pz] of [[0.1, 0.1], [0.9, 0.9]]) {
    b.add(CYL8, at(tx + px, -0.6, ty + pz, h, 0.05, 1.2, 0.05), { color: brus, surf: SURF.WOOD });
  }
}

/*
 * СТЕНКА ОБРЫВА — край скалы, а не дыра в полу. Верхний пояс — камень
 * (BASALT, освещён) уступами: нижняя граница пояса и его вынос пляшут по
 * ребру от клетки, — дальше вниз до дна та же стенка уходит в черноту
 * (ABYSS темнит по глубине, sheydery.js). a, e — концы ребра у верха, n —
 * нормаль внутрь пустоты, top — высота соседа, y — дно клетки.
 */
const KAMEN = [0.34, 0.31, 0.28];
export function stenaSkaly(b, a, e, n, top, y, tx, ty) {
  const kuski = 3;
  let prev = null;
  for (let i = 0; i <= kuski; i += 1) {
    const t = i / kuski;
    const px = a[0] + (e[0] - a[0]) * t;
    const pz = a[1] + (e[1] - a[1]) * t;
    const hsh = M.hash2(Math.round(px * 7) + tx * 3, Math.round(pz * 7) + ty * 5);
    /* Граница пояса и вынос уступа: на концах ребра — общие с соседом. */
    const edge = i === 0 || i === kuski;
    const glub = top - (edge ? 0.55 : 0.4 + hsh * 0.35);
    const vynos = edge ? 0 : (hsh - 0.5) * 0.08;
    const cur = { px, pz, glub, vynos };
    if (prev) {
      const ton = (k) => KAMEN.map((c) => c * k);
      const ox0 = -n[0] * prev.vynos, oz0 = -n[2] * prev.vynos;
      const ox1 = -n[0] * cur.vynos, oz1 = -n[2] * cur.vynos;
      b.quad4([[prev.px, top, prev.pz], [cur.px, top, cur.pz], [cur.px + ox1, cur.glub, cur.pz + oz1], [prev.px + ox0, prev.glub, prev.pz + oz0]], n,
        [ton(1.05), ton(1.05), ton(0.6), ton(0.6)], { surf: SURF.BASALT });
      b.quad4([[prev.px + ox0, prev.glub, prev.pz + oz0], [cur.px + ox1, cur.glub, cur.pz + oz1], [cur.px, y, cur.pz], [prev.px, y, prev.pz]], n,
        [ton(0.45), ton(0.45), [0, 0, 0], [0, 0, 0]], { surf: SURF.ABYSS });
    }
    prev = cur;
  }
}

/* Край карты обрывом (редактор: «обвести край» — обрыв; «Двор» — скала):
   больше половины клеток по краю — пропасть или обрыв. Тогда за краем не
   двор, а пустота внизу, и у краевых ям нет стенки наружу. */
export function krayObryvom(world) {
  if (world.level && world.level.skala) return true;
  let n = 0;
  let pit = 0;
  const see = (x, y) => {
    n += 1;
    const t = world.tiles[y * world.w + x];
    if (t === TILE.PIT || t === TILE.OBRYV) pit += 1;
  };
  for (let x = 0; x < world.w; x += 1) { see(x, 0); see(x, world.h - 1); }
  for (let y = 1; y < world.h - 1; y += 1) { see(0, y); see(world.w - 1, y); }
  return n > 0 && pit * 2 > n;
}

/*
 * ЛОДКА (деревня v2, пристань у старта — шлифовка 13.10): декор на воде,
 * клетки не меняет (вода остаётся водой, пройти нельзя). level.lodki —
 * [x, y, 'z' | 'v']: клетка кормы и вдоль чего лежит ('z' — по x, 'v' —
 * по y), длина две клетки. Корпус — тёмные доски чуть выше воды (вода рва
 * на −0.26), борта, две банки-сиденья. Проверено счётом вершин
 * (tests/derevnya2-start.mjs), в браузере глазами не смотрели.
 */
export function lodka(b, x, y, dir) {
  const vdolX = dir !== 'v';
  const [x0, z0, x1, z1] = vdolX ? [x + 0.1, y + 0.22, x + 1.9, y + 0.78] : [x + 0.22, y + 0.1, x + 0.78, y + 1.9];
  const wood = [0.32, 0.2, 0.1];
  const bort = wood.map((c) => c * 0.75);
  const h0 = -0.24;
  const h1 = -0.02;
  const t = 0.06;
  box(b, x0 + t, h0, z0 + t, x1 - t, h0 + 0.05, z1 - t, { color: wood, surf: SURF.WOOD });
  box(b, x0, h0, z0, x1, h1, z0 + t, { color: bort, surf: SURF.WOOD });
  box(b, x0, h0, z1 - t, x1, h1, z1, { color: bort, surf: SURF.WOOD });
  box(b, x0, h0, z0, x0 + t, h1, z1, { color: bort, surf: SURF.WOOD });
  box(b, x1 - t, h0, z0, x1, h1, z1, { color: bort, surf: SURF.WOOD });
  for (const k of [0.33, 0.66]) {
    if (vdolX) {
      const sx = x0 + (x1 - x0) * k;
      box(b, sx - 0.06, h1 - 0.06, z0, sx + 0.06, h1 - 0.02, z1, { color: wood, surf: SURF.WOOD });
    } else {
      const sz = z0 + (z1 - z0) * k;
      box(b, x0, h1 - 0.06, sz - 0.06, x1, h1 - 0.02, sz + 0.06, { color: wood, surf: SURF.WOOD });
    }
  }
}
