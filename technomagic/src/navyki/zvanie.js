/*
 * ЗВАНИЕ (27.10, этап 7; решения Сергея — docs/RESHENIYA-KLASSY-2026-10-27.md,
 * разбор — docs/KVESTY-KAK-DELAT.md §5б.1–5б.3, §5б.8).
 *
 * Класс не выбирают на старте: его даёт деревня ЗВАНИЕМ по тому, что ты
 * делал. Звание считается из правды навыков (src/navyki/model.js), а не из
 * образа: образ может врать («увидели во дворе — значит, вор»), звание — нет.
 *
 *   ГРУППЫ    у каждого звания — ядро (навыки, без которых звания нет) и
 *             опора (растут попутно, но сами звания не дают):
 *               маг     ядро огонь, вода, ветер, земля, молния; опора алхимия
 *               вор     ядро карманник, взлом; опора скрытность, укрытие, лазание
 *               воин    ядро посох, метание; опора акробатика
 *               шептун  ядро убеждение
 *   ОЧКИ      сумма ядра + половина опоры (ZVANIE.vesOpory).
 *   ПРАВИЛО   звание даётся, когда очки ≥ ZVANIE.porog И хотя бы один навык
 *             ядра ≥ ZVANIE.yadro. Подходят сразу несколько — у кого очков
 *             больше. Заблудившийся новичок лазает и ходит присев рядом со
 *             стражей — это опора, ядро вора у него 0: вором не станет.
 *             Маг, ни разу не крадший, — тоже (карманник и взлом по нулям).
 *   ЧИСЛА     навык растёт ~0,09 за действие с последствием, не чаще раза в
 *             2 с (rost.js): 3 очка ядра — около 32 разных краж, порог 6 —
 *             около 10–15 минут игры одним стилем.
 *   УРОК      (решение Сергея 27.10, вечер, п.1 — «звание вора») урок
 *             мастера (uchitel.js) даёт не больше ZVANIE.dolyaUroka очков
 *             звания (половину порога), остальное — только своими делами:
 *             очки урока лежат в world.navyki.urok отдельно от своих, и ядро
 *             считается по СВОИМ очкам. Вор с уроком у Сани (+10
 *             карманника) — 3 очка из 6; ещё 3 своих в ядре (кражи) —
 *             звание. Только у званий из ZVANIE.urokPolovina (сейчас вор).
 *   ОДИН РАЗ  на прохождение: звание лежит флагом «zvanie» в мешке «на
 *             прохождение» (src/pamyat/reestr.js). Новое прохождение
 *             считает его заново из навыков — навыки живут между
 *             прохождениями, значит, звание вернётся сразу.
 *   СЦЕНА     одна строка: житель, что ближе и видит героя, говорит её над
 *             головой; на экране — «ДЕРЕВНЯ ЗОВЁТ ТЕБЯ …» (src/glavnoe/vor.js).
 *
 * Глагол есть у вора (src/vor/karman.js), воина (src/voin/: ритм посоха,
 * отбив дальнего, поднять и швырнуть по массе) и шептуна (src/sheptun/
 * zahvat.js — захват разума). Маг — звание даётся и видно, глагол —
 * следующие этапы.
 *
 * ПОЛОМКИ ДЛЯ ПРОВЕРКИ (tests/vor-zvanie.mjs обязан покраснеть):
 *   ZVANIE.on = false       — звания нет ни у кого;
 *   ZVANIE.yadro = 0        — ядро не требуется: заблудившийся становится вором;
 *   ZVANIE.urokPolovina = false — очки урока как свои: звание вора за один урок.
 */

import { TILE_SIZE } from '../level.js';
import { vkl } from './model.js';
import { postavitFlag } from '../pamyat/reestr.js';

/* urokPolovina — у каких званий урок не больше половины: решение Сергея —
   про вора; воин и шептун пока берут звание уроком (Прохор, Валентина
   Петровна), их — отдельным его словом. */
export const ZVANIE = { on: true, porog: 6, yadro: 3, vesOpory: 0.5, urokPolovina: ['vor'], dolyaUroka: 0.5 };
const polovina = (id) => Array.isArray(ZVANIE.urokPolovina) && ZVANIE.urokPolovina.includes(id);

export const ZVANIYA = {
  mag: { slovo: 'МАГ', zovyot: 'МАГОМ', yadro: ['fire', 'water', 'wind', 'earth', 'bolt'], opora: ['alhimiya'] },
  vor: { slovo: 'ВОР', zovyot: 'ВОРОМ', yadro: ['karmannik', 'vzlom'], opora: ['skrytnost', 'ukrytie', 'lazanie'] },
  voin: { slovo: 'ВОИН', zovyot: 'СИЛАЧОМ', yadro: ['posoh', 'metanie'], opora: ['akrobatika'] },
  shepot: { slovo: 'ШЕПТУН', zovyot: 'ШЕПТУНОМ', yadro: ['ubezhdenie'], opora: [] },
};
export const ID_ZVANIY = Object.keys(ZVANIYA);
export const FLAG_ZVANIYA = 'zvanie';

