// «Аркадный зал»: вкладки залов, листание автоматов своим кодом (колесо и тачпад, перетаскивание
// с инерцией и доводкой, клавиши ←/→; прилипающая и плавная прокрутка на сайте запрещены),
// петли только в зоне видимости, «подробнее» вниз, «ещё N в работе», форма «Написать».
// Звук автоматов — arkada-zvuk.js, натяжка петли на экран арта — arkada-ekran.js.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const saveData = !!(navigator.connection && navigator.connection.saveData);
  const stage = document.querySelector('.stage');
  if (!stage) return;
  const tabs = [...stage.querySelectorAll('[data-tab]')];
  const napisatBtn = stage.querySelector('[data-napisat]');
  const count = stage.querySelector('.ctrl-count');
  const [prevBtn, nextBtn] = stage.querySelectorAll('.ctrl-btn');

  // ── Петли: играют все видимые экраны (слово владельца: «где анимации»). До загрузки страницы — только
  // первый экран Мухи (её подложка видна сразу); после load петли ставятся в очередь по порядку
  // события (стена шлёт от центра к краям) и грузятся по одной: следующая — когда предыдущая готова
  // играть или через 1,5 с. «Меньше движения» и экономия трафика — только постер.
  const motion = () => !reduce.matches && !saveData;
  let loaded = document.readyState === 'complete';
  const waiting = new Set();
  let ochered = Promise.resolve();
  const zapustit = (v) => { const p = v.play(); if (p && p.catch) p.catch(() => {}); };
  const play = (v) => {
    if (!motion()) { if (!v.poster && v.dataset.poster) v.poster = v.dataset.poster; return; }
    if (!loaded) { waiting.add(v); return; }
    if (v.dataset.ready) { zapustit(v); return; }
    v.dataset.ready = '1';
    ochered = ochered.then(() => new Promise((gotovo) => {
      if (!v.dataset.on) { delete v.dataset.ready; gotovo(); return; } // ушёл из вида, пока ждал — не грузим
      const ss = v.querySelectorAll('source[data-src]');
      if (ss.length) { ss.forEach((x) => { x.src = x.dataset.src; }); v.load(); } else v.src = v.dataset.src;
      v.addEventListener('canplay', gotovo, { once: true });
      setTimeout(gotovo, 1500);
      zapustit(v);
    }));
  };
  addEventListener('load', () => setTimeout(() => { loaded = true; const vse = [...waiting]; waiting.clear(); vse.forEach((v) => { if (v.dataset.on) play(v); }); }, 300));
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting && e.intersectionRatio >= 0.5) { e.target.dataset.on = '1'; play(e.target); }
        else { delete e.target.dataset.on; e.target.pause(); }
      }
    }, { threshold: [0, 0.5] });
    // В залах со своим ведущим (панорама, трейлер — data-svoy) петлями управляет он: событие arkada-petli
    document.querySelectorAll('video[data-src]').forEach((v) => { if (!v.closest('[data-svoy]')) io.observe(v); });
  }
  addEventListener('arkada-petli', (e) => {
    e.detail.off.forEach((v) => { delete v.dataset.on; waiting.delete(v); v.pause(); });
    e.detail.on.forEach((v) => { v.dataset.on = '1'; play(v); });
  });
  // Экран Мухи: картинка-подложка видна сразу, ролик проявляется, когда пошли кадры
  document.querySelectorAll('video[data-podlozhka]').forEach((v) => v.addEventListener('playing', () => v.classList.add('is-on')));

  // ── «Подробнее»: раскрывается вниз под табличкой; места нет — поверх автомата, кнопка видна ──
  const closeMore = (except) => document.querySelectorAll('details.cab-more[open]').forEach((d) => { if (d !== except) d.open = false; });
  document.querySelectorAll('details.cab-more').forEach((d) => d.addEventListener('toggle', () => {
    if (!d.open) return;
    closeMore(d);
    const box = d.querySelector('.cab-more-in');
    const cab = d.closest('.cab');
    if (!cab) return; // «подробнее» вне автомата (трейлер, подпись панорамы) раскрывается своим CSS
    const hall = d.closest('.hall');
    box.style.top = ''; box.style.bottom = ''; box.style.maxHeight = '';
    const below = hall.getBoundingClientRect().bottom - cab.getBoundingClientRect().bottom - 12;
    if (below >= 120) { box.style.maxHeight = `${below}px`; return; }
    const btn = cab.querySelector('.cab-btn');
    const cb = cab.getBoundingClientRect();
    box.style.top = `${Math.max(0, hall.getBoundingClientRect().top - cb.top) + 4}px`;
    box.style.bottom = `${cb.bottom - btn.getBoundingClientRect().top + 4}px`;
  }));
  // Тап мимо открытого «подробнее» только закрывает его: следующий щелчок (ссылка автомата под пальцем) гасится
  let glotat = false;
  document.addEventListener('pointerdown', (e) => {
    if (e.target.closest('details.cab-more') || !document.querySelector('details.cab-more[open]')) return;
    closeMore(); glotat = true; setTimeout(() => { glotat = false; }, 700);
  }, true);
  document.addEventListener('click', (e) => { if (glotat) { glotat = false; e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMore(); });

  // ── Табличка: слова Сергея целиком, не прячем и не режем. Не влезла — кегль меньше (до 3 строк);
  //    всё равно не влезла — табличка растёт по высоте и получает data-tesno (это видит проверка) ──
  const fit = () => document.querySelectorAll('.hall .cab-plaque').forEach((pl) => {
    if (!pl.offsetParent) return;
    pl.classList.remove('is-small', 'is-tiny'); delete pl.dataset.tesno;
    const room = () => { const cs = getComputedStyle(pl); return parseFloat(cs.minHeight) - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom); };
    const over = () => pl.firstElementChild.offsetHeight > room() + 1 || pl.firstElementChild.scrollWidth > pl.clientWidth + 1;
    if (over()) pl.classList.add('is-small');
    if (over()) { pl.classList.remove('is-small'); pl.classList.add('is-tiny'); }
    if (over()) pl.dataset.tesno = '1';
  });

  // ── Ряд: x — сдвиг влево, точки доводки — левые края видимых элементов ──
  const halls = new Map();
  const shownHall = () => document.getElementById(`zal-${stage.dataset.active}`);
  const st = (hall) => {
    if (!halls.has(hall)) halls.set(hall, { x: 0, raf: 0, track: hall.firstElementChild });
    return halls.get(hall);
  };
  const geom = (hall) => {
    const s = st(hall);
    const cs = getComputedStyle(hall);
    const viewW = hall.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const items = [...s.track.children].filter((c) => c.offsetParent);
    const cabs = items.filter((c) => c.classList.contains('cab'));
    const max = Math.max(0, s.track.scrollWidth - viewW);
    const points = [...new Set(items.map((c) => Math.min(c.offsetLeft, max)))].sort((a, b) => a - b);
    return { cabs, max, points, viewW };
  };
  const nearest = (points, x) => points.reduce((b, p, i) => (Math.abs(p - x) < Math.abs(points[b] - x) ? i : b), 0);
  // Зал со своим ведущим (arkada-panorama.js, arkada-trejler.js, arkada-oglavlenie.js): шаги и показ — ему
  const pano = (hall) => hall && hall.dataset.svoy !== undefined;
  const render = (hall) => {
    if (pano(hall)) { if (hall === shownHall()) hall.dispatchEvent(new Event('pano-pokaz')); return; }
    const s = st(hall);
    s.track.style.setProperty('--x', `${-s.x}px`);
    if (hall !== shownHall() || hall.id === 'zal-napisat') return;
    const g = geom(hall);
    const vis = g.cabs.map((c, k) => [k, c.offsetLeft - s.x, c.offsetWidth])
      .filter(([, l, w]) => l >= -2 && l + w <= g.viewW + 2).map(([k]) => k);
    const a = vis.length ? vis[0] + 1 : 1; const b = vis.length ? vis[vis.length - 1] + 1 : 1;
    // В кадре одна плитка «ещё N в работе» — автомата нет, счётчик так и говорит
    count.textContent = !vis.length ? 'в работе' : a === b ? `${a} из ${g.cabs.length}` : `${a}–${b} из ${g.cabs.length}`;
    prevBtn.disabled = s.x <= 1;
    nextBtn.disabled = s.x >= g.max - 1;
  };
  const animateTo = (hall, target) => {
    const s = st(hall);
    cancelAnimationFrame(s.raf);
    closeMore();
    if (reduce.matches) { s.x = target; render(hall); return; }
    const tick = () => {
      s.x += (target - s.x) * 0.2;
      if (Math.abs(target - s.x) < 0.5) s.x = target;
      render(hall);
      if (s.x !== target) s.raf = requestAnimationFrame(tick);
    };
    s.raf = requestAnimationFrame(tick);
  };
  // Доводка: к ближайшей точке; если жест сдвинул ряд заметно, а ближайшая — та же, шаг в сторону жеста
  const settle = (hall, from, projected) => {
    const s = st(hall);
    const { points } = geom(hall);
    const start = nearest(points, from);
    let i = nearest(points, projected === undefined ? s.x : projected);
    const moved = s.x - from;
    if (i === start && Math.abs(moved) > 40) i = start + Math.sign(moved);
    i = Math.max(0, Math.min(points.length - 1, i));
    animateTo(hall, points[i]);
  };
  const step = (d) => {
    const hall = shownHall();
    if (pano(hall)) { hall.dispatchEvent(new CustomEvent('pano-shag', { detail: d })); return; }
    if (!hall || hall.id === 'zal-napisat') return;
    const s = st(hall);
    const { points } = geom(hall);
    animateTo(hall, points[Math.max(0, Math.min(points.length - 1, nearest(points, s.x) + d))]);
  };
  const rubber = (x, max) => (x < 0 ? x / 3 : x > max ? max + (x - max) / 3 : x);

  document.querySelectorAll('#zal-igry, #zal-rabota, #zal-rasskazy').forEach((hall) => {
    if (pano(hall)) return; // листание панорамы — arkada-panorama.js
    const s = st(hall);
    const track = s.track;
    // Колесо и тачпад: горизонтальный жест двумя пальцами (deltaX) и обычное колесо (deltaY) листают ряд,
    // страница не едет. Инерцию тачпада даёт система (поток событий после отрыва); пауза 140 мс — доводка.
    let wheelFrom = null; let wheelTimer = 0;
    hall.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.target.closest('.cab-more-in')) return; // щипок — масштаб; текст «подробнее» листается сам
      let d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (e.deltaMode === 1) d *= 40;
      e.preventDefault();
      cancelAnimationFrame(s.raf);
      if (wheelFrom === null) { wheelFrom = s.x; closeMore(); }
      s.x = Math.max(-80, Math.min(geom(hall).max + 80, s.x + d));
      render(hall);
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => { settle(hall, wheelFrom); wheelFrom = null; }, 140);
    }, { passive: false });

    // Палец и мышь: перетаскивание с инерцией; щелчок после перетаскивания гасится (ИГРАТЬ не нажмётся)
    let drag = null; let swallow = false;
    track.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('input, textarea, select, summary, .cab-more-in, .vrabote-btn')) return;
      swallow = false;
      cancelAnimationFrame(s.raf);
      drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, from: s.x, on: false, t: performance.now(), lx: s.x, v: 0 };
    });
    track.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x0;
      if (!drag.on) {
        if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(e.clientY - drag.y0)) return;
        drag.on = true;
        try { track.setPointerCapture(e.pointerId); } catch (err) { /* синтетический указатель — без захвата */ }
        track.classList.add('is-drag');
        closeMore();
      }
      s.x = rubber(drag.from - dx, geom(hall).max);
      const now = performance.now();
      drag.v = 0.8 * ((s.x - drag.lx) / Math.max(1, now - drag.t)) + 0.2 * drag.v;
      drag.t = now; drag.lx = s.x;
      render(hall);
    });
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag; drag = null;
      if (!d.on) return;
      track.classList.remove('is-drag');
      swallow = true;
      settle(hall, d.from, s.x + d.v * 220);
    };
    track.addEventListener('pointerup', end);
    track.addEventListener('pointercancel', end);
    track.addEventListener('click', (e) => { if (swallow) { e.preventDefault(); e.stopPropagation(); swallow = false; } }, true);
    track.addEventListener('dragstart', (e) => e.preventDefault());
    // Фокус клавиатурой на дальнем автомате — подвинуть ряд к нему
    track.addEventListener('focusin', (e) => {
      const el = e.target.closest('.cab, .cab-tile');
      if (!el) return;
      const g = geom(hall);
      const left = el.offsetLeft - s.x;
      if (left < 0 || left + el.offsetWidth > g.viewW) animateTo(hall, Math.min(el.offsetLeft, g.max));
    });
    // «ещё N в работе»: показать скрытые автоматы и подъехать к первому
    const tileBtn = track.querySelector('[data-vrabote]');
    if (tileBtn) tileBtn.dataset.label = tileBtn.firstChild.textContent.trim();
    if (tileBtn) tileBtn.addEventListener('click', () => {
      const open = tileBtn.getAttribute('aria-expanded') !== 'true';
      tileBtn.setAttribute('aria-expanded', String(open));
      tileBtn.firstChild.textContent = open ? 'свернуть ' : `${tileBtn.dataset.label} `;
      track.querySelectorAll('.cab.is-pending').forEach((c) => { c.hidden = !open; });
      fit();
      const first = track.querySelector('.cab.is-pending');
      const g = geom(hall);
      if (open && first) animateTo(hall, Math.min(first.offsetLeft, g.max));
      else animateTo(hall, Math.min(s.x, g.max));
    });
  });

  // ── Каскад появления: автоматы ряда входят по одному (0,09 с), один раз на зал, не дольше секунды ──
  const pokazany = new Set();
  const kaskad = (hall) => {
    if (!hall || pano(hall) || pokazany.has(hall) || reduce.matches) return;
    pokazany.add(hall);
    const vid = [...hall.querySelectorAll('.cab, .cab-tile')].filter((c) => c.offsetParent).slice(0, 11);
    vid.forEach((c, k) => { c.style.setProperty('--i', String(k)); c.classList.add('is-vhod'); });
    setTimeout(() => vid.forEach((c) => c.classList.remove('is-vhod')), 1400);
  };
  // ── Капсула активной вкладки переезжает (0,28 с) ──
  const kapsula = stage.querySelector('.tabs-kapsula');
  const kapsulu = () => {
    if (!kapsula) return;
    const t = tabs.find((x) => x.getAttribute('aria-selected') === 'true' && x.offsetParent);
    kapsula.style.opacity = t ? '1' : '0';
    // Черта под активной вкладкой (высота — в CSS)
    if (t) { kapsula.style.width = `${t.offsetWidth}px`; kapsula.style.transform = `translate(${t.offsetLeft}px, ${t.offsetTop + t.offsetHeight - kapsula.offsetHeight}px)`; }
  };

  // ── Вкладки и «Написать» ──
  const select = (id) => {
    stage.dataset.active = id;
    // Петли скрытых залов — на паузу; показанный зал включит свои сам
    const skryty = [...document.querySelectorAll('.hall video')].filter((v) => !v.closest(`#zal-${id}`));
    dispatchEvent(new CustomEvent('arkada-petli', { detail: { on: [], off: skryty } }));
    for (const t of tabs) t.setAttribute('aria-selected', String(t.dataset.tab === id));
    if (napisatBtn) napisatBtn.setAttribute('aria-pressed', String(id === 'napisat'));
    closeMore();
    const hall = shownHall();
    fit();
    if (hall) render(hall);
    kapsulu();
    kaskad(hall);
  };
  // Щелчок мышью или пальцем по вкладке снимает с неё фокус: стрелки ←/→ дальше листают зал, а не вкладки
  tabs.forEach((t) => t.addEventListener('click', (e) => { select(t.dataset.tab); if (e.detail) t.blur(); }));
  if (napisatBtn) napisatBtn.addEventListener('click', () => {
    select(stage.dataset.active === 'napisat' ? 'igry' : 'napisat');
    if (stage.dataset.active === 'napisat') { const f = document.querySelector('#zal-napisat input[name="name"]'); if (f) f.focus(); }
  });
  // Кнопка кейса «#napisat» (например, «Доступ к коду по запросу») — открывает «Написать» с готовой строкой про кейс
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href="#napisat"]');
    if (!a) return;
    e.preventDefault();
    select('napisat');
    const t = document.querySelector('#zal-napisat textarea[name="message"]');
    const nazv = a.closest('.tr-keys')?.querySelector('.tr-t')?.textContent.trim();
    if (t && !t.value && nazv) t.value = `Доступ к коду ${nazv}`;
    const f = document.querySelector('#zal-napisat input[name="name"]'); if (f) f.focus();
  });
  prevBtn.addEventListener('click', () => step(-1));
  nextBtn.addEventListener('click', () => step(1));
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    if (e.target.closest('input, textarea, select') || document.documentElement.classList.contains('is-podr')) return; // открыта панель «Подробнее» — под ней не листаем
    const d = e.key === 'ArrowRight' ? 1 : -1;
    // вкладки — стрелками, только когда на них фокус с клавиатуры (Tab); после клика мышью или пальцем стрелки листают зал
    // (Сергей 07.12: «стрелки не листают меню, а листают вкладки работа-игры-рассказы»)
    if (e.target.closest('.tabs') && e.target.matches(':focus-visible')) {
      const k = tabs.indexOf(e.target);
      if (k < 0) return;
      const t = tabs[(k + d + tabs.length) % tabs.length];
      t.focus();
      select(t.dataset.tab);
      return;
    }
    if (e.target.closest('.tabs')) e.target.blur();
    e.preventDefault();
    step(d);
  });
  const resnap = () => {
    const hall = shownHall();
    fit();
    if (!hall) return;
    if (pano(hall)) { render(hall); return; }
    const s = st(hall);
    const { points } = geom(hall);
    s.x = points[nearest(points, s.x)] || 0;
    render(hall);
  };
  addEventListener('resize', () => { resnap(); kapsulu(); });
  select(stage.dataset.active);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(resnap);

  // ── Форма «Написать»: проверка полей, POST JSON, ответ словами; одну форму дважды не отправить ──
  const form = document.querySelector('[data-contact-form]');
  if (form) {
    const status = form.querySelector('[data-contact-status]');
    const submit = form.querySelector('button[type="submit"]');
    const say = (text, state) => { status.textContent = text; status.dataset.state = state; };
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!form.reportValidity() || submit.disabled) return;
      const data = new FormData(form);
      const payload = Object.fromEntries(['name', 'reply', 'message', 'company'].map((k) => [k, data.get(k) || '']));
      submit.disabled = true;
      say('Отправляю…', 'pending');
      try {
        const r = await fetch(form.getAttribute('action'), {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
        });
        if (r.ok) { form.reset(); say('Отправлено, отвечу по указанному способу', 'ok'); }
        else if (r.status === 429) say('С этого устройства уже много сообщений, попробуй позже', 'error');
        else say('Не получилось отправить', 'error');
      } catch (err) { say('Не получилось отправить', 'error'); }
      finally { submit.disabled = false; }
    });
  }
})();
