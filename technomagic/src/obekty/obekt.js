/*
 * ОБЪЕКТЫ МИРА — запись объекта и его геометрия (шаг 1, docs/OBEKTY.md).
 *
 * Слова Сергея 06.10: «система с нашими квадратиками плохая, надо чтобы
 * объекты отдельными были… что будет, если на бочке будет свеча… выбить
 * ветром бочку из-под свечи, чтобы свеча упала, загорелась на сене».
 *
 * Объект — не клетка. У него своя точка (x, y) в точках мира, а не номер
 * клетки, своя высота z над полом, своя скорость и своя опора: пол или
 * другой объект. Клетки остаются архитектурой (стены — blocksMove) и
 * полом (огонь, лужа); всё, что двигают, — здесь.
 *
 * Химия — та же, что у клеток (src/khimiya/): у объекта есть `predmet` —
 * имя из predmety.js (бочка — BARREL, ящик — TABLE, копна — HAY), и чем он
 * ломается и что от него остаётся, решают те же правила, что для клетки.
 * Своих правил «бочка-объект горит иначе, чем бочка-клетка» нет и не будет.
 *
 * Свеча — исключение вслух: воска в materialy.js нет, а материал без
 * предмета там не заводят (их же правило: «данные, которые никто не
 * читает»). Свеча — не предмет химии, а источник: флаги `ogon` (горит
 * фитиль) и `svetit`. Ломать её нечем; погасить — водой.
 *
 * Физика — Rapier (fizika.js); запись — то, что игра о вещи знает.
 *
 * Единицы — точки мира (TILE_SIZE = 32 на клетку), и по высоте тоже:
 * бочка в 25 точек — это 0.78 клетки, ровно та высота, что у бочки в
 * объёме (src/view3d/scena/predmety.js, barrel).
 */

import { TILE_SIZE } from '../level.js';
import { opisaniePredmeta, slabostiPredmeta } from '../vendor/khimiya@1.4.1/pravila-slabosti.js';
import { novyPredmet } from '../vendor/khimiya@1.4.1/sostoyaniya.js';

const T = TILE_SIZE;

/*
 * Виды объектов. Числа — не баланс, а размеры и вес вещи:
 *   forma    'krug' (r) или 'pryam' (hw, hh — полуширины, без поворота);
 *   h        высота тела стоя;
 *   massa    условные единицы: герой — 60;
 *   trenie   коэффициент трения о то, на чём стоит;
 *   predmet  имя предмета химии или null.
 */
export const VIDY = {
  bochka: { forma: 'krug', r: 11, h: 25, massa: 40, trenie: 0.35, predmet: 'BARREL', podpis: 'БОЧКА' },
  /* Пустая бочка (амбар, пролог 18.12; план сцены 4 «горящая бочка катится в
     стену»): клёпка без воды — от пламени горит целой (материал ствола: от одного
     огня, 10 с стоя; бревно с порогом 3 остывало между выстрелами человека), катится ветром
     и поджигает, к чему прикатилась (shagOgnya, obekt-podzhog). */
  'bochka-pustaya': { forma: 'krug', r: 11, h: 25, massa: 40, trenie: 0.35, predmet: 'DEREVO', podpis: 'ПУСТАЯ БОЧКА' },
  yashchik: { forma: 'pryam', hw: 11, hh: 11, h: 22, massa: 30, trenie: 0.5, predmet: 'TABLE', podpis: 'ЯЩИК' },
  seno: { forma: 'pryam', hw: 13, hh: 13, h: 16, massa: 12, trenie: 0.9, predmet: 'HAY', podpis: 'СЕНО' },
  /* Высокая и тонкая: падая, ложится набок (fizika.js, oprokinut). */
  svecha: { forma: 'krug', r: 3, h: 14, massa: 1, trenie: 0.8, predmet: null, podpis: 'СВЕЧА', ogon: true, svetit: true },
  /* Сундук с железным замком (27.10, «заминированный сундук», src/mir/sunduk.js):
     тяжёлый, дерево горит; в замок можно спрятать искру. */
  sunduk: { forma: 'pryam', hw: 11, hh: 8, h: 15, massa: 90, trenie: 0.9, predmet: 'TABLE', podpis: 'СУНДУК' },
  /* Костёр (27.10, вор — src/vor/karman.js): огонёк, как у свечи, только
     низкий и неподъёмный; огонь у него можно втянуть посохом и унести. */
  koster: { forma: 'krug', r: 10, h: 6, massa: 400, trenie: 1, predmet: null, podpis: 'КОСТЁР', ogon: true, svetit: true },
};

