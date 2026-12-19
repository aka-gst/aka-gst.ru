/*
 * ЖУРНАЛ ТЕСТА — что видит и делает человек вне мира (27.10).
 * =========================================================
 * Мир пишет себя сам (src/zhurnal.js, journalFrame). Здесь — то, чего
 * мир не знает, а без него не понять, понятна ли игра:
 *
 *   устройство  шапка файла: экран, плотность точек, касание, ОС и
 *               браузер одним словом; vvod — первый раз за партию
 *               клавиатура, мышь, палец, геймпад (счёт — в шапке);
 *               ekran — смена размера окна или поворот;
 *   кадры       fps раз в FPS_SHAG с: кадров в секунду, длинных кадров
 *               (> DLINNYY мс) и самые длинные из них;
 *   ошибки      oshibka: window.onerror, unhandledrejection и сбой кадра
 *               (kadr.js ловит сам и кладёт в technomagic.error) — текст
 *               и стек без адреса и путей человека;
 *   окна        ui: книга, задания, карта, камера — открыл / закрыл и
 *               сколько держал; scena — смена сцены (пауза, смерть,
 *               итог, меню);
 *   впустую     vpustuyu: нажатие, после которого за OTKLIK_MS ничего
 *               не изменилось — ни герой, ни рука, ни сцена, ни окна,
 *               ни строка подсказки, ни отклик мира. Мера понятности:
 *               человек жмёт то, что считает кнопкой. Отказ мира
 *               («стихия закрыта», «посох пуст») — тоже последствие,
 *               он пишется миром (ev locked/dry…);
 *   рассказчик  rasskaz: каждая показанная строка (текст — один раз);
 *   вкладка     skryta / vernulas — ушёл из вкладки и вернулся.
 *
 * Ничего личного (свод, п.30): нажатие пишется кодом клавиши или именем
 * кнопки игры, набранного текста нет — поля ввода не слушаются вовсе.
 * Сеть не трогается.
 *
 * Ставится из main.js (postavitSled), кадр — sledKadr из цикла игры
 * (kadr.js): своего цикла нет. Проверка — tests/zhurnal-testa.mjs.
 */

import { journalLine } from '../zhurnal.js';
import { TILE_SIZE } from '../level.js';
import { CAMERA_KEYS } from '../view3d/vvod.js';
import { input, ui } from './osnova.js';
import { S } from './sostoyanie.js';
import { journal } from './sobytiya.js';

const FPS_SHAG = 5000;
const DLINNYY = 100;
const OTKLIK_MS = 700;
const VPUSTUYU_RAZ = 3000;
const KAMERA_RAZ = 2000;

const r1 = (v) => Math.round(v * 10) / 10;
const tm = () => (typeof window !== 'undefined' && window.technomagic) || {};

/* ОС и браузер одним словом — не отпечаток, а «на чём играли». */
export function platforma(ua = '') {
  const os = /iPhone|iPad|iPod/.test(ua) ? 'ios' : /Android/.test(ua) ? 'android' : /Mac OS X|Macintosh/.test(ua) ? 'mac'
    : /Windows/.test(ua) ? 'windows' : /Linux/.test(ua) ? 'linux' : '?';
  const br = /YaBrowser/.test(ua) ? 'yandex' : /Edg\//.test(ua) ? 'edge' : /Firefox|FxiOS/.test(ua) ? 'firefox'
    : /CriOS|Chrome/.test(ua) ? 'chrome' : /Safari/.test(ua) ? 'safari' : '?';
  return `${os}/${br}`;
}

/* Стек без адреса и путей: только src/файл:строка. */
export function chistyyStek(text = '') {
  return String(text)
    .replace(/(?:https?|file|blob|webpack):\/\/[^\s)]*?\/(src\/|tests\/)/g, '$1')
    .replace(/(?:https?|file|blob):\/\/[^\s)]*/g, '…')
    .replace(/\/(?:Users|home)\/[^/\s]+/g, '~')
    .replace(/@/g, ' at ')
    .split('\n').slice(0, 8).join('\n').slice(0, 800);
}

