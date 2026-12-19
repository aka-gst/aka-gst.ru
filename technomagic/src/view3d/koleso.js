/*
 * КОЛЕСО И ТАЧПАД — что значит событие 'wheel' для камеры (06.10).
 *
 * Отзыв Сергея 06.10, 05:18, «Крыша» на Маке с тачпадом (дословно —
 * docs/ОТЗЫВ-СЕРГЕЯ-2026-10-04.md, часть 7): камера «слишком резкая,
 * крутится очень по-странному». До этой правки обработчик
 * (view3d/igra/upravlenie.js) на КАЖДОМ событии решал заново, крутить
 * или приближать — по тому, какая дельта больше в этом событии:
 *
 *   — два пальца по диагонали дают и deltaX, и deltaY, перевес скачет
 *     от события к событию, и посреди одного жеста камера то крутилась,
 *     то наезжала («по-странному»);
 *   — отпустил пальцы — macOS ещё полсекунды шлёт хвост инерции, и мир
 *     докручивался сам, почти на столько же, сколько за жест;
 *   — FREE.wheel (0,0045 рад на точку) мерили по мыши: тачпад Мака на
 *     обычном свайпе отдаёт сотни точек — полоборота за движение пальцев.
 *
 * Теперь:
 *
 *   МЫШЬ (крупные щелчки, deltaMode 1/2 или ±100/120 без deltaX) —
 *     ровно как было, байт в байт: Shift + колесо — поворот, колесо —
 *     приближение (сверка с прежней формулой — tests/koleso.mjs).
 *   ТАЧПАД (мелкие дельты, дробные, есть deltaX, wheelDeltaY = −3·deltaY):
 *     жест — события без паузы дольше KOLESO.gap мс;
 *     ось решается ОДИН раз на жест, по первым KOLESO.lockPx точкам, и
 *       держится до конца жеста;
 *     поворот слабее (KOLESO.padSpin против FREE.wheel) и идёт в камеру
 *       не сразу, а долгом, который она гасит плавно (camera.nudge);
 *     хвост инерции гасится: убывающие дельты придерживаются; если они
 *       KOLESO.tailRun событий подряд не растут и упали ниже
 *       KOLESO.tailDrop от пика — это уже не пальцы, придержанное
 *       выбрасывается; выросли — пальцы, придержанное отдаётся (задержка
 *       на 1–8 событий, 16–130 мс, только пока дельты убывают). Жест после паузы, начатый сразу с
 *       крупной дельты и дальше убывающий, — тоже хвост;
 *     приближение — мельче шаг (KOLESO.padZoom), плавность даёт камера.
 *
 * Модуль чистый (ни DOM, ни камеры): ему дают событие, он отвечает, что
 * сделать. Проверка — tests/koleso.mjs, синтетические жесты как от
 * тачпада Мака. ПОЛОМКА: KOLESO.on = false — прежний обработчик целиком
 * (legacyWheel), проверки тачпада обязаны покраснеть; KOLESO.mouse =
 * false — мышь тоже тачпад, сверка мыши с прежней формулой обязана
 * разойтись.
 */

import { FREE } from './kamera/osnova.js';

export const KOLESO = {
  on: true,
  mouse: true,     /* поломка: false — мышь тоже считается тачпадом */
  gap: 150,        /* мс без событий — жест кончился */
  lockPx: 6,       /* сколько точек набрать, прежде чем выбрать ось */
  bias: 1,         /* поворот, если |x| больше |y| во столько раз */
  padSpin: 0.0025, /* рад на точку тачпада (мышь — FREE.wheel, 0,0045) */
  padZoom: 0.0012, /* приближения на точку тачпада (мышь — 0,0022) */
  padZoomMax: 0.08,
  maxStep: 40,     /* точек за одно событие — срез ускорения macOS */
  holdDrop: 0.85,  /* убывает ниже этой доли пика — придержать */
  tailRun: 8,      /* событий подряд без роста (≈ 0,13 с)… */
  tailDrop: 0.55,  /* …и ниже этой доли пика — хвост инерции */
  bigStart: 12,    /* жест, начатый с такой дельты, подозревается в хвосте */
  /* Знак приближения (отзыв 22.10, п.34: «инвертировать зум»): +1 —
     колесо и два пальца «от себя» на Маке (естественная прокрутка, deltaY
     > 0) приближают, как в BG3; −1 — как было до 22.10 (поломка проверки
     tests/kamera-mak.mjs). */
  zoomZnak: 1,
};

const MOUSE_ZOOM = 0.0022;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/* Прежний обработчик, слово в слово (до 06.10): и мышь сейчас, и
   отрицательный контроль для тачпада. */
export function legacyWheel(event) {
  const sideways = event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX;
  if (Math.abs(sideways) > Math.abs(event.shiftKey ? 0 : event.deltaY)) {
    return { spin: -sideways * FREE.wheel, zoom: 0, smooth: false, device: 'mouse' };
  }
  return { spin: 0, zoom: clamp(KOLESO.zoomZnak * event.deltaY * MOUSE_ZOOM, -0.25, 0.25), smooth: false, device: 'mouse' };
}

/* Похоже ли одно событие на тачпад. Мышь: строки/страницы (Firefox) или
   щелчок, кратный 120 в wheelDeltaY (Chrome, Safari). Тачпад: есть
   deltaX без Shift, дробная или мелкая дельта, wheelDeltaY = −3·deltaY. */
