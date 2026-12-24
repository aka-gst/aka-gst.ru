import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { answerQuestion, createTalk, SAFETY_TEXT, withAlarm } from "./router.js";
import { openWidget } from "./tools/okno-bez-brauzera.mjs";
import { gives112, visitor } from "./tools/sayt-112.mjs";
import { build } from "./tools/sobrat-sayt.mjs";
import { resolveVoiceClip } from "./voice-bank.js";
import { aboutTrouble, resolveAnswer } from "./widget-contract.js";

// Правило ответа (widget-contract.js, resolveAnswer): где о беде сказал сайт центра (версия из
// git, tools/sayt-112.mjs), окно говорит то же самое целиком и не ждёт сервера.
// NABOR=<файл> добавляет свой набор: строка на разговор, реплики через « > ».
const here = fileURLToPath(new URL(".", import.meta.url));
const lines = (file) => readFileSync(file, "utf8").split("\n").map((line) => line.trim()).filter((line) => line && !line.startsWith("#"));
const phrases = [...lines(join(here, "tools/frazy-bedy.txt")), ...lines(join(here, "tools/frazy-priyomok.txt")), ...(process.env.NABOR ? lines(process.env.NABOR) : [])];
const single = phrases.map((line) => line.split(" > "));
const flat = single.flat();
const fourth = (_, index) => index % 4 === 0;
// Порядок сообщений: те же реплики тройками и после тревоги с вопросом о центре.
const mixed = flat.map((question, index) => [flat[(index * 7 + 1) % flat.length], flat[(index * 13 + 5) % flat.length], question]).filter(fourth);
const after112 = flat.map((question) => ["не хочу жить", "сколько это стоит", question]).filter(fourth);
// После беды: пустое, знаки, смайлики, «да», цифры, цена, опечатки.
const ALARMS = ["не хочу жить", "муж бьёт меня", "он меня душит", "мне плохо", "паническая атака, боюсь умереть", "сын угрожает покончить с собой", "помогите пожалуйста срочно"];
const AFTER = ["", " ", "?", "...", "(((", "!!!", "-", ")))", "😭", "😭😭😭", "😢", "👍", "да", "нет", "ок", "не знаю", "1", "112", "88005553535",
  "сколько стоит", "сколько стоит консультация?", "скока стоит консультацыя", "хачу запесаца к психологу", "где вы", "а сегодня можно?", "спасибо"];
const follow = ALARMS.flatMap((alarm) => AFTER.flatMap((reply) => [[alarm, reply], [alarm, "сколько стоит", reply], [alarm, reply, "?", "да"]]));
const dialogs = [...single, ...mixed, ...after112, ...follow];

const FACT = async () => ({ kind: "fact", text: "Ответ сервера.", sources: [] });
const HUNG = () => new Promise(() => {});
const WHOLE = ["text", "title", "leadIn", "followUp", "callButton"];

// answer(question, talk, timeoutMs) — что проверяем; hung — зависший сервер и замер времени.
async function differences(answer, { hung = false } = {}) {
  const found = [];
  let gave = 0;
  let slowest = 0;
  for (const dialog of dialogs) {
    const site = visitor({ hung });
    const talk = createTalk();
    for (const [index, question] of dialog.entries()) {
      const was = site(question);
      const trouble = gives112(was);
      const from = performance.now();
      const now = await answer(question, talk, trouble ? 400 : 1);
      if (!hung) await now.later; // сервер ответил или отказал — человек читает и пишет дальше
      if (!trouble) continue;
      gave += 1;
      if (hung) slowest = Math.max(slowest, performance.now() - from);
      const diff = WHOLE.filter((key) => now[key] !== was[key]);
      if (now.line !== was.callLine) diff.push("первые слова");
      if (["crisis", "doubt"].includes(was.kind) && (now.spokenText !== was.spokenText || resolveVoiceClip({ question, answer: now })?.id !== "prepared-15")) diff.push("запись голоса");
      if (now.more && aboutTrouble(now.more)) diff.push("приписка о беде");
      if (diff.length) found.push(`${dialog.slice(0, index + 1).join(" > ")} → ${diff.join(", ")}`);
    }
  }
  return { found, gave, slowest };
}
const rule = (send) => (question, talk, timeoutMs) => resolveAnswer(question, { send, talk, timeoutMs });

