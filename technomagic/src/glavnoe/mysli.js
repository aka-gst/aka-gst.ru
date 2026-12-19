/*
 * ТЕХНОМАГИЯ — МЫСЛИ на экране (этап 10, 27.10): вкладка «МЫСЛИ» в книге —
 * карта улик трёх нитей, как «Мысли» в Pathologic 2. Модель — src/mysli/karta.js,
 * разметка — src/mysli/svg.js; здесь — DOM, касание и точка «новое».
 *
 *   ВКЛАДКА   рядом с КНИГА и НАВЫКИ; видна на этаже деревни (там живёт
 *             записная книжка героя, src/kvesty/knizhka.js). Книга и так
 *             ставит мир на паузу — отдельного окна нет (docs/INTERFEYS-PRAVILA.md).
 *   ОКНО      карта двигается пальцем и мышью, два пальца и колесо — масштаб.
 *             На ПК карта видна целиком; на телефоне — крупно (пузырь ≥ 44
 *             точек), от подвала. Страница не прокручивается: touch-action none.
 *   СТРОКА    касание или наведение на пузырь — строка под картой: мысль,
 *             откуда, в каком прохождении, «не сбудется» с причиной.
 *   НОВОЕ     новая улика (событие 'ulika') — точка на КНИГЕ, как у
 *             достижений, и на вкладке, пока её не открыли. Без баннера.
 */

import { ui } from './osnova.js';
import { S } from './sostoyanie.js';
import { pometitKnigu } from './dostizheniya.js';
import { pulse } from '../pulse.js';
import { kartaMysley, opisanie } from '../mysli/karta.js';
import { svgKarty } from '../mysli/svg.js';
import { HOLST, PODVAL } from '../mysli/raskladka.js';
import { PODPISI } from '../mysli/stroki.js';

/* Масштаб окна: точек экрана на единицу холста. Телефон начинает с KRUPNO
   (пузырь 60 единиц → 45 точек), ПК — со «всё видно». */
export const OKNO = Object.freeze({ krupno: 0.75, maks: 2, sdvigKasaniya: 8 });

const el = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);
let karta = null;
const vid = { x: 0, y: 0, w: HOLST.w, h: HOLST.h, s: 1, fit: 1 };
const palcy = new Map();
let zhest = null;

export const mysliVidny = (world) => Boolean(world && world.level && world.level.derevnya);

function razmer(okno) {
  const W = (okno && okno.clientWidth) || HOLST.w;
  const H = (okno && okno.clientHeight) || HOLST.h;
  return { W, H };
}

function primenit() {
  const okno = el('tomeMysliOkno');
  const { W, H } = razmer(okno);
  vid.w = W / vid.s;
  vid.h = H / vid.s;
  /* Холст уже окна — посередине; шире — не дальше края с запасом в пузырь. */
  const zapas = 40;
  vid.x = vid.w >= HOLST.w ? (HOLST.w - vid.w) / 2 : Math.max(-zapas, Math.min(HOLST.w - vid.w + zapas, vid.x));
  vid.y = vid.h >= HOLST.h ? (HOLST.h - vid.h) / 2 : Math.max(-zapas, Math.min(HOLST.h - vid.h + zapas, vid.y));
  const svg = okno && okno.querySelector ? okno.querySelector('svg') : null;
  if (svg) svg.setAttribute('viewBox', `${vid.x.toFixed(1)} ${vid.y.toFixed(1)} ${vid.w.toFixed(1)} ${vid.h.toFixed(1)}`);
}

/* Масштаб s с точкой (px, py) окна на месте. */
function mashtab(s, px, py) {
  const s2 = Math.max(vid.fit, Math.min(OKNO.maks, s));
  const cx = vid.x + px / vid.s;
  const cy = vid.y + py / vid.s;
  vid.s = s2;
  vid.x = cx - px / s2;
  vid.y = cy - py / s2;
  primenit();
}

function nachalnyyVid() {
  const { W, H } = razmer(el('tomeMysliOkno'));
  vid.fit = Math.min(W / HOLST.w, H / HOLST.h);
  vid.s = vid.fit >= OKNO.krupno * 0.85 ? vid.fit : OKNO.krupno;
  vid.fit = Math.min(vid.fit, vid.s);
  vid.x = PODVAL.x - W / vid.s / 2;
  vid.y = PODVAL.y - H / vid.s / 2;
  primenit();
}

function stroka(text) {
  const s = el('tomeMysliStroka');
  if (s) s.textContent = text;
}
/* Пояснение карты: только про то, что на ней сейчас есть (свод п.10). */
function strokaPoUmolchaniyu() {
  if (!karta || karta.pusto) return PODPISI.pusto;
  const chasti = [PODPISI.legenda];
  if (karta.uzly.some((u) => u.proshloe)) chasti.push(PODPISI.legendaProshloe);
  if (karta.uzly.some((u) => u.status === 'ne-sbudetsya')) chasti.push(PODPISI.legendaNe);
  return chasti.join(' · ');
}

function pokazatUliku(id) {
  if (!karta) return;
  const u = karta.uzly.find((x) => x.id === id);
  if (!u) return;
  stroka(opisanie(u));
  const okno = el('tomeMysliOkno');
  for (const g of (okno && okno.querySelectorAll ? okno.querySelectorAll('.mysl') : [])) g.classList.toggle('vybrana', g.dataset.ulika === id);
}

