// Разметка залов «Работа» (трейлер, по направлению 1 Fable) и «Рассказы» (оглавление, направление 2 Fable)
// макета /preview/arkada/. Вызывает tools/sobrat-arkadu.mjs. Тексты владельца приходят из data как есть;
// подписи интерфейса («Читать», «все рассказы…») — свои. Картинки и петли — data-src: ставит JS, когда зал открыт.
import { esc } from './arkada-html.mjs';

const dva = (n) => String(n).padStart(2, '0');
const vneshnyaya = (href) => /^https?:/.test(href || '');
const ssylka = (href) => `href="${esc(href)}"${vneshnyaya(href) ? ' target="_blank" rel="noopener"' : ''}`;
const petlya = (asset, video, alt) => {
  if (!video) return '';
  const list = [video].flat();
  const srcs = list.map((f) => `<source data-src="${asset(f)}" type="video/${f.endsWith('.webm') ? 'webm' : 'mp4'}">`).join('');
  return `<video class="tr-video" muted loop playsinline preload="none" data-src="sources" aria-label="${esc(alt)}">${srcs}</video>`;
};

// Трейлер: кейс во весь зал (кадр + петля под затемнением), титр слева внизу, лента кадров снизу.
// k: { id, title, tag, href, label, plashka, poyasn, poster, video, th, more, neon }
export const trejler = (asset, items) => {
  const N = items.length;
  const plasty = items.map((k, i) => `
    <figure class="tr-plast" data-i="${i}" style="--c:${k.neon}">${k.poster ? `<img class="tr-kadr" data-src="${asset(k.poster)}" alt="${esc(`Кадр: ${k.title}`)}" decoding="async" draggable="false">` : '<span class="tr-pusto" aria-hidden="true"></span>'}${petlya(asset, k.video, `Петля: ${k.title}`)}</figure>`).join('');
  const titry = items.map((k, i) => `
    <article class="tr-keys" data-i="${i}" style="--c:${k.neon}"${i ? ' hidden' : ''}>
      <p class="tr-cnt"><em>${dva(i + 1)}</em><i></i>${dva(N)}</p>
      <h2 class="tr-t">${esc(k.title)}</h2>
      ${k.tag ? `<p class="tr-tag">${esc(k.tag)}</p>` : ''}
      <div class="tr-cta">${k.href ? `<a class="tr-go" ${ssylka(k.href)}>${esc(k.label)}</a>` : `<span class="tr-off">${esc(k.plashka || 'В работе')}</span>`}${k.more}${k.poyasn ? `<p class="tr-poyasn">${esc(k.poyasn)}</p>` : ''}</div>
    </article>`).join('');
  const lenta = items.map((k, i) => `
    <button class="tr-th" type="button" data-i="${i}" aria-label="${esc(k.title)}"${i ? '' : ' aria-current="true"'}>${k.th ? `<span class="tr-im"><img src="${asset(k.th)}" alt="" loading="lazy" decoding="async" draggable="false"></span>` : `<span class="tr-im is-pusto" style="--c:${k.neon}">${esc(k.title)}</span>`}<span class="tr-nm"><i>${dva(i + 1)}</i>${esc(k.title)}</span></button>`).join('');
  return `<div class="hall tr" id="zal-rabota" role="tabpanel" aria-labelledby="tab-rabota" data-hall>
  <div class="tr-scena">${plasty}
    <div class="tr-ten" aria-hidden="true"></div>
  </div>
  <div class="tr-info" aria-live="polite">${titry}
  </div>
  <div class="tr-lenta" aria-label="Все кейсы">${lenta}
  </div>
</div>`;
};

// Оглавление: журнальный список слева (номер, название, «Читать»), полоса справа: обложка,
// название, первая строка рассказа (если в data она целая), сборник и год, кнопка. На телефоне список — по 4 строки.
// s: { slug, title, href, lead, desc, cv, th }
export const oglavlenie = (asset, items, vse) => {
  const rows = items.map((s, i) => `
    <a class="og-row" href="${esc(s.href)}" data-i="${i}" style="--i:${i}"><i>${dva(i + 1)}</i><b>${esc(s.title)}</b><u>Читать</u></a>`).join('');
  const oblozhki = items.map((s, i) => `<img class="og-obl" data-i="${i}" data-src="${asset(s.cv)}" data-src-th="${asset(s.th)}" alt="${esc(`Обложка: ${s.title}`)}" decoding="async" draggable="false">`).join('');
  const stati = items.map((s, i) => `
      <article class="og-st" data-i="${i}"${i ? ' hidden' : ''}>
        <strong class="og-title">${esc(s.title)}</strong>
        ${s.lead ? `<p class="og-tag">${esc(s.lead)}</p>` : ''}
        <p class="og-desc">${esc(s.desc)}</p>
        <a class="og-go" href="${esc(s.href)}">Читать</a>
      </article>`).join('');
  return `<div class="hall og" id="zal-rasskazy" role="tabpanel" aria-labelledby="tab-rasskazy" data-hall>
  <nav class="og-spisok" aria-label="Рассказы">${rows}
    <div class="og-niz">
      <button class="ctrl-btn" type="button" data-og="-1" aria-label="Предыдущие рассказы">‹</button>
      <span class="og-str" aria-live="polite"></span>
      <button class="ctrl-btn" type="button" data-og="1" aria-label="Следующие рассказы">›</button>
      <a class="og-vse" href="${esc(vse)}">все рассказы →</a>
    </div>
  </nav>
  <section class="og-plast">
    <div class="og-ramka">${oblozhki}</div>
    <div class="og-tekst">${stati}
    </div>
  </section>
</div>`;
};
