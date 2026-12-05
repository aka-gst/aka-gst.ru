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
  // ── «Рабочее место ночью» (Сергей 30.11): монитор с «ОС Гостова» — кейс = окно-программа, листание = alt-tab;
  // под монитором клавиатура-пульт (← → листать, Enter — открыть, I — подробнее), справа AR-список кейсов ──
  hall.classList.add('ws');
  const scena = hall.querySelector('.tr-scena');
  const imya = (t) => (t.querySelector('.tr-t')?.textContent || '').trim();
  plasty.forEach((p, i) => { p.dataset.t = `${imya(titry[i] || p).replace(/\.+$/, '')}.app`; });
  const term = document.createElement('div'); term.className = 'ws-term'; term.innerHTML = '<span class="ws-prompt">gostov@ночь:~$</span> <span class="ws-term-t"></span><i class="ws-kursor"></i>';
  scena.append(term);
  const termT = term.querySelector('.ws-term-t'); let termTik = 0;
  const pechat = (txt) => { clearInterval(termTik); termT.textContent = ''; if (reduce.matches) { termT.textContent = txt; return; } let n = 0; termTik = setInterval(() => { n += 1; termT.textContent = txt.slice(0, n); if (n >= txt.length) clearInterval(termTik); }, 28); };
  const zagr = document.createElement('div'); zagr.className = 'ws-zagr'; scena.append(zagr);
  const ar = document.createElement('div'); ar.className = 'ws-spisok'; ar.setAttribute('role', 'listbox'); ar.setAttribute('aria-label', 'Кейсы');
  ar.append(...titry.map((t, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ws-i'; b.textContent = imya(t); b.style.setProperty('--c', getComputedStyle(t).getPropertyValue('--c')); b.addEventListener('click', () => show(i)); return b; }));
  hall.append(ar);
  const klava = document.createElement('div'); klava.className = 'ws-klava';
  klava.innerHTML = [['prev', '←'], ['next', '→'], ['info', 'I'], ['open', 'Enter']].map(([d, t]) => `<button class="ws-key ws-${d}" type="button" data-d="${d}">${t}</button>`).join('')
    + '<span class="ws-klava-ryad"></span>';
  hall.append(klava);
  // Арт Сергея (30.11): стол ночью с ноутбуком. Сцена 16:9 — фоном картинка; экран ноутбука = окно-кейс (.tr-scena по углам экрана),
  // клавиатура ноутбука = пульт (зоны ← → I Enter на нарисованных клавишах), колонки пульсируют, лампа мерцает, огни города мигают
  const mesto = document.createElement('div'); mesto.className = 'ws-mesto';
  mesto.innerHTML = '<span class="ws-lampa"></span><span class="ws-kolonka ws-kl-l"></span><span class="ws-kolonka ws-kl-r"></span><span class="ws-ogni"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>';
  hall.prepend(mesto); mesto.append(scena, klava);
  // Сцена — фоном на весь зал (cover), кадрирована по ноутбуку: экран ноутбука ≥35% ширины (телефон — ~60%);
  // экран в картинке — центр 55,15% × 63,5%, ширина 29,5%
  const kadrirovat = () => {
    const W0 = hall.clientWidth; const H0 = hall.clientHeight; if (!W0 || !H0) return;
    const tel = W0 < 700 && H0 > W0;
    let W = tel ? W0 * 1.6 : Math.max(W0 * 1.3, H0 * 2000 / 1125); const H = W * 1125 / 2000;
    let L = (tel ? 0.5 : 0.36) * W0 - 0.5515 * W; let T = (tel ? 0.3 : 0.47) * H0 - 0.635 * H;
    L = Math.min(0, Math.max(W0 - W, L)); T = Math.min(0, Math.max(H0 - H, T));
    Object.assign(mesto.style, { width: `${W}px`, height: `${H}px`, left: `${L}px`, top: `${T}px` });
  };
  addEventListener('resize', kadrirovat); hall.addEventListener('pano-pokaz', () => requestAnimationFrame(kadrirovat));
  const otkryt = () => { const a = titry[cur]?.querySelector('.tr-go'); if (a) a.click(); };
  const podrobnee = () => { const d = titry[cur]?.querySelector('details.cab-more'); if (d) d.open = !d.open; };
  klava.addEventListener('click', (e) => { const k = e.target.closest('.ws-key'); if (!k) return; k.classList.remove('is-nazh'); void k.offsetWidth; k.classList.add('is-nazh');
    ({ prev: () => show(cur - 1), next: () => show(cur + 1), info: podrobnee, open: otkryt })[k.dataset.d](); });
  addEventListener('keydown', (e) => { if (!hall.offsetParent || e.target.closest('input, textarea')) return;
    if (e.key === 'Enter' && !e.target.closest('a, button, summary')) { e.preventDefault(); otkryt(); } else if (e.key.toUpperCase() === 'I' && !e.ctrlKey && !e.metaKey) podrobnee(); });
  const arPostavit = () => { [...ar.children].forEach((b, i) => { const d = i - cur; const ad = Math.abs(d); b.hidden = ad > 2; b.classList.toggle('is-tek', d === 0); b.style.transform = `translateY(calc(${d} * var(--ws-shag) + ${d > 0 ? 'var(--ws-opis)' : '0px'})) scale(${d === 0 ? 1 : 0.58})`; b.style.opacity = d === 0 ? 1 : 0.62; }); };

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
      p.classList.remove('is-in', 'is-out');
    });
    if (!first && old >= 0 && !reduce.matches) { plasty[old].classList.add('is-out'); zagr.classList.remove('is-idet'); void zagr.offsetWidth; zagr.classList.add('is-idet'); }
    pechat((titry[k]?.querySelector('.tr-tag')?.textContent || '').trim()); arPostavit();
    hall.style.setProperty('--ws-c', getComputedStyle(titry[k]).getPropertyValue('--c'));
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
