/*
 * ПЛОМБА НА СКЛАДЕ (этап 7, 27.10; квест только для вора — docs/KVESTY-KAK-DELAT.md
 * §5б.2 «Пломба», §5б.6, §5б.8). Диана: сбыт опечатал склад масла (дверь
 * 37,48), а там её бочка. Пломба «Облмагсбыта» — замок и улика сразу
 * (src/vor/plomby.js).
 *
 * Ворота (otkryt): звание «вор» (src/navyki/zvanie.js) — другим Диана об
 * этом не говорит. Исходы — по миру, по событию пломбы:
 *   chisto   снята отмычкой без спешки — никто не узнал (скрытность);
 *   sorvana  сорвана: спешка, огонь, мороз или ток — сделано, но видно
 *            (хитрость); Диана знает — дальше слух «вор» идёт сам.
 * Провал: Диана погибла или лежит.
 */
const DIANA = 'zh:60,43';
const ULIKA = { id: 'plomba-s-nomerom', nit: 'kolco', svyaz: ['zhurnal-pereraschyotov', 'plomby-na-posohah'] }; /* пломбы сбыта — на складе и на посохах (карта мыслей, этап 10) */

export default {
  id: 'plomba-diany',
  kod: 16,
  etazh: 'derevnya2',
  imya: 'ПЛОМБА НА СКЛАДЕ',
  gildiya: null,
  nit: 'kolco',
  dayot: DIANA,
  must: false,
  blind: false,
  otkryt: { zvanie: 'vor' },
  problema: 'kv.plomba.problema',
  zona: [33, 44, 42, 52],
  nagrada: { vid: 'monety', monety: 5 },
  ishody: [
    {
      id: 'chisto',
      esli: { sobytie: 'plomba', polya: { id: 'sklad-masla', chisto: true } },
      vid: 'skrytnost',
      vstrecha: 'kv.plomba.chisto',
      nagrada: { vid: 'monety', monety: 7 },
      uliki: [ULIKA],
    },
    {
      id: 'sorvana',
      esli: { sobytie: 'plomba', polya: { id: 'sklad-masla', chisto: false } },
      vid: 'hitrost',
      vstrecha: 'kv.plomba.sorvana',
      uliki: [ULIKA],
      reakcii: [{ kto: 'slukh', to: 'obraz', cherta: 'vor' }],
    },
  ],
  proval: [
    { esli: { zhitel: DIANA, zhiv: false }, pochemu: 'dead' },
    { esli: { zhitel: DIANA, lezhit: true }, pochemu: 'down' },
  ],
};
