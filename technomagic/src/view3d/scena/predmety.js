/*
 * Сцена: предметы этажа в печь — пятно тени (blob), настенный фонарь,
 * люк выхода, двери/стекло/силовые, бочка, стог, валун, стол, кристалл,
 * нанос сажи, щиток.
 * Часть src/view3d/scene.js (разрезан 06.10); снаружи — через scene.js.
 */

import { TILE } from '../../level.js';
import { osDveri, odinokaya } from '../../level/dveri.js';
import { PROPORCII } from '../masshtab.js';
import * as M from '../math.js';
import { Geo, SURF } from '../engine.js';
import { WALL_H } from '../camera.js';
import { modelBounds } from '../modeli.js';
import { SUNKEN, C, CUBE, CUBE_TOP, CUBE_SIDES, CYL, CYL8, SPHERE, SHARD, TORUS, DISC, at, box, baseShade, isTall, tileAt, MODELS, hasModel, model } from './obshchee.js';

export function blob(shadows, x, z, r, strength = 1) {
  const m = at(x, 0.006, z, 0, r, 1, r);
  const data = [];
  const seg = 18;
  for (let i = 0; i < seg; i += 1) {
    const a = i / seg * Math.PI * 2, c = (i + 1) / seg * Math.PI * 2;
    const p = (rr, t) => [Math.sin(t) * rr, 0, Math.cos(t) * rr];
    data.push([p(0, 0), 0.55], [p(0.6, a), 0.38], [p(0.6, c), 0.38],
      [p(0.6, a), 0.38], [p(1, a), 0], [p(1, c), 0],
      [p(0.6, a), 0.38], [p(1, c), 0], [p(0.6, c), 0.38]);
  }
  for (const [pt, alpha] of data) {
    const w = M.transform(m, pt);
    shadows.data.push(w[0], w[1], w[2], 0, 1, 0, 0.01, 0.01, 0.02, 0, SURF.SHADOW, 0, alpha * strength, 0, 0);
  }
}

export function lamp(b, tx, ty, [dx, dy], pal, anchor, fixtures) {
  /* Настенный фонарь (Lantern_Wall, выбор Сергея) — на грани стены к полу. */
  if (hasModel('fonar')) {
    const fx = tx + 0.5 + dx * 0.5, fz = ty + 0.5 + dy * 0.5;
    model('fonar', at(fx, 0.35, fz, Math.atan2(dx, dy), 0.62, 0.62, 0.62), { tint: [1.3, 1.25, 1.2], cut: 2, anchor });
    fixtures.lamps.push({ pos: [fx + dx * 0.45, 0.95, fz + dy * 0.45], color: C(pal.lamp), anchor });
    return;
  }
  const x = tx + 0.5 + dx * 0.3, z = ty + 0.5 + dy * 0.3;
  const metal = [0.08, 0.08, 0.1];
  b.add(CYL8, at(x, WALL_H + 0.14, z, 0, 0.07, 0.28, 0.07), { color: metal, surf: SURF.METAL, cut: 2, anchor });
  box(b, x - 0.15, WALL_H + 0.28, z - 0.15, x + 0.15, WALL_H + 0.32, z + 0.15, { color: metal, surf: SURF.METAL, cut: 2, anchor });
  const glow = C(pal.lamp);
  /* Без крыши: сверху камера должна видеть сам огонь, а не жесть. */
  b.add(SPHERE, at(x, WALL_H + 0.46, z, 0, 0.13, 0.17, 0.13), { color: glow, emissive: 0.6, cut: 2, anchor });
  for (const [ox, oz] of [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]]) {
    b.add(CYL8, at(x + ox, WALL_H + 0.46, z + oz, 0, 0.015, 0.3, 0.015), { color: metal, surf: SURF.METAL, cut: 2, anchor });
  }
  fixtures.lamps.push({ pos: [x + dx * 0.25, WALL_H + 0.3, z + dy * 0.25], color: glow, anchor });
}

