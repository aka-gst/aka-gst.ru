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
  // ИНФО (I, кнопка пульта, «подробнее») — свернуть/развернуть описание; по умолчанию развёрнуто
  let opisOtkr = true;
  const info = () => { opisOtkr = !opisOtkr; cap.classList.toggle('is-opis', opisOtkr); vlezt(); };
  // ПОДРОБНЕЕ (пульт и ссылка в подписи) — большая панель, как в «Работе» (Сергей 07.12): суть, что делаешь, управление, кадры с живой версии
  const podrApi = window.arkadaPodr ? window.arkadaPodr(hall) : null;
  const podrobnee = () => {
    const c = items[mod(cur, N)]; if (!c) return;
    if (!podrApi) { start(); return; }
    const d = (window.arkadaPodrobno || {})[c.dataset.id] || {};
    const imyaIgry = ar.querySelector('.ar-i.is-tek')?.textContent || c.dataset.id;
    const plaque = cap.querySelector('.pano-plaque')?.textContent || '';
    let punkty = d.punkty && d.punkty.length ? [...d.punkty] : (cap.querySelector('.pano-abz') ? abzPolny.split(/(?<=[.!?…])\s+/).map((x) => x.replace(/(?<![.…])\.$/, '')).filter(Boolean) : []);
    const items2 = punkty.map((x) => x);
    if (d.upravlenie) { const li = document.createElement('li'); const b = document.createElement('b'); b.textContent = 'Управление'; li.append(b, ' ', d.upravlenie); items2.push(li); }
    podrApi.open({ title: imyaIgry, kicker: d.sut || plaque, items: items2, kadry: d.kadry || [], cvet: getComputedStyle(c).getPropertyValue('--neon') });
  };
  const sluchaynyy = () => { if (N > 1) go(cur + 1 + Math.floor(Math.random() * (N - 1))); };
  const monetka = () => { kredity++; const k = cap.querySelector('.pano-kredity'); if (k) { k.textContent = `кредитов: ${kredity} · бесплатно, как и всё здесь`; k.hidden = false; } };
  // ДЕМО: петля центрального автомата крупно поверх зала, без звука (звук — только динамиком в шапке); D / Esc / клик — закрыть
  const demoBox = document.createElement('div'); demoBox.className = 'pano-demo'; demoBox.hidden = true;
  demoBox.innerHTML = '<video muted playsinline loop></video><span>ДЕМО · клик, D или Esc — закрыть</span>';
  hall.append(demoBox);
  const demoV = demoBox.querySelector('video');
  const demo = () => {
    if (!demoBox.hidden) { demoBox.hidden = true; demoV.pause(); return; }
    const v = items[mod(cur, N)]?.querySelector('video'); if (!v) return;
    // адрес петли: уже играющая — currentSrc; ещё не загружена — первый <source> (src или data-src) с mp4/webm
    const url = v.currentSrc || [...v.querySelectorAll('source')].map((x) => x.getAttribute('src') || x.dataset.src).find((u) => /\.(mp4|webm)/.test(u || '')) || [v.getAttribute('src'), v.dataset.src].find((u) => /\.(mp4|webm)/.test(u || ''));
    if (!url) return;
    // ДЕМО — внутри экрана центрального автомата (по рамке стекла), список и подпись справа не закрывает
    const art = items[mod(cur, N)].querySelector('.cab-art[data-ugly]');
    if (art) { const r = art.getBoundingClientRect(); const hr = hall.getBoundingClientRect(); const k = r.width / Number(art.dataset.w); const u = JSON.parse(art.dataset.ugly);
      const xs = u.map((q) => r.left - hr.left + q[0] * k); const ys = u.map((q) => r.top - hr.top + q[1] * k);
      Object.assign(demoBox.style, { left: `${Math.min(...xs)}px`, top: `${Math.min(...ys)}px`, width: `${Math.max(...xs) - Math.min(...xs)}px`, height: `${Math.max(...ys) - Math.min(...ys)}px` }); }
    demoV.src = url; demoV.poster = v.poster || ''; demoBox.hidden = false; demoV.play().catch(() => {});
  };
  demoBox.addEventListener('click', demo);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !demoBox.hidden) demo(); });
  // AR-список игр в воздухе справа (телефон — под автоматом): текущая крупно, соседние мельче и прозрачнее; клик — превращение
  const ar = document.createElement('div'); ar.className = 'ar-spisok'; ar.setAttribute('role', 'listbox'); ar.setAttribute('aria-label', 'Игры');
  hall.append(ar);
  // Объёмный пульт: плоскость в цвете игры к нам, хромовая кромка, физический джойстик и пять кнопок-цилиндров.
  // Арт пульта ляжет текстурой: --panel-img (url(...)) в arkada-panorama.css.
  const pult = document.createElement('div'); pult.className = 'kab-pult';
  // кнопки — на места нарисованных на арте пульта (доли картинки 1507×282): жёлтая, голубая, розовая, зелёная, белая, красная; щель
  // СТАРТ — отдельная большая кнопка справа (Сергей: «кнопку СТАРТ отдельно большой»), на месте щели; нарисованная зелёная в ряду закрыта заглушкой
  // каждая кнопка что-то делает (Сергей: ДЕМО не нужна — видео и так есть): голубая — ПОДРОБНЕЕ (страница игры), зелёная — СТАРТ-дубль; пустых гнёзд нет
  const KNOPKI = [['info', 'ИНФО', 29.2], ['podrobnee', 'ПОДРОБНЕЕ', 39], ['sluchaynyy', 'СЛУЧАЙНАЯ', 48.6], ['start', 'СТАРТ', 58.7], ['monetka', 'МОНЕТКА', 68.6], ['zvuk', 'ЗВУК', 78.6]];
  pult.innerHTML = '<div class="kp-plita"><span class="kp-ruchka" aria-hidden="true"></span><div class="kp-dzhoy" role="slider" aria-label="Джойстик: листать игры" tabindex="0"></div>'
    + KNOPKI.map(([d, t, x]) => `<button class="kp-k kp-${d}" type="button" data-d="${d}" aria-label="${t}" style="left:${x}%;top:46%"><span class="kp-sloy"></span><span class="kp-podp">${t}</span></button>`).join('')
    + '<button class="kp-k kp-start kp-bolshaya" type="button" data-d="start" aria-label="СТАРТ (Enter)" style="left:89.4%;top:44%"><span class="kp-sloy"></span><span class="kp-podp">СТАРТ</span></button></div>';
  hall.append(pult);
  pult.addEventListener('click', (e) => { const b = e.target.closest('.kp-k'); if (!b) return; b.classList.remove('is-nazh'); void b.offsetWidth; b.classList.add('is-nazh'); setTimeout(() => b.classList.remove('is-nazh'), 160); ({ start, podrobnee, info, demo, sluchaynyy, monetka, zvuk: () => document.querySelector('[data-zvuk]')?.click() })[b.dataset.d]?.(); });
  const dzh = pult.querySelector('.kp-dzhoy'); let dzhT = null;
  dzh.addEventListener('pointerdown', (e) => { dzhT = { x: e.clientX, y: e.clientY, id: e.pointerId }; try { dzh.setPointerCapture(e.pointerId); } catch (er) { /* */ } e.preventDefault(); });
  dzh.addEventListener('pointermove', (e) => { if (!dzhT || e.pointerId !== dzhT.id) return; const dx = Math.abs(e.clientY - dzhT.y) > Math.abs(e.clientX - dzhT.x) ? e.clientY - dzhT.y : e.clientX - dzhT.x; pult.style.setProperty('--tyaga', `${Math.max(-1, Math.min(1, dx / 50)) * 30}deg`); dzh.classList.add('is-tyanut'); if (Math.abs(dx) >= 36) { go(cur + Math.sign(dx)); dzhT.x = e.clientX; dzhT.y = e.clientY; dzhT.bylo = true; } });
  const dzhOtp = () => { const t = parseFloat(pult.style.getPropertyValue('--tyaga')) || 0; const bylo = dzhT?.bylo; dzhT = null; pult.style.removeProperty('--tyaga'); dzh.classList.remove('is-tyanut'); if (Math.abs(t) > 4 && !bylo) pruzhina(Math.sign(t)); }; // листнул — пружинит, когда зал встанет
  dzh.addEventListener('pointerup', dzhOtp); dzh.addEventListener('pointercancel', dzhOtp);
  dzh.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.stopPropagation(); go(cur + (e.key === 'ArrowLeft' ? -1 : 1)); } });
  ar.addEventListener('click', (e) => { const b = e.target.closest('.ar-i'); if (b) go(cur + rel(Number(b.dataset.i))); });
  addEventListener('keydown', (e) => { if (!hall.offsetParent || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || e.target.closest('input, textarea, select') || document.documentElement.classList.contains('is-podr')) return; if (e.target.closest('.tabs')) e.target.blur(); e.preventDefault(); go(cur + (e.key === 'ArrowDown' ? 1 : -1)); });
  const DEYSTVIYA = [['info', 'I', 'Описание игры', info, 'ИНФО'], ['sluchaynyy', 'R', 'Случайный автомат', sluchaynyy, 'СЛУЧАЙНАЯ'], ['monetka', 'C', 'Вставить монету', monetka, 'МОНЕТКА']];
  // зоны на нарисованных кнопках: блик джойстика — ручка, прочие блики по порядку — действия
  ring.querySelectorAll('.cab').forEach((c) => {
    const dz = c.querySelector('.cab-blik.is-dzhoy');
    if (dz) { dz.classList.add('pult-zona', 'pult-dzhoy'); dz.dataset.d = 'dzhoy'; dz.dataset.podp = '← листать →'; dz.setAttribute('title', 'Джойстик: листать (← →)'); dz.innerHTML = '<i></i>'; }
    [...c.querySelectorAll('.cab-blik:not(.is-dzhoy)')].slice(0, DEYSTVIYA.length).forEach((b, k) => { b.classList.add('pult-zona'); b.dataset.d = DEYSTVIYA[k][0]; b.dataset.podp = DEYSTVIYA[k][4]; b.setAttribute('title', `${DEYSTVIYA[k][2]} (${DEYSTVIYA[k][1]})`); });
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
 let PX = 420;
  const pos = () => ang / step;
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
    // Крупный план (Сергей 20:17: «чтоб на экране был аналоговый кусок аппарата, и кнопки физически нажимались»):
    // от вывески до низа экрана (--srez зала), ниже — объёмный пульт на всю ширину корпуса
    const srez = parseFloat(getComputedStyle(hall).getPropertyValue('--srez')) || 0.53;
    const podNim = vw < 700 && innerHeight > innerWidth;
    // Слева — зона автомата до AR-списка (Сергей 20:36: «растяни экран и пульт на всю ширину до названий»)
    const zonaW = podNim ? vw : Math.max(320, (ar.getBoundingClientRect().left || vw * 0.72) - 12);
    hall.style.setProperty('--zona-w', `${Math.round(zonaW)}px`);
    // пульт — по высоте своей картинки (1507×282) на ширину зоны, с запасом под подписи; экран за счёт этого крупнее
    const pultH = podNim ? Math.max(110, Math.min(hH * 0.24, 230)) * 0.8 : Math.max(110, Math.min((zonaW / 5.34) * 1.15, hH * 0.24));
    const w = Math.min(((hH - pultH - (podNim ? capH + ar.offsetHeight : 0)) * AR) / srez, podNim ? vw * 0.96 : zonaW * 0.96);
    const kabH = (w / AR) * srez;
    hall.style.setProperty('--kab-niz', `${Math.round(4 + kabH - 6)}px`); hall.style.setProperty('--pult-h', `${Math.round(pultH)}px`);
    hall.style.setProperty('--pult-niz', `${Math.round(4 + kabH - 6 + pultH)}px`); // телефон: название и описание — столбиком под пультом
    // Тачпад, колесо и мышь — прежняя чувствительность (слово Сергея: «слайд по тачпаду пусть работает как щас»):
    // px на шаг — по ширине автомата прежней дуги, а не нынешнего ряда
    // (замер живой дуги 30.11: ширина ≈ 0,5·высоты зала на 1280–1920, 0,62 на 1024×768, vw·1,12 на телефоне, не больше 520)
    PX = (vw < 700 ? vw * 1.12 : Math.min(520, hH * (vw / hH >= 1.5 ? 0.5 : 0.62))) * 1.12;
    raskladka(w, 4);
    hall.dataset.gotovo = '';
    ar.replaceChildren(...items.map((c, k) => { const t = document.createElement('button'); t.type = 'button'; t.className = 'ar-i'; t.dataset.i = k; t.setAttribute('role', 'option'); t.textContent = (c.querySelector('.cab-vyv-tekst, .cab-vyv')?.textContent || c.dataset.id || '').trim(); t.style.setProperty('--neon', getComputedStyle(c).getPropertyValue('--neon')); return t; }));
    draw();
    void hall.offsetWidth; hall.classList.remove('is-raschet');
  };
  // Превращение: на месте один автомат; между номерами A=floor(pos) и B=A+1 новый проявляется волной по горизонтали — туда же,
  // куда идёт палец (Сергей 05.12: «анимация сверху вниз, а листаю вбок»): вперёд — справа налево, назад — слева направо
  // (clip-path) с неоновой кромкой, экран обоих в помехах, сильнее всего на середине. Флик — серия превращений.
  const draw = () => {
    const hod = target - ang; if (Math.abs(hod) > 0.3) pruzhSign = Math.sign(hod); hall.style.setProperty('--nakl', `${Math.max(-1, Math.min(1, hod)) * 28}deg`);
    const p = pos(); const a = Math.floor(p); const f = p - a; const ia = mod(a, N || 1); const ib = mod(a + 1, N || 1);
    items.forEach((c, i) => {
      const vid = (i === ia) || (i === ib && f > 0.001);
      if (c.classList.contains('pano-skryt') === vid) c.classList.toggle('pano-skryt', !vid);
      if (!vid) return;
      c.style.transform = 'none';
      if (i === ib && i !== ia) { c.style.zIndex = '3'; c.style.clipPath = `inset(-20% -20% -10% ${((1 - f) * 100).toFixed(2)}%)`; c.style.setProperty('--kromka', `${((1 - f) * 100).toFixed(2)}%`); }
      // старый гаснет там же, где проявляется новый, — по той же вертикальной кромке
      else { c.style.zIndex = '2'; c.style.clipPath = f > 0.001 ? `inset(-20% ${(f * 100).toFixed(2)}% -10% -20%)` : ''; c.style.opacity = f > 0.001 ? (1 - f * 0.5).toFixed(3) : ''; c.style.setProperty('--kromka', '-999%'); }
      c.style.setProperty('--pomehi', (Math.sin(Math.PI * Math.min(1, f)) * (f > 0.001 ? 1 : 0)).toFixed(3));
      c.querySelectorAll('video[data-poster-mini]:not([poster])').forEach((v) => { v.poster = v.dataset.posterMini; });
    });
    [...ar.children].forEach((t, i) => { let d = i - p; if (wrap) { d = ((d % N) + N) % N; if (d > N / 2) d -= N; } const ad = Math.abs(d); const niz = shagPx && d > 0 && (ar.offsetTop + d * shagPx + opisPx + (itemH * 0.58) / 2 > hall.clientHeight - 56); const vis = ad < 2.5 && !niz; t.style.display = vis ? '' : 'none'; if (!vis) return;
      t.style.transform = `translate(var(--ar-x, 0px), calc(${d.toFixed(3)} * var(--ar-shag, 40px) + ${Math.max(0, Math.min(1, d)).toFixed(3)} * var(--ar-opis, 0px))) scale(${ad < 1 ? (1 - ad * 0.42).toFixed(3) : 0.58})`; t.style.opacity = Math.max(0.6, 1 - ad * 0.1).toFixed(3); t.classList.toggle('is-tek', ad < 0.5); t.setAttribute('aria-selected', String(ad < 0.5)); });
  };
  const tick = () => {
    const d = target - ang;
    if (INERC && Math.abs(d) > 0.02 && !reduce.matches) { ang += d * 0.09; draw(); raf = requestAnimationFrame(tick); return; } // мягче торможение
    if (Math.abs(d) < 0.02 || reduce.matches) { ang = target; draw(); raf = 0; if (pruzhSign) { pruzhina(pruzhSign); pruzhSign = 0; } return; }
    ang += d * 0.13; draw(); raf = requestAnimationFrame(tick);
  };
  // Пружина: ручку отпустили или зал встал — перелёт за ноль и затухание (CSS rotate поверх transform, keyframes dzh-pruzh)
  let pruzhSign = 0;
  const pruzhina = (z) => { const r = pult.querySelector('.kp-ruchka'); if (!r || reduce.matches) return; pult.style.setProperty('--ot', `${z * 14}deg`); r.classList.remove('is-pruzh'); void r.offsetWidth; r.classList.add('is-pruzh'); };
  const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };

  // Подпись: табличка (слова владельца, как есть) и описание из «подробнее» — крупно, сразу видно.
  // 04.12, Сергей: «описания не влезают и маленьким шрифтом» — абзац ≥17 px на 1512; не влезает — короче
  // (отрезаем предложения с конца, vlezt), а не мельче. Список под текущей строкой раздвигается на высоту описания.
  let abzPolny = '';
  const podpis = (c) => {
    const pl = c.querySelector('.cab-plaque'); const more = c.querySelector('.cab-more-in');
    cap.replaceChildren();
    // счётчик «7 / 24» и полоска положения — видно, далеко ли листаешь (слово Сергея 30.11)
    const schet = document.createElement('div'); schet.className = 'pano-schet';
    const idx = items.indexOf(c); const gotovyh = items.filter((x) => !x.classList.contains('is-pending')).length;
    const vr = c.classList.contains('is-pending');
    schet.innerHTML = `<span class="pano-schet-t">${vr ? `скоро · в разработке · ${idx - gotovyh + 1} / ${N - gotovyh}` : `${idx + 1} / ${gotovyh}`}</span><span class="pano-schet-p"><i style="width:${((idx + 1) / N) * 100}%"></i></span>`;
    const plT = pl ? pl.textContent.trim() : '';
    const p = document.createElement('p'); p.className = 'pano-plaque'; p.textContent = plT;
    const opis = document.createElement('div'); opis.className = 'pano-opis';
    const kick = more?.querySelector('.cab-kicker');
    if (kick) { const k = document.createElement('p'); k.className = 'pano-kicker'; k.textContent = kick.textContent.trim(); opis.append(k); }
    // абзацы без повторов таблички: предложение, которое уже есть в табличке, не дублируем
    const norm = (t) => t.toLowerCase().replace(/[^a-zа-яё0-9]+/g, '');
    const predl = [...(more?.querySelectorAll('p:not(.cab-kicker)') || [])].flatMap((x) => x.textContent.trim().split(/(?<=[.!?…])\s+/))
      .map((t) => t.trim()).filter((t) => t && !norm(plT).includes(norm(t)));
    abzPolny = predl.join(' ');
    if (abzPolny) { const a = document.createElement('p'); a.className = 'pano-abz'; a.textContent = abzPolny; opis.append(a); }
    const est = opis.childElementCount > 0;
    const tgl = document.createElement('button'); tgl.type = 'button'; tgl.className = 'pano-podrob'; tgl.hidden = false;
    tgl.addEventListener('click', podrobnee);
    cap.append(schet, p, opis, tgl);
    cap.classList.toggle('is-opis', opisOtkr && est);
    cap.classList.toggle('is-skoro', vr);
    const kr = document.createElement('p'); kr.className = 'pano-kredity'; kr.hidden = !kredity; kr.textContent = `кредитов: ${kredity} · бесплатно, как и всё здесь`; cap.append(kr);
    cap.style.setProperty('--neon', getComputedStyle(c).getPropertyValue('--neon'));
  };
  // Подгонка: описание целиком в своё место. Компьютер — от текущей строки до низа зала, оставив место следующей
  // строке списка; телефон — от пульта до «ещё N в работе». Не влезло — минус предложение с конца; потом без абзаца.
  const mera = document.createElement('i'); mera.className = 'ar-mera'; ar.append(mera);
  let opisPx = 0; let shagPx = 0; let itemH = 0;
  const vlezt = () => {
    const abz = cap.querySelector('.pano-abz'); const kick = cap.querySelector('.pano-kicker');
    const tgl = cap.querySelector('.pano-podrob'); if (tgl) tgl.textContent = 'подробнее ›';
    if (abz) { abz.textContent = abzPolny; abz.hidden = false; } if (kick) kick.hidden = false;
    const sch = cap.querySelector('.pano-schet'); if (sch) sch.hidden = false; if (tgl) tgl.hidden = false;
    const hr = hall.getBoundingClientRect(); const telefon = innerWidth < 700 && innerHeight > innerWidth;
    shagPx = mera.offsetHeight; const tek = ar.querySelector('.ar-i.is-tek') || ar.children[0]; itemH = tek ? tek.offsetHeight : 0;
    const limit = telefon ? () => cap.scrollHeight > cap.clientHeight + 1
      : () => cap.getBoundingClientRect().bottom > hr.bottom - 60 - itemH * 0.58;
    if (cap.classList.contains('is-opis') && abz) {
      let pr = abzPolny.split(/(?<=[.!?…])\s+/);
      while (limit() && pr.length > 1) { pr = pr.slice(0, -1); abz.textContent = pr.join(' '); }
      if (limit()) abz.hidden = true;
      if (limit() && kick) kick.hidden = true;
    }
    // совсем тесно (маленький iPhone с панелями, телефон лёжа) — последним уходит счётчик «7 / 24», а не текст под край
    if (limit() && sch) sch.hidden = true;
    if (limit() && tgl && (!abz || abz.hidden)) tgl.hidden = true; // описания уже не видно — кнопке «подробнее» нечего раскрывать
    // следующая строка списка — под описанием (на телефоне список из одной строки, раздвигать нечего)
    if (telefon) opisPx = 0;
    else {
      const arTop = ar.getBoundingClientRect().top;
      opisPx = Math.max(0, Math.ceil(cap.getBoundingClientRect().bottom + 10 - (arTop + shagPx - (itemH * 0.58) / 2)));
    }
    ar.style.setProperty('--ar-opis', `${opisPx}px`);
    const vse = abzPolny ? abzPolny.split(/(?<=[.!?…])\s+/).length : 0; const vid = abz && !abz.hidden && cap.classList.contains('is-opis') ? abz.textContent.split(/(?<=[.!?…])\s+/).length : 0;
    cap.dataset.predl = `${vid}/${vse}`; // сколько предложений описания влезло — для проверки
    draw();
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
    vlezt();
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
    if (e.button !== 0 || e.target.closest('summary, .cab-more-in, .pano-cap, .kab-pult, .pano-demo')) return; // пульт и демо — свои жесты
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, a0: ang, on: false, v: 0, tx: e.clientX, tt: performance.now() }; swallow = false;
    // какой автомат был под пальцем и был ли он фронтальным — решается здесь, до фокуса и клика
    const c = e.target.closest('.hall-track > *');
    nazhat = { t: performance.now(), d: c ? rel(items.indexOf(c)) : 0 };
  });
  hall.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    // ведущая ось жеста: вертикаль (как едет список — слово Сергея 30.11) или горизонталь (дубль)
    const vx = e.clientX - drag.x0; const vy = e.clientY - drag.y0;
    const dx = drag.os === 'y' || (!drag.os && Math.abs(vy) > Math.abs(vx)) ? vy : vx;
    { const t = performance.now(); const cx = drag.os === 'y' ? e.clientY : e.clientX; if (t > drag.tt && drag.os) { drag.v = 0.7 * drag.v + 0.3 * ((cx - drag.tx) / (t - drag.tt)); drag.tx = cx; drag.tt = t; } }
    if (!drag.on) {
      if (Math.abs(vx) < 6 && Math.abs(vy) < 6) return;
      drag.os = Math.abs(vy) > Math.abs(vx) ? 'y' : 'x'; drag.tx = drag.os === 'y' ? e.clientY : e.clientX; drag.tt = performance.now();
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
