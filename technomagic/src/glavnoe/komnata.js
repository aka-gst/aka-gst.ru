/*
 * ТЕХНОМАГИЯ — обвязка «Комнаты на 10 минут» (`?komnata`, src/komnata/):
 * звонок с одной кнопкой, счётчик партии и квитанция «Облмагсбыта».
 * На других этажах модуль ничего не делает.
 *
 * СЧЁТЧИК (src/pulse.js, свод п.30; ничего о человеке):
 *   komnata-start             { nomer }            — начало партии, номер в этом браузере;
 *   komnata-pervoe-zaklinanie { sek, nomer }       — секунд от начала партии до первого выпуска;
 *   komnata-konec             { ishod, sposob, kvtch, sek, nomer, vyzov, vyzovEst } — квитанция показана;
 *   komnata-vtoraya           { nomer }            — сам нажал «ЕЩЁ РАЗ» на квитанции;
 *   komnata-proshcheno        { sek, nomer }       — первая поимка в первые 5 минут прощена;
 *   komnata-kvitanciya        { kak, nomer }       — взял квитанцию картинкой (podelilsya | skachal);
 *   komnata-ushel             { faza, sek, nomer, zaklinaniy, banka } — «где бросил»: вкладку
 *                             спрятали или закрыли (faza: zvonok | igra | kvitanciya); не чаще
 *                             раза в USHEL_PAUZA_S — последний за партию и есть точка ухода.
 * У всех — sreda: 'boy' | 'preview' (проверочные метятся, свод п.30).
 *
 * «ТАК ДЕЛАЮТ N%» — из общего облака (src/vendor/oblako@v1.0.0, коллекция
 * rekordy: rezhim = способ, ochki = кВт·ч·10). Слово Сергея 21.11: процент —
 * с 5 проходов, до этого «ВЫ СРЕДИ ПЕРВЫХ». Облако не ответило — строки нет
 * (выдумывать N нельзя). Не на aka-gst.ru — пишем в проверочную игру
 * `test:…` (свод п.30: проверочные метить до боевого хранилища).
 *
 * Тексты — черновик сессии, не голос Сергея.
 */

import { HAB_ON, habUspeh, habKlyuch, habPropusk } from './hab.js';
import { pulse } from '../pulse.js';
import { rekord, rekordy } from '../vendor/oblako@v1.0.0/src/index.js';
import { itogKomnaty } from '../komnata/schyot.js';
import { kadryKomnaty, kartinka, otdat } from '../komnata/kvitanciya.js';
import { vyzovDnya, vypolnen } from '../komnata/vyzov.js';
import { zacepka, dostupny } from '../komnata/zacepka.js';
import { KOPILKA, zapomnitSposob, strokaKopilki } from '../komnata/kollekciya.js';
import { SPOSOBY } from '../dvor-sled.js';
import { S } from './sostoyanie.js';
import { showVeil, kratkoUpravlenie, showFound, setToast } from './ekran.js';
import { ui } from './osnova.js';

export const KOMNATA_OBLAKO = { porog: 5, skolko: 100 };
/* Прощение (разбор Fable 27.11, п.4: «первые 5 минут — предупреждение, не
   тюрьма»): первую поимку в первые PROSHCHENIE.sek секунд партии кольцо
   отматывает на пару секунд назад с предупреждением; вторую — квитанция. */
export const PROSHCHENIE = { on: true, sek: 300, raz: 1 };

/* Боевое — только aka-gst.ru вне /preview/: проходы на preview (наши и
   проверка Сергея) не входят в «так делают N%» и метятся в счётчике. */
const BOEVOY = typeof location !== 'undefined' && /(^|\.)aka-gst\.ru$/.test(location.hostname)
  && !location.pathname.startsWith('/preview/');
const SREDA = BOEVOY ? 'boy' : 'preview';
const IGRA = BOEVOY ? 'technomagic-komnata' : 'test:technomagic-komnata';
const K_NOMER = 'technomagic-komnata-partiy';

const SPOSOB_SLOVAMI = {
  ...SPOSOBY,
  obryv: 'ВЕТЕР: СТРАЖ УЛЕТЕЛ В ЛЮК',
  naprolom: 'НАПРОЛОМ',
};

