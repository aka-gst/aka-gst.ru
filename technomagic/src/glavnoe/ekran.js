/*
 * ТЕХНОМАГИЯ — чужой этаж из адреса, вызов и экранные мелочи
 * (часть бывшего src/main.js): занавес между попытками, тост,
 * подсказка управления, кнопки стихий, сброс, плашка находки.
 */

import { decode } from '../level.js';
import { ELEMENTS, ELEMENT_ORDER } from '../vendor/khimiya@1.4.1/magic.js';
import { parseHash, buildLink, cleanNick, NICK_KEY } from '../challenge.js';
import { TALK_KEY, LOG_KEY } from '../zhiteli-vid.js';
import { $, renderer, input, audio, ui } from './osnova.js';
import { S } from './sostoyanie.js';
import { formatTime } from './etazh.js';
import { ZNAKI } from '../vvod/geympad.js';
import { SLOVA } from '../vvod/slova.js';
import { stroka, nahodka } from './kanaly.js';
/* Задание этажа из редактора — тот же текст, что видел автор. */
import { opisanieZadaniya, celUrovnya } from '../redaktor/zadanie.js';

/* =========================================================
   ЧУЖОЙ ЭТАЖ ИЗ АДРЕСА
   ========================================================= */

/*
 * Уровень целиком лежит в ссылке. С 06.10 есть редактор (?redaktor,
 * src/redaktor/): его коды идут тем же путём, что код из чужих рук.
 */
export function levelFromHash() {
  const parsed = parseHash(location.hash);
  S.challenge = parsed.challenge;
  if (!parsed.code) return null;

  try {
    const outside = decode(parsed.code);
    /* Этаж из редактора (код версии 7) несёт своё задание; заголовок —
       один на всех, он уходит в счётчик (п.30 свода). */
    const svoy = /(^|[?&])iz-redaktora([=&]|$)/.test(location.search);
    outside.title = S.challenge ? 'ВЫЗОВ' : svoy ? 'СВОЙ ЭТАЖ' : 'ЧУЖОЙ ЭТАЖ';
    outside.call = S.challenge
      ? `${S.challenge.nick} прошёл этот этаж за ${formatTime(S.challenge.time)}, ранг ${S.challenge.rank}. Автоответчик передал вызов — теперь твоя очередь.`
      : outside.redaktor ? opisanieZadaniya(celUrovnya(outside), outside.imya, outside.zadanie)
        : 'Код прислали снаружи. Кто там внутри — в сообщении не сказано.';
    return outside;
  } catch (error) {
    setToast(`КОД НЕ ОТКРЫЛСЯ: ${error.message}`, 5, 'otvet');
    return null;
  }
}


/* =========================================================
   ВЫЗОВ
   ========================================================= */

function readNick() {
  try {
    return cleanNick(localStorage.getItem(NICK_KEY) || '');
  } catch (error) {
    return '';
  }
}

export function rememberNick(nick) {
  try { localStorage.setItem(NICK_KEY, nick); } catch (error) { /* приватный режим */ }
}

/* Ссылка перестраивается на каждое нажатие в поле имени: подписаться под
   вызовом должно быть так же дёшево, как его скопировать. */
export function refreshLink() {
  if (!S.result) return;
  const base = location.origin + location.pathname;
  ui.linkBox.value = buildLink(base, S.levelCode, {
    nick: ui.nickBox.value,
    time: S.world.time,
    score: S.result.total,
    rank: S.result.rank,
  });
}


/* =========================================================
   ЭКРАНЫ
   ========================================================= */

export function showVeil(config) {
  ui.veilKicker.textContent = config.kicker || '';
  ui.veilTitle.textContent = config.title || '';
  ui.veilText.textContent = config.text || '';
  ui.veilStats.innerHTML = config.stats || '';
  ui.veilAction.textContent = config.action || 'ДАЛЬШЕ';
  ui.veilSecond.textContent = config.second || '';
  ui.veilSecond.hidden = !config.second;
  ui.veilCode.hidden = !config.code;
  if (config.code) ui.codeBox.value = config.code;

  ui.veilScore.hidden = !config.result;
  if (config.result) fillScore(config.result, config.best, config.record);

  ui.veilShare.hidden = !config.share;
  if (config.share) {
    ui.nickBox.value = readNick();
    refreshLink();
  }
  ui.veil.hidden = false;
  ui.veil.dataset.tone = config.tone || 'call';
  audio.setMenu(true);
}

export function hideVeil() {
  ui.veil.hidden = true;
  audio.setMenu(false);
}

/*
 * Разбор забега. Строки приходят из score.js уже посчитанными — здесь
 * только вёрстка, чтобы правила начисления жили в одном месте.
 */
