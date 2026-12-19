/*
 * ТЕХНОМАГИЯ — разбор событий мира за кадр: звук, тосты, находки,
 * счётчик «Лестницы», подколы (часть бывшего src/main.js).
 */

import { systemicLabel } from '../systemic-room.js';
import { ELEMENTS } from '../vendor/khimiya@1.4.1/magic.js';
import { noteSpell, noteObservation, saveBook } from '../book.js';
import { zapisatOtkrytiya, tekstOtkrytiya } from '../zhurnal-mira.js';
import { pulse } from '../pulse.js';
import { traceEvent } from '../vendor/khimiya@1.4.1/trace.js';
import { stepOfUnlock, ladderPulses } from '../lestnica.js';
import { lockedHint, stackFullHint, posohPustHint } from '../hints.js';
import { unlockBanner } from '../znamya.js';
import { castLabel } from '../view3d/vid-zaklinaniy.js';
import { NAMES as RESIDENT_NAMES, questLog } from '../zhiteli.js';
import { createJournal, journalFrame } from '../zhurnal.js';
import { rasskazchikKadr, rasskazchikGovorit } from '../rasskazchik/podklyuchenie.js';
import { golosaKadr } from '../rasskazchik/golosa-podklyuchenie.js';
import { stroka as strokaKanala, strokaSvobodna } from './kanaly.js';
import { questToast, talkEventToast } from '../zhiteli-vid.js';
import { renderer, audio, book, ui, SFX_BY_EVENT } from './osnova.js';
import { S } from './sostoyanie.js';
import { setToast, byTouch, syncElementButtons, showFound, ustroystvo } from './ekran.js';
import { mignut } from './hab.js';
import { SLOVO_SOZDANNOGO } from '../mir/sozdannoe.js';
import { slovoChasti } from '../chasy.js';
import { clearScreen } from './etazh.js';
import { renderLog, zapomnitOtvet } from './razgovor.js';
import { jab, tutorFeed } from './obuchalka.js';
import { updateHud } from './hud.js';
import { sygratOkrik } from '../golos/okriki.js';
import { dostizheniyaKadr } from './dostizheniya.js';
import { mysliKadr } from './mysli.js';
import { TYURMA_SOBYTIYA, tyurmaTost } from './tyurma.js';
import { nachaloSobytie } from './nachalo.js';
import { mehanikiSobytie, mehanikaVyzvana } from './mehaniki.js';

/* События слоя «г», у которых есть слово на экране (zhiteli-vid.js). */
const TALK_EVENTS = new Set(['talk-refused', 'talk-close', 'guard-called', 'reakciya', 'obraz', 'errand', 'item-taken', 'cell-opened', 'released', 'hushed', 'coins', 'prosba', 'candle-lit', 'prosba-podnyal', 'prosba-sdelal', 'prosba-razbito']);
const TALK_SFX = { 'talk-open': 'ui', 'talk-refused': 'dry', 'guard-called': 'spot', 'item-taken': 'pickup', 'cell-opened': 'chain', released: 'exit', hushed: 'pickup', coins: 'pickup' };

/* Причина смерти словами мира (смерть и откат кольца). */
const SMERT_SLOVO = { fire: 'СГОРЕЛ', backfire: 'СГОРЕЛ', shock: 'УБИЛО ТОКОМ', shot: 'ПОДСТРЕЛИЛИ', melee: 'ЗАРУБИЛИ', body: 'СБИЛО ТЕЛОМ', wall: 'РАЗБИЛСЯ', obryv: 'СОРВАЛСЯ' };

export const journal = createJournal();

