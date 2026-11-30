// «Аркадный зал», зал «Игры» — ряд автоматов анфас (слово Сергея 30.11: «большие экраны, направленные на нас,
// листаем ручкой автомата и нажимаем одну кнопку старта на всех»). Ряд едет пальцем, мышью, колесом и тачпадом
// (обработчик тачпада прежний — шаг тот же), стрелками ‹ › и ← →, ручкой пульта; кольцом. Под рядом неподвижный
// пульт: ручка и одна кнопка СТАРТ — запускает центральный автомат. Петли играют у центрального и соседей.
// Табличка и «подробнее» центрального — в подписи. Клик по соседу — шаг к нему, по центральному — в игру.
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
  // Пульт — нарисованный пульт САМОГО центрального автомата (Сергей 30.11: «видно части автомата уникальные»):
  // джойстик — листать (слой-ручка поверх арта наклоняется по ходу), колпачок ИГРАТЬ — старт,
  // нарисованные кнопки по порядку — ИНФО (I), СЛУЧАЙНЫЙ (R), МОНЕТКА (C). Клавиши — те же; Enter — старт.
  const INERC = true; // инерция — выбор Сергея по превью 30.11 («с инерцией»), и для тачпада
  let kredity = 0;
  const start = () => { const a = items[mod(cur, N)]?.querySelector('a.cab-top'); if (a) a.click(); };
  const info = () => { const d = cap.querySelector('details.cab-more'); if (d) d.open = !d.open; };
  const sluchaynyy = () => { if (N > 1) go(cur + 1 + Math.floor(Math.random() * (N - 1))); };
  const monetka = () => { kredity++; const k = cap.querySelector('.pano-kredity'); if (k) { k.textContent = `кредитов: ${kredity} · бесплатно, как и всё здесь`; k.hidden = false; } };
  // ДЕМО: петля центрального автомата крупно поверх зала, без звука (звук — только динамиком в шапке); D / Esc / клик — закрыть
  const demoBox = document.createElement('div'); demoBox.className = 'pano-demo'; demoBox.hidden = true;
  demoBox.innerHTML = '<video muted playsinline loop></video><span>ДЕМО · клик, D или Esc — закрыть</span>';
  hall.append(demoBox);
  // Зал: стена с неоновыми табличками между корпусами (параллакс), потолок, пол, дымка — фон за рядом
  const stena = document.createElement('div'); stena.className = 'zal-stena'; stena.setAttribute('aria-hidden', 'true');
  hall.prepend(stena);
  // Общий пульт — аркадная панель на всю ширину зала: джойстик слева, справа пять светящихся кнопок
  const zp = document.createElement('div'); zp.className = 'zal-pult';
  zp.innerHTML = '<div class="zp-dzhoy" role="slider" aria-label="Джойстик: листать автоматы" aria-valuetext="" tabindex="0"><span class="zp-osnova"></span><span class="zp-ruchka"><i></i></span><b>← листать →</b></div>'
    + '<div class="zp-knopki">'
    + [['start', 'СТАРТ', 'Enter'], ['info', 'ИНФО', 'I'], ['demo', 'ДЕМО', 'D'], ['sluchaynyy', 'СЛУЧАЙНАЯ', 'R'], ['monetka', 'МОНЕТКА', 'C']]
      .map(([d, t, k]) => `<button class="zal-knopka zk-${d}" type="button" data-d="${d}" aria-label="${t} (${k})"><span class="zk-podp">${t}<small>${k}</small></span><span class="zk-kolpak"></span></button>`).join('')
    + '<span class="zp-shchel" aria-hidden="true"></span></div>';
  hall.append(zp);
  const demoV = demoBox.querySelector('video');
  const demo = () => {
    if (!demoBox.hidden) { demoBox.hidden = true; demoV.pause(); return; }
    const v = items[mod(cur, N)]?.querySelector('video'); if (!v) return;
    // адрес петли: уже играющая — currentSrc; ещё не загружена — первый <source> (src или data-src) с mp4/webm
    const url = v.currentSrc || [...v.querySelectorAll('source')].map((x) => x.getAttribute('src') || x.dataset.src).find((u) => /\.(mp4|webm)/.test(u || '')) || [v.getAttribute('src'), v.dataset.src].find((u) => /\.(mp4|webm)/.test(u || ''));
    if (!url) return;
    demoV.src = url; demoV.poster = v.poster || ''; demoBox.hidden = false; demoV.play().catch(() => {});
  };
  demoBox.addEventListener('click', demo);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !demoBox.hidden) demo(); });
  zp.addEventListener('click', (e) => {
    const b = e.target.closest('.zal-knopka'); if (!b) return;
    b.classList.remove('is-vspyshka'); void b.offsetWidth; b.classList.add('is-vspyshka');
    ({ start, info, demo, sluchaynyy, monetka })[b.dataset.d]?.();
  });
  // джойстик: тянуть вбок — шаг на каждые 36 px, ручка наклоняется; отпустил — пружинит в центр
  const dzh = zp.querySelector('.zp-dzhoy'); let dzhT = null;
  dzh.addEventListener('pointerdown', (e) => { dzhT = { x: e.clientX, id: e.pointerId }; try { dzh.setPointerCapture(e.pointerId); } catch (er) { /* */ } e.preventDefault(); });
  dzh.addEventListener('pointermove', (e) => {
    if (!dzhT || e.pointerId !== dzhT.id) return;
    const dx = e.clientX - dzhT.x; dzh.style.setProperty('--tyaga', `${Math.max(-1, Math.min(1, dx / 50)) * 30}deg`);
    if (Math.abs(dx) >= 36) { go(cur + Math.sign(dx)); dzhT.x = e.clientX; }
  });
  const dzhOtp = () => { dzhT = null; dzh.style.removeProperty('--tyaga'); };
  dzh.addEventListener('pointerup', dzhOtp); dzh.addEventListener('pointercancel', dzhOtp);
  dzh.addEventListener('click', (e) => { if (e.detail && !dzhT) { const r = dzh.getBoundingClientRect(); if (Math.abs(e.clientX - (r.left + r.width / 2)) > 8) go(cur + (e.clientX < r.left + r.width / 2 ? -1 : 1)); } });
  const DEYSTVIYA = [['info', 'I', 'Описание игры', info], ['demo', 'D', 'Демо крупно', demo], ['sluchaynyy', 'R', 'Случайный автомат', sluchaynyy], ['monetka', 'C', 'Вставить монету', monetka]];
  // зоны на нарисованных кнопках: блик джойстика — ручка, прочие блики по порядку — действия
  ring.querySelectorAll('.cab').forEach((c) => {
    const dz = c.querySelector('.cab-blik.is-dzhoy');
    if (dz) { dz.classList.add('pult-zona', 'pult-dzhoy'); dz.dataset.d = 'dzhoy'; dz.setAttribute('title', 'Джойстик: листать (← →)'); dz.innerHTML = '<i></i>'; }
    [...c.querySelectorAll('.cab-blik:not(.is-dzhoy)')].slice(0, DEYSTVIYA.length).forEach((b, k) => { b.classList.add('pult-zona'); b.dataset.d = DEYSTVIYA[k][0]; b.setAttribute('title', `${DEYSTVIYA[k][2]} (${DEYSTVIYA[k][1]})`); });
  });
  hall.addEventListener('click', (e) => {
    const z = e.target.closest('.pult-zona'); if (!z || !z.closest('.is-front')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (z.dataset.d === 'dzhoy') { const r = z.getBoundingClientRect(); go(cur + (e.clientX < r.left + r.width / 2 ? -1 : 1)); return; }
    DEYSTVIYA.find((x) => x[0] === z.dataset.d)?.[3]();
  }, true);
  addEventListener('keydown', (e) => {
    if (!hall.offsetParent || e.target.closest('input, textarea')) return;
    const x = DEYSTVIYA.find((q) => q[1] === e.key.toUpperCase()); if (x && !e.ctrlKey && !e.metaKey && !e.altKey) x[3]();
  });
  addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !hall.offsetParent || e.target.closest('input, textarea, button, a, summary, select')) return;
    e.preventDefault(); start();
  });

  let items = []; let N = 0; let step = 30; let R = 0; let W = 0;
  let cur = 0; let ang = 0; let target = 0; let raf = 0; let live = -1; let liveN = 0; let wrap = false;
  const mod = (a, n) => ((a % n) + n) % n;
  const rel = (k) => { let d = k - mod(cur, N); if (wrap) { if (d > N / 2) d -= N; if (d < -N / 2) d += N; } return d; };

  // Ряд: автомат i стоит на (i - pos)·(W + зазор) от центра; pos — дробный номер центрального (ang/step).
  // Соседи — лёгкий поворот к центру и чуть мельче (как МУХА справа на рефе Сергея), дальше двух — скрыты.
  const ZAZOR = 0.2; // между корпусами — неоновые таблички зала (слово Сергея: «между аппаратами пусто») let PX = 420;
  const pos = () => ang / step;
  const dd = (i) => { let d = i - pos(); if (wrap) { d = ((d % N) + N) % N; if (d > N / 2) d -= N; } return d; };
  const raskladka = (w, top) => {
    W = w;
    hall.style.setProperty('--pano-w', `${W}px`);
    hall.style.setProperty('--pano-top', `${top}px`);
    step = 1; R = 0;
    ang = target = cur * step;
    draw();
  };
  const geo = () => {
    hall.classList.add('is-raschet');
    items = [...ring.children].filter((c) => !c.hidden);
    N = items.length;
    wrap = N >= 3;
    const hH = hall.clientHeight; const vw = innerWidth;
    if (!hH) return;
    const capH = cap.offsetHeight + 8;
    const AR = parseFloat(getComputedStyle(hall).getPropertyValue('--art-ar')) || 0.625; // полный арт, ширина/высота
    // ширина — чтобы нижняя кромка стекла была над подписью; не шире половины окна (соседи видны краями)
    // корпус целиком (видимая часть арта — до --srez), подпись — сбоку справа (широкий) или под ним (телефон стоя)
    const srez = parseFloat(getComputedStyle(hall).getPropertyValue('--srez')) || 0.72;
    const podNim = vw < 700 && innerHeight > innerWidth;
    const pultH = zp.offsetHeight; // общий пульт снизу — корпус над ним, его нарисованный пульт не закрыт
    const w = Math.min(((hH - pultH - (podNim ? capH : 0) - 12) * AR) / srez, podNim ? vw * 0.9 : vw * 0.46);
    // Тачпад, колесо и мышь — прежняя чувствительность (слово Сергея: «слайд по тачпаду пусть работает как щас»):
    // px на шаг — по ширине автомата прежней дуги, а не нынешнего ряда
    // (замер живой дуги 30.11: ширина ≈ 0,5·высоты зала на 1280–1920, 0,62 на 1024×768, vw·1,12 на телефоне, не больше 520)
    PX = (vw < 700 ? vw * 1.12 : Math.min(520, hH * (vw / hH >= 1.5 ? 0.5 : 0.62))) * 1.12;
    raskladka(w, 4);
    hall.dataset.gotovo = '';
    stena.replaceChildren(...items.map((c) => { const t = document.createElement('span'); t.className = 'zs-tablichka'; t.textContent = (c.querySelector('.cab-vyv-tekst, .cab-vyv')?.textContent || '').trim(); t.style.setProperty('--neon', getComputedStyle(c).getPropertyValue('--neon')); return t; }));
    draw(); // таблички стены — на места между корпусами
    void hall.offsetWidth; hall.classList.remove('is-raschet');
  };
  const draw = () => {
    [...stena.children].forEach((t, i) => { let d = i + 0.5 - pos(); if (wrap) { d = ((d % N) + N) % N; if (d > N / 2) d -= N; } const vis = Math.abs(d) < 2.5; t.style.display = vis ? '' : 'none'; if (vis) t.style.transform = `translateX(${d * W * (1 + ZAZOR) * 0.92}px)`; });
    // ручка наклоняется в сторону хода ряда
    const hod = target - ang; hall.style.setProperty('--nakl', `${Math.max(-1, Math.min(1, hod)) * 28}deg`);
    items.forEach((c, i) => {
      const d = dd(i); const far = Math.abs(d) > 2.2;
      if (c.classList.contains('pano-skryt') !== far) c.classList.toggle('pano-skryt', far);
      if (far) return;
      const k = Math.min(1, Math.abs(d));
      c.style.transform = `translateX(${d * W * (1 + ZAZOR) * (INERC ? 1 - 0.04 * Math.min(2, Math.abs(d)) : 1)}px) rotateY(${-Math.sign(d) * k * 8}deg) scale(${1 - k * 0.08})`;
      c.style.zIndex = String(10 - Math.round(Math.abs(d) * 2));
      c.querySelectorAll('video[data-poster-mini]:not([poster])').forEach((v) => { v.poster = v.dataset.posterMini; });
    });
  };
  const tick = () => {
    const d = target - ang;
    if (INERC && Math.abs(d) > 0.02 && !reduce.matches) { ang += d * 0.09; draw(); raf = requestAnimationFrame(tick); return; } // мягче торможение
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
    const kr = document.createElement('p'); kr.className = 'pano-kredity'; kr.hidden = !kredity; kr.textContent = `кредитов: ${kredity} · бесплатно, как и всё здесь`; cap.append(kr);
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
    if (e.button !== 0 || e.target.closest('summary, .cab-more-in, .pano-cap, .zal-pult, .pano-demo')) return; // пульт и демо — свои жесты
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, a0: ang, on: false, v: 0, tx: e.clientX, tt: performance.now() }; swallow = false;
    // какой автомат был под пальцем и был ли он фронтальным — решается здесь, до фокуса и клика
    const c = e.target.closest('.hall-track > *');
    nazhat = { t: performance.now(), d: c ? rel(items.indexOf(c)) : 0 };
  });
  hall.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0;
    { const t = performance.now(); if (t > drag.tt) { drag.v = 0.7 * drag.v + 0.3 * ((e.clientX - drag.tx) / (t - drag.tt)); drag.tx = e.clientX; drag.tt = t; } }
    if (!drag.on) {
      if (Math.abs(dx) < 6 || Math.abs(dx) < Math.abs(e.clientY - drag.y0)) return;
      drag.on = true; hall.classList.add('is-drag');
      try { hall.setPointerCapture(e.pointerId); } catch (err) { /* синтетический указатель */ }
    }
    cancelAnimationFrame(raf); raf = 0;
    const lim = wrap ? 1e9 : (N - 1) * step;
    ang = target = Math.max(wrap ? -1e9 : -step * 0.4, Math.min(lim + step * 0.4, drag.a0 - (dx / PX) * step)); // кольцо — без упора у первого (слово Сергея 30.11); px на шаг — как у дуги
    draw();
  });
  const up = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; hall.classList.remove('is-drag');
    if (!d.on) return;
    swallow = true;
    // заметный свайп (больше 12% шага) — шаг в его сторону, даже если не дотянул до половины
    const m = ang - d.a0;
    if (INERC && Math.abs(d.v) > 0.4) { go(Math.round(ang / step) - Math.round(Math.max(-6, Math.min(6, (d.v * 320) / PX)))); return; } // флик пролетает несколько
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
  let wheelT = 0; let wheelA0 = 0; let kolesoHist = [];
  hall.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.target.closest('.cab-more-in')) return;
    let d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (e.deltaMode === 1) d *= 40;
    e.preventDefault();
    cancelAnimationFrame(raf); raf = 0;
    const lim = wrap ? 1e9 : (N - 1) * step;
    if (!wheelT) { wheelA0 = ang; kolesoHist = []; }
    kolesoHist.push([performance.now(), d]);
    ang = target = Math.max(wrap ? -1e9 : -step * 0.4, Math.min(lim + step * 0.4, ang + (d / PX) * step));
    draw();
    clearTimeout(wheelT);
    // один щелчок колеса (≈ 8° при шаге 28°) — тоже шаг: сдвиг меньше половины, но заметный, доводится вперёд, а не назад
    wheelT = setTimeout(() => {
      wheelT = 0; const m = ang - wheelA0;
      // инерция тачпада: скорость последних 120 мс жеста — резкий жест пролетает несколько автоматов
      const t1 = performance.now() - 140; const hv = kolesoHist.filter((q) => q[0] > t1 - 120);
      const v = hv.length > 1 ? hv.reduce((a, q) => a + q[1], 0) / Math.max(16, hv[hv.length - 1][0] - hv[0][0]) : 0;
      if (Math.abs(v) > 1.2) { go(Math.round(ang / step) + Math.round(Math.max(-6, Math.min(6, (v * 260) / PX)))); return; }
      go(Math.abs(m) > step * 0.12 && Math.abs(m) < step * 0.5 ? Math.round(wheelA0 / step) + Math.sign(m) : Math.round(ang / step));
    }, 140);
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
