// Разметка автоматов макета /preview/arkada/ (вызывает tools/sobrat-arkadu.mjs).
// Автомат с артом (data/arkada-art.json) или запасной вид — петля в тёмной рамке; цвет неона — data/arkada-temy.json.
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const vneshnyaya = (href) => /^https?:/.test(href || '');

// Экран: петля (video autoplay muted loop playsinline preload=none; src и poster ставит arkada.js,
// когда автомат виден; при «меньше движения» и экономии трафика — только постер), без петли — кадр.
// cls="cab-nat" — слой натягивается на 4 угла дыры экрана арта (arkada-ekran.js), иначе — заполняет рамку.
const ekran = ({ asset, title, poster, posterMini, video, alt, eager, cls }) => {
  if (video) {
    // первый экран (Муха): постер и подложка — уменьшенные, полный — при «меньше движения» (data-poster)
    const p = (poster ? (eager ? ` poster="${asset(posterMini || poster)}" data-poster="${asset(poster)}"` : ` data-poster="${asset(poster)}"`) : '')
      + (posterMini && !eager ? ` data-poster-mini="${asset(posterMini)}"` : ''); // уменьшенный — соседям в панораме сразу
    // Несколько файлов (webm первым) — <source>; адреса в data-src, их ставит arkada.js по видимости
    const many = Array.isArray(video);
    const srcs = many ? video.map((f) => `<source data-src="${asset(f)}" type="video/${f.endsWith('.webm') ? 'webm' : 'mp4'}">`).join('') : '';
    // Первый экран (Муха): под роликом картинка-подложка — экран не чёрный до старта ролика (Safari рисует постер поздно)
    const podl = eager && poster ? `<img class="cab-poster ${cls}" src="${asset(posterMini || poster)}" alt="" fetchpriority="high" decoding="async" draggable="false">` : '';
    return `${podl}<video class="cab-video ${cls}" autoplay muted loop playsinline preload="none"${p}${podl ? ' data-podlozhka' : ''} data-src="${many ? 'sources' : asset(video)}" aria-label="${esc(alt || `Петля ${title}`)}">${srcs}</video>`;
  }
  if (poster) return `<img class="cab-poster ${cls}" src="${asset(poster)}" alt="${esc(alt || `Кадр ${title}`)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" draggable="false">`;
  return `<span class="cab-blank" aria-hidden="true">${esc(title)}</span>`;
};

export const podrobnee = (rows) => (rows.length
  ? `<details class="cab-more"><summary>подробнее</summary><div class="cab-more-in">${rows.join('')}</div></details>`
  : '');