/* Очки звания по значениям навыков zn ({ id: 0..100 }). */
export function ochki(zn, id) {
  const z = ZVANIYA[id];
  const v = (n) => Math.max(0, Number(zn && zn[n]) || 0);
  return z.yadro.reduce((s, n) => s + v(n), 0) + ZVANIE.vesOpory * z.opora.reduce((s, n) => s + v(n), 0);
}
export const yadroMax = (zn, id) => Math.max(0, ...ZVANIYA[id].yadro.map((n) => Number(zn && zn[n]) || 0));

/*
 * Очки звания с уроками: { vsego, svoi, urok } — свои (значение минус
 * выученное у мастера), урок (выученное, не больше половины порога) и их
 * сумма. urok — { навык: очков с уроков } (world.navyki.urok).
 */
export function ochkiZvaniya(zn, urok, id) {
  if (!polovina(id) || !urok) { const o = ochki(zn, id); return { vsego: o, svoi: o, urok: 0 }; }
  const z = ZVANIYA[id];
  const v = (n) => Math.max(0, Number(zn && zn[n]) || 0);
  const u = (n) => Math.min(v(n), Math.max(0, Number(urok[n]) || 0));
  const ves = (n) => (z.yadro.includes(n) ? 1 : ZVANIE.vesOpory);
  const vse = [...z.yadro, ...z.opora];
  const svoi = vse.reduce((s, n) => s + ves(n) * (v(n) - u(n)), 0);
  const izUroka = vse.reduce((s, n) => s + ves(n) * u(n), 0);
  const uchteno = Math.min(izUroka, ZVANIE.porog * ZVANIE.dolyaUroka);
  return { vsego: svoi + uchteno, svoi, urok: uchteno };
}
/* Наибольший СВОЙ навык ядра (без выученного у мастера). */
export function yadroSvoe(zn, urok, id) {
  if (!polovina(id) || !urok) return yadroMax(zn, id);
  return Math.max(0, ...ZVANIYA[id].yadro.map((n) => (Number(zn && zn[n]) || 0) - Math.max(0, Number(urok[n]) || 0)));
}

/* Какое звание дают эти навыки: id или null. Чистая функция — её зовут и
   проверки. urok — очки с уроков (world.navyki.urok), без него — всё своё. */
export function kandidat(zn, urok = null) {
  if (!ZVANIE.on) return null;
  let best = null;
  for (const id of ID_ZVANIY) {
    const o = ochkiZvaniya(zn, urok, id).vsego;
    if (o < ZVANIE.porog - 1e-9 || yadroSvoe(zn, urok, id) < ZVANIE.yadro - 1e-9) continue;
    if (!best || o > best.o) best = { id, o };
  }
  return best ? best.id : null;
}

/* Звание героя в этом мире или null. */
export function zvanieGeroya(world) {
  const f = world && world.zhiteli && world.zhiteli.flags;
  const z = f && f[FLAG_ZVANIYA];
  return typeof z === 'string' && ZVANIYA[z] ? z : null;
}

/* Кто из жителей скажет строку сцены: ближний, кто видит героя (до 9 клеток). */
function ktoSkazhet(world) {
  const p = world.player;
  let best = null;
  for (const civ of world.civilians || []) {
    if (!civ.alive || (civ.downed || 0) > 0 || !civ.resident) continue;
    const d = Math.hypot(civ.x - p.x, civ.y - p.y);
    if (d > 9 * TILE_SIZE || (best && d >= best.d)) continue;
    best = { civ, d };
  }
  return best ? best.civ : null;
}

/*
 * Шаг (src/mir/shag.js, после шага навыков): звания нет — посчитать; стало
 * — флаг и событие сцены { type: 'zvanie', zvanie, kto }. Строку над головой
 * говорит экран (src/glavnoe/vor.js): слова — данные экрана, не мира.
 */
export function shagZvaniya(world) {
  if (!ZVANIE.on || !vkl(world) || !world.zhiteli || !world.player || !world.player.alive) return null;
  if (zvanieGeroya(world)) return null;
  const id = kandidat(world.navyki.zn, world.navyki.urok);
  if (!id) return null;
  if (!postavitFlag(world, FLAG_ZVANIYA, id)) return null;
  const civ = ktoSkazhet(world);
  const e = {
    type: 'zvanie', zvanie: id, kto: civ ? civ.resident.id : null,
    x: world.player.x, y: world.player.y, ochki: Math.round(ochkiZvaniya(world.navyki.zn, world.navyki.urok, id).vsego * 10) / 10,
  };
  world.events.push(e);
  return e;
}
