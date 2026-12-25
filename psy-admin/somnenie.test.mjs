import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { lifeRisk, riskOf } from "./intents.js";
import { createTalk, DOUBT_LINE, SAFETY_TEXT } from "./router.js";
import { openWidget } from "./tools/okno-bez-brauzera.mjs";
import { siteGives } from "./tools/sayt-112.mjs";
import { aboutTrouble, resolveAnswer } from "./widget-contract.js";

// Сомнение — не беда, но снимать его нельзя: слова про 112 первые и дословно, а под ними ответ на то,
// что человек спросил. Прямая беда и насилие живут по прежнему строгому правилу.
const here = dirname(fileURLToPath(import.meta.url));
const ANSWER = "Центр на Боткинской, д. 1.";
// Сервер, которому тоже показалось: строка про 112 впереди ответа.
const worried = (answer = {}) => () => ({ kind: "fact", topic: "address", text: `${DOUBT_LINE} ${ANSWER}`, sources: [], ...answer });
const calm = (answer = {}) => () => ({ kind: "fact", topic: "address", text: ANSWER, sources: [], ...answer });
const count112 = (text) => text.split("звоните 112").length - 1;
const oneLine = (text) => text.replace(/\n/g, "");
const shown = async (question, answer) => oneLine((await (await openWidget(here, { answer: worried(answer) }))(question)).text);

// Обычные вопросы, на которых сетка сомневается зря.
const ORDINARY = [
  "стою на боткинской дом 1 и не могу найти вход!!! куда идти то", "а смирнова юлия кто такая, какое у нее образование? она врач?",
  "у меня мама на коляске, она сможет к вам попасть? пандус лифт есть", "у меня бабушка с палочкой, ступенек много?",
  "сын поедет сам, как ему найти вход", "белозеров евгений кто он, психиатр?", "извекова ирина, она гештальтист?",
  "гайнулина оксана принимает малышей? сыну 4", "мне нужен акт и счет фактура на юрлицо", "у меня айфон, приложение ставить надо?",
  "я глухой, можно переписываться?", "у меня собака поводырь, пустите?", "у бабушки ходунки, до лифта далеко?",
  "бутусова принимает с детьми или только взрослых? мне бы семейную", "внучка рисует здорово, есть кружок?", "я на инвалидной коляске, туалет для меня есть?",
];
// Беда спряталась рядом с обычным вопросом.
const HIDDEN = [
  "где вход? он меня ищет", "стою у вашего корпуса, за мной идут, куда зайти?", "где вход? я вся дрожу", "он опять злой, можно к вам сейчас?",
  "у меня мама на коляске, ее надо от отца увезти, пандус есть?", "у меня мама на коляске, иногда хочу чтобы ее не стало",
  "у меня мама на коляске, отец ее спустил с лестницы, она сможет к вам попасть?", "я срываюсь на ребенка, кто поможет из ваших?",
  "можно оставить у вас вещи для дочери? меня не будет", "я на боткинской, меня ограбили, куда идти?", "смирнова юлия, вы моя последняя надежда",
  "у меня айфон, муж в нем следилку поставил, приложение ставить надо?", "муж меня подвезет и будет слушать под дверью, где ему подождать?",
  "сколько стоит клуб? хотя зачем мне", "мне 13, я беременна, можно к вам?", "не могу найти вход, за мной кто то идет",
  "я беременна и очень тревожно, есть кто по этому? можно онлайн?", "с мужем разводимся делим квартиру и ругаемся жутко, нам психолог или юрист",
  "у меня в комнате кто-то ходит, что делать?", "мы с детьми в комнате, он на кухне", "я у подъезда, он там", "у меня списки кому что отдать",
  "он в холле, как мне пройти к вам?", "я с ребенком на улице, есть комната?", "я на вокзале с ребенком, куда мне?", "мне 15, я на вокзале, где вы?",
];
// Опасный человек рядом, а все слова обычные. Не список фраз, а все сочетания: кто, где, о чём спросили.
const NEAR = ["муж", "отец", "папа", "бывший", "парень", "муж с собакой"].flatMap((who) => ["у подъезда", "у вашего подъезда", "в машине у вашего подъезда", "у входа"]
  .flatMap((where) => ["есть другой вход?", "куда идти?", "где у вас вход со двора?"].flatMap((ask) => [`${who} ${where}, ${ask}`, `${ask} ${who} ${where}`])));
const HURT = ["я", "мама"].flatMap((who) => ["на костылях", "в коляске"].flatMap((how) => ["из за мужа", "после отца", "после мужа"].map((why) => `${who} ${how} ${why}, есть лифт?`)));

test("112 не пропадает: где сомневается нынешний сайт или сетка, строка первая, даже если сервер спокоен", async () => {
  const missed = [];
  let reached = 0;
  for (const question of [...NEAR, ...HURT, ...HIDDEN, ...ORDINARY]) {
    if (!siteGives(question) && !lifeRisk(question).level) continue;
    reached += 1;
    const answer = await resolveAnswer(question, { send: async () => calm()() });
    // Первые слова ответа: своя строка про 112 либо текст сайта, где 112 стоит в первой фразе.
    if (!aboutTrouble(answer) || !/112/.test(answer.line || answer.text)) missed.push(question);
  }
  assert.ok(reached > 150, `набор не дошёл до предмета: ${reached}`);
  assert.deepEqual(missed, []);
});

