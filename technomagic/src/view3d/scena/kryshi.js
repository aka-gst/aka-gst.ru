/*
 * КРЫШИ ДОМОВ ДЕРЕВНИ (27.10, отзыв Сергея: «крыш у домов нет, издалека
 * видно, что внутри — нормально ли это?»; разведка и решение —
 * docs/KRYSHI-BG3.md).
 *
 * Вид, а не правило: клеток не заводит и не меняет, зрение стражи, слух,
 * свет и ход героя крыш не знают. Крыша — двускатная, тёсом, над каждым
 * домом; когда герой внутри дома, в его проёме (дверь, окно) или рядом с
 * проёмом — крыша этого дома плавно гаснет и виден интерьер; когда герой
 * за домом и дом закрывает его от камеры — крыша редеет до призрака, как
 * стены (src/view3d/kamera/steny.js). Слой — src/view3d/igra/kryshi.js.
 *
 * ДОМ — заливкой, из сетки, а не разметкой руками: всё, что достаётся
 * снаружи (от края карты), не проходя стену, сруб, дверь или окно, —
 * улица; остальные проходимые клетки — комнаты. Комнаты с общей стеной —
 * один дом. Плетень и навесы-крыши (TILE.ROOF, по ним ходят) — не стены
 * дома: двор за плетнём крыши не получает, навес остаётся навесом.
 *
 * Где крыши: только там, где этаж о них сказал (KRYSHI_ETAZHEY) — деревня
 * v2, ряды деревни (с 27-го). Двор подстанции, башня и выработка — слои
 * задания, крыш у них нет (там вид сверху — и есть игра). Пепелище —
 * не дом. Избы Глаз (флаг ?izba) — со своей крышей, наша не ставится.
 *
 * Чистые данные — naytiDoma (проверка tests/kryshi.mjs), геометрия —
 * pechKryshi. Флаг ?kryshi=0 — крыш нет (кадр «до», отрицательный контроль).
 */

import { TILE } from '../../level.js';
import { DVERI } from '../../level/dveri.js';
import { Builder, SURF } from '../engine.js';
import { WALL_H } from '../camera.js';
import { SRUB } from './khimiya.js';

/*
 * ДОМА РАЗНОЙ ВЫСОТЫ (17.12, Сергей: «а не просто по наставленной
 * квадратике»). Этажность — крышей, не стенами: высокий сруб перед камерой
 * закрывал героя (брёвна выше WALL_H не становятся призраком), а крыша
 * уже гаснет, когда закрывает героя (igra/kryshi.js). Этаж дома (1; 1,5 —
 * изба со светёлкой под крутой кровлей; 2 — двухъярусная кровля большого
 * дома от 14 клеток стен) — по хешу дома, только в деревне v2. У светёлки
 * во фронтоне горит окно.
 * Death's Door: разные силуэты крыш на тёмном небе и огни в окнах держат
 * глаз; Tunic: крутые кровли разной высоты, деревня читается ступенями.
 * ?forma=0 — все крыши одной высоты, кадр «до».
 */
const FORMA_VKL = !(typeof location !== 'undefined' && /[?&]forma=0\b/.test(location.search || ''));
const heshDoma = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
export function etazhDoma(dom, derevnya) {
  if (!FORMA_VKL || !derevnya || !dom || !dom.ramka) return 1;
  const r = dom.ramka, n = dom.steny ? dom.steny.length : 0;
  const v = heshDoma(r.x0 * 3 + r.x1, r.y0 * 5 + r.y1);
  if (v < 0.45) return 1;
  return v < 0.8 || n < 14 ? 1.5 : 2;
}

