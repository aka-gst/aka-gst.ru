/*
 * ЯЩИК С ПЛОМБАМИ (этап 4, 27.10; узор 17 «две гильдии хотят одну вещь» —
 * docs/KVESTY-KAK-DELAT.md §4, нить гильдий). Вещь — ящик Монтёров (15,39):
 * Денис хочет его у самоходки (src/kvesty/yashchik-denisa.js), а Баба Нюра
 * (Шептуны) — чтобы не довезли: в нём пломбы сбыта с посохов Шептунов.
 *
 * Исходы — по миру: ящик довезли Денису (его исход засчитан — флаг
 * kv:yashchik-denisa/…), а потом ящика не стало — «обманул обоих»; ящик
 * сгорел — «сожжён»; разбит иначе — «разбит».
 * Ворота (otkryt): Шептуны не дают дел тому, на ком кровь (карма < 0).
 * Провал: Нюра погибла или лежит; взял у Дениса плату за ящик (флаг награды
 * его задания) — продался Монтёрам.
 *
 * 2-е: каждая гильдия требует залог (каталог) — задание откроется, когда
 * в кармане три монеты (ворота). 3-е: в каталоге обе гильдии зовут на
 * встречу и устраивают засаду — финал нити гильдий, его в мире нет;
 * квест не выдаётся (vidno).
 */
const NYURA = 'zh:97,36';
const YASHCHIK = { obekt: 'yashchik', iz: [15, 39] };
const ULIKA = { id: 'plomby-na-posohah', nit: 'gildii', svyaz: ['yashchik-u-samohodki', 'samopodklyuchenie-montyorov'] };

export default {
  id: 'yashchik-s-plombami',
  kod: 11,
  etazh: 'derevnya2',
  imya: 'ЯЩИК С ПЛОМБАМИ',
  gildiya: 'shepty',
  nit: 'gildii',
  dayot: NYURA,
  must: false,
  blind: false,
  otkryt: { karma: '>=0' },
  problema: 'kv.yashchik.problema',
  zona: [3, 34, 20, 44],
  nagrada: { vid: 'monety', monety: 5 },
  ishody: [
    {
      id: 'obmanul-obe',
      esli: { all: [{ any: [{ flag: 'kv:yashchik-denisa/dotolkal' }, { flag: 'kv:yashchik-denisa/lyokha-donyos' }] }, { ...YASHCHIK, zhiv: false }] },
      vid: 'auto', ozhid: 'hitrost',
      vstrecha: 'kv.yashchik.obmanul',
      nagrada: { vid: 'monety', monety: 8 },
      uliki: [ULIKA],
    },
    {
      id: 'sozhzhyon',
      esli: { all: [{ ...YASHCHIK, zhiv: false }, { any: [{ bylo: 'obekt-zagorelsya', gde: [3, 34, 20, 44] }, { bylo: 'obekt-podzhog', gde: [3, 34, 20, 44] }] }] },
      vid: 'auto', ozhid: 'hitrost',
      vstrecha: 'kv.yashchik.sozhzhyon',
      uliki: [ULIKA],
    },
    {
      id: 'razbit',
      esli: { ...YASHCHIK, zhiv: false },
      vid: 'auto', ozhid: 'hitrost',
      vstrecha: 'kv.yashchik.razbit',
      uliki: [ULIKA],
    },
  ],
  proval: [
    { esli: { zhitel: NYURA, zhiv: false }, pochemu: 'dead' },
    { esli: { zhitel: NYURA, lezhit: true }, pochemu: 'down' },
    { esli: { flag: 'zad:6,41:nagrada' }, pochemu: 'prodalsya' },
  ],
  prohod: {
    2: { problema: 'kv.yashchik.problema.2', otkryt: { all: [{ karma: '>=0' }, { coins: 3 }] } },
    3: { vidno: false },
  },
};
