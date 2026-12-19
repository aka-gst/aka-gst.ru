/*
 * ДЕРЕВНЯ — прохождения и память деревни (06.10, ФИНИШ v3, поправки Сергея
 * 06.10 вечером: «три прохождения одной деревни»; уточнение того же дня:
 * «новая игра плюс» память не стирает, а копит).
 *
 *   ПРОХОЖДЕНИЕ  1-е — одна рука (одиночные стихии), камень в посохе даёт
 *                пару один раз; 2-е — две руки, камень даёт тройку; 3-е и
 *                дальше — три руки, камней нет (тройки и так есть).
 *   ПАМЯТЬ       в конце прохождения деревня запоминает главный путь игрока
 *                (tiho / gromko / otvlech) и любимую стихию — и КОПИТ: к
 *                следующему она готова ко всем путям и стихиям, что были:
 *     tiho      ставня на окне погреба (деревянная, заперта) и стражник на
 *               уступе над крышей галереи, лицом на крышу;
 *     gromko    щиток в железной клетке: клетку открывает ключ Сани (его
 *               задание — погасить свечу на площади) — тот же ключ, что от
 *               склада; либо щиток бить с другой стороны;
 *     otvlech   у моста бочка с водой (тушат быстро), а пост на плато перед
 *               воротами не уходит тушить вовсе;
 *     стихии    стража с начала в снаряжении против каждой любимой стихии
 *               (стойкость — src/mir/stoikost.js: удар не берёт, если ВСЕ
 *               его стихии в защите; смесь пробивает).
 *   Все три пути закрыты — ядро всё равно проходимо: щиток за клеткой берёт
 *   ключ Сани (путь «громко через Саню», tests/derevnya-prohody.mjs).
 *   Стирает память только «НОВАЯ ИГРА С НУЛЯ» (src/glavnoe/derevnya.js).
 *
 * Чистый модуль: хранилище передаётся снаружи (localStorage в игре, объект в
 * проверке); любое исключение хранилища — «недоступно», а не падение.
 */

import { TILE, ENTITY } from '../level.js';
import { STACK_LIMIT } from '../vendor/khimiya@1.4.1/magic.js';
import { vUroven, postavitSushchnost } from '../redaktor/model.js';
import { DEREVNYA, sobratDerevnyu, pravilaDerevni, DEREVNYA_PUT as P } from './uroven.js';
import { zabytNavyki } from '../navyki/hranenie.js';
import { zabytTyurmu } from './tyurma-pamyat.js';
import { chitatNavsegda, zapisatNavsegda, zabytNavsegda } from '../pamyat/navsegda.js';

export const PUTI = {
  tiho: 'ТИХО: ПО КРЫШЕ В ОКНО ПОГРЕБА',
  gromko: 'ГРОМКО: ЩИТОК И СИЛОВАЯ ДВЕРЬ',
  otvlech: 'ОТВЛЕЧЬ: ПОЖАР У МОСТА',
  naprolom: 'НАПРОЛОМ ЧЕРЕЗ ВОРОТА',
};
export const GLAVNYE = ['tiho', 'gromko', 'otvlech'];

/* Чем деревня встречает любимую стихию — словами для экрана итога. */
export const SNARYAZHENIE = {
  fire: 'пропитанные плащи против огня',
  water: 'промасленные плащи против воды',
  wind: 'тяжёлые сапоги против ветра',
  earth: 'щиты против камня',
  bolt: 'резиновые плащи против молнии',
};

/* Клетка Сани (его задание даёт ключ от склада — и от клетки щитка). */
export const ZADANIE_SANI = 'zad:19,20';
export const KLETKA_SHCHITKA = [16, 13];
export const STAVNYA = P.okno;
export const STRAZH_USTUPA = [38, 5];
export const BOCHKA_U_MOSTA = [32, 13];
export const POST_PLATO = [28, 8];

const pustaya = () => ({ prohod: 1, puti: [], stihii: [], istoriya: [] });

/* Сколько рук на этом прохождении. */
export const rukDlya = (prohod) => Math.max(1, Math.min(STACK_LIMIT, prohod | 0));

/* Ключ варианта уровня: одно прохождение + одна память — один уровень. */
function klyuch(prohod, pamyat) {
  const puti = GLAVNYE.filter((p) => pamyat && pamyat.puti && pamyat.puti.includes(p));
  const stihii = [...new Set((pamyat && pamyat.stihii) || [])].sort();
  return { prohod: Math.max(1, prohod | 0), puti, stihii, id: `${Math.max(1, prohod | 0)}|${puti.join(',')}|${stihii.join(',')}` };
}