const flag = (re) => typeof location !== 'undefined' && re.test(`${location.search || ''}${location.hash || ''}`);
export const KRYSHI = { on: !flag(/(?:^|[?&#])kryshi=0(?:[&#]|$)/) };

/* Этажи с крышами: oblast — клетки [x0, y0, x1, y1] включительно. */
export const KRYSHI_ETAZHEY = [
  { est: (level) => Boolean(level && level.derevnya2), oblast: [0, 27, 111, 79] },
];

/* Стена дома: держит заливку улицы. Плетень и навес — не стена дома. */
const STENA = new Set([TILE.WALL, TILE.LOG, TILE.WINDOW, TILE.GLASS, ...DVERI]);
/* Щиток — стена, только если стоит в линии стены (##E##); щиток-счётчик в
   углу комнаты (Улица Вечности, E у стены изнутри) — клетка комнаты. */
const vLinii = (v, x, y) => (STENA.has(v(x - 1, y)) && STENA.has(v(x + 1, y))) || (STENA.has(v(x, y - 1)) && STENA.has(v(x, y + 1)));
export const PROYOM = new Set([TILE.WINDOW, TILE.GLASS, ...DVERI]);
const SRUB_ILI_KAMEN = new Set([TILE.WALL, TILE.LOG]);
/* Комната больше этого — не дом, а двор или площадь. */
const MAKS_KOMNATA = 160;

export function oblastKrysh(level) {
  for (const e of KRYSHI_ETAZHEY) if (e.est(level)) return e.oblast;
  return null;
}

/*
 * naytiDoma(world, { oblast, pepelishche, izby }) → [{ id, ramka, komnaty,
 * vnutri: Set индексов клеток комнат, steny: [индекс, тип], proyomy:
 * [[x, y]], kryshi: [{ x0, y0, x1, y1 }] }] — kryshi в клетках включительно,
 * вместе со стенами.
 */
export function naytiDoma(world, opts = {}) {
  const { w, h, tiles } = world;
  const oblast = opts.oblast || [0, 0, w - 1, h - 1];
  const v = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : tiles[y * w + x]);
  const stena = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i += 1) {
    const x = i % w, y = (i - x) / w;
    stena[i] = STENA.has(tiles[i]) || (tiles[i] === TILE.PANEL && vLinii(v, x, y)) ? 1 : 0;
  }
  const ulica = new Uint8Array(w * h);
  const ochered = [];
  const pustit = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = y * w + x;
    if (ulica[i] || stena[i]) return;
    ulica[i] = 1; ochered.push(i);
  };
  for (let x = 0; x < w; x += 1) { pustit(x, 0); pustit(x, h - 1); }
  for (let y = 0; y < h; y += 1) { pustit(0, y); pustit(w - 1, y); }
  while (ochered.length) {
    const i = ochered.pop(), x = i % w, y = (i - x) / w;
    pustit(x - 1, y); pustit(x + 1, y); pustit(x, y - 1); pustit(x, y + 1);
  }
  /* Комнаты: связные куски не-улицы и не-стены. */
  const komnata = new Int32Array(w * h).fill(-1);
  const komnaty = [];
  for (let i = 0; i < w * h; i += 1) {
    if (ulica[i] || stena[i] || komnata[i] >= 0) continue;
    const k = { id: komnaty.length, kletki: [], x0: w, y0: h, x1: -1, y1: -1 };
    const st = [i]; komnata[i] = k.id;
    while (st.length) {
      const j = st.pop(), x = j % w, y = (j - x) / w;
      k.kletki.push(j);
      k.x0 = Math.min(k.x0, x); k.y0 = Math.min(k.y0, y); k.x1 = Math.max(k.x1, x); k.y1 = Math.max(k.y1, y);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const n = ny * w + nx;
        if (ulica[n] || stena[n] || komnata[n] >= 0) continue;
        komnata[n] = k.id; st.push(n);
      }
    }
    komnaty.push(k);
  }
  const vObl = (x, y) => x >= oblast[0] && y >= oblast[1] && x <= oblast[2] && y <= oblast[3];
  const vPep = (x, y) => {
    const p = opts.pepelishche;
    return Boolean(p && x >= p.x0 - 1 && x <= p.x1 + 1 && y >= p.y0 - 1 && y <= p.y1 + 1);
  };
  const vIzbe = (x, y) => (opts.izby || []).some((r) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]);
  /* Годная комната: в области, не пепелище, не изба, не двор — и снаружи
     её стен улица (а не другой двор: башня в дворе подстанции — не дом). */
  const godna = (k) => {
    if (k.kletki.length > MAKS_KOMNATA) return false;
    if (!vObl(k.x0, k.y0) || !vObl(k.x1, k.y1)) return false;
    if (vPep(k.x0, k.y0) || vIzbe(k.x0, k.y0)) return false;
    return true;
  };
  /* Стены комнаты — клетки стены в кольце вокруг неё (8 соседей). */
  const stenyKomnaty = (k) => {
    const s = new Set();
    for (const j of k.kletki) {
      const x = j % w, y = (j - x) / w;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && stena[ny * w + nx]) s.add(ny * w + nx);
      }
    }
    return s;
  };
  const kandidaty = komnaty.filter(godna).map((k) => ({ ...k, steny: stenyKomnaty(k) }));
  /* Дома: комнаты с общей клеткой стены — один дом (объединение). */
  const rod = kandidaty.map((_, i) => i);
  const koren = (i) => (rod[i] === i ? i : (rod[i] = koren(rod[i])));
  const chya = new Map();
  kandidaty.forEach((k, i) => {
    for (const s of k.steny) {
      if (chya.has(s)) rod[koren(i)] = koren(chya.get(s)); else chya.set(s, i);
    }
  });
  const gruppy = new Map();
  kandidaty.forEach((k, i) => { const r = koren(i); if (!gruppy.has(r)) gruppy.set(r, []); gruppy.get(r).push(k); });
  /* Улица снаружи: хоть одна стена дома граничит с улицей. Иначе это
     комнаты внутри чужого двора (башня подстанции) — не дом. */
  const uUlicy = (steny) => [...steny].some((s) => {
    const x = s % w, y = (s - x) / w;
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
      const nx = x + dx, ny = y + dy;
      return nx >= 0 && ny >= 0 && nx < w && ny < h && ulica[ny * w + nx];
    });
  });
  const doma = [];
  for (const gr of gruppy.values()) {
    const steny = new Set();
    for (const k of gr) for (const s of k.steny) steny.add(s);
    if (!uUlicy(steny)) continue;
    const vnutri = new Set();
    for (const k of gr) for (const j of k.kletki) vnutri.add(j);
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (const s of steny) { const x = s % w, y = (s - x) / w; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const proyomy = [...steny].filter((s) => PROYOM.has(tiles[s])).map((s) => [s % w, Math.floor(s / w)]);
    const ramka = { x0, y0, x1, y1 };
    doma.push({ id: doma.length, ramka, komnaty: gr.map((k) => ({ x0: k.x0, y0: k.y0, x1: k.x1, y1: k.y1, n: k.kletki.length })),
      vnutri, steny: [...steny].map((s) => [s, tiles[s]]), proyomy, kryshi: kryshiDoma(gr, steny, ramka, w) });
  }
  return doma;
}

