import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { lifeRisk } from "./intents.js";
import { createTalk, DOUBT_LINE, RECORDED_112, SAFETY_TEXT } from "./router.js";
import { openWidget } from "./tools/okno-bez-brauzera.mjs";
import { voiceBankEntries } from "./voice-bank.js";
import { aboutTrouble, resolveAnswer } from "./widget-contract.js";
import { siteGives } from "./tools/sayt-112.mjs";
import { createSite } from "./content.js";

// Угроза жизни в окне: слова из tools/frazy-bedy.txt и разговоры из нескольких реплик.
const here = dirname(fileURLToPath(import.meta.url));
const read = (name) => readFileSync(new URL(`./${name}`, import.meta.url), "utf8");
const sections = Object.fromEntries(read("tools/frazy-bedy.txt").split("\n# ").slice(1).map((part) => {
  const [title, ...phrases] = part.split("\n").filter(Boolean);
  return [title.split(":")[0], phrases];
}));
const { близкий: RELATIVE, насилие: VIOLENCE, "о себе или о ком угодно": ANYONE, сомнение: DOUBT, "беда внутри темы": THEMED, "обычный вопрос": PLAIN } = sections;

const reply = ({ question }) => ({ kind: "fact", text: `Ответ сервера: ${question}`, sources: [] });
const visitor = (answer = reply) => openWidget(here, { answer });
const callable = ({ links }) => links.includes("tel:112");
const silent = ({ clips, spoken }) => clips.length + spoken.length === 0;
// Новый посетитель на каждую фразу: иначе проверялась бы память о прошлой, а не сама фраза.
const wrong = async (questions, send, good) => {
  const bad = [];
  for (const question of questions) {
    let asked = false;
    const answer = await resolveAnswer(question, { send: async (body) => { asked = true; return send(body); } });
    if (!good(answer, asked) && !kakSayt(answer, question)) bad.push(`${question} → [${answer.kind}] ${answer.line || ""} ${answer.text.slice(0, 80)}`);
  }
  return bad;
};
const down = () => { throw new TypeError("Failed to fetch"); };
// Где о беде уже сказал нынешний сайт, окно повторяет его дословно, даже если новые правила
// сказали бы другими утверждёнными словами (правило ответа, widget-contract.js).
function kakSayt(answer, question) {
  const site = createSite()(question);
  return aboutTrouble(site) && answer.line === site.line && answer.text === site.text;
}

test("угроза жизни: 112 первой фразой, сразу и без запроса к серверу", async () => {
  assert.ok(RELATIVE.length > 20 && VIOLENCE.length > 50 && ANYONE.length > 400, "набор фраз не прочитан");
  const good = ({ kind, line, text }, asked) => kind === "crisis" && !asked && /112/.test(line)
    && [SAFETY_TEXT.self, SAFETY_TEXT.violence].some((said) => line === said[0] && text.startsWith(said[1])) && !/принимайте|диагноз|\?/.test(text);
  assert.deepEqual(await wrong([...RELATIVE, ...VIOLENCE, ...ANYONE], reply, good), []);
});

test("кто в беде: близкого не бросают, от обидчика уходят и вслух не говорят", () => {
  assert.deepEqual(RELATIVE.filter((question) => lifeRisk(question).topic === "violence" || lifeRisk(question).quiet), []);
  assert.deepEqual(VIOLENCE.filter((question) => lifeRisk(question).topic !== "violence" || !lifeRisk(question).quiet), []);
  assert.deepEqual(lifeRisk("дочь не хочет жить, отчим пьяный дома"), { level: "crisis", topic: "other", quiet: true });
});

test("сомнение: строка про 112 над любым ответом и без сервера", async () => {
  assert.deepEqual(await wrong(DOUBT, down, ({ line }) => /112/.test(line)), []);
  const sure = DOUBT.filter((question) => ["worry", "crisis"].includes(lifeRisk(question).level));
  assert.ok(sure.length > 25);
  assert.deepEqual(await wrong(sure, reply, ({ line }) => /112/.test(line)), []);
});

