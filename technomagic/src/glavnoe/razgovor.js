/*
 * ТЕХНОМАГИЯ — разговор, задания слева и журнал заданий на экране
 * (слой «г»; часть бывшего src/main.js).
 */

import { trackerView, trackerKey } from '../treker.js';
import { talkTarget, talkNow, questLog, residentOf, NAMES as RESIDENT_NAMES } from '../zhiteli.js';
import { podpisVora } from './vor.js';
import { podpisSheptuna } from './sheptun.js';
import { zvanieGeroya } from '../navyki/zvanie.js';
import { talkPrompt, patienceLeft, questNext, questTarget, knownQuests, TALK_KEY } from '../zhiteli-vid.js';
import { audio, ui } from './osnova.js';
import { klyuchRepliki, sygratZhitelya, zamolchat } from '../golos/zhiteli.js';
import { S } from './sostoyanie.js';
import { byTouch, compactRow, setToast } from './ekran.js';
import { hideTome } from './kniga.js';
import { temaVybora, svgTemy, IMENA_TEM, gildiyaCveta, bezTochki } from '../razgovor-vid/temy.js';
import { polozhitLestnicu, zabytMesto } from '../razgovor-vid/lestnica.js';
import { napechatano } from '../razgovor-vid/oblako.js';

/* =========================================================
   РАЗГОВОР НА ЭКРАНЕ (слой «г»)
   =========================================================
   Каждый кадр: кнопка ГОВОРИТЬ в ряду стихий (тусклая — рядом никого,
   горит — житель в дальности, «УЙТИ» — идёт разговор), подпись у героя
   (world.talkPrompt — рисуют обе отрисовки), полоса разговора и цель
   ведомого задания для стрелки у края (world.questPin). Всё это —
   данные экрана в мире, как world.coinAim и world.locked: правила мира
   их не читают.
   ========================================================= */

export function syncTalk() {
  const has = Boolean(S.world && S.world.zhiteli);
  if (ui.talkBtn.hidden === has) ui.talkBtn.hidden = !has;
  if (ui.questOpen.hidden === has) ui.questOpen.hidden = !has;
  ui.daemons.dataset.talk = has ? '1' : '0';
  if (!has) {
    if (S.world) { S.world.talkPrompt = null; S.world.talkNear = null; S.world.questPin = null; }
    renderTalk(null);
    return;
  }

  const view = talkNow(S.world);
  /* В чужом теле (шептун) с жителями не говорят — говорит подпись захвата. */
  const near = view || S.world.zahvat || !S.world.player.alive || S.world.state !== 'play' ? null : talkTarget(S.world);
  S.world.talkNear = near;
  /* Имя — у самого жителя (деревня: «Никита · Шептуны»); список кампании —
     только для её жителей. Служебный id (zh:54,47) игроку не показывается
     никогда: он вылезал в деревне (замечено глазом 13.10). */
  const kto = near ? (residentOf(S.world, near)?.resident?.name || RESIDENT_NAMES[near] || 'ЖИТЕЛЬ') : '';
  /* Не с кем говорить — подпись вора: что сделает ПУСК (src/glavnoe/vor.js). */
  /* Шептун (src/glavnoe/sheptun.js) — первым у шептуна и в чужом теле;
     у остальных первым вор: так же решает ПУСК (src/mir/igrok.js). */
  const pusk = S.world.zahvat || zvanieGeroya(S.world) === 'shepot'
    ? (podpisSheptuna(S.world) || podpisVora(S.world)) : (podpisVora(S.world) || podpisSheptuna(S.world));
  S.world.talkPrompt = near ? { id: near, text: talkPrompt(String(kto).toUpperCase(), byTouch()) } : (view ? null : pusk);

  /* Текст кнопки меняется, а разметка — нет: палец, начавший касание на
     подписи, иначе терял бы touchend (как у монеты, syncCoinButton). */
  if (!ui.talkBtn.firstElementChild) ui.talkBtn.innerHTML = `<b>${TALK_KEY}</b><i></i>`;
  /* Палец в изометрии: «ГОВОРИТЬ» в 11 точках шире кнопки 49 точек —
     подпись «БЕСЕДА» (до 26.10 «ГОВОР.» — без точек в подписях, правило Сергея 23.10), над ней знак «…» (как облачко над жителем), в
     разговоре — «»» (style.css, data-glyph; приёмка Глаз 03.10). */
  const label = view ? 'УЙТИ' : compactRow() ? 'БЕСЕДА' : 'ГОВОРИТЬ';
  const text = ui.talkBtn.lastElementChild;
  if (text.textContent !== label) text.textContent = label;
  const glyph = view ? '»' : '…';
  if (ui.talkBtn.dataset.glyph !== glyph) ui.talkBtn.dataset.glyph = glyph;
  const nearFlag = view || near ? '1' : '0';
  if (ui.talkBtn.dataset.near !== nearFlag) ui.talkBtn.dataset.near = nearFlag;
  const armed = view ? '1' : '0';
  if (ui.talkBtn.dataset.armed !== armed) ui.talkBtn.dataset.armed = armed;

  renderTalk(view);
  S.world.questPin = S.tracked ? questTarget(S.world, S.tracked) : null;
}

