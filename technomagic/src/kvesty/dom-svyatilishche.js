/*
 * ДОМ-СВЯТИЛИЩЕ (этап 6, ч.2, 27.10; узор 29 «пустой дом-святилище, мини-
 * задачка как в Зельде», docs/KVESTY-KAK-DELAT.md §4Ж, нить банки). Место —
 * дом C на Улице Вечности (src/derevnya2/novye-mesta.js, ULICA.domC): хозяйка
 * продала дом под «тариф Вечность»; люк погреба (доски) за сеном, на бочке
 * у окошка горит свеча. В погребе — камень посоха и договор: дом передан
 * сбыту в обмен на тариф.
 *
 * Без дарителя, вслепую. Исходы — по миру:
 *   svecha  свеча упала в сено — огонь выжег люк (ветер через окошко
 *           снаружи, или изнутри толчком); герой в погребе;
 *   lyuk    люк снят иначе (земля, огонь в люк, отмычкой не берётся —
 *           пломбы на люке нет); герой в погребе.
 * Провал: дом сгорел (бревенчатая стена прогорела) — договор сгорел с ним.
 *
 * 2-е: рассказчик скучает — «как в прошлый раз» (смысл). 3-е: камня нет
 * (третье прохождение без камней), на люке следы прошлого героя (смысл).
 */
import { ULICA } from '../derevnya2/novye-mesta.js';

const C = ULICA.domC;
const V_POGREBE = { geroy: C.pogreb };
const ULIKA = { id: 'dogovor-doma', nit: 'banka', svyaz: ['dolgi-tarif-vechnost'] };
/* Дальняя (восточная) стена дома C, за погребом: до неё доходит только
   пожар — земля и огонь в люк её не трогают. Прогорела — дом сгорел. */
const STENY = [[107, 67], [107, 68], [107, 69]];
/* Свеча опрокинулась (src/obekty/fizika.js, obekt-oprokinut) — у окошка. */
const SVECHA_UPALA = { bylo: 'obekt-oprokinut', gde: [99, 67, 102, 69] };

export default {
  id: 'dom-svyatilishche',
  kod: 24,
  etazh: 'derevnya2',
  imya: 'ДОМ-СВЯТИЛИЩЕ',
  gildiya: null,
  nit: 'banka',
  dayot: null,
  must: false,
  blind: true,
  problema: 'kv.r.svyatilishche',
  zona: [92, 66, 107, 70],
  ishody: [
    {
      id: 'svecha',
      esli: { all: [V_POGREBE, SVECHA_UPALA] },
      /* Ветер → свеча → сено → люк: последним в ленте бывает падение вещи
         («действия»), а решала химия — вид назван. */
      vid: 'hitrost',
      uliki: [ULIKA],
    },
    {
      id: 'lyuk',
      esli: V_POGREBE,
      vid: 'auto', ozhid: 'hitrost',
      uliki: [ULIKA],
    },
  ],
  proval: [{ esli: { any: STENY.map((k) => ({ kletka: k, izmenilas: true })) }, pochemu: 'propalo' }],
  podskazki: [{ esli: { zastryal: 20, ryadom: [96, 68, 3] }, kto: 'rasskazchik', stroka: 'kv.r.svyatilishche' }],
  prohod: {
    2: { ishody: [{ id: 'svecha', rasskazchik: 'kv.r.svyatilishche.2' }] },
    3: { ishody: [{ id: 'lyuk', rasskazchik: 'kv.r.svyatilishche.3' }, { id: 'svecha', rasskazchik: 'kv.r.svyatilishche.3' }] },
  },
};
