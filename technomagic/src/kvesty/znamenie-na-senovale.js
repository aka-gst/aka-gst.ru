/*
 * ЗНАМЕНИЕ НА СЕНОВАЛЕ (этап 4, 27.10; узор 1 «фитиль издалека» —
 * docs/KVESTY-KAK-DELAT.md §4). Место — сеновал-фитиль у реки (задачка 22.10,
 * src/derevnya2/zadachki.js): свеча на бочке (64,62), пять копён к двери сарая
 * (70,62). Даёт рыбак Кузьмич: сбыт держит в сарае «знамение» к празднику
 * (MIR.md, «чудеса по графику») — сгорит раньше, тарифы не продадут.
 *
 * Исходы — по миру: дверь сгорела, а перед этим горели копны фитиля (ветер в
 * свечу — свеча в сено — огонь бежит к двери) — «издалека»; дверь ушла иначе
 * (земля) — «выбил». Улика нити банки: знамения по графику продают «тариф
 * Вечность». Провал: Кузьмич погиб или лежит; тебя заметил страж у сарая.
 *
 * 2-е: Кузьмич помнит прошлый пожар; цена — у сарая рыбнадзор: Фёдор
 * увидел огонь своими глазами — провал (узор 1 в каталоге хочет «своё
 * знамение» молнией в мокрое чучело — чучела в мире нет, записано).
 * 3-е: рассказчик в восторге от «красивого» пожара — работаешь на сбыт.
 */
const KUZMICH = 'zh:31,63';
const DVER = [70, 62];
const ZONA = [61, 60, 74, 65];
const ULIKA = { id: 'znamenie-po-grafiku', nit: 'banka', svyaz: ['dolgi-tarif-vechnost'] };
const PROVAL = [
  { esli: { zhitel: KUZMICH, zhiv: false }, pochemu: 'dead' },
  { esli: { zhitel: KUZMICH, lezhit: true }, pochemu: 'down' },
  { esli: { bylo: 'spot', gde: ZONA }, pochemu: 'videli' },
];

export default {
  id: 'znamenie-na-senovale',
  kod: 8,
  etazh: 'derevnya2',
  imya: 'ЗНАМЕНИЕ НА СЕНОВАЛЕ',
  gildiya: null,
  nit: 'banka',
  dayot: KUZMICH,
  must: false,
  blind: false,
  problema: 'kv.znamenie.problema',
  zona: ZONA,
  nagrada: { vid: 'monety', monety: 4 },
  ishody: [
    {
      id: 'izdaleka',
      esli: { all: [{ kletka: DVER, izmenilas: true }, { bylo: 'hay', gde: [65, 62, 69, 62] }] },
      vid: 'auto', ozhid: 'hitrost',
      vstrecha: 'kv.znamenie.izdaleka',
      rasskazchik: 'podzhog',
      uliki: [ULIKA],
    },
    {
      id: 'vybil',
      esli: { kletka: DVER, izmenilas: true },
      vid: 'auto', ozhid: 'hitrost',
      vstrecha: 'kv.znamenie.vybil',
      uliki: [ULIKA],
    },
  ],
  proval: PROVAL,
  podskazki: [{ esli: { zastryal: 20, ryadom: [65, 62, 5] }, kto: 'rasskazchik', stroka: 'kv.r.znamenie-svecha' }],
  prohod: {
    2: {
      problema: 'kv.znamenie.problema.2',
      proval: [...PROVAL, { esli: { obraz: { kto: 'zh:24,60', cherta: 'magOgnya', ist: 'videl', svezhee: true } }, pochemu: 'rybnadzor' }],
    },
    3: {
      problema: 'kv.znamenie.problema.3',
      ishody: [{ id: 'izdaleka', rasskazchik: 'kv.r.krasivo' }],
    },
  },
};
