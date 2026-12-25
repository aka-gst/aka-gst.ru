import { appendVoiceInputResult, configureSpeechUtterance, createHandoffPayload, createVoiceInputSession, createWidgetState, finishVoiceInputSession, handoffFor, isClinicHost, markDemoLink, preparedQuestionCases, reachable, reduceWidgetState, resolveAnswer, widgetPresentation } from "./widget-contract.js?v=psy-widget-20261225-14";
import { createTalk, RECORDED_112, resolveWidgetPublicUrl } from "./router.js?v=psy-widget-20261225-14";
import { resolveVoiceClip } from "./voice-bank.js?v=psy-widget-20261225-14";

const isClinic = isClinicHost(location.hostname);
const PHONE = "+7 (911) 970-97-27";
const CALL_CENTER = `позвоните: ${PHONE}, ежедневно с 10:00 до 22:00`;
const ANY_SPECIALIST = "Не знаю — администратор поможет подобрать";
const UNCONFIRMED = `Не удалось подтвердить отправку. Нажмите ещё раз через минуту или ${CALL_CENTER}.`;
const bookingApiUrl = new URL("./booking/api/requests", import.meta.url).href;
const assistantApiUrl = new URL("./booking/api/ask", import.meta.url).href;
const eventsApiUrl = new URL("./booking/api/events", import.meta.url).href;

