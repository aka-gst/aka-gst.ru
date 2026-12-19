/*
 * Движок: Renderer — холст и программы WebGL, текстуры, буферы фигур и
 * запечённых слоёв, цели кадра, выбор огней. Методы самого кадра (render
 * и всё, что он зовёт) — в ./kadr.js и ставятся в прототип ниже.
 * Часть src/view3d/engine.js (разрезан 06.10); снаружи — через engine.js.
 */

import * as M from '../math.js';
import { MAX_LIGHTS, STRIDE, SURF, Node, Geo, Builder } from './osnova.js';
import { VS, FS, SKIN_BONES, SKIN_STRIDE, SKINVS, QUADVS, BLURFS, POSTFS, POINTVS, POINTFS } from './sheydery.js';
import { KadrMethods } from './kadr.js';

/* ---------------------------------------------------------
   ОТРИСОВКА
   --------------------------------------------------------- */

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false })
      || canvas.getContext('experimental-webgl');
    if (!gl) throw new Error('WebGL недоступен. Включи аппаратное ускорение в браузере и открой страницу снова.');
    this.program = this.makeProgram(VS, FS);
    this.blurProgram = this.makeProgram(QUADVS, BLURFS);
    this.postProgram = this.makeProgram(QUADVS, POSTFS);
    this.pointProgram = this.makeProgram(POINTVS, POINTFS);
    this.geometries = new Map();
    this.scene = new Node();
    this.statics = [];       /* запечённые буферы: { key, transparent, additive } */
    this.fog = [0.045, 0.062, 0.1];  /* 08.12: синяя мгла, не чернота (дымка по глубине) */
    /* Ночь, но не чернота: небо холодное и светлее земли, луна сбоку —
       она и даёт стенам объём, когда рядом нет ни одного огня. */
    this.sky = [0.25, 0.28, 0.42];
    this.ground = [0.1, 0.09, 0.12];
    this.moonDir = M.normalize([-0.5, 0.75, 0.3]);
    this.moonColor = [0.46, 0.52, 0.72];
    /* Яркость травы двора (множитель): у пилота 1; игра на ночном этаже
       поднимает её вместе с полом (igra.js, nightFor) — иначе пятна травы
       оставались чёрными на посветлевшей земле. */
    this.grass = 1;
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.pointBuffer = gl.createBuffer();
    this.targets = [];
    this.width = 0; this.height = 0;
    this.stats = { calls: 0, triangles: 0, lights: 0 };
    this.lightPos = new Float32Array(MAX_LIGHTS * 4);
    this.lightCol = new Float32Array(MAX_LIGHTS * 4);
    this.cut = { center: [0, 0, 0], dir: [0, 1], depth: 2, radius: 2.2, soft: 0.75, extent: 0.5, low: 0.28, on: false };

    for (const [name, geo] of Object.entries({
      cube: Geo.cube(), cylinder: Geo.cylinder(1, 1, 1, 12), cone: Geo.cylinder(0, 1, 1, 12), taper: Geo.cylinder(0.62, 1, 1, 10),
      sphere: Geo.sphere(1, 8, 12), ring: Geo.ring(0.82, 1), disc: Geo.ring(0, 1, Math.PI * 2, 24), torus: Geo.torus(1, 0.08, 24, 6),
      shard: Geo.shard(), quad: Geo.quad(),
    })) {
      this.register(name, new Builder().add(geo, M.identity()).data);
    }
    this.register('blob', blobGeometry());
    /* Белая точка 1×1 — картинка по умолчанию: у сэмплера всегда есть что читать. */
    this.white = this.createTexture(null);
    this.skinGeometries = new Map();
    this.skinProgram = null;
    this.skinError = null;
  }

  /*
   * Картинка модели → текстура. Сторона степени двойки — с мипами и
   * повтором (стена Kenney тянется по клетке, рисунок повторяется), иначе
   * WebGL 1 повтора не умеет — край прижимается. source = null — белая точка.
   */
  createTexture(source) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (!source) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      return t;
    }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    const w = source.width, h = source.height;
    const pot = (w & (w - 1)) === 0 && (h & (h - 1)) === 0;
    if (pot) {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, pot ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    return t;
  }

  /*
   * Программа персонажей — по первому требованию и под try: не собралась
   * (старый телефон, мало униформ) — skinError, и modeli.js рисует фигуры
   * прежними, процедурными. Мир без неё не ломается.
   */
  skinReady() {
    if (this.skinProgram) return true;
    if (this.skinError) return false;
    try {
      const need = SKIN_BONES * 4 + 8;
      const have = this.gl.getParameter(this.gl.MAX_VERTEX_UNIFORM_VECTORS);
      if (have < need) throw new Error(`униформ ${have}, нужно ${need}`);
      this.skinProgram = this.makeProgram(SKINVS, FS);
      return true;
    } catch (error) {
      this.skinError = error.message;
      return false;
    }
  }

  /* prepared — из gltf.js prepareSkinned: один буфер вершин и один индексов. */
  registerSkinned(name, k) {
    const gl = this.gl, n = k.vertices, data = new Float32Array(n * SKIN_STRIDE);
    /* Перекраска (modeli.js, repaint) регистрирует ту же модель заново: прежние буферы — прочь. */
    const old = this.skinGeometries.get(name);
    if (old) { gl.deleteBuffer(old.vbuf); gl.deleteBuffer(old.ibuf); }
    for (let i = 0; i < n; i += 1) {
      const o = i * SKIN_STRIDE;
      data.set(k.pos.subarray(i * 3, i * 3 + 3), o);
      data.set(k.nrm.subarray(i * 3, i * 3 + 3), o + 3);
      data.set(k.col.subarray(i * 3, i * 3 + 3), o + 6);
      data.set(k.joints.subarray(i * 4, i * 4 + 4), o + 9);
      data.set(k.weights.subarray(i * 4, i * 4 + 4), o + 13);
      /* Свечение части тела (modeli.js, KRASKI: метка класса) — 0, если краски нет. */
      data[o + 17] = k.glow ? k.glow[i] : 0;
    }
    const vbuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbuf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const ibuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibuf);
    if (k.index instanceof Uint32Array && !gl.getExtension('OES_element_index_uint')) throw new Error('индексы 32 бита не поддерживаются');
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, k.index, gl.STATIC_DRAW);
    this.skinGeometries.set(name, { vbuf, ibuf, count: k.index.length, type: k.index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT });
  }

  makeProgram(vs, fs) {
    const gl = this.gl;
    const compile = (type, source) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('Шейдер: ' + gl.getShaderInfoLog(s));
      return s;
    };
    const v = compile(gl.VERTEX_SHADER, vs), f = compile(gl.FRAGMENT_SHADER, fs), p = gl.createProgram();
    gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Программа: ' + gl.getProgramInfoLog(p));
    gl.deleteShader(v); gl.deleteShader(f);
    return { p, u: {}, a: {} };
  }
  loc(p, name) { if (!(name in p.u)) p.u[name] = this.gl.getUniformLocation(p.p, name); return p.u[name]; }
  attr(p, name) { if (!(name in p.a)) p.a[name] = this.gl.getAttribLocation(p.p, name); return p.a[name]; }

  /* opts.stride — 15 (обычный) или 17 (с картинкой: + u, v); opts.texture — её текстура. */
  register(name, data, opts = {}) {
    const gl = this.gl;
    const old = this.geometries.get(name);
    const b = old ? old.buffer : gl.createBuffer();
    const stride = opts.stride || STRIDE;
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data instanceof Float32Array ? data : new Float32Array(data), gl.STATIC_DRAW);
    this.geometries.set(name, { buffer: b, count: data.length / stride, stride, texture: opts.texture || null });
  }

  /* Запечённый слой: один буфер, один вызов. */
  setStatic(key, data, options = {}) {
    this.register(key, data, { stride: options.stride, texture: options.texture });
    const existing = this.statics.find((s) => s.key === key);
    /* bounds — рамка куска [x0, y0, z0, x1, y1, z1] (igra/kuski.js): кадр не рисует то, что за экраном. */
    const entry = { key, transparent: Boolean(options.transparent || options.shadow), additive: Boolean(options.additive), shadow: Boolean(options.shadow), bounds: options.bounds || null };
    if (existing) Object.assign(existing, entry); else this.statics.push(entry);
  }

  target(w, h, depth) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    let r = null;
    if (depth) {
      r = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, r);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_STENCIL, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, r);
    }
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Не удалось создать буфер изображения WebGL.');
    return { texture: t, fbo: f, depth: r, w, h };
  }

  /* Размер задаётся явно: в скрытой вкладке спросить его не у кого. */
  resize(cssW, cssH, dpr = 1) {
    const gl = this.gl;
    const scale = Math.min(2, dpr);
    let width = Math.round(cssW * scale), height = Math.round(cssH * scale);
    const cap = 2400;
    if (Math.max(width, height) > cap) { const k = cap / Math.max(width, height); width = Math.round(width * k); height = Math.round(height * k); }
    if (width === this.width && height === this.height) return;
    this.width = width; this.height = height;
    this.canvas.width = width; this.canvas.height = height;
    for (const t of this.targets) { gl.deleteTexture(t.texture); gl.deleteFramebuffer(t.fbo); if (t.depth) gl.deleteRenderbuffer(t.depth); }
    const bw = Math.max(64, Math.floor(width / 4)), bh = Math.max(64, Math.floor(height / 4));
    this.targets = [this.target(width, height, true), this.target(bw, bh, false), this.target(bw, bh, false)];
  }

  project(p) {
    const v = M.transform(this.viewProjection, p);
    return { x: (v[0] / v[3] * 0.5 + 0.5), y: (-0.5 * v[1] / v[3] + 0.5), depth: v[3] };
  }

  /* Ближайшие к точке взгляда — с поправкой на радиус: крупный дальний
     пожар важнее мелкой ближней свечи у края кадра. */
  pickLights(lights, focus) {
    const scored = lights.map((l) => ({ l, s: Math.hypot(l.pos[0] - focus[0], l.pos[2] - focus[2]) - l.range * 0.6 }));
    scored.sort((a, b) => a.s - b.s);
    this.lightPos.fill(0); this.lightCol.fill(0);
    const n = Math.min(MAX_LIGHTS, scored.length);
    for (let i = 0; i < n; i += 1) {
      const { l } = scored[i];
      this.lightPos.set([l.pos[0], l.pos[1], l.pos[2], l.range], i * 4);
      this.lightCol.set([l.color[0] * l.power, l.color[1] * l.power, l.color[2] * l.power, 0], i * 4);
    }
    return n;
  }
}