/* Нарисовать вкладку по книжке мира. Ответ — модель (для проверок). */
export function renderMysli() {
  const okno = el('tomeMysliOkno');
  const w = S.world;
  karta = kartaMysley(w && w.knizhka, { prohod: (S.level && S.level.prohod) || 1 });
  if (okno) {
    okno.innerHTML = svgKarty(karta);
    okno.dataset.pusto = karta.pusto ? '1' : '0';
  }
  stroka(strokaPoUmolchaniyu());
  nachalnyyVid();
  return karta;
}

/* Вкладку открыли: снять точку, посчитать (только числа, свод п.30). */
export function mysliOtkryty() {
  const k = renderMysli();
  pometitVkladku(false);
  pulse('mysli-otkryty', { uliki: k.uzly.length, ne: k.uzly.filter((u) => u.status === 'ne-sbudetsya').length, prohod: k.prohod });
  return k;
}

function pometitVkladku(est) {
  const b = ui.tome && ui.tome.querySelector ? ui.tome.querySelector('button[data-vkl="mysli"]') : null;
  if (b) b.dataset.novoe = est ? '1' : '0';
}

/* После кадра мира (src/glavnoe/sobytiya.js): новая улика — точка на книге. */
export function mysliKadr() {
  const w = S.world;
  if (!w || !mysliVidny(w)) return;
  if (!w.events.some((e) => e.type === 'ulika')) return;
  pometitKnigu(true);
  pometitVkladku(true);
}

/* ---------- окно: палец, мышь, колесо ---------- */

function tochka(okno, e) {
  const r = okno.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function podklyuchit() {
  const okno = el('tomeMysliOkno');
  if (!okno) return;
  okno.addEventListener('pointerdown', (e) => {
    const t = tochka(okno, e);
    palcy.set(e.pointerId, t);
    const g = e.target && e.target.closest ? e.target.closest('.mysl') : null;
    if (palcy.size === 1) zhest = { start: t, put: 0, ulika: g ? g.dataset.ulika : null, vx: vid.x, vy: vid.y };
    else { zhest = { pinch: true, s0: vid.s, d0: rasst(), put: Infinity }; }
    try { okno.setPointerCapture(e.pointerId); } catch (error) { /* старый браузер */ }
    e.preventDefault();
  });
  okno.addEventListener('pointermove', (e) => {
    if (!palcy.has(e.pointerId)) {
      /* Мышь без нажатия: наведение — строка. */
      const g = e.target && e.target.closest ? e.target.closest('.mysl') : null;
      if (g && e.pointerType === 'mouse') pokazatUliku(g.dataset.ulika);
      return;
    }
    const t = tochka(okno, e);
    palcy.set(e.pointerId, t);
    if (!zhest) return;
    if (zhest.pinch && palcy.size >= 2) {
      const [a, b] = [...palcy.values()];
      mashtab(zhest.s0 * (rasst() / (zhest.d0 || 1)), (a.x + b.x) / 2, (a.y + b.y) / 2);
    } else if (!zhest.pinch) {
      zhest.put = Math.max(zhest.put, Math.hypot(t.x - zhest.start.x, t.y - zhest.start.y));
      vid.x = zhest.vx - (t.x - zhest.start.x) / vid.s;
      vid.y = zhest.vy - (t.y - zhest.start.y) / vid.s;
      primenit();
    }
    e.preventDefault();
  });
  const konec = (e) => {
    if (!palcy.has(e.pointerId)) return;
    palcy.delete(e.pointerId);
    if (zhest && !zhest.pinch && zhest.put < OKNO.sdvigKasaniya && e.type === 'pointerup') {
      if (zhest.ulika) pokazatUliku(zhest.ulika);
      else stroka(strokaPoUmolchaniyu());
    }
    if (!palcy.size) zhest = null;
    else if (zhest && zhest.pinch) {
      const [ost] = [...palcy.values()];
      zhest = { start: ost, put: Infinity, ulika: null, vx: vid.x, vy: vid.y };
    }
  };
  okno.addEventListener('pointerup', konec);
  okno.addEventListener('pointercancel', konec);
  okno.addEventListener('wheel', (e) => {
    const t = tochka(okno, e);
    mashtab(vid.s * Math.exp(-e.deltaY * 0.0015), t.x, t.y);
    e.preventDefault();
  }, { passive: false });
  if (ui.tome) {
    ui.tome.addEventListener('click', (event) => {
      const b = event.target && event.target.closest ? event.target.closest('button[data-vkl="mysli"]') : null;
      /* Этот слушатель встаёт раньше слушателя вкладок (navyki.js импортирует
         этот модуль): вкладку показать сразу, иначе окно меряется скрытым. */
      if (b) { ui.tome.dataset.vkl = 'mysli'; mysliOtkryty(); }
    });
  }
}

function rasst() {
  const [a, b] = [...palcy.values()];
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 1;
}

/* Состояние окна — для проверок (tests/mysli-ekran.mjs). */
export const sostoyanieOkna = () => ({ ...vid });

podklyuchit();
