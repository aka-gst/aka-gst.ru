/*
 * ТЕХНОМАГИЯ — основа экрана (часть бывшего src/main.js, разрезан 06.10).
 *
 * Холст, выбор вида и отрисовка, ввод, звук, ссылки на элементы
 * страницы (ui), книга и таблицы клавиш стихий и звуков событий.
 * Создаётся один раз при загрузке, дальше не переприсваивается.
 */

import { createRenderer } from '../render.js';
import { createInput } from '../input.js';
import { createAudio } from '../audio.js';
import { loadBook } from '../book.js';
import { pickEntry, svoyEtazh } from '../entry.js';
import { createIsoRenderer } from '../view3d/igra.js';
import { pickView } from '../view3d/vvod.js';

export const $ = (id) => document.getElementById(id);

export const canvas = $('screen');

/*
 * КАКОЙ ВИД
 * =========================================================
 * Решение Сергея 03.10: «Лестница» играется в изометрии как в Ultima
 * Online (src/view3d/igra.js); ?vid=2d возвращает плоский вид, ?vid=iso
 * включает объём на любом этаже. Старая кампания по умолчанию плоская —
 * она принята такой. Нет WebGL — не глохнем, а играем плоско и говорим
 * об этом в консоль (свод, п.7р: молча для человека, громко для нас).
 */
const viewWanted = pickView(location.search, pickEntry(location.search, location.hash) || svoyEtazh(location.search, location.hash));
export const renderer = makeRenderer(viewWanted);

function makeRenderer(mode) {
  if (mode === 'iso') {
    try {
      return createIsoRenderer(canvas, { buttons: document.getElementById('camctl') });
    } catch (error) {
      console.warn('[vid] изометрия не поднялась, играем плоско:', error && error.message);
    }
  }
  return createRenderer(canvas);
}
export const input = createInput(canvas);
export const audio = createAudio();

export const ui = {
  kills: $('kills'),
  hudVyrezano: $('hudVyrezano'),
  hudSchet: $('hudSchet'),
  clock: $('clock'),
  toast: $('toast'),
  veil: $('veil'),
  veilKicker: $('veilKicker'),
  veilTitle: $('veilTitle'),
  veilText: $('veilText'),
  veilStats: $('veilStats'),
  veilAction: $('veilAction'),
  veilSecond: $('veilSecond'),
  veilCode: $('veilCode'),
  codeBox: $('codeBox'),
  veilScore: $('veilScore'),
  rankLetter: $('rankLetter'),
  scoreLines: $('scoreLines'),
  scoreTotal: $('scoreTotal'),
  scoreBest: $('scoreBest'),
  score: $('score'),
  systemic: $('systemic'),
  systemicActions: $('systemicActions'),
  combo: $('combo'),
  target: $('target'),
  targetTime: $('targetTime'),
  veilShare: $('veilShare'),
  nickBox: $('nickBox'),
  linkBox: $('linkBox'),
  stack: $('stack'),
  hudStack: $('hudStack'),
  form: $('form'),
  mute: $('mute'),
  ghostMove: $('ghostMove'),
  ghostAim: $('ghostAim'),
  tome: $('tome'),
  tomeCount: $('tomeCount'),
  tomeStats: $('tomeStats'),
  tomeSubstances: $('tomeSubstances'),
  tomeSignatures: $('tomeSignatures'),
  tomeObservations: $('tomeObservations'),
  tomeDostizheniya: $('tomeDostizheniya'),
  tomeClose: $('tomeClose'),
  tomeOpen: $('tomeOpen'),
  found: $('found'),
  foundKicker: $('foundKicker'),
  foundName: $('foundName'),
  foundNote: $('foundNote'),
  operationHud: $('operationHud'),
  operationGoal: $('operationGoal'),
  operationOptional: $('operationOptional'),
  operationLesson: $('operationLesson'),
  physicalObservation: $('physicalObservation'),
  vidno: $('vidno'),
  vidnoWord: $('vidnoWord'),
  vidnoCells: $('vidnoCells'),
  operationVidno: $('operationVidno'),
  /* Тюрьма деревни (src/glavnoe/tyurma.js). */
  tyurmaPanel: $('tyurmaPanel'),
  tyurmaSrok: $('tyurmaSrok'),
  tyurmaStatya: $('tyurmaStatya'),
  tyurmaVyhody: $('tyurmaVyhody'),
  tyurmaKnopki: $('tyurmaKnopki'),
  coin: $('btn-coin'),
  /* Высота (06.10): ПРЫГАТЬ и ПРИСЕСТЬ в столбике ПУСК. */
  jumpBtn: $('btnJump'),
  crouchBtn: $('btnCrouch'),
  /* Удар посохом и знак стойки (06.10, отзыв часть 7). */
  strikeBtn: $('btnStrike'),
  zaryad: $('zaryad'),
  stance: $('stance'),
  daemons: $('daemons'),
  /* Слой «г»: разговор и журнал заданий. */
  talkBtn: $('btn-talk'),
  /* Сброс очереди (отзыв 04.10, п.9) — то же, что Q. */
  dump: $('btn-dump'),
  dumpShelf: $('btn-dump-shelf'),
  /* Задания слева (отзыв 04.10, п.20). */
  treker: $('treker'),
  trekerHead: $('trekerHead'),
  trekerList: $('trekerList'),
  talk: $('talk'),
  talkName: $('talkName'),
  talkWait: $('talkWait'),
  talkLine: $('talkLine'),
  talkChoices: $('talkChoices'),
  talkLenta: $('talkLenta'),
  talkIstoriya: $('talkIstoriya'),
  questOpen: $('questOpen'),
  zhurnal: $('zhurnal'),
  zhurnalList: $('zhurnalList'),
  zhurnalCount: $('zhurnalCount'),
  zhurnalMore: $('zhurnalMore'),
  zhurnalClose: $('zhurnalClose'),
};

