/*
 * СЛУХ В ТАВЕРНУ (этап 4, 27.10; узор 13 «слух на опережение» —
 * docs/KVESTY-KAK-DELAT.md §4, нить гильдий). Даёт Гена (Монтёры):
 * Трактирщик пишет долги Монтёров в книгу — пусть услышит, что у Монтёров
 * теперь свой огненный, и писать побоится. Квест засчитывает не поступок,
 * а ОБРАЗ: каким Трактирщик (66,35) видит героя (src/zhiteli/obraz.js).
 *
 * Сначала целью был Евгений; зонд 27.10: слух с площади до слободы доходит
 * не всегда (Прохор в избе, Евгений его не видит — 0 из 3 за 200 с), а до
 * таверны — за ~20 с через Илюху и Риту. Цель сменена на того, до кого слух
 * в мире доходит, а не на того, до кого хотелось бы.
 *
 * Исходы — по миру: у Трактирщика черта «маг огня» после взятия, и он её
 * СЛЫШАЛ (огонь на площади, пока он в таверне) — «слух»; видел сам — «сам
 * показал». Провал: Гена погиб или лежит; после взятия Трактирщик стал
 * считать тебя вором — заговорили, но не то.
 *
 * 2-е: «в деревне тебя помнят, слух не держится» (каталог) — нужен свежий и
 * сильный слух (сила > 0,6: пересказ ослабляет, длинная цепочка не дойдёт).
 * 3-е: обе гильдии понимают, что ты не их (MIR.md) — квест не выдаётся.
 */
const GENA = 'zh:12,38';
const TRAKTIRSHCHIK = 'zh:66,35';
const ULIKA = { id: 'montery-pugayut-knigu', nit: 'gildii', svyaz: ['dolgi-tarif-vechnost', 'samopodklyuchenie-montyorov'] };

export default {
  id: 'slukh-v-tavernu',
  kod: 12,
  etazh: 'derevnya2',
  imya: 'СЛУХ В ТАВЕРНУ',
  gildiya: 'montery',
  nit: 'gildii',
  dayot: GENA,
  must: false,
  blind: false,
  problema: 'kv.slukh.problema',
  zona: [3, 27, 30, 52],
  nagrada: { vid: 'monety', monety: 4 },
  ishody: [
    {
      id: 'slukh',
      esli: { obraz: { kto: TRAKTIRSHCHIK, cherta: 'magOgnya', ist: 'slukh', svezhee: true } },
      vid: 'razgovor',
      vstrecha: 'kv.slukh.slukh',
      uliki: [ULIKA],
    },
    {
      id: 'sam-pokazal',
      esli: { obraz: { kto: TRAKTIRSHCHIK, cherta: 'magOgnya', ist: 'videl', svezhee: true } },
      vid: 'hitrost',
      vstrecha: 'kv.slukh.sam',
      uliki: [ULIKA],
    },
  ],
  proval: [
    { esli: { zhitel: GENA, zhiv: false }, pochemu: 'dead' },
    { esli: { zhitel: GENA, lezhit: true }, pochemu: 'down' },
    { esli: { obraz: { kto: TRAKTIRSHCHIK, cherta: 'vor', svezhee: true } }, pochemu: 'vor' },
  ],
  prohod: {
    2: {
      problema: 'kv.slukh.problema.2',
      ishody: [{ id: 'slukh', esli: { obraz: { kto: TRAKTIRSHCHIK, cherta: 'magOgnya', ist: 'slukh', svezhee: true, sila: '>0.6' } } }],
    },
    3: { vidno: false },
  },
};
