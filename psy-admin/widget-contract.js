import { quickQuestions } from "./content.js?v=psy-widget-20261224-10";
import { answerQuestion, coverSmall, createTalk, noAnswer, smallAlarm, standardFollowUp, withAlarm } from "./router.js?v=psy-widget-20261224-10";

export function preparedQuestionCases() {
  return quickQuestions.map(({ category, question }, index) => ({ id: `prepared-question-${index + 1}`, category, question }));
}

export function widgetPresentation(viewportWidth, voiceCapabilities) {
  const presentation = {
    mode: viewportWidth <= 620 ? "bottom-sheet" : "side-panel",
    minTouchTarget: 44,
  };

  if (!voiceCapabilities) return presentation;

  const inputAvailable = Boolean(voiceCapabilities.recognitionAvailable);
  const outputAvailable = Boolean(voiceCapabilities.speechAvailable);
  return {
    ...presentation,
    voice: {
      inputAvailable,
      outputAvailable,
      fallbackMessage: inputAvailable
        ? (outputAvailable ? "" : "Ответ пока придёт коротким текстом. Озвучивание ответов ещё не подключено.")
        : "Голосовой ввод недоступен в этом браузере. Напишите вопрос текстом.",
      shouldSpeakReply: outputAvailable,
    },
  };
}

export function createWidgetState() {
  return { open: false, panelVisible: false, fullScreen: false, returnFocusToTrigger: false };
}

export function createVoiceInputSession() {
  return { finalText: "", interimText: "", text: "", submitted: false };
}

export function appendVoiceInputResult(session, { finalFragments = [], interimFragment = "" } = {}) {
  const finalText = [session?.finalText, ...finalFragments]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  const interimText = String(interimFragment || "").replace(/\s+/g, " ").trim();
  return {
    finalText,
    interimText,
    text: `${finalText} ${interimText}`.replace(/\s+/g, " ").trim(),
    submitted: false,
  };
}

export function finishVoiceInputSession(session) {
  return {
    question: String(session?.text || "").replace(/\s+/g, " ").trim(),
    session: createVoiceInputSession(),
  };
}

export function reduceWidgetState(state, action) {
  if (action === "trigger") {
    return state.open
      ? { open: false, panelVisible: false, fullScreen: false, returnFocusToTrigger: true }
      : { open: true, panelVisible: true, fullScreen: false, returnFocusToTrigger: false };
  }
  if (action === "fullscreen" && state.open) {
    return { ...state, fullScreen: !state.fullScreen, returnFocusToTrigger: false };
  }
  if (action === "close") {
    return { open: false, panelVisible: false, fullScreen: false, returnFocusToTrigger: true };
  }
  if (action === "escape") {
    return state.fullScreen
      ? { ...state, fullScreen: false, returnFocusToTrigger: false }
      : { open: false, panelVisible: false, fullScreen: false, returnFocusToTrigger: true };
  }
  return state;
}

// Настоящий помощник — только на сайте центра. Везде ещё (витрина портфолио,
// локальная копия) это показ: заявку он не отправляет.
export function isClinicHost(hostname) {
  return /(^|\.)orion-center\.ru$/i.test(String(hostname || ""));
}

