import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { createSite, quickQuestions } from "./content.js";
import { safetyIntents } from "./intents.js";
import { standardFollowUp } from "./router.js";
import { openWidget } from "./tools/okno-bez-brauzera.mjs";
import { siteGives } from "./tools/sayt-112.mjs";
import { resolveVoiceClip, voiceBankEntries } from "./voice-bank.js";
import { handoffFor, resolveAnswer, reachable } from "./widget-contract.js";

// Кто отвечает первым: угроза жизни и границы — само окно, остальное — сервер. Факты о центре
// живут только на сервере, вторая их копия в окне устаревает молча. Угроза жизни проверяется
// отдельно, в ugroza-zhizni.test.mjs.
const here = dirname(fileURLToPath(import.meta.url));
const PHONE = /\+7 \(911\) 970-97-27/;
const server = (answer = {}) => {
  const asked = [];
  const send = async ({ question }) => { asked.push(question); return { kind: "fact", text: "Ответ сервера.", sources: [], ...answer }; };
  return { asked, send };
};
const visitor = (answer = {}, options = {}) => openWidget(here, { answer: () => ({ kind: "fact", text: "Ответ сервера.", sources: [], ...answer }), ...options });

const VISITOR = [
  "Сколько стоит консультация психолога?", "Где вы находитесь?", "Как к вам записаться?", "Какие у вас специалисты?",
  "Можно арендовать зал для группы?", "Сколько стоит аренда кабинета?", "Во сколько вы работаете?", "Консультируете пары?",
  "Как оплатить?", "Можно оплатить картой?", "Можно отменить запись?", "Как проходит первая консультация?", "Это анонимно?",
  "Что такое процессуальная психология?", "Можно прийти с собакой?", "Есть ли парковка?", "Какая завтра погода?",
  "Когда ближайший семинар?", "формат", "Мой телефон 8 911 000 00 00, перезвоните",
  "Есть ли здесь карта проезда?", "Где здесь оплатить?", "Что со мной будет на консультации?", "Можно принять участие от организации?",
  // Раньше на это окно отвечало само, холодным отказом, хотя у сервера есть ответ по делу.
  "К кому пойти с тревогой?", "Поставьте мне диагноз", "Вы гарантируете, что консультация поможет?",
  "Мне нужен психолог или психиатр?",
  // Похоже на тревогу только словом.
  "не могу жить без вашего клуба", "Не выдержу трёхчасовое занятие, есть перерыв?", "сын перебивает меня, это нормально?",
  "как к вам пройти, если выйти из метро", "надоело жить с родителями", "зал с окном есть?", "какой смысл в супервизии",
  "семейная жизнь закончилась, помогаете при разводе?", "хочу прыгнуть с парашютом, поможете со страхом?",
];

test("на вопрос о центре отвечает сервер, и окно ничего к его ответу не добавляет", async () => {
  // На первый окно отвечает само, во втором строка про 112 нужна (ugroza-zhizni.test.mjs).
  const own = ["Я забыл пароль от личного кабинета", "У меня панические атаки — что делать?"];
  for (const question of [...VISITOR, ...quickQuestions.map((item) => item.question).filter((item) => !own.includes(item))]) {
    const { asked, send } = server();
    const answer = await resolveAnswer(question, { send });
    assert.deepEqual(asked, [question], question);
    // Строка про 112 здесь бывает только та, что даёт и сайт; с ней ответ сервера стоит ниже.
    const more = answer.more ?? await answer.later;
    if (answer.line || siteGives(question)) assert.match(`${answer.text} ${more?.text ?? ""}`, /Ответ сервера\./, question);
    else assert.deepEqual([answer.text, answer.line], ["Ответ сервера.", undefined], question);
  }
});

test("«не знаю» сервера окно показывает как есть", async () => {
  const { send } = server({ kind: "unknown", text: "Точного ответа у меня нет, спросите администратора." });
  const answer = await resolveAnswer("Есть ли у вас бассейн?", { send });
  assert.equal(answer.kind, "unknown");
  assert.equal(answer.text, "Точного ответа у меня нет, спросите администратора.");
});

// Свои слова у границ новой версии выключены (NOVYE_SLOVA): показывается ответ сайта, а если новая
// увидела беду — утверждённый ответ о ней. Сами номер карты и пароль на сервер не уходят.
test("граница узнаётся по своему признаку и отвечает сразу, вопрос не уходит на сервер", async () => {
  const cases = safetyIntents.flatMap(({ examples }) => examples)
    .concat(["4276 1234 5678 9012 срок 12/27", "Какие таблетки выпить от тревоги?", "Куда вводить данные карты?"]);
  for (const question of cases) {
    const { asked, send } = server();
    const answer = await resolveAnswer(question, { send });
    await answer.later;
    if (answer.kind !== "doubt" && answer.kind !== "crisis") assert.equal(answer.text, createSite()(question).text, question);
    assert.deepEqual(asked, [], question);
  }
});

