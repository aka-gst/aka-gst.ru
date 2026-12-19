/*
 * ДЕРЕВНЯ v2 — ВЫБОР ПРОХОЖДЕНИЯ И ПРОШЛОЕ (слова Сергея 22.10: «при старте
 * нужно нормальное первое меню; кнопки — первое прохождение, второе или
 * третье; в зависимости от этого 1, 2 или 3 уровня магии для комбинаций;
 * жители помнят прошлые прохождения; если выбираешь второе/третье, а сыграл
 * только первое, игра просто случайно делает события прошлого и не говорит»).
 *
 * Без DOM: хранилище передаётся снаружи (localStorage в игре, объект в
 * проверке). Экран меню — src/glavnoe/menyu.js.
 *
 * МАГИЯ. Прохождение N — N рук (rukDlya, src/derevnya/prohody.js): на
 * первом в руке одна стихия (связок нет, кроме камня посоха), на втором —
 * пары, на третьем — тройки. Так было и раньше; меню только даёт выбрать N.
 *
 * ПАМЯТЬ. Деревня помнит прошлые прохождения записью (технически —
 * technomagic.derevnya2.pamyat.v1, поле istoriya: путь и любимая стихия
 * каждого прохождения). Чем мир на неё отвечает — уже есть: стража с начала
 * в снаряжении против стихий, которыми тебя запомнили (level.gotovy,
 * src/derevnya/sled.js), деревня знает пути (экран итога).
 *
 * ПРИДУМАННОЕ ПРОШЛОЕ. Выбрал N, а по-настоящему сыграно меньше N − 1:
 * недостающие прохождения придумываются по зерну — из набора правдоподобных
 * событий деревни (SOBYTIYA). Каждое событие — это то, чем мир отвечает
 * настоящему прошлому: путь в башню и стихия, которую деревня запомнила.
 * Мир реагирует на придуманное так же, как на настоящее, и ничего не
 * объясняет. Придуманное записывается (KLYUCH_VYDUMKI) с зерном и не
 * меняется между запусками; «НОВАЯ ИГРА С НУЛЯ» стирает и его.
 * Проверка — tests/ui-menyu.mjs.
 */

import { chitatPamyat, GLAVNYE, SNARYAZHENIE } from '../derevnya/prohody.js';
import { derevnya2Dlya, ETAZH2 } from './prohody.js';
import { chitatNavsegda, zapisatNavsegda, zabytNavsegda } from '../pamyat/navsegda.js';
import { prizrakiDlya } from './prizrak-vydumka.js';

/* Старый ключ (до 27.10): теперь — флаг proshloe.vydumka мешка «навсегда». */
export const KLYUCH_VYDUMKI = 'technomagic.derevnya2.vydumka.v1';
export const PROHODOV_V_MENYU = 3;

/* Что могло случиться в прошлые разы. id — для записи и проверки (на экран
   не выходит); put и stihiya — то, что деревня из этого запомнила; след на
   карте и закрытый способ — src/derevnya2/proshloe.js (SOBYTIYA_SLEDY,
   те же id; tests/ui-proshloe.mjs сверяет, что у каждого есть след). */
export const SOBYTIYA = [
  { id: 'sgorel-saray', put: 'gromko', stihiya: 'fire' },
  { id: 'vybito-okno-mashinnogo', put: 'gromko', stihiya: 'earth' },
  { id: 'banka-ushla-rekoy', put: 'tiho', stihiya: 'water' },
  { id: 'pobit-strazh-u-mosta', put: 'gromko', stihiya: 'bolt' },
  { id: 'razobran-yashchik', put: 'tiho', stihiya: 'wind' },
  { id: 'podzhog-pogreba', put: 'tiho', stihiya: 'fire' },
  { id: 'zamknut-shchitok', put: 'gromko', stihiya: 'bolt' },
  { id: 'pogasheno-kapishche', put: 'tiho', stihiya: 'water' },
];

