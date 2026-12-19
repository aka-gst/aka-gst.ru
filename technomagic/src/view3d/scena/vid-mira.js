/*
 * Сцена: ВИД МИРА «ПОДСТАНЦИЯ В ПРОМЗОНЕ» (этап 22, 27.10; выбор Сергея,
 * модели Глаз — assets/models/mir/). Что где стоит — данными этажа
 * (level.vidMira, деревня v2 — src/derevnya2/vid-mira.js); здесь печь:
 *
 *   vidMiraPech  — модели на клетках (трубы, водонапорка, цех на дне
 *                  ущелья, щитки, контейнер, фонари), счётчики на стенах,
 *                  столбы и провода (три жилы, провис), избы под флагом;
 *   zamenaVida   — модель вместо процедурной фигуры клетки (верстак вместо
 *                  стола, забор вместо плетня, железная бочка, сухое дерево);
 *   skrytVid     — клетка, чей вид забирает модель соседа (лес под
 *                  контейнером, сруб под избой);
 *   modeliEtazha — какие модели этажу нужны (ленивая загрузка, sozdat.js).
 *
 * Клеток не трогает и ничего не решает: нет модели — у замены прежняя
 * фигура, у поставленного — ничего. Масштаб один — метры модели в единицы
 * вида (masshtab.js, 1,7 м); высоты, на которые встают (стол, плетень,
 * бочка), сохраняются — «видимое = опора».
 */

import { TILE } from '../../level.js';
import * as M from '../math.js';
import { WALL_H } from '../camera.js';
import { METROV_NA_EDINICU, PROPORCII } from '../masshtab.js';
import { modelBounds, modelNodes } from '../modeli.js';
import { at, hasModel, model, MODELS, tileAt, DNO_USHCHELYA, T } from './obshchee.js';
import { blob } from './predmety.js';
/* Пропы Глаз (этап 24): банки, будка, тело, жила, счётчик, выработка. */
import { modeliPropov, kletkiPropov, zamenaPropov, propyPech } from './propy.js';
export { zhilaVmestoKovra } from './propy.js';

const ME = 1 / METROV_NA_EDINICU;

const flag = (re) => typeof location !== 'undefined' && re.test(`${location.search || ''}${location.hash || ''}`);
/* Под флагом — решение Сергея по кадру этапа 22: изба вместо сруба (?izba).
   Сухие деревья у ущелья с второго круга Глаз (27.10) — без флага: модель
   83 КБ вместо 1,5 МБ. */