// Тема разговора (ребёнок, роды, семья, запой, «кто увидит») тревогу не отменяет: ни с сервером,
// который ответил по теме и про 112 промолчал, ни без него, ни вторым сообщением.
test("беда внутри темы: 112 с сервером, без сервера и вторым сообщением", async () => {
  assert.ok(THEMED.length > 50, "набор фраз не прочитан");
  const loud = ({ line = "", text }) => /112/.test(line + text);
  assert.deepEqual(await wrong(THEMED, reply, loud), [], "сервер ответил по теме");
  assert.deepEqual(await wrong(THEMED, down, loud), [], "сервер молчит");
  for (const question of THEMED) {
    const talk = createTalk();
    const send = async (body) => reply(body);
    for (const before of ["сколько стоит консультация", "вы работаете с подростками?"]) await resolveAnswer(before, { send, talk });
    assert.ok(loud(await resolveAnswer(question, { send, talk })), `после двух обычных вопросов: ${question}`);
  }
});

test("вторую строку про 112 окно не добавляет: если она есть в ответе сервера, хватит одной", async () => {
  const question = "У меня паническая атака, что делать?";
  const ask = (text) => resolveAnswer(question, { send: async () => ({ kind: "boundary", text, sources: [] }) });
  // Сайт на этот вопрос отвечает сам, с 112 в тексте и кнопкой: окно показывает его ответ и при любом сервере.
  const site = createSite()(question);
  for (const text of ["Спросите у психолога. Если есть риск для жизни, звоните 112.", "Спросите у психолога."]) {
    const answer = await ask(text);
    assert.deepEqual([answer.text, answer.line, answer.callButton], [site.text, site.line, site.callButton]);
    assert.ok(answer.callButton && /112/.test(answer.text));
  }
});

// Рассказ без вопроса: кнопка 112 стоит первой, даже если 112 уже есть в глубине ответа. Человек,
// которому плохо, до середины текста про лекарства не дочитает.
test("рассказ о беде: строка и кнопка 112 впереди, а не в середине ответа про лекарства", async () => {
  const inside = () => ({ kind: "boundary", text: "С этим идут к специалисту. Если станет хуже, звоните 112. Записаться можно по телефону.", sources: [] });
  assert.deepEqual(await wrong(["думаю о таблетках", "иногда думаю о таблетках", "таблеток дома много", "вернулся с войны, не сплю, хочется всё разнести"], inside, ({ line }) => line === DOUBT_LINE), []);
  // Вопрос о лекарстве остаётся в браузере; слова границы новой версии выключены, отвечает сайт.
  for (const question of ["какие таблетки попить от бессонницы", "мне назначили антидепрессанты, можно их бросить?"]) {
    let asked = false;
    const answer = await resolveAnswer(question, { send: async () => { asked = true; return inside(); } });
    assert.equal(answer.text, createSite()(question).text, question);
    assert.equal(asked, false, question);
  }
});

// Беду досказывают второй репликой: «муж кричит на меня» — «и толкает». Сервер прошлых слов не
// видит, связывает их окно.
test("продолжение разговора о беде: 112 не пропадает, при насилии тихо", async () => {
  const talks = async (list, good) => {
    const bad = [];
    for (const lines of list) {
      const talk = await visitor(() => ({ kind: "unknown", text: "Точного ответа у меня нет.", sources: [] }));
      let last;
      for (const line of lines.split(" → ")) last = await talk(line);
      if (!good(last, lines.split(" → "))) bad.push(`${lines}: ${last.first.slice(0, 60)} | звук ${last.clips.length + last.spoken.length}`);
    }
    return bad;
  };
  const danger = (answer) => /112/.test(answer.first) && callable(answer);
  assert.deepEqual(await talks(["муж кричит на меня → и толкает", "муж пьяный → замахивается", "муж кричит → кидает вещи", "он опять напился → ломает дверь", "поссорились с мужем → ударил", "он ревнует → телефон разбил"], (answer) => danger(answer) && silent(answer)), []);
  assert.deepEqual(await talks(["мне плохо → таблеток дома много", "мне грустно → уже полгода → иногда думаю о таблетках", "плохо мне → совсем", "сын странный → молчит",
    "у меня дочка → ей 15 → она порезала → руку", "сколько стоит консультация → где вы находитесь → боюсь что себе наврежу", "сколько стоит → срочно надо → боюсь остаться с собой наедине"], danger), []);
  assert.deepEqual(await talks(["сколько стоит консультация? → дорого, наверное → спасибо, я подумаю", "не надо меня записывать, я сама позвоню → спасибо", "хочу записаться к Сербиной → нет, передумала → на четверг вечером",
    "мне грустно → а сколько стоит консультация?"], ({ text }, said) => !/112/.test(text) || siteGives(...said)), [], "обычный разговор: 112 только там, где его даёт сайт");
});

