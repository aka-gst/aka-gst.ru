/*
 * ТЕХНОМАГИЯ — обвязка: обработчики кнопок и окна (часть бывшего
 * src/main.js). Навешиваются при загрузке модуля; main.js импортирует
 * этот файл после всех остальных — порядок тот же, что был в main.js.
 */

import { HAB_ON, etoMesto, habUspeh, vDerevnyuIzMesta } from './hab.js';
import { CAMPAIGN } from '../levels.js';
import { kodEtazha } from './kod-etazha.js';
import { createWorld } from '../world.js';
import { createScore } from '../score.js';
import { ELEMENT_ORDER } from '../vendor/khimiya@1.4.1/magic.js';
import { cleanNick } from '../challenge.js';
import { journalNote, downloadJournal } from '../zhurnal.js';
import { $, renderer, input, audio, ui } from './osnova.js';
import { S, TREKER_KEY } from './sostoyanie.js';
import { rememberNick, refreshLink, hideVeil, setToast, byTouch } from './ekran.js';
import { startLevel, callScreen, hasNextFloor, pauseScreen, zanovoMozhno } from './etazh.js';
import { hideLog, toggleLog } from './razgovor.js';
import { hideTome, toggleTome } from './kniga.js';
import { updateHud } from './hud.js';
import { journal } from './sobytiya.js';
import { toggleMute, resize } from './kadr.js';
import { pereklyuchitKartu, spryatatKartu } from './karta-mira.js';
import { sleduyushcheeProhozhdenie, novayaIgra } from './derevnya.js';
import { kartinkaKvitancii } from './komnata.js';
import { menyuPoUmolchaniyu } from './menyu.js';

window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 120));

ui.veilAction.addEventListener('click', (event) => {
  audio.unlock();
  audio.sfx('ui');
  /* Снимаем фокус: иначе пробел в бою повторно нажимал бы эту кнопку. */
  event.currentTarget.blur();

  /* Хаб: пройденное место — обратно в деревню, к его двери (src/glavnoe/hab.js). */
  if (HAB_ON && S.scene === 'clear' && etoMesto()) { habUspeh(); vDerevnyuIzMesta(); return; }
  if (S.scene === 'menu') menyuPoUmolchaniyu();
  else if (S.scene === 'call') startLevel(S.level);
  else if (S.scene === 'dead') startLevel(S.level, { silent: true });
  else if (S.scene === 'clear') {
    S.attempts = 0;
    if (S.level.derevnya) { sleduyushcheeProhozhdenie(); return; }
    if (S.world.operation) {
      startLevel(S.level, { silent: true });
      return;
    }
    if (hasNextFloor()) {
      S.levelIndex += 1;
      /* Следующий этаж — уже не тот, на который звали: цель снимается. */
      S.challenge = null;
      S.level = CAMPAIGN[S.levelIndex];
      S.levelCode = kodEtazha(S.level);
      S.world = createWorld(S.level);
      S.score = createScore(S.level, 0);
      S.view = { x: S.world.player.x, y: S.world.player.y };
      renderer.invalidate();
      updateHud(true);
      callScreen();
    } else {
      startLevel(S.level, { silent: true });
    }
  } else if (S.scene === 'pause') { hideVeil(); S.scene = 'play'; }
});

ui.veilSecond.addEventListener('click', (event) => {
  audio.sfx('ui');
  event.currentTarget.blur();
  /* «Комната»: вторая кнопка квитанции — квитанция картинкой (src/glavnoe/komnata.js). */
  /* Хаб: проиграл в Сторожке — вторая кнопка «В ДЕРЕВНЮ» (приёмка 07.12). */
  if (HAB_ON && S.scene === 'dead' && etoMesto()) { vDerevnyuIzMesta(); return; }
  if (S.level && S.level.komnata && (S.scene === 'clear' || S.scene === 'dead')) { kartinkaKvitancii(); return; }
  if (S.scene === 'pause') { if (zanovoMozhno()) startLevel(S.level, { silent: true }); }
  else if (S.scene === 'clear') {
    if (S.level.derevnya) { novayaIgra(); return; }
    S.attempts = 0;
    if (S.world.operation && CAMPAIGN.length > 1) {
      S.levelIndex = 1;
      S.level = CAMPAIGN[S.levelIndex];
      S.world = createWorld(S.level);
      S.score = createScore(S.level, 0);
      S.levelCode = kodEtazha(S.level);
      S.view = { x: S.world.player.x, y: S.world.player.y };
      renderer.invalidate();
      updateHud(true);
      callScreen();
    } else startLevel(S.level, { silent: true });
  }
});

ui.codeBox.addEventListener('focus', () => ui.codeBox.select());

ui.nickBox.addEventListener('input', () => {
  const clean = cleanNick(ui.nickBox.value);
  if (ui.nickBox.value !== clean) ui.nickBox.value = clean;
  rememberNick(clean);
  refreshLink();
});