export function looksLikePad(event) {
  if (!KOLESO.mouse) return true;
  if (event.deltaMode) return false;
  if (event.deltaX && !event.shiftKey) return true;
  /* Shift + колесо мыши браузер Мака отдаёт уже как deltaX. */
  const horiz = !event.deltaY && event.shiftKey;
  const dy = (horiz ? event.deltaX : event.deltaY) || 0;
  const wd = horiz ? event.wheelDeltaX : event.wheelDeltaY;
  if (Number.isFinite(wd) && wd !== 0) {
    if (wd % 120 === 0 && Math.abs(dy) >= 4) return false;
    if (Math.abs(wd + 3 * dy) < 1) return true;
  }
  if (!Number.isInteger(dy)) return true;
  return Math.abs(dy) < 50;
}

/*
 * createWheel() → feed(event) → { spin, zoom, smooth, device };
 * settle(now) — то же для придержанного, когда жест кончился.
 * spin — радианы (smooth: true — отдать камере долгом, плавно); zoom —
 * приращение приближения. event — как у браузера: deltaX, deltaY,
 * deltaMode, shiftKey, wheelDeltaY, timeStamp (мс).
 */
export function createWheel() {
  let g = null;
  let last = -Infinity;

  function startGesture(event) {
    g = { pad: looksLikePad(event), axis: null, pendX: 0, pendY: 0, peak: 0, prev: null, run: 0, tail: false, hold: false };
  }

  function padOut(dx, dy) {
    if (g.axis === 'spin') return { spin: -dx * KOLESO.padSpin, zoom: 0, smooth: true, device: 'pad' };
    return { spin: 0, zoom: clamp(KOLESO.zoomZnak * dy * KOLESO.padZoom, -KOLESO.padZoomMax, KOLESO.padZoomMax), smooth: true, device: 'pad' };
  }

  function feed(event) {
    if (!KOLESO.on) return legacyWheel(event);
    const t = Number.isFinite(event.timeStamp) ? event.timeStamp : 0;
    const fresh = !g || t - last > KOLESO.gap;
    last = t;
    if (fresh) startGesture(event);
    else if (!g.pad && looksLikePad(event)) g.pad = true;
    if (!g.pad) return legacyWheel(event);

    /* Shift + вертикаль на тачпаде — тоже поворот (как у мыши). */
    const rawX = event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX;
    const rawY = event.shiftKey ? 0 : event.deltaY;
    const dx = clamp(rawX || 0, -KOLESO.maxStep, KOLESO.maxStep);
    const dy = clamp(rawY || 0, -KOLESO.maxStep, KOLESO.maxStep);
    const mag = Math.hypot(dx, dy);

    /* Хвост инерции. Пальцы дают неровные дельты, инерция — гладко
       убывающие, подряд и до нуля. Пока дельты убывают ниже holdDrop от
       пика (или жест начат сразу крупно — пачка инерции после паузы),
       они придерживаются; снова выросли — это пальцы, придержанное
       отдаётся; убывают tailRun событий подряд и ниже tailDrop от пика —
       хвост: придержанное и всё дальнейшее в этом жесте выбрасывается. */
    const declining = g.prev !== null && mag <= g.prev + 1e-6;
    if (g.prev !== null) {
      if (declining) g.run += 1;
      else {
        g.run = 0;
        /* Инерция не растёт никогда: рост — снова пальцы. */
        if (g.tail && mag > g.prev + 1) { g.tail = false; g.peak = 0; }
      }
    }
    g.prev = mag;
    g.peak = Math.max(g.peak, mag);
    const quiet = { spin: 0, zoom: 0, smooth: true, device: 'pad' };
    if (!g.tail && g.run >= KOLESO.tailRun && mag < g.peak * KOLESO.tailDrop) g.tail = true;
    if (g.tail) { g.pendX = 0; g.pendY = 0; g.hold = false; return { ...quiet, tail: true }; }
    g.hold = (fresh && mag >= KOLESO.bigStart) || (declining && (g.hold || mag < g.peak * KOLESO.holdDrop));

    g.pendX += dx;
    g.pendY += dy;
    if (g.hold) return quiet;
    if (!g.axis) {
      if (Math.hypot(g.pendX, g.pendY) < KOLESO.lockPx) return quiet;
      g.axis = Math.abs(g.pendX) > KOLESO.bias * Math.abs(g.pendY) ? 'spin' : 'zoom';
    }
    const out = padOut(g.pendX, g.pendY);
    g.pendX = 0;
    g.pendY = 0;
    return out;
  }

  /*
   * Жест кончился (тишина дольше KOLESO.gap), а придержанное так и не
   * стало хвостом: это пальцы остановились сами — отдать. Инерция бы
   * продолжала убывать и дошла бы до хвоста. Зовётся по таймеру
   * (upravlenie.js) с текущим временем; null — отдавать нечего.
   */
  function settle(t = Infinity) {
    if (!g || !g.pad || g.tail || !g.hold || t - last <= KOLESO.gap) return null;
    g.hold = false;
    if (!g.axis) {
      if (Math.hypot(g.pendX, g.pendY) < KOLESO.lockPx) { g.pendX = 0; g.pendY = 0; return null; }
      g.axis = Math.abs(g.pendX) > KOLESO.bias * Math.abs(g.pendY) ? 'spin' : 'zoom';
    }
    const out = padOut(g.pendX, g.pendY);
    g.pendX = 0;
    g.pendY = 0;
    return out;
  }

  return { feed, settle, get gesture() { return g; } };
}
