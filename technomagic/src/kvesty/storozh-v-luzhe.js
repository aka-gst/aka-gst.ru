/*
 * СТОРОЖ В ЛУЖЕ (этап 7, 27.10; квест только для воина — docs/KVESTY-KAK-DELAT.md
 * §5б.2 «Воин», узор 3 «Сторож в луже»). Прохор, учитель посоха: сторож
 * склада Монтёров (пост 17,41) хвастает, что его не свалить. Искупать его
 * в луже — живым.
 *
 * Ворота (otkryt): звание «воин» (src/navyki/zvanie.js) — другим Прохор об
 * этом не говорит. Исходы — по миру, по тому, где легло тело, брошенное
 * или отброшенное воином (src/voin/shag.js, событие voin-prizemlil):
 *   v-luzhe  лёг в лужу (вода на полу; лужу делает кто угодно: вода, разбитая
 *            бочка у склада) — действия;
 *   o-stenu  по пути ударился о стену — бой.
 * Провал: Прохор погиб или лежит; сторож убит (ток в луже, стена на
 * скорости — правило одно на всех) — «просили без крови».
 */
const PROHOR = 'zh:21,38';
const POST = '17,41';
const ZONA = [8, 36, 26, 51];
const ULIKA = { id: 'storozh-montyorov-spit', nit: 'gildii', svyaz: ['samopodklyuchenie-montyorov'] };

export default {
  id: 'storozh-v-luzhe',
  kod: 18,
  etazh: 'derevnya2',
  imya: 'СТОРОЖ В ЛУЖЕ',
  gildiya: null,
  nit: 'gildii',
  dayot: PROHOR,
  must: false,
  blind: false,
  otkryt: { zvanie: 'voin' },
  problema: 'kv.storozh.problema',
  zona: ZONA,
  nagrada: { vid: 'monety', monety: 4 },
  ishody: [
    {
      id: 'v-luzhe',
      esli: { sobytie: 'voin-prizemlil', gde: ZONA, polya: { post: POST, pol: 'voda', zhiv: true } },
      vid: 'deystviya',
      vstrecha: 'kv.storozh.luzha',
      nagrada: { vid: 'monety', monety: 6 },
      uliki: [ULIKA],
    },
    {
      id: 'o-stenu',
      esli: { sobytie: 'voin-prizemlil', gde: ZONA, polya: { post: POST, stena: true, zhiv: true } },
      vid: 'boi',
      vstrecha: 'kv.storozh.stena',
      uliki: [ULIKA],
    },
  ],
  proval: [
    { esli: { zhitel: PROHOR, zhiv: false }, pochemu: 'dead' },
    { esli: { zhitel: PROHOR, lezhit: true }, pochemu: 'down' },
    { esli: { strazh: [17, 41], zhiv: false }, pochemu: 'krov' },
  ],
};
