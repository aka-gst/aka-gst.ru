/*
 * Камера: createCamera — состояние ракурса, поворот кнопкой, пальцами и
 * удержанием, приближение, слежение за героем и сборка кадра (матрицы,
 * туман, срез стен) в update().
 * Часть src/view3d/camera.js (разрезан 06.10); снаружи — через camera.js.
 */

import * as M from '../math.js';
import { DEG, ZOOM_MIN, ZOOM_MAX, ZOOM_START, MODES, FREE, easeInOut, TURN_TIME, clampLag, zoomScale, PUNCH, punchCurve, PUNCH_LENGTH } from './osnova.js';
import { frameFocus, INTRO, introFrame, glanceFrame } from './kadr.js';
import { cutSpec } from './steny.js';
import { OBLET } from './oblet.js';

export function createCamera(modeName, options = {}) {
  let mode = { ...(MODES[modeName] || MODES.uo), ...(options.portraitTiles ? { portraitTiles: options.portraitTiles } : {}) };
  const yaw0 = Number.isFinite(options.yaw) ? options.yaw * DEG : mode.yaw;
  const state = {
    name: MODES[modeName] ? modeName : 'uo',
    base: yaw0,
    step: 0,
    yaw: yaw0,
    turn: null,           /* { from, to, t } — идущий поворот */
    twist: null,          /* живой поворот двумя пальцами: смещение в радианах */
    hold: 0,              /* удержание [ ]: -1, 0, +1 */
    held: 0,              /* сколько секунд держат */
    spin: 0,              /* скорость вращения, рад/с */
    debt: 0,              /* поворот тачпада, ещё не отданный кадру (nudge) */
    zoom: ZOOM_START,
    zoomGoal: ZOOM_START,
    focus: null,
    clock: 0,
    punch: null,          /* { x, z, t0 } */
    persp: Number(options.persp) || 0,
  };
  const yawOfStep = (step) => state.base + step * mode.turnStep;
  /* Ближайший ракурс из четырёх — для отчёта (state.step) и прежних проверок. */
  const nearestStep = () => Math.round((state.yaw - state.base) / mode.turnStep);

  function startTurn(to) {
    state.turn = { from: state.yaw, to, t: 0 };
  }

  return {
    state,
    get mode() { return mode; },
    /*
     * dir: +1 / -1. Знак выбран так, что +1 крутит мир на экране по
     * часовой (проверка: test-kamera.mjs, «знак поворота»). Свободный
     * поворот — на FREE.button от того, куда камера уже едет; прежний
     * (FREE.on = false) — на ракурс из четырёх.
     */
    rotate(dir) {
      const d = Math.sign(dir) || 0;
      if (!FREE.on) { state.step += d; startTurn(yawOfStep(state.step)); return; }
      const goal = state.turn ? state.turn.to : state.yaw;
      startTurn(goal + d * FREE.button);
      state.step = Math.round((goal + d * FREE.button - state.base) / mode.turnStep);
    },
    /* Мгновенный поворот на угол (рад): перетаскивание и тачпад — мир идёт
       за рукой без доводки. */
    spin(rad) {
      if (!Number.isFinite(rad) || !rad) return;
      if (!FREE.on) return;
      state.turn = null;
      state.yaw += rad;
      state.step = nearestStep();
    },
    /* Поворот тачпада (view3d/koleso.js): не сразу, а долгом, который
       update() гасит за FREE.padSmooth — мелкие рывки событий сливаются
       в ровное движение, а сумма угла та же. */
    nudge(rad) {
      if (!Number.isFinite(rad) || !rad || !FREE.on) return;
      state.turn = null;
      state.debt += rad;
    },
    /* Удержание клавиши поворота: dir -1/0/+1 каждый кадр (main.js). Первое
       нажатие — шаг кнопки; держат дольше FREE.holdAfter — вращение. */
    hold(dir) {
      const d = Math.sign(dir) || 0;
      if (d !== state.hold) { state.held = 0; if (d) this.rotate(d); }
      state.hold = d;
    },
    /* Живой поворот двумя пальцами: мир идёт за пальцами. Свободный —
       остаётся там, где отпустили; прежний — встаёт на ближайший ракурс. */
    twist(offset) {
      if (offset === null) {
        if (!state.twist) return;
        const live = state.yaw;
        state.step = Math.round((live - state.base) / mode.turnStep);
        state.twist = null;
        if (FREE.on) { state.turn = null; return; }
        state.turn = { from: live, to: yawOfStep(state.step), t: 0 };
        return;
      }
      if (!state.twist) state.twist = { from: state.yaw };
      state.turn = null;
      state.yaw = state.twist.from + offset;
    },
    zoomBy(delta) { state.zoomGoal = M.clamp(state.zoomGoal + delta, ZOOM_MIN, ZOOM_MAX); },
    zoomTo(z, snap = false) {
      state.zoomGoal = M.clamp(z, ZOOM_MIN, ZOOM_MAX);
      if (snap) state.zoom = state.zoomGoal;
    },
    /* Стандартный ракурс и общий план — одной кнопкой: к ближайшему
       обороту стандартного угла (не крутить мир лишние полкруга). */
    reset() {
      const nearest = Math.round((state.yaw - state.base) / (Math.PI * 2)) * Math.PI * 2;
      state.base += nearest;
      state.step = 0;
      state.twist = null;
      state.spin = 0;
      state.debt = 0;
      startTurn(yawOfStep(0));
      state.zoomGoal = ZOOM_START;
    },
    /* Поставить ракурс сразу, без перехода: для съёмки и проверок. yaw —
       свободный угол в градусах от стандартного (вместо step). */
    set({ step, zoom, yaw } = {}) {
      if (Number.isFinite(step)) { state.step = step; state.yaw = yawOfStep(step); state.turn = null; state.twist = null; state.spin = 0; state.debt = 0; }
      if (Number.isFinite(yaw)) { state.yaw = state.base + yaw * DEG; state.step = nearestStep(); state.turn = null; state.twist = null; state.spin = 0; state.debt = 0; }
      if (Number.isFinite(zoom)) { state.zoomGoal = M.clamp(zoom, ZOOM_MIN, ZOOM_MAX); state.zoom = state.zoomGoal; }
      state.lastYaw = state.yaw;
    },
    /* Вид: 'uo' — изометрия, 'bg3' — перспектива (кнопка «3D»). Поворот и
       приближение сохраняются. */
    setMode(name) {
      if (!MODES[name] || name === state.name) return state.name;
      const keep = mode.portraitTiles ? { portraitTiles: mode.portraitTiles } : {};
      mode = { ...MODES[name], ...keep };
      state.name = name;
      return name;
    },
    punchAt(x, z) { state.punch = { x, z, t0: state.clock }; },
    /* Отдача (08.12, «удара не чувствуется»): короткая встряска точки взгляда,
       сила в клетках, затухает за ~0,25 с. Сильнее уже идущей — заменяет. */
    tryahnut(sila = 0.08) { if (!state.tryaska || sila > state.tryaska.sila * (1 - (state.clock - state.tryaska.t0) / 0.25)) state.tryaska = { sila, t0: state.clock }; },

    /*
     * hero — точка в клетках (x, z). snap — поставить, а не довести: для
     * съёмки камера ставится, иначе первый кадр ловит её на полпути.
     */
    update(hero, dt, viewport, snap = false, bounds = null) {
      state.clock += dt;
      /* Удержание [ ]: шаг кнопки, потом — вращение с разгоном; отпустили —
         скорость гаснет тем же затуханием (без защёлки на ракурс). */
      if (state.hold) state.held += dt;
      const want = state.hold && state.held > FREE.holdAfter && FREE.on ? state.hold * FREE.rate : 0;
      /* Шаг кнопки переходит во вращение на ходу: скорость берётся у шага
         (state.vel — прошлый кадр), иначе на стыке мир спотыкался бы. */
      if (state.turn && want) { state.turn = null; state.spin = state.vel || 0; }
      state.spin = snap ? want : M.damp(state.spin, want, FREE.accel, dt);
      if (Math.abs(state.spin) > 1e-4) {
        if (!state.turn) { state.yaw += state.spin * dt; state.step = nearestStep(); }
      } else state.spin = 0;
      if (state.debt) {
        let take = snap ? state.debt : state.debt * (1 - Math.exp(-FREE.padSmooth * dt));
        if (Math.abs(state.debt - take) < 1e-5) take = state.debt;
        state.debt -= take;
        /* Кнопка поворота перебила жест — долг сгорает вместе с ним. */
        if (!state.turn) { state.yaw += take; state.step = nearestStep(); }
      }
      if (state.turn) {
        state.turn.t += dt;
        const k = snap ? 1 : Math.min(1, state.turn.t / TURN_TIME);
        state.yaw = M.lerp(state.turn.from, state.turn.to, easeInOut(k));
        if (k >= 1) state.turn = null;
      }
      state.zoom = snap ? state.zoomGoal : M.damp(state.zoom, state.zoomGoal, 12, dt);
      state.vel = dt > 0 && Number.isFinite(state.lastYaw) ? (state.yaw - state.lastYaw) / dt : 0;
      state.lastYaw = state.yaw;

      /* Наезд: приближение и сдвиг точки взгляда к месту события. */
      let punchK = 0, punchFocus = null;
      if (state.punch) {
        const t = state.clock - state.punch.t0;
        punchK = punchCurve(t);
        if (t > PUNCH_LENGTH) state.punch = null;
        else punchFocus = [state.punch.x, state.punch.z];
      }

      const lead = mode.lead || 0;
      let tx = hero[0] - Math.sin(state.yaw) * lead, tz = hero[1] - Math.cos(state.yaw) * lead;
      if (punchFocus) {
        tx = M.lerp(tx, punchFocus[0], punchK * PUNCH.pull);
        tz = M.lerp(tz, punchFocus[1], punchK * PUNCH.pull);
      }
      if (state.tryaska) {
        const t = state.clock - state.tryaska.t0;
        if (t > 0.25) state.tryaska = null;
        else {
          const a = state.tryaska.sila * (1 - t / 0.25);
          tx += Math.sin(t * 95) * a;
          tz += Math.cos(t * 71) * a;
        }
      }
      /*
       * ОБЩИЙ ПЛАН (bounds.obzor — «Лаборатория», химия 06.10): кадр
       * держит не героя, а прямоугольник [x0, z0, x1, z1] целиком, всегда.
       * Масштаб подбирается под этот прямоугольник при любом повороте;
       * «+»/«−» приближают и отдаляют от него (зум 0 — ровно влез).
       */
      const obzor = bounds && bounds.obzor && mode.ortho ? bounds.obzor : null;
      if (obzor) {
        tx = (obzor.rect[0] + obzor.rect[2]) / 2;
        tz = (obzor.rect[1] + obzor.rect[3]) / 2;
      }
      /*
       * ЗАСТАВКА ЗА МЕНЮ (bounds.zastavka, kamera/zastavka.js): точка
       * взгляда идёт по маршруту деревни, а не за героем; мир чуть
       * поворачивается, пока человек сам камеру не крутит. План — свой.
       */
      const zast = bounds && bounds.zastavka && mode.ortho && !obzor ? bounds.zastavka : null;
      if (zast) {
        /* Поворот заставки — свой: кончилась — ракурс тот, что был до неё,
           игра начинается со своего угла, а не с того, где застал выбор. */
        if (state.zastYaw === undefined || state.zastYaw === null) state.zastYaw = state.yaw;
        if (!state.turn && !state.twist && !state.hold) { state.yaw += (zast.povorot || 0) * dt; state.step = nearestStep(); }
        [tx, tz] = zast.focus;
      } else if (state.zastYaw !== undefined && state.zastYaw !== null) {
        state.yaw = state.zastYaw;
        state.lastYaw = state.yaw;
        state.step = nearestStep();
        state.zastYaw = null;
      }
      /* Карта, а не пустота за ней (bounds — размер этажа в клетках). */
      let introK = 0, introZoom = state.zoom, obletK = 0;
      if (bounds && mode.ortho && !obzor) {
        const z0 = M.clamp((zast ? zast.zoom : state.zoom) + punchK * PUNCH.zoom, ZOOM_MIN, ZOOM_MAX + 0.15);
        const ppu = zoomScale(viewport, z0, mode);
        [tx, tz] = frameFocus([tx, tz], zast ? zast.focus : hero, state.yaw, mode.pitch, viewport.cssWidth / ppu / 2, viewport.cssHeight / ppu / 2, bounds);
        /*
         * Первый кадр (bounds.intro, igra.js): герой и цель подсказки
         * вместе. Вес k — от igra.js: 1, пока игрок не сдвинулся, к нулю за
         * INTRO.ease после первого шага. Смесь точки взгляда и плана, а не
         * переключение: иначе потолок отставания (clampLag) рванул бы кадр.
         */
        const intro = zast ? null : bounds.intro;
        if (INTRO.on && intro && intro.k > 0 && intro.target) {
          const f = introFrame({ hero, target: intro.target, yaw: state.yaw, pitch: mode.pitch, viewport, mode, zoom: state.zoom, bounds, avoid: intro.avoid });
          introK = M.clamp(intro.k, 0, 1);
          introZoom = f.zoom;
          tx = M.lerp(tx, f.focus[0], introK);
          tz = M.lerp(tz, f.focus[1], introK);
        }
        /*
         * Взгляд на цель (bounds.glance, igra.js): короткий проезд к цели
         * подсказки и обратно, вес g — кривая glanceCurve. Кадр сдвигается
         * ровно настолько, чтобы цель легла внутрь с запасом.
         */
        const glance = zast ? null : bounds.glance;
        if (glance && glance.g > 0 && glance.target) {
          const f = glanceFrame({ from: [tx, tz], target: glance.target, yaw: state.yaw, pitch: mode.pitch, viewport, mode, zoom: M.lerp(state.zoom, introZoom, introK), avoid: glance.avoid });
          tx = M.lerp(tx, f[0], glance.g);
          tz = M.lerp(tz, f[1], glance.g);
        }
        /*
         * Облёт к цели при входе (bounds.oblet, kamera/oblet.js): точка
         * взгляда уезжает на цель (кадр в пределах карты), план чуть
         * отъезжает (OBLET.zoom); вес g — кривая obletCurve.
         */
        const oblet = zast ? null : bounds.oblet;
        if (oblet && oblet.g > 0 && oblet.target) {
          obletK = M.clamp(oblet.g, 0, 1);
          const zo = M.lerp(M.lerp(state.zoom, introZoom, introK), OBLET.zoom, obletK);
          const ppuO = zoomScale(viewport, zo, mode);
          const f = frameFocus(oblet.target, oblet.target, state.yaw, mode.pitch, viewport.cssWidth / ppuO / 2, viewport.cssHeight / ppuO / 2, bounds);
          tx = M.lerp(tx, f[0], obletK);
          tz = M.lerp(tz, f[1], obletK);
        }
      }
      const target = [tx, 0.55, tz];
      if (!state.focus || snap) state.focus = target.slice();
      else {
        for (let i = 0; i < 3; i += 1) state.focus[i] = M.damp(state.focus[i], target[i], 9, dt);
        state.focus = clampLag(state.focus, target, 1.2);
      }
      const zoom = zast ? M.clamp(zast.zoom, ZOOM_MIN, ZOOM_MAX)
        : M.clamp(M.lerp(M.lerp(state.zoom, introZoom, introK), OBLET.zoom, obletK) + punchK * PUNCH.zoom, ZOOM_MIN, ZOOM_MAX + 0.15);
      const pitch = mode.pitch;
      const dir = [Math.sin(state.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(state.yaw) * Math.cos(pitch)];
      const aspect = viewport.width / viewport.height;
      const focus = state.focus;
      let proj, eye, pointScale = 0, fogRange, tilesAcross, ortho = mode.ortho, pxPerUnit;

      if (mode.ortho) {
        pxPerUnit = obzor ? obzorPpu(obzor, state.yaw, mode.pitch, viewport) * Math.pow(2, zoom) : zoomScale(viewport, zoom, mode);
        const halfW = viewport.cssWidth / pxPerUnit / 2;
        const halfH = viewport.cssHeight / pxPerUnit / 2;
        tilesAcross = halfW * 2;
        fogRange = [Math.max(halfW, halfH) * 1.15, Math.max(halfW, halfH) * 2.2];
        /*
         * Лёгкая перспектива на крупном плане (за флагом ?persp=1): угол
         * растёт только в последней трети приближения, а масштаб в точке
         * взгляда остаётся тем же — переход не дёргает кадр.
         */
        const blend = state.persp * M.clamp((zoom - 0.6) / 0.4, 0, 1);
        if (blend > 0.01) {
          const fov = blend * 28 * DEG;
          const dist = halfH / Math.tan(fov / 2);
          proj = M.perspective(fov, aspect, Math.max(0.2, dist - 60), dist + 90);
          eye = focus.map((v, i) => v + dir[i] * dist);
          ortho = false;
        } else {
          proj = M.ortho(halfW, halfH, 1, 200);
          eye = focus.map((v, i) => v + dir[i] * 80);
          pointScale = 1 / (halfH * 2);
        }
      } else {
        const distance = mode.distance * Math.pow(0.55, zoom) * (aspect < 1 ? 1.15 : 1);
        const vfov = aspect >= 1 ? mode.fov : 2 * Math.atan(Math.tan(mode.fov / 2) / aspect);
        proj = M.perspective(vfov, aspect, 0.3, 120);
        eye = focus.map((v, i) => v + dir[i] * distance);
        tilesAcross = 2 * distance * Math.tan(vfov / 2) * aspect;
        pxPerUnit = viewport.cssWidth / tilesAcross;
        fogRange = [distance * 0.95, distance * 1.9];
      }
      const view = M.lookAt(eye, focus);
      const viewProj = M.multiply(proj, view);

      return {
        view, proj, viewProj, eye, focus: focus.slice(), ortho, viewDir: dir, pointScale,
        fogRange, cut: cutSpec(hero, state.yaw, pitch), yaw: state.yaw, pitch, tilesAcross, pxPerUnit,
        zoom, step: state.step, punch: punchK,
        cssWidth: viewport.cssWidth, cssHeight: viewport.cssHeight,
      };
    },
  };
}

/*
 * Точек на клетку, при которых прямоугольник общего плана (obzor.rect, в
 * клетках; obzor.h — высота предметов над полом) влезает в кадр целиком
 * при этом повороте и наклоне: углы проецируются на оси экрана. Сверху
 * и снизу — поля (obzor.verh, obzor.niz, в точках): пульт и подписи.
 */
export function obzorPpu(obzor, yaw, pitch, viewport) {
  const [x0, z0, x1, z1] = obzor.rect;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const right = [Math.cos(yaw), -Math.sin(yaw)];
  const up = [-Math.sin(yaw), -Math.cos(yaw)];
  let w = 0, hUp = 0, hDown = 0;
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
    const dx = x - cx, dz = z - cz;
    w = Math.max(w, Math.abs(dx * right[0] + dz * right[1]));
    const v = (dx * up[0] + dz * up[1]) * Math.sin(pitch);
    hUp = Math.max(hUp, v + (obzor.h || 0) * Math.cos(pitch));
    hDown = Math.max(hDown, -v);
  }
  const verh = obzor.verh || 0, niz = obzor.niz || 0;
  const poShirine = viewport.cssWidth / (2 * w);
  /* Центр кадра — центр прямоугольника, поэтому половина высоты экрана
     минус поле должна вместить большую из двух половин. */
  const poVysote = Math.min((viewport.cssHeight / 2 - verh) / hUp, (viewport.cssHeight / 2 - niz) / hDown);
  return Math.max(4, Math.min(poShirine, poVysote));
}

