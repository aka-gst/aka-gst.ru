#!/usr/bin/env node
// Макет главной «Аркадный зал» (/preview/arkada/) — собирается из данных, руками не править.
// Шаблон и стили: design-preview/arkada/. Разметка автоматов: tools/arkada-html.mjs.
// Данные: data/projects.json + design-preview/site/catalog-additions.json (проекты),
// data/arkada-igry.json и data/arkada-rabota.json (порядок залов, кейсы), data/arkada-temy.json (неон, петля Мухи),
// data/arkada-art.json (арт автоматов: tools/arkada-art.mjs),
// data/site.json (соцсети). Выход: preview/arkada/. Пути к ассетам — от корня сайта, с ?v= по содержимому.
// Запуск: node tools/sobrat-arkadu.mjs              → макет /preview/arkada/
//         node tools/sobrat-arkadu.mjs --glavnaya  → главная aka-gst.ru: страница в корневой index.html,
//           стили и скрипты в arkada/, для поисковиков открыта, со счётчиком /pulse и превью для соцсетей
//           (слово Сергея 29.11 через Рта, кнопка «Новый сайт на главную» в чате сайта). Вызывает build.mjs последним шагом.
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { esc, podrobnee, avtomat, vRaboteTile, forma, zal, socseti } from './arkada-html.mjs';
import { trejler, oglavlenie } from './arkada-razdely.mjs';
import { безМата } from './bez-mata.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'design-preview', 'arkada');
const GLAVNAYA = process.argv.includes('--glavnaya');
const BAZA = GLAVNAYA ? '/arkada/' : '/preview/arkada/';
const out = GLAVNAYA ? path.join(root, 'arkada') : path.join(root, 'preview', 'arkada');
const readJSON = (rel) => JSON.parse(readFileSync(path.join(root, rel), 'utf8'));
const fail = (msg) => { throw new Error(`[sobrat-arkadu] ${msg}`); };

const projects = [
  ...readJSON('data/projects.json').projects,
  ...readJSON('design-preview/site/catalog-additions.json'),
];
const byId = (id) => projects.find((p) => p.id === id) || fail(`нет проекта ${id}`);

// Метка версии по содержимому (ассеты отдаются с кэшем на год). Нет файла — сборка падает.
const ver = (rel) => {
  const file = path.join(root, rel);
  if (!existsSync(file)) fail(`нет файла ${rel}`);
  return createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 10);
};
// Путь с «/» — файл на сайте вне репо (например, /muha/art/…, проверен curl): ставим как есть.
const asset = (rel) => (rel.startsWith('/') ? rel : `/${rel}?v=${ver(rel)}`);
const bezTochki = (s) => String(s ?? '').trim().replace(/(?<![.…])\.$/, '');
// Табличка — первое предложение описания целиком, без точки в конце. Не режем: если не влезет
// в табличку, arkada.js сперва уменьшит шрифт, потом уберёт табличку (останется название).
const pervaya = (s) => bezTochki(String(s ?? '').split(/(?<=[.!?])\s+(?=[А-ЯЁA-Z«])/)[0]);

// Петли: ролики в assets/clips, сопоставлены с id вручную (имена файлов ≠ id).
const PETLI = {
  'acid-uno': 'clip-acid.mp4', 'neon-lines': 'clip-lines.mp4', tetcolor: 'clip-tetcolor.mp4',
  'puzzle-quest': 'clip-puzzle-quest.mp4', 'odin-udar': 'clip-hotline-abakan.mp4',
  stealth: 'clip-stealth.mp4', technomagic: 'clip-technomagic.mp4',
  'photo-meta-editor': 'clip-photodata.mp4',
  'psy-ai-admin': 'clip-psy-admin.mp4',
};
const ZAPASNYE = ['#3cebff', '#ff2a8a', '#c6ff3d', '#ffb020', '#b47cff', '#3dffb0'];
const MARKIZA = { worm: 'Наотмашь', 'praktikum-testing': 'Практикум · тесты', 'ai-agent-service-lab': 'Практикум · LLM', 'local-agent-gateway': 'Agent Gateway', 'puzzle-quest': 'Матч Квест' };