/*
 * Скаты над домом: дом-прямоугольник (комнаты и стены заполняют рамку) —
 * одна крыша на весь дом; иначе — по крыше на комнату (рамка комнаты со
 * стенами): у таверны с кухней, у конторы с тюремным крылом — по скату на
 * сруб, как прирубы у настоящих изб.
 */
function kryshiDoma(gr, steny, r, w) {
  let zanyato = steny.size;
  for (const k of gr) zanyato += k.kletki.length;
  if (zanyato >= (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1)) return [{ ...r }];
  const out = [];
  for (const k of gr) for (const p of pryamougolniki(k.kletki, w)) out.push({ x0: p.x0 - 1, y0: p.y0 - 1, x1: p.x1 + 1, y1: p.y1 + 1 });
  return out;
}

/* Комната Г-образная (изба с прирубом) — на прямоугольники, жадно: самый
   большой целиком из её клеток, потом из остатка. Рамка комнаты целиком
   накрыла бы улицу в выемке Г. */
function pryamougolniki(kletki, w) {
  const est = new Set(kletki);
  const out = [];
  while (est.size) {
    let best = null;
    for (const j of est) {
      const x0 = j % w, y0 = (j - x0) / w;
      let xMax = Infinity;
      for (let y = y0; est.has(y * w + x0); y += 1) {
        let x = x0;
        while (x + 1 <= xMax && est.has(y * w + x + 1)) x += 1;
        xMax = Math.min(xMax, x);
        const pl = (xMax - x0 + 1) * (y - y0 + 1);
        if (!best || pl > best.pl) best = { x0, y0, x1: xMax, y1: y, pl };
      }
    }
    for (let y = best.y0; y <= best.y1; y += 1) for (let x = best.x0; x <= best.x1; x += 1) est.delete(y * w + x);
    out.push(best);
  }
  return out;
}

/* ---------------------------------------------------------
   ГЕОМЕТРИЯ: двускатная крыша тёсом
   --------------------------------------------------------- */

