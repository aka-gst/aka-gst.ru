// Звук автоматов: тихий щелчок при наведении и жетон при запуске игры. Синтез WebAudio кодом, без файлов.
// AudioContext создаётся только после первого касания/клика/клавиши человека; выключатель в шапке
// глушит общий уровень (gain = 0) и запоминается в браузере.
(() => {
  const btn = document.querySelector('[data-zvuk]');
  let on = true;
  try { on = localStorage.getItem('arkada-zvuk') !== 'off'; } catch (e) { /* без хранилища — вкл */ }
  let ctx = null; let master = null; let armed = false;
  const UROVEN = 0.5;
  const show = () => { if (btn) btn.setAttribute('aria-pressed', String(on)); };
  const audio = () => {
    if (!armed || !on) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = UROVEN;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  };
  const tone = (freq, at, dur, vol) => {
    const c = audio();
    if (!c) return;
    const o = c.createOscillator(); const g = c.createGain(); const t = c.currentTime + at;
    o.type = 'square'; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  };
  const tick = () => tone(2200, 0, 0.03, 0.02);
  const coin = () => { tone(988, 0, 0.08, 0.035); tone(1319, 0.07, 0.18, 0.035); };
  const arm = () => { armed = true; };
  addEventListener('pointerdown', arm, { capture: true, once: true });
  addEventListener('keydown', arm, { capture: true, once: true });
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const b = e.target.closest('a.cab-top, .tab, .ctrl-btn, .napisat');
    if (b && !b.contains(e.relatedTarget)) tick();
  });
  // Запуск: жетон звучит, и через 160 мс уходим в игру (только свой адрес, без новых вкладок)
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a.cab-top');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank') return;
    if (!audio()) return;
    coin();
    e.preventDefault();
    setTimeout(() => { location.href = a.href; }, 160);
  });
  if (btn) {
    show();
    btn.addEventListener('click', () => {
      on = !on;
      try { localStorage.setItem('arkada-zvuk', on ? 'on' : 'off'); } catch (e) { /* не запомнили — до перезагрузки */ }
      if (master) master.gain.setValueAtTime(on ? UROVEN : 0, ctx.currentTime);
      show();
      if (on) tick();
    });
  }
})();
