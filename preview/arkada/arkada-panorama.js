// «Аркадный зал», зал «Игры» — панорама (по «Панораме» Fable): автоматы стоят дугой вокруг зрителя,
// стена вращается пальцем, мышью, колесом и тачпадом (deltaX и deltaY), стрелками и кнопками ‹ ›.
// Петли играют у всех видимых автоматов (событие arkada-petli → arkada.js грузит их по очереди от центра).
// Табличка и «подробнее» фронтального автомата — в подписи под стеной. Клик по боковому — поворот к нему,
// по фронтальному — в игру. Подключается раньше arkada.js: ставит data-panorama, и arkada.js отдаёт зал ей.
(() => {
  // Без svh (старый WebView) высота экрана — по окну, до расчёта стены и раньше её resize
  if (window.CSS && !CSS.supports('height', '1svh')) {
    const h100 = () => document.documentElement.style.setProperty('--h100', `${innerHeight}px`);
    h100(); addEventListener('resize', h100);
  }
  const hall = document.getElementById('zal-igry');
  const stage = document.querySelector('.stage');
  if (!hall || !stage) return;
  // Слабый телефон (замер 28.11: 390×844, ЦП ×4) — решение в PLOSKO; плоская лента остаётся у arkada.js
  const PLOSKO = matchMedia('(max-width: 0px)');
  if (PLOSKO.matches) { delete hall.dataset.panorama; return; } // плоская лента — arkada.js
  hall.dataset.panorama = ''; hall.dataset.svoy = 'panorama';
  stage.dataset.pano = '';
  const ring = hall.querySelector('.hall-track');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const count = stage.querySelector('.ctrl-count');
  const [prevBtn, nextBtn] = stage.querySelectorAll('.ctrl-btn');
  const plitka = ring.querySelector('.cab-tile');
  if (plitka) { plitka.classList.add('pano-vrabote'); hall.append(plitka); }
  const cap = document.createElement('div');
  cap.className = 'pano-cap';
  cap.setAttribute('aria-live', 'polite');
  hall.append(cap);

  let items = []; let N = 0; let step = 30; let R = 0; let W = 0;
  let cur = 0; let ang = 0; let target = 0; let raf = 0; let live = -1; let liveN = 0; let wrap = false;
  const mod = (a, n) => ((a % n) + n) % n;
  const rel = (k) => { let d = k - mod(cur, N); if (wrap) { if (d > N / 2) d -= N; if (d < -N / 2) d += N; } return d; };

  // Фронтальный автомат на широком (≥1100 px) — крупнее в GEROJ раз от пола: экран с игрой главное
  const GEROJ = 1.3; const shirokiy = matchMedia('(min-width: 1100px)');
  const postavitKartochki = () => {
    const f = mod(cur, N || 1);
    items.forEach((c, i) => { c.style.transform = `rotateY(${-i * step}deg) translateZ(${-R}px)${shirokiy.matches && i === f ? ` scale(${GEROJ})` : ''}`; });
  };
  const raskladka = (w, top) => {
    W = w;
    hall.style.setProperty('--pano-w', `${W}px`);
    hall.style.setProperty('--pano-top', `${top}px`);
    const slots = Math.max(N, 13);
    step = 360 / slots;
    R = (W / 2 / Math.tan(Math.PI / slots)) * 1.12;
    postavitKartochki();
    ang = target = cur * step;
    draw();
  };
  // Видимые автоматы на кадре: соседи в дуге ближе к зрителю и крупнее фронтального — меряем их проекции
  const ohvat = () => {
    let verh = Infinity; let niz = -Infinity;
    items.forEach((c, i) => {
      // телефон: только фронтальный и два соседа — дальний сосед в дуге у камеры раздувается в тысячи px
      // (412×915: 25 000 px) — по нему стена ужималась до точки (30.11)
      if (c.classList.contains('pano-skryt') || (innerWidth < 700 && Math.abs(rel(i)) > 1)) return;
      const art = c.querySelector('.cab-art, .cab-kadr, .vrabote-btn'); const vy = c.querySelector('.cab-vyv');
      if (!art) return;
      const r = art.getBoundingClientRect(); if (!r.width || r.right < 0 || r.left > innerWidth) return; // за краем окна — не в счёт
      verh = Math.min(verh, vy ? vy.getBoundingClientRect().top : r.top); niz = Math.max(niz, r.bottom);
    });
    return { verh, niz };
  };
  const geo = () => {
    hall.classList.add('is-raschet'); // без анимации масштаба: мерим конечное положение
    items = [...ring.children].filter((c) => !c.hidden);
    N = items.length;
    wrap = N >= 13; // кольцо, как в «Панораме» Fable: «ещё N в работе» — сосед Мухи слева
    const hH = hall.clientHeight; const vw = innerWidth;
    if (!hH) return;
    const capH = cap.offsetHeight + 8; // высота подписи задана в CSS — шрифты стену не двигают
    // пропорция рамки арта — общая на набор (--art-ar ставит сборщик): все корпуса стоят на одном полу
    const AR = (parseFloat(getComputedStyle(hall).getPropertyValue('--art-ar')) || 0.625) / (parseFloat(getComputedStyle(hall).getPropertyValue('--srez')) || 1); // видимая часть: низ корпуса срезан
    const mesto = hH - capH; const pol = 0.02; // запас под гаснущим низом
    hall.style.perspective = `${vw < 700 ? 820 : 1500}px`;
    let w = Math.min((mesto / (1 + pol)) * AR, vw < 700 ? vw * 1.12 : 520); // телефон: экран игры — главное, бока корпуса уходят за край
    raskladka(w, Math.max(0, (mesto - (w / AR) * (1 + pol)) / 2));
    hall.dataset.gotovo = ''; // дальние скрыты pano-skryt — теперь можно показывать ближних слева
    // Вывески и корпуса всех видимых (ближние соседи в дуге крупнее) — между шапкой и подписью:
    // не влезло по высоте — стена мельче; затем охват ставится посередине этого места
    const h0 = hall.getBoundingClientRect().top;
    for (let k = 0; k < 3; k++) {
      const o = ohvat(); if (!Number.isFinite(o.verh)) break;
      const nado = o.niz - o.verh; const est = mesto - 8;
      if (nado > est + 1) { w *= est / nado; raskladka(w, parseFloat(hall.style.getPropertyValue('--pano-top')) || 0); continue; }
      const top = parseFloat(hall.style.getPropertyValue('--pano-top')) || 0;
      raskladka(w, top + (h0 + 4 + (est - nado) / 2 - o.verh));
      break;
    }
    void hall.offsetWidth; hall.classList.remove('is-raschet');
  };
  const draw = () => {
    ring.style.transform = `translateZ(${R}px) rotateY(${ang}deg)`;
    items.forEach((c, i) => {
      const a = wrap ? Math.abs(mod(i * step - ang + 180, 360) - 180) : Math.abs(i * step - ang);
      const far = a > (innerWidth < 700 ? step * 1.5 : 62); // телефон: фронтальный и по соседу с боков
      if (c.classList.contains('pano-skryt') !== far) c.classList.toggle('pano-skryt', far);
      if (far) return;
      // видимым соседям — уменьшенный постер сразу, чтобы экран не был чёрным до петли
      c.querySelectorAll('video[data-poster-mini]:not([poster])').forEach((v) => { v.poster = v.dataset.posterMini; });
    });
  };
  const tick = () => {
    const d = target - ang;
    if (Math.abs(d) < 0.02 || reduce.matches) { ang = target; draw(); raf = 0; return; }
    ang += d * 0.13; draw(); raf = requestAnimationFrame(tick);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };

  // Подпись: табличка (слова владельца, как есть) и «подробнее» фронтального автомата — копией
  const podpis = (c) => {
    const pl = c.querySelector('.cab-plaque'); const more = c.querySelector('.cab-more');
    cap.replaceChildren();
    // счётчик «7 / 24» и полоска положения — видно, далеко ли листаешь (слово Сергея 30.11)
    const schet = document.createElement('div'); schet.className = 'pano-schet';
    const idx = items.indexOf(c); const gotovyh = items.filter((x) => !x.classList.contains('is-pending')).length;
    const vr = c.classList.contains('is-pending');
    schet.innerHTML = `<span class="pano-schet-t">${vr ? `скоро · в разработке · ${idx - gotovyh + 1} / ${N - gotovyh}` : `${idx + 1} / ${gotovyh}`}</span><span class="pano-schet-p"><i style="width:${((idx + 1) / N) * 100}%"></i></span>`;
    const p = document.createElement('p'); p.className = 'pano-plaque'; p.textContent = pl ? pl.textContent.trim() : '';
    cap.append(schet, p);
    cap.classList.toggle('is-skoro', vr);
    if (more) { const m = more.cloneNode(true); m.removeAttribute('open'); cap.append(m); }
    cap.style.setProperty('--neon', getComputedStyle(c).getPropertyValue('--neon'));
  };
  // Петли играют у всех видимых автоматов; порядок — от фронтального к краям (так их и грузит очередь)
  const petli = () => {
    const on = []; const off = [];
    items.map((c, i) => [c, i]).sort((x, y) => Math.abs(rel(x[1])) - Math.abs(rel(y[1]))).forEach(([c, i]) => {
      const r = c.getBoundingClientRect(); // в дуге, но за краем окна (телефон) — не грузим
      // играют фронтальный и два соседа; крайние видимые — постер (вес первого экрана)
      const vid = Math.abs(rel(i)) <= 1 && !c.classList.contains('pano-skryt') && r.width > 0 && r.right > 8 && r.left < innerWidth - 8;
      c.querySelectorAll('video').forEach((v) => (vid ? on : off).push(v));
    });
    dispatchEvent(new CustomEvent('arkada-petli', { detail: { on, off } }));
  };
  const settle = () => {
    const idx = mod(cur, N); const c = items[idx];
    if (!c) return;
    items.forEach((x, j) => x.classList.toggle('is-front', j === idx));
    postavitKartochki();
    if (live !== idx || liveN !== N) { live = idx; liveN = N; podpis(c); } // N меняется при «ещё N в работе» — счётчик заново
    hall.style.setProperty('--pano-c', getComputedStyle(c).getPropertyValue('--neon'));
    count.textContent = `${idx + 1} из ${N}`; // скрыт CSS при дуге, читается экранным диктором
    prevBtn.disabled = !wrap && idx === 0; nextBtn.disabled = !wrap && idx === N - 1;
    petli();
  };
  const go = (k) => {
    if (!N) return;
    cur = wrap ? k : Math.max(0, Math.min(N - 1, k));
    target = cur * step; kick(); settle();
  };

  // Палец и мышь: тянуть стену; после перетаскивания щелчок гасится
  let drag = null; let swallow = false; let nazhat = { t: 0, d: 0 };
  hall.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('summary, .cab-more-in, .pano-cap')) return;
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, a0: ang, on: false }; swallow = false;
    // какой автомат был под пальцем и был ли он фронтальным — решается здесь, до фокуса и клика
    const c = e.target.closest('.hall-track > *');
    nazhat = { t: performance.now(), d: c ? rel(items.indexOf(c)) : 0 };
  });
  hall.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0;
    if (!drag.on) {
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(e.clientY - drag.y0)) return;
      drag.on = true; hall.classList.add('is-drag');
      try { hall.setPointerCapture(e.pointerId); } catch (err) { /* синтетический указатель */ }
    }
    cancelAnimationFrame(raf); raf = 0;
    const lim = wrap ? 1e9 : (N - 1) * step;
    ang = target = Math.max(wrap ? -1e9 : -step * 0.4, Math.min(lim + step * 0.4, drag.a0 - (dx / (W * 1.12)) * step)); // кольцо — без упора у первого (слово Сергея 30.11)
    draw();
  });
  const up = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; hall.classList.remove('is-drag');
    if (!d.on) return;
    swallow = true;
    // заметный свайп (больше 12% шага) — шаг в его сторону, даже если не дотянул до половины
    const m = ang - d.a0;
    go(Math.abs(m) > step * 0.12 && Math.abs(m) < step * 0.5 ? Math.round(d.a0 / step) + Math.sign(m) : Math.round(ang / step));
  };
  hall.addEventListener('pointerup', up);
  hall.addEventListener('pointercancel', up);
  hall.addEventListener('click', (e) => {
    if (swallow) { swallow = false; e.preventDefault(); e.stopPropagation(); return; }
    const c = e.target.closest('.hall-track > *');
    if (!c || e.target.closest('.vrabote-btn')) return;
    // боковой (по состоянию на нажатие) — только поворот к нему; фронтальный — переход
    const d = performance.now() - nazhat.t < 1500 ? nazhat.d : rel(items.indexOf(c));
    nazhat = { t: 0, d: 0 };
    if (d) { e.preventDefault(); e.stopPropagation(); go(cur + d); }
  }, true);
  hall.addEventListener('dragstart', (e) => e.preventDefault());
  // Колесо и тачпад: стена едет за жестом, пауза 140 мс — доводка к ближайшему автомату
  let wheelT = 0; let wheelA0 = 0;
  hall.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.target.closest('.cab-more-in')) return;
    let d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (e.deltaMode === 1) d *= 40;
    e.preventDefault();
    cancelAnimationFrame(raf); raf = 0;
    const lim = wrap ? 1e9 : (N - 1) * step;
    if (!wheelT) wheelA0 = ang;
    ang = target = Math.max(wrap ? -1e9 : -step * 0.4, Math.min(lim + step * 0.4, ang + (d / (W * 1.12)) * step));
    draw();
    clearTimeout(wheelT);
    // один щелчок колеса (≈ 8° при шаге 28°) — тоже шаг: сдвиг меньше половины, но заметный, доводится вперёд, а не назад
    wheelT = setTimeout(() => { wheelT = 0; const m = ang - wheelA0; go(Math.abs(m) > step * 0.12 && Math.abs(m) < step * 0.5 ? Math.round(wheelA0 / step) + Math.sign(m) : Math.round(ang / step)); }, 140);
  }, { passive: false });
  hall.addEventListener('pano-shag', (e) => go(cur + e.detail));
  hall.addEventListener('pano-pokaz', () => { geo(); settle(); });
  hall.addEventListener('focusin', (e) => {
    if (performance.now() - nazhat.t < 1500) return; // фокус от нажатия — поворот решит клик
    const c = e.target.closest('.hall-track > *');
    if (c && items.includes(c) && rel(items.indexOf(c))) go(cur + rel(items.indexOf(c)));
  });
  // «ещё N в работе» — не место автомата в стене, а маленькая ссылка под стеной (слово владельца):
  // раскрывает автоматы в работе в конец дуги и поворачивает к первому из них
  const tileBtn = hall.querySelector('[data-vrabote]');
  if (tileBtn) {
    const label = tileBtn.firstChild.textContent.trim();
    tileBtn.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      const open = tileBtn.getAttribute('aria-expanded') !== 'true';
      tileBtn.setAttribute('aria-expanded', String(open));
      tileBtn.firstChild.textContent = open ? 'свернуть ' : `${label} `;
      ring.querySelectorAll('.cab.is-pending').forEach((c) => { c.hidden = !open; });
      geo();
      const k = items.findIndex((c) => c.classList.contains('is-pending'));
      go(open && k >= 0 ? k : 0);
    }, true);
  }
  addEventListener('resize', () => { geo(); settle(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { geo(); settle(); });
  geo(); settle();
})();
