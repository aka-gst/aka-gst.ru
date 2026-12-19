/*
 * СКЛАД МОНТЁРОВ (этап 4, 27.10; узор 3 «лужа под током» — docs/KVESTY-
 * KAK-DELAT.md §4). Место — склад Монтёров под током (задачка 22.10,
 * src/derevnya2/zadachki.js): силовое поле (15,47) от щитка квартала (20,45),
 * у ворот бочка воды (16,48). Даёт Валентина Петровна из конторы сбыта:
 * Монтёры подключили склад мимо счётчика — обесточь, придёт проверка. Нить
 * гильдий: работаешь на сбыт против Монтёров.
 *
 * Исходы — по миру: цепь склада обесточена, а щиток цел — значит, ток ушёл
 * по воде (молния в бочку, лужа под током; замыкание src/derevnya/zamki.js) —
 * «лужа»; щиток разбит (молния или земля прямо в него) — «щиток».
 * Ворота (otkryt): Валентина не даёт работу тому, кого считает вором.
 * Провал: Валентина погибла или лежит; Евгений после взятия стал считать
 * тебя вором — Монтёры узнали, кто навёл проверку.
 *
 * 2-е: Монтёры поставили обход — заметил страж у склада, провал (цена).
 * 3-е: щиток у них теперь ловушка — разбил щиток, провал; остаётся лужа
 * (условие; в каталоге — «сторож на сухих досках», сторожа у склада нет).
 */
const VALYA = 'zh:47,35';
const ZONA = [12, 43, 22, 50];
const SHCHITOK = [20, 45];
const ULIKA = { id: 'samopodklyuchenie-montyorov', nit: 'gildii', svyaz: ['plomby-na-posohah'] };
const PROVAL = [
  { esli: { zhitel: VALYA, zhiv: false }, pochemu: 'dead' },
  { esli: { zhitel: VALYA, lezhit: true }, pochemu: 'down' },
  { esli: { obraz: { kto: 'zh:9,38', cherta: 'vor', svezhee: true } }, pochemu: 'montery' },
];

export default {
  id: 'sklad-montyorov',
  kod: 9,
  etazh: 'derevnya2',
  imya: 'СКЛАД МОНТЁРОВ',
  gildiya: null,
  nit: 'gildii',
  dayot: VALYA,
  must: false,
  blind: false,
  otkryt: { not: { obraz: { kto: VALYA, cherta: 'vor', sila: '>=0.35' } } },
  problema: 'kv.sklad.problema',
  zona: ZONA,
  nagrada: { vid: 'monety', monety: 5 },
  ishody: [
    {
      id: 'luzha',
      esli: { all: [{ cep: 'sklad', vkl: false }, { kletka: SHCHITOK, izmenilas: false }] },
      vid: 'auto', ozhid: 'hitrost',
      vstrecha: 'kv.sklad.luzha',
      rasskazchik: 'tok',
      uliki: [ULIKA],
    },
    {
      id: 'shchitok',
      esli: { all: [{ cep: 'sklad', vkl: false }, { kletka: SHCHITOK, izmenilas: true }] },
      vid: 'auto', ozhid: 'hitrost',
      vstrecha: 'kv.sklad.shchitok',
      uliki: [ULIKA],
    },
  ],
  proval: PROVAL,
  prohod: {
    2: {
      problema: 'kv.sklad.problema.2',
      proval: [...PROVAL, { esli: { bylo: 'spot', gde: ZONA }, pochemu: 'videli' }],
    },
    3: {
      problema: 'kv.sklad.problema.3',
      ishody: [{ id: 'shchitok', esli: false }],
      proval: [...PROVAL, { esli: { kletka: SHCHITOK, izmenilas: true }, pochemu: 'lovushka' }],
    },
  },
};
