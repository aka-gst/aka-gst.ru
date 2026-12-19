/*
 * ЗАПИСНАЯ КНИЖКА ГЕРОЯ (27.10, docs/KVESTY-KAK-DELAT.md §5 «Outer Wilds»,
 * §9 п.3): знание, которое ПЕРЕЖИВАЕТ прохождение — коды, расписания,
 * тайники, найденные пути. Основа перепрохождений: на втором разе герой
 * знает то, что узнал в первом.
 *
 * Чем отличается от журнала открытий мира (src/zhurnal-mira.js): журнал —
 * как устроен МИР ВООБЩЕ («дверь можно поджечь»), живёт в книге браузера;
 * книжка — факты ЭТОЙ деревни («код хранилища», «пруд спущен»), живёт под
 * ключом этажа рядом с памятью деревни. Повторов между ними нет: знание
 * из записки (zamki, 'znanie:kod') пишется сюда, закон химии — туда.
 * «НОВАЯ ИГРА С НУЛЯ» стирает оба (src/glavnoe/derevnya.js).
 *
 * Мир: world.knizhka = { zapisi: { id: { t, prohod, otkuda } }, uliki: { … } } —
 * только данные (снимок кольца копирует как есть; откат знания не отнимает —
 * src/kolco/snimok.js, restoreInto). Условие квеста { znanie: 'id' } видит
 * и книжку (src/kvesty/usloviya.js).
 *
 * Хранилище — мешок «навсегда» реестра памяти мира (src/pamyat/reestr.js,
 * src/pamyat/navsegda.js): один ключ этажа technomagic.<этаж>.navsegda.v1
 * с памятью деревни; до 27.10 — свой ключ technomagic.<этаж>.knizhka.v1
 * (KLYUCHI_KNIZHKI: старые записи читаются, пока нового ключа нет).
 * Нет хранилища (инкогнито, Node) — книжка живёт до конца мира и молча не
 * пишется: это чужое окружение, а не наша ошибка (свод 7р).
 *
 * УЛИКИ НИТЕЙ (27.10, поле uliki исхода квеста; разбор —
 * docs/RAZBOR-ARHIVA-SERGEYA-2026-10-27.md §5, дневник-карта мыслей как в
 * Pathologic 2 — экрана пока нет, только данные): uliki[id] = { nit, svyaz,
 * status, t, prohod, otkuda }. status 'est' — исход положил улику; 'ne-sbudetsya'
 * — квест провален, улика его «не сбудется». Пришла та же улика исходом
 * позже (другое прохождение) — оживает в 'est'; 'est' провал не гасит.
 *
 * Поломка для проверки: KNIZHKA.on = false — ничего не записывается и не
 * читается (tests/kvesty-knizhka.mjs обязан покраснеть).
 */

import { chitatNavsegda, zapisatNavsegda, zabytNavsegda } from '../pamyat/navsegda.js';

/* Не импорт из src/derevnya/prohody.js: тот при загрузке собирает уровень
   деревни, а книжку грузит создание мира — вышло бы кольцо импортов
   (redaktor/model.js недоопределён). Те же две строки здесь. */
const etazhUrovnya = (level) => (level && level.derevnya2 ? 'derevnya2' : 'derevnya');
function hranilishche() {
  try {
    const s = globalThis.localStorage;
    return s || null;
  } catch (error) {
    return null;
  }
}

export const KNIZHKA = { on: true, store: undefined };
export const KLYUCHI_KNIZHKI = Object.freeze({
  derevnya: 'technomagic.derevnya.knizhka.v1',
  derevnya2: 'technomagic.derevnya2.knizhka.v1',
});

const pustaya = () => ({ zapisi: {}, uliki: {} });
export const NITI = ['kolco', 'gildii', 'banka'];
export const STATUS_ULIKI = ['est', 'ne-sbudetsya'];
/* Хранилище: подставное (проверка) или localStorage. */
const store = () => (KNIZHKA.store !== undefined ? KNIZHKA.store : hranilishche());

function klyuch(etazh) {
  const k = KLYUCHI_KNIZHKI[etazh];
  if (!k) throw new Error(`книжка: этажа «${etazh}» нет (есть ${Object.keys(KLYUCHI_KNIZHKI).join(', ')})`);
  return k;
}

/*
 * Книжка — флаги мешка «навсегда» (src/pamyat/reestr.js): знание —
 * znanie:<id>, улика — ulika:<id>, в одном ключе этажа с памятью деревни
 * (src/pamyat/navsegda.js; до 27.10 — свой ключ KLYUCHI_KNIZHKI[этаж]).
 * Читается и чистится как прежде (tests/pamyat-do-posle.mjs).
 */
