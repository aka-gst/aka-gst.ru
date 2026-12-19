/*
 * Движок: основа — сколько огней (MAX_LIGHTS), формат запечённой вершины
 * (STRIDE), номера поверхностей (SURF), узел сцены (Node), процедурные
 * фигуры (Geo) и печь, собирающая вершины в один буфер (Builder).
 * Часть src/view3d/engine.js (разрезан 06.10); снаружи — через engine.js.
 */

import * as M from '../math.js';

export const MAX_LIGHTS = 12;
export const STRIDE = 15;

/* Номера поверхностей: шейдер дорисовывает фактуру по ним. Нумерация
   общая для печи и шейдера — менять номер значит менять в обоих. */
export const SURF = {
  PLAIN: 0,
  YARD: 1,     /* двор: утоптанная земля и трава пятнами */
  SLAB: 2,     /* плиты внутри здания */
  BRICK: 3,    /* бока стены: кладка */
  CAP: 4,      /* верх стены */
  WOOD: 5,
  RUG: 6,
  METAL: 7,
  STRAW: 8,
  SHADOW: 9,   /* пятно тени: без света, только альфа */
  WATER: 10,
  FIRE: 11,
  ICE: 12,
  MUD: 13,
  SKIN: 14,    /* фигуры: подсветка по краю, чтобы читались на тёмном */
  /* С 03.10 — клетки «Башни» и масса стен. */
  MOAT: 15,    /* ров: глубокая вода, поверхность живая */
  ABYSS: 16,   /* пропасть: стенки уходят в черноту, дна нет */
  ROOF: 17,    /* внутренняя масса стен: тёмная плоская «крыша» */
  BASALT: 18,  /* ров, застывший камнем после лавы */
  SOOT: 19,    /* нанос сажи */
};

export class Node {
  constructor(geometry = null, material = {}) {
    this.geometry = geometry;
    this.material = { color: [1, 1, 1], emissive: 0, alpha: 1, unlit: 0, additive: false, ...material };
    this.position = [0, 0, 0];
    this.rotation = [0, 0, 0];
    this.scale = [1, 1, 1];
    this.children = [];
    this.visible = true;
    this.world = M.identity();
  }
  add(n) { this.children.push(n); return n; }
  set(x, y, z) { this.position = [x, y, z]; return this; }
  size(x, y = x, z = x) { this.scale = [x, y, z]; return this; }
  turn(x, y, z) { this.rotation = [x, y, z]; return this; }
}

/* ---------------------------------------------------------
   ФИГУРЫ — как у Vanta: массивы (положение, нормаль) по 6 чисел.
   --------------------------------------------------------- */

function tri(out, a, b, c, na, nb = na, nc = na) { out.push(...a, ...na, ...b, ...nb, ...c, ...nc); }
function face(out, a, b, c) {
  const n = M.normalize(M.cross(b.map((v, i) => v - a[i]), c.map((v, i) => v - a[i])));
  tri(out, a, b, c, n);
}

