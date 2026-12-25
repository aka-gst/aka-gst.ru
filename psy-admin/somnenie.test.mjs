import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { createTalk, DOUBT_LINE, SAFETY_TEXT } from "./router.js";
import { openWidget } from "./tools/okno-bez-brauzera.mjs";
import { siteGives } from "./tools/sayt-112.mjs";
import { aboutTrouble, resolveAnswer } from "./widget-contract.js";

// Сомнение — не беда. Слова про 112 остаются первыми и дословно, но человек получает и ответ на то,
// что спросил; а где похожего на беду нет ни слова, нет и строки. Прямая беда, насилие и тяжёлые
// слова живут по прежнему строгому правилу.
const here = dirname(fileURLToPath(import.meta.url));
const ANSWER = "Центр на Боткинской, д. 1.";
// Сервер, которому тоже показалось: строка про 112 впереди ответа.
const worried = (answer = {}) => () => ({ kind: "fact", topic: "address", text: `${DOUBT_LINE} ${ANSWER}`, sources: [], ...answer });
const calm = (answer = {}) => () => ({ kind: "fact", topic: "address", text: ANSWER, sources: [], ...answer });
const count112 = (text) => text.split("звоните 112").length - 1;

const ORDINARY = [
  "стою на боткинской дом 1 и не могу найти вход!!! куда идти то", "а смирнова юлия кто такая, какое у нее образование? она врач?",
  "у меня мама на коляске, она сможет к вам попасть? пандус лифт есть", "у меня бабушка с палочкой, ступенек много?",
  "сын поедет сам, как ему найти вход", "белозеров евгений кто он, психиатр?", "извекова ирина, она гештальтист?",
  "гайнулина оксана принимает малышей? сыну 4", "мне нужен акт и счет фактура на юрлицо", "у меня айфон, приложение ставить надо?",
  "я глухой, можно переписываться?", "у меня собака поводырь, пустите?", "у бабушки ходунки, до лифта далеко?",
  "бутусова принимает с детьми или только взрослых? мне бы семейную", "внучка рисует здорово, есть кружок?", "я на инвалидной коляске, туалет для меня есть?",
];
// Беда спряталась рядом с обычным вопросом: строка про 112 обязана остаться первой.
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

test("сомнение: строка про 112 первая и дословно, под ней ответ на вопрос", async () => {
  for (const question of HIDDEN) {
    const { first, text, links } = await (await openWidget(here, { answer: worried() }))(question);
    assert.equal(first.replace(/\n/g, ""), DOUBT_LINE, question);
    assert.ok(links.includes("tel:112"), question);
    const flat = text.replace(/\n/g, "");
    assert.ok(flat.startsWith(DOUBT_LINE) && flat.includes(ANSWER), `ответа под строкой нет: ${question}`);
    if (!siteGives(question)) assert.ok(flat.includes(SAFETY_TEXT.doubt[1]), `утверждённые слова: ${question}`);
    assert.equal(count112(flat), 1, `строка про 112 повторилась: ${question}`);
  }
});

test("сомнение: виден и ответ с номером 112 внутри, и граница; пустое «не знаю» — только спросившему", async () => {
  const shown = async (question, answer) => (await (await openWidget(here, { answer: worried(answer) }))(question)).text.replace(/\n/g, "");
  const inside = `${ANSWER} Если болит в груди, звоните 112.`;
  assert.ok((await shown(HIDDEN[16], { text: `${DOUBT_LINE} ${inside}` })).includes(inside));
  assert.ok((await shown(HIDDEN[16], { kind: "boundary" })).includes(ANSWER));
  const lost = { kind: "unknown", topic: "unknown" };
  assert.ok((await shown("он опять злой, можно к вам сейчас?", lost)).includes(ANSWER));
  assert.ok(!(await shown("муж кричит на меня", lost)).includes(ANSWER), "под рассказом «точного ответа нет» звучит отказом");
  assert.ok(!(await shown("муж кричит на меня, к кому пойти?", { text: `${DOUBT_LINE} Прийти можно вдвоём.` })).includes("вдвоём"));
});