export function chitatKnizhku(s, etazh) {
  if (!KNIZHKA.on || !s) return pustaya();
  try {
    klyuch(etazh);
    const f = chitatNavsegda(s, etazh);
    const zapisi = {};
    const uliki = {};
    for (const [imya, z] of Object.entries(f)) {
      if (imya.startsWith('znanie:')) {
        const id = imya.slice(7);
        if (id && z && typeof z === 'object') zapisi[id] = { t: Number(z.t) || 0, prohod: Number(z.prohod) || 1, otkuda: z.otkuda || null };
      } else if (imya.startsWith('ulika:')) {
        const id = imya.slice(6);
        const u = z;
        if (!id || !u || typeof u !== 'object' || !NITI.includes(u.nit)) continue;
        uliki[id] = {
          nit: u.nit, svyaz: Array.isArray(u.svyaz) ? u.svyaz.filter((x) => typeof x === 'string') : [],
          status: STATUS_ULIKI.includes(u.status) ? u.status : 'est', t: Number(u.t) || 0, prohod: Number(u.prohod) || 1, otkuda: u.otkuda || null,
        };
      }
    }
    return { zapisi, uliki };
  } catch (error) {
    console.warn('книжка: не читается —', String(error && error.message || error));
    return pustaya();
  }
}

export function zapisatKnizhku(s, knizhka, etazh) {
  if (!KNIZHKA.on || !s) return false;
  try {
    klyuch(etazh);
  } catch (error) {
    console.warn('книжка: не записалась —', String(error && error.message || error));
    return false;
  }
  const izm = {};
  for (const [id, z] of Object.entries(knizhka.zapisi || {})) izm[`znanie:${id}`] = z;
  for (const [id, u] of Object.entries(knizhka.uliki || {})) izm[`ulika:${id}`] = u;
  return zapisatNavsegda(s, etazh, izm, { zamenitSemyi: ['znanie:', 'ulika:'] });
}

/* «НОВАЯ ИГРА С НУЛЯ». */
export function steretKnizhku(s, etazh) {
  if (!s) return false;
  try { klyuch(etazh); } catch (error) { return false; }
  return zabytNavsegda(s, etazh, ['znanie:', 'ulika:'], 'knizhka');
}

/* Книжка в мир — на этаже деревни (на старте мира). */
export function nachatKnizhku(world) {
  const level = world.level || {};
  if (!level.derevnya) { world.knizhka = null; return; }
  world.knizhka = chitatKnizhku(store(), etazhUrovnya(level));
}

/* Записать знание: новое — событие 'knizhka' и сразу в хранилище (упади
   игра через секунду — знание не пропадёт, свод п.28в). */
export function zapisatZnanie(world, id, otkuda = null) {
  if (!KNIZHKA.on || !id) return false;
  if (!world.knizhka) world.knizhka = pustaya();
  if (world.knizhka.zapisi[id]) return false;
  world.knizhka.zapisi[id] = { t: world.time || 0, prohod: (world.level && world.level.prohod) || 1, otkuda };
  world.events.push({ type: 'knizhka', id });
  if (world.level && world.level.derevnya) zapisatKnizhku(store(), world.knizhka, etazhUrovnya(world.level));
  return true;
}

/*
 * Улика нити (поле uliki исхода квеста): { id, nit, svyaz? }. status — 'est'
 * (исход) или 'ne-sbudetsya' (провал). Событие 'ulika' и сразу в хранилище.
 * Ответ — true, если запись появилась или сменила статус. Улика без id или с
 * чужой нитью — наша ошибка данных: громко (свод 7р), не пишется.
 */
export function zapisatUliku(world, ulika, otkuda = null, status = 'est') {
  if (!KNIZHKA.on || !ulika) return false;
  if (!ulika.id || !NITI.includes(ulika.nit) || !STATUS_ULIKI.includes(status)) {
    console.warn(`книжка: улика ${JSON.stringify(ulika)} (${status}) — нет id или нить не из ${NITI.join(', ')}`);
    return false;
  }
  if (!world.knizhka) world.knizhka = pustaya();
  if (!world.knizhka.uliki) world.knizhka.uliki = {};
  const byla = world.knizhka.uliki[ulika.id];
  if (byla && (byla.status === status || byla.status === 'est')) return false;
  world.knizhka.uliki[ulika.id] = {
    nit: ulika.nit, svyaz: (ulika.svyaz || []).slice(), status,
    t: world.time || 0, prohod: (world.level && world.level.prohod) || 1, otkuda,
  };
  world.events.push({ type: 'ulika', id: ulika.id, nit: ulika.nit, status });
  if (world.level && world.level.derevnya) zapisatKnizhku(store(), world.knizhka, etazhUrovnya(world.level));
  return true;
}

export const ulikaLi = (world, id) => (KNIZHKA.on && world.knizhka && world.knizhka.uliki && world.knizhka.uliki[id]) || null;

export const znaetLi = (world, id) => Boolean(KNIZHKA.on && world.knizhka && world.knizhka.zapisi[id]);
