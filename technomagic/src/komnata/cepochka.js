/*
 * «Комната»: первая минута — одна поставленная цепочка (разбор Fable
 * 27.11, п.1: «свеча на бочке у сена → ПУСК → пожар → стража с вёдрами»).
 *
 * Пока свеча горит на бочке и не прошло CEPOCHKA.do секунд, у мира есть
 * подсказка с целью — бочка (world.hint, aim: true). Её читают:
 *   прицел   — keyboardAim/stickAim (src/aim.js): ПУСК без наводки летит в
 *              бочку, а не в стража (живой ввод 21.11: первый ветер со
 *              старта автоприцелом бил в стражу и швырял её о стену);
 *   камера   — первый кадр держит героя и бочку (src/view3d/igra/kadr.js);
 *   экран    — подпись над бочкой.
 * Свеча упала, погасла или вышло время — подсказки нет, прицел прежний.
 * Без DOM: зовётся шагом мира (src/mir/shag.js), проверка — tests/komnata.mjs.
 *
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: CEPOCHKA.on = false — первый ПУСК со старта уходит
 * в стражу, копна не горит (tests/komnata.mjs, «первая минута» краснеет).
 */

import { TILE_SIZE } from '../level.js';

export const CEPOCHKA = { on: true, do: 60 };
/*
 * ЗАМЕДЛЕНИЕ НА ЦЕПОЧКЕ (разбор Fable, «Добавить»: «повтор цепочки в
 * замедлении при ≥3 звеньях»). Сделано живым замедлением, а не повтором:
 * свеча подожгла сено после ветра в бочку — четыре звена — и мир на
 * ZAMEDLENIE.sek секунд идёт в 0,35 (world.slow, src/mir/shag.js; то же
 * замедление, что у цепочек с жертвой, — там оно только «если добило
 * живого», а здесь никто не гибнет и оно не включалось). Повтор со снимка
 * не сделан: мир пересчитался бы заново (случайность ИИ, тела Rapier) и
 * повтор мог показать не то, что было, — docs/OSTATOK-2026-11-27.md.
 */
export const ZAMEDLENIE = { on: true, sek: 1.1 };
export const SHAG_CEPOCHKI = 'komnata-svecha';

export function podvestiCepochku(world) {
  if (!world.level || !world.level.komnata) return;
  zamedlitNaCepochke(world);
  const h = world.hint;
  if (h && h.step !== SHAG_CEPOCHKI) return;
  const obekty = world.obekty || [];
  const svecha = obekty.find((o) => o.vid === 'svecha');
  const bochka = obekty.find((o) => o.vid === 'bochka');
  const stoit = svecha && bochka && svecha.zhiv && svecha.ogon && !svecha.lezhit && bochka.zhiv;
  if (!CEPOCHKA.on || !stoit || world.time > CEPOCHKA.do) {
    if (h) world.hint = null;
    return;
  }
  const cell = [Math.floor(bochka.x / TILE_SIZE), Math.floor(bochka.y / TILE_SIZE)];
  if (!h) {
    world.hint = { step: SHAG_CEPOCHKI, text: 'СВЕЧА НА БОЧКЕ', cell, target: { x: bochka.x, y: bochka.y }, aim: true, since: world.time };
  } else {
    h.cell = cell;
    h.target = { x: bochka.x, y: bochka.y };
  }
}

/* Свеча подожгла сено — цепочка доиграла сама: замедлить, один раз за мир. */
function zamedlitNaCepochke(world) {
  if (!ZAMEDLENIE.on || world.komnataZamedleno) return;
  const podzhog = world.events.find((e) => e.type === 'obekt-podzhog' && e.vid === 'svecha');
  if (!podzhog) return;
  world.komnataZamedleno = true;
  world.slow = Math.max(world.slow || 0, ZAMEDLENIE.sek);
  world.events.push({ type: 'slow', rules: ['veter', 'bochka', 'svecha', 'seno'], cause: 'cepochka' });
}
