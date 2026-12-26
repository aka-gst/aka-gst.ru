// Проверка /ii/ и /41-chas/ в WebKit: клавиатура, без JavaScript, низкий экран, касание.
// node tools/istorii-safari-proverka.mjs ; PW=<путь к playwright-core/index.js>. Сервер свой, /pulse и внешнее закрыты.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pw = (await import(process.env.PW || 'playwright-core')).default;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  let file = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (file.startsWith(root) && fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const SITE = `http://127.0.0.1:${server.address().port}`;
const browser = await pw.webkit.launch();
let krasnyh = 0;

async function proverka(name, opts, url, fn) {
  const ctx = await browser.newContext(opts);
  await ctx.route((u) => u.pathname.startsWith('/pulse') || u.hostname !== '127.0.0.1', (r) => r.abort());
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  let ok = false, info;
  try { await page.goto(SITE + url); [ok, info] = await fn(page); } catch (e) { info = e.message.split('\n')[0]; }
  if (errs.length) ok = false;
  if (!ok) krasnyh++;
  console.log(ok ? 'ok  ' : 'КРАСНО', name, JSON.stringify(info), errs.join(' | '));
  await ctx.close();
}
const D = { viewport: { width: 1280, height: 800 } };
const fokus = (p) => p.evaluate(() => (document.activeElement === document.body ? 'BODY' : document.activeElement.id || document.activeElement.className));
const enter = async (p, sel) => { await p.focus(sel); await p.keyboard.press('Enter'); };

await proverka('фокус: слово, «Ещё задание»', D, '/ii/slovo/', async (p) => {
  await enter(p, '.pismo.tut .slovo'); await enter(p, '#eshche'); await p.waitForTimeout(200);
  const f = await fokus(p); return [f === 'slovo', f];
});
await proverka('фокус: память, последняя неделя', D, '/ii/pamyat/', async (p) => {
  for (let i = 0; i < 4; i++) { await enter(p, '#sled'); await p.waitForTimeout(150); }
  const f = await fokus(p); return [f === 'spros', f];
});
await proverka('фокус: голос, «Удалить все четыре»', D, '/ii/golos/', async (p) => {
  await p.evaluate(() => II.naShag([...document.querySelectorAll('.shag')].findIndex((s) => s.contains(document.getElementById('udalit')))));
  await enter(p, '#udalit'); await p.waitForTimeout(1300);
  const f = await fokus(p); return [f === 'udalit', f];
});
for (const s of ['chaynik', 'golos', 'gonka', 'iyul', 'muha', 'pamyat', 'slovo']) {
  await proverka(`без JavaScript: ${s}`, { viewport: { width: 390, height: 844 }, javaScriptEnabled: false }, `/ii/${s}/`, async (p) => {
    const r = await p.evaluate(() => ({
      mertvyh: [...document.querySelectorAll('button,input')].filter((e) => !e.closest('dialog') && e.checkVisibility({ visibilityProperty: true }) && getComputedStyle(e).pointerEvents !== 'none').length,
      slova: { slovo: /сайта, до неё/, golos: /Монеты/ }[document.documentElement.dataset.ist]?.test(document.querySelector('main').innerText) ?? true,
      istochniki: document.querySelector('#otkuda li')?.checkVisibility() === true,
    }));
    return [r.mertvyh === 0 && r.istochniki && r.slova, r];
  });
}
for (const [w, h] of [[640, 360], [667, 375], [640, 400]]) {
  await proverka(`график 41 часа виден ${w}×${h}`, { viewport: { width: w, height: h } }, '/41-chas/', async (p) => {
    const n = await p.evaluate(() => document.querySelector('.pole').getBoundingClientRect().height);
    return [n >= 100, n];
  });
}
await proverka('полоса: подсказка закрывается касанием мимо', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, '/41-chas/', async (p) => {
  await p.waitForTimeout(8000);
  const [x, y] = await p.evaluate(() => { const r = [...document.querySelectorAll('#pole .p')].at(-3).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const vid = () => p.evaluate(() => document.getElementById('pods').classList.contains('vid'));
  await p.touchscreen.tap(x, y); await p.waitForTimeout(300); const a = await vid();
  await p.touchscreen.tap(200, 80); await p.waitForTimeout(300); const b = await vid();
  return [a && !b, { otkryta: a, posleKasaniyaMimo: b }];
});
await proverka('полоса: подробности с клавиатуры', D, '/41-chas/', async (p) => {
  await p.waitForTimeout(500);
  await p.focus('#pole'); const est = await fokus(p); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight');
  const t = await p.evaluate(() => [document.getElementById('pods').textContent, [...document.querySelectorAll('#pole .p')][1].dataset.t]);
  await p.keyboard.press('Escape'); const zakryta = await p.evaluate(() => !document.getElementById('pods').classList.contains('vid'));
  return [est === 'pole' && t[0] === t[1] && zakryta, { fokus: est, tekst: t[0].slice(0, 30), zakryta }];
});

await browser.close(); server.close();
console.log(krasnyh ? `красных ${krasnyh}` : 'всё зелёное');
process.exit(krasnyh ? 1 : 0);
