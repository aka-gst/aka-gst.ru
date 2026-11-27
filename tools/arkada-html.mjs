// Разметка автоматов макета /preview/arkada/ (вызывает tools/sobrat-arkadu.mjs).
// Один шаблон кабинета; тема (data/arkada-temy.json) приходит data-атрибутами и цветами.
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const vneshnyaya = (href) => /^https?:/.test(href || '');

const PULT = {
  muha: '<span class="cab-stick" aria-hidden="true"><i></i></span><span class="cab-hex" aria-hidden="true"><i></i><i></i><i></i></span>',
  karty: '<span class="cab-fan" aria-hidden="true"><i></i><i></i><i></i><i></i></span>',
  rul: '<span class="cab-wheel" aria-hidden="true"><i></i></span><span class="cab-gear" aria-hidden="true"><i></i></span>',
  pistolet: '<span class="cab-gun" aria-hidden="true"><i></i></span><span class="cab-bat" aria-hidden="true"></span>',
  klavishi: `<span class="cab-keys" aria-hidden="true">${'<i></i>'.repeat(12)}</span>`,
  runy: '<span class="cab-runes" aria-hidden="true"><i></i><i></i><i></i></span>',
  radar: '<span class="cab-radar" aria-hidden="true"><i></i></span><span class="cab-dots" aria-hidden="true"><i></i><i></i></span>',
  shariki: '<span class="cab-balls" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>',
  kamni: '<span class="cab-gems" aria-hidden="true"><i></i><i></i><i></i></span>',
  'ruka-noga': '<span class="cab-fist" aria-hidden="true"><i></i></span><span class="cab-boot" aria-hidden="true"></span>',
  cherv: '<span class="cab-worm" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>',
  stihii: '<span class="cab-elem" aria-hidden="true"><i></i><i></i><i></i></span>',
  kran: '<span class="cab-crane" aria-hidden="true"><i></i></span><span class="cab-dots" aria-hidden="true"><i></i></span>',
};
const PULT_OBYCHNYY = '<span class="cab-stick" aria-hidden="true"><i></i></span><span class="cab-dots" aria-hidden="true"><i></i><i></i></span>';

// Экран. Петля: video autoplay muted loop playsinline preload=none; src и poster ставит arkada.js,
// когда автомат виден (при «меньше движения» и экономии трафика — только постер). Без петли — картинка.
const ekran = ({ asset, title, poster, video, alt, eager, metka }) => {
  let inner;
  if (video) {
    const p = poster ? (eager ? ` poster="${asset(poster)}"` : ` data-poster="${asset(poster)}"`) : '';
    // Несколько файлов (webm первым) — <source>; адреса в data-src, их ставит arkada.js по видимости
    const many = Array.isArray(video);
    const srcs = many ? video.map((f) => `<source data-src="${asset(f)}" type="video/${f.endsWith('.webm') ? 'webm' : 'mp4'}">`).join('') : '';
    // Первый экран (Муха): под роликом картинка-подложка — экран не чёрный до старта ролика (Safari рисует постер поздно)
    const podl = eager && poster ? `<img class="cab-poster" src="${asset(poster)}" alt="" fetchpriority="high" decoding="async" draggable="false">` : '';
    inner = `${podl}<video class="cab-video" autoplay muted loop playsinline preload="none"${p}${podl ? ' data-podlozhka' : ''} data-src="${many ? 'sources' : asset(video)}" aria-label="${esc(alt || `Петля ${title}`)}">${srcs}</video>`;
  } else if (poster) {
    inner = `<img class="cab-poster" src="${asset(poster)}" alt="${esc(alt || `Кадр ${title}`)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async" draggable="false">`;
  } else {
    inner = `<span class="cab-blank" aria-hidden="true">${esc(title)}</span>`;
  }
  const tag = metka ? `<b class="cab-metka">${esc(metka)}</b>` : '';
  return `<div class="cab-screen"><div class="cab-glass">${inner}${tag}</div></div>`;
};

export const podrobnee = (rows) => (rows.length
  ? `<details class="cab-more"><summary>подробнее</summary><div class="cab-more-in">${rows.join('')}</div></details>`
  : '');