export const Geo = {
  cube() {
    const o = [];
    const faces = [
      [[0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5], [0.5, -0.5, 0.5], [1, 0, 0]],
      [[-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5], [-0.5, -0.5, -0.5], [-1, 0, 0]],
      [[-0.5, 0.5, -0.5], [-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [0, 1, 0]],
      [[-0.5, -0.5, 0.5], [-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [0, -1, 0]],
      [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5], [0, 0, 1]],
      [[0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5], [0, 0, -1]],
    ];
    for (const [a, b, c, d, n] of faces) { tri(o, a, b, c, n); tri(o, a, c, d, n); }
    return o;
  },
  cylinder(top = 1, bottom = 1, height = 1, segments = 16, caps = true) {
    const o = [];
    for (let i = 0; i < segments; i += 1) {
      const a = i / segments * Math.PI * 2, b = (i + 1) / segments * Math.PI * 2;
      const A = [Math.sin(a) * bottom, -height / 2, Math.cos(a) * bottom], B = [Math.sin(b) * bottom, -height / 2, Math.cos(b) * bottom];
      const C = [Math.sin(b) * top, height / 2, Math.cos(b) * top], D = [Math.sin(a) * top, height / 2, Math.cos(a) * top];
      const na = M.normalize([Math.sin(a), (bottom - top) / height, Math.cos(a)]);
      const nb = M.normalize([Math.sin(b), (bottom - top) / height, Math.cos(b)]);
      tri(o, A, B, C, na, nb, nb); tri(o, A, C, D, na, nb, na);
      if (caps && top > 0) tri(o, [0, height / 2, 0], D, C, [0, 1, 0]);
      if (caps && bottom > 0) tri(o, [0, -height / 2, 0], B, A, [0, -1, 0]);
    }
    return o;
  },
  sphere(radius = 1, rings = 8, segments = 12) {
    const o = [];
    const p = (i, j) => {
      const a = i / rings * Math.PI, b = j / segments * Math.PI * 2;
      return [Math.sin(a) * Math.sin(b) * radius, Math.cos(a) * radius, Math.sin(a) * Math.cos(b) * radius];
    };
    for (let i = 0; i < rings; i += 1) {
      for (let j = 0; j < segments; j += 1) {
        const a = p(i, j), b = p(i + 1, j), c = p(i + 1, j + 1), d = p(i, j + 1);
        tri(o, a, b, c, M.normalize(a), M.normalize(b), M.normalize(c));
        tri(o, a, c, d, M.normalize(a), M.normalize(c), M.normalize(d));
      }
    }
    return o;
  },
  ring(inner = 0.95, outer = 1, arc = Math.PI * 2, segments = 48) {
    const o = [];
    for (let i = 0; i < segments; i += 1) {
      const a = i / segments * arc, b = (i + 1) / segments * arc;
      const p = (r, t) => [Math.sin(t) * r, 0, Math.cos(t) * r];
      tri(o, p(inner, a), p(outer, a), p(outer, b), [0, 1, 0]);
      tri(o, p(inner, a), p(outer, b), p(inner, b), [0, 1, 0]);
    }
    return o;
  },
  torus(radius = 1, tube = 0.04, segments = 32, sides = 6) {
    const o = [];
    const p = (i, j) => {
      const a = i / segments * Math.PI * 2, b = j / sides * Math.PI * 2;
      return [Math.sin(a) * (radius + Math.cos(b) * tube), Math.sin(b) * tube, Math.cos(a) * (radius + Math.cos(b) * tube)];
    };
    for (let i = 0; i < segments; i += 1) {
      for (let j = 0; j < sides; j += 1) {
        const a = p(i, j), b = p(i + 1, j), c = p(i + 1, j + 1), d = p(i, j + 1);
        face(o, a, c, b); face(o, a, d, c);
      }
    }
    return o;
  },
  shard() {
    const o = [], a = [0, 1, 0], b = [-0.5, 0, 0.3], c = [0.5, 0, 0.3], d = [0, 0, -0.45], e = [0, -1, 0];
    face(o, a, b, c); face(o, a, c, d); face(o, a, d, b); face(o, e, c, b); face(o, e, d, c); face(o, e, b, d);
    return o;
  },
  /* Плоский квадрат 1×1 в плоскости XZ, лицом вверх. */
  quad() {
    const o = [];
    tri(o, [-0.5, 0, -0.5], [-0.5, 0, 0.5], [0.5, 0, 0.5], [0, 1, 0]);
    tri(o, [-0.5, 0, -0.5], [0.5, 0, 0.5], [0.5, 0, -0.5], [0, 1, 0]);
    return o;
  },
};

/* ---------------------------------------------------------
   ПЕЧЬ: собирает вершины полного формата в один массив.
   --------------------------------------------------------- */

export class Builder {
  constructor() { this.data = []; }

  /*
   * geo — массив фигуры (по 6 чисел), m — матрица. opts:
   *   color, emissive, surf, alpha, cut (0/1), anchor [x,z],
   *   shade(p, n) → множитель цвета в вершине (для затенения у пола).
   */
  add(geo, m, opts = {}) {
    const color = opts.color || [1, 1, 1];
    const emissive = opts.emissive || 0, surf = opts.surf || 0, cut = opts.cut || 0;
    const alpha = opts.alpha ?? 1, anchor = opts.anchor || [0, 0], shade = opts.shade;
    const d = this.data;
    for (let i = 0; i < geo.length; i += 6) {
      const p = M.transform(m, [geo[i], geo[i + 1], geo[i + 2]]);
      const n = M.normalize(M.transform(m, [geo[i + 3], geo[i + 4], geo[i + 5], 0]).slice(0, 3));
      const k = shade ? shade(p, n) : 1;
      d.push(p[0], p[1], p[2], n[0], n[1], n[2], color[0] * k, color[1] * k, color[2] * k, emissive, surf, cut, alpha, anchor[0], anchor[1]);
    }
    return this;
  }

  /* Пол: четыре угла со своими цветами — так ложится затенение у стен. */
  floorQuad(x, z, y, corners, opts = {}) {
    const surf = opts.surf || 0, emissive = opts.emissive || 0, alpha = opts.alpha ?? 1;
    const P = [[x, y, z], [x, y, z + 1], [x + 1, y, z + 1], [x + 1, y, z]];
    const order = [0, 1, 2, 0, 2, 3];
    for (const i of order) {
      const c = corners[i];
      this.data.push(P[i][0], P[i][1], P[i][2], 0, 1, 0, c[0], c[1], c[2], emissive, surf, 0, alpha, x + 0.5, z + 0.5);
    }
    return this;
  }

  /*
   * Произвольный четырёхугольник: четыре точки по кругу, у каждой свой
   * цвет и своя прозрачность. Нужен откосам рва и стенкам пропасти —
   * их цвет темнеет книзу, и это градиент по вершинам, а не фактура.
   */
  quad4(points, normal, colors, opts = {}) {
    const surf = opts.surf || 0, emissive = opts.emissive || 0, cut = opts.cut || 0;
    const alphas = opts.alphas || [1, 1, 1, 1], anchor = opts.anchor || [0, 0];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const p = points[i], c = colors[i];
      this.data.push(p[0], p[1], p[2], normal[0], normal[1], normal[2], c[0], c[1], c[2], emissive, surf, cut, alphas[i], anchor[0], anchor[1]);
    }
    return this;
  }

  get count() { return this.data.length / STRIDE; }
}
