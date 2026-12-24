// Поднимает настоящее окно помощника (psy-widget.js → psy-widget-app.js → …) в node, без
// браузера и без сети: страница, звук и fetch подставные, код окна — тот, что едет на сайт.
import { cpSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

class FakeElement {
  constructor(tag = "div") {
    Object.assign(this, { tag, className: "", textContent: "", value: "", hidden: false, dataset: {}, children: [], attributes: {}, listeners: {}, found: new Map(), selectedOptions: [] });
    this.style = { setProperty() {}, removeProperty() {} };
    this.classList = { toggle: () => false, add() {}, remove() {} };
  }
  append(...items) { this.children.push(...items); }
  prepend(...items) { this.children.unshift(...items); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  addEventListener(name, listener) { (this.listeners[name] ||= []).push(listener); }
  querySelector(selector) {
    if (!this.found.has(selector)) this.found.set(selector, new FakeElement(selector));
    return this.found.get(selector);
  }
  querySelectorAll() { return []; }
  getBoundingClientRect() { return { width: 52, height: 52, top: 0, bottom: 52, left: 0, right: 52 }; }
  scrollIntoView() {}
  focus() {}
}

// Сообщение окна целиком: разметка, текст, ссылки, кнопки.
let place = "";
const sites = [];
process.on("exit", () => sites.forEach((site) => rmSync(site, { recursive: true, force: true })));
const picture = (node) => ({
  tag: node.tag,
  ...(node.className ? { class: node.className } : {}),
  ...(node.textContent ? { text: node.textContent } : {}),
  ...(node.href ? { href: String(node.href).replace(place, "/") } : {}),
  ...(Object.keys(node.attributes).length ? { attributes: node.attributes } : {}),
  ...(node.children.length ? { children: node.children.map(picture) } : {}),
});
const words = (node) => [node.textContent, ...node.children.map(words)].filter(Boolean).join("\n");

// answer(question) — ответ подставного сервера; без него сервер недоступен.
// Каждый вызов — новый посетитель: окно помнит разговор, а node второй раз тот же модуль не
// запускает, поэтому поднимаем его из временной копии.
// prefix — подпапка сайта, в которой лежит копия окна (например orion3).
export async function openWidget(folder, { answer, hostname = "orion-center.ru", send, prefix = "" } = {}) {
  const site = mkdtempSync(join(tmpdir(), "okno-"));
  sites.push(site);
  const copy = join(site, prefix, "psy-admin");
  for (const name of readdirSync(folder)) if (/(?<!\.test)\.js$/.test(name)) cpSync(join(folder, name), join(copy, name));
  place = pathToFileURL(join(site, "/")).href;
  const log = { requests: [], clips: [], spoken: [] };
  const body = new FakeElement("body");
  const players = [];
  class FakeAudio extends FakeElement {
    paused = true;
    constructor() { super("audio"); players.push(this); }
    async play() { log.clips.push(this.src.replace(/^.*\/audio\//, "audio/")); }
    pause() {}
  }
  Object.assign(globalThis, {
    window: globalThis,
    innerWidth: 1280,
    innerHeight: 800,
    location: { hostname, pathname: "/", search: "" },
    document: Object.assign(new FakeElement("document"), {
      head: new FakeElement("head"), body, documentElement: new FakeElement("html"), readyState: "complete",
      createElement: (tag) => new FakeElement(tag), getElementById: () => null,
    }),
    addEventListener() {},
    setTimeout: () => 0,
    requestAnimationFrame: () => 0,
    matchMedia: () => ({ matches: false }),
    Audio: FakeAudio,
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } addEventListener() {} },
    speechSynthesis: { speak: (utterance) => log.spoken.push(utterance.text) },
    fetch: async (url, { body: sent } = {}) => {
      // send — настоящая отправка заявки (на подставной сервер теста).
      if (send && String(url).endsWith("/booking/api/requests")) return send(sent);
      if (!String(url).endsWith("/ask")) return { ok: true, json: async () => ({}) };
      const { question } = JSON.parse(sent);
      log.requests.push(question);
      if (!answer) throw new TypeError("Failed to fetch");
      return { ok: true, json: async () => answer(question) };
    },
  });
  globalThis.document.querySelector = () => null;
  await import(pathToFileURL(join(copy, "psy-widget.js")).href);
  const root = body.children[0]?.querySelector("[data-psy-widget]");
  if (!root) throw new Error(`окно не поднялось: ${folder}`);
  const messages = root.querySelector(".psy-widget-messages");
  const form = root.querySelector(".psy-widget-form");
  const input = root.querySelector("#psy-widget-question");
  // Запись доиграла: возвращает всё, что прозвучало после последнего вопроса.
  ask.finishClip = async () => {
    for (const player of players) for (const listener of player.listeners.ended || []) listener();
    await new Promise((done) => setImmediate(done));
    return structuredClone({ clips: log.clips, spoken: log.spoken });
  };
  ask.root = root;
  return ask;
  async function ask(question) {
    messages.children.length = 0;
    for (const list of Object.values(log)) list.length = 0;
    input.value = question;
    for (const listener of form.listeners.submit) listener({ preventDefault() {} });
    const beforeNetwork = messages.children.length;
    for (let turn = 0; turn < 40 && messages.children.length < 2; turn += 1) await null;
    await new Promise((done) => setImmediate(done));
    if (messages.children.length !== 2) throw new Error(`на «${question}» окно показало сообщений: ${messages.children.length}`);
    return {
      text: words(messages.children[1]),
      kind: messages.children[1].className.split(" ").at(-1),
      picture: messages.children.map(picture),
      beforeNetwork,
      status: root.querySelector(".psy-widget-voice-status").textContent,
      ...structuredClone(log),
    };
  }
}