let nomer = 0;
let pervoeOtpravleno = false;
let naKvitancii = false;
let faza = 'zvonok';
let prosheno = 0;
let poslednyaya = null;
let ushelV = -Infinity;
const USHEL_PAUZA_S = 20;

function prochitatNomer() {
  try { return Number(localStorage.getItem(K_NOMER)) || 0; } catch (error) { return 0; }
}
function zapisatNomer(n) {
  try { localStorage.setItem(K_NOMER, String(n)); } catch (error) { /* инкогнито — номер живёт до перезагрузки */ }
}

const vremya = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const kvtchSlovami = (k) => `${k.toFixed(1).replace('.', ',')} кВт·ч`;
const skolkoSposobov = (n) => (n === 1 ? 'СПОСОБ' : n >= 2 && n <= 4 ? 'СПОСОБА' : 'СПОСОБОВ');

/* Звонок: одна кнопка, она же включает звук (жест пользователя). */
export function zvonokKomnaty() {
  /* Своя раскладка кнопок (bokom.css): ≤ 8 в бою, боком — как стоя. */
  document.body.classList.add('komnata');
  showVeil({
    tone: 'call',
    kicker: 'ОБЛМАГСБЫТ · ДВОР ПОДСТАНЦИИ',
    title: 'УКРАДИ БАНКУ',
    text: 'В сторожке — банка с мозгом начальника. Магия по счётчику, всё — в квитанцию. Способов несколько.',
    stats: `<span class="kratko">${kratkoUpravlenie()[0]}</span>`
      + `<span class="kv-vyzov">ВЫЗОВ ДНЯ: ${vyzovDnya().tekst}</span>`,
    action: 'ИГРАТЬ',
  });
}

/* Начало партии (зовёт startLevel). С квитанции — это и есть «вторая партия». */
export function startKomnaty() {
  if (naKvitancii) pulse('komnata-vtoraya', { nomer: prochitatNomer() + 1, sreda: SREDA });
  naKvitancii = false;
  faza = 'igra';
  prosheno = 0;
  nomer = prochitatNomer() + 1;
  zapisatNomer(nomer);
  pervoeOtpravleno = false;
  pulse('komnata-start', { nomer, sreda: SREDA });
  /* Первый кадр и прицел держит бочка со свечой — подсказку ставит мир
     (src/komnata/cepochka.js); стражу в кадр кладёт ракурс «север вверх». */
}

/* Поймали: можно ли простить (кольцу ещё есть куда отмотать — решает оно). */
export function mozhnoProstit(w) {
  return Boolean(PROSHCHENIE.on && w && w.time < PROSHCHENIE.sek && prosheno < PROSHCHENIE.raz);
}
/* Кольцо отмотало — прощение засчитано: предупреждение и событие. */
export function prostil(w) {
  prosheno += 1;
  pulse('komnata-proshcheno', { sek: Math.round(w.time), nomer, sreda: SREDA });
  /* Плашкой, а не тостом: тост «КОЛЬЦО ВЕРНУЛО» придёт следующим кадром и перебил бы. */
  showFound('ОБЛМАГСБЫТ · ПРЕДУПРЕЖДЕНИЕ', 'ПЕРВЫЙ РАЗ ПРОЩАЕМ', 'ПОЙМАЮТ ЕЩЁ — ОТКЛЮЧИМ', '#ffd27a', { seconds: 3.5, vazhnaya: true });
  return true;
}