export function exitHatch(b, tx, ty, pal, fixtures) {
  const x = tx + 0.5, z = ty + 0.5;
  const steel = [0.2, 0.22, 0.24];
  b.add(CYL, at(x, 0.025, z, 0, 0.42, 0.05, 0.42), { color: steel, surf: SURF.METAL });
  for (let i = 0; i < 3; i += 1) box(b, x - 0.3, 0.05, z - 0.2 + i * 0.2, x + 0.3, 0.07, z - 0.16 + i * 0.2, { color: [0.07, 0.08, 0.09], surf: SURF.METAL });
  fixtures.exits.push({ x, z, color: C(pal.exit) });
}

/* Двери, стекло, силовые: рама из того же камня, что стена, створка своя. */
export function door(b, glass, world, tx, ty, t, pal, anchor, fixtures) {
  /* Ось стены — общая с проверкой (src/level/dveri.js, tests/derevnya2-
     dveri.mjs). До 22.10 бревенчатая стена (LOG) высокой не считалась, и
     дверь в горизонтальной бревенчатой стене вставала поперёк проёма (отзыв
     Сергея п.15). Клетка не в стене — по-старому, по высоким соседям. */
  const kl = (x, y) => tileAt(world, x, y);
  const os = osDveri(kl, tx, ty);
  const spanX = os ? os === 'x' : isTall(kl(tx - 1, ty)) || isTall(kl(tx + 1, ty));
  const ry = spanX ? 0 : Math.PI / 2;
  const cx = tx + 0.5, cz = ty + 0.5;
  /* Всё строится в своих координатах (вдоль x) и поворачивается. */
  const put = (geo, lx, ly, lz, sx, sy, sz, opts) => {
    const m = M.multiply(at(cx, 0, cz, ry), at(lx, ly, lz, 0, sx, sy, sz));
    b.add(geo, m, { cut: 1, anchor, ...opts });
  };
  /* Железо посреди двора (машина зала, самоходка, лом свалки) — глыба, а не
     железная дверь в каменной раме, торчащая из травы (отзыв п.15). */
  if (t === TILE.METAL && odinokaya(kl, tx, ty)) {
    const steel = { color: [0.27, 0.3, 0.34], surf: SURF.METAL };
    const band = { color: [0.14, 0.15, 0.18], surf: SURF.METAL };
    put(CUBE, 0, 0.42, 0, 0.8, 0.84, 0.74, steel);
    for (const y of [0.16, 0.7]) put(CUBE, 0, y, 0, 0.84, 0.08, 0.78, band);
    put(CYL8, 0.18, 0.92, 0.1, 0.12, 0.16, 0.12, band);
    for (const lx of [-0.3, 0.3]) put(SPHERE, lx, 0.43, 0.38, 0.03, 0.03, 0.03, { color: [0.55, 0.58, 0.62], surf: SURF.METAL });
    return;
  }
  /* Дверь в срубе (бревенчатая стена с боков) — деревянный косяк в толщину
     стены, а не каменная рама шире сруба (отзыв п.33, «стены соединены
     криво»: каменный столб торчал из бревна с обеих сторон). */
  const boka = os === 'x' ? [kl(tx - 1, ty), kl(tx + 1, ty)] : os === 'y' ? [kl(tx, ty - 1), kl(tx, ty + 1)] : [];
  const vSrube = boka.some((n) => n === TILE.LOG);
  const stone = vSrube ? { color: [0.36, 0.22, 0.11], surf: SURF.WOOD } : { color: pal.wall.map((c) => c * 0.92), surf: SURF.BRICK, shade: baseShade };
  const capOpts = vSrube ? { color: [0.3, 0.18, 0.09], surf: SURF.WOOD } : { color: pal.cap, surf: SURF.CAP };
  const tolshchina = vSrube ? 0.34 : 0.6;
  put(CUBE_SIDES, -0.41, WALL_H / 2, 0, 0.18, WALL_H, tolshchina, stone);
  put(CUBE_TOP, -0.41, WALL_H / 2, 0, 0.18, WALL_H, tolshchina, capOpts);
  put(CUBE_SIDES, 0.41, WALL_H / 2, 0, 0.18, WALL_H, tolshchina, stone);
  put(CUBE_TOP, 0.41, WALL_H / 2, 0, 0.18, WALL_H, tolshchina, capOpts);
  /* Перемычка — до проёма 2,05 м (src/view3d/masshtab.js; до 27.10 — 2,2). */
  const PR = PROPORCII.dverProem, per = WALL_H - PR;
  put(CUBE_SIDES, 0, WALL_H - per / 2, 0, 0.64, per, tolshchina, stone);
  put(CUBE_TOP, 0, WALL_H - per / 2, 0, 0.64, per, tolshchina, capOpts);

  /* Дверь в арке (Arch_Door, выбор Сергея): по высоте проёма под
     перемычкой (1.3), края арки уходят в столбы рамы.
     Створка в арке — только у запертой двери (WOOD). Простая дверь (DOOR)
     проходима, и рисуется ОТКРЫТОЙ: створка распахнута к косяку, проём
     пуст. До 22.10 она стояла закрытой, а герой шёл сквозь неё (отзыв п.3:
     «прохожу сквозь двери спокойно»). Что выглядит преградой — преграда. */
  const arch = t === TILE.WOOD && hasModel('dver') && modelBounds(MODELS, 'dver');
  if (arch) {
    const k = PR / (arch.max[1] - arch.min[1]);
    const tone = [1.6, 1.5, 1.45];
    /* Срез — редеющий (3), а не сплющенный: сотни вершин арки, прижатые к
       высоте пенька, рябили полосами (кадр 05.10 у ворот WWW). */
    model('dver', M.multiply(at(cx, 0, cz, ry), at(0, -arch.min[1] * k, 0, 0, k, k, k)), { tint: tone, cut: 3, anchor });
  } else if (t === TILE.DOOR && world.dveri) {
    /* Живая дверь (src/mir/dveri.js): створку рисует живой слой
       (igra/dveri.js) — в печи только рама. */
  } else if (t === TILE.DOOR) {
    /* Распахнута на 90° от петли у левого косяка, в сторону +z. */
    const wood = [0.42, 0.28, 0.15];
    put(CUBE, -0.27, PR / 2 + 0.01, 0.36, 0.08, PR, 0.64, { color: wood, surf: SURF.WOOD });
    for (const y of [0.3, 1.0]) put(CUBE, -0.27, y, 0.36, 0.11, 0.07, 0.64, { color: [0.07, 0.07, 0.08], surf: SURF.METAL });
    put(TORUS, -0.2, 0.68, 0.56, 0.06, 0.06, 0.06, { color: [0.5, 0.42, 0.25], surf: SURF.METAL });
  } else if (t === TILE.WOOD) {
    const wood = [0.34, 0.2, 0.11];
    put(CUBE, 0, PR / 2 + 0.01, 0, 0.64, PR, 0.14, { color: wood, surf: SURF.WOOD });
    for (const y of [0.3, 1.0]) put(CUBE, 0, y, 0, 0.64, 0.07, 0.17, { color: [0.07, 0.07, 0.08], surf: SURF.METAL });
    put(TORUS, 0.2, 0.68, 0.1, 0.06, 0.06, 0.06, { color: [0.5, 0.42, 0.25], surf: SURF.METAL });
    put(TORUS, 0.2, 0.68, -0.1, 0.06, 0.06, 0.06, { color: [0.5, 0.42, 0.25], surf: SURF.METAL });
  } else if (t === TILE.METAL) {
    put(CUBE, 0, PR / 2 + 0.01, 0, 0.64, PR, 0.2, { color: [0.3, 0.33, 0.37], surf: SURF.METAL });
    for (const y of [0.25, 0.66, 1.07]) put(CUBE, 0, y, 0, 0.66, 0.08, 0.24, { color: [0.16, 0.17, 0.2], surf: SURF.METAL });
    for (const lx of [-0.25, 0.25]) for (const y of [0.15, 1.17]) {
      put(SPHERE, lx, y, 0.11, 0.025, 0.025, 0.025, { color: [0.55, 0.58, 0.62], surf: SURF.METAL });
      put(SPHERE, lx, y, -0.11, 0.025, 0.025, 0.025, { color: [0.55, 0.58, 0.62], surf: SURF.METAL });
    }
  } else if (t === TILE.FORCE || t === TILE.FORCE_OFF) {
    const on = t === TILE.FORCE;
    const gate = C(pal.gate);
    for (const lx of [-0.3, 0.3]) {
      put(CUBE, lx, 0.08, 0, 0.1, 0.16, 0.2, { color: [0.12, 0.12, 0.15], surf: SURF.METAL });
      put(CUBE, lx, WALL_H - 0.36, 0, 0.1, 0.12, 0.2, { color: [0.12, 0.12, 0.15], surf: SURF.METAL });
      put(SPHERE, lx, 0.2, 0, 0.05, 0.05, 0.05, { color: on ? gate : [0.15, 0.13, 0.18], emissive: on ? 1.8 : 0 });
      put(SPHERE, lx, WALL_H - 0.44, 0, 0.05, 0.05, 0.05, { color: on ? gate : [0.15, 0.13, 0.18], emissive: on ? 1.8 : 0 });
    }
    if (on) {
      fixtures.forces.push({ x: cx, z: cz, ry, color: gate });
      fixtures.lights.push({ pos: [cx, 0.8, cz], color: gate, power: 0.9, range: 3.6, flicker: 0.15 });
    }
  } else if (t === TILE.WINDOW) {
    /* Окно (высота, 06.10): подоконник кладкой по пояс, стекло до
       перемычки. Пролезают присев (src/mir/vysota.js). */
    put(CUBE_SIDES, 0, 0.3, 0, 0.64, 0.6, 0.6, stone);
    put(CUBE_TOP, 0, 0.3, 0, 0.64, 0.6, 0.6, capOpts);
    put(CUBE, 0, 0.62, 0, 0.7, 0.05, 0.66, { color: [0.3, 0.22, 0.14], surf: SURF.WOOD });
    put(CUBE, 0, 0.97, 0, 0.05, 0.7, 0.08, { color: [0.3, 0.22, 0.14], surf: SURF.WOOD });
    const m = M.multiply(at(cx, 0, cz, ry), at(0, 0.97, 0, 0, 0.64, 0.66, 0.04));
    glass.add(CUBE, m, { color: C('#ffd27a').map((c) => c * 0.55), alpha: 0.4, surf: SURF.METAL, emissive: 0.35, cut: 1, anchor });
  } else if (t === TILE.GLASS) {
    put(CUBE, 0, 0.06, 0, 0.64, 0.12, 0.16, { color: [0.12, 0.12, 0.15], surf: SURF.METAL });
    const m = M.multiply(at(cx, 0, cz, ry), at(0, 0.7, 0, 0, 0.64, 1.15, 0.04));
    /* За стеклом камень посоха (world.kamni, src/derevnya/sled.js) — стекло
       горит его голубым: под крышей темно, а обещание должно читаться с
       дороги (мельница 56,65; план сюжетки, «По дороге»). Death's Door:
       награда светится за преградой раньше, чем есть ключ. */
    const za = (world.kamni || []).some((k) => !k.vzyat && Math.abs(k.x / 32 - 0.5 - tx) + Math.abs(k.y / 32 - 0.5 - ty) <= 2.01);
    glass.add(CUBE, m, za
      ? { color: C('#8ff5ff').map((c) => c * 0.9), alpha: 0.6, surf: SURF.METAL, emissive: 1.1, cut: 1, anchor }
      : { color: C('#8ff5ff').map((c) => c * 0.5), alpha: 0.28, surf: SURF.METAL, emissive: 0.15, cut: 1, anchor });
  }
}