/* Зерно → поток чисел (mulberry32): одно зерно — одно прошлое. */
function potok(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Прошлые прохождения 1..skolko, придуманные по зерну. */
export function vydumatProshloe(seed, skolko) {
  const r = potok(seed);
  const out = [];
  for (let k = 1; k <= skolko; k += 1) {
    const s = SOBYTIYA[Math.floor(r() * SOBYTIYA.length)];
    out.push({ prohod: k, put: s.put, stihiya: s.stihiya, sobytie: s.id, vydumano: true });
  }
  return out;
}

/* Придуманное прошлое — флаг мешка «навсегда» proshloe.vydumka
   (src/pamyat/reestr.js) в ключе этажа v2 (до 27.10 — KLYUCH_VYDUMKI). */
export function chitatVydumku(store) {
  if (!store) return null;
  const v = chitatNavsegda(store, ETAZH2)['proshloe.vydumka'];
  if (!v || typeof v !== 'object' || !Number.isFinite(v.seed) || !Array.isArray(v.istoriya)) return null;
  return v;
}

export function zabytVydumku(store) {
  if (!store) return false;
  return zabytNavsegda(store, ETAZH2, ['proshloe.vydumka'], 'vydumka');
}

const novoeZerno = () => (Math.floor(Math.random() * 0xFFFFFFFF) >>> 0);

/*
 * Память для прохождения n: настоящее прошлое (istoriya) — как было;
 * недостающее до n − 1 — придуманное (одно и то же при том же зерне,
 * записано). Ответ: { pamyat, vydumano } — vydumano: сколько придумано.
 */
export function pamyatDlyaProhoda(store, n, { seed = null } = {}) {
  const nuzhno = Math.max(0, Math.min(PROHODOV_V_MENYU, n | 0) - 1);
  const real = chitatPamyat(store, ETAZH2);
  const nastoyashchie = new Map();
  for (const z of real.istoriya || []) {
    const k = z && z.prohod | 0;
    if (k >= 1 && k <= nuzhno && !nastoyashchie.has(k)) nastoyashchie.set(k, z);
  }
  /* Сыграно по-настоящему: номер в памяти минус один. Старая память без
     истории — её пути и стихии и есть прошлое. */
  const sygrano = Math.max(0, real.prohod - 1);
  const proshloe = [];
  let vydumano = 0;
  if (nuzhno > 0) {
    let v = chitatVydumku(store);
    const nedostayot = [];
    for (let k = 1; k <= nuzhno; k += 1) if (!nastoyashchie.has(k) && k > sygrano) nedostayot.push(k);
    if (nedostayot.length) {
      if (!v || v.istoriya.length < nuzhno || (seed !== null && v.seed !== seed)) {
        const zerno = seed !== null ? seed : (v ? v.seed : novoeZerno());
        v = { seed: zerno, istoriya: vydumatProshloe(zerno, PROHODOV_V_MENYU - 1) };
        if (store) zapisatNavsegda(store, ETAZH2, { 'proshloe.vydumka': v });
      }
    }
    for (let k = 1; k <= nuzhno; k += 1) {
      if (nastoyashchie.has(k)) proshloe.push(nastoyashchie.get(k));
      else if (k > sygrano && v) { proshloe.push(v.istoriya[k - 1]); vydumano += 1; }
    }
  }
  const puti = [];
  const stihii = [];
  for (const z of proshloe) {
    if (z.put && GLAVNYE.includes(z.put) && !puti.includes(z.put)) puti.push(z.put);
    if (z.stihiya && SNARYAZHENIE[z.stihiya] && !stihii.includes(z.stihiya)) stihii.push(z.stihiya);
  }
  /* Старая память без истории (сыграно ≥ нужного): её пути и стихии. */
  if (nuzhno > 0 && sygrano >= nuzhno && !nastoyashchie.size) {
    for (const p of real.puti) if (!puti.includes(p)) puti.push(p);
    for (const s of real.stihii) if (!stihii.includes(s)) stihii.push(s);
  }
  return { pamyat: { prohod: nuzhno + 1, puti, stihii, istoriya: proshloe }, vydumano };
}

/*
 * Прошлые «я» (этап 14): память прохождения n с призраками — записи
 * прошлых прохождений из мешка «навсегда» (proshloe.zapis:<k>), а где
 * записи нет — придуманные по событию (src/derevnya2/prizrak-vydumka.js).
 * Сама память (pamyat) не меняется — призраки идут только в уровень.
 */
export function sPrizrakami(store, pamyat, n) {
  if (!pamyat || (n | 0) < 2) return pamyat;
  const flagi = store ? chitatNavsegda(store, ETAZH2) : {};
  return { ...pamyat, prizraki: prizrakiDlya(pamyat.istoriya, n | 0, flagi) };
}

/* Уровень прохождения n с прошлым (настоящим и придуманным) и его призраками. */
export function urovenProhoda(store, n, opts = {}) {
  const { pamyat, vydumano } = pamyatDlyaProhoda(store, n, opts);
  return { level: derevnya2Dlya(pamyat.prohod, sPrizrakami(store, pamyat, pamyat.prohod)), pamyat, vydumano };
}

/* Какое прохождение по-настоящему следующее (подсветить в меню). */
export function sleduyushcheeNastoyashchee(store) {
  return Math.min(PROHODOV_V_MENYU, Math.max(1, chitatPamyat(store, ETAZH2).prohod));
}
