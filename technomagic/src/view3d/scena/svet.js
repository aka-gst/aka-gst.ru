/*
 * Сцена: тон огня — пожара (FIRE_TONE) и ламп «Башни» (LAMP_TONE), и
 * слияние пятен ламп максимумом (isRoundFan, mergePools).
 * Часть src/view3d/scene.js (разрезан 06.10); снаружи — через scene.js.
 */

import { T } from './obshchee.js';

/*
 * Тон пожара (отзыв 04.10, п.14). До 05.10: свет 1.8 на КАЖДУЮ клетку,
 * радиус 4.4, языки 0.42, искры 0.9. Числа «после» подобраны замером
 * засветки у горящего стога (pilot-vid/dym-v9.mjs), а не на глаз:
 * первый заход (свет 0.95, языки 0.36, угли пола как были) снял засветку
 * только с 29.8% до 22.7% пикселей, и кадр ЖАРА по коридору всё равно
 * был белым пятном. Второй: свет 0.45·√n и выше (1.2 кл., под ним пол
 * не выгорает), языки 0.22, угли пола ×0.55 (floor).
 */
/* 05.10: Сергей «огонь — чуток тусклее» — всё, кроме радиуса, на пятую часть ниже. */
export const FIRE_TONE = { light: 0.36, lightY: 1.2, range: 3.2, tongue: 0.18, crowd: 0.12, ember: 0.4, floor: 0.45 };

/*
 * ТОН ЛАМП «БАШНИ» (приёмка Глаз 05.10, кадры pilot-vid/v11) — беда та же,
 * что у пожара: НАКОПЛЕНИЕ. Пятна ламп клались на пол сложением, а три
 * фонаря двора — сторожка, двор, проход (радиусы 6.7, 4.5 и 6.7 клетки,
 * src/lestnica.js) — перекрываются: на полу между ними два-три пятна по
 * 0.5 поверх пола, свет фонарей точкой и свечение порога. Кадр двора на
 * компьютере — 3.6% поля в 255, сплошное белое 352×172 точки, плиток под
 * ним не видно. Правило при этом берёт у ламп МАКСИМУМ, а не сумму
 * (light.js, illumination): «двойной свет» врал — там видят так же, как у
 * одной лампы. Теперь пятна ламп сливаются максимумом (mergePools ниже),
 * а сила пятна и света точкой подобраны замером (pilot-vid/zamer-v12.mjs).
 *   pool         — пятно на полу, сложением поверх пола (было 0.5);
 *   light, range — свет фонаря точкой на стены и фигуры рядом (было 1.1, 2.2);
 *   glow         — ореол вокруг фонаря (было 0.22);
 *   step         — шаг сетки слитого пятна, клетки;
 *   merge        — false: поломка для проверок, пятна прежним сложением.
 */
/* 05.10, замер pilot-vid/zamer-v12.mjs (двор, герой на 24.5,20.5):
 *   было — сложение, 0.5 / 1.1 / 0.22: ≥235 у 3.1% поля (компьютер), белое
 *     324×165, пик 255, пятно/фон 2.93 (плитки в пятне не видно, разброс 0);
 *   только максимум, числа прежние: ≥235 у 0.67%, пик 249 — сумма была
 *     главной бедой, но и одно пятно 0.5 на светлом полу с порогом
 *     свечения (0.62) упиралось в белое;
 *   стало — максимум, 0.4 / 0.7 / 0.1: пик пятна 208 (компьютер) и 197
 *     (телефон), пятно/фон 2.17 и 2.02 (правило стелса — не меньше 1.8),
 *     разброс серого в пятне 2.3 против 1.1 вне света — плитка видна.
 *   2.7 раза пол — недостижимо при пике ≤ 215: фон пола ночью 87. */
export const LAMP_TONE = { pool: 0.4, light: 0.7, range: 2.2, glow: 0.1, step: 1 / 3, merge: true };

/* Пятно — круг из равных лучей (lightShape, 40 лучей от угла 0)? Луч
   прожектора (дуга) — нет: он рисуется прежним веером. */
export const isRoundFan = (rays) => Boolean(rays) && rays.length >= 8 && Math.abs(rays[0].a) < 1e-9
  && Math.abs(rays[1].a - (Math.PI * 2) / rays.length) < 1e-6;

/* Докуда достаёт пятно в сторону угла a: между соседними лучами — по прямой. */
function fanReach(rays, a) {
  const n = rays.length;
  let u = a / ((Math.PI * 2) / n);
  u -= Math.floor(u / n) * n;
  const i = Math.floor(u) % n, t = u - Math.floor(u);
  return rays[i].d + (rays[(i + 1) % n].d - rays[i].d) * t;
}

/*
 * Пятна ламп одним полем: в каждой точке сетки — НАИБОЛЬШАЯ освещённость
 * из пятен, которые туда достают (форма — лучи пятна, укороченные о стены,
 * как у правила). pools — из lightPools (vidimost.js, точки мира), lit(d, r)
 * — poolLit оттуда же, power — сила пятна (LAMP_TONE.pool). Ответ — тройки
 * (x, z, a) в клетках, по три на треугольник; пятна не кругом (дуга
 * прожектора) не сливаются — их отдаёт rest.
 */
export function mergePools(pools, lit, power, step = LAMP_TONE.step) {
  const round = pools.filter((p) => isRoundFan(p.rays));
  const rest = pools.filter((p) => !isRoundFan(p.rays));
  if (!round.length || !(power > 0)) return { tris: new Float32Array(0), rest, vertices: 0 };
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const p of round) {
    x0 = Math.min(x0, (p.x - p.r) / T); x1 = Math.max(x1, (p.x + p.r) / T);
    z0 = Math.min(z0, (p.y - p.r) / T); z1 = Math.max(z1, (p.y + p.r) / T);
  }
  x0 = Math.floor(x0 / step) * step; z0 = Math.floor(z0 / step) * step;
  const nx = Math.ceil((x1 - x0) / step) + 1, nz = Math.ceil((z1 - z0) / step) + 1;
  const val = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const px = (x0 + i * step) * T, pz = (z0 + j * step) * T;
      let best = 0;
      for (const p of round) {
        const dx = px - p.x, dz = pz - p.y;
        if (Math.abs(dx) >= p.r || Math.abs(dz) >= p.r) continue;
        const d = Math.hypot(dx, dz);
        if (d >= p.r || d > fanReach(p.rays, Math.atan2(dz, dx)) + 1e-6) continue;
        const v = lit(d, p.r);
        if (v > best) best = v;
      }
      val[j * nx + i] = best * power;
    }
  }
  const out = [];
  for (let j = 0; j + 1 < nz; j += 1) {
    for (let i = 0; i + 1 < nx; i += 1) {
      const a = val[j * nx + i], b = val[j * nx + i + 1], c = val[(j + 1) * nx + i + 1], d = val[(j + 1) * nx + i];
      if (Math.max(a, b, c, d) < 0.002) continue;
      const xa = x0 + i * step, xb = xa + step, za = z0 + j * step, zb = za + step;
      out.push(xa, za, a, xb, za, b, xb, zb, c, xa, za, a, xb, zb, c, xa, zb, d);
    }
  }
  return { tris: new Float32Array(out), rest, vertices: out.length / 3 };
}