/* Подпись цели нажатия: имя кнопки игры, не текст человека. */
function podpis(el) {
  if (!el || !el.tagName) return '?';
  if (el.tagName === 'CANVAS') return 'pole';
  const kn = el.closest ? el.closest('button, a, [data-cam], summary, [role="button"]') : null;
  const t = kn || el;
  if (t.dataset && t.dataset.cam) return `cam:${t.dataset.cam}`;
  if (t.id) return t.id;
  const cls = typeof t.className === 'string' ? t.className.split(/\s+/).filter(Boolean)[0] : '';
  const parentId = t.parentElement && t.parentElement.closest ? (t.parentElement.closest('[id]') || {}).id : '';
  return `${t.tagName.toLowerCase()}${cls ? `.${cls}` : ''}${parentId ? `<${parentId}` : ''}`;
}

const okna = () => ({
  kniga: Boolean(S.tomeVisible),
  zadaniya: Boolean(S.logVisible),
  karta: Boolean(S.kartaVisible),
  kamera: (document.getElementById('camToggle') || { getAttribute: () => null }).getAttribute('aria-expanded') === 'true',
});

/* Что было на экране — для строки «застрял» (src/zhurnal.js). */
export function chtoNaEkrane(world) {
  const r = tm().rasskazchik && tm().rasskazchik.r;
  const otkryto = Object.entries(okna()).filter(([, v]) => v).map(([k]) => k);
  return {
    scena: S.scene,
    ...(world && world.hint && world.hint.text ? { podskazka: world.hint.text } : {}),
    ...(ui.toast && !ui.toast.hidden && ui.toast.textContent ? { tost: ui.toast.textContent.slice(0, 120) } : {}),
    ...(ui.trekerHead && ui.trekerHead.textContent ? { cel: ui.trekerHead.textContent.trim().slice(0, 120) } : {}),
    ...(r && r.line && r.line.text ? { rasskaz: r.line.text.slice(0, 160) } : {}),
    ...(otkryto.length ? { okna: otkryto } : {}),
  };
}

/* Отпечаток того, что видно: изменился — нажатие что-то сделало. */
function otpechatok() {
  const w = S.world;
  const p = w && w.player;
  const o = okna();
  return [
    S.scene, o.kniga, o.zadaniya, o.karta, o.kamera,
    p ? Math.round(p.x / 4) : 0, p ? Math.round(p.y / 4) : 0, p ? Math.round((p.angle || 0) * 4) : 0,
    p && p.stack ? p.stack.length : 0, p ? Boolean(p.charging || p.chargeLeft > 0) : false,
    ui.toast && !ui.toast.hidden ? ui.toast.textContent : '',
    ui.veil && !ui.veil.hidden ? (ui.veilKicker && ui.veilKicker.textContent) : '',
    S.talkShown || '', S.coinArmed, journal.otklik, journal.otkaz,
    document.activeElement && document.activeElement.tagName === 'DETAILS' ? 1 : 0,
    document.querySelectorAll ? document.querySelectorAll('details[open]').length : 0,
  ].join('|');
}

let stoit = false;
let tikFn = null;

/* Кадр оболочки — зовёт цикл игры (src/glavnoe/kadr.js), свой цикл не
   заводится: один кадр — один обход (и прогон в node ведёт один цикл). */
export function sledKadr(now) {
  if (tikFn) tikFn(now);
}

