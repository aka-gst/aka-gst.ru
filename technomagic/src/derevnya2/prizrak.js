/*
 * ПРОШЛЫЕ «Я» — ПРИЗРАК В МИРЕ (этап 14, 27.10; канон — docs/MIR.md
 * «Прошлые „я“»: на 2-м прохождении по деревне ходит призрак героя из
 * 1-го и повторяет то, что тот делал — поджигает тот же сарай, идёт тем же
 * путём; на 3-м ходят оба прошлых. Для жителей петли герой — их ад и
 * легенда: «Будка» из рассказа IDDQD собирает нового робота по записям
 * прошлых).
 *
 * Призраки — level.prizraki (src/derevnya2/prohody.js, derevnya2Dlya: две
 * последние записи до этого прохождения, src/derevnya2/prizrak-vydumka.js,
 * prizrakiDlya). В мире — только курсоры (world.prizraki: где стоит, какое
 * дело следующее): запись лежит в уровне, кольцо её не копирует.
 *
 *   путь  по часам мира (world.time) — та же секунда, что в прошлый раз;
 *   дела  в ту же секунду — ВИД БЕЗ ПОСЛЕДСТВИЙ (решение Сергея 27.10,
 *         вечер, п.5: «призрак не открывает пути и не выполняет заданий за
 *         игрока»). «Легло» — замах посоха и вспышка того вещества в той
 *         точке (кольцо удара цвета вещества, src/mir/zvuk-chasticy.js, pop:
 *         вид рисует его вспышкой атласа, src/view3d/vfx/vspyshki.js), но
 *         land не зовётся: клетки слоя не горят, лужа не ложится, щиток не
 *         замыкается, свеча не гаснет — квест и путь этого не видят. До
 *         27.10 призрак повторял дела по-настоящему и выключал силовую за
 *         игрока: путь «щиток» на 2-м проходился 1 из 3. Удар, кража и
 *         банка — только замах и ноша: банку на постаменте призрак не уносит;
 *   стража видит его как ад и кару: крестится, бежит прочь, без боя
 *         (src/derevnya2/prizrak-strah.js) — и громко, словами (список на
 *         озвучку docs/OZVUCHIT-PROSHLOE.md);
 *   не мешает пути: ни стена, ни цель — его нет ни в телах, ни в сетке.
 * Конец записи — призрак ушёл с банкой (vidim = false).
 *
 * Здесь же шаг записи нынешнего прохождения (src/derevnya2/prizrak-
 * zapis.js) и реплики жителей на прошлое (src/derevnya2/legenda.js) — один
 * вызов из шага мира (src/mir/shag.js), только на этаже v2.
 *
 * Поломки для проверки: PRIZRAKI.on = false — призрака нет (кадр без
 * него); PRIZRAKI.dela = false — ходит, но дел не показывает (вспышки нет);
 * PRIZRAKI.mir = true — как до 27.10: дела по-настоящему, мир отвечает
 * (tests/prizrak.mjs: сарай загорается; tests/prizrak-dela.mjs: щиток на 2-м
 * ломается, задание засчитано делом призрака).
 */

import { TILE_SIZE } from '../level.js';
import { substanceOf } from '../vendor/khimiya@1.4.1/magic.js';
import { land } from '../mir/sled.js';
import { pop } from '../mir/zvuk-chasticy.js';
import { hasSight } from '../mir/telo.js';
import { speak } from '../vospriyatie/tolchok.js';
import { shagZapisi, gdeV, IGRAET } from './prizrak-zapis.js';
import { shagLegendy } from './legenda.js';

export const PRIZRAKI = { on: true, dela: true, mir: false, strah: true };
export const CHISLA_PRIZRAKA = {
  VIDIT: 6,      /* клеток: дальше страж призрака не замечает */
  KREST: 1.2,    /* с: крестится на месте */
  BEG: 3.5,      /* с: бежит прочь */
  KD: 14,        /* с: один страж пугается не чаще */
};
/* Окрики стражи при виде призрака — черновик сессии (docs/OZVUCHIT-PROSHLOE.md). */
export const SLOVA_STRAHA = [
  'Свят-свят! Опять он!',
  'Чур меня, чур! Это ж тот, прошлый!',
  'Господи, помилуй. Он же сгорел тогда',
];

function nachat(world) {
  const t = world.time || 0;
  world.prizraki = world.level.prizraki.map((pr, n) => {
    const g = { n, k: pr.k, i: 0, x: 0, y: 0, z: 0, angle: 0, vidim: false, nesyot: false, flash: 0, swing: 0, prizrak: true };
    /* Мир начат не с нуля (сохранение до этапа 14): прошлые дела уже в
       нём — не повторять их пачкой в первый кадр. */
    const dela = pr.zapis.dela;
    while (g.i < dela.length && dela[g.i].t < t - 0.25) g.i += 1;
    return g;
  });
  world.prizrakSchet = { del: 0, leglo: 0, strah: 0 };
}

