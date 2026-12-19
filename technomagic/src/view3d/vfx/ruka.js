/*
 * Стихия в руке — картинка (06.10). Отзыв Сергея 04.10, часть 5: когда
 * мутишь заклинание, его видно сразу в мире — огненный шар горит, лёд —
 * лёд. Последствия в мире (свет, треск, слова стражи) — src/mir/ruka.js;
 * здесь только вид у навершия посоха:
 *
 *   ОГОНЬ    язык пламени (plamya-petlya) и тёплый свет;
 *   ВОДА     иней кольцом (frostbloom петлёй) — «лёд — лёд»;
 *   ВЕТЕР    клуб воздуха (par-oblako, прозрачный);
 *   ЗЕМЛЯ    пыль (dustimpact петлёй);
 *   МОЛНИЯ   дуга (arclightning петлёй).
 *
 * Набранная очередь — в полный размер, каждая стихия чуть в стороне по
 * кругу у навершия; та, что набирается, растёт с заполнением. Однократные
 * атласы крутятся петлёй со своей фазой. Свет — один на руку, цветом
 * последней стихии (12 мест под свет, engine.js MAX_LIGHTS, — беречь).
 *
 * Пока атласа нет — рисуется только свет: шарики очереди над головой
 * (igra/metki.js) остаются и без атласа.
 */

import { ELEMENTS, CHARGE_STEP } from '../../vendor/khimiya@1.4.1/magic.js';
import { C } from '../scena/obshchee.js';
import { ATLASY, atlas } from './atlasy.js';
import { sprayt } from './ogon.js';

/* Вид каждой стихии: атлас, размер кадра в клетках, цвет, прозрачность,
   сила света. */
export const RUKA_VID = {
  fire: { atlas: 'plamya-petlya', size: 1.0, color: [1, 0.85, 0.62], alpha: 0.95, svet: 1.4 },
  /* Цвет больше 1 — ярче атласа: на голубом свечении навершия вода и
     молния в 1:1 тонули (кадры 06.10). */
  water: { atlas: 'frostbloom', size: 1.15, color: [1.1, 1.45, 1.6], alpha: 1, svet: 0.7 },
  wind: { atlas: 'par-oblako', size: 1.2, color: [0.8, 1, 0.88], alpha: 0.55, svet: 0.35 },
  earth: { atlas: 'dustimpact', size: 1.1, color: [0.95, 0.75, 0.5], alpha: 0.8, svet: 0.35 },
  bolt: { atlas: 'arclightning', size: 1.25, color: [1.8, 1.7, 1.1], alpha: 1, svet: 1.1 },
};

/*
 * Кадр петлёй. Петля атласа — как есть. Однократная вспышка (иней,
 * пыль, дуга) — вспыхивает и гаснет, и прокрученная целиком полпрохода
 * была пустой: на кадре 06.10 вода и молния в руке не читались. Поэтому
 * берётся только яркая середина (RUKA_OKNO долей прохода) туда-обратно.
 */
export const RUKA_OKNO = [0.15, 0.5];
function kadrPetlyoy(a, t) {
  if (a.loop) {
    const u = ((t % a.dur) + a.dur) % a.dur;
    return Math.min(a.frames - 1, Math.floor((u / a.dur) * a.frames));
  }
  const lo = Math.floor(a.frames * RUKA_OKNO[0]);
  const hi = Math.max(lo + 1, Math.floor(a.frames * RUKA_OKNO[1]));
  const span = hi - lo;
  const step = Math.floor(((t % a.dur) + a.dur) % a.dur / a.dur * a.frames);
  const k = step % (2 * span);
  return lo + (k < span ? k : 2 * span - k);
}

/* Что в руке и насколько: [{ el, k }] — очередь k = 1, набираемая — по
   заполнению. */
export function rukaSostav(player) {
  if (!player || !player.alive) return [];
  const out = player.stack.map((el) => ({ el, k: 1 }));
  if (player.chargeLeft > 0 && player.charging) {
    const fill = 1 - player.chargeLeft / CHARGE_STEP;
    out.push({ el: player.charging, k: 0.35 + 0.65 * Math.max(0, Math.min(1, fill)) });
  }
  return out;
}

/*
 * sprites, lights — списки кадра (zhivaya.js); tip — [x, y, z] навершия;
 * shar(colour, pos, r) — светящийся шар цветом стихии под атласом (узел
 * сцены ставит вызывающий): атласы вспышек (иней, пыль, дуга) в петле
 * читаются слабо, а цвет шара отличает стихии и без атласа (кадры 06.10:
 * земля и молния у навершия без шара не читались вовсе).
 * Возвращает число нарисованных спрайтов (свет и шар есть и без атласа).
 */
export function rukaVid(sprites, lights, player, tip, time, shar = null) {
  const sostav = rukaSostav(player);
  if (!sostav.length) return 0;
  const [x, y, z] = tip;
  let n = 0;
  sostav.forEach(({ el, k }, i) => {
    const v = RUKA_VID[el];
    if (!v) { console.warn(`vfx: нет вида руки для «${el}»`); return; }
    /* Несколько стихий — по кругу у навершия, медленно вращаются. */
    const a = time * 1.6 + (i * Math.PI * 2) / sostav.length;
    const r = sostav.length > 1 ? 0.12 : 0;
    const sx = x + Math.cos(a) * r, sz = z + Math.sin(a) * r;
    /* Пламя стоит на навершии (pivot снизу); остальное — над ним, а не
       поверх: голубое свечение навершия забивало стихию (кадр 06.10). */
    const sy = v.atlas === 'plamya-petlya' ? y : y + 0.3 * k;
    if (shar && ELEMENTS[el]) shar(ELEMENTS[el].colour, [sx, v.atlas === 'plamya-petlya' ? y + 0.14 : sy, sz], 0.05 * k);
    if (!atlas(v.atlas)) return;
    const A = ATLASY[v.atlas];
    const frame = kadrPetlyoy(A, time + i * 0.37);
    const h = v.size * k;
    sprayt(sprites, v.atlas, frame, sx, sy, sz, h * (A.cw / A.ch), h, v.color, v.alpha, v.atlas === 'plamya-petlya' ? 0 : 0.8);
    n += 1;
  });
  const last = sostav[sostav.length - 1];
  const v = RUKA_VID[last.el];
  if (v && ELEMENTS[last.el]) {
    const flick = 0.85 + 0.15 * Math.sin(time * 13.7) * Math.sin(time * 7.1);
    lights.push({ pos: [x, y + 0.1, z], color: C(ELEMENTS[last.el].colour), power: v.svet * last.k * flick, range: 3.4 });
  }
  return n;
}
