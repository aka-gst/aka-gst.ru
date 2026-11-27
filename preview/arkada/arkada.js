// «Аркадный зал»: вкладки залов, листание автоматов (кнопки и жест, через transform:
// прилипающая и плавная прокрутка на сайте запрещены), петли только в зоне видимости, фраза в шапке.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const wide = matchMedia('(min-width: 1000px) and (min-height: 600px)');
  const stage = document.querySelector('.stage');
  if (!stage) return;
  const tabs = [...stage.querySelectorAll('[data-tab]')];
  const count = stage.querySelector('.ctrl-count');
  const [prev, next] = stage.querySelectorAll('.ctrl-btn');
  const pos = {}; // номер первого видимого автомата в каждом зале

  // ── Петли: src ставится только когда экран автомата виден; ушёл — пауза ──
  const videos = [...document.querySelectorAll('video[data-src]')];
  const play = (v) => {
    if (reduce.matches) return;
    if (!v.src) v.src = v.dataset.src;
    const p = v.play();
    if (p && p.catch) p.catch(() => {});
  };
  videos.forEach((v) => v.addEventListener('playing', () => v.classList.add('is-on')));
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting && e.intersectionRatio >= 0.5) play(e.target);
        else e.target.pause();
      }
    }, { threshold: [0, 0.5] });
    videos.forEach((v) => io.observe(v));
  }

  // ── Залы ──
  const hallOf = (id) => document.getElementById(`zal-${id}`);
  const shownHall = () => {
    const a = stage.dataset.active;
    return hallOf(a === 'muha' && wide.matches ? 'igry' : a);
  };
  const layout = (hall) => {
    if (!hall || hall.id === 'zal-muha') return;
    const track = hall.firstElementChild;
    const cabs = [...track.children];
    const cs = getComputedStyle(hall);
    const viewW = hall.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const fullW = track.scrollWidth;
    let fit = 0;
    for (const c of cabs) if (c.offsetLeft + c.offsetWidth <= viewW + 1) fit += 1;
    const max = Math.max(0, cabs.length - Math.max(1, fit));
    const i = Math.min(Math.max(pos[hall.id] || 0, 0), max);
    pos[hall.id] = i;
    const x = Math.min(cabs[i] ? cabs[i].offsetLeft : 0, Math.max(0, fullW - viewW));
    track.style.setProperty('--x', `${-x}px`);
    count.textContent = `${i + 1} / ${cabs.length}`;
    prev.disabled = i === 0;
    next.disabled = i >= max;
  };
  const select = (id) => {
    stage.dataset.active = id;
    for (const t of tabs) t.setAttribute('aria-selected', String(t.dataset.tab === id));
    layout(shownHall());
  };
  tabs.forEach((t) => t.addEventListener('click', () => select(t.dataset.tab)));
  // Стрелки на вкладках — как у обычного tablist
  stage.querySelector('.tabs').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const vis = tabs.filter((t) => t.offsetParent);
    const k = vis.indexOf(document.activeElement);
    if (k < 0) return;
    const t = vis[(k + (e.key === 'ArrowRight' ? 1 : -1) + vis.length) % vis.length];
    t.focus();
    select(t.dataset.tab);
  });
  const step = (d) => {
    const hall = shownHall();
    if (!hall) return;
    pos[hall.id] = (pos[hall.id] || 0) + d;
    layout(hall);
  };
  prev.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));

  // Жест: горизонтальный свайп по залу листает на один автомат
  document.querySelectorAll('[data-hall]').forEach((hall) => {
    if (hall.id === 'zal-muha') return;
    const track = hall.firstElementChild;
    let x0 = null; let y0 = 0; let base = 0; let dx = 0;
    track.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      x0 = e.clientX; y0 = e.clientY; dx = 0;
      base = parseFloat(track.style.getPropertyValue('--x')) || 0;
    });
    track.addEventListener('pointermove', (e) => {
      if (x0 === null) return;
      dx = e.clientX - x0;
      if (Math.abs(e.clientY - y0) > Math.abs(dx)) return;
      track.classList.add('is-drag');
      track.style.setProperty('--x', `${base + dx}px`);
    });
    const end = () => {
      if (x0 === null) return;
      x0 = null;
      track.classList.remove('is-drag');
      if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
      else layout(hall);
    };
    track.addEventListener('pointerup', end);
    track.addEventListener('pointercancel', end);
    // Фокус клавиатурой на дальнем автомате — подвинуть зал к нему
    track.addEventListener('focusin', (e) => {
      const cab = e.target.closest('.cab');
      const i = [...track.children].indexOf(cab);
      if (i >= 0) { pos[hall.id] = i; layout(hall); }
    });
  });
  addEventListener('resize', () => layout(shownHall()));
  wide.addEventListener('change', () => layout(shownHall()));
  layout(shownHall());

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
      } catch { say('Не получилось отправить', 'error'); }
      finally { submit.disabled = false; }
    });
  }

  // ── Фраза в шапке: набирается по букве, держится, стирается (как на живой главной) ──
  const node = document.getElementById('phrase-text');
  const list = Array.isArray(window.sitePhrases) ? window.sitePhrases : [];
  if (!node || !list.length) return;
  const bar = node.parentElement;
  const BUKVA = 45; const STERKA = 22; const DERZHIM = 22000; const PUSTO = 900; const ZNAK = ' (с)';
  let idx = Math.floor(Math.random() * list.length);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const type = async (s, from, to, ms) => {
    bar.dataset.typing = '1';
    for (let k = from; k !== to; k += from < to ? 1 : -1) {
      node.textContent = s.slice(0, k + (from < to ? 1 : -1)) || '​';
      await wait(ms);
    }
    delete bar.dataset.typing;
  };
  (async () => {
    for (;;) {
      const s = list[idx] + ZNAK;
      if (reduce.matches) { node.textContent = s; await wait(DERZHIM); } else {
        await type(s, 0, s.length, BUKVA);
        await wait(DERZHIM);
        await type(s, s.length, 0, STERKA);
        await wait(PUSTO);
      }
      let k = idx;
      while (list.length > 1 && k === idx) k = Math.floor(Math.random() * list.length);
      idx = k;
    }
  })();
})();
