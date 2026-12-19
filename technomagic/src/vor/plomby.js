/*
 * ПЛОМБЫ «ОБЛМАГСБЫТА» — ОТМЫЧКА С ШУМОМ (27.10, этап 7 — вор;
 * docs/KVESTY-KAK-DELAT.md §5б.6, docs/RAZBOR-SVOIH-IGR-2026-10-27.md, В.2).
 *
 * Пломба — замок и улика сразу. Ядро замка — общий модуль zamki (свод п.38а,
 * ~/dev/_games/_obshchee/zamki, копия src/vendor/zamki@1.1.0/ кладётся только
 * tools/obnovit-zamki.sh): штифтовый цилиндр, порядок заедания, окно давления.
 * Мир не замирает: каждое движение отмычкой — нажатие ПУСК у пломбы
 * (src/vor/karman.js, vorPusk), страж ходит, свеча догорает.
 *
 *   ДВИЖЕНИЕ  руки знают, какой штифт заедает и куда его вести (это навык,
 *             а не головоломка) — игрок задаёт ТЕМП:
 *               спокойно (пауза ≥ окна) — давление в окне (40), штифт
 *                 подаётся, шорох на ZAMKI.shumTiho;
 *               спешка (пауза < окна) — пережал (85): модуль не фиксирует
 *                 штифт и пишет промах; скрежет на ZAMKI.shumSpeshka,
 *                 промах — звяк на ZAMKI.shumPromah. Стража слышит (emitNoise).
 *             Окно 0,6 с, навык «Взлом» сужает его до 0,3 с на сотне.
 *             Пережал ZAMKI.lomPromahov раз — пломба лопнула: открыто, но
 *             сорвана и громко (kak: 'lom').
 *   ИСХОД     все штифты на линии — пломба снята: { type: 'plomba', kak:
 *             'otmychka', chisto } — chisto, если спешки не было. Пломба на
 *             двери (otkryvaet) — дверь отперта, как ключом.
 *   ХИМИЯ     вещество на клетке пломбы (src/mir/sled.js, land):
 *               огонь  плавит сургуч — снята без взлома, но СОРВАНА (видно);
 *               мороз  делает хрупкой — первое же движение ломает её
 *                      громко (открыто, но сорвана);
 *               молния — «самоподключение»: сорвана сразу, треск.
 *   УЛИКА     сорванную пломбу видит страж, проходя рядом (на виду, ближе
 *             ZAMKI.vidit клеток): событие plomba-zamechena, идёт смотреть.
 *
 * Навык «Взлом» (src/navyki/model.js) растёт от зафиксированного штифта и
 * снятой пломбы — до этапа 7 он стоял «пока не пригодилось».
 *
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: ZAMKI.on = false — пломб нет, ПУСК у двери «пусто»;
 * ZAMKI.speshkaGremit = false — спешка тихая (tests/vor-plomba.mjs краснеет).
 */

import { TILE, TILE_SIZE } from '../level.js';
import { LEVELS, makeSession, begin, selectPart, tensionTo, nudge } from '../vendor/zamki@1.1.0/lock-core.js';
import { emitNoise } from '../mir/zvuk-chasticy.js';
import { hasSight } from '../mir/telo.js';
import { vkl, otdacha } from '../navyki/model.js';
import { dobavit } from '../navyki/rost.js';

const T = TILE_SIZE;

export const ZAMKI = {
  on: true,
  speshkaGremit: true,
  dosyag: 1.45 * T,
  okno: 0.6, oknoNaSotne: 0.3,      /* с между движениями без спешки */
  davlenie: 40, perezhal: 85,
  shumTiho: 0.8 * T, shumSpeshka: 6 * T, shumPromah: 8 * T, shumLom: 9 * T,
  vidit: 6,                          /* клеток: сорванную видно */
  lomPromahov: 3,                    /* столько раз пережал (спешка без щелчка) — пломба лопнула */
};

/* Двери, которые пломба держит (как ключ, src/zhiteli/shablony.js). */
const DVER = new Set([TILE.WOOD, TILE.DOOR, TILE.METAL]);

export function plombyMira(world) {
  if (!world || !ZAMKI.on) return [];
  if (world.plomby) return world.plomby;
  const spisok = (world.level && world.level.plomby) || [];
  if (!spisok.length) return [];
  world.plomby = spisok.map((p) => ({
    id: p.id, cell: p.at[1] * world.w + p.at[0], x: (p.at[0] + 0.5) * T, y: (p.at[1] + 0.5) * T,
    otkryvaet: Boolean(p.otkryvaet), zamok: p.zamok || 0,
    /* Откуда пломбу видно: клетка перед дверью (lico), иначе сама клетка. */
    lx: ((p.lico || p.at)[0] + 0.5) * T, ly: ((p.lico || p.at)[1] + 0.5) * T,
    sost: 'cela', kak: null, chisto: null, hrupkaya: false, zamechena: false,
    s: makeSession(p.zamok || 0), t: -Infinity, dvizheniy: 0, speshek: 0, perezhal: 0,
  }));
  return world.plomby;
}

export const oknoOtmychki = (world) => ZAMKI.okno - (ZAMKI.okno - ZAMKI.oknoNaSotne) * otdacha(world, 'vzlom');

export function plombaRyadom(world) {
  if (!ZAMKI.on || !vkl(world)) return null;
  const p = world.player;
  let best = null;
  for (const pl of plombyMira(world)) {
    if (pl.sost !== 'cela') continue;
    const d = Math.hypot(pl.x - p.x, pl.y - p.y);
    if (d <= ZAMKI.dosyag && (!best || d < best.d)) best = { pl, d };
  }
  return best ? best.pl : null;
}

