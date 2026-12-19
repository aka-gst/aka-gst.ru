/*
 * Изометрия игры, часть createIsoRenderer (installDebug): пульт для
 * проверок и замеров (debug) — кадр, камера, щуп, модели, время кадра.
 * Общее состояние — ctx (см. sozdat.js).
 * Часть src/view3d/igra.js (разрезан 06.10); снаружи — через igra.js.
 */

import { KRASKI } from '../modeli.js';
import { worldToScreen, glanceCurve } from '../camera.js';
import { pickWorld } from '../vvod.js';
import { T } from './konstanty.js';
import { KRYSHI } from '../scena/kryshi.js';

export function installDebug(ctx) {
  const { camera, intro, glance, oblet, setView3d, probe, rebake, gl, models, draw, cameraAct, stats, kryshi } = ctx;
  /* ---------------- пульт для проверок ---------------- */

  const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
  const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : 0; };

  const debug = {
    get spec() { return ctx.lastSpec; },
    get camera() { return camera; },
    get pointer() { return ctx.pointer; },
    /* Стрелка ведомого задания (слой «г») — как pointer, для проверок. */
    get questPin() { return ctx.questPin; },
    /* Призраков героя (прошлые «я», кожа с alpha < 1) в последнем кадре. */
    get prizrakov() { return gl.stats.prizrakov || 0; },
    /* Подписи, нарисованные на холсте в последнем кадре: канал, текст,
       рамка в CSS-точках (nakladka.js) — для замера экрана. */
    get teksty() { return (ctx.teksty || []).map((t) => ({ ...t })); },
    /* Первый кадр и взгляд на цель — для замеров (вес, фаза). */
    get intro() { return { k: intro.k, out: intro.out, since: intro.since, target: intro.target }; },
    /* Облёт к цели при входе (деревня v2): начат ли, пропущен ли, закончен ли. */
    get oblet() { return { t0: oblet.t0, cut: Boolean(oblet.cut), done: oblet.done, target: oblet.target }; },
    get glance() { return { t: glance.t, g: glance.t === null ? 0 : glanceCurve(glance.t), cut: Boolean(glance.cut), target: glance.target, seen: [...glance.seen] }; },
    /* Точка мира (точки мира, высота в клетках) → экран, CSS-пиксели от угла холста. */
    project(x, y, h = 0) { return ctx.lastSpec ? worldToScreen(ctx.lastSpec, [x / T, h, y / T]) : null; },
    pick(x, y) { return ctx.lastSpec && ctx.bakedFor ? pickWorld(ctx.lastSpec, ctx.bakedFor, x, y) : null; },
    cam({ step, zoom, yaw, view } = {}) {
      if (view) setView3d(view === 'bg3');
      camera.set({ step, zoom, yaw }); ctx.snapNext = true;
      return { step: camera.state.step, zoom: camera.state.zoom, yaw: +((camera.state.yaw - camera.state.base) * 180 / Math.PI).toFixed(2), view: camera.state.name };
    },
    /* Щуп замеров (см. probe выше). Меняет только отрисовку; мир не трогает. */
    probe(options = {}) {
      if ('clock' in options) probe.clock = options.clock;
      if ('hide' in options) probe.hide = new Set(options.hide || []);
      if ('voidMask' in options && Boolean(options.voidMask) !== probe.voidMask) {
        probe.voidMask = Boolean(options.voidMask);
        if (ctx.bakedFor) rebake(ctx.bakedFor);
      }
      /* models: false — кадр «до моделей» в том же прогоне (процедурное всё). */
      if ('models' in options && Boolean(options.models) !== (gl.models === models)) {
        gl.models = options.models ? models : null;
        if (ctx.bakedFor) rebake(ctx.bakedFor);
      }
      /* Крыши домов (igra/kryshi.js): kryshi — есть ли (как ?kryshi=0),
         maskaKrysh — пол комнат пурпуром/зеленью для замера интерьера. */
      if ('kryshi' in options) KRYSHI.on = Boolean(options.kryshi);
      if ('maskaKrysh' in options) probe.maskaKrysh = Boolean(options.maskaKrysh);
      return { clock: probe.clock, hide: [...probe.hide], voidMask: probe.voidMask, models: gl.models === models, kryshi: KRYSHI.on, maskaKrysh: probe.maskaKrysh };
    },
    /* Нарисовать кадр сейчас, мимо кадрового цикла игры (для замера при
       остановленном цикле). */
    redraw() { if (ctx.bakedFor) draw(ctx.bakedFor); return Boolean(ctx.bakedFor); },
    act: cameraAct,
    /* Краска по классу (modeli.js, KRASKI) для замера «серый лист»: без
       аргумента — KRASKI, null — цвета набора (контроль), иначе своя таблица. */
    kraski(table) { models.repaint(gl, table === undefined ? KRASKI : table); return models.ready; },
    /* Модели (modeli.js): загружены ли, какие не пришли и почему. */
    modeli() { return { ready: models.ready, on: gl.models === models, failed: Object.fromEntries(models.failed), skin: gl.skinError, statics: gl.statics.filter((x) => x.key.startsWith('mdl:')).length }; },
    /* Крыши: домов, видно в кадре, полупрозрачных, номер дома героя (−1 — снаружи),
       прозрачность каждой. */
    kryshi() { const st = kryshi.stats; return { ...st, gasnushchih: gl.stats.gasnushchih || 0, alfa: kryshi.doma().map((d) => +d.alpha.toFixed(3)), ramki: kryshi.doma().map((d) => d.ramka) }; },
    /* Маска интерьера (щуп maskaKrysh): кадр сейчас и доля точек холста —
       пурпур (чужие дома) и зелень (дом героя). Читается сразу после
       кадра, до сведения на экран — то, что нарисовано, без HTML поверх. */
    maska() {
      if (!ctx.bakedFor) return null;
      draw(ctx.bakedFor);
      const g = gl.gl, W = g.drawingBufferWidth, H = g.drawingBufferHeight;
      const px = new Uint8Array(W * H * 4);
      g.readPixels(0, 0, W, H, g.RGBA, g.UNSIGNED_BYTE, px);
      let chuzhoy = 0, svoy = 0;
      for (let i = 0; i < px.length; i += 4) {
        const r = px[i], gg = px[i + 1], b = px[i + 2];
        if (r > 170 && b > 170 && gg < 90) chuzhoy += 1;
        else if (gg > 170 && r < 90 && b < 90) svoy += 1;
      }
      return { chuzhoy: chuzhoy / (W * H), svoy: svoy / (W * H), W, H };
    },
    /* Время кадра: отрисовка на процессоре и промежутки между кадрами. */
    frames() {
      return { n: stats.drawMs.length, drawMedianMs: +median(stats.drawMs).toFixed(2), drawP95Ms: +pct(stats.drawMs, 0.95).toFixed(2),
        gapMedianMs: +median(stats.gaps).toFixed(2), gapP95Ms: +pct(stats.gaps, 0.95).toFixed(2) };
    },
    /* n кадров подряд с ожиданием видеокарты (readPixels одной точки). */
    measure(n = 60) {
      if (!ctx.bakedFor) return null;
      const one = new Uint8Array(4), times = [];
      for (let i = 0; i < n; i += 1) {
        const t0 = performance.now();
        draw(ctx.bakedFor);
        gl.gl.readPixels(0, 0, 1, 1, gl.gl.RGBA, gl.gl.UNSIGNED_BYTE, one);
        times.push(performance.now() - t0);
      }
      return { n, medianMs: +median(times).toFixed(2), p95Ms: +pct(times, 0.95).toFixed(2), width: gl.width, height: gl.height,
        calls: gl.stats.calls, triangles: Math.round(gl.stats.triangles) };
    },
  };
  Object.assign(ctx, { debug });
}
