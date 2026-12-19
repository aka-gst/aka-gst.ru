/*
 * ТЕХНОМАГИЯ — от нажатий к намерению (часть бывшего src/main.js):
 * перевод ввода изометрии в мир, прицел, разговор и монета в намерении,
 * кнопка монеты.
 */

import {
  AIM_CONE, hasTargetUnderAim, keepPicked, keyboardAim, stickAim,
} from '../aim.js';
import { STICK_RANGE } from '../input.js';
import { COIN_KEY } from '../hints.js';
import { CAMERA_KEYS } from '../view3d/vvod.js';
import { coinTarget, coinLanding } from '../vidimost.js';
import { talkTarget, talkNow } from '../zhiteli.js';
import { tselKarmana } from '../navyki/karmannik.js';
import { shagov } from '../hab/shagi.js';
import { TILE_SIZE } from '../level.js';
import { NOBODY } from '../zhiteli-vid.js';
import { knopkiNabor, knopkiDeystviya } from '../vvod/knopki-namerenie.js';
import { myshPricel, vyborKlikom, myshSnyalaVybor } from '../vvod/pricel-mysh.js';
import { renderer, input, audio, ui } from './osnova.js';
import { S } from './sostoyanie.js';
import { setToast, byTouch, compactRow } from './ekran.js';

/* =========================================================
   ИЗОМЕТРИЯ: ЭКРАН → МИР
   =========================================================
   Плоский вид смотрит на мир сверху, и экран с миром совпадают: W — на
   север, стик вправо — на восток. В изометрии камера повёрнута (и её
   можно крутить), поэтому сырой ввод переводится в мир здесь, до
   buildIntent, — дальше всё как было: прицел, автонаводка, keyboardAim
   получают направления уже в мире. Как переводится — src/view3d/vvod.js
   (клавиши по осям экрана, палец — с поправкой на сжатие пола), проверка —
   tests/vid-vvod.mjs. Мышь и тап переводит сама отрисовка (toWorld).

   Клавиши камеры — тоже здесь, через тот же input.tookKey, что у игры:
   ни одна из них игрой не занята (проверка — там же).
   ========================================================= */

let padZoomAt = 0;

export function isoInput(raw) {
  if (!renderer.iso) return;
  if (raw.moveX || raw.moveY) {
    /* Левый стик геймпада — тоже стик: аналоговый, с той же поправкой. */
    const fromStick = Boolean(raw.sticks && raw.sticks.move.active) || Boolean(raw.padHod);
    [raw.moveX, raw.moveY] = renderer.screenMove(raw.moveX, raw.moveY, fromStick);
  }
  if (raw.aimStick !== null) raw.aimStick = renderer.screenAngle(raw.aimStick);
  /* Поворот [ ] , . — удержанием (отзыв 06.10, п.3.1): короткое нажатие —
     шаг 45°, дольше — плавное вращение, пока держишь (camera.js, FREE). */
  let hold = 0;
  for (const [code, act] of Object.entries(CAMERA_KEYS)) {
    const took = input.tookKey(code);
    if (act === 'left' || act === 'right') { if (took || input.keys.has(code)) hold += act === 'right' ? 1 : -1; continue; }
    if (took) renderer.cameraAct(act);
  }
  /* Геймпад: LB зажат — правый стик крутит (влево-вправо) и приближает
     (вверх — ближе, вниз — дальше; шагом раз в 0.3 с). */
  if (raw.padKamera) {
    if (Math.abs(raw.padKamera.x) > 0.5) hold += Math.sign(raw.padKamera.x);
    const now = performance.now();
    if (Math.abs(raw.padKamera.y) > 0.6 && now - padZoomAt > 300) {
      padZoomAt = now;
      renderer.cameraAct(raw.padKamera.y < 0 ? 'in' : 'out');
    }
  }
  if (renderer.cameraHold) renderer.cameraHold(Math.sign(hold));
}


/* =========================================================
   ПРИЦЕЛ
   ========================================================= */

