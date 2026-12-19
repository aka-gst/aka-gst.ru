/*
 * Пилот объёмного вида (vid.html): пульт для съёмки и проверок —
 * window.vid (постановка героя, заклинание настоящим ходом мира, кадр в
 * заданный миг, сколько героя видно, проверка наведения по нарисованному,
 * самопроверка кадра, замеры времени). Переменные src/view3d/main.js он
 * читает и пишет через ctx (там же — что в нём).
 * Часть src/view3d/main.js (разрезан 06.10).
 */

import { update, grantElement } from '../../world.js';
import { levelOf, hintCell, unknownTilesWarned } from '../scene.js';
import { screenToGround, worldToScreen, cutAmount } from '../camera.js';
import { tightSpots, openSpot } from '../spots.js';
import { TILE_SIZE } from '../../level.js';
import { GROUND } from '../../field.js';
import { withSeed } from '../../showcase.js';

export function installPult(ctx) {
  const { renderer, canvas, models, levelName, camName, camera, bake, noteChanges, draw,
    frameTimes } = ctx;

  /* ---------------------------------------------------------
     ПУЛЬТ ДЛЯ СЪЁМКИ И ПРОВЕРОК
     --------------------------------------------------------- */

  const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
  const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : 0; };

  function readPixels() {
    const gl = renderer.gl, w = renderer.width, h = renderer.height;
    const px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return px;
  }

  /*
   * Разность двух отрисовок: сколько точек отличается заметно, где их
   * середина (в CSS-пикселях, от левого верхнего угла) и рамка. Одна мера
   * на героя и на рамку клетки — порог один.
   */
  function diffStats(a, b, threshold = 60) {
    const w = renderer.width, h = renderer.height;
    const sx = (canvas.clientWidth || w) / w, sy = (canvas.clientHeight || h) / h;
    let n = 0, cx = 0, cy = 0, x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
    for (let i = 0, p = 0; i < a.length; i += 4, p += 1) {
      if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) <= threshold) continue;
      const x = p % w, yUp = Math.floor(p / w), y = h - 1 - yUp;
      n += 1; cx += x; cy += y;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return {
      pixels: n,
      /* Доля в CSS-пикселях: число точек холста зависит от плотности экрана. */
      cssPixels: Math.round(n * sx * sy),
      centroid: n ? { x: +((cx / n + 0.5) * sx).toFixed(2), y: +((cy / n + 0.5) * sy).toFixed(2) } : null,
      box: n ? [x0 * sx, y0 * sy, (x1 + 1) * sx, (y1 + 1) * sy].map((v) => Math.round(v)) : null,
    };
  }

  window.vid = {
    ready: true,
    /* Модели: загружены ли и какие не пришли (null — выключены ?modeli=0). */
    modeli: () => (models ? { ready: models.ready, failed: Object.fromEntries(models.failed), skin: renderer.skinError } : null),
    level: levelName,
    cam: camName,
    get world() { return ctx.world; },
    get renderer() { return renderer; },
    get camera() { return camera; },
    get spec() { return ctx.lastSpec; },

    hold() { ctx.held = true; return true; },
    release() { ctx.held = false; ctx.last = performance.now(); return true; },

    /* Ракурс и приближение — поставить сразу. */
    cam({ step, zoom, persp } = {}) {
      if (Number.isFinite(persp)) camera.state.persp = persp;
      camera.set({ step, zoom });
      return { step: camera.state.step, zoom: camera.state.zoom, persp: camera.state.persp };
    },

    /*
     * Поставить героя и условия. Это постановка, а не подделка: свеча
     * зажигается в игре огнём (world.js, candle-lit), герой туда доходит
     * ногами. Числа, от которых зависит исход, не трогаются.
     */
    stage({ x, y, angle, candle } = {}) {
      const p = ctx.world.player;
      if (Number.isFinite(x)) p.x = x * TILE_SIZE;
      if (Number.isFinite(y)) p.y = y * TILE_SIZE;
      if (Number.isFinite(angle)) p.angle = angle;
      p.vx = 0; p.vy = 0;
      if (candle) for (const prop of ctx.world.props) if (prop.kind === 'candle') prop.lit = true;
      return { x: p.x / TILE_SIZE, y: p.y / TILE_SIZE };
    },

    /* Выдать стихии и руки своим же путём мира (grantElement): ступени
       «Башни» иначе пришлось бы проходить ногами до каждого кадра. */
    grant(elements = [], stack = null) {
      for (const e of elements) grantElement(ctx.world, e, 'vid');
      if (Number.isFinite(stack)) ctx.world.stackLimit = stack;
      return { elements: [...ctx.world.elements], stackLimit: ctx.world.stackLimit };
    },

    /* Поставить клетки руками — только для проверки отрисовки (новые
       клетки, неизвестный номер). Перепекается сразу, без следа изменения. */
    setTiles(list) {
      for (const [x, y, t] of list) ctx.world.tiles[y * ctx.world.w + x] = t;
      bake();
      ctx.changes = [];
      return ctx.baked.fixtures.unknown.length;
    },
    unknownWarned: () => unknownTilesWarned(),

    /*
     * Заклинание настоящим ходом мира: набрать стихии, выпустить, прожить
     * after секунд. Ничего не подкручивается — огонь появляется только
     * если мир сам решил, что солома горит. Под сидом: стража думает
     * через Math.random, и без него кадр был бы лотереей.
     */
    cast({ elements = ['fire'], angle = 0, after = 1.2, seed = 20261003 } = {}) {
      ctx.held = true;
      return withSeed(seed, () => {
        const intent = (extra = {}) => ({ moveX: 0, moveY: 0, aimAngle: angle, attack: false, charge: null, dump: false, ...extra });
        const step = (extra) => { update(ctx.world, 1 / 60, intent(extra)); noteChanges(); };
        const run = (seconds, extra) => { for (let t = 0; t < seconds - 1e-6; t += 1 / 60) step(extra); };
        for (const element of elements) { step({ charge: element }); run(0.25); }
        const stacked = ctx.world.player.stack.length;
        step({ attack: true });
        run(after);
        const count = (g) => { let n = 0; for (const v of ctx.world.ground) if (v === g) n += 1; return n; };
        return {
          stacked, alive: ctx.world.player.alive, state: ctx.world.state,
          fireTiles: count(GROUND.FIRE), waterTiles: count(GROUND.WATER), iceTiles: count(GROUND.ICE), mudTiles: count(GROUND.MUD),
          changes: ctx.changes.map((c) => ({ x: c.x, y: c.y, from: c.from, to: c.to, age: +(ctx.world.time - c.born).toFixed(2) })),
          blasts: ctx.world.blasts.map((b) => b.kind), bullets: ctx.world.bullets.length, clouds: ctx.world.clouds.length,
        };
      });
    },
    /* Прожить мир ещё немного без ввода (после заклинания: пожар, пар). */
    wait(seconds = 0.5, seed = 7) {
      ctx.held = true;
      return withSeed(seed, () => {
        for (let t = 0; t < seconds - 1e-6; t += 1 / 60) {
          update(ctx.world, 1 / 60, { moveX: 0, moveY: 0, aimAngle: null, attack: false, charge: null, dump: false });
          noteChanges();
        }
        return { time: +ctx.world.time.toFixed(2), changes: ctx.changes.length };
      });
    },

    /* Кадр в заданный миг часов отрисовки, камера поставлена, а не доведена. */
    frame(time = 1.5, { cut = true, cursor = null } = {}) {
      ctx.held = true;
      ctx.cutEnabled = cut;
      const spec = draw(time, 0, true, cursor ? { cursor } : {});
      ctx.cutEnabled = true;
      return this.check(spec);
    },

    /*
     * СКОЛЬКО ГЕРОЯ ВИДНО. Две отрисовки — с героем и без него — героем
     * ровного цвета без света, свечение кадра выключено: ореол свечения
     * проходит сквозь стену и засчитал бы спрятанного героя видимым.
     * Тени и кольцо под ногами в замер не входят: меряется тело.
     */
    heroArea(time = 1.5, { cut = true } = {}) {
      ctx.held = true;
      ctx.cutEnabled = cut;
      draw(time, 0, true, { hideHero: true, flatHero: true, noActors: true, cursor: null }, { bloom: 0 });
      const without = readPixels();
      const spec = draw(time, 0, true, { flatHero: true, noActors: true, cursor: null }, { bloom: 0 });
      const withHero = readPixels();
      ctx.cutEnabled = true;
      const d = diffStats(withHero, without);
      const p = ctx.world.player;
      const feet = worldToScreen(spec, [p.x / TILE_SIZE, 0, p.y / TILE_SIZE]);
      return { ...d, step: spec.step, zoom: +spec.zoom.toFixed(2), feet: { x: +feet.x.toFixed(1), y: +feet.y.toFixed(1) } };
    },

    /*
     * ПРОВЕРКА НАВЕДЕНИЯ ПО НАРИСОВАННОМУ: рамка клетки рисуется и не
     * рисуется, середина разности — где на экране клетка на самом деле;
     * луч из этой точки обязан попасть в ту же клетку. Это вторая рука к
     * проверке в Node: та сверяет формулу с формулой, эта — формулу с
     * тем, что видит глаз (переворот по Y, плотность экрана, поворот).
     */
    cellCheck(tx, ty, time = 1.5) {
      ctx.held = true;
      const level0 = levelOf(ctx.world.tiles[ty * ctx.world.w + tx]);
      draw(time, 0, true, { cursor: null, hideHero: true, noActors: true }, { bloom: 0 });
      const without = readPixels();
      const spec = draw(time, 0, true, { cursor: { tx, ty, level: level0 }, hideHero: true, noActors: true }, { bloom: 0 });
      const withCell = readPixels();
      const d = diffStats(withCell, without, 40);
      if (!d.centroid) return { tx, ty, seen: false };
      /* Рамка, обрезанная краем экрана, сдвигает середину: такие клетки
         помечаются, и в сводку точности не идут. */
      const whole = d.box[0] > 1 && d.box[1] > 1 && d.box[2] < spec.cssWidth - 1 && d.box[3] < spec.cssHeight - 1;
      const hit = screenToGround(spec, d.centroid.x, d.centroid.y, level0 + 0.025);
      /* Отрицательный контроль: та же точка без переворота оси Y (самая
         частая ошибка «экран → мир») обязана промахнуться. */
      const flip = screenToGround(spec, d.centroid.x, spec.cssHeight - d.centroid.y, level0 + 0.025);
      return {
        tx, ty, seen: true, whole, step: spec.step, zoom: +spec.zoom.toFixed(2),
        centroid: d.centroid, picked: { x: +hit.x.toFixed(3), z: +hit.z.toFixed(3), tx: hit.tx, ty: hit.ty },
        error: +Math.hypot(hit.x - (tx + 0.5), hit.z - (ty + 0.5)).toFixed(3),
        flipError: flip ? +Math.hypot(flip.x - (tx + 0.5), flip.z - (ty + 0.5)).toFixed(3) : null,
      };
    },

    pick(cssX, cssY) { return ctx.lastSpec ? screenToGround(ctx.lastSpec, cssX, cssY) : null; },
    project(x, z, h = 0) { return ctx.lastSpec ? worldToScreen(ctx.lastSpec, [x, h, z]) : null; },
    tightSpots: () => tightSpots(ctx.world),
    openSpot: (near) => openSpot(ctx.world, near),
    cutAt(ax, az) { return ctx.lastSpec ? +cutAmount({ ...ctx.lastSpec.cut, on: true }, ax, az).toFixed(3) : null; },
    hint: () => hintCell(ctx.world),

    /*
     * Самопроверка кадра — по нарисованному, а не по задуманному: доля
     * почти чёрных точек, разброс яркости и где на экране герой.
     */
    check(spec = ctx.lastSpec) {
      const px = readPixels();
      let dark = 0, sum = 0, sum2 = 0, n = 0;
      for (let i = 0; i < px.length; i += 4 * 7) {
        const l = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
        if (l < 6) dark += 1;
        sum += l; sum2 += l * l; n += 1;
      }
      const mean = sum / n;
      const p = ctx.world.player;
      const hero = worldToScreen(spec, [p.x / TILE_SIZE, 0.7, p.y / TILE_SIZE]);
      return {
        width: renderer.width, height: renderer.height,
        darkShare: +(dark / n).toFixed(3),
        meanLuma: +mean.toFixed(1),
        lumaSpread: +Math.sqrt(Math.max(0, sum2 / n - mean * mean)).toFixed(1),
        hero: { x: +(hero.x / spec.cssWidth).toFixed(3), y: +(hero.y / spec.cssHeight).toFixed(3) },
        tilesAcross: +spec.tilesAcross.toFixed(1),
        step: spec.step, zoom: +spec.zoom.toFixed(2), ortho: spec.ortho,
        calls: renderer.stats.calls,
        triangles: Math.round(renderer.stats.triangles),
        lights: renderer.stats.lights,
        bakeMs: +ctx.bakeMs.toFixed(1),
        bakedVertices: ctx.baked.vertices,
        massCells: ctx.baked.massCells,
        unknown: ctx.baked.fixtures.unknown.length,
      };
    },

    measure(n = 60) {
      ctx.held = true;
      const gl = renderer.gl, one = new Uint8Array(4), times = [];
      for (let i = 0; i < n; i += 1) {
        const t0 = performance.now();
        draw(1.5 + i / 60, 1 / 60, true);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one);
        times.push(performance.now() - t0);
      }
      return { n, medianMs: +median(times).toFixed(2), p95Ms: +pct(times, 0.95).toFixed(2), renderCpuMs: +ctx.lastRenderMs.toFixed(2) };
    },

    loopStats() {
      return { frames: frameTimes.length, medianMs: +median(frameTimes).toFixed(2), p95Ms: +pct(frameTimes, 0.95).toFixed(2) };
    },
  };
}