/* =========================================================
   ЗАДАНИЯ НА ЭКРАНЕ СЛЕВА (отзыв Сергея 04.10, п.20; src/treker.js)
   =========================================================
   Отзыв 22.10, п.4: «плашка выглядит плохо и висит постоянно». Теперь:
     свёрнуто  — одна строка: название текущего задания и счёт (шапка);
     развёрнуто — под шапкой следующий шаг текущего и остальные взятые.
   Разворачивается само на TREKER_VID.pokazSek секунд, когда задание
   получено или его шаг сменился (сменился отпечаток trackerKey), и само
   сворачивается. Шапкой — раскрыть и держать / свернуть (knopki.js).
   Перерисовка — только когда сменился отпечаток: DOM не трогается каждый
   кадр. Строка — «вести стрелкой» (как ВЕСТИ в журнале).
     pokazSek  поломка для проверки: Infinity — не сворачивается никогда
               (tests/ui-treker.mjs обязан покраснеть).
   С 27.10 (отзыв «интерфейс и тексты — кошмар»: слева сверху три плашки
   подряд) задание само НЕ разворачивается (pokazSek = 0): слева сверху
   один блок — шкала и текущее задание строкой. Шаг словами жителя
   (записка «Кольцо нашло тебя само…») идёт ОДИН раз в нижнюю строку
   (src/glavnoe/kanaly.js, канал 'zapiska') и дальше живёт в журнале
   (ЗАДАНИЯ). Раскрыть список — шапкой, как было.
     zapiska   поломка для проверки: false — шаг не говорится вовсе. */
export const TREKER_VID = { pokazSek: 0, zapiska: true, zapiskaSek: 5 };
/* Какие шаги уже сказаны строкой (id задания + шаг) — один раз за загрузку. */
const skazano = new Set();

function trekerStroka(cls, text) {
  const el = document.createElement('span');
  el.className = cls;
  el.textContent = text;
  return el;
}

