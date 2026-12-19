/*
 * РЕЖИМ ТЕСТЕРА — ?tester (27.10). Сергей рассылает ссылку людям на тест;
 * журнал партии (src/zhurnal.js) должен дойти до него файлом.
 * =========================================================
 * Только с флагом ?tester (без него игра как была):
 *   * журнал всё время лежит и в хранилище браузера — раз в SOHR_MS, при
 *     уходе из вкладки и при закрытии (скачать файл при выгрузке браузер не
 *     даёт, поэтому — хранилище);
 *   * выход «НА САЙТ» (после «да», если партия идёт) скачивает файл и
 *     показывает карточку «Скинь, пожалуйста, Серёже этот файл» — уход по
 *     кнопке карточки, а не сам: карточку надо успеть прочесть;
 *   * в паузе — кнопка ЗАКОНЧИТЬ ТЕСТ: скачать и та же карточка;
 *   * прошлую партию закрыли, не скачав, — сверху баннер «Прошлая игра не
 *     сохранена для Серёжи — СКАЧАТЬ». Скачал — баннера больше нет.
 * Карточка: имя файла, «в Загрузках», и как отправить с телефона —
 * ПОДЕЛИТЬСЯ (navigator.share с файлом, где браузер его умеет), иначе
 * обычное скачивание.
 *
 * Сеть не трогается: файл отдаёт сам браузер (Blob + download).
 * Проверка — tests/zhurnal-testa.mjs и tools/proverka-testera.mjs.
 */

import { ZHURNAL, journalNote, journalText, journalFileName, downloadJournal } from '../zhurnal.js';
import { S } from './sostoyanie.js';
import { journal } from './sobytiya.js';
import { pauseScreen } from './etazh.js';

export const KLYUCH = 'technomagic.test-zhurnal.v1';
export const PROSHLYY = 'technomagic.test-zhurnal.proshlyy.v1';
const SOHR_MS = 10000;
/* Журнал в хранилище — не больше стольких знаков (место делят сохранения деревни). */
const LIMIT = 450 * 1024;
/* Сыграно после последнего скачивания больше стольких секунд — «не сохранена»
   (заход на минуту, чтобы скачать прошлое, баннера не заслуживает). */
const NE_SKACHANO_S = 30;

