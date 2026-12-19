/*
 * ПЕЧЬ КУСКАМИ (22.10). Сергей сыграл ?derevnya2 и записал видео: «тормозит,
 * когда я что-то делаю». На видео — 450 мс стоп-кадра сразу после выстрела
 * землёй. Причина: любая сменённая клетка (земля сломала плитку, сено
 * сгорело, дверь выбита) перепекала всю карту, а деревня v2 112×80 печётся
 * целиком ~0,7 с (trash/zamer-pechi.mjs: медиана 684 мс из 7, v1 — 76 мс).
 *
 * Теперь карта — куски KUSOK×KUSOK клеток, у каждого свои буферы (пол и
 * всё твёрдое, тени, стекло, модели с картинкой). Сменилась клетка —
 * перепекается её кусок и соседний, если клетка у края (у стенки рва,
 * среза стены, угла пола зависят от соседей). За кадр — не дольше
 * BUDGET_MS, но хотя бы один кусок: остальные — в следующих кадрах.
 * Окружение (плоскость за краем карты, ориентир) — отдельный кусок, его
 * перепекает только полная печь.
 *
 * У каждого куска рамка (bounds): кадр не рисует куски за краем экрана
 * (dvizhok/kadr.js, vidno) — вся деревня 2,8 млн вершин рисовалась до трёх
 * раз за кадр, хотя на экране её треть.
 */

import { bakeLevel } from '../scene.js';
import { regions } from '../scena/obshchee.js';
import { TEX_STRIDE } from '../modeli.js';

export const KUSOK = 16;
export const BUDGET_MS = 8;
/* Запас рамки: деревья, крыши и откосы вылезают за клетку. */
const ZAPAS = 2;

const pustyeFixtures = () => ({ lights: [], forces: [], exits: [], crystals: [], panels: [], lamps: [], unknown: [] });

/* sosedi: false — только для отрицательного контроля теста (tests/pech-kuskami.mjs). */
export function createKuski(gl, { sosedi = true } = {}) {
  let world = null;
  let list = [];
  let w = 0;
  let h = 0;
  let nx = 0;
  const dirty = new Set();
  let opts = {};
  const stats = { pechey: 0, poslednyayaMs: 0, vsegoMs: 0 };

  const prefix = (i) => `@${i}`;

  function snyat(i) {
    const p = prefix(i);
    gl.statics = gl.statics.filter((s) => !(s.key.endsWith(p) || s.key.startsWith(`mdl:${p}:`)));
  }

  function polozhit(key, data, options) {
    if (!data || !data.length) { gl.statics = gl.statics.filter((s) => s.key !== key); return; }
    gl.setStatic(key, data, options);
  }

  function pech(k) {
    const t0 = performance.now();
    const baked = bakeLevel(world, { ...opts, chunk: k.rect, okruzhenie: k.okr, yard: opts.yard });
    snyat(k.i);
    const p = prefix(k.i);
    const bounds = k.bounds;
    polozhit(`pol${p}`, baked.opaque, { bounds });
    polozhit(`ten${p}`, baked.shadows, { shadow: true, bounds });
    polozhit(`st${p}`, baked.glass, { transparent: true, bounds });
    for (const m of baked.models || []) polozhit(`mdl:${p}:${m.key}`, m.data, { stride: TEX_STRIDE, texture: m.texture, bounds });
    k.fixtures = baked.fixtures;
    k.vertices = baked.vertices;
    const ms = performance.now() - t0;
    stats.pechey += 1; stats.poslednyayaMs = ms; stats.vsegoMs += ms;
    return ms;
  }

  /* Полная печь: новый этаж, модели догрузились, переключатель отладки. */
  function vse(nextWorld, options) {
    if (world && (world.w !== nextWorld.w || world.h !== nextWorld.h)) for (const k of list) snyat(k.i);
    /* Буферы прежней печи целиком (до кусков) — снять, иначе этаж двоится. */
    gl.statics = gl.statics.filter((s) => s.key.includes('@'));
    world = nextWorld;
    opts = { ...options, yard: regions(world) };
    w = world.w; h = world.h; nx = Math.ceil(w / KUSOK);
    const ny = Math.ceil(h / KUSOK);
    list = [];
    for (let cy = 0; cy < ny; cy += 1) {
      for (let cx = 0; cx < nx; cx += 1) {
        const rect = { x0: cx * KUSOK, y0: cy * KUSOK, x1: Math.min(w, (cx + 1) * KUSOK), y1: Math.min(h, (cy + 1) * KUSOK) };
        list.push({ i: list.length, rect, okr: false, bounds: [rect.x0 - ZAPAS, -8, rect.y0 - ZAPAS, rect.x1 + ZAPAS, 9, rect.y1 + ZAPAS] });
      }
    }
    /* Окружение: пустой кусок, рисуется всегда (рамки нет). */
    list.push({ i: list.length, rect: { x0: 0, y0: 0, x1: 0, y1: 0 }, okr: true, bounds: null });
    dirty.clear();
    const t0 = performance.now();
    for (const k of list) pech(k);
    svodka = null;
    stats.polnayaMs = performance.now() - t0;
  }

  /* Клетка сменилась: её кусок и соседний через край (зависимость от соседей). */
  function pometit(x, y) {
    const r = sosedi ? 1 : 0;
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        const tx = x + dx, ty = y + dy;
        if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
        dirty.add(Math.floor(ty / KUSOK) * nx + Math.floor(tx / KUSOK));
      }
    }
  }

  /* Допечь помеченное: хотя бы один кусок, дальше — пока укладываемся. */
  function dopech(budget = BUDGET_MS) {
    if (!dirty.size) return 0;
    const t0 = performance.now();
    /* Сломанная стена могла слить дворы (цвет пола) — регионы заново. */
    opts.yard = regions(world);
    let n = 0;
    for (const i of [...dirty]) {
      if (n > 0 && performance.now() - t0 > budget) break;
      dirty.delete(i);
      pech(list[i]);
      n += 1;
    }
    if (n) svodka = null;
    return n;
  }

  /* Сводная «печь» для живой сцены: огни, двери, выходы — со всех кусков. */
  let svodka = null;
  function baked() {
    if (svodka) return svodka;
    const fx = pustyeFixtures();
    let vertices = 0;
    for (const k of list) {
      if (!k.fixtures) continue;
      vertices += k.vertices || 0;
      for (const key of Object.keys(k.fixtures)) {
        if (Array.isArray(k.fixtures[key])) (fx[key] = fx[key] || []).push(...k.fixtures[key]);
        else if (k.fixtures[key] != null) fx[key] = k.fixtures[key];
      }
    }
    svodka = { fixtures: fx, vertices, kuskov: list.length };
    return svodka;
  }

  return { vse, pometit, dopech, baked, stats, ozhidaet: () => dirty.size, spisok: () => list };
}
