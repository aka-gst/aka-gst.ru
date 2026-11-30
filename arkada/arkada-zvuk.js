// Звук автоматов: тихий щелчок при наведении и жетон при запуске игры. Синтез WebAudio кодом, без файлов.
// По умолчанию звук ВЫКЛЮЧЕН: включается только кнопкой-динамиком в шапке, до перезагрузки страницы.
// AudioContext создаётся только после жеста человека и только при включённом звуке; выкл — gain = 0.
(() => {
  const btn = document.querySelector('[data-zvuk]');
  let on = false;
  // Выбор НЕ запоминается (30.11: у Сергея «пикает» — когда-то включённый звук жил в браузере между заходами):
  // каждая загрузка — тишина, звук только по нажатию динамика в этот заход
  try { localStorage.removeItem('arkada-zvuk'); } catch (e) { /* без хранилища */ }
  let ctx = null; let master = null; let armed = false;
  const UROVEN = 0.5;
  const show = () => {
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on ? 'Звук вкл' : 'Звук выкл');
    btn.title = on ? 'Звук вкл' : 'Звук выкл';
  };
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
    if (b && !b.contains(e.relatedTarget)) { if (b.matches('a.cab-top')) coin(); else tick(); } // наведение на автомат — жетон
  });
  // «клак» подъёмника при смене автомата — только при включённом динамике
  addEventListener('arkada-klak', () => tone(140, 0, 0.06, 0.05));
  // Нарисованные кнопки пульта автомата и строки AR-списка: щелчок при нажатии (только при включённом динамике)
  document.addEventListener('pointerdown', (e) => { if (e.target.closest('.kp-k, .kp-dzhoy, .ar-i')) tick(); });
  // Запуск: жетон звучит вместе с переходом — переход его не ждёт
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || !e.target.closest('a.cab-top')) return;
    coin();
  });
  if (btn) {
    show();
    btn.addEventListener('click', () => {
      on = !on;
      if (master) master.gain.setValueAtTime(on ? UROVEN : 0, ctx.currentTime);
      show();
      if (on) tick();
    });
  }
})();
