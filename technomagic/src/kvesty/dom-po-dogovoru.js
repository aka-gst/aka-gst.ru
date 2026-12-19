/*
 * ДОМ ПО ДОГОВОРУ (этап 6, ч.2, 27.10; решение Сергея — docs/SYUZHET.md §10
 * п.5: «дом по договору пуст на 1-м, на 3-м в нём его прошлое тело»; нить
 * банки). Место — дом B на Улице Вечности (src/derevnya2/novye-mesta.js,
 * ULICA.domB): «тариф Вечность» сменял жильё клиента там, у нас, на дом
 * здесь. Клиент — сам герой; он этого не помнит.
 *
 * Без дарителя, вслепую. Исходы — по миру:
 *   okno  влез в окно с проулка (присев, тихо);
 *   dver  вошёл иначе: пломба снята отмычкой или дверь сожжена.
 * Провал: счётчик у двери разбит — дом уже ничего не скажет.
 *
 * 2-е: те же два входа, в доме — вторая записка. 3-е: в доме лежит его
 * прошлое тело (src/derevnya2/mesta.js, telo-geroya): исход — только когда
 * герой подошёл к телу (условие и смысл), рассказчик просит не смотреть.
 */
import { ULICA } from '../derevnya2/novye-mesta.js';

const B = ULICA.domB;
const VNUTRI = { geroy: B.vnutri };
const OKNOM = { bylo: 'window-in', gde: [98, 71, 100, 73] };
const ULIKA = { id: 'dom-po-dogovoru', nit: 'banka', svyaz: ['dogovor-doma'] };
const ULIKA_TELO = { id: 'proshloe-telo', nit: 'banka', svyaz: ['dom-po-dogovoru'] };
const TELO = { bylo: 'telo-geroya' };

export default {
  id: 'dom-po-dogovoru',
  kod: 25,
  etazh: 'derevnya2',
  imya: 'ДОМ ПО ДОГОВОРУ',
  gildiya: null,
  nit: 'banka',
  dayot: null,
  must: false,
  blind: true,
  problema: 'kv.r.dogovor',
  zona: [92, 71, 107, 75],
  ishody: [
    { id: 'okno', esli: { all: [VNUTRI, OKNOM] }, vid: 'auto', ozhid: 'skrytnost', uliki: [ULIKA] },
    { id: 'dver', esli: VNUTRI, vid: 'auto', ozhid: 'hitrost', uliki: [ULIKA] },
  ],
  proval: [{ esli: { kletka: B.schyotchik, izmenilas: true }, pochemu: 'propalo' }],
  podskazki: [{ esli: { zastryal: 20, ryadom: [96, 73, 4] }, kto: 'rasskazchik', stroka: 'kv.r.dogovor' }],
  prohod: {
    3: {
      ishody: [
        { id: 'okno', esli: { all: [VNUTRI, OKNOM, TELO] }, uliki: [ULIKA_TELO], rasskazchik: 'kv.r.telo' },
        { id: 'dver', esli: { all: [VNUTRI, TELO] }, uliki: [ULIKA_TELO], rasskazchik: 'kv.r.telo' },
      ],
    },
  },
};
