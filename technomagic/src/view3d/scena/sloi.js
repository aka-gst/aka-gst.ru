/*
 * Сцена: слои поверх — след изменившейся клетки (changeLayer), цель
 * подсказки (hintCell, hintLayer), рамка клетки под указателем
 * (cursorLayer, frameGeometry), вещество на полу и кровь (bakeGround).
 * Часть src/view3d/scene.js (разрезан 06.10); снаружи — через scene.js.
 */

import { TILE, blocksMove } from '../../level.js';
import { GROUND } from '../../field.js';
import * as M from '../math.js';
import { Builder, Node, SURF } from '../engine.js';
import { WALL_H } from '../camera.js';
import { T, SUNKEN, levelOf, DISC, at, isTall, tileAt } from './obshchee.js';
import { FIRE_TONE } from './svet.js';

/*
 * Клетка изменилась (сгорела солома, вскрыта бочка, ров замёрз): короткий
 * след на месте — обломки цвета того, чем клетка была, пыль и рамка
 * клетки. Список изменений собирает main.js сравнением сетки; это ответ
 * на «что оно сделало», видный и на общем плане, и на крупном.
 */
const CHANGE_LIFE = 1.4;
function materialColour(tile) {
  if (tile === TILE.HAY) return [0.75, 0.6, 0.25];
  if (tile === TILE.BARREL || tile === TILE.WOOD || tile === TILE.DOOR || tile === TILE.TABLE
    || tile === TILE.LOG || tile === TILE.OIL) return [0.45, 0.28, 0.14];
  if (tile === TILE.BOULDER) return [0.42, 0.4, 0.38];
  if (tile === TILE.CRYSTAL) return [1, 0.85, 0.3];
  if (tile === TILE.GLASS) return [0.6, 0.95, 1];
  if (tile === TILE.DRIFT) return [0.32, 0.31, 0.36];
  if (tile === TILE.PANEL || tile === TILE.METAL) return [0.55, 0.58, 0.62];
  if (tile === TILE.FROZEN) return [0.8, 0.95, 1];
  if (tile === TILE.MIRE) return [0.5, 0.4, 0.22];
  if (tile === TILE.STONE) return [1, 0.45, 0.16];
  if (tile === TILE.DEEP) return [0.4, 0.75, 0.95];
  return [0.8, 0.8, 0.8];
}

export function changeLayer(changes, root, lights, particles, soft) {
  for (const ch of changes) {
    const t = ch.age / CHANGE_LIFE;
    if (t < 0 || t >= 1) continue;
    const fade = 1 - t;
    const x = ch.x + 0.5, z = ch.y + 0.5;
    /* Что клетка значит теперь: для рва — её новое состояние, для
       предмета — то, чем он был (обломки летят его цветом). */
    const c = materialColour(SUNKEN.has(ch.to) ? ch.to : ch.from);
    const frame = new Node('frame', { color: c, emissive: 1.2, alpha: 0.85 * fade, additive: true, unlit: 1 });
    frame.position = [x, levelOf(ch.to) + 0.03, z];
    const s = 1 + 0.25 * t;
    frame.scale = [s, 1, s];
    root.add(frame);
    for (let i = 0; i < 12; i += 1) {
      const a = M.hash2(i, ch.x * 31 + ch.y) * Math.PI * 2;
      const v = 0.8 + 1.4 * M.hash2(ch.y, i);
      const up = 2.2 + 1.5 * M.hash2(i, ch.x);
      const tt = ch.age;
      const y = Math.max(0.04, 0.4 + up * tt - 4.9 * tt * tt);
      const chunk = new Node('cube', { color: c, emissive: 0.2 });
      chunk.position = [x + Math.cos(a) * v * tt, y, z + Math.sin(a) * v * tt];
      const k = 0.07 + 0.05 * M.hash2(i, 2);
      chunk.scale = [k, k, k];
      chunk.rotation = [tt * 7 + i, tt * 5, i];
      root.add(chunk);
    }
    soft.push(x, 0.4 + 0.5 * t, z, c[0] * 0.8 + 0.15, c[1] * 0.8 + 0.15, c[2] * 0.8 + 0.15, 0.35 * fade, 1.1 + 0.6 * t);
    if (t < 0.4) lights.push({ pos: [x, 0.8, z], color: c, power: 1.4 * (1 - t / 0.4), range: 3 });
  }
}

/*
 * Цель подсказки (место заложено 03.10): другой агент добавляет
 * world.hint.target. Формат ещё не назначен, поэтому читается любой из
 * трёх: { x, y } в точках мира, { tx, ty } в клетках или [tx, ty].
 * Нет цели — ничего не рисуется.
 */