export function postavitSled({ win = typeof window !== 'undefined' ? window : null, doc = typeof document !== 'undefined' ? document : null } = {}) {
  if (stoit || !win || !doc || !doc.addEventListener) return false;
  stoit = true;
  const j = journal;
  const nav = win.navigator || {};
  j.ekran = chtoNaEkrane;
  j.shapka = {
    ekran: [win.innerWidth, win.innerHeight],
    dpr: r1(win.devicePixelRatio || 1),
    kasanie: (nav.maxTouchPoints || 0) > 0,
    platforma: platforma(nav.userAgent || ''),
    vvod: { klava: 0, mysh: 0, palec: 0, pad: 0 },
    nazhatiy: 0,
    vpustuyu: 0,
    oshibok: 0,
  };
  const sh = j.shapka;
  const pervyy = new Set();
  const vvod = (vid) => {
    sh.vvod[vid] += 1;
    if (!pervyy.has(vid)) { pervyy.add(vid); journalLine(j, { e: 'vvod', vid }, S.world); }
  };

  /* --- ошибки --- */
  const vidannye = new Map();
  const oshibka = (gde, msg, stek) => {
    const m = chistyyStek(msg).slice(0, 200);
    const n = (vidannye.get(m) || 0) + 1;
    vidannye.set(m, n);
    sh.oshibok += 1;
    if (n > 3) return;
    journalLine(j, { e: 'oshibka', gde, msg: m, ...(stek ? { stek: chistyyStek(stek) } : {}), ...(n > 1 ? { raz: n } : {}) }, S.world);
  };
  win.addEventListener('error', (e) => oshibka('onerror', e.message || String(e.error || '?'), e.error && e.error.stack));
  win.addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    oshibka('promise', (r && r.message) || String(r), r && r.stack);
  });
  let kadrOshibka = null;

  /* --- нажатия --- */
  const zhdut = [];
  const vpustuyuBylo = new Map();
  let kameraAt = -Infinity;
  const kamera = (act, kak) => {
    const now = performance.now();
    if (now - kameraAt < KAMERA_RAZ) return;
    kameraAt = now;
    journalLine(j, { e: 'ui', chto: 'kamera', act, kak }, S.world);
  };
  const nazhal = (kak, chto) => {
    sh.nazhatiy += 1;
    zhdut.push({ kak, chto, at: performance.now(), sig: otpechatok() });
    if (zhdut.length > 40) zhdut.shift();
  };
  const vPole = (t) => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
  /* На окне с перехватом: раньше игры и любых кнопок. */
  win.addEventListener('keydown', (e) => {
    if (e.repeat || vPole(e.target)) return;
    vvod('klava');
    if (CAMERA_KEYS[e.code] && !(e.ctrlKey || e.metaKey)) kamera(CAMERA_KEYS[e.code], 'klava');
    nazhal('klava', e.code || '?');
  }, true);
  win.addEventListener('pointerdown', (e) => {
    if (vPole(e.target)) return;
    const kak = e.pointerType === 'touch' ? 'palec' : e.pointerType === 'pen' ? 'palec' : 'mysh';
    vvod(kak);
    const chto = podpis(e.target);
    if (chto.startsWith('cam:')) kamera(chto.slice(4), kak);
    nazhal(kak, chto);
  }, true);
  win.addEventListener('wheel', () => { if (S.scene === 'play') kamera('koleso', 'mysh'); }, { capture: true, passive: true });

  /* --- вкладка --- */
  let skrytaAt = 0;
  doc.addEventListener('visibilitychange', () => {
    if (doc.hidden) { skrytaAt = performance.now(); journalLine(j, { e: 'skryta', scena: S.scene }, S.world); }
    else if (skrytaAt) journalLine(j, { e: 'vernulas', sek: Math.round((performance.now() - skrytaAt) / 1000) }, S.world);
  });

  /* --- окна, сцена, рассказчик, кадры: свой цикл --- */
  let bylo = okna();
  const otkrytoAt = {};
  let scena = S.scene;
  let mirBylo = S.world;
  let razmer = `${win.innerWidth}x${win.innerHeight}`;
  let razmerAt = 0;
  let prev = performance.now();
  let fpsAt = prev;
  let kadrov = 0;
  let dlinnyh = [];
  let rLast = null;
  const tekstSkazan = new Set();

  const tik = (now) => {
    try {
      const dt = now - prev;
      prev = now;
      if (!doc.hidden) {
        kadrov += 1;
        if (dt > DLINNYY && dt < 5000) dlinnyh.push(Math.round(dt));
      }
      if (now - fpsAt >= FPS_SHAG) {
        if (!doc.hidden && kadrov > 1) {
          const sek = (now - fpsAt) / 1000;
          dlinnyh.sort((a, b) => b - a);
          journalLine(j, { e: 'fps', k: Math.round(kadrov / sek), ...(dlinnyh.length ? { dl: dlinnyh.length, mx: dlinnyh.slice(0, 3) } : {}) }, S.world);
        }
        fpsAt = now;
        kadrov = 0;
        dlinnyh = [];
      }
      if (input.device && input.device() === 'pad') vvod('pad');

      /* сцена; мир сменился — какая сцена была до того (перезапуск, смерть, итог) */
      if (S.world !== mirBylo) { j.posleMira = scena; mirBylo = S.world; }
      if (S.scene !== scena) {
        journalLine(j, { e: 'scena', iz: scena, v: S.scene }, S.world);
        scena = S.scene;
      }
      /* окна */
      const est = okna();
      for (const k of Object.keys(est)) {
        if (est[k] === bylo[k]) continue;
        if (est[k]) { otkrytoAt[k] = now; journalLine(j, { e: 'ui', chto: k, otkr: true }, S.world); }
        else journalLine(j, { e: 'ui', chto: k, otkr: false, sek: Math.round((now - (otkrytoAt[k] || now)) / 1000) }, S.world);
      }
      bylo = est;
      /* размер окна (раз в секунду, не на каждом кадре протяжки) */
      const rz = `${win.innerWidth}x${win.innerHeight}`;
      if (rz !== razmer && now - razmerAt > 1000) {
        razmer = rz;
        razmerAt = now;
        journalLine(j, { e: 'ekran', w: win.innerWidth, h: win.innerHeight }, S.world);
      }
      /* рассказчик */
      const r = tm().rasskazchik && tm().rasskazchik.r;
      if (r && r.pokazano && r.pokazano.length) {
        const nov = [];
        for (let i = r.pokazano.length - 1; i >= 0 && r.pokazano[i] !== rLast; i -= 1) nov.unshift(r.pokazano[i]);
        rLast = r.pokazano[r.pokazano.length - 1];
        for (const st of nov.slice(-5)) {
          const pervyyRaz = !tekstSkazan.has(st.id);
          tekstSkazan.add(st.id);
          journalLine(j, { e: 'rasskaz', key: st.key, id: st.id, ...(pervyyRaz ? { text: st.text } : {}) }, S.world);
        }
      }
      /* сбой кадра (kadr.js ловит сам) */
      const err = tm().error;
      if (err && err !== kadrOshibka) { kadrOshibka = err; oshibka('kadr', err.message || String(err), err.stack); }
      /* нажатия: изменилось хоть что-то — нажатие сработало; OTKLIK_MS
         спустя без изменений — впустую */
      if (zhdut.length) {
        const sig = otpechatok();
        for (let i = zhdut.length - 1; i >= 0; i -= 1) {
          const z = zhdut[i];
          if (z.sig !== sig) { zhdut.splice(i, 1); continue; }
          if (performance.now() - z.at < OTKLIK_MS) continue;
          zhdut.splice(i, 1);
          sh.vpustuyu += 1;
          const key = `${z.kak}:${z.chto}`;
          if (now - (vpustuyuBylo.get(key) || -Infinity) < VPUSTUYU_RAZ) continue;
          vpustuyuBylo.set(key, now);
          const p = S.world && S.world.player;
          journalLine(j, { e: 'vpustuyu', kak: z.kak, chto: z.chto, scena: S.scene,
            ...(p ? { cell: [Math.floor(p.x / TILE_SIZE), Math.floor(p.y / TILE_SIZE)] } : {}) }, S.world);
        }
      }
    } catch (error) {
      /* Журнал не имеет права уронить игру — громко для нас (п.7р). */
      console.warn('журнал теста: сбой в кадре', error);
    }
  };
  tikFn = tik;
  return true;
}
