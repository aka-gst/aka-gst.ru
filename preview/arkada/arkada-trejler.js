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
  const nav = document.createElement('div'); nav.className = 'ws-nav';
  nav.innerHTML = '<button type="button" class="ws-nav-b" data-d="-1" aria-label="Предыдущий кейс">‹</button><span class="ws-nav-n"></span><button type="button" class="ws-nav-b" data-d="1" aria-label="Следующий кейс">›</button>';
  nav.addEventListener('click', (e) => { const b = e.target.closest('.ws-nav-b'); if (b) show(cur + Number(b.dataset.d)); });
  hall.append(nav);
  // Название строчными (логотип «хочу», Сергей 05.12) — без заглавных: в титре и в списке
  titry.forEach((t, i) => { if (/^[^A-ZА-ЯЁ]*$/.test(imya(t))) { t.querySelector('.tr-t')?.classList.add('is-strochnye'); ar.children[i]?.classList.add('is-strochnye'); } });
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
    // телефон (Сергей 05.12: «ноутбук мелкий, экран нечитаем»): кадр — экран ноутбука на 94% ширины, комната только краем;
    // экран в арте: левый край 40,4%, верх 47,2%, ширина 29,5%, высота 32,6% сцены
    // экран не выше, чем оставляет место под название, суть, кнопки и стрелки (≈250 px); на маленьком iPhone — уже, по центру
    const ekW = tel ? Math.min(W0 * 0.94, (H0 - (innerHeight <= 640 ? 200 : 250)) * 1.61, W0 - (innerHeight <= 640 ? 104 : 0)) : 0;
    let W = tel ? ekW / 0.295 : Math.max(W0 * 1.3, H0 * 2000 / 1125); const H = W * 1125 / 2000;
    let L = tel ? (W0 - ekW) / 2 - 0.404 * W : 0.36 * W0 - 0.5515 * W; let T = tel ? 10 - 0.472 * H : 0.47 * H0 - 0.635 * H;
    L = Math.min(0, Math.max(W0 - W, L)); if (!tel) T = Math.min(0, Math.max(H0 - H, T));
    Object.assign(mesto.style, { width: `${W}px`, height: `${H}px`, left: `${L}px`, top: `${T}px` });
    hall.style.setProperty('--ws-niz', tel ? `${Math.round(T + 0.798 * H)}px` : '');
  };
  addEventListener('resize', kadrirovat); hall.addEventListener('pano-pokaz', () => requestAnimationFrame(kadrirovat));
  const otkryt = () => { const a = titry[cur]?.querySelector('.tr-go'); if (a) a.click(); };
  const podrobnee = () => { const d = titry[cur]?.querySelector('details.cab-more'); if (d) d.open = !d.open; };
  // «Подробнее» (Сергей 05.12: «мелко, криво, нечитабельно»): своя панель — текст от 17 px, пункт = одно предложение,
  // без прокрутки: не влезло — 16 px, потом последние пункты уходят (число — в data-punktov)
  const podr = document.createElement('div'); podr.className = 'ws-podr'; podr.hidden = true; podr.setAttribute('role', 'dialog');
  podr.innerHTML = '<button class="ws-podr-x" type="button" aria-label="Закрыть">✕</button><h3 class="ws-podr-t"></h3><p class="ws-podr-k"></p><ul class="ws-podr-s"></ul>';
  hall.append(podr);
  const predlozheniya = (t) => t.split(/(?<=[.!?…])\s+(?=[А-ЯЁA-Z«0-9])/).map((x) => x.trim().replace(/(?<![.…])\.$/, '')).filter(Boolean);
  const zakrytPodr = () => { document.querySelectorAll('#zal-rabota details.cab-more[open]').forEach((d) => { d.open = false; }); };
  const pokazPodr = (d) => {
    const vnutri = d.querySelector('.cab-more-in'); if (!vnutri) return;
    podr.querySelector('.ws-podr-t').textContent = imya(titry[cur]);
    const k = vnutri.querySelector('.cab-kicker'); podr.querySelector('.ws-podr-k').textContent = k ? k.textContent : '';
    const ul = podr.querySelector('.ws-podr-s'); ul.textContent = '';
    vnutri.querySelectorAll('p:not(.cab-kicker)').forEach((pp) => {
      const b = pp.querySelector('b'); const a = pp.querySelector('a');
      if (b && /·/.test(pp.textContent) && !a) {
        const li = document.createElement('li'); li.append(b.cloneNode(true)); const pl = document.createElement('span'); pl.className = 'ws-podr-pl';
        pp.textContent.replace(b.textContent, '').split('·').map((x) => x.trim()).filter(Boolean).forEach((c) => { const x = document.createElement('span'); x.textContent = c; pl.append(x); });
        li.append(pl); ul.append(li); return;
      }
      if (a || b) { const li = document.createElement('li'); li.innerHTML = pp.innerHTML; ul.append(li); return; }
      predlozheniya(pp.textContent).forEach((t) => {
        const li = document.createElement('li');
        // перечисление после двоеточия («…: A, B, C, D») — плашками: слова те же, пункт короче
        const m = t.match(/^([^:]{3,80}):\s+(.+)$/); const chasti = m ? m[2].split(/,\s+(?![^()]*\))/) : [];
        if (chasti.length >= 3) {
          li.append(m[1]); const pl = document.createElement('span'); pl.className = 'ws-podr-pl';
          chasti.forEach((c) => { const x = document.createElement('span'); x.textContent = c.trim(); pl.append(x); });
          li.append(pl);
        } else li.textContent = t;
        ul.append(li);
      });
    });
    podr.hidden = false; podr.style.removeProperty('--podr-f');
    const vse = [...ul.children]; vse.forEach((li) => { li.hidden = false; });
    if (podr.scrollHeight > podr.clientHeight + 1) podr.style.setProperty('--podr-f', '16px');
    for (let i = vse.length - 1; i > 0 && podr.scrollHeight > podr.clientHeight + 1; i -= 1) vse[i].hidden = true;
    podr.dataset.punktov = `${vse.filter((li) => !li.hidden).length}/${vse.length}`;
    podr.querySelector('.ws-podr-x').focus({ preventScroll: true });
  };
  podr.querySelector('.ws-podr-x').addEventListener('click', zakrytPodr);
  hall.addEventListener('toggle', (e) => { if (!e.target.matches?.('details.cab-more')) return; if (e.target.open) pokazPodr(e.target); else if (!hall.querySelector('details.cab-more[open]')) podr.hidden = true; }, true);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !podr.hidden) zakrytPodr(); });
  // ── Клавиши Мака горят на нарисованном ноутбуке (Сергей 05.12). Клавиатура в арте rabota-stol.webp (2000×1125) —
  // трапеция: верх 827…1382 px на y 925, низ 800…1410 px на y 991; ряды и ширины — раскладка MacBook Air ──
  const KL = [[827, 925], [1382, 925], [800, 991], [1410, 991]];
  const RYADY = [0, 0.13, 0.3, 0.47, 0.64, 0.81, 1];
  const RASKL = [
    [['Escape', 1.5], ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => [`F${n}`, 1]), ['', 1.5]],
    [['Backquote', 1], ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((n) => [`Digit${n}`, 1]), ['Minus', 1], ['Equal', 1], ['Backspace', 1.5]],
    [['Tab', 1.5], ...'QWERTYUIOP'.split('').map((c) => [`Key${c}`, 1]), ['BracketLeft', 1], ['BracketRight', 1], ['Backslash', 1]],
    [['CapsLock', 1.75], ...'ASDFGHJKL'.split('').map((c) => [`Key${c}`, 1]), ['Semicolon', 1], ['Quote', 1], ['Enter', 1.75]],
    [['ShiftLeft', 2.25], ...'ZXCVBNM'.split('').map((c) => [`Key${c}`, 1]), ['Comma', 1], ['Period', 1], ['Slash', 1], ['ShiftRight', 2.25]],
    [['Fn', 1], ['ControlLeft', 1], ['AltLeft', 1], ['MetaLeft', 1.25], ['Space', 5], ['MetaRight', 1.25], ['AltRight', 1], ['ArrowLeft', 1], ['ArrowUpDown', 1], ['ArrowRight', 1]],
  ];
  const tochka = (u, v) => { const x = (1 - v) * (KL[0][0] + u * (KL[1][0] - KL[0][0])) + v * (KL[2][0] + u * (KL[3][0] - KL[2][0])); const y = KL[0][1] + v * (KL[2][1] - KL[0][1]); return [x / 20, y / 11.25]; };
  const klavy = document.createElement('div'); klavy.className = 'ws-klavy'; klavy.setAttribute('aria-hidden', 'true');
  const KLAV = {};
  const klavisha = (code, u0, u1, v0, v1) => {
    const [x0, y0] = tochka(u0, v0); const [x1] = tochka(u1, v0); const [x2, y2] = tochka(u0, v1); const [x3] = tochka(u1, v1);
    const L = Math.min(x0, x2); const R = Math.max(x1, x3);
    const el = document.createElement('i'); Object.assign(el.style, { left: `${L}%`, top: `${y0}%`, width: `${R - L}%`, height: `${y2 - y0}%` });
    klavy.append(el); if (code) KLAV[code] = el;
  };
  RASKL.forEach((ryad, r) => {
    const vsego = ryad.reduce((s2, [, w]) => s2 + w, 0); let u = 0; const zazor = 0.08;
    ryad.forEach(([code, w]) => {
      const u0 = (u + zazor) / vsego; const u1 = (u + w - zazor) / vsego; const v0 = RYADY[r] + 0.02; const v1 = RYADY[r + 1] - 0.02;
      if (code === 'ArrowUpDown') { const m = (v0 + v1) / 2; klavisha('ArrowUp', u0, u1, v0, m - 0.01); klavisha('ArrowDown', u0, u1, m + 0.01, v1); } else klavisha(code, u0, u1, v0, v1);
      u += w;
    });
  });
  mesto.append(klavy);
  // VitalSchool (Сергей 05.12): рамка с кадром игры стоит на столе у левой колонки — клик открывает разбор «какой я был геймдизайнер»
  const ramka = document.createElement('a'); ramka.className = 'ws-ramka'; ramka.href = '/game-design/';
  ramka.setAttribute('aria-label', 'VitalSchool — геймдизайн, разбор проекта');
  ramka.innerHTML = '<img src="/game-design/assets/teaser.jpg" alt="" loading="lazy" decoding="async"><span class="ws-ramka-p">VitalSchool · геймдизайн</span>';
  mesto.append(ramka);
  const zazhech = (code, on) => { const el = KLAV[code]; if (!el) return; el.classList.toggle('is-gorit', on); if (on) { clearTimeout(el.tik); el.tik = setTimeout(() => el.classList.remove('is-gorit'), 1600); } };
  addEventListener('keydown', (e) => { if (hall.offsetParent && !e.target.closest('input, textarea')) zazhech(e.code, true); });
  addEventListener('keyup', (e) => { zazhech(e.code, false); if (e.key === 'Meta') Object.values(KLAV).forEach((el) => el.classList.remove('is-gorit')); });
  addEventListener('blur', () => Object.values(KLAV).forEach((el) => el.classList.remove('is-gorit')));
  klava.addEventListener('click', (e) => { const k = e.target.closest('.ws-key'); if (!k) return; k.classList.remove('is-nazh'); void k.offsetWidth; k.classList.add('is-nazh');
    ({ prev: () => show(cur - 1), next: () => show(cur + 1), info: podrobnee, open: otkryt })[k.dataset.d](); });
  addEventListener('keydown', (e) => { if (!hall.offsetParent || e.target.closest('input, textarea')) return;
    if (e.key === 'Enter' && !e.target.closest('a, button, summary')) { e.preventDefault(); otkryt(); } else if (e.key.toUpperCase() === 'I' && !e.ctrlKey && !e.metaKey) podrobnee(); });
  const krug = (i) => { let d = i - cur; if (d > N / 2) d -= N; if (d < -N / 2) d += N; return d; };
  const arPostavit = () => { [...ar.children].forEach((b, i) => { const d = krug(i); const ad = Math.abs(d); b.hidden = ad > 2; b.classList.toggle('is-tek', d === 0); b.style.transform = `translateY(calc(${d} * var(--ws-shag) + ${d > 0 ? 'var(--ws-opis)' : '0px'})) scale(${d === 0 ? 1 : 0.58})`; b.style.opacity = d === 0 ? 1 : 0.62; }); };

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
    k = ((k % N) + N) % N; // по кругу, как зал «Игры» (Сергей 05.12: «такое же бесконечное»)
    if (k === cur) return;
    const old = cur; cur = k;
    zagruzit(k); zagruzit(k + 1);
    plasty.forEach((p, i) => {
      p.classList.toggle('is-on', i === k || i === old);
      p.classList.remove('is-in', 'is-out');
    });
    if (!first && old >= 0 && !reduce.matches) { plasty[old].classList.add('is-out'); zagr.classList.remove('is-idet'); void zagr.offsetWidth; zagr.classList.add('is-idet'); }
    pechat((titry[k]?.querySelector('.tr-tag')?.textContent || '').trim()); arPostavit();
    nav.querySelector('.ws-nav-n').textContent = `${k + 1} / ${N}`;
    // направление смены — как палец/стрелка: вперёд — новый въезжает справа, назад — слева
    hall.dataset.napr = old < 0 ? '1' : String(((k - old + N) % N) <= N / 2 ? 1 : -1);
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