export const VID_MIRA = { izba: flag(/(?:^|[?&#])izba(?:=1)?(?:[&#]|$)/) };
/* Избы, что стоят сейчас: фоновые (пятый элемент 'fon' — в дом не заходят,
   квестов нет) — всегда (Сергей 10.12: «да, только на фон»); остальные — по
   флагу ?izba, как было. */
/* Краска избы под наши срубы (10.12, Рот: «изба выбивается: светлая, на
   сиреневой плите»): бревно модели 0,79 — вдвое светлее сруба (sloi.js, LOG
   0,45/0,28/0,14), серая плита-основание под синим ночным светом шла сиренью. */
const KRASKA_IZBY = { 'Бревно': [0.45, 0.28, 0.14], 'Бревно 2': [0.3, 0.19, 0.09], 'Материал': [0.13, 0.12, 0.11] };
export const izbyVidimye = (v) => (v && v.izby || []).filter((r) => VID_MIRA.izba || r[4] === 'fon');
/* Замена или место под флагом, который не поднят, — не ставится. */
const vklyucheno = (q) => !q.flag || Boolean(VID_MIRA[q.flag]);

/* Сторона → наружная нормаль клетки. */
const STORONA = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };
/* Поворот модели, у которой «перед» смотрит в +z, лицом в сторону d. */
const licom = ([dx, dz]) => Math.atan2(dx, dz);

/* Какого рода клетка (для проверки данных и для печи). */
export const ROD = {
  stena: (t) => t === TILE.WALL || t === TILE.LOG,
  pol: (t) => t === TILE.FLOOR,
  trava: (t) => t === TILE.TRAVA,
  ulica: (t) => t === TILE.TRAVA || t === TILE.DOROGA || t === TILE.FLOOR,
  les: (t) => t === TILE.DEREVO,
  obryv: (t) => t === TILE.OBRYV,
};

/* Счётчики новых мест (карта ч.2, src/derevnya2/novye-mesta.js): клетки щитка. */
const schyotchikiMest = (level) => (level && level.mesta2 && level.mesta2.schyotchiki) || [];

export function modeliEtazha(level) {
  const v = level && level.vidMira;
  const ids = new Set();
  if (v) {
    for (const m of v.mesta || []) if (vklyucheno(m)) ids.add(m.id);
    for (const z of v.zameny || []) if (vklyucheno(z)) ids.add(z.id);
    if ((v.schetchiki || []).length || (level.schetchiki || []).length || schyotchikiMest(level).length) ids.add('mir/shchitok_schetchik');
    if ((v.stolby || []).length) ids.add('mir/stolb');
    if (izbyVidimye(v).length) ids.add('mir/izba');
  }
  if (level && (level.fonariToka || []).length) ids.add('mir/fonar_kristall');
  for (const id of modeliPropov(level)) ids.add(id);
  return [...ids];
}

/* Клетки, чей кусок печи меняется, когда модели вида догрузились (sozdat.js
   перепекает только их куски, а не всю карту — 0,7 с у деревни v2). */
export function kletkiVidaMira(world) {
  const v = world && world.level && world.level.vidMira;
  if (!v) return kletkiPropov(world);
  const out = [];
  for (const m of v.mesta || []) { out.push(m.at); for (const k of m.skryt || []) out.push(k); }
  for (const s of [...(v.schetchiki || []), ...(world.level.schetchiki || [])]) out.push(Array.isArray(s) ? s : s.at);
  for (const s of v.stolby || []) out.push(s.at);
  for (const z of v.zameny || []) {
    for (let y = z.r[1]; y <= z.r[3]; y += 1) for (let x = z.r[0]; x <= z.r[2]; x += 1) if (tileAt(world, x, y) === TILE[z.tile]) out.push([x, y]);
  }
  for (const r of v.izby || []) for (let y = r[1]; y <= r[3]; y += 1) for (let x = r[0]; x <= r[2]; x += 1) out.push([x, y]);
  for (const k of schyotchikiMest(world.level)) out.push(k);
  out.push(...kletkiPropov(world));
  return out;
}

const vChunke = (x, y, ch) => x >= ch.x0 && x < ch.x1 && y >= ch.y0 && y < ch.y1;
const vnutri = (r, x, y) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];

/* Клетки под моделью места (повёрнутая рамка, в клетках, включительно). */
export function sled(m) {
  const bb = modelBounds(MODELS, m.id);
  if (!bb) return [m.at[0], m.at[1], m.at[0], m.at[1]];
  const cx = m.at[0] + 0.5 + (m.dx || 0), cz = m.at[1] + 0.5 + (m.dz || 0), ry = m.ry || 0;
  const c = Math.cos(ry), s = Math.sin(ry);
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const px of [bb.min[0], bb.max[0]]) for (const pz of [bb.min[2], bb.max[2]]) {
    /* Поворот вокруг y, как M.compose: (x, z) → (x·c + z·s, −x·s + z·c). */
    const wx = cx + (px * c + pz * s) * ME, wz = cz + (-px * s + pz * c) * ME;
    x0 = Math.min(x0, wx); x1 = Math.max(x1, wx); z0 = Math.min(z0, wz); z1 = Math.max(z1, wz);
  }
  return [Math.floor(x0), Math.floor(z0), Math.floor(x1), Math.floor(z1)];
}

/* Клетка, чей вид забирает модель соседа (лес под контейнером, сруб избы). */
export function skrytVid(world, tx, ty) {
  const v = world.level && world.level.vidMira;
  if (!v) return false;
  for (const m of v.mesta || []) {
    if (!hasModel(m.id)) continue;
    if (m.skryt && m.skryt.some(([x, y]) => x === tx && y === ty)) return true;
    /* На дне ущелья: пики под моделью не растут. */
    if (m.dno) { const r = sled(m); if (vnutri(r, tx, ty)) return true; }
  }
  if (hasModel('mir/izba')) for (const r of izbyVidimye(v)) if (vnutri(r, tx, ty)) return true;
  return false;
}

/*
 * Замена вида клетки: true — нарисована модель (процедурную не рисовать).
 * Высота модели подгоняется к высоте опоры клетки (стол 0,75 м, плетень
 * 1,0 м, бочка 0,9 м — masshtab.js): на верстак встают на той же высоте,
 * на какой стояли на столе.
 */
export function zamenaVida(b, shadows, world, t, tx, ty, h, fixtures = null) {
  /* Пропы Глаз (этап 24): полка с банкой, кристаллы жилы, настенный счётчик. */
  if (zamenaPropov(b, shadows, world, t, tx, ty, h, fixtures)) return true;
  const v = world.level && world.level.vidMira;
  if (!v || !v.zameny) return false;
  /* Щиток-счётчик новых мест: счётчик Глаз на соседней стене, лицом в
     клетку; искры щитка (fixtures.panels) — те же, клетка — та же. */
  if (t === TILE.PANEL && hasModel('mir/shchitok_schetchik') && schyotchikiMest(world.level).some(([x, y]) => x === tx && y === ty)) {
    const d = ['n', 'w', 'e', 's'].map((k) => STORONA[k]).find(([dx, dy]) => ROD.stena(tileAt(world, tx + dx, ty + dy)));
    if (!d) return false;
    const x = tx + 0.5 + d[0] * (0.5 - 0.08 * ME), z = ty + 0.5 + d[1] * (0.5 - 0.08 * ME);
    model('mir/shchitok_schetchik', at(x, 0, z, licom([-d[0], -d[1]]), ME, ME, ME), { cut: 3, anchor: [tx + 0.5, ty + 0.5] });
    if (fixtures) fixtures.panels.push({ x: tx + 0.5, z: ty + 0.5 });
    return true;
  }
  const z = v.zameny.find((q) => TILE[q.tile] === t && vnutri(q.r, tx, ty) && vklyucheno(q));
  if (!z || !hasModel(z.id)) return false;
  const bb = modelBounds(MODELS, z.id);
  const x = tx + 0.5, zc = ty + 0.5;
  const vys = (bb.max[1] - bb.min[1]) * ME;
  const opts = { cut: 3, anchor: [x, zc] };
  if (t === TILE.TABLE || t === TILE.BARREL) {
    const H = t === TILE.TABLE ? PROPORCII.stol : PROPORCII.bochka;
    const k = ME * H / vys;
    model(z.id, at(x, 0, zc, h * 6.28, k, k, k), opts);
    blob(shadows, x, zc, t === TILE.TABLE ? 0.7 : 0.45, 0.8);
    return true;
  }
  if (t === TILE.PLETEN) {
    /* Забор Kenney — щит вдоль края клетки (z ≈ −0,56 м): к середине
       клетки, по линии соседних плетней; верх — верхняя жердь плетня. */
    const plet = (dx, dy) => tileAt(world, tx + dx, ty + dy) === TILE.PLETEN;
    const gor = plet(-1, 0) || plet(1, 0), ver = plet(0, -1) || plet(0, 1);
    const sx = 1 / ((bb.max[0] - bb.min[0]) * ME), sy = PROPORCII.pletenVerh / vys;
    const sdvig = -(bb.min[2] + bb.max[2]) / 2 * ME;
    const shchit = (ry) => model(z.id, M.multiply(at(x, 0, zc, ry), at(0, 0, sdvig, 0, sx * ME, sy * ME, ME)), opts);
    if (gor || !ver) shchit(0);
    if (ver) shchit(Math.PI / 2);
    blob(shadows, x, zc, 0.45, 0.6);
    return true;
  }
  if (t === TILE.DEREVO) {
    /* Сухое дерево 6,4 м — в пределах деревьев деревни (5–9 м). */
    model(z.id, at(x, 0, zc, h * 6.28, ME, ME, ME), opts);
    blob(shadows, x, zc, 0.9, 0.7);
    return true;
  }
  return false;
}

/* Точка в мире по матрице места. */
const tochka = (m, p) => M.transform(m, p);

/* Кристалл фонаря Глаз (середина части d_kristall, метры) и его свет. */
export const KRISTALL_FONARYA = [0.5, 2.75, 0];
export const SVET_KRISTALLA = [0.55, 0.85, 1];

/* Изоляторы столба Глаз (верх 5,79 м, по траверсе −0,6 / 0 / 0,6 м). */
const IZOLYATORY = [[-0.6, 5.79, 0], [0, 5.79, 0], [0.6, 5.79, 0]];

/* Провод — ленты крестом (сверху и сбоку видно), с провисом, восемь звеньев. */
function provod(b, a, c, cvet = [0.05, 0.05, 0.06]) {
  const L = Math.hypot(c[0] - a[0], c[2] - a[2]);
  const sag = 0.05 + L * 0.035;
  const N = 8, w = 0.018;
  const pt = (t) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (c[2] - a[2]) * t];
  const dir = M.normalize([c[0] - a[0], 0, c[2] - a[2]]);
  const bok = [-dir[2] * w, 0, dir[0] * w];
  const cols = [cvet, cvet, cvet, cvet];
  for (let i = 0; i < N; i += 1) {
    const p = pt(i / N), q = pt((i + 1) / N);
    const lenta = (o, n) => {
      const quad = [[p[0] - o[0], p[1] - o[1], p[2] - o[2]], [p[0] + o[0], p[1] + o[1], p[2] + o[2]], [q[0] + o[0], q[1] + o[1], q[2] + o[2]], [q[0] - o[0], q[1] - o[1], q[2] - o[2]]];
      b.quad4(quad, n, cols, { surf: 0 });
      b.quad4([quad[3], quad[2], quad[1], quad[0]], n.map((x) => -x), cols, { surf: 0 });
    };
    lenta(bok, [0, 1, 0]);
    lenta([0, w, 0], [bok[0] / w, 0, bok[2] / w]);
  }
}

