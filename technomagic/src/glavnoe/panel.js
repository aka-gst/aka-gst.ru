/*
 * ПАНЕЛЬ КОМПЬЮТЕРА «КАК В BG3» (отзыв Сергея 22.10, второй круг, п.32:
 * «кнопки на компе ужасные и бессмысленно огромные — посмотри, как у BG3»).
 *
 * Раскладка — style.css, «РАСКЛАДКА КОМПЬЮТЕРА v2». Здесь только проводка:
 *   * сцена на <body data-scena> — по ней прячутся кнопки, которым в этой
 *     сцене нечего делать (ссылка «НА САЙТ» в бою: дверь наружу — в паузе,
 *     два нажатия: значок паузы → «НА САЙТ», с вопросом при начатой
 *     партии — main.js, свод п.29б);
 *   * значок паузы и «НА САЙТ» в паузе;
 *   * СБРОС набранного (п.28): ✕ на цепочке заклинания, Esc и правая
 *     кнопка мыши (её «тап» — 'Throw' — до этого никто не читал), пока
 *     что-то набрано; иначе Esc — пауза, как была.
 * Проверка — tests/ui-panel.mjs.
 */

import { input, audio } from './osnova.js';
import { toggleMute } from './kadr.js';
import { S } from './sostoyanie.js';
import { pauseScreen } from './etazh.js';
import { kartaEst, pereklyuchitKartu } from './karta-mira.js';

const $ = (id) => document.getElementById(id);

/*
 * ВИД НИЖНЕЙ ПАНЕЛИ (27.10, Сергей: «интерфейс получше сделай, особенно
 * снизу кнопки»). Три вида — panel.css, по атрибуту <body data-panel>:
 *   a  ЩИТОК     — панель щитка: медь, клёпки, стрелочный счётчик заряда
 *                  в шве между стихиями и действиями, ПУСК — красная кнопка;
 *   b  ТИХО      — без подложек: стихии крупно, действия значками,
 *                  подписи — при наведении;
 *   c  КРИСТАЛЛ  — стихии на медной шине, шина ведёт в кристалл ПУСК
 *                  посередине, заряд — наполнение кристалла;
 *   d  ЩИТОК + КРИСТАЛЛ — выбор Сергея 27.10 («смесь первого и третьего»):
 *                  корпус и карболит «Щитка», шина и кристалл ПУСК
 *                  «Кристалла»; стрелочного счётчика нет — шкала одна.
 * ?panel=a|b|c|d — выбрать вид, ?panel=0 — панель до 27.10 (для сравнения).
 * Вид по умолчанию — PANEL.poUmolchaniyu. Только объёмный вид на компьютере
 * и на телефоне стоя; телефон боком — как был.
 */
export const PANEL = { poUmolchaniyu: 'd', vidy: ['a', 'b', 'c', 'd'] };
export function vidPaneli(search) {
  let q = null;
  try { q = new URLSearchParams(search || '').get('panel'); } catch { /* нет URLSearchParams */ }
  if (q === '0') return null;
  return PANEL.vidy.includes(q) ? q : PANEL.poUmolchaniyu;
}
try {
  const vid = vidPaneli(typeof location !== 'undefined' ? location.search : '');
  if (document.body && document.body.dataset) {
    if (vid) document.body.dataset.panel = vid;
    else delete document.body.dataset.panel;
  }
} catch { /* без DOM — вид не нужен */ }

function svyazat() {
  const sbros = $('hudStackSbros');
  if (sbros) input.bindButton(sbros, 'Dump');
  const pauza = $('pauzaOpen');
  if (pauza) pauza.addEventListener('click', (e) => { if (S.scene === 'play') pauseScreen(); e.currentTarget?.blur?.(); });
  const naSayt = $('veilNaSayt');
  if (naSayt) naSayt.addEventListener('click', () => { const a = document.querySelector('.game-home-menu'); if (a) a.click(); });
  const zvuk = $('veilZvuk');
  if (zvuk) zvuk.addEventListener('click', (e) => { toggleMute(); e.currentTarget?.blur?.(); });
  /* КНИГА, ЗАДАНИЯ, КАРТА из паузы (27.10): на телефоне стоя их кнопки
     в бою спрятаны за МЕНЮ. Нажал — пауза закрывается и открывается своё
     окно (книга и журнал сами держат мир, карта — окно поверх игры). */
  const izPauzy = (id, otkryt) => {
    const b = $(id);
    if (b) b.addEventListener('click', (e) => {
      e.currentTarget?.blur?.();
      if (S.scene !== 'pause') return;
      $('veilAction').click();
      otkryt();
    });
  };
  izPauzy('veilKniga', () => $('tomeOpen')?.click());
  izPauzy('veilZadaniya', () => $('questOpen')?.click());
  izPauzy('veilKarta', () => pereklyuchitKartu());
}
svyazat();

/* Набрано ли что-то в руке (то, что сбрасывает СБРОС). */
function nabrano() {
  const p = S.world && S.world.player;
  return Boolean(p && p.alive && (p.stack.length || p.chargeLeft > 0 || p.charging));
}

/*
 * Esc и правая кнопка (без протяжки) — сброс набранного, пока оно есть и
 * открыта игра (не книга, не журнал). Зовётся в кадре ДО ветки паузы:
 * забранная здесь клавиша паузу не откроет.
 */
/* Поломка для проверки (tests/ui-panel.mjs): перехват выключен. */
export const PANEL_POLOMKA = { on: false };

export function perehvatSbrosa() {
  if (PANEL_POLOMKA.on) return false;
  const throwTap = input.tookKey('Throw');
  if (S.scene !== 'play' || S.tomeVisible || S.logVisible || !nabrano()) return false;
  if (throwTap || input.tookKey('Escape')) { input.press('Dump'); return true; }
  return false;
}

/* Каждый кадр: сцена на <body>, видимость значка паузы и «НА САЙТ» в паузе. */
export function kadrPaneli() {
  const body = document.body;
  if (body && body.dataset && body.dataset.scena !== S.scene) body.dataset.scena = S.scene || '';
  /* Боком — та же панель, что стоя (bokom.css): «Комната» и деревня v2. */
  const odna = Boolean(S.level && (S.level.komnata || S.level.derevnya2));
  if (body && body.classList && body.classList.contains('odna-panel') !== odna) body.classList.toggle('odna-panel', odna);
  const pauza = $('pauzaOpen');
  if (pauza) { const nado = S.scene === 'play'; if (pauza.hidden === nado) pauza.hidden = !nado; }
  const naSayt = $('veilNaSayt');
  /* И на экране смерти (19.12, свод п.29б): ссылка шапки там под завесой. */
  if (naSayt) { const nado = S.scene === 'pause' || S.scene === 'dead'; if (naSayt.hidden === nado) naSayt.hidden = !nado; }
  const est = { veilKniga: true, veilZadaniya: Boolean(S.world && S.world.zhiteli), veilKarta: kartaEst() };
  for (const [id, mozhno] of Object.entries(est)) {
    const b = $(id);
    const nado = S.scene === 'pause' && mozhno;
    if (b && b.hidden === nado) b.hidden = !nado;
  }
  const zvuk = $('veilZvuk');
  if (zvuk) {
    const nado = S.scene === 'pause';
    if (zvuk.hidden === nado) zvuk.hidden = !nado;
    const t = audio.isMuted() ? 'ЗВУК: ВЫКЛ' : 'ЗВУК: ВКЛ';
    if (nado && zvuk.textContent !== t) { zvuk.textContent = t; zvuk.dataset.on = audio.isMuted() ? '0' : '1'; }
  }
}
