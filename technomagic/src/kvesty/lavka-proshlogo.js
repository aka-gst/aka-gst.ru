/*
 * ЛАВКА ПРОШЛОГО (этап 15, 27.10; канон — docs/SYUZHET.md §5, §8, §10 п.12;
 * место — src/derevnya2/lavka.js). Даёт Хозяйка лавки: в герое бродят
 * чужие слова — узнай их, и она скажет, откуда они. Нить «банка»: память,
 * перелитая из клиентов «тарифа Вечность», — побочный продукт сбыта.
 *
 * Исход — раскрытие: «это книги, ты их читал — там, до банки». Без имён
 * авторов (их в игре нет нигде — tests/znakomye.mjs).
 *   uznal      Начитанность дошла до порога: герой узнал три чужие фразы
 *              (src/pamyat/znakomye.js пишет знание knigi-iz-proshlogo) —
 *              в лавке их три: Хозяйка и две банки памяти, а ещё камера
 *              конторы, камень капища, голос скрытности…
 *   vlomilsya  дверь лавки выбита или сожжена: банки лопнули, память
 *              вырвалась — раскрытие тем же знанием, только Хозяйке
 *              это не нравится.
 * Провал: Хозяйка убита или лежит.
 */
/* Лавка — четвёртый дом Улицы Вечности (src/derevnya2/lavka.js, LAVKA):
   Хозяйка у двери, дверь на восток. */
const HOZ = 'zh:88,62';
const DVER = [89, 63];
const ULIKA = { id: 'knigi-iz-proshlogo', nit: 'banka', svyaz: ['dolgi-tarif-vechnost'] };

export default {
  id: 'lavka-proshlogo',
  kod: 22,
  etazh: 'derevnya2',
  imya: 'ЛАВКА ПРОШЛОГО',
  gildiya: null,
  nit: 'banka',
  dayot: HOZ,
  must: false,
  blind: false,
  problema: 'kv.lavka.problema',
  zona: [82, 60, 90, 66],
  nagrada: { vid: 'monety', monety: 3 },
  ishody: [
    {
      id: 'uznal',
      esli: { znanie: 'knigi-iz-proshlogo' },
      vid: 'razgovor',
      vstrecha: 'kv.lavka.uznal',
      uliki: [ULIKA],
    },
    {
      id: 'vlomilsya',
      esli: { kletka: DVER, izmenilas: true },
      vid: 'hitrost',
      mir: [{ znanie: 'knigi-iz-proshlogo' }],
      vstrecha: 'kv.lavka.vlomilsya',
      uliki: [ULIKA],
    },
  ],
  proval: [
    { esli: { zhitel: HOZ, zhiv: false }, pochemu: 'dead' },
    { esli: { zhitel: HOZ, lezhit: true }, pochemu: 'down' },
  ],
};
