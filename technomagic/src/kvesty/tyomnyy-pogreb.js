/*
 * ТЁМНЫЙ ПОГРЕБ (этап 7, 27.10; квест только для вора — docs/KVESTY-KAK-DELAT.md
 * §5б.2 узор 10 «Свет», §5б.6, §5б.7: «Башня — вор: вскрыть пломбу погреба
 * чисто»). Лёха: Никита ключ от погреба не даст, а сбыт повесил на погреб
 * свою пломбу. Фонарь Монтёров у погреба (src/vor/fonari.js) светит на
 * полосу, куда смотрит часовой, — с ним в погреб чисто не войти.
 *
 * Ворота (otkryt): звание «вор». Исходы — по миру:
 *   v-temnote  пломба погреба снята чисто, пока фонарь погашен (украден ток —
 *              src/vor/karman.js; или погашен водой) — скрытность;
 *   pri-svete  пломба погреба снята иначе: при свете, со спешкой, огнём или
 *              током — хитрость.
 * Провал: Лёха погиб или лежит.
 */
const LYOHA = 'zh:7,42';
const ULIKA = { id: 'pogreb-bez-klyucha', nit: 'banka', svyaz: ['golos-znaet-dorogu'] };

export default {
  id: 'tyomnyy-pogreb',
  kod: 17,
  etazh: 'derevnya2',
  imya: 'ТЁМНЫЙ ПОГРЕБ',
  gildiya: null,
  nit: 'banka',
  dayot: LYOHA,
  must: false,
  blind: false,
  otkryt: { zvanie: 'vor' },
  problema: 'kv.pogreb.problema',
  zona: [59, 13, 72, 19],
  nagrada: { vid: 'monety', monety: 6 },
  ishody: [
    {
      id: 'v-temnote',
      esli: { all: [{ sobytie: 'plomba', polya: { id: 'pogreb', chisto: true } }, { fonar: 'dvor', gorit: false }] },
      vid: 'skrytnost',
      vstrecha: 'kv.pogreb.temno',
      nagrada: { vid: 'monety', monety: 9 },
      uliki: [ULIKA],
    },
    {
      id: 'pri-svete',
      esli: { sobytie: 'plomba', polya: { id: 'pogreb' } },
      vid: 'hitrost',
      vstrecha: 'kv.pogreb.svet',
      uliki: [ULIKA],
    },
  ],
  proval: [
    { esli: { zhitel: LYOHA, zhiv: false }, pochemu: 'dead' },
    { esli: { zhitel: LYOHA, lezhit: true }, pochemu: 'down' },
  ],
};
