/*
 * «Двор алхимика»: каким способом прошёл (для экрана итога и проверки).
 *
 * Мир за кадр сам не знает, что такое «способ», — он знает события. Здесь
 * они складываются в след: что из цепочек двора случилось и когда. Зовётся
 * шагом мира (src/mir/shag.js) только на этаже с флагом `dvor`; без DOM,
 * чтобы проверка (tests/dvor.mjs) читала то же, что экран.
 *
 *   ogon     прогорела бревенчатая стена (угли) или вскрыта бочка масла;
 *   tok      страж убит разрядом (цепь по воде);
 *   par      облако пара встало над стражей у двери, пока они живы;
 *   otvlech  копна занялась (от свечи или огня) — стражам есть что тушить;
 *   obryv    страж сорвался с края.
 * Способ прохода — первое из случившегося до того, как взят кристалл.
 */

import { TILE, TILE_SIZE } from './level.js';

export const SPOSOBY = {
  ogon: 'ОГОНЬ: МАСЛО У ЗАДНЕЙ СТЕНЫ',
  tok: 'ТОК ПО ЛУЖЕ',
  par: 'ПАР ИЗ ЛУЖИ',
  otvlech: 'ГОРЯЩАЯ КОПНА ОТВЛЕКЛА СТРАЖУ',
  obryv: 'СТРАЖ СОРВАЛСЯ С КРАЯ',
  /* 11.12: земля из Двора дробит бревно (khimiya, crush) — стена сарая
     проламывается одним залпом, громко. Новая стихия — новый способ в
     старом месте (Prey), и квитанция его называет. */
  prolom: 'ЗЕМЛЯ: ПРОЛОМ В СТЕНЕ',
};

export function zametitDvor(world) {
  if (!world.level || !world.level.dvor) return;
  const sled = world.dvorSled || (world.dvorSled = { bylo: {}, kristall: null });
  const otmetit = (id) => { if (!(id in sled.bylo)) sled.bylo[id] = world.time; };
  for (const e of world.events) {
    if (e.type === 'ugli' || (e.type === 'maslo' && e.ogon)) otmetit('ogon');
    if (e.type === 'kill' && e.cause === 'chain') otmetit('tok');
    if (e.type === 'chain') otmetit('tok');
    if (e.type === 'obekt-podzhog' || (e.type === 'altered' && e.tile === TILE.HAY)) otmetit('otvlech');
    if (e.type === 'upal' && e.kto === 'zhivoy') otmetit('obryv');
    /* Бревно снесено ударом (обломки), а не сгорело (угли). */
    if (e.type === 'altered' && e.tile === TILE.LOG && world.events.some((b) => b.type === 'boulder')) otmetit('prolom');
    if (e.type === 'core-taken' && sled.kristall === null) sled.kristall = world.time;
  }
  /* Пар: облако над постом живого стража — ближе полутора клеток. */
  for (const c of world.clouds) {
    if (c.kind !== 'steam' || c.life < 0.5) continue;
    for (const g of world.enemies) {
      if (!g.alive || !g.home) continue;
      if (Math.hypot(c.x - g.home.x, c.y - g.home.y) < 1.5 * TILE_SIZE) otmetit('par');
    }
  }
}

/* Способ прохода: первое случившееся до кристалла; null — напролом. */
export function sposobDvora(world) {
  const sled = world.dvorSled;
  if (!sled) return null;
  const do_ = sled.kristall === null ? Infinity : sled.kristall;
  let luchshiy = null;
  for (const [id, t] of Object.entries(sled.bylo)) {
    if (t > do_) continue;
    if (!luchshiy || t < sled.bylo[luchshiy]) luchshiy = id;
  }
  return luchshiy;
}

/* Сколько способов осталось не испробованными — для «есть ещё N». */
export function ostalosSposobov(world) {
  const sled = world.dvorSled;
  const bylo = sled ? Object.keys(sled.bylo) : [];
  return Object.keys(SPOSOBY).filter((id) => !bylo.includes(id));
}
