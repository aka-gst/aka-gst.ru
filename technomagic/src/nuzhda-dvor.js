/*
 * «Двор алхимика»: подсказки в момент нужды и реплики жителя (06.10).
 *
 * Свод, п.11: подсказка приходит в момент нужды, а не списком на старте;
 * п.12: что игрок должен разгадать — не объяснять. Поэтому строки здесь —
 * наблюдения, а не инструкции: «стражи стоят в луже», а не «ударь током в
 * лужу». Что из этого следует, игрок решает сам.
 *
 * Только КОГДА, чистыми вопросами к миру; показывает src/glavnoe/dvor.js,
 * каждая подсказка — один раз за попытку (needs.shown). Житель говорит
 * свои строки по очереди, когда герой подошёл к нему ближе двух клеток.
 */

import { TILE, TILE_SIZE } from './level.js';

const T = TILE_SIZE;

export const PODSKAZKI = {
  brevna: 'БРЁВНА ТОЛЬКО НАГРЕЛИСЬ. ИМ МАЛО ОДНОГО ОГНЯ',
  luzha: 'СТРАЖИ СТОЯТ В ЛУЖЕ У КОЛОДЦА',
  svecha: 'СВЕЧА НА БОЧКЕ — У САМОЙ КОПНЫ',
  kray: 'КРАЙ СКАЛЫ. ВНИЗ — ДАЛЕКО',
  /* «Комната»: люк кабельного колодца у поста (src/komnata/uroven.js). */
  lyuk: 'У ПОСТА — ЛЮК КАБЕЛЬНОГО КОЛОДЦА. БЕЗ КРЫШКИ',
};

export const ZHITEL = [
  'Масло у сарая держат. Не дай бог искра.',
  'Эти двое так и стоят в луже у колодца. Простынут — а им хоть бы что.',
  'Свеча на бочке у самого сена… ветром бы не сдуло.',
];

export function createDvorNeeds() {
  return { shown: new Set(), zhitel: 0, zhitelPauza: 0 };
}

const blizko = (a, b, kletok) => Math.hypot(a.x - b.x, a.y - b.y) <= kletok * T;

function nagretoeBrevno(world, p) {
  const k = world.khim;
  if (!k) return false;
  for (let at = 0; at < k.teplo.length; at += 1) {
    if (world.tiles[at] !== TILE.LOG || k.gorit[at] || !(k.teplo[at] > 0.2)) continue;
    const c = { x: ((at % world.w) + 0.5) * T, y: (((at / world.w) | 0) + 0.5) * T };
    if (blizko(c, p, 7)) return true;
  }
  return false;
}

function uKraya(world, p) {
  const tx = Math.floor(p.x / T);
  const ty = Math.floor(p.y / T);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = tx + dx;
    const ny = ty + dy;
    if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) continue;
    if (world.tiles[ny * world.w + nx] === TILE.OBRYV) return true;
  }
  return false;
}

/* Что сказать сейчас: { key, text } или null. Помечает показанное. */
export function nuzhdaDvora(needs, world, dt = 0) {
  if (!world.level || !world.level.dvor || world.state !== 'play') return null;
  const p = world.player;
  if (!p.alive) return null;
  const skazat = (key) => {
    if (needs.shown.has(key)) return null;
    needs.shown.add(key);
    return { key, text: PODSKAZKI[key] };
  };

  /* Житель: строки по очереди, пока герой рядом; пауза между ними. */
  needs.zhitelPauza = Math.max(0, needs.zhitelPauza - dt);
  const civ = world.civilians.find((c) => c.alive);
  if (civ && blizko(civ, p, 2) && needs.zhitelPauza <= 0 && needs.zhitel < ZHITEL.length) {
    const text = ZHITEL[needs.zhitel];
    needs.zhitel += 1;
    needs.zhitelPauza = 4;
    return { key: `zhitel-${needs.zhitel}`, text: `ЖИТЕЛЬ: ${text}` };
  }

  if (nagretoeBrevno(world, p)) { const r = skazat('brevna'); if (r) return r; }
  const zhivye = world.enemies.filter((e) => e.alive && e.home);
  const vLuzhe = zhivye.filter((e) => world.ground[Math.floor(e.y / T) * world.w + Math.floor(e.x / T)] === 1);
  if (vLuzhe.length && vLuzhe.some((e) => blizko(e, p, 8) && p.y > e.y + T)) { const r = skazat('luzha'); if (r) return r; }
  const svecha = (world.obekty || []).find((o) => o.vid === 'svecha' && o.zhiv && o.ogon && !o.lezhit);
  if (svecha && blizko(svecha, p, 6)) { const r = skazat('svecha'); if (r) return r; }
  const lyuk = world.level.komnata && world.level.lyuk;
  if (lyuk && blizko({ x: (lyuk[0] + 1) * T, y: (lyuk[1] + 1) * T }, p, 6)) { const r = skazat('lyuk'); if (r) return r; }
  if (uKraya(world, p) && !(lyuk && blizko({ x: (lyuk[0] + 1) * T, y: (lyuk[1] + 1) * T }, p, 3))) { const r = skazat('kray'); if (r) return r; }
  return null;
}