export function drainEvents() {
  journalFrame(journal, S.world, S.journalIntent);
  /* Рассказчик деревни (src/rasskazchik/): слушает те же события, только в «?derevnya». */
  const r = rasskazchikKadr(S, { ui, audio });
  /* Голоса навыков (этап 15, src/rasskazchik/golosa-podklyuchenie.js): только
     в свободную нижнюю строку — рассказчик и подсказки важнее. */
  golosaKadr(S, r, { stroka: strokaKanala, svobodno: () => strokaSvobodna() && !rasskazchikGovorit() });
  S.journalIntent = null;
  /* Видевший отказал в этом кадре — значит, следующий «страж позван»
     его, а не враньё Мефодия (других зовущих у мира нет). */
  let refusedSaw = false;
  for (const event of S.world.events) {
    /* След решения собирается здесь же: все правила, какие срабатывают,
       проходят через события, и второго места для этого не нужно. */
    traceEvent(S.trace, event);
    /* Подсказки основных механик: понял, неудача, вызов (src/glavnoe/mehaniki.js). */
    mehanikiSobytie(event);
    /* Банку Верховного ПУСКом не бросают (src/derevnya/nosha.js) — объяснить словами. */
    if (event.type === 'nosha' && event.what === 'ne-brosayu') setToast('БАНКУ НЕ БРОСАЮТ — НЕСИ ОСТОРОЖНО', 2);

    /* Счётчик «Лестницы» — до любых экранов: выход с ядром ниже уводит
       на итог, и событие, отправленное после, уже некому было бы
       отправить. */
    if (S.level.ladder) {
      for (const [name, data] of ladderPulses(S.meter, S.world, event)) pulse(name, data);
    }

    const name = SFX_BY_EVENT[event.type];
    if (name) audio.sfx(name, event);

    /* «Лаборатория» — витрина химии: звук есть, игрового шума нет —
       ни находок, ни тостов, ни подколов, ни счётчиков (src/laboratoriya.js). */
    if (S.level.laboratoriya) continue;

    /* Начало деревни v2: посох, уровень, договор (src/glavnoe/nachalo.js). */
    if (nachaloSobytie(event)) continue;

    const observation = noteObservation(book, event);
    if (observation) {
      showFound('НАБЛЮДЕНИЕ МИРА', observation.name, observation.note, '#7ffcff', { seconds: 2.4 });
      audio.sfx('spot');
    }

    if (event.type === 'daemon') {
      /* Очередь ушла в выстрел — метка «только что легла» больше ни к
         чему не относится и должна погаснуть вместе с ней. */
      S.landed = 0;

      audio.sfx(event.form === 'beam' ? 'beam' : event.form === 'nova' ? 'nova' : 'zap', event);
      /* Что выпущено — словом над героем 1.2 с (отзыв 04.10, п.17;
         vid-zaklinaniy.js). Только в объёмном виде: плоский принят. */
      if (renderer.castLabel) renderer.castLabel(castLabel(event));
      if (event.form === 'nova') vibrate(30);
      /* Отдача камеры (08.12, «удара и эффекта не чувствуется»): сила по
         числу стихий в выстреле и форме — луч и нова сильнее плевка. */
      if (renderer.cameraAct) {
        const sostav = String(event.substance || '').split('+').length;
        renderer.cameraAct({ tryaska: (event.form === 'nova' ? 0.16 : event.form === 'beam' ? 0.1 : 0.06) * (0.8 + 0.2 * sostav) });
      }

      /*
       * Находка объявляется один раз — в тот момент, когда случилась.
       * Именное заклинание перебивает вещество: если игрок сразу попал в
       * сигнатуру, важнее сказать про неё.
       */
      const found = noteSpell(book, event);
      if (found.signature) {
        showFound('НАЙДЕНО ЗАКЛИНАНИЕ', found.signature.name, found.signature.note, '#ffe14d', { seconds: 2.4 });
        audio.sfx('spot');
        vibrate([20, 40, 20]);
      } else if (found.substance) {
        /* Коротко и без пояснения (второй круг 27.10): пояснение — в книге. */
        showFound('НОВОЕ ВЕЩЕСТВО', found.substance.name, '', found.substance.colour, { seconds: 1.6 });
        audio.sfx('pickup');
      }
    } else if (event.type === 'backfire') {
      setToast(jab('backfire', 'ВСПЫШКА В ТЕСНОТЕ — СВОИМ ЖЕ'), 2.4);
    } else if (event.type === 'charge') {
      S.landed = event.size;
      updateHud(true);
    } else if (event.type === 'gust') {
      /* Ветер один никого не убивает — и сказать это надо ровно один раз,
         иначе игрок решит, что промахнулся. */
      setToast(jab('gust', 'ВЕТЕР НЕ УБИВАЕТ — ОН ОТПРАВЛЯЕТ'), 2);
      vibrate(8);
    } else if (event.type === 'grohot') {
      setToast(event.toast || 'ГРОХОТ ВО ДВОРЕ · ОДИН СТРАЖ ПОШЁЛ СМОТРЕТЬ', 2.8);
      if (event.zvuk) audio.sfx(event.zvuk);
    } else if (event.type === 'slam') {
      setToast(jab('slam', 'В СТЕНУ. СТЕНА НЕ МЯГЧЕ ЧЕЛОВЕКА'), 1.8);
      vibrate([14, 22]);
    } else if (event.type === 'fling') {
      /* Новый глагол, и о нём надо сказать: врагами можно бросаться. */
      setToast(jab('fling', 'ТЕЛО ТОЖЕ СНАРЯД'), 1.8);
      vibrate([10, 20]);
    } else if (event.type === 'sleep') {
      /*
       * Новый исход, которого игрок раньше не видел: он ударил, враг не
       * умер и при этом не отбился. Без слов это читается как промах,
       * а не как милосердие. Поэтому первая строка несёт факт, а не
       * шутку: не убит; поднимется ли он, сообщает само событие.
       */
      setToast(jab('sleep', event.permanent
        ? 'НЕ УБИТ — БЕЗ СОЗНАНИЯ. НЕ ПОДНИМЕТСЯ'
        : 'НЕ УБИТ — В ОТКЛЮЧКЕ. ЧЕРЕЗ ВРЕМЯ ВСТАНЕТ'), 2.4);
      vibrate(10);
    } else if (event.type === 'wake' && event.subdued) {
      /* Сбитого с ног в ближнем бою не объявляем — он встаёт каждые две
         секунды, и экран превратился бы в ленту. Объявляем только того,
         кого игрок сознательно оставил в живых. */
      setToast(jab('wake', 'ТОТ САМЫЙ. ПОДНЯЛСЯ'), 2);
      vibrate([8, 14]);
    } else if (event.type === 'held') {
      /* Промаха не было — был неподходящий удар, и сказать это надо
         сразу, иначе игрок решит, что игра его обманула. */
      setToast(jab('held', 'ДЕРЖИТ УДАР — НУЖЕН СОСТАВ, ДОРОГАЯ ФОРМА ИЛИ ДОБИВАНИЕ'), 2.2);
      vibrate(12);
    } else if (event.type === 'resist') {
      /* Держал мокрый плащ (05.10, src/podgotovka.js), а не своя стихия. */
      setToast(event.gear
        ? 'МОКРЫЙ ПЛАЩ — ОГОНЬ НЕ БЕРЁТ, ПОКА НЕ ВЫСОХНЕТ'
        : `${ELEMENTS[event.element].name} ЕГО НЕ БЕРЁТ — БЕЙ ДРУГИМ`, 1.8);
    } else if (event.type === 'sklad') {
      /* Склад плащей «Башни»: диверсия снимает подготовку (05.10). */
      setToast(event.what === 'ukraden' ? 'ПЛАЩИ УКРАДЕНЫ — СТРАЖЕ НЕЧЕМ ЗАКРЫТЬСЯ ОТ ОГНЯ'
        : event.what === 'sgorel' ? 'СКЛАД СГОРЕЛ — ПЛАЩЕЙ БОЛЬШЕ НЕТ'
          : 'СКЛАД РАЗБИТ — ПЛАЩЕЙ БОЛЬШЕ НЕТ', 2.6);
    } else if (event.type === 'plashch' && event.what === 'net') {
      setToast('ПЛАЩЕЙ НЕТ — СТРАЖ ВЕРНУЛСЯ НИ С ЧЕМ', 2.4);
    } else if (event.type === 'plashch' && event.what === 'vzyal') {
      setToast(jab('plashch', 'СТРАЖ НАДЕЛ МОКРЫЙ ПЛАЩ — ОГОНЬ НЕ ВОЗЬМЁТ, ПОКА НЕ ВЫСОХНЕТ'), 2.4);
    } else if (event.type === 'fear' && event.element === 'fire' && event.why !== 'ogon') {
      setToast(jab('fear', 'СТРАЖА ВИДЕЛА, КАК ГОРЯТ СВОИ, — ТЕПЕРЬ ОБХОДИТ ОГОНЬ'), 2.2);
    } else if (event.type === 'ignite' && event.player) {
      /* У горящего есть полсекунды и один выход — вода. Сказать об этом
         надо ровно один раз и ровно тогда, а не в подсказках перед боем. */
      setToast(jab('ignite', 'ГОРИШЬ — В ВОДУ ИЛИ В ГРЯЗЬ'), 1.6);
      S.selfHarm = { kind: 'fire', at: S.world.time };
      vibrate(20);
    } else if (event.type === 'locked') {
      setToast(lockedHint(event.element, event.later), 1.6, 'otvet');
    } else if (event.type === 'stack-full') {
      setToast(stackFullHint(event.limit), 1.6, 'otvet');
      mignut('#btnAttack');
    } else if (event.type === 'posoh-pust') {
      /* Пустой посох (src/mir/posoh.js): в момент нужды — что случилось,
         сколько ждать и чем бить сейчас. */
      setToast(posohPustHint(event, byTouch()), 1.8, 'otvet');
      vibrate([10, 30, 10]);
    } else if (event.type === 'unlock') {
      /*
       * Ступень пришла. Кнопки и подсказка управления узнают об этом
       * здесь же — они читают мир, но перерисовываются только по зову.
       * Находка объявляется крупно, как новое заклинание: это тоже то,
       * что надо заметить сейчас, а не прочитать потом.
       */
      syncElementButtons();
      updateHud(true);
      /* Отзыв 04.10, п.16: «ТЫ УЗНАЛ НОВЫЙ НАВЫК» большими буквами на
         каждую ступень, 1.8 с, сквозь знамя нажимается (znamya.js). */
      const banner = unlockBanner(event, ELEMENTS, byTouch());
      if (banner) showFound(banner.kicker, banner.name, banner.note, banner.colour, { big: true, seconds: banner.seconds, vazhnaya: true });
      audio.sfx('pickup');
      /* Шаг «Башни» — только в «Башне» (S.level.ladder): в деревне открытый ветер
         давал «ВЕТЕР → — СДУЙ САЖУ» без сажи и после тюрьмы без посоха (приёмка 04.12). */
      const start = S.level && S.level.ladder ? S.guide.start(stepOfUnlock(event), S.world) : null;
      if (start) setToast(start, 5, 'podskazka');
    } else if (event.type === 'plunge' && event.player) {
      setToast('ЛЁД РАСТАЯЛ — ВЫНЕСЛО НА КРАЙ, ТЫ МОКРЫЙ', 2.2);
    } else if (event.type === 'sozdano') {
      /* Лимит созданного по договору (src/mir/sozdannoe.js): число — честно. */
      setToast(`СОЗДАНО ${event.skolko} ИЗ ${event.limit} ПО ДОГОВОРУ`, 2);
    } else if (event.type === 'sozdannoe-rastayalo') {
      setToast(`ДОГОВОР: БОЛЬШЕ ${S.world && S.world.level ? S.world.level.dogovorSozdannogo : ''} НЕ СТОИТ — СТАРЫЙ ${SLOVO_SOZDANNOGO[event.kind] || 'МОСТ'} УШЁЛ ПОД ВОДУ`, 2.6);
    } else if (event.type === 'chast-dnya') {
      /* Часы деревни (src/chasy.js): новая часть суток — словом. */
      setToast(slovoChasti(event.chast), 2.4);
    } else if (event.type === 'shocked-self') {
      setToast(jab('shock', 'СВОЯ ЖЕ ЛУЖА ПОД ТОКОМ'), 2.4);
      S.selfHarm = { kind: 'shock', at: S.world.time };
    } else if (event.type === 'chain' && event.size > 1) {
      /* Цепь — единственное место, где одно нажатие стоит нескольких, и
         число обязано быть на экране: без него игрок не поймёт, что
         сделал что-то большее, чем обычный выстрел. */
      setToast(`ЦЕПЬ ×${event.size}`, 1.8);
      vibrate([15, 25, 15]);
    } else if (event.type === 'consequence') {
      setToast(`СВЯЗЬ ${event.actions} · ${systemicLabel(event.kind)}`, 1.8);
      vibrate(12);
    } else if (event.type === 'barrel') {
      /* Про воду больше не пишем: она теперь растекается на глазах, и
         подпись успевала объявить её раньше, чем она появлялась. */
      setToast('БОЧКА ВСКРЫТА', 1.4);
    } else if (event.type === 'power') {
      setToast(event.on ? 'ПИТАНИЕ ЕСТЬ — СИЛОВЫЕ ЗАКРЫЛИСЬ'
        : `ПИТАНИЯ НЕТ — СИЛОВЫХ ${event.doors} ОТКРЫЛОСЬ`, 2.4);
    } else if (event.type === 'panel') {
      /* Первый шум, который звучит не там, где игрок. Сказать об этом
         надо один раз: дальше он сам увидит, куда пошла стража. */
      if (event.точно) {
        /* Взлом — не громкая победа, а её отсутствие: сказать надо ровно
           то, чем он отличается, иначе игрок не поймёт, за что платил. */
        setToast(jab('hack', 'ВЗЛОМАНО — ЩИТОК ЦЕЛ, МОЖНО ВЕРНУТЬ'), 2.4);
        vibrate(10);
      } else {
        setToast(jab('panel', 'ЩИТОК ЗАМКНУЛО — ШУМ ТАМ, А НЕ ЗДЕСЬ'), 2.4);
        vibrate([12, 18, 12]);
      }
    } else if (event.type === 'lamp') {
      /* Слой «б»: лампа сменила состояние — сказать, что это значит для
         взгляда стражи, а не только что случилось с лампой. */
      if (event.how === 'doused') {
        setToast('ЛАМПА ПОГАСЛА — ЗДЕСЬ ТЕПЕРЬ ТЕНЬ', 2.2);
        audio.sfx('doused');
      } else if (event.how === 'broken') {
        setToast('ЛАМПА РАЗБИТА — ТЕМНО, НО ЗВОН СЛЫШАЛИ', 2.4);
        audio.sfx('glass');
      } else if (event.how === 'lit') {
        setToast('ЛАМПА ЗАЖЖЕНА — ЗДЕСЬ СНОВА ВИДНО', 2.2);
        audio.sfx('ignite');
      }
    } else if (event.type === 'witness') {
      /* Слой «в»: житель увидел — первый раз объяснить, что это значит и
         что с этим делать; дальше хватит «!» над ним. */
      setToast(jab('witness', 'ЖИТЕЛЬ ВИДЕЛ — БЕЖИТ К СТРАЖЕ. ПЕРЕХВАТИ'), 2.6);
      audio.sfx('spot');
    } else if (event.type === 'report') {
      setToast(event.kind === 'theft' ? 'ДОНЕСЛИ О КРАЖЕ: ТРЕВОГА' : 'ДОНЕСЛИ: ОБЫСК', 2.4);
      audio.sfx('spot');
      vibrate([10, 30, 10]);
    } else if (event.type === 'donos-proshchen') {
      /* Ранний донос (src/zakon/rozysk.js, RANNIY): правда, а не утешение —
         что простили и до какой минуты. */
      setToast(`ДОНЕСЛИ — СТРАЖ ПОКА ПРОСТИЛ НОВИЧКА. ПОСЛЕ ${Math.round(event.doSek / 60)}-Й МИНУТЫ ЗА ТАКОЕ — РОЗЫСК`, 3.2);
      audio.sfx('spot');
    } else if (event.type === 'witness-stopped') {
      setToast('СВИДЕТЕЛЬ НЕ ДОБЕЖАЛ', 1.8);
    } else if (event.type === 'pedestal-empty') {
      setToast('ПРОПАЖУ ЗАМЕТИЛИ — ОБЫСК У ПОСТАМЕНТА', 2.6);
      audio.sfx('spot');
    } else if (event.type === 'shoved') {
      /* Толчок (tolchok.js): сбит с ног на 0.7 с — управление вернётся само.
         Второй раз за 12 с — уже тревога, и это надо сказать до, а не после. */
      setToast(event.repeat ? 'ВТОРОЙ ТОЛЧОК — ТРЕВОГА'
        : jab('shove', 'СТРАЖ ОТТОЛКНУЛ. ПОЛЕЗЕШЬ ЕЩЁ — БУДЕТ БОЙ'), 2.4);
      audio.sfx('knock');
      vibrate([20, 20]);
    } else if (event.type === 'talk-say') {
      /* Ответ героя — плашкой в лестницу разговора (этап 11). */
      zapomnitOtvet(event.choice);
    } else if (event.type === 'speech' || event.type === 'warn' || event.type === 'grudge') {
      /* Лестница реакции (06.10, п.3.9, tolchok.js): слова стража — строкой
         над ним в мире (world.marks); здесь только звук на первую ступень. */
      if (event.type === 'warn') audio.sfx('ui');
      /* Окрик стража голосом, если записан и слышно (src/golos/okriki.js). */
      if (event.type === 'speech' && S.world) sygratOkrik(event.text, event, S.world.player,
        { zvukVyklyuchen: () => Boolean(audio && audio.isMuted && audio.isMuted()) });
    } else if (event.type === 'scream' || event.type === 'worried' || event.type === 'corpse-found'
      || event.type === 'sleeper-found' || event.type === 'woken') {
      /* Убит или оглушён — разные реакции (06.10, п.3.10, reakcii.js). */
      const REACT = {
        scream: 'ЖИТЕЛЬ ВИДЕЛ УБИЙСТВО — КРИЧИТ И БЕЖИТ К СТРАЖЕ',
        worried: 'ЖИТЕЛЬ ВИДЕЛ НАПАДЕНИЕ — ИДЁТ СКАЗАТЬ СТРАЖЕ',
        'corpse-found': 'НАШЛИ ТРУП — ТРЕВОГА',
        'sleeper-found': 'СТРАЖ ИДЁТ БУДИТЬ СПЯЩЕГО',
        woken: 'СПЯЩЕГО РАЗБУДИЛИ — ОБЫСК',
      };
      setToast(REACT[event.type], 2.2);
      if (event.type === 'scream' || event.type === 'corpse-found') audio.sfx('spot');
    } else if (event.type === 'coin-thrown') {
      audio.sfx('swing');
    } else if (event.type === 'coin') {
      /* Звон — по последствию, а не по нажатию (свод, 7п): сколько стражей
         его услышали. Ноль — тоже ответ: значит, бросил мимо слуха. */
      audio.sfx('pickup');
      setToast(event.heard ? `ЗВОН — УСЛЫШАЛИ: ${event.heard}` : 'ЗВОН — НИКТО НЕ УСЛЫШАЛ', 1.8);
    } else if (event.type === 'window-hint') {
      /* Высота (src/mir/vysota.js): упёрся в окно стоя и шагом. */
      setToast(byTouch()
        ? 'ОКНО: ПРИСЯДЬ И УПРИСЬ — ПРОЛЕЗЕШЬ ТИХО. С РАЗБЕГА — ВЫБЬЕШЬ, ГРОМКО'
        : 'ОКНО: C — ПРИСЯДЬ И УПРИСЬ, ПРОЛЕЗЕШЬ ТИХО. С РАЗБЕГА — ВЫБЬЕШЬ, ГРОМКО', 2.6, 'podskazka');
    } else if (event.type === 'fall') {
      setToast('С КРЫШИ НА МОСТОВУЮ — ГРОХОТ НА ВСЮ УЛИЦУ', 2);
      vibrate([14, 22]);
    } else if (event.type === 'jump' && event.run) {
      /* Прыжок с разбега (vysota.js) — отрыв слышен; на месте — тихо, как было. */
      audio.sfx('step', event);
    } else if (event.type === 'staff') {
      /* Удар посохом (src/mir/udar.js): попал — звук удара и слово, мимо —
         только свист замаха (staff-swing) и один раз — что это и как. */
      if (event.veshch) {
        /* По вещи (22.10): исход теми же словами, что подпись у курсора. */
        audio.sfx('impact', event);
        vibrate([12]);
        setToast(`ПОСОХОМ: ${event.veshch.slovo}`, 1.6);
      } else if (event.hit) {
        audio.sfx('impact', event);
        vibrate([18]);
        setToast(event.hit === 'guard' ? 'ПОСОХОМ: СТРАЖ СБИТ С НОГ — ВСТАНЕТ ЧЕРЕЗ 2 С' : 'ПОСОХОМ: ЖИТЕЛЬ УПАЛ — ЭТО НАПАДЕНИЕ', 1.6);
      } else if (!S.staffTold) {
        S.staffTold = true;
        setToast('УДАР ПОСОХОМ — ВПЛОТНУЮ, НА КЛЕТКУ', 1.6);
      }
    } else if (event.type === 'push-stuck') {
      setToast('ДАЛЬШЕ БОЧКА НЕ ЕДЕТ', 1.4);
    } else if (event.type === 'crouch') {
      setToast(event.on ? 'ПРИСЕЛ: ТИШЕ, НИЖЕ, С КРАЯ НЕ ШАГНЁШЬ' : 'ВСТАЛ', 1.2, 'otvet');
    } else if (event.type === 'coin-empty') {
      audio.sfx('dry');
      setToast('МОНЕТ НЕТ — ПОДБЕРИ УПАВШИЕ', 1.8, 'otvet');
    } else if (event.type === 'coin-picked') {
      audio.sfx('pickup');
      setToast(`МОНЕТА ПОДОБРАНА · В КАРМАНЕ ${event.left}`, 1.6);
    } else if (event.type === 'crystal') {
      setToast('КРИСТАЛЛ ОТДАЛ РАЗРЯД', 1.6);
    } else if (event.type === 'hay') {
      setToast('СОЛОМА ЗАНЯЛАСЬ', 1.6);
    } else if (event.type === 'engaged') {
      /* Тихая фаза кончилась, и сказать об этом надо один раз: дальше
         этаж ведёт себя как обычно, и объяснять это второй раз незачем. */
      setToast('ЭТО ВИДЕЛИ — ТЕПЕРЬ ОНИ ЗНАЮТ', 2);
    } else if (event.type === 'quest') {
      /* Слой «г»: задание сменило состояние — «ЗАДАНИЕ: МОЛОТ КУЗНЕЦА —
         ВЗЯТО». Взятое начинает вести стрелку само, сделанное и
         проваленное — перестаёт. Счётчик — уже выше, в ladderPulses. */
      const titles = S.world.zhiteli && S.world.zhiteli.izRedaktora
        ? Object.fromEntries(questLog(S.world).map((q) => [q.id, q.title])) : null;
      const text = questToast(event, titles);
      if (text) setToast(text, 3.2);
      if (event.state === 'vzyato' && event.id !== 'yadro') S.tracked = event.id;
      if (event.state !== 'vzyato' && S.tracked === event.id) S.tracked = null;
      audio.sfx(event.state === 'sdelano' ? 'exit' : event.state === 'provaleno' ? 'dry' : 'ui');
      if (S.logVisible) renderLog();
    } else if (TALK_EVENTS.has(event.type)) {
      /* Отказ, обрыв разговора, зов стражи, поручения жителей, монеты
         за слово — строкой (zhiteli-vid.js, talkEventToast). */
      if (event.type === 'talk-refused' && event.why === 'saw') refusedSaw = true;
      const text = talkEventToast(event, {
        names: RESIDENT_NAMES,
        line: event.type === 'talk-refused' && S.world.zhiteli && S.world.zhiteli.refusal ? S.world.zhiteli.refusal.line : null,
        refusedSaw,
      });
      if (text) setToast(text, event.type === 'talk-refused' ? 2.5 : 2.6);
      if (TALK_SFX[event.type]) audio.sfx(TALK_SFX[event.type]);
    } else if (event.type === 'nagrada') {
      /* Житель из редактора отдал награду (zhiteli/shablony.js). */
      setToast(event.vid === 'klyuch' ? 'КЛЮЧ ПОЛУЧЕН' : event.vid === 'monety' ? 'НАГРАДА: МОНЕТЫ' : 'НАГРАДА ПОЛУЧЕНА', 2.6);
      audio.sfx('pickup');
    } else if (event.type === 'dver-otperta') {
      /* Ключ жителя открыл дверь — идёт после «nagrada», строка важнее. */
      setToast('КЛЮЧ ПОДОШЁЛ — ДВЕРЬ ОТПЕРТА', 2.6);
    } else if (event.type === 'talk-open') {
      audio.sfx(TALK_SFX['talk-open']);
    } else if (TYURMA_SOBYTIYA.has(event.type)) {
      /* Тюрьма деревни: арест, пинки, двери, побег (src/glavnoe/tyurma.js). */
      const t = tyurmaTost(event, S.world);
      if (t) setToast(t.text, t.sek);
      if (t && t.sfx) audio.sfx(t.sfx);
    }

    tutorFeed(event);

    /* Подсказка ступени говорит последней: её строка важнее общей, и
       успех («РОВ ДЕРЖИТ») не должен тонуть под «СВЯЗЬ 3». */
    const said = S.guide.feed(S.world, event);
    if (said) setToast(said.text, said.success ? 2.4 : 4.5, 'podskazka');
    if (said && said.success) S.successUntil = S.world.time + 2;

    if (event.type === 'kill') {
      vibrate(12);
    } else if (event.type === 'death') {
      vibrate([40, 30, 90]);
      S.deathHold = 0.32;
      /* Кто и чем (прогон pD 16.12: «убили — не понял кто»): над героем —
         причина словами, над убийцей — метка (src/mir/smert.js, ktoUbil). */
      const w = S.world, pl = w && w.player;
      if (pl && w.marks) {
        w.marks.push({ x: pl.x, y: pl.y - 30, text: SMERT_SLOVO[event.cause] || 'ПОГИБ', big: true, life: 2.6, max: 2.6 });
        if (w.ubiyca) w.marks.push({ x: w.ubiyca.x, y: w.ubiyca.y - 34, text: 'ОН', big: true, life: 2.6, max: 2.6 });
      }
    } else if (event.type === 'ring-found') {
      /* Кольцо нашло героя (src/kolco.js): своей плашкой находки, а не
         тостом — тост в эти секунды говорит первую ступень лестницы. */
      /* Коротко (второй круг 27.10): что кольцо делает, говорит записка
         задания нижней строкой, а она ждёт, пока висит плашка. */
      /* Хаб (прогон новичков 15.12, 3/3): плашка «ОНО НАШЛО ТЕБЯ» посреди
         пролога ничего не говорила — в хабе одно слово над героем. */
      const pl = S.world && S.world.player;
      if (S.world && S.world.hab && pl && S.world.marks) S.world.marks.push({ x: pl.x, y: pl.y - 26, text: 'КОЛЬЦО', big: true, life: 2.4, max: 2.4 });
      else showFound('КОЛЬЦО ВОЗРОЖДЕНИЯ', 'ОНО НАШЛО ТЕБЯ', 'ЗАДАНИЕ «ЧЬЁ КОЛЬЦО?» — В ЖУРНАЛЕ', '#ffd27a', { seconds: 2.6, vazhnaya: true });
      audio.sfx('pickup');
    } else if (event.type === 'zamok' && event.gromko) {
      /* Замыкание гремит на всю деревню (стража слышит, src/derevnya/zamki.js) —
         и игрок должен: без тел в луже разряд был немой (замер 19.12: −60 дБ). */
      audio.sfx('chain');
    } else if (event.type === 'pole-treshchit') {
      /* Лужа коснулась поля под током (src/derevnya/zamki.js, vodaUPolya): треск до
         разряда — тот же звук, что у щитка, зовущего молнию. Выйти из воды. */
      audio.sfx('zap', { elements: ['bolt'] });
    } else if (event.type === 'shchitok-zov') {
      /* Щиток зовёт молнию — треск, тише вблизи не надо: громче, чем ближе. */
      audio.sfx('zap', { elements: ['bolt'] });
    } else if (event.type === 'ring-rewind') {
      /* Строка Сергея 18.12 («5 а»). Причину смерти уже говорит слово над
         героем (событие death, SMERT_SLOVO). */
      setToast('Кольцо дёрнуло назад. Ещё раз — аккуратнее', 3);
      /* Видно, куда вернуло: слово над героем (прогон 15.12 — «скачок как баг»). */
      const pr = S.world && S.world.player;
      if (pr && S.world.marks) S.world.marks.push({ x: pr.x, y: pr.y - 26, text: 'КОЛЬЦО', big: true, life: 2.4, max: 2.4 });
      audio.sfx('beamup');
      vibrate([20, 40, 20]);
    } else if (event.type === 'cleared') {
      setToast('ЭТАЖ ЧИСТ — К ВЫХОДУ', 3);
    } else if (event.type === 'dry') {
      mignut('#btn-fire, #btn-water, #btn-wind, #btn-earth, #btn-bolt');
      /* Пустой ПУСК — только щелчок посоха (SFX_BY_EVENT.dry), без строки:
         надписей-подсказок в ТехноМагии нет, что можно — из мира (Сергей
         27.10, через Рта 29.11; tests/entries.mjs держит). */
    } else if (event.type === 'exit') {
      clearScreen();
    }
  }
  /* Журнал открытий мира (27.10): что впервые реально сработало в кадре —
     строкой «ЗАПИСАНО В КНИГУ: …» (после всех тостов кадра — не перебьют) и
     в книгу (src/zhurnal-mira.js). */
  if (!S.level.laboratoriya) {
    const novye = zapisatOtkrytiya(book, S.world.events);
    if (novye.length) {
      saveBook(book);
      setToast(`ЗАПИСАНО В КНИГУ: ${novye.map(tekstOtkrytiya).join(' · ').toUpperCase()}`, 3);
      mehanikaVyzvana('zapisano-v-knigu');
      audio.sfx('spot');
    }
  }
  /* Достижения (src/dostizheniya/): после всех событий кадра — их тост ждёт
     знамя навыка и находку, а не перебивает их. */
  dostizheniyaKadr();
  /* Новая улика нити (src/kvesty/knizhka.js) — точка на КНИГЕ, без баннера. */
  mysliKadr();
}

function vibrate(pattern) {
  if (navigator.vibrate) {
    try { navigator.vibrate(pattern); } catch (error) { /* браузер против */ }
  }
}
