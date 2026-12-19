/*
 * ТЕХНОМАГИЯ — обвязка: кнопки «Лаборатории» (`?laboratoriya`, химия мира,
 * шаг 3). Ряд крупных кнопок стихий поверх игры; кнопка или клавиша бьёт
 * стихией по всем ячейкам сразу (src/laboratoriya.js, primenit). На других
 * этажах модуль ничего не делает.
 *
 * Кнопка в лаборатории — не жест для игрока, а пульт демонстрации: её
 * смотрят глазами инвестора, поэтому подписи крупные и по-русски, а у
 * каждой — клавиша рядом с названием.
 */

import { pickEntry } from '../entry.js';
import { STIHII, primenit } from '../laboratoriya.js';
import { pulse } from '../pulse.js';
import { renderer, audio } from './osnova.js';
import { S } from './sostoyanie.js';
import { startLevel } from './etazh.js';

const vLaboratorii = typeof location !== 'undefined'
  && pickEntry(location.search, location.hash) === 'laboratoriya';

function udarit(id) {
  if (!S.level || !S.level.laboratoriya) return;
  /* С заставки — сразу в опыт: пульт не обязан ждать «начать». */
  if (S.scene !== 'play') startLevel(S.level, { silent: true });
  if (primenit(S.world, id)) {
    audio.sfx('ui');
    /* Только какая стихия — ничего о человеке (свод, п.30). */
    pulse('laboratoriya-stihiya', { stihiya: id });
  }
}

function zanovo() {
  if (!S.level || !S.level.laboratoriya) return;
  startLevel(S.level, { silent: true });
}

function sobrat() {
  const style = document.createElement('style');
  style.textContent = `
    #lab-pult { position: fixed; left: 50%; top: 8px; transform: translateX(-50%); z-index: 40;
      display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; max-width: calc(100vw - 16px);
      padding: 6px; border-radius: 10px; background: rgba(10, 8, 18, 0.78); }
    #lab-pult button { min-width: 72px; min-height: 44px; padding: 4px 10px; border-radius: 8px;
      font: 700 16px/1.1 system-ui, sans-serif; letter-spacing: 0.04em; color: #f4f1ff;
      background: rgba(255, 255, 255, 0.06); border: 2px solid var(--c, #8a84a8); cursor: pointer; }
    #lab-pult button small { display: block; font-size: 11px; opacity: 0.7; font-weight: 600; }
    #lab-pult button:active { background: rgba(255, 255, 255, 0.18); }
    @media (max-width: 560px) { #lab-pult button { min-width: 0; flex: 1 1 22%; font-size: 14px; } }
    /* Витрина, а не бой: счёт и «вырезано» не показываем. */
    .hud-score, .hud-points { display: none !important; }
  `;
  document.head.appendChild(style);
  const pult = document.createElement('div');
  pult.id = 'lab-pult';
  pult.setAttribute('role', 'toolbar');
  pult.setAttribute('aria-label', 'Стихия по всем ячейкам');
  for (const st of STIHII) {
    const b = document.createElement('button');
    b.type = 'button';
    b.style.setProperty('--c', st.cvet);
    b.innerHTML = `${st.imya}<small>клавиша ${st.znak}</small>`;
    b.addEventListener('click', (event) => { event.currentTarget.blur(); udarit(st.id); });
    pult.appendChild(b);
  }
  const z = document.createElement('button');
  z.type = 'button';
  z.innerHTML = 'ЗАНОВО<small>клавиша R</small>';
  z.addEventListener('click', (event) => { event.currentTarget.blur(); zanovo(); });
  pult.appendChild(z);
  document.body.appendChild(pult);

  window.addEventListener('keydown', (event) => {
    const t = event.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (event.ctrlKey || event.metaKey || event.repeat) return;
    const st = STIHII.find((s) => s.klavisha === event.code);
    if (st) { event.preventDefault(); udarit(st.id); }
  });

  /*
   * Плоский вид: вся лаборатория в кадре. Обычный масштаб считает так,
   * чтобы этаж заполнил экран (render.js, zoomFor), и края ячеек уходят
   * за кадр; витрине нужно видеть все одиннадцать сразу.
   */
  if (!renderer.iso) {
    const vlezt = () => {
      const w = S.world;
      if (w && w.laboratoriya) {
        /* Поля: сверху под пульт (до ~110 точек), снизу — запас; кадр
           по центру этажа, так что поле делится поровну. */
        const pult = document.getElementById('lab-pult');
        const verh = pult ? pult.getBoundingClientRect().bottom + 8 : 110;
        w.zoomOverride = Math.max(0.4, Math.min(window.innerWidth / (w.w * 32), (window.innerHeight - 2 * verh) / (w.h * 32)));
      }
      requestAnimationFrame(vlezt);
    };
    requestAnimationFrame(vlezt);
  }
}

if (vLaboratorii) sobrat();
