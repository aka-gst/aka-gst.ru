/*
 * Камера: прозрачные стены (бывший срез — cutSpec, cutAmount, cutLimit,
 * высота стены WALL_H) и перевод экран ↔ пол (groundAxes, worldToScreen,
 * screenToGround).
 * Часть src/view3d/camera.js (разрезан 06.10); снаружи — через camera.js.
 */

import * as M from '../math.js';

/* ---------------------------------------------------------
   ПРОЗРАЧНЫЕ СТЕНЫ (бывший срез)
   ---------------------------------------------------------
   До 06.10 стена между камерой и героем опускалась до пенька. Сергей,
   06.10 (п.3.4): «странно, всё-таки эти стенки опускаются… как в ультиме
   — прозрачно», и «если у стены что-то есть — я вообще так не вижу».
   Теперь та же стена становится призраком в полный рост (engine.js,
   GHOST): сквозь неё видно героя и то, что стоит у стены, а фонарь на
   ней остаётся на стене. Где — та же формула, что была у среза, в двух
   копиях: здесь (cutOne) и в вершинном шейдере (engine.js, cutAt);
   test-kamera.mjs сверяет их числа.

   Призрачна клетка, лежащая между точкой и камерой (вдоль взгляда
   впереди неё), в полосе ±radius по ширине экрана, и при этом такая
   близкая, что луч от ступней к камере над ней не проходит. Своя клетка
   (дверной проём) — всегда. Точек несколько: герой (полоса cut.radius) и
   до GHOST.reveal предметов рядом с ним (cut.reveal: [x, z, радиус],
   igra.js) — у предмета полоса уже.
   --------------------------------------------------------- */

export const WALL_H = 1.6;

export function cutSpec(hero, yaw, pitch) {
  const dir = [Math.sin(yaw), Math.cos(yaw)];
  return {
    center: [hero[0], 0, hero[1]],
    dir,
    /* Тангенс наклона: на сколько поднимается луч к камере на клетку. */
    depth: Math.tan(pitch),
    /* Полоса по ширине экрана, где стена призрачна целиком, и мягкий край
       за ней. Шире прежнего среза (1.15): круг прозрачности UO, а не щель. */
    radius: 1.5,
    soft: 0.6,
    /* Высота пенька — только для наведения (cutLimit): сквозь призрак
       указатель попадает в пол за ним. */
    low: 0.3,
    /* Полуширина клетки вдоль взгляда: у диагонального ракурса угол
       клетки ближе к камере, чем середина её стороны. */
    extent: (Math.abs(dir[0]) + Math.abs(dir[1])) / 2,
    /* Предметы у героя: [x, z, радиус] (igra.js, revealPoints). */
    reveal: [],
    on: true,
  };
}

const smooth = (a, b, x) => { const t = M.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/* Доля призрака клетки с якорем (ax, az) для одной точки (cx, cz). */
function cutOne(cut, cx, cz, radius, ax, az) {
  const rx = ax - cx, rz = az - cz;
  const along = rx * cut.dir[0] + rz * cut.dir[1];
  const side = Math.abs(rx * cut.dir[1] - rz * cut.dir[0]);
  const dist = Math.hypot(rx, rz);
  const lateral = 1 - smooth(radius, radius + cut.soft, side);
  const front = Math.max(smooth(-0.15, 0.3, along), 1 - smooth(0.6, 0.9, dist));
  /* Высота, которую позволяет луч от ступней: над дальним краем клетки. */
  const allowed = (along - cut.extent) * cut.depth + 0.12;
  const need = 1 - smooth(WALL_H - 0.25, WALL_H + 0.35, allowed);
  return lateral * front * need;
}

/* Доля призрака клетки с якорем (ax, az): 0 — стена как стена, 1 — призрак. */
export function cutAmount(cut, ax, az) {
  if (!cut || !cut.on) return 0;
  let k = cutOne(cut, cut.center[0], cut.center[2], cut.radius, ax, az);
  for (const r of cut.reveal || []) if (r && r[2] > 0) k = Math.max(k, cutOne(cut, r[0], r[1], r[2], ax, az));
  return k;
}

/* Высота, до которой опущена клетка. */
export function cutLimit(cut, ax, az) {
  const k = cutAmount(cut, ax, az);
  return k <= 0 ? 10 : M.lerp(WALL_H + 0.02, cut.low, k);
}

/* ---------------------------------------------------------
   ЭКРАН ↔ ПОЛ
   --------------------------------------------------------- */

/*
 * Экранное направление «вверх» и «вправо» на полу: WASD ходят по экрану,
 * а не по сторонам света — иначе после поворота камеры W ведёт вбок.
 * Возвращает векторы в клетках мира (x, y мира = x, z сцены).
 */
export function groundAxes(yaw) {
  const up = [-Math.sin(yaw), -Math.cos(yaw)];
  const right = [Math.cos(yaw), -Math.sin(yaw)];
  return { up, right };
}

/* Точка мира → точка экрана в CSS-пикселях (то, что видит палец). */
export function worldToScreen(spec, p) {
  const v = M.transform(spec.viewProj, [p[0], p[1], p[2], 1]);
  const nx = v[0] / v[3], ny = v[1] / v[3];
  return { x: (nx * 0.5 + 0.5) * spec.cssWidth, y: (0.5 - ny * 0.5) * spec.cssHeight, depth: v[3] };
}

/*
 * Точка экрана (CSS-пиксели от левого верхнего угла холста) → точка на
 * полу (y = 0) в клетках и клетка под ней. Для прицела и наведения:
 * считается обращением той же матрицы, которой рисуется кадр, поэтому
 * верна при любом повороте, приближении и перспективе. Возвращает null,
 * если луч пол не пересекает.
 */
export function screenToGround(spec, cssX, cssY, height = 0) {
  const inv = spec.invViewProj || (spec.invViewProj = M.invert(spec.viewProj));
  if (!inv) return null;
  const nx = (cssX / spec.cssWidth) * 2 - 1;
  const ny = 1 - (cssY / spec.cssHeight) * 2;
  const a = M.transform(inv, [nx, ny, -1, 1]);
  const b = M.transform(inv, [nx, ny, 1, 1]);
  const p0 = [a[0] / a[3], a[1] / a[3], a[2] / a[3]];
  const p1 = [b[0] / b[3], b[1] / b[3], b[2] / b[3]];
  const dy = p1[1] - p0[1];
  if (Math.abs(dy) < 1e-9) return null;
  const t = (height - p0[1]) / dy;
  const x = p0[0] + (p1[0] - p0[0]) * t;
  const z = p0[2] + (p1[2] - p0[2]) * t;
  return { x, z, tx: Math.floor(x), ty: Math.floor(z) };
}
