/*
 * ПРОСЬБЫ ЖИТЕЛЮ С ВЕЩЬЮ И С ОГНЁМ (12.10, ФИНИШ.md п.2, вторая половина:
 * Денис, Даша, Трактирщик). Первая половина — свеча (hodba.js, поручение
 * 'svecha'): житель идёт и зажигает или задувает её сам.
 *
 * Здесь — три дела, которые житель делает за героя (поле prosba в
 * src/derevnya/zhiteli.js, выбор в разговоре — ACTS.prosba в mir.js):
 *   nesti     дойти до вещи-объекта в клетке predmet, поднять над головой
 *             (выше роста тела: никого не толкает и не катится) и
 *             положить в клетку cel — Лёха несёт ящик Дениса к самоходке;
 *   podzhech  встать рядом с клеткой cel и высечь искру — то же пламя, что
 *             у горящей свечи (FLARE): что от него горит, то и займётся.
 *             Не подойти (cel за дверью dver) — сперва искру в дверь, ждать,
 *             пока прогорит и остынет проход, потом к cel — Гена жжёт
 *             долговую книгу на запертом складе;
 *   kuvshin   взять у героя вещь задания (ноша, src/derevnya/nosha.js) и
 *             отнести в клетку cel — Диана несёт кувшин Даши на причал.
 *
 * Засчитывает не просьба, а мир (src/zhiteli/shablony.js): ящик лежит у
 * самоходки, книга сгорела, кувшин цел на причале. Просьба только помечает
 * вид решения — «разговор» (zh.poProsbe, по ключу задания `kogda`).
 * Жителя сбили с ног с вещью в руках — вещь падает (ящик на пол, кувшин
 * разбит: задание провалено, как если бы разбил герой).
 *
 * Поломка для проверки: PORUCHENIYA.on = false — житель сходил и вернулся,
 * ничего не сделав (tests/derevnya-sposoby.mjs обязан покраснеть).
 */

import { TILE_SIZE, brokenBy, blocksMove } from '../level.js';
import { FLARE } from '../field.js';
import { shatter } from '../mir/cepochka.js';
import { perenesti } from '../obekty/fizika.js';
import { ROST_TELA } from '../obekty/obekt.js';
import { zanyato } from '../obekty/prepyatstviya.js';

export const PORUCHENIYA = { on: true };
export const DELA_S_VESHCHYU = new Set(['nesti', 'podzhech', 'kuvshin']);

const T = TILE_SIZE;
const DOTYANUTSYA = 1.6 * T;
/* Искру бросают через клетку (kudaVstat, daleko). */
const ISKRA = 2.2 * T;
/* Сколько ждать, пока прогорит дверь (доски — секунды, materialy.js). */
const ZHDAT_DVER = 25;
const centr = ([x, y]) => ({ x: (x + 0.5) * T, y: (y + 0.5) * T });
const kletka = (b) => [Math.floor(b.x / T), Math.floor(b.y / T)];
const klyuch = (c) => (c ? `${c[0]},${c[1]}` : null);
const SOSEDI = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];

/* Начать поручение (ACTS.prosba). Ответ — true, если житель пошёл. */
export function nachatProsbu(world, civ, p) {
  const errand = { what: 'prosba', delo: p.delo, cel: p.cel, dver: p.dver || null, kogda: klyuch(p.kogda), faza: 'k', to: null, back: civ.resident.home, popytok: 0 };
  if (p.delo === 'nesti') {
    const o = (world.obekty || []).find((q) => q.zhiv && q.vid !== 'svecha' && p.predmet
      && Math.floor(q.x / T) === p.predmet[0] && Math.floor(q.y / T) === p.predmet[1]);
    if (!o) return false;
    errand.obekt = o.id;
  }
  if (p.delo === 'kuvshin') {
    const r = world.player.ruki;
    const zad = errand.kogda && `zad:${errand.kogda}`;
    if (!r || r.zadanie !== zad) return false;
    errand.vesch = r;
    world.player.ruki = null;
    errand.to = p.cel;
    world.events.push({ type: 'nosha', what: 'otdal-zhitelyu', vid: r.vid, id: civ.resident.id });
  }
  civ.errand = errand;
  world.events.push({ type: 'prosba', id: civ.resident.id, delo: p.delo, x: civ.x, y: civ.y });
  return true;
}

/* Куда встать, чтобы дотянуться до клетки: стоять можно, дойти можно
   (поле от неё до жителя есть), ближняя к нему. daleko — искра (огонь):
   сперва через клетку по прямой (между — проход), чтобы не стоять вплотную
   к тому, что займётся; нет такой — соседняя. */
const PRYAMO_2 = [[2, 0], [-2, 0], [0, 2], [0, -2]];
function kudaVstat(world, civ, [cx, cy], pole, daleko = false) {
  const [hx, hy] = kletka(civ);
  /* Встать можно и не на вещь (бочку): на ней не стоят, в неё упираются. */
  const stoyat = (x, y) => x >= 0 && y >= 0 && x < world.w && y < world.h && !blocksMove(world.tiles[y * world.w + x]) && !zanyato(world, y * world.w + x);
  const nabory = daleko ? [PRYAMO_2.filter(([dx, dy]) => stoyat(cx + dx / 2, cy + dy / 2)), SOSEDI] : [SOSEDI];
  for (const nabor of nabory) {
    let best = null;
    let bestD = Infinity;
    for (const [dx, dy] of nabor) {
      const x = cx + dx, y = cy + dy;
      if (!stoyat(x, y)) continue;
      const d = pole(world, [x, y])[hy * world.w + hx];
      if (d < 0) continue;
      if (d < bestD) { bestD = d; best = [x, y]; }
    }
    if (best) return best;
  }
  return null;
}