export function hintCell(world) {
  const target = world && world.hint && world.hint.target;
  if (!target) return null;
  if (Array.isArray(target) && target.length >= 2) return { x: target[0] + 0.5, z: target[1] + 0.5 };
  if (Number.isFinite(target.tx) && Number.isFinite(target.ty)) return { x: target.tx + 0.5, z: target.ty + 0.5 };
  if (Number.isFinite(target.x) && Number.isFinite(target.y)) return { x: target.x / T, z: target.y / T };
  return null;
}

/*
 * Цель подсказки в кадре — один акцент на весь кадр (приёмка Глаз 03.10,
 * второй заход: в зале 79 ярких пятен, и стрелка была одним из них).
 * Всё ставится на ВЕРХ клетки цели, а не на пол: ворота, щиток, стена —
 * высокие клетки, и кольцо на полу внутри них не видно, а стрелка на
 * высоте 1.5 торчала из ворот двумя жёлтыми точками. Над верхом — луч
 * света до 2.6 клетки: из-за стены цель видна по нему, когда её саму
 * закрывает кладка. Кольцо и луч дышат (пульс 2.2 раза в секунду), на
 * цель падает тёплый свет. Тем же жёлтым — только стрелка у края
 * (igra.js, drawOverlay), когда цель за кадром.
 */
function hintTop(world, cell) {
  const t = tileAt(world, Math.floor(cell.x), Math.floor(cell.z));
  if (isTall(t)) return WALL_H;
  if (t === TILE.PANEL) return 1.25;
  return levelOf(t);
}

export function hintLayer(world, root, time, lights = null) {
  const cell = hintCell(world);
  if (!cell) return;
  const top = hintTop(world, cell);
  const beat = 0.5 + 0.5 * Math.sin(time * 2.2 * Math.PI);
  const bob = 0.1 * Math.sin(time * 3);
  const gold = [1, 0.85, 0.35];
  const arrow = new Node('cone', { color: gold, emissive: 1.8, unlit: 1 });
  arrow.position = [cell.x, top + 0.8 + bob, cell.z];
  arrow.scale = [0.22, 0.44, 0.22];
  arrow.rotation = [Math.PI, 0, 0];
  root.add(arrow);
  const ring = new Node('ring', { color: gold, emissive: 1.4, alpha: 0.7 + 0.3 * beat, additive: true, unlit: 1 });
  ring.position = [cell.x, top + 0.05, cell.z];
  const r = 0.5 + 0.12 * beat;
  ring.scale = [r, 1, r];
  root.add(ring);
  const pool = new Node('disc', { color: gold, emissive: 1, alpha: 0.18 + 0.14 * beat, additive: true, unlit: 1 });
  pool.position = [cell.x, top + 0.04, cell.z];
  pool.scale = [0.72, 1, 0.72];
  root.add(pool);
  const beam = new Node('cylinder', { color: gold, emissive: 1.2, alpha: 0.22 + 0.16 * beat, additive: true, unlit: 1 });
  const height = Math.max(0.6, 2.6 - top);
  beam.position = [cell.x, top + height / 2, cell.z];
  beam.scale = [0.07, height, 0.07];
  root.add(beam);
  if (lights) lights.push({ pos: [cell.x, top + 0.6, cell.z], color: gold, power: 0.9 + 0.4 * beat, range: 2.4 });
}

/*
 * Под указателем горит то, на что навели (отзыв 22.10, п.27; что именно —
 * решает igra/navedenie.js): объём высокой клетки (бочка, копна, дверь)
 * и тело фигуры — свечением, пустая земля — маленькой меткой точки.
 * Рамка клетки осталась только поломкой проверки (vid 'kletka').
 * Объект (src/obekty/) светится в scena/obekty.js.
 */
