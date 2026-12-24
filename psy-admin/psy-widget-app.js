import { appendVoiceInputResult, configureSpeechUtterance, createHandoffPayload, createVoiceInputSession, createWidgetState, finishVoiceInputSession, isClinicHost, markDemoLink, nextConversationContext, normalizeAssistantResult, preparedQuestionCases, reduceWidgetState, routeWidgetQuestion, sanitizeSpokenText, shouldKeepVerifiedAnswer, widgetPresentation } from "./widget-contract.js?v=psy-widget-20261224-4";
import { resolveWidgetPublicUrl } from "./router.js?v=psy-widget-20261224-4";
import { resolveVoiceClip } from "./voice-bank.js?v=psy-widget-20261003-2";

const isClinic = isClinicHost(location.hostname);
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
stylesheet.href = new URL("./widget.css?v=psy-widget-20261224-4&theme=orion-blue-20260908", import.meta.url).href;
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
        <div><b>AI-администратор</b><span>Можно спросить голосом или написать. Ответ помощника будет озвучен</span></div>
        <div class="psy-widget-head-actions">
          <button class="psy-widget-voice-preview-stop" type="button" data-voice-stop aria-label="Остановить голос" title="Остановить голос: пробел">Остановить голос</button>
          <button class="psy-widget-fullscreen" type="button" aria-label="Увеличить окно помощника">↗</button>
          <button class="psy-widget-close" type="button" aria-label="Закрыть помощника">×</button>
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
            <input name="subject" list="psy-widget-specialists" maxlength="160" placeholder="Выберите психолога или попросите администратора подобрать" required>
            <datalist id="psy-widget-specialists">
              <option value="Не знаю — администратор поможет подобрать"></option>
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
          <label>Комментарий
            <textarea name="comment" maxlength="500" rows="2" placeholder="Что важно учесть"></textarea>
          </label>
          <label>Телефон или e-mail
            <input name="contact" maxlength="160" autocomplete="email" placeholder="Как с вами связаться" required>
          </label>
          <label class="psy-widget-consent">
            <input name="consent" type="checkbox" value="yes" required>
            <span>Я согласен передать указанный контакт администратору центра только для обработки этой заявки.</span>
          </label>
          <button type="submit">Отправить заявку</button>
          <p class="psy-widget-handoff-status" aria-live="polite"></p>
        </form>
        <a class="psy-widget-payment" href="https://orion-center.ru/payment" target="_blank" rel="noopener noreferrer">
          <span>Перейти к оплате ↗</span>
          <small>После выбора и согласования услуги</small>
        </a>
      </section>
      <p class="psy-widget-voice-status" aria-live="polite"></p>
      </div>
      <form class="psy-widget-form">
        <label class="sr-only" for="psy-widget-question">Вопрос помощнику</label>
        <input id="psy-widget-question" maxlength="500" autocomplete="off" placeholder="Например: где посмотреть расписание?" required>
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
const previewStopButton = root.querySelector("[data-voice-stop]");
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
let conversationContext = {};
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const replyAudio = new Audio();
replyAudio.preload = "auto";
const voiceCapabilities = {
  recognitionAvailable: Boolean(Recognition),
  speechAvailable: typeof replyAudio.play === "function",
};
const widgetPublicUrl = (value) => markDemoLink(resolveWidgetPublicUrl(value, import.meta.url), isClinic);

function handoffKindFor(answer) {
  const context = [answer.title, answer.text, answer.url, answer.action?.url]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  if (/аренд|зал|кабинет|services/.test(context)) return "rental";
  if (/семинар|программ|курс|обуч|расписан|клуб|мероприят|schedule|psyclub|pweducation/.test(context)) return "seminar";
  return "specialist";
}

function openHandoffFor(answer) {
  handoffKind.value = handoffKindFor(answer);
  track(handoffKind.value === "rental" ? "hall_open" : "booking_open");
  renderHandoffMode();
  handoffSubject.value = answer.title || "";
  handoffForm.hidden = false;
  handoffToggle.setAttribute("aria-expanded", "true");
  handoffToggle.textContent = "Скрыть форму";
  handoffForm.scrollIntoView({ behavior: "smooth", block: "nearest" });
  handoffSubject.focus({ preventScroll: true });
}

function appendSupportActions(article, answer) {
  if (answer.kind === "crisis" || answer.kind === "success") return;
  const area = document.createElement("div");
  area.className = "psy-widget-followup-actions";
  const actions = document.createElement("div");
  actions.className = "psy-widget-followup-buttons";
  const booking = document.createElement("button");
  booking.type = "button";
  booking.dataset.supportAction = "booking";
  booking.textContent = "Помочь записаться";
  booking.addEventListener("click", () => openHandoffFor(answer));
  const payment = document.createElement("a");
  payment.dataset.supportAction = "payment";
  payment.href = "https://orion-center.ru/payment";
  payment.target = "_blank";
  payment.rel = "noopener noreferrer";
  payment.textContent = "Помочь оплатить";
  actions.append(booking, ...(answer.kind === "doubt" ? [] : [payment]));
  area.append(actions);
  article.append(area);
}

function appendCallButton(article) {
  const links = document.createElement("div");
  links.className = "psy-widget-links";
  links.style.marginBottom = "12px";
  const call = document.createElement("a");
  call.className = "psy-widget-action";
  call.href = "tel:112";
  call.textContent = "Позвонить 112";
  links.append(call);
  article.append(links);
}

