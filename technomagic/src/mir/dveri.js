/*
 * ЖИВЫЕ ДВЕРИ (22.10, отзыв Сергея п.35 «можем сделать открывающиеся-
 * закрывающиеся двери?» — да; этаж с флагом level.dveriZhivye, деревня v2).
 *
 * Простая дверь (TILE.DOOR) закрыта, пока рядом никого нет: держит взгляд
 * и снаряд. Подошёл к ней кто угодно — герой, житель, страж — створка
 * поворачивается (DVERI_MIR.skorost) и стоит открытой, пока в проёме кто-то
 * есть, и ещё DVERI_MIR.zakrytZa секунд после. Открытая дверь — пустой
 * проём: сквозь неё видно и стреляется. Запертые двери (WOOD, METAL,
 * силовые) — как были.
 *
 * Клетку двери мы не меняем — меняется только её прочтение: tileAt
 * (src/mir/setka.js) отдаёт открытую дверь как пол, а на ней стоит всё
 * зрение мира (hasSight, конус стражи, взгляд с высоты, лучи и снаряды).
 * Печь этажа поэтому не перепекается от каждого прохода: створку рисует
 * живой слой (src/view3d/igra/dveri.js) по world.dveri[i].ugol.
 *
 *   world.dveri       — [{ at, x, y, os, ugol 0..1, zhdat, otkryta }]
 *   world.dverOtkryta — Uint8Array: 1 — дверь открыта (держит ли она взгляд)
 *   события           — { type: 'dver', otkryta: true|false, x, y }
 *
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: DVERI_MIR.on = false — двери не открываются
 * (tests/derevnya2-dveri-zhivye.mjs обязан покраснеть на «вошёл — видит»).
 */

import { TILE, TILE_SIZE } from '../level.js';
import { osDveri } from '../level/dveri.js';

const T = TILE_SIZE;

export const DVERI_MIR = {
  on: true,
  zakrytZa: 2,      /* с: столько стоит открытой после того, как проём опустел */
  skorost: 3.5,     /* доля поворота в секунду (≈ 0,3 с на распах) */
  porog: 0.35,      /* с этой доли поворота проём считается открытым */
  ryadom: 0.85,     /* клеток от середины двери: кто ближе — та и открыта */
  skripR: 7,        /* клеток: ближе к герою — скрип слышен */
};

export function nachatDveri(world, level) {
  world.dveri = null;
  world.dverOtkryta = null;
  if (!level.dveriZhivye) return;
  const kl = (x, y) => (x < 0 || y < 0 || x >= world.w || y >= world.h ? TILE.WALL : world.tiles[y * world.w + x]);
  world.dveri = [];
  world.dverOtkryta = new Uint8Array(world.w * world.h);
  for (let at = 0; at < world.tiles.length; at += 1) {
    if (world.tiles[at] !== TILE.DOOR) continue;
    const x = at % world.w;
    const y = (at - x) / world.w;
    world.dveri.push({ at, x, y, os: osDveri(kl, x, y), ugol: 0, zhdat: 0, otkryta: false });
  }
}

function ktoRyadom(world, d) {
  const cx = (d.x + 0.5) * T;
  const cy = (d.y + 0.5) * T;
  const r = DVERI_MIR.ryadom * T;
  const blizko = (b) => b && b.alive !== false && Math.abs(b.x - cx) < r && Math.abs(b.y - cy) < r;
  if (blizko(world.player)) return true;
  for (const e of world.enemies) if (e.alive && blizko(e)) return true;
  for (const c of world.civilians || []) if (c.alive && blizko(c)) return true;
  return false;
}

/* Створку толкнули (удар посохом, src/mir/udar.js, 26.10): распахивается,
   как от подошедшего, и стоит zakrytZa. Дальше её ведёт shagDverey. */
export function tolknutDver(world, at) {
  if (!world.dveri || !DVERI_MIR.on || world.tiles[at] !== TILE.DOOR) return false;
  const d = world.dveri.find((q) => q.at === at);
  if (!d) return false;
  d.zhdat = DVERI_MIR.zakrytZa;
  return true;
}

export function shagDverey(world, dt) {
  if (!world.dveri) return;
  for (const d of world.dveri) {
    /* Сгорела, выбита — двери нет, держать нечего. */
    if (world.tiles[d.at] !== TILE.DOOR) {
      d.ugol = 0;
      world.dverOtkryta[d.at] = 0;
      continue;
    }
    if (DVERI_MIR.on && ktoRyadom(world, d)) d.zhdat = DVERI_MIR.zakrytZa;
    else d.zhdat = Math.max(0, d.zhdat - dt);
    const cel = d.zhdat > 0 ? 1 : 0;
    const shag = DVERI_MIR.skorost * dt;
    d.ugol = cel > d.ugol ? Math.min(cel, d.ugol + shag) : Math.max(cel, d.ugol - shag);
    const otkryta = d.ugol >= DVERI_MIR.porog;
    if (otkryta !== d.otkryta) {
      d.otkryta = otkryta;
      const x = (d.x + 0.5) * T;
      const y = (d.y + 0.5) * T;
      world.events.push({ type: 'dver', otkryta, x, y });
      /* Скрип — только рядом с героем: дверей в деревне три десятка, и
         жители ходят сквозь них весь день. */
      const p = world.player;
      if (p && Math.hypot(p.x - x, p.y - y) < DVERI_MIR.skripR * T) world.events.push({ type: 'dver-skrip', otkryta, x, y });
    }
    world.dverOtkryta[d.at] = otkryta ? 1 : 0;
  }
}
