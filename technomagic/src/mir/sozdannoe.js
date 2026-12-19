/*
 * ЛИМИТ СОЗДАННОГО ПО ДОГОВОРУ (этап 18, 27.10; образец — бюджет эха Echoes
 * of Wisdom, docs/RAZBOR-ZELDA-I-POHOZHIE-2026-10-27.md Z26, топ-10 №4).
 *
 * Смесь превращает ров в мост: лёд (СТУЖА, МЕТЕЛЬ), брод (ГРЯЗЬ, ЗЫБУН),
 * камень (ЛАВА в воде) — src/level/plitki.js, moatAfter; src/mir/sled.js,
 * reshapeMoat. Каждый такой выпуск — одна созданная вещь («кусок»: клетки,
 * которые он превратил). По договору со сбытом разом стоит не больше N
 * кусков (level.dogovorSozdannogo; деревня v2 — 3, src/derevnya2/chasy.js):
 * N+1-й — и самый старый тает (лёд и брод снова ров, камень уходит под воду).
 * Кто стоял на растаявшем — на берег мокрым (plunge, как у льда от огня).
 * Это честная цена «заморозить весь пруд»: три куска, не тридцать.
 *
 * Почему N = 3: столько же, сколько бюджет кольца (level.kolcoBudget) и
 * нижняя граница бюджета эха (3–6); переправы деревни (сток, островок, река
 * у Монтёрской просеки) берутся одним-двумя кусками, и третий остаётся на
 * ошибку. Кусок, растаявший раньше сам (огонь по льду), место освобождает.
 *
 * Видно числом: событие { type: 'sozdano', skolko, limit, kind } — строка
 * «СОЗДАНО 2 ИЗ 3 ПО ДОГОВОРУ» (src/glavnoe/sobytiya.js); растаял старый —
 * { type: 'sozdannoe-rastayalo', kind, kletok, x, y } и строка, что именно.
 *
 *   МИР      world.sozdannoe = { kuski: [{ id, kind, kletki, t }], schet } —
 *            только данные (кольцо и сохранения копируют как есть).
 *
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: SOZDANNOE.on = false — лимита нет, стоит сколько
 * создал; tests/sozdannoe-limit.mjs обязан покраснеть.
 */

import { TILE, TILE_SIZE } from '../level.js';
import { GROUND, FIXED_GROUND } from '../field.js';

export const SOZDANNOE = { on: true };
const VID = { [TILE.FROZEN]: 'led', [TILE.MIRE]: 'brod', [TILE.STONE]: 'kamen' };
export const SLOVO_SOZDANNOGO = { led: 'ЛЁД', brod: 'БРОД', kamen: 'КАМЕНЬ' };

export const limitSozdannogo = (world) => (SOZDANNOE.on && world.level && world.level.dogovorSozdannogo) || 0;

const sozdannaya = (world, idx) => VID[world.tiles[idx]] !== undefined;

/* Клетки, которых уже нет созданными (растопил огонь), из кусков — вон. */
function podchistit(st, world, novye = null) {
  for (const k of st.kuski) k.kletki = k.kletki.filter((idx) => sozdannaya(world, idx) && !(novye && novye.has(idx)));
  st.kuski = st.kuski.filter((k) => k.kletki.length);
}

function centr(world, kletki) {
  let sx = 0;
  let sy = 0;
  for (const idx of kletki) {
    sx += ((idx % world.w) + 0.5) * TILE_SIZE;
    sy += (((idx / world.w) | 0) + 0.5) * TILE_SIZE;
  }
  return { x: sx / kletki.length, y: sy / kletki.length };
}

/* Старый кусок тает: клетки — снова ров. Вернёт true, если кто-то над водой. */
function rastopit(world, k) {
  const kletki = k.kletki.filter((idx) => sozdannaya(world, idx));
  for (const idx of kletki) {
    world.tiles[idx] = TILE.DEEP;
    const fixed = FIXED_GROUND[TILE.DEEP];
    world.ground[idx] = fixed === undefined ? GROUND.NONE : fixed;
    world.groundLife[idx] = fixed === undefined ? 0 : Number.POSITIVE_INFINITY;
    world.groundAge[idx] = 0;
  }
  if (!kletki.length) return false;
  world.rebake = true;
  const c = centr(world, kletki);
  world.events.push({ type: 'sozdannoe-rastayalo', kind: k.kind, kletok: kletki.length, id: k.id, x: c.x, y: c.y });
  return true;
}

/*
 * Ров стал мостом в клетках changed (sled.js, после reshapeMoat). Вернёт
 * true, если растаял старый кусок, — тогда sled.js выносит тела на берег.
 */
export function zapisatSozdannoe(world, changed) {
  const n = limitSozdannogo(world);
  if (!n || !changed || !changed.size) return false;
  const kletki = [...changed].filter((idx) => sozdannaya(world, idx));
  if (!kletki.length) return false;
  if (!world.sozdannoe) world.sozdannoe = { kuski: [], schet: 0 };
  const st = world.sozdannoe;
  podchistit(st, world, new Set(kletki));
  st.schet += 1;
  const kind = VID[world.tiles[kletki[0]]];
  st.kuski.push({ id: st.schet, kind, kletki, t: world.time });
  let rastayalo = false;
  while (st.kuski.length > n) rastayalo = rastopit(world, st.kuski.shift()) || rastayalo;
  const c = centr(world, kletki);
  world.events.push({ type: 'sozdano', skolko: st.kuski.length, limit: n, kind, x: c.x, y: c.y });
  return rastayalo;
}

/* Для экрана и проверок: сколько стоит сейчас и сколько можно. */
export function sozdannoeSeychas(world) {
  const n = limitSozdannogo(world);
  if (!n) return null;
  const kuski = ((world.sozdannoe && world.sozdannoe.kuski) || [])
    .map((k) => ({ id: k.id, kind: k.kind, kletok: k.kletki.filter((idx) => sozdannaya(world, idx)).length }))
    .filter((k) => k.kletok > 0);
  return { skolko: kuski.length, limit: n, kuski };
}