/* Место вещи у стены: центр клетки стены + сторона, лицом наружу. */
function naStene(x, y, storona, glubina = 0) {
  const d = STORONA[storona];
  return { x: x + 0.5 + d[0] * (0.5 + glubina), z: y + 0.5 + d[1] * (0.5 + glubina), ry: licom(d), d };
}

/*
 * Печь вида мира для куска ch = { x0, y0, x1, y1 } (всё — по клетке
 * привязки вещи). Возврат — число поставленных моделей (для проверки).
 */
export function vidMiraPech(b, shadows, world, ch, fixtures = null) {
  const v = world.level && world.level.vidMira;
  if (!v || !MODELS) return 0;
  let n = 0;
  const postavit = (id, m, opts) => { if (model(id, m, opts)) n += 1; };

  for (const m of v.mesta || []) {
    if (!vChunke(m.at[0], m.at[1], ch) || !hasModel(m.id)) continue;
    const bb = modelBounds(MODELS, m.id);
    let x = m.at[0] + 0.5 + (m.dx || 0), z = m.at[1] + 0.5 + (m.dz || 0), ry = m.ry || 0;
    if (m.stena) {
      /* Вещь на полу у стены с той стороны: спиной к стене, лицом от неё. */
      const d = STORONA[m.stena];
      const glub = -bb.min[2] * ME;
      x = m.at[0] + 0.5 + d[0] * (0.5 - glub); z = m.at[1] + 0.5 + d[1] * (0.5 - glub);
      ry = licom([-d[0], -d[1]]);
    }
    const y = m.dno ? DNO_USHCHELYA : 0;
    const vysokaya = (bb.max[1] - bb.min[1]) * ME > WALL_H;
    /* Высокое режется, как стена (срез 1), — между камерой и героем оно
       призрачно; низкое редеет (3); цех на дне ущелья ниже героя — без среза. */
    const cut = m.dno ? 0 : vysokaya ? 1 : 3;
    const mm = at(x, y, z, ry, ME, ME, ME);
    /* prozrachno — стекло банки (банка Верховного во сне), svet — свет от неё. */
    postavit(m.id, mm, { cut, anchor: [m.at[0] + 0.5, m.at[1] + 0.5], svetMat: m.svetMat ?? 0.45, prozrachno: Boolean(m.prozrachno) });
    if (m.svet && fixtures) fixtures.lights.push({ pos: [x, (bb.max[1] - bb.min[1]) * ME * 0.5, z], color: m.svet, power: 1.2, range: 3.6, flicker: 0.03 });
    /* Фонарь на кристалле светит — пятно света под кристаллом. */
    if (m.id === 'mir/fonar_kristall' && fixtures) fixtures.lights.push({ pos: tochka(mm, KRISTALL_FONARYA), color: SVET_KRISTALLA, power: 1.4, range: 4.2, flicker: 0.03 });
    if (!m.dno) blob(shadows, x, z, Math.min(1.2, (bb.max[0] - bb.min[0]) * ME * 0.6), 0.6);
  }

  const schetchiki = [...(v.schetchiki || []), ...((world.level.schetchiki || []).map((s) => (Array.isArray(s) ? { at: s, stena: 's' } : s)))];
  if (hasModel('mir/shchitok_schetchik')) {
    for (const s of schetchiki) {
      if (!vChunke(s.at[0], s.at[1], ch)) continue;
      const p = naStene(s.at[0], s.at[1], s.stena, 0.08 * ME);
      /* Сдвиг вдоль стены к двери не нужен: клетка стены и так рядом с ней. */
      postavit('mir/shchitok_schetchik', at(p.x, 0, p.z, p.ry, ME, ME, ME), { cut: 3, anchor: [s.at[0] + 0.5, s.at[1] + 0.5] });
    }
  }

  /* Столбы и провода: провод — в куске своего первого конца. */
  const stolby = new Map();
  if (hasModel('mir/stolb')) {
    for (const s of v.stolby || []) {
      const m = at(s.at[0] + 0.5, 0, s.at[1] + 0.5, s.ry || 0, ME, ME, ME);
      stolby.set(s.id, { ...s, izol: IZOLYATORY.map((p) => tochka(m, p)) });
      if (!vChunke(s.at[0], s.at[1], ch)) continue;
      postavit('mir/stolb', m, { cut: 1, anchor: [s.at[0] + 0.5, s.at[1] + 0.5] });
      blob(shadows, s.at[0] + 0.5, s.at[1] + 0.5, 0.35, 0.6);
    }
    for (const [od, k] of v.provoda || []) {
      const A = stolby.get(od);
      if (!A || !vChunke(A.at[0], A.at[1], ch)) continue;
      let konci;
      if (typeof k === 'string') {
        const B = stolby.get(k);
        if (!B) continue;
        konci = B.izol;
      } else {
        /* Ввод: три точки на стене под её верхом, через 0,2 клетки. */
        const p = naStene(k.at[0], k.at[1], k.stena, 0.02);
        const vdol = [p.d[1], 0, -p.d[0]];
        konci = [-0.2, 0, 0.2].map((o) => [p.x + vdol[0] * o, WALL_H * 0.92, p.z + vdol[2] * o]);
      }
      /* Жилы не перекрещиваются: пары по порядку поперёк пролёта. */
      const c0 = A.izol[1], c1 = konci[1];
      const poperek = [-(c1[2] - c0[2]), 0, c1[0] - c0[0]];
      const poryadok = (pts) => [...pts].sort((p, q) => M.dot(p, poperek) - M.dot(q, poperek));
      const a = poryadok(A.izol), c = poryadok(konci);
      for (let i = 0; i < 3; i += 1) provod(b, a[i], c[i]);
    }
  }

  /* Избы (флаг): модель по прямоугольнику дома, высота — своя. */
  if (izbyVidimye(v).length && hasModel('mir/izba')) {
    const bb = modelBounds(MODELS, 'mir/izba');
    for (const r of izbyVidimye(v)) {
      if (!vChunke(r[0], r[1], ch)) continue;
      const w = r[2] - r[0] + 1, d = r[3] - r[1] + 1;
      const mw = (bb.max[0] - bb.min[0]) * ME, md = (bb.max[2] - bb.min[2]) * ME;
      /* Длинной стороной модели — вдоль длинной стороны дома. */
      const povernut = (w > d) !== (mw > md);
      const sx = (povernut ? d : w) / mw, sz = (povernut ? w : d) / md;
      const cx = r[0] + w / 2, cz = r[1] + d / 2;
      const ox = -(bb.min[0] + bb.max[0]) / 2 * ME, oz = -(bb.min[2] + bb.max[2]) / 2 * ME;
      postavit('mir/izba', M.multiply(at(cx, 0, cz, povernut ? Math.PI / 2 : 0), at(ox * sx, 0, oz * sz, 0, ME * sx, ME, ME * sz)), { cut: 1, anchor: [cx, cz], kraskaMat: KRASKA_IZBY });
    }
  }
  /* Пропы Глаз (этап 24). */
  n += propyPech(b, shadows, world, ch, fixtures);
  return n;
}