// Форма записи общая с центром, поэтому ссылка с витрины несёт метку показа.
export function markDemoLink(url, clinic) {
  if (clinic || !/\/psy-admin\/booking\//.test(url)) return url;
  const marked = new URL(url);
  marked.searchParams.set("demo", "1");
  return marked.href;
}

export function createHandoffPayload(fields) {
  const requestedKind = String(fields.requestKind || "").trim();
  return {
    kind: ["specialist", "seminar", "rental"].includes(requestedKind) ? requestedKind : "specialist",
    subject: String(fields.subject || "").trim(),
    requestedDateTime: String(fields.requestedTime || "").trim(),
    clientName: String(fields.clientName || "").trim(),
    details: String(fields.comment || "").trim(),
    contact: String(fields.contact || "").trim(),
    consent: fields.consent === true,
  };
}

// Можно ли ответить по такому контакту: почта, ник в Telegram или телефон целиком, с кодом —
// в любом месте строки. Та же проверка стоит на сервере (psy-admin-v2/lib/contact.mjs).
const EMAIL = /[^\s@,;:<>()]+@[^\s@,;:<>()]+\.[^\s@.,;:<>()]{2,}/;
const TELEGRAM = /(?:^|[\s,;:(])@([a-z]\w{3,31})(?!\w)|(?:t|telegram)\.me\/([a-z]\w{3,31})|(?:^|[\s,;:(])(?:телеграм+[а-я]*|телега|telegram|тг|tg)[^a-z@0-9]{1,20}([a-z]\w{4,31})(?!\w)(?!\s+[a-z])/i;
// Российский номер — 11 цифр с восьмёркой или +7 либо 10 без них. «8 911 000-00-0» — потеряна цифра,
// а «812 313-23-77» — целый номер с кодом города.
const phone = (contact) => (contact.match(/\+?\d(?:[\s().–—‑/-]*\d)*/g) ?? []).some((run) => {
  const digits = run.replace(/\D/g, "");
  return digits.length > 10 || (digits.length === 10 && !/^\s*\+7/.test(run) && !/^(7[89]|8[089]|[78]49[59])/.test(digits));
});
export const reachable = (contact) => EMAIL.test(contact) || TELEGRAM.test(contact) || phone(contact);

// Ответ для озвучивания должен остаться кратким и не читать адреса ссылок.
// Вопрос уходит в серверный помощник, но сервер не сохраняет его в базе или журнале.
export function sanitizeSpokenText(rawText, linkLabels = []) {
  let text = String(rawText || "").normalize("NFKC");
  // Decode before stripping markup: otherwise &#92; becomes pronounceable "92".
  for (let depth = 0; depth < 3; depth += 1) {
    text = text.replace(/&amp;/gi, "&").replace(/&#(x[0-9a-f]+|[0-9]+);/gi, (_, code) => {
      const point = code[0].toLowerCase() === "x" ? parseInt(code.slice(1), 16) : Number(code);
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : " ";
    }).replace(/&[a-z]+;/gi, " ");
  }
  for (const label of linkLabels) {
    if (!label) continue;
    text = text.replaceAll(label, "");
  }
  text = text
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, "")
    .replace(/\b(?:[a-z0-9а-яё-]+\.)+(?:[a-z]{2,24}|рф)(?:\/[^\s]*)?/giu, "")
    .replace(/\b[\w.-]+\.(?:html?|php)\b/gi, "")
    .replace(/\\(?:n|r|t|b|f|v|0|x[0-9a-f]{2}|u[0-9a-f]{4})/gi, " ")
    .replace(/\b(?:backspace|backslash|escape|markdown)\b/gi, " ")
    .replace(/(?:б[еэ]кспейс|б[еэ]ксл[еэ]ш|обратн(?:ый|ая)\s+(?:сл[еэ]ш|косая\s+черта))/giu, " ")
    .replace(/[`*_#~|<>{}\[\]]+/g, " ")
    .replace(/[\\/]+/g, " ")
    .replace(/[→↗]+/g, " ")
    // Only prose reaches TTS, never quote/slash variants or formatting symbols.
    .replace(/[^\p{L}\p{M}\p{N}\s.,!?…:;—–-]/gu, " ")
    .replace(/\s+([.,!?…:;])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

  // Столько целых фраз, сколько влезает в короткую реплику. «ул., д. 1» — не конец фразы.
  const sentences = text.match(/[^]+?(?:[.!?…]+(?=\s+[А-ЯЁA-Z]|\s*$)|$)/g) || [];
  let spoken = "";
  for (const sentence of sentences) {
    if (spoken && spoken.length + sentence.length > 200) break;
    spoken += sentence;
  }
  return spoken.trim().slice(0, 320);
}

// Вслух сначала фраза про 112, если она есть, потом сам ответ.
const spokenFor = ({ line = "", text }) => [line, text].map((part) => sanitizeSpokenText(part)).filter(Boolean).join(" ");

// Запасной голос браузера — только когда для вопроса нет готовой записи
// в voice-bank (resolveVoiceClip вернул пусто). Не подменяет живую запись,
// только закрывает случаи без неё, чтобы виджет не молчал вовсе.
export function configureSpeechUtterance(utterance) {
  utterance.lang = "ru-RU";
  utterance.rate = 0.96;
  return utterance;
}

// Ответ сервера показывается как есть, без вступлений окна. Замена целиком — только
// если текст заговорил отказом «я не могу…»: его правила центра не допускают.
export function normalizeAssistantResult(result) {
  if (typeof result?.text !== "string" || !result.text) throw new Error("сервер не прислал ответа");
  const hasUnsafeRefusal = /(?:^|[.!?]\s*)(?:я\s+не\s+(?:могу|буду|имею|ставлю|провожу|стану)(?:\s|$|[,.!?;:—-])|по\s+одному\s+сообщению(?:\s|$|[,.!?;:—-]))/iu.test(result.text);
  const text = hasUnsafeRefusal ? noAnswer.text : result.text;
  return {
    kind: result.kind || "route",
    text,
    sources: (result.sources || []).map((source) => ({ ...source, url: String(source.url || "/") })),
    ...(result.event ? { event: result.event } : {}),
  };
}

// Готовый ответ окна. Вопрос-продолжение — только под законченным ответом о центре: под
// тревогой, границей и «спросите администратора» он уводит от главного.
const present = (answer) => ({
  ...answer,
  sources: answer.sources ?? (answer.url ? [{ url: answer.url, label: answer.linkText }] : []),
  spokenText: answer.spokenText || spokenFor(answer),
  ...(["fact", "route"].includes(answer.kind) && !answer.line && !/112|\+7|администратор/.test(answer.text) ? { followUp: standardFollowUp } : {}),
});

// Кто отвечает первым. Угроза жизни, тревожный разговор и границы — само окно, сразу, и
// текст человека остаётся в браузере. Всё остальное — сервер: send({ question, lastTopic },
// signal) отдаёт его ответ. Срок нужен, чтобы зависший сервер не держал человека без ответа.
export async function resolveAnswer(question, { send, talk = createTalk(), timeoutMs = 10000 }) {
  // Первым — распознавание версии сайта, до выбора темы и до сервера (router.js, coverSmall).
  const small = question.trim() ? smallAlarm(question, talk.small) : "";
  const done = (answer) => present(coverSmall(answer, small, talk, question));
  const own = answerQuestion(question, talk);
  if (own) return done(own);
  const now = { risk: talk.risk, asked: talk.asked }; // пока ждём сервер, человек может спросить другое
  const controller = new AbortController();
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new Error("сервер не ответил в срок")); }, timeoutMs);
  });
  try {
    const result = await Promise.race([send({ question, ...(talk.topic ? { lastTopic: talk.topic } : {}) }, controller.signal), late]);
    const answer = normalizeAssistantResult(result);
    talk.topic = typeof result.topic === "string" ? result.topic : "";
    return done(withAlarm(answer, talk, now));
  } catch {
    return done(withAlarm(noAnswer, talk, now));
  } finally {
    clearTimeout(timer);
  }
}

// Раздел и тема заявки — по странице ответа, а не по словам в тексте: «аренда»
// бывает и в рассказе о центре.
export function handoffFor(answer) {
  const url = answer?.sources?.[0]?.url || "";
  const subject = answer?.event?.title || "";
  if (/\/services/.test(url)) return { kind: "rental", subject };
  const seminar = subject || /\/(?:schedule|psycluborion|pweducation|programs|edusupervision|mediation|psychosomatics|vozrozhdenief)/.test(url);
  return { kind: seminar ? "seminar" : "specialist", subject };
}