// Обезличенный счётчик сервера записи: только имя события и короткий ключ
// страницы — ни текста вопроса, ни контактов, ни адреса. Молча глохнет:
// сломать виджет на сайте центра он не вправе.
// Проверочный заход: адрес страницы с ?proverka — событие помечено и в сводку центра не идёт.
const isProverka = (() => { try { return new URLSearchParams(location.search).has("proverka"); } catch { return false; } })();
function track(event, page) {
  try {
    const body = { event, ...(page ? { page } : {}), ...(isProverka ? { proverka: 1 } : {}) };
    fetch(eventsApiUrl, { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => {});
  } catch {}
}
const pageKey = () => {
  const rest = location.pathname.replace(/^\/+|\/+$/g, "");
  return rest ? rest.replace(/[^a-z0-9]+/gi, "-").toLowerCase().slice(0, 40) : "home";
};

const stylesheet = document.createElement("link");
stylesheet.rel = "stylesheet";
stylesheet.href = new URL("./widget.css?v=psy-widget-20261225-14&theme=orion-blue-20260908", import.meta.url).href;
document.head.append(stylesheet);

// Правка хедера и заголовка героя переехала в отдельный, не-модульный
// файл orion-host-polish.js: она не про голосового помощника и не должна
// зависеть от того, загрузился ли он. Подключается прямым <script> в
// каждой странице orion-center.ru, см. rule про разрыв гита и правило
// 23а (своё неудобство чинить у себя). Настоящая причина наездов в шапке —
// дубль блока меню в самом Tilda-проекте (rec3822213101), см. комментарий
// в orion-host-polish.js.

const mount = document.createElement("div");
mount.innerHTML = `
  <section class="psy-widget" data-psy-widget data-assistant-host="live" data-open="false" aria-label="Помощник сайта">
    <button class="psy-widget-trigger" type="button" aria-label="Вам помочь?" aria-controls="psy-widget-panel" aria-expanded="false">
      <span aria-hidden="true">✦</span><span>Вам помочь?</span>
    </button>
    <aside class="psy-widget-panel" id="psy-widget-panel" aria-label="AI-администратор" hidden>
      <header class="psy-widget-head">
        <div><b>AI-администратор</b><span>Можно написать или спросить голосом</span></div>
        <div class="psy-widget-head-actions">
          <button class="psy-widget-voice-toggle" type="button">Выключить голос</button>
          <button class="psy-widget-fullscreen" type="button"></button>
          <button class="psy-widget-close" type="button" aria-label="Закрыть помощника" title="Закрыть">×</button>
        </div>
      </header>
      <div class="psy-widget-scroll">
      <div class="psy-widget-evaluation">
        <label for="psy-widget-evaluation-select">Частые вопросы</label>
        <select class="psy-widget-evaluation-select" id="psy-widget-evaluation-select">
          <option value="">Выберите вопрос</option>
        </select>
      </div>
      <div class="psy-widget-messages" aria-live="polite"></div>
      <section class="psy-widget-handoff-area" aria-label="Заявка в центр Орион-С">
        <button class="psy-widget-handoff-toggle" type="button" aria-expanded="false" aria-controls="psy-widget-handoff">Оставить заявку</button>
        <form class="psy-widget-handoff" id="psy-widget-handoff" hidden>
          <p><b>Запись, семинары и аренда</b><span>Расписание мероприятий уже опубликовано. Для личных консультаций пока нет общего календаря свободных окон: укажите желаемые дату и время — администратор согласует их со специалистом и свяжется с вами.</span></p>
          <label>Что вас интересует?
            <select name="requestKind" required>
              <option value="specialist">Консультация психолога</option>
              <option value="seminar">Семинар или программа</option>
              <option value="rental">Аренда зала или кабинета</option>
            </select>
          </label>
          <label><span data-handoff-subject-label>К кому или на что хотите записаться?</span>
            <input name="subject" list="psy-widget-specialists" maxlength="160">
            <datalist id="psy-widget-specialists">
              <option value="${ANY_SPECIALIST}"></option>
              <option value="Смирнова Юлия Сергеевна"></option>
              <option value="Сербина Людмила Николаевна"></option>
              <option value="Белозеров Евгений Владимирович"></option>
              <option value="Бутусова Елена Сергеевна"></option>
              <option value="Андреева Татьяна Владимировна"></option>
              <option value="Гайнулина Оксана Владимировна"></option>
              <option value="Извекова Ирина Владимировна"></option>
              <option value="Сатикова Светлана Валентиновна"></option>
            </datalist>
          </label>
          <div class="psy-widget-handoff-grid">
          <label>Желаемые дата и время
            <input name="requestedTime" maxlength="120" placeholder="Например: будни после 18:00" required>
          </label>
          <label>Ваше имя
            <input name="clientName" maxlength="80" autocomplete="name" placeholder="Как к вам обращаться" required>
          </label>
          </div>
          <label>Телефон, почта или Telegram
            <input name="contact" maxlength="160" autocomplete="email" placeholder="Телефон целиком, с кодом, почта или @ник" required>
          </label>
          <label>Комментарий
            <textarea name="comment" maxlength="500" rows="2" placeholder="Как с вами безопасно связаться. Диагнозы не пишите"></textarea>
          </label>
          <label class="psy-widget-consent">
            <input name="consent" type="checkbox" value="yes" required>
            <span>Я согласен передать указанный контакт администратору центра только для обработки этой заявки. <a href="https://orion-center.ru/privacy" target="_blank" rel="noopener noreferrer">Политика центра</a></span>
          </label>
          <button type="submit">Отправить заявку</button>
          <p class="psy-widget-handoff-status" aria-live="polite"></p>
        </form>
        <a class="psy-widget-payment" href="https://orion-center.ru/payment" target="_blank" rel="noopener noreferrer">
          <span>Перейти к оплате ↗</span>
          <small>После выбора и согласования услуги</small>
        </a>
      </section>
      </div>
      <p class="psy-widget-voice-status" aria-live="polite"></p>
      <form class="psy-widget-form">
        <label class="sr-only" for="psy-widget-question">Вопрос помощнику</label>
        <input id="psy-widget-question" maxlength="500" autocomplete="off" placeholder="Напишите вопрос" required>
        <button class="psy-widget-mic" type="button" aria-label="Задать вопрос голосом" aria-pressed="false">🎙</button>
        <button type="submit">Спросить</button>
      </form>
    </aside>
  </section>`;
document.body.append(mount);
track("page_view", pageKey());

// В снимке намеренно нет стороннего JavaScript Tilda. Возвращаем только
// безопасную механику мобильного меню, чтобы копия оставалась проходимой.
document.querySelectorAll(".t-menuburger").forEach((button) => {
  const record = button.closest(".t-rec");
  const menu = record?.querySelector("[data-menu='yes']");
  if (!menu) return;
  button.addEventListener("click", () => {
    const open = menu.classList.toggle("tmenu-mobile__menucontent_hidden");
    // toggle() выше возвращает наличие hidden-класса, поэтому раскрытие — !open.
    button.classList.toggle("t-menuburger-opened", !open);
    button.setAttribute("aria-expanded", String(!open));
  });
});

const root = mount.querySelector("[data-psy-widget]");
const trigger = root.querySelector(".psy-widget-trigger");
const panel = root.querySelector(".psy-widget-panel");
const closeButton = root.querySelector(".psy-widget-close");
const fullScreenButton = root.querySelector(".psy-widget-fullscreen");
const messages = root.querySelector(".psy-widget-messages");
const questionForm = root.querySelector(".psy-widget-form");
const questionInput = root.querySelector("#psy-widget-question");
const mic = root.querySelector(".psy-widget-mic");
const voiceToggle = root.querySelector(".psy-widget-voice-toggle");
const scroller = root.querySelector(".psy-widget-scroll");
const paymentLink = root.querySelector(".psy-widget-payment");
const voiceStatus = root.querySelector(".psy-widget-voice-status");
const evaluationSelect = root.querySelector(".psy-widget-evaluation-select");
const handoffToggle = root.querySelector(".psy-widget-handoff-toggle");
const handoffForm = root.querySelector(".psy-widget-handoff");
const handoffStatus = root.querySelector(".psy-widget-handoff-status");
const handoffKind = handoffForm.querySelector("[name='requestKind']");
const handoffSubject = handoffForm.querySelector("[name='subject']");
const handoffSubjectLabel = handoffForm.querySelector("[data-handoff-subject-label]");
let recognition = null;
let listening = false;

let triggerPositionFrame = 0;
function scheduleTriggerPosition() {
  if (triggerPositionFrame) return;
  triggerPositionFrame = window.requestAnimationFrame(() => {
    triggerPositionFrame = 0;
    positionMobileTrigger();
  });
}

function positionMobileTrigger() {
  trigger.style.removeProperty("--psy-widget-mobile-bottom");
  trigger.style.removeProperty("--psy-widget-mobile-left");
  trigger.style.removeProperty("--psy-widget-mobile-right");
  if (!window.matchMedia("(max-width: 620px)").matches || state.open) return;

  const triggerSize = Math.max(44, Math.round(trigger.getBoundingClientRect().width || 52));
  const safeBottom = 16;
  const sideInset = 12;
  const viewportHeight = window.innerHeight;
  const viewportWidth = window.innerWidth;
  const protectedRects = [];

  const protectedSelectors = [
    "#rec908825596 .t-btnflex",
    "#rec282570514 [data-elem-type='text']",
    "#rec282570514 [data-elem-type='button']",
    "#rec283637376 .t567__descr",
    "#rec283637377 a",
    "#rec504823956 iframe",
  ];
  document.querySelectorAll(protectedSelectors.join(","))
    .forEach((node) => {
      if (node.closest(".psy-widget") || ["SCRIPT", "STYLE"].includes(node.tagName)) return;
      const box = node.getBoundingClientRect();
      if (box.bottom < 0 || box.top > viewportHeight || box.width === 0 || box.height === 0) return;
      if (node.matches("a,button,input,select,textarea,iframe") || node.closest("[data-elem-type='button']")) {
        protectedRects.push(box);
        return;
      }
      if (!node.textContent.replace(/\s+/g, " ").trim()) return;
      const range = document.createRange();
      range.selectNodeContents(node);
      protectedRects.push(...range.getClientRects());
    });

  const overlapScore = (candidate) => protectedRects.reduce((sum, rect) => {
    const padded = { left: rect.left - 6, top: rect.top - 6, right: rect.right + 6, bottom: rect.bottom + 6 };
    return sum + Math.max(0, Math.min(candidate.right, padded.right) - Math.max(candidate.left, padded.left))
      * Math.max(0, Math.min(candidate.bottom, padded.bottom) - Math.max(candidate.top, padded.top));
  }, 0);

  const bottoms = [];
  for (let bottom = safeBottom; bottom <= Math.max(safeBottom, viewportHeight - triggerSize - 76); bottom += 68) bottoms.push(bottom);
  const candidates = ["right", "left"].flatMap((side) => bottoms.map((bottom) => {
    const left = side === "right" ? viewportWidth - sideInset - triggerSize : sideInset;
    return { side, bottom, left, right: left + triggerSize, top: viewportHeight - bottom - triggerSize, bottomEdge: viewportHeight - bottom };
  }));
  let best = candidates[0];
  let bestScore = Number.POSITIVE_INFINITY;
  for (const candidate of candidates) {
    const score = overlapScore({ left: candidate.left, right: candidate.right, top: candidate.top, bottom: candidate.bottomEdge });
    if (score < bestScore) {
      best = candidate;
      bestScore = score;
    }
    if (score === 0) break;
  }

  trigger.style.setProperty("--psy-widget-mobile-bottom", `${best.bottom}px`);
  trigger.style.setProperty("--psy-widget-mobile-left", best.side === "left" ? `${sideInset}px` : "auto");
  trigger.style.setProperty("--psy-widget-mobile-right", best.side === "right" ? `${sideInset}px` : "auto");
  trigger.dataset.dockSide = best.side;
  trigger.dataset.overlapScore = String(Math.round(bestScore));
}
let voiceInputSession = createVoiceInputSession();
let recognitionRestartTimer = null;
// Помощник не закрывает человеку страницу сам: на любой ширине он появляется
// только после явного нажатия на плавающую кнопку. На панели остаётся крестик.
let state = createWidgetState();
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const replyAudio = new Audio();
replyAudio.preload = "auto";
const voiceCapabilities = {
  recognitionAvailable: Boolean(Recognition),
  speechAvailable: typeof replyAudio.play === "function",
};
// Память разговора: о чём спросили и не было ли тревоги. Живёт, пока открыта страница.
const talk = createTalk();
// Голос включён с самого начала, как решил Сергей и как работает на сайте. Выключает его кнопка
// сверху, а разговор о насилии — сам: обидчик может быть рядом.
let voiceOn = true;
const widgetPublicUrl = (value) => markDemoLink(resolveWidgetPublicUrl(value, import.meta.url), isClinic);

function openHandoffFor(answer) {
  const { kind, subject } = handoffFor(answer);
  handoffKind.value = kind;
  track(handoffKind.value === "rental" ? "hall_open" : "booking_open");
  renderHandoffMode();
  handoffSubject.value = subject;
  handoffForm.hidden = false;
  handoffToggle.setAttribute("aria-expanded", "true");
  handoffToggle.textContent = "Скрыть форму";
  handoffForm.scrollIntoView({ behavior: "smooth", block: "nearest" });
  handoffSubject.focus({ preventScroll: true });
}

// Под ответом: записаться и позвонить; про оплату — оплатить. Под тревогой, номером карты
// и паролем этих кнопок нет: там важно другое.
function appendSupportActions(article, answer) {
  // Под мягким ответом на сайте центра есть запись — и только она.
  const soft = answer.kind === "doubt" && !answer.book;
  if (!answer.book && !soft && (["crisis", "empty"].includes(answer.kind) || answer.help === false)) return;
  const area = document.createElement("div");
  area.className = "psy-widget-followup-actions";
  const actions = document.createElement("div");
  actions.className = "psy-widget-followup-buttons";
  const booking = document.createElement("button");
  booking.type = "button";
  booking.dataset.supportAction = "booking";
  booking.textContent = "Помочь записаться";
  booking.addEventListener("click", () => openHandoffFor(answer));
  const second = document.createElement("a");
  if ((answer.sources || []).some(({ url }) => /\/payment$/.test(url))) {
    second.dataset.supportAction = "payment";
    second.href = "https://orion-center.ru/payment";
    second.target = "_blank";
    second.rel = "noopener noreferrer";
    second.textContent = "Помочь оплатить";
  } else {
    second.dataset.supportAction = "call";
    second.href = phoneUrl(PHONE);
    second.textContent = "Позвонить в центр";
  }
  actions.append(booking, ...(soft ? [] : [second]));
  area.append(actions);
  article.append(area);
}

// Телефон и 112 в ответе можно нажать. Сами телефоны их не подчеркнут: страницы центра
// выключают это для всего сайта (format-detection).
const phoneUrl = (number) => `tel:${number.replace(/[^+\d]/g, "")}`;
function textNode(text) {
  const paragraph = document.createElement("p");
  let from = 0;
  for (const { 0: number, index } of text.matchAll(/\+7 \(\d{3}\) \d{3}-\d\d-\d\d|\b112\b/g)) {
    const link = document.createElement("a");
    link.className = "psy-widget-call";
    link.href = phoneUrl(number);
    link.textContent = number;
    paragraph.append(text.slice(from, index), link);
    from = index + number.length;
  }
  paragraph.append(text.slice(from));
  return paragraph;
}

function callButton() {
  const call = document.createElement("a");
  call.className = "psy-widget-action psy-widget-urgent";
  call.href = "tel:112";
  call.textContent = "Позвонить 112";
  return call;
}

function messageNode(role, answer, { supportActions = false } = {}) {
  const article = document.createElement("article");
  article.className = `psy-widget-message ${role} ${answer.kind || ""}`;
  // Опасность: сначала одна фраза про 112 и кнопка звонка, потом всё остальное.
  if (answer.line) article.append(textNode(answer.line), callButton());
  if (answer.leadIn) article.append(textNode(answer.leadIn));
  if (answer.title) {
    const title = document.createElement("b");
    title.textContent = answer.title;
    article.append(title);
  }
  // Ниже ответа о беде — ответ на сам вопрос (more).
  for (const part of [answer, ...(answer.more ? [answer.more] : [])]) {
    const { text, sources = [], action } = part;
    const paragraph = textNode(text);
    if (part === answer.more) paragraph.className = "psy-widget-more";
    article.append(paragraph);
    // Ответ сайта сам назвал 112 в тексте: кнопка сразу под ним.
    if (part.callButton) article.append(callButton());
    if (!sources.length && !action) continue;
    const links = document.createElement("div");
    links.className = "psy-widget-links";
    for (const source of sources) {
      const link = document.createElement("a");
      link.href = widgetPublicUrl(source.url);
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = `${source.label} →`;
      links.append(link);
    }
    if (action) {
      const link = document.createElement("a");
      link.className = "psy-widget-action";
      link.href = widgetPublicUrl(action.url);
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = action.label;
      links.append(link);
    }
    article.append(links);
  }
  if (answer.followUp) {
    const followUp = document.createElement("p");
    followUp.setAttribute("data-supportive-followup", "");
    const question = document.createElement("strong");
    question.textContent = answer.followUp;
    followUp.append(question);
    article.append(followUp);
  }
  if (role === "assistant" && supportActions) appendSupportActions(article, answer);
  return article;
}

function appendMessage(role, answer, options) {
  const article = messageNode(role, answer, options);
  messages.append(article);
  showFromStart(article);
  return article;
}

// Ответ показываем с начала, а если влезает, то вместе с вопросом. Крутим только ленту окна:
// страница центра под ним стоит на месте.
function showFromStart(article, question = article) {
  const top = (node) => node.getBoundingClientRect().top;
  const both = article.getBoundingClientRect().bottom - top(question) <= scroller.clientHeight - 16;
  scroller.scrollTo({ top: scroller.scrollTop + top(both ? question : article) - top(scroller) - 8, behavior: "smooth" });
}

function render() {
  const presentation = widgetPresentation(window.innerWidth, voiceCapabilities);
  root.dataset.open = String(state.open);
  root.dataset.mode = presentation.mode;
  root.dataset.fullscreen = String(state.fullScreen);
  root.style.setProperty("--psy-widget-touch-target", `${presentation.minTouchTarget}px`);
  panel.hidden = !state.panelVisible;
  trigger.setAttribute("aria-expanded", String(state.open));
  fullScreenButton.title = state.fullScreen ? "Вернуть обычный размер" : "Увеличить окно";
  fullScreenButton.setAttribute("aria-label", fullScreenButton.title);
  fullScreenButton.innerHTML = state.fullScreen ? "↙<span>Уменьшить</span>" : "↗<span>Увеличить</span>";
  if (state.open && document.activeElement === trigger) questionInput.focus({ preventScroll: true });
  if (state.returnFocusToTrigger) trigger.focus();
  scheduleTriggerPosition();
}

function transition(action) {
  const wasOpen = state.open;
  state = reduceWidgetState(state, action);
  if (!wasOpen && state.open) track("assistant_open");
  if (wasOpen && !state.open) stopVoice({ announce: false }); // окно закрыли, чтобы не слышали
  render();
}

function setVoiceStatus(message) {
  voiceStatus.textContent = message;
}

function clearRecognitionRestartTimer() {
  if (recognitionRestartTimer) window.clearTimeout(recognitionRestartTimer);
  recognitionRestartTimer = null;
}

function setListeningState(active) {
  listening = active;
  root.dataset.listening = String(active);
  renderVoiceControl();
}

function renderVoiceControl() {
  const playing = voiceIsPlaying();
  mic.dataset.mode = playing ? "mute" : "mic";
  mic.textContent = playing ? "🔇" : "🎙";
  mic.setAttribute("aria-pressed", String(!playing && listening));
  mic.setAttribute("aria-label", playing
    ? "Выключить звук"
    : (listening ? "Слушаю. Нажмите ещё раз, чтобы остановить запись." : "Задать вопрос голосом"));
  mic.title = playing ? "Выключить звук" : "Задать вопрос голосом";
  voiceToggle.textContent = voiceOn || playing ? "Выключить голос" : "Включить голос";
}

function setVoicePlaying(active) {
  root.dataset.voicePlaying = String(active);
  renderVoiceControl();
}

function stopListening({ resetDraft = true } = {}) {
  clearRecognitionRestartTimer();
  if (resetDraft) voiceInputSession = createVoiceInputSession();
  setListeningState(false);
  if (recognition) {
    try {
      recognition.abort();
    } catch {
      // Браузер уже мог завершить распознавание сам.
    }
  }
}

let browserSpeech = null; // фраза, которую сейчас читает голос браузера
const SPEAKING = "Помощник отвечает. Выключить голос можно верхней кнопкой или пробелом.";

// Что произнести, когда доиграет текущая запись: после строки про 112 — сам ответ.
let afterClip = null;

function stopVoice({ announce = true } = {}) {
  afterClip = null;
  stopListening();
  replyAudio.pause();
  replyAudio.currentTime = 0;
  browserSpeech = null;
  window.speechSynthesis?.cancel();
  setVoicePlaying(false);
  if (announce) setVoiceStatus("Голос остановлен.");
}

function voiceIsPlaying() {
  return root.dataset.voicePlaying === "true" || !replyAudio.paused;
}

function voiceIsActive() {
  return listening || voiceIsPlaying();
}

// Запись из voice-bank всегда в приоритете — звучит живым голосом.
// Браузерный синтез — только запасной путь для вопросов без готовой записи
// (иначе виджет обещает озвучку и на них молчит).
function speakReplyWithBrowserVoice(answer) {
  if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
    setVoiceStatus("Ответ показан текстом: голос для этой темы ещё не записан.");
    return;
  }
  const { spokenText } = answer;
  if (!spokenText) return;
  stopVoice({ announce: false });
  const utterance = configureSpeechUtterance(new SpeechSynthesisUtterance(spokenText));
  browserSpeech = utterance;
  // Остановленная фраза тоже присылает end или error — уже поверх следующей.
  const on = (event, playing, status) => utterance.addEventListener(event, () => {
    if (browserSpeech !== utterance) return;
    setVoicePlaying(playing);
    setVoiceStatus(status);
  }, { once: true });
  on("start", true, SPEAKING);
  on("end", false, "");
  on("error", false, "Ответ показан текстом: браузеру не удалось включить озвучивание.");
  window.speechSynthesis.speak(utterance);
}

