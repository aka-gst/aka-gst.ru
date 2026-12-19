/*
 * «МЕМОРИЯ» — ЧЕТЫРЕ КОНЦА И ИХ СЛЕД В ПАМЯТИ (этап 12, 27.10; канон —
 * docs/SYUZHET.md §3.4 пп.5–7, §10 пп.1, 2, 4). Без DOM: экран —
 * src/glavnoe/final.js, строки — src/final/stroki.js.
 *
 * Каждый конец пишет в мешок «навсегда» v2 (src/pamyat/reestr.js):
 *   всегда       final.konec = id, final.koncy += id;
 *   seans        «Ещё сеанс» — новая игра с памятью: final.seansov + 1,
 *                деревня откатывается к утру прибытия (номер прохождения 1,
 *                история, пути, стихии, записи призраков, банки, выдумка —
 *                стираются: «большой перерасчёт»); книжка, ведомость сбыта и
 *                концы — остаются. Сбыт помнит всё, что ты продал.
 *   smena        «Смена» — то же утро, плюс final.smena: рассказчик
 *                следующего прохождения — герой (src/rasskazchik/stroki-smena.js).
 *   otklyuchit   «Отключить» — final.otklyucheno; без продолжения: память
 *                деревни не трогается, меню говорит «свет отключён».
 *   otdat        «Отдать» — final.otdal = sheptuny | montery | sbyt и
 *                proshloe.banka:3 = gildii | sbyt.
 * В счётчик — только id конца (и кому отдал): свод п.30.
 */

import { chitatNavsegda, zapisatNavsegda } from '../pamyat/navsegda.js';

const ETAZH = 'derevnya2';
export const KONCY_ID = ['seans', 'smena', 'otklyuchit', 'otdat'];
export const KOMU = ['sheptuny', 'montery', 'sbyt'];

/* Что стирает «большой перерасчёт» (утро прибытия). */
const UTRO = ['derevnya.', 'proshloe.'];

export function vybratKonec(store, konec, { komu = null } = {}) {
  if (!KONCY_ID.includes(konec)) throw new Error(`«Мемория»: конца «${konec}» нет (есть ${KONCY_ID.join(', ')})`);
  if (konec === 'otdat' && !KOMU.includes(komu)) throw new Error(`«Мемория»: отдать — кому? (${KOMU.join(', ')})`);
  if (!store) return { zapisano: false };
  const f = chitatNavsegda(store, ETAZH);
  const koncy = Array.isArray(f['final.koncy']) ? f['final.koncy'].filter((k) => KONCY_ID.includes(k)) : [];
  if (!koncy.includes(konec)) koncy.push(konec);
  const izm = { 'final.konec': konec, 'final.koncy': koncy };
  if (konec === 'seans' || konec === 'smena') {
    for (const imya of Object.keys(f)) if (UTRO.some((p) => imya.startsWith(p))) izm[imya] = undefined;
    izm['derevnya.prohod'] = 1;
    /* Ведомость сворачивается в итог (sbyt.prohod:0): новое 1-е прохождение
       запишет своё в sbyt.prohod:1 и не затрёт прежний круг. */
    const itog = { v: 0, z: 0, o: 0 };
    for (const [imya, z] of Object.entries(f)) {
      if (!/^sbyt\.prohod:\d+$/.test(imya) || !z || typeof z !== 'object') continue;
      itog.v += Number(z.v) || 0; itog.z += Number(z.z) || 0; itog.o += Number(z.o) || 0;
      izm[imya] = undefined;
    }
    if (itog.v || itog.z || itog.o) izm['sbyt.prohod:0'] = itog;
    if (konec === 'seans') izm['final.seansov'] = (Number(f['final.seansov']) || 0) + 1;
    izm['final.smena'] = konec === 'smena' ? true : undefined;
    izm['final.otklyucheno'] = undefined;
  } else if (konec === 'otklyuchit') {
    izm['final.otklyucheno'] = true;
  } else {
    izm['final.otdal'] = komu;
    izm['proshloe.banka:3'] = komu === 'sbyt' ? 'sbyt' : 'gildii';
  }
  return { zapisano: zapisatNavsegda(store, ETAZH, izm), konec, komu };
}

/* След финала в памяти — для меню и рассказчика. */
export function sledFinala(store) {
  const f = store ? chitatNavsegda(store, ETAZH) : {};
  return {
    konec: KONCY_ID.includes(f['final.konec']) ? f['final.konec'] : null,
    koncy: Array.isArray(f['final.koncy']) ? f['final.koncy'] : [],
    seansov: Number(f['final.seansov']) || 0,
    smena: Boolean(f['final.smena']),
    otklyucheno: Boolean(f['final.otklyucheno']),
    otdal: KOMU.includes(f['final.otdal']) ? f['final.otdal'] : null,
  };
}
