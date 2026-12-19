/*
 * Изометрия игры, часть createIsoRenderer (installControls): камера —
 * кнопки, «3D», свободный поворот мышью, колесо и тачпад, кнопка КАМЕРА;
 * экран → мир (toWorld). Общее состояние — ctx (см. sozdat.js).
 * Часть src/view3d/igra.js (разрезан 06.10); снаружи — через igra.js.
 */

import { worldToScreen, FREE } from '../camera.js';
import { DRAG_PX } from '../../input.js';
import { pickWorld, browserOwns } from '../vvod.js';
import { createWheel, KOLESO } from '../koleso.js';
import { T } from './konstanty.js';

/* Какая кнопка мыши крутит камеру: правая — всегда, левая — с Option (⌥)
   (Мак, отзыв 22.10, п.36). KAMERA_MYSH.option = false — поломка проверки
   tests/kamera-mak.mjs: Option + левая снова стреляет, камера стоит. */
export const KAMERA_MYSH = { option: true };
export function kameraKnopka(event) {
  return event.button === 2 || (event.button === 0 && Boolean(event.altKey) && KAMERA_MYSH.option);
}

export function installControls(ctx) {
  const { intro, skipGlance, camera, options, surface, doc } = ctx;
  /* ---------------- камера: клавиши, колесо, кнопки ---------------- */

  function cameraAct(act) {
    /* Отдача выстрела (src/glavnoe/sobytiya.js): не ввод игрока — первый
       кадр и взгляд на цель не отменяет. */
    if (act && act.tryaska) { if (camera.tryahnut) camera.tryahnut(act.tryaska); return; }
    /* Кнопка камеры — тоже ввод: первый кадр и взгляд на цель уступают
       руке игрока («0» — стандартный вид, первый кадр и есть он). */
    if (act !== 'home') intro.cancel = true;
    skipGlance();
    if (act === 'home' && camera.state.name === 'bg3') setView3d(false);
    if (act === 'left') camera.rotate(-1);
    else if (act === 'right') camera.rotate(1);
    else if (act === 'in') camera.zoomBy(0.25);
    else if (act === 'out') camera.zoomBy(-0.25);
    else if (act === 'home') camera.reset();
    else if (act === '3d') setView3d(camera.state.name !== 'bg3');
  }

  /*
   * «3D» (отзыв 06.10, п.3.1: «может, 3D-режим отдельной кнопкой»):
   * перспектива BG3 тем же поворотом. Повторное нажатие или «0» — обратно
   * к изометрии UO. Кнопка горит, пока включено.
   */
  const button3d = options.buttons ? options.buttons.querySelector('[data-cam="3d"]') : null;
  function setView3d(on) {
    camera.setMode(on ? 'bg3' : 'uo');
    ctx.snapNext = true;
    if (button3d) { button3d.dataset.on = on ? '1' : '0'; button3d.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  }

  /*
   * Свободный поворот (отзыв 06.10, п.3.1). Правая кнопка мыши: тянешь —
   * мир крутится за мышью (FREE.drag радиан на точку); щелчок без
   * протяжки — бросок, как был (input.js откладывает его до отпускания и
   * отменяет, если тянули, — порог DRAG_PX там же). Тачпад: два пальца
   * вбок — поворот, вверх-вниз — приближение (ось — на весь жест,
   * view3d/koleso.js); щипок — зум страницы.
   * Shift + колесо мыши — тоже поворот.
   *
   * Мак (отзыв 22.10, п.36: «как крутить 3D-камеру с Мака — непонятно»):
   * на трекпаде правую кнопку зажать и вести неудобно, поэтому Option (⌥) +
   * перетаскивание левой — тот же поворот (alt — kameraKnopka ниже); клик
   * с Option не стреляет и не выбирает (input.js). Два пальца вбок — уже
   * поворот (koleso.js).
   */
  let drag = null;
  surface.addEventListener('mousedown', (event) => {
    if (!kameraKnopka(event)) return;
    /* Мир «берут рукой»: схватил пол ниже героя и повёл вправо — нижний
       край мира едет вправо (против часовой), выше героя — по часовой. */
    let sign = -1;
    const p = ctx.bakedFor && ctx.bakedFor.player;
    if (p && ctx.lastSpec) {
      const r = surface.getBoundingClientRect();
      const h = worldToScreen(ctx.lastSpec, [p.x / T, 0.8, p.y / T]);
      if (event.clientY - r.top < h.y) sign = 1;
    }
    drag = { x: event.clientX, moved: false, sign, knopka: event.button };
    if (event.button === 0) event.preventDefault();
  });
  window.addEventListener('mousemove', (event) => {
    if (!drag) return;
    const dx = event.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < DRAG_PX) return;
    if (!drag.moved) { drag.moved = true; intro.cancel = true; skipGlance(); }
    drag.x = event.clientX;
    camera.spin(drag.sign * dx * FREE.drag);
  });
  window.addEventListener('mouseup', (event) => { if (drag && event.button === drag.knopka) drag = null; });
  window.addEventListener('blur', () => { drag = null; camera.hold(0); });

  /* Колесо: тачпад шлёт мелкие доли, мышь — крупные щелчки. Что значит
     событие — решает view3d/koleso.js (отзыв 06.10, часть 7: на тачпаде
     ось держится весь жест, хвост инерции гасится, поворот плавный);
     мышь — как было. */
  const wheel = createWheel();
  let settleTimer = 0;
  const applyWheel = (act) => {
    if (!act) return;
    if (act.spin) {
      intro.cancel = true;
      if (act.smooth) camera.nudge(act.spin);
      else camera.spin(act.spin);
    }
    if (act.zoom) camera.zoomBy(act.zoom);
  };
  surface.addEventListener('wheel', (event) => {
    /* Колесо с Ctrl/Cmd и щипок тачпада — зум страницы, не камеры
       (отзыв 04.10, п.8; vvod.js, browserOwns). */
    if (browserOwns(event)) return;
    applyWheel(wheel.feed(event));
    /* Пальцы остановились без инерции — придержанное отдать (koleso.js). */
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => applyWheel(wheel.settle(performance.now())), KOLESO.gap + 30);
    event.preventDefault();
  }, { passive: false });

  /*
   * Кнопки камеры. Касание кнопки до холста не доходит (кнопка лежит
   * поверх), поэтому стики её не путают с ходьбой и прицелом. Жестов
   * двумя пальцами в игре нет нарочно: два пальца здесь — это ходьба и
   * прицел разом, и щипок от них не отличить.
   */
  /*
   * Одна кнопка КАМЕРА раскрывает пять (index.html, #camToggle): свёрнуты
   * с начала — пять квадратов в углу первым делом читались отладочной
   * панелью (приёмка Глаз 03.10). Клавиши камеры работают и при свёрнутой.
   */
  const toggle = doc.getElementById('camToggle');
  const setCamOpen = (open) => {
    if (!options.buttons) return;
    options.buttons.hidden = !open;
    if (toggle) {
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.dataset.open = open ? '1' : '0';
    }
  };
  if (options.buttons && toggle) {
    toggle.hidden = false;
    setCamOpen(false);
    toggle.addEventListener('click', (event) => {
      setCamOpen(options.buttons.hidden);
      event.currentTarget.blur();
    });
  }
  if (options.buttons) {
    if (!toggle) options.buttons.hidden = false;
    for (const button of options.buttons.querySelectorAll('[data-cam]')) {
      button.addEventListener('click', (event) => {
        cameraAct(button.dataset.cam);
        event.currentTarget.blur();
      });
    }
  }

  /* ---------------- экран → мир ---------------- */

  const yawNow = () => (ctx.lastSpec ? ctx.lastSpec.yaw : camera.state.yaw);

  function toWorld(x, y) {
    const hit = ctx.lastSpec && ctx.bakedFor ? pickWorld(ctx.lastSpec, ctx.bakedFor, x, y) : null;
    /* h — высота точки в ступенях (vvod.js, pickWorld): по ней снаряд
       летит в точку (src/mir/pricel.js). */
    if (hit) return { x: hit.x, y: hit.y, kind: hit.kind, h: hit.h, target: hit.target };
    const p = ctx.bakedFor ? ctx.bakedFor.player : { x: 0, y: 0 };
    return { x: p.x, y: p.y, kind: 'none' };
  }
  Object.assign(ctx, { cameraAct, setView3d, yawNow, toWorld });
}