const SVET = [0.55, 0.95, 1];
export function cursorLayer(cursor, root, time, lights = null) {
  const beat = 0.5 + 0.5 * Math.sin(time * 5);
  const svechenie = (pos, scale, geo = 'cube') => {
    const n = new Node(geo, { color: SVET, emissive: 1, alpha: 0.13 + 0.07 * beat, additive: true, unlit: 1 });
    n.position = pos;
    n.scale = scale;
    root.add(n);
    if (lights) lights.push({ pos: [pos[0], pos[1] + scale[1] / 2 + 0.3, pos[2]], color: SVET, power: 0.7 + 0.3 * beat, range: 1.8 });
  };
  if (cursor.vid === 'predmet') {
    const h = Math.max(0.2, cursor.vysota || 0);
    if (cursor.forma === 'krug') svechenie([cursor.tx + 0.5, h / 2, cursor.ty + 0.5], [0.46, h + 0.06, 0.46], 'cylinder');
    else svechenie([cursor.tx + 0.5, h / 2, cursor.ty + 0.5], [1.04, h + 0.06, 1.04]);
  } else if (cursor.vid === 'figura') {
    svechenie([cursor.x, (cursor.h || 0) + 0.55, cursor.y], [0.42, 1.1, 0.42], 'cylinder');
  } else if (cursor.vid === 'tochka') {
    const dot = new Node('disc', { color: SVET, emissive: 1, alpha: 0.75, additive: true, unlit: 1 });
    dot.position = [cursor.x, 0.03, cursor.y];
    dot.scale = [0.09, 1, 0.09];
    root.add(dot);
    const ring = new Node('ring', { color: SVET, emissive: 1, alpha: 0.35 + 0.25 * beat, additive: true, unlit: 1 });
    const r = 0.16 + 0.04 * beat;
    ring.position = [cursor.x, 0.03, cursor.y];
    ring.scale = [r, 1, r];
    root.add(ring);
  } else if (cursor.vid === 'kletka') {
    const n = new Node('frame', { color: [0.62, 0.98, 1], emissive: 1, alpha: 0.55 + 0.15 * Math.sin(time * 5), additive: true, unlit: 1 });
    n.position = [cursor.tx + 0.5, (cursor.level || 0) + 0.025, cursor.ty + 0.5];
    root.add(n);
  }
}

/* Рамка клетки: квадратный контур 1×1 в плоскости пола. */
export function frameGeometry(w = 0.07) {
  const b = new Builder();
  const c = [1, 1, 1];
  const strip = (x0, z0, x1, z1) => b.quad4([[x0, 0, z0], [x0, 0, z1], [x1, 0, z1], [x1, 0, z0]], [0, 1, 0], [c, c, c, c]);
  strip(-0.5, -0.5, 0.5, -0.5 + w);
  strip(-0.5, 0.5 - w, 0.5, 0.5);
  strip(-0.5, -0.5 + w, -0.5 + w, 0.5 - w);
  strip(0.5 - w, -0.5 + w, 0.5, 0.5 - w);
  return b.data;
}

/*
 * Вещество на полу — тонким слоем поверх пола, пересобирается каждый
 * кадр. Лужа, лёд и грязь — с мягким краем: клетка бьётся на четыре
 * четверти, и прозрачность в углу — доля соседей с тем же веществом.
 * Одиночная клетка выходит круглой кляксой, большая лужа — сплошной с
 * мягким берегом. Квадратные плитки читались ковриками, а не водой.
 * Пожар остаётся плиткой: свой край он рисует сам в шейдере (угли).
 */
const GROUND_LOOK = {
  [GROUND.WATER]: { color: [0.1, 0.26, 0.4], alpha: 0.78, surf: SURF.WATER, soft: true },
  [GROUND.FIRE]: { color: [1, 0.4, 0.1], alpha: 0.85, surf: SURF.FIRE },
  [GROUND.ICE]: { color: [0.62, 0.86, 0.96], alpha: 0.82, surf: SURF.ICE, soft: true },
  [GROUND.MUD]: { color: [0.24, 0.17, 0.08], alpha: 0.92, surf: SURF.MUD, soft: true },
  /* Кровь (src/mir/krov.js): тёмная жидкость; красный лёд — тот же лёд другим цветом. */
  [GROUND.BLOOD]: { color: [0.3, 0.015, 0.045], alpha: 0.9, surf: SURF.WATER, soft: true },
  /* Масло (src/khimiya/maslo.js): янтарь с бликом воды. Почти чёрное (12.10)
     и тёмный янтарь (0.22, Fable 29.11) на ночной дороге не читались, фиолетовое
     читалось ядом — светлый янтарь, отличный от грязи (0.24, 0.17, 0.08). */
  [GROUND.OIL]: { color: [0.62, 0.4, 0.1], alpha: 0.9, surf: SURF.WATER, soft: true },
};
const KROVAVYY_LED = [0.42, 0.05, 0.1];