// ── Неон и арт ──
const TEMY = readJSON('data/arkada-temy.json');
const neon = (id, i) => TEMY.neon[id] || ZAPASNYE[i % ZAPASNYE.length];
const gnezdo = (id) => TEMY.petli[id] || {};
for (const g of Object.values(TEMY.petli)) for (const f of [g.video || [], g.poster || []].flat()) ver(f); // путь в репо должен существовать
// Арт автомата: есть запись — автомат с артом, нет — запасной вид (петля в тёмной рамке)
const ART = readJSON('data/arkada-art.json').avtomaty;
for (const [id, a] of Object.entries(ART)) {
  if (a.ugly?.length !== 4 || !a.razmer || !Number.isFinite(a.vyv) || !a.shiriny?.length) fail(`арт ${id}: нет углов, размера, вывески или ширин`);
  for (const s of a.shiriny) for (const e of ['avif', 'webp']) ver(`${a.fayl}-${s}.${e}`);
  ver(a.maska);
}
// Пропорция рамки арта — одна на весь набор: стена ставит автоматы одной ширины на один пол
const AR_ART = Object.values(ART).map((a) => a.razmer[0] / a.razmer[1]);
if (AR_ART.length && Math.max(...AR_ART) - Math.min(...AR_ART) > 0.01) fail(`у арта разные пропорции рамки: ${AR_ART.map((r) => r.toFixed(3)).join(', ')} — перегнать с общей --ramka`);
const artAr = AR_ART.length ? (AR_ART.reduce((x, y) => x + y, 0) / AR_ART.length).toFixed(4) : '0.625';
// Петля оператора по имени (mp4 первым — H.264 надёжнее и легче декодируется; webm запасным): assets/clips/petlya-<id>.mp4|.webm и assets/shots/petlya-<id>.jpg (новая — без правки данных)
const IMYA = { 'qa-quest': 'quequest' };
const est = (rel) => existsSync(path.join(root, rel));
const petlyaOp = (id) => ['mp4', 'webm'].map((e) => `assets/clips/petlya-${IMYA[id] || id}.${e}`).filter(est);
const posterOp = (id) => [`assets/shots/petlya-${IMYA[id] || id}.jpg`].find(est);
const poster = (p) => {
  if (gnezdo(p.id).poster) return gnezdo(p.id).poster;
  if (posterOp(p.id)) return posterOp(p.id);
  if (p.id === 'qa-quest') return 'assets/shots/quequest-automation.jpg';
  if (p.shots?.[0]?.file) return `assets/shots/${p.shots[0].file}`;
  if (p.preview) return `assets/${p.preview}`;
  return null;
};
const video = (p) => {
  if (gnezdo(p.id).video?.length) return gnezdo(p.id).video;
  if (petlyaOp(p.id).length) return petlyaOp(p.id);
  return PETLI[p.id] ? `assets/clips/${PETLI[p.id]}` : null;
};
// Уменьшенный постер (360 px, ~8 КБ) — соседям фронтального автомата сразу, до петли. Нет — делаем ffmpeg.
const mini = (rel, w = 360) => {
  if (!rel || rel.startsWith('/')) return null;
  const m = `assets/shots/mini/${path.basename(rel).replace(/\.\w+$/, '')}-${w}.jpg`;
  if (!est(m)) {
    mkdirSync(path.join(root, 'assets/shots/mini'), { recursive: true });
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(root, rel), '-vf', `scale=${w}:-2`, '-q:v', w < 300 ? '8' : '7', '-frames:v', '1', path.join(root, m)]);
    console.log(`  мини-постер: ${m}`);
  }
  return m;
};
const glavnaya = (p) => {
  const l = p.links?.find((x) => ['play', 'demo', 'site', 'course', 'report'].includes(x.type)) || p.links?.[0];
  return l?.url || null;
};
const stroki = (p, extra = []) => {
  const rows = [];
  if (p.kicker) rows.push(`<p class="cab-kicker">${esc(bezTochki(p.kicker))}</p>`);
  const full = bezTochki(p.tagline);
  if (full && full !== pervaya(p.tagline)) rows.push(`<p>${esc(full)}</p>`);
  if (p.summary) rows.push(`<p>${esc(bezTochki(p.summary))}</p>`);
  if (p.role) rows.push(`<p><b>Роль</b> ${esc(bezTochki(p.role))}</p>`);
  if (p.stack?.length) rows.push(`<p><b>Стек</b> ${p.stack.map(esc).join(' · ')}</p>`);
  return [...rows, ...extra];
};

