/*
 * ТЕХНОМАГИЯ — управление на экране (06.10, ФИНИШ v3 п.5 «удобно на любом
 * вводе»): геймпад, тактическая пауза, режим «Проще», значки подсказок по
 * тому, чем играют.
 *
 * Логика без DOM — в src/vvod/ (geympad.js, taktika.js, proshe.js); здесь —
 * только то, что трогает страницу: куда уходят особые нажатия геймпада,
 * курсор ответов в разговоре, кнопки СТОП и ПРОЩЕ, полоса «время стоит».
 */

import { AIM_CONE } from '../aim.js';
import { talkNow } from '../zhiteli.js';
import { padVKody } from '../vvod/geympad.js';
import { taktikaVkl, taktikaVykl } from '../vvod/taktika.js';
/* Поломка для проверки (tests/lico-i-pricel.mjs): false — пробел в паузе
   не снимает её, а уходит в прыжок, как будто паузы нет. */
export const PROBEL = { snimaetPauzu: true };
import { prosheStavit } from '../vvod/proshe.js';
import { krovPrimenit, krovStavit } from '../vvod/krov.js';
import { KROV } from '../mir/krov.js';
import { SLOVA } from '../vvod/slova.js';
import { $, input, audio, ui } from './osnova.js';
import { S } from './sostoyanie.js';
import { setToast, ustroystvo, znaki, syncElementButtons } from './ekran.js';
import { callScreen, pauseScreen } from './etazh.js';

/*
 * КАК КРУТИТЬ КАМЕРУ — подсказка в момент нужды (отзыв 22.10, п.36): один
 * раз (запоминается в браузере), когда мышь впервые наводят на кнопку
 * КАМЕРА — человек ищет, как повернуть. Пальцу не показывается: у него
 * кнопки камеры и есть способ. Кнопку не трогаем — только слушаем.
 */
const KAMERA_KAK = 'technomagic.podskazka.kamera.v1';
export function kameraKakPokazat() {
  if (ustroystvo() === 'palec') return false;
  const store = hranilishche();
  try { if (store && store.getItem(KAMERA_KAK)) return false; } catch { /* без хранилища — до перезагрузки */ }
  if (kameraKakBylo) return false;
  kameraKakBylo = true;
  try { if (store) store.setItem(KAMERA_KAK, '1'); } catch { /* без хранилища */ }
  /* Ответ на наведение (ищет, как повернуть) — сразу, поверх записки. */
  setToast(SLOVA.kameraKak, 6, 'otvet');
  return true;
}
let kameraKakBylo = false;
for (const id of ['camToggle', 'camctl']) {
  const el = $(id);
  if (el) el.addEventListener('mouseenter', kameraKakPokazat);
}

const knopka = {
  taktika: $('btnTaktika'),
  taktikaBar: $('taktikaBar'),
  proshe: $('prosheBtn'),
  krov: $('krovBtn'),
  talkPad: $('talkPad'),
};

function hranilishche() {
  try { return localStorage; } catch { return null; }
}

/* «Проще» применяется при загрузке: масштаб страницы и конусы прицела. */
prosheStavit(S.proshe, S.proshe.on, { root: document.documentElement, cone: AIM_CONE });

export function perekluchitProshe() {
  const on = prosheStavit(S.proshe, !S.proshe.on, {
    storage: hranilishche(), root: document.documentElement, cone: AIM_CONE,
  });
  audio.sfx('ui');
  /* Кровь следует за «Проще», пока человек сам её не выбирал. */
  krovPrimenit(S.krov, on, KROV);
  syncProshe();
  /* Экран звонка и пауза перерисовываются: на звонке в «Проще» — схема
     управления картинкой (src/vvod/skhema.js). */
  if (S.scene === 'call') callScreen();
  else if (S.scene === 'pause') pauseScreen();
  setToast(on ? SLOVA.prosheToastVkl : SLOVA.prosheToastVykl, 2.4, 'otvet');
}

/* Кровь применяется при загрузке: выбор человека или «не Проще». */
krovPrimenit(S.krov, S.proshe.on, KROV);

export function perekluchitKrov() {
  const on = krovStavit(S.krov, !S.krov.on, S.proshe.on, { storage: hranilishche(), mir: KROV });
  audio.sfx('ui');
  syncProshe();
  setToast(on ? SLOVA.krovVkl : SLOVA.krovVykl, 2, 'otvet');
}