/*
 * ФОНАРИ МОНТЁРОВ ПОД ТОКОМ (src/vor/fonari.js) — фонарь на кристалле Глаз,
 * живой частью кадра (scena/zhivaya.js): горит — кристалл светится и
 * светит; ток украден, фонарь разбит или залит — кристалл тёмный, света
 * нет. Мир не трогается: world.fonari, если его уже завела игра, иначе
 * level.fonariToka (все горят).
 */
export function sozdatFonariKristall() {
  const uzly = new Map();
  return function fonariKristall(world, lib, root, lights, flick) {
    const fonari = world.fonari || ((world.level && world.level.fonariToka) || []).map((f) => ({ id: f.id, x: (f.at[0] + 0.5) * T, y: (f.at[1] + 0.5) * T, vkl: true }));
    if (!fonari.length || !lib || !lib.has('mir/fonar_kristall')) return;
    for (const f of fonari) {
      let n = uzly.get(f.id);
      if (!n) { n = fonarUzlami(lib); if (!n) return; uzly.set(f.id, n); }
      n.position = [f.x / T, 0, f.y / T];
      n.scale = [ME, ME, ME];
      for (const c of n.children) {
        if (!c.kristall) continue;
        c.material.emissive = f.vkl ? 0.45 : 0;
        c.material.color = f.vkl ? [1, 1, 1] : [0.22, 0.22, 0.26];
      }
      root.add(n);
      /* Свет фонаря на стены и фигуры — тёплый (Сергей 08.12: «скупо»; образец —
         Disco Elysium: тёплые острова света в холодной ночи). Кристалл светится
         своим цветом, а свет вокруг — жёлтый, как пятно правила на полу
         (POOL_RGB.lamp). Пятно правила (стелс) не тронуто. */
      if (f.vkl) lights.push({ pos: [f.x / T + KRISTALL_FONARYA[0] * ME, KRISTALL_FONARYA[1] * ME, f.y / T], color: [1, 0.74, 0.42], power: 2.3 * flick(f.x, 0.03), range: 6.2 });
    }
  };
}

/* Фонарь узлами; у части кристалла — пометка (своё свечение). */
function fonarUzlami(lib) {
  const root = modelNodes(lib, 'mir/fonar_kristall');
  const e = lib.entry('mir/fonar_kristall');
  if (!root || !e) return null;
  e.flat.parts.forEach((part, i) => {
    const mat = e.doc.materials[part.material];
    if (root.children[i] && mat && mat.name === 'd_kristall') root.children[i].kristall = true;
  });
  return root;
}