export const estFlag = (search = '', hash = '') => /(^|[?&#])tester([=&#]|$)/i.test(`${search}${hash}`);
export const TESTER = typeof location !== 'undefined' && estFlag(location.search, location.hash);

function hran() {
  try { return globalThis.localStorage || null; } catch { return null; }
}
function chitat(store, k) {
  try { return store ? store.getItem(k) : null; } catch { return null; }
}
function pisat(store, k, v) {
  try { store.setItem(k, v); return true; } catch { return false; }
}
function ubrat(store, k) {
  try { store.removeItem(k); } catch { /* без хранилища */ }
}

const stan = { skachanoS: null, fayl: null, tekst: null, file: null, dalshe: null };

/* Журнал — в хранилище: сначала текст (большой), потом шапка-метка. */
export function sohranit(store = hran()) {
  if (!store || !ZHURNAL.on) return false;
  let tekst = journalText(journal, { limit: LIMIT });
  if (!pisat(store, `${KLYUCH}.tekst`, tekst)) {
    tekst = journalText(journal, { limit: 120 * 1024 });
    if (!pisat(store, `${KLYUCH}.tekst`, tekst)) return false;
  }
  return pisat(store, KLYUCH, JSON.stringify({ started: journal.startedAt, s: Math.round(journal.s), skachanoS: stan.skachanoS }));
}

/* Прошлая партия: метка есть, а сыграно после скачивания — больше порога. */
export function razobratProshloe(store = hran()) {
  if (!store) return null;
  let meta = null;
  try { meta = JSON.parse(chitat(store, KLYUCH) || 'null'); } catch { meta = null; }
  const tekst = chitat(store, `${KLYUCH}.tekst`);
  if (meta && tekst && meta.s - (meta.skachanoS ?? 0) > NE_SKACHANO_S) {
    pisat(store, PROSHLYY, JSON.stringify({ started: meta.started, s: meta.s }));
    pisat(store, `${PROSHLYY}.tekst`, tekst);
  }
  ubrat(store, KLYUCH);
  ubrat(store, `${KLYUCH}.tekst`);
  let p = null;
  try { p = JSON.parse(chitat(store, PROSHLYY) || 'null'); } catch { p = null; }
  const pt = chitat(store, `${PROSHLYY}.tekst`);
  return p && pt ? { ...p, tekst: pt } : null;
}

/* В файл прошлой партии — как кончилась: вкладку закрыли, не скачав. */
export function dopisatKonec(tekst) {
  let arr;
  try { arr = JSON.parse(tekst); } catch { return tekst; }
  if (!Array.isArray(arr)) return tekst;
  if (!arr.some((l) => l && (l.e === 'konec' || (l.e === 'note' && l.what === 'konec')))) {
    const i = arr.length && arr[arr.length - 1].e === 'hvost' ? arr.length - 1 : arr.length;
    arr.splice(i, 0, { e: 'konec', kak: 'zakryl-vkladku' });
  }
  return `[\n${arr.map((l) => JSON.stringify(l)).join(',\n')}\n]\n`;
}

/* ---------------- карточка ---------------- */

const $ = (id) => document.getElementById(id);

/* Элемент с классом и текстом — ссылкой, без поиска по id (так он есть и
   там, где документ игрушечный, — прогон в node). */
function el(doc, tag, cls = '', text = '') {
  const e = doc.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

const K = { karta: null };

function postavitKartochku(doc) {
  if (K.karta) return K;
  const s = el(doc, 'section', 'test-kartochka');
  s.id = 'testKartochka';
  s.hidden = true;
  s.setAttribute('role', 'dialog');
  s.setAttribute('aria-modal', 'true');
  const karta = el(doc, 'div', 'test-karta');
  const fayl = el(doc, 'p', 'test-fayl');
  K.imya = el(doc, 'b');
  fayl.append(K.imya, el(doc, 'span', '', 'в Загрузках'));
  K.kak = el(doc, 'p', 'test-kak');
  const knopki = el(doc, 'div', 'test-knopki');
  K.podelitsya = el(doc, 'button', 'veil-action', 'ПОДЕЛИТЬСЯ');
  K.eshche = el(doc, 'button', 'veil-second', 'СКАЧАТЬ ЕЩЁ РАЗ');
  K.dalshe = el(doc, 'button', 'veil-second', 'ДАЛЬШЕ');
  for (const b of [K.podelitsya, K.eshche, K.dalshe]) b.type = 'button';
  K.podelitsya.id = 'testPodelitsya';
  K.eshche.id = 'testEshche';
  K.dalshe.id = 'testDalshe';
  knopki.append(K.podelitsya, K.eshche, K.dalshe);
  karta.append(el(doc, 'span', 'veil-kicker', 'ЖУРНАЛ ИГРЫ'), el(doc, 'h2', 'test-zag', 'Скинь, пожалуйста, Серёже этот файл'), fayl, K.kak, knopki);
  s.append(karta);
  doc.body.appendChild(s);
  K.karta = s;
  K.eshche.addEventListener('click', () => { if (stan.tekst) downloadJournal(null, doc, { text: stan.tekst, name: stan.fayl }); });
  K.podelitsya.addEventListener('click', async () => {
    try {
      await navigator.share({ files: [stan.file], title: stan.fayl });
    } catch (error) {
      /* Отказ человека — не ошибка; остальное — файл скачивается ещё раз. */
      if (!error || error.name !== 'AbortError') downloadJournal(null, doc, { text: stan.tekst, name: stan.fayl });
    }
  });
  K.dalshe.addEventListener('click', () => {
    s.hidden = true;
    const d = stan.dalshe;
    stan.dalshe = null;
    if (d) d();
  });
  return K;
}

function mozhnoPodelitsya(file) {
  try {
    return Boolean(file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] }));
  } catch { return false; }
}

/*
 * Скачать и показать карточку. tekst/fayl — готовые (прошлая партия), иначе
 * текущий журнал. dalshe — { slovo, fn }: главная кнопка карточки.
 */