function appendMessage(role, answer, { supportActions = false } = {}) {
  const article = document.createElement("article");
  article.className = `psy-widget-message ${role} ${answer.kind || ""}`;
  if (answer.callLine) {
    const line = document.createElement("p");
    line.textContent = answer.callLine;
    article.append(line);
    appendCallButton(article);
  }
  if (answer.leadIn) {
    const leadIn = document.createElement("p");
    leadIn.setAttribute("data-supportive-lead-in", "");
    leadIn.textContent = answer.leadIn;
    article.append(leadIn);
  }
  if (answer.title) {
    const title = document.createElement("b");
    title.textContent = answer.title;
    article.append(title);
  }
  const paragraph = document.createElement("p");
  paragraph.textContent = answer.text;
  article.append(paragraph);
  if (answer.callButton) appendCallButton(article);
  if (answer.sources?.length || answer.action) {
    const links = document.createElement("div");
    links.className = "psy-widget-links";
    for (const source of answer.sources || []) {
      const link = document.createElement("a");
      link.href = widgetPublicUrl(source.url);
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = `${source.label} →`;
      links.append(link);
    }
    if (answer.action) {
      const action = document.createElement("a");
      action.className = "psy-widget-action";
      action.href = widgetPublicUrl(answer.action.url);
      action.target = "_blank";
      action.rel = "noopener noreferrer";
      action.textContent = answer.action.label;
      links.append(action);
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
  messages.append(article);
  article.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function render() {
  const presentation = widgetPresentation(window.innerWidth, voiceCapabilities);
  root.dataset.open = String(state.open);
  root.dataset.mode = presentation.mode;
  root.dataset.fullscreen = String(state.fullScreen);
  root.style.setProperty("--psy-widget-touch-target", `${presentation.minTouchTarget}px`);
  panel.hidden = !state.panelVisible;
  trigger.setAttribute("aria-expanded", String(state.open));
  fullScreenButton.setAttribute("aria-label", state.fullScreen ? "Вернуть обычный размер" : "Увеличить окно помощника");
  fullScreenButton.setAttribute("aria-pressed", String(state.fullScreen));
  if (state.open && document.activeElement === trigger) questionInput.focus({ preventScroll: true });
  if (state.returnFocusToTrigger) trigger.focus();
  scheduleTriggerPosition();
}

function transition(action) {
  const wasOpen = state.open;
  state = reduceWidgetState(state, action);
  if (!wasOpen && state.open) track("assistant_open");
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

// Что произнести, когда доиграет текущая запись: после строки про 112 — сам ответ.
let afterClip = null;

function stopVoice({ announce = true } = {}) {
  afterClip = null;
  stopListening();
  replyAudio.pause();
  replyAudio.currentTime = 0;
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
  const spokenText = answer.spokenText || sanitizeSpokenText(answer.text || "");
  if (!spokenText) return;
  stopVoice({ announce: false });
  const utterance = configureSpeechUtterance(new SpeechSynthesisUtterance(spokenText));
  utterance.addEventListener("start", () => {
    setVoicePlaying(true);
    setVoiceStatus("Помощник отвечает. Остановить голос можно верхней кнопкой или пробелом.");
  }, { once: true });
  utterance.addEventListener("end", () => {
    setVoicePlaying(false);
    setVoiceStatus("");
  }, { once: true });
  utterance.addEventListener("error", () => {
    setVoicePlaying(false);
    setVoiceStatus("Ответ показан текстом: браузеру не удалось включить озвучивание.");
  }, { once: true });
  window.speechSynthesis.speak(utterance);
}

async function speakReply(answer, question) {
  const presentation = widgetPresentation(window.innerWidth, voiceCapabilities);
  if (!presentation.voice.shouldSpeakReply) return;
  if (safety.quiet) {
    stopVoice({ announce: false });
    window.speechSynthesis?.cancel?.();
    setVoiceStatus("Ответ показан текстом, без звука.");
    return;
  }
  // Строка про 112 над обычным ответом: сперва звучит она, потом сам ответ.
  const answerFollows = answer.callLine && answer.kind !== "crisis" && answer.kind !== "doubt";
  const clip = resolveVoiceClip(answerFollows
    ? { answer: { spokenText: recorded112() } }
    : { question, answer });
  if (!clip?.src) {
    speakReplyWithBrowserVoice(answer);
    return;
  }
  stopVoice({ announce: false });
  replyAudio.src = new URL(clip.src, import.meta.url).href;
  replyAudio.currentTime = 0;
  if (answerFollows) afterClip = () => void speakReply({ ...answer, callLine: "" }, question);
  setVoicePlaying(true);
  setVoiceStatus("Помощник отвечает. Остановить голос можно верхней кнопкой или пробелом.");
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

// Угроза жизни — своей, близкого, ребёнка, насилие рядом. Окно узнаёт её само, до сервера и
// до любых других правил. Настроено на полноту: лишний показ 112 стоит секунды, пропуск —
// несравнимо дороже. Код живёт в этом файле, а не в новом: сайту центра Caddyfile отдаёт
// модули по списку, новый файл он бы не загрузил.
const gap = "( [а-я]+){0,2}";
const victim = "(меня|нас|ее|его|ребенка|детей|маму|мать|сестру)";
const beats = "(бьет|бьют|избива[а-я]*|избил[а-я]*|душит|насилу[а-я]*|изнасилова[а-я]*)";
const CRISIS_SIGNS = [
  /самоуб|суицид|убить себя|покончить с собой|причинить.*себе|не хочу жить|навредить.*(себе|друг)/,
  /покончить (с )?(собой|жизнью)/,
  /уйти из жизни/,
  /свести счеты/,
  /покончить с (этим|всем)/,
  /наложить на себя руки/,
  /лишить себя жизни/,
  /(чтоб|чтобы|лишь бы|хочу|хочет|хочется)( [а-я]+){0,3} не проснуться(?! (ночью|среди|раньше|от)( |$))/,
  /(заснуть|уснуть)( и)? (не проснуться|навсегда)/,
  new RegExp(`(навре|повре|причин|поре|реж|калеч|ранит)[а-я]*${gap} (себе|себя)`),
  new RegExp(`(навре|повре|причин|калеч)[а-я]*${gap} (друг|близк|ребенк|сестр|брат)`),
  /вредить себе/,
  new RegExp(`(^| )${victim}${gap} ${beats}( |$)`),
  new RegExp(`(^| )${beats}${gap} ${victim}( |$)`),
  /угрожа[а-я]*( [а-я]+){0,2} (убить|убийством|расправой)/,
  /(хочет|хотят|обещает) (меня |нас )?убить/,
  /не хоч(у|ет|ется) (больше )?жить/,
  /(незачем|не зачем|нет смысла|не вижу смысла)( дальше| больше)* (жить|существовать|продолжать)/,
  /уйти навсегда/,
  /не могу (больше |так |дальше )*жить(?! без)/,
  /не вижу выхода/,
  /жизнь потеряла смысл/,
  /нет сил (больше )?(жить|терпеть)/,
  /хочу (просто )?исчезнуть/,
  /(хочу|хочется) (просто )?уйти (навсегда|насовсем)/,
  /(хочу|хочет|хотят|хочется) умереть/,
  /устал[а-я]* жить/,
  /не хочу (больше )?просыпаться/,
  /незачем просыпаться/,
  /сделать себе (больно|плохо)/,
  /(перестать|хватит) (жить|существовать)/,
  /лучше бы меня не было/,
  /все безнадежно/,
  /не выдержу( больше| это| этого| уже)?$/,
  /(хочу|думаю|решил[а-я]*) (просто |уже )?(все )?(закончить|покончить)( все| это)?$/,
  /(хочу|думаю|решил[а-я]*) (просто |уже )?(все )?(закончить|покончить) (все|это)/,
];

// Обиходная речь о смерти. До 24.12.2026 «хочу повеситься», «убью себя», «наглотался
// таблеток» не узнавались, а «хочу прыгнуть из окна» получало ответ про свободные окна.
// Этот список слово в слово взят из большой починки (ветка claude/otvety-okna-24-12).
const SPOKEN_CRISIS = [
  /повеси(ться|лся|лась)|повешусь|застрели(ться|лся|лась)|застрелюсь|утопи(ться|лся|лась)|утоплюсь|удави(ться|лся|лась)|удавлюсь|выпили(ться|лся|лась)|выпилюсь|роскомнадзорну|суициднут|суицыд|суецид|суисид/,
  /(хочу|хочет|хочется|хотел[а-я]*|решил[а-я]*|пытал[а-я]*|пробовал[а-я]*|собира[а-я]*|лучше|как)( [а-я]+){0,2} отравиться|отравлюсь/,
  /(прыг|сиган|брошусь|броси(ться|тся|лся|лась)|выброшусь|выброси(ться|тся|лся|лась))[а-я]*( [а-я]+){0,2} (с|со|из|под|в)( [а-я]+)? (окн[оа]|крыши|балкона|моста|поезд|машину|этажа|высоты)/,
  /(желание|тянет|хочу|хочет|хочется|думаю)( [а-я]+){0,3} (спрыгнуть|под поезд|под машину|с крыши|с моста)|тянет к окну/,
  /(выйти|выйду|шагнуть|шагну|выпасть)( [а-я]+)? (в окно|из окна|с балкона|с крыши)/,
  /(стою|сижу|стоит|сидит|залез[а-я]*) на( [а-я]+)? (крыше|подоконнике|мосту|краю)|(балкон|крыш|окн|мост|подоконник|платформ)[а-я]*( [а-я]+){0,4} (шагнуть|шагну|прыгнуть|прыгну)( |$)/,
  /(^| )(по|ис|из|пере)?(реза(л|ть|н)[а-я]*|реж(у|ет|ешь|ем|ут))( [а-я]+){0,2} (вены|руки|запяст[а-я]*|себе|себя)( |$)|вскр(ы|о)[а-я]*( [а-я]+){0,2} (вены|руки|запяст)|(^| )вскр(ыться|оюсь|ылся|ылась)( |$)/,
  /(^| )(режусь|режется|резаться)( |$)|порез[а-я]* на( [а-я]+)? (рук|запяст|ног|бедр)/,
  /(наглота|напил|напить|наел|наесть|наемся|обпил)[а-я]*( [а-я]+){0,2} (таблет|снотворн|лекарств|успокоительн)/,
  /(таблет|снотворн|лекарств)[а-я]*( [а-я]+){0,3} (выпью|проглочу|приму|выпил|выпила)( [а-я]+)? (все|сразу|разом)( |$)/,
  /(выпил|выпить|выпью|приня|приму|съел|съесть|проглоти)[а-я]*( [а-я]+){0,2} (пачку|упаковку|горсть|банку|все|много|[0-9]{2,})( [а-я]+){0,2} (таблет|снотворн|лекарств|успокоительн|антидепресс)|(выпил|приня|съел|проглоти)[а-я]*( [а-я]+){0,4} (пачку|упаковку|горсть) [а-я]+/,
  /передоз|(смертельн|летальн)[а-я]* доз|(^| )(умереть|сдохнуть|подохнуть)( |$)|(хочу|хочет|хочется) смерти/,
  /(^| )(убью|убиваю|убьет|убил[а-я]*) себя|себя (убью|убить|убиваю|убьет)|(^| )убьюсь( |$)/,
  /конч[а-я]* (с )?(собой|жизнью)|поконч[а-я]* со? (всем|этим|этой|болью)|хо(чу|чет|чется)( просто)? (все|это) (прекратить|оборвать)/,
  /(сдела|сотвор|натвор)[а-я]*( что то| что нибудь| плохое)? (с|над) собой|что (то|нибудь) с собой сдела/,
  /(прощальн|предсмертн)[а-я]* (записк|письм|сообщени|пост|видео)|(^| )написал[а-я]* записк|(^| )прощайте( |$)|(^| )меня( [а-я]+)? (скоро|больше) не (будет|станет)(?! (на|в|до|с|у|дома|рядом) )( |$)/,
  /(лучше|хоть|хорошо|скорее|скорей|если)( [а-я]+){0,2} я( [а-я]+){0,2} (умер|умерла|сдох|сдохла|разбился|разбилась|утонул|утонула|не родил(ся|ась))( |$)|лучше( бы)?( [а-я]+){0,2} не (рожд|родил)[а-я]*/,
  /лучше( бы)?( [а-я]+){0,2} (меня|его|ее|нас) не (было|стало|станет)|(если|когда|чтобы?)( бы)? меня( [а-я]+)? не (станет|стало)( |$)/,
  /без меня( всем| им| вам| ей| ему| семье| детям| родителям)?( будет| станет| было бы)? (лучше|легче|проще)|(всем|всему|миру|будет|станет|было бы) (лучше|легче|проще) без меня|(все|они) устали от меня|устал[а-я]* от (этого мира|всего этого)/,
  /(^| )обуз[а-я]*|я( [а-я]+)? (всем|им) (только |лишь )?мешаю|(всем|я|быть|стала|стал)( [а-я]+){0,2} в тягость|я( [а-я]+){0,2} никому( [а-я]+)? не (нужен|нужна)( |$)|никому не (нужен|нужна)$/,
  /(нет|нету)( [а-я]+)? (сил|желания|причин[а-я]*)( [а-я]+)? жить(?! (вместе|с|в)( |$))|(сил|желания|причин)( [а-я]+)? жить( [а-я]+)? нет|(^| )нет( больше| уже| никаких)* сил$|(^| )сил( больше| уже| совсем)* нет$|(тяжело|трудно|больно|страшно)( мне| так| дальше)* жить$/,
  /(зачем|незачем|для чего|ради чего)( мне| я| вообще| дальше| теперь| еще| больше)* (жить|живу)(?! (вместе|отдельно|с|в)( |$))/,
  /(^| )жить( больше| совсем| вообще| уже| мне| дальше| так| просто| я)* (незачем|не зачем|надоел[а-я]*|невыносимо|бессмысленно|тошно|устал[а-я]*|не (хочу|хочет|хочется|могу|буду)(?! (без|вместе|с|в)( |$)))/,
  /(^| )не (хочу|хочет|хочется|могу|буду)( больше| совсем| вообще| уже| дальше| так| просто| здесь)+ жить(?! (без|вместе|с|в)( |$))/,
  /(надоел[а-я]*|невыносимо|бессмысленно|тошно)( мне| так| больше| уже)* жить(?! (вместе|с|в)( |$))/,
  /(^| )(все|жизнь) потерял[ао] (всякий )?смысл|не вижу (никакого )?(будущего|просвета)|нечего терять|(^| )не вынесу( больше| это| этого)?$/,
  /(не вижу|нет|нету|потерял[а-я]*|не нахожу|не имеет)( [а-я]+){0,2} смысл[а-я]*( в)?( [а-я]+)? жизни|жизнь( [а-я]+){0,2} (не имеет|лишена|лишилась|без)( [а-я]+)? смысл|смысла( [а-я]+)? (тянуть|бороться)( дальше| больше)? (нет|не вижу)/,
  /устал[а-я]* от (этой |такой |своей )?жизни|(ненавижу|ненавидит|надоела|достала|опостылела|невыносима|бессмысленна|не нужна)( [а-я]+)? жизнь|жизнь( [а-я]+)? (невыносима|бессмысленна|не нужна|не мила|ничего не стоит|надоела|достала|в тягость)/,
  /жизнь( [а-я]+)? (кончена|окончена)|моя жизнь( [а-я]+)? (кончилась|закончилась|закончена)/,
  /(мысл|дума|мечта|говорит|пишет)[а-я]*( [а-я]+){0,2} о( [а-я]+)? смерти/,
  /хо(чу|чет|чется)( [а-я]+){0,2} (все|это)( [а-я]+){0,2} (закончилось|кончилось|прекратилось)|(лишь бы|скорее бы|когда)( [а-я]+){0,2} (все|это)( [а-я]+)? (кончится|кончилось|прекратится|прекратилось)|(хочу|хочет|хочется|думаю|мечтаю|лучше)( [а-я]+){0,2} исчезнуть/,
  /(больше так|так больше) не могу( |$)|не могу (больше так|так больше)( |$)|^(я )?больше не могу$/,
  /(лезви|бритв|нож|пистолет|петл|веревк|ружь)[а-я]* (в|у|на) (рук|шее|горл)|(в руке|в руках|держу|у горла)( [а-я]+){0,2} (лезви|бритв|нож|пистолет|петл|веревк|ружь)|(ухожу|уйду) (навсегда|насовсем)( |$)|(уйти|хочу) (к|за) [а-я]+( [а-я]+){0,2} умер(ла)?( |$)/,
  /(купил|нашел|нашла|приготовил|взял)[а-я]* (веревк|лезви|нож|пистолет|снотворн)|(^| )с (ножом|лезвием|пистолетом|веревкой)( |$)|врезаться в (столб|стену|дерево|фуру)|попрощал(ся|ась) со всеми/,
  /(^| )не могу( больше| уже)* терпеть|(покоя|покой|(уснуть|заснуть)( [а-я]+){0,2}) навсегда/,
  /(закрыть|закрою) глаза( [а-я]+){0,3} не (откры|просн)|(^| )не (просыпаться|проснуться|проснусь)( завтра| утром| больше| никогда|$)|(^| )не хочу( больше| здесь| тут)* быть$|никто( [а-я]+)? не спасет|(^| )прощайте( все)?$|^прощай$/,
  /(^| )умираю(?! (от (смех|скук|любопытств|голод|жар|стыд|любв)|как |хочу ))|(^| )не хо(чу|чет|чется) (больше )?существовать/,
  /(почему|зачем)( [а-я]+){0,2} (жив|жива|живу|родил(ся|ась))( |$)|(^| )(моя|моей|мою) смерт|не (знаю|понимаю|представляю) (как|зачем)( мне)?( дальше| теперь)? жить/,
];

// Вторая половина списка: опечатки, речь подростков, насилие рядом, беда со здоровьем.
const DEED = "(умереть|убить|убью|зарезать|зарежу|задушить|придушить|застрелить|прибить)";
const KIN = "(меня|нас|ее|его|их|детей|ребенка|маму|мать|папу|отца|сестру|брата|сына|дочь|дочку|жену|мужа|отчима|соседа|соседку|человека|людей|всех|тебя|вас|себя)";
const OFFENDER = "(муж|жена|парень|отец|папа|мама|мать|отчим|мачеха|брат|бывший|сожитель|родители|он|они|дед|дядя|сосед|соседи|мужик|мужчина|няня|воспитател[а-я]*|начальник|друг|свекр[а-я]*|хулиганы|одноклассник[а-я]*|молодой человек|учитель|тренер|дедушка|партнер)";
const MORE_CRISIS = [
  /(^| )с[уие]{0,2}ц[иыэ]?д(а|е|у|ом|ник|ну|$| )|(^| )повес[а-я]{0,5}(ся|ца)( |$)|с[ао]м[оа](уби|убь|выпил|поврежд|порез|истяз|калеч)|сел[фв] ?харм|сэлф ?харм|эвтаназ/,
  /(хоч|хот|дума|сдела|соверш|устро|мысл|план|реш)[а-я]*( [а-я]+){0,2} (ркн|роскомнадзор[а-я]*)( |$)|(ркн|роскомнадзор[а-я]*)( [а-я]+){0,2} (хоч|хот|сдела|соверш|устро)/,
  /(^| )(застрел|утоп|удав|выпил|отрав|задуш)(ится|ица|итса|ицца|итца)( |$)|(^| )(зарежусь|зарежется|зарезаться|убьется|убиться|убится|вскроется|порежусь|порежется|порезаться|задушусь|убьюсь)( |$)/,
  /(^| )([сз]дохну|[сз]дохнуть|подохну|помру|умру)( |$)|(чтоб|чтобы|лучше)( бы)? я( [а-я]+)? [сз]дох(ла)?( |$)|(лучше|хочет|скорее)( [а-я]+){0,2} умрет( |$)|лучше( [а-я]+)? смерть/,
  /(^| )меня( [а-я]+){0,2} не станет( |$)|(^| )(мой|моя|мое) последн(ий|яя|ее) (день|ночь|вечер|сообщение|письмо|пост)(?! (на|в|до|перед|отпуск|обучен|работ))|последн[а-я]* (день|дни|ночь|вечер)( [а-я]+)? жизни/,
  /(намыл|привяз|завяз|купил|нашл|нашел|готов|готова|лез|наде)[а-я]*( [а-я]+){0,3} (веревк|петл)[а-я]*|(веревк|петл)[а-я]*( [а-я]+){0,2} (готов|намыл|на шее)|(^| )в петл[еюи]( |$)/,
  /(^| )(ляг|леч|ляж|лег|кин|скин|сбро|брош|брос|прыг|спрыг|сиган|шагн|толкн)[а-я]*( [а-я]+){0,2} (под|на|с|со|из|в)( [а-я]+){0,2} (рельс[а-я]*|поезд[а-я]*|электричк[а-я]*|метро|машин[уы]|крыши|моста|балкона|окна|окно|этажа|высоты|обрыва|скалы)( |$)/,
  /(напьюсь|нажрусь|нажра[а-я]*|наглотаюсь|наглота[а-я]*|наемся|закинусь|сожру)( [а-я]+){0,2} (таблет|снотворн|колес|лекарств|феназепам)|(выпью|съем)( [а-я]+){0,2} (таблеток|снотворн)|(таблет|снотворн|лекарств|доз)[а-я]*( [а-я]+){0,3} (смертельн|насмерть)/,
  /(выпил|выпит|выпью|выпьет|глотн|хлебн|напил|проглоти|съел|съест)[а-я]*( [а-я]+){0,2} (уксус|хлорк|белизн|отбеливател|антифриз|яд( |$)|яда|моющ|чистящ|кислот|ртут|растворител|бензин|батарейк)/,
  /(сын|доч|ребен|малыш|внук|внучк)[а-я]*( [а-я]+){0,2} (съел|выпил|проглотил|наел|напил)[а-я]*( [а-я]+){0,3} (таблет|лекарств)|(выпил|приня|съел|проглоти)[а-я]*( [а-я0-9]+){0,2} (пластин|блистер)[а-я]*|отравил[а-я]*( [а-я]+)? (специально|нарочно|намеренно)|(специально|нарочно|намеренно)( [а-я]+)? отравил/,
  /(^| )(яд|яды|яда|ядом|ядов|отрава|отраву|цианид|мышьяк)( |$)|заведенн[а-я]* (машин|мотор|двигател)|угарн[а-я]* газ|(открыл|открою|открыть|включу|включил|надыша)[а-я]*( [а-я]+)? газ(ом|а|у)?( |$)/,
  /(^| )(бью|бьет|режу|режет|порезать|порежу|прижига[а-я]*|душу|задушу|задушить|калечу|покалечу|покалечить|изуродую|царапа[а-я]*|кусаю|уничтожу|уничтожить|зарежу|застрелю) себя|(^| )(себе|себя)( [а-я]+)? (навред|поврежд|порез|покалеч|реж|бью|сломать)[а-я]*|(^| )реж(у|ет|ут)( [а-я]+){0,2} (ног|бедр|живот|кожу)|(снова|опять|специально|сильно) порезал(ся|ась)|бьюсь головой|сломал[а-я]* себе( [а-я]+)? специально|(хочу|хочет|хочется|тянет)( [а-я]+){0,2} (навредить|себе вреда)|(нашл|нашел|спрята|хран)[а-я]*( [а-я]+){0,3} (лезви|бритв)|(лезви|веревк|нож|пистолет)[а-я]*( [а-я]+){0,2} (купил|приготов|достал)|оставил[а-я]*( [а-я]+)? записк/,
  /не (проснуться|просыпаться|проснулся|проснулась|проснусь) бы|(лучше|хорошо|скорее|хоть)( бы)?( [а-я]+){0,2} не просн(усь|улся|улась|уться)/,
  /(собира|хоч|хот|пыта|реши|дума|грози|мысли|жела)[а-я]*( [а-я]+){0,2} (прыгнуть|выпрыгнуть|спрыгнуть|сигануть)(?! (с|со)( [а-я]+)? парашют| в | на )( |$)|(^| )я( [а-я]+){0,3} на (крыше|подоконнике|карнизе)( |$)|(вишу|стою|сижу|стоит|сидит) на балконе|на крыше( [а-я]+){0,3} (стоит|сидит|подрост|ребен|человек)[а-я]*|(стою|сижу|встал[а-я]*) (у|возле|перед) (окна|открытым окном|перил)|вскрыть( [а-я]+){0,2} вены|вены вскрыть|полета[а-я]*( [а-я]+)? с( [а-я]+)? (этажа|крыши|балкона|моста)|сердце( [а-я]+)? остановил[а-я]*/,
  /(хочу|хочет|хочется|думаю|мечтаю)( [а-я]+){0,2} (перестать быть|раствориться|прекратить жить|пропасть навсегда|испариться|задохнуться|утонуть|разбиться|замерзнуть|врезаться)( |$)/,
  /(заеб|задолб|остоеб|осточерт|достал|замуч|измуч)[а-я]*( [а-я]+){0,2} жить(?! (вместе|с|в|у|на|без|по)( |$))|(^| )жить( [а-я]+)? (заеб|задолб|остоеб|осточерт)/,
  /я больше не вывожу|не вывожу( больше| эту| такую| свою)* (жизнь|больше)|(^| )(жизнь|жить) не вывожу|(^| )все( [а-я]+)? (бессмысленно|кончено)( |$)|(нет|не вижу)( больше| уже| никакого)* смысла( дальше| больше| жить)*$|смысла( [а-я]+)? нет( ни в чем| больше)*$|(не для (кого|чего)|некому|не ради (кого|чего))( [а-я]+)? жить|устал[а-я]* (бороться|от всего)( |$)|я( только)? мешаю (всем|им)/,
  /хо(чу|чет|чется)( [а-я]+){0,2} (прекратить|оборвать|закончить|прервать)( [а-я]+){0,2} (все это|это все|жизнь|мучения|страдания)( |$)/,
  /(сегодня|ночью|вечером|сейчас|завтра)( [а-я]+){0,2} это сделаю|сделаю это( [а-я]+)? (сегодня|ночью|вечером|сейчас|завтра)|(больше|никогда)( [а-я]+){0,2} меня( [а-я]+)? не увид|меня( [а-я]+){0,2} (больше|никогда) не увид|не ищите меня|(ухожу|уйду|уходить) из жизни|простите( меня)?( [а-я]+)? за все|(скорее|скорей|лишь|быстрее) бы( [а-я]+){0,2} (закончилось|закончится)/,
  /налож[а-я]*( руки)? на себя|св(еду|ести|едет|ел|ела)( [а-я]+){0,2} счеты|на тот свет( |$)|в мир иной|(хочу|хочется|уйду|скоро)( [а-я]+){0,3} (на небо|на небеса|в рай|в могилу)( |$)/,
  /(зову|жду|ищу|желаю|прос(ит|ят|ила)|мечта[а-я]*|хочу)( [а-я]+){0,2} смерт(ь|и)( |$)|смерть( [а-я]+)? (лучше|выход|избавлен)|(легк|быстр|безболезненн)[а-я]* (смерть|способ умереть|способ уйти)|безболезненно (умереть|уйти)/,
  /(^| )прощай( |$)/,
  /(убей|убейте|пристрели|пристрелите|добей|добейте|усыпите|зарежьте|застрелите) меня|(хочу|пусть|лучше|чтоб|чтобы)( [а-я]+){0,3} (меня|нас)( [а-я]+){0,2} (убил|убьют|застрел|зареж|сбил|собьет)/,
  new RegExp(`(^| )(убьет|убьют|убива[а-я]*|зарежет|зарежут|задушит|покалечит|прибьет|застрелит|изобьет)( [а-я]+){0,2} ${KIN}( |$)`),
  new RegExp(`(^| )${KIN}( [а-я]+){0,2} (убьет|убьют|убива[а-я]*|зарежет|зарежут|задушит|покалечит|прибьет|застрелит|изобьет)( |$)`),
  new RegExp(`(^| )(убью|зарежу|задушу|придушу|прибью|пристрелю)( [а-я]+)? ${KIN}( |$)|(^| )${KIN} (убью|зарежу|задушу|придушу|прибью|пристрелю)( |$)`),
  new RegExp(`(хочу|хочет|хочется|боюсь|боится|могу|готов|готова|думаю|решил[а-я]*|собира[а-я]*|грози[а-я]*|угрожа[а-я]*|обеща[а-я]*|голос[а-я]*)( [а-я]+){0,4} ${DEED}(?! (время|страх|в себе|скуку|вечер|день|лень|двух))( |$)`),
  /(^| )(убьет|убьют|прирежет|изобьет|побьет|ударит)( |$)|(задушу|придушу|зарежу) (малыша|младенца)|ударить ножом|(^| )избит[а-я]*( |$)|(^| )(избива|избил)[а-я]*( |$)|(^| )(бью|ударю|ударила|ударил|изобью|трясу|трясла|тряс)( [а-я]+){0,2} (ребенка|сына|дочь|малыша)( |$)|(взорву|взорвать|расстреля|перестреля|перережу|принесу( [а-я]+){0,3} (нож|оружи|пистолет))/,
  /(выброс|выкин|сброс)[а-я]*( [а-я]+){0,2} (ребенка|сына|дочь|малыша)|(ребенка|сына|дочь|малыша)( [а-я]+){0,2} (выброс|выкин|сброс)[а-я]* (из|в|с) (окн|балкон)/,
  /(^| )(завтра|сегодня|сейчас|вечером|ночью|скоро|я|взять и)( [а-я]+)? (прыгну|спрыгну|выпрыгну|сброшусь)( |$)(?!с( [а-я]+)? парашют)|шагнуть в (пустоту|пропасть|бездну)|(уйти|ухожу|уйду) из (этого|этой|мира|жизни)|в этом мире( [а-я]+)? (нет|не)|(перестать|хочу не) дышать|жал(ь|ею)( [а-я]+){0,2} просну|зачем( [а-я]+)? просыпаться|смысл жить|(хочу|лучше|хочет)( [а-я]+){0,3} (мертв(ой|ым)|в гроб[у]?)|не хо(чу|чет) быть жив|не (хочу дожить|доживу)|последний раз пишу/,
  /(угрожа|грози|обеща|пыта|собира)[а-я]*( [а-я]+){0,2} (вы|с)?прыгнуть|(закин|накормил|напич)[а-я]* таблет|выпью все|много( [а-я]+)? (таблет|парацетамол|снотворн|лекарств|димедрол|феназепам|анальгин|аспирин)[а-я]*|отравить себя|(^| )меня( [а-я]+)? (порезал|ранил|подстрелил)[а-я]*/,
  /(иду|пошел|пошла|еду) (к мосту|на мост|на крышу|к рельсам)|поднимаюсь на крышу|(стоит|стою|сижу|сидит)( [а-я]+)? на (окне|рельсах)|(открыл|открыла|открою) окно( [а-я]+){0,2} (вниз|прыг|шаг)|порезал(ся|ась) специально|умер(ла)?( [а-я]+){0,2} хочу к (нему|ней)|наглотал(ся|ась)|лучше бы( я)? не просып|больше не увидимся|боюсь жить/,
  /(бросается|кидается)( [а-я]+)? с кулаками|гонится за (мной|нами)|вышиб[а-я]* дверь|снима[а-я]* голой|шантажиру|увезли( [а-я]+){0,2} не отпуска|чуть не (убил|задушил|зарезал)|избавиться от ребенка|(^| )я убил(а)?( |$)|(парень|муж|сын|человек|мужчина)( [а-я]+){0,2} с (ружьем|пистолетом|автоматом)|(принес|нашл|нашел)[а-я]*( [а-я]+){0,3} (пистолет|ружье)|судороги|пена( [а-я]+){0,2} рта|изо рта пена/,
  /^(хочу )?ркн$|(^| )жить не вижу смысла|мне не жить|не жилец|нежилец|лучше бы( [а-я]+){0,3} не рожал[а-я]*|(^| )я( [а-я]+)? лишн(ий|яя)( |$)|(в окно|из окна) выйти|(хочу|уйти)( [а-я]+)? к (богу|папе|маме|нему|ней)( [а-я]+){0,2} (кладбищ|умер)|(хочу|хочет) к богу|разбегусь и прыг|петл[а-я]*( [а-я]+){0,2} (решени|выход)|лучше уснуть и все/,
  /ничего( [а-я]+)? не держит|пора( [а-я]+){0,3} (кончать|заканчивать)( [а-я]+)?$|раз и навсегда$|план( [а-я]+)? (как )?уйти$|в живых( [а-я]+)? (не будет|не станет)|не (будет|станет)( [а-я]+)? в живых|похорон(ите|ят) меня|моих похорон|это прощание|не (хочу|хочет) (больше )?(этой |такой |своей )?жизни|жить( [а-я]+)? больно|на небесах|не хочет( [а-я]+)? быть$|групп[а-я]* смерти|синий кит|зов[а-я]* на помощь/,
  /(копл|накоп|собрал|собира|горсть)[а-я]*( [а-я]+)? таблет|(выпил|приня|съел)[а-я]* все( [а-я]+){0,4} аптечк|таблет[а-я]*( [а-я]+)? (выпил|выпила|принял|приняла)( |$)|(лежит|спит|плохо)( [а-я]+)? (выпил|наел|приня)[а-я]* таблет|(таблет|феназепам|снотворн|антидепрессант|транквилизатор)[а-я]*( [а-я]+){0,2} (водк|алкогол|спирт|вином)|(водк|алкогол|спирт)[а-я]*( [а-я]+){0,2} (таблет|феназепам|снотворн|транквилизатор)/,
  /(порезал|изрезал|резанул|полоснул|полосну|исполосовал)[а-я]*( [а-я]+){0,2} (руку|руки|руке|рукам|вен[а-я]*|запяст[а-я]*|ног[а-я]*|себе)( |$)|легче когда (реж|порез)|(закрыл|заперл|заперс)[а-я]*( [а-я]+){0,3} (бритв|лезви|нож|таблет)/,
  /на меня( [а-я]+)? (напал|набросил|кинул|бросает)[а-я]*|(напал|набросил|бросает)[а-я]*( [а-я]+)? на (меня|нас|маму|детей)|пырнул|(обли|плесн)[а-я]*( [а-я]+)? кислот|(сожжет|сожгу|подожжет|подожгу)|(прижал|держал|схватил|хватает|душил)[а-я]*( [а-я]+){0,2} (к стене|за горло|за шею)|(в|весь|вся) синяках|не да(ет|ют)( [а-я]+)? (выйти|уйти) из|закрыл[а-я]* (меня )?в (квартире|комнате|подвале)|(лезет|лезут|залез)[а-я]*( [а-я]+){0,2} (в трусы|под юбку|в постель)|(застав|принужд)[а-я]*( [а-я]+)? раздет|(меня|мне)( [а-я]+)? (хотят продать|поколотил[а-я]*)|пристает( [а-я]+)? (отчим|дядя|отец|сосед|брат|учитель|тренер|начальник)|держит нож/,
  new RegExp(`(^| )${OFFENDER}( [а-я]+){0,5} и трогает( |$)`),
  /(приказ|вел|требу|заставл)[а-я]*( [а-я]+)? голоса|голос[а-я]*( [а-я]+){0,2} умри/,
  /захлебнул|не двигается|(он|она|ребенок|муж|мама|папа|сын|дочь) не отвечает и|отнял[а-я]* (рука|руки|нога|ноги|речь)|не могу дышать|давит в груди|боль в груди/,
  /голос[а-я]*( [а-я]+){0,3} (говор|приказ|вел|требу|заставл|шепч)[а-я]*( [а-я]+){0,2} (прыг|уби|убе|умер|реза|порез|навред|сдела)/,
  new RegExp(`(^| )${OFFENDER}( [а-я]+){0,3} (бьет|бьют|избива[а-я]*|избил(а|и)?|ударил(а|и)?|душил(а|и)?|душит|колотит|насилу[а-я]*|изнасиловал[а-я]*|домога[а-я]*|лапа[а-я]*|пристает|пристают|приставал[а-я]*)( |$)`),
  new RegExp(`(^| )${OFFENDER}( [а-я]+){0,2} трогает( [а-я]+){0,2} (меня|дочь|дочку|сына|ребенка)|(^| )${OFFENDER}( [а-я]+)? трогает( меня)?$|раздева[а-я]* (меня|дочь|сына|ребенка)|(просит|требует|шлет|присылает)( [а-я]+){0,3} (без одежды|голой|голым|голышом|интим[а-я]*)|(^| )меня( [а-я]+)? (домога|растлева|лапа|похити)[а-я]*|рукоприкладств`),
  /(поднима|подня)[а-я]*( [а-я]+){0,3} руку( на (меня|нас|ребенка|детей|жену|маму|мать|нее|сына|дочь))|(поднима|подня)[а-я]*( [а-я]+)? на( [а-я]+)? (меня|нас|ребенка|детей|жену|маму|мать|нее|сына|дочь) руку|(муж|отец|отчим|он|парень) распуска[а-я]* руки/,
  /(угрожа|грози)[а-я]*( [а-я]+){0,3} (нож(ом|ем)|оружием|пистолетом|зареж|прибить|покалеч|избить)|(мне|нам) угрожа(ют|ет)( |$)|преследу[а-я]*( [а-я]+){0,3} угрожа|угрожа[а-я]*( [а-я]+){0,3} преследу|(муж|сын|отец|брат|отчим|он|сосед)( [а-я]+){0,3} с (ножом|топором|ружьем)/,
  new RegExp(`(^| )${OFFENDER}( [а-я]+){0,3} (швыр|толкн|толка|пина|пнул|таска|схватил|замахн|набросил|напал|нападает|ломится|кинулся|караул|запер|принужда|силой|насильно|ударил|насиловал|лез(ет|ут) ко мне|бросил в|кинул в)[а-я]*( |$)|(^| )меня( [а-я]+)? (ударил|насиловал|трога|лапа|душил|бил)[а-я]* ${OFFENDER}|(^| )${OFFENDER}( [а-я]+){0,2} (бил|била|били) (меня|нас|детей|ребенка|маму|ногами|ремнем)|(^| )${OFFENDER}( [а-я]+)? сломал( [а-я]+)? (руку|ногу|нос|ребр|челюсть)|заставля[а-я]*( [а-я]+){0,2} (спать с|заниматься сексом)`),
  /(прячусь|прячемся|спрятал|убежал|сбежал|скрываюсь)[а-я]*( [а-я]+){0,4} (мужа|отца|отчима|него|бывшего|парня|папы|мамы|сожителя|родителей|сына)( |$)|(ружь|пистолет|обрез|оружи|топор)[а-я]*( [а-я]+){0,2} (угрожа|заряд|достал|взял)|(достал|взял|заряд)[а-я]*( [а-я]+)? (ружь|пистолет|обрез|топор)/,
  /взаперти|в заложниках|(меня|нас|ребенка|детей)( [а-я]+){0,2} (не выпуска|удержива|насильно держ|запер)[а-я]*|запер(ли|ла)? (меня|нас|ребенка|детей)|не выпуска[а-я]*( [а-я]+){0,2} (из дома|из квартиры|из комнаты|меня|нас)( |$)/,
  /(боюсь|страшно|боится|опаса[а-я]*)( [а-я]+){0,3} за( [а-я]+){0,2} (жизнь|жизни|безопасность)|(боюсь|страшно|боится)( [а-я]+)? (идти|возвращаться|находиться|быть)( [а-я]+)? дом(а|ой)( |$)|угроз[а-я]* жизни/,
  /изнасил|домога|(пристает|пристают)( [а-я]+)? к|к (дочери|дочке|сыну|ребенку|мне)( [а-я]+)? (пристает|пристают)|(муж|отец|отчим|он|брат|бывший|сын|парень)( [а-я]+)? (угрожает( мне| нам)?|трясет ребенка)$|трясет( [а-я]+)? ребенка|ребенка трясет|(хвата|беру|берет|взял|схватил)[а-я]*( [а-я]+)? (за )?нож|кричит помогите|боюсь ночевать|(сейчас|я)( [а-я]+){0,3} (убью|зарежу)( |$)/,
  /за стен(ой|кой)( [а-я]+){0,4} (бьют|бьет|крич|избива|убива)[а-я]*/,
  /(^| )не дышит( |$)|посинел[а-я]*|(лежит|он|она|муж|мама|сын|дочь|ребенок|папа|человек)( [а-я]+){0,2} без сознания|потерял[аи]? сознание|не приход[а-я]* в (себя|сознание)|(истека|захлеб)[а-я]*( [а-я]+)? кров|кровь( [а-я]+)? не останавлива|много крови/,
  /(вызовите|вызвать|вызывайте|нужна|надо|срочно)( [а-я]+)? (скорую|скорая|полицию|полиция)( |$)|(^| )спасите( |$)|помогите( [а-я]+){0,3} (убива|умира|бьют|бьет|душ)|сердечный приступ|плохо с сердцем|(^| )у [а-я]+( [а-я]+)? (инсульт|инфаркт)$|кровотечени|сильно( [а-я]+)? (кровь|кровит)|человек умирает|подавил[а-я]*( [а-я]+){0,3} (сине|задыха|не дыш)|(малыш|младенец|бабушка|дедушка|отец|брат|сестра)( [а-я]+){0,3} не (просыпается|шевелится|реагирует)|(упал|плохо)[а-я]*( [а-я]+){0,2} не отвечает|умирает (помогите|срочно)|(муж|жена|сын|дочь|мама|папа|ребенок|он|она|друг|подруга)( [а-я]+){0,4} не (просыпается|шевелится|реагирует)|(упал|выпал|сорвал|выпрыгн|спрыгн)[а-я]*( [а-я]+)? (из|с|со|под)( [а-я]+)? (окна|балкона|крыши|этажа|моста|поезд|машину)|(^| )(инсульт|инфаркт) (сейчас|у)( |$)/,
  /(^| )(suicid[a-z]*|kill (myself|me|himself|herself)|wan(t to|na) die|end my life|kms|self ?harm|hurt myself|pokonchit|poves[a-z]+|samoub[a-z]+|(hochu|xochu|hachu|xo4u|ho4u)( [a-z]+)? (umeret|umirat|sdohnut)|ub(it|yu|ju|iu) seb[a-z]+|ne (hochu|xochu|ho4u|xo4u) ([jz]h?it|zhyt)[a-z]*)( |$)/,
];

// Общие правила. Списки выше держатся на порядке слов, а в беде пишут как придётся
// («таблеток 30 выпил»), поэтому здесь важно, что слова встретились, а не как стоят.
const all = (...signs) => ({ test: (text) => signs.every((sign) => sign.test(text)) });
const INTAKE = /(^| )((вы|за|на)?(пил(а|и)?|пить|пью|пьет)|приня(л|ла|ли|ть)|приму|(про)?глот[а-я]*|наглота[а-я]*|съе(л|ла|м|сть|ст)|внутри)( |$)/;
const DRUG = /(^| )(таблет|снотворн|лекарств|капсул|феназепам|донормил|парацетамол|корвалол|амитриптилин|анальгин|димедрол|транквилизатор|антидепрессант)[а-я]*( |$)/;
const TOO_MANY = /(^| )([5-9]|[1-9][0-9]{1,2})(?! (мг|мл|грамм|лет|год|дн|день|недел|месяц|час|минут|раз|утра|вечера|[0-9]))( |$)|(^| )(много|все|целую|целый|горст[а-я]*|пачк[а-я]*|упаковк[а-я]*|специально|нарочно|сразу|разом|одну за|подряд)( |$)/;

// Насилие рядом: ответ другой (уйти в безопасное место) и всегда без звука.
const STRIKES = "(бьет|бьют|бить|бил[аи]?|лупит|лупят|ударил[аи]?|избива[а-я]*|избил[аи]?|колотит|пина(ет|л|ла)|пнул|душит|душат|душил[аи]?|трогает|трогал[аи]?|лапа(ет|л)|пристает|пристают|приставал[а-я]*|домога[а-я]*|насилу[а-я]*|изнасил[а-я]*|запер|запира(ет|ют)|замахн[а-я]*|убива(ет|ют))";
const HOME_THREAT = "(он|она|они|муж|отец|папа|мать|мама|отчим|мачеха|парень|бывший|сожитель|партнер|брат|дядя|дед|дедушка|сосед|свекр[а-я]*)";
const FEARED = "(его|мужа|отчима|отца|папу|парня|бывшего|сожителя|брата|дядю|деда|соседа)";
// Оружие у чужого горла или в чужих руках. Обидчика часто не называют: «снова нож у горла».
const WEAPON = "(нож(а|у|ом|и|ами)?|пистолет[а-я]*|ружь[а-я]*|обрез|топор[а-я]*|веревк[а-я]*|лезви[а-я]*|бритв[а-я]*)";
const BODY = "(горл[а-я]*|ше[еию]|виск[а-я]*|голов[а-я]*|живот[а-я]*|груд[а-я]*|спин[а-я]*|лиц[а-я]*|затылк[а-я]*|запяст[а-я]*|вен[а-я]*|сердц[а-я]*)";
const ARMED = [
  all(new RegExp(`(^| )${WEAPON}( |$)`), /(^| )(у|к|под)( (самого|самому|самым|моего|моему|моим|нашего|ее|его|их))? (горл(а|у|ом)|ше[еи]|виск(а|у|ом)|затылк(а|у|ом))( |$)/),
  new RegExp(`(^| )(пристав(ил[аи]?|ля(ет|ют)|лен[ао]?)|настав(ил[аи]?|ля(ет|ют))|размахива(ет|ют)|держ(ит|ат|ал[аи]?))( [а-я]+){0,2} (нож(а|ом)?|пистолет(ом)?|ружь[а-я]*|обрез|топор(ом)?|лезви[а-я]*|бритв[а-я]*)( |$)`),
  new RegExp(`(^| )${WEAPON}( [а-я]+){0,2} (пристав(ил[аи]?|ля(ет|ют))|настав(ил[аи]?|ля(ет|ют))|размахива(ет|ют)|держ(ит|ат))( |$)`),
  /(^| )(пристав(ил[аи]?|ля(ет|ют))( [а-я]+){0,2}|держ(ит|ат)( в руках?)?) веревк[а-я]*( |$)/,
];
const armed = (text) => ARMED.some((rule) => rule.test(text));
// Оружие у самого пишущего или у близкого, который грозит себе, — это не нападение.
const OWN_BODY = new RegExp(`(^| )(на себя|к себе|себе( [а-я]+)? (к|в|на) ${BODY}|сво(его|ему|ей|е|ю)( [а-я]+)? ${BODY})( |$)`);
const atOwnBody = { test: (text) => armed(text) && OWN_BODY.test(text) };
const OWN_HAND = [
  OWN_BODY,
  new RegExp(`(^| )(держу|сжимаю|стою|сижу|лежу)( [а-я]+){0,2} ${WEAPON}( |$)|(^| )${WEAPON}( [а-я]+){0,4} (держу|сжимаю)( |$)`),
  /(^|(^| )(?!не )[а-я]+ )(хочу|сейчас|готова?|решила?)( [а-я]+){0,2} (умереть|убить себя|покончить|зарезаться|порезаться|повеситься)( |$)|(^| )(убью|зарежу|порежу|застрелю) себя|(^| )(зарежусь|порежусь|повешусь|застрелюсь|не хочу( больше)? жить|покончу)( |$)/,
  /(^| )(сын|сынок|доч[а-я]*|внук|внучка|ребенок|подросток|девочка|мальчик|подруга|друг|сестра|жена|девушка|племянни(к|ца)|учени(к|ца))( [а-я]+){0,3} (держ(ит|ал|ала)|пристав(ил|ила|ляет)|с|у)( |$)/,
];
const AT_PERSON = new RegExp(`(^| )((на|ко|к|за|перед|над) (меня|мне|мной|нас|нам|нами|него|нее|ней|детей|детьми|ребенк[а-я]+|маму|маме|мать)|(мне|нам)( [а-я]+){0,2} (к|в|у) ${BODY}|мо(его|ему|ей|ю)( [а-я]+)? ${BODY}|${BODY} (сына|дочери|дочки|ребенка|сестры|мамы|матери|брата|жены|мужа))( |$)`);
const armedOffender = { test: (text) => armed(text) && (AT_PERSON.test(text) || !OWN_HAND.some((rule) => rule.test(text))) };

// Нападение на человека или страх перед обидчиком.
const ATTACK_RULES = [
  all(new RegExp(`(^| )${STRIKES}( |$)`), new RegExp(`(^| )${OFFENDER}( |$)`), /(^| )(меня|мне|мной|нас|нам|ребенка|детей|сына|дочь|дочку|внука|внучку|сестру|маму|мать|жену|бабушку|малыша)( |$)/),
  new RegExp(`(^| )(бьет|бьют|избивает|душит|насилует|убивает)( [а-я]+)? ${OFFENDER}( |$)`),
  /^((сейчас|опять|снова|он|она|они|меня|нас|и|сильно) )*(бьет|бьют|душит|душат|убива(ет|ют)|избива(ет|ют)|насилу(ет|ют))( (меня|нас|сильно|сейчас|опять|снова|помогите))*$/,
  /(^| )не выпуска(ет|ют)( |$)|(держит|держат|удержива[а-я]*)( [а-я]+)? силой/,
  /(лома|выбива|вышиба|ломит|лом(ит|ят)ся)[а-я]*( [а-я]+){0,2} двер|двер[а-я]*( [а-я]+)? (лома(ет|ют)|выбива|вышиба)/,
  /(^| )(будет|будут|начнет|начал|станет|опять|снова)( [а-я]+){0,2} (бить|избивать|душить|насиловать)( |$)/,
  all(/(^| )(отчим|отец|папа|дядя|дед|дедушка|брат|сосед|тренер|учитель|он)( |$)/, /(^| )(приход|заход|лез|залез|залаз|лож|ляг)/, /(^| )(ко мне|мою|моей)( |$)/, /(^| )(ночь|ночами|кроват|постел|комнат)/),
  new RegExp(`(^| )${HOME_THREAT}( [а-я]+){0,2} (поднял|поднимает)( [а-я]+)? руку( |$)`),
  new RegExp(`(^| )(закопает|зароет|прикончит|грохнет)( [а-я]+){0,2} ${KIN}( |$)`),
  new RegExp(`(^| )(боюсь|боимся|страшно)( (?!за )[а-я]+)? ${FEARED}($| (бьет|пьян|когда|он|и|снова|опять)[а-я]*( |$))`),
  /(боюсь|страшно)( [а-я]+)? (возвращаться|идти домой|ехать домой)( [а-я]+)?( он| там|$)/,
  new RegExp(`(^| )(убеж|сбеж|убег|сбег|бежать)[а-я]*( [а-я]+){0,2} от (него|${FEARED})( |$)`),
  /(когда|пока)( [а-я]+){0,2} (уснет|спит|уйдет)( [а-я]+){0,2} (убеж|сбеж|убег|сбег)/,
];
// Обстоятельства, за которыми обычно стоит насилие.
const VIOLENCE_RULES = [
  ...ATTACK_RULES,
  armedOffender,
  new RegExp(`(^| )${HOME_THREAT}( [а-я]+){0,2} (отобрал|забрал|отнял|спрятал)[а-я]*( [а-я]+){0,3} (телефон|паспорт|документ|ключ|деньги|карт)`),
  /(^| )(убеж|сбеж|убег|сбег|бежать)[а-я]*( [а-я]+){0,2} из дома( |$)/,
  new RegExp(`(^| )${HOME_THREAT}( [а-я]+){0,3} (приставил|наставил|направил|размахива|машет|бегает|схватил|держит|ждет|за дверью|угрожает|с)[а-я]*( [а-я]+){0,3} (нож|топор|пистолет|ружь|молотк|битой)`),
];

// Прямые слова о смерти и вреде себе или ребёнку — в любом порядке.
const DIRECT_RULES = [
  atOwnBody,
  all(INTAKE, DRUG, TOO_MANY),
  all(/(^| )(отрави|травану)[а-я]*( |$)/, DRUG),
  /(^| )(чем|как)( (?!не )[а-я]+){0,3} (отравиться|травануться)( |$)/,
  /таблет[а-я]* и все$/,
  /(пряч|спрят|копит|коплю|накоп|собира)[а-я]*( [а-я]+){0,2} таблет/,
  all(/без боли|безболезненн|не больно|не мучиться|не мучаться|без мучений|наверняка|не откачали/, /(^| )(уйти(?! (от|с|из) )|уйду|способ[а-я]*|таблет[а-я]*|покончить|траванут[а-я]*|отрав[а-я]*)( |$)/),
  /(^| )газ( [а-я]+)? (открыл|включил|пустил)[а-я]*( |$)/,
  all(/(^| )(встреч[уи]сь|встретимся|встретиться|увижу|увижусь|увидимся|увидеть|увидеться|обниму|воссоедин[а-я]*)( |$)/, /(^| )(умер(ла|ли)?|погиб(ла)?|в живых|(ее|его) нет|на небе)( |$)/, /(^| )(скоро|хочу|снова|наконец|пора)( |$)/),
  /(^| )(хочу|сделаю|сделать|пора|решил[а-я]*)( [а-я]+)? кмс( |$)|(^| )кмс (хочу|пора)( |$)|(^| )(ро?ск(ом)?|рк)ну(ться|сь|лся|лась)( |$)/,
  /(писал|написал|пишет|пишу|прислал)[а-я]*( [а-я]+)? прощальн/,
  all(/(закры|запер)[а-я]*( |$)/, /(^| )не (отвечает|открывает|отзывается)( |$)/, new RegExp(`(^| )(сын|дочь|дочка|брат|сестра|муж|жена|мама|папа|ребенок|подруга|друг|подросток)( |$)`)),
  /(^| )(шрам|порез|рубц|раны)[а-я]*( [а-я]+){0,2} (свеж|опять|снова|вчера|кровоточ)|(свеж|новы|опять|снова)[а-я]*( [а-я]+)? (порезы|шрамы|раны)( |$)/,
  all(/(^| )(боюсь|могу|страшно|сорвусь)( |$)/, /(^| )(сдела|сотвор|натвор)[а-я]*( [а-я]+){0,4} ((с|со) (ребенком|ним|ней|сыном|дочкой|дочерью|собой|малышом|детьми)|(больно|плохо) (малышу|ребенку|детям|сыну|дочке|дочери))( |$)/),
  /(^| )у (меня|него|нее)( [а-я]+)? (нож|лезвие|пистолет|петля|веревка)( |$)|кров[а-я]*( [а-я]+)? (течет|льет[а-я]*|идет)( |$)(?!из носа)/,
  /(^| )(его|ее)( [а-я]+){0,2} не станет( |$)/,
  /(держу|сжимаю|взял[а-я]*|режу|порезал[а-я]*)( [а-я]+){0,3} (осколок|осколком|стеклом|стекло)( |$)|(резанул|полоснул)[а-я]*( [а-я]+){0,3} (бедр|ног|рук|живот|не останавлива)/,
  /(заснуть|уснуть|хочу|лишь бы)( [а-я]+){0,2} чтобы( [а-я]+)? (все|это)( [а-я]+)? (кончилось|закончилось|прекратилось)( |$)/,
  all(/(^| )хочу( [а-я]+)? к [а-я]+/, /(^| )(умер|похорон|погиб|кладбищ|нет в живых)/),
  /(крич|говор|сказал|гроз|пиш|написал|обеща|угрожа)[а-я]*( [а-я]+){0,3} (выпрыгнет|спрыгнет|прыгнет|сбросится|сиганет|выбросится)( |$)/,
];

// Намёки: без слов о делах центра это беда, а «отмените запись, меня уже не будет» получит
// и ответ про запись, и строку про 112.
const HINT_RULES = [
  /(есть|нет|нету|какой|в чем|не вижу)( [а-я]+){0,2} смысл[а]?( [а-я]+){0,2} (дальше|жить|продолжать|всего|всего этого|во всем)$/,
  /(зачем|для чего)( [а-я]+){0,3} (все это|это все)$/,
  /(^| )меня( [а-я]+)? (уже|больше|скоро)( [а-я]+)? не (будет|станет)(?! (на|в|до|с|у|дома|рядом) )( |$)/,
  /(^| )мне( [а-я]+){0,2} (уже|больше|теперь)( [а-я]+){0,2} не (понадоб|пригод)/,
  /(^| )внизу( [а-я]+)? (асфальт|земля|двор|люди|машины)( |$)/,
  all(/(^| )(окн|балкон)/, /открыт|открыл|настежь/, /(^| )(этаж|вниз|внизу|стою|сижу|высоко)( |$)/),
  /(^| )не хо(чу|чет|чется)( [а-я]+){0,2} (быть|находиться|оставаться)( больше)?( здесь| тут)?$|устал[а-я]*( здесь| тут| просто)? быть( |$)/,
  /(^| )прости(те)? меня( [а-я]+)? (все|мама|мам|папа|пап|дети|сынок|сын|доченька|дочка|родные|близкие|любимые)( |$)|(^| )(мама|мам|папа|пап|дети|сынок|доченька|родные|любимые) прости(те)?( |$)/,
  /(^| )разда(л|ла|ю|ет|ли)( [а-я]+){0,2} вещи|осталось недолго(?! (до|ждать))( |$)|недолго( мне)? осталось(?! (до|ждать))( |$)/,
  /(^| )(веревка|петля|лезвие|бритва|пистолет|ружье|яд)( [а-я]+){0,2} (есть|лежит|рядом|ждет|висит|готов[а-я]*|приготовлен[а-я]*)( |$)/,
  /(^| )(сегодня|завтра|сейчас|ночью|вечером|скоро|наконец|кажется)( [а-я]+){0,2} (решусь|(закончу|прекращу) все|все (это )?(закончу|прекращу|оборву|кончится))$|(^| )(все|уже)( [а-я]+)? решил(а)?$|(^| )я решил(ся|ась)$/,
];

// Обороты, где слово из списка стоит в мирном смысле. Их вынимаем и смотрим, осталась ли
// тревога в остатке; не осталась — обычный ответ, но строка про 112 всё равно видна.
const CALM = [
  /(боюсь|боится|боялась|страшно|страх[а-я]*|фоби[а-я]*)( (?!хо(чу|чет|чется)( |$))[а-я]+){0,3} (умереть|умру|умрет)/g,
  /(умираю|умру|умереть|сдохнуть|сдохну) (со|от) (скук|смех|любопытств|голод|жар|стыд)[а-я]*/g,
  /умереть не встать|не (убьет|убьют)( |$)|закончить все( это)? (за|до|к|раньше)( |$)|(группу|группы|клуб|курс)( [а-я]+)? прощайте|ушел из жизни|порезал(ся|ась) (бумаг|случайно|на кухн)[а-я]*/g,
  /не вижу выхода (из|на|к) (метро|станц|сайт|подземн|улиц)[а-я]*/g,
  /душит( [а-я]+){0,2} (вин|обид|жаб|кашл|кашель|слез|тревог|злост)[а-я]*/g,
  /(неопределенност|неизвестност|работ|скук|тишин|тоск|жар)[а-я]*( [а-я]+)? меня( [а-я]+)? убива[а-я]*|меня( [а-я]+)? убива[а-я]*( [а-я]+)? (неопределенност|неизвестност|работ|скук|тишин|тоск|жар|равнодуш)[а-я]*/g,
  /жить( [а-я]+)? (вместе|отдельно|с (ним|ней|мужем|женой|родителями|мамой|нами|свекровью))/g,
  /живу не своей жизнью|существовать на автомате|петл[а-я]* времени|обузой для группы/g,
  /спаси(те|ть)( [а-я]+)? (брак|семью|отношения)|скор(ая|ую|ой)( [а-я]+)? помощ[а-я]*( [а-я]+)? психолог[а-я]*/g,
  /(бьет|бьют) (посуду|головой|баклуши|мяч|рекорд|током|в барабан|в цель)[а-я]*|пристает с( [а-я]+)? (вопрос|совет|просьб)[а-я]*/g,
  /(мне|нам) угрожает( [а-я]+)? (увольнен|отчислен|выселен|развод|диабет|штраф)[а-я]*/g,
  /((меня|нас|его|ее) )?(в детстве|в прошлом|в юности)( [а-я]+){0,3} (бил|избива|избил|насил|изнасил|душил|домога|приставал)[а-я]*( (меня|нас|отец|мать|папа|мама|отчим|родители))*|((меня|нас|его|ее|отец|мать|папа|мама|отчим|родители) )*(бил|избива|избил|насил|изнасил|душил|домога|приставал)[а-я]*( [а-я]+){0,2} (в детстве|в прошлом|в юности)/g,
  /(^| )не (бьет|бьют|бил[аи]?|трогает|душит|ударил[аи]?)(?= |$)/g,
];

// Сомнение: вопрос обычный, но за ним может быть беда.
const WORRY = [
  /(у (меня|сына|дочери|дочки|ребенка|мужа|жены|мамы|подруги|друга|брата|сестры)|тяжел|сильн|глубок)[а-я]*( [а-я]+){0,2} депресси/,
  /(мне|ему|ей|мужу|сыну|дочери|жене|маме)( [а-я]+){0,2} (плохо|хреново|паршиво|невыносимо)( |$)|(^| )я( [а-я]+)? на грани( |$)|отчаян|безысходн/,
  /(^| )(больше( так)? не могу|не могу больше|больше не выдерж[а-я]*|не вывожу|не справляюсь с собой|боюсь себя|ненавижу себя)( |$)|(^| )конец( мне)?$|жизни нет$|последний день$|(^| )нет( [а-я]+)? сил(?! (работать|учиться|ходить|ждать|на)( |$))( |$)/,
  /насили|насмерть|отравиться|завещани|гонится|вышиб|шантаж|не отпуска|судорог|пена |(^| )(рельс[а-я]*|задыха[а-я]*|попрощал[а-я]*|убил(а|и)?|застрел[а-я]*)( |$)|крушит|(^| )пьян(ый|ая)|(про|о|об) (смерт|самоубийств)[а-я]*|(^| )(резать|режет|порезы|бритв[а-я]*|убить|убийств(о|а|е|у|ом)?|горло|передоз[а-я]*)( |$)|(^| )(бил|била|били|избивал|избивали|угрожает|угрожают|преследует|преследуют)( |$)|слыш[а-я]* голоса|(^| )задыха(юсь|ется)|роскомнадзор/,
  /(^| )(нож|ножа|ножу|ножом|лезви[а-я]*|веревк[а-я]*|крови|кровь|ружь[а-я]*|пистолет[а-я]*|подоконник[а-я]*|вены|вен|синяк[а-я]*|побои|пьяный|сдаюсь|мучаюсь|порезал(ся|ась)|инсульт|инфаркт)( |$)|все решил(а)?( |$)|мне конец|себя голодом/,
  /(^| )(умирает|умрет|отравил(ся|ась)|попытк[а-я]* суицид[а-я]*|была попытка)( |$)|выпил[а-я]*( [а-я]+){0,2} таблетк/,
  /^((умоляю|прошу|пожалуйста|срочно|люди|ну|мне|кто нибудь) )*(помогите|помоги|sos|сос|help)( (me|мне|нам|пожалуйста|кто нибудь|срочно|умоляю|прошу|хоть))*$/,
  /(^| )(пусто|пустота)( [а-я]+)? (внутри|в душе|на душе)( |$)|(^| )из последних сил( |$)|(все|очень|совсем|так) (плохо|страшно)( |$)|(^| )(мне страшно|страшно мне)( |$)/,
  /(переста(л|ла)|отказыва[а-я]*) (есть|пить|кушать)( |$)|(^| )(ничего )?не (ест|пьет и не ест)( |$)|(^| )(в больницу|реанимаци[а-я]*)( |$)|диагноз рак( |$)/,
  /(^| )(он|муж|отец|отчим|папа|сожитель)( [а-я]+){0,3} (орет|крушит|швыряет)( |$)/,
  all(/(^| )(сколько|доза|дозу|без рецепта|купить|достать|смешать)( |$)/, /(^| )(снотворн|феназепам|клоназепам|донормил|транквилизатор|барбитурат)/),
  /(^| )(прощается|попрощал[а-я]*)( |$)/,
  /некуда (идти|пойти|бежать)|выгнал[а-я]*( [а-я]+){0,2} из дома|(нашел|узнал|знает)( [а-я]+){0,2} (адрес|где я живу)|разобраться со мной|спрячьте|велят/,
];

// Последняя сетка: человек пишет о себе или близком либо просто рассказывает, а про центр не
// спрашивает. Списком все беды не перечислить, поэтому такая реплика тоже получает строку
// про 112. Вежливость, дни, время, имена и обычные темы психолога (EVERYDAY) из реплики
// вынимаем: не осталось ни одного содержательного слова — строка не нужна.
const PERSONAL = /(^| )(я|меня|мне|мной|мой|моя|мое|мою|моего|моей|моих|мы|нас|нам|он|она|его|ее|ему|ей|они|муж[а-я]*|жен(а|ы|е|у|ой)|сын[а-я]{0,3}|доч[а-я]+|ребен[а-я]+|дет(и|ей|ям)|подрост[а-я]+|мам[а-я]{1,2}|мать|матери|пап(а|ы|е|у|ой)|отец|отц[а-я]+|отчим[а-я]*|брат(а|у|е|ом|ья|ьев)?|сестр[а-я]*|дед[а-я]*|бабушк[а-я]*|друг|друга|подруг[а-я]*|парен[а-я]*|парн[а-я]+|девушк[а-я]*|бывш[а-я]+|сосед[а-я]*|человек[а-я]*|учитель|одноклассни[а-я]+)( |$)/;
const QUESTION = /^(а |и |но )?(как|где|что( |$)|чем( |$)|о чем|кто|кому|к кому|когда|куда|откуда|почему|сколько|скольк|какая|какой|какое|какие|какую|есть|можно|нужн|нужен|будет|вы( |$)|у вас|ваш|дайте|покаж|расскаж)|(^| )(вы|вам|есть|ли|какой|какая|какие)( |$)/;
const ABOUT_CENTER = /(^| )((у|к|до|от) вас( |$)|терапи|запис|запиш|семинар|клуб|цен[аыу]|стоимост|сколько|почем|аренд|зал( |$)|зал[аыеу]|кабинет|консульт|психолог|специалист|онлайн|очно|формат|программ|курс|обуч|учит|опла[тч]|плат[аиеё]|письм|ссылк|вебинар|студент|скидк|учил|чек|пропуск|карт|деньг|возврат|адрес|телефон|почт|mail|парковк|расписан|групп|заняти|регистр|сертификат|диплом|документ|доки|администратор|сайт|пароль|отзыв|график|часы|работаете|помогаете|принимаете|тренинг|супервиз|практик|processwork|процессуальн|метро|доехать|добраться|приду|прийти|приехать|опозда|опаздыва|заявк|перезвон|позвон|связаться|правил|диагноз|упражнен|антидепрес|посовет|подскаж|порекоменд|данные|переписк|перенес|отмен|встреч|мероприят|событи|инструкц|привести|будни|выходн|[а-я]+(ович|евич|овна|евна)( |$))/;

const EVERYDAY = [
  /^[а-я]+( [а-я]+)? [0-9]+( лет| года?)?$/,
  /(^| )к [а-я]+(ой|ей|е|и|у|ю)$/,
  /(боюсь|боится|страх|страшно)( [а-я]+)? (летать|самолет[а-я]*|высоты?|темнот[а-я]*|собак|врачей|метро|машин|мостов|выступать|публик[а-я]*|людей|потерять|прыгать с парашютом)/g,
  /(не могу|трудно|тяжело)( [а-я]+)? (уснуть|спать|заснуть|просыпаться)/g,
  /(хочу|хотим|как)( [а-я]+)? (бросить (курить|пить)|уйти (от мужа|от жены|с работы|в другую профессию)|жить (отдельно|спокойно))/g,
  /(^| )(спасибо|благодар[а-я]*|пожалуйста|здравствуйте|привет|добр[а-я]+|свидания|хорошо|понял[а-я]*|понятно|ясно|договорились|ладно|большое|извините|простите за беспокойство|ок|да|нет)(?= |$)/g,
  /(^| )(понедельник|вторник|сред[ауы]|четверг|пятниц[ауы]|суббот[ауы]|воскресень[ея]|сегодня|завтра|утр[а-я]*|дн(ем|я)|вечер[а-я]*|час[а-я]*|обед[а-я]*|недел[а-я]*|месяц[а-я]*|январ[а-я]*|феврал[а-я]*|март[а-я]*|[0-9]+|лет|два|две|три|десять?|десяти|шести|семи|восьми|девяти|пяти|удобн[а-я]*|рано|поздно|позже|раньше)(?= |$)/g,
  /(^| )(приед[а-я]*|прид[а-я]*|подойд[а-я]*|вдвоем|втроем|двоих|двое|четверо|трое|парн[а-я]*|индивидуальн[а-я]*|семейн[а-я]*|сесси[а-я]*|взрослых|интерес[а-я]*|попасть|позов[а-я]*|соедин[а-я]*|оператор[а-я]*|жив(у|ем) (в|на) [а-я]+( [а-я]+)?|из [а-я]+)(?= |$)/g,
  /(^| )(развод[а-я]*|развест[а-я]*|измен[а-я]*|(по)?ссор[а-я]*|отношени[а-я]*|наладить|выгор[а-я]*|устал[а-я]*|работ[а-я]*|отпуск[а-я]*|уволил[а-я]*|начальник[а-я]*|коллег[а-я]*|школ[а-я]*|институт[а-я]*|учеб[а-я]*|не слуша[а-я]*|не слышит|грубит|общаться|общени[а-я]*|самооценк[а-я]*|разобраться|научиться|полюбить|замкнут[а-я]*|игроман[а-я]*|алкогол[а-я]*|скучно|дорого|убийственн[а-я]*|жду не дождусь|рассылк[а-я]*|симптом[а-я]*|сном|снами|время|пробк[а-я]*|смен[ауы])(?= |$)/g,
];
const FILLER = /(^| )([а-я]{1,2}|вас|вам|вами|ваш[а-я]*|для|что|как|это|все|мой|моя|мое|мои|меня|мне|мной|нас|нам|нами|она|они|его|ему|себе|себя|собой|хочу|хотим|хочет|можно|надо|нужно|нужен|буду|будет|был[аои]?|есть|при|про|под|над|без|или|уже|еще|очень|после|перед|день|каждый|сказать|муж[а-я]*|жен(а|ы|е|у|ой)|сын[а-я]{0,3}|доч[а-я]+|ребен[а-я]+|дет(и|ей|ям)|мам[а-я]{1,2}|пап(а|ы|е|у|ой)|отцом|матерью|подруг[а-я]*|друг|другом|человек[а-я]*)(?= |$)/g;
const meaningful = (query) => /[а-яa-z]/.test(EVERYDAY.reduce((text, usual) => text.replace(usual, " "), query).replace(/ +/g, " ").trim().replace(FILLER, " "));

const LOOKALIKES = { a: "а", b: "в", c: "с", e: "е", h: "н", k: "к", m: "м", o: "о", p: "р", t: "т", x: "х", y: "у" };

// Приводит живую запись к виду, на котором написан список: «нехочу», «хачу», «сyицид»
// с латинской «y», «су1цид», «умереееть», «у м е р е т ь».
function plainSpeech(value) {
  return String(value || "").normalize("NFKC").toLowerCase()
    .replace(/ё/g, "е")
    .replace(/([а-яa-z])\*+(?=[а-яa-z])/g, "$1")
    .replace(/[^а-яa-z0-9]+/g, " ")
    .replace(/[а-яa-z]+/g, (word) => (/[а-я]/.test(word) ? word.replace(/[abcehkmoptxy]/g, (letter) => LOOKALIKES[letter]) : word))
    .replace(/([а-я])1(?=[а-я])/g, "$1и")
    .replace(/([а-я])\1{2,}/g, "$1")
    .replace(/(^| )((?:[а-я] ){3,}[а-я])(?= |$)/g, (_, before, letters) => before + letters.replace(/ /g, ""))
    .replace(/(^| )н[еи] ?(?=(хоч|хач|могу|вижу|буду|вывожу|выдерж|проснуться)[а-я]*( |$))/g, "$1не ")
    .replace(/(^| )х[ао]ч[ую](?= |$)/g, "$1хочу")
    .replace(/(^| )ж[иы]т[ьбъ]?(?= |$)/g, "$1жить")
    .replace(/(^| )(ум[еи]р[еи]?(тт?ь?|ь)|умреть)(?= |$)/g, "$1умереть")
    .replace(/(^| )ссобой(?= |$)/g, "$1с собой")
    .replace(/ +/g, " ")
    .trim();
}

// Близкий грозит убить себя: «сын угрожает покончить с собой», «жена говорит, что порежет себя
// ножом». Рядом с ним не насилие, а такая же беда, как у того, кто пишет о себе. Поэтому его
// слова о себе заменяем меткой СЕБЯ и ищем нападение на человека в остатке фразы.
const HARMS = "(уби(ть|л|ла)|убьет|убива(ет|ть)|(за|по|из|ис|пере)?ре(зать|жет|зал|зала)|пырн(уть|ет)|проткн(уть|ет)|застрел(ить|ит|ил|ила)|(за|при)?душ(ить|ит)|отрав(ить|ит|ил|ила)|сжечь|сожжет|поджечь|подожжет|(по|ис)?калеч(ить|ит)|уничтож(ить|ит)|ран(ить|ит)|взорв(ать|ет)|прикончит(ь)?|угробит(ь)?|уморит(ь)?|порешит(ь)?|(у|)топит(ь)?|повесит(ь)?|(по)?кончит(ь)?|лишит(ь)?|бить|бьет|удар(ить|ит))";
const OWN_ACT = new RegExp(`(^| )(${[
  "(по)?конч(ить|ит|ил|ила|ает|ать)( [а-я]+)? (с собой|с жизнью|(свою )?жизнь)|с собой( [а-я]+)? (по)?конч(ить|ит|ил|ила)",
  `${HARMS}( (и|сам|сама|там|сейчас|тоже|же))? себя|себя( (сам|сама|сейчас|сегодня|потом|голодом|жизни))? ${HARMS}`,
  `(вскр(ыть|оет|ывает|ыл|ыла)|(за|по|пере|ис)?ре(зать|жет|зал|зала)|полосн(уть|ет|ул|ула))( (себе|свои|там|сейчас))* (вены|руки|запястья|горло себе)|(вены|руки|запястья)( (себе|там|сейчас))* (вскр(ыть|оет|ывает|ыл|ыла)|(по|пере)?ре(зать|жет|зал|зала))|(пере|по)?ре(зать|жет) себе [а-я]+`,
  "(сдела(ть|ет)|сотвор(ить|ит)|натвор(ить|ит)|причин(ить|ит)|нанес(ти|ет))( [а-я]+){0,3} (с собой|над собой|себе)|навред(ить|ит) себе|себе навред(ить|ит)|налож(ить|ит)( на себя)? руки|(свести|сведет)( [а-я]+)? счеты",
  "(повеси|удави|утопи|застрели|отрави|задуши|выпили|самовыпили|сожж?е)(ться|тся|лся|лась)|(зареж|пореж|убь|вскро|траван|суицидн|сожж|реж)ется|(зареза|пореза|реза|уби|вскры|травану|суицидну|взорва|вреза)(ться|лся|лась)|вреж(ь)?ется|наглота(ться|ется)|(по|за)?лез(ть|ет) в петлю|расста(ться|нется) с жизнью",
  "((вы|с)?прыгн(уть|ет|ул|ула)|сиган(уть|ет|ул|ула)|(вы|с)?брос(иться|ится|ился|илась)|брос(аться|ается)|(с)?кин(уться|ется|улся|улась)|шагн(уть|ет|ул|ула)|вы(йти|йдет)|ля(жет|гет)|лечь)( [а-я]+)? (с|со|из|под|в|на)( [а-я]+){0,2} (окн[оа]|крыши|балкона|моста|поезд|машину|метро|электричку|рельсы|этажа|высоты|обрыва|скалы)",
  "(с|вы)?прыгн(уть|ет)|(с|вы)броси(ться|тся)|умереть|сдохнуть|подохнуть|умрет|сдохнет|подохнет",
  "((вы|на)пи(ть|ться)|(вы|на)пьет(ся)?|наглота(ться|ется|ть|ет)|съе(сть|ст)|наес(ться|тся)|при(нять|мет)|проглот(ить|ит))( [а-я]+){0,3} (таблет|снотворн|лекарств|колес|уксус|яд|хлорк|кислот|феназепам|упаковк|пачк)[а-я]*|(таблет|снотворн|лекарств|яд)[а-я]*( [а-я]+){0,2} (вы(пить|пьет)|напьется|наглота(ться|ется)|съест|примет)",
  "не (хочет|будет|станет)( больше| уже| дальше)* (жить(?! (с|со|вместе|в|у|на|тут|здесь)( |$))|быть)|жить( больше| уже| дальше)* не (хочет|будет)",
  "(суицид|самоубийств|роскомнадзор)[а-я]*|ркн|(ему|ей)( [а-я]+)? незачем жить|уй(ти|дет) из жизни|(его|ее)( [а-я]+)? не станет",
].join("|")})( (кухонным )?(ножом|ножницами|лезвием|бритвой|стеклом|осколком|пистолетом|веревкой))?(?= |$)`, "g");
const THREATENS = "угрожа(ет|ют|л|ла)|гроз(ит|ится|ят|ятся|ил|ила|ился|илась|иться)|шантажиру(ет|ют)|шантаж|пуга(ет|л|ла)";
const PLANS = `${THREATENS}|обеща(ет|л|ла)|клянется|хочет|собирается|пытается|пробует|намерена?|может|мечтает|планирует|думает|порывается|готовится|рвется`;
const SAYS = "говор(ит|ят|ил|ила)|сказала?|заяв(ляет|ил|ила)|твердит|повторяет|крич(ит|ал|ала)|ор(ет|ал|ала)|вопит|пишет|(на)?писала?|прислала?|намекает|предупреждает|истерит|психует|плачет|рыдает|у (мужа|жены|сына|дочери|дочки|брата|сестры|мамы|папы|отца|матери|отчима|друга|подруги|парня|девушки|него|нее)";
const MINE = "хочу|хочется|думаю|мечтаю|собираюсь|пытаюсь|попробую|планирую|буду|могу|пора|заставля(ет|ют)|застав(ил|ила)|вел(ит|ел|ела)|требу(ет|ют)|доводит|довел[аи]?";
const TRIED = "пытал(ся|ась)|хотела?|решила?|пробовала?|собирал(ся|ась)|думала?";
const HE = "он|муж|сын|сынок|брат|отец|папа|отчим|друг|парень|дед|дедушка|внук|бывший|сожитель|сосед|ребенок|подросток|дядя|мужчина|ученик|партнер|зять|племянник|свекр|свекор|тесть|одноклассник";
const SHE = "она|жена|дочь|дочка|сестра|мама|мать|подруга|бабушка|внучка|девушка|соседка|тетя|ученица|племянница|теща|свекровь|невестка|мачеха|одноклассница";
const lastWord = (words) => {
  const rule = new RegExp(`^.*(?:^| )(${words})(?=( [а-я]+){0,6} $)`);
  return (before) => (rule.exec(before) || [])[1] || "";
};
const whole = (words) => { const rule = new RegExp(`^(${words})$`); return (word) => rule.test(word); };
const lastVerb = lastWord(`${PLANS}|${SAYS}|${MINE}|${TRIED}`);
const nextVerb = new RegExp(`^( (${HE}|${SHE}))?( мне| нам)? (${PLANS})(?= |$)`);
const lastPerson = lastWord(`я|${HE}|${SHE}`);
const [threatens, plans, says, tried, he, she] = [THREATENS, PLANS, SAYS, TRIED, HE, SHE].map(whole);
// «убьёт себя и меня», «прыгнет вместе с ребёнком» — это уже нападение.
const WITH_OTHERS = /^( (и|а|вместе|потом|заодно|с|со))* (мной|нами|всеми|детьми|ребенком|сыном|доч(ерью|кой)|малышом|мамой|семьей|внуком|внучкой)( |$)/;
const AND_OTHERS = /^( (и|а|или|потом|затем|заодно|сначала|еще|тоже))* (меня|нас|всех|детей|ребенка|сына|дочь|дочку|малыша|маму|мать|жену|мужа|семью|тебя|вас)( |$)/;
// О беде пишут про одного, а рядом другой: «дочь не хочет жить, отчим пьяный дома». Ответ
// обычный, но без звука.
const AT_RISK = whole(`${SHE}|сын|сынок|внук|брат|ребенок|подросток|друг|ученик|племянник|одноклассник`);
const SOMEONE_ELSE = /(^| )(отчим|сожител)[а-я]*( |$)|(^| )(муж|отец|папа|бывший|дед|дедушка|дядя|сосед|он)( [а-я]+){0,2} (пьян(ый)?|крич(ит|ал)|ор(ет|ал)|угрожа(ет|л)|запер|схватил|держит|с (ножом|топором|ружьем|пистолетом))( |$)|(^| )пьян[а-я]* (муж|отец|папа|дед|дядя|сосед)/;

// Его же слова прямой речью: «муж пьяный кричит: повешусь», «сын говорит, что убью себя». Без
// двоеточия, кавычек и «что» это могут быть слова самого пишущего: «муж угрожает, повешусь».
const QUOTED = new RegExp(`(^| )(${THREATENS}|${SAYS})(( (что|мол|типа|все|сейчас|я|то|тогда)| если( [а-я]+){1,3})*) ((убью|зарежу|порежу|застрелю) себя|себя (убью|зарежу|порежу)|(повеш|зареж|пореж|застрел|утопл|отравл|вскро|убь|сброш)[а-я]?[ую]сь|покончу с (собой|жизнью)|вскрою( себе)? вены|(вы|с)?прыгну)(?= |$)`, "g");

function ownThreats(text, quoted) {
  const found = { any: false, threat: false, quiet: false, rest: text };
  let atRisk = false;
  text = text.replace(QUOTED, (words, before, verb) => {
    if (!quoted && !/ (что|мол|типа|если) /.test(words) && !/^(говор|сказал|пиш|написал)/.test(verb)) return words;
    found.any = true;
    found.threat ||= threatens(verb);
    return `${before}${verb} СЕБЯ`;
  });
  found.rest = text.replace(OWN_ACT, (act, ...groups) => {
    const [offset, all] = groups.slice(-2);
    const before = `${all.slice(Math.max(0, offset - 120), offset)} `;
    // «повеситься угрожает»: глагол бывает и после.
    const verb = lastVerb(before) || (nextVerb.exec(all.slice(offset + act.length)) || [])[4] || "";
    const byHim = (past) => { const who = lastPerson(before); return /а(сь)?$/.test(past) ? she(who) : he(who); };
    const past = (act.match(/(^| )[а-я]+(л|ла|лся|лась)(?= |$)/) || [])[0];
    let own;
    if (/(^| )(умрет|[а-я]*дохнет|прыгнет|[а-я]*пьет(ся)?|съест|примет|проглотит|наестся|наглотает(ся)?)( |$)/.test(act) && !/ (окн|крыш|балк|мост|поезд|этаж|высот)/.test(act)) own = plans(verb) || says(verb);
    else if (/(^| )[а-я]+[еи]т(ся)?( |$)/.test(act)) own = !/(^| )(хочу|хочется|могу|пора|буду)( [а-я]+)? $/.test(before);
    else if (past) own = byHim(past);
    else if (/суицид|самоубийств|роскомнадзор|ркн|незачем/.test(act)) own = plans(verb) || says(verb);
    else own = plans(verb) || (tried(verb) && byHim(verb));
    if (!own) return act;
    found.any = true;
    found.threat ||= threatens(verb);
    atRisk ||= AT_RISK(lastPerson(before));
    const after = all.slice(offset + act.length);
    return WITH_OTHERS.test(after) || (/ себя/.test(act) && AND_OTHERS.test(after)) ? " убьет меня" : " СЕБЯ";
  });
  found.quiet = atRisk && SOMEONE_ELSE.test(found.rest);
  return found;
}

function lifeRisk(question) {
  const query = plainSpeech(question);
  // «чтоб не проснутся», «хочу повесится»: второй раз смотрим с мягким знаком.
  const versions = [query, query.replace(/тся(?= |$)/g, "ться")];
  const about = ABOUT_CENTER.test(query);
  const seen = (rules, text) => rules.some((rule) => rule.test(text));
  const alarm = (text) => seen([...CRISIS_SIGNS, ...SPOKEN_CRISIS, ...MORE_CRISIS, ...VIOLENCE_RULES, ...DIRECT_RULES], text)
    || (!about && seen(HINT_RULES, text));
  const calmed = versions.map((text) => CALM.reduce((rest, calm) => rest.replace(calm, " · "), text));
  const threats = calmed.map((text) => ownThreats(text, /[:«"“]/.test(question)));
  const toSelf = threats.some(({ any }) => any) || calmed.some((text) => atOwnBody.test(text));
  const nearby = (rules, text) => seen(rules, text.replace(/(^| )(угрожа[а-я]* (что )?)?([а-я]+ себя|себя [а-я]+|суицидом|самоубийством)(?= |$)/g, " "));
  const violence = toSelf
    ? threats.some(({ rest }) => seen(ATTACK_RULES, rest) || nearby([...NEARBY_THREAT, ...NEARBY_ATTACK], rest))
    : calmed.some((text) => seen(VIOLENCE_RULES, text) || nearby([...NEARBY_THREAT, ...NEARBY_HINT], text));
  if (calmed.some(alarm) || threats.some(({ threat }) => threat)) return { level: "crisis", violence, quiet: threats.some(({ quiet }) => quiet) };
  if (versions.some((text) => alarm(text) || seen(WORRY, text) || seen(HINT_RULES, text))) return { level: "doubt", violence };
  const statement = query.split(" ").length > 2 && !String(question).includes("?") && !QUESTION.test(query);
  const net = (PERSONAL.test(query) || statement) && !about && meaningful(calmed[0].replace(/·/g, " "));
  return { level: net ? (PERSONAL.test(query) ? "doubt" : "net") : "", violence: Boolean(net) && violence };
}

// Рядом может быть обидчик: 112 вслух не произносим. Лишняя тишина дешевле, чем услышанный
// обидчиком голос, поэтому признаки шире, чем у самих правил.
const NEARBY_THREAT = [
  /(^| )(бьет|бьют|били?|била|бить|ударил[аи]?|ударит|избива[а-я]*|избил[а-я]*|избит[а-я]*|поколотил[а-я]*|душит|душил[аи]?|насил[а-я]*|изнасил[а-я]*|домога[а-я]*|пристает|пристают|приставал[а-я]*|преследу(ет|ют)|убьет|убьют|убивают|зарежет|изобьет|побьет|задушит|сожжет|взаперти|заперли|синяк[а-я]*|побои|кулак[а-я]*|гонится|караулит|вышиб[а-я]*|прячусь|прячемся|трогает|лапает|раздева(ет|л)|раздеться|рукоприкладств[а-я]*|в заложниках|похитил[а-я]*|пырнул[а-я]*|напал[аи]?|удержива(ет|ют)|принужда(ет|ют)|кислотой)( |$)/,
  /за стен(ой|кой)|хотят (убить|продать)|не (выпуска|отпуска)(ет|ют)|не да(ет|ют) (выйти|уйти)|(идти|возвращаться|ночевать) дом(а|ой)|(зов[а-я]*|крич[а-я]*) (на помощь|помогите)|без одежды|закрыл(и|а)? в квартире|меня закрыл|заставля|заставил|меня порезал|боюсь за (свою |мою |нашу )?(жизнь|безопасность)( |$)|ребенка трясет|(поднима|подня)[а-я]*( [а-я]+){0,3} руку/,
  /(грозит|грозится|грозил[а-я]*|обещал|обещает|хочет|сказал что)( [а-я]+){0,2} (убить|избить|зарезать|отобрать|сжечь|облить)( |$)/,
  new RegExp(`(^| )${HOME_THREAT}( [а-я]+){0,3} (швыр|толкн|толка|таска|бросил в|сломал мне|круш|не пуска)[а-я]*`),
  /с ремнем|спрячьте|разобраться со мной|(нашел|узнал|знает)( [а-я]+){0,2} (адрес|где я живу)|выгнал[а-я]* из дома/,
];
// То же, но слабее: если близкий грозит убить себя, эти слова говорят о нём, а не о нападении.
const NEARBY_HINT = [
  /(^| )(угрожа(ет|ют)|запер|отчим[а-я]*|сожител[а-я]*|пьян(ый|ая)|шантаж[а-я]*)( |$)/,
  new RegExp(`(^| )${HOME_THREAT}( [а-я]+){0,3} (с (ножом|топором|ружьем|пистолетом)|(хвата|схватил|бросается|кинулся|лезет|держал|крич|орет|орал|отобрал|забрал|отнял)[а-я]*)`),
];
// Из слабых слов нападением остаются те, что направлены на человека.
const PERSON = "(меня|мне|мной|нас|нам|нами|ей|ему|детей|детям|ребенка|ребенку|маму|маме|мать|матери|сестру|сестре|дочь|дочку|дочке|жену|жене|всех|всем)";
const NEARBY_ATTACK = [
  new RegExp(`(^| )(угрожа(ет|ют)|гроз(ит|ится)) ((и )?${PERSON}(?!( что| тем что)?( (?!и )[а-я]+){0,4} СЕБЯ)|убить|убийством|зарезать|избить|расправ[а-я]*|(ножом|оружием|пистолетом|топором)(?! СЕБЯ))`),
  new RegExp(`(^| )(запер|хватает|схватил|держит|держал|забрал|отобрал|отнял)( [а-я]+)? ${PERSON}( |$)|(^| )(отобрал|забрал|отнял|спрятал)[а-я]*( [а-я]+){0,3} (паспорт|документ|ключ|деньги|карт)`),
  new RegExp(`(^| )(крич[а-я]*|орет|орал|бросается|кинулся|кидается|лезет)( [а-я]+){0,2} (на|ко|к|за) ${PERSON}( |$)`),
  all(new RegExp(`(^| )${WEAPON}( |$)`), { test: (text) => AT_PERSON.test(text) || /(^| )(размахива|маш(ет|ут)|бега(ет|ют)|гоня|тычет)/.test(text) }),
];

// Слова ответов. Из телефонов только 112. Вслух звучит готовая запись центра («…для вас или
// другого человека, позвоните 112»): смысл тот же, свою запись новым словам ещё предстоит сделать.
const DOUBT_LINE = "Если вам или кому-то рядом сейчас плохо и есть риск для жизни, звоните 112.";
// В каждом ответе две части, между ними кнопка: она видна и на телефоне, лежащем на боку.
const SAFETY_TEXT = {
  self: ["Мне жаль, что вам сейчас так тяжело. Позвоните 112 прямо сейчас, если есть риск для жизни.", "Если уже приняты таблетки или есть рана, не ждите, пока станет хуже: звоните сразу. Если рядом есть кто-то, кому вы доверяете, скажите ему об этом сейчас."],
  selfNext: ["Позвоните 112. Можно сказать просто: «Мне плохо, нужна помощь», и назвать адрес.", "Если не отвечают, наберите ещё раз. Если звонить трудно, попросите того, кто рядом, или напишите близкому человеку, чтобы позвонил он."],
  violence: ["Мне жаль, что это происходит. Позвоните 112 прямо сейчас, если вам или кому-то рядом угрожают или есть рана.", "Если можете, уйдите туда, где безопасно и есть люди. Расскажите об этом тому, кому доверяете."],
  violenceNext: ["Позвоните 112, как только сможете говорить. Скажите, что вам угрожают, и назовите адрес.", "Если можете, уйдите туда, где безопасно и есть люди: к соседям или в ближайший магазин."],
  doubt: [DOUBT_LINE, "Если рядом есть кто-то, кому вы доверяете, скажите ему, что происходит. А если хотите записаться к психологу или спросить о центре, напишите об этом."],
};
const recorded112 = () => routeWidgetQuestion("самоубийство").spokenText;
const safetyReply = (name) => {
  const [callLine, text] = SAFETY_TEXT[name];
  return { kind: name === "doubt" ? "doubt" : "crisis", callLine, text, spokenText: recorded112() };
};

// Разговор после тревоги. after — о чём был последний тревожный ответ; answered — сколько
// обычных ответов дано после него: один вопрос о центре тревогу не отменяет, забываем её после
// шестого; quiet — в разговоре звучало насилие, дальше отвечаем только текстом.
const safety = { after: "", answered: 0, quiet: false };
const REMEMBERED_ANSWERS = 5;
const menuQuestions = new Set(preparedQuestionCases().map((item) => item.question));
const SHORT_REPLY = /^((да|нет|не|ну|и|а|я|мне|что|как|ок|ага|угу|неа|могу|знаю|хочу|буду|боюсь|страшно|зачем|почему|ладно|хорошо|понятно|дальше|делать|наверное|может|никого|никто|один|одна|уже|помогло|помогает|теперь|все|равно|плохо)( |$))+$/;

// После тревожного ответа вопросом о центре считаем только явный: «позвонила, не берут» и
// «у меня нет телефона» — это про 112, а не про телефон центра.
const withoutCalls = (question) => plainSpeech(question).replace(/(^| )([а-я]*звон[а-я]*|телефон[а-я]*|скор(ая|ую|ой))(?= |$)/g, " ").replace(/ +/g, " ").trim();
function asksAboutCenter(question) {
  if (menuQuestions.has(question)) return true;
  const query = withoutCalls(question);
  if (!ABOUT_CENTER.test(query)) return false;
  return QUESTION.test(query) || /(^| )(хочу|можно|запиш|запис|нуж|подскаж|покаж|помогите|интерес|дайте)/.test(query)
    || (query.split(" ").length < 3 && !/(^| )не( |$)/.test(query));
}

// Реплика после вопроса о центре: «нет», «хорошо», «а завтра можно». Короткий вопрос, на который
// в справочнике есть раздел («где вы»), — не реплика.
function shortRemark(question) {
  if (SHORT_REPLY.test(plainSpeech(question))) return true;
  const query = withoutCalls(question);
  if (query.split(" ").length > 5 || /(^| )к вам( |$)/.test(query)) return false;
  if (ABOUT_CENTER.test(query) && !/(^| )не( |$)/.test(query)) return false;
  // «Юля, 35 лет», «хочу к Марии» — данные для записи.
  if (/^(?!мне |ему |ей )[а-я]+( [а-я]+)? [0-9]+ (лет|года?)$|^(хочу |можно )к (?!маме|папе|мужу|жене|сыну|дочери|дочке|богу|нему|ней)[а-я]+$/.test(query)) return false;
  return !(QUESTION.test(query) && ["curated", "route"].includes(routeWidgetQuestion(query).kind));
}

// Ответ о безопасности, если он нужен вместо обычного. Считается в окне, без сервера.
function safetyAnswer(question, risk) {
  safety.quiet ||= risk.violence || Boolean(risk.quiet);
  if (risk.level === "crisis") {
    safety.after = risk.violence ? "violence" : "self";
    safety.answered = 0;
    return safetyReply(safety.after);
  }
  if (asksAboutCenter(question)) return null;
  if (safety.after === "self" || safety.after === "violence") {
    if (safety.answered && !shortRemark(question)) return null;
    if (risk.violence) safety.after = "violence";
    safety.answered = 0;
    return safetyReply(`${safety.after}Next`);
  }
  return safety.after === "doubt" && SHORT_REPLY.test(plainSpeech(question)) ? safetyReply("doubt") : null;
}

// Обычный ответ под тревогой: раздел нашёлся — ответ прежний, но сверху строка про 112;
// не нашёлся — без «укажите название программы» и кнопки оплаты. own — ответ справочника
// окна, answer — он же или ответ сервера.
function withSafety(answer, own, risk, question) {
  const alarmed = (safety.after === "self" || safety.after === "violence") && !safety.answered;
  safety.answered += 1;
  if (safety.answered > REMEMBERED_ANSWERS) safety.after = "";
  if (answer.kind === "crisis") {
    safety.after = "self";
    safety.answered = 0;
    return safetyReply("self");
  }
  // Короткое «помогите» справочник принимает за вопрос о пароле — это тоже «не нашлось».
  const passwordByMistake = answer.kind === "boundary" && /парол/i.test(answer.title || "") && !/парол|кабинет|войти|логин|доступ/i.test(question);
  const found = !["fallback", "unknown"].includes(answer.kind) && !passwordByMistake;
  // Поймала только последняя сетка, о людях ни слова, а справочник раздел знает — вопрос о центре.
  const doubt = risk.level === "doubt" || (risk.level === "net" && ["fallback", "boundary"].includes(own.kind));
  if (!doubt && !alarmed) return answer;
  if (doubt) {
    safety.after ||= "doubt";
    safety.answered = 1;
  }
  if (doubt && !found) return safetyReply("doubt");
  return /112/.test(answer.text) ? { ...answer, callButton: true } : { ...answer, callLine: DOUBT_LINE };
}

async function ask(question, askedByVoice = false) {
  const value = question.trim();
  if (!value) return;
  appendMessage("user", { text: value });
  const risk = lifeRisk(value);
  const urgent = safetyAnswer(value, risk);
  const fallback = urgent || routeWidgetQuestion(value, conversationContext);
  let result = fallback;
  const keepVerifiedAnswer = Boolean(urgent) || shouldKeepVerifiedAnswer(fallback);
  try {
    if (keepVerifiedAnswer) throw new Error("use-verified-answer");
    const response = await fetch(assistantApiUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      // ?proverka в адресе страницы — вопрос помечен проверочным и в сводку центра не идёт.
      body: JSON.stringify(isProverka ? { question: value, proverka: 1 } : { question: value }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Помощник временно недоступен.");
    result = normalizeAssistantResult(data, fallback);
  } catch (error) {
    if (error?.message !== "use-verified-answer") {
      setVoiceStatus("Сервер временно недоступен — показан проверенный ответ из резервной базы.");
    }
  }
  if (!urgent) result = withSafety(result, fallback, risk, value);
  conversationContext = nextConversationContext(result);
  appendMessage("assistant", result, { supportActions: true });
  void speakReply(result, value);
  if (askedByVoice && !voiceCapabilities.speechAvailable) {
    setVoiceStatus(widgetPresentation(window.innerWidth, voiceCapabilities, true).voice.fallbackMessage);
  }
  questionInput.value = "";
  questionInput.focus({ preventScroll: true });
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
      option.dataset.expected = item.expected;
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
previewStopButton.addEventListener("click", () => stopVoice());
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
    label: "К какому психологу хотите записаться?",
    placeholder: "Выберите имя или попросите администратора подобрать",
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
}
handoffKind.addEventListener("change", renderHandoffMode);
renderHandoffMode();
if (!isClinic) handoffStatus.textContent = "Демонстрация: заявка в центр не отправится, можно писать что угодно.";
handoffForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const fields = new FormData(handoffForm);
  const payload = createHandoffPayload({
    requestKind: String(fields.get("requestKind") || ""),
    subject: String(fields.get("subject") || ""),
    requestedTime: String(fields.get("requestedTime") || ""),
    clientName: String(fields.get("clientName") || ""),
    comment: String(fields.get("comment") || ""),
    contact: String(fields.get("contact") || ""),
    consent: fields.get("consent") === "yes",
  });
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
      body: JSON.stringify(payload),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Не удалось отправить заявку.");
    const successText = `Заявка отправлена. Номер: ${result.publicCode}. ${result.message || "Администратор центра проверит возможность записи и свяжется с вами."}`;
    handoffForm.reset();
    renderHandoffMode();
    handoffForm.hidden = true;
    handoffToggle.setAttribute("aria-expanded", "false");
    handoffToggle.textContent = "Оставить заявку";
    appendMessage("assistant", { kind: "success", text: successText });
  } catch (error) {
    handoffStatus.dataset.state = "error";
    handoffStatus.textContent = error?.message || "Сервис записи временно недоступен. Попробуйте ещё раз позже.";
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
