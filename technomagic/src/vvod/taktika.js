/*
 * ТЕХНОМАГИЯ — тактическая пауза (решение Сергея 05.10: «режим паузы надо —
 * тогда будет удобно с телефона отдавать указания, но и в реал-тайме можно
 * драться»; ФИНИШ v3, п.5).
 *
 * Очередь указаний (src/vvod/ochered.js): в паузе касание земли — пункт
 * «идти / заклинание туда / говорить / бросить», снял паузу — герой
 * исполняет по порядку, ручное управление очередь сбрасывает.
 *
 * Время стоит: стража, огонь, вода, монеты — всё замерло (мир не шагает
 * вовсе, update не зовётся). Игрок при этом набирает стихии (набор в паузе
 * мгновенный — ждать нечего, время стоит), целится (мышь, правый палец,
 * правый стик, тап по цели, Tab), сбрасывает набранное. Монету можно
 * «заказать» — полетит, как только время пойдёт.
 *
 * Как войти и выйти:
 *   клавиатура — T включает и выключает; ПУСК (клик, Enter, J) в паузе —
 *                выпустить и пустить время;
 *   телефон    — кнопка СТОП; ПУСК в паузе — выпустить и пустить время;
 *   геймпад    — держать RT/R2; отпустил — выпустил (src/vvod/geympad.js).
 * Выход любым способом выпускает набранное, если оно есть: набирали, чтобы
 * выпустить. Пустая рука — просто пускает время.
 *
 * Без DOM: экран (src/glavnoe/kadr.js) зовёт эти функции, прогон в Node
 * (tests/pauza.mjs) — те же.
 */

import { STACK_LIMIT } from '../vendor/khimiya@1.4.1/magic.js';
import { createOchered, ocheredOtmena, ocheredVyshli } from './ochered.js';

/* Сколько секунд после выхода держится «выпустить», пока посох не готов
   (откат после прошлого выстрела): нажатие не должно теряться. */
export const VYPUSK_ZHDAT = 0.5;

/* Поломка для проверки (tests/pauza.mjs): stoit = false — кадр в паузе
   шагает мир как обычно. Игра её не меняет. */
/* stoitGeroy = false — поломка: герой на паузе снова вертится за курсором. */
export const TAKTIKA = { stoit: true, stoitGeroy: true };

export function createTaktika() {
  return { on: false, vypusk: 0, moneta: null, ochered: createOchered() };
}

export function taktikaVkl(t, world) {
  if (!world || world.state !== 'play' || !world.player.alive) return false;
  t.on = true;
  return true;
}

/* vypustit: false — выйти, ничего не выпуская (смерть, перезапуск). */
export function taktikaVykl(t, world, { vypustit = true } = {}) {
  if (!t.on) return false;
  t.on = false;
  ocheredVyshli(t);
  t.vypusk = vypustit && world && world.player.stack.length ? VYPUSK_ZHDAT : 0;
  return true;
}

export function taktikaPerekl(t, world) {
  return t.on ? (taktikaVykl(t, world), false) : taktikaVkl(t, world);
}

/*
 * Кадр в паузе вместо update(): мир не шагает. Из намерения берутся только
 * прицел, сброс, набор и монета (в очередь). События — те же, что у мира
 * (charge-start, charge, dump, locked, stack-full): звук и шкалы на экране
 * отвечают так же, как в реальном времени.
 */
export function taktikaShag(t, world, intent) {
  world.events.length = 0;
  const player = world.player;
  if (!player.alive || world.state !== 'play') return;

  /*
   * На паузе герой не вертится за курсором (отзыв Сергея 22.10, п.11):
   * время стоит — стоит и он. Поворачивается только на прицел, который
   * человек выбрал сам (Tab, тап по цели, стик — intent.celitsya). Куда
   * ляжет набранное, показывает круг по точке под курсором (pricel,
   * src/opasnost.js); выпуск после паузы берёт прицел того кадра.
   * TAKTIKA.stoitGeroy = false — поломка для проверки (tests/lico-i-pricel.mjs).
   */
  const aim = intent.aimAngle !== null && intent.aimAngle !== undefined;
  player.pricel = aim && intent.aimPoint ? intent.aimPoint : null;
  if (aim && (intent.celitsya || !TAKTIKA.stoitGeroy)) player.angle = intent.aimAngle;
  if (intent.throwCoin) t.moneta = intent.throwCoin;

  if (intent.dump && (player.stack.length || player.chargeLeft > 0)) {
    player.stack = [];
    player.charging = null;
    player.chargeLeft = 0;
    world.events.push({ type: 'dump' });
  } else if (intent.dump && ocheredOtmena(t, world)) {
    /* Рука пуста — СБРОС снимает последний пункт очереди (src/vvod/ochered.js). */
    world.events.push({ type: 'dump' });
  }

  /* Начатое до паузы дозревает сразу. */
  if (player.chargeLeft > 0 && player.charging) {
    player.chargeLeft = 0;
    player.stack.push(player.charging);
    world.events.push({ type: 'charge', size: player.stack.length, element: player.charging });
    player.charging = null;
  }

  const charge = intent.charge;
  if (!charge) return;
  if (!world.elements.includes(charge)) {
    const later = world.triggers.some((trigger) => !trigger.fired && trigger.grant === charge);
    world.events.push({ type: 'locked', element: charge, later });
    return;
  }
  if (player.stack.length >= world.stackLimit) {
    if (world.stackLimit < STACK_LIMIT) world.events.push({ type: 'stack-full', limit: world.stackLimit });
    return;
  }
  world.events.push({ type: 'charge-start', element: charge });
  player.stack.push(charge);
  world.events.push({ type: 'charge', size: player.stack.length, element: charge });
}

/*
 * Первые кадры после выхода: выпуск держится, пока очередь не ушла (или не
 * вышло VYPUSK_ZHDAT), заказанная монета летит. Зовётся с намерением
 * реального кадра до update().
 */
export function posleTaktiki(t, world, intent, dt) {
  if (t.on) return;
  if (t.moneta) {
    if (!intent.throwCoin) intent.throwCoin = t.moneta;
    t.moneta = null;
  }
  if (t.vypusk > 0) {
    if (world.player.stack.length) intent.attack = true;
    else t.vypusk = 0;
    t.vypusk = Math.max(0, t.vypusk - dt);
  }
}
