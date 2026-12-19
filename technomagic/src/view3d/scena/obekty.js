/*
 * Сцена: объекты мира (src/obekty/, docs/OBEKTY.md) — бочки, ящики, копны
 * и свечи на их настоящих x, y, z, каждый кадр. Не в печи: объекты
 * двигаются, печь бы их не догнала.
 *
 * Бочка — модель библиотеки (bochka.glb, выбор Сергея), как у бочки-клетки
 * в печи (predmety.js, barrel): тот же масштаб 0.86, высота 0.78 клетки —
 * ровно её 25 точек в мире. Нет модели — цилиндр той же высоты.
 * Свеча светит точечным светом, как свеча операции (zhivaya.js), и стоит
 * или лежит по своей оси из физики (o.os), фитилём туда, куда упала.
 *
 * Ничего не пишет в мир.
 */

import { Node, SURF } from '../engine.js';
import { modelNodes, modelBounds } from '../modeli.js';
import { T } from './obshchee.js';
import { verh, VIDY } from '../../obekty/obekt.js';
import { PROPORCII } from '../masshtab.js';

/*
 * Высота вида объектов физики (27.10, пропорции, src/view3d/masshtab.js):
 * бочка в физике — 25 точек (так держит её химия и ступень героя), а
 * нарисовать её надо в 0,9 м, как бочку-клетку. Полоса высот до верха бочки
 * сжимается в вид бочки, выше — сдвигается: свеча на бочке стоит на
 * нарисованной крышке, ящик и копна — в тех же пропорциях. Физику это не
 * трогает.
 */
const HB = VIDY.bochka.h;
const KB = (PROPORCII.bochka * T) / HB;
export const vidZ = (z) => (z <= HB ? z * KB : z - HB + HB * KB) / T;
/*
 * Вода сверху бочки — по ширине модели, а не по физическому радиусу
 * (27.10, отзыв Сергея: «под свечой на бочке большое синее круглое» —
 * диск шире самой бочки). Модель бочки масштабируется по высоте (vh / 0.9),
 * её крышка уже физического круга o.r: диск по o.r × 0,8 выходил за обод
 * в полтора раза. Теперь — доля VODA_V_OBODE от полуширины модели;
 * без модели (цилиндр по o.r) — как было.
 */
export const VODA_V_OBODE = 0.8;
export function radiusVody(lib, vh, rFiz) {
  const b = lib ? modelBounds(lib, 'bochka') : null;
  if (!b) return rFiz * 0.8;
  const k = vh / 0.9;
  const polu = Math.min(b.max[0] - b.min[0], b.max[2] - b.min[2]) / 2 * k;
  return polu * VODA_V_OBODE;
}
/* Для проверки (tools/kadr-sruba.mjs): диск воды и модель бочки обычного
   размера в тех же единицах, что рисует вид. bylo — прежний радиус диска. */
export function zamerBochki(renderer) {
  const lib = renderer && renderer.models;
  const b = lib ? modelBounds(lib, 'bochka') : null;
  if (!b) return null;
  const vh = vidZ(VIDY.bochka.h) - vidZ(0);
  const k = vh / 0.9;
  const rModeli = Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]) / 2 * k;
  const rFiz = VIDY.bochka.r / T;
  const rVody = radiusVody(lib, vh, rFiz);
  const r3 = (v) => Math.round(v * 1000) / 1000;
  return { rModeli: r3(rModeli), rVody: r3(rVody), dolya: r3(rVody / rModeli), bylo: r3(rFiz * 0.8), byloDolya: r3(rFiz * 0.8 / rModeli) };
}

/* Язычок свечи кадром атласа (06.10, src/view3d/vfx/ogon.js). */
import { svechaPlamya } from '../vfx/ogon.js';

const WOOD = [0.42, 0.27, 0.14];
const STRAW = [0.6, 0.47, 0.2];
const WAX = [0.9, 0.86, 0.76];

function ten(root, x, z, r) {
  const sh = new Node('blob', { shadow: true });
  sh.position = [x, 0.008, z];
  sh.scale = [r, 1, r];
  root.add(sh);
}

/* sprites, time — язычок атласом; атлас не пришёл (или sprites нет) —
   два шарика, как до 06.10. Свет — в обоих случаях. */
function plamya(root, lights, x, y, z, k, sprites = null, seed = 0, time = 0, h = null) {
  /* h — высота кадра язычка (свеча — по пропорциям); без h — как было
     (костёр): кадр 0,34, шарики 0,06/0,12. */
  const m = h ? h / 0.34 : 1;
  lights.push({ pos: [x, y + 0.1, z], color: [1, 0.6, 0.28], power: 1.9 * k, range: 5.2 });
  if (sprites && svechaPlamya(sprites, x, y - 0.06 * m, z, seed, time, h)) return;
  const outer = new Node('sphere', { color: [1, 0.45, 0.12], emissive: 2.2, alpha: 0.55, additive: true });
  outer.position = [x, y, z];
  outer.scale = [0.06 * m, 0.12 * (0.85 + 0.3 * k) * m, 0.06 * m];
  root.add(outer);
  const inner = new Node('sphere', { color: [1, 0.85, 0.5], emissive: 2.6, alpha: 0.9, additive: true });
  inner.position = [x, y - 0.02 * m, z];
  inner.scale = [0.03 * m, 0.06 * (0.9 + 0.2 * k) * m, 0.03 * m];
  root.add(inner);
}

