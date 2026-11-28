// «Аркадный зал», зал «Игры» — панорама (по «Панораме» Fable): автоматы стоят дугой вокруг зрителя,
// стена вращается пальцем, мышью, колесом и тачпадом (deltaX и deltaY), стрелками и кнопками ‹ ›.
// Петли играют только у фронтального автомата и двух соседей (событие arkada-petli → arkada.js).
// Табличка и «подробнее» фронтального автомата — в подписи под стеной. Клик по боковому — поворот к нему,
// по фронтальному — в игру. Подключается раньше arkada.js: ставит data-panorama, и arkada.js отдаёт зал ей.
(() => {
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
  const cap = document.createElement('div');
  cap.className = 'pano-cap';
  cap.setAttribute('aria-live', 'polite');
  hall.append(cap);

  let items = []; let N = 0; let step = 30; let R = 0; let W = 0;
  let cur = 0; let ang = 0; let target = 0; let raf = 0; let live = -1; let wrap = false;
  const mod = (a, n) => ((a % n) + n) % n;
  const rel = (k) => { let d = k - mod(cur, N); if (wrap) { if (d > N / 2) d -= N; if (d < -N / 2) d += N; } return d; };

  const geo = () => {
    items = [...ring.children].filter((c) => !c.hidden);
    N = items.length;
    wrap = N >= 13; // кольцо, как в «Панораме» Fable: «ещё N в работе» — сосед Мухи слева
    const hH = hall.clientHeight; const vw = innerWidth;
    if (!hH) return;
    const capH = cap.offsetHeight + 8; // высота подписи задана в CSS — шрифты стену не двигают
    // пропорция рамки арта — общая на набор (--art-ar ставит сборщик): все корпуса стоят на одном полу
    const AR = parseFloat(getComputedStyle(hall).getPropertyValue('--art-ar')) || 0.625;
    // Герой (Муха) крупнее в k раз от пола: его верх (вывеска) — доля f высоты рамки; влезть должен он
    const g = ring.querySelector('.cab--geroj');
    const k = g ? parseFloat(getComputedStyle(g).getPropertyValue('--geroj')) || 1 : 1;
    const vyv = g && g.querySelector('.cab-vyv');
    const f = vyv ? 1 - (parseFloat(vyv.style.top) / 100 - 0.05) : 1;
    const mesto = hH - capH; const pol = 0.08; // под полом — отражение
    const H0 = Math.min(mesto / (1 + pol), mesto / (k * f + pol));
    W = Math.min(H0 * AR, vw < 700 ? (vw - 24) / k : 440);
    const Hc = W / AR;
    hall.style.setProperty('--pano-w', `${W}px`);
    // пол — у подписи (с запасом на отражение); все карточки стоят на нём, герой растёт вверх от пола
    const vys = Hc * Math.max(1, k * f); const svob = Math.max(0, mesto - vys - Hc * pol);
    hall.style.setProperty('--pano-top', `${svob / 2 + vys - Hc}px`);
    const slots = Math.max(N, 13);
    step = 360 / slots;
    R = (W / 2 / Math.tan(Math.PI / slots)) * 1.12;
    // герой масштабируется самой карточкой (от пола): масштаб вложенного слоя в 3D обрезается рамкой карточки
    items.forEach((c, i) => { c.style.transform = `rotateY(${-i * step}deg) translateZ(${-R}px)${c === g ? ` scale(${k})` : ''}`; });
    hall.style.perspective = `${vw < 700 ? 820 : 1500}px`;
    ang = target = cur * step;
    draw();
    hall.dataset.gotovo = '';
  };
  const draw = () => {
    ring.style.transform = `translateZ(${R}px) rotateY(${ang}deg)`;
    items.forEach((c, i) => {
      const a = wrap ? Math.abs(mod(i * step - ang + 180, 360) - 180) : Math.abs(i * step - ang);
      const far = a > 62;
      if (c.classList.contains('pano-skryt') !== far) c.classList.toggle('pano-skryt', far);
      if (far) return;
      c.style.setProperty('--tem', Math.min(0.72, (a / step) * 0.5).toFixed(3));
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
    const p = document.createElement('p'); p.className = 'pano-plaque'; p.textContent = pl ? pl.textContent.trim() : '';
    cap.append(p);
    if (more) { const m = more.cloneNode(true); m.removeAttribute('open'); cap.append(m); }
    cap.style.setProperty('--neon', getComputedStyle(c).getPropertyValue('--neon'));
  };
  const petli = () => {
    const on = []; const off = [];
    items.forEach((c, i) => {
      const near = Math.abs(rel(i)) <= 1;
      c.querySelectorAll('video').forEach((v) => (near ? on : off).push(v));
    });
    dispatchEvent(new CustomEvent('arkada-petli', { detail: { on, off } }));
  };
  const settle = () => {
    const idx = mod(cur, N); const c = items[idx];
    if (!c) return;
    items.forEach((x, j) => x.classList.toggle('is-front', j === idx));
    if (live !== idx) { live = idx; podpis(c); }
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
    ang = target = Math.max(-step * 0.4, Math.min(lim + step * 0.4, drag.a0 - (dx / (W * 1.12)) * step));
    draw();
  });
  const up = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; hall.classList.remove('is-drag');
    if (!d.on) return;
    swallow = true;
    go(Math.round(ang / step));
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
  let wheelT = 0;
  hall.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.target.closest('.cab-more-in')) return;
    let d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (e.deltaMode === 1) d *= 40;
    e.preventDefault();
    cancelAnimationFrame(raf); raf = 0;
    const lim = wrap ? 1e9 : (N - 1) * step;
    ang = target = Math.max(-step * 0.4, Math.min(lim + step * 0.4, ang + (d / (W * 1.12)) * step));
    draw();
    clearTimeout(wheelT);
    wheelT = setTimeout(() => go(Math.round(ang / step)), 140);
  }, { passive: false });
  hall.addEventListener('pano-shag', (e) => go(cur + e.detail));
  hall.addEventListener('pano-pokaz', () => { geo(); settle(); });
  hall.addEventListener('focusin', (e) => {
    if (performance.now() - nazhat.t < 1500) return; // фокус от нажатия — поворот решит клик
    const c = e.target.closest('.hall-track > *');
    if (c && items.includes(c) && rel(items.indexOf(c))) go(cur + rel(items.indexOf(c)));
  });
  // «ещё N в работе»: раскрыть автоматы в работе прямо в стену
  const tileBtn = ring.querySelector('[data-vrabote]');
  if (tileBtn) {
    const label = tileBtn.firstChild.textContent.trim();
    tileBtn.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (rel(items.indexOf(tileBtn.closest('.cab-tile')))) { go(cur + rel(items.indexOf(tileBtn.closest('.cab-tile')))); return; }
      const open = tileBtn.getAttribute('aria-expanded') !== 'true';
      tileBtn.setAttribute('aria-expanded', String(open));
      tileBtn.firstChild.textContent = open ? 'свернуть ' : `${label} `;
      ring.querySelectorAll('.cab.is-pending').forEach((c) => { c.hidden = !open; });
      const k = items.indexOf(tileBtn.closest('.cab-tile'));
      geo(); go(open ? k + 1 : k);
    }, true);
  }
  addEventListener('resize', () => { geo(); settle(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { geo(); settle(); });
  geo(); settle();
})();