function syncProshe() {
  if (knopka.krov) {
    const text = S.krov.on ? SLOVA.krovVkl : SLOVA.krovVykl;
    if (knopka.krov.textContent !== text) knopka.krov.textContent = text;
    knopka.krov.dataset.on = S.krov.on ? '1' : '0';
    /* «Комната» и деревня v2: на звонке одна кнопка — настройки только в паузе
       (разбор Fable п.2: «письмо с ПРОЩЕ и КРОВЬ» — лишний экран решений). */
    const pokazat = S.scene === 'pause' || (S.scene === 'call' && !(S.level && (S.level.komnata || S.level.derevnya2)));
    if (knopka.krov.hidden === pokazat) knopka.krov.hidden = !pokazat;
  }
  if (!knopka.proshe) return;
  const text = (S.proshe.on ? SLOVA.prosheVkl : SLOVA.prosheVykl)
    + (ustroystvo() === 'pad' ? SLOVA.proshePad(znaki()) : '');
  if (knopka.proshe.textContent !== text) knopka.proshe.textContent = text;
  knopka.proshe.dataset.on = S.proshe.on ? '1' : '0';
  /* Только в меню: звонок и пауза. */
  const show = S.scene === 'pause' || (S.scene === 'call' && !(S.level && (S.level.komnata || S.level.derevnya2)));
  if (knopka.proshe.hidden === show) knopka.proshe.hidden = !show;
}

if (knopka.proshe) {
  knopka.proshe.addEventListener('click', (event) => {
    event.currentTarget.blur();
    perekluchitProshe();
  });
}

if (knopka.krov) {
  knopka.krov.addEventListener('click', (event) => {
    event.currentTarget.blur();
    perekluchitKrov();
  });
}

/* =========================================================
   ГЕЙМПАД: ОСОБЫЕ НАЖАТИЯ
   ========================================================= */

let aZanyata = false;

function talkChoicesNow() {
  const view = S.world && talkNow(S.world);
  return view ? view.choices : null;
}

/*
 * Раз в кадр, сразу после input.read(): нажатия геймпада → коды игры
 * (src/vvod/geympad.js, padVKody). Обычные коды уже лежат в input — их
 * разбирают kadr.js и buildIntent, как клавиши. Особые — здесь.
 */
export function padKadr(raw) {
  const kniga = S.tomeVisible || S.logVisible;
  const choices = talkChoicesNow();
  const ctx = { kniga, ekran: !ui.veil.hidden, razgovor: Boolean(choices) };
  for (const kod of padVKody(input, ctx)) {
    /* A, нажатая на экране или в разговоре, не должна следующим кадром
       стать удержанием «выпустить» (пустой выпуск — «СНАЧАЛА НАБЕРИ»). */
    if (kod === 'VeilAction' || kod === 'TalkSay') aZanyata = true;
    if (kod === 'VeilAction') ui.veilAction.click();
    else if (kod === 'VeilSecond') { if (!ui.veilSecond.hidden) ui.veilSecond.click(); }
    else if (kod === 'Proshe') perekluchitProshe();
    else if (kod === 'KnigaSkhema') toggleSkhema();
    else if (kod === 'TalkUp' || kod === 'TalkDown') {
      /* Ответы и последней строкой УЙТИ — по кругу. */
      const n = (choices ? choices.length : 0) + 1;
      S.talkKursor = (S.talkKursor + (kod === 'TalkUp' ? -1 : 1) + n) % n;
      audio.sfx('ui');
    } else if (kod === 'TalkSay') {
      const choice = choices && choices[S.talkKursor];
      if (choice) S.pendingSay = choice.id;
      else S.pendingLeave = true;
    } else if (kod === 'TalkLeave') S.pendingLeave = true;
    else if (kod === 'TaktikaOn') {
      if (S.scene === 'play' && !kniga) taktikaVkl(S.taktika, S.world);
    } else if (kod === 'TaktikaOff') taktikaVykl(S.taktika, S.world);
  }

  if (aZanyata) {
    if (input.pad().derzhit('A')) raw.padFireHeld = false;
    else aZanyata = false;
  }

  /* Книга и журнал листаются любым стиком. */
  if (kniga) {
    const pad = input.pad();
    const y = (pad.hod.y || 0) + (pad.pricel.y || 0);
    if (y) {
      const card = (S.tomeVisible ? ui.tome : ui.zhurnal).querySelector('.tome-card');
      if (card) card.scrollTop += y * 14;
    }
  }
  return raw;
}

