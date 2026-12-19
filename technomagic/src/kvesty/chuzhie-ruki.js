/*
 * ЧУЖИЕ РУКИ (этап 7, 27.10; квест только для шептуна — docs/KVESTY-KAK-
 * DELAT.md §5б.2, узоры 13 «Слух» и 18 «Окно»: захватить стража — дело и
 * вина его). Илюха: сбыт говорит, стражу не купишь. Пусть страж сам откроет
 * ворота двора, а он посмотрит с моста — и расскажет площади, кто открыл.
 * Пока поручение взято, Илюха стоит у моста (57,27) лицом на ворота
 * (src/sheptun/nablyudatel.js) — он и свидетель.
 *
 * Ворота (otkryt): звание «шептун» (src/navyki/zvanie.js).
 * Исходы — по миру, по событию вины и замка ворот:
 *   strazh-otkryl  захваченный страж открыл ворота у Илюхи на глазах, и
 *                  Илюха винит стража (vina, na 'strazh') — дальше слух о
 *                  страже идёт сам (образ, src/zhiteli/obraz.js);
 *   propusk        ворота открыты пропуском — сделано, но не то, о чём
 *                  просили (меньше монет).
 * Провал: Илюха погиб или лежит; Илюха видел, как ты взял стража, и винит
 * тебя (vina, na 'geroy').
 */
const ILYUHA = 'zh:59,38';
const ULIKA = { id: 'vorota-chuzhimi-rukami', nit: 'gildii', svyaz: ['plomby-na-posohah'] };

export default {
  id: 'chuzhie-ruki',
  kod: 20,
  etazh: 'derevnya2',
  imya: 'ЧУЖИЕ РУКИ',
  gildiya: null,
  nit: 'gildii',
  dayot: ILYUHA,
  must: false,
  blind: false,
  otkryt: { zvanie: 'shepot' },
  problema: 'kv.ruki.problema',
  zona: [53, 19, 62, 30],
  nagrada: { vid: 'monety', monety: 6 },
  ishody: [
    {
      id: 'strazh-otkryl',
      esli: { sobytie: 'vina', kto: ILYUHA, polya: { na: 'strazh', chto: 'vorota' } },
      vid: 'hitrost',
      vstrecha: 'kv.ruki.strazh',
      uliki: [ULIKA],
    },
    {
      id: 'propusk',
      esli: { sobytie: 'zamok', polya: { cep: 'vorota', kak: 'propusk' } },
      vid: 'skrytnost',
      vstrecha: 'kv.ruki.propusk',
      nagrada: { vid: 'monety', monety: 2 },
      uliki: [ULIKA],
    },
  ],
  proval: [
    { esli: { zhitel: ILYUHA, zhiv: false }, pochemu: 'dead' },
    { esli: { zhitel: ILYUHA, lezhit: true }, pochemu: 'down' },
    { esli: { sobytie: 'vina', kto: ILYUHA, polya: { na: 'geroy' } }, pochemu: 'zahvat' },
  ],
};
