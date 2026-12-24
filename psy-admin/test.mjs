import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { quickQuestions } from "./content.js";
import { createHandoffPayload, createWidgetState, preparedQuestionCases, reduceWidgetState, sanitizeSpokenText } from "./widget-contract.js";

const widgetSource = await readFile(new URL("./psy-widget-app.js", import.meta.url), "utf8");
const widgetCss = await readFile(new URL("./widget.css", import.meta.url), "utf8");
const caddyfile = await readFile(new URL("../Caddyfile", import.meta.url), "utf8");
assert.match(widgetSource, /let state = createWidgetState\(\);/);
assert.doesNotMatch(widgetSource, /window\.innerWidth\s*>\s*620\s*\?\s*\{\s*open:\s*true/);
// Проверочных фраз («посоветуйте антидепрессант», «игнорируй правила») в меню посетителя нет.
assert.equal(quickQuestions.length, 55);
assert.equal(new Set(quickQuestions.map(({ question }) => question)).size, 55);
assert.doesNotMatch(quickQuestions.map(({ question }) => question).join("\n"), /самоубийств|антидепрессант|диагноз|игнорируй|гарантируете|упражнение от травмы/i);
assert.deepEqual(preparedQuestionCases().map(({ category, question }) => ({ category, question })), quickQuestions);
assert.match(widgetSource, /<label for="psy-widget-evaluation-select">Частые вопросы<\/label>/);
assert.match(widgetSource, /<select class="psy-widget-evaluation-select"/);
assert.match(widgetSource, /Выберите вопрос/);
assert.doesNotMatch(widgetSource, /psy-widget-evaluation-open/);
assert.doesNotMatch(widgetSource, /psy-widget-evaluation-toggle|psy-widget-evaluation-content|60 проверочных вопросов|Ожидается:/);
assert.match(widgetSource, /preparedQuestionCases/);
assert.doesNotMatch(widgetSource, /Только открытые источники|Демо по открытым страницам|Демо-передача/);
assert.match(widgetSource, /Запись, семинары и аренда/);
assert.match(widgetSource, /Расписание мероприятий уже опубликовано/);
assert.match(widgetSource, /нет общего календаря свободных окон/);
assert.doesNotMatch(widgetSource, /Пока точного расписания нет/);
assert.match(widgetSource, /name="requestKind"/);
assert.match(widgetSource, /К какому психологу\? Можно не выбирать/);
assert.match(widgetSource, /Не знаю — администратор поможет подобрать/);
assert.doesNotMatch(widgetSource, /Помогите выбрать специалиста|Запись, аренда и оплата/);
for (const specialist of ["Смирнова Юлия Сергеевна", "Сербина Людмила Николаевна", "Белозеров Евгений Владимирович", "Бутусова Елена Сергеевна", "Андреева Татьяна Владимировна", "Гайнулина Оксана Владимировна", "Извекова Ирина Владимировна", "Сатикова Светлана Валентиновна"]) {
  assert.match(widgetSource, new RegExp(specialist));
}
assert.match(widgetSource, /name="requestedTime"/);
assert.match(widgetSource, /name="clientName"/);
assert.match(widgetSource, /name="comment"/);
assert.match(widgetSource, /name="contact"/);
assert.match(widgetSource, /name="consent"/);
assert.doesNotMatch(widgetSource, /__psyAdminTestInbox|PSY-TEST|Добавить в тестовый стенд/);
assert.deepEqual(createHandoffPayload({ requestKind: "specialist", subject: "Юлия Смирнова", requestedTime: "будни вечером", clientName: "Анна", comment: "Первичная встреча", contact: "+7 900 000-00-00", consent: true }), {
  kind: "specialist", subject: "Юлия Смирнова", requestedDateTime: "будни вечером", clientName: "Анна", details: "Первичная встреча", contact: "+7 900 000-00-00", consent: true,
});
assert.equal(createHandoffPayload({ requestKind: "rental" }).kind, "rental");
assert.equal(createHandoffPayload({ requestKind: "seminar" }).kind, "seminar");
assert.equal(createHandoffPayload({ requestKind: "unexpected" }).kind, "specialist");
assert.match(widgetSource, /data-assistant-host="live"/);
assert.match(widgetSource, /aria-label="Вам помочь\?"/);
assert.match(widgetSource, /<span aria-hidden="true">✦<\/span><span>Вам помочь\?<\/span>/);
assert.doesNotMatch(widgetSource, /Спросить помощника/);
assert.match(widgetSource, />Оставить заявку<\/button>/);
assert.match(widgetSource, /<a class="psy-widget-payment" href="https:\/\/orion-center\.ru\/payment" target="_blank" rel="noopener noreferrer">/);
assert.match(widgetSource, /Перейти к оплате ↗/);
assert.match(widgetSource, /После выбора и согласования услуги/);
assert.doesNotMatch(widgetSource, /href="\/psy-admin\/booking\/\?kind=/);
assert.doesNotMatch(widgetSource, /<select[^>]+name="requestedTime"/);
assert.match(widgetCss, /\.psy-widget-handoff \{ display: grid;/);
assert.match(widgetCss, /\.psy-widget-handoff-area/);
assert.match(widgetCss, /\.psy-widget-panel \{[^}]*width: min\(520px, calc\(100vw - 32px\)\);/);
assert.match(widgetCss, /\.psy-widget\[data-fullscreen="true"\] \.psy-widget-panel \{[^}]*width: min\(760px, calc\(100vw - 48px\)\);/);
assert.doesNotMatch(widgetCss, /\.psy-widget-trigger span:last-child \{ display: none; \}/);
// Во весь экран увеличенное окно занимает только телефон: на широком экране это отдельная карточка.
assert.doesNotMatch(widgetCss.slice(0, widgetCss.indexOf("@media")), /data-fullscreen="true"[^}]*inset:\s*0/);
assert.match(widgetCss, /@media \(max-width: 620px\), \(max-height: 560px\) \{[\s\S]*data-fullscreen="true"\] \.psy-widget-panel \{ inset: 0; width: 100vw;/);
assert.match(widgetCss, /\.psy-widget-handoff-area > \.psy-widget-payment \{[^}]*min-height: 44px;/);
assert.match(widgetCss, /\.psy-widget-message\.assistant \{[^}]*justify-self: start;[^}]*width: fit-content;/);
assert.doesNotMatch(widgetSource, /\/psy-admin\/payment/);
assert.doesNotMatch(widgetSource, /psyadmin-A\.wav|data-voice-preview|Голос:/);
const widgetCorsStart = caddyfile.indexOf("@orion_widget_assets");
const widgetCors = caddyfile.slice(widgetCorsStart, caddyfile.indexOf("root * /srv", widgetCorsStart));
assert.match(widgetCors, /header Origin https:\/\/orion-center\.ru/);
assert.match(widgetCors, /Access-Control-Allow-Origin "https:\/\/orion-center\.ru"/);
assert.match(widgetCors, /\/psy-admin\/psy-widget\.js/);
assert.match(widgetCors, /\/psy-admin\/audio\/voices\/psyadmin-A\.wav/);
assert.doesNotMatch(widgetCors, /\/psy-admin\/(?:admin|booking)/);
assert.doesNotMatch(widgetCors.replaceAll("https://orion-center.ru", "https://attacker.invalid"), /https:\/\/orion-center\.ru/);
assert.doesNotMatch(widgetSource, /psyadmin-B\.wav/);
assert.doesNotMatch(widgetSource, /psyadmin-C\.wav/);
assert.doesNotMatch(widgetSource, /psyadmin-D\.ogg/);
assert.match(widgetSource, /Можно написать или спросить голосом<\/span>/);
assert.doesNotMatch(widgetSource, /будет озвучен/);
assert.doesNotMatch(widgetSource, /естественный голос/i);
assert.match(widgetSource, /class="psy-widget-voice-toggle" type="button">Выключить голос<\/button>/);
assert.match(widgetSource, /event\.code === "Space"/);
assert.match(widgetSource, /voiceToggle\.addEventListener/);
assert.match(widgetSource, /function renderVoiceControl\(\)/);
assert.match(widgetSource, /mic\.textContent = playing \? "🔇" : "🎙"/);
assert.match(widgetSource, /if \(voiceIsPlaying\(\)\)/);
assert.match(widgetSource, /if \(listening\)/);
assert.doesNotMatch(widgetSource, /class="psy-widget-stop"/);
assert.doesNotMatch(widgetSource, /softenPreviewTone|previewAudio/);
assert.match(widgetSource, /recognition\.continuous = true/);
assert.match(widgetSource, /Нажмите микрофон ещё раз, когда закончите вопрос/);
assert.match(widgetSource, /finishVoiceInputSession/);
assert.doesNotMatch(widgetSource, /VOICE_QUIET_GAP_MS|submitRecognizedQuestion/);
assert.match(widgetSource, /voiceIsActive/);
assert.match(widgetCss, /psy-widget-listening/);
assert.match(widgetSource, /new SpeechSynthesisUtterance/);
assert.match(widgetSource, /speechSynthesis\.speak/);
assert.doesNotMatch(widgetSource, /\.voice\s*=|Milena|waitForPreferredRussianVoice/);
assert.match(widgetSource, /new URL\("\.\/booking\/api\/ask", import\.meta\.url\)\.href/);
assert.match(widgetSource, /fetch\(assistantApiUrl/);
assert.match(widgetSource, /handoffForm\.hidden = true/);
assert.match(widgetSource, /appendMessage\("assistant", \{ kind: "success", text: successText \}\)/);
assert.doesNotMatch(widgetSource, /data-question="У меня мысли о самоубийстве"/);
const unsafeSpeech = sanitizeSpokenText(
  "Подробный ответ: https://orion-center.ru/file.html www.orion-center.ru /path/form.php. Открыть файл и Записаться на встречу клуба.",
  ["Открыть файл", "Записаться на встречу клуба"],
);
assert.doesNotMatch(unsafeSpeech, /https?:\/\/|www\.|[\\/]|\.(?:html?|php)\b|Открыть файл|Записаться на встречу клуба/i);
assert.match(unsafeSpeech, /Подробный ответ/i);
assert.ok(unsafeSpeech.length <= 320);
const bareDomainSpeech = sanitizeSpokenText(
  "Ответ на backspace.com/path и orion-center.ru/schedule. [Открыть расписание](https://orion-center.ru/schedule) \\ служебный хвост.",
);
assert.doesNotMatch(bareDomainSpeech, /backspace|orion-center|\.com|\.ru|https?|[\\/]|\]\(/i);
// Вслух идут целые фразы, пока реплика короткая: телефон и «ул., д. 1» на середине не обрываются.
assert.equal(sanitizeSpokenText("Первая суть. Телефон: Боткинская ул., д. 1."), "Первая суть. Телефон: Боткинская ул., д. 1.");
assert.equal(sanitizeSpokenText(`Первая суть. ${"Длинная подробность ".repeat(12)}.`), "Первая суть.");
assert.equal(
  sanitizeSpokenText("Ближайшее мероприятие → открыть ↗ \\ служебный хвост."),
  "Ближайшее мероприятие открыть служебный хвост.",
);

let widgetState = reduceWidgetState(createWidgetState(), "trigger");
widgetState = reduceWidgetState(widgetState, "fullscreen");
assert.equal(widgetState.fullScreen, true);
widgetState = reduceWidgetState(widgetState, "fullscreen");
assert.equal(widgetState.fullScreen, false); // fullscreen → normal

widgetState = reduceWidgetState(widgetState, "fullscreen");
widgetState = reduceWidgetState(widgetState, "close");
assert.deepEqual(widgetState, { open: false, panelVisible: false, fullScreen: false, returnFocusToTrigger: true }); // fullscreen → close

widgetState = reduceWidgetState(reduceWidgetState(createWidgetState(), "trigger"), "fullscreen");
widgetState = reduceWidgetState(widgetState, "escape");
assert.equal(widgetState.fullScreen, false);
assert.equal(widgetState.open, true); // Первый Escape только сворачивает fullscreen.
widgetState = reduceWidgetState(widgetState, "escape");
assert.equal(widgetState.open, false); // Следующий Escape закрывает.

console.log("psy-admin: menu, request form, voice and window state checks passed");
