#!/usr/bin/env node
// Макет главной «Аркадный зал» (/preview/arkada/) — собирается из данных, руками не править.
// Источник шаблона и темы: design-preview/arkada/{index.html,arkada.css,arkada.js}.
// Данные: data/projects.json + design-preview/site/catalog-additions.json, порядок и отбор —
// design-preview/site/content-policy.mjs (тот же, что у живых games.html и главной).
// Выход: preview/arkada/{index.html,arkada.css,arkada.js}. Пути к ассетам — от корня сайта.
// Запуск: node tools/sobrat-arkadu.mjs
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { selectProjects } from '../design-preview/site/content-policy.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'design-preview', 'arkada');
const out = path.join(root, 'preview', 'arkada');
const readJSON = (rel) => JSON.parse(readFileSync(path.join(root, rel), 'utf8'));
const fail = (msg) => { throw new Error(`[sobrat-arkadu] ${msg}`); };

const projects = [
  ...readJSON('data/projects.json').projects,
  ...readJSON('design-preview/site/catalog-additions.json'),
];
const byId = (id) => projects.find((p) => p.id === id) || fail(`нет проекта ${id}`);

// Метка версии по содержимому: ассеты отдаются с кэшем на год (как в build-content.mjs).
// Нет файла — падаем: битая ссылка на витрине хуже упавшей сборки (правило 7р).
const ver = (rel) => {
  const file = path.join(root, rel);
  if (!existsSync(file)) fail(`нет файла ${rel}`);
  return createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 10);
};
const asset = (rel) => `/${rel}?v=${ver(rel)}`;
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const bezTochki = (s) => String(s ?? '').trim().replace(/(?<![.…])\.$/, '');
// Табличка автомата — одна фраза: первое предложение описания, без точки в конце.
// Длинное первое предложение режем по двоеточию или тире — на табличке одна короткая фраза.
const odnaFraza = (s) => {
  const f = bezTochki(String(s ?? '').split(/(?<=[.!?])\s+(?=[А-ЯЁA-Z«])/)[0]);
  if (f.length <= 64) return f;
  const k = f.search(/:\s| — /);
  return k >= 22 ? f.slice(0, k) : f;
};

// Петли: 15 роликов в assets/clips, сопоставлены с id вручную (имена файлов ≠ id).
const PETLI = {
  'acid-uno': 'clip-acid.mp4', 'neon-lines': 'clip-lines.mp4', tetcolor: 'clip-tetcolor.mp4',
  'puzzle-quest': 'clip-puzzle-quest.mp4', 'odin-udar': 'clip-hotline-abakan.mp4',
  stealth: 'clip-stealth.mp4', technomagic: 'clip-technomagic.mp4',
  'qa-quest': 'clip-quequest-manual-to-ai.webm', 'photo-meta-editor': 'clip-photodata.mp4',
  'psy-ai-admin': 'clip-psy-admin.mp4', worm: 'clip-worm.mp4', 'coin-flip': 'clip-coin.mp4',
  knb: 'clip-stihii.mp4', 'neon-claw': 'clip-neon-claw.mp4',
};
// Неон автомата: четыре основных цвета разбора и производные.
const NEON = {
  muha: '#c6ff3d', 'acid-uno': '#c6ff3d', 'neon-lines': '#3cebff', tetcolor: '#ff2a8a',
  beatdancer: '#ff2a8a', 'qa-quest': '#3cebff', 'puzzle-quest': '#ffb020', 'odin-udar': '#ff4d6d',
  'sdvig-21': '#ffb020', 'echo-null': '#3cebff', stealth: '#7ad7ff', technomagic: '#b47cff',
  'psy-ai-admin': '#ff7ad9', 'photo-meta-editor': '#ffb020', ashennote: '#ff6b3d',
  'local-agent-gateway': '#3cebff', 'praktikum-testing': '#c6ff3d', 'ai-agent-service-lab': '#b47cff',
  'voki-toki': '#3dffb0', maketchik: '#ffd23d', 'dharma-ai': '#ffb020',
};
// Маркиза короче названия, где оно длиннее вывески.
const MARKIZA = { 'praktikum-testing': 'Практикум · тесты', 'ai-agent-service-lab': 'Практикум · LLM', 'local-agent-gateway': 'Agent Gateway' };
const ZAPASNYE = ['#3cebff', '#ff2a8a', '#c6ff3d', '#ffb020', '#b47cff', '#3dffb0'];
const neon = (id, i) => NEON[id] || ZAPASNYE[i % ZAPASNYE.length];

// Кадр-постер: shots[0] из данных (assets/shots/) или preview из дополнений (assets/).
const poster = (p) => {
  if (p.id === 'qa-quest') return 'assets/shots/quequest-automation.jpg';
  if (p.shots?.[0]?.file) return `assets/shots/${p.shots[0].file}`;
  if (p.preview) return `assets/${p.preview}`;
  return null;
};
const glavnaya = (p) => {
  const l = p.links?.find((x) => ['play', 'demo', 'site', 'course', 'report'].includes(x.type)) || p.links?.[0];
  return l?.url || null;
};
const vneshnyaya = (href) => /^https?:/.test(href);

