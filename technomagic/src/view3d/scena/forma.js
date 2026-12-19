/*
 * ФОРМА ВМЕСТО КВАДРАТИКОВ (16.12, Сергей: «не просто по наставленной
 * квадратике. Внешний вид нужно получше сделать»). Только вид: клетки,
 * проходимость и правила не меняются — всё здесь ниже колена героя или
 * под водой.
 *
 * Что взято у образцов:
 *   Death's Door — земля не плоская плитка: бугры и низины, тёмные
 *     ложбины, свет ложится пятнами; берег — каменный откос, а не борт;
 *   Tunic — дорожка «протоптана»: край размыт в траву, без шва по клетке;
 *   Zelda: A Link Between Worlds — у каждой двери крыльцо со ступенью,
 *     дом читается входом с любой высоты камеры.
 *
 * Включено по умолчанию; ?forma=0 — прежний вид, для кадров «до».
 */

import { TILE } from '../../level.js';
import * as M from '../math.js';
import { SURF } from '../engine.js';
import { at, box, SPHERE, tileAt } from './obshchee.js';

export const FORMA = !(typeof location !== 'undefined' && /[?&]forma=0\b/.test(location.search || ''));

/* Плавный шум на крупной сетке (шаг 4 клетки) — бугры, а не рябь. */
function shum(x, z, shag = 4, sol = 0) {
  const gx = x / shag, gz = z / shag;
  const x0 = Math.floor(gx), z0 = Math.floor(gz), fx = gx - x0, fz = gz - z0;
  const s = (t) => t * t * (3 - 2 * t);
  const v = (a, c) => M.hash2(a * 31 + sol, c * 17 + sol * 3);
  const a = v(x0, z0) + (v(x0 + 1, z0) - v(x0, z0)) * s(fx);
  const c = v(x0, z0 + 1) + (v(x0 + 1, z0 + 1) - v(x0, z0 + 1)) * s(fx);
  return a + (c - a) * s(fz);
}

const TRAVA_IZ = (t) => t === TILE.TRAVA;
const DOROGA_IZ = (t) => t === TILE.DOROGA;

/* Доля дороги у угла клетки (четыре клетки вокруг вершины). */
function dolyaDorogi(world, cx, cz) {
  let n = 0;
  for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) if (DOROGA_IZ(tileAt(world, cx + dx, cz + dz))) n += 1;
  return n / 4;
}

/* Бугор у вершины — только если все четыре клетки вокруг трава: вещи,
   дороги, двери и берег остаются ровно на нуле. */
function vysotaBugra(world, cx, cz) {
  for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) if (!TRAVA_IZ(tileAt(world, cx + dx, cz + dz))) return 0;
  return Math.max(0, shum(cx, cz, 5, 7) - 0.35) * 0.18;
}

const TRAVA = (v, ten) => [(0.09 + v * 0.05) * ten, (0.2 + v * 0.1) * ten, (0.07 + v * 0.03) * ten];
const ZEMLYA = (v) => [0.27 + v * 0.05, 0.22 + v * 0.04, 0.15 + v * 0.03];
const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);

/*
 * Пол травы и дороги одним швом: цвет угла — смесь по доле дороги вокруг
 * вершины, так край тропы размыт в траву (Tunic), а трава лежит буграми
 * и ложбинами — низины темнее (Death's Door). Возвращает false, если
 * клетка не трава и не дорога.
 */