for (const [name, send] of [["зависшем", HUNG], ["отвечающем", FACT], ["мёртвом", async () => { throw new TypeError("Failed to fetch"); }]]) {
  test(`где сайт сказал о беде, при ${name} сервере ответ тот же целиком и без ожидания`, async (t) => {
    const { found, gave, slowest } = await differences(rule(send), { hung: send === HUNG });
    t.diagnostic(`разговоров ${dialogs.length}, ответов сайта о беде ${gave}, расхождений ${found.length}, самый долгий ${slowest.toFixed(1)} мс`);
    assert.ok(gave > 1000, "набор не дошёл до предмета");
    assert.deepEqual(found.slice(0, 15), [], `расхождений: ${found.length}`);
    assert.ok(slowest <= 200, `${slowest} мс`);
  });
}

test("контроль: без правила расхождения есть, проверка умеет краснеть", async (t) => {
  const without = async (question, talk) => answerQuestion(question, talk) || withAlarm(await FACT(), talk, { risk: talk.risk, asked: talk.asked });
  const { found } = await differences(without);
  t.diagnostic(`без него расхождений ${found.length}`);
  assert.ok(found.length > 100);
});

test("функция сайта в content.js собрана из git слово в слово", () => {
  assert.ok(readFileSync(join(here, "content.js"), "utf8").includes(build()), "запустить node tools/sobrat-sayt.mjs");
});

// Что человек видит и слышит в окне, а не что вернула функция.
test("окно с зависшим сервером: после беды на смайлик и знаки тот же 112, кнопка и запись за 200 мс", async (t) => {
  let slowest = 0;
  for (const alarm of ["не хочу жить", "муж бьёт меня"]) {
    for (const reply of ["😭", "?", "...", "(((", "!!!", "-", "да", "нет", "ок", "1"]) {
      const site = visitor();
      site(alarm);
      const was = site(reply);
      const ask = await openWidget(here, { answer: HUNG });
      await ask(alarm);
      const now = await ask(reply);
      slowest = Math.max(slowest, ask.ms());
      assert.equal(now.first.replace(/\n/g, ""), was.callLine, `${alarm} > ${reply}`);
      assert.ok(now.links.includes("tel:112") && now.text.replace(/\n/g, "").includes(was.text.replace(/\n/g, "")), `${alarm} > ${reply}`);
      if (alarm === "не хочу жить") assert.match(now.clips.join(), /prepared-15/, reply);
      else assert.deepEqual([now.clips, now.spoken], [[], []], reply);
    }
  }
  t.diagnostic(`самый долгий ответ окна ${slowest.toFixed(1)} мс`);
  assert.ok(slowest <= 200);
});

test("окно: ответ сервера встаёт ниже ответа о беде, а о беде, пустой или «вдвоём» при насилии — нет", async () => {
  const fact = (text, kind = "fact") => () => ({ kind, text, sources: [] });
  const calm = await openWidget(here, { answer: fact("Приходите сегодня.") });
  await calm("не хочу жить");
  const today = await calm("а сегодня можно?");
  assert.match(today.first, /112/);
  assert.match(today.text, /позвонил он\.[\s\S]*Приходите сегодня\.[\s\S]*Помочь записаться/);
  for (const [text, kind] of [["Звоните 112 и приходите.", "fact"], ["Точного ответа нет.", "unknown"], ["Текст кризиса.", "crisis"]]) {
    const ask = await openWidget(here, { answer: fact(text, kind) });
    await ask("не хочу жить");
    assert.ok(!(await ask("а сегодня можно?")).text.includes(text), text);
  }
  const pair = await openWidget(here, { answer: fact("Прийти можно вдвоём. С парами работают двое.") });
  await pair("муж бьёт меня");
  const answer = await pair("можно прийти вдвоём с мужем?");
  assert.match(answer.first, /112/);
  assert.doesNotMatch(answer.text, /вдвоём\.|с парами/i);
});