async function speakReply(answer, question) {
  const { voice } = widgetPresentation(window.innerWidth, voiceCapabilities);
  if (!voice.shouldSpeakReply) {
    setVoiceStatus(voice.fallbackMessage);
    return;
  }
  // Строка про 112 над обычным ответом: сперва записанный голос центра, потом сам ответ.
  const answerFollows = answer.line && !["crisis", "doubt"].includes(answer.kind);
  const clip = resolveVoiceClip(answerFollows ? { answer: { spokenText: RECORDED_112 } } : { question, answer });
  if (!clip?.src) {
    speakReplyWithBrowserVoice(answer);
    return;
  }
  stopVoice({ announce: false });
  replyAudio.src = new URL(clip.src, import.meta.url).href;
  replyAudio.currentTime = 0;
  if (answerFollows) afterClip = () => void speakReply({ ...answer, line: "" }, question);
  setVoicePlaying(true);
  setVoiceStatus(SPEAKING);
  try {
    await replyAudio.play();
  } catch {
    setVoicePlaying(false);
    setVoiceStatus("Ответ показан текстом. Нажмите микрофон или задайте следующий вопрос, чтобы продолжить.");
  }
}

replyAudio.addEventListener("ended", () => {
  const next = afterClip;
  afterClip = null;
  setVoicePlaying(false);
  setVoiceStatus("");
  next?.();
});
replyAudio.addEventListener("error", () => {
  setVoicePlaying(false);
  setVoiceStatus("Ответ показан текстом: аудиофраза временно недоступна.");
});