/* Тёс (серо-бурая старая доска), конёк темнее, фронтон — тон сруба. */
export const TES = { skat: [0.36, 0.3, 0.24], konyok: [0.2, 0.15, 0.11], fronton: [0.38, 0.24, 0.12], svesa: 0.14, uklon: 0.42, maksVysota: 1.05 };

/*
 * Высота основания крыши — верх верхнего венца сруба (khimiya.js, planSruba:
 * венцы с шагом 2r, пока y + r ≤ WALL_H + 0.09), чтобы крыша легла на стены,
 * а не висела над ними и не тонула в них.
 */
export function osnovanieKryshi() {
  const { r } = SRUB;
  let top = 0;
  for (let y = r; y + r <= WALL_H + 0.09; y += r) top = y + r;
  return Math.max(WALL_H, top);
}

/*
 * pechKryshi(dom, tileAt) → массив вершин печи (Builder.data): скаты,
 * фронтоны, конёк, свес. tileAt(x, y) — клетка (для отступа сруба: у
 * бревенчатой стены грань — ось клетки ± r, у каменной — край клетки).
 */
export function pechKryshi(dom, tileAt) {
  const b = new Builder();
  for (const k of dom.kryshi) skaty(b, k, tileAt, dom.et || 1);
  return b.data;
}

function otstup(tileAt, kl) {
  /* Большинство клеток края — сруб: грань у оси клетки + r. */
  let srub = 0, vsego = 0;
  for (const [x, y] of kl) { const t = tileAt(x, y); if (SRUB_ILI_KAMEN.has(t) || PROYOM.has(t)) { vsego += 1; if (t === TILE.LOG) srub += 1; } }
  return srub * 2 >= vsego && vsego ? 0.5 - SRUB.r : 0;
}

/* Размеры ската над прямоугольником k: края свеса, основание, конёк. */
export function razmeryKryshi(k, tileAt, et = 1) {
  const kray = (fn, a0, a1) => { const out = []; for (let a = a0; a <= a1; a += 1) out.push(fn(a)); return out; };
  const { svesa, uklon, maksVysota } = TES;
  const X0 = k.x0 + otstup(tileAt, kray((y) => [k.x0, y], k.y0, k.y1)) - svesa;
  const X1 = k.x1 + 1 - otstup(tileAt, kray((y) => [k.x1, y], k.y0, k.y1)) + svesa;
  const Z0 = k.y0 + otstup(tileAt, kray((x) => [x, k.y0], k.x0, k.x1)) - svesa;
  const Z1 = k.y1 + 1 - otstup(tileAt, kray((x) => [x, k.y1], k.x0, k.x1)) + svesa;
  const y0 = osnovanieKryshi();
  /* Конёк — вдоль длинной стороны. */
  const vdolX = X1 - X0 >= Z1 - Z0;
  const polu = (vdolX ? Z1 - Z0 : X1 - X0) / 2;
  const H = Math.min(maksVysota * et, polu * uklon * 2 * (et > 1 ? et * 0.9 : 1));
  return { X0, X1, Z0, Z1, y0, vdolX, polu, H };
}

/* Высота кровли над точкой (x, z) или −∞, если точка не под этой крышей. */
export function vysotaKrovli(r, x, z) {
  if (x < r.X0 || x > r.X1 || z < r.Z0 || z > r.Z1) return -Infinity;
  const d = r.vdolX ? Math.abs(z - (r.Z0 + r.Z1) / 2) : Math.abs(x - (r.X0 + r.X1) / 2);
  return r.y0 + r.H * Math.max(0, 1 - d / r.polu);
}