/* Каждый кадр партии: первое заклинание — один раз за партию. */
let vytashcheno = 0;
export function kadrKomnaty() {
  if (S.world && S.level && S.level.komnata) kadryKomnaty(S.world);
  /* Сорвался — кольцо вытащило на старт (src/mir/obryv.js, vytashchit). */
  const n = (S.world && S.world.vytashcheno) || 0;
  if (n > vytashcheno) {
    const raz = S.level && S.level.obryvRaz != null ? S.level.obryvRaz : null;
    const eshche = raz == null ? '' : raz - n > 0 ? ` · ЕЩЁ ${raz - n} РАЗ` : ' · БОЛЬШЕ НЕ ВЫТАЩИТ';
    setToast((S.world.vytashchenoKuda === 'storozhka' ? 'СОРВАЛСЯ — КОЛЬЦО ВЕРНУЛО В СТОРОЖКУ' : 'СОРВАЛСЯ — КОЛЬЦО ВЫТАЩИЛО НА СТАРТ') + eshche, 3, 'sobytie');
  }
  vytashcheno = n;
  if (pervoeOtpravleno || !S.world || !S.level || !S.level.komnata) return;
  const k = S.world.komnataSchyot;
  if (!k || k.pervoe === null) return;
  pervoeOtpravleno = true;
  pulse('komnata-pervoe-zaklinanie', { sek: Math.round(k.pervoe), nomer, sreda: SREDA });
}

/* Квитанция: и при выносе банки, и при поимке (зовут clearScreen/deathScreen). */
export function kvitanciyaKomnaty() {
  kadrKomnaty();
  naKvitancii = true;
  faza = 'kvitanciya';
  const it = itogKomnaty(S.world);
  const vyzov = vyzovDnya();
  it.vyzov = { tekst: vyzov.tekst, est: vypolnen(vyzov, it, S.world) };
  /* Копилка (src/komnata/kollekciya.js): найденное за все партии; зацепка —
     к тому, чего не находил никогда, а не только в этой партии. */
  const vseSposoby = Object.keys(SPOSOBY);
  it.kopilka = zapomnitSposob(typeof localStorage !== 'undefined' ? localStorage : null, 'komnata', it.ishod === 'proshel' ? it.sposob : null, vseSposoby);
  const neNajdeny = it.ostalis.filter((s) => !it.kopilka.najdeno.includes(s));
  it.zacepka = zacepka(it.sposob, dostupny(neNajdeny.length ? neNajdeny : it.ostalis, S.world.elements), nomer);
  poslednyaya = it;
  pulse('komnata-konec', { ishod: it.ishod, sposob: it.sposob || '', kvtch: it.kvtch, sek: it.sek, nomer, sreda: SREDA, vyzov: vyzov.id, vyzovEst: it.vyzov.est ? 1 : 0 });
  const proshel = it.ishod === 'proshel';
  /* Хаб (?hab): банка начальника учит стихию, кнопка — «В ДЕРЕВНЮ» (src/glavnoe/hab.js). */
  const vyuchil = proshel && HAB_ON ? habUspeh() : null;
  const dolya = { tekst: proshel ? 'ТАК ДЕЛАЮТ: СЧИТАЕМ…' : '' };
  const stroka = (cls, t) => `<span class="kv-${cls}">${t}</span>`;
  const stats = () => [
    proshel ? stroka('sposob', `СПОСОБ: ${SPOSOB_SLOVAMI[it.sposob] || it.sposob}`) : '',
    stroka('magiya', `МАГИИ СОЖЖЕНО: ${kvtchSlovami(it.kvtch)} · ЗАКЛИНАНИЙ ${it.vypuskov}`),
    stroka('vremya', `ВРЕМЯ ${vremya(it.sek)}`),
    stroka('vyzov', `ВЫЗОВ ДНЯ ${it.vyzov.est ? 'ВЫПОЛНЕН' : 'НЕ ВЫПОЛНЕН'}: ${it.vyzov.tekst}`),
    proshel && dolya.tekst ? stroka('dolya', dolya.tekst) : '',
    stroka('eshche', KOPILKA.on ? strokaKopilki(it.kopilka, vseSposoby.length) : (it.eshche ? `ЕСТЬ ЕЩЁ ${it.eshche} ${skolkoSposobov(it.eshche)}` : 'ТЫ ИСПРОБОВАЛ ВСЕ СПОСОБЫ')),
    it.zacepka ? stroka('zacepka', `ЗАМЕТИЛ? ${it.zacepka}`) : '',
  ].join('');
  const pokazat = () => showVeil({
    tone: proshel ? 'clear' : 'dead',
    kicker: 'ОБЛМАГСБЫТ · КВИТАНЦИЯ ЗА ПАРТИЮ',
    title: proshel ? 'БАНКА У ТЕБЯ' : 'ОТКЛЮЧЁН',
    text: (proshel
      ? 'Начальник едет с тобой. Счёт за магию придёт по месту жительства.'
      : 'Тебя сняли с линии. Банка осталась у начальника, счёт — у тебя.')
      + (vyuchil ? ` Банка шепчет: ты теперь знаешь ${vyuchil}.${habKlyuch()}` : '')
      + (proshel ? habPropusk() : ''),
    stats: stats(),
    action: proshel && HAB_ON ? 'В ДЕРЕВНЮ' : 'ЕЩЁ РАЗ',
    second: !proshel && HAB_ON ? 'В ДЕРЕВНЮ' : 'КВИТАНЦИЯ КАРТИНКОЙ',
  });
  pokazat();
  if (proshel) {
    skolkoDelayut(it).then((t) => {
      dolya.tekst = t;
      /* Человек мог уже нажать «ЕЩЁ РАЗ» — тогда квитанции нет и трогать нечего. */
      if (naKvitancii && ui.veil && !ui.veil.hidden) ui.veilStats.innerHTML = stats();
    });
  }
}

