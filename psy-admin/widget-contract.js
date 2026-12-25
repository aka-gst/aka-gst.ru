import { quickQuestions } from "./content.js?v=psy-widget-20261225-14";
import { asksAboutCenter, lifeRisk, plainSpeech } from "./intents.js?v=psy-widget-20261225-14";
import { answerQuestion, approved, asksHelp, createTalk, DOUBT_LINE, NOVYE_SLOVA, openDoor, SAFETY_TEXT, standardFollowUp, urgent, withAlarm } from "./router.js?v=psy-widget-20261225-14";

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

// Ответ сервера показывается как есть, без вступлений окна. Отказ «я не могу…» правила центра
// не допускают — считаем, что сервер не ответил.
export function normalizeAssistantResult(result) {
  if (typeof result?.text !== "string" || !result.text) throw new Error("сервер не прислал ответа");
  if (/(?:^|[.!?]\s*)(?:я\s+не\s+(?:могу|буду|имею|ставлю|провожу|стану)(?:\s|$|[,.!?;:—-])|по\s+одному\s+сообщению(?:\s|$|[,.!?;:—-]))/iu.test(result.text)) throw new Error("сервер прислал отказ");
  return {
    kind: result.kind || "route",
    text: result.text,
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
  ...(!answer.followUp && ["fact", "route"].includes(answer.kind) && !answer.line && !/112|\+7|администратор/.test(answer.text) ? { followUp: standardFollowUp } : {}),
});

// Ответ о беде: строка или кнопка 112, тревожный ответ, 112 в самом тексте.
export const aboutTrouble = (answer) => Boolean(answer.line || answer.callButton)
  || ["crisis", "doubt"].includes(answer.kind) || /(^|\D)112(\D|$)/.test(answer.text);
// Звать прийти вдвоём, когда в разговоре насилие, нельзя.
const TOGETHER = /вдво[её]м|с парами/i;
// Эти ответы сами ничего не сообщают: под ответом о беде они бы только спорили с ним.
const EMPTY_KINDS = ["unknown", "fallback", "empty"];
// Под сомнением нужен ответ на сам вопрос: спросивший про вход иначе уйдёт ни с чем. Но не любой:
// - общее «точного ответа нет, вот телефон» — только о самом центре и доме: на «кому я нужна?» оно
//   звучит отказом;
// - справку «куда нажать» (route) сервер подбирает и по случайному слову — только на вопрос о деле;
// - кто не спрашивал, а рассказывал, увидит одно: к кому с этим идти. Слово «дети» в рассказе ещё не
//   повод звать к детскому психологу.
const PRACTICAL = /^(а |и |но |ну )?(где|куда|когда|кто|кому|к кому|(во |до )?скольк|почем|как(ой|ая|ое|ие|ую)|есть|можно|нужн|нужен|(что|чем)( |$)|как( [а-я]+)? [а-я]+(ть|ться|ти)( |$))|(^| )(ли|вы|вам|вас|ваш[а-я]*)( |$)|(^| )(мне|нам) (бы )?(психолог|специалист|терапевт|консультаци)/;
const HERE = /(^| )((к|ко|до) вам|(у|от|до) вас|ваш[а-я]*|вход[а-я]*|подъезд[а-я]*|этаж[а-я]*|лифт[а-я]*|пандус[а-я]*|ступен[а-я]*|парков[а-я]*)( |$)/;
const TO_WHOM = /^(с|со|о|об|поговорить) (?!детьми)[^]*(психолог|терапевт|конфликтолог)/i;
const partsOf = (question) => question.split(/[,.!?;:…\n()]+/);
const answersTo = (question, { kind, text }, topic, risk) => {
  const practical = partsOf(question).some((part) => PRACTICAL.test(plainSpeech(part)));
  // Рядом тяжёлые слова («запись отмените, она умерла для всех»): просьба без вопроса справки не ждёт.
  const toCenter = asksAboutCenter(question) && (practical || risk !== "worry");
  const asked = practical || toCenter || question.includes("?");
  if (kind === "route") return practical || toCenter;
  if (kind === "unknown" && (!topic || topic === "unknown")) return asked && (toCenter || HERE.test(plainSpeech(question)));
  return asked ? ["fact", "unknown", "boundary"].includes(kind) : kind === "fact" && TO_WHOM.test(text);
};
// Беду увидела только новая версия, сайт сказал мягко: на сервер уходит один вопрос о центре, слова о
// беде остаются в браузере.
const calmPart = (question) => partsOf(question).find((part) => asksAboutCenter(part) && PRACTICAL.test(plainSpeech(part)) && !lifeRisk(part).level);
// В ссоре звать вдвоём тоже не стоит, даже если о насилии прямо не сказано.
const QUARREL = /(^| )(муж|жен|парен|парн|супруг|он |бывш)[^]*( |^)(крич|кричу|ор[её]т|руга|пь[её]т|пьян|угрож|бо(юсь|ится)|злой|злится|ревну|контролир|жутк|агресс|скандал)/;

