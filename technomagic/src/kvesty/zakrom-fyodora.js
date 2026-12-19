/*
 * ЗАКРОМ ФЁДОРА (этап 4, 27.10; узор 33 «решил до того, как получил
 * задание» и узор 7 «масло» — docs/KVESTY-KAK-DELAT.md §4, нить кольца).
 * Место — закром амбара (задачка 22.10, src/derevnya2/zadachki.js): бочка
 * масла (75,71) у бревенчатой стенки (76,70–72), дверь (77,69), камень посоха
 * внутри. Даёт лодочник Фёдор: сбыт запер в закроме браслет клиента —
 * глянь. Внутри браслета нет, есть квитанция перерасчёта — улика «кто платит
 * за откат».
 *
 * blind: закром вскрывают и ради камня — квест засчитывается и не взятым.
 * Исходы — по миру (герой внутри закрома, закром вскрыт):
 *   do-zadaniya   ещё не взяв — Фёдор при встрече щурится (vstrecha), платит
 *                 больше и начинает считать тебя вором: слишком много знаешь;
 *   maslo         стенку выжгло маслом — огонь в бочку (или разлив и искра);
 *   dver          иначе — дверь выбита землёй.
 * Провал: Фёдор погиб или лежит.
 *
 * 2-е: «только ничего не жги, как в прошлый раз» (каталог) — выжег стенку,
 * провал (цена; исход maslo закрыт). 3-е: рассказчик ворчит, что ты читаешь
 * сценарий через плечо (смысл).
 */
const FYODOR = 'zh:24,60';
const VNUTRI = { geroy: [77, 70, 79, 72] };
const STENKA = { any: [[76, 70], [76, 71], [76, 72]].map((k) => ({ kletka: k, izmenilas: true })) };
const ULIKA = { id: 'kvitanciya-pereraschyota', nit: 'kolco', svyaz: ['zhurnal-pereraschyotov'] };
const PROVAL = [
  { esli: { zhitel: FYODOR, zhiv: false }, pochemu: 'dead' },
  { esli: { zhitel: FYODOR, lezhit: true }, pochemu: 'down' },
];

export default {
  id: 'zakrom-fyodora',
  kod: 13,
  etazh: 'derevnya2',
  imya: 'ЗАКРОМ ФЁДОРА',
  gildiya: null,
  nit: 'kolco',
  dayot: FYODOR,
  must: false,
  blind: true,
  problema: 'kv.zakrom.problema',
  zona: [64, 66, 81, 74],
  nagrada: { vid: 'monety', monety: 5 },
  ishody: [
    {
      id: 'do-zadaniya',
      esli: { all: [{ do: 'vzyato' }, VNUTRI] },
      vid: 'auto', ozhid: 'hitrost',
      vstrecha: 'kv.zakrom.do-zadaniya',
      nagrada: { vid: 'monety', monety: 8 },
      reakcii: [{ kto: 'dayot', to: 'obraz', cherta: 'vor' }],
      uliki: [ULIKA],
    },
    {
      id: 'maslo',
      esli: { all: [VNUTRI, STENKA, { any: [{ bylo: 'maslo', gde: [74, 69, 77, 73], polya: { ogon: true } }, { bylo: 'maslo-vspyhnul', gde: [70, 68, 80, 74] }] }] },
      vid: 'auto', ozhid: 'hitrost',
      vstrecha: 'kv.zakrom.maslo',
      uliki: [ULIKA],
    },
    {
      id: 'dver',
      esli: { all: [VNUTRI, { kletka: [77, 69], izmenilas: true }] },
      vid: 'auto', ozhid: 'hitrost',
      vstrecha: 'kv.zakrom.dver',
      uliki: [ULIKA],
    },
  ],
  proval: PROVAL,
  prohod: {
    2: {
      problema: 'kv.zakrom.problema.2',
      ishody: [{ id: 'maslo', esli: false }],
      proval: [...PROVAL, { esli: STENKA, pochemu: 'zhgla' }],
    },
    3: { ishody: [{ id: 'do-zadaniya', rasskazchik: 'kv.r.scenariy' }] },
  },
};
