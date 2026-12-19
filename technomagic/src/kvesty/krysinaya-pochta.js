/*
 * КРЫСИНАЯ ПОЧТА (этап 7, 27.10; квест только для шептуна — docs/KVESTY-
 * KAK-DELAT.md §5б.2 «Крысиная почта», узор 9 «Донеси»: крысой пронести
 * вещь сквозь дыру). Прохор (Монтёры): Шептуны держат связь крысами через
 * подполы — у амбара их «почта» (src/derevnya2/sheptun.js): избушка с
 * запертой створкой, в стене решётка продуха, на полу письмо. Достань одно.
 *
 * Ворота (otkryt): звание «шептун». Исходы — по событию письма
 * (src/sheptun/zveri.js):
 *   krysoy   крыса под захватом пролезла сквозь решётку и донесла письмо до
 *            твоего тела — никто не узнал (скрытность);
 *   vzlomal  сам дошёл до письма: сжёг или выбил створку — сделано, но подпол
 *            вскрыт, и это видно (вид — по событиям, ждём хитрость).
 * Провал: Прохор погиб или лежит.
 */
const PROHOR = 'zh:21,38';
const ULIKA = { id: 'krysinaya-pochta-shepty', nit: 'gildii', svyaz: ['montery-pugayut-knigu'] };

export default {
  id: 'krysinaya-pochta',
  kod: 21,
  etazh: 'derevnya2',
  imya: 'КРЫСИНАЯ ПОЧТА',
  gildiya: 'montery',
  nit: 'gildii',
  dayot: PROHOR,
  must: false,
  blind: false,
  otkryt: { zvanie: 'shepot' },
  problema: 'kv.pochta.problema',
  zona: [82, 68, 93, 74],
  nagrada: { vid: 'monety', monety: 6 },
  ishody: [
    {
      id: 'krysoy',
      esli: { sobytie: 'pismo', polya: { chto: 'u-geroya', kak: 'krysa' } },
      vid: 'skrytnost',
      vstrecha: 'kv.pochta.krysoy',
      uliki: [ULIKA],
    },
    {
      id: 'vzlomal',
      esli: { sobytie: 'pismo', polya: { chto: 'u-geroya', kak: 'sam' } },
      vid: 'auto', ozhid: 'hitrost',
      vstrecha: 'kv.pochta.vzlomal',
      nagrada: { vid: 'monety', monety: 3 },
      uliki: [ULIKA],
    },
  ],
  proval: [
    { esli: { zhitel: PROHOR, zhiv: false }, pochemu: 'dead' },
    { esli: { zhitel: PROHOR, lezhit: true }, pochemu: 'down' },
  ],
};
