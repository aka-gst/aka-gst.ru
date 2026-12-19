/*
 * ТЕХНОМАГИЯ — отрисовка. Указатель подсказки, стрелка задания и виньетка — последний слой кадра.
 * Читает размеры экрана из общего объекта st (его создаёт createRenderer
 * в render.js), а состояние «где легла стрелка» и «что обходить» держит у
 * себя: фабрика createPodskazki(st).
 */

import { TILE_SIZE } from '../level.js';
import { hintPointer, worldToScreen } from '../ukazatel.js';
import { hexToRgba } from './osnova.js';

export function createPodskazki(st) {
  const { ctx } = st;

  /*
   * УКАЗАТЕЛЬ ПОДСКАЗКИ
   * =======================================================
   * Приёмка 03.10, пункт 1: на телефоне подсказка говорила «сожги
   * ворота», а ворота были за краем кадра. Подсказка ступени лежит в мире
   * (world.hint, src/lestnica.js) вместе с клеткой цели; здесь она
   * становится точкой на экране — где, решает src/ukazatel.js (там же и
   * проверки), отрисовка только рисует:
   *
   *   цель в кадре   — мягко дышащее кольцо на клетке цели;
   *   цель за кадром — стрелка у края, на луче от игрока к цели, острием
   *                    к ней, и не под кнопками (их прямоугольники отдаёт
   *                    main.js через setAvoid).
   *
   * Рисуется последней, поверх ночи и виньетки: указатель, который
   * темнеет вместе с миром, на телефоне при дневном свете не виден.
   */
  let avoidRects = [];

  function setAvoid(rects) { avoidRects = rects || []; }

  /* Где легла стрелка подсказки ступени в этом кадре: стрелка задания
     (drawQuestPin) обходит её, как кнопку, — иначе две ложились одна на
     другую (кадр 03.10, молот и лампа сторожки в одной стороне). */
  let hintArrow = null;

  function drawHintPointer(world, camX, camY, zoom) {
    hintArrow = null;
    const hint = world.hint;
    if (!hint || !hint.target || world.state !== 'play') return;
    const view = { w: st.viewW, h: st.viewH };
    const cam = { camX, camY, zoom };
    const at = hintPointer(view, worldToScreen(hint.target, cam, view), {
      anchor: worldToScreen(world.player, cam, view),
      avoid: avoidRects,
    });
    if (!at.onScreen) hintArrow = { x: at.x - 22, y: at.y - 22, w: 44, h: 44 };
    const breath = 0.5 + 0.5 * Math.sin(world.time * 4.2);

    ctx.save();
    if (at.onScreen) {
      const r = (TILE_SIZE * 0.72 + breath * 5) * zoom;
      ctx.lineWidth = 6;
      ctx.strokeStyle = `rgba(255,225,77,${0.12 + 0.16 * breath})`;
      ctx.beginPath();
      ctx.arc(at.x, at.y, r + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = `rgba(255,225,77,${0.55 + 0.35 * breath})`;
      ctx.beginPath();
      ctx.arc(at.x, at.y, r, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      const size = 13 + breath * 3;
      ctx.translate(at.x, at.y);
      ctx.rotate(at.angle);
      ctx.beginPath();
      ctx.moveTo(size, 0);
      ctx.lineTo(-size * 0.7, -size * 0.78);
      ctx.lineTo(-size * 0.3, 0);
      ctx.lineTo(-size * 0.7, size * 0.78);
      ctx.closePath();
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(5,11,12,0.92)';
      ctx.stroke();
      ctx.fillStyle = `rgba(255,225,77,${0.75 + 0.25 * breath})`;
      ctx.fill();
    }
    ctx.restore();
  }

  /*
   * ЦЕЛЬ ВЕДОМОГО ЗАДАНИЯ (слой «г»): молот, клетка, кузнец, ядро —
   * world.questPin, его кладёт main.js по журналу (zhiteli-vid.js,
   * questTarget). Та же геометрия, что у подсказки ступени (ukazatel.js:
   * кольцо в кадре, стрелка у края за кадром, не под кнопками), но свой
   * цвет — бирюза — и подпись словом: две стрелки разного цвета без
   * подписи читались бы как одна непонятная.
   */
  function drawQuestPin(world, camX, camY, zoom) {
    const pin = world.questPin;
    if (!pin || world.state !== 'play') return;
    const view = { w: st.viewW, h: st.viewH };
    const cam = { camX, camY, zoom };
    const at = hintPointer(view, worldToScreen(pin, cam, view), {
      anchor: worldToScreen(world.player, cam, view),
      avoid: hintArrow ? [...avoidRects, hintArrow] : avoidRects,
    });
    const breath = 0.5 + 0.5 * Math.sin(world.time * 3.4);
    ctx.save();
    ctx.font = '900 11px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let lx = at.x;
    let ly = at.y;
    if (at.onScreen) {
      const r = (TILE_SIZE * 0.62 + breath * 4) * zoom;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = `rgba(127,252,255,${0.55 + 0.35 * breath})`;
      ctx.beginPath();
      ctx.arc(at.x, at.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ly = at.y - r - 10;
    } else {
      const size = 12 + breath * 3;
      ctx.save();
      ctx.translate(at.x, at.y);
      ctx.rotate(at.angle);
      ctx.beginPath();
      ctx.moveTo(size, 0);
      ctx.lineTo(-size * 0.7, -size * 0.78);
      ctx.lineTo(-size * 0.3, 0);
      ctx.lineTo(-size * 0.7, size * 0.78);
      ctx.closePath();
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(5,11,12,0.92)';
      ctx.stroke();
      ctx.fillStyle = `rgba(127,252,255,${0.75 + 0.25 * breath})`;
      ctx.fill();
      ctx.restore();
      /* Подпись — внутрь кадра от стрелки, чтобы не уйти за край. */
      lx = at.x - Math.cos(at.angle) * 30;
      ly = at.y - Math.sin(at.angle) * 22;
    }
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(5,11,12,0.92)';
    ctx.strokeText(pin.label, lx, ly);
    ctx.fillStyle = '#7ffcff';
    ctx.fillText(pin.label, lx, ly);
    ctx.restore();
  }

  function vignette(g, theme) {
    const grad = g.createRadialGradient(
      st.viewW / 2, st.viewH / 2, Math.min(st.viewW, st.viewH) * 0.4,
      st.viewW / 2, st.viewH / 2, Math.max(st.viewW, st.viewH) * 0.78);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, hexToRgba(theme.sky, 0.6));
    g.fillStyle = grad;
    g.fillRect(0, 0, st.viewW, st.viewH);
  }

  return { setAvoid, drawHintPointer, drawQuestPin, vignette };
}