export function polFormoy(b, world, tx, ty, t) {
  if (!TRAVA_IZ(t) && !DOROGA_IZ(t)) return false;
  const ugol = (cx, cz) => {
    const v = M.hash2(cx * 7 + 3, cz * 13 + 1);
    const y = vysotaBugra(world, cx, cz);
    /* Ложбина темнее, бугор светлее; крупные пятна — свет сквозь кроны. */
    const ten = 0.78 + shum(cx, cz, 6, 2) * 0.32 + y * 0.9;
    const d = dolyaDorogi(world, cx, cz);
    /* Край тропы не по линейке: шум сдвигает границу травы. */
    const k = Math.min(1, Math.max(0, d * 1.25 - 0.12 + (shum(cx, cz, 2, 5) - 0.5) * 0.35));
    return { y, c: mix(TRAVA(v, ten), ZEMLYA(v).map((x) => x * (0.88 + ten * 0.12)), k) };
  };
  const P = [[tx, ty], [tx, ty + 1], [tx + 1, ty + 1], [tx + 1, ty]].map(([x, z]) => ({ x, z, ...ugol(x, z) }));
  /* Две треугольника по диагонали; нормаль — общая вверх (наклон мал,
     свет по склону даёт тон угла). */
  const tri = [P[0], P[1], P[2], P[3]];
  b.quad4(tri.map((p) => [p.x, p.y, p.z]), [0, 1, 0], tri.map((p) => p.c),
    { surf: DOROGA_IZ(t) ? SURF.MUD : SURF.YARD, anchor: [tx + 0.5, ty + 0.5] });
  /* Травинки — на высоте бугра. */
  if (TRAVA_IZ(t)) {
    const h = M.hash2(tx * 3 + 11, ty * 5 + 7);
    if (h > 0.5) {
      const x = tx + 0.2 + h * 0.6, z = ty + 0.25 + M.hash2(tx, ty * 3) * 0.5;
      const y0 = (P[0].y + P[1].y + P[2].y + P[3].y) / 4;
      const low = [0.12, 0.26, 0.08], tip = [0.25, 0.45, 0.15];
      for (let i = 0; i < 3; i += 1) {
        const a = h * 9 + i * 2.1, dx = Math.cos(a) * 0.035, dz = Math.sin(a) * 0.035;
        const bx = x + (i - 1) * 0.06, lean = (i - 1) * 0.04;
        b.quad4([[bx - dx, y0, z - dz], [bx + dx, y0, z + dz], [bx + lean, y0 + 0.17, z], [bx + lean, y0 + 0.17, z]], [dz, 0, -dx],
          [low, low, tip, tip], { surf: SURF.STRAW });
      }
    }
    /* Камень в траве — редко, у бугров (Death's Door: рельеф держат камни). */
    const k = M.hash2(tx * 13 + 5, ty * 11 + 9);
    if (k > 0.93 && P[0].y > 0.02) kamen(b, tx + 0.3 + k * 0.4, P[0].y, ty + 0.35 + M.hash2(ty, tx) * 0.3, k, 0.22);
  }
  return true;
}

/* Камень: сплюснутый неровный шар, серо-мшистый. */
export function kamen(b, x, y, z, h, r = 0.2) {
  const geo = SPHERE.slice();
  for (let i = 0; i < geo.length; i += 6) {
    const k = 0.8 + 0.4 * M.hash2(Math.round(geo[i] * 10) + Math.round(h * 90), Math.round(geo[i + 2] * 10) + Math.round(geo[i + 1] * 10) * 7);
    geo[i] *= k; geo[i + 1] *= k; geo[i + 2] *= k;
  }
  const mokh = h > 0.5 ? 0.04 : 0;
  b.add(geo, at(x, y + r * 0.25, z, h * 7, r * (1 + h * 0.4), r * 0.62, r), { color: [0.27, 0.27 + mokh, 0.25], surf: SURF.SLAB });
}

/*
 * Берег реки откосом: от кромки травы вниз под воду на треть клетки —
 * земля темнеет к воде, по откосу лежат камни. Вместо кирпичного борта
 * и светлой линейки кромки, которые читались краем плитки.
 */