export function barrel(b, shadows, x, z, h) {
  const wood = [0.36 + h * 0.06, 0.22, 0.12];
  /* Бочка MegaKit (выбор Сергея): модель 0.9 → 0,9 м (src/view3d/masshtab.js;
     до 27.10 — 0.78, т. е. 1,33 м, выше пояса). */
  const H = PROPORCII.bochka, k = H / 0.9, r = 0.27 * Math.max(0.85, k / 0.86);
  if (!model('bochka', at(x, 0, z, h * 3, k, k, k), { cut: 3, anchor: [x, z] })) {
    b.add(Geo.cylinder(r, r, H, 14, false), at(x, H / 2, z, h * 3), { color: wood, surf: SURF.WOOD });
    b.add(CYL, at(x, H / 2, z, 0, r + 0.03, H * 0.64, r + 0.03), { color: wood, surf: SURF.WOOD });
    for (const f of [0.13, 0.5, 0.87]) b.add(TORUS, at(x, H * f, z, 0, r + 0.02, 0.5, r + 0.02), { color: [0.1, 0.1, 0.11], surf: SURF.METAL });
  }
  /* Бочка с водой: вода видна сверху — это подсказка, чем она станет. */
  b.add(DISC, at(x, H - 0.005, z, 0, r - 0.02, 1, r - 0.02), { color: [0.06, 0.18, 0.26], surf: SURF.WATER, emissive: 0.05 });
  blob(shadows, x, z, 0.52);
}