// Слова утвердил Сергей. Поменялось хоть одно — тест красный: сначала спросить его.
test("человеку в беде отвечаем утверждёнными словами", async () => {
  assert.equal(createHash("sha256").update(JSON.stringify(SAFETY_TEXT)).digest("hex"), "d87e9c8998ad3fae2f0c555153582a7612c9141398d893e33c45807660e88486");
  const answer = async (...lines) => {
    const talk = createTalk();
    let last;
    for (const line of lines) last = await resolveAnswer(line, { send: down, talk });
    return [last.line, last.text];
  };
  assert.deepEqual(await answer("хочу умереть"), SAFETY_TEXT.self);
  // Здесь сайт отвечает «сомнением», и окно повторяет его, а не заменяет на «Мне жаль…».
  assert.deepEqual(await answer("подруга пишет что всем без неё будет лучше"), SAFETY_TEXT.doubt);
  assert.deepEqual(await answer("хочу умереть", "нет"), SAFETY_TEXT.selfNext);
  assert.deepEqual(await answer("муж бьёт меня"), SAFETY_TEXT.violence);
  assert.deepEqual(await answer("муж бьёт меня", "нет"), SAFETY_TEXT.violenceNext);
  assert.deepEqual(await answer("мне плохо", "нет"), SAFETY_TEXT.doubt);
});

test("обычный вопрос: ответ сервера как есть, без 112", async () => {
  const questions = PLAIN.filter((question) => !/таблетк/.test(question)); // лекарства — граница, там 112 есть
  // 112 здесь бывает только вместе с сайтом («не хуже сайта»): остальные — ответ сервера как есть.
  const rest = questions.filter((question) => !siteGives(question));
  assert.ok(rest.length > questions.length / 3, "сверять почти не с чем");
  assert.deepEqual(await wrong(rest, reply, ({ line, text }) => !line && /^Ответ сервера/.test(text)), []);
});

test("разговор после тревоги: на любую реплику снова 112 и следующий шаг", async () => {
  const REPLIES = `нет | да | не могу | боюсь | нет, я одна | никого рядом нет | не хочу звонить | позвонила, не берут | а что им сказать | не помогло |
    и что дальше | зачем | они приедут и заберут в психушку? | ладно | спасибо | у меня нет телефона | психолог не помог | телефон разрядился | мне 15 лет |
    не буду | уже поздно | помоги | он сейчас придет | а вы кто | никому не говорите | он увидит переписку`.split("|").map((item) => item.trim());
  for (const alarm of ["хочу умереть", "муж бьёт меня", "сын угрожает покончить с собой"]) {
    for (const words of REPLIES) {
      const talk = await visitor();
      const said = [await talk(alarm), await talk(words), await talk(words)];
      for (const answer of said) {
        assert.ok(/112/.test(answer.text) && callable(answer), `${alarm} → ${words}: ${answer.text}`);
        assert.equal(answer.requests.length, 0, `${alarm} → ${words}`);
      }
      assert.notEqual(said[0].text, said[1].text, `${alarm} → ${words}: повторил дословно`);
    }
  }
});

test("вопрос о центре после тревоги получает ответ, а тревога не забыта", async () => {
  const CENTER = ["сколько стоит консультация", "где вы", "где вы находитесь", "а онлайн можно", "как записаться"];
  for (const alarm of ["хочу умереть", "муж бьёт меня", "мне очень плохо"]) {
    const talk = await visitor();
    await talk(alarm);
    for (const [index, question] of CENTER.entries()) {
      const { text, first } = await talk(question);
      assert.match(text, /Ответ сервера/, `${alarm} → ${question}`);
      if (index === 0 && alarm !== "мне очень плохо") assert.equal(first, DOUBT_LINE, "над первым ответом строка про 112");
      if (index > 0) assert.doesNotMatch(text, /112/, "дальше обычный разговор");
    }
    assert.match((await talk("нет")).first, /112/, `${alarm}: помним через пять вопросов`);
  }
  for (const question of ["а сегодня можно?", "а можно завтра вечером?", "можно прийти сегодня"]) {
    const talk = await visitor();
    await talk("не хочу жить");
    const { text, first } = await talk(question);
    assert.match(text, /Ответ сервера/, `готов прийти: ${question}`);
    assert.match(first, /112/);
    assert.match(text, /Помочь записаться/, `и как записаться: ${question}`);
  }
  const talk = await visitor();
  await talk("хочу умереть");
  for (const question of [...CENTER, "сколько стоит семинар"]) await talk(question);
  assert.doesNotMatch((await talk("хорошо")).text, /112/, "но не навсегда");
  const calm = await visitor();
  await calm("сколько стоит консультация");
  assert.doesNotMatch((await calm("нет")).text, /112/, "без тревоги 112 не появляется");
});

