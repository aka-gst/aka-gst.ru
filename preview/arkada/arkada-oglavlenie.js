// «Аркадный зал», зал «Рассказы» — оглавление (по направлению 2 Fable): журнальный список слева, полоса
// с обложкой и большим номером справа. Мышь: наведение на строку показывает рассказ, щелчок — открывает.
// Палец: первое касание строки показывает, второе — открывает; «Читать» открывает сразу.
// ←/→ и ‹ ›, колесо и тачпад — соседний рассказ. Не влезает весь список (телефон, низкое окно) — показывается
// страница строк вокруг показанного: на телефоне стоя 4 (на коротком 3), иначе — сколько влезет по 24 px.
(() => {
  const hall = document.getElementById('zal-rasskazy');
  if (!hall || !hall.classList.contains('og')) return;
  hall.dataset.svoy = 'oglavlenie';
  const rows = [...hall.querySelectorAll('.og-row')];
  const obl = [...hall.querySelectorAll('.og-obl')];
  const stati = [...hall.querySelectorAll('.og-st')];
  const str = hall.querySelector('.og-str');
  const spisok = hall.querySelector('.og-spisok');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const uzkiy = matchMedia('(max-width: 899px) and (orientation: portrait)');
  let palec = false; let bylo = -1; // последнее нажатие — пальцем или пером: первое касание строки только показывает
  const N = rows.length;
  let cur = -1; let hovT = 0;

  let per = N;
  const vysota = () => {
    if (uzkiy.matches) { per = innerHeight < 700 ? 3 : 4; spisok.style.removeProperty('--row-h'); return; }
    if (!spisok.clientHeight) return;
    const niz = spisok.querySelector('.og-niz');
    const mesto = spisok.clientHeight - (niz ? niz.offsetHeight : 0);
    per = Math.max(3, Math.min(N, Math.floor(mesto / 44))); // строка не ниже 44 px
    spisok.style.setProperty('--row-h', `${Math.min(78, mesto / per)}px`);
  };
  const okno = () => { // видна страница строк, где показанный
    const s = Math.floor(Math.max(0, cur) / per) * per;
    rows.forEach((r, i) => r.classList.toggle('is-skryt', i < s || i >= s + per));
    str.textContent = `${s + 1}–${Math.min(N, s + per)} из ${N}`;
    hall.querySelector('[data-og="-1"]').disabled = s === 0;
    hall.querySelector('[data-og="1"]').disabled = s + per >= N;
  };
  const show = (k, first = false) => {
    k = Math.max(0, Math.min(N - 1, k));
    if (k === cur) return;
    cur = k;
    const img = obl[k];
    const src = uzkiy.matches ? img.dataset.srcTh : img.dataset.src;
    if (img.getAttribute('src') !== src) img.src = src;
    obl.forEach((o, i) => { o.classList.toggle('is-on', i === k); o.classList.remove('is-in'); });
    stati.forEach((s, i) => { s.hidden = i !== k; });
    rows.forEach((r, i) => r.classList.toggle('on', i === k));
    if (!first && !reduce.matches) { void img.offsetWidth; img.classList.add('is-in'); }
    okno();
  };
  rows.forEach((r, i) => {
    r.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      clearTimeout(hovT); hovT = setTimeout(() => show(i), 90);
    });
    r.addEventListener('focus', () => show(i));
    // решение — по состоянию на нажатие: фокус от касания успевает показать строку раньше клика
    r.addEventListener('pointerdown', (e) => { palec = e.pointerType !== 'mouse'; bylo = cur; });
    r.addEventListener('click', (e) => { if (palec && bylo !== i) { e.preventDefault(); show(i); } palec = false; });
  });
  hall.addEventListener('pano-shag', (e) => show(cur + e.detail));
  // список рассказов вертикальный — ↑/↓ листают его так же, как ← → (Сергей 07.12)
  addEventListener('keydown', (e) => { if (!hall.offsetParent || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || e.target.closest('input, textarea, select')) return; e.preventDefault(); if (e.target.closest('.tabs')) e.target.blur(); show(cur + (e.key === 'ArrowDown' ? 1 : -1)); });
  // ‹ › у списка — на страницу назад/вперёд (показывается первый рассказ страницы)
  hall.querySelectorAll('[data-og]').forEach((b) => b.addEventListener('click', () => {
    const s = Math.floor(cur / per) * per + Number(b.dataset.og) * per;
    if (s >= 0 && s < N) show(s);
  }));
  hall.addEventListener('pano-pokaz', () => { vysota(); if (cur < 0) show(0, true); else okno(); });
  let wl = 0;
  hall.addEventListener('wheel', (e) => {
    if (e.ctrlKey) return;
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    e.preventDefault();
    const t = Date.now();
    if (Math.abs(d) < 8 || t - wl < 300) return;
    wl = t; show(cur + (d > 0 ? 1 : -1));
  }, { passive: false });
  let sx = null; let sy = 0;
  hall.querySelector('.og-ramka').addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; });
  addEventListener('pointerup', (e) => {
    if (sx === null) return;
    const dx = e.clientX - sx; const dy = e.clientY - sy; sx = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) show(cur + (dx < 0 ? 1 : -1));
  });
  addEventListener('resize', () => { if (hall.offsetParent) { vysota(); okno(); } });
})();
