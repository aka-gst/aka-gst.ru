/*
 * СВЕТ СЦЕНЫ ПО ЧАСТИ СУТОК (этап 18, 27.10; часы — src/chasy.js).
 *
 * Правило зрения меняется ступенькой на переходе части суток (Deathloop):
 * svetSutok — 1, 1, 0,6, 0,3. Картинка идёт за правилом, но не прыгает:
 * множители к небу, земле (отражённый свет на бока) и луне подтягиваются к
 * своей части за ~2 с. Ночь — холодная и темнее, а не чёрная: стены и пол
 * читаются (приёмка Глаз 03.10 про ночь «Башни» — та же беда, тот же ответ),
 * а огонь и фонари на её фоне ярче. Этаж без часов — все множители 1.
 */

import { chastDnya } from '../../chasy.js';

const ODIN = { sky: [1, 1, 1], ground: [1, 1, 1], moon: [1, 1, 1], grass: 1 };
export const SVET_SUTOK = {
  utro: { sky: [1.08, 1.0, 0.92], ground: [1.05, 1.0, 0.95], moon: [1.12, 1.02, 0.88], grass: 1 },
  den: ODIN,
  vecher: { sky: [0.95, 0.66, 0.55], ground: [0.85, 0.62, 0.52], moon: [1.0, 0.62, 0.42], grass: 0.85 },
  noch: { sky: [0.45, 0.5, 0.78], ground: [0.55, 0.58, 0.8], moon: [0.4, 0.48, 0.82], grass: 0.7 },
};

/* Переход: доля пути за секунду мира (экспонента, ~2 с до 95 %). */
const SKOROST = 1.5;
let tek = null;
let byloT = null;
let byliMir = null;

const smeshat = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

export function svetSutokSceny(world) {
  const c = world && chastDnya(world);
  const cel = c ? SVET_SUTOK[c.id] : ODIN;
  const t = world ? world.clock || 0 : 0;
  /* Новый мир или скачок часов назад (кольцо, загрузка) — сразу на месте. */
  if (!tek || byliMir !== world || byloT === null || t < byloT || t - byloT > 5) {
    tek = { sky: cel.sky.slice(), ground: cel.ground.slice(), moon: cel.moon.slice(), grass: cel.grass };
  } else {
    const k = 1 - Math.exp(-SKOROST * (t - byloT));
    tek = { sky: smeshat(tek.sky, cel.sky, k), ground: smeshat(tek.ground, cel.ground, k), moon: smeshat(tek.moon, cel.moon, k), grass: tek.grass + (cel.grass - tek.grass) * k };
  }
  byloT = t;
  byliMir = world;
  return tek;
}