function skaty(b, k, tileAt, et = 1) {
  const { svesa } = TES;
  const { X0, X1, Z0, Z1, y0, vdolX, polu, H } = razmeryKryshi(k, tileAt, et);
  const yk = y0 + H;
  const anchor = [(X0 + X1) / 2, (Z0 + Z1) / 2];
  const opt = { surf: SURF.WOOD, anchor };
  const ton = (c, k2) => c.map((v) => v * k2);
  const kv = (p, n, c, o = opt) => b.quad4(p, n, [c, c, c, c], o);
  const norm = (a, bb) => { const l = Math.hypot(a, bb); return [a / l, bb / l]; };
  if (vdolX) {
    const zm = (Z0 + Z1) / 2;
    const [ny, nz] = norm(polu, H);
    /* Северный скат (к −z) и южный (к +z); южный светлее — к луне ближе. */
    kv([[X0, y0, Z0], [X1, y0, Z0], [X1, yk, zm], [X0, yk, zm]], [0, ny, -nz], ton(TES.skat, 0.92));
    kv([[X0, yk, zm], [X1, yk, zm], [X1, y0, Z1], [X0, y0, Z1]], [0, ny, nz], TES.skat);
    /* Фронтоны — треугольники (четвёртая точка дублирует вершину). */
    for (const [x, s] of [[X0 + svesa, -1], [X1 - svesa, 1]]) {
      kv([[x, y0, Z0 + svesa], [x, y0, Z1 - svesa], [x, yk - H * svesa / polu, zm], [x, yk - H * svesa / polu, zm]], [s, 0, 0], TES.fronton);
      if (et > 1) oknoSvetyolki(b, [x + s * 0.012, y0 + H * 0.32, zm], 'z', [s, 0, 0], anchor, et);
    }
    kon(b, [X0 - 0.02, yk - 0.03, zm - 0.06], [X1 + 0.02, yk + 0.05, zm + 0.06], opt);
  } else {
    const xm = (X0 + X1) / 2;
    const [ny, nx] = norm(polu, H);
    kv([[X0, y0, Z0], [X0, y0, Z1], [xm, yk, Z1], [xm, yk, Z0]], [-nx, ny, 0], ton(TES.skat, 0.92));
    kv([[xm, yk, Z0], [xm, yk, Z1], [X1, y0, Z1], [X1, y0, Z0]], [nx, ny, 0], TES.skat);
    for (const [z, s] of [[Z0 + svesa, -1], [Z1 - svesa, 1]]) {
      kv([[X0 + svesa, y0, z], [X1 - svesa, y0, z], [xm, yk - H * svesa / polu, z], [xm, yk - H * svesa / polu, z]], [0, 0, s], TES.fronton);
      if (et > 1) oknoSvetyolki(b, [xm, y0 + H * 0.32, z + s * 0.012], 'x', [0, 0, s], anchor, et);
    }
    kon(b, [xm - 0.06, yk - 0.03, Z0 - 0.02], [xm + 0.06, yk + 0.05, Z1 + 0.02], opt);
  }
}

/* Окно светёлки во фронтоне: рама и тёплый свет (у двухъярусной — два). */
function oknoSvetyolki(b, [x, y, z], os, n, anchor, et) {
  const ryadov = et >= 2 ? 2 : 1;
  for (let i = 0; i < ryadov; i += 1) {
    const yy = y + i * 0.55, w = 0.17 - i * 0.03, h = 0.22 - i * 0.04;
    const p = (dx, dy, o = 0) => (os === 'x' ? [x + dx, yy + dy, z + n[2] * o] : [x + n[0] * o, yy + dy, z + dx]);
    const rama = [0.16, 0.11, 0.07], svet = [1.0, 0.62, 0.28];
    b.quad4([p(-w - 0.04, -0.04), p(w + 0.04, -0.04), p(w + 0.04, 2 * h + 0.04), p(-w - 0.04, 2 * h + 0.04)], n, [rama, rama, rama, rama], { surf: SURF.WOOD, anchor });
    b.quad4([p(-w, 0, 0.004), p(w, 0, 0.004), p(w, 2 * h, 0.004), p(-w, 2 * h, 0.004)], n, [svet, svet, svet, svet], { emissive: 1.4, anchor });
  }
}

/* Конёк — брус вдоль гребня: прячет шов скатов. */
function kon(b, [x0, y0, z0], [x1, y1, z1], opt) {
  const c = TES.konyok;
  const kv = (p, n) => b.quad4(p, n, [c, c, c, c], opt);
  kv([[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]], [0, 1, 0]);
  kv([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1]);
  kv([[x0, y0, z1], [x0, y1, z1], [x1, y1, z1], [x1, y0, z1]], [0, 0, 1]);
  kv([[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], [-1, 0, 0]);
  kv([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0]);
}

/* Рамка крыши в мире для отсечения кадром и для луча «дом закрывает героя». */
export function ramkaKryshi(dom) {
  const r = dom.ramka;
  return [r.x0 - 0.3, 0, r.y0 - 0.3, r.x1 + 1.3, osnovanieKryshi() + TES.maksVysota * (dom.et || 1) + 0.1, r.y1 + 1.3];
}