// ── Залы ──
const IGR = readJSON('data/arkada-igry.json');
const RAB = readJSON('data/arkada-rabota.json');
for (const [id, k] of Object.entries(RAB.keysy)) {
  if (!k.vyveska || !k.fraza) fail(`кейс ${id}: нужны vyveska и fraza`);
  if (k.poster) ver(k.poster);
  // кейс с тем же id, что в projects.json (Agent Gateway из docs/kejs), заменяет карточку, а не дублирует
  const j = projects.findIndex((p) => p.id === id);
  if (j >= 0) projects.splice(j, 1, { id, kind: 'keys', keys: k }); else projects.push({ id, kind: 'keys', keys: k });
}
const gotovye = projects.filter((p) => p.tracks?.includes('play') || p.id === 'beatdancer');
const igry = IGR.poryadok.map(byId);
for (const p of igry) if (p.pending) fail(`игра ${p.id} помечена «в работе», а стоит в порядке готовых`);
const igryVRabote = IGR.v_rabote.map(byId);
const rabota = RAB.poryadok.map(byId);
if (rabota.some((p) => p.kind === 'game')) fail('в «Работе» оказалась игра');
const rabotaVRabote = (RAB.v_rabote || []).map(byId);

// Таблички — слова Сергея из data/arkada-slova.json (выбор 28.11, побуквенно); нет записи — нет таблички
const SLOVA = readJSON('data/arkada-slova.json');
const tablichka = (id) => SLOVA.tablichki[id]?.tekst || '';
const frazaIgry = (p) => tablichka(p.id);
// Часть другой игры (слово Сергея 30.11: «Pythonio — часть QueQuest»): своей карточки нет, строка — его tagline как есть
const CHASTI = { 'qa-quest': ['pythonio'] };
const chasti = (id) => (CHASTI[id] || []).map(byId).map((c) => `<p><b>${esc(c.title)}</b> — ${esc(bezTochki(c.tagline))}</p>`);
const igraAvtomat = (p, i) => avtomat({
  asset, id: p.id, title: MARKIZA[p.id] || p.title, href: glavnaya(p), label: 'Играть', fraza: frazaIgry(p),
  poster: poster(p), posterMini: video(p) ? mini(poster(p)) : null, video: video(p), alt: p.shots?.[0]?.alt, art: ART[p.id], neon: neon(p.id, i), i, stil: TEMY.vyveska_stil?.[p.id], napis: TEMY.knopka_napis,
  metka: IGR.metki?.[p.id], more: podrobnee(stroki({ kicker: p.kicker, tagline: p.tagline }, chasti(p.id))),
});
const vRaboteAvtomat = (p, i) => avtomat({
  // строка «что за игра»: табличка Сергея, нет — первая фраза его tagline (слово Сергея 30.11: «не понял, где эти игры»)
  asset, id: p.id, title: p.title, fraza: tablichka(p.id) || (p.tagline || '').split(/(?<=\.)\s/)[0], poster: poster(p), art: ART[p.id],
  neon: neon(p.id, i), i, pending: true, hidden: true, offLabel: 'Скоро',
});
// «Работа» — трейлер: кейс за кейсом (Орион первым — порядок из arkada-rabota.json). Тексты кейсов побуквенно.
const TH = (id) => [`assets/shots/th/${id}.webp`].find(est) || null;
const rabotaKeys = (p, i, vRabote = false) => {
  if (p.keys) {
    const k = p.keys;
    // Плашка без кнопки (например, «у клиента») — с пояснением; пояснение — подпись интерфейса, не слова владельца
    return { id: p.id, title: k.vyveska, tag: k.fraza, href: k.knopka?.url, label: k.knopka?.label || '', plashka: k.plashka,
      poyasn: k.knopka ? '' : (k.poyasn ?? 'Закрытый проект: работает у заказчика, показать снаружи нельзя'), poster: k.poster, video: k.petlya && petlyaOp(p.id).length ? petlyaOp(p.id) : null, th: TH(p.id) || k.poster, neon: neon(p.id, i), more: podrobnee((k.podrobnee || []).map((t) => { const m = t.match(/^(Роль|Стек|Как попробовать): (.+)$/); return m ? `<p><b>${m[1]}</b> ${esc(m[2])}</p>` : `<p>${esc(t)}</p>`; })) };
  }
  const demo = p.links?.find((l) => l.type === 'demo' && l.url !== glavnaya(p));
  const extra = demo ? [`<p><a href="${esc(demo.url)}">${esc(demo.label || 'Демо')}</a></p>`] : [];
  return { id: p.id, title: MARKIZA[p.id] || p.title.split(' · ')[0], tag: tablichka(p.id), href: vRabote ? null : glavnaya(p), label: 'Открыть',
    plashka: 'в работе', poster: poster(p), video: vRabote ? null : video(p), th: TH(p.id) || poster(p), neon: neon(p.id, i), more: podrobnee(stroki(p, extra)) };
};

