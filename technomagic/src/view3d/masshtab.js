/*
 * ПРОПОРЦИИ ВИДА В МЕТРАХ (27.10, слово Сергея через Рта: «сделай реальные
 * соотношения людей, деревьев, столов, зданий… сейчас все персонажи
 * одинаковые»). Таблица «было/стало» — docs/METRIKI-GEROYA.md, раздел
 * «Пропорции 27.10»; проверка — tests/proporcii.mjs.
 *
 * Мера одна: единица вида (клетка по горизонтали, WALL_H по вертикали)
 * ≈ 1,7 м — страж (модель 3,11 × прежний общий масштаб 0,33 = 1,03
 * единицы) принят за 1,75 м. Клетка, проходимость, ступени мира не
 * меняются: это вид. Ступень 1 (бочка, стол, плетень) рисуется своей
 * высотой, и герой на ней стоит на этой высоте (scena/zhivaya.js,
 * vysotaOpory) — «видимое = опора» сверяется обходом.
 */

export const METROV_NA_EDINICU = 1.7;
const ed = (m) => m / METROV_NA_EDINICU;

export const PROPORCII = {
  bochka: ed(0.9),           /* 0,53 */
  stol: ed(0.75),            /* 0,44 — верх столешницы */
  pletenStolb: ed(1.15),     /* 0,68 */
  pletenVerh: ed(1.0),       /* 0,59 — верхняя жердь, на неё встают */
  dverProem: ed(2.05),       /* 1,2 — проём под перемычкой */
  derevoMin: ed(5),          /* 2,9 */
  derevoMax: ed(9),          /* 5,3 */
  /* Свеча (27.10, отзыв Сергея «свеча огромная»: была 0,74 м и 0,32 м в
     обхвате — по росту физики, 14 точек). Вид — 0,25 м над крышкой бочки,
     7 см в обхвате, язычок ~0,2 м с ореолом; физика (src/obekty/obekt.js)
     та же, это вид. */
  svecha: ed(0.25),          /* 0,147 */
  svechaR: ed(0.035),        /* 0,021 — радиус */
  svechaPlamya: ed(0.2),     /* 0,118 — высота кадра язычка с ореолом */
};

/* Рост тел моделей (единицы модели, без шляпы и плюмажа): по границам кожи
   в позе привязки (tests/proporcii.mjs сверяет с .glb). Герой Сергея (geroy,
   27.10) — 5,03 до макушки с волосами, как у жителей набора (их рост тоже с
   волосами): масштаб 1,75 м / 1,7 м ÷ 5,03 ≈ 0,205. */
export const ROST_MODELI = {
  geroy: 5.03, mag: 3.1, soldat: 3.11, rycar: 3.11, rabochiy: 3.17, gorozhanka: 3.05,
  /* Жители на риге героя (Глаза, 27.10): тело одно, 4,84 до макушки; каска
     Монтёра (+0,10) и фуражка контролёра (+0,04) в рост не входят. */
  selyanin: 4.84, sheptun: 4.84, montyor: 4.84, kontrolyor: 4.84,
  /* Жительницы (второй круг 27.10): то же тело 4,84; платок Нюры и каска
     Монтёрши (+0,10) в рост не входят. */
  nyura: 4.84, dasha: 4.84, montyorsha: 4.84,
};

/* Модель → ряд роста (ROST): кто мужчина, кто женщина, кто страж. */
export const RYAD_ROSTA = {
  gorozhanka: 'zhen', nyura: 'zhen', dasha: 'zhen', montyorsha: 'zhen',
  rabochiy: 'muzh', selyanin: 'muzh', sheptun: 'muzh', montyor: 'muzh',
  soldat: 'strazh', rycar: 'strazh', kontrolyor: 'strazh',
};

/* Рост в метрах: герой — 1,75; страж 1,78–1,84; мужчины 1,70–1,85,
   женщины 1,60–1,72. Внутри диапазона — по клетке дома (детерминированно:
   один и тот же житель всегда одного роста); облик житела (oblik.rost <1 —
   ниже, >1 — выше) сдвигает его к краю диапазона. */
export const ROST = { geroy: [1.75, 1.75], strazh: [1.78, 1.84], muzh: [1.7, 1.85], zhen: [1.6, 1.72] };

const hesh = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

export function rostAktyora(kind, model, obj = null) {
  const r = kind === 'player' ? ROST.geroy : ROST[RYAD_ROSTA[model] || 'strazh'];
  const hx = obj ? Math.floor((obj.homeX ?? (obj.home && obj.home.x) ?? obj.x ?? 0) / 32) : 0;
  const hy = obj ? Math.floor((obj.homeY ?? (obj.home && obj.home.y) ?? obj.y ?? 0) / 32) : 0;
  let k = hesh(hx, hy);
  const oblik = obj && obj.oblik && obj.oblik.rost;
  if (oblik) k = Math.min(1, Math.max(0, 0.5 + (oblik - 1) * 5));
  return r[0] + (r[1] - r[0]) * k;
}

/* Масштаб узла фигуры: рост в метрах → единицы вида → доля роста модели. */
export function masshtabAktyora(kind, model, obj = null) {
  return ed(rostAktyora(kind, model, obj)) / (ROST_MODELI[model] || 3.1);
}
