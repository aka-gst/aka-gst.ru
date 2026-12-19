/*
 * ВОИН: ПОДСКАЗКИ МЕХАНИК В МОМЕНТ НУЖДЫ (этап 7; свод п.11, решение
 * Сергея 27.10: у каждой основной механики — одна подсказка в момент нужды;
 * список — docs/INTERFEYS-PRAVILA.md «Основные механики»).
 *
 * Мир решает только КОГДА — чистыми вопросами к событиям кадра; слова —
 * src/voin/slova.js. Каждая — один раз за мир (world.voinPodskazki):
 * событие { type: 'voin-nuzhda-<id>', id, tekst, tekstPalec, kanal: 'podskazka', sek }.
 * Тип на каждую механику свой — чтобы реестр механик экрана (src/mehaniki.js,
 * поле sobytie) подхватил её одной строкой данных; показ, «один раз за
 * прохождение», «понял» и повтор после трёх неудач — там (ведёт агент экрана,
 * строки передачи — в docs/INTERFEYS-PRAVILA.md, «воин»).
 *
 *   kombo    сбитый одним ударом посоха страж встал рядом (событие wake
 *            ближе 5 клеток в 6 с после staff по стражу) — ритм не знают;
 *   sila     ПУСК у тяжёлого: «не поднять» (voin-ne-podnyat) — число и откуда
 *            растёт сила (ответ «БОЧКА 40 > СИЛА 15» — тем же событием);
 *   podnyat  герой упёрся в вещь и толкает её (obekt-tolkaet), а она ему
 *            по силе — хочет сдвинуть, значит, о глаголе не знают;
 *   otbiv    чужой снаряд прошёл ближе клетки от героя или убил его;
 *   ogon     горючее в руках занялось (voin-tleet) — что будет дальше.
 *
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: NUZHDA_VOINA.strict = false — подсказки по первому
 * удару и первому ПУСК, без нужды; tests/voin-kombo.mjs («до нужды молчит»)
 * обязан покраснеть.
 */

import { TILE_SIZE } from '../level.js';
import { silaVoina } from './sila.js';
import { chtoPodnyat } from './brosok.js';
import { slovoVoina, SLOVA_VOINA } from './slova.js';

const T = TILE_SIZE;

export const NUZHDA_VOINA = { strict: true, kombo: { r: 5 * T, sek: 6 }, otbivR: T, sek: 4.5 };

function skazat(world, id) {
  const bylo = world.voinPodskazki || (world.voinPodskazki = {});
  if (bylo[id]) return;
  bylo[id] = world.time;
  const palec = SLOVA_VOINA[`podskazka.${id}.palec`] ? slovoVoina(`podskazka.${id}.palec`) : slovoVoina(`podskazka.${id}`);
  world.events.push({ type: `voin-nuzhda-${id}`, id, tekst: slovoVoina(`podskazka.${id}`), tekstPalec: palec, kanal: 'podskazka', sek: NUZHDA_VOINA.sek });
}

/* Шаг подсказок: после всех событий кадра (src/voin/shag.js). */
export function shagNuzhdy(world) {
  if (!silaVoina(world) || !world.player) return;
  const p = world.player;
  const ev = world.events;
  const m = world.voinNuzhda || (world.voinNuzhda = { udar: -Infinity });
  for (const e of ev) {
    if (e.type === 'staff' && e.hit === 'guard') m.udar = world.time;
    if (!NUZHDA_VOINA.strict) {
      if (e.type === 'staff') skazat(world, 'kombo');
      if (e.type === 'dry') skazat(world, 'podnyat');
      continue;
    }
    if (e.type === 'wake' && world.time - m.udar <= NUZHDA_VOINA.kombo.sek
      && world.enemies.some((g) => g.alive && !(g.downed > 0) && Math.hypot(g.x - p.x, g.y - p.y) <= NUZHDA_VOINA.kombo.r)) skazat(world, 'kombo');
    if (e.type === 'voin-ne-podnyat') skazat(world, 'sila');
    if (e.type === 'obekt-tolkaet' && !(world.voinPodskazki && world.voinPodskazki.podnyat)) {
      const c = chtoPodnyat(world);
      if (c && c.mozhno) skazat(world, 'podnyat');
    }
    if (e.type === 'voin-tleet') skazat(world, 'ogon');
    if ((e.type === 'death' || e.type === 'oglushen') && (e.cause === 'shot')) skazat(world, 'otbiv');
  }
  if (NUZHDA_VOINA.strict && !(world.voinPodskazki && world.voinPodskazki.otbiv)) {
    for (const b of world.bullets || []) {
      if (b.from !== 'enemy' || b.life <= 0) continue;
      if (Math.hypot(b.x - p.x, b.y - p.y) <= NUZHDA_VOINA.otbivR + 9) { skazat(world, 'otbiv'); break; }
    }
  }
}
