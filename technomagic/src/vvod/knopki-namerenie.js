/*
 * ТЕХНОМАГИЯ — нажатия → намерение: та часть buildIntent
 * (src/glavnoe/namerenie.js), которой не нужен экран. Клавиши, кнопки на
 * экране и геймпад приходят сюда одними и теми же кодами (input.tookKey),
 * поэтому прогон в Node (tests/geympad.mjs, tests/pauza.mjs) зовёт ровно
 * эту функцию — ту же, что игра, — и мир получает то же намерение.
 *
 * Перенесено из buildIntent без правок поведения (06.10).
 */

import { keyRoute } from '../zhiteli-vid.js';

/* Прыжок и «залезть»: пробел и X (отзыв 22.10, п.31). */
export const PRYZHOK_KLAVISHA = 'KeyX';

/*
 * Стихии набираются правой рукой: четыре на стрелках, пятая — на правом
 * шифте под ними. Слэш пробовали и убрали: до него приходится тянуться
 * через весь нижний ряд, а шифт лежит там же, где и так стоит ладонь.
 * Цифровой ряд оставлен дубликатом — кому-то привычнее он, а стоит это
 * пяти строк.
 *
 * Сброс очереди уехал со стрелки вниз на Q и Backspace: стрелку забрала
 * земля. Q — потому что левая рука на WASD и мизинец до неё дотягивается,
 * не отпуская хода.
 *
 * Геймпад (src/vvod/geympad.js) шлёт коды кнопок на экране: крестовина —
 * ElemFire…ElemEarth, RB — ElemBolt.
 */
export const CHARGE_KEYS = {
  ArrowLeft: 'fire',
  ArrowUp: 'water',
  ArrowRight: 'wind',
  ArrowDown: 'earth',
  ShiftRight: 'bolt',
  Digit1: 'fire',
  Digit2: 'water',
  Digit3: 'wind',
  Digit4: 'earth',
  Digit5: 'bolt',
  /* Кнопки стихий на экране (input.js): свои коды, не цифры — цифры при
     открытой полосе разговора отвечают жителю (zhiteli-vid.js). */
  ElemFire: 'fire',
  ElemWater: 'water',
  ElemWind: 'wind',
  ElemEarth: 'earth',
  ElemBolt: 'bolt',
};

/*
 * talking — открытая полоса разговора (talkNow) или null.
 * Отдаёт { dump, charge, say } — набор; выпуск и прочее — knopkiDeystviya.
 */
export function knopkiNabor(input, talking) {
  const out = {
    /* Сброс набранного: время потрачено, но выпустить не туда — хуже. */
    dump: input.tookKey('KeyQ') || input.tookKey('Backspace') || input.tookKey('Dump'),
    charge: null,
  };

  /*
   * Забираем все три нажатия, а не первое: иначе непрочитанное всплывёт
   * кадром позже. Цифры при открытой полосе разговора — ответы, а не
   * стихии (zhiteli-vid.js, keyRoute; проверка — tests/sloy-g-vid.mjs):
   * стрелки и ⇧ набирают и тогда — мир при разговоре не стоит.
   */
  for (const code of Object.keys(CHARGE_KEYS)) {
    if (!input.tookKey(code)) continue;
    const routed = keyRoute(code, talking, CHARGE_KEYS);
    if (routed && routed.say) out.say = routed.say;
    else if (routed && routed.charge) out.charge = routed.charge;
  }
  return out;
}

/*
 * Вторая половина — выпуск, прыжок, присесть, удар. Отдельно и позже
 * первой: между ними buildIntent разбирает монету, а бросок монеты кликом
 * забирает тот же клик у удара (input.tookKey('Fire') в coinIntent) —
 * порядок прежний, как до переноса.
 */
export function knopkiDeystviya(input, raw) {
  const out = {};
  /* Удержание — это очередь ударов, а не один: темп задаёт откат оружия.
     Пробел не бьёт (решение Сергея 06.10): он — прыжок и «залезть»
     (src/mir/vysota.js); второй круг отзыва 22.10, п.31: в реальном времени
     пробел прыгает, в паузе — снимает её (src/glavnoe/upravlenie.js, там
     он забирается раньше и сюда не доходит). X — тоже прыжок, рядом с C
     (присесть) и V (удар); на телефоне — кнопки ПРЫГАТЬ и ПРИСЕСТЬ.
     A на геймпаде держат — то же удержание (raw.padFireHeld). */
  const fired = input.tookKey('Fire') || input.tookKey('Enter') || input.tookKey('KeyJ');
  out.fired = fired;
  out.attack = fired || Boolean(raw && raw.attackHeld) || Boolean(raw && raw.padFireHeld);
  out.jump = input.tookKey(PRYZHOK_KLAVISHA) || input.tookKey('Space') || input.tookKey('Jump');
  /* Зажатый прыжок — планирование (src/mir/polyot.js); состояние, не нажатие. */
  out.jumpHeld = Boolean(raw && raw.jumpHeld);
  out.crouch = input.tookKey('KeyC') || input.tookKey('Crouch');
  /* Удар посохом (06.10, src/mir/udar.js): V или кнопка УДАР. */
  out.strike = input.tookKey('KeyV') || input.tookKey('Strike');
  return out;
}

/* Обе половины подряд — для прогона без экрана (монеты там нет). fired —
   нажатие «выпустить» именно в этом кадре, а не удержание: по нему
   тактическая пауза отпускает время (src/vvod/taktika.js). */
export function knopkiNamerenie(input, raw, talking) {
  return { ...knopkiNabor(input, talking), ...knopkiDeystviya(input, raw) };
}