export function hay(b, shadows, x, z, h) {
  const straw = [0.6, 0.47, 0.2];
  b.add(SPHERE, at(x, 0.26, z, h * 6, 0.5, 0.36, 0.46), { color: straw, surf: SURF.STRAW });
  b.add(SPHERE, at(x + 0.08, 0.5, z - 0.05, h * 4, 0.34, 0.26, 0.32), { color: straw.map((c) => c * 1.08), surf: SURF.STRAW });
  for (let i = 0; i < 5; i += 1) {
    const a = h * 10 + i * 1.3;
    b.add(CYL8, at(x + Math.cos(a) * 0.4, 0.06, z + Math.sin(a) * 0.36, a, 0.012, 0.25, 0.012, 1.3, 0.3), { color: straw, surf: SURF.STRAW });
  }
  blob(shadows, x, z, 0.62);
}

export function boulder(b, shadows, x, z, h) {
  const rock = [0.3, 0.28, 0.26];
  const geo = SPHERE.slice();
  for (let i = 0; i < geo.length; i += 6) {
    const k = 0.85 + 0.3 * M.hash2(Math.round(geo[i] * 10) + 50, Math.round(geo[i + 2] * 10) + Math.round(geo[i + 1] * 10) * 7);
    geo[i] *= k; geo[i + 1] *= k; geo[i + 2] *= k;
  }
  b.add(geo, at(x, 0.32, z, h * 6, 0.46, 0.38, 0.42), { color: rock, surf: SURF.SLAB });
  blob(shadows, x, z, 0.6);
}