export function bakeGround(world) {
  const b = new Builder();
  if (!world.ground) return b.data;
  const { w, h, ground } = world;
  const same = (tx, ty, g) => tx >= 0 && ty >= 0 && tx < w && ty < h && ground[ty * w + tx] === g;
  for (let i = 0; i < ground.length; i += 1) {
    const g = ground[i];
    const look = GROUND_LOOK[g];
    if (!look) continue;
    const tx = i % w, ty = Math.floor(i / w);
    const y = levelOf(world.tiles[i]) + 0.018;
    /* Высыхает — бледнеет: последние полторы секунды жизни лужа уходит. */
    const life = world.groundLife ? M.clamp(world.groundLife[i] / 1.5, 0.25, 1) : 1;
    /* Пожар — с поправкой тона (FIRE_TONE.floor, отзыв 04.10, п.14). */
    const c = g === GROUND.FIRE ? look.color.map((v) => v * FIRE_TONE.floor)
      : g === GROUND.ICE && world.krovLed && world.krovLed[i] ? KROVAVYY_LED : look.color;
    if (!look.soft) {
      b.floorQuad(tx, ty, y, [c, c, c, c], { surf: look.surf, alpha: look.alpha * life });
      continue;
    }
    /* f — доля соседей с тем же веществом: 1 внутри, 0 на голом краю. */
    const A = (f) => { const t = M.clamp((f - 0.3) / 0.7, 0, 1); return look.alpha * life * t * t * (3 - 2 * t); };
    const cornerF = (cx, cz) => ([[-1, -1], [0, -1], [-1, 0], [0, 0]].filter(([dx, dz]) => same(cx + dx, cz + dz, g)).length) / 4;
    const midF = (dx, dz) => (1 + (same(tx + dx, ty + dz, g) ? 1 : 0)) / 2;
    const P = (fx, fz) => [tx + fx, y, ty + fz];
    const cc = [c, c, c, c];
    const centre = A(1);
    const n = midF(0, -1), s = midF(0, 1), we = midF(-1, 0), e = midF(1, 0);
    const nw = cornerF(tx, ty), ne = cornerF(tx + 1, ty), se = cornerF(tx + 1, ty + 1), sw = cornerF(tx, ty + 1);
    const opts = (alphas) => ({ surf: look.surf, alphas });
    b.quad4([P(0, 0), P(0, 0.5), P(0.5, 0.5), P(0.5, 0)], [0, 1, 0], cc, opts([A(nw), A(we), centre, A(n)]));
    b.quad4([P(0.5, 0), P(0.5, 0.5), P(1, 0.5), P(1, 0)], [0, 1, 0], cc, opts([A(n), centre, A(e), A(ne)]));
    b.quad4([P(0, 0.5), P(0, 1), P(0.5, 1), P(0.5, 0.5)], [0, 1, 0], cc, opts([A(we), A(sw), A(s), centre]));
    b.quad4([P(0.5, 0.5), P(0.5, 1), P(1, 1), P(1, 0.5)], [0, 1, 0], cc, opts([centre, A(s), A(se), A(e)]));
  }
  /* Пятна крови на стенах (world.krovSten): тёмная клякса на стороне, где
     открыто, ниже середины высоты стены; тускнеет вместе с меткой. */
  if (world.krovSten) {
    const rc = [0.28, 0.015, 0.04];
    const cc = [rc, rc, rc, rc];
    const solid = (tx, ty) => tx < 0 || ty < 0 || tx >= w || ty >= h
      || blocksMove(world.tiles[ty * w + tx]);
    for (let i = 0; i < world.krovSten.length; i += 1) {
      const left = world.krovSten[i];
      if (!(left > 0)) continue;
      const tx = i % w, ty = Math.floor(i / w);
      const a = 0.85 * M.clamp(left / 4, 0, 1);
      const al = [a, a * 0.35, a * 0.35, a];
      const lo = 0.18, hi = 0.8;
      const face = (nx, nz, x0, z0, x1, z1) => {
        if (solid(tx + nx, ty + nz)) return;
        b.quad4([[x0, lo, z0], [x0, hi, z0], [x1, hi, z1], [x1, lo, z1]], [nx, 0, nz], cc, { surf: SURF.WATER, alphas: al });
      };
      face(-1, 0, tx - 0.012, ty + 0.15, tx - 0.012, ty + 0.85);
      face(1, 0, tx + 1.012, ty + 0.15, tx + 1.012, ty + 0.85);
      face(0, -1, tx + 0.15, ty - 0.012, tx + 0.85, ty - 0.012);
      face(0, 1, tx + 0.15, ty + 1.012, tx + 0.85, ty + 1.012);
    }
  }
  /* Кровь — тёмными пятнами: по ней видно, где уже был бой. */
  for (const d of world.decals || []) {
    const r = (d.r || 8) / T;
    b.add(DISC, at(d.x / T, 0.014, d.y / T, 0, r, 1, r), { color: [0.32, 0.02, 0.06], alpha: (d.a || 0.6) * 0.85 });
  }
  return b.data;
}