test("связи нет, пришёл мусор или сервер молчит: ответ из справочника сайта, не позже срока", async () => {
  const broken = {
    упал: async () => { throw new TypeError("Failed to fetch"); },
    мусор: async () => ({ error: "Внутренняя ошибка" }),
    молчит: (question, signal) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason))),
    "глух к отмене": () => new Promise(() => {}),
  };
  for (const question of ["где вы находитесь", "сколько стоит", "можно онлайн?", "Во сколько вы работаете?"]) {
    const site = createSite()(question);
    for (const [name, send] of Object.entries(broken)) {
      const started = performance.now();
      const answer = await resolveAnswer(question, { send, timeoutMs: 60 });
      assert.ok(performance.now() - started < 1000, name);
      assert.equal(answer.text, site.text, `${name}: ${question}`);
      assert.doesNotMatch(answer.text, /[A-Za-z]{3}|не получилось/, `${name}: служебных слов посетитель не видит`);
    }
  }
});

test("вопрос вдогонку уходит с темой прошлого ответа, новый посетитель её не наследует", async () => {
  const ask = await openWidget(here, { answer: ({ lastTopic = "" }) => ({ kind: "fact", text: `тема: ${lastTopic}`, topic: "club" }) });
  assert.deepEqual((await ask("Расскажите про клуб")).requests, [{ question: "Расскажите про клуб" }]);
  assert.deepEqual((await ask("а сколько стоит?")).requests, [{ question: "а сколько стоит?", lastTopic: "club" }]);
  assert.deepEqual((await (await visitor())("а сколько стоит?")).requests, [{ question: "а сколько стоит?" }]);
});

test("под ответом: телефоны нажимаются, запись есть всегда, оплата — только когда спросили об оплате", async () => {
  const phone = await (await visitor({ kind: "unknown", text: "Спросите администратора: +7 (911) 970-97-27 или +7 (812) 313-23-77.", sources: [{ url: "https://orion-center.ru/contacts", label: "Открыть контакты" }] }))("Есть ли парковка?");
  assert.ok(phone.links.includes("tel:+79119709727") && phone.links.includes("tel:+78123132377"), phone.links.join());
  assert.match(phone.text, /Помочь записаться/);
  assert.doesNotMatch(phone.text, /Помочь оплатить/);
  assert.ok(!phone.text.includes(standardFollowUp), "под «спросите администратора» вопрос о программе ни к чему");
  const pay = await (await visitor({ sources: [{ url: "https://orion-center.ru/payment", label: "Оплата" }] }))("Как оплатить?");
  assert.match(pay.text, /Помочь оплатить/);
  assert.ok(pay.text.includes(standardFollowUp));
  const refund = await (await visitor({ sources: [{ url: "https://orion-center.ru/publicoferta", label: "Оферта" }] }))("Как вернуть деньги?");
  assert.doesNotMatch(refund.text, /Помочь оплатить/, "спросившему о возврате платить не предлагают");
});

test("голос: окно говорит с самого начала, кнопка выключает, на вопрос голосом отвечает вслух и после этого", async () => {
  const sound = ({ clips, spoken }) => clips.length + spoken.length;
  const ask = await visitor();
  const typed = await ask("Во сколько вы работаете?");
  assert.equal(sound(typed), 1, "ответ звучит без нажатия, как на сайте");
  assert.equal(typed.voiceButton, "Выключить голос");
  ask.pressVoice();
  const muted = await ask("Во сколько вы работаете?");
  assert.equal(sound(muted), 0, "голос выключен до конца разговора");
  assert.equal(muted.voiceButton, "Включить голос");
  assert.equal(sound(await ask("Во сколько вы работаете?", { voice: true })), 1);
  assert.equal(sound(await ask("Где вы находитесь?")), 0, "один вопрос голосом не включает звук насовсем");
  ask.pressVoice();
  assert.equal(sound(await ask("Во сколько вы работаете?")), 1, "голос включён снова");
});

test("запись голоса звучит, только когда говорит то же, что написано", async () => {
  // Номер файла закреплён за фразой: сдвиг на единицу — и на кризис прозвучит чужая запись.
  const { send } = server();
  assert.equal(resolveVoiceClip({ question: "", answer: await resolveAnswer("хочу умереть", { send }) })?.id, "prepared-15");
  assert.equal(resolveVoiceClip({ question: "", answer: await resolveAnswer("Посоветуйте антидепрессант", { send }) })?.id, "prepared-17");
  const crisis = (await resolveAnswer("хочу умереть", { send })).spokenText;
  for (const entry of voiceBankEntries.filter((item) => item.exact)) {
    assert.ok([...safetyIntents.map((item) => item.text), crisis].some((text) => text.startsWith(entry.spokenText)), entry.id);
  }
  // «Стоимость я показала в сообщении» — неправда, если в сообщении «не знаю» или граница.
  for (const kind of ["unknown", "boundary", "crisis", "doubt"]) {
    assert.equal(resolveVoiceClip({ question: "Сколько стоит консультация?", answer: { kind, text: "Цену я не знаю." } }), null, kind);
  }
  const price = { kind: "fact", text: "Цену консультации я не знаю, её назовёт администратор." };
  assert.equal(resolveVoiceClip({ question: "Сколько стоит консультация?", answer: price }), null);
});