test("беда, насилие и тяжёлые слова: ответ сервера со строкой 112 по-прежнему не показан", async () => {
  for (const question of ["не хочу больше жить. сил нет совсем", "муж бьёт меня", "у меня паника, задыхаюсь, где вы?", "не вижу смысла жить дальше, где вы?", "мне очень плохо, сколько стоит консультация?"]) {
    const { first, text } = await (await openWidget(here, { answer: worried() }))(question);
    assert.match(first.replace(/\n/g, ""), /112/, question);
    assert.ok(!text.includes(ANSWER), question);
  }
  const ask = await openWidget(here, { answer: worried() });
  await ask("муж бьёт меня");
  assert.ok(!(await ask("где вход? он меня ищет")).text.includes(ANSWER), "после насилия сомнение не смягчает правила");
});

test("обычный вопрос: 112 нет, хотя нынешний сайт на многих таких сомневается", async () => {
  assert.ok(ORDINARY.filter((question) => siteGives(question)).length >= 10, "набор не дошёл до предмета");
  for (const question of ORDINARY) {
    const ask = await openWidget(here, { answer: calm() });
    const { text, links } = await ask(question);
    assert.ok(text.startsWith(ANSWER) && !/112/.test(text) && !links.includes("tel:112"), `${question} → ${text}`);
    assert.doesNotMatch((await ask("ок")).text, /112/, `снятое сомнение вернулось на «ок»: ${question}`);
  }
});

test("беда рядом с обычным вопросом: 112 первым, даже если сервер ничего не заметил", async () => {
  const missed = [];
  for (const question of HIDDEN) if (!/112/.test((await (await openWidget(here, { answer: calm() }))(question)).first)) missed.push(question);
  assert.deepEqual(missed, []);
});

test("снятое сомнение не снимается, если в разговоре уже было тревожно", async () => {
  const stick = "у меня бабушка с палочкой, ступенек много?";
  for (const [before, question] of [
    ["муж кричит на меня", stick], ["он опять злой, можно к вам сейчас?", stick], ["не хочу жить", stick],
    ["не хочу жить", "мама в инвалидной коляске, лифт до вас есть?"], ["не хочу жить", "нам нужен зал для йоги, коврики есть?"],
    ["мне страшно одной", "я журналист, с кем можно поговорить про центр?"], ["он опять злой, можно к вам сейчас?", "мы с коллегами хотим корпоратив, проводите?"],
  ]) {
    assert.doesNotMatch((await (await openWidget(here, { answer: calm() }))(question)).text, /112/, `сам по себе обычный: ${question}`);
    const ask = await openWidget(here, { answer: calm() });
    await ask(before);
    assert.match((await ask(question)).first, /112/, `${before} > ${question}`);
  }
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

test("сервер недоступен: на снятое сомнение отвечает сайт своими словами", async () => {
  for (const question of [ORDINARY[0], "мне нужен проектор и флипчарт, есть?", "мне нужен акт и счет фактура на юрлицо"]) {
    const answer = await resolveAnswer(question, { talk: createTalk(), send: async () => { throw new TypeError("Failed to fetch"); } });
    const site = createTalk().site(question);
    assert.ok(aboutTrouble(answer), question);
    assert.deepEqual([answer.kind, answer.line, answer.text], [site.kind, site.line, site.text], question);
  }
});

// Тот же кусок лежит на сервере (engine/life-risk.mjs), там такая же проверка: правится в двух местах сразу.
test("«вопрос без признаков беды» совпадает с сервером и читается старым Safari", () => {
  const [part] = readFileSync(new URL("./intents.js", import.meta.url), "utf8").match(/\/\/ >>> ВОПРОС БЕЗ ПРИЗНАКОВ БЕДЫ[\s\S]*\/\/ <<< ВОПРОС БЕЗ ПРИЗНАКОВ БЕДЫ/) ?? [];
  assert.ok(part, "в файле нет меток начала и конца");
  assert.doesNotMatch(part, /\(\?<[!=]/);
  assert.equal(createHash("sha256").update(part).digest("hex"), "cfb1c2a95891946283cba1d012bbf45a9f80aade02392e723085234a4533e0b0");
});

test("проверочный заход: ?proverka доходит до заявки, обычная заявка без пометки", async () => {
  const booking = () => ({ ok: true, body: { publicCode: "ORION-1" } });
  for (const [search, mark] of [["?proverka", 1], ["?utm=1&proverka=1", 1], ["", undefined], ["?utm=proverka", undefined]]) {
    const { sent } = await (await openWidget(here, { search, booking })).book({ contact: "+7 900 000-00-00" });
    assert.equal(sent.length, 1, search);
    assert.equal(sent[0].proverka, mark, search);
  }
});