export function buildIntent(raw) {
  const player = S.world.player;
  /* Сброс, стихии и ответы цифрами — src/vvod/knopki-namerenie.js (там же
     читает прогон без экрана). */
  const talking = talkNow(S.world);
  const intent = {
    moveX: raw.moveX,
    moveY: raw.moveY,
    aimAngle: null,
    attack: false,
    ...knopkiNabor(input, talking),
  };
  talkIntent(intent, talking);
  /* Кнопка тюрьмы деревни (src/glavnoe/tyurma.js) — один кадр. */
  if (S.pendingTyurma) { intent.tyurma = S.pendingTyurma; S.pendingTyurma = null; }

  /* Монета — до тапа: взведённая забирает тап себе («куда»), а не на
     выбор цели. */
  coinIntent(raw, intent);

  /*
   * Тап и клик по полю выбирают цель — то же, что Tab, только сразу в
   * нужную, а не по кругу. Промах по пустому месту снимает выбор: иначе
   * от навязанной цели нельзя было бы избавиться, не убив её.
   */
  const tapped = input.tookTap();
  /* Мышь в объёме целит тем, что подсвечено под курсором, а не ближайшим к
     клику (src/vvod/pricel-mysh.js, отзыв 22.10, п.13 и 19). */
  const kak = { iso: Boolean(renderer.iso), palec: Boolean(raw.touch) };
  if (tapped) {
    const at = renderer.toWorld(tapped.x, tapped.y, S.lastView);
    const target = vyborKlikom(S.world, at, kak);
    if (target) {
      S.picked = target;
      S.pickedAt = performance.now();
      audio.sfx('spot');
    } else {
      S.picked = null;
    }
  }
  if (S.picked && myshSnyalaVybor({ ...kak, mouseMovedAt: raw.mouse.movedAt, pickedAt: S.pickedAt || 0 })) S.picked = null;

  /* Мёртвое и разбитое перестаёт быть целью само — но подменять его на
     соседнее нельзя: выбор делал игрок. */
  if (S.picked && S.picked.alive === false) S.picked = null;
  /* Точка воды под ток (TOK_V_VODU) — не тело: держится, пока в руке ток, после выстрела снимается. */
  if (S.picked && S.picked.tochkaVody) { if (!(player.stack || []).includes('bolt')) S.picked = null; }
  else if (S.picked) S.picked = keepPicked(S.world, S.picked);

  let stickHint = null;
  if (raw.aimStick !== null) {
    /* Стик — это прямое прицеливание рукой, и оно главнее выбранной цели.
       Цель подсказки в конусе стика (лампа совета «свет», щиток поля)
       главнее стражей рядом с ней — aim.js, stickAim. */
    S.picked = null;
    S.locked = null;
    S.world.locked = null;
    const aimed = stickAim(S.world, raw.aimStick);
    intent.aimAngle = aimed.angle;
    /* Целится сам — герой смотрит на прицел и на бегу (src/mir/igrok.js). */
    intent.celitsya = true;
    stickHint = aimed.hint;
  } else if (S.picked) {
    /*
     * Выбранная руками цель держится, чем бы игрок ни водил. Раньше её
     * стирало любое движение мыши — то есть на настольном компьютере
     * выбор не работал вовсе, ни тапом, ни клавишей: следующий же кадр
     * возвращал прицел под курсор.
     */
    S.locked = S.picked;
    S.world.locked = S.picked;
    intent.aimAngle = Math.atan2(S.picked.y - player.y, S.picked.x - player.x);
    /* Точка воды под током (src/vvod/pricel-mysh.js, TOK_V_VODU): снаряд ложится в неё. */
    if (S.picked.tochkaVody) intent.aimPoint = { x: S.picked.x, y: S.picked.y, h: 0, kind: 'tochka' };
    intent.celitsya = true;
  } else if (!raw.touch && raw.mouse.moved) {
    S.locked = null;
    S.world.locked = null;
    /* Курсор показывает на ромб, а мир считает по квадрату: перевод знает
       только отрисовка, у неё и спрашиваем. */
    const at = renderer.toWorld(raw.mouse.x, raw.mouse.y, S.lastView);
    /* В объёме — ровно в подсвеченное, с точкой и её высотой (снаряд
       ляжет в неё, src/mir/pricel.js); в плоском — как было. */
    const m = myshPricel(S.world, at, { ...kak, cone: AIM_CONE.mouse });
    intent.aimAngle = m.aimAngle;
    if (m.aimPoint) intent.aimPoint = m.aimPoint;
  } else {
    /*
     * Мышь не трогают — значит, играют с клавиатуры, и прицел держится за
     * живую цель сам. Бежать при этом можно куда угодно: направление бега
     * больше не решает, куда смотрит игрок.
     */
    /* Правило целиком в aim.js (keyboardAim): там же цель подсказки —
       щиток поля, пока жива тройная ступень «Лестницы», — и прогон в
       Node зовёт ту же дверь. Без подсказки поведение прежнее. */
    const aim = keyboardAim(S.world, S.locked, player.angle, raw.moveX, raw.moveY);
    S.locked = aim.locked;
    S.world.locked = S.locked;
    intent.aimAngle = aim.angle;
  }

  /* Цель выбрана рукой (Tab, касание), а не наводкой клавиатуры сама:
     подпись над стражем (src/nad-strazhem.js) у выбранной видна всегда, у
     наведённой самой — только когда в руке есть что выпустить. */
  S.world.lockedVybran = Boolean(S.picked) && S.world.locked === S.picked;

  /* Выпуск, прыжок, присесть, удар — src/vvod/knopki-namerenie.js. A на
     геймпаде в разговоре отвечает, а не бьёт (src/glavnoe/geympad.js). */
  Object.assign(intent, knopkiDeystviya(input, talking ? { ...raw, padFireHeld: false } : raw));

  /*
   * Палец не умеет одновременно целиться стиком и жать кнопку: это один и
   * тот же большой палец. Поэтому наведённый на цель стик бьёт сам —
   * но только когда цель действительно под прицелом, иначе обойма
   * уходит в стену за две секунды.
   */
  /* У геймпада для выпуска есть A — правый стик геймпада только целит. */
  if (!intent.attack && raw.aimStick !== null && !raw.padPricel && intent.aimAngle !== null && !S.coinArmed) {
    /* По цели подсказки — только когда в руке есть что выпускать: пустой
       выпуск дал бы «СНАЧАЛА НАБЕРИ» поверх строки успеха (прогон 03.10). */
    intent.attack = hasTargetUnderAim(S.world, intent.aimAngle) || Boolean(stickHint && player.stack.length);
  }

  /* Клик, которым бросили монету, — не удар, пока кнопка мыши зажата. */
  if (S.coinClickHold) {
    if (raw.mouse.down) intent.attack = false;
    else S.coinClickHold = false;
  }

  return intent;
}