// Автомат. Вся картинка (арт или рамка) — одна ссылка на игру; без ссылки — плашка вместо кнопки.
// art — запись из data/arkada-art.json: арт поверх, петля под ним в дыре экрана (маска + натяжка по углам),
// вывеска и кнопка — кодом. Без арта — запасной вид: петля в тёмной рамке, вывеска неоном.
export const avtomat = ({ asset, id, title, href, label, fraza, poster, posterMini, video, alt, art, neon, stil = 'puls', napis = 'znachok',
  i = 0, more = '', pending = false, offLabel = 'В работе', metka = '', eager = false, extraClass = '', hidden = false }) => {
  const link = href && !pending;
  const btn = link ? `<span class="cab-btn">${esc(label)}</span>` : `<span class="cab-btn is-off">${esc(offLabel)}</span>`;
  const vyv = (style = '') => `<span class="cab-vyv${String(title).length > 11 ? ' is-long' : ''}"${style}>${esc(title)}</span>`;
  // Пометка-факт («играет муха», «нужна камера»): у арта с вывеской — в полосе между низом вывески и верхом
  // экрана (по 4 углам, натягивает arkada-ekran.js), на экран не ложится; у рамки — в углу кадра
  let tag = metka ? `<b class="cab-metka">${esc(metka)}</b>` : '';
  if (metka && art?.vyveska_ugly) {
    const vu = art.vyveska_ugly; const eu = art.ugly; const otst = 4;
    const pol = [[vu[3][0], vu[3][1] + otst], [vu[2][0], vu[2][1] + otst], [eu[1][0], eu[1][1] - otst], [eu[0][0], eu[0][1] - otst]];
    const zw = Math.round(120 * Math.hypot(pol[1][0] - pol[0][0], pol[1][1] - pol[0][1]) / Math.hypot(pol[3][0] - pol[0][0], pol[3][1] - pol[0][1]));
    tag = `<span class="cab-vyv-zona kn-metka" data-ugly-vyv="${esc(JSON.stringify(pol))}" style="width:${zw}px" aria-hidden="true"><span class="cab-vyv-tekst">${esc(metka)}</span></span>`;
  }
  const v = pending ? null : video;
  let top;
  if (art) {
    const [w, h] = art.razmer;
    const set = (ext) => art.shiriny.map((s) => `${asset(`${art.fayl}-${s}.${ext}`)} ${s}w`).join(', ');
    const sizes = '(min-width: 900px) 360px, 80vw';
    const load = eager ? 'fetchpriority="high"' : 'loading="lazy"';
    const maska = asset(art.maska);
    // Петля видна только в стекле экрана: маска дыры местами шире рамки (замер 30.11: 22 из 23 корпусов, до 7%) —
    // поверх маски обрез по 4 углам экрана корпуса (ugly), в % полного арта (.cab-ekran — во весь арт)
    const ramka = `polygon(${art.ugly.map(([x, y]) => `${((x / w) * 100).toFixed(2)}% ${((y / h) * 100).toFixed(2)}%`).join(',')})`;
    // Кнопка не закрывает экран: экран низко (U, стол, Г) — кнопка над ним, иначе — у низа корпуса
    const ys = art.ugly.map((q) => q[1]);
    const knopka = Math.max(...ys) / h > 0.8 ? ` style="top:calc(${((Math.min(...ys) / h) * 100).toFixed(2)}% / var(--srez));bottom:auto;transform:translate(-50%,calc(-100% - 10px))"` : '';
    let btnArt = btn.replace('<span class="cab-btn', `<span${knopka} class="cab-btn`);
    const pct = ([x, y]) => `left:${((x / w) * 100).toFixed(2)}%;top:calc(${((y / h) * 100).toFixed(2)}% / var(--srez))`; // блики нарисованных кнопок; top — от полной высоты арта (низ срезан, --srez)
    // Кнопка «ИГРАТЬ» — частью арта (колпачок, кольцо и табличка нарисованы в основном арте оператора).
    // Сверху — слои колпачка в квадрате box: обычный (по его альфе — свечение при наведении) и «нажато»
    // (показывается при нажатии в круге кнопки, arkada-ekran.js); надпись — на табличке по её 4 углам.
    btnArt = '';
    if (art.knopka?.sloi && link) {
      const kn = art.knopka; const [bx, by, bs] = kn.box;
      const lazy = eager ? '' : ' loading="lazy"';
      const box = `left:${((bx / w) * 100).toFixed(2)}%;top:calc(${((by / h) * 100).toFixed(2)}% / var(--srez));width:${((bs / w) * 100).toFixed(2)}%`;
      btnArt = `<span class="cab-knopka-sloi" style="${box}" data-c="${esc(JSON.stringify([kn.c, kn.r]))}" aria-hidden="true"><img class="kn-obych" src="${asset(kn.sloi)}" alt=""${lazy} decoding="async" draggable="false"><img class="kn-nazhato" src="${asset(kn.nazhato)}" alt="" loading="lazy" decoding="async" draggable="false"></span>`;
      const zona = (u, cls, tekst, krug = '') => {
        const zw = Math.round(120 * Math.hypot(u[1][0] - u[0][0], u[1][1] - u[0][1]) / Math.hypot(u[3][0] - u[0][0], u[3][1] - u[0][1]));
        return `<span class="cab-vyv-zona ${cls}" data-ugly-vyv="${esc(JSON.stringify(u))}"${krug ? ` data-krug="${krug}"` : ''} style="width:${zw}px" aria-hidden="true"><span class="cab-vyv-tekst">${esc(tekst)}</span></span>`;
      };
      const [[kx, ky], kr] = [kn.c, kn.r];
      const kv = (pw, ph) => [[kx - pw * kr, ky - ph * kr], [kx + pw * kr, ky - ph * kr], [kx + pw * kr, ky + ph * kr], [kx - pw * kr, ky + ph * kr]];
      if (napis === 'kolpachok') {
        // «ИГРАТЬ» на колпачке (прямоугольник 1,86 r × 0,72 r, вписанный в круг), на шильдике — название игры
        btnArt += zona(kv(0.93, 0.36), `kn-kolpachok ${kn.yarkost > 0.179 ? 'is-svetlyy' : 'is-temnyy'}`, label, '1.86,0.72'); // цвет букв — тот, что контрастнее к колпачку (порог WCAG 0,179)
        if (kn.tablichka_ugly) btnArt += zona(kn.tablichka_ugly, 'kn-nadpis', title);
      } else {
        // буквы на колпачке мельче 12 px — на колпачке значок ▶ (квадрат 1,2 r, вписан в лицо), «ИГРАТЬ» — на шильдике
        btnArt += zona(kv(0.6, 0.6), 'kn-kolpachok kn-znachok', '', '1.2,1.2').replace('<span class="cab-vyv-tekst"></span>', '<span class="cab-vyv-tekst"><svg viewBox="0 0 100 110" width="100" height="110"><path d="M8 4 L96 55 L8 106 Z"/></svg></span>');
        if (kn.tablichka_ugly) btnArt += zona(kn.tablichka_ugly, 'kn-nadpis is-igrat', label);
      }

    }
    if (art.knopki_art) {
      btnArt += art.knopki_art.map((q, n) => `<span class="cab-blik${n === 0 ? ' is-dzhoy' : ''}" style="${pct(q)};--n:${n}" aria-hidden="true"></span>`).join('');
    }
    // Название — в зоне вывески арта по её 4 углам (натягивает arkada-ekran.js), свой характер у игры.
    // Слой высотой 120 px, ширина — по пропорции зоны (узкая вывеска не растягивается): длина верха / высота слева
    const vu = art.vyveska_ugly;
    const vyvW = vu ? Math.round(120 * Math.hypot(vu[1][0] - vu[0][0], vu[1][1] - vu[0][1]) / Math.hypot(vu[3][0] - vu[0][0], vu[3][1] - vu[0][1])) : 600;
    const vyvHtml = art.vyveska_ugly
      ? `<span class="cab-vyv-zona vyv--${stil}" data-ugly-vyv="${esc(JSON.stringify(art.vyveska_ugly))}" style="width:${vyvW}px" aria-hidden="true"><span class="cab-vyv-tekst">${esc(title)}</span></span>`
      : vyv(` style="top:calc(${((art.vyv / h) * 100).toFixed(2)}% / var(--srez));--len:${Math.min(9, Math.max(4, [...String(title)].length))}"`);
    top = `
    <div class="cab-art" data-ugly="${esc(JSON.stringify(art.ugly))}" data-w="${w}" data-rast="${art.rastyazhka}">
      <div class="cab-ekran" style="-webkit-mask-image:url(${maska});mask-image:url(${maska});clip-path:${ramka}">${ekran({ asset, title, poster, posterMini, video: v, alt, eager, cls: 'cab-nat' })}</div>
      <picture><source type="image/avif" srcset="${set('avif')}" sizes="${sizes}"><img class="cab-ramka" src="${asset(`${art.fayl}-${art.shiriny[art.shiriny.length - 1]}.webp`)}" srcset="${set('webp')}" sizes="${sizes}" width="${w}" height="${h}" alt="" ${load} decoding="async" draggable="false"></picture>
      ${vyvHtml}${tag}${btnArt}
    </div>`;
  } else {
    top = `
    <div class="cab-kadr">${vyv()}
      <div class="cab-ekran">${ekran({ asset, title, poster, posterMini, video: v, alt, eager, cls: '' })}${tag}</div>
      ${btn}
    </div>`;
  }
  const wrap = link
    ? `<a class="cab-top" href="${esc(href)}"${vneshnyaya(href) ? ' target="_blank" rel="noopener"' : ''} aria-label="${esc(label)}: ${esc(title)}">${top}</a>`
    : `<div class="cab-top">${top}</div>`;
  const cls = ['cab', art ? 'cab--art' : 'cab--ramka', extraClass, pending ? 'is-pending' : ''].filter(Boolean).join(' ');
  return `
<article class="${cls}" style="--neon:${neon};--d:${(i % 5) * 0.17}s" data-id="${esc(id)}"${hidden ? ' hidden' : ''}>${wrap}
  ${fraza ? `<p class="cab-plaque"><span>${esc(fraza)}</span></p>` : ''}
  ${more}
</article>`;
};

