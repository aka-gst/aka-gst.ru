/*
 * ГОЛОСА НАВЫКОВ — ЯДРО (этап 15, 27.10; Disco Elysium: навык говорит с
 * героем своим голосом). Без экрана: состояние и правила, мир только
 * читается. Экран и очередь — golosa-podklyuchenie.js → нижняя строка
 * (src/glavnoe/kanaly.js, канал 'golos'). Строки — golosa-stroki.js.
 *
 * Правила:
 *   - говорит навык, который только что ВЫРОС (значение в world.navyki.zn
 *     стало больше, чем кадр назад): рост — это и есть «сработал» с
 *     последствием (src/navyki/rost.js растит только от последствия);
 *   - не чаще раза в GOLOSA.pauza секунд на все голоса вместе; рост во
 *     время паузы — молчание, не очередь (устаревшая реплика хуже тишины);
 *   - ЧЕМ ВЫШЕ НАВЫК, ТЕМ ЧАЩЕ: шанс заговорить shans(v) от 0,3 на нуле до
 *     1 на сотне, и своя пауза навыка svoyaPauza(v) от 90 с до 30 с;
 *     первая реплика за мир — наверняка (механика должна показаться);
 *   - строка занята (рассказчик, подсказка, событие, находка — svobodno()
 *     ложно) — молчит: не перебивает, не ждёт;
 *   - выросло несколько сразу — говорит самый высокий;
 *   - новый мир (загрузка, новое прохождение): значения запоминаются без
 *     слов — загрузка навыков из памяти не рост.
 * Часы свои (сумма dt): кольцо откатывает мир, голоса не болтают чаще.
 *
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: GOLOSA.polomka = true — паузы и строки нет, говорит
 * каждый рост; tests/golosa-navykov.mjs обязан покраснеть.
 */

import { IMYA } from '../navyki/model.js';
import { GOLOSA_STROKI, METKI, tekstGolosa } from './golosa-stroki.js';

export const GOLOSA = { pauza: 30, svoyaMax: 90, svoyaMin: 30, shansMin: 0.3, polomka: false };

export const shans = (v) => GOLOSA.shansMin + (1 - GOLOSA.shansMin) * Math.max(0, Math.min(100, v)) / 100;
export const svoyaPauza = (v) => GOLOSA.svoyaMax - (GOLOSA.svoyaMax - GOLOSA.svoyaMin) * Math.max(0, Math.min(100, v)) / 100;
export const metka = (id) => METKI[id] || IMYA[id] || String(id).toUpperCase();

/* Сколько держать страницу: по длине, 3–6 с. */
export const sekStroki = (text) => Math.min(6, Math.max(3, 2.4 + String(text).length * 0.04));

export function sozdatGolosa({ rng = Math.random } = {}) {
  return { rng, t: 0, lastAt: -Infinity, world: null, zn: null, posl: {}, nomer: {}, skazano: [], molchal: 0, n: 0 };
}

/* Следующая строка навыка: по порядку (Сергей первым), потом по кругу. */
function vzyatStroku(g, id) {
  const spisok = GOLOSA_STROKI[id] || [];
  if (!spisok.length) { console.warn(`голоса навыков: нет строк для «${id}»`); return null; }
  const i = (g.nomer[id] || 0) % spisok.length;
  g.nomer[id] = (g.nomer[id] || 0) + 1;
  return { i, text: tekstGolosa(spisok[i]) };
}

/*
 * Кадр: мир прочитан, решено — сказать ли. Ответ: реплика
 * { id: 'golos.<навык>.<n>', navyk, metka, text, stranicy: […] } или null.
 * svobodno — свободна ли нижняя строка (рассказчик молчит, подсказок нет).
 */
export function shagGolosov(g, world, dt, { svobodno = () => true } = {}) {
  g.t += dt;
  /* Хаб (src/hab/hab.js): голосов навыков нет — Сергей 07.12 «убеждение
     написали — что это, я не понимаю»: строка «УБЕЖДЕНИЕ: …» говорит о росте
     навыка, которого хаб не показывает. Вне хаба — как было. */
  const zn = world && !world.hab && world.navyki && world.navyki.zn;
  if (!zn) { g.world = world; g.zn = null; return null; }
  if (world !== g.world || !g.zn) { g.world = world; g.zn = { ...zn }; return null; }
  const vyroslo = Object.keys(zn).filter((id) => (zn[id] || 0) > (g.zn[id] || 0) + 1e-9);
  g.zn = { ...zn };
  if (!vyroslo.length) return null;
  if (!GOLOSA.polomka) {
    if (g.t - g.lastAt < GOLOSA.pauza) { g.molchal += 1; return null; }
    if (!svobodno()) { g.molchal += 1; return null; }
  }
  vyroslo.sort((a, b) => (zn[b] || 0) - (zn[a] || 0) || (g.rng() - 0.5));
  const id = vyroslo[0];
  const v = zn[id] || 0;
  if (!GOLOSA.polomka && g.n > 0) {
    if (g.posl[id] !== undefined && g.t - g.posl[id] < svoyaPauza(v)) { g.molchal += 1; return null; }
    if (g.rng() >= shans(v)) { g.molchal += 1; return null; }
  }
  const s = vzyatStroku(g, id);
  if (!s || !s.text) return null;
  g.lastAt = g.t;
  g.posl[id] = g.t;
  g.n += 1;
  const stranicy = s.text.split('\n').map((x) => x.trim()).filter(Boolean);
  const replika = { id: `golos.${id}.${s.i + 1}`, navyk: id, metka: metka(id), text: s.text, stranicy, t: g.t };
  g.skazano.push(replika);
  if (g.skazano.length > 200) g.skazano.shift();
  return replika;
}

/* Строка на экран: «МЕТКА: текст». */
export const strokaGolosa = (replika, stranica) => `${replika.metka}: ${stranica}`;