const urovni = new Map();

/*
 * Уровень деревни для прохождения и памяти. Первое прохождение без памяти —
 * ровно DEREVNYA (файл редактора, tests/derevnya-etazh.mjs). Уровень общий и
 * неизменный: снимки (src/kolco/snimok.js) ссылаются в него, поэтому вариант
 * строится один раз и помнится.
 */
export function derevnyaDlya(prohod = 1, pamyat = null) {
  const k = klyuch(prohod, pamyat);
  if (k.prohod === 1 && !k.puti.length && !k.stihii.length) return DEREVNYA;
  if (urovni.has(k.id)) return urovni.get(k.id);
  const st = sobratDerevnyu();
  const kletka = (x, y) => y * st.w + x;
  const dopDveri = {};
  const neTushat = [];
  if (k.puti.includes('tiho')) {
    st.tiles[kletka(...STAVNYA)] = TILE.WOOD;
    postavitSushchnost(st, ...STRAZH_USTUPA, ENTITY.THUG);
    st.entities.find((e) => e.x === STRAZH_USTUPA[0] && e.y === STRAZH_USTUPA[1]).angle = 2;
  }
  if (k.puti.includes('gromko')) {
    st.tiles[kletka(...KLETKA_SHCHITKA)] = TILE.METAL;
    dopDveri[ZADANIE_SANI] = [KLETKA_SHCHITKA];
  }
  if (k.puti.includes('otvlech')) {
    st.tiles[kletka(...BOCHKA_U_MOSTA)] = TILE.BARREL;
    neTushat.push(POST_PLATO);
  }
  const level = pravilaDerevni(vUroven(st));
  level.stack = rukDlya(k.prohod);
  level.prohod = k.prohod;
  level.pamyat = { puti: k.puti, stihii: k.stihii };
  level.dopDveri = dopDveri;
  level.neTushat = neTushat;
  level.gotovy = k.stihii;
  if (k.prohod >= STACK_LIMIT) level.kamni = [];
  urovni.set(k.id, level);
  return level;
}

/* Вариант уровня — из мира (для сохранений): прохождение и память. */
export function variantUrovnya(level) {
  return { prohod: level.prohod || 1, pamyat: level.pamyat || { puti: [], stihii: [] }, etazh: etazhUrovnya(level) };
}

/* =========================================================
   ИТОГ ПРОХОЖДЕНИЯ — из следа мира (src/derevnya/sled.js)
   ========================================================= */

/* Любимая стихия: чаще всех выпускалась; ничья или ни одной — нет. */
export function lyubimaya(stihii = {}) {
  const ryad = Object.entries(stihii).sort((a, b) => b[1] - a[1]);
  if (!ryad.length || (ryad[1] && ryad[1][1] === ryad[0][1])) return null;
  return ryad[0][0];
}

export function itogProhoda(world) {
  const sled = world.derevnyaSled || {};
  return { put: sled.put || null, stihiya: lyubimaya(sled.stihii) };
}

/* Память после прохождения: пути и стихии копятся, номер растёт. */
export function zapomnit(pamyat, itog, sekund = 0) {
  const p = { ...pustaya(), ...(pamyat || {}) };
  const puti = [...p.puti];
  if (itog.put && GLAVNYE.includes(itog.put) && !puti.includes(itog.put)) puti.push(itog.put);
  const stihii = [...p.stihii];
  if (itog.stihiya && !stihii.includes(itog.stihiya)) stihii.push(itog.stihiya);
  return {
    prohod: p.prohod + 1,
    puti,
    stihii,
    istoriya: [...p.istoriya, { prohod: p.prohod, put: itog.put, stihiya: itog.stihiya, sekund: Math.round(sekund) }].slice(-20),
  };
}

/* Каких главных путей деревня ещё не знает. */
export const neizvestnyePuti = (pamyat) => GLAVNYE.filter((p) => !(pamyat && pamyat.puti || []).includes(p));

/* =========================================================
   ХРАНЕНИЕ ПАМЯТИ
   ========================================================= */