/* Высота, на которой летит снаряд героя с пола: по грудь. */
export const VYSOTA_PULI = 14;
/* Ступень высоты (src/mir/vysota.js) в точках — снаряд с бочки летит выше. */
export const STUPEN = 25;
/* Рост живого тела: с чем оно сталкивается по высоте. */
export const ROST_TELA = 40;

/*
 * Объект по описанию из уровня. Координаты уровня — в клетках (дробные:
 * 9.5 — середина клетки 9), в мире — в точках. `na` — id объекта, на
 * котором стоит; его ставит sozdatObekty, здесь только запись.
 */
export function createObekt(spec, id) {
  const vid = VIDY[spec.vid];
  if (!vid) throw new Error(`объекты: вида «${spec.vid}» нет в VIDY`);
  /* spec.predmet — свой предмет химии у того же вида: бочка масла — та же
     бочка, внутри масло (OIL; воин поднимает клетку-бочку, src/voin/brosok.js). */
  const imyaPredmeta = spec.predmet || vid.predmet;
  const predmet = imyaPredmeta ? opisaniePredmeta(imyaPredmeta) : null;
  return {
    id,
    vid: spec.vid,
    x: spec.x * T, y: spec.y * T, z: 0,
    vx: 0, vy: 0, vz: 0,
    forma: vid.forma, r: vid.r || 0, hw: vid.hw || 0, hh: vid.hh || 0,
    /* spec.massa — своя масса той же вещи (лёгкий ящик новичку — src/derevnya2/pristan.js). */
    h: vid.h, massa: spec.massa || vid.massa, trenie: vid.trenie,
    /* 'pol' — стоит на полу; id — на объекте; null — в воздухе. */
    opora: 'pol',
    predmet,
    material: predmet ? predmet.materialImya : null,
    slabosti: predmet ? slabostiPredmeta(predmet) : [],
    /*
     * Состояния химии — та же запись предмета, что у клетки
     * (src/khimiya/sostoyaniya.js: teplo, vlaga, zaryad, celost, obuglen,
     * toplivo, gorit), и те же правила (pravila-ogon.js, pravila-sreda.js).
     * У клетки запись собирает адаптер kletki.js из массивов; у объекта она
     * просто лежит в нём. У свечи материала нет — запись без материала:
     * мокнет и сохнет, но не горит и не греется.
     */
    khim: novyPredmet(predmet ? predmet.material : null),
    ogon: Boolean(vid.ogon),
    svetit: Boolean(vid.svetit),
    /* Опрокинутая свеча: лежит, и фитиль смотрит в сторону naklon. Ось
       тела (os), высота центра (cz), высота сейчас (vys) и тело Rapier
       (telo) ставит физика (fizika.js). */
    lezhit: false,
    naklon: 0,
    zhiv: true,
    telo: null,
  };
}

/* Объекты этажа из `level.objects`. Старый уровень без поля — пусто. */
export function sozdatObekty(level) {
  const spisok = Array.isArray(level.objects) ? level.objects : [];
  const out = [];
  const poImeni = new Map();
  spisok.forEach((spec, i) => {
    const pod = spec.na ? poImeni.get(spec.na) : null;
    if (spec.na && !pod) throw new Error(`объекты: «${spec.vid}» стоит на «${spec.na}», а его нет выше по списку`);
    const o = createObekt({ ...spec, x: spec.x ?? pod.x / T, y: spec.y ?? pod.y / T }, i + 1);
    if (pod) { o.z = verh(pod); o.opora = pod.id; }
    if (spec.id) poImeni.set(spec.id, o);
    out.push(o);
  });
  return out;
}

/* Высота тела сейчас: из физики (o.vys — по оси тела, fizika.js, chitat);
   до первого шага — рост стоя. */
