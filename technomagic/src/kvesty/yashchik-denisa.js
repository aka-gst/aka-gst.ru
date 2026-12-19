/*
 * ЯЩИК К САМОХОДКЕ (перенесён на движок квестов 27.10; был шаблоном
 * «отнеси» у Дениса, src/derevnya2/zhiteli.js). Ящик (вещь-объект, 15,39)
 * лежит у самоходки (10,39): дотолкал сам — «действия» (пятый вид; решение
 * Сергея 27.10 через координатора: было «хитрость стихиями», как в шаблоне —
 * смена намеренная, tests/kvesty-perenos.mjs знает её); донёс Лёха по
 * просьбе — «разговор». Исход кладёт улику нити гильдий: ящик — тот, за
 * которым охотятся Шептуны (src/kvesty/yashchik-s-plombami.js).
 * Ящик сгорел, разбит, упал в обрыв — провал.
 */
export default {
  id: 'yashchik-denisa',
  kod: 7,
  etazh: 'derevnya2',
  imya: 'ЯЩИК К САМОХОДКЕ',
  gildiya: 'montery',
  nit: 'gildii',
  dayot: 'zh:6,41',
  must: false,
  blind: false,
  problema: 'shablon.otnesi',
  zona: [5, 36, 18, 42],
  ishody: [
    {
      id: 'lyokha-donyos',
      esli: { all: [{ obekt: 'yashchik', iz: [15, 39], at: [10, 39], lezhit: true }, { bylo: 'prosba-sdelal', kto: 'zh:7,42' }] },
      vid: 'razgovor',
      uliki: [{ id: 'yashchik-u-samohodki', nit: 'gildii', svyaz: ['plomby-na-posohah'] }],
    },
    {
      id: 'dotolkal', esli: { obekt: 'yashchik', iz: [15, 39], at: [10, 39], lezhit: true }, vid: 'deystviya',
      uliki: [{ id: 'yashchik-u-samohodki', nit: 'gildii', svyaz: ['plomby-na-posohah'] }],
    },
  ],
  proval: [
    { esli: { obekt: 'yashchik', iz: [15, 39], zhiv: false }, pochemu: 'propalo' },
    { esli: { zhitel: 'zh:6,41', zhiv: false }, pochemu: 'dead' },
    { esli: { zhitel: 'zh:6,41', lezhit: true }, pochemu: 'down' },
  ],
};