// ПРАВИЛО ОТВЕТА — одно и здесь, на выходе.
// Первой на любую реплику отвечает функция нынешнего сайта (content.js, createSite) со своей
// памятью разговора. Её ответ о беде показывается сразу и дословно, сервера не ждёт. Ответ новой
// версии только добавляется ниже (more, а от сервера — later), и только если он не о беде, не
// пустой и не зовёт вдвоём при насилии. Увидела беду только новая версия — звучит утверждённый
// ответ сайта для этого вида беды.
// Сомнение — не беда: слова про 112 те же и первые, а под ними ответ на то, что спросили (beneath).
// Снимать само сомнение нельзя ничем: «муж у подъезда, есть другой вход?» сложено из обычных слов.
// send({ question, lastTopic }, signal) — ответ сервера.
export async function resolveAnswer(question, { send, talk = createTalk(), timeoutMs = 10000 }) {
  const { quiet, grave, settle, ...site } = talk.site(question);
  talk.quiet ||= quiet;
  const own = answerQuestion(question, talk);
  // Границы новой версии сказаны словами, которых на сайте нет: пока они выключены, вместо них
  // ответ сайта. Текст при этом всё равно не уходит на сервер.
  const local = own?.kind === "boundary" && !NOVYE_SLOVA ? { ...site, line: own.line } : own;
  const now = { risk: talk.risk, asked: talk.asked }; // пока ждём сервер, человек может спросить другое
  const violent = () => talk.quiet || talk.alarm === "violence";
  const below = (answer) => answer && !aboutTrouble(answer) && !EMPTY_KINDS.includes(answer.kind)
    && !(violent() && TOGETHER.test(answer.text)) ? present(answer) : undefined;
  // Ответ сервера под словами про 112. Прямая беда и насилие — только правило below. Сомнение: сервер
  // тоже усомнился и поставил свою строку про 112 — показываем ответ без неё, если он по делу.
  const doubting = () => now.risk !== "crisis" && !grave && site.kind !== "crisis" && !violent() && ["", "doubt"].includes(talk.alarm);
  const beneath = (reply) => {
    const calm = below(reply?.body);
    if (calm || !reply || !doubting()) return calm;
    const { line, ...answer } = reply.seen;
    return answersTo(question, answer, reply.topic, now.risk) && !(TOGETHER.test(answer.text) && QUARREL.test(plainSpeech(question))) ? present(answer) : undefined;
  };
  // После беды на вопрос о центре или о записи под ответом есть и запись.
  const bookable = () => Boolean(talk.alarm || aboutTrouble(site)) && (asksAboutCenter(question) || asksHelp(question));
  const finish = (answer, extra = {}) => {
    const note = NOVYE_SLOVA && own?.kind === "crisis" && asksHelp(question) ? openDoor(talk) : "";
    const more = extra.more || (note ? present({ kind: "route", text: note }) : undefined);
    return { ...present(answer), ...(more ? { more } : {}), ...(extra.later ? { later: extra.later } : {}), ...(bookable() ? { book: true } : {}) };
  };
  // Память функции сайта: реплика, ушедшая на сервер, попадает в неё, когда он ответил или
  // отказал. Молчит — в памяти её нет, как у нынешнего сайта. Не уходит на сервер — сразу.
  if (local || (grave && aboutTrouble(site))) settle?.();
  const request = async (body) => {
    const controller = new AbortController();
    let timer;
    const late = new Promise((_, reject) => {
      timer = setTimeout(() => { reject(Object.assign(new Error("сервер не ответил в срок"), { silent: true })); controller.abort(); }, timeoutMs);
    });
    try {
      return await Promise.race([send(body, controller.signal), late]);
    } finally {
      clearTimeout(timer);
    }
  };
  // Сервер: seen — ответ с учётом тревоги, body — он же без своей фразы про 112. null — не ответил.
  const ask = async () => {
    let silent = false;
    try {
      const result = await request({ question, ...(talk.topic ? { lastTopic: talk.topic } : {}) });
      const answer = normalizeAssistantResult(result);
      talk.topic = typeof result.topic === "string" ? result.topic : "";
      const seen = withAlarm(answer, talk, now);
      return { seen, topic: result.topic, body: answer.kind === "crisis" ? answer : { ...answer, text: seen.line && seen.line !== DOUBT_LINE ? seen.text : answer.text } };
    } catch (error) {
      silent = Boolean(error?.silent);
      return null;
    } finally {
      if (!silent) settle?.();
    }
  };

  if (aboutTrouble(site)) {
    const part = own?.kind === "crisis" && site.kind === "doubt" ? calmPart(question) : "";
    if (part) return finish(site, { later: request({ question: part.trim() }).then((result) => below(normalizeAssistantResult(result))).catch(() => undefined) });
    if (local) return finish(site, { more: below(local) });
    // Прямые слова о беде из браузера не уходят.
    return finish(site, grave ? {} : { later: ask().then(beneath) });
  }
  if (local && aboutTrouble(local)) {
    if (own.kind !== "boundary") return finish(own);
    return finish(approved(talk), { more: below({ ...local, line: undefined }) });
  }
  let answer = local;
  if (!answer) {
    const reply = await ask();
    // Без сервера отвечает справочник сайта.
    const seen = reply ? reply.seen : withAlarm(site, talk, now);
    const body = reply ? reply.body : site;
    if (seen.kind === "crisis" || seen.line) return finish(seen.kind === "crisis" ? seen : approved(talk), { more: reply ? beneath(reply) : below(body) });
    answer = seen;
  }
  if (violent() && TOGETHER.test(answer.text)) return finish(urgent(SAFETY_TEXT.violenceNext));
  return finish(answer);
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
