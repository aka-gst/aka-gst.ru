// Поднимает настоящее окно помощника (psy-widget.js → psy-widget-app.js → …) в node, без
// браузера и без сети: страница, звук и fetch подставные, код окна — тот, что едет на сайт.
import { pathToFileURL } from "node:url";
import { join } from "node:path";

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
const picture = (node) => ({
  tag: node.tag,
  ...(node.className ? { class: node.className } : {}),
  ...(node.textContent ? { text: node.textContent } : {}),
  ...(node.href ? { href: node.href } : {}),
  ...(Object.keys(node.attributes).length ? { attributes: node.attributes } : {}),
  ...(node.children.length ? { children: node.children.map(picture) } : {}),
});
const words = (node) => [node.textContent, ...node.children.map(words)].filter(Boolean).join("\n");

// answer(question) — ответ подставного сервера; без него сервер недоступен.
export async function openWidget(folder, { answer } = {}) {
  const log = { requests: [], clips: [], spoken: [] };
  const body = new FakeElement("body");
  class FakeAudio extends FakeElement {
    paused = true;
    async play() { log.clips.push(this.src.replace(/^.*\/audio\//, "audio/")); }
    pause() {}
  }
  Object.assign(globalThis, {
    window: globalThis,
    innerWidth: 1280,
    innerHeight: 800,
    location: { hostname: "orion-center.ru", pathname: "/", search: "" },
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
      if (!String(url).endsWith("/ask")) return { ok: true, json: async () => ({}) };
      const { question } = JSON.parse(sent);
      log.requests.push(question);
      if (!answer) throw new TypeError("Failed to fetch");
      return { ok: true, json: async () => answer(question) };
    },
  });
  globalThis.document.querySelector = () => null;
  await import(`${pathToFileURL(join(folder, "psy-widget.js")).href}?okno=${encodeURIComponent(folder)}-${openWidget.count = (openWidget.count || 0) + 1}`);
  const root = body.children[0]?.querySelector("[data-psy-widget]");
  if (!root) throw new Error(`окно не поднялось: ${folder}`);
  const messages = root.querySelector(".psy-widget-messages");
  const form = root.querySelector(".psy-widget-form");
  const input = root.querySelector("#psy-widget-question");
  return async function ask(question) {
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
  };
}
