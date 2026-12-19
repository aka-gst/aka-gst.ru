/*
 * ПРОЩЕНИЕ ДЛЯ ТЕХ, КТО ЧАСТО УМИРАЕТ (27.10, этап 16 плана
 * docs/PLAN-STROYKI-2026-10-27.md; решение Сергея — docs/RESHENIYA-KLASSY-
 * 2026-10-27.md: «прощать можно, врать числом нельзя»).
 *
 * Смерти копятся по МЕСТУ: место — клетка первой смерти, к нему липнут
 * смерти в радиусе RADIUS клеток. Это мешок «на место» реестра памяти мира
 * (src/pamyat/reestr.js): флаг mesto:<x>,<y> в world.mesta. Откат кольца
 * его не отнимает (src/kolco/snimok.js, restoreInto), новое прохождение —
 * новый мир, мешок пуст.
 *
 *   после 2-й смерти   подсказка лестницей приходит раньше: застревание у
 *                      квеста копится вдвое быстрее (src/kvesty/dvizhok.js);
 *   после 3-й          стража здесь замечает медленнее — время заметить
 *                      ×ZAMETIT (src/ii/dozor.js, src/ii/dumat.js), и откат
 *                      кольцом длиннее — точка не ближе OTKAT_MIN с вместо
 *                      KOLCO.MIN_BACK (src/kolco/zapis.js; нет такой — как было).
 *
 * «Здесь» — герой ближе RADIUS клеток к месту. Прощение тихое: ни строки,
 * ни значка. ЧИСЛА НЕ ВРУТ: шкалы, счётчики, статус, «откат на N с»
 * считаются от того, что было, — прощение меняет только сам мир (сколько
 * страж смотрит, куда вернуло), а не то, что о нём показано.
 *
 * Не продаётся за смерть нарочно: смерть в первые NE_SCHITAT с после
 * отката не считается (умереть сразу после возврата — не «застрял здесь»).
 * Место пройдено — герой дальше PROYDENO_R клеток от него PROYDENO_SEK с
 * подряд, живой: флаг уходит (прощение снято; умрёт там снова — с нуля).
 *
 * Поломка для проверки: PROSHCHENIE.on = false — смерти не копятся, ничего
 * не меняется (tests/proshchenie.mjs, контроль «выключено»).
 */

import { TILE_SIZE } from '../level.js';
import { postavitFlag } from './reestr.js';

export const PROSHCHENIE = {
  on: true,
  RADIUS: 4,          /* клеток: смерти ближе — одно место */
  PODSKAZKA_POSLE: 2, /* смертей: подсказка раньше */
  PODSKAZKA_USKOR: 2, /* во столько быстрее копится застревание */
  STRAZHA_POSLE: 3,   /* смертей: стража медленнее, откат длиннее */
  ZAMETIT: 1.3,       /* × время заметить */
  OTKAT_MIN: 5,       /* с: откат не ближе (обычно KOLCO.MIN_BACK = 3) */
  NE_SCHITAT: 3,      /* с после отката: смерть не считается */
  PROYDENO_R: 8,      /* клеток от места */
  PROYDENO_SEK: 20,   /* с подряд дальше PROYDENO_R — место пройдено */
};

const T = TILE_SIZE;
const kletka = (v) => Math.floor(v / T);
const daleko = (m, x, y) => Math.hypot(kletka(x) - m.x, kletka(y) - m.y);

/* Место, где герой сейчас (ближе RADIUS), с наибольшим числом смертей. */
export function mestoGeroya(world, x = world.player.x, y = world.player.y) {
  if (!PROSHCHENIE.on || !world.mesta) return null;
  let luchshee = null;
  for (const m of Object.values(world.mesta)) {
    if (!m || daleko(m, x, y) > PROSHCHENIE.RADIUS) continue;
    if (!luchshee || m.smerti > luchshee.smerti) luchshee = m;
  }
  return luchshee;
}

/*
 * Смерть героя — в два шага, чтобы засчитать только ту, что откатилась
 * (src/kolco/zapis.js, ringRewind; без точки отката — обычная смерть, и
 * прогон в Node зовёт откат каждый кадр, пока герой мёртв):
 *   ocenitSmert(world)        — до отката, герой там, где умер: какой по
 *                               счёту она будет здесь, или null — не
 *                               считается (выключено, рано после отката);
 *   zapisatSmert(world, s)    — откат случился: засчитать.
 */
export function ocenitSmert(world) {
  if (!PROSHCHENIE.on || !world.player) return null;
  const at = world.kolco && world.kolco.at;
  if (at && world.clock - at.clock < PROSHCHENIE.NE_SCHITAT) return null;
  const { x, y } = world.player;
  const m = mestoGeroya(world, x, y);
  return { m, x: kletka(x), y: kletka(y), smerti: (m ? m.smerti : 0) + 1, clock: world.clock };
}

/* Откат не ближе стольких секунд для этой смерти. */
export const minOtkatDlya = (s, obychno) => (s && s.smerti >= PROSHCHENIE.STRAZHA_POSLE ? Math.max(obychno, PROSHCHENIE.OTKAT_MIN) : obychno);

export function zapisatSmert(world, s = ocenitSmert(world)) {
  if (!s) return null;
  let m = s.m && world.mesta && Object.values(world.mesta).includes(s.m) ? s.m : null;
  if (!m) {
    m = { x: s.x, y: s.y, smerti: 0, t: [], vneS: null };
    if (!postavitFlag(world, `mesto:${m.x},${m.y}`, m)) return null;
  }
  m.smerti += 1;
  m.t.push(Math.round(s.clock * 10) / 10);
  m.vneS = null;
  return m;
}

const smertiZdes = (world) => (mestoGeroya(world) || { smerti: 0 }).smerti;

/* Во сколько раз дольше страж «понимает», кого видит. */
export const mnozhitelZametit = (world) => (smertiZdes(world) >= PROSHCHENIE.STRAZHA_POSLE ? PROSHCHENIE.ZAMETIT : 1);

/* Во сколько раз быстрее копится застревание у подсказок квеста. */
export const uskorPodskazki = (world) => (smertiZdes(world) >= PROSHCHENIE.PODSKAZKA_POSLE ? PROSHCHENIE.PODSKAZKA_USKOR : 1);


/* Шаг мира: место пройдено — флаг уходит. Секунды — по часам этажа
   (world.clock: настоящее время, замедление их не растягивает); vneS —
   с каких часов герой вдали. Откат вернул часы раньше — отсчёт заново. */
export function shagMest(world) {
  if (!world.mesta || !world.player) return;
  const p = world.player;
  const chasy = world.clock || 0;
  for (const [imya, m] of Object.entries(world.mesta)) {
    if (!m) continue;
    if (!(p.alive && daleko(m, p.x, p.y) > PROSHCHENIE.PROYDENO_R)) { m.vneS = null; continue; }
    if (m.vneS === null || m.vneS === undefined || chasy < m.vneS) m.vneS = chasy;
    if (chasy - m.vneS >= PROSHCHENIE.PROYDENO_SEK) delete world.mesta[imya];
  }
}
