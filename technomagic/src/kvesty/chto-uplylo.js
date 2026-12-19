/*
 * ЧТО УПЛЫЛО (этап 6, ч.2, 27.10; узор 32 «река: что уплыло»,
 * docs/KVESTY-KAK-DELAT.md §4Ж, нить банки). Есть, только если в прошлом
 * «банка ушла рекой» (src/derevnya2/proshloe.js). Лодочник Фёдор знает, кто
 * уплывал: ночью по реке ушла пустая банка. Течение несёт её от главного
 * моста к отмели за восточным (src/derevnya2/mesta.js, река): перехватить с
 * моста, пока проплывает, или потом достать с отмели (лёд — пара стихий).
 *
 * Без дарителя: Фёдор говорит подсказкой, когда герой у пристани. Исходы —
 * кому отдал банку (событие banka-otdana):
 *   sheptuny  Шептунам, к избе Никиты — духи пустую банку не тронут;
 *   sbyt      сбыту, в контору — тара сверена по номеру.
 * Провал: банка разбилась.
 *
 * 3-е: рассказчик знает, к кому плывут банки (смысл).
 */
const ULIKA = { id: 'pustaya-banka-v-reke', nit: 'banka', svyaz: ['prud-vodoprovod-k-podvalu'] };
const NIKITA = 'zh:95,37';
const VALENTINA = 'zh:47,35';
const FYODOR = 'zh:24,60';

export default {
  id: 'chto-uplylo',
  kod: 26,
  etazh: 'derevnya2',
  imya: 'ЧТО УПЛЫЛО',
  gildiya: null,
  nit: 'banka',
  dayot: null,
  must: false,
  blind: true,
  vidno: { proshloe: 'banka-ushla-rekoy' },
  problema: 'kv.reka.fyodor',
  zona: [1, 30, 110, 75],
  ishody: [
    {
      id: 'sheptuny',
      esli: { bylo: 'banka-otdana', polya: { what: 'sheptuny' } },
      vid: 'auto', ozhid: 'deystviya',
      reakcii: [{ kto: NIKITA, to: 'replika', stroka: 'kv.reka.sheptuny' }],
      uliki: [ULIKA],
    },
    {
      id: 'sbyt',
      esli: { bylo: 'banka-otdana', polya: { what: 'sbyt' } },
      vid: 'auto', ozhid: 'deystviya',
      reakcii: [{ kto: VALENTINA, to: 'replika', stroka: 'kv.reka.sbyt' }],
      uliki: [ULIKA],
    },
  ],
  proval: [{ esli: { bylo: 'banka-razbita' }, pochemu: 'propalo' }],
  podskazki: [{ esli: { geroy: [18, 56, 34, 66] }, kto: FYODOR, stroka: 'kv.reka.fyodor' }],
  prohod: {
    3: { ishody: [{ id: 'sheptuny', rasskazchik: 'kv.r.uplylo.3' }, { id: 'sbyt', rasskazchik: 'kv.r.uplylo.3' }] },
  },
};
