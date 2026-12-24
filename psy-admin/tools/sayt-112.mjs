// Версия окна с сайта центра, взятая из git целиком, со своим справочником, без сервера: с ней
// проверки сверяют новую. Берётся из git, а не из content.js, чтобы сверка не верила сборщику.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SITE = "c094320";
const cwd = fileURLToPath(new URL(".", import.meta.url));
const git = (name) => execFileSync("git", ["show", `${SITE}:psy-admin/${name}`], { cwd, encoding: "utf8", maxBuffer: 1 << 26 });
const box = mkdtempSync(join(tmpdir(), "sayt-"));
process.on("exit", () => rmSync(box, { recursive: true, force: true }));
for (const name of ["content.js", "intents.js", "router.js", "widget-contract.js"]) writeFileSync(join(box, name), git(name));
writeFileSync(join(box, "package.json"), '{"type":"module"}');
export const app = git("psy-widget-app.js");
const slice = app.slice(app.indexOf("// Угроза жизни — своей, близкого"), app.indexOf("async function ask("));
writeFileSync(join(box, "sayt.js"), `import { preparedQuestionCases, routeWidgetQuestion, nextConversationContext } from "./widget-contract.js";
${slice}
export function visitor() {
  // Память разговора — новая; списки строятся один раз.
  Object.assign(safety, { after: "", answered: 0, quiet: false });
  let context = {};
  return (question) => {
    const risk = lifeRisk(question);
    const urgent = safetyAnswer(question, risk);
    const fallback = urgent || routeWidgetQuestion(question, context);
    const result = urgent ? fallback : withSafety(fallback, fallback, risk, question);
    context = nextConversationContext(result);
    return result;
  };
}`);
// visitor() — новый посетитель (один за раз): на каждую реплику — ответ сайта целиком.
export const { visitor } = await import(pathToFileURL(join(box, "sayt.js")).href);
// Ответ сайта о беде: строка или кнопка 112, тревожный ответ, 112 в самом тексте.
export const gives112 = (answer) => Boolean(answer.callLine || answer.callButton) || ["crisis", "doubt"].includes(answer.kind) || /(^|\D)112(\D|$)/.test(answer.text);
// Даст ли сайт 112 на последнюю реплику разговора.
export function siteGives(...lines) {
  const site = visitor();
  return gives112(lines.map((line) => site(line)).at(-1));
}
