/*
 * ДЕРЕВНЯ v2 «ПОСЛЕДНЯЯ ЛИНИЯ» — сборка этажа `?derevnya2` (12.10).
 *
 * ТЗ — docs/DEREVNYA-V2.md, правила карты — docs/LEVEL-DESIGN-DEREVNYA.md.
 * Сборка общая с v1 (src/derevnya/sborka.js), всё принятое в v1 — то же самое
 * импортом: ноша, тюрьма, кольцо, навыки, сохранения, рассказчик, жители-
 * камео. Здесь только данные: карта (karta.js), жители (zhiteli.js) и
 * правила этажа — слои и замки (src/derevnya/zamki.js).
 *
 * Банка Верховного — в хранилище под башней подстанции. Три слоя:
 *   ДВОР       ворота с постом у моста (пропуск или форма контролёра; или
 *              отвлечь пост огнём — масло и копна у моста); крыши пристроек
 *              Шептунов (только во двор); сток из пруда (лёд, грязь — или
 *              спустить пруд, тогда русло сухое); карниз Монтёров с плато
 *              щитовой к калитке в западной стене (дерево — огонь; этап 6);
 *   БАШНЯ      силовая машинного зала (щиток Монтёров на западной скале,
 *              ключ Евгения); дверь погреба (ключ Никиты; дерево — горит);
 *              окно машинного зала (стекло — выбить, громко);
 *   ХРАНИЛИЩЕ  силовая своей цепи: код из записки (картотека конторы,
 *              таверна, мастерская Монтёров); ритуал Шептунов — три свечи
 *              капища; замыкание током по мокрому полу у двери (громко);
 *              тонкая стена из погреба — земля, громко, тревога (этап 6).
 * Выход с банкой — тропа за калиткой двора или лодки у причала.
 */

import { vUroven } from '../redaktor/model.js';
import { sobratEtazh, oblikZhiteley, prosbyZhiteley } from '../derevnya/sborka.js';
import { DEREVNYA2_ROWS, DEREVNYA2_PUT as P } from './karta.js';
import { ZHITELI2, STRAZHA2, OBEKTY2, SVECHI2 } from './zhiteli.js';
import { ZADACHKI, ZADACHKA, OBEKTY_ZADACHEK } from './zadachki.js';
import { kvestyEtazha } from '../kvesty/dannye.js';
/* Места вора (этап 7): костёр, сено у склада, фонарь у погреба, пломбы. */
import { VOR2, OBEKTY_VORA } from './vor.js';
import { postavitMestaVoina } from './voin.js';
import { postavitSenoUFonarya, zashchititPrichal, LYOGKIE, LEZHIT, SUHAYA_TRAVA } from './pristan.js';
import { postavitKopnuUshchelya, KOPNA_USHCHELYA } from './ushchelye.js';
/* Места шептуна (этап 7): крыса, подпол с решёткой, собака, наблюдатель. */
import { SHEPTUN2, postavitPodpol } from './sheptun.js';
/* Новые места этапа 6, ч.2: Улица Вечности, доска объявлений, река, выработка. */
import { mestaDlya, plombyMest, OBEKTY_MEST, KAMNI_MEST, ZONY_MEST, VYRABOTKA, postavitSerdce } from './novye-mesta.js';
import { postavitLavku } from './lavka.js';
/* Вид мира «подстанция в промзоне» (этап 22): модели Глаз, клеток не меняет. */
import { postavitVidMira } from './vid-mira.js';
import { postavitChasy } from './chasy.js';

export { P as DEREVNYA2_PUT };

/* Фонари у развилок, с которых не было видно ни одного ориентира
   (26.10, tests/derevnya2-orientiry.mjs): свеча на бочке у дороги. */
export const FONARI_RAZVILOK = [[49, 44]];

/* Сундуки с замком (src/mir/sunduk.js): касса конторы — Валентина Петровна
   пересчитывает её, стоя рядом по распорядку (точка дня 45,38). */
export const SUNDUKI = [{ at: [44, 38], otkryvayut: ['zh:47,35'] }];

export const IMYA2 = 'Последняя Линия';
export const ZADANIE2 = 'Вынеси банку Верховного из хранилища под башней подстанции. '
  + 'Двор, башня, хранилище — к каждому несколько путей. Жители и записки подскажут.';

