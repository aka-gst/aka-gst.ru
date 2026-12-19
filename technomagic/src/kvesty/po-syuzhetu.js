/*
 * ПО СЮЖЕТУ (этап 4, 27.10; узор 25 «рассказчик ведёт „по сюжету“, а мир
 * показывает другое» — docs/KVESTY-KAK-DELAT.md §4, нить рассказчика/банки).
 * Без дарителя: ведёт рассказчик (Верховный из банки, MIR.md). Когда герой
 * подходит к мосту через ущелье, рассказчик говорит, что «по сюжету» —
 * через ворота, где пост. Мир показывает другие пути во двор подстанции:
 * сток, крыши пристроек.
 *
 * Исходы — по миру, по месту, где герой впервые оказался во дворе:
 *   po-syuzhetu     у ворот (вошёл с пропуском или через пост) — рассказчик
 *                   доволен;
 *   ne-po-syuzhetu  в любом другом месте двора (сток, крыши) — обижается,
 *                   «переписывает»; путь при этом верный.
 * Улика нити банки: рассказчик знает двор подстанции как свой — он оттуда.
 * Провал: героя посадили (тюрьма) — «сюжет зашёл в тупик».
 *
 * 2-е: рассказчик помнит, что ты не слушался, и уговаривает (смысл).
 * 3-е: «унеси меня красиво» — он знает, что ты знаешь, где он (смысл).
 */
const ULIKA = { id: 'golos-znaet-dorogu', nit: 'banka', svyaz: ['prud-vodoprovod-k-podvalu', 'ritual-otkryvaet-banku'] };

export default {
  id: 'po-syuzhetu',
  kod: 14,
  etazh: 'derevnya2',
  imya: 'ПО СЮЖЕТУ',
  gildiya: null,
  nit: 'banka',
  dayot: null,
  must: false,
  blind: true,
  problema: 'kv.r.k-mostu',
  zona: [35, 4, 86, 30],
  ishody: [
    {
      id: 'po-syuzhetu',
      esli: { geroy: [55, 15, 60, 19] },
      vid: 'auto', ozhid: 'skrytnost',
      rasskazchik: 'kv.r.dovolen',
      uliki: [ULIKA],
    },
    {
      id: 'ne-po-syuzhetu',
      esli: { any: [{ geroy: [35, 4, 54, 19] }, { geroy: [61, 4, 86, 19] }] },
      vid: 'auto', ozhid: 'skrytnost',
      rasskazchik: 'kv.r.obidelsya',
      uliki: [ULIKA],
    },
  ],
  proval: [{ esli: { bylo: 'arest' }, pochemu: 'tyurma', rasskazchik: 'kv.r.tyurma' }],
  podskazki: [{ esli: { geroy: [51, 27, 63, 33] }, kto: 'rasskazchik', stroka: 'kv.r.k-mostu' }],
  prohod: {
    2: { podskazki: [{ esli: { geroy: [51, 27, 63, 33] }, kto: 'rasskazchik', stroka: 'kv.r.k-mostu.2' }] },
    3: { podskazki: [{ esli: { geroy: [51, 27, 63, 33] }, kto: 'rasskazchik', stroka: 'kv.r.k-mostu.3' }] },
  },
};