// В зал — только кейсы с кадром и фразой (кейс из arkada-rabota.json — по своей фразе); остальные ждут готовности
const rabotaVse = [...rabota.map((p, i) => rabotaKeys(p, i)), ...rabotaVRabote.map((p, k) => rabotaKeys(p, rabota.length + k, true))];
const rabotaVZale = rabotaVse.filter((k, i) => k.tag && (k.poster || [...rabota, ...rabotaVRabote][i].keys));
const rabotaZhdut = rabotaVse.filter((k) => !rabotaVZale.includes(k)).map((k) => `${k.id} (${k.poster ? '' : 'нет кадра '}${k.tag ? '' : 'нет фразы'})`.replace(' )', ')'));

// Муха: арт автомата и петля арены с мухами (гнездо muha в data/arkada-temy.json).
// Первый автомат дуги панорамы, стоит фронтально на первом экране.
const muhaArgs = {
  asset, id: 'muha', title: 'МУХА', href: '/muha/', label: 'Играть', art: ART.muha, neon: neon('muha', 0), stil: TEMY.vyveska_stil?.muha, napis: TEMY.knopka_napis,
  // На экране арена мух — табличка арены; общая фраза Мухи — первой строкой в «подробнее» (слова Сергея 28.11)
  fraza: tablichka('muha-arena'), more: podrobnee([`<p>${esc(tablichka('muha'))}</p>`]), poster: gnezdo('muha').poster, posterMini: mini(gnezdo('muha').poster), video: gnezdo('muha').video,
  alt: 'Арена мух: играет муха', metka: 'играет муха',
};