const v = (n) => (n === undefined ? null : n);

function sdelat(world, g, d) {
  const s = world.prizrakSchet;
  s.del += 1;
  if (d.vid === 'V') { g.angle = d.ugol; g.flash = 0.35; }
  else if (d.vid === 'U' || d.vid === 'K') { g.angle = Math.atan2(d.y - g.y, d.x - g.x); g.swing = 0.45; }
  else if (d.vid === 'B') g.nesyot = true;
  else if (d.vid === 'L') {
    g.angle = Math.atan2(d.y - g.y, d.x - g.x);
    g.flash = 0.35;
    if (PRIZRAKI.dela) {
      const kletki = d.kletki.filter((i) => i >= 0 && i < world.w * world.h);
      const sub = substanceOf(d.stihii);
      if (sub && kletki.length) {
        if (PRIZRAKI.mir) {
          /* Как до 27.10 — только для контроля в проверках. */
          IGRAET.on = true;
          try {
            land(world, kletki, sub, { x: d.x, y: d.y, r: TILE_SIZE * 1.2 });
          } finally {
            IGRAET.on = false;
          }
        } else {
          /* Вид без последствий: вспышка вещества там, где у героя легло. */
          pop(world, d.x, d.y, TILE_SIZE * 0.9, sub.colour);
        }
        s.leglo += 1;
      }
    }
  }
  world.events.push({ type: 'prizrak', chto: d.vid, k: g.k, x: g.x, y: g.y, cx: v(d.x), cy: v(d.y), stihii: d.stihii || null });
}

/* Стража видит призрака: крестится и бежит (движение — prizrak-strah.js). */
function strahStrazhi(world) {
  const t = world.time;
  const K = CHISLA_PRIZRAKA;
  for (const g of world.prizraki) {
    if (!g.vidim) continue;
    for (const e of world.enemies) {
      if (!e.alive || e.downed > 0 || e.state === 'chase' || e.strah || (e.strahKd || 0) > t) continue;
      if (Math.hypot(e.x - g.x, e.y - g.y) > K.VIDIT * TILE_SIZE) continue;
      if (!hasSight(world, e.x, e.y, g.x, g.y)) continue;
      e.strah = { krest: t + K.KREST, do: t + K.KREST + K.BEG, ox: g.x, oy: g.y };
      e.strahKd = t + K.KREST + K.BEG + K.KD;
      const tekst = SLOVA_STRAHA[world.prizrakSchet.strah % SLOVA_STRAHA.length];
      world.prizrakSchet.strah += 1;
      speak(world, e, tekst, 'guard', 'prizrak');
      world.events.push({ type: 'prizrak', chto: 'strah', k: g.k, x: e.x, y: e.y });
    }
  }
}

function shagPrizrakov(world, dt) {
  if (!world.prizraki || world.prizraki.length !== world.level.prizraki.length) nachat(world);
  const t = world.time;
  for (const g of world.prizraki) {
    const zap = world.level.prizraki[g.n].zapis;
    g.flash = Math.max(0, g.flash - dt);
    g.swing = Math.max(0, g.swing - dt);
    const m = gdeV(zap, t);
    g.vidim = Boolean(m) && t <= zap.konec;
    if (m) {
      g.x = m.x; g.y = m.y; g.z = m.z;
      if (m.ugol !== null && !(g.flash > 0) && !(g.swing > 0)) g.angle = m.ugol;
    }
    if (world.state !== 'play') continue;
    const dela = zap.dela;
    while (g.i < dela.length && dela[g.i].t <= t) {
      sdelat(world, g, dela[g.i]);
      g.i += 1;
    }
  }
  if (PRIZRAKI.strah) strahStrazhi(world);
}

/* Шаг мира (src/mir/shag.js): запись, призраки, реплики на прошлое. */
export function shagProshlogo(world, dt) {
  if (!world.level || !world.level.derevnya2) return;
  shagZapisi(world);
  if (PRIZRAKI.on && world.level.prizraki && world.level.prizraki.length) shagPrizrakov(world, dt);
  shagLegendy(world, dt);
}

/* Видимые призраки — для вида и проверок. */
export const vidimyePrizraki = (world) => (PRIZRAKI.on && world && world.prizraki ? world.prizraki.filter((g) => g.vidim) : []);
