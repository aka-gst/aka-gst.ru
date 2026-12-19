/*
 * ДВЕ ВКЛАДКИ — ОДНА ЗАПИСЬ (27.10, перед показом тестерам; свод п.29:
 * тихая потеря прогресса ищется раньше новых фич).
 *
 * Тестер открывает ссылку дважды — обе вкладки пишут в одно хранилище
 * браузера: сохранения деревни (src/derevnya/sohranenie.js), память
 * (src/pamyat/), журнал тестера (src/glavnoe/tester.js), достижения,
 * навыки. Вторая вкладка, загрузившись, ещё и переносит живой журнал
 * первой в «прошлую партию» и стирает его. Молча.
 *
 * Как устроено:
 *   * замок — запись KLYUCH { id, t } в localStorage; хозяин обновляет t
 *     раз в 2 с (сердцебиение) и снимает замок при закрытии вкладки;
 *   * BroadcastChannel — мгновенные вести между вкладками: «занял»,
 *     «отпустил»; событие storage по ключу замка — то же для браузеров
 *     без канала;
 *   * вкладка без замка не пишет в localStorage НИЧЕГО (белый список, а не
 *     чёрный — свод п.25: писатель, добавленный завтра, тоже не пройдёт):
 *     setItem/removeItem/clear у localStorage пропускают только ключ
 *     замка. Хозяин перед каждой записью сверяет замок: если его забрали
 *     (та вкладка спала дольше 8 с, и замок взяли), он сам становится
 *     вкладкой без замка, а не затирает чужое;
 *   * вкладка без замка видит строку «ИГРА ОТКРЫТА В ДРУГОЙ ВКЛАДКЕ» и
 *     кнопку ИГРАТЬ ЗДЕСЬ: замок свободен — берёт его и перезагружается
 *     (свежая загрузка читает то, что записала первая вкладка); занят —
 *     первое нажатие спрашивает словами о цене, второе забирает замок,
 *     а та вкладка перестаёт сохранять и сама показывает строку.
 *
 * Не тихо (свод 7р): число непропущенных записей — ZAMOK.zablokirovano,
 * видно в window.technomagic.vkladki; игроку — строка сверху.
 *
 * Только в браузере (есть Storage и document); в node-тестах выключено.
 * Поломка для проверки: ?bezzamka — замка нет, обе вкладки пишут, как до
 * 27.10 (tools/proverka-dvuh-vkladok.mjs, отрицательный контроль).
 */

export const KLYUCH = 'technomagic.zamok-vkladki.v1';
const KANAL = 'technomagic-vkladki';
const PULS_MS = 2000;
/* Замок без сердцебиения дольше этого — свободен (вкладку убили, не дав
   снять замок; фоновая вкладка бьёт реже, но сверяет замок перед записью). */
export const PROTUH_MS = 8000;

export const ZAMOK = {
  id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
  vkl: false,
  vladeyu: false,
  zablokirovano: 0,
  poslednyaya: '',
  podtverdit: false,
};

const okno = typeof window !== 'undefined' ? window : null;
const doc = typeof document !== 'undefined' ? document : null;
let hran = null;
try { hran = okno && okno.localStorage; } catch { hran = null; }
const proto = typeof Storage !== 'undefined' ? Storage.prototype : null;
const bezZamka = Boolean(okno && /(^|[?&])bezzamka([=&]|$)/.test(okno.location.search.slice(1)));

const pisat0 = proto && proto.setItem;
const ubrat0 = proto && proto.removeItem;
const ochistit0 = proto && proto.clear;
let kanal = null;

function chitatZamok() {
  try { return JSON.parse(hran.getItem(KLYUCH) || 'null'); } catch { return null; }
}
const moy = () => { const z = chitatZamok(); return Boolean(z && z.id === ZAMOK.id); };
export const zamokSvoboden = (z = chitatZamok(), seychas = Date.now()) => !z || !z.id || seychas - (Number(z.t) || 0) > PROTUH_MS;

function vzyat() {
  try { pisat0.call(hran, KLYUCH, JSON.stringify({ id: ZAMOK.id, t: Date.now() })); } catch { /* полное хранилище — замок не нужен, писать всё равно некуда */ }
  ZAMOK.vladeyu = true;
}
function poteryat() {
  if (!ZAMOK.vladeyu) return;
  ZAMOK.vladeyu = false;
  pokazatStroku();
}

/* Запись в localStorage: хозяину — да (сверив замок), остальным — нет. */
function propustit(st, k) {
  if (st !== hran || !ZAMOK.vkl || k === KLYUCH) return true;
  if (ZAMOK.vladeyu && moy()) return true;
  if (ZAMOK.vladeyu) poteryat();
  ZAMOK.zablokirovano += 1;
  ZAMOK.poslednyaya = String(k);
  return false;
}