/* Кнопка «КВИТАНЦИЯ КАРТИНКОЙ» (src/glavnoe/knopki.js): нарисовать и отдать. */
export async function kartinkaKvitancii() {
  const it = poslednyaya;
  if (!it) return false;
  try {
    const { png, nomer: n } = await kartinka(it, nomer, SPOSOB_SLOVAMI[it.sposob] || it.sposob || '');
    if (!png) throw new Error('PNG не собрался');
    const kak = await otdat(png, n);
    pulse('komnata-kvitanciya', { kak, nomer, sreda: SREDA });
    return kak;
  } catch (error) {
    console.warn('комната: квитанция картинкой не вышла —', String(error && error.message || error));
    return false;
  }
}

/* Записать свой проход и посчитать долю своего способа. '' — облако молчит. */
async function skolkoDelayut(it) {
  try {
    await rekord(IGRA, { ochki: Math.round(it.kvtch * 10), rezhim: it.sposob });
    const po = await Promise.all(Object.keys(SPOSOB_SLOVAMI).map((s) => rekordy(IGRA, { rezhim: s, skolko: KOMNATA_OBLAKO.skolko })));
    const vsego = po.reduce((a, r) => a + r.length, 0);
    if (!vsego) return '';
    if (vsego < KOMNATA_OBLAKO.porog) return 'ТАК ДЕЛАЮТ: ВЫ СРЕДИ ПЕРВЫХ';
    const svoi = po[Object.keys(SPOSOB_SLOVAMI).indexOf(it.sposob)].length;
    return `ТАК ДЕЛАЮТ ${Math.round((100 * svoi) / vsego)}%`;
  } catch (error) {
    console.warn('комната: доля способа не посчиталась —', error);
    return '';
  }
}

/* «Где бросил»: вкладку спрятали (телефон часто не шлёт pagehide) или закрыли. */
export function ushelKomnaty(event) {
  if (!S.level || !S.level.komnata) return false;
  if (event && event.type === 'visibilitychange' && document.visibilityState !== 'hidden') return false;
  const seychas = performance.now() / 1000;
  if (seychas - ushelV < USHEL_PAUZA_S) return false;
  ushelV = seychas;
  const w = S.world;
  const k = (w && w.komnataSchyot) || { vypuskov: 0 };
  pulse('komnata-ushel', {
    faza, nomer, sreda: SREDA,
    sek: w && faza !== 'zvonok' ? Math.round(w.time) : 0,
    zaklinaniy: k.vypuskov,
    banka: w && w.operation && w.operation.coreTaken ? 1 : 0,
  });
  return true;
}
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.addEventListener('pagehide', ushelKomnaty);
  document.addEventListener('visibilitychange', ushelKomnaty);
}

if (typeof requestAnimationFrame === 'function') {
  const kadr = () => { if (S.scene === 'play') kadrKomnaty(); requestAnimationFrame(kadr); };
  requestAnimationFrame(kadr);
}