/*
 * РАЗГОВОР: F или кнопка ГОВОРИТЬ — заговорить с тем, кто в дальности
 * (talkTarget), а при открытой полосе — уйти; рядом никого — сказать, к
 * кому подходить, а не молчать (п.10). Нажатое на полосе пальцем или
 * мышью (pendingSay, pendingLeave) уходит в мир здесь же.
 */
/* «Некому» с откликом (прогоны 16.12: оба игрока искали жителя с «…» и не
   нашли): ближайшего живого жителя называем и метим над головой. */
function nekomu(w) {
  let best = null, bd = Infinity;
  for (const c of w.civilians || []) {
    if (!c.resident || !c.alive || c.downed > 0) continue;
    const d = Math.hypot(c.x - w.player.x, c.y - w.player.y);
    if (d < bd) { bd = d; best = c; }
  }
  if (!best) return NOBODY;
  const imya = String(best.resident.name || 'ЖИТЕЛЬ').toUpperCase();
  if (w.marks) w.marks.push({ x: best.x, y: best.y - 34, text: 'СЮДА — ПОГОВОРИТЬ', big: true, life: 2.6, max: 2.6 });
  return `РЯДОМ НИКОГО · БЛИЖЕ ВСЕХ ${imya}, ЕЩЁ ${shagov(bd / TILE_SIZE)}`;
}

function talkIntent(intent, talking) {
  if (!S.world.zhiteli) return;
  if (input.tookKey('KeyF') || input.tookKey('Talk')) {
    if (talking) intent.talkEnd = true;
    else if (tselKarmana(S.world)) {
      /* Сзади к жителю или страже «ГОВОРИТЬ» — стащить (src/navyki/karmannik.js). */
      intent.stash = true;
    } else {
      const id = talkTarget(S.world);
      if (id) intent.talk = id;
      else setToast(nekomu(S.world), 2.6, 'otvet');
    }
  }
  if (S.pendingLeave) { intent.talkEnd = true; S.pendingLeave = false; }
  if (S.pendingSay) {
    if (talking) intent.say = S.pendingSay;
    S.pendingSay = null;
  }
}

/*
 * МОНЕТА: из нажатий — намерение `throwCoin` (точка мира), которое мир
 * исполняет сам (world.js → moneta.js). Точку считает vidimost.js:
 * дальность МГС, а место падения — шагами moneta.js, и пунктир на поле
 * показывает именно его (world.coinAim, рисуют обе отрисовки).
 */
