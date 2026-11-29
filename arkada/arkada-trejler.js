// «Аркадный зал», зал «Работа» — трейлер (по направлению 1 Fable): кейс во весь зал, новый въезжает шторкой,
// титр поднимается строками, лента кадров снизу. Листается лентой, стрелками ‹ › и ←/→, колесом и тачпадом,
// свайпом по кадру. Кадр и петля грузятся только у показанного кейса (и кадр соседнего — заранее).
(() => {
  const hall = document.getElementById('zal-rabota');
  if (!hall || !hall.classList.contains('tr')) return;
  hall.dataset.svoy = 'trejler';
  const plasty = [...hall.querySelectorAll('.tr-plast')];
  const titry = [...hall.querySelectorAll('.tr-keys')];
  const thumbs = [...hall.querySelectorAll('.tr-th')];
  const lenta = hall.querySelector('.tr-lenta');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const N = plasty.length;
  let cur = -1; let opened = false;

  // Лента своей строкой: кадр кончается над ней (высота — в --lenta-h)
  const razmer = () => { if (lenta.offsetHeight) hall.style.setProperty('--lenta-h', `${lenta.offsetHeight + 10}px`); };
  // Название — в одну строку в ширину колонки титра: длинное (Unbounded широкий) — мельче
  const vlezt = (t) => {
    const h = t.querySelector('.tr-t'); if (!h || !h.clientWidth) return;
    h.style.fontSize = '';
    let s = parseFloat(getComputedStyle(h).fontSize);
    while (s > 18 && h.scrollWidth > h.clientWidth + 1) { s -= 2; h.style.fontSize = `${s}px`; }
  };
  const zagruzit = (k) => {
    const img = plasty[k] && plasty[k].querySelector('img[data-src]');
    if (img && !img.src) img.src = img.dataset.src;
  };
  const petli = (k) => {
    const on = []; const off = [];
    plasty.forEach((p, i) => p.querySelectorAll('video').forEach((v) => (i === k ? on : off).push(v)));
    dispatchEvent(new CustomEvent('arkada-petli', { detail: { on, off } }));
  };
  const show = (k, first = false) => {
    k = Math.max(0, Math.min(N - 1, k));
    if (k === cur) return;
    const old = cur; cur = k;
    zagruzit(k); zagruzit(k + 1);
    plasty.forEach((p, i) => {
      p.classList.toggle('is-on', i === k || i === old);
      p.classList.remove('is-in');
    });
    if (!first && !reduce.matches) { void plasty[k].offsetWidth; plasty[k].classList.add('is-in'); }
    setTimeout(() => { if (cur === k) plasty.forEach((p, i) => { if (i !== k) p.classList.remove('is-on'); }); }, first ? 0 : 900);
    titry.forEach((t, i) => { t.hidden = i !== k; t.classList.remove('is-in', 'is-more'); });
    razmer(); vlezt(titry[k]);
    if (!first && !reduce.matches) { void titry[k].offsetWidth; titry[k].classList.add('is-in'); }
    thumbs.forEach((t, i) => t.setAttribute('aria-current', String(i === k)));
    // лента: показанный кадр в поле зрения (без плавной прокрутки)
    const th = thumbs[k];
    if (th && (th.offsetLeft < lenta.scrollLeft || th.offsetLeft + th.offsetWidth > lenta.scrollLeft + lenta.clientWidth)) {
      lenta.scrollLeft = Math.max(0, th.offsetLeft - 16);
    }
    document.querySelectorAll('details.cab-more[open]').forEach((d) => { d.open = false; });
    petli(k);
  };

  thumbs.forEach((t, i) => t.addEventListener('click', () => show(i)));
  hall.addEventListener('pano-shag', (e) => show(cur + e.detail));
  // Показ зала: первый раз — первый кейс, потом — петля показанного (уход из зала гасит петли в arkada.js)
  hall.addEventListener('pano-pokaz', () => { razmer(); if (!opened) { opened = true; show(0, true); } else { vlezt(titry[cur]); petli(cur); } });
  addEventListener('resize', () => { if (hall.offsetParent && cur >= 0) { razmer(); vlezt(titry[cur]); } });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (hall.offsetParent && cur >= 0) vlezt(titry[cur]); });
  // «подробнее» раскрыто — титр гаснет (CSS .is-more)
  hall.addEventListener('toggle', (e) => { const t = e.target.closest('.tr-keys'); if (t) t.classList.toggle('is-more', e.target.open); }, true);
  let wl = 0;
  hall.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.target.closest('.cab-more-in, .tr-lenta')) return;
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    e.preventDefault();
    const t = Date.now();
    if (Math.abs(d) < 8 || t - wl < 360) return;
    wl = t; show(cur + (d > 0 ? 1 : -1));
  }, { passive: false });
  let sx = null; let sy = 0;
  hall.querySelector('.tr-scena').parentElement.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a, button, summary, .cab-more-in, .tr-lenta')) return;
    sx = e.clientX; sy = e.clientY;
  });
  addEventListener('pointerup', (e) => {
    if (sx === null) return;
    const dx = e.clientX - sx; const dy = e.clientY - sy; sx = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) show(cur + (dx < 0 ? 1 : -1));
  });
})();