const obekt = (world, id) => (world.obekty || []).find((o) => o.id === id) || null;

function pometit(world, errand) {
  if (!errand.kogda) return;
  const zh = world.zhiteli;
  zh.poProsbe = zh.poProsbe || {};
  zh.poProsbe[errand.kogda] = true;
}

/* Уронить вещь из рук жителя: ящик — на пол, хрупкое — вдребезги. */
function uronit(world, civ, errand, why) {
  const o = errand.obekt && obekt(world, errand.obekt);
  if (o && o.nesut) { o.nesut = null; if (o.zhiv) perenesti(o, civ.x, civ.y); }
  if (errand.vesch) {
    const q = errand.vesch.zadanie;
    if (q && world.nosha) world.nosha.razbito[q] = why;
    world.events.push({ type: 'prosba-razbito', vid: errand.vesch.vid, why, x: civ.x, y: civ.y });
    errand.vesch = null;
  }
}

/*
 * Шаг поручения за кадр (из stepErrands, hodba.js). walk — walkCivilian,
 * pole — поле расстояний от клетки (hodba.js, fieldFrom): передаются, чтобы
 * не было кольца импортов.
 */
export function shagProsby(world, civ, errand, dt, { walk, pole }) {
  if (!civ.alive || civ.downed > 0) {
    if (errand.faza !== 'back') uronit(world, civ, errand, 'zhitel');
    if (!civ.alive) civ.errand = null;
    return;
  }
  const o = errand.obekt ? obekt(world, errand.obekt) : null;
  if (errand.faza === 'back') {
    if (walk(world, civ, errand.back, dt)) {
      civ.errand = null;
      if (civ.resident && civ.resident.angle !== undefined) civ.angle = civ.resident.angle;
    }
    return;
  }
  if (errand.faza === 'nesu') {
    if (!o || !o.zhiv) { errand.faza = 'back'; return; }
    perenesti(o, civ.x, civ.y, ROST_TELA + 2);
    if (!walk(world, civ, errand.cel, dt)) return;
    const c = centr(errand.cel);
    o.nesut = null;
    perenesti(o, c.x, c.y);
    pometit(world, errand);
    world.events.push({ type: 'prosba-sdelal', id: civ.resident.id, delo: errand.delo, x: c.x, y: c.y });
    errand.faza = 'back';
    return;
  }
  /* Фаза 'k': дойти до места дела. */
  if (errand.etap === 'zhdu') {
    /* Дверь горит: раз в полсекунды — не открылся ли проход к цели. */
    if (world.time < (errand.sled || 0)) return;
    errand.sled = world.time + 0.5;
    errand.to = kudaVstat(world, civ, errand.cel, pole, true);
    if (errand.to) errand.etap = null;
    else if (world.time > errand.do) errand.faza = 'back';
    return;
  }
  if (!errand.to) {
    const kuda = errand.delo === 'nesti' ? (o && o.zhiv ? kletka(o) : null) : errand.cel;
    errand.to = kuda && kudaVstat(world, civ, kuda, pole, errand.delo === 'podzhech');
    if (!errand.to && errand.delo === 'podzhech' && errand.dver && !errand.etap) {
      errand.to = kudaVstat(world, civ, errand.dver, pole, true);
      if (errand.to) errand.etap = 'dver';
    }
    if (!errand.to) { errand.faza = 'back'; return; }
  }
  if (!walk(world, civ, errand.to, dt)) return;
  if (!PORUCHENIYA.on) { errand.vesch = null; errand.faza = 'back'; return; }
  if (errand.delo === 'nesti') {
    if (!o || !o.zhiv) { errand.faza = 'back'; return; }
    if (Math.hypot(o.x - civ.x, o.y - civ.y) > DOTYANUTSYA) {
      /* Вещь сдвинули, пока шёл, — ещё раз к ней, не больше трёх. */
      errand.to = null;
      errand.popytok += 1;
      if (errand.popytok > 3) errand.faza = 'back';
      return;
    }
    o.nesut = civ.resident.id;
    o.prinyos = 'zhitel';
    errand.faza = 'nesu';
    world.events.push({ type: 'prosba-podnyal', id: civ.resident.id, vid: o.vid, x: o.x, y: o.y });
    return;
  }
  if (errand.delo === 'podzhech' && errand.etap === 'dver') {
    const [dx, dy] = errand.dver;
    shatter(world, dy * world.w + dx, FLARE);
    errand.etap = 'zhdu';
    errand.to = null;
    errand.do = world.time + ZHDAT_DVER;
    return;
  }
  if (errand.delo === 'podzhech') {
    const [cx, cy] = errand.cel;
    const at = cy * world.w + cx;
    const c = centr(errand.cel);
    if (Math.hypot(c.x - civ.x, c.y - civ.y) <= ISKRA && brokenBy(world.tiles[at], FLARE.traits) && shatter(world, at, FLARE)) {
      pometit(world, errand);
      world.events.push({ type: 'prosba-sdelal', id: civ.resident.id, delo: errand.delo, x: c.x, y: c.y });
    }
    errand.faza = 'back';
    return;
  }
  if (errand.delo === 'kuvshin') {
    const q = errand.vesch && errand.vesch.zadanie;
    if (q && world.nosha) {
      world.nosha.uCeli = world.nosha.uCeli || {};
      world.nosha.uCeli[q] = 'zhitel';
      pometit(world, errand);
      world.events.push({ type: 'prosba-sdelal', id: civ.resident.id, delo: errand.delo, x: civ.x, y: civ.y });
    }
    errand.vesch = null;
    errand.faza = 'back';
  }
}
