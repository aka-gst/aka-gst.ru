/*
 * ПОСТ НА ЗВУК (этап 4, 27.10; узор 12 «отвлечь звуком» — docs/KVESTY-
 * KAK-DELAT.md §4). Место — предворотная площадка у моста через ущелье: пост
 * из двух контролёров (56,21) и (59,21), рядом бочка масла (62,22), копна
 * (63,22) и свеча на бочке (64,22). Даёт Рита: у поста журнал перерасчётов —
 * кто платит за откат кольца; уведи пост, Илюха заглянет. Только без пожара
 * и без крови. Нить кольца.
 *
 * Исходы — по миру: оба поста живы, на ногах и ушли с места дальше двух
 * клеток, и ни один не тушит — пошли на шум (свеча с бочкой разбилась ветром,
 * грохот — src/mir/zvuk-chasticy.js, страж идёт на звук) — «на звук»; оба
 * лежат живые (одиночная стихия валит — src/mir/telo.js) — «свалил».
 * Провал: пожар у моста (масло, горящая земля); убил кого-то (молния и
 * ветер у обрыва убивают — зонд 27.10); Рита погибла или лежит.
 *
 * 2-е: пост смотрит, откуда шум (каталог: MGS5-месть) — заметили, провал.
 * 3-е: Рите всё равно, хоть пожаром: «на звук» засчитывает и пост, ушедший
 * тушить, огонь больше не провал (каталог хочет «страж подбирает монету» —
 * монет в деревне v2 нет, записано).
 */
const RITA = 'zh:60,38';
const ZONA = [53, 19, 67, 30];
const POST = [[56, 21], [59, 21]];
const ULIKA = { id: 'zhurnal-pereraschyotov', nit: 'kolco', svyaz: ['kvitanciya-pereraschyota'] };
const ushli = (tushit) => ({ all: POST.map((p) => ({ strazh: p, zhiv: true, lezhit: false, ushyol: 2, ...(tushit === undefined ? {} : { tushit }) })) });
const OGON = { any: [{ bylo: 'maslo', gde: ZONA, polya: { ogon: true } }, { bylo: 'maslo-vspyhnul', gde: ZONA }, { bylo: 'vspyhnul', gde: ZONA }] };
const PROVAL = [
  { esli: { zhitel: RITA, zhiv: false }, pochemu: 'dead' },
  { esli: { zhitel: RITA, lezhit: true }, pochemu: 'down' },
  { esli: OGON, pochemu: 'ogon' },
  { esli: { bylo: 'kill', kto: 'igrok' }, pochemu: 'krov' },
];

export default {
  id: 'post-na-zvuk',
  kod: 10,
  etazh: 'derevnya2',
  imya: 'ПОСТ НА ЗВУК',
  gildiya: null,
  nit: 'kolco',
  dayot: RITA,
  must: false,
  blind: false,
  problema: 'kv.post.problema',
  zona: ZONA,
  nagrada: { vid: 'monety', monety: 4 },
  ishody: [
    {
      id: 'na-zvuk',
      esli: ushli(false),
      vid: 'auto', ozhid: 'deystviya',
      vstrecha: 'kv.post.na-zvuk',
      uliki: [ULIKA],
    },
    {
      id: 'svalil',
      esli: { all: POST.map((p) => ({ strazh: p, zhiv: true, lezhit: true })) },
      vid: 'auto', ozhid: 'hitrost',
      vstrecha: 'kv.post.svalil',
      uliki: [ULIKA],
    },
  ],
  proval: PROVAL,
  prohod: {
    2: {
      problema: 'kv.post.problema.2',
      proval: [...PROVAL, { esli: { bylo: 'spot', gde: ZONA }, pochemu: 'videli' }],
    },
    3: {
      problema: 'kv.post.problema.3',
      ishody: [{ id: 'na-zvuk', esli: ushli() }],
      proval: PROVAL.filter((p) => p.pochemu !== 'ogon'),
    },
  },
};
