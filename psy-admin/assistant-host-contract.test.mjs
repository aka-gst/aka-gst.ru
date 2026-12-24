import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { tmpdir } from "node:os";

const repoRoot = new URL("../", import.meta.url).pathname;
const voiceA = await readFile(new URL("./audio/voices/psyadmin-A.wav", import.meta.url));
assert.equal(voiceA.subarray(0, 4).toString("ascii"), "RIFF");
assert.ok(voiceA.length > 10_000, "Голос A должен быть настоящим WAV, а не пустой заглушкой");
const fixture = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body>
<script>
window.__audioStops = 0;
window.__speechStops = 0;
window.__spokenTexts = [];
window.__spokenVoices = [];
window.__handoffNetworkRequests = [];
window.__handoffResponseStatus = 201;
window.fetch = async (url, init = {}) => {
  if (!/\\/api\\/(events|ask)$/.test(String(url))) window.__handoffNetworkRequests.push({ url: String(url), method: init.method, body: init.body });
  if (String(url).endsWith("/booking/api/events")) return new Response("{}", { status: 200 });
  if (String(url).endsWith("/booking/api/ask")) {
    const { question } = JSON.parse(init.body);
    await new Promise((resolve) => setTimeout(resolve, window.__askDelays?.[question] || 0));
    if (question.includes("мероприятие")) return new Response(JSON.stringify({ kind: "fact", text: "Ближайшее — «Семинар-проба», очно.",
      sources: [{ url: "https://orion-center.ru/schedule", label: "Открыть расписание" }, { url: "/psy-admin/booking/?kind=seminar", label: "Оставить заявку" }],
      event: { title: "Семинар-проба", format: "очно" } }), { status: 200, headers: { "content-type": "application/json" } });
    if (question.startsWith("Вопрос")) return new Response(JSON.stringify({ kind: "fact", text: "Ответ на " + question }), { status: 200, headers: { "content-type": "application/json" } });
    const technicalJunk = "Ответ спокойно backspace backslash бэкспейс обратный слэш \\\\b " + String.fromCharCode(0, 8, 11, 31, 127) + " продолжим?";
    return new Response(JSON.stringify({ text: technicalJunk, kind: "route" }), { status: 200, headers: { "content-type": "application/json" } });
  }
  const status = window.__handoffResponseStatus;
  return new Response(JSON.stringify(status === 201
    ? { publicCode: "ORION-RECEIPT", status: "pending", message: "Администратор свяжется с вами." }
    : { error: "Сервис записи временно недоступен." }), { status, headers: { "content-type": "application/json" } });
};
class TestXHR { open() { window.__handoffNetworkRequests += 1; } send() {} }
window.XMLHttpRequest = TestXHR;
class TestAudio {
  constructor(src) { this.src = src; this.currentTime = 0; this.volume = 1; this.paused = true; }
  addEventListener() {}
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; window.__audioStops += 1; }
}
class TestAudioContext {
  constructor() { this.state = "running"; this.destination = {}; }
  createMediaElementSource() { return { connect: () => ({ connect() {} }) }; }
  createBiquadFilter() { return { type: "", frequency: {}, Q: {}, gain: {}, connect() {} }; }
  close() { return Promise.resolve(); }
  resume() { return Promise.resolve(); }
}
window.Audio = TestAudio;
window.AudioContext = TestAudioContext;
class TestRecognition {
  constructor() { this.listeners = new Map(); this.starts = 0; window.__testRecognition = this; }
  addEventListener(name, listener) { this.listeners.set(name, listener); }
  start() { this.starts += 1; }
  abort() { this.listeners.get("end")?.({}); }
  emit(name, event = {}) { this.listeners.get(name)?.(event); }
}
window.SpeechRecognition = TestRecognition;
class TestUtterance {
  constructor(text) { this.text = text; }
  addEventListener() {}
}
window.SpeechSynthesisUtterance = TestUtterance;
Object.defineProperty(window, "speechSynthesis", { configurable: true, value: {
  speaking: true,
  cancel() { window.__speechStops += 1; this.speaking = false; },
  getVoices() { return [{ name: "Yuri", lang: "ru-RU", voiceURI: "test-yuri" }, { name: "Milena", lang: "ru-RU", voiceURI: "test-milena" }]; },
  speak(utterance) { window.__spokenTexts.push(utterance.text); window.__spokenVoices.push(utterance.voice?.name || ""); },
} });
</script>
<script type="module" src="/psy-admin/psy-widget.js"></script></body></html>`;

const mime = { ".js": "text/javascript", ".css": "text/css", ".wav": "audio/wav", ".html": "text/html" };
const server = createServer(async (request, response) => {
  if (request.url === "/__assistant-host-test.html") {
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(fixture);
    return;
  }
  const pathname = normalize(decodeURIComponent((request.url || "/").split("?")[0])).replace(/^\.\.(\/|\\)/, "");
  try {
    const body = await readFile(join(repoRoot, pathname));
    response.writeHead(200, { "content-type": mime[extname(pathname)] || "application/octet-stream" });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end("not found");
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = server.address().port;
const portProbe = createServer();
await new Promise((resolve) => portProbe.listen(0, "127.0.0.1", resolve));
const debuggingPort = portProbe.address().port;
await new Promise((resolve) => portProbe.close(resolve));
const profile = await mkdtemp(join(tmpdir(), "psy-assistant-host-test-"));
const chrome = spawn(process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
  "--mute-audio", "--disable-audio-output",
  `--user-data-dir=${profile}`,
  // Имя сайта центра ведёт на этот Мак, всё остальное — в никуда: настоящий сайт проверка не трогает.
  "--host-resolver-rules=MAP orion-center.ru 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
  `--remote-debugging-port=${debuggingPort}`, `http://orion-center.ru:${port}/__assistant-host-test.html`,
], { stdio: "ignore" });