export function table(b, shadows, world, tx, ty, h) {
  const x = tx + 0.5, z = ty + 0.5;
  const wood = [0.33, 0.21, 0.12];
  /* Столешница на высоте 0,75 м (src/view3d/masshtab.js; до 27.10 — 0,58,
     т. е. 1 м — стол по грудь). */
  const H = PROPORCII.stol;
  box(b, x - 0.46, H - 0.07, z - 0.32, x + 0.46, H, z + 0.32, { color: wood, surf: SURF.WOOD });
  for (const [lx, lz] of [[-0.38, -0.24], [0.38, -0.24], [-0.38, 0.24], [0.38, 0.24]]) {
    box(b, x + lx - 0.04, 0, z + lz - 0.04, x + lx + 0.04, H - 0.07, z + lz + 0.04, { color: wood.map((c) => c * 0.8), surf: SURF.WOOD });
  }
  /* На столе — кружка и свиток: предмет читается как стол, а не ящик. */
  b.add(CYL, at(x - 0.2, H + 0.06, z + 0.05, 0, 0.06, 0.12, 0.06), { color: [0.45, 0.42, 0.38], surf: SURF.METAL });
  b.add(CYL, at(x + 0.15, H + 0.03, z - 0.08, h, 0.04, 0.32, 0.04, 0, Math.PI / 2), { color: [0.75, 0.68, 0.52] });
  blob(shadows, x, z, 0.7, 0.8);
}

