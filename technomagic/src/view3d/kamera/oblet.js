/*
 * Камера: ОБЛЁТ К ЦЕЛИ ПРИ ВХОДЕ (деревня v2, шлифовка к показу 13.10, п.1
 * «старт не скучный»). Без DOM: состояние и кривая — здесь, кадр строит
 * createCamera (kamera/sozdat.js, bounds.oblet), включает и пропускает
 * изометрия игры (igra/kadr.js).
 *
 * Зачем: подсказка-обзор деревни («БАШНЯ ПОДСТАНЦИИ…», src/derevnya/
 * zamki.js) жила 8 с, но в браузере башни видно не было: первый кадр
 * (kadr.js, introFrame) ищет план, где герой и цель вместе, а от причала
 * до башни 60 клеток — ни один план до ZOOM_MIN их не вмещает, introFrame
 * отдаёт fits: false и кадр остаётся на герое. Облёт не вмещает, а ВЕЗЁТ:
 * камера плавно уходит к цели, стоит на ней и возвращается к герою.
 *
 *   ВКЛЮЧАЕТ  подсказка мира с флагом oblet (hint.oblet, hint.target), мир
 *             идёт (state 'play', world.time > 0) — раз на мир.
 *   ДЛИНА     OBLET.out + hold + back = 3.3 с по часам мира (пауза его
 *             останавливает, как и мир).
 *   ПРОПУСК   любое нажатие (клавиша, касание, щелчок — igra/kadr.js) или
 *             шаг героя дальше OBLET.moved клетки: вес гаснет за OBLET.cut
 *             секунды, кадр возвращается к герою без рывка.
 *   ПОСЛЕ     вес 0 — обычное слежение за героем.
 *
 * Проверка — tests/derevnya2-start.mjs (начинается, ≤ 4 с, пропускается
 * вводом, после — на герое; контроль OBLET.on = false — башни в кадре нет).
 */

import { easeInOut } from './osnova.js';

export const OBLET = { on: true, out: 1.1, hold: 1.2, back: 1.0, cut: 0.35, zoom: -0.3, moved: 0.5 };
export const OBLET_LENGTH = OBLET.out + OBLET.hold + OBLET.back;

/* Вес облёта по времени: 0 → 1 (туда), 1 (стоит), 1 → 0 (назад). */
export function obletCurve(t) {
  if (t <= 0 || t >= OBLET_LENGTH) return 0;
  if (t < OBLET.out) return easeInOut(t / OBLET.out);
  if (t < OBLET.out + OBLET.hold) return 1;
  return 1 - easeInOut((t - OBLET.out - OBLET.hold) / OBLET.back);
}

export function sozdatOblet() {
  return { world: null, t0: null, target: null, cut: null, done: false, home: null };
}

/*
 * Шаг облёта по миру. T — точек мира в клетке. Ответ: { target (клетки),
 * g (вес 0..1), t (с от начала) } или null — облёта нет.
 */
export function obletShag(o, world, T) {
  const p = world.player;
  if (world !== o.world) Object.assign(o, sozdatOblet(), { world, home: [p.x, p.y] });
  if (!OBLET.on || o.done) return null;
  const hint = world.hint;
  if (o.t0 === null) {
    /* Этаж может заказать облёт сам (level.obletNa, клетка): «Комната» везёт
       кадр к сторожке, а подсказка остаётся на свече — прицел первого ПУСКА
       не уводится (разбор Fable 27.11, п.4). */
    const na = world.level && world.level.obletNa;
    const cel = hint && hint.oblet && hint.target ? [hint.target.x / T, hint.target.y / T] : na ? [na[0] + 0.5, na[1] + 0.5] : null;
    if (!(cel && world.state === 'play' && world.time > 0)) return null;
    o.t0 = world.time;
    /* Облёт с моста (src/hab/prolog.js, mostObzor): герой идёт — не пропуск. */
    o.neRezat = Boolean(hint && hint.obletNeRezat);
    o.target = cel;
    o.home = [p.x, p.y];
  }
  const t = world.time - o.t0;
  if (!o.cut && !o.neRezat && Math.hypot(p.x - o.home[0], p.y - o.home[1]) > OBLET.moved * T) obletPropusk(o);
  let g = obletCurve(t);
  if (o.cut) g = Math.min(g, o.cut.g * Math.max(0, 1 - (world.time - o.cut.at) / OBLET.cut));
  if (t >= OBLET_LENGTH || (o.cut && g <= 0) || world.state !== 'play') {
    o.done = true;
    return null;
  }
  return { target: o.target, g, t };
}

/* Пропуск: вес гаснет за OBLET.cut с от нынешнего. До начала и после — ничего. */
export function obletPropusk(o) {
  if (o.t0 === null || o.done || o.cut || !o.world) return false;
  const now = o.world.time;
  o.cut = { g: obletCurve(now - o.t0), at: now };
  /* Нажатие возвращает управление: стоп героя на облёт снят (prolog.js). */
  if (o.world.prolog) o.world.prolog.stoyatDo = 0;
  return true;
}