// ── «Рассказы» — оглавление: data/stories.json (названия побуквенно). Обложка — assets/covers/cv/<обложка>.webp
// (телефон — covers/th/<обложка>-th.webp), без своей — обложка сборника. Первая строка рассказа — только если
// в data она целая (кончается знаком конца фразы), обрезанную не показываем. Сборник, год, слова — факт из data.
const STORIES = readJSON('data/stories.json');
const KNIGA = { solyanochka: 'book-solyanochka', 'tri-iznutri': 'book-tri-iznutri', 'a-potom': 'book-a-potom' };
const slova = (n) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'слово' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'слова' : 'слов'}`;
const rasskazy = STORIES['сборники'].flatMap((c) => c.stories.map((s) => {
  const obl = s.cover ? s.cover.replace(/\.\w+$/, '') : KNIGA[c.id];
  const cv = `assets/covers/cv/${obl}.webp`; const th = `assets/covers/th/${obl}-th.webp`;
  ver(cv); ver(th);
  if (!est(`rasskazy/${s.slug}/index.html`)) fail(`нет страницы рассказа ${s.slug}`);
  const lead = String(s.lead || '').trim();
  return { slug: s.slug, title: s.title, href: `/rasskazy/${s.slug}/`, cv, th,
    lead: lead.length <= 100 && /[.!?…»"”]$/.test(lead) ? lead : '', desc: `«${c.title}», ${c.year} · ${slova(s.words)}` };
}));

// Фразы Сергея «ИИ: …» — бегущая строка под шапкой (arkada-frazy.js): из phrases.js живой главной, без мата
// (tools/bez-mata.mjs — те же фразы, что отсеивает живая витрина), побуквенно. Пишется рядом с макетом.
const frazyIst = readFileSync(path.join(root, 'phrases.js'), 'utf8');
const frazy = JSON.parse(frazyIst.slice(frazyIst.indexOf('['), frazyIst.lastIndexOf(']') + 1));
const { чистые, отсеяны } = безМата(frazy);
if (!чистые.length) fail('нет фраз для строки «ИИ:»');
mkdirSync(out, { recursive: true });
writeFileSync(path.join(out, 'arkada-frazy-data.js'), `window.arkadaFrazy = ${JSON.stringify(чистые)};\n`);
const vFrazy = createHash('sha256').update(readFileSync(path.join(out, 'arkada-frazy-data.js'))).digest('hex').slice(0, 10);

// «Подробнее» игр (Сергей 07.12): тексты — из паспортов (data/arkada-igry-podrobno.json), кадры — только с живой версии
// (assets/shots/podrobno/<id>-N.webp, нарезаны из петель не старше выкладки игры); нет записи — панель берёт текст подписи
const PODR_FAYL = path.join(root, 'data/arkada-igry-podrobno.json');
const PODR = existsSync(PODR_FAYL) ? (readJSON('data/arkada-igry-podrobno.json').igry || {}) : {};
const KADRY_DIR = path.join(root, 'assets/shots/podrobno');
const kadryIgry = (id) => (existsSync(KADRY_DIR) ? readdirSync(KADRY_DIR) : []).filter((f) => f.startsWith(`${id}-`) && /^.+-\d\.webp$/.test(f) && f.slice(id.length + 1).match(/^\d\.webp$/)).sort().map((f) => asset(`assets/shots/podrobno/${f}`));
const podrobno = {};
for (const id of ['muha', ...IGR.poryadok]) {
  const d = PODR[id] || {};
  podrobno[id] = { sut: d.sut || '', punkty: d.punkty || [], upravlenie: d.upravlenie || '', kadry: kadryIgry(id) };
}
writeFileSync(path.join(out, 'arkada-podrobno-data.js'), `window.arkadaPodrobno = ${JSON.stringify(podrobno)};\n`);
const vPodr = createHash('sha256').update(readFileSync(path.join(out, 'arkada-podrobno-data.js'))).digest('hex').slice(0, 10);

const html = readFileSync(path.join(src, 'index.html'), 'utf8');
const site = readJSON('data/site.json');
const files = ['arkada-shrifty.css', 'arkada.css', 'arkada-art.css', 'arkada-panorama.css', 'arkada-razdely.css', 'arkada.js', 'arkada-ekran.js', 'arkada-panorama.js', 'arkada-trejler.js', 'arkada-oglavlenie.js', 'arkada-zvuk.js', 'arkada-frazy.js', 'arkada-podrobnee.js'];
const v = (f) => `${BAZA}${f}?v=${ver(`design-preview/arkada/${f}`)}`;
const vstavki = {
  IGRY: zal('igry', [
    avtomat({ ...muhaArgs, eager: true }),
    ...igry.map(igraAvtomat),
    vRaboteTile(igryVRabote.length),
    ...igryVRabote.map((p, k) => vRaboteAvtomat(p, igry.length + k)),
  ], ` data-panorama style="--art-ar:${artAr}"`), // панорама с первого кадра: дальние автоматы не грузят арт до arkada-panorama.js
  RABOTA: trejler(asset, rabotaVZale),
  RASSKAZY: oglavlenie(asset, rasskazy, '/stories.html'),
  NAPISAT: zal('napisat', [forma(site.socials)]),
  ROL: esc(SLOVA.rol.tekst),
  SOCSETI: socseti(site.socials),
  CSS: v('arkada.css'), CSS_ART: v('arkada-art.css'), CSS_PANO: v('arkada-panorama.css'), CSS_RAZDELY: v('arkada-razdely.css'),
  JS_PANO: v('arkada-panorama.js'), JS_PODR: v('arkada-podrobnee.js'), JS_TREJLER: v('arkada-trejler.js'), JS_OGLAV: v('arkada-oglavlenie.js'),
  JS: v('arkada.js'), JS_EKRAN: v('arkada-ekran.js'), JS_ZVUK: v('arkada-zvuk.js'),
  MARK: asset('assets/mark-games.svg'),
  CSS_SHRIFTY: v('arkada-shrifty.css'),
  JS_FRAZY: v('arkada-frazy.js'), JS_FRAZY_DATA: `${BAZA}arkada-frazy-data.js?v=${vFrazy}`, JS_PODR_DATA: `${BAZA}arkada-podrobno-data.js?v=${vPodr}`,
};
let page = html;
for (const [k, val] of Object.entries(vstavki)) {
  const mark = `{{${k}}}`;
  if (!page.includes(mark)) fail(`в шаблоне нет ${mark}`);
  page = page.split(mark).join(val);
}
const ostalis = page.match(/\{\{[A-Z_]+\}\}/g);
if (ostalis) fail(`незаполненные места: ${ostalis.join(', ')}`);

mkdirSync(out, { recursive: true });
if (GLAVNAYA) {
  // Главная: открыть поисковикам, вписать канонический адрес, превью для соцсетей, счётчик (свод п.30)
  // и растровые значки старой главной (tests/favicon.test.mjs). Значки берём из только что собранного index.html.
  const staraya = readFileSync(path.join(root, 'index.html'), 'utf8');
  const icons = [...staraya.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*>/g)].map((m) => m[0]).filter((l) => !l.includes('favicon.svg') && !l.includes('mark-games'));
  if (!icons.some((l) => l.includes('favicon-32.png'))) fail('в собранной главной нет favicon-32.png — значки взять неоткуда');
  const robots = '<meta name="robots" content="noindex, nofollow">\n';
  if (page.split(robots).length !== 2) fail('в шаблоне ровно одна строка robots noindex — не нашлась');
  page = page.replace(robots, '');
  page = page.replace(/<link rel="icon" href="[^"]*mark-games[^"]*"[^>]*>\n?/, '');
  const title = page.match(/<title>([^<]*)<\/title>/)?.[1];
  const description = page.match(/<meta name="description" content="([^"]*)"/)?.[1];
  if (!title || !description) fail('нет <title> или description — превью собрать не из чего');
  if (page.includes('/pulse/script.js') || page.includes('og:title')) fail('счётчик или превью уже в шаблоне');
  const head = [
    '<link rel="canonical" href="https://aka-gst.ru/">',
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="aka-gst">',
    '<meta property="og:locale" content="ru_RU">',
    '<meta property="og:url" content="https://aka-gst.ru/">',
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
    '<meta property="og:image" content="https://aka-gst.ru/og.png">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:image" content="https://aka-gst.ru/og.png">',
    `<script defer src="/pulse/script.js" data-website-id="${esc(site.umamiId)}"></script>`,
    ...icons,
  ].join('\n');
  if ((page.match(/<\/head>/g) || []).length !== 1) fail('</head> должен быть ровно один');
  page = page.replace('</head>', `${head}\n</head>`);
  writeFileSync(path.join(root, 'index.html'), page);
} else {
  writeFileSync(path.join(out, 'index.html'), page);
}
for (const f of files) copyFileSync(path.join(src, f), path.join(out, f));

const vse = [...igry, ...rabota];
console.log(`arkada: ${igry.length} игр (+${igryVRabote.length} в работе), ${rabota.length} в «Работе» (+${rabotaVRabote.length} в работе), с артом: ${Object.keys(ART).join(', ')}`);
console.log(`  «Работа» ждут готовности: ${rabotaZhdut.join(', ') || '—'}`);
console.log(`  без петли: ${vse.filter((p) => !video(p) && !p.keys).map((p) => p.id).join(', ') || '—'}`);
console.log(`  без постера: ${vse.filter((p) => !(p.keys ? p.keys.poster : poster(p))).map((p) => p.id).join(', ') || '—'}`);
console.log(`  вне зала (не в порядке): ${gotovye.filter((p) => !p.pending && p.kind === 'game' && !IGR.poryadok.includes(p.id)).map((p) => p.id).join(', ') || '—'}`);
console.log(`  фразы: ${frazy.length}, без мата ${чистые.length}, отсеяно ${отсеяны.length}`);
