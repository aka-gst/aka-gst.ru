// AFTERFLOW на сайте: «НА САЙТ» (п.29б) и счётчик /pulse (п.30). Игру не трогает —
// смотрит только на body[data-state], который ставит сама игра (home/loading/countdown/playing/paused/results).
import { createPulse, attachExit } from './vendor/site-shell@v1.2.0/src/index.js';

const pulse = createPulse({ game: 'afterflow' });
const ИДЁТ = new Set(['countdown', 'playing', 'paused']);
const sost = () => document.body?.dataset.state || 'home';
const knopka = document.getElementById('toSite');
if (knopka) attachExit(knopka, { started: () => ИДЁТ.has(sost()), pulse });

const vybor = (sel, k) => document.querySelector(sel)?.dataset[k] || '';
const chislo = (id) => parseInt(String(document.getElementById(id)?.textContent || '').replace(/\D/g, ''), 10) || 0;
let popytka = 0, nachalo = 0, bylo = sost();

function smena(novoe) {
  const staroe = bylo; bylo = novoe;
  if (novoe === staroe) return;
  const sek = nachalo ? Math.round((performance.now() - nachalo) / 1000) : 0;
  if ((novoe === 'countdown' || novoe === 'playing') && !ИДЁТ.has(staroe)) {
    nachalo = performance.now();
    pulse.start(++popytka, { mode: vybor('[data-game-mode].selected', 'gameMode'), difficulty: vybor('[data-difficulty].selected', 'difficulty') });
  } else if (novoe === 'results' && ИДЁТ.has(staroe)) {
    pulse.victory({ rank: String(document.getElementById('resultGrade')?.textContent || '').trim().slice(0, 2), seconds: sek, accuracy: chislo('resultAccuracy') });
    pulse.screen('results');
    nachalo = 0;
  } else if (novoe === 'home' && ИДЁТ.has(staroe)) {
    pulse.defeat({ seconds: sek, reason: 'vyshel' });
    nachalo = 0;
  }
}
new MutationObserver(() => smena(sost())).observe(document.body, { attributes: true, attributeFilter: ['data-state'] });

// Обучение реагирует на действие (приёмка 05.12, п.7: подсказка «выбери нужный блок» гасла по таймеру при любых нажатиях).
// Пока игрок не нажал — называем кнопки; первое ← → / A / D / касание — «✓ есть!» и что ловить; потом подсказка уходит.
const deystvie = document.getElementById('controlAction'), podskazka = document.getElementById('controlHint');
let nazhatiy = 0, ozhidanie = 0, derzhatDo = 0;
const skazat = (t, kak = '') => { if (!deystvie || !podskazka) return; deystvie.textContent = t; podskazka.dataset.obuchenie = kak; podskazka.style.opacity = '1'; };
function nazhal() {
  if (sost() !== 'playing') return;
  nazhatiy++; clearTimeout(ozhidanie);
  if (nazhatiy === 1) { skazat('✓ есть! встань на полосу с блоком — каждый пойманный даёт очки и серию', 'ok'); derzhatDo = performance.now() + 4000; }
}
addEventListener('keydown', (e) => { if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(e.code)) nazhal(); });
for (const id of ['touchLeft', 'touchRight']) document.getElementById(id)?.addEventListener('pointerdown', nazhal);
new MutationObserver(() => {
  if (sost() === 'countdown') { nazhatiy = 0; derzhatDo = 0; clearTimeout(ozhidanie); skazat('жми ← → (или касание слева / справа) — двигай корабль по полосам', 'zhdu');
    ozhidanie = setTimeout(() => { if (!nazhatiy && sost() === 'playing') skazat('попробуй ← или → — корабль сменит полосу', 'zhdu'); }, 8000); }
}).observe(document.body, { attributes: true, attributeFilter: ['data-state'] });
// игра сама переписывает текст подсказки — пока «✓ есть!» держится 4 с, возвращаем наш
setInterval(() => { if (derzhatDo && performance.now() < derzhatDo && deystvie && !deystvie.textContent.startsWith('✓')) skazat('✓ есть! встань на полосу с блоком — каждый пойманный даёт очки и серию', 'ok'); }, 200);