function otperet(world, pl) {
  if (!pl.otkryvaet || !DVER.has(world.tiles[pl.cell])) return;
  world.tiles[pl.cell] = TILE.FLOOR;
  world.rebake = true;
  world.events.push({ type: 'dver-otperta', x: pl.x, y: pl.y, plomba: pl.id });
}

/* Пломба снята: отмычкой (chisto — без спешки) или сорвана химией/ломом. */
function snyata(world, pl, kak, chisto) {
  pl.sost = chisto ? 'vskryta' : 'sorvana';
  pl.kak = kak;
  pl.chisto = chisto;
  /* Дверь отпирают руки (отмычка, мороз под отмычкой); огонь и ток снимают
     только пломбу — дверь остаётся, какой была (горит, если загорелась). */
  if (kak === 'otmychka' || kak === 'moroz' || kak === 'lom') otperet(world, pl);
  world.events.push({ type: 'plomba', id: pl.id, kak, chisto, x: pl.x, y: pl.y, kto: 'player', dvizheniy: pl.dvizheniy, speshek: pl.speshek });
}

/*
 * Одно движение отмычкой (ПУСК у пломбы). true — нажатие ушло в замок.
 */
export function dvizhenieOtmychkoy(world, pl) {
  const p = world.player;
  const now = world.clock || 0;
  p.cooldown = Math.max(p.cooldown || 0, 0.1);
  if (pl.hrupkaya) {
    emitNoise(world, pl.x, pl.y, ZAMKI.shumLom, 'player');
    snyata(world, pl, 'moroz', false);
    return true;
  }
  const lv = LEVELS[pl.zamok];
  let s = pl.s;
  if (!s.active) s = begin(s);
  const speshka = now - pl.t < oknoOtmychki(world);
  pl.t = now;
  pl.dvizheniy += 1;
  const idx = lv.order[s.progress];
  s = selectPart(s, idx);
  s = tensionTo(s, speshka ? ZAMKI.perezhal : ZAMKI.davlenie);
  const bylo = { progress: s.progress, misses: s.misses };
  if (!s.fixed[idx] && s.lifts[idx] !== lv.pins[idx]) s = nudge(s, s.lifts[idx] < lv.pins[idx] ? 1 : -1);
  pl.s = s;
  const promah = s.misses > bylo.misses;
  if (speshka) pl.speshek += 1;
  /* Перенапряжение копится (docs/KVESTY-KAK-DELAT.md §5б.6): спешка без щелчка. */
  if (speshka && s.progress === bylo.progress) pl.perezhal += 1;
  const shum = speshka && ZAMKI.speshkaGremit ? (promah ? ZAMKI.shumPromah : ZAMKI.shumSpeshka) : ZAMKI.shumTiho;
  emitNoise(world, pl.x, pl.y, shum, 'player');
  world.events.push({ type: 'otmychka', id: pl.id, speshka, promah, perezhal: pl.perezhal, shum, ton: s.tone, progress: s.progress, iz: s.fixed.length, x: pl.x, y: pl.y });
  if (s.progress > bylo.progress) dobavit(world, 'vzlom', speshka ? 0.3 : 1);
  if (s.finished) snyata(world, pl, 'otmychka', pl.speshek === 0);
  else if (pl.perezhal >= ZAMKI.lomPromahov) {
    emitNoise(world, pl.x, pl.y, ZAMKI.speshkaGremit ? ZAMKI.shumLom : ZAMKI.shumTiho, 'player');
    snyata(world, pl, 'lom', false);
  }
  return true;
}

/* Вещество легло на клетки (src/mir/sled.js, land). */
export function plombyTouched(world, touched, substance) {
  if (!ZAMKI.on || !substance) return;
  const t = substance.traits || {};
  for (const pl of plombyMira(world)) {
    if (pl.sost !== 'cela' || !touched.has(pl.cell)) continue;
    if (t.shock) {
      emitNoise(world, pl.x, pl.y, ZAMKI.shumLom, 'player');
      snyata(world, pl, 'tok', false);
    } else if (t.burn) snyata(world, pl, 'ogon', false);
    else if (t.freeze && !pl.hrupkaya) {
      pl.hrupkaya = true;
      world.events.push({ type: 'plomba-hrupkaya', id: pl.id, x: pl.x, y: pl.y });
    }
  }
}

/* Шаг (src/mir/shag.js): сорванную пломбу видит проходящий страж. */
export function shagPlomb(world) {
  for (const pl of plombyMira(world)) {
    if (pl.sost !== 'sorvana' || pl.zamechena) continue;
    const g = (world.enemies || []).find((e) => e.alive && !(e.downed > 0)
      && Math.hypot(e.x - pl.lx, e.y - pl.ly) <= ZAMKI.vidit * T && hasSight(world, e.x, e.y, pl.lx, pl.ly));
    if (!g) continue;
    pl.zamechena = true;
    /* Уже идёт на шум — пусть идёт: улика не перебивает услышанное. */
    if (!g.heard) g.heard = { x: pl.lx, y: pl.ly, origin: { x: pl.lx, y: pl.ly, source: 'plomba' } };
    world.events.push({ type: 'plomba-zamechena', id: pl.id, strazh: world.enemies.indexOf(g), x: pl.x, y: pl.y });
  }
}
