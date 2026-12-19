/*
 * «Свеча»: каким способом уронил свечу — для квитанции, копилки и молвы
 * (11.12). Обход хаба: третья дверь проходилась за секунду одним ветром и
 * кончалась безымянной карточкой «ЭТАЖ СДАН» — возвращаться незачем. А
 * физика уже знает больше одного ответа (trash/pult/svecha-perebor.mjs):
 *
 *   veter   ветер выбил бочку — свеча легла фитилём в сено;
 *   ogon    огонь сжёг опору — свеча упала и погасла;
 *   kamen   земля разбила опору;
 *   tok     ток разорвал опору (в хабе молнии нет — способ не в счёт);
 *   bochka  другую бочку катнули в опору — физикой, без удара по ней.
 *
 * Способ — что последним ударило опору (бочку под свечой) до падения
 * свечи; удара не было, а свеча упала — значит, сбили другим предметом.
 * Без DOM: проверка (tests/svecha-sposoby.mjs) читает то же, что экран.
 * Образец Hitman — у места несколько исходов, и их собирают; Breath of the
 * Wild — физика как второй ответ на ту же задачу.
 */

export const SVECHA_SLED = { on: true };

export const SPOSOBY_SVECHI = {
  veter: 'ВЕТЕР ВЫБИЛ БОЧКУ — СВЕЧА В СЕНО',
  ogon: 'ОГОНЬ СЖЁГ ОПОРУ',
  kamen: 'ЗЕМЛЯ РАЗБИЛА ОПОРУ',
  tok: 'ТОК РАЗОРВАЛ ОПОРУ',
  bochka: 'БОЧКОЙ В БОЧКУ',
};
/* Какая стихия нужна способу: без неё в забеге способ не считаем. */
const NUZHNO = { veter: 'wind', ogon: 'fire', kamen: 'earth', tok: 'bolt' };
const PO_CHERTE = { gust: 'veter', burn: 'ogon', crush: 'kamen', shock: 'tok' };

export function dostupnyeSvechi(elements) {
  return Object.keys(SPOSOBY_SVECHI).filter((s) => !NUZHNO[s] || (elements || []).includes(NUZHNO[s]));
}

export function zametitSvechu(world) {
  if (!SVECHA_SLED.on || !world.obekty || !world.level || !world.level.svecha) return;
  let sled = world.svechaSled;
  if (!sled) {
    const svecha = world.obekty.find((o) => o.vid === 'svecha');
    if (!svecha) return;
    /* Опора — ближняя к свече бочка на старте. */
    let opora = null, best = Infinity;
    for (const o of world.obekty) {
      if (o.vid !== 'bochka') continue;
      const d = Math.hypot(o.x - svecha.x, o.y - svecha.y);
      if (d < best) { best = d; opora = o; }
    }
    sled = world.svechaSled = { svecha: svecha.id, opora: opora && opora.id, udar: null, sposob: null };
  }
  if (sled.sposob) return;
  for (const e of world.events) {
    if (e.type === 'obekt-udar' && e.id === sled.opora) {
      const ch = (e.cherty || []).find((c) => PO_CHERTE[c]);
      if (ch) sled.udar = PO_CHERTE[ch];
    }
    if (e.type === 'obekt-upal' && e.id === sled.svecha) sled.sposob = sled.udar || 'bochka';
  }
}

export function sposobSvechi(world) {
  return (world.svechaSled && world.svechaSled.sposob) || null;
}