function fillScore(final, best, record) {
  ui.veilScore.dataset.rank = final.rank;
  ui.rankLetter.textContent = final.rank;

  ui.scoreLines.innerHTML = final.lines
    .map((line) => `<li><span>${line.label}</span><b>${line.value ? '+' + line.value : '—'}</b></li>`)
    .join('');

  ui.scoreTotal.textContent = final.total;

  if (record) {
    ui.scoreBest.textContent = 'НОВЫЙ РЕКОРД ЭТАЖА';
    ui.scoreBest.dataset.record = '1';
  } else if (best) {
    ui.scoreBest.textContent = `ЛУЧШЕЕ: ${best.total} · РАНГ ${best.rank}`;
    ui.scoreBest.dataset.record = '0';
  } else {
    ui.scoreBest.textContent = '';
    ui.scoreBest.dataset.record = '0';
  }
}

/*
 * Нижняя строка (с 27.10 — src/glavnoe/kanaly.js): одно место на
 * рассказчика, подсказку и событие, очередь с приоритетом вместо наложения.
 * kanal: 'podskazka' (что делать), 'otvet' (ответ на нажатие), 'zapiska'
 * (шаг задания), 'sobytie' (что случилось; по умолчанию — их больше всего).
 * «Проще» держит строку дольше (src/vvod/proshe.js) — там же.
 */
export function setToast(text, seconds = 2, kanal = 'sobytie', options = {}) {
  stroka(text, seconds, kanal, options);
}

/*
 * Подсказка перечисляет только то, что этаж даёт. Перечислять все пять
 * стихий на этаже, где их две, — верный способ научить человека жать
 * кнопки, которые молчат.
 */
/* Пальцем играют или клавишами — от этого зависит каждая подсказка в игре.
   Одна дверь на все места, где это надо знать. */
export function byTouch() {
  return input.isTouch() || matchMedia('(pointer: coarse)').matches;
}

/*
 * Чем играют прямо сейчас: 'pad' (последний ввод — геймпад), 'palec' или
 * 'klava'. Подсказки и значки на кнопках меняются по нему
 * (src/glavnoe/upravlenie.js следит за сменой).
 */
export function ustroystvo() {
  if (input.device() === 'pad') return 'pad';
  return byTouch() ? 'palec' : 'klava';
}

/* Значки кнопок того геймпада, что подключён: A/B/X/Y или ×/○/□/△. */
export function semyaPada() {
  const pad = input.pad();
  return (pad && pad.semya) || 'xbox';
}

export function znaki() {
  return ZNAKI[semyaPada()];
}

/* Стихия на крестовине: как стрелки на клавиатуре, молния — RB. */
const PAD_STIHII = { fire: 'LEFT', water: 'UP', wind: 'RIGHT', earth: 'DOWN', bolt: 'RB' };
export function klavishaStihii(id) {
  return ustroystvo() === 'pad' ? znaki()[PAD_STIHII[id]] : ELEMENTS[id].key;
}

/*
 * Ряд стихий в изометрии на пальце (style.css, «ПОЛКА СТИХИЙ НА ТЕЛЕФОНЕ»):
 * над подписью — крупный знак, подписи короче. Решает правило CSS
 * (pointer: coarse) и объёмный вид; плоский вид и компьютер — прежние.
 */
export function compactRow() {
  return document.body.classList.contains('vid-iso') && matchMedia('(pointer: coarse)').matches;
}

/*
 * Что этаж даёт прямо сейчас. С 03.10 стихии выдаются и посреди этажа
 * («Лестница»), поэтому спрашивать надо мир, а не уровень: уровень
 * помнит только то, что было дано на старте.
 */
function givenNow() {
  return (S.world && S.world.elements) || S.level.elements || ELEMENT_ORDER;
}

/*
 * Две строки под письмом (доработка к п.6 отзыва 22.10): на старте — только
 * самое нужное: как идти, как набрать и выпустить, где остальное. Полный
 * список (controlsHint) — в паузе и в книге «КАК УПРАВЛЯТЬ»; остальное
 * игра говорит в момент нужды (свод п.11). Строки — отдельными <span>:
 * их число и есть то, что проверяет tests/ui-pismo-kratko.mjs.
 */