/*
 * СВЕЧА В ВИДЕ (27.10, отзыв Сергея «свеча огромная»): физика свечи — 14
 * точек ростом и 6 в обхвате (src/obekty/obekt.js, 0,74 м и 0,32 м) — так
 * её держит Rapier, химия и вор; рисуется же она своим ростом
 * (PROPORCII.svecha, 0,25 м) от основания тела по его оси: стоит на
 * крышке бочки там же, где стояла, падает туда же, а язычок — на её
 * нарисованной макушке. Возвращает точки вида (x, высота, z).
 */
export function vidSvechi(o) {
  const [ax, ay, az] = o.os || [0, 1, 0];
  const cz = o.cz ?? o.z + o.h / 2;
  const niz = [(o.x - ax * o.h / 2) / T, vidZ(cz - ay * o.h / 2), (o.y - az * o.h / 2) / T];
  const H = PROPORCII.svecha;
  const verh = [niz[0] + ax * H, niz[1] + ay * H, niz[2] + az * H];
  return { niz, verh, centr: niz.map((v, i) => (v + verh[i]) / 2), os: [ax, ay, az], H, r: PROPORCII.svechaR };
}

export function createObektyLayer(renderer) {
  const models = new WeakMap();
  return function obektyLayer(world, root, lights, time, cursor = null, sprites = null) {
    for (const o of world.obekty || []) {
      if (!o.zhiv) continue;
      const x = o.x / T, z = o.y / T, y = vidZ(o.z);
      const vh = vidZ(o.z + (o.h || 0)) - y;
      const k = 1 - 0.35 + 0.35 * (0.55 + 0.45 * Math.sin(time * 9.1 + o.id) * Math.sin(time * 5.3 + o.id * 1.7));
      if (y < 0.05) ten(root, x, z, Math.max(o.r || o.hw, 4) / T * 2.2);
      /* Навёл — подсветился именно он: кольцо у основания. */
      if (cursor && cursor.obekt === o) {
        const ring = new Node('ring', { color: [0.31, 0.91, 1], emissive: 0.8, alpha: 0.8, additive: true, unlit: 1 });
        const s = Math.max(o.r || o.hw, 6) / T * 1.6;
        ring.position = [x, y + 0.02, z]; ring.scale = [s, 1, s];
        root.add(ring);
        /* И сам светится — объём вокруг тела (отзыв 22.10, п.27). */
        const hh = Math.max(4 / T, vidZ(verh(o)) - y);
        const glow = new Node('cylinder', { color: [0.55, 0.95, 1], emissive: 1, alpha: 0.15 + 0.06 * Math.sin(time * 5), additive: true, unlit: 1 });
        glow.position = [x, y + hh / 2, z]; glow.scale = [s * 0.75, hh + 0.06, s * 0.75];
        root.add(glow);
        if (lights) lights.push({ pos: [x, y + hh + 0.3, z], color: [0.55, 0.95, 1], power: 0.8, range: 1.8 });
      }

      if (o.vid === 'bochka') {
        let m = models.get(o);
        if (m === undefined) { m = renderer.models ? modelNodes(renderer.models, 'bochka') : null; models.set(o, m); }
        if (m) {
          m.position = [x, y, z];
          m.rotation = [0, o.id * 1.3, 0];
          /* Модель 0.9 — в нарисованную высоту бочки (vidZ). */
          const k = vh / 0.9;
          m.scale = [k, k, k];
          root.add(m);
        } else {
          const c = new Node('cylinder', { color: WOOD, surf: SURF.WOOD });
          c.position = [x, y + vh / 2, z]; c.scale = [o.r / T, vh, o.r / T];
          root.add(c);
        }
        /* Вода видна сверху — подсказка, чем бочка станет. Бочка масла
           (клетка, поднятая воином, src/voin/brosok.js) — тёмное масло. */
        const maslo = Boolean(o.predmet && o.predmet.imya === 'OIL');
        const voda = new Node('disc', { color: maslo ? [0.2, 0.13, 0.03] : [0.06, 0.18, 0.26], surf: SURF.WATER, emissive: maslo ? 0.12 : 0.05 });
        const rv = m ? radiusVody(renderer.models, vh, o.r / T) : o.r / T * 0.8;
        voda.position = [x, y + vh - 0.005, z]; voda.scale = [rv, 1, rv];
        root.add(voda);
      } else if (o.vid === 'yashchik') {
        const c = new Node('cube', { color: WOOD.map((v) => v * 0.9), surf: SURF.WOOD });
        c.position = [x, y + vh / 2, z]; c.scale = [o.hw * 2 / T, vh, o.hh * 2 / T];
        root.add(c);
        /* Каркас: тёмные рейки по вертикальным рёбрам и обвязка сверху и снизу
           (Сергей 08.12: «голые кубы»). Голый куб читался заглушкой, с рейками —
           ящиком. Форма тела и физика — прежние. */
        const sx = o.hw * 2 / T, sz = o.hh * 2 / T, t = Math.min(sx, sz) * 0.12;
        const reyka = WOOD.map((v) => v * 0.55);
        const doska = (px, py, pz, ax, ay, az) => {
          const r = new Node('cube', { color: reyka, surf: SURF.WOOD });
          r.position = [x + px, y + py, z + pz]; r.scale = [ax, ay, az];
          root.add(r);
        };
        for (const [ux, uz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) doska(ux * (sx / 2 - t / 2), vh / 2, uz * (sz / 2 - t / 2), t * 1.08, vh * 1.01, t * 1.08);
        for (const py of [t / 2, vh - t / 2]) {
          doska(0, py, -sz / 2 + t / 2, sx * 1.01, t, t * 1.08);
          doska(0, py, sz / 2 - t / 2, sx * 1.01, t, t * 1.08);
          doska(-sx / 2 + t / 2, py, 0, t * 1.08, t, sz * 1.01);
          doska(sx / 2 - t / 2, py, 0, t * 1.08, t, sz * 1.01);
        }
      } else if (o.vid === 'sunduk') {
        /* Сундук: короб темнее ящика и железный замок спереди. Искра в
           замке (o.mina, src/mir/sunduk.js) не видна — её прячут. */
        const c = new Node('cube', { color: WOOD.map((v) => v * 0.7), surf: SURF.WOOD });
        c.position = [x, y + vh / 2, z]; c.scale = [o.hw * 2 / T, vh, o.hh * 2 / T];
        root.add(c);
        const zamok = new Node('cube', { color: [0.5, 0.5, 0.55] });
        zamok.position = [x, y + vh * 0.6, z + o.hh / T + 0.02]; zamok.scale = [0.12, vh * 0.3, 0.04];
        root.add(zamok);
      } else if (o.vid === 'seno') {
        const c = new Node('sphere', { color: STRAW, surf: SURF.STRAW });
        c.position = [x, y + vh * 0.45, z]; c.scale = [o.hw / T * 1.1, vh * 0.6, o.hh / T * 1.1];
        root.add(c);
      } else if (o.vid === 'koster') {
        /* Костёр (27.10, вор): венец из камней, поленья, огонь — пока он
           есть (вор втянул — только угли без света). */
        for (let i = 0; i < 6; i += 1) {
          const a = (i / 6) * Math.PI * 2;
          const kamen = new Node('sphere', { color: [0.42, 0.4, 0.38] });
          kamen.position = [x + Math.cos(a) * (o.r / T) * 0.9, y + 0.04, z + Math.sin(a) * (o.r / T) * 0.9];
          kamen.scale = [0.07, 0.05, 0.07];
          root.add(kamen);
        }
        const drova = new Node('cylinder', { color: o.ogon ? WOOD : [0.12, 0.1, 0.09], surf: SURF.WOOD });
        drova.position = [x, y + 0.05, z]; drova.scale = [o.r / T * 0.55, 0.1, o.r / T * 0.55];
        root.add(drova);
        if (o.ogon) plamya(root, lights, x, y + 0.22, z, k * 1.6, sprites, o.id * 13 + 5, time);
      } else if (o.vid === 'svecha') {
        /* Свеча кувыркается в физике (Rapier): ставится по своей оси o.os —
           держатель поворачивается по горизонтали оси, цилиндр в нём
           наклоняется от вертикали. В объёме x мира — x, y мира — z. */
        const v = vidSvechi(o);
        const [ax, ay, az] = v.os;
        const holder = new Node();
        holder.position = v.centr;
        holder.rotation = [0, -Math.atan2(az, ax), 0];
        const naklon = holder.add(new Node());
        naklon.rotation = [0, 0, -Math.acos(Math.max(-1, Math.min(1, ay)))];
        const wax = naklon.add(new Node('cylinder', { color: WAX }));
        wax.scale = [v.r, v.H, v.r];
        /* Блюдце под свечой — у основания, по той же оси. */
        const bludce = naklon.add(new Node('cylinder', { color: [0.42, 0.33, 0.2], surf: SURF.METAL }));
        bludce.position = [0, -v.H / 2 + 0.006, 0]; bludce.scale = [v.r * 2.6, 0.012, v.r * 2.6];
        root.add(holder);
        if (o.ogon) plamya(root, lights, v.verh[0], v.verh[1] + 0.012, v.verh[2], k, sprites, o.id * 13 + 5, time, PROPORCII.svechaPlamya);
      }
    }
  };
}
