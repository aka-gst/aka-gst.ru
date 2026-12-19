/*
 * МЫСЛИ — РАСКЛАДКА КАРТЫ (этап 10, 27.10; разбор — docs/RAZBOR-ARHIVA-SERGEYA-
 * 2026-10-27.md §5, образец — «Мысли» Pathologic 2,
 * ~/Documents/Референсы/technomagic/pathologic2-mysli-mindmap-2026-10-27.png).
 *
 * Положения заданы ДАННЫМИ, а не раскладкой «по физике»: карта одинакова у
 * всех, проверяема тестом и не прыгает. Холст 1000×700 условных точек.
 *
 *   PODVAL      точка схода в середине: все три нити сходятся в подвале башни
 *               (docs/SYUZHET.md §4)
 *   NITI_KARTY  три гроздья: вопрос нити крупным пузырём, свой цвет
 *   MESTA       пузырь каждой улики: где стоит и каким знаком (src/mysli/znachki.js)
 *
 * Новая улика в квесте (поле uliki исхода, src/kvesty/<id>.js) — строка сюда и
 * текст в src/mysli/stroki.js: tests/mysli.mjs краснеет, если у улики нет места,
 * знака или текста, если пузыри налегли друг на друга или линия режет чужой
 * пузырь.
 */

export const HOLST = Object.freeze({ w: 1000, h: 700 });
export const R = Object.freeze({ ulika: 30, nit: 46, podval: 40 });

export const PODVAL = Object.freeze({ x: 500, y: 360, znak: 'podval', podpis: 'ПОДВАЛ БАШНИ' });

/* Вопросы нитей — те же слова, что в docs/SYUZHET.md §4. Цвет — по нити. */
export const NITI_KARTY = Object.freeze({
  banka: { x: 500, y: 230, znak: 'banka', vopros: ['КТО СО МНОЙ', 'ГОВОРИТ?'], cvet: '#c58cff' },
  kolco: { x: 290, y: 480, znak: 'kolco', vopros: ['КТО ПЛАТИТ', 'ЗА ОТКАТ?'], cvet: '#ffc95a' },
  gildii: { x: 710, y: 480, znak: 'ruki', vopros: ['КОМУ ТЫ', 'СЛУЖИШЬ?'], cvet: '#3dffb4' },
});

/* Улики: место и знак. Нить берётся из данных квеста, здесь не повторяется. */
export const MESTA = Object.freeze({
  /* банка — верхняя гроздь */
  'golos-znaet-dorogu': { x: 500, y: 60, znak: 'golos' },
  'prud-vodoprovod-k-podvalu': { x: 345, y: 80, znak: 'kaplya' },
  'ritual-otkryvaet-banku': { x: 655, y: 80, znak: 'svecha' },
  'pogreb-bez-klyucha': { x: 350, y: 215, znak: 'klyuch' },
  'znamenie-po-grafiku': { x: 190, y: 160, znak: 'zvezda' },
  'dolgi-tarif-vechnost': { x: 800, y: 160, znak: 'kniga' },
  /* Лавка прошлого (этап 15): чужие слова — книги, прочитанные до банки.
     Было 655,225; при слиянии с этапом 6 ч.2 там встали zapasnye-banki и
     akt-spisaniya — подвинут на ближайшее место верхней грозди без бед
     (мера src/mysli/geometriya.js), рядом со своей связью dolgi-tarif-vechnost. */
  'knigi-iz-proshlogo': { x: 785, y: 260, znak: 'golos' },
  /* кольцо — левая нижняя */
  'porcha-po-tarifu': { x: 95, y: 320, znak: 'porcha' },
  'kvitanciya-pereraschyota': { x: 70, y: 470, znak: 'kvitanciya' },
  'zhurnal-pereraschyotov': { x: 185, y: 590, znak: 'spisok' },
  'plomba-s-nomerom': { x: 400, y: 620, znak: 'plomba' },
  /* гильдии — правая нижняя */
  'plomby-na-posohah': { x: 600, y: 620, znak: 'posoh' },
  'vorota-chuzhimi-rukami': { x: 560, y: 500, znak: 'vorota' },
  'yashchik-u-samohodki': { x: 760, y: 630, znak: 'yashchik' },
  'samopodklyuchenie-montyorov': { x: 880, y: 560, znak: 'vilka' },
  'storozh-montyorov-spit': { x: 945, y: 430, znak: 'son' },
  'montery-pugayut-knigu': { x: 870, y: 300, znak: 'ukho' },
  'krysinaya-pochta-shepty': { x: 945, y: 170, znak: 'pismo' },
  /* новые места этапа 6, ч.2 (банка; места подобраны той же мерой, src/mysli/geometriya.js) */
  'serdce-gory': { x: 70, y: 40, znak: 'kristall' },
  'schyotchik-bez-hozyaina': { x: 170, y: 50, znak: 'schyotchik' },
  'zhila-k-banke': { x: 260, y: 50, znak: 'zhila' },
  'zhila-iz-podvala': { x: 110, y: 120, znak: 'vniz' },
  'pustaya-banka-v-reke': { x: 260, y: 220, znak: 'volna' },
  'zapasnye-banki': { x: 640, y: 240, znak: 'polka' },
  'akt-spisaniya': { x: 720, y: 200, znak: 'shtamp' },
  'dogovor-doma': { x: 760, y: 80, znak: 'dogovor' },
  'dom-po-dogovoru': { x: 840, y: 40, znak: 'dom' },
  'proshloe-telo': { x: 920, y: 80, znak: 'telo' },
});
