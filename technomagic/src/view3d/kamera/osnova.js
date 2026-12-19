/*
 * Камера: общие числа и масштаб — пределы приближения (ZOOM_MIN/MAX),
 * режимы uo и bg3 (MODES), свободный поворот (FREE), плавность поворота,
 * точек на клетку (zoomScale) и наезд по событию (PUNCH).
 * Часть src/view3d/camera.js (разрезан 06.10); снаружи — через camera.js.
 */

import * as M from '../math.js';

export const DEG = Math.PI / 180;

/* Нижняя граница приближения: чуть дальше общего плана — мир большой,
   и иногда нужно окинуть взглядом соседний двор. Верхняя (1) — крупный. */
export const ZOOM_MIN = -0.35;
export const ZOOM_MAX = 1;
/* С чего начинается кадр (Сергей 08.12: «игрушечно и скупо» — люди палочками в
   20 точек): 0,35 — герой примерно в полтора раза крупнее прежнего общего плана
   (0). Колесом можно отъехать до ZOOM_MIN, как раньше. */
export const ZOOM_START = 0.35;

export const MODES = {
  uo: { ortho: true, yaw: 45 * DEG, pitch: 30 * DEG, turnStep: 90 * DEG, closeTiles: 6.5 },
  bg3: { ortho: false, yaw: -28 * DEG, pitch: 55 * DEG, fov: 35 * DEG, distance: 12, turnStep: 45 * DEG, lead: 0.5 },
};

/*
 * СВОБОДНЫЙ ПОВОРОТ (06.10). Числа — в одном месте, проверка —
 * pilot-vid/test-kamera.mjs, раздел 3:
 *   button — шаг кнопки ⟲ ⟳ и короткого нажатия [ ];
 *   rate   — скорость при удержании [ ] (рад/с), разгон и торможение —
 *            затуханием скорости (accel, 1/с), без рывка с места;
 *   holdAfter — через сколько секунд удержания шаг переходит в вращение;
 *   drag   — радиан на точку перетаскивания правой кнопкой (≈ 0,34°:
 *            полэкрана компьютера — пол-оборота);
 *   wheel  — радиан на точку Shift + колеса мыши (до 06.10 — и тачпада);
 *   padSmooth — как быстро камера отдаёт поворот тачпада (1/с, camera
 *            .nudge): 14 — 90% за 0,16 с. Усиление тачпада — в
 *            view3d/koleso.js (KOLESO.padSpin), там же ось жеста и хвост.
 * FREE.on = false — поломка для проверок: прежние шаги по 90° и защёлка
 * на ближайший ракурс после пальцев; раздел 3 обязан покраснеть.
 */
export const FREE = { on: true, button: 45 * DEG, rate: 110 * DEG, accel: 9, holdAfter: 0.3, drag: 0.006, wheel: 0.0045, padSmooth: 14 };

/* Плавный поворот: разгон и торможение, а не экспонента. Экспонента
   дёргает в начале — кадр прыгает на треть угла за первый же кадр. */
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const TURN_TIME = 0.42;

export function clampLag(current, desired, maxLag) {
  const d = Math.hypot(current[0] - desired[0], current[1] - desired[1], current[2] - desired[2]);
  if (d <= maxLag || d < 1e-9) return current;
  const s = maxLag / d;
  return current.map((v, i) => desired[i] + (v - desired[i]) * s);
}

/*
 * Точек на клетку для общего плана и для крупного. Общий — от короткой
 * стороны экрана, как в пилоте: на телефоне клетка не становится
 * горошиной. Крупный — ~6,5 клетки по ширине, но не меньше чем вдвое
 * ближе общего: на узком телефоне иначе «крупный» почти не отличался бы.
 */
export function zoomScale(viewport, zoom, mode = MODES.uo) {
  /*
   * Зум страницы (Ctrl/Cmd +/−) не трогает зум игры (отзыв Сергея 04.10,
   * п.8). Браузер при зуме страницы уменьшает размер холста в CSS-точках и
   * поднимает devicePixelRatio; zoomK — во сколько раз страница сейчас
   * крупнее, чем при загрузке (vvod.js, pageZoom). Счёт ниже идёт в
   * «точках при загрузке» (CSS × zoomK) — они от зума страницы не зависят,
   * — а ответ переводится обратно в CSS. Без поправки клетка была
   * 36–64 CSS-точки, то есть при зуме страницы 150% на большом экране мир
   * вырастал вместе с кнопками. zoomK = 1 — прежний счёт, байт в байт.
   */
  const k = viewport.zoomK > 0 ? viewport.zoomK : 1;
  const cssWidth = viewport.cssWidth * k, cssHeight = viewport.cssHeight * k;
  const short = Math.min(cssWidth, cssHeight);
  /*
   * portraitTiles (игра, igra.js; пилот — без него): на телефоне стоя
   * общий план считается от ширины — столько клеток поперёк. От короткой
   * стороны выходило 31 точка на клетку, упиралось в нижний порог 36, и
   * маг был 47–53 точки ростом при метках в 7–8 (приёмка Глаз 03.10).
   */
  const portrait = mode.portraitTiles && cssHeight > cssWidth * 1.15;
  const overview = portrait ? M.clamp(cssWidth / mode.portraitTiles, 36, 64) : M.clamp(short / 12.5, 36, 64);
  const close = Math.max(cssWidth / (mode.closeTiles || 6.5), overview * 2);
  return overview * Math.pow(close / overview, zoom) / k;
}

/*
 * Наезд по событию (за флагом ?punch=1): мир изменился — камера на миг
 * подъезжает к месту и возвращается. Кривая — подъезд, задержка, отъезд.
 */
export const PUNCH = { in: 0.32, hold: 0.55, out: 0.5, zoom: 0.55, pull: 0.45 };
export function punchCurve(t) {
  if (t < 0) return 0;
  if (t < PUNCH.in) return easeInOut(t / PUNCH.in);
  if (t < PUNCH.in + PUNCH.hold) return 1;
  const u = (t - PUNCH.in - PUNCH.hold) / PUNCH.out;
  return u >= 1 ? 0 : 1 - easeInOut(u);
}
export const PUNCH_LENGTH = PUNCH.in + PUNCH.hold + PUNCH.out;