async function waitForTarget() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const targets = await fetch(`http://127.0.0.1:${debuggingPort}/json`).then((response) => response.json());
      const target = targets.find((item) => item.type === "page" && item.url.includes("__assistant-host-test"));
      if (target) return target.webSocketDebuggerUrl;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("Chrome DevTools target did not start");
}

const socket = new WebSocket(await waitForTarget());
await new Promise((resolve, reject) => {
  socket.addEventListener("open", resolve, { once: true });
  socket.addEventListener("error", reject, { once: true });
});
let commandId = 0;
const pending = new Map();
socket.addEventListener("message", ({ data }) => {
  const message = JSON.parse(data);
  if (!message.id || !pending.has(message.id)) return;
  const { resolve, reject } = pending.get(message.id);
  pending.delete(message.id);
  if (message.error) reject(new Error(message.error.message));
  else resolve(message.result);
});
function cdp(method, params = {}) {
  const id = ++commandId;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}
async function evaluate(expression) {
  const result = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
}

try {
  await cdp("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (await evaluate("Boolean(document.querySelector('[data-psy-widget]'))")) break;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  await evaluate("document.querySelector('.psy-widget-trigger').click()");
  const initial = await evaluate(`(() => {
    const root = document.querySelector('[data-psy-widget]');
    const launcher = root.querySelector('.psy-widget-trigger');
    const voiceButtons = [...root.querySelectorAll('[data-voice-preview]')];
    const voice = root.querySelector('.psy-widget-voice-toggle');
    return {
      marker: root.dataset.assistantHost,
      launcherText: launcher?.textContent.replace(/\\s+/g, ''),
      launcherLabel: launcher?.getAttribute('aria-label'),
      launcherCount: root.querySelectorAll('.psy-widget-trigger').length,
      launcherInsideActions: Boolean(root.querySelector('.psy-widget-actions .psy-widget-trigger, .psy-widget-handoff-area .psy-widget-trigger')),
      launcherTextVisible: getComputedStyle(launcher.querySelector('span:last-child')).display !== 'none',
      launcherWidth: launcher.getBoundingClientRect().width,
      launcherHeight: launcher.getBoundingClientRect().height,
      voiceLabels: voiceButtons.map((button) => button.textContent.trim()),
      voiceText: voice?.textContent.trim(),
      voiceVisible: Boolean(voice && voice.getBoundingClientRect().width && voice.getBoundingClientRect().height),
      text: root.textContent,
      labels: [...root.querySelectorAll('.psy-widget-handoff label')].map((label) => label.firstChild.textContent.trim()).filter(Boolean),
      timeOptions: [...root.querySelectorAll('[name="requestedTime"] option')].length,
    };
  })()`);
  assert.equal(initial.marker, "live");
  assert.equal(initial.launcherText, "✦Вампомочь?");
  assert.equal(initial.launcherLabel, "Вам помочь?");
  assert.equal(initial.launcherCount, 1);
  assert.equal(initial.launcherInsideActions, false);
  assert.equal(initial.launcherTextVisible, true);
  assert.ok(initial.launcherWidth >= 44 && initial.launcherWidth <= 160);
  assert.ok(initial.launcherHeight >= 44);
  assert.deepEqual(initial.voiceLabels, []);
  assert.equal(initial.voiceText, "Выключить голос", "голос включён с самого начала");
  assert.equal(initial.voiceVisible, true);
  assert.doesNotMatch(initial.text, /естественный голос|голос B|голос Б|голос C|голос В/i);
  for (const label of ["Что вас интересует?", "К какому психологу? Можно не выбирать", "Желаемые дата и время", "Ваше имя", "Комментарий", "Телефон, почта или Telegram"]) {
    assert.ok(initial.labels.includes(label), `в форме должна быть подпись «${label}»`);
  }
  assert.match(initial.text, /Я согласен передать указанный контакт администратору центра только для обработки этой заявки\./);
  assert.equal(initial.timeOptions, 0, "Желаемое время не должно изображать расписание слотами");
  assert.match(initial.text, /Для личных консультаций пока нет общего календаря свободных окон/);

  const toggled = await evaluate(`(() => {
    const root = document.querySelector('[data-psy-widget]');
    const mic = root.querySelector('.psy-widget-mic');
    const voice = root.querySelector('.psy-widget-voice-toggle');
    const before = mic.getBoundingClientRect();
    voice.click(); const off = voice.textContent;
    voice.click(); const on = voice.textContent;
    const after = mic.getBoundingClientRect();
    return { on, off, speechStops: window.__speechStops, sameGeometry: before.width === after.width && before.height === after.height && before.x === after.x };
  })()`);
  assert.deepEqual([toggled.on, toggled.off], ["Выключить голос", "Включить голос"]);
  assert.ok(toggled.speechStops >= 1);
  assert.equal(toggled.sameGeometry, true);

  const listeningGeometry = await evaluate(`(() => {
    const mic = document.querySelector('.psy-widget-mic');
    const before = mic.getBoundingClientRect();
    mic.click();
    const active = mic.getBoundingClientRect();
    mic.click();
    return { widthDelta: active.width - before.width, heightDelta: active.height - before.height, xDelta: active.x - before.x };
  })()`);
  assert.ok(Math.abs(listeningGeometry.widthDelta) < 0.01);
  assert.ok(Math.abs(listeningGeometry.heightDelta) < 0.01);
  assert.ok(Math.abs(listeningGeometry.xDelta) < 0.01);

  const spokenAnswer = await evaluate(`(async () => {
    const root = document.querySelector('[data-psy-widget]');
    const input = root.querySelector('#psy-widget-question');
    const submit = async (question) => {
      const before = root.querySelectorAll('.psy-widget-message.assistant').length;
      input.value = question;
      input.form.requestSubmit();
      for (let attempt = 0; attempt < 80 && (root.querySelectorAll('.psy-widget-message.assistant').length === before || root.querySelector('[data-waiting]')); attempt += 1) await new Promise((resolve) => setTimeout(resolve, 25));
      await new Promise((resolve) => setTimeout(resolve, 60));
    };
    await submit('Неподготовленный вопрос');
    const typed = [...window.__spokenTexts];
    root.querySelector('.psy-widget-voice-toggle').click();
    await submit('Ещё один неподготовленный вопрос');
    const muted = window.__spokenTexts.length - typed.length;
    root.querySelector('.psy-widget-voice-toggle').click();
    window.__handoffNetworkRequests = [];
    return { typed, muted, spoken: window.__spokenTexts.at(-1) || '', voice: window.__spokenVoices.at(-1) || '' };
  })()`);
  assert.deepEqual(spokenAnswer.typed, ["Ответ спокойно продолжим?"], "ответ звучит с первого вопроса, как на сайте");
  assert.equal(spokenAnswer.muted, 0, "кнопка выключила голос");
  assert.equal(spokenAnswer.spoken, "Ответ спокойно продолжим?");
  assert.doesNotMatch(spokenAnswer.spoken, /backspace|backslash|бэкспейс|обратный\s+слэш|escape|orion-center|\.com|\.ru|https?|[\\/\u0000-\u001f\u007f]/iu, "В объект озвучивания не должны попадать технические слова, controls или slash/backslash");
  assert.equal(spokenAnswer.voice, "", "Браузер должен сам выбрать голос; Milena нельзя назначать принудительно");

  const eventContinuity = await evaluate(`(async () => {
    const root = document.querySelector('[data-psy-widget]');
    const input = root.querySelector('#psy-widget-question');
    const submit = async (question) => {
      const before = root.querySelectorAll('.psy-widget-message.assistant').length;
      input.value = question;
      input.form.requestSubmit();
      for (let attempt = 0; attempt < 80 && (root.querySelectorAll('.psy-widget-message.assistant').length === before || root.querySelector('[data-waiting]')); attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      return [...root.querySelectorAll('.psy-widget-message.assistant')].at(-1);
    };
    const eventAnswer = await submit('Какое ближайшее мероприятие?');
    const links = [...eventAnswer.querySelectorAll('.psy-widget-links > a')];
    const sourceBox = links[0].getBoundingClientRect();
    const actionBox = links[1].getBoundingClientRect();
    const followUpBox = eventAnswer.querySelector('[data-supportive-followup]').getBoundingClientRect();
    eventAnswer.querySelector('[data-support-action="booking"]').click();
    const form = { kind: root.querySelector('[name="requestKind"]').value, subject: root.querySelector('[name="subject"]').value };
    root.querySelector('.psy-widget-handoff-toggle').click();
    window.__handoffNetworkRequests = [];
    return {
      eventText: eventAnswer.textContent,
      form,
      sourceActionGap: actionBox.top - sourceBox.bottom,
      actionFollowUpGap: followUpBox.top - actionBox.bottom,
    };
  })()`);
  assert.match(eventContinuity.eventText, /^Ближайшее — «Семинар-проба», очно\./, "ответ сервера идёт первым, без вступления окна");
  assert.deepEqual(eventContinuity.form, { kind: "seminar", subject: "Семинар-проба" }, "заявка открывается на названное событие");
  assert.ok(eventContinuity.sourceActionGap >= 12, `Ссылка и кнопка слиплись: ${eventContinuity.sourceActionGap}px`);
  assert.ok(eventContinuity.actionFollowUpGap >= 14, `Кнопка и вопрос слиплись: ${eventContinuity.actionFollowUpGap}px`);

  const slow = await evaluate(`(async () => {
    const root = document.querySelector('[data-psy-widget]');
    const input = root.querySelector('#psy-widget-question');
    const list = root.querySelector('.psy-widget-messages');
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const before = list.children.length;
    window.__askDelays = { 'Вопрос один': 900 };
    const seen = () => Number(getComputedStyle(list.querySelector('[data-waiting]')).opacity);
    input.value = 'Вопрос один'; input.form.requestSubmit();
    const inputAfterSend = input.value;
    await wait(60);
    const early = seen();
    await wait(600);
    const late = seen();
    input.value = 'Вопрос два'; input.form.requestSubmit();
    input.value = 'недописанное';
    for (let attempt = 0; attempt < 80 && list.querySelector('[data-waiting]'); attempt += 1) await wait(25);
    const draft = input.value; input.value = '';
    const spoken = window.__spokenTexts.at(-1);
    window.__handoffNetworkRequests = [];
    return { inputAfterSend, early, late, draft, spoken, order: [...list.children].slice(before).map((item) => (item.querySelector('p') || item).textContent) };
  })()`);
  assert.equal(slow.inputAfterSend, "", "поле свободно сразу после отправки");
  assert.ok(slow.early < 0.1, "быстрый ответ не должен мигать словами «Ищу ответ»");
  assert.ok(slow.late > 0.9, "после трети секунды видно, что помощник ищет ответ");
  assert.deepEqual(slow.order, ["Вопрос один", "Ответ на Вопрос один", "Вопрос два", "Ответ на Вопрос два"]);
  assert.equal(slow.draft, "недописанное", "пришедший ответ не стирает следующий вопрос");
  assert.equal(slow.spoken, "Ответ на Вопрос два", "опоздавший ответ не говорит поверх нового");
  if (process.env.PSY_WIDGET_EVENT_DESKTOP_SCREENSHOT) {
    const shot = await cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    await writeFile(process.env.PSY_WIDGET_EVENT_DESKTOP_SCREENSHOT, Buffer.from(shot.data, "base64"));
  }
  if (process.env.PSY_WIDGET_EVENT_MOBILE_SCREENSHOT) {
    await cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await new Promise((resolve) => setTimeout(resolve, 100));
    const shot = await cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    await writeFile(process.env.PSY_WIDGET_EVENT_MOBILE_SCREENSHOT, Buffer.from(shot.data, "base64"));
    await cdp("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  const secondTapVoiceInput = await evaluate(`(async () => {
    const root = document.querySelector('[data-psy-widget]');
    const mic = root.querySelector('.psy-widget-mic');
    const userCountBefore = root.querySelectorAll('.psy-widget-message.user').length;
    const speechResult = (text) => {
      const result = [{ transcript: text }];
      result.isFinal = true;
      return { resultIndex: 0, results: [result] };
    };
    mic.click();
    window.__testRecognition.emit('result', speechResult('Какие ближайшие'));
    window.__testRecognition.emit('end');
    await new Promise((resolve) => setTimeout(resolve, 160));
    window.__testRecognition.emit('result', speechResult('мероприятия'));
    const beforeSecondTap = root.querySelectorAll('.psy-widget-message.user').length;
    mic.click();
    for (let attempt = 0; attempt < 40 && root.querySelectorAll('.psy-widget-message.user').length === beforeSecondTap; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    const users = [...root.querySelectorAll('.psy-widget-message.user')];
    return {
      noEarlySubmit: beforeSecondTap === userCountBefore,
      submittedCount: users.length - userCountBefore,
      submittedText: users.at(-1)?.textContent || '',
      recognitionStarts: window.__testRecognition.starts,
    };
  })()`);
  assert.equal(secondTapVoiceInput.noEarlySubmit, true, "Пауза распознавания не должна отправлять вопрос");
  assert.equal(secondTapVoiceInput.submittedCount, 1, "Второе нажатие должно отправить вопрос ровно один раз");
  assert.equal(secondTapVoiceInput.submittedText, "Какие ближайшие мероприятия");
  assert.ok(secondTapVoiceInput.recognitionStarts >= 2, "Распознавание должно продолжаться после внутренней паузы браузера");

  const handoff = await evaluate(`(async () => {
    const root = document.querySelector('[data-psy-widget]');
    root.querySelector('.psy-widget-handoff-toggle').click();
    root.querySelector('[name="requestKind"]').value = "specialist";
    root.querySelector('[name="subject"]').value = "Не знаю — администратор поможет подобрать";
    root.querySelector('[name="requestedTime"]').value = "будни после 18:00";
    root.querySelector('[name="clientName"]').value = "Анна";
    root.querySelector('[name="comment"]').value = "Первая консультация";
    root.querySelector('[name="contact"]').value = "+7 900 000-00-00";
    root.querySelector('[name="consent"]').checked = true;
    root.querySelector('.psy-widget-handoff').requestSubmit();
    for (let attempt = 0; attempt < 40 && !root.querySelector('.psy-widget-message.success'); attempt += 1) await new Promise((resolve) => setTimeout(resolve, 25));
    return { receipt: root.querySelector('.psy-widget-message.success')?.textContent || '', formHidden: root.querySelector('.psy-widget-handoff').hidden, status: root.querySelector('.psy-widget-handoff-status').textContent, inbox: window.__psyAdminTestInbox, networkRequests: window.__handoffNetworkRequests };
  })()`);
  assert.match(handoff.receipt, /Заявка отправлена/);
  assert.match(handoff.receipt, /ORION-RECEIPT/);
  assert.equal(handoff.formHidden, true);
  assert.equal(handoff.status, "", "открывший форму снова не видит «Отправляем…» от прошлой заявки");
  assert.equal(handoff.inbox, undefined);
  assert.equal(handoff.networkRequests.length, 1);
  assert.equal(handoff.networkRequests[0].method, "POST");
  assert.match(handoff.networkRequests[0].url, /\/psy-admin\/booking\/api\/requests$/);
  assert.deepEqual(JSON.parse(handoff.networkRequests[0].body), {
    kind: "specialist",
    subject: "Не знаю — администратор поможет подобрать",
    requestedDateTime: "будни после 18:00",
    clientName: "Анна",
    details: "Первая консультация",
    contact: "+7 900 000-00-00",
    consent: true,
  });

  const rejectedHandoff = await evaluate(`(async () => {
    const root = document.querySelector('[data-psy-widget]');
    window.__handoffResponseStatus = 503;
    root.querySelector('.psy-widget-handoff-toggle').click();
    root.querySelector('[name="subject"]').value = "Смирнова Юлия Сергеевна";
    root.querySelector('[name="requestedTime"]').value = "завтра утром";
    root.querySelector('[name="clientName"]').value = "Анна";
    root.querySelector('[name="contact"]').value = "client@example.test";
    root.querySelector('[name="consent"]').checked = true;
    root.querySelector('.psy-widget-handoff').requestSubmit();
    for (let attempt = 0; attempt < 40 && !root.querySelector('.psy-widget-handoff-status').textContent.includes('недоступен'); attempt += 1) await new Promise((resolve) => setTimeout(resolve, 25));
    return { receipt: root.querySelector('.psy-widget-handoff-status').textContent, specialist: root.querySelector('[name="subject"]').value, networkCount: window.__handoffNetworkRequests.length };
  })()`);
  assert.match(rejectedHandoff.receipt, /временно недоступен/i);
  assert.equal(rejectedHandoff.specialist, "Смирнова Юлия Сергеевна");
  assert.equal(rejectedHandoff.networkCount, 2);

  const stickyVoice = await evaluate(`(() => {
    const panel = document.querySelector('.psy-widget-panel');
    panel.scrollTop = panel.scrollHeight;
    const panelBox = panel.getBoundingClientRect();
    const voiceBox = document.querySelector('.psy-widget-voice-toggle').getBoundingClientRect();
    return voiceBox.top >= panelBox.top && voiceBox.bottom <= panelBox.bottom;
  })()`);
  assert.equal(stickyVoice, true, "кнопка голоса остаётся видимой после прокрутки панели");

  if (process.env.PSY_WIDGET_SCREENSHOT) {
    const shot = await cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    await writeFile(process.env.PSY_WIDGET_SCREENSHOT, Buffer.from(shot.data, "base64"));
  }

  await cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  const mobile = await evaluate(`(() => {
    const root = document.querySelector('[data-psy-widget]');
    const voice = root.querySelector('.psy-widget-voice-toggle').getBoundingClientRect();
    const mic = root.querySelector('.psy-widget-mic').getBoundingClientRect();
    const launcher = root.querySelector('.psy-widget-trigger');
    return {
      overflow: document.documentElement.scrollWidth - innerWidth,
      voiceWidth: voice.width,
      voiceHeight: voice.height,
      micWidth: mic.width,
      micHeight: mic.height,
      launcherWidth: launcher.getBoundingClientRect().width,
      launcherHeight: launcher.getBoundingClientRect().height,
      launcherTextVisible: getComputedStyle(launcher.querySelector('span:last-child')).display !== 'none',
    };
  })()`);
  assert.ok(mobile.overflow <= 1);
  assert.ok(mobile.voiceWidth >= 44 && mobile.voiceHeight >= 44);
  assert.ok(mobile.micWidth >= 44 && mobile.micHeight >= 44);
  assert.ok(mobile.launcherWidth >= 44 && mobile.launcherWidth <= 160);
  assert.ok(mobile.launcherHeight >= 44);
  assert.equal(mobile.launcherTextVisible, false, "на телефоне кнопка — один значок, подпись остаётся в aria-label: так на живом сайте с 29.09.2026");
  console.log("psy-admin assistant host contract: passed desktop and 390px mobile");
} finally {
  socket.close();
  chrome.kill("SIGTERM");
  server.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
}
