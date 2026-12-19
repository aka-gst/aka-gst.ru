/*
 * ВЕДОМОСТЬ СБЫТА — СИЛА БОССА ИЗ ПРОДАННОГО (этап 12, 27.10; канон —
 * docs/SYUZHET.md §3.4 п.4, §2 п.13; идея Сергея из архива — «торговец,
 * которому ты всё продавал, и вся его сила — проданное»,
 * docs/RAZBOR-ARHIVA-SERGEYA-2026-10-27.md §2.12).
 *
 * Что в игре на 27.10 по-настоящему уходит сбыту (и только это идёт в счёт —
 * «врать числом нельзя», решение 27.10):
 *   vystrely  выстрелы по договору: огонь на старте стреляет раз в N секунд
 *             по договору сбыта (src/derevnya2/nachalo.js, dogovorVypusk) —
 *             каждый выстрел куплен;
 *   banki     банка, отданная сбыту в конце 1-го или 2-го прохождения
 *             (proshloe.banka:<n> = 'sbyt', src/glavnoe/banka.js);
 *   zadaniya  задания в пользу сбыта: «Склад Монтёров» Валентины Петровны
 *             (src/kvesty/sklad-montyorov.js) — сделано любым исходом;
 *   otkaty    откаты кольца — «перерасчёт за последние секунды», в долг
 *             (world.kolco.rewinds, src/kolco/zapis.js).
 * Чего в счёте нет, потому что в игре этого нет: штрафов (посох просто не
 * стреляет раньше срока — nachalo.js), продажи воспоминаний в Лавке прошлого
 * (у Лавки пока одно дело — раскрытие фраз, SYUZHET §5).
 *
 * Хранение: мешок «навсегда» v2, семья sbyt.prohod:<n> = { v, z, o } —
 * своё на каждое прохождение (перепрошёл n — запись n заменилась, не
 * сложилась дважды). sbyt.prohod:0 — перенос по ключу-договору (итоги
 * целиком, src/final/klyuch.js).
 *
 * ПРАВИЛО СИЛЫ (silaBossa) — сколько чего стоит в бою (src/final/son.js):
 *   опоры       1 за сам договор (у всех) + 1 за каждые 15 выстрелов (≤ 2)
 *               + 1 за каждую банку сбыту (≤ 2) — ворота силового поля,
 *               каждые на своём щитке; 1…5;
 *   контролёры  1 за каждое задание сбыту (≤ 2) — встают на её сторону;
 *   перерасчёт  долг откатами: раз в (14 − N) с, не чаще 6 с, она
 *               откатывает героя на N секунд, N = откатов (≤ 8); нет долга —
 *               нет перерасчёта.
 * Кто ничего не продавал сверх обязательного — одна опора, ни контролёров,
 * ни перерасчёта: слабый босс — его награда (SYUZHET §3.4).
 *
 * Модуль чистый: хранилище передаётся снаружи, мира — для подсчёта прохождения.
 */

import { chitatNavsegda, zapisatNavsegda } from '../pamyat/navsegda.js';

const ETAZH = 'derevnya2';
/* Задания в пользу сбыта: id квеста → кто давал (для ведомости). */
export const ZADANIYA_SBYTA = Object.freeze({ 'sklad-montyorov': 'Склад Монтёров — Валентина Петровна' });

export const PRAVILO = Object.freeze({
  osnova: 1,
  vystrelovNaOporu: 15, oporVystrely: 2,
  oporBanki: 2,
  kontrolyorovMax: 2,
  pereraschetDo: 14, pereraschetMin: 6, otkatMax: 8,
});

const chislo = (x) => (Number.isFinite(Number(x)) ? Math.max(0, Math.floor(Number(x))) : 0);

/* Счёт одного прохождения по миру: { v, z, o }. */
export function schetProhoda(world) {
  const v = chislo(world && world.nachalo && world.nachalo.vystrelov);
  const flagi = (world && world.zhiteli && world.zhiteli.flags) || {};
  let z = 0;
  for (const id of Object.keys(ZADANIYA_SBYTA)) {
    if (Object.keys(flagi).some((f) => f.startsWith(`kv:${id}/`) && f !== `kv:${id}/proval` && flagi[f])) z += 1;
  }
  const o = chislo(world && world.kolco && world.kolco.rewinds);
  return { v, z, o };
}

/* Записать счёт прохождения n (конец прохождения, src/glavnoe/derevnya.js). */
export function zapisatSchet(store, world, n) {
  if (!store || !(n >= 1)) return false;
  return zapisatNavsegda(store, ETAZH, { [`sbyt.prohod:${n | 0}`]: schetProhoda(world) });
}

/* Ведомость целиком: итоги по всем прохождениям и банки сбыту. */
export function chitatVedomost(store) {
  const f = store ? chitatNavsegda(store, ETAZH) : {};
  const itog = { vystrely: 0, banki: 0, zadaniya: 0, otkaty: 0, prohodov: 0 };
  for (const [imya, z] of Object.entries(f)) {
    if (/^sbyt\.prohod:\d+$/.test(imya) && z && typeof z === 'object') {
      itog.vystrely += chislo(z.v);
      itog.zadaniya += chislo(z.z);
      itog.otkaty += chislo(z.o);
      itog.prohodov += 1;
    }
    if (/^proshloe\.banka:\d+$/.test(imya) && z === 'sbyt') itog.banki += 1;
  }
  return itog;
}

/*
 * Сила по ведомости — с разбивкой по строкам (экран до боя показывает её
 * всю, «честно числом»). Ответ: { stroki, opor, kontrolyorov, otkat, kazhdye, ochki }.
 */
export function silaBossa(ved) {
  const P = PRAVILO;
  const v = ved || {};
  const oporV = Math.min(P.oporVystrely, Math.floor(chislo(v.vystrely) / P.vystrelovNaOporu));
  const oporB = Math.min(P.oporBanki, chislo(v.banki));
  const kontrolyorov = Math.min(P.kontrolyorovMax, chislo(v.zadaniya));
  const otkat = Math.min(P.otkatMax, chislo(v.otkaty));
  const kazhdye = otkat ? Math.max(P.pereraschetMin, P.pereraschetDo - otkat) : 0;
  const stroki = [
    { id: 'dogovor', chto: 'Договор «тариф Вечность»', skolko: 1, chem: 'опора поля', opor: P.osnova },
    { id: 'vystrely', chto: 'Выстрелы по договору', skolko: chislo(v.vystrely), chem: `опора за каждые ${P.vystrelovNaOporu}, не больше ${P.oporVystrely}`, opor: oporV },
    { id: 'banki', chto: 'Банки, отданные сбыту', skolko: chislo(v.banki), chem: 'опора за каждую', opor: oporB },
    { id: 'zadaniya', chto: 'Задания для сбыта', skolko: chislo(v.zadaniya), chem: 'контролёр на её стороне', kontrolyorov },
    { id: 'otkaty', chto: 'Откаты кольца в долг', skolko: chislo(v.otkaty), chem: otkat ? `перерасчёт: раз в ${kazhdye} с — назад на ${otkat} с` : 'перерасчёта нет', otkat },
  ];
  const opor = P.osnova + oporV + oporB;
  return {
    stroki, opor, kontrolyorov, otkat,
    kazhdye,
    /* Одно число «сила» — для строки и сравнения: опора 10, контролёр 10, секунда долга 2. */
    ochki: opor * 10 + kontrolyorov * 10 + otkat * 2,
  };
}
