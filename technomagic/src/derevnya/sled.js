/*
 * ДЕРЕВНЯ — след прохождения и камни посоха (06.10). Зовётся шагом мира
 * (src/mir/shag.js) на этаже с флагом `derevnya`; без DOM — проверка читает
 * то же, что экран итога.
 *
 *   СЛЕД    world.derevnyaSled: каким входом впервые попал в башню (put) и
 *           сколько раз выпускал каждую стихию (stihii — для «любимой»):
 *             погреб (x ≥ 33)          → tiho;
 *             машинный зал (x ≤ 23)    → gromko;
 *             ворота, а масло горело   → otvlech, иначе naprolom.
 *   КАМНИ   world.kamni — одноразовые камни для посоха (места — level.kamni):
 *           подошёл вплотную — камень в кармане (player.kamni). Набор сверх
 *           рук при камне в кармане вставляет его в посох (src/mir/igrok.js):
 *           на один выпуск — на одну стихию больше; выпуск или сброс его
 *           сжигает (src/mir/demony.js, igrok.js).
 */

import { TILE, TILE_SIZE } from '../level.js';
import { nachatNoshu, shagNoshi, schitatBanki } from './nosha.js';
import { nachatTyurmu } from './tyurma.js';
import { shagTyurmy } from './tyurma-vyhody.js';
import { nachatZamki, shagZamkov } from './zamki.js';
/* Новые места деревни v2 (этап 6, ч.2): записки, жила, тело, река. */
import { nachatNovyeMesta, shagNovyhMest } from '../derevnya2/mesta.js';

const T = TILE_SIZE;
/* Внутренность башни — ряды 3–6, от машинного зала до погреба. */
const BASHNYA = { x0: 20, x1: 36, y0: 3, y1: 6 };
const MASLO_U_MOSTA = [33, 12];

/*
 * Начало прохождения (src/mir/sozdanie.js, этаж `derevnya`): камни на места,
 * память деревни (src/derevnya/prohody.js) — кто не уходит тушить
 * (level.neTushat) и снаряжение против любимых стихий (level.gotovy:
 * enemy.gotov — насовсем, поверх мокрого плаща, podgotovka/snaryazhenie.js).
 */
export function nachatDerevnyu(world, level) {
  world.kamni = (level.kamni || []).map(([x, y]) => ({ x: (x + 0.5) * T, y: (y + 0.5) * T, vzyat: false }));
  world.player.kamni = 0;
  world.player.kamenV = false;
  nachatNoshu(world, level);
  /* Тюрьма «Облмагсбыта» (src/derevnya/tyurma.js). */
  nachatTyurmu(world, level);
  /* Замки слоёв и знание (деревня v2, src/derevnya/zamki.js). */
  nachatZamki(world, level);
  /* После ноши: пустая банка реки ложится в её список (src/derevnya2/mesta.js). */
  nachatNovyeMesta(world, level);
  const doma = (level.neTushat || []).map(([x, y]) => `${x},${y}`);
  for (const e of world.enemies) {
    const dom = e.home ? `${Math.floor(e.home.x / T)},${Math.floor(e.home.y / T)}` : '';
    if (doma.includes(dom)) e.douser = false;
    if (level.gotovy && level.gotovy.length) {
      e.gotov = [...level.gotovy];
      e.gear = [...level.gotovy];
    }
  }
}

export function zametitDerevnyu(world, intent = null, splashWater = null) {
  if (!world.level || !world.level.derevnya) return;
  const sled = world.derevnyaSled || (world.derevnyaSled = { put: null, stihii: {}, maslo: false, vhod: null });
  /* Ноша (src/derevnya/nosha.js): банка, кувшин, ведро, колба. */
  if (splashWater) shagNoshi(world, intent, splashWater);
  schitatBanki(world, sled);
  const p = world.player;
  for (const e of world.events) {
    if (e.type === 'daemon' && Array.isArray(e.elements)) {
      for (const el of e.elements) sled.stihii[el] = (sled.stihii[el] || 0) + 1;
    }
    if (e.type === 'maslo' && e.ogon) sled.maslo = true;
  }
  /* Масло у моста загорелось и без события (огонь перекинулся). */
  const maslo = world.level.masloUMosta || MASLO_U_MOSTA;
  if (!sled.maslo) {
    const at = maslo[1] * world.w + maslo[0];
    if (world.level.tiles[at] !== world.tiles[at]) sled.maslo = true;
  }
  /* Тюрьма: пинки, кнопки, срок, побег, сундук улик (tyurma-vyhody.js). */
  shagTyurmy(world, intent);
  shagZamkov(world);
  shagNovyhMest(world);
  if (!p.alive) return;
  const cx = Math.floor(p.x / T);
  const cy = Math.floor(p.y / T);
  if (!sled.put) {
    /* Деревня v2 кладёт входы башни данными (level.vhodyBashni: прямоугольник
       → путь); v1 — по столбцу внутри BASHNYA. */
    const vhody = world.level.vhodyBashni;
    if (vhody) {
      const v = vhody.find(({ r }) => cx >= r[0] && cx <= r[2] && cy >= r[1] && cy <= r[3]);
      if (v) { sled.vhod = [cx, cy]; sled.put = v.put; }
    } else if (cx >= BASHNYA.x0 && cx <= BASHNYA.x1 && cy >= BASHNYA.y0 && cy <= BASHNYA.y1) {
      sled.vhod = [cx, cy];
      sled.put = cx >= 33 ? 'tiho' : cx <= 23 ? 'gromko' : sled.maslo ? 'otvlech' : 'naprolom';
    }
  }
  for (const k of world.kamni || []) {
    if (k.vzyat || Math.hypot(k.x - p.x, k.y - p.y) > 0.8 * T) continue;
    k.vzyat = true;
    /* Стекло у камня светилось его светом (src/view3d/scena/predmety.js) —
       камень взят, стекло гаснет сразу: перепечь, если стекло рядом. */
    const kx = Math.floor(k.x / T), ky = Math.floor(k.y / T);
    for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) {
      if (Math.abs(dx) + Math.abs(dy) <= 2 && world.tiles[(ky + dy) * world.w + kx + dx] === TILE.GLASS) world.rebake = true;
    }
    p.kamni = (p.kamni || 0) + 1;
    world.events.push({ type: 'kamen', what: 'vzyat', x: k.x, y: k.y, left: p.kamni });
  }
}