const ekran = ({ title, poster: pst, petlya, alt, eager }) => {
  const img = pst
    ? `<img class="cab-poster" src="${asset(pst)}" alt="${esc(alt || `Кадр ${title}`)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`
    : `<span class="cab-blank" aria-hidden="true">${esc(title)}</span>`;
  const vid = petlya
    ? `<video class="cab-video" muted playsinline loop preload="none" data-src="${asset(`assets/clips/${petlya}`)}" aria-hidden="true"></video>`
    : '';
  return `<div class="cab-screen"><div class="cab-glass">${img}${vid}</div></div>`;
};

const panel = ({ href, label, title, pending }) => {
  const stick = '<span class="cab-stick" aria-hidden="true"><i></i></span><span class="cab-dots" aria-hidden="true"><i></i><i></i></span>';
  const btn = pending
    ? '<span class="cab-btn is-off">В работе</span>'
    : `<a class="cab-btn" href="${esc(href)}"${vneshnyaya(href) ? ' target="_blank" rel="noopener"' : ''} aria-label="${esc(label)}: ${esc(title)}">${esc(label)}</a>`;
  return `<div class="cab-panel">${stick}${btn}</div>`;
};

const podrobnee = (p, extra = '') => {
  const rows = [];
  if (p.kicker) rows.push(`<p class="cab-kicker">${esc(bezTochki(p.kicker))}</p>`);
  const full = bezTochki(p.tagline);
  if (full && full !== odnaFraza(p.tagline)) rows.push(`<p>${esc(full)}</p>`);
  if (p.summary) rows.push(`<p>${esc(bezTochki(p.summary))}</p>`);
  if (p.role) rows.push(`<p><b>Роль</b> ${esc(bezTochki(p.role))}</p>`);
  if (p.stack?.length) rows.push(`<p><b>Стек</b> ${p.stack.map(esc).join(' · ')}</p>`);
  if (extra) rows.push(extra);
  if (!rows.length) return '';
  return `<details class="cab-more"><summary>подробнее</summary><div class="cab-more-in">${rows.join('')}</div></details>`;
};

// Один автомат. size: '' | 'hero'. kind: 'game' | 'work' | 'pending'.
const avtomat = ({ id, title, href, label, fraza, p = {}, pst, petlya, kind, size = '', i = 0, more = '', alt }) => {
  const pending = kind === 'pending';
  return `
<article class="cab${size ? ` cab--${size}` : ''}${pending ? ' is-pending' : ''}" style="--neon:${neon(id, i)}" data-id="${esc(id)}">
  <div class="cab-marquee"><span>${esc(title)}</span></div>
  <div class="cab-body">
    ${ekran({ title, poster: pst, petlya: pending ? null : petlya, alt, eager: size === 'hero' })}
    ${panel({ href, label, title, pending })}
  </div>
  <p class="cab-plaque"><span>${esc(fraza)}</span></p>
  ${size === 'hero' ? '' : more}
  <div class="cab-door" aria-hidden="true"><i></i><i></i></div>
</article>`;
};

// ── Отбор: тот же порядок, что на живых страницах ─────────────────────
const igryVse = selectProjects(projects, 'games');
const igry = igryVse.filter((p) => !p.pending);
const vRabote = [byId('ai-router'), ...igryVse.filter((p) => p.pending)];
// «Работа»: kind != game, кроме QueQuest (он уже в зале игр). ANIGMA/Dharma — в конце, обычным автоматом.
const RABOTA = ['psy-ai-admin', 'photo-meta-editor', 'ashennote', 'local-agent-gateway',
  'praktikum-testing', 'ai-agent-service-lab', 'voki-toki', 'maketchik', 'dharma-ai'];
const rabota = RABOTA.map(byId);
if (rabota.some((p) => p.kind === 'game')) fail('в «Работе» оказалась игра');

const fraza = (p) => (p.id === 'qa-quest'
  ? bezTochki(readFileSync(path.join(root, 'data', 'fraza-quequest.txt'), 'utf8')) // посимвольно, правило 35а
  : odnaFraza(p.tagline));

const igraAvtomat = (p, i) => avtomat({
  id: p.id, title: p.id === 'puzzle-quest' ? 'Матч Квест' : p.title, href: glavnaya(p),
  label: 'Играть', fraza: fraza(p), p, pst: poster(p), petlya: PETLI[p.id], kind: 'game', i,
  alt: p.shots?.[0]?.alt, more: podrobnee({ kicker: p.kicker, tagline: p.tagline }),
});
const rabotaAvtomat = (p, i) => {
  const demo = p.links?.find((l) => l.type === 'demo' && l.url !== glavnaya(p));
  const extra = demo ? `<p><a href="${esc(demo.url)}">${esc(demo.label || 'Демо')}</a></p>` : '';
  return avtomat({
    id: p.id, title: MARKIZA[p.id] || p.title.split(' · ')[0], href: glavnaya(p), label: 'Открыть', fraza: odnaFraza(p.tagline),
    p, pst: poster(p), petlya: PETLI[p.id], kind: 'work', i, alt: p.shots?.[0]?.alt, more: podrobnee(p, extra),
  });
};
const vRaboteAvtomat = (p, i) => avtomat({
  id: p.id, title: p.title, href: null, label: '', fraza: odnaFraza(p.tagline), p, pst: poster(p),
  kind: 'pending', i,
});

