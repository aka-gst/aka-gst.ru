// Собирает в content.js функцию ответа нынешнего сайта центра — слово в слово из git, чтобы её
// не переписывали руками. Сменился сайт — поменять SITE и запустить: node tools/sobrat-sayt.mjs
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

export const SITE = "c094320";
const here = fileURLToPath(new URL(".", import.meta.url));
export const siteFile = (name) => execFileSync("git", ["show", `${SITE}:psy-admin/${name}`], { cwd: here, encoding: "utf8", maxBuffer: 1 << 26 });
const between = (text, from, to) => {
  const start = text.indexOf(from);
  const end = to ? text.indexOf(to) : text.length;
  if (start < 0 || end < 0) throw new Error(`в версии сайта нет «${from}» или «${to}»`);
  return text.slice(start, end);
};
const plain = (text) => text.replace(/^import .*\n/gm, "").replace(/^export /gm, "").trim();

export function build() {
  const contract = siteFile("widget-contract.js");
  return `// >>> САЙТ ${SITE} (tools/sobrat-sayt.mjs, руками не править)
// Что ответил бы нынешний сайт центра. Каждый вызов createSite() — новый разговор со своей памятью.
export function createSite() {
${plain(siteFile("content.js"))}
${plain(siteFile("intents.js"))}
${plain(between(siteFile("router.js"), "const normalize"))}
${plain(between(contract, "export function sanitizeSpokenText", "// Запасной голос браузера"))}
${plain(between(contract, "export function routeWidgetQuestion", "export function shouldKeepVerifiedAnswer"))}
const preparedQuestionCases = () => quickQuestions;
${between(siteFile("psy-widget-app.js"), "// Угроза жизни — своей, близкого", "async function ask(").trim()}
let context = {};
return (question) => {
  const risk = lifeRisk(question);
  const urgent = safetyAnswer(question, risk);
  const fallback = urgent || routeWidgetQuestion(question, context);
  // За ответом «не нашлось» сайт идёт на сервер и помнит реплику только после его ответа (или
  // отказа). Пока сервер молчит, её в памяти нет — это отдаётся наружу как settle.
  const settle = () => {
    const result = urgent ? fallback : withSafety(fallback, fallback, risk, question);
    context = nextConversationContext(result);
    return result;
  };
  const waits = !urgent && (!fallback.kind || fallback.kind === "fallback");
  const memory = { ...safety };
  const before = context;
  const { callLine, context: _, ...answer } = settle();
  const quiet = safety.quiet;
  if (waits) {
    Object.assign(safety, memory);
    context = before;
  }
  return { ...answer, ...(callLine ? { line: callLine } : {}), quiet, grave: risk.level === "crisis", ...(waits ? { settle } : {}) };
};
}
// <<< САЙТ
`;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = new URL("../content.js", import.meta.url);
  const menu = readFileSync(file, "utf8").split(/\n\/\/ (?:Распознавание беды той версии|>>> )/)[0].trimEnd();
  writeFileSync(file, `${menu}\n\n${build()}`);
  console.log("content.js собран");
}