// Автомат. Маркиза, экран и пульт — одна ссылка («тап — играешь»); без ссылки — табличка вместо кнопки.
export const avtomat = ({ asset, id, title, href, label, fraza, poster, video, alt, tema = {}, neon,
  i = 0, more = '', pending = false, offLabel = 'В работе', metka = '', eager = false, extraClass = '', hidden = false }) => {
  const attrs = ['verh', 'korpus', 'rospis', 'panel', 'vyveska'].filter((k) => tema[k]).map((k) => ` data-${k}="${tema[k]}"`).join('');
  const style = `--neon:${tema.neon || neon}${tema.neon2 ? `;--neon2:${tema.neon2}` : ''};--d:${(i % 5) * 0.17}s`;
  const bok = tema.rospis ? '<i class="cab-bok" aria-hidden="true"></i><i class="cab-bok cab-bok--r" aria-hidden="true"></i>' : '';
  const sub = tema.podvyveska ? `<em>${esc(tema.podvyveska)}</em>` : '';
  const link = href && !pending;
  const btn = link ? `<span class="cab-btn">${esc(label)}</span>` : `<span class="cab-btn is-off">${esc(offLabel)}</span>`;
  const top = `
    <div class="cab-marquee"><i class="cab-obhod" aria-hidden="true"></i><span${String(title).length > 13 ? ' class="is-long"' : ''}>${esc(title)}</span>${sub}</div>
    <div class="cab-body">${bok}
      ${ekran({ asset, title, poster, video: pending ? null : video, alt, eager, metka })}
      <div class="cab-panel">${PULT[tema.panel] || PULT_OBYCHNYY}${btn}</div>
    </div>`;
  const wrap = link
    ? `<a class="cab-top" href="${esc(href)}"${vneshnyaya(href) ? ' target="_blank" rel="noopener"' : ''} aria-label="${esc(label)}: ${esc(title)}">${top}</a>`
    : `<div class="cab-top">${top}</div>`;
  const cls = ['cab', extraClass, pending ? 'is-pending' : ''].filter(Boolean).join(' ');
  return `
<article class="${cls}"${attrs} style="${style}" data-id="${esc(id)}"${hidden ? ' hidden' : ''}>${wrap}
  ${fraza ? `<p class="cab-plaque"><span>${esc(fraza)}</span></p>` : ''}
  ${more}
</article>`;
};

// Строка-раскрытие в конце зала: «ещё N в работе»; автоматы за ней скрыты до нажатия.
export const vRaboteTile = (n) => `
<div class="cab-tile" data-tile><button class="vrabote-btn" type="button" aria-expanded="false" data-vrabote>ещё ${n} в работе <b aria-hidden="true">›</b></button></div>`;

// Автомат «Написать» — форма связи; открывается кнопкой «Написать» в шапке.
// Отправку перехватывает arkada.js: fetch POST JSON на /api/contact/submit, данных в адресе нет.
export const forma = `
<article class="cab cab--form" style="--neon:#ff2a8a" data-id="napisat">
  <div class="cab-marquee"><span>Написать</span></div>
  <form class="cab-form" action="/api/contact/submit" method="post" data-contact-form novalidate>
    <label class="f-name">Имя<input name="name" maxlength="80" autocomplete="name" required></label>
    <label class="f-reply">Как ответить<input name="reply" maxlength="120" placeholder="Telegram или почта" required></label>
    <label class="f-text">Текст<textarea name="message" maxlength="2000" rows="3" required></textarea></label>
    <input class="cab-trap" name="company" tabindex="-1" aria-hidden="true" autocomplete="off">
    <button class="cab-btn" type="submit">Отправить</button>
    <p class="cab-consent">Отправляя, соглашаешься, что я увижу имя и контакт, чтобы ответить</p>
    <p class="cab-status" data-contact-status role="status" aria-live="polite"></p>
  </form>
</article>`;

export const zal = (id, items) => `<div class="hall" id="zal-${id}" role="tabpanel" aria-labelledby="tab-${id}" data-hall><div class="hall-track">${items.join('')}\n</div></div>`;

const IKONKI = {
  telegram: '<path d="m21.7 3.3-3.4 17c-.3 1.2-.9 1.5-1.9.9l-5.2-3.9-2.5 2.4c-.3.3-.5.5-1 .5l.4-5.3L17.8 5.5c.4-.4-.1-.6-.6-.3L5.2 12.8.1 11.2c-1.1-.3-1.1-1.1.2-1.6L20.5 1.8c.9-.3 1.7.2 1.2 1.5Z"/>',
  github: '<path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.87c-2.78.6-3.37-1.18-3.37-1.18-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.64-1.34-2.22-.25-4.56-1.11-4.56-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02A9.58 9.58 0 0 1 12 6.81c.85 0 1.71.12 2.51.34 1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.69-4.58 4.94.36.31.68.92.68 1.85v2.76c0 .27.18.58.69.48A10 10 0 0 0 12 2Z"/>',
};
export const socseti = (socials) => ['telegram', 'github'].map((id) => {
  const s = socials.find((x) => x.id === id && x.enabled);
  if (!s) throw new Error(`[arkada] нет соцсети ${id} в data/site.json`);
  return `<a class="ikon" href="${esc(s.url)}" target="_blank" rel="noopener" aria-label="${esc(s.label)}"><svg viewBox="0 0 24 24" aria-hidden="true">${IKONKI[id]}</svg></a>`;
}).join('');