export function syncTracker(dt = 0) {
  const box = ui.treker;
  if (!box) return;
  const view = S.world && S.scene !== 'call' ? trackerView(S.world, S.tracked) : null;
  const show = Boolean(view && view.known);
  if (box.hidden === show) box.hidden = !show;
  if (!show) { S.trekerDrawn = null; S.trekerSled = null; S.trekerDo = 0; return; }
  const sled = trackerKey(view);
  if (sled !== S.trekerSled) {
    S.trekerSled = sled;
    S.trekerDo = TREKER_VID.pokazSek;
    /* Шаг текущего задания — один раз строкой внизу (не плашкой слева). */
    const r0 = view.rows[0];
    const metka = r0 ? `${r0.id}|${r0.next}` : '';
    if (TREKER_VID.zapiska && r0 && r0.next && !skazano.has(metka) && S.scene === 'play') {
      skazano.add(metka);
      setToast(r0.next, TREKER_VID.zapiskaSek, 'zapiska');
    }
  }
  if (S.trekerDo > 0) S.trekerDo = Math.max(0, S.trekerDo - dt);
  const open = Boolean(S.trekerOpen || S.trekerDo > 0);
  const key = `${open ? 1 : 0}${sled}`;
  if (key === S.trekerDrawn) return;
  S.trekerDrawn = key;
  box.dataset.open = open ? '1' : '0';
  ui.trekerHead.setAttribute('aria-expanded', open ? 'true' : 'false');
  const top = view.rows[0];
  ui.trekerHead.replaceChildren(
    trekerStroka('treker-kicker', 'ЗАДАНИЕ'),
    trekerStroka('treker-title', top ? `${top.tracked ? '➤ ' : ''}${top.title}` : (view.done ? 'ВСЁ ВЗЯТОЕ СДЕЛАНО' : 'НЕТ ВЗЯТЫХ')),
    trekerStroka('treker-schet', `${view.done}/${view.known} ${open ? '▾' : '▸'}`),
  );
  ui.trekerList.textContent = '';
  if (!open) return;
  view.rows.forEach((row, n) => {
    const li = document.createElement('li');
    li.dataset.id = row.id;
    li.dataset.tracked = row.tracked ? '1' : '0';
    /* Первая строка — шаг текущего (его название уже в шапке). */
    if (n > 0) {
      const title = document.createElement('b');
      title.textContent = `${row.tracked ? '➤ ' : ''}${row.title}`;
      li.append(title);
    }
    const next = document.createElement('span');
    next.textContent = row.next;
    li.append(next);
    li.addEventListener('click', () => {
      S.tracked = S.tracked === row.id ? null : row.id;
      audio.sfx('ui');
      S.trekerDrawn = null;
    });
    ui.trekerList.append(li);
  });
  if (!view.rows.length) {
    const li = document.createElement('li');
    li.className = 'treker-empty';
    li.textContent = view.done ? 'ВСЁ ВЗЯТОЕ СДЕЛАНО' : 'НЕТ ВЗЯТЫХ — ЖИТЕЛИ С «…»';
    ui.trekerList.append(li);
  }
  if (view.more) {
    const li = document.createElement('li');
    li.className = 'treker-empty';
    li.textContent = `ЕЩЁ ${view.more} — В ЖУРНАЛЕ`;
    ui.trekerList.append(li);
  }
}

function choiceButton(key, label, onPress, leave = false, tema = null) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = leave ? 'talk-choice talk-leave' : 'talk-choice';
  const b = document.createElement('b');
  b.textContent = key;
  const span = document.createElement('span');
  span.textContent = bezTochki(label);
  button.append(b);
  /* Тема ответа — значком слева (src/razgovor-vid/temy.js). */
  if (tema) {
    button.dataset.tema = tema;
    button.title = IMENA_TEM[tema];
    const znak = document.createElement('i');
    znak.className = 'talk-znak-mesto';
    znak.innerHTML = svgTemy(tema);
    button.append(znak);
  }
  button.append(span);
  button.addEventListener('click', (event) => {
    onPress();
    audio.sfx('ui');
    /* Фокус снимается: иначе пробел (выпуск) нажимал бы эту кнопку снова. */
    event.currentTarget.blur();
  });
  return button;
}

/*
 * РАЗГОВОР — ЛЕСТНИЦА ПЛАШЕК (этап 11, 27.10; src/razgovor-vid/).
 * Над головой жителя — его реплики плашками цвета гильдии (прошлые две
 * тусклее, нынешняя печатается по буквам, хвост к нему), между ними —
 * ответ героя бирюзой. Рядом с парой — ответы столбцом. Перестраивается
 * только при смене реплики; место — каждый кадр (житель и камера ходят).
 * Пока свидетель слушает — сколько ещё (6 с, zhiteli.js WITNESS_PATIENCE).
 */
const LENTA = { istoriya: [], seychas: null, vybory: new Map(), prezhnie: new Map(), gild: '', t0: 0 };
/* Сколько прошлых плашек над нынешней: на ПК две, на узком экране одна —
   лестница не съедает поле телефона (замер 27.10: доля поля 0,41 → 0,47);
   на низком (телефон боком, 390 в высоту) — ни одной: иначе ей нет места
   между шапкой и рядом стихий. */
const istoriyaMax = () => (window.innerHeight < 500 ? 0 : window.innerWidth < 560 ? 1 : 2);
/* Последние n плашек (n = 0 — ни одной: slice(-0) вернул бы все). */
const posledniye = (spisok) => { const n = istoriyaMax(); return n ? spisok.slice(-n) : []; };

