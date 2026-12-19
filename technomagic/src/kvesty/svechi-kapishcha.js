/*
 * СВЕЧИ КАПИЩА (этап 4, 27.10; узор 17 с другой стороны — «обе гильдии
 * хотят банку себе», docs/KVESTY-KAK-DELAT.md §3, нить банки). Место —
 * капище Шептунов: три свечи (101,46), (105,46), (103,48); горят все три —
 * ритуал снимает оберег с хранилища под башней (src/derevnya/zamki.js,
 * ritual). Даёт Зинаида от Шептунов: зажги, чтобы никто не видел.
 *
 * Ворота (otkryt) — гильдия: ритуал Шептуны доверяют своим. Задание
 * откроется, когда герой сделал дело Шептунам — Никите, Деду Матвею или
 * Бабе Нюре (любой их исход); кто работал только на Монтёров, его не увидит.
 *
 * Исходы — по миру: горят все три свечи — «ритуал»; цепь хранилища снята
 * иначе (код, замыкание), а свечи не горят — «другим путём»: Шептунам всё
 * равно как, банка открыта.
 * Провал: Зинаида погибла или лежит; тебя заметили на капище.
 *
 * 2-е: в прошлый раз ритуал удался — Монтёры злы: ритуал злит гильдию
 * Монтёров (образ «вор» у них — реакция, цена). 3-е: обе гильдии понимают,
 * что ты не их (MIR.md) — квест не выдаётся.
 */
const ZINAIDA = 'zh:55,40';
const ZONA = [96, 40, 108, 53];
const SVECHI = [[101, 46], [105, 46], [103, 48]];
const ULIKA = { id: 'ritual-otkryvaet-banku', nit: 'banka', svyaz: ['golos-znaet-dorogu', 'dolgi-tarif-vechnost'] }; /* в банке — те, кто купил «Вечность» (карта мыслей, этап 10) */

export default {
  id: 'svechi-kapishcha',
  kod: 15,
  etazh: 'derevnya2',
  imya: 'СВЕЧИ КАПИЩА',
  gildiya: 'shepty',
  nit: 'banka',
  dayot: ZINAIDA,
  must: false,
  blind: false,
  otkryt: {
    any: [
      { quest: 'zad:95,37', is: 'sdelano' },
      { quest: 'zad:81,35', is: 'sdelano' },
      { flag: 'kv:yashchik-s-plombami/obmanul-obe' }, { flag: 'kv:yashchik-s-plombami/sozhzhyon' }, { flag: 'kv:yashchik-s-plombami/razbit' },
    ],
  },
  problema: 'kv.kapishche.problema',
  zona: ZONA,
  nagrada: { vid: 'monety', monety: 4 },
  ishody: [
    {
      id: 'ritual',
      esli: { all: SVECHI.map((at) => ({ obekt: 'svecha', at, gorit: true })) },
      vid: 'auto', ozhid: 'hitrost',
      vstrecha: 'kv.kapishche.ritual',
      uliki: [ULIKA],
    },
    {
      id: 'drugim-putyom',
      esli: { cep: 'hranilishche', vkl: false },
      vid: 'auto', ozhid: 'skrytnost',
      vstrecha: 'kv.kapishche.drugim',
      uliki: [ULIKA],
    },
  ],
  proval: [
    { esli: { zhitel: ZINAIDA, zhiv: false }, pochemu: 'dead' },
    { esli: { zhitel: ZINAIDA, lezhit: true }, pochemu: 'down' },
    { esli: { bylo: 'spot', gde: ZONA }, pochemu: 'videli' },
  ],
  prohod: {
    2: {
      problema: 'kv.kapishche.problema.2',
      ishody: [{ id: 'ritual', reakcii: [{ kto: 'montery', to: 'obraz', cherta: 'vor' }] }],
    },
    3: { vidno: false },
  },
};