export const vysotaTela = (o) => o.vys ?? o.h;
/* Высокое и тонкое кувыркается (свеча); остальное стоит, как стоит. */
export const tonkoe = (o) => o.h > 2.5 * Math.min(o.forma === 'krug' ? o.r : o.hw, o.forma === 'krug' ? o.r : o.hh);
export const verh = (o) => o.z + vysotaTela(o);

/* Полуразмер по осям — для прямоугольника свой, для круга r. */
const polX = (o) => (o.forma === 'krug' ? o.r : o.hw);
const polY = (o) => (o.forma === 'krug' ? o.r : o.hh);
export { polX, polY };

/* Точка над площадью объекта (с запасом pad). */
export function pokryvaet(o, x, y, pad = 0) {
  if (o.forma === 'krug') return Math.hypot(x - o.x, y - o.y) <= o.r + pad;
  return Math.abs(x - o.x) <= o.hw + pad && Math.abs(y - o.y) <= o.hh + pad;
}

/* Пересекаются ли по высоте (касание сверху — не пересечение). */
export function poVysote(a0, a1, b0, b1, eps = 0.5) {
  return a0 < b1 - eps && b0 < a1 - eps;
}

/*
 * Перекрытие двух площадей: { nx, ny, d } — куда толкать b от a и на
 * сколько, или null. Круг — круг по центрам; круг — прямоугольник по
 * ближайшей точке; прямоугольник — прямоугольник по меньшей оси.
 * `a` может быть живым телом: { x, y, forma: 'krug', r }.
 */
export function perekrytie(a, b) {
  if (a.forma === 'krug' && b.forma === 'krug') {
    const dx = b.x - a.x, dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const d = a.r + b.r - dist;
    if (d <= 0) return null;
    /* Центры совпали — толкать по x: направление обязано быть, и одно и
       то же при каждом прогоне (детерминизм важнее красоты). */
    return dist > 1e-9 ? { nx: dx / dist, ny: dy / dist, d } : { nx: 1, ny: 0, d };
  }
  if (a.forma === 'pryam' && b.forma === 'pryam') {
    const ox = a.hw + b.hw - Math.abs(b.x - a.x);
    const oy = a.hh + b.hh - Math.abs(b.y - a.y);
    if (ox <= 0 || oy <= 0) return null;
    if (ox < oy) return { nx: b.x >= a.x ? 1 : -1, ny: 0, d: ox };
    return { nx: 0, ny: b.y >= a.y ? 1 : -1, d: oy };
  }
  /* Круг и прямоугольник: считаем от круга, знак — по тому, кто где. */
  const krug = a.forma === 'krug' ? a : b;
  const pr = a.forma === 'krug' ? b : a;
  const cx = Math.max(pr.x - pr.hw, Math.min(krug.x, pr.x + pr.hw));
  const cy = Math.max(pr.y - pr.hh, Math.min(krug.y, pr.y + pr.hh));
  let dx = krug.x - cx, dy = krug.y - cy;
  let dist = Math.hypot(dx, dy);
  let d;
  if (dist > 1e-9) {
    d = krug.r - dist;
    if (d <= 0) return null;
    dx /= dist; dy /= dist;
  } else {
    /* Центр круга внутри прямоугольника — выталкивать к ближней грани. */
    const ox = pr.hw - Math.abs(krug.x - pr.x), oy = pr.hh - Math.abs(krug.y - pr.y);
    if (ox < oy) { dx = krug.x >= pr.x ? 1 : -1; dy = 0; d = ox + krug.r; } else { dx = 0; dy = krug.y >= pr.y ? 1 : -1; d = oy + krug.r; }
  }
  /* (dx, dy) — от прямоугольника к кругу; нужно от a к b. */
  return a === krug ? { nx: -dx, ny: -dy, d } : { nx: dx, ny: dy, d };
}

/* Точка огня — фитиль: верхний конец оси тела. Стоит — сверху, упала —
   там, куда легла (ось из физики, fizika.js). */
export function tochkaOgnya(o) {
  const [ax, ay, az] = o.os || [0, 1, 0];
  const cz = o.cz ?? o.z + o.h / 2;
  return { x: o.x + ax * o.h / 2, y: o.y + az * o.h / 2, z: cz + ay * o.h / 2 };
}

export function obektPoId(world, id) {
  for (const o of world.obekty) if (o.id === id) return o;
  return null;
}