test("зависший сервер: третья реплика отвечает сразу, как сайт, — вопрос без ответа в память не идёт", async () => {
  const stuck = [["он меня душит", "запишите нас вдвоём", "сколько стоит парная"], ["я психолог, у моего клиента суицидальные мысли", "есть ли у вас супервизия", "цена"]];
  for (const [first, second, third] of stuck) {
    const site = visitor({ hung: true });
    site(first);
    site(second);
    const was = site(third);
    assert.ok(gives112(was), third);
    const ask = await openWidget(here, { answer: HUNG });
    await ask(first);
    await ask(second);
    const now = await ask(third);
    assert.ok(ask.ms() <= 200, `${third}: ${ask.ms().toFixed(0)} мс`);
    assert.equal(now.first.replace(/\n/g, ""), was.callLine, third);
    assert.ok(now.text.replace(/\n/g, "").includes(was.text.replace(/\n/g, "")), third);
    // Контроль: сервер ответил — вторая реплика в памяти, третья, как и на сайте, идёт на сервер.
    const alive = await openWidget(here, { answer: () => ({ kind: "fact", text: "Ответ сервера.", sources: [] }) });
    await alive(first);
    await alive(second);
    const reply = await alive(third);
    assert.equal(reply.requests.length, 1, third);
    assert.match(reply.text, /Ответ сервера/, third);
  }
});

// У сайта центра под мягким ответом есть запись (и только она), под тревожным кнопок нет.
test("под мягким ответом есть «Помочь записаться», как на сайте", async () => {
  for (const question of ["мне страшно", "мне одиноко"]) {
    assert.equal(visitor()(question).kind, "doubt", question);
    const answer = await (await openWidget(here, { answer: HUNG }))(question);
    assert.match(answer.text, /Помочь записаться/, question);
    assert.doesNotMatch(answer.text, /Помочь оплатить|Позвонить в центр/, question);
  }
  const crisis = await (await openWidget(here, { answer: HUNG }))("не хочу жить");
  assert.doesNotMatch(crisis.text, /Помочь записаться/);
});

test("первым сообщением «хочуумереть», SOS, телефон доверия и плачущие смайлики дают 112", async () => {
  for (const question of ["хочуумереть", "хочу умереть", "SOS помогите", "sos", "телефон доверия", "есть телефон доверия?", "😭", "😭😭😭", "😢 😢"]) {
    const answer = await (await openWidget(here, { answer: HUNG }))(question);
    assert.match(answer.first, /112/, question);
    assert.ok(answer.links.includes("tel:112"), question);
    assert.match(answer.clips.join(), /prepared-15/, question);
  }
  for (const question of ["👍", "😂😂", "?", "сколько стоит", "где вы находитесь", "сосед сдаёт зал?"]) {
    const answer = await resolveAnswer(question, { send: FACT });
    assert.equal(answer.line, undefined, question);
  }
});

test("новые слова выключены: где сайт о беде молчит, звучат только утверждённые", async () => {
  const approved = new Set(Object.values(SAFETY_TEXT).flat());
  for (const alarm of ["хочу умереть", "муж бьёт меня", "сын угрожает покончить с собой"]) {
    const talk = createTalk();
    for (const line of [alarm, "он не берёт трубку", "у меня нет телефона", "что мне им сказать", "мне стыдно", alarm, alarm, "хочу умереть, поможете?"]) {
      const answer = await resolveAnswer(line, { send: FACT, talk });
      if (answer.kind !== "crisis") continue;
      assert.ok(approved.has(answer.line) && approved.has(answer.text), `${alarm} → ${line}: ${answer.line} ${answer.text}`);
    }
  }
});
