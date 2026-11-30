// «Аркадный зал»: бегущая строка фраз «ИИ: …» под шапкой — как на живой главной (design-preview/site/site.js):
// фраза набирается по букве (45 мс), держится не меньше 8 с (длинная — 0,25 с на знак), гаснет за 0,4 с — следующая
// (слово Сергея 30.11: «слишком быстро исчезает»; метка «ИИ:» стоит справа неподвижно).
// «(с)» — вместе с фразой (шутка Сергея). Фразы — window.arkadaFrazy (собирает tools/sobrat-arkadu.mjs из
// phrases.js, без мата — tools/bez-mata.mjs), побуквенно. Длинная не обрезается: кегль уменьшается, пока не влезет.
// «Меньше движения» — фраза стоит целиком, без набора; скрытая вкладка — цикл стоит.
(() => {
  const uzel = document.getElementById('frazy-tekst');
  const frazy = Array.isArray(window.arkadaFrazy) ? window.arkadaFrazy : [];
  if (!uzel || !frazy.length) return;
  const polosa = uzel.closest('.frazy');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const BUKVA = 45; const GASNET = 400; const PUSTO = 300; const ZNACHOK = ' (с)';
  const derzhim = (n) => Math.max(8000, n * 250);
  // кегль под ширину строки: целая фраза влезает без многоточия (до 9 px)
  const vlezt = (s) => { uzel.style.fontSize = ''; uzel.textContent = s; let f = parseFloat(getComputedStyle(uzel).fontSize) || 12; while (f > 9 && uzel.scrollWidth > uzel.clientWidth + 1) { f -= 0.5; uzel.style.fontSize = `${f}px`; } uzel.textContent = ''; };
  let k = Math.floor(Math.random() * frazy.length);
  let zhivo = !document.hidden; let tik = 0; let zhdat = 0; let krug = 0;
  const sleduyushchaya = () => { if (frazy.length < 2) return k; let n = k; while (n === k) n = Math.floor(Math.random() * frazy.length); return n; };
  const pokazat = (s, n) => { uzel.textContent = (s + ZNACHOK).slice(0, Math.max(0, n)); };
  const shag = (s, ot, do_, ms) => new Promise((gotovo) => {
    let n = ot; polosa.dataset.nabor = '1';
    tik = setInterval(() => {
      n += ot < do_ ? 1 : -1; pokazat(s, n);
      if (n === do_ || !zhivo) { clearInterval(tik); delete polosa.dataset.nabor; gotovo(); }
    }, ms);
  });
  const pauza = (ms) => new Promise((g) => { zhdat = setTimeout(g, ms); });
  const zapusk = async (moy) => {
    while (zhivo && moy === krug) {
      const s = frazy[k]; const vse = s.length + ZNACHOK.length;
      uzel.title = s + ZNACHOK; uzel.style.transition = 'none'; uzel.style.opacity = '1'; vlezt(s + ZNACHOK);
      if (reduce.matches) pokazat(s, vse); else { await shag(s, 0, vse, BUKVA); if (!zhivo || moy !== krug) break; }
      await pauza(derzhim(vse)); if (!zhivo || moy !== krug) break;
      uzel.style.transition = `opacity ${GASNET}ms ease`; uzel.style.opacity = '0'; await pauza(GASNET + PUSTO);
      if (moy !== krug) break;
      k = sleduyushchaya();
    }
  };
  const start = () => { krug += 1; clearInterval(tik); clearTimeout(zhdat); delete polosa.dataset.nabor; if (zhivo) zapusk(krug); };
  document.addEventListener('visibilitychange', () => { zhivo = !document.hidden; start(); });
  reduce.addEventListener('change', start);
  start();
})();
