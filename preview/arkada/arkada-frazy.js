// «Аркадный зал»: бегущая строка фраз «ИИ: …» под шапкой — как на живой главной (design-preview/site/site.js):
// фраза набирается по букве (45 мс), висит 3,5 с, стирается, пауза — следующая: смена ~каждые 6 с (слово владельца).
// «(с)» — вместе с фразой (шутка Сергея). Фразы — window.arkadaFrazy (собирает tools/sobrat-arkadu.mjs из
// phrases.js, без мата — tools/bez-mata.mjs), побуквенно. Длинная обрезается многоточием, целиком — в подсказке.
// «Меньше движения» — фраза стоит целиком, без набора; скрытая вкладка — цикл стоит.
(() => {
  const uzel = document.getElementById('frazy-tekst');
  const frazy = Array.isArray(window.arkadaFrazy) ? window.arkadaFrazy : [];
  if (!uzel || !frazy.length) return;
  const polosa = uzel.closest('.frazy');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const BUKVA = 45; const STIRKA = 22; const DERZHIM = 3500; const PUSTO = 900; const ZNACHOK = ' (с)';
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
      uzel.title = s + ZNACHOK;
      if (reduce.matches) { pokazat(s, vse); await pauza(DERZHIM); } else {
        await shag(s, 0, vse, BUKVA); if (!zhivo || moy !== krug) break;
        await pauza(DERZHIM); if (!zhivo || moy !== krug) break;
        await shag(s, vse, 0, STIRKA); await pauza(PUSTO);
      }
      if (moy !== krug) break;
      k = sleduyushchaya();
    }
  };
  const start = () => { krug += 1; clearInterval(tik); clearTimeout(zhdat); delete polosa.dataset.nabor; if (zhivo) zapusk(krug); };
  document.addEventListener('visibilitychange', () => { zhivo = !document.hidden; start(); });
  reduce.addEventListener('change', start);
  start();
})();