/*
 * ДВЕ ДЕРЕВНИ — ДВА ХРАНИЛИЩА (шлифовка 13.10, п.4). Этаж: 'derevnya' (v1,
 * `?derevnya`) или 'derevnya2' (v2, `?derevnya2`). У каждого свои ключи
 * памяти, автосохранений и слотов: точка v2 не ляжет в оглавление v1 и
 * наоборот. Ключи v1 — прежние, байт в байт: старые точки и память v1 не
 * трогаются (решение, беречь ли их, — за Сергеем).
 */
export const KLYUCHI = Object.freeze({
  derevnya: Object.freeze({ pamyat: 'technomagic.derevnya.pamyat.v1', sohr: 'technomagic.derevnya.sohraneniya.v1', slot: 'technomagic.derevnya.slot.v1' }),
  derevnya2: Object.freeze({ pamyat: 'technomagic.derevnya2.pamyat.v1', sohr: 'technomagic.derevnya2.sohraneniya.v1', slot: 'technomagic.derevnya2.slot.v1' }),
});
/* Этаж деревни по уровню. */
export const etazhUrovnya = (level) => (level && level.derevnya2 ? 'derevnya2' : 'derevnya');
/* Ключи этажа; неизвестный этаж — громко (ошибка вызова, свод п.7р). */
export function klyuchiEtazha(etazh = 'derevnya') {
  const k = KLYUCHI[etazh];
  if (!k) throw new Error(`деревня: этажа «${etazh}» нет (есть ${Object.keys(KLYUCHI).join(', ')})`);
  return k;
}

export const KLYUCH_PAMYATI = KLYUCHI.derevnya.pamyat;

/* localStorage браузера или null (инкогнито, запрет, Node). */
export function hranilishche() {
  try {
    const s = globalThis.localStorage;
    if (!s) return null;
    const probe = '__technomagic_probe';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch (error) {
    return null;
  }
}

/*
 * Память деревни — четыре флага мешка «навсегда» (src/pamyat/reestr.js:
 * derevnya.prohod / puti / stihii / istoriya) в одном ключе этажа
 * (src/pamyat/navsegda.js; до 27.10 — свой ключ KLYUCHI[этаж].pamyat).
 * Читается и чистится как прежде (tests/pamyat-do-posle.mjs).
 */
const POLYA_PAMYATI = ['prohod', 'puti', 'stihii', 'istoriya'];
export function chitatPamyat(store, etazh = 'derevnya') {
  klyuchiEtazha(etazh);
  if (!store) return pustaya();
  const f = chitatNavsegda(store, etazh);
  if (!POLYA_PAMYATI.some((pole) => f[`derevnya.${pole}`] !== undefined)) return pustaya();
  const p = Object.fromEntries(POLYA_PAMYATI.map((pole) => [pole, f[`derevnya.${pole}`]]));
  return {
    prohod: Math.max(1, p.prohod | 0),
    puti: Array.isArray(p.puti) ? p.puti.filter((x) => GLAVNYE.includes(x)) : [],
    stihii: Array.isArray(p.stihii) ? p.stihii.filter((x) => SNARYAZHENIE[x]) : [],
    istoriya: Array.isArray(p.istoriya) ? p.istoriya : [],
  };
}

export function zapisatPamyat(store, pamyat, etazh = 'derevnya') {
  klyuchiEtazha(etazh);
  if (!store) return false;
  return zapisatNavsegda(store, etazh, Object.fromEntries(POLYA_PAMYATI.map((pole) => [`derevnya.${pole}`, pamyat[pole]])));
}

/* «НОВАЯ ИГРА С НУЛЯ»: деревня забывает всё. Деревня v2 забывает только
   свою память: навыки и побеги из тюрьмы — общие ключи с v1, их стирает
   только «новая игра» v1 (не трогать прогресс v1 из v2). */
export function zabytVsyo(store, etazh = 'derevnya') {
  klyuchiEtazha(etazh);
  if (!store) return false;
  try {
    if (!zabytNavsegda(store, etazh, ['derevnya.'], 'pamyat')) return false;
    if (etazh !== 'derevnya') return true;
    zabytNavyki(store);
    /* Память побегов из тюрьмы (src/derevnya/tyurma-pamyat.js). */
    zabytTyurmu(store);
    return true;
  } catch (error) {
    return false;
  }
}

/* Уровень, с которого начинается игра в этом браузере. */
export function derevnyaIzPamyati(store = hranilishche()) {
  const p = chitatPamyat(store);
  return derevnyaDlya(p.prohod, p);
}
