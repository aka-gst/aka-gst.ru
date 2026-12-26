// Главная в подаче PS5 — «Готово, выкладывай» Сергея 14.12.2026 (в чате сайта).
//
// Кандидат: design-preview/noch-pilot/igry-ps5.html (четыре вкладки: Сергей Гостов · Игры · Работа · Рассказы)
// и samoe-krutoe.html («Самое крутое», вход с вкладки «Игры»). Этот шаг делает из них боевые:
//  - index.html поверх «Аркадного зала» (тот собирается шагом раньше и остаётся в arkada/);
//  - /samoe-krutoe/index.html;
//  - медиа игр и моментов → /ps5-media/, /krutoe-media/ (только то, на что ссылается страница);
//  - кадры «Работы» и обложки рассказов НЕ копируются: они байт в байт лежат в assets/
//    (assets/shots, assets/clips, assets/covers) — ссылки переводятся туда;
//  - ссылки https://aka-gst.ru/x → /x, счётчик /pulse, превью для соцсетей, значки сайта.
// Откат — убрать вызов из build.mjs: снова поедет «Аркадный зал».
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, rmSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { forma, socseti } from './arkada-html.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'design-preview', 'noch-pilot');
const site = JSON.parse(readFileSync(path.join(root, 'data', 'site.json'), 'utf8'));
const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// Значки — у только что собранной главной зала (с версией по содержимому).
const zal = readFileSync(path.join(root, 'index.html'), 'utf8');
const icons = [...zal.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*>/g)].map((m) => m[0]).filter((l) => !l.includes('favicon.svg'));
if (!icons.some((l) => l.includes('favicon-32.png'))) throw new Error('ps5-glavnaya: в главной зала нет favicon-32.png — значки взять неоткуда');

// Замена ровно один раз (или ровно n): ноль или лишнее совпадение — стоп, а не тихий пропуск.
function zamena(html, file, from, to, n = 1) {
  const k = html.split(from).length - 1;
  if (k !== n) throw new Error(`ps5-glavnaya: ${file}: «${from.slice(0, 50)}» найдено ${k} раз, ждали ${n}`);
  return html.split(from).join(to);
}

