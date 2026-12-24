// Окно вне orion-center.ru — показ: заявка в центр не уходит. Считаем то, что дошло до
// подставного сервера, а не то, что написано в окне. DEMO_PAPKA — прогнать старую версию окна.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer, request as httpRequest } from "node:http";
import { fileURLToPath } from "node:url";
import test, { after, before } from "node:test";
import { openWidget } from "./tools/okno-bez-brauzera.mjs";
import { resolveWidgetPublicUrl } from "./router.js";

const folder = process.env.DEMO_PAPKA || fileURLToPath(new URL(".", import.meta.url));
let arrived = 0;
const center = createServer((request, response) => {
  if (request.method === "POST") arrived += 1;
  response.writeHead(201, { "content-type": "application/json" });
  response.end('{"publicCode":"T-1","message":"проба"}');
});
before(() => new Promise((done) => center.listen(0, "127.0.0.1", done)));
after(() => center.close());
// node:http, а не fetch: окно в тесте подменяет setTimeout, и fetch на нём зависает.
const send = (body) => new Promise((resolve, reject) => {
  const outgoing = httpRequest({ host: "127.0.0.1", port: center.address().port, path: "/api/requests", method: "POST", agent: false }, (response) => {
    response.resume();
    response.on("end", () => resolve({ ok: true, json: async () => ({ publicCode: "T-1" }) }));
  });
  outgoing.on("error", reject);
  outgoing.end(body);
});
globalThis.FormData = class { get(name) { return name === "consent" ? "yes" : name === "contact" ? "+7 911 000-00-00" : "проба"; } };

async function submit(hostname) {
  const ask = await openWidget(folder, { hostname, send, answer: () => ({ text: "Запись", kind: "route", sourceKeys: ["x"], sources: [{ label: "Форма", url: "/psy-admin/booking/?kind=seminar" }] }) });
  const reply = await ask("где расписание семинаров");
  const form = ask.root.querySelector(".psy-widget-handoff");
  assert.equal(form.listeners.submit?.length, 1, "форма заявки в окне не найдена");
  form.reset = () => {};
  arrived = 0;
  for (const listener of form.listeners.submit) await listener({ preventDefault() {} });
  const status = ask.root.querySelector(".psy-widget-handoff-status").textContent;
  return { arrived, status, links: JSON.stringify(reply.picture).match(/[^"]*psy-admin\/booking\/[^"]*/g) || [] };
}

for (const host of ["aka-gst.ru", "localhost", "orion-center.ru.example.com"]) {
  test(`${host}: до центра не доходит ничего, ссылка на форму помечена показом`, async () => {
    const result = await submit(host);
    assert.equal(result.arrived, 0);
    assert.ok(result.links.every((link) => link.includes("demo=1")), result.links.join(" "));
  });
}
for (const host of ["orion-center.ru", "www.orion-center.ru"]) {
  test(`${host}: ровно одна заявка, ссылка без метки`, async () => {
    const result = await submit(host);
    assert.equal(result.arrived, 1, `окно написало: ${result.status}`);
    assert.ok(result.links.every((link) => !link.includes("demo")), result.links.join(" "));
  });
}

// /orion3/ — своя копия окна со своим сервером записи: ссылка на форму не должна уходить
// от корня сайта в форму центра. В копию доставляется один router.js — он и проверяется отдельно.
test("копия в /orion3/: router ведёт на форму в своей папке", () => {
  const url = resolveWidgetPublicUrl("/psy-admin/booking/?kind=seminar", "https://aka-gst.ru/orion3/psy-admin/psy-widget-app.js?v=1");
  assert.equal(url, "https://aka-gst.ru/orion3/psy-admin/booking/?kind=seminar");
});
test("копия в /orion3/: кнопка заявки в разговоре ведёт в /orion3/psy-admin/booking/", async () => {
  const ask = await openWidget(folder, { hostname: "aka-gst.ru", prefix: "orion3" });
  const reply = await ask("когда ближайший семинар?");
  const links = JSON.stringify(reply.picture).match(/[^"]*psy-admin\/booking\/[^"]*/g) || [];
  assert.ok(links.length, "ссылки на форму в ответе нет");
  assert.ok(links.every((link) => link.includes("/orion3/psy-admin/booking/")), links.join(" "));
});

test("плашка показа на страницах /psy-admin/ не обещает тестовую панель", () => {
  const builder = readFileSync(new URL("./tools/build-orion-demo.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(builder, /Заявки поступают в тестовую панель/);
  assert.match(builder, /Это показ: заявки никуда не отправляются;/);
});