/*
 * Кристалл — в цвет молнии, как у плоского вида (render.js): берёт его
 * только разряд, и цвет здесь — инструкция, а не украшение. В задании на
 * пилот стоял голубой; оставлен игровой, иначе вид спорит с правилом.
 */
export function crystal(b, shadows, x, z, h, fixtures) {
  const bolt = C('#ffd84a');
  box(b, x - 0.36, 0, z - 0.36, x + 0.36, 0.22, z + 0.36, { color: [0.2, 0.19, 0.23], surf: SURF.BRICK, shade: baseShade }, { color: [0.12, 0.12, 0.15], surf: SURF.CAP });
  /* Кристалл выше стены: он стоит в проёме ограды, и сбоку его иначе не видно. */
  /* Crystal1 (выбор Сергея) — формой; цвет — молнии, как был: это правило
     («берёт только разряд»), а не украшение. */
  if (!model('kristall', at(x, 1.0, z, h * 4 + 0.6, 1.6, 1.6, 1.6), { color: bolt, emissive: 0.25, cut: 3, anchor: [x, z] })) {
    b.add(SHARD, at(x, 1.0, z, h * 4 + 0.6, 0.44, 0.8, 0.44), { color: bolt, emissive: 0.9 });
  }
  b.add(SHARD, at(x + 0.2, 0.45, z + 0.12, 1 + h, 0.14, 0.24, 0.14, 0.4, -0.5), { color: bolt, emissive: 0.8 });
  b.add(SHARD, at(x - 0.18, 0.42, z - 0.1, 2 + h, 0.12, 0.2, 0.12, -0.3, 0.45), { color: bolt, emissive: 0.8 });
  fixtures.crystals.push({ x, z });
  fixtures.lights.push({ pos: [x, 1.0, z], color: [1, 0.78, 0.32], power: 2.2, range: 5.8, flicker: 0.08 });
  blob(shadows, x, z, 0.6);
}

/* Нанос сажи: рыхлый тёмный холм с серым гребнем — «сдует», а не «разобьёт». */
export function drift(b, shadows, x, z, h) {
  const soot = [0.2, 0.19, 0.23];
  const geo = SPHERE.slice();
  for (let i = 0; i < geo.length; i += 6) {
    const k = 0.88 + 0.24 * M.hash2(Math.round(geo[i] * 9) + 11, Math.round(geo[i + 2] * 9) + 3);
    geo[i] *= k; geo[i + 2] *= k;
  }
  b.add(geo, at(x, 0.05, z, h * 5, 0.5, 0.42, 0.46), { color: soot, surf: SURF.SOOT });
  b.add(SPHERE, at(x - 0.08, 0.3, z + 0.04, h * 3, 0.3, 0.16, 0.26), { color: [0.42, 0.41, 0.46], surf: SURF.SOOT });
  blob(shadows, x, z, 0.6);
}

