// Поднимает настоящее окно помощника (psy-widget.js → psy-widget-app.js → …) в node, без
// браузера и без сети: страница, звук и fetch подставные, код окна — тот, что едет на сайт.
import { cpSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

class FakeElement {
  constructor(tag = "div") {
    Object.assign(this, { tag, className: "", textContent: "", value: "", hidden: false, clientHeight: 400, scrollTop: 0, dataset: {}, children: [], attributes: {}, listeners: {}, found: new Map(), selectedOptions: [] });
    this.style = { setProperty() {}, removeProperty() {} };
    this.classList = { toggle: () => false, add() {}, remove() {} };
  }
  append(...items) {
    for (const item of items) if (item instanceof FakeElement) item.parent = this;
    this.children.push(...items);
  }
  prepend(...items) { this.children.unshift(...items); }
  replaceWith(node) {
    node.parent = this.parent;
    this.parent.children.splice(this.parent.children.indexOf(this), 1, node);
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  addEventListener(name, listener) { (this.listeners[name] ||= []).push(listener); }
  fire(name, event = {}) { for (const listener of this.listeners[name] || []) listener({ preventDefault() {}, ...event }); }
  click() { this.fire("click"); }
  querySelector(selector) {
    if (!this.found.has(selector)) this.found.set(selector, new FakeElement(selector));
    return this.found.get(selector);
  }
  querySelectorAll() { return []; }
  getBoundingClientRect() { return { width: 52, height: 52, top: 0, bottom: 52, left: 0, right: 52 }; }
  scrollTo() {}
  scrollIntoView() {}
  focus() {}
  blur() {}
  reset() {}
}

const { setTimeout: later } = globalThis; // окну часы подменяем, себе оставляем
const sites = [];
process.on("exit", () => sites.forEach((site) => rmSync(site, { recursive: true, force: true })));

// Сообщение окна: слова как их видит человек и адреса всех ссылок и кнопок.
const words = (node) => typeof node === "string" ? node
  : [node.textContent, ...node.children.map(words)].filter(Boolean).join(node.tag === "p" ? "" : "\n");
const links = (node) => typeof node === "string" ? [] : [node.href, ...node.children.flatMap(links)].filter(Boolean).map(String);

// Сообщение окна целиком: разметка, текст, ссылки, кнопки.
const picture = (node, place) => typeof node === "string" ? node : ({
  tag: node.tag,
  ...(node.className ? { class: node.className } : {}),
  ...(node.textContent ? { text: node.textContent } : node.tag === "p" ? { text: words(node) } : {}),
  ...(node.href ? { href: String(node.href).replace(place, "/") } : {}),
  ...(node.children.length ? { children: node.children.map((child) => picture(child, place)) } : {}),
});

// answer({ question, lastTopic }) — ответ подставного сервера; без него сервер недоступен.
// host — на каком сайте стоит окно. booking() — что ответит форма записи: { ok, body }.
// search — хвост адреса страницы («?proverka»). Каждый вызов — новый посетитель: окно помнит разговор, а node второй раз тот же модуль не
// запускает, поэтому поднимаем его из временной копии.
export async function openWidget(folder, { answer, host = "orion-center.ru", hostname = host, booking, send, prefix = "", search = "" } = {}) {
  const site = mkdtempSync(join(tmpdir(), "okno-"));
  sites.push(site);
  const copy = join(site, prefix, "psy-admin");
  const place = pathToFileURL(join(site, "/")).href;
  for (const name of readdirSync(folder)) if (/(?<!\.test)\.js$/.test(name)) cpSync(join(folder, name), join(copy, name));
  const log = { requests: [], clips: [], spoken: [], booked: [] };
  const body = new FakeElement("body");
  let audio;
  class FakeAudio extends FakeElement {
    constructor() { super("audio"); audio = this; }
    paused = true;
    async play() { this.paused = false; log.clips.push(this.src.replace(/^.*\/audio\//, "audio/")); }
    pause() { this.paused = true; }
  }
  let microphone;
  class FakeRecognition extends FakeElement {
    constructor() { super("microphone"); microphone = this; }
    start() {}
    abort() {}
  }
  Object.assign(globalThis, {
    window: globalThis,
    innerWidth: 1280,
    innerHeight: 800,
    location: { hostname, pathname: "/", search },
    document: Object.assign(new FakeElement("document"), {
      head: new FakeElement("head"), body, documentElement: new FakeElement("html"), readyState: "complete",
      createElement: (tag) => new FakeElement(tag), getElementById: () => null, querySelector: () => null,
    }),
    addEventListener() {},
    setTimeout: () => 0,
    requestAnimationFrame: () => 0,
    matchMedia: () => ({ matches: false }),
    Audio: FakeAudio,
    SpeechRecognition: FakeRecognition,
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } addEventListener() {} },
    speechSynthesis: { speak: (utterance) => log.spoken.push(utterance.text), cancel() {} },
    ...(send ? {} : { FormData: class { constructor(form) { this.form = form; } get(name) { return this.form.fields[name] ?? null; } } }),
    fetch: async (url, { body: sent } = {}) => {
      if (String(url).endsWith("/ask")) {
        const request = JSON.parse(sent);
        log.requests.push(request);
        if (!answer) throw new TypeError("Failed to fetch");
        return { ok: true, json: async () => answer(request) };
      }
      // send — настоящая отправка заявки (на подставной сервер теста).
      if (send && String(url).endsWith("/requests")) return send(sent);
      if (String(url).endsWith("/requests")) {
        log.booked.push(JSON.parse(sent));
        if (!booking) throw new TypeError("Failed to fetch");
        const { ok, body: result } = booking();
        return { ok, json: async () => result };
      }
      return { ok: true, json: async () => ({}) };
    },
  });
  await import(pathToFileURL(join(copy, "psy-widget.js")).href);
  const root = body.children[0]?.querySelector("[data-psy-widget]");
  if (!root) throw new Error(`окно не поднялось: ${folder}`);
  const part = (selector) => root.querySelector(selector);
  const messages = part(".psy-widget-messages");
  part(".psy-widget-trigger").click(); // посетитель открыл окно
  const settle = () => new Promise((done) => later(done, 1));
  const waiting = () => messages.children.length < 2 || "waiting" in messages.children[1].dataset;

  // Вопрос с клавиатуры, а с { voice: true } — голосом: микрофон, слова, микрофон.
  let shown = 0; // через сколько мс на экране появился ответ
  async function ask(question, { voice = false } = {}) {
    messages.children.length = 0;
    for (const list of Object.values(log)) list.length = 0;
    const from = performance.now();
    if (voice) {
      const mic = part(".psy-widget-mic");
      mic.click();
      microphone.fire("result", { resultIndex: 0, results: [Object.assign([{ transcript: question }], { isFinal: true })] });
      mic.click();
    } else {
      part("#psy-widget-question").value = question;
      part(".psy-widget-form").fire("submit");
    }
    const beforeNetwork = messages.children.length;
    for (let turn = 0; turn < 5000 && waiting(); turn += 1) await settle();
    shown = performance.now() - from;
    for (let turn = 0; turn < 3; turn += 1) await settle(); // дописанное позже под ответом о беде
    if (messages.children.length !== 2 || waiting()) throw new Error(`на «${question}» окно не ответило`);
    const [, reply] = messages.children;
    return {
      text: words(reply),
      // Первая фраза ответа: при опасности в ней 112.
      first: words(reply.children[0]),
      kind: reply.className.split(" ").at(-1),
      links: links(reply),
      beforeNetwork,
      picture: messages.children.map((node) => picture(node, place)),
      status: part(".psy-widget-voice-status").textContent,
      voiceButton: part(".psy-widget-voice-toggle").textContent,
      ...structuredClone(log),
    };
  }
  ask.root = root;
  ask.ms = () => shown;
  // Запись доиграла: всё, что прозвучало после последнего вопроса.
  ask.finishClip = async () => {
    audio.paused = true;
    audio.fire("ended");
    await settle();
    return structuredClone({ clips: log.clips, spoken: log.spoken });
  };
  ask.close = () => part(".psy-widget-close").click();
  ask.sounding = () => !audio.paused;
  ask.pressVoice = () => part(".psy-widget-voice-toggle").click();
  // Заявка из окна: поля — как их заполнил человек. Возвращает, что ушло и что он увидел.
  ask.book = async (fields) => {
    messages.children.length = 0;
    log.booked.length = 0;
    const form = part(".psy-widget-handoff");
    form.fields = { requestKind: "specialist", requestedTime: "вечером", clientName: "Анна", consent: "yes", ...fields };
    form.fire("submit");
    await settle();
    return { sent: structuredClone(log.booked), text: [form.querySelector(".psy-widget-handoff-status"), part(".psy-widget-handoff-status"), ...messages.children].map(words).filter(Boolean).join("\n") };
  };
  return ask;
}