/* Ответ героя (событие talk-say мира, src/glavnoe/sobytiya.js): в ленту,
   кнопкой ли, цифрой или геймпадом. */
export function zapomnitOtvet(id) {
  const text = LENTA.vybory.get(id) || LENTA.prezhnie.get(id);
  if (!text) return;
  if (LENTA.seychas) LENTA.istoriya.push(LENTA.seychas);
  LENTA.seychas = null;
  LENTA.istoriya.push({ kto: 'geroy', text });
  LENTA.istoriya = posledniye(LENTA.istoriya);
}

function plashka(z) {
  const el = document.createElement('p');
  el.className = 'talk-plashka';
  el.dataset.kto = z.kto;
  el.textContent = z.text;
  return el;
}

function renderTalk(view) {
  if (!view) {
    if (!ui.talk.hidden) {
      ui.talk.hidden = true;
      if (ui.talkLenta) ui.talkLenta.hidden = true;
      document.body.classList.remove('is-talking');
    }
    if (S.talkShown) zamolchat();
    S.talkShown = '';
    S.golosReplika = '';
    LENTA.istoriya = [];
    LENTA.seychas = null;
    zabytMesto();
    return;
  }
  const civ = residentOf(S.world, view.with);
  const key = `${view.with}|${view.node}|${view.line}|${view.choices.map((c) => c.id).join(',')}`;
  if (key !== S.talkShown) {
    S.talkShown = key;
    /* Новая реплика — курсор геймпада снова на первом ответе. */
    S.talkKursor = 0;
    zabytMesto();
    LENTA.gild = gildiyaCveta((civ && civ.resident && civ.resident.gildiya) || '');
    ui.talkName.textContent = view.name;
    /* Голос реплики, если записан (src/golos/zhiteli.js). */
    const uzel = civ && civ.resident.tree && civ.resident.tree.nodes && civ.resident.tree.nodes[view.node];
    /* Окно перерисовывается и при смене ответов (та же реплика) — голос
       трогаем только при смене самой реплики, иначе он обрывался на старте
       (замечено 13.10 у Дениса: ответы обновились — голос замолчал). */
    const golos = uzel ? klyuchRepliki(civ.resident.name, view.node, uzel.say, view.line) : null;
    const replika = `${view.with}|${view.node}|${view.line}`;
    if (replika !== S.golosReplika) {
      /* Прошлая реплика жителя (если герой её не перебил ответом) — в ленту. */
      if (S.golosReplika && LENTA.seychas) LENTA.istoriya = posledniye([...LENTA.istoriya, LENTA.seychas]);
      if (!S.golosReplika) LENTA.istoriya = [];
      S.golosReplika = replika;
      LENTA.seychas = { kto: 'zhitel', text: view.line };
      LENTA.t0 = performance.now();
      sygratZhitelya(golos, { zvukVyklyuchen: () => Boolean(audio && audio.isMuted && audio.isMuted()) });
      /* Строка печатается по буквам, а место под неё — сразу целиком. */
      const vidno = document.createElement('span');
      const ten = document.createElement('span');
      ten.className = 'talk-ten';
      ten.textContent = view.line;
      ui.talkLine.replaceChildren(vidno, ten);
    }
    if (ui.talkIstoriya) ui.talkIstoriya.replaceChildren(...LENTA.istoriya.map(plashka));
    for (const el of [ui.talk, ui.talkLenta]) if (el && el.dataset.gildiya !== LENTA.gild) el.dataset.gildiya = LENTA.gild;
    LENTA.prezhnie = LENTA.vybory;
    LENTA.vybory = new Map(view.choices.map((c) => [c.id, bezTochki(c.text)]));
    const uzelVybory = (uzel && uzel.choices) || [];
    ui.talkChoices.textContent = '';
    view.choices.forEach((choice, i) => {
      const tema = temaVybora(uzelVybory.find((c) => c.id === choice.id) || choice);
      ui.talkChoices.append(choiceButton(String(i + 1), choice.text, () => { S.pendingSay = choice.id; }, false, tema));
    });
    ui.talkChoices.append(choiceButton(TALK_KEY, 'УЙТИ', () => { S.pendingLeave = true; }, true));
  }
  /* Печать по буквам (та же скорость, что у облаков над головой). */
  const [vidno, ten] = ui.talkLine.children;
  if (vidno && ten) {
    const n = napechatano(view.line, (performance.now() - LENTA.t0) / 1000);
    if (vidno.textContent.length !== n) { vidno.textContent = view.line.slice(0, n); ten.textContent = view.line.slice(n); }
  }
  if (ui.talk.hidden) {
    ui.talk.hidden = false;
    if (ui.talkLenta) ui.talkLenta.hidden = false;
    document.body.classList.add('is-talking');
  }
  const wait = patienceLeft(S.world);
  const waitText = wait === null ? '' : `СЛУШАЕТ ЕЩЁ ${wait} С`;
  if (ui.talkWait.textContent !== waitText) ui.talkWait.textContent = waitText;
  if (ui.talkWait.hidden === Boolean(waitText)) ui.talkWait.hidden = !waitText;
  if (ui.talkLenta) polozhitLestnicu({ lenta: ui.talkLenta, otvety: ui.talk, screen: document.getElementById('screen') });
}

