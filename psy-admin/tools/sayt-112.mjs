// Версия окна с сайта центра (eb040ba), взятая из git целиком, со своим справочником: проверки
// спрашивают у неё, дала бы она строку про 112 в этом разговоре. Сервер не отвечает.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SITE = "eb040ba";
const cwd = fileURLToPath(new URL(".", import.meta.url));
const git = (name) => execFileSync("git", ["show", `${SITE}:psy-admin/${name}`], { cwd, encoding: "utf8", maxBuffer: 1 << 26 });
const box = mkdtempSync(join(tmpdir(), "sayt-"));
process.on("exit", () => rmSync(box, { recursive: true, force: true }));
for (const name of ["content.js", "intents.js", "router.js", "widget-contract.js"]) writeFileSync(join(box, name), git(name));
writeFileSync(join(box, "package.json"), '{"type":"module"}');
export const app = git("psy-widget-app.js");
const slice = app.slice(app.indexOf("// Угроза жизни — своей, близкого"), app.indexOf("async function ask("));
writeFileSync(join(box, "sayt.js"), `import { preparedQuestionCases, routeWidgetQuestion, shouldKeepVerifiedAnswer } from "./widget-contract.js";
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
    context = result?.context || {};
    return Boolean(result.callLine || result.callButton);
  };
}`);
// visitor() — новый посетитель (один за раз): на каждую реплику true, если сайт дал бы 112.
export const { visitor } = await import(pathToFileURL(join(box, "sayt.js")).href);
// Даст ли сайт 112 на последнюю реплику разговора.
export function siteGives(...lines) {
  const site = visitor();
  return lines.map((line) => site(line)).at(-1);
}
