/*
 * РАССКАЗЧИК — подключение к игре.
 *
 * Одна точка входа: rasskazchikKadr(S, { ui, audio }) — её зовёт
 * drainEvents (src/glavnoe/sobytiya.js) каждый кадр, пока идёт игра.
 * Всё остальное — ядро, экран, голос и выключатель — собирается здесь
 * лениво, при первом кадре деревни. На других этажах не происходит
 * ничего: ни DOM, ни стилей, ни запросов.
 *
 * Контекст (ui, audio) приходит снаружи, а не импортом из glavnoe/: так
 * модуль подключается и проверяется без всей игры (tests/rasskazchik.mjs).
 *
 * Кадр не имеет права убить игру: ошибка рассказчика — одно громкое
 * предупреждение в консоль, и он замолкает до перезагрузки (правило 7р:
 * молча для человека, громко для нас).
 */

import { sozdat, shag, tikat, vkl } from './yadro.js';
import { sozdatVid, podklyuchitVtoroe } from './vid.js';
import { sygrat } from './golos.js';
import { chitat, postavitKnopku } from './vyklyuchatel.js';

let sost = null;
let slomano = false;
const MAKS_DT = 0.1;

function sobrat(ui, doc) {
  const r = sozdat({ vklyuchen: chitat() });
  const vid = sozdatVid(doc);
  const knopka = ui && ui.tomeClose ? postavitKnopku(doc, ui.tomeClose, r, { vkl, pri: () => vid.render(r) }) : null;
  const s = { r, vid, knopka, prev: null, ozvucheno: 0, cikl: false };
  /* Снаружи: проверка и «ВТОРОЕ ПРОХОЖДЕНИЕ» (другая сессия цепляет сюда). */
  const tm = (typeof window !== 'undefined' && window.technomagic) || null;
  if (tm) tm.rasskazchik = { r, podklyuchitVtoroe, vkl: (on) => { vkl(r, on); vid.render(r); } };
  return s;
}

function golos(s, audio) {
  const g = s.r.golos;
  if (!g || g.n === s.ozvucheno) return;
  s.ozvucheno = g.n;
  sygrat(g.id, { zvukVyklyuchen: () => Boolean(audio && audio.isMuted && audio.isMuted()) });
}

/* После выхода с банкой игровой кадр больше не идёт — титры тикают сами. */
function ciklFinala(s, raf) {
  if (s.cikl) return;
  s.cikl = true;
  const idti = () => {
    const f = s.r.final;
    if (!f || f.zakryt) { s.cikl = false; s.vid.render(s.r); return; }
    const now = performance.now();
    tikat(s.r, Math.min(MAKS_DT, (now - s.prev) / 1000));
    s.prev = now;
    s.vid.render(s.r);
    raf(idti);
  };
  raf(idti);
}

export function rasskazchikKadr(S, { ui = null, audio = null, now = performance.now(), doc = (typeof document !== 'undefined' ? document : null), raf = (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null) } = {}) {
  if (slomano || !doc) return null;
  try {
    const derevnya = Boolean(S.world && S.level && S.level.derevnya);
    if (!sost) {
      if (!derevnya) return null;
      sost = sobrat(ui, doc);
    }
    if (sost.knopka) sost.knopka.hidden = !derevnya;
    if (!derevnya) return sost.r;
    const dt = sost.prev === null ? 0 : Math.min(MAKS_DT, (now - sost.prev) / 1000);
    sost.prev = now;
    shag(sost.r, S.world, dt);
    sost.vid.render(sost.r);
    golos(sost, audio);
    if (sost.r.final && !sost.r.final.zakryt && raf) ciklFinala(sost, raf);
    return sost.r;
  } catch (error) {
    slomano = true;
    console.warn('рассказчик остановлен: сбой в кадре', error);
    return null;
  }
}

/* Говорит ли рассказчик сейчас: его строка на экране. Нижнее место у него
   общее с подсказками и тостами (src/glavnoe/kanaly.js) — пока он говорит,
   они ждут. */
export function rasskazchikGovorit() {
  return Boolean(sost && !slomano && sost.vid && sost.vid.nizu && !sost.vid.nizu.hidden && sost.r.line && !sost.r.final);
}

/* Для проверки: забыть собранное (новый «браузер» в тесте). */
export function sbrositPodklyuchenie() {
  sost = null;
  slomano = false;
}
