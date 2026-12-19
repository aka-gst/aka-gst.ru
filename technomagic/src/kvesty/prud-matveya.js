/*
 * ПРУД ДЕДА МАТВЕЯ (перенесён на движок квестов 27.10; был шаблоном «сожги»
 * у жителя, src/derevnya2/zhiteli.js). Разговор, название в журнале и
 * награда — шаблонные, как были (даритель с шаблоном, src/kvesty/dvizhok.js);
 * отсюда — когда сделано и когда провалено. Исход меняет мир: заслонка
 * ушла — пруд спущен, сток подстанции сухой (src/derevnya/zamki.js, «сток»),
 * по руслу можно во двор.
 */
export default {
  id: 'prud-matveya',
  kod: 5,
  etazh: 'derevnya2',
  imya: 'ПРУД ДЕДА МАТВЕЯ',
  gildiya: 'shepty',
  /* Пруд — водопровод к подвалу банок (3-е прохождение, docs/KVESTY-KAK-DELAT.md §5). */
  nit: 'banka',
  dayot: 'zh:81,35',
  must: false,
  blind: false,
  /* Поручение — строка шаблона «сожги», как говорил Матвей до переноса. */
  problema: 'shablon.szhech',
  zona: [80, 35, 87, 41],
  ishody: [
    /* Заслонка (дерево, 83,38) сгорела: горит стоя или ушла пламенем (событие
       «hay» на её клетке — то же, по чему журнал мира узнаёт «доски сгорают»). */
    {
      id: 'zaslonka-sgorela',
      esli: { any: [{ kletka: [83, 38], gorit: true }, { all: [{ kletka: [83, 38], izmenilas: true }, { bylo: 'hay', gde: [83, 38, 83, 38] }] }] },
      vid: 'hitrost',
      mir: [{ znanie: 'stok-cherez-prud' }],
      uliki: [{ id: 'prud-vodoprovod-k-podvalu', nit: 'banka', svyaz: ['golos-znaet-dorogu'] }],
    },
    /* Заслонки нет иначе — выбита землёй, проломлена. */
    {
      id: 'zaslonka-vybita', esli: { kletka: [83, 38], izmenilas: true }, vid: 'hitrost', mir: [{ znanie: 'stok-cherez-prud' }],
      uliki: [{ id: 'prud-vodoprovod-k-podvalu', nit: 'banka', svyaz: ['golos-znaet-dorogu'] }],
    },
  ],
  proval: [
    { esli: { zhitel: 'zh:81,35', zhiv: false }, pochemu: 'dead' },
    { esli: { zhitel: 'zh:81,35', lezhit: true }, pochemu: 'down' },
  ],
};