function boevaya(html, file, urlPath, title) {
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  if (html.includes('(пилот)')) throw new Error(`ps5-glavnaya: ${file}: осталось «(пилот)»`);
  const description = html.match(/<meta name="description" content="([^"]*)"/)?.[1];
  if (!description) throw new Error(`ps5-glavnaya: ${file}: нет description`);
  if (html.includes('/pulse/script.js') || html.includes('og:title')) throw new Error(`ps5-glavnaya: ${file}: счётчик или превью уже есть`);
  const url = `https://aka-gst.ru${urlPath}`;
  const head = [
    `<link rel="canonical" href="${url}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="aka-gst">`,
    `<meta property="og:locale" content="ru_RU">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    `<meta property="og:image" content="https://aka-gst.ru/og.png">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:image" content="https://aka-gst.ru/og.png">`,
    `<script defer src="/pulse/script.js" data-website-id="${esc(site.umamiId)}"></script>`,
    ...icons,
  ].join('\n');
  if ((html.match(/<\/head>/g) || []).length !== 1) throw new Error(`ps5-glavnaya: ${file}: </head> должен быть ровно один`);
  html = html.replace('</head>', `${head}\n</head>`);
  // Счётчик: открытие плитки/момента — без данных о человеке (правило 30). Обёртка молча глохнет.
  html = html.replace('</body>', `<script>addEventListener('click',e=>{const a=e.target.closest('a[href^="/"]');if(!a)return;try{window.umami&&umami.track('otkryt',{kuda:a.getAttribute('href').split('/')[1]||'/',otkuda:'${urlPath}'})}catch(_){}},{capture:true});</script>\n</body>`);
  if (/https:\/\/aka-gst\.ru['/]/.test(html.replace(/content="https:\/\/aka-gst\.ru[^"]*"|href="https:\/\/aka-gst\.ru[^"]*" ?rel|<link rel="canonical" href="[^"]*">/g, ''))) throw new Error(`ps5-glavnaya: ${file}: осталась абсолютная ссылка на aka-gst.ru`);
  return html;
}

// --- главная
let g = readFileSync(path.join(src, 'igry-ps5.html'), 'utf8');
// Вкладка «Сергей Гостов»: тексты (obo-mne.js) и стили (obo-mne.css) лежат отдельно и вшиваются в страницу.
const vshit = (teg, file) => `<${teg}>\n${readFileSync(path.join(src, file), 'utf8')}</${teg}>`;
g = zamena(g, 'igry-ps5', '<link rel="stylesheet" href="obo-mne.css">', vshit('style', 'obo-mne.css'));
g = zamena(g, 'igry-ps5', '<script src="obo-mne.js"></script>', vshit('script', 'obo-mne.js'));
// Список игр — один на главную и «Все игры» (igry.js), вшивается в обе страницы.
const IGRY_JS = zamena(readFileSync(path.join(src, 'igry.js'), 'utf8'), 'igry.js', `const VM='vse-media/'`, `const VM='/vse-media/'`);
g = zamena(g, 'igry-ps5', '<script src="igry.js"></script>', `<script>\n${IGRY_JS}</script>`);
g = zamena(g, 'igry-ps5', `<a class="nav" href="https://aka-gst.ru/">← на сайт</a>\n`, '');
g = zamena(g, 'igry-ps5', `const A='https://aka-gst.ru', P='ps5-media/';`, `const A='', P='/ps5-media/';`);
g = zamena(g, 'igry-ps5', `u:'vse-igry.html'`, `u:'/vse-igry/'`);
g = zamena(g, 'igry-ps5', `const RIMG=r=>P+r.img;`, `const RIMG=r=>'/assets/shots/'+r.img.replace('rabota/','');`);
g = zamena(g, 'igry-ps5', `const RCLIP=v=>P+v;`, `const RCLIP=v=>'/assets/clips/'+v.replace('rabota/','');`);
g = zamena(g, 'igry-ps5', `const OBLK=k=>P+'rasskazy/book-'+k+'.jpg';`, `const OBLK=k=>'/assets/covers/book-'+k+'.jpg';`);
g = zamena(g, 'igry-ps5', `src="ps5-media/`, `src="/ps5-media/`);
g = zamena(g, 'igry-ps5', `href="samoe-krutoe.html"`, `href="/samoe-krutoe/"`);
// Связь: иконки и форма — те же, что в «Аркадном зале» (адреса из data/site.json); строка «ИИ: …» — его же скрипты.
g = zamena(g, 'igry-ps5', '<!-- socseti -->', socseti(site.socials));
g = zamena(g, 'igry-ps5', '<!-- forma -->', forma(site.socials).replace('<h2>Написать</h2>', '<h2>Обсудить проект</h2>'));
// Порядок важен: данные → отсев длинных (в самой странице) → показ; поэтому без defer.
g = zamena(g, 'igry-ps5', '<!-- frazy-data -->', '<script src="/arkada/arkada-frazy-data.js"></script>');
g = zamena(g, 'igry-ps5', '<!-- frazy -->', '<script src="/arkada/arkada-frazy.js"></script>');
// Роль под именем — побуквенно выбор Сергея (data/arkada-slova.json, правка 29.11); «AI-инженер» над ней — его слово 24.12.
const ROL = JSON.parse(readFileSync(path.join(root, 'data', 'arkada-slova.json'), 'utf8')).rol.tekst;
if (!g.includes(`<b>AI-инженер</b><span>${esc(ROL)}</span>`)) throw new Error(`ps5-glavnaya: роль на главной разошлась с data/arkada-slova.json: «${ROL}»`);
writeFileSync(path.join(root, 'index.html'), boevaya(g, 'index.html', '/', 'Сергей Гостов — Head of AI, AI-инженер, разработчик игр'));

// --- «Самое крутое»
let k = readFileSync(path.join(src, 'samoe-krutoe.html'), 'utf8');
k = zamena(k, 'samoe-krutoe', `<a class="nav" href="https://aka-gst.ru/">← на сайт</a>`, `<a class="nav" href="/">← на главную</a>`);
k = zamena(k, 'samoe-krutoe', `const A='https://aka-gst.ru', K='krutoe-media/';`, `const A='', K='/krutoe-media/';`);
mkdirSync(path.join(root, 'samoe-krutoe'), { recursive: true });
writeFileSync(path.join(root, 'samoe-krutoe', 'index.html'), boevaya(k, 'samoe-krutoe', '/samoe-krutoe/', 'Самое крутое — Сергей Гостов'));

// --- медиа: ровно то, на что ссылаются страницы (лишнее удаляется — не залёживается).
// Папку целиком не стираем: тесты запускают сборку параллельно, и стирание одной сборкой
// роняло копирование в другой (ENOENT, 15.12.2026).
// VOIDWING в списке нет (Сергей 24.12): игра сырая.
const IGRY = [...(g.match(/const RYAD=\[([^\]]*)\]/)?.[1] ?? '').matchAll(/'([a-z-]+)'/g)].map((m) => m[1]);
if (IGRY.length !== 13) throw new Error(`ps5-glavnaya: игр ${IGRY.length}, ждали 13`);
const ps5 = ['muha-avatar.png', 'komnata.webp', 'muha-fon.jpg'];
// Шарики и тетрис берут кадр из vse-media и петлю из assets/clips — своих копий в ps5-media нет.
for (const x of IGRY.filter((i) => !['neon-lines', 'tetcolor'].includes(i))) { ps5.push(`ik-${x}.jpg`); if (x !== 'muha') ps5.push(`${x}.mp4`, `${x}.jpg`); }
const MOM = [...k.matchAll(/\{v:K\+'([a-z]+)'/g)].map((m) => m[1]);
// Момент Мухи — ролик арены из assets/clips (прямой адрес), остальные пять лежат в krutoe-media.
if (MOM.length !== 5) throw new Error(`ps5-glavnaya: моментов ${MOM.length}, ждали 5`);
const krut = MOM.flatMap((x) => [`${x}.mp4`, `${x}.jpg`]);
for (const [dir, files] of [['ps5-media', ps5], ['krutoe-media', krut]]) {
  mkdirSync(path.join(root, dir), { recursive: true });
  for (const lishnee of readdirSync(path.join(root, dir)).filter((x) => !files.includes(x))) {
    rmSync(path.join(root, dir, lishnee), { recursive: true, force: true });
  }
  for (const f of files) {
    const from = path.join(src, dir, f);
    if (!existsSync(from)) throw new Error(`ps5-glavnaya: нет ${dir}/${f}`);
    copyFileSync(from, path.join(root, dir, f));
  }
}
// «Все игры» (Сергей 18.12: «должен открываться красивый список всех игр») — /vse-igry/ вместо старой /games.html.
{
  let v = readFileSync(path.join(src, 'vse-igry.html'), 'utf8');
  v = zamena(v, 'vse-igry', '<a class="nav" href="https://aka-gst.ru/">', '<a class="nav" href="/">');
  v = zamena(v, 'vse-igry', '<script src="igry.js"></script>', `<script>\n${IGRY_JS}</script>`);
  const VSE = [...IGRY_JS.matchAll(/\{k:'([a-z0-9-]+)',/g)].map((m) => `${m[1]}.webp`);
  if (VSE.length < 20) throw new Error(`ps5-glavnaya: vse-igry: игр ${VSE.length}`);
  for (const m of IGRY_JS.matchAll(/(KL\+'|'\/assets\/clips\/|'\/ps5-media\/)([a-z0-9-]+\.mp4)'/g)) {
    const f = m[1].includes('ps5') ? path.join(src, 'ps5-media', m[2]) : path.join(root, 'assets', 'clips', m[2]);
    if (!existsSync(f)) throw new Error(`ps5-glavnaya: igry.js: нет ролика ${m[2]}`);
  }
  mkdirSync(path.join(root, 'vse-igry'), { recursive: true });
  writeFileSync(path.join(root, 'vse-igry', 'index.html'), boevaya(v, 'vse-igry', '/vse-igry/', 'Все игры — Сергей Гостов'));
  mkdirSync(path.join(root, 'vse-media'), { recursive: true });
  for (const lishnee of readdirSync(path.join(root, 'vse-media')).filter((x) => !VSE.includes(x))) rmSync(path.join(root, 'vse-media', lishnee), { force: true });
  for (const f of VSE) copyFileSync(path.join(src, 'vse-media', f), path.join(root, 'vse-media', f));
}
// Кадры «Работы» и обложки — проверить, что те, на кого ведут ссылки, есть в assets/.
const RAB = JSON.parse(g.match(/const RABOTA=(\[.*?\]);/)[1]);
for (const r of RAB) {
  for (const p of [r.img && (r.img[0] === '/' ? r.img.slice(1) : `assets/shots/${r.img.replace('rabota/', '')}`), r.v && `assets/clips/${r.v.replace('rabota/', '')}`].filter(Boolean)) {
    if (!existsSync(path.join(root, p))) throw new Error(`ps5-glavnaya: «Работа» ${r.t}: нет ${p}`);
  }
}
// Вкладка «Сергей Гостов»: кадры и петли названы прямыми адресами /assets/… — каждый обязан лежать на диске.
const OBO_F = [...new Set([...g.matchAll(/'\/(assets\/[^'?]+\.[a-z0-9]+)'/g)].map((m) => m[1]))];
if (OBO_F.length < 10) throw new Error(`ps5-glavnaya: вкладка о нём: кадров ${OBO_F.length} — проверять нечего`);
for (const f of OBO_F) if (!existsSync(path.join(root, f))) throw new Error(`ps5-glavnaya: вкладка о нём: нет ${f}`);
const OBL = [...g.match(/const OBL=new Set\((\[[^\]]*\])\)/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
for (const o of OBL) if (!existsSync(path.join(root, 'assets', 'covers', `${o}.jpg`))) throw new Error(`ps5-glavnaya: нет обложки assets/covers/${o}.jpg`);
console.log(`Главная PS5: index.html, samoe-krutoe/ · ps5-media ${ps5.length} · krutoe-media ${krut.length} · работа ${RAB.length} · о нём ${OBO_F.length} · обложек ${OBL.length}`);