$('copyLink').addEventListener('click', async () => {
  refreshLink();
  ui.linkBox.select();
  try {
    await navigator.clipboard.writeText(ui.linkBox.value);
    setToast('ССЫЛКА СКОПИРОВАНА — ОТПРАВЬ ЕЁ', 2.4, 'otvet');
  } catch (error) {
    document.execCommand('copy');
  }
});

ui.linkBox.addEventListener('focus', () => ui.linkBox.select());

$('copyCode').addEventListener('click', async () => {
  ui.codeBox.select();
  try {
    await navigator.clipboard.writeText(ui.codeBox.value);
    setToast('КОД СКОПИРОВАН', 1.6, 'otvet');
  } catch (error) {
    document.execCommand('copy');
  }
});

/* На телефоне клавиши B нет — и обещать её на кнопке незачем. */
if (byTouch()) ui.tomeOpen.textContent = 'КНИГА';

ui.tomeOpen.addEventListener('click', () => { toggleTome(); ui.tomeOpen.blur(); });
ui.tomeClose.addEventListener('click', hideTome);
/* Кнопка ЖУРНАЛ — в шапке книги рядом с ЗАКРЫТЬ, того же класса (один
   ряд — один размер, свод п.13): журнал партии файлом в «Загрузки». */
{
  const zh = document.createElement('button');
  zh.type = 'button';
  zh.id = 'tomeJournal';
  zh.className = 'tome-close';
  zh.textContent = 'ЖУРНАЛ';
  zh.style.marginLeft = 'auto';
  ui.tomeClose.style.marginLeft = '0';
  ui.tomeClose.before(zh);
  zh.addEventListener('click', () => {
    journalNote(journal, S.world, 'knopka');
    if (downloadJournal(journal)) setToast('ЖУРНАЛ ПАРТИИ — В «ЗАГРУЗКАХ»', 2, 'otvet');
  });
}

/* Щелчок мимо карточки закрывает книгу: она перекрывает игру целиком, и
   искать кнопку в такой ситуации не должно быть обязательным. */
ui.tome.addEventListener('click', (event) => { if (event.target === ui.tome) hideTome(); });

ui.mute.addEventListener('click', () => {
  audio.unlock();
  toggleMute();
});

for (const element of ELEMENT_ORDER) input.bindButton($(`btn-${element}`), element);
input.bindButton($('btnAttack'), 'attack');
/* Монета (слой «б»): нажатие приходит в игру как 'Coin' (input.js). */
input.bindButton($('btn-coin'), 'Coin');
/* ГОВОРИТЬ (слой «г»): нажатие приходит как 'Talk' — та же дверь, что F. */
input.bindButton($('btn-talk'), 'Talk');
input.bindButton($('btn-dump'), 'Dump');
/* Высота (06.10): нажатия приходят как 'Jump' и 'Crouch' — те же двери,
   что пробел и C (namerenie.js). */
input.bindButton($('btnJump'), 'jump');
input.bindButton($('btnCrouch'), 'crouch');
/* УДАР посохом (06.10): нажатие приходит как 'Strike' — та же дверь, что V. */
input.bindButton($('btnStrike'), 'Strike');
input.bindButton($('btn-dump-shelf'), 'Dump');
/* СТОП — тактическая пауза (src/vvod/taktika.js): то же, что T. */
input.bindButton($('btnTaktika'), 'taktika');
/* Шапка заданий: открытое (самим или на время после смены) — свернуть;
   свёрнутое — раскрыть и держать, пока не свернёт сам. */
ui.trekerHead.addEventListener('click', () => {
  const open = S.trekerOpen || S.trekerDo > 0;
  S.trekerOpen = !open;
  S.trekerDo = 0;
  try { localStorage.setItem(TREKER_KEY, S.trekerOpen ? '1' : '0'); } catch { /* без хранилища — только до перезагрузки */ }
  S.trekerDrawn = null;
});
ui.questOpen.addEventListener('click', () => { toggleLog(); ui.questOpen.blur(); });
/* Карта (src/glavnoe/karta-mira.js): кнопка над СТОП и ✕ на самой карте. */
document.getElementById('kartaOpen')?.addEventListener('click', (e) => { pereklyuchitKartu(); e.currentTarget?.blur?.(); });
document.getElementById('kartaClose')?.addEventListener('click', () => spryatatKartu());
document.getElementById('miniKarta')?.addEventListener('click', (e) => { pereklyuchitKartu(); e.currentTarget?.blur?.(); });
ui.zhurnalClose.addEventListener('click', hideLog);
ui.zhurnal.addEventListener('click', (event) => { if (event.target === ui.zhurnal) hideLog(); });

document.addEventListener('visibilitychange', () => {
  if (document.hidden && S.scene === 'play') pauseScreen();
});

/* Первое касание экрана разрешает звук: без жеста браузер его не пустит. */
const wake = () => { audio.unlock(); window.removeEventListener('pointerdown', wake); };
window.addEventListener('pointerdown', wake);
