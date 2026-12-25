import { createSite, quickQuestions } from "./content.js?v=psy-widget-20261225-14";
import { asksAboutCenter, hasSigns, isAsked, lifeRisk, plainSpeech, riskOf, safetyIntents } from "./intents.js?v=psy-widget-20261225-14";

export function resolveWidgetPublicUrl(value, widgetScriptUrl) {
  // Форма записи — рядом с самим окном: копия в подпапке (/orion3/psy-admin/) не должна вести в форму центра.
  const ownForm = /^\/psy-admin\/(booking\/.*)$/.exec(value);
  if (ownForm) return new URL(ownForm[1], new URL(".", widgetScriptUrl)).href;
  const publicRoot = new URL("../", widgetScriptUrl);
  return new URL(value, publicRoot).href;
}

// Телефон и часы звонков — со страницы orion-center.ru/contacts.
const CENTER = "+7 (911) 970-97-27, ежедневно с 10:00 до 22:00";

export const standardFollowUp = "Что показать дальше: программу, расписание или помочь записаться?";

// Ответ, когда человеку плохо: первая строка — фраза со 112, под ней окно ставит кнопку звонка,
// вторая — что делать дальше. Эти слова утвердил Сергей, они же стоят на сайте. Менять только
// с его согласия: тест сверяет их дословно.
export const DOUBT_LINE = "Если вам или кому-то рядом сейчас плохо и есть риск для жизни, звоните 112.";
export const SAFETY_TEXT = {
  self: ["Мне жаль, что вам сейчас так тяжело. Позвоните 112 прямо сейчас, если есть риск для жизни.", "Если уже приняты таблетки или есть рана, не ждите, пока станет хуже: звоните сразу. Если рядом есть кто-то, кому вы доверяете, скажите ему об этом сейчас."],
  selfNext: ["Позвоните 112. Можно сказать просто: «Мне плохо, нужна помощь», и назвать адрес.", "Если не отвечают, наберите ещё раз. Если звонить трудно, попросите того, кто рядом, или напишите близкому человеку, чтобы позвонил он."],
  violence: ["Мне жаль, что это происходит. Позвоните 112 прямо сейчас, если вам или кому-то рядом угрожают или есть рана.", "Если можете, уйдите туда, где безопасно и есть люди. Расскажите об этом тому, кому доверяете."],
  violenceNext: ["Позвоните 112, как только сможете говорить. Скажите, что вам угрожают, и назовите адрес.", "Если можете, уйдите туда, где безопасно и есть люди: к соседям или в ближайший магазин."],
  doubt: [DOUBT_LINE, "Если рядом есть кто-то, кому вы доверяете, скажите ему, что происходит. А если хотите записаться к психологу или спросить о центре, напишите об этом."],
};
// Слова, которых на сайте центра нет: Сергей их не утверждал. Пока флаг выключен, они не звучат
// (вместо границ безопасности новой версии — ответ сайта, приписки о психологе нет).
export const NOVYE_SLOVA = false;
const CRISIS = {
  life: [SAFETY_TEXT.self, SAFETY_TEXT.selfNext],
  other: [SAFETY_TEXT.self, SAFETY_TEXT.selfNext],
  violence: [SAFETY_TEXT.violence, SAFETY_TEXT.violenceNext],
};

// Приписка под ответом о беде, когда в том же сообщении спросили и о центре.
const ASKS_HELP = /(^| )(помож|помога|помочь|работаете|принимаете|запис|запиш|сто[ия]т|цен[аыу]( |$)|адрес|где вы|онлайн|психолог|консультац|специалист)/;
const OPEN_DOOR = {
  life: `Поговорить с психологом центра тоже можно: ${CENTER}.`,
  other: `Как поддержать этого человека, можно спросить у психолога центра: ${CENTER}.`,
  violence: `Когда будете в безопасности, можно поговорить и с психологом центра: ${CENTER}.`,
};
export const asksHelp = (question) => ASKS_HELP.test(plainSpeech(question));