// Строка-раскрытие в конце зала: «ещё N в работе»; автоматы за ней скрыты до нажатия.
// «ещё N в работе» — кнопка; в панораме — маленькая ссылка под стеной, в плоской ленте — плитка в конце ряда.
// Текст — первым узлом кнопки (его меняют arkada.js и панорама).
export const vRaboteTile = (n) => `
<div class="cab-tile" data-tile><button class="vrabote-btn" type="button" aria-expanded="false" data-vrabote>ещё ${n} в работе <b aria-hidden="true">›</b></button></div>`;

// «Написать» — форма связи (светлая панель по «Оглавлению» Fable); открывается кнопкой «Написать» в шапке.
// Отправку перехватывает arkada.js: fetch POST JSON на /api/contact/submit, данных в адресе нет.
// Подписи интерфейса — свои; Telegram, GitHub и X — из data/site.json.
export const forma = (socials) => {
  const ssylki = ['telegram', 'github', 'x'].map((id) => socials.find((x) => x.id === id && x.enabled))
    .filter(Boolean).map((s) => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.id === 'x' ? 'Twitter / X' : s.label)}</a>`).join('');
  return `
<article class="cab--form" data-id="napisat">
  <h2>Написать</h2>
  <p class="f-svyaz">Отвечу сам. Или напрямую: ${ssylki}</p>
  <form class="cab-form" action="/api/contact/submit" method="post" data-contact-form novalidate>
    <label class="f-name">Имя<input name="name" maxlength="80" autocomplete="name" required></label>
    <label class="f-reply">Как ответить<input name="reply" maxlength="120" placeholder="Telegram или почта" required></label>
    <label class="f-text">Текст<textarea name="message" maxlength="2000" rows="3" required></textarea></label>
    <input class="cab-trap" name="company" tabindex="-1" aria-hidden="true" autocomplete="off">
    <button type="submit">Отправить</button>
    <p class="cab-consent">Отправляя, соглашаешься, что я увижу имя и контакт, чтобы ответить</p>
    <p class="cab-status" data-contact-status role="status" aria-live="polite"></p>
  </form>