export function skachatIPokazat({ tekst = null, fayl = null, dalshe = null, doc = document } = {}) {
  postavitKartochku(doc);
  stan.tekst = tekst || journalText(journal);
  stan.fayl = fayl || journalFileName();
  const imya = downloadJournal(null, doc, { text: stan.tekst, name: stan.fayl });
  stan.file = typeof File === 'function' ? new File([stan.tekst], stan.fayl, { type: 'application/json' }) : null;
  const delit = mozhnoPodelitsya(stan.file);
  const palec = (navigator.maxTouchPoints || 0) > 0;
  K.imya.textContent = imya || stan.fayl;
  K.podelitsya.hidden = !delit;
  K.kak.textContent = delit
    ? 'С телефона: ПОДЕЛИТЬСЯ — и выбери, кому отправить'
    : palec
      ? 'С телефона: «Файлы» → «Загрузки» — оттуда и отправь'
      : 'Перетащи его в переписку с Серёжей';
  K.dalshe.textContent = (dalshe && dalshe.slovo) || 'ДАЛЬШЕ';
  /* Главная кнопка — заметная, если делиться нечем (иначе главная — ПОДЕЛИТЬСЯ). */
  K.dalshe.className = delit ? 'veil-second' : 'veil-action';
  stan.dalshe = dalshe && dalshe.fn;
  K.karta.hidden = false;
  return imya;
}

function otmetitSkachano(store = hran()) {
  stan.skachanoS = Math.round(journal.s);
  sohranit(store);
}

/* «НА САЙТ» в режиме теста: файл, карточка, уход — кнопкой карточки. */
export function testerVyhod(href) {
  if (!TESTER) return false;
  if (S.scene === 'play') pauseScreen();
  journalNote(journal, S.world, 'konec', { kak: 'na-sayt' });
  skachatIPokazat({ dalshe: { slovo: 'НА САЙТ', fn: () => { window.location.href = href; } } });
  otmetitSkachano();
  return true;
}

function zakonchitTest() {
  journalNote(journal, S.world, 'konec', { kak: 'zakonchil-test' });
  skachatIPokazat({ dalshe: { slovo: 'ИГРАТЬ ДАЛЬШЕ', fn: () => {} } });
  otmetitSkachano();
}

function postavitBanner(doc, proshloe, store) {
  const b = el(doc, 'div', 'test-banner');
  b.id = 'testBanner';
  b.setAttribute('role', 'status');
  const skachat = el(doc, 'button', '', 'СКАЧАТЬ');
  const zakryt = el(doc, 'button', '', '✕');
  skachat.type = 'button';
  zakryt.type = 'button';
  skachat.id = 'testBannerSkachat';
  zakryt.setAttribute('aria-label', 'Скрыть');
  b.append(el(doc, 'span', '', 'Прошлая игра не сохранена для Серёжи'), skachat, zakryt);
  doc.body.appendChild(b);
  skachat.addEventListener('click', () => {
    const d = new Date(`${proshloe.started}Z`);
    skachatIPokazat({ tekst: dopisatKonec(proshloe.tekst), fayl: journalFileName(Number.isNaN(d.getTime()) ? new Date() : d), dalshe: { slovo: 'ЗАКРЫТЬ', fn: () => {} } });
    ubrat(store, PROSHLYY);
    ubrat(store, `${PROSHLYY}.tekst`);
    b.remove();
  });
  zakryt.addEventListener('click', () => b.remove());
  return b;
}

function postavitKnopkuPauzy(doc) {
  const naSayt = $('veilNaSayt');
  if (!naSayt || stan.knopka) return;
  const k = doc.createElement('button');
  k.type = 'button';
  k.id = 'veilTestKonec';
  k.className = 'veil-second veil-test-konec';
  k.textContent = 'ЗАКОНЧИТЬ ТЕСТ';
  k.hidden = true;
  naSayt.after(k);
  stan.knopka = k;
  k.addEventListener('click', (e) => { e.currentTarget.blur(); zakonchitTest(); });
  const id = setInterval(() => { const nado = S.scene === 'pause'; if (k.hidden === nado) k.hidden = !nado; }, 200);
  id?.unref?.();
}

export function postavitTester(doc = typeof document !== 'undefined' ? document : null) {
  if (!TESTER || !doc || !doc.body) return false;
  const store = hran();
  const proshloe = razobratProshloe(store);
  if (proshloe) postavitBanner(doc, proshloe, store);
  postavitKnopkuPauzy(doc);
  /* Кнопка ЖУРНАЛ в книге (knopki.js) — тоже скачивание. */
  const zh = $('tomeJournal');
  if (zh) zh.addEventListener('click', () => otmetitSkachano(store));
  const id = setInterval(() => sohranit(store), SOHR_MS);
  /* В node (прогон) таймер не держит процесс. */
  id?.unref?.();
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) sohranit(store); });
  window.addEventListener('pagehide', () => sohranit(store));
  return true;
}