export function sobratDerevnyu2() {
  const st = sobratEtazh({
    rows: DEREVNYA2_ROWS, put: P, zhiteli: ZHITELI2, strazha: STRAZHA2, obekty: [...OBEKTY2, ...OBEKTY_ZADACHEK, ...FONARI_RAZVILOK.map((at) => ({ vid: 'svecha-na-bochke', at })), ...SUNDUKI.map((s) => ({ vid: 'sunduk', at: s.at })), ...OBEKTY_VORA, ...OBEKTY_MEST, ...LYOGKIE], svechi: SVECHI2, imya: IMYA2, zadanie: ZADANIE2,
  });
  /* Копна у края ущелья — поток для перелёта к уступу (src/derevnya2/ushchelye.js). */
  postavitKopnuUshchelya(st);
  /* Подпол Шептунов у амбара: створка заперта, в стене решётка (src/derevnya2/sheptun.js). */
  postavitPodpol(st);
  /* Бочка масла и копна у пристани — для воина (src/derevnya2/voin.js). */
  postavitMestaVoina(st);
  /* Сено у фонаря пристани — первая цепочка (src/derevnya2/pristan.js). */
  postavitSenoUFonarya(st);
  /* Сердце горы в выработке — кристалл (src/derevnya2/novye-mesta.js). */
  postavitSerdce(st);
  return st;
}

/* Прямоугольники слоёв, клетки [x0, y0, x1, y1] включительно. */
export const SLOI = {
  dvor: [35, 4, 86, 19],
  bashnya: [47, 7, 68, 14],
  hranilishche: [55, 7, 60, 10],
};

