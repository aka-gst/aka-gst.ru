/*
 * ДОЛГОВАЯ КНИГА (перенесён на движок квестов 27.10; был шаблоном «сожги»
 * у Трактирщика, src/derevnya2/zhiteli.js). Даёт Трактирщик; книга — долги
 * Гены, и Гена подпалит её сам, если попросить (src/zhiteli/prosby.js,
 * «podzhech»: сперва искру в дверь склада, потом в книгу). Разговор,
 * название и награда — шаблонные, как были; отсюда — сделано и провалено.
 */
export default {
  id: 'kniga-geny',
  kod: 6,
  etazh: 'derevnya2',
  imya: 'ДОЛГОВАЯ КНИГА',
  gildiya: null,
  /* Книга — список «тарифа Вечность» (3-е прохождение, docs/KVESTY-KAK-DELAT.md §5). */
  nit: 'banka',
  dayot: 'zh:66,35',
  must: false,
  blind: false,
  problema: 'shablon.szhech',
  zona: [28, 45, 38, 50],
  ishody: [
    /* Книга (31,48) горит или сгорела, а искру дал Гена по просьбе — «разговор». */
    {
      id: 'gena-podpalil',
      esli: { all: [{ any: [{ kletka: [31, 48], gorit: true }, { kletka: [31, 48], izmenilas: true }] }, { bylo: 'prosba-sdelal', kto: 'zh:12,38' }] },
      vid: 'razgovor',
      uliki: [{ id: 'dolgi-tarif-vechnost', nit: 'banka', svyaz: ['znamenie-po-grafiku'] }],
    },
    /* Сжёг сам: горит стоя или ушла пламенем (событие «hay» на её клетке). */
    {
      id: 'kniga-sgorela',
      esli: { any: [{ kletka: [31, 48], gorit: true }, { all: [{ kletka: [31, 48], izmenilas: true }, { bylo: 'hay', gde: [31, 48, 31, 48] }] }] },
      vid: 'hitrost',
      uliki: [{ id: 'dolgi-tarif-vechnost', nit: 'banka', svyaz: ['znamenie-po-grafiku'] }],
    },
    /* Книги нет иначе — разбита, смыта. */
    { id: 'kniga-unichtozhena', esli: { kletka: [31, 48], izmenilas: true }, vid: 'hitrost' },
  ],
  proval: [
    { esli: { zhitel: 'zh:66,35', zhiv: false }, pochemu: 'dead' },
    { esli: { zhitel: 'zh:66,35', lezhit: true }, pochemu: 'down' },
  ],
};
