/*
 * ТЕХНОМАГИЯ — режим «Проще» (06.10: игру дадут друзьям, и разобраться
 * должен папа Сергея, 56 лет — раньше играл, сейчас нет).
 *
 * Включается в меню (экран звонка и пауза: кнопка ПРОЩЕ; на геймпаде — Y),
 * запоминается браузером. Что меняет — по числу на каждое:
 *   масштаб   — текст и кнопки ×1.25 (style.css, html[data-proshe="1"]);
 *   скорость  — мир идёт ×0.75: стража, огонь, снаряды — всё медленнее
 *               (src/glavnoe/kadr.js, mirDt);
 *   прицел    — помощь в наведении ×1.6 (конусы src/aim.js, AIM_CONE);
 *   подсказки — держатся ×1.6 дольше (src/glavnoe/ekran.js, setToast);
 *   первый экран — схема управления картинкой для того, чем зашли
 *               (src/vvod/skhema.js).
 * Выключение возвращает всё как было (tests/proshe.mjs).
 *
 * Без DOM: корень страницы, хранилище и конусы передаются снаружи.
 */

export const PROSHE = {
  skorost: 0.75,
  masshtab: 1.25,
  pricel: 1.6,
  /* Шире 1 радиана (57°) конус бега тянул бы прицел за спину. */
  pricelMax: 1.0,
  podskazki: 1.6,
};

export const PROSHE_KEY = 'technomagic.proshe';

export function createProshe(storage) {
  let on = false;
  try { on = Boolean(storage) && storage.getItem(PROSHE_KEY) === '1'; } catch { on = false; }
  return { on, baza: null };
}

/*
 * Включить/выключить и применить: root — document.documentElement (или
 * подделка в прогоне), cone — объект AIM_CONE из aim.js (меняется на месте:
 * его читают assistAim, stickAim, keyboardAim).
 */
export function prosheStavit(p, on, { storage, root, cone } = {}) {
  p.on = Boolean(on);
  try { if (storage) storage.setItem(PROSHE_KEY, p.on ? '1' : '0'); } catch { /* приватный режим — до перезагрузки */ }
  if (root) {
    if (p.on) root.setAttribute('data-proshe', '1');
    else root.removeAttribute('data-proshe');
    if (root.style && root.style.setProperty) root.style.setProperty('--ui-scale', String(p.on ? PROSHE.masshtab : 1));
  }
  if (cone) {
    if (!p.baza) p.baza = { ...cone };
    for (const [key, value] of Object.entries(p.baza)) {
      cone[key] = p.on ? Math.min(PROSHE.pricelMax, value * PROSHE.pricel) : value;
    }
  }
  return p.on;
}

/* Шаг мира: в «Проще» мир идёт медленнее, часы игрока — те же. */
export function mirDt(p, dt) {
  return p && p.on ? dt * PROSHE.skorost : dt;
}

/* Сколько держится подсказка. */
export function dolshe(p, seconds) {
  return p && p.on ? seconds * PROSHE.podskazki : seconds;
}
