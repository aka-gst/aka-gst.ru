/*
 * ПОРЧА НА МОСТУ (этап 7, 27.10; квест только для воина — docs/KVESTY-KAK-DELAT.md
 * §5б.2 «Воин»: отбить дальнюю атаку — «отбить камень, брошенный из толпы»;
 * разбор отбива — docs/RAZBOR-SVOIH-IGR-2026-10-27.md В.4). Илюха: двое
 * заклинателей на посту у ворот двора (56,21 и 59,21) плюются порчей во
 * всякого, кто подошёл к воротам. Вернуть им их порчу.
 *
 * Ворота (otkryt): звание «воин». Исходы — по миру:
 *   vernul  отбитая посохом порча (src/voin/otbiv.js) попала в стражника на
 *           посту — бой (своя стихия заклинателя не берёт: оглушён, не убит);
 *   sbil    заклинатель с поста лежит (ритм посоха, бросок) — бой.
 * Провал: Илюха погиб или лежит; заклинатель убит — «просили без крови».
 */
const ILYUHA = 'zh:59,38';
const ZONA = [53, 19, 62, 27];
const ULIKA = { id: 'porcha-po-tarifu', nit: 'kolco', svyaz: ['zhurnal-pereraschyotov', 'znamenie-po-grafiku'] }; /* порча по тарифу и знамения по графику — сбыт торгует и тем, и другим (карта мыслей, этап 10) */

export default {
  id: 'porcha-na-mostu',
  kod: 19,
  etazh: 'derevnya2',
  imya: 'ПОРЧА НА МОСТУ',
  gildiya: null,
  nit: 'kolco',
  dayot: ILYUHA,
  must: false,
  blind: false,
  otkryt: { zvanie: 'voin' },
  problema: 'kv.porcha.problema',
  zona: ZONA,
  nagrada: { vid: 'monety', monety: 4 },
  ishody: [
    {
      id: 'vernul',
      esli: { sobytie: 'voin-otbitoe', gde: ZONA, polya: { popal: 'strazh' } },
      vid: 'boi',
      vstrecha: 'kv.porcha.vernul',
      nagrada: { vid: 'monety', monety: 7 },
      uliki: [ULIKA],
    },
    {
      id: 'sbil',
      esli: { any: [{ strazh: [56, 21], lezhit: true }, { strazh: [59, 21], lezhit: true }] },
      vid: 'boi',
      vstrecha: 'kv.porcha.sbil',
      uliki: [ULIKA],
    },
  ],
  proval: [
    { esli: { zhitel: ILYUHA, zhiv: false }, pochemu: 'dead' },
    { esli: { zhitel: ILYUHA, lezhit: true }, pochemu: 'down' },
    { esli: { any: [{ strazh: [56, 21], zhiv: false }, { strazh: [59, 21], zhiv: false }] }, pochemu: 'krov' },
  ],
};
