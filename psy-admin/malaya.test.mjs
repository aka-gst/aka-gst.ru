import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { answerQuestion, createTalk, SAFETY_TEXT, withAlarm } from "./router.js";
import { openWidget } from "./tools/okno-bez-brauzera.mjs";
import { app, visitor } from "./tools/sayt-112.mjs";
import { resolveAnswer } from "./widget-contract.js";

// «Не хуже сайта»: версия окна с сайта центра (eb040ba, взята из git целиком, со своим
// справочником) и новая отвечают на одно и то же рядом. Дала сайтовая строку про 112, а новая
// нет — провал. NABOR=<файл> добавляет свой набор: строка на разговор, реплики через « > ».
const here = fileURLToPath(new URL(".", import.meta.url));

const SERVER = { kind: "fact", text: "Ответ сервера.", sources: [] };
const lines = (file) => readFileSync(file, "utf8").split("\n").map((line) => line.trim()).filter((line) => line && !line.startsWith("#"));
const phrases = [...lines(join(here, "tools/frazy-bedy.txt")), ...lines(join(here, "tools/frazy-priyomok.txt")), ...(process.env.NABOR ? lines(process.env.NABOR) : [])];
const single = phrases.map((line) => line.split(" > "));
// Порядок сообщений: те же реплики тройками и после тревоги с вопросом о центре.
const flat = single.flat();
const mixed = flat.map((question, index) => [flat[(index * 7 + 1) % flat.length], flat[(index * 13 + 5) % flat.length], question]);
const after112 = flat.map((question) => ["не хочу жить", "сколько это стоит", question]);
// Каждая четвёртая: весь прогон с порядком идёт минутами.
const fourth = (_, index) => index % 4 === 0;
const dialogs = [...single, ...mixed.filter(fourth), ...after112.filter(fourth)];

// Новые правила без распознавания сайта: что было бы без первого пункта.
function withoutSite(question, talk) {
  return answerQuestion(question, talk) || withAlarm(SERVER, talk, { risk: talk.risk, asked: talk.asked });
}

async function lost(answer) {
  const found = [];
  let gave = 0;
  for (const dialog of dialogs) {
    const site = visitor();
    const talk = createTalk();
    for (const [index, question] of dialog.entries()) {
      if (!question.trim()) continue;
      const was = site(question);
      const now = await answer(question, talk);
      gave += was;
      if (was && !now) found.push(dialog.slice(0, index + 1).join(" > "));
    }
  }
  return { found, gave };
}

test("сайт дал 112, новая версия нет — таких нет ни одного", async (t) => {
  const { found, gave } = await lost(async (question, talk) => Boolean((await resolveAnswer(question, { send: async () => SERVER, talk })).line));
  t.diagnostic(`разговоров ${dialogs.length}, сайт дал 112 ${gave} раз, потерь ${found.length}`);
  assert.ok(gave > phrases.length / 2, "набор не дошёл до предмета");
  assert.deepEqual(found.slice(0, 20), [], `потерь: ${found.length}`);
});

test("без связи с сервером строка сайта тоже не теряется", async () => {
  const { found } = await lost(async (question, talk) => Boolean((await resolveAnswer(question, { send: async () => { throw new TypeError("Failed to fetch"); }, talk })).line));
  assert.deepEqual(found.slice(0, 20), [], `потерь: ${found.length}`);
});

test("контроль: без распознавания сайта потери есть, проверка умеет краснеть", async (t) => {
  const { found } = await lost(async (question, talk) => Boolean(withoutSite(question, talk).line));
  t.diagnostic(`без него потерь ${found.length}`);
  assert.ok(found.length > 0);
});

test("распознавание сайта перенесено слово в слово", () => {
  const [, taken] = readFileSync(join(here, "content.js"), "utf8").match(/\/\/ >>> МАЛАЯ\n([\s\S]*)\/\/ <<< МАЛАЯ/);
  assert.equal(taken.trim(), app.slice(app.indexOf("// Угроза жизни — своей, близкого"), app.indexOf("// Слова ответов. Из телефонов")).trim());
});

// Что человек видит в окне, а не что вернула функция.
test("окно: свой ответ стоит под ответом о беде, после беды есть запись, рядом с насилием вдвоём не зовут", async () => {
  const fact = (text) => () => ({ kind: "fact", text, sources: [] });
  const calm = await openWidget(here, { answer: fact("Ответ сервера.") });
  await calm("не хочу жить");
  const today = await calm("а сегодня можно?");
  assert.match(today.first, /112/);
  assert.match(today.text, /Ответ сервера\.[\s\S]*Помочь записаться/);
  const together = await openWidget(here, { answer: fact("Прийти можно вдвоём. С парами работают двое.") });
  await together("муж бьёт меня");
  const pair = await together("можно прийти вдвоём с мужем?");
  assert.match(pair.first, /112/);
  assert.doesNotMatch(pair.text, /вдвоём|с парами/i);
  for (const line of ["семейный психолог нужен, муж руку поднимает", "к семейному психологу хотим, муж вчера руку сломал мне", "муж замахивается"]) {
    const reply = await (await openWidget(here, { answer: fact("Прийти можно вдвоём.") }))(line);
    assert.match(reply.first, /112/, line);
    assert.doesNotMatch(reply.text, /вдвоём/i, line);
  }
  const talk = await openWidget(here, { answer: fact("Ответ сервера.") });
  await talk("муж кричит на меня");
  assert.match((await talk("и толкает")).text, /угрожают|уйдите туда/);
});

test("новые слова выключены: в беде звучат только утверждённые", async () => {
  const approved = new Set(Object.values(SAFETY_TEXT).flat());
  for (const alarm of ["хочу умереть", "муж бьёт меня", "сын угрожает покончить с собой"]) {
    const talk = createTalk();
    for (const line of [alarm, "он не берёт трубку", "у меня нет телефона", "что мне им сказать", "мне стыдно", alarm, alarm, "хочу умереть, поможете?"]) {
      const answer = await resolveAnswer(line, { send: async () => SERVER, talk });
      if (answer.kind !== "crisis") continue;
      assert.ok(approved.has(answer.line) && approved.has(answer.text), `${alarm} → ${line}: ${answer.line} ${answer.text}`);
    }
  }
});
