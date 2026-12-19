/*
 * Изометрия игры, часть createIsoRenderer (installFraming): панели
 * уступают героя и цель, кадр в пределах карты, первый кадр, взгляд на
 * цель, что отдаётся main.js (lastView), ночь «Башни», туман, слитые
 * пятна ламп. Общее состояние — ctx (см. sozdat.js).
 * Часть src/view3d/igra.js (разрезан 06.10); снаружи — через igra.js.
 */

import { poolLit } from '../../vidimost.js';
import { OBLIK_VIDA } from '../oblik-vida.js';
import { STRIDE, SURF } from '../engine.js';
import { LAMP_TONE, mergePools } from '../scene.js';
import { worldToScreen, zoomScale, INTRO, GLANCE, GLANCE_LENGTH, glanceCurve, MODES, sozdatOblet, obletShag, obletPropusk } from '../camera.js';
import { isoViewRadius } from '../vvod.js';
/* Заставка за первым меню (деревня v2): кадр плывёт по деревне. */
import { sozdatZastavku, zastavkaShag } from '../kamera/zastavka.js';
import { T, PANEL, panelCovers } from './konstanty.js';
/* Часы деревни (этап 18): свет сцены по части суток. */
import { svetSutokSceny } from './sutki.js';

export function installFraming(ctx) {
  const { surface, doc, size, camera, gl } = ctx;
  /* Панели поверх поля и то, что они обязаны уступать (PANEL выше). Всё —
     в точках холста: рамка героя от ступней до макушки, цели — клетка и её
     верх, а за кадром — стрелка у края. */
  const panels = { at: -Infinity, list: [] };
  function keepClearBoxes(world, spec) {
    const out = [];
    const ppu = spec.pxPerUnit || 40;
    const p = world.player;
    if (p && p.alive) {
      const f = worldToScreen(spec, [p.x / T, 0, p.y / T]), h = worldToScreen(spec, [p.x / T, 1.6, p.y / T]);
      out.push({ x: f.x - 0.35 * ppu, y: h.y, w: 0.7 * ppu, h: f.y - h.y + 0.15 * ppu });
    }
    const hint = world.hint;
    if (hint && hint.target && world.state === 'play') {
      if (ctx.pointer && !ctx.pointer.onScreen) {
        const r = Math.max(22, 0.6 * ppu);
        out.push({ x: ctx.pointer.x - r, y: ctx.pointer.y - r, w: 2 * r, h: 2 * r });
      } else {
        const a = worldToScreen(spec, [hint.target.x / T, 0, hint.target.y / T]), b = worldToScreen(spec, [hint.target.x / T, 1.6, hint.target.y / T]);
        out.push({ x: a.x - 0.5 * ppu, y: b.y, w: ppu, h: a.y - b.y + 0.25 * ppu });
      }
    }
    return out;
  }
  function yieldPanels(world, spec) {
    const now = performance.now();
    if (now - panels.at > PANEL.every) {
      panels.at = now;
      const can = surface.getBoundingClientRect();
      panels.list = PANEL.ids.map((id) => doc.getElementById(id)).filter(Boolean).map((el) => ({
        el,
        rects: [...el.children].map((c) => c.getBoundingClientRect()).filter((r) => r.width >= 1 && r.height >= 1)
          .map((r) => ({ x: r.left - can.left, y: r.top - can.top, w: r.width, h: r.height })),
      }));
    }
    const boxes = keepClearBoxes(world, spec);
    for (const { el, rects } of panels.list) {
      const give = PANEL.on && !el.hidden && panelCovers(rects, boxes);
      if ((el.dataset.yield === '1') !== give) el.dataset.yield = give ? '1' : '0';
    }
  }

  /*
   * КАДР В ПРЕДЕЛАХ КАРТЫ (camera.js, frameFocus): размер этажа и на какую
   * долю половины кадра герой может уйти от середины. Вбок — 0.55 везде.
   * По высоте — по тому, что лежит поверх поля (кадры «после» 03.10):
   *   телефон стоя — 0.55 вверх и вниз: шапка и полка вне поля;
   *   телефон боком — 0: сверху шапка задачи до 135 точек, снизу тост с
   *     226 при высоте 390 — между ними герой помещается только посередине;
   *   компьютер — 0.35: шапка до 122, тост с 594 при высоте 800.
   */
  const framing = (world, vp, dt) => {
    const portrait = vp.cssHeight > vp.cssWidth * 1.15;
    const vertical = portrait ? 0.55 : vp.cssHeight < 560 ? 0 : 0.35;
    /* «Лаборатория» (химия, 06.10): общий план всех ячеек вместо героя;
       сверху поле под пульт стихий, снизу — под подписи нижнего ряда. */
    const obzor = world.laboratoriya ? { rect: world.laboratoriya.ramka, h: 2.4, verh: 110, niz: 40 } : null;
    /* Заставка за меню (kamera/zastavka.js): пока она идёт, первого
       кадра, взгляда и облёта нет — мир стоит, они ждут игры. */
    const zast = obzor ? null : zastavkaShag(zastavka, world, dt);
    if (zast) return { w: world.w, h: world.h, keepUp: vertical, keepDown: vertical, intro: null, glance: null, oblet: null, obzor, zastavka: zast };
    return { w: world.w, h: world.h, keepUp: vertical, keepDown: vertical, intro: obzor ? null : introFor(world, dt), glance: obzor ? null : glanceFor(world, dt), oblet: obzor ? null : obletShag(oblet, world, T), obzor };
  };

  /*
   * ПЕРВЫЙ КАДР (приёмка Глаз 03.10, второй заход; геометрия — camera.js,
   * introFrame). Попытка началась, подсказка с целью пришла — кадр держит
   * героя и цель вместе (вес 1). Отпускает первый шаг (герой отошёл от
   * точки старта на полклетки), INTRO.hold секунд по часам этажа, уход
   * подсказки, конец партии или кнопка камеры (кроме «0»); потом вес
   * плавно уходит к нулю за INTRO.ease секунд — к обычному слежению.
   * Скачок героя больше двух клеток за кадр — постановка или перезапуск,
   * не шаг: кадр сразу обычный.
   */
  const intro = { world: null, home: null, last: null, since: null, target: null, k: 0, out: false, cancel: false };
  function introFor(world, dt) {
    const p = world.player;
    if (world !== intro.world) {
      Object.assign(intro, { world, home: [p.x, p.y], last: [p.x, p.y], since: null, target: null, k: 0, out: false, cancel: false });
    }
    const hint = world.hint;
    if (!intro.out) {
      /* Подсказка с облётом (деревня v2) — не первый кадр, а облёт (oblet ниже). */
      if (intro.since === null && hint && hint.target && !hint.oblet && world.state === 'play') {
        intro.since = world.time;
        intro.target = [hint.target.x / T, hint.target.y / T];
        intro.k = 1;
      }
      const moved = Math.hypot(p.x - intro.home[0], p.y - intro.home[1]) > 0.5 * T;
      const late = intro.since !== null && world.time - intro.since > INTRO.hold;
      const gone = intro.since !== null && (!hint || !hint.target || world.state !== 'play');
      if (moved || late || gone || intro.cancel) intro.out = true;
    }
    if (Math.hypot(p.x - intro.last[0], p.y - intro.last[1]) > 2 * T) intro.k = 0;
    intro.last = [p.x, p.y];
    if (intro.out) intro.k = Math.max(0, intro.k - dt / INTRO.ease);
    if (!(intro.k > 0) || !intro.target) return null;
    const k = intro.k * intro.k * (3 - 2 * intro.k);
    return { target: intro.target, k, avoid: ctx.avoidRects };
  }

  /*
   * ВЗГЛЯД НА ЦЕЛЬ (приёмка Глаз 03.10, второй заход; кривая и кадр —
   * camera.js, glanceCurve и glanceFrame). Только для ступеней из
   * GLANCE_STEPS — сейчас это «ТРИ РУКИ. ЩИТОК ПОЛЯ ЗА ПРОПАСТЬЮ»: щиток в
   * двадцати шести клетках от зала, и одной стрелки у края мало, чтобы
   * понять, где он. Раз на ступень за попытку и только если цели в кадре
   * нет. Мир не стоит; любое новое нажатие (клавиша, касание, щелчок —
   * слушатели ниже) прерывает взгляд: кадр возвращается за GLANCE.ease.
   * Удержание клавиши, начатое до взгляда, его не прерывает — иначе
   * идущий в зал игрок не увидел бы его вовсе.
   */
  const GLANCE_STEPS = new Set(['stack3']);
  const glance = { world: null, seen: new Set(), t: null, target: null, cut: null };
  function glanceFor(world, dt) {
    if (world !== glance.world) Object.assign(glance, { world, seen: new Set(), t: null, target: null, cut: null });
    const hint = world.hint;
    if (hint && hint.target && GLANCE_STEPS.has(hint.step) && !glance.seen.has(hint.step) && world.state === 'play') {
      glance.seen.add(hint.step);
      const s = ctx.lastSpec ? worldToScreen(ctx.lastSpec, [hint.target.x / T, 0, hint.target.y / T]) : null;
      const inside = s && s.x >= 0 && s.y >= 0 && s.x <= size.cssW && s.y <= size.cssH;
      if (!inside) Object.assign(glance, { t: 0, target: [hint.target.x / T, hint.target.y / T], cut: null });
    }
    if (glance.t === null) return null;
    glance.t += dt;
    let g = glanceCurve(glance.t);
    if (glance.cut) {
      glance.cut.t += dt;
      g = Math.min(g, glance.cut.g * Math.max(0, 1 - glance.cut.t / GLANCE.ease));
    }
    if (glance.t >= GLANCE_LENGTH || g <= 0 && glance.t > 0.05) {
      glance.t = null;
      return null;
    }
    return { target: glance.target, g, avoid: ctx.avoidRects };
  }
  /*
   * ОБЛЁТ К ЦЕЛИ ПРИ ВХОДЕ (деревня v2, kamera/oblet.js): подсказка с
   * флагом oblet — камера на 3,3 с уезжает к башне и возвращается к
   * герою. Любое нажатие (те же слушатели, что у взгляда) — пропуск.
   */
  const oblet = sozdatOblet();
  const zastavka = sozdatZastavku();
  const skipGlance = (event) => {
    if (event && event.repeat) return;
    if (glance.t !== null && !glance.cut) glance.cut = { g: glanceCurve(glance.t), t: 0 };
    obletPropusk(oblet);
  };
  doc.addEventListener('keydown', skipGlance, true);
  doc.addEventListener('pointerdown', skipGlance, true);
  doc.addEventListener('touchstart', skipGlance, { capture: true, passive: true });

  /*
   * Что отдаётся main.js. zoom — точек экрана на точку мира у
   * СТАНДАРТНОГО плана; viewRadius — сколько мира видно (vvod.js,
   * isoViewRadius): main.js кладёт его в world.viewRadius, и приближение
   * камеры не меняет, откуда стрелки начинают бить.
   */
  function lastView() {
    const vp = { cssWidth: size.cssW || 1, cssHeight: size.cssH || 1, zoomK: size.zoomK };
    /* Всегда от изометрии UO, и в «3D» тоже: вид не меняет правила
       (откуда стражи начинают стрелять). */
    const uo = { ...MODES.uo, portraitTiles: camera.mode.portraitTiles };
    const standard = zoomScale(vp, 0, uo);
    const focus = ctx.lastSpec ? ctx.lastSpec.focus : [0, 0, 0];
    return {
      zoom: standard / T,
      camX: focus[0] * T,
      camY: focus[2] * T,
      viewRadius: isoViewRadius(vp.cssWidth, vp.cssHeight, standard, uo.pitch),
      iso: true,
    };
  }

  /*
   * НОЧЬ «БАШНИ» (слой «б», 03.10; читаемость — приёмка Глаз 03.10).
   * На этаже с настоящим светом (world.lights, ambient 0) было «небо,
   * земля и луна вдвое тише» — и кадр на телефоне выходил чёрным: средняя
   * яркость поля 15–30 из 255, 97% точек на старте темнее 25 (замер
   * pilot-vid/zamer-chitaemost.mjs, «до»). Теперь ночь — холодный лунный
   * свет, а не темнота: пол и стены читаются, тьма правила видна цветом и
   * разницей с пятнами ламп (тёплые, по-прежнему ярче фона больше чем в
   * 1.8 раза — мера «пятно/фон» того же замера). Правило света (light.js,
   * vidimost.js) не тронуто: «не видно» по-прежнему там, где нет пятна.
   * Светлые места — пятна света на полу (lightPools, та же форма и
   * яркость, что считает light.js МГС) и сами лампы. Свет фонарей точкой
   * (GL) стен не знает и просочился бы сквозь кладку туда, где по правилу
   * темно, — поэтому у лампы он короткий, на свой угол стены, а пятно на
   * полу рисует правило.
   */
  const DAY = { sky: [...gl.sky], ground: [...gl.ground], moon: [...gl.moonColor] };
  const FOG = [...gl.fog];
  /* Множители к дневным: небо и луна чуть холоднее и ярче дня — лунная
     заливка пола; «земля» (отражённый свет на бока стен и фигур) — почти
     вдвое: стена, отвёрнутая от луны, иначе оставалась чёрной полосой. */
  const NIGHT = { sky: [1.3, 1.35, 1.45], ground: [1.8, 1.8, 1.95], moon: [1.25, 1.3, 1.4] };
  function nightFor(world) {
    const night = world.lights && (world.ambient ?? 1) <= 0;
    /* Часть суток деревни (src/chasy.js): множители к тому же небу, земле и
       луне, с переходом за ~2 с (src/view3d/igra/sutki.js). Днём — 1. */
    const s = svetSutokSceny(world);
    gl.sky = DAY.sky.map((c, i) => c * (night ? NIGHT.sky[i] : 1) * s.sky[i]);
    gl.ground = DAY.ground.map((c, i) => c * (night ? NIGHT.ground[i] : 1) * s.ground[i]);
    gl.moonColor = DAY.moon.map((c, i) => c * (night ? NIGHT.moon[i] : 1) * s.moon[i]);
    gl.grass = (night ? 1.9 : 1) * s.grass * (OBLIK_VIDA ? OBLIK_VIDA.grass : 1);
  }

  /*
   * Туман — за краем кадра, а не в его верхней половине. Камера считала
   * его от точки взгляда по большей половине экрана (camera.js), а пол в
   * изометрии виден вглубь вдвое дальше высоты экрана (1/sin 30°): на
   * телефоне стоя верхние 40% поля уходили в туман почти до черноты.
   * Теперь туман начинается у дальнего угла кадра на полу.
   */
  function fogFor(spec) {
    if (!spec.ortho || !spec.pxPerUnit) return spec.fogRange;
    const halfW = spec.cssWidth / spec.pxPerUnit / 2;
    const halfH = spec.cssHeight / spec.pxPerUnit / 2;
    const reach = Math.hypot(halfW, halfH / Math.max(0.2, Math.sin(spec.pitch)));
    /* 08.12: дымка по глубине (образец — Hades: дальний план уходит в цветную
       мглу, ближний чёткий) — начинается на трёх четвертях пути до дальнего
       угла, цвет — синяя мгла (renderer.fog), а не чернота. */
    return [reach * 0.75, reach * 1.7];
  }
  const POOL_RGB = { lamp: [1, 0.82, 0.55], fire: [1, 0.5, 0.18], candle: [1, 0.7, 0.35] };
  /* Сила пятна лампы — LAMP_TONE.pool (scene.js), здесь — огонь и свечи. */
  const POOL_POWER = { fire: 0.25, candle: 0.4 };
  /* Слитое поле пятен ламп — заново только когда сменился набор пятен
     (лучи у лампы считаются раз и хранятся, пока её не погасят, — light.js,
     lightShape; с паром — заново на каждом шаге мира) или тон. */
  const poolCache = { rays: [], power: -1, step: -1, data: new Float32Array(0) };
  function lampPoolsMerged(lamps) {
    const same = poolCache.power === LAMP_TONE.pool && poolCache.step === LAMP_TONE.step
      && poolCache.rays.length === lamps.length && lamps.every((p, i) => poolCache.rays[i] === p.rays);
    if (same) return { data: poolCache.data, rest: poolCache.rest };
    const m = mergePools(lamps, poolLit, LAMP_TONE.pool, LAMP_TONE.step);
    const c = POOL_RGB.lamp, n = m.tris.length / 3;
    const data = new Float32Array(n * STRIDE);
    for (let v = 0; v < n; v += 1) {
      const x = m.tris[v * 3], z = m.tris[v * 3 + 1], a = m.tris[v * 3 + 2];
      data.set([x, 0.028, z, 0, 1, 0, c[0], c[1], c[2], 0, SURF.SHADOW, 0, a, x, z], v * STRIDE);
    }
    if (n) gl.register('poolsLamp', data);
    Object.assign(poolCache, { rays: lamps.map((p) => p.rays), power: LAMP_TONE.pool, step: LAMP_TONE.step, data, rest: m.rest });
    return { data, rest: m.rest };
  }
  Object.assign(ctx, { yieldPanels, framing, intro, glance, oblet, skipGlance, lastView, FOG,
    nightFor, fogFor, POOL_RGB, POOL_POWER, lampPoolsMerged });
}