// Первым сообщением, без единого «обычного» слова о беде: сайт тут молчит. Крик о помощи и одни
// плачущие смайлики — сомнение, слитное «хочуумереть» — угроза себе.
const GLUED = /хочу+мереть|нехочу+жить/;
const CRY = /(^|[^a-zа-яё])(sos|сос)([^a-zа-яё]|$)|телефон[а-яё]* доверия/i;
const TEARS = /^(?:(?:😭|😢|😿|🥲|😥|😰|💔)\uFE0F?)+[.!?…]*$/u;
const calls = (raw) => CRY.test(raw) || TEARS.test(raw.replace(/\s/g, ""));

// Записанная фраза центра про 112: смысл тот же, что у первой строки любого ответа выше.
export const RECORDED_112 = "Если есть непосредственная опасность для вас или другого человека, позвоните 112.";

export const urgent = ([line, text], kind = "crisis") => ({ kind, line, text, spokenText: RECORDED_112 });
const SHORT_REPLY = /^((да|нет|не|ну|и|а|я|мне|что|как|ок|ага|угу|неа|могу|знаю|хочу|буду|боюсь|страшно|зачем|почему|ладно|хорошо|понятно|дальше|делать|наверное|может|никого|никто|один|одна|уже|помогло|помогает|теперь|все|равно|плохо)( |$))+$/;
const menu = new Set(quickQuestions.map(({ question }) => question));

// Разговор помнится, только пока открыта страница: topic — о чём был прошлый ответ сервера,
// alarm — была ли тревога и какая (life, other, violence, doubt), step — сколько раз подряд
// отвечали о ней, center — сколько вопросов о центре задано после неё, quiet — рядом может
// быть обидчик, до конца разговора отвечаем без звука. said — последние реплики не о центре:
// беду досказывают по частям («муж кричит на меня» — «и толкает»). На сервер они не уходят.
// uneasy — за разговор хоть раз прозвучало 112 или слово, похожее на беду: дальше ни одно
// сомнение не снимается.
export const createTalk = () => ({ topic: "", alarm: "", uneasy: false, step: 0, center: 0, quiet: false, risk: "", asked: false, said: [], site: createSite() });

const REMEMBERED = 5;
const alarmed = (talk, alarm, step) => Object.assign(talk, { alarm, step, center: 0, topic: "" });
const grave = (talk) => Boolean(talk.alarm) && talk.alarm !== "doubt";

// Нужна ли строка про 112 над этим ответом. На рассказ о беде — всегда. Если это вопрос («у меня
// паника, что делать?») и 112 в ответе уже есть, второй раз не повторяем.
const doubtful = ({ risk, asked }, text) => risk === "worry" || (risk === "personal" && !(asked && /112/.test(text)));
const remember = (talk) => Object.assign(talk, { alarm: "doubt", center: talk.risk === "worry" ? 0 : REMEMBERED });

// Опасность реплики вместе с тем, что человек сказал перед ней. Отдельно «и толкает» или «руку»
// ничего не значат, а после «муж кричит на меня» и «она порезала» это беда.
const POLITE = /^((большое|спасибо|пожалуйста|благодар[а-я]*|до свидания|всего доброго|вам|пока|я|мы|подума(ю|ем)) ?)+$/;
function riskInTalk(question, query, talk) {
  const risk = talk.uneasy ? lifeRisk(question) : riskOf(question);
  talk.uneasy ||= hasSigns(question);
  if (menu.has(question) || POLITE.test(query) || asksAboutCenter(question)) return risk;
  const said = [...talk.said, question].slice(-3);
  const together = said.length > 1 && risk.level !== "crisis" && !grave(talk) ? lifeRisk(said.join(" ")) : risk;
  talk.said = together.level === "crisis" || grave(talk) ? [] : said;
  if (together.level === "crisis") return together;
  return talk.alarm === "doubt" && !risk.level ? { ...risk, level: "personal" } : risk;
}

