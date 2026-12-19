/*
 * ВСТРЕЧА У КОЛОДЦА (этап 18, 27.10; узор 19 «Встреча, которую можно сорвать
 * или устроить» — docs/KVESTY-KAK-DELAT.md §4Г, образец — Анжу и Кафей Majora).
 * Стал возможен с часами деревни (src/chasy.js): Илюха и Рита каждое утро в
 * 7:30–9 сходятся у колодца через сруб, и Илюха шепчет Рите код хранилища
 * (src/derevnya2/chasy.js, ветка «vstrecha»; реплики — черновик сессии).
 *
 * Без дарителя: ведёт рассказчик, засчитывается вслепую. Исходы — по миру,
 * по событию встречи (src/rasporyadok.js, шаг chat с vstrecha):
 *   ustroil  встреча состоялась при тебе: дождался окна и простоял ближе пяти
 *            клеток все четыре реплики (вплотную нельзя — замолкают) — код
 *            хранилища в записной книжке, хранилище открывается кодом;
 *   sorval   встреча сорвана: огонь или грохот рядом — оба бегут, лёг или
 *            захвачен кто-то из двоих, или простоял над душой всё окно.
 * Провал: Илюха или Рита убиты — «просили без крови».
 *
 * 2-е и 3-е — то же окно (смысл: встреча та же, а ты знаешь час).
 */
const ILYUHA = 'zh:59,38';
const RITA = 'zh:60,38';
const PLOSHCHAD = [51, 31, 61, 41];
const OKNO = [7.5, 9];

export default {
  id: 'vstrecha-u-kolodca',
  kod: 28,
  etazh: 'derevnya2',
  imya: 'ВСТРЕЧА У КОЛОДЦА',
  gildiya: null,
  nit: null,
  dayot: null,
  must: false,
  blind: true,
  problema: 'kv.r.kolodec',
  zona: PLOSHCHAD,
  ishody: [
    {
      id: 'ustroil',
      esli: { sobytie: 'vstrecha', polya: { id: 'kolodec', sostoyalas: true, slyshal: true } },
      vid: 'skrytnost',
      mir: [{ znanie: 'kod' }],
      rasskazchik: 'kv.r.kolodec-uslyshal',
    },
    {
      id: 'sorval',
      esli: { sobytie: 'vstrecha', polya: { id: 'kolodec', sostoyalas: false } },
      /* Огнём или грохотом спугнуть — хитрость; вид не выводится: убегая, жители
         толкаются, и последним событием в зоне выходил «толчок» (действия). */
      vid: 'hitrost',
      rasskazchik: 'kv.r.kolodec-sorval',
    },
  ],
  proval: [
    { esli: { zhitel: ILYUHA, zhiv: false }, pochemu: 'dead' },
    { esli: { zhitel: RITA, zhiv: false }, pochemu: 'dead' },
  ],
  podskazki: [{ esli: { all: [{ chas: OKNO }, { geroy: PLOSHCHAD }] }, kto: 'rasskazchik', stroka: 'kv.r.kolodec' }],
};