// Муха — главный автомат. Своего ролика у /muha/ нет (проверено curl 27.11): петля Неон Линий,
// постер — кадр интерфейса Мухи (assets/muha-flybox.jpg).
const muha = avtomat({
  id: 'muha', title: 'МУХА', href: '/muha/', label: 'Играть', size: 'hero',
  fraza: 'ИИ-муха учится играть в Неон Линии против тебя', pst: 'assets/muha-flybox.jpg',
  petlya: 'clip-lines.mp4', kind: 'game', alt: 'Муха играет в Неон Линии: поле, счёт и ход обучения',
});

// Зал — горизонтальный ряд автоматов; залы переключаются вкладками (страница без длинной ленты).
// Какой зал виден — решает data-active у .stage (CSS), вкладки переключает arkada.js.
// Последний экран зала «Работа» — автомат «Написать»: форма связи. Отправку перехватывает arkada.js
// (fetch POST JSON на /api/contact/submit, как assets/app.js), данных в адресе нет.
const forma = `
<article class="cab cab--form" style="--neon:#ff2a8a" data-id="napisat">
  <div class="cab-marquee"><span>Написать</span></div>
  <form class="cab-form" action="/api/contact/submit" method="post" data-contact-form novalidate>
    <label>Имя<input name="name" maxlength="80" autocomplete="name" required></label>
    <label>Как ответить<input name="reply" maxlength="120" placeholder="Telegram, e-mail или другой способ" required></label>
    <label>Текст<textarea name="message" maxlength="2000" rows="4" required></textarea></label>
    <input class="cab-trap" name="company" tabindex="-1" aria-hidden="true" autocomplete="off">
    <button class="cab-btn" type="submit">Отправить</button>
    <p class="cab-consent">Отправляя, вы соглашаетесь, что я увижу имя и контакт, чтобы ответить</p>
    <p class="cab-status" data-contact-status role="status" aria-live="polite"></p>
  </form>
</article>`;
const zal = (id, items) => `<div class="hall" id="zal-${id}" role="tabpanel" aria-labelledby="tab-${id}" data-hall><div class="hall-track">${items.join('')}\n</div></div>`;
const html = readFileSync(path.join(src, 'index.html'), 'utf8');
const vstavki = {
  HERO: zal('muha', [muha]),
  IGRY: zal('igry', igry.map(igraAvtomat)),
  RABOTA: zal('rabota', [...rabota.map(rabotaAvtomat), forma]),
  VRABOTE: zal('vrabote', vRabote.map(vRaboteAvtomat)),
  IGRY_N: String(igry.length),
  RABOTA_N: String(rabota.length + 1),
  VRABOTE_N: String(vRabote.length),
  CSS: `/preview/arkada/arkada.css?v=${ver('design-preview/arkada/arkada.css')}`,
  JS: `/preview/arkada/arkada.js?v=${ver('design-preview/arkada/arkada.js')}`,
  PHRASES: asset('phrases.js'),
  MARK: asset('assets/mark-games.svg'),
  FONT_CYR: asset('fonts/Manrope-normal-cyrillic.woff2'),
};
let page = html;
for (const [k, v] of Object.entries(vstavki)) {
  const mark = `{{${k}}}`;
  if (!page.includes(mark)) fail(`в шаблоне нет ${mark}`);
  page = page.split(mark).join(v);
}
const ostalis = page.match(/\{\{[A-Z_]+\}\}/g);
if (ostalis) fail(`незаполненные места: ${ostalis.join(', ')}`);

mkdirSync(out, { recursive: true });
writeFileSync(path.join(out, 'index.html'), page);
for (const f of ['arkada.css', 'arkada.js']) copyFileSync(path.join(src, f), path.join(out, f));
const bezPetli = [...igry, ...rabota].filter((p) => !PETLI[p.id]).map((p) => p.id);
const bezPostera = [...igry, ...rabota, ...vRabote].filter((p) => !poster(p)).map((p) => p.id);
console.log(`arkada: ${igry.length} игр, ${rabota.length} в «Работе», ${vRabote.length} на полке «В работе»`);
console.log(`  без петли: ${bezPetli.join(', ') || '—'}`);
console.log(`  без постера: ${bezPostera.join(', ') || '—'}`);
console.log(`  петли не на витрине: ${Object.entries(PETLI).filter(([id]) => ![...igry, ...rabota].some((p) => p.id === id)).map(([, f]) => f).join(', ')}`);