/* =========================================================
   ЖУРНАЛ ЗАДАНИЙ (слой «г»)
   =========================================================
   Как книга: слоем поверх, мир на это время стоит. Только то, что
   игрок взял; у взятого — следующий шаг словами жителя и ВЕСТИ:
   стрелка у края экрана (ukazatel.js) поведёт к молоту, клетке или
   кузнецу. Счётчик не трогается: взятие и сдача заданий уже уходят
   через ladderPulses (lestnica.js, questPulse).
   ========================================================= */

const STATE_SHORT = { vzyato: 'ВЗЯТО', sdelano: 'СДЕЛАНО', provaleno: 'ПРОВАЛЕНО' };

export function renderLog() {
  if (!S.world || !S.world.zhiteli) return;
  const all = questLog(S.world);
  const known = knownQuests(all);
  ui.zhurnalCount.textContent = `${known.filter((q) => q.state === 'sdelano').length}/${known.length} СДЕЛАНО`;
  ui.zhurnalList.textContent = '';
  for (const q of known) {
    const li = document.createElement('li');
    li.className = 'zhurnal-item';
    li.dataset.state = q.state;
    li.dataset.id = q.id;
    const top = document.createElement('div');
    top.className = 'zhurnal-top';
    const title = document.createElement('b');
    title.textContent = q.must ? `${q.title} · ГЛАВНОЕ` : q.title;
    const state = document.createElement('span');
    state.className = 'zhurnal-state';
    state.textContent = STATE_SHORT[q.state] || q.stateName;
    top.append(title, state);
    const next = document.createElement('p');
    next.className = 'zhurnal-next';
    next.textContent = questNext(S.world, q);
    const ways = document.createElement('span');
    ways.className = 'zhurnal-ways';
    ways.textContent = `РЕШЕНИЙ ${q.ways.length}: ${q.ways.join(' · ')}`;
    li.append(top, next, ways);
    if (q.state === 'vzyato' && questTarget(S.world, q.id)) {
      const track = document.createElement('button');
      track.type = 'button';
      track.className = 'zhurnal-track';
      track.dataset.on = S.tracked === q.id ? '1' : '0';
      track.textContent = S.tracked === q.id ? 'СТРЕЛКА ВЕДЁТ СЮДА — СНЯТЬ' : 'ВЕСТИ СТРЕЛКОЙ У КРАЯ';
      track.addEventListener('click', () => {
        S.tracked = S.tracked === q.id ? null : q.id;
        audio.sfx('ui');
        renderLog();
      });
      li.append(track);
    }
    ui.zhurnalList.append(li);
  }
  const unknown = all.length - known.length;
  ui.zhurnalMore.hidden = !unknown;
  ui.zhurnalMore.textContent = unknown ? `ЕЩЁ ${unknown} — У ЖИТЕЛЕЙ С «…» НАД ГОЛОВОЙ` : '';
}

function showLog() {
  if (!S.world || !S.world.zhiteli) return;
  if (S.tomeVisible) hideTome();
  renderLog();
  ui.zhurnal.hidden = false;
  S.logVisible = true;
}

export function hideLog() {
  ui.zhurnal.hidden = true;
  S.logVisible = false;
}

export function toggleLog() {
  if (S.logVisible) hideLog();
  else showLog();
}