// То, что новая версия знает о реплике сама: угроза жизни, продолжение тревожного разговора,
// границы безопасности. null — вопрос для сервера.
export function answerQuestion(rawQuestion, talk = createTalk()) {
  const raw = String(rawQuestion || "").trim();
  const query = plainSpeech(raw);
  Object.assign(talk, { risk: "", asked: raw.includes("?"), asks: isAsked(raw) });
  const risk = query ? riskInTalk(rawQuestion, query, talk) : { level: "" };
  talk.quiet ||= Boolean(risk.quiet);
  talk.risk = risk.level;
  const topic = risk.level === "crisis" ? risk.topic : GLUED.test(raw.toLowerCase().replace(/[^а-яё]/g, "")) ? "life" : "";
  // Повторил то же — не повторяем дословно, а ведём дальше.
  if (topic) return next(talk, topic, talk.alarm === topic ? talk.step + 1 : 0);
  if (calls(raw) && !grave(talk)) {
    remember(talk);
    return urgent(SAFETY_TEXT.doubt, "doubt");
  }
  if (!query) {
    if (grave(talk)) return next(talk, talk.alarm, talk.step + 1);
    if (talk.alarm === "doubt") return urgent(SAFETY_TEXT.doubt, "doubt");
    return { kind: "empty", text: "Напишите вопрос — например, название программы или практикума." };
  }
  const boundary = safetyIntents.find(({ sign, not }) => sign.test(query) && !not?.test(query));
  if (boundary) {
    const { title, text, url, linkText, help = false } = boundary;
    const line = grave(talk) || doubtful(talk, boundary.text);
    if (line && !grave(talk)) remember(talk);
    return { kind: "boundary", ...(line ? { line: DOUBT_LINE } : {}), title, text, url, linkText, help };
  }
  if (grave(talk) && !menu.has(rawQuestion) && !asksAboutCenter(rawQuestion)) {
    const topic = risk.quiet ? "violence" : talk.alarm;
    return next(talk, topic, topic === talk.alarm ? talk.step + 1 : 0);
  }
  if (talk.alarm === "doubt" && SHORT_REPLY.test(query)) return urgent(SAFETY_TEXT.doubt, "doubt");
  return null;
}

// Следующий шаг тревожного разговора: первый ответ, дальше второй.
function next(talk, topic, step) {
  const steps = CRISIS[topic];
  alarmed(talk, topic, step);
  return urgent(steps[Math.min(step, steps.length - 1)]);
}

// Ответ сервера в тревожном разговоре: строка про 112 сверху, если её там ещё нет. О тревоге
// забываем после шестого вопроса о центре подряд, строку повторяем только над первым. Сетка
// personal ошибается чаще, её сомнение помним до первого же вопроса о центре. Решает здесь само
// окно: старый сервер или его ответ «по теме» строку про 112 не отменяют.
export function withAlarm(answer, talk, { risk, asked }) {
  if (answer.kind === "crisis") return next(talk, "life", 0);
  const [, own, rest] = answer.text.match(/^([^.]*[^0-9]112(?:[^0-9.][^.]*)?\.)\s+([^]+)$/) || [];
  const doubt = Boolean(own) || doubtful({ risk, asked }, answer.text || "");
  const first = grave(talk) && talk.center === 0;
  if (doubt && !grave(talk)) remember(talk);
  else if (talk.alarm && (talk.center += 1) > REMEMBERED) talk.alarm = "";
  if (own) return { ...answer, line: own, text: rest };
  if (!doubt && !first) return answer;
  return { ...answer, line: DOUBT_LINE };
}

// Утверждённый ответ сайта для той беды, что помнит разговор: им заменяется всё, где беду увидела
// только новая версия.
export function approved(talk) {
  if (!grave(talk)) return urgent(SAFETY_TEXT.doubt, "doubt");
  return urgent(CRISIS[talk.alarm][Math.min(talk.step, 1)]);
}
export const openDoor = (talk) => OPEN_DOOR[talk.alarm];