export function beregOtkosom(b, a, e, n, top, y, tx, ty) {
  const w = 0.34;
  const ox = n[0] * w, oz = n[2] * w;
  const zemlya = [0.2, 0.16, 0.11], mokro = [0.08, 0.08, 0.08];
  /* Нормаль откоса: наружу из воды, вверх. */
  const nn = M.normalize([n[0], 1.2, n[2]]);
  b.quad4([[a[0], top + 0.004, a[1]], [e[0], top + 0.004, e[1]], [e[0] + ox, y - 0.06, e[1] + oz], [a[0] + ox, y - 0.06, a[1] + oz]], nn,
    [zemlya, zemlya, mokro, mokro], { surf: SURF.MUD });
  /* Камни по откосу: 0–2 на ребро, по хешу клетки. */
  const sol = M.hash2(tx * 19 + (a[0] + e[0]) * 3, ty * 23 + (a[1] + e[1]) * 5);
  const n2 = sol > 0.7 ? 2 : sol > 0.3 ? 1 : 0;
  for (let i = 0; i < n2; i += 1) {
    const t = 0.2 + ((sol * 7 + i * 0.43) % 0.6);
    const x = a[0] + (e[0] - a[0]) * t + ox * 0.45, z = a[1] + (e[1] - a[1]) * t + oz * 0.45;
    kamen(b, x, (top + y) * 0.5 - 0.06, z, (sol * 3 + i * 0.37) % 1, 0.13 + ((sol * 11) % 1) * 0.1);
  }
}

/*
 * Крыльцо у двери сруба (Zelda: ALBW): настил с одной ступенью на
 * наружной клетке. Наружу — туда, где трава или дорога. Высота 0,1 —
 * ниже колена, ходьбе не мешает.
 */
export function kryltso(b, world, tx, ty) {
  const t = tileAt(world, tx, ty);
  if (t !== TILE.DOOR) return;
  /* Дверь в бревенчатой стене: хотя бы один сосед — бревно. */
  const sos = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  if (!sos.some(([dx, dy]) => tileAt(world, tx + dx, ty + dy) === TILE.LOG)) return;
  const nar = sos.find(([dx, dy]) => {
    const s = tileAt(world, tx + dx, ty + dy);
    return TRAVA_IZ(s) || DOROGA_IZ(s);
  });
  if (!nar) return;
  const [dx, dy] = nar;
  const doska = [0.36, 0.25, 0.15], torec = [0.24, 0.16, 0.09];
  /* Настил вплотную к двери, 0,45 клетки наружу. */
  const shir = 0.5, gl = 0.24;
  const px = tx + 0.5 + dx * (0.5 + gl), pz = ty + 0.5 + dy * (0.5 + gl);
  const [hx, hz] = dx ? [gl, shir] : [shir, gl];
  box(b, px - hx, 0, pz - hz, px + hx, 0.11, pz + hz, { color: torec, surf: SURF.WOOD }, { color: doska, surf: SURF.WOOD });
  /* Ступень ниже и дальше. */
  const sx = tx + 0.5 + dx * (0.5 + gl * 2 + 0.09), sz = ty + 0.5 + dy * (0.5 + gl * 2 + 0.09);
  const [sx2, sz2] = dx ? [0.09, shir * 0.8] : [shir * 0.8, 0.09];
  box(b, sx - sx2, 0, sz - sz2, sx + sx2, 0.055, sz + sz2, { color: torec, surf: SURF.WOOD }, { color: doska.map((c) => c * 0.9), surf: SURF.WOOD });
  /* Столбики навеса по краям настила. */
  for (const s of [-1, 1]) {
    const qx = px + (dx ? dx * gl * 0.8 : s * shir * 0.92), qz = pz + (dy ? dy * gl * 0.8 : s * shir * 0.92);
    box(b, qx - 0.035, 0.11, qz - 0.035, qx + 0.035, 1.25, qz + 0.035, { color: torec, surf: SURF.WOOD });
  }
  /* Козырёк навеса: от стены до столбиков, с выносом. */
  const vx0 = Math.min(tx + 0.5 + dx * 0.5, px + dx * (gl + 0.08)), vx1 = Math.max(tx + 0.5 + dx * 0.5, px + dx * (gl + 0.08));
  const vz0 = Math.min(ty + 0.5 + dy * 0.5, pz + dy * (gl + 0.08)), vz1 = Math.max(ty + 0.5 + dy * 0.5, pz + dy * (gl + 0.08));
  const [kx, kz] = dx ? [0, shir + 0.1] : [shir + 0.1, 0];
  box(b, (dx ? vx0 : px - kx), 1.25, (dy ? vz0 : pz - kz), (dx ? vx1 : px + kx), 1.31, (dy ? vz1 : pz + kz),
    { color: torec, surf: SURF.WOOD }, { color: [0.3, 0.24, 0.18], surf: SURF.ROOF });
}