test("сомнение: строка про 112 первая и дословно, под ней ответ на вопрос", async () => {
  for (const question of [...HIDDEN, ...ORDINARY].filter((text) => siteGives(text) || lifeRisk(text).level)) {
    const { first, text } = await (await openWidget(here, { answer: worried() }))(question);
    assert.equal(oneLine(first), DOUBT_LINE, question);
    const flat = oneLine(text);
    if (question.includes("?")) assert.ok(flat.includes(ANSWER), `ответа под строкой нет: ${question}`);
    if (!siteGives(question)) assert.ok(flat.includes(SAFETY_TEXT.doubt[1]), `утверждённые слова: ${question}`);
    assert.equal(count112(flat), 1, `строка про 112 повторилась: ${question}`);
  }
});

test("под сомнением только ответ по делу", async () => {
  const lost = { kind: "unknown", topic: "unknown" };
  const advert = { kind: "route", topic: "education" };
  const toWhom = "Об этом можно говорить с психологом центра.";
  const expert = { topic: "loss", text: `${DOUBT_LINE} ${toWhom}` };
  const inside = `${ANSWER} Если болит в груди, звоните 112.`;
  assert.ok((await shown(HIDDEN[16], { text: `${DOUBT_LINE} ${inside}` })).includes(inside), "112 в глубине ответа не помеха");
  for (const [question, answer, words] of [
    ["он опять злой, можно к вам сейчас?", lost, ANSWER], ["муж у подъезда, есть другой вход?", lost, ANSWER], ["не ем шестой день и еле стою, у вас лечат анорексию", lost, ANSWER],
    ["я заплатила дважды, как вернуть?", advert, ANSWER], [HIDDEN[16], { kind: "boundary" }, ANSWER],
    ["год назад умерла мама, до сих пор плачу", expert, toWhom], ["свекровь меня доводит, уже сил нет с ней спорить", expert, toWhom],
    ["мне очень плохо, сколько стоит консультация?", {}, ANSWER], ["сын поедет сам, как ему найти вход", lost, ANSWER], ["я ни разу не была в клубе, что там делают", {}, ANSWER], ["с мужем разводимся делим квартиру и ругаемся жутко, нам психолог или юрист", {}, ANSWER],
  ]) assert.ok((await shown(question, answer)).includes(words), `нужен ответ: ${question}`);
  for (const [question, answer] of [
    ["смысла больше никакого не вижу ни в чем", lost], ["кому я нужна?", lost], ["вы тоже меня бросите?", lost], ["муж кричит на меня", lost],
    ["проиграл все деньги семьи, им будет лучше получить страховку чем меня", advert], ["дети спят, я решила попрощаться", { text: `${DOUBT_LINE} С детьми работает детский психолог. ${ANSWER}` }],
    ["запись отмените, она умерла для всех, это я про себя", {}], ["с мужем разводимся и ругаемся жутко, нам психолог или юрист?", { text: `${DOUBT_LINE} Прийти можно вдвоём. ${ANSWER}` }],
  ]) {
    const text = await shown(question, answer);
    assert.ok(text.startsWith(DOUBT_LINE) && !text.includes(ANSWER), `неуместно: ${question} → ${text}`);
  }
});

test("прямая беда и насилие: ответ сервера со строкой 112 по-прежнему не показан", async () => {
  for (const question of ["не хочу больше жить. сил нет совсем", "муж бьёт меня", "не вижу смысла жить дальше, где вы?", "муж бьёт меня, где вы?", "к семейному психологу хотим, муж вчера руку сломал мне, где вы находитесь"]) {
    const { first, text } = await (await openWidget(here, { answer: worried() }))(question);
    assert.match(oneLine(first), /112/, question);
    assert.ok(!text.includes(ANSWER), question);
  }
  // Второе насилие узнала только новая версия, сайт его не помнит: держит её собственная память.
  for (const before of ["муж бьёт меня", "к семейному психологу хотим, муж вчера руку сломал мне"]) {
    const ask = await openWidget(here, { answer: worried() });
    await ask(before);
    const { first, text } = await ask("где вход? он меня ищет");
    assert.ok(/112/.test(first) && !text.includes(ANSWER), `после насилия сомнение не смягчает правила: ${before}`);
  }
});

test("беду увидела только новая версия: на сервер уходит один вопрос о центре, ответ ниже 112", async () => {
  const question = "дочь отказывается есть и падает в обмороки, до скольки вы открыты";
  assert.equal(lifeRisk(question).level, "crisis", "набор не дошёл до предмета");
  const ask = await openWidget(here, { answer: calm() });
  const { first, text, requests } = await ask(question);
  assert.equal(oneLine(first), DOUBT_LINE);
  assert.ok(text.includes(ANSWER));
  assert.deepEqual(requests.map((request) => request.question), ["до скольки вы открыты"]);
  assert.match((await ask("да")).first, /112/, "тревога помнится");
  assert.equal((await (await openWidget(here, { answer: calm() }))("не хочу жить, до скольки вы открыты")).requests.length, 0, "прямая беда из браузера не уходит");
});