/*
 * Книга живёт рядом с игрой, а не внутри мира: мир не знает, что игрок
 * уже видел, и знать не должен — иначе один и тот же этаж вёл бы себя
 * по-разному у двух людей и перестал бы быть тем же этажом.
 */
export const book = loadBook();

/* Клавиши стихий переехали в src/vvod/knopki-namerenie.js (06.10): их
   читает и прогон без экрана. Отсюда — тем же именем, как раньше. */
export { CHARGE_KEYS } from '../vvod/knopki-namerenie.js';

export const SFX_BY_EVENT = {
  shot: 'shot',
  swing: 'swing',
  impact: 'impact',
  'charge-start': 'charge',
  charge: 'land',
  'daemon-windup': 'beamup',
  resist: 'resist',
  knock: 'knock',
  'dver-skrip': 'dver',
  kill: 'kill',
  death: 'death',
  pickup: 'pickup',
  dry: 'dry',
  glass: 'glass',
  /* Высота (06.10, src/mir/vysota.js). */
  climb: 'step',
  fall: 'knock',
  push: 'step',
  'window-out': 'step',
  land: 'step',
  'staff-swing': 'swing',
  /* Заряд посоха и стихия в руке (06.10, src/mir/posoh.js, ruka.js):
     пустой посох щёлкает отказом, молния в руке потрескивает. */
  'posoh-pust': 'resist',
  tresk: 'dry',
  panel: 'chain',
  slam: 'impact',
  spot: 'spot',
  cleared: 'exit',
  chain: 'chain',
  ignite: 'ignite',
  doused: 'doused',
  spill: 'doused',
  /* Химия мира (06.10): массивное занялось стоя, огонь потушен. Звуки —
     уже существующие: новый звук без заказа не появляется (свод, п.22). */
  vspyhnul: 'ignite',
  potushen: 'doused',
  /* Объекты (06.10, src/obekty/): звуки — из того, что уже есть. */
  'obekt-udar': 'impact',
  'obekt-upal': 'knock',
  'obekt-stena': 'impact',
  'obekt-podzhog': 'ignite',
  'obekt-pogas': 'doused',
  /* Вещь несёт стихию (khimiya, nositeli.js; Fable 29.11: «мокрое/заряженное не
     читается»): занялась — треск огня, намокла — плеск, зарядилась и ударила —
     треск тока. Звуки — уже существующие (свод п.22). */
  'obekt-fire': 'ignite',
  'obekt-water': 'doused',
  'obekt-bolt': 'chain',
  'obekt-udaril-tokom': 'chain',
  'obekt-pogashen': 'doused',
};