/* ---------- строка «игра открыта в другой вкладке» ---------- */
let stroka = null;
function sobratStroku() {
  if (stroka || !doc || !doc.body) return stroka;
  stroka = doc.createElement('div');
  stroka.id = 'dveVkladki';
  stroka.className = 'dve-vkladki';
  stroka.setAttribute('role', 'alert');
  /* Вид — здесь же, а не в style.css: модуль грузится первым и живёт сам.
     Сверху поверх всего (у тестовой карточки 1100), но не на углах: там
     значок паузы, за ним «НА САЙТ» (свод п.29б — дверь всегда достижима). */
  stroka.style.cssText = 'position:fixed;left:50%;top:max(6px, env(safe-area-inset-top));transform:translateX(-50%);width:min(560px, calc(100vw - 128px));box-sizing:border-box;'
    + 'z-index:1200;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px 12px;'
    + 'padding:8px 10px;background:#1a0a14f2;border:2px solid #ff2d95;color:#ffd6ea;'
    + 'font:800 12px ui-monospace, Menlo, monospace;letter-spacing:.08em;text-align:center';
  const t = doc.createElement('span');
  t.className = 'dve-vkladki-tekst';
  const b = doc.createElement('button');
  b.type = 'button';
  b.id = 'dveVkladkiIgrat';
  b.style.cssText = 'min-height:44px;min-width:44px;padding:0 14px;border:1px solid #ff2d95;background:#2a0f20;color:#fff;font:800 12px ui-monospace, Menlo, monospace;letter-spacing:.08em;cursor:pointer';
  b.addEventListener('click', igratZdes);
  stroka.append(t, b);
  doc.body.append(stroka);
  return stroka;
}
function obnovitStroku() {
  if (!stroka) return;
  const svoboden = zamokSvoboden();
  stroka.querySelector('.dve-vkladki-tekst').textContent = ZAMOK.podtverdit
    ? 'ТА ВКЛАДКА ПЕРЕСТАНЕТ СОХРАНЯТЬ — ЕЁ НЕСОХРАНЁННОЕ ПРОПАДЁТ'
    : (svoboden ? 'ИГРА БЫЛА ОТКРЫТА В ДРУГОЙ ВКЛАДКЕ — ЗДЕСЬ НЕ СОХРАНЯЕТСЯ' : 'ИГРА ОТКРЫТА В ДРУГОЙ ВКЛАДКЕ — ЗДЕСЬ НЕ СОХРАНЯЕТСЯ');
  stroka.querySelector('button').textContent = ZAMOK.podtverdit ? 'ТОЧНО, ИГРАТЬ ЗДЕСЬ' : 'ИГРАТЬ ЗДЕСЬ';
}
function pokazatStroku() {
  if (!doc) return;
  if (!doc.body) { doc.addEventListener('DOMContentLoaded', pokazatStroku, { once: true }); return; }
  sobratStroku();
  obnovitStroku();
  stroka.hidden = false;
}
/* ИГРАТЬ ЗДЕСЬ: свободно — взять и перезагрузиться; занято — спросить, потом забрать. */
function igratZdes() {
  if (!zamokSvoboden() && !ZAMOK.podtverdit) { ZAMOK.podtverdit = true; obnovitStroku(); return; }
  vzyat();
  try { if (kanal) kanal.postMessage({ tip: 'zanyal', id: ZAMOK.id }); } catch { /* канал закрыт */ }
  okno.location.reload();
}

/* ---------- включение ---------- */
function vklyuchit() {
  ZAMOK.vkl = true;
  proto.setItem = function setItem(k, v) { if (propustit(this, k)) return pisat0.call(this, k, v); return undefined; };
  proto.removeItem = function removeItem(k) { if (propustit(this, k)) return ubrat0.call(this, k); return undefined; };
  proto.clear = function clear() { if (propustit(this, '*')) return ochistit0.call(this); return undefined; };

  if (zamokSvoboden() || moy()) vzyat();
  else pokazatStroku();

  try { kanal = new BroadcastChannel(KANAL); } catch { kanal = null; }
  if (kanal) {
    kanal.onmessage = (e) => {
      const m = e.data || {};
      if (m.tip === 'zanyal' && m.id !== ZAMOK.id) poteryat();
      if (m.tip === 'otpustil' && !ZAMOK.vladeyu) obnovitStroku();
    };
    if (ZAMOK.vladeyu) kanal.postMessage({ tip: 'zanyal', id: ZAMOK.id });
  }
  okno.addEventListener('storage', (e) => {
    if (e.key !== KLYUCH && e.key !== null) return;
    /* Замок переписала другая вкладка — он больше не мой. */
    if (ZAMOK.vladeyu && !moy() && !zamokSvoboden()) poteryat();
    else if (!ZAMOK.vladeyu) obnovitStroku();
  });
  setInterval(() => {
    if (ZAMOK.vladeyu) {
      if (moy() || zamokSvoboden()) vzyat();
      else poteryat();
    } else obnovitStroku();
  }, PULS_MS);
  /* Вернулись назад из кэша страниц: замок мог уйти другой вкладке. */
  okno.addEventListener('pageshow', (e) => {
    if (!e.persisted || !ZAMOK.vladeyu) return;
    if (moy() || zamokSvoboden()) vzyat();
    else poteryat();
  });
  okno.addEventListener('pagehide', () => {
    if (!ZAMOK.vladeyu || !moy()) return;
    try { ubrat0.call(hran, KLYUCH); } catch { /* нет */ }
    try { if (kanal) kanal.postMessage({ tip: 'otpustil', id: ZAMOK.id }); } catch { /* нет */ }
  });
}

if (okno && doc && hran && proto && pisat0 && !bezZamka) vklyuchit();
else ZAMOK.vladeyu = true;
/* Для проверок и пульта: кто хозяин, сколько записей не пропущено. */
if (okno) okno.technomagicVkladki = ZAMOK;