async function askServer(asked, signal) {
  const response = await fetch(assistantApiUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    // Проверочный заход (?proverka) и показ вне сайта центра — в сводку центра не идут.
    body: JSON.stringify({ ...asked, ...(isProverka || !isClinic ? { proverka: 1 } : {}) }),
    signal,
  });
  if (!response.ok) throw new Error(`помощник ответил ${response.status}`);
  return response.json();
}

let lastQuestion = 0;
async function ask(question, askedByVoice = false) {
  const value = question.trim();
  if (!value) return;
  const number = lastQuestion += 1;
  stopVoice({ announce: false }); // прошлый ответ вслух больше не дочитываем
  if (!askedByVoice) setVoiceStatus("");
  const asked = appendMessage("user", { text: value });
  // Поле освобождается сразу: ответ идёт по сети, и человек может писать следующий вопрос.
  // На телефоне поле отпускаем: клавиатура закрывает половину ответа.
  questionInput.value = "";
  if (window.matchMedia("(pointer: coarse)").matches) questionInput.blur();
  else questionInput.focus({ preventScroll: true });
  // Место под ответ занято сразу, поэтому два вопроса подряд не перепутают ответы.
  const place = appendMessage("assistant", { kind: "waiting", text: "Ищу ответ…" });
  place.dataset.waiting = "";
  const { quiet } = talk;
  const { later, ...answer } = await resolveAnswer(value, { send: askServer, talk });
  // Заговорил о побоях — звук выключаем: обидчик может быть рядом. Включить снова может он сам.
  if (talk.quiet && !quiet) voiceOn = false;
  renderVoiceControl();
  let reply = messageNode("assistant", answer, { supportActions: true });
  // Ответ сервера под ответом о беде приходит позже и встаёт ниже, не трогая сказанного.
  void later?.then((more) => {
    if (!more) return;
    const full = messageNode("assistant", { ...answer, more }, { supportActions: true });
    const reading = messages.children[messages.children.length - 1];
    const before = reading.getBoundingClientRect().top;
    reply.replaceWith(full);
    reply = full;
    if (number !== lastQuestion) scroller.scrollTop += reading.getBoundingClientRect().top - before;
  });
  const late = number !== lastQuestion; // человек уже спросил другое: не прокручиваем и не говорим поверх
  const reading = messages.children[messages.children.length - 1];
  const before = reading.getBoundingClientRect().top;
  place.replaceWith(reply);
  if (late) {
    // Ответ вырос выше того, что человек читает: возвращаем прочитанное на место.
    scroller.scrollTop += reading.getBoundingClientRect().top - before;
    return;
  }
  paymentLink.hidden = answer.kind === "crisis"; // под «звоните 112» предложение оплатить неуместно
  showFromStart(reply, asked);
  if (!state.open) return; // ответ пришёл в закрытое окно: вслух не читаем
  if (voiceOn || (askedByVoice && !talk.quiet)) void speakReply(answer, value);
  else if (askedByVoice) setVoiceStatus("Ответ показан текстом, без звука.");
}