</article>`;
};

export const zal = (id, items, attrs = '') => `<div class="hall" id="zal-${id}" role="tabpanel" aria-labelledby="tab-${id}" data-hall${attrs}><div class="hall-track">${items.join('')}\n</div></div>`;

const IKONKI = {
  x: '<path d="M18.9 2H22l-6.8 7.8L23 22h-6.1l-4.8-7.5L5.5 22H2.3l8.3-9.5L1 2h6.2l4.4 6.9L18.9 2Zm-1.1 18h1.7L6.3 3.9H4.5L17.8 20Z"/>',
  telegram: '<path d="m21.7 3.3-3.4 17c-.3 1.2-.9 1.5-1.9.9l-5.2-3.9-2.5 2.4c-.3.3-.5.5-1 .5l.4-5.3L17.8 5.5c.4-.4-.1-.6-.6-.3L5.2 12.8.1 11.2c-1.1-.3-1.1-1.1.2-1.6L20.5 1.8c.9-.3 1.7.2 1.2 1.5Z"/>',
  github: '<path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.87c-2.78.6-3.37-1.18-3.37-1.18-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.64-1.34-2.22-.25-4.56-1.11-4.56-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02A9.58 9.58 0 0 1 12 6.81c.85 0 1.71.12 2.51.34 1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.69-4.58 4.94.36.31.68.92.68 1.85v2.76c0 .27.18.58.69.48A10 10 0 0 0 12 2Z"/>',
};
export const socseti = (socials) => ['telegram', 'github', 'x'].map((id) => {
  const s = socials.find((x) => x.id === id && x.enabled);
  if (!s) throw new Error(`[arkada] нет соцсети ${id} в data/site.json`);
  const label = id === 'x' ? 'Twitter / X' : s.label;
  return `<a class="ikon ikon--${id}" href="${esc(s.url)}" target="_blank" rel="noopener" aria-label="${esc(label)}"><svg viewBox="0 0 24 24" aria-hidden="true">${IKONKI[id]}</svg></a>`;
}).join('');