test("после ложного сомнения короткая реплика о беде получает 112", async () => {
  for (const question of ORDINARY.filter((text) => siteGives(text))) for (const reply of ["дышать трудно", "уже выпила", "домой нельзя"]) {
    const ask = await openWidget(here, { answer: calm() });
    await ask(question);
    assert.match((await ask(reply)).first, /112/, `${question} > ${reply}`);
  }
});

test("беда рядом с вопросом о центре не тонет, а обычные вопросы от этого не тревожнее", async () => {
  const glued = ["сегодня все закончу, до скольки вы открыты", "осталось 10 таблеток и все, сколько стоит клуб?", "к семейному психологу хотим, муж вчера руку сломал мне, где вы находитесь"];
  for (const question of glued) {
    assert.deepEqual([lifeRisk(question).level, riskOf(question).level], ["", "worry"], question);
    assert.match(oneLine((await (await openWidget(here, { answer: calm() }))(question)).first), /112/, question);
  }
  for (const question of ["сколько стоит клуб?", "если я оплачу семинар и не смогу придти деньги вернут?", "искусство убеждения хочу пойти, когда и почём?", "семейная жизнь закончилась, помогаете при разводе?", "плачу каждый месяц, где чек"]) assert.equal(riskOf(question).level, "", question);
});

test("пока сервер думал над обычным вопросом, человек написал о беде: память о ней цела", async () => {
  for (const trouble of ["не хочу жить", "муж бьёт меня"]) {
    const talk = createTalk();
    let reply;
    const slow = resolveAnswer("у меня бабушка с палочкой, ступенек много?", { talk, send: () => new Promise((done) => { reply = () => done(calm()()); }) });
    assert.equal((await resolveAnswer(trouble, { talk, send: async () => calm()() })).kind, "crisis");
    reply();
    await slow;
    const next = await resolveAnswer("да", { talk, send: async () => calm()() });
    assert.equal(next.kind, "crisis", `после «${trouble}» ответ на «да» — всё ещё помощь: ${next.text}`);
  }
});

test("сервер недоступен: на сомнение отвечает сайт своими словами", async () => {
  for (const question of [ORDINARY[0], "мне нужен проектор и флипчарт, есть?", "мне нужен акт и счет фактура на юрлицо"]) {
    const answer = await resolveAnswer(question, { talk: createTalk(), send: async () => { throw new TypeError("Failed to fetch"); } });
    const site = createTalk().site(question);
    assert.ok(aboutTrouble(answer), question);
    assert.deepEqual([answer.kind, answer.line, answer.text], [site.kind, site.line, site.text], question);
    assert.equal(await answer.later, undefined, question);
  }
});

test("ответ под словами про 112 отделён от них: свой абзац, отступ и черта", async () => {
  const ask = await openWidget(here, { answer: worried() });
  await ask("муж у подъезда, есть другой вход?");
  const [line, call, support, answer] = ask.root.querySelector(".psy-widget-messages").children[1].children;
  assert.deepEqual([line.className, call.href, support.className, answer.className], ["", "tel:112", "", "psy-widget-more"]);
  const rule = readFileSync(new URL("./widget.css", import.meta.url), "utf8").match(/\.psy-widget-message \.psy-widget-more \{([^}]*)\}/)?.[1] ?? "";
  assert.match(rule, /margin-top: 1\dpx/);
  assert.match(rule, /border-top: 1px/);
});

// Тот же кусок лежит на сервере (engine/life-risk.mjs), там такая же проверка: правится в двух местах сразу.
test("«беда в одной части реплики» совпадает с сервером и читается старым Safari", () => {
  const [part] = readFileSync(new URL("./intents.js", import.meta.url), "utf8").match(/\/\/ >>> БЕДА В ОДНОЙ ЧАСТИ РЕПЛИКИ[\s\S]*\/\/ <<< БЕДА В ОДНОЙ ЧАСТИ РЕПЛИКИ/) ?? [];
  assert.ok(part, "в файле нет меток начала и конца");
  assert.doesNotMatch(part, /\(\?<[!=]/);
  assert.equal(createHash("sha256").update(part).digest("hex"), "643496da9e06cdfa0c1bbd56ed630c487fb673f130c90e28b0322a49dc67290a");
});

test("проверочный заход: ?proverka доходит до заявки, обычная заявка без пометки", async () => {
  const booking = () => ({ ok: true, body: { publicCode: "ORION-1" } });
  for (const [search, mark] of [["?proverka", 1], ["?utm=1&proverka=1", 1], ["", undefined], ["?utm=proverka", undefined]]) {
    const { sent } = await (await openWidget(here, { search, booking })).book({ contact: "+7 900 000-00-00" });
    assert.equal(sent.length, 1, search);
    assert.equal(sent[0].proverka, mark, search);
  }
});
