/*
 * ПИЛОТ ОБЛИКА (16.12, Сергей: «внешний вид нужно получше сделать»).
 *
 * Три тона кадра — только свет и цвет, механика и зрение стражи те же.
 * По умолчанию — c (выбор Сергея 16.12); ?oblik=a|b — отбраковка,
 * ?oblik=0 — прежний тон (ОБЫЧНЫЙ — числа renderer.js и POSTFS до пилота).
 *
 * Образцы (что взято):
 *   a — Zelda: A Link Between Worlds: ясный высокий день, насыщенная
 *       трава, тёплое солнце сверху-слева, почти без мглы и виньетки;
 *   b — Tunic: низкое золотое солнце, тёплые блики и бирюзовые тени,
 *       тёплая дымка вдали, мягкое свечение;
 *   c — Death's Door: приглушённый серо-холодный мир, жёсткий контраст,
 *       тёмная мгла, огни и магия горят ярче всего в кадре.
 */

export const OBYCHNYY = {
  grade: { shadow: [0.86, 0.95, 1.12], light: [1.1, 1, 0.86], curve: 0.22, sat: 1 },
};

export const OBLIKI_VIDA = {
  a: {
    imya: 'Ясный день', obrazec: 'Zelda: A Link Between Worlds',
    sky: [0.46, 0.5, 0.56], ground: [0.16, 0.14, 0.11],
    moonDir: [-0.55, 0.8, 0.25], moonColor: [0.82, 0.8, 0.74],
    fog: [0.5, 0.57, 0.64], fogK: 1.6,
    bloom: 0.45, vignette: 0.04, grass: 1.15,
    grade: { shadow: [0.96, 0.99, 1.04], light: [1.03, 1.01, 0.97], curve: 0.24, sat: 1.15 },
  },
  b: {
    imya: 'Тёплое утро', obrazec: 'Tunic',
    sky: [0.48, 0.44, 0.42], ground: [0.16, 0.12, 0.08],
    moonDir: [-0.75, 0.45, 0.45], moonColor: [1.15, 0.82, 0.55],
    fog: [0.42, 0.34, 0.3], fogK: 1.1,
    bloom: 1.25, vignette: 0.14, grass: 1.1,
    grade: { shadow: [0.82, 0.98, 1.08], light: [1.16, 1.02, 0.8], curve: 0.25, sat: 1.12 },
  },
  c: {
    imya: 'Сумрак и огни', obrazec: "Death's Door",
    sky: [0.2, 0.22, 0.26], ground: [0.07, 0.07, 0.08],
    moonDir: [-0.3, 0.85, 0.45], moonColor: [0.55, 0.58, 0.66],
    fog: [0.05, 0.055, 0.065], fogK: 0.85,
    bloom: 1.5, vignette: 0.3, grass: 0.8,
    grade: { shadow: [0.9, 0.94, 1.02], light: [1.12, 1.02, 0.9], curve: 0.4, sat: 0.72 },
  },
};

/* 16.12, 20:27 Сергей выбрал C «сумрак и огни» (отметка хаба
   technomagic-oblik-prologa:oblik=c) — теперь это вид по умолчанию.
   ?oblik=0 — прежний тон (для сравнения кадров), a и b — в отбраковке,
   оставлены словом адреса, не удалены. */
export const OBLIK_PO_UMOLCHANIYU = 'c';

export function oblikVidaIzAdresa(search = typeof location !== 'undefined' ? location.search : '') {
  const m = String(search || '').match(/[?&]oblik=([abc0])\b/i);
  if (!m) return OBLIK_PO_UMOLCHANIYU;
  return m[1] === '0' ? null : m[1].toLowerCase();
}

export const OBLIK_VIDA = OBLIKI_VIDA[oblikVidaIzAdresa()] || null;

const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

/* До того, как кадр запомнит дневные числа (igra/kadr.js, DAY и FOG). */
export function postavitOblikVida(gl, o = OBLIK_VIDA) {
  if (!o) return;
  gl.sky = [...o.sky];
  gl.ground = [...o.ground];
  gl.moonDir = norm(o.moonDir);
  gl.moonColor = [...o.moonColor];
  gl.fog = [...o.fog];
}

/* Параметры сведения для обычного кадра игры. */
export function svedenie(base, o = OBLIK_VIDA) {
  if (!o) return base;
  const fr = base.fogRange && base.fogRange.map((v) => v * o.fogK);
  return { ...base, fogRange: fr, bloom: o.bloom, vignette: o.vignette, grade: o.grade };
}