function renderPreparedQuestions() {
  const groups = new Map();
  for (const item of preparedQuestionCases()) {
    if (!groups.has(item.category)) groups.set(item.category, []);
    groups.get(item.category).push(item);
  }
  for (const [category, items] of groups) {
    const group = document.createElement("optgroup");
    group.label = `${category} · ${items.length}`;
    for (const item of items) {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = item.question;
      option.dataset.question = item.question;
      group.append(option);
    }
    evaluationSelect.append(group);
  }
}

trigger.addEventListener("click", () => transition("trigger"));
closeButton.addEventListener("click", () => transition("close"));
fullScreenButton.addEventListener("click", () => transition("fullscreen"));
document.addEventListener("keydown", (event) => {
  if (event.code === "Space" && voiceIsActive()) {
    event.preventDefault();
    stopVoice();
    return;
  }
  if (event.key === "Escape" && state.open) transition("escape");
});
window.addEventListener("resize", render);
window.addEventListener("scroll", scheduleTriggerPosition, { passive: true });
questionForm.addEventListener("submit", (event) => {
  event.preventDefault();
  void ask(questionInput.value, false);
});
root.querySelectorAll("[data-question]").forEach((button) => button.addEventListener("click", () => void ask(button.dataset.question)));
voiceToggle.addEventListener("click", () => {
  const wasOn = voiceOn || voiceIsPlaying();
  voiceOn = !wasOn;
  if (wasOn) stopVoice({ announce: false });
  renderVoiceControl();
  setVoiceStatus(wasOn ? "Голос выключен." : "Следующий ответ прозвучит вслух.");
});
evaluationSelect.addEventListener("change", () => {
  const option = evaluationSelect.selectedOptions[0];
  if (!option?.dataset.question) return;
  void ask(option.dataset.question);
});
handoffToggle.addEventListener("click", () => {
  const expanded = handoffToggle.getAttribute("aria-expanded") !== "true";
  handoffToggle.setAttribute("aria-expanded", String(expanded));
  handoffForm.hidden = !expanded;
  if (expanded) track("form_shown");
  handoffToggle.textContent = expanded ? "Скрыть форму" : "Оставить заявку";
  if (expanded) handoffKind.focus({ preventScroll: true });
});
const handoffModes = {
  specialist: {
    label: "К какому психологу? Можно не выбирать",
    placeholder: "Не знаете — оставьте пустым",
  },
  seminar: {
    label: "Какой семинар или программа вас интересует?",
    placeholder: "Название или тема мероприятия",
  },
  rental: {
    label: "Какой зал или кабинет вам нужен?",
    placeholder: "Например: кабинет для консультации",
  },
};
function renderHandoffMode() {
  const mode = handoffModes[handoffKind.value] || handoffModes.specialist;
  handoffSubjectLabel.textContent = mode.label;
  handoffSubject.placeholder = mode.placeholder;
  handoffSubject.required = mode !== handoffModes.specialist;
}
handoffKind.addEventListener("change", renderHandoffMode);
renderHandoffMode();
if (!isClinic) handoffStatus.textContent = "Демонстрация: заявка в центр не отправится, можно писать что угодно.";
handoffForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const fields = new FormData(handoffForm);
  const payload = createHandoffPayload({
    requestKind: String(fields.get("requestKind") || ""),
    subject: String(fields.get("subject") || "").trim() || ANY_SPECIALIST,
    requestedTime: String(fields.get("requestedTime") || ""),
    clientName: String(fields.get("clientName") || ""),
    comment: String(fields.get("comment") || ""),
    contact: String(fields.get("contact") || ""),
    consent: fields.get("consent") === "yes",
  });
  if (!reachable(payload.contact)) {
    handoffStatus.dataset.state = "error";
    handoffStatus.textContent = "По этому контакту не ответить. Укажите телефон целиком, с кодом, почту или ник в Telegram.";
    handoffForm.querySelector("[name='contact']").focus();
    return;
  }
  if (!isClinic) {
    handoffStatus.dataset.state = "demo";
    handoffStatus.textContent = "Это демонстрация: заявка в центр не отправлена и нигде не сохранена. На сайте центра её получил бы администратор.";
    return;
  }
  const submitButton = handoffForm.querySelector("button[type='submit']");
  submitButton.disabled = true;
  handoffStatus.dataset.state = "pending";
  handoffStatus.textContent = "Отправляем заявку…";
  try {
    const response = await fetch(bookingApiUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      // Проверочный заход (?proverka) — в счёт заявок центра не идёт.
      body: JSON.stringify({ ...payload, ...(isProverka ? { proverka: 1 } : {}) }),
    });
    const result = await response.json();
    if (!response.ok) {
      handoffStatus.dataset.state = "error";
      handoffStatus.textContent = result.error || UNCONFIRMED;
      return;
    }
    const successText = `Заявка отправлена, её номер ${result.publicCode}. Администратор центра свяжется с вами. Когда именно, на сайте не сказано: если срочно, ${CALL_CENTER}.`;
    handoffForm.reset();
    handoffStatus.textContent = "";
    renderHandoffMode();
    handoffForm.hidden = true;
    handoffToggle.setAttribute("aria-expanded", "false");
    handoffToggle.textContent = "Оставить заявку";
    appendMessage("assistant", { kind: "success", text: successText });
  } catch {
    // Связь оборвалась: дошла заявка или нет, отсюда не видно. Молчать нельзя.
    handoffStatus.dataset.state = "error";
    handoffStatus.textContent = UNCONFIRMED;
  } finally {
    submitButton.disabled = false;
  }
});
if (!voiceCapabilities.recognitionAvailable) {
  mic.addEventListener("click", () => {
    if (voiceIsPlaying()) {
      stopVoice();
      return;
    }
    setVoiceStatus(widgetPresentation(window.innerWidth, voiceCapabilities).voice.fallbackMessage);
  });
} else {
  recognition = new Recognition();
  recognition.lang = "ru-RU";
  recognition.continuous = true;
  recognition.interimResults = true;

  const restartRecognition = () => {
    if (!listening || !recognition) return;
    try {
      recognition.start();
    } catch (error) {
      if (error?.name !== "InvalidStateError") {
        stopListening();
        setVoiceStatus("Не удалось продолжить запись. Попробуйте ещё раз или напишите вопрос текстом.");
      }
    }
  };

  recognition.addEventListener("result", (event) => {
    if (!listening) return;
    const finalFragments = [];
    const interimFragments = [];
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const result = event.results[index];
      const fragment = result[0]?.transcript?.trim();
      if (!fragment) continue;
      if (result.isFinal) finalFragments.push(fragment);
      else interimFragments.push(fragment);
    }
    voiceInputSession = appendVoiceInputResult(voiceInputSession, {
      finalFragments,
      interimFragment: interimFragments.join(" "),
    });
    if (!voiceInputSession.text) return;
    setVoiceStatus("Слушаю… Нажмите микрофон ещё раз, когда закончите вопрос.");
  });
  recognition.addEventListener("error", (event) => {
    const wasListening = listening;
    stopListening();
    if (!wasListening || event.error === "aborted") return;
    setVoiceStatus(event.error === "not-allowed"
      ? "Доступ к микрофону не разрешён. Напишите вопрос текстом."
      : "Не удалось распознать голос. Напишите вопрос текстом.");
  });
  recognition.addEventListener("end", () => {
    if (!listening) return;
    // Web Speech иногда сам закрывает короткую паузу. Сохраняем индикатор и
    // поднимаем следующий отрезок, пока пользователь не завершил мысль.
    clearRecognitionRestartTimer();
    recognitionRestartTimer = window.setTimeout(restartRecognition, 120);
  });
  mic.addEventListener("click", () => {
    if (voiceIsPlaying()) {
      stopVoice();
      return;
    }
    if (listening) {
      const finished = finishVoiceInputSession(voiceInputSession);
      voiceInputSession = finished.session;
      stopListening({ resetDraft: false });
      if (finished.question) {
        setVoiceStatus("Вопрос записан. Отправляю помощнику.");
        void ask(finished.question, true);
      } else {
        setVoiceStatus("Запись пуста. Нажмите микрофон и задайте вопрос.");
      }
      return;
    }
    stopVoice({ announce: false });
    voiceInputSession = createVoiceInputSession();
    setListeningState(true);
    setVoiceStatus("Слушаю… Нажмите микрофон ещё раз, когда закончите вопрос.");
    restartRecognition();
  });
}

renderPreparedQuestions();
appendMessage("assistant", { text: "Здравствуйте. Чем помочь?" });
render();