export function kratkoUpravlenie() {
  if (ustroystvo() === 'pad') {
    const g = znaki();
    return [`ЛЕВЫЙ СТИК — ИДТИ, КРЕСТОВИНА — СТИХИИ, ${g.A} — ПУСК`, `${g.BACK} — КНИГА: ТАМ «КАК УПРАВЛЯТЬ»`];
  }
  if (byTouch()) {
    return ['ЛЕВЫЙ ПАЛЕЦ ВЕДЁТ, КНОПКИ ВНИЗУ — СТИХИИ, БОЛЬШАЯ — ПУСК', 'КНИГА — ТАМ «КАК УПРАВЛЯТЬ»'];
  }
  const keys = ELEMENT_ORDER.filter((id) => givenNow().includes(id)).map((id) => ELEMENTS[id].key).join(' ');
  return [`WASD — ИДТИ · ${keys} — СТИХИИ · ENTER ИЛИ КЛИК — ПУСК`, 'B — КНИГА: ТАМ «КАК УПРАВЛЯТЬ»'];
}

export function controlsHint() {
  /* Геймпад — своя подсказка целиком: кнопки другие, слова те же. */
  if (ustroystvo() === 'pad') return SLOVA.padHint(znaki());

  const given = ELEMENT_ORDER.filter((id) => givenNow().includes(id))
    .map((id) => `${ELEMENTS[id].key} ${ELEMENTS[id].name}`)
    .join(' ');

  /* Камера изометрии — одной фразой в конце, только там, где она есть. */
  const cameraHint = !renderer.iso ? ''
    : byTouch() ? ' КНОПКИ ⟲ ⟳ ПОВОРАЧИВАЮТ КАМЕРУ, + − ПРИБЛИЖАЮТ, 0 — ОБЩИЙ ПЛАН.'
      : ' [ ] ПОВОРАЧИВАЮТ КАМЕРУ, КОЛЕСО ИЛИ − = ПРИБЛИЖАЮТ, 0 — ОБЩИЙ ПЛАН.';

  /* Монета — только там, где она есть («Башня»). */
  const coinHint = !S.level.coins ? ''
    : byTouch() ? ' МОНЕТА В РЯДУ КНОПОК: НАЖМИ, ПОТОМ ТАПНИ, КУДА, — ЗВОН УВОДИТ СТРАЖУ.'
      : ' E — МОНЕТА ПОД МЫШЬ ИЛИ ПО ПРИЦЕЛУ: ЗВОН УВОДИТ СТРАЖУ.';

  /* Жители и задания — только там, где они есть («Башня», слой «г»). */
  const talkHint = !(S.level.residents || (S.level.zhiteli && Object.keys(S.level.zhiteli).length)) ? ''
    : byTouch() ? ' ГОВОРИТЬ — КНОПКА В РЯДУ, КОГДА РЯДОМ ЖИТЕЛЬ С «…» НАД ГОЛОВОЙ; ЗАДАНИЯ — КНОПКА РЯДОМ С КНИГОЙ.'
      : ` ${TALK_KEY} — ГОВОРИТЬ С ЖИТЕЛЕМ («…» НАД ГОЛОВОЙ), 1 2 3 — ОТВЕТ, ${LOG_KEY} — ЗАДАНИЯ.`;

  /* Высота (src/mir/vysota.js) — только на этаже, где она есть (?krysha). */
  const heightHint = !S.level.vertikal ? ''
    : byTouch() ? ' ПРЫГАТЬ — НА БОЧКУ И С НЕЁ НА КРЫШУ, ПРИСЕСТЬ — ТИХО И В ОКНО. БОЧКУ ТОЛКАЙ, УПЁРШИСЬ. УДАР — ПОСОХОМ ВПЛОТНУЮ.'
      : ' ПРОБЕЛ — ПРЫГАТЬ: НА БОЧКУ И С НЕЁ НА КРЫШУ, НА БЕГУ — ДАЛЬШЕ. C — ПРИСЕСТЬ: ТИХО И В ОКНО. БОЧКУ ТОЛКАЙ, УПЁРШИСЬ. V — УДАР ПОСОХОМ.';

  return (byTouch()
    ? 'ЛЕВЫЙ ПАЛЕЦ ПО ПОЛЮ ВЕДЁТ, ПРАВЫЙ ЦЕЛИТ И БЬЁТ САМ. '
      + 'КНОПКИ ВНИЗУ НАБИРАЮТ СТИХИИ, БОЛЬШАЯ ВЫПУСКАЕТ.'
    : `WASD — ИДТИ. СТИХИИ: ${given} — ИЛИ МЫШЬЮ ПО КНОПКАМ ВНИЗУ. `
      + 'КЛИК ПО БОЧКЕ ИЛИ ВРАГУ НАВОДИТ НА НЕГО, TAB МЕНЯЕТ ЦЕЛЬ ПО КРУГУ, '
      + 'КЛИК ПО ПУСТОМУ МЕСТУ СНИМАЕТ. ENTER, J ИЛИ ПУСК ВЫПУСКАЕТ, Q СБРАСЫВАЕТ. '
      + 'СОСТАВ РЕШАЕТ, ЧТО ВЫЛЕТИТ, ПОРЯДОК — КАКОЙ ФОРМЫ. B — КНИГА, R — ЗАНОВО.')
    + (byTouch() ? SLOVA.palecTaktika : SLOVA.klavaTaktika)
    /* Карта — только в деревне (src/glavnoe/karta-mira.js). */
    + (!(S.level && S.level.derevnya) ? '' : byTouch() ? ' КАРТА — КРУГЛАЯ КНОПКА НАД СТОП.' : ' M — КАРТА, N — ЗВУК.')
    + coinHint + talkHint + heightHint + cameraHint;
}