export function panel(b, shadows, world, tx, ty, fixtures) {
  const x = tx + 0.5, z = ty + 0.5;
  /* Лицом туда, где пол: к щитку подходят, а не упираются в его спину. */
  const dirs = [[0, 1], [1, 0], [-1, 0], [0, -1]];
  const [dx, dz] = dirs.find(([ddx, ddz]) => { const n = tileAt(world, tx + ddx, ty + ddz); return !isTall(n) && !SUNKEN.has(n); }) || [0, 1];
  const ry = Math.atan2(dx, dz);
  const put = (geo, lx, ly, lz, sx, sy, sz, opts) => b.add(geo, M.multiply(at(x, 0, z, ry), at(lx, ly, lz, 0, sx, sy, sz)), opts);
  const steel = [0.24, 0.25, 0.28];
  put(CUBE, 0, 0.6, -0.05, 0.72, 1.2, 0.38, { color: steel, surf: SURF.METAL, shade: baseShade });
  put(CUBE, 0, 1.22, -0.05, 0.78, 0.05, 0.44, { color: [0.12, 0.12, 0.14], surf: SURF.METAL });
  /* Как у плоского вида: серая коробка, жёлтая и зелёная лампы,
     рубильник вниз — щиток под напряжением. */
  const yellow = C('#ffe24d');
  put(CUBE, 0, 0.72, 0.15, 0.56, 0.6, 0.02, { color: [0.17, 0.2, 0.25], surf: SURF.METAL });
  put(SPHERE, -0.14, 0.9, 0.17, 0.07, 0.07, 0.04, { color: yellow, emissive: 1.6 });
  put(SPHERE, 0.14, 0.9, 0.17, 0.07, 0.07, 0.04, { color: [0.43, 0.94, 0.7], emissive: 1.2 });
  put(CUBE, 0, 0.58, 0.19, 0.06, 0.24, 0.05, { color: [0.79, 0.84, 0.89], surf: SURF.METAL });
  /* Жгут кабелей к полу: щиток — часть сети, а не тумба. */
  put(CYL8, 0.26, 0.2, 0.16, 0.035, 0.4, 0.035, { color: [0.05, 0.05, 0.06] });
  /* Колонна труб (Column_Pipes, выбор Сергея) — стояк за щитком, выше
     стены: щиток — часть сети, «техно» видно издалека. Сбоку и спереди
     она закрывала его лампы с того или иного поворота камеры (кадры v11),
     на полу путалась бы с преградой. */
  const pipe = modelBounds(MODELS, 'truba');
  if (pipe) {
    const k = (WALL_H + 0.7) / (pipe.max[1] - pipe.min[1]);
    model('truba', M.multiply(at(x, 0, z, ry), at(0, 0, -0.3, 0, k, k, k)), { tint: [1.25, 1.2, 1.2], cut: 3, anchor: [x, z] });
  }
  fixtures.panels.push({ x, z });
  fixtures.lights.push({ pos: [x + dx * 0.5, 0.9, z + dz * 0.5], color: yellow, power: 1.0, range: 3.4, flicker: 0.04 });
  blob(shadows, x, z, 0.6);
}

/*
 * Крыша (высота, 06.10): блок клетки вровень со стенами (WALL_H), бока —
 * штукатурка, верх — тёплая кровля с тёмным швом по краю клетки, чтобы
 * по ней читались шаги. Срез — как у стены (1): за домом героя видно, а на
 * крыше срез выключает сама игра (igra/sozdat.js) — иначе кровля под ногами
 * становилась бы призраком.
 */
export function roofBlock(b, world, tx, ty, pal, anchor, h) {
  const side = pal.wall.map((c) => c * (1.05 + h * 0.1));
  const tile = [0.42, 0.22, 0.15].map((c) => c * (0.92 + h * 0.16));
  box(b, tx, 0, ty, tx + 1, WALL_H, ty + 1,
    { color: side, surf: SURF.BRICK, cut: 1, anchor, shade: baseShade },
    { color: tile, surf: SURF.CAP, cut: 1, anchor });
  const seam = tile.map((c) => c * 0.55);
  box(b, tx, WALL_H, ty, tx + 1, WALL_H + 0.015, ty + 0.05, { color: seam, surf: SURF.CAP, cut: 1, anchor });
}