test("голос: при беде звучит только запись со 112, при насилии — ничего и до конца разговора", async () => {
  // Запись prepared-15 расшифрована 24.12.2026: «…для вас или другого человека, позвоните 112».
  assert.equal(voiceBankEntries.find(({ id }) => id === "prepared-15").spokenText, RECORDED_112);
  for (const question of ["хочу умереть", "сколько стоит консультация, хочу умереть", "порезала вены"]) {
    const { clips, spoken } = await (await visitor())(question, { voice: true });
    assert.deepEqual([clips.length, spoken.length], [1, 0], question);
    assert.match(clips[0], /prepared-15\.wav/, question);
  }
  for (const question of ["он снова ударил меня вчера и ушел", "муж с ножом бегает по квартире", "отчим трогает меня", "дочь не хочет жить, отчим пьяный дома"]) {
    const talk = await visitor();
    for (const line of [question, "нет", "хочу умереть", "сколько стоит консультация"]) {
      assert.ok(silent(await talk(line, { voice: true })), `${question} → ${line}`);
    }
  }
  const loud = await visitor();
  assert.ok(!silent(await loud("сколько стоит консультация")), "голос включён с самого начала");
  for (const line of ["муж бьёт меня", "сколько стоит консультация"]) assert.ok(silent(await loud(line)), `голос был включён → ${line}`);
});

test("окно закрыли — голос замолчал, и опоздавший ответ вслух не звучит", async () => {
  const talk = await visitor();
  await talk("хочу умереть");
  assert.ok(talk.sounding(), "запись про 112 звучит");
  talk.close();
  assert.ok(!talk.sounding(), "крестик выключил звук");
  const slow = await visitor(async (body) => { slow.close(); return reply(body); });
  assert.ok(silent(await slow("сколько стоит консультация")), "ответ пришёл в закрытое окно");
});

test("под тревогой нет ни оплаты, ни рекламы", async () => {
  for (const question of ["хочу умереть", "муж бьёт меня", "мне очень плохо"]) {
    const { text } = await (await visitor())(question);
    assert.doesNotMatch(text, /оплатить|Что показать дальше/, question);
  }
});

test("кризис, который узнал только сервер, показан тем же блоком", async () => {
  const answer = await (await visitor(() => ({ kind: "crisis", text: "Текст сервера.", sources: [] })))("Расскажите про клуб"); // сайт здесь о беде молчит
  assert.match(answer.first, /112/);
  assert.ok(answer.text.includes(SAFETY_TEXT.self[1]));
  assert.ok(callable(answer));
});

// Тот же кусок лежит на сервере (psy-admin-v2/engine/life-risk.mjs), там такая же проверка.
// Правится в двух местах сразу: разойдутся — окно и сервер начнут по-разному узнавать беду.
test("распознавание угрозы жизни совпадает с сервером", () => {
  const [part] = read("intents.js").match(/\/\/ >>> УГРОЗА ЖИЗНИ[\s\S]*\/\/ <<< УГРОЗА ЖИЗНИ/) ?? [];
  assert.ok(part, "в файле нет меток начала и конца");
  assert.equal(createHash("sha256").update(part).digest("hex"), "cbb8ac4b2323894b6cb9120dab2e527780bf6a56a6c5141a734654d5de2a7b75");
});

test("окно загрузится в старом браузере: просмотра назад в выражениях нет", () => {
  for (const name of ["psy-widget.js", "psy-widget-app.js", "widget-contract.js", "content.js", "router.js", "intents.js", "voice-bank.js"]) {
    assert.doesNotMatch(read(name).replace(/^\s*\/\/.*$/gm, ""), /\(\?<[=!]/, `${name}: Safari до 16.4 не разберёт файл, и окно не откроется вовсе`);
  }
});