/*
 * Панель пяти клавиш. Подписи берутся из самих стихий, поэтому смена
 * раскладки не требует править разметку: молния переехала со слэша на
 * шифт — панель узнала об этом сама.
 *
 * Недоступное на этаже тушится, а не прячется: игрок должен видеть, что
 * стихий пять, и какие ещё впереди. Обещания тут нет — по такой кнопке
 * сразу видно, что она закрыта.
 */
export function syncElementButtons() {
  const given = givenNow();

  for (const id of ELEMENT_ORDER) {
    const button = $(`btn-${id}`);
    if (!button) continue;

    const element = ELEMENTS[id];
    const open = given.includes(id);

    button.innerHTML = `<b>${klavishaStihii(id)}</b><i>${element.name}</i>`;
    /* Подсказка при наведении (компьютер, ячейки без надписи — п.32). */
    button.title = open ? `${element.name} · ${klavishaStihii(id)}` : `${element.name} — ещё не открыта`;
    button.style.color = open ? element.colour : '#8fa39b';
    button.dataset.locked = open ? '0' : '1';
    button.disabled = !open;
    /* Хаб: на панели только полученные стихии (паспорт п.3: «всё ещё сразу
       открыты заклинания!!!»; приёмка 07.12 — пять иконок с первого кадра). */
    const skryt = Boolean(S.world && S.world.hab) && !open;
    if (button.hidden !== skryt) button.hidden = skryt;
  }
}

/* Подсветка нажатой стихии: набирается — горит. Иначе панель остаётся
   картинкой, а она должна отвечать. */
export function markCharging() {
  const charging = S.world && S.world.player.alive ? S.world.player.charging : null;
  for (const id of ELEMENT_ORDER) {
    const button = $(`btn-${id}`);
    if (button) button.dataset.active = id === charging ? '1' : '0';
  }
  syncDump();
}

/*
 * СБРОС (отзыв Сергея 04.10, п.9 «нет кнопки сбросить очередь»). Только в
 * объёмном виде («Башня»): в плоской кампании ряд из пяти принят и на
 * телефоне шестой кнопке места нет (свод, п.15). На месте всегда, пустая
 * очередь — тусклая: ряд не перестраивается под пальцем.
 */
function syncDump() {
  const show = Boolean(renderer.iso && S.world);
  const p = show ? S.world.player : null;
  /* В чужом теле (шептун, src/sheptun/zahvat.js) СБРОС отпускает — кнопка живая. */
  const flag = p && p.alive && (p.stack.length || p.chargeLeft > 0 || p.charging || S.world.zahvat) ? '0' : '1';
  /* Две кнопки, одно действие: в ряду стихий и в полке телефона стоя —
     какую видно, решает style.css. */
  for (const button of [ui.dump, ui.dumpShelf]) {
    if (!button) continue;
    if (button.hidden === show) button.hidden = !show;
    if (show && button.dataset.empty !== flag) button.dataset.empty = flag;
  }
  if (show && ui.daemons.dataset.dump !== '1') ui.daemons.dataset.dump = '1';
}

/*
 * Находка объявляется сверху по центру. Всё остальное в этой игре можно
 * прочитать потом в книге; новое заклинание — единственное, что надо
 * заметить сейчас, иначе игрок так и не узнает, что нашёл его.
 * С второго круга 27.10 — через очередь (src/glavnoe/kanaly.js, nahodka):
 * не вместе со строкой рассказчика и подсказкой. options: big, seconds,
 * vazhnaya (знамя навыка, посох, главный квест, кольцо — ждёт дольше).
 */
export function showFound(kicker, name, note, colour, options = {}) {
  nahodka({ kicker, name, note, colour, big: Boolean(options.big), sek: options.seconds || 2.6, vazhnaya: Boolean(options.vazhnaya) });
}
