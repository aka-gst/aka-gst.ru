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
    const r = Number(art.dataset.rast) || 1;
    const u = JSON.parse(art.dataset.ugly);
    const cx = u.reduce((s, p) => s + p[0], 0) / 4; const cy = u.reduce((s, p) => s + p[1], 0) / 4;
    const q = u.map(([x, y]) => [(cx + (x - cx) * r) * k, (cy + (y - cy) * r) * k]);
    const m = (qq, W, H) => `matrix3d(${gomografiya(qq, W, H).map((n) => +n.toFixed(6)).join(',')})`;
    art.querySelectorAll('.cab-nat').forEach((el) => { el.style.transform = m(q, 896, 560); }); // слой 16:10, как петли
    art.querySelectorAll('.cab-vyv-zona[data-ugly-vyv]').forEach((zona) => {
      const zw = zona.offsetWidth;
      zona.style.transform = m(JSON.parse(zona.dataset.uglyVyv).map(([x, y]) => [x * k, y * k]), zw, 120);
      // название не шире вывески (и у бегущей — в фазе «стоит» целиком): кегль вниз до влезания
      zona.style.setProperty('--zw', `${zw}px`);
      const t = zona.querySelector('.cab-vyv-tekst');
      if (t && !t.dataset.vlez) {
        t.dataset.vlez = '1'; let f = parseFloat(getComputedStyle(t).fontSize) || 88;
        const dolya = zona.classList.contains('kn-kolpachok') ? 0.98 : 0.9;
        while (f > 30 && t.scrollWidth > zw * dolya) { f -= 4; t.style.fontSize = `${f}px`; }
      }
    });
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
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver((entries) => entries.forEach((e) => postavit(e.target)));
    arts.forEach((a) => ro.observe(a));
  } else {
    const all = () => arts.forEach(postavit);
    addEventListener('resize', all); all();
  }
})();