function toggleSkhema() {
  const box = $('tomeSkhema');
  if (box) box.open = !box.open;
}

/* T и кнопка СТОП — включить/выключить; выход выпускает набранное.
   ПРОБЕЛ (отзыв Сергея 22.10, п.31, второй круг: «пробел — прыжок в
   реальном времени; паузу снимать пробелом, только когда она включена»)
   паузу только СНИМАЕТ и при этом ничего не выпускает: время пошло,
   набранное осталось в руке. Без паузы пробел не берётся здесь вовсе — он
   прыжок (src/vvod/knopki-namerenie.js). В паузу входят T и СТОП. */
export function taktikaKlavisha() {
  const probel = S.scene === 'play' && S.taktika.on && PROBEL.snimaetPauzu && input.tookKey('Space');
  if (!input.tookKey('KeyT') && !probel) return;
  if (S.scene !== 'play' || S.tomeVisible || S.logVisible) return;
  if (S.taktika.on) taktikaVykl(S.taktika, S.world, { vypustit: !probel });
  else taktikaVkl(S.taktika, S.world);
  audio.sfx('ui');
}

/* =========================================================
   РАЗ В КАДР: ЗНАЧКИ, ПОЛОСА ПАУЗЫ, КУРСОР ОТВЕТОВ
   ========================================================= */

let bylo = '';
let byloSemya = '';

export function syncUpravlenie() {
  const dev = ustroystvo();
  const pad = input.pad();
  const semya = pad && pad.est ? pad.semya : byloSemya;
  if (dev !== bylo || semya !== byloSemya) {
    bylo = dev;
    byloSemya = semya;
    document.body.dataset.vvod = dev;
    syncElementButtons();
    if (ui.tomeOpen) {
      const kniga = SLOVA.knigaKnopka[dev];
      ui.tomeOpen.textContent = typeof kniga === 'function' ? kniga(znaki()) : kniga;
    }
    /* Подсказка на экране звонка и в паузе — под новое устройство. */
    if (S.scene === 'call' && !ui.veil.hidden) callScreen();
    else if (S.scene === 'pause' && !ui.veil.hidden) pauseScreen();
  }

  syncProshe();

  const on = Boolean(S.taktika && S.taktika.on && S.scene === 'play');
  if (document.body.classList.contains('is-taktika') !== on) document.body.classList.toggle('is-taktika', on);
  if (knopka.taktikaBar) {
    if (knopka.taktikaBar.hidden === on) knopka.taktikaBar.hidden = !on;
    if (on) {
      const bar = SLOVA.taktikaBar[dev];
      const text = typeof bar === 'function' ? bar(znaki()) : bar;
      if (knopka.taktikaBar.textContent !== text) knopka.taktikaBar.textContent = text;
    }
  }
  if (knopka.taktika) {
    const show = S.scene === 'play' && Boolean(S.world);
    if (knopka.taktika.hidden === show) knopka.taktika.hidden = !show;
    const label = on ? SLOVA.taktikaKnopkaVkl : SLOVA.taktikaKnopka;
    if (knopka.taktika.textContent !== label) knopka.taktika.textContent = label;
    knopka.taktika.dataset.on = on ? '1' : '0';
  }

  /* Разговор с геймпада: выбранный ответ подсвечен, под ответами — как. */
  const padTalk = dev === 'pad' && !ui.talk.hidden;
  const buttons = ui.talkChoices ? [...ui.talkChoices.children] : [];
  buttons.forEach((b, i) => {
    const focus = padTalk && i === S.talkKursor ? '1' : '0';
    if (b.dataset.focus !== focus) b.dataset.focus = focus;
  });
  if (knopka.talkPad) {
    if (knopka.talkPad.hidden === padTalk) knopka.talkPad.hidden = !padTalk;
    if (padTalk) {
      const text = SLOVA.padRazgovor(znaki());
      if (knopka.talkPad.textContent !== text) knopka.talkPad.textContent = text;
    }
  }
}