function coinIntent(raw, intent) {
  if (!S.world.coins) { S.world.coinAim = null; return; }
  const player = S.world.player;
  const mousePoint = () => (!raw.touch && raw.mouse.moved ? renderer.toWorld(raw.mouse.x, raw.mouse.y, S.lastView) : null);
  const throwAt = (target) => {
    intent.throwCoin = target;
    S.coinArmed = false;
    S.coinPoint = null;
    S.coinStickUsed = false;
  };

  const key = input.tookKey('KeyE');
  const button = input.tookKey('Coin');

  if (key) {
    /* E — сразу. Монет нет — бросок всё равно уходит в мир: тот ответит
       событием coin-empty, и игрок услышит «монет нет», а не тишину. */
    throwAt(coinTarget(S.world, { point: S.coinPoint || mousePoint(), angle: player.angle }));
  } else if (button && S.coinArmed) {
    throwAt(S.coinPoint || coinTarget(S.world, { angle: player.angle }));
  } else if (button) {
    if (S.world.coinsLeft <= 0) {
      throwAt(coinTarget(S.world, { angle: player.angle }));
    } else {
      S.coinArmed = true;
      S.coinPoint = null;
      S.coinStickUsed = false;
      setToast(byTouch()
        ? 'МОНЕТА: ТАПНИ, КУДА БРОСИТЬ, ИЛИ ВЕДИ ПРАВЫМ ПАЛЬЦЕМ И ОТПУСТИ'
        : 'МОНЕТА: КЛИКНИ, КУДА БРОСИТЬ, ИЛИ НАЖМИ ЕЩЁ РАЗ — ПО ПУНКТИРУ', 2.6, 'otvet');
    }
  }

  if (S.coinArmed) {
    const tap = input.tookTap();
    if (tap) {
      /* Тап или клик по полю — туда. Клик заодно нажал «удар»: снимаем. */
      throwAt(coinTarget(S.world, { point: renderer.toWorld(tap.x, tap.y, S.lastView) }));
      input.tookKey('Fire');
      S.coinClickHold = true;
    } else if (raw.aimStick !== null) {
      const stick = raw.sticks.aim;
      /* Правый стик геймпада: насколько отклонён — так далеко и бросок. */
      const frac = raw.padPricel ? raw.aimFrac : Math.min(1, Math.hypot(stick.dx, stick.dy) / STICK_RANGE);
      S.coinPoint = coinTarget(S.world, { angle: raw.aimStick, frac });
      S.coinStickUsed = true;
    } else if (S.coinStickUsed) {
      /* Правый палец отпущен — бросок туда, куда он показывал. */
      throwAt(S.coinPoint);
    } else {
      const point = mousePoint();
      S.coinPoint = point ? coinTarget(S.world, { point }) : null;
    }
  }

  S.world.coinAim = S.coinArmed
    ? coinLanding(S.world, S.coinPoint || coinTarget(S.world, { angle: player.angle }))
    : null;
}

/* Кнопка монеты: есть ли на этаже, сколько в кармане, взведена ли. */
export function syncCoinButton() {
  if (!ui.coin) return;
  const has = Boolean(S.world && S.world.coins);
  if (ui.coin.hidden === has) ui.coin.hidden = !has;
  ui.daemons.dataset.coin = has ? '1' : '0';
  if (!has) return;
  const label = S.coinArmed ? 'КУДА?' : `МОНЕТА ×${S.world.coinsLeft}`;
  /*
   * Меняется только текст, а не разметка. Палец, нажавший кнопку, лежит
   * на её подписи; замени innerHTML — и подпись, на которой начато
   * касание, уходит из документа, touchend до кнопки не доходит, и она
   * так и остаётся «нажатой» (поймано прогоном на 390×844).
   */
  if (!ui.coin.firstElementChild) ui.coin.innerHTML = `<b>${COIN_KEY}</b><i></i>`;
  /* Палец в изометрии: число монет — крупным знаком над подписью
     (style.css, data-glyph), подпись — одним словом, иначе в 11 точках она
     не влезает в кнопку 49 точек (приёмка Глаз 03.10, второй заход). */
  const compact = compactRow();
  const shown = compact && !S.coinArmed ? 'МОНЕТА' : label;
  const text = ui.coin.lastElementChild;
  if (text.textContent !== shown) text.textContent = shown;
  const glyph = `×${S.world.coinsLeft}`;
  if (ui.coin.dataset.glyph !== glyph) ui.coin.dataset.glyph = glyph;
  ui.coin.dataset.armed = S.coinArmed ? '1' : '0';
  ui.coin.dataset.empty = S.world.coinsLeft > 0 ? '0' : '1';
}