export function pravilaDerevni2(level) {
  level.title = 'ПОСЛЕДНЯЯ ЛИНИЯ';
  level.derevnya = true;
  level.derevnya2 = true;
  /* Простые двери открываются, когда к ним подошли, и закрываются за
     спиной (src/mir/dveri.js, отзыв 22.10 п.35). */
  level.dveriZhivye = true;
  /* 112×80 в код этажа не помещается (src/glavnoe/kod-etazha.js). */
  level.kodNeNuzhen = 'derevnya2';
  level.shareable = false;
  /* Кольцо находит героя через минуту (разбор Fable 27.11, п.1: «первая
     минута — одна цепочка; диалог и кольцо после»): на 5-й секунде плашка
     «ОНО НАШЛО ТЕБЯ», задание «Чьё кольцо?» и реплика рассказчика про него
     ложились поверх посоха и первого огня. Было 5 (после облёта к башне). */
  level.kolcoNaydet = 60;
  /* На дне ущелья и обрыва по краю — камень и пики (вид, src/view3d/scena/obshchee.js). */
  level.obryvPiki = true;
  level.kopnaUshchelya = KOPNA_USHCHELYA;
  /* Причал у старта несгораем (src/derevnya2/pristan.js). */
  zashchititPrichal(level);
  if (SUHAYA_TRAVA.on) level.goryuchee = SUHAYA_TRAVA.kletki;
  level.lezhit = LEZHIT;
  /* Места этажа — тюрьма, ноша и замки читают их отсюда (src/derevnya/tyurma.js). */
  level.put = P;
  level.oblik = oblikZhiteley(ZHITELI2);
  level.prosby = prosbyZhiteley(ZHITELI2);
  /* Закрытые места (увидели там — вор): двор, башня, щитовая на скале.
     С пропуском двор — не закрытый (propuskZony, src/vospriyatie/tolchok.js). */
  level.closed = [SLOI.dvor, SLOI.bashnya, [17, 8, 21, 11]];
  level.propuskZony = [SLOI.dvor, [55, 21, 60, 26]];
  /* Застава: мост и предворотная площадка. */
  level.guarded = [[55, 21, 60, 26]];
  /* Цепи: силовая машинного зала — от щитка Монтёров на западной скале;
     хранилище — своя цепь без щитка (её снимают замки, zamki.js). */
  level.circuits = [
    { id: 'bashnya', panels: [P.shchitok], area: [P.silovaya[0], P.silovaya[1], P.silovaya[0], P.silovaya[1]] },
    { id: 'hranilishche', panels: [], area: [P.dverHranilishcha[0], P.dverHranilishcha[1], P.dverHranilishcha[0], P.dverHranilishcha[1]], alarm: false },
    /* Склад Монтёров под током (задачки 22.10, src/derevnya2/zadachki.js). */
    ZADACHKA.sklad.cep,
    /* Силовая забоя выработки — от щитка учёта в весовой (novye-mesta.js). */
    VYRABOTKA.cep,
  ];
  level.zamki = {
    nahodki: [
      { id: 'zapiska-kartoteka', at: P.zapiski[0], daet: 'znanie:kod', imya: 'Записка из картотеки: код хранилища' },
      { id: 'zapiska-taverna', at: P.zapiski[1], daet: 'znanie:kod', imya: 'Салфетка в таверне: код хранилища' },
      { id: 'zapiska-masterskaya', at: P.zapiski[2], daet: 'znanie:kod', imya: 'Схема Монтёров: код хранилища' },
      { id: 'propusk-kontora', at: P.propusk[0], daet: 'propusk', imya: 'Пропуск на подстанцию' },
      { id: 'forma-prachechnaya', at: P.propusk[1], daet: 'propusk', imya: 'Форма контролёра' },
    ],
    kod: { cel: P.predHranilishchem, znanie: 'kod', sek: 2, cep: 'hranilishche' },
    ritual: { svechi: P.ritualSvechi, cep: 'hranilishche' },
    zamykanie: [{ r: [55, 12, 60, 14], cep: 'hranilishche' }, ZADACHKA.sklad.zamykanie],
    /* oblet — при входе камера облетает к башне и обратно (src/view3d/kamera/oblet.js). */
    obzor: { cel: [57, 10], tekst: 'БАШНЯ ПОДСТАНЦИИ: БАНКА — В ХРАНИЛИЩЕ ПОД НЕЙ', sek: 8, oblet: true },
    vorota: { kletki: [[57, 20], [58, 20]], pered: [[57, 21], [58, 21]], nado: 'propusk' },
    stok: { zaslonka: P.zaslonka, voda: [[82, 38, 89, 43], [83, 20, 84, 37]] },
    /* Тонкая стена хранилища (этап 6): кладка наспех со стороны погреба —
       земля её берёт, но это громко: тревога объекта, как у замыкания. */
    prolom: [{ id: 'stena-hranilishcha', kletki: [P.stenaHranilishcha] }],
  };
  /* Вход в башню — каким путём (след прохождения, src/derevnya/sled.js). */
  level.vhodyBashni = [
    { r: [47, 7, 53, 14], put: 'gromko' },
    { r: [62, 7, 68, 14], put: 'tiho' },
  ];
  level.masloUMosta = P.maslo;
  /* Смена караула двора (zhiteli.js, STRAZHA2): часовой говорит, уходя с
     поста и возвращаясь, — окно видно и слышно. Слова — черновик. */
  const smena = level.schedules && level.schedules[`straj:${P.postDvora.join(',')}`];
  if (smena) {
    smena[1].rech = 'СМЕНА! ПОШЁЛ РАСПИСАТЬСЯ';
    smena[0].rech = 'ПОСТ ПРИНЯЛ, ПОСТ СДАЛ';
  }
  /* Учётчик башни (zhiteli.js, этап 6) у двери хранилища смотрит на её
     счётчик (север), а не вдоль коридора. */
  const uchet = level.schedules && level.schedules['straj:50,10'];
  if (uchet && uchet[1]) uchet[1].face = 6;
  /* Лодки у причала — декор (src/view3d/scena/derevnya.js, lodka). */
  level.lodki = P.lodki;
  /* Зоны сохранений (src/derevnya/sohranenie.js) и места рассказчика. */
  level.zony = [
    { id: 'hranilishche', imya: 'Хранилище', r: SLOI.hranilishche },
    { id: 'bashnya', imya: 'Башня', r: [46, 6, 69, 15] },
    { id: 'dvor', imya: 'Двор подстанции', r: [34, 3, 87, 20] },
    { id: 'most', imya: 'Мост', r: [50, 21, 66, 29] },
    { id: 'shchitovaya', imya: 'Щитовая', r: [14, 6, 24, 26] },
    { id: 'kontora', imya: 'Контора', r: [35, 31, 50, 39] },
    { id: 'ploshchad', imya: 'Площадь', r: [51, 27, 61, 43] },
    { id: 'taverna', imya: 'Таверна', r: [62, 31, 70, 44] },
    { id: 'montery', imya: 'Слобода Монтёров', r: [3, 27, 30, 52] },
    { id: 'sheptuny', imya: 'Шептуны', r: [79, 27, 107, 52] },
    { id: 'pristan', imya: 'Пристань', r: [14, 56, 38, 69] },
    /* Этап 6, ч.2 — до «Реки»: улица лежит в её прямоугольнике. */
    ...ZONY_MEST,
    { id: 'reka', imya: 'Река', r: [1, 53, 110, 78] },
  ];
  level.mesta = { podval: [55, 7, 60, 14], ploshchad: [51, 27, 61, 43] };
  level.zadanieSani = `zad:${ZHITELI2.find((z) => z.imya === 'Саня').at.join(',')}`;
  level.adaptive = true;
  level.tushat = true;
  /* Жители и стража реагируют на пожар таблицей (src/zhiteli/reakcii-tablica.js). */
  level.reakciiMira = true;
  /* У жителей — образ героя, а не правда о нём (src/zhiteli/obraz.js). */
  level.obrazIgroka = true;
  /* Закон в духе UO (src/zakon/rozysk.js): карман на глазах — крик и розыск
     60 с, статус героя у шкалы. Обходчик площади один раз роняет монету у
     рынка — первое знакомство с монетой (src/zakon/dyryavyy-karman.js):
     торговка Зинаида стоит лицом к его тропе. */
  level.zakonUO = true;
  level.dyryavyyKarman = { strazh: [59, 32], zona: [57, 38, 61, 42], geroyKletok: 9 };
  /* Откуда приходит подкрепление за убитого стражника (src/zakon/podkreplenie.js):
     крыльцо конторы, предмостье ущелья, западная и восточная улицы. */
  level.podkreplenie = { iz: [[51, 35], [57, 23], [20, 44], [94, 44]] };
  level.sunduki = SUNDUKI;
  /* Оберег Шептунов на надзирателе конторы: молния в него возвращается
     (src/mir/obereg.js); стащить карманом — проходит. */
  level.oberegi = [{ strazh: [39, 37], zaryadov: 3 }];
  /* Чужое помещение для образа: контора без тюремного крыла (x 35–41) —
     посторонний за стойкой в глазах жителя пришёл красть. */
  level.obrazChuzhoe = [[42, 31, 50, 39]];
  /* Одна рука на первом прохождении (поправка Сергея 06.10, как в v1);
     камни посоха — у стока, на рынке, у капища: на выпуск стихией больше. */
  level.stack = 1;
  /* + по камню за каждой задачкой 22.10 (src/derevnya2/zadachki.js). */
  level.kamni = [[81, 28], [80, 30], [56, 44], [104, 44], ...ZADACHKI.map((z) => z.kamen), ...KAMNI_MEST];
  level.kolco = true;
  level.kolcoBudget = 3;
  level.navyki = true;
  /* Вор (src/vor/): фонари Монтёров под током и пломбы «Облмагсбыта». */
  level.fonariToka = VOR2.fonari;
  level.plomby = [...VOR2.plomby, ...plombyMest(1)];
  /* Шептун (src/sheptun/): звери, лазы для мелкого, письмо в подполе, наблюдатель поручения. */
  level.sheptun = SHEPTUN2;
  /* Новые места на первое прохождение; другое — prohody.js (mestaDlya). */
  level.mesta2 = mestaDlya(1);
  level.tyurma = true;
  /* Ноша: кувшин Даши — до причала, колба Евгения — в сумке; ведро у колодца. */
  const zad = (imya) => `zad:${ZHITELI2.find((z) => z.imya === imya).at.join(',')}`;
  level.nosha = { [zad('Даша')]: { vid: 'kuvshin', cel: P.prichal }, [zad('Евгений')]: { vid: 'kolba' } };
  level.vedra = [[58, 37]];
  /* Квесты данными (src/kvesty/): варианты первого прохождения; другое
     прохождение пересобирает список (src/derevnya2/prohody.js). */
  /* Лавка прошлого и надписи с чужими фразами (этап 15, src/derevnya2/lavka.js). */
  postavitLavku(level);
  postavitVidMira(level);
  /* Часы деревни, ветки распорядка, лимит созданного (этап 18, src/derevnya2/chasy.js). */
  postavitChasy(level);
  level.kvesty = kvestyEtazha('derevnya2', 1);
  return level;
}

export const DEREVNYA2 = pravilaDerevni2(vUroven(sobratDerevnyu2()));