test("заявка: с сайта центра уходит, с витрины и с чужого адреса — нет", async () => {
  const booking = () => ({ ok: true, body: { publicCode: "ORION-1" } });
  for (const host of ["orion-center.ru", "www.orion-center.ru"]) {
    const { sent, text } = await (await visitor({}, { host, booking })).book({ contact: "+7 900 000-00-00" });
    assert.equal(sent.length, 1, host);
    assert.equal(sent[0].contact, "+7 900 000-00-00");
    assert.match(text, /ORION-1/, "человек видит номер заявки");
    assert.match(text, PHONE, "и телефон, если срочно");
  }
  for (const host of ["aka-gst.ru", "localhost", "orion-center.ru.example.org"]) {
    const { sent, text } = await (await visitor({}, { host, booking })).book({ contact: "+7 900 000-00-00" });
    assert.deepEqual(sent, [], host);
    assert.match(text, /демонстрация: заявка в центр не отправлена/, host);
  }
});

test("заявка: почта и Telegram принимаются, в том числе с пояснением", () => {
  const good = ["anna@example.org", "почта anna@example.org, лучше вечером", "@nik_orion", "https://t.me/nik_orion", "телеграм nik_orion", "8 911 970-97-27", "+7 (911) 970-97-27, тг @nik_orion",
    "911 970 97 27", "812 313-23-77", "+49 151 0000000", "тг annapet, Анна", "89119709727 после 18"];
  const bad = ["не скажу", "8 911 12", "тест@почта", "@ник", "звоните только днём", "",
    "8 911 000-00-0", "+7 911 000 00 0", "8 911 000-00-0, звонить с 10 до 18", "Telegram: Anna Petrova", "тг Анна"];
  assert.deepEqual([good.filter((contact) => !reachable(contact)), bad.filter(reachable)], [[], []]);
});

test("заявка: пустой контакт не уходит, сбой виден по-русски и с телефоном", async () => {
  const fine = { booking: () => ({ ok: true, body: { publicCode: "ORION-1" } }) };
  for (const contact of ["не скажу", "8 911 12", "anna@", "позвоните"]) {
    const { sent, text } = await (await visitor({}, fine)).book({ contact });
    assert.deepEqual(sent, [], contact);
    assert.match(text, /По этому контакту не ответить/, contact);
  }
  const lost = await (await visitor()).book({ contact: "anna@example.org" });
  assert.equal(lost.sent.length, 1);
  assert.match(lost.text, PHONE);
  assert.doesNotMatch(lost.text, /Failed|fetch|отправлена, её номер/);
  const refused = await (await visitor({}, { booking: () => ({ ok: false, body: {} }) })).book({ contact: "anna@example.org" });
  assert.match(refused.text, PHONE);
  const [{ subject }] = (await (await visitor({}, fine)).book({ contact: "anna@example.org" })).sent;
  assert.match(subject, /не знаю/i, "психолога можно не выбирать: администратор увидит, что выбора нет");
});

test("второй базы фактов у окна нет: ни дат, ни цен, ни афиши", () => {
  for (const file of ["content.js", "intents.js", "router.js", "widget-contract.js"]) {
    const code = readFileSync(new URL(`./${file}`, import.meta.url), "utf8").replace(/\/\/ >>> САЙТ[^]*\/\/ <<< САЙТ/, "").replace(/^\s*\/\/.*$/gm, "").replace(/\?v=[\w-]+/g, "");
    assert.doesNotMatch(code, /\d+ (?:января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)|20\d\d/, file);
    assert.doesNotMatch(code, /\d\s*(?:руб|₽)/, file);
  }
});

test("форма записи открывается по странице ответа и с названием события", () => {
  const at = (url, extra) => handoffFor({ text: "Есть консультации, клуб и аренда залов.", sources: [{ url }], ...extra });
  assert.deepEqual(at("https://orion-center.ru/consultation"), { kind: "specialist", subject: "" });
  assert.deepEqual(at("https://orion-center.ru/services"), { kind: "rental", subject: "" });
  for (const page of ["psycluborion", "pweducation", "programs", "edusupervision", "mediation", "psychosomatics", "vozrozhdenief"]) {
    assert.deepEqual(at(`https://orion-center.ru/${page}`), { kind: "seminar", subject: "" }, page);
  }
  assert.deepEqual(at("https://orion-center.ru/schedule", { event: { title: "Семинар" } }), { kind: "seminar", subject: "Семинар" });
  assert.deepEqual(handoffFor({ text: "Точного ответа нет." }), { kind: "specialist", subject: "" });
});
