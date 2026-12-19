/*
 * ПУСТОЙ ДОМ (этап 6, ч.2, 27.10; узор 28 «здесь ничего нет — но кое-что
 * есть», docs/KVESTY-KAK-DELAT.md §4Ж, нить банки). Место — дом A на Улице
 * Вечности (src/derevnya2/novye-mesta.js, ULICA.domA): хозяин продал жильё под
 * «тариф Вечность», дверь опечатана, а счётчик у двери крутится — мана из
 * его банки ещё идёт на старый ввод. Жила по полу тянется к подстанции.
 *
 * Без дарителя, вслепую: рассказчик подталкивает, если герой топчется у дома.
 * Исходы — по миру (src/derevnya2/mesta.js):
 *   zhila       молния по жиле — счётчик встал, в подвале башни у банки на
 *               миг погас огонёк (событие zhila-tok): «кто в банках»;
 *   schyotchik  вошёл и прочёл записку у стола — счётчик крутится без
 *               хозяина (скрытность: пломбу снял тихо или влез в окно).
 * Провал: счётчик разбит — улики нет.
 *
 * 2-е: пустых домов больше — изба у огорода, жилая на 1-м, опустела; квест
 * переезжает туда (условие и место). 3-е: через жилу слышно баночника —
 * рассказчик проговаривается (смысл).
 */
import { ULICA } from '../derevnya2/novye-mesta.js';

const A = ULICA.domA;
const IZ = ULICA.izba;
const ULIKA_ZHILA = { id: 'zhila-k-banke', nit: 'banka', svyaz: ['prud-vodoprovod-k-podvalu'] };
const ULIKA_SCHYOTCHIK = { id: 'schyotchik-bez-hozyaina', nit: 'banka', svyaz: ['zhila-k-banke'] };

export default {
  id: 'pustoy-dom',
  kod: 23,
  etazh: 'derevnya2',
  imya: 'ПУСТОЙ ДОМ',
  gildiya: null,
  nit: 'banka',
  dayot: null,
  must: false,
  blind: true,
  problema: 'kv.r.pustoy-dom',
  zona: [92, 61, 107, 65],
  ishody: [
    {
      id: 'zhila',
      esli: { bylo: 'zhila-tok', polya: { id: 'dom-a' } },
      /* Молния по жиле — химия, но в ленте следов не оставляет (ток не по воде). */
      vid: 'hitrost',
      rasskazchik: 'kv.r.zhila',
      uliki: [ULIKA_ZHILA],
    },
    {
      id: 'schyotchik',
      esli: { all: [{ geroy: A.vnutri }, { bylo: 'zapiska', polya: { id: 'dom-a.1' } }] },
      vid: 'auto', ozhid: 'skrytnost',
      uliki: [ULIKA_SCHYOTCHIK],
    },
  ],
  proval: [{ esli: { kletka: A.schyotchik, izmenilas: true }, pochemu: 'propalo' }],
  podskazki: [{ esli: { zastryal: 20, ryadom: [99, 64, 4] }, kto: 'rasskazchik', stroka: 'kv.r.pustoy-dom' }],
  prohod: {
    2: {
      problema: 'kv.r.pustoy-dom.2',
      zona: [29, 67, 36, 75],
      ishody: [
        { id: 'zhila', esli: { bylo: 'zhila-tok', polya: { id: 'izba' } } },
        { id: 'schyotchik', esli: { all: [{ geroy: IZ.vnutri }, { bylo: 'zapiska', polya: { id: 'izba.1' } }] } },
      ],
      proval: [{ esli: { kletka: IZ.schyotchik, izmenilas: true }, pochemu: 'propalo' }],
      podskazki: [{ esli: { zastryal: 20, ryadom: [32, 71, 4] }, kto: 'rasskazchik', stroka: 'kv.r.pustoy-dom.2' }],
    },
    3: { ishody: [{ id: 'zhila', rasskazchik: 'kv.r.zhila.3' }] },
  },
};
