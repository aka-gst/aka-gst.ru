/*
 * ОКРИКИ СТРАЖИ голосом — слова стража, которые он говорит сам, без
 * разговора (src/vospriyatie/tolchok.js, speak → событие 'speech').
 * Пока один: часовой двора подстанции уходит на смену — «СМЕНА! ПОШЁЛ
 * РАСПИСАТЬСЯ» (src/derevnya2/uroven.js). Голос — «страж» (Библиотекарь,
 * 19.10, тип из docs/GOLOSA-TIPY.md).
 *
 * Слышно только вблизи: дальше SLYSHNO_KLETOK — тишина (иначе окрик
 * раз в минуту звучал бы на всю деревню); ближе — громче. Житель говорит
 * — окрик молчит (src/golos/kanal.js: житель важнее). Звук выключен —
 * молчим. Слова в OKRIKI обязаны совпасть с тем, что показывает игра
 * (tests/golos-okriki.mjs), иначе голос читает старое.
 */

import { kanal, zvuchit } from './kanal.js';

export const OKRIKI_ADRES = 'assets/golos/okriki/';
export const OKRIKI = { 'strazh.smena.1': 'СМЕНА! ПОШЁЛ РАСПИСАТЬСЯ' };
export const SLYSHNO_KLETOK = 12;
const TILE = 32;

const slovom = (s) => String(s).toLowerCase().replace(/[^а-яёa-z]+/g, ' ').trim();

/* Ключ окрика по тексту, который сказал страж; нет такого — null. */
export function klyuchOkrika(tekst) {
  const t = slovom(tekst);
  for (const [k, v] of Object.entries(OKRIKI)) if (slovom(v) === t) return k;
  return null;
}

/* Сыграть окрик, если слышно. Ответ — громкость (0 — не играли). */
export function sygratOkrik(tekst, ot, geroy, { zvukVyklyuchen = () => false, sozdatAudio = (url) => new Audio(url) } = {}) {
  const k = klyuchOkrika(tekst);
  if (!k || !ot || !geroy || zvukVyklyuchen() || zvuchit(kanal.zhitel)) return 0;
  const kletok = Math.hypot(ot.x - geroy.x, ot.y - geroy.y) / TILE;
  if (kletok > SLYSHNO_KLETOK) return 0;
  const gromkost = Math.max(0.25, 0.9 * (1 - kletok / SLYSHNO_KLETOK));
  try {
    const a = sozdatAudio(`${OKRIKI_ADRES}${k}.mp3`);
    a.volume = gromkost;
    const p = a.play();
    if (p && p.catch) p.catch(() => {});
    return gromkost;
  } catch (e) {
    return 0;
  }
}
