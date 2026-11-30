// «Аркадный зал»: петля (или кадр) натягивается на 4 угла дыры экрана арта — гомография в matrix3d.
// Углы — в px обреза арта (data-ugly, ширина data-w), раздуваются от центра в data-rast раз, чтобы закрыть
// рваные края дыры; лишнее прячет маска дыры (.cab-ekran) и сам арт поверх. Пересчёт — при смене размера.
// Так же натягивается вывеска (.cab-vyv-zona, 600×120) на 4 угла зоны вывески арта (data-ugly-vyv).
(() => {
  const gomografiya = (q, W, H) => {
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
    const dx1 = x1 - x2; const dx2 = x3 - x2; const dy1 = y1 - y2; const dy2 = y3 - y2;
    const sx = x0 - x1 + x2 - x3; const sy = y0 - y1 + y2 - y3; const det = dx1 * dy2 - dx2 * dy1;
    const g = (sx * dy2 - dx2 * sy) / det; const h = (dx1 * sy - sx * dy1) / det;
    const a = x1 - x0 + g * x1; const b = x3 - x0 + h * x3; const d = y1 - y0 + g * y1; const e = y3 - y0 + h * y3;
    return [a / W, d / W, 0, g / W, b / H, e / H, 0, h / H, 0, 0, 1, 0, x0, y0, 0, 1];
  };
  const postavit = (art) => {
    const w = art.clientWidth;
    if (!w) return; // зал скрыт — посчитаем, когда покажут
    const k = w / Number(art.dataset.w);
    // Кадр уходит под бортик корпуса минимум на 3% с каждой стороны: арт лежит сверху и перекрывает края,
    // стекло закрыто целиком (30.11: обрез точно по углам оставлял тёмную полосу стекла и плоский край)
    const r = Math.max(Number(art.dataset.rast) || 1, 1.06);
    const u = JSON.parse(art.dataset.ugly);
    const cx = u.reduce((s, p) => s + p[0], 0) / 4; const cy = u.reduce((s, p) => s + p[1], 0) / 4;
    const q = u.map(([x, y]) => [(cx + (x - cx) * r) * k, (cy + (y - cy) * r) * k]);
    // Центр и полуоси стекла — для виньетки (arkada-art.css, .cab-ekran::before), в % арта
    const W0 = Number(art.dataset.w); const H0 = art.querySelector('.cab-ekran').offsetHeight / k || W0 * 1.6;
    art.style.setProperty('--ecx', `${(cx / W0) * 100}%`); art.style.setProperty('--ecy', `${(cy / H0) * 100}%`);
    art.style.setProperty('--erx', `${((Math.max(...u.map((p) => p[0])) - Math.min(...u.map((p) => p[0]))) / 2 / W0) * 100}%`);
    art.style.setProperty('--ery', `${((Math.max(...u.map((p) => p[1])) - Math.min(...u.map((p) => p[1]))) / 2 / H0) * 100}%`);
    const m = (qq, W, H) => `matrix3d(${gomografiya(qq, W, H).map((n) => +n.toFixed(6)).join(',')})`;
    // верхние 6% кадра (кнопки сайта в играх: «‹ НА САЙТ», пауза) уводятся выше стекла — под арт и маску; HUD игры остаётся.
    // Растяжение по вертикали до натяжки — работает везде, в том числе в Safari (object-view-box там нет).
    const SREZ = 0.06 * 560; const SREZ_T = ` scale(1, ${(560 / (560 - SREZ)).toFixed(5)}) translateY(${-SREZ}px)`;
    art.querySelectorAll('.cab-nat').forEach((el) => { el.style.transform = m(q, 896, 560) + SREZ_T; }); // слой 16:10, как петли
    art.querySelectorAll('.cab-vyv-zona[data-ugly-vyv]').forEach((zona) => {
      const zw = zona.offsetWidth;
      zona.style.transform = m(JSON.parse(zona.dataset.uglyVyv).map(([x, y]) => [x * k, y * k]), zw, 120);
      zona.style.setProperty('--zw', `${zw}px`);
      vlezt(zona, zw);
    });
  };
  // Кегль надписи — по реальной ширине глифов (span без сжатия), заново при каждом расчёте и после загрузки
  // шрифтов (раньше подгонялось один раз до загрузки: узкий запасной шрифт влезал, настоящий — нет, и слой
  // с overflow:hidden срезал буквы). Вывеска — до 90% ширины зоны. Колпачок (data-krug = доли радиуса,
  // которые занимает зона по ширине и высоте): углы текста — внутри 0,76 r (лицо колпачка без кольца ≈ 0,85 r, поле 10%).
  const izm = document.createElement('canvas').getContext('2d');
  const vlezt = (zona, zw) => {
    const t = zona.querySelector('.cab-vyv-tekst'); if (!t || !zw) return;
    if (!t.dataset.f0) t.dataset.f0 = parseFloat(getComputedStyle(t).fontSize) || 88;
    let f = Number(t.dataset.f0); t.style.fontSize = `${f}px`;
    const krug = zona.dataset.krug && zona.dataset.krug.split(',').map(Number);
    const vlez = () => {
      const tw = t.scrollWidth; const th = t.offsetHeight;
      if (!krug) {
        // высота — по самим глифам (canvas measureText): поле 10% сверху и снизу таблички/вывески
        const cs = getComputedStyle(t); izm.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        const mt = izm.measureText(t.textContent || '');
        return tw <= zw * 0.9 && (mt.actualBoundingBoxAscent + mt.actualBoundingBoxDescent) <= 120 * 0.8;
      }
      const a = (tw / 2 / zw) * krug[0]; const b = (th / 2 / 120) * krug[1];
      return Math.hypot(a, b) <= 0.76 && th <= 120; // r у оператора — с хромовым кольцом; лицо колпачка ≈ 0,85 r, поле 10%
    };
    while (f > 12 && !vlez()) { f -= 2; t.style.fontSize = `${f}px`; }
  };
  const arts = document.querySelectorAll('.cab-art[data-ugly]');
  // Нажатие кнопки «ИГРАТЬ»: в круге колпачка (c, r из разметки) — показать слой «нажато» до отпускания
  arts.forEach((art) => {
    const kn = art.querySelector('.cab-knopka-sloi[data-c]'); if (!kn) return;
    const [[kx, ky], kr] = JSON.parse(kn.dataset.c);
    const otpustit = () => art.classList.remove('is-nazh');
    art.addEventListener('pointerdown', (e) => {
      const r = art.getBoundingClientRect(); const k = r.width / Number(art.dataset.w);
      if (Math.hypot(e.clientX - r.left - kx * k, e.clientY - r.top - ky * k) <= kr * k * 1.15) art.classList.add('is-nazh');
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => art.addEventListener(t, otpustit));
    addEventListener('pagehide', otpustit);
  });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => arts.forEach(postavit));
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver((entries) => entries.forEach((e) => postavit(e.target)));
    arts.forEach((a) => ro.observe(a));
  } else {
    const all = () => arts.forEach(postavit);
    addEventListener('resize', all); all();
  }
})();