/* Методы кадра (render и всё, что он зовёт) лежат в ./kadr.js классом
   KadrMethods и ставятся в прототип Renderer как есть: те же
   неперечисляемые методы, тот же this. */
for (const name of Object.getOwnPropertyNames(KadrMethods.prototype)) {
  if (name !== 'constructor') Object.defineProperty(Renderer.prototype, name, Object.getOwnPropertyDescriptor(KadrMethods.prototype, name));
}

/* Пятно тени: тёмный центр, прозрачный край — альфа в вершине. */
function blobGeometry() {
  const out = [], seg = 20;
  const v = (x, z, a) => out.push(x, 0, z, 0, 1, 0, 0.01, 0.01, 0.02, 0, SURF.SHADOW, 0, a, 0, 0);
  for (let i = 0; i < seg; i += 1) {
    const a = i / seg * Math.PI * 2, b = (i + 1) / seg * Math.PI * 2;
    v(0, 0, 0.62);
    v(Math.sin(a) * 0.55, Math.cos(a) * 0.55, 0.42); v(Math.sin(b) * 0.55, Math.cos(b) * 0.55, 0.42);
    v(Math.sin(a) * 0.55, Math.cos(a) * 0.55, 0.42); v(Math.sin(a), Math.cos(a), 0); v(Math.sin(b), Math.cos(b), 0);
    v(Math.sin(a) * 0.55, Math.cos(a) * 0.55, 0.42); v(Math.sin(b), Math.cos(b), 0); v(Math.sin(b) * 0.55, Math.cos(b) * 0.55, 0.42);
  }
  return out;
}
