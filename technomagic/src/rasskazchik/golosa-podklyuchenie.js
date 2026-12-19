/*
 * ГОЛОСА НАВЫКОВ — ПОДКЛЮЧЕНИЕ К ИГРЕ (этап 15, 27.10). Одна точка входа:
 * golosaKadr(S, r, { stroka, svobodno }) — её зовёт drainEvents
 * (src/glavnoe/sobytiya.js) каждый кадр сразу после рассказчика.
 *
 *   голос     ядро golosa.js решает, сказать ли; строка «ОГОНЬ: …» уходит
 *             в нижнюю строку каналом 'golos' (src/glavnoe/kanaly.js): он
 *             последний по важности — не перебивает рассказчика и
 *             подсказки, а любой другой текст его снимает. Фраза в две
 *             строки — две страницы подряд, следующая — когда место свободно;
 *   узнавание рассказчик и голоса живут вне мира: их строку с чужой
 *             фразой мир сам не увидит — передаём (src/pamyat/znakomye.js).
 *
 * stroka и svobodno приходят снаружи (а не импортом из glavnoe/): так
 * модуль проверяется в node без экрана (tests/golosa-navykov.mjs).
 * Сбой — одно громкое предупреждение, голоса молчат до перезагрузки (свод
 * п.7р): кадр игры они уронить не вправе.
 */

import { sozdatGolosa, shagGolosov, strokaGolosa, sekStroki } from './golosa.js';
import { uslyshat } from '../pamyat/znakomye.js';
import { vkl } from '../navyki/model.js';

const MAKS_DT = 0.1;
let g = null;
let slomano = false;
let prev = null;
let stranicy = [];
let tek = null;
let rasskazano = null;

export function golosaKadr(S, r, { stroka, svobodno = () => true, now = (typeof performance !== 'undefined' ? performance.now() : Date.now()), rng } = {}) {
  if (slomano || !S || !S.world || !S.level || !S.level.derevnya) return null;
  try {
    const world = S.world;
    const line = r && r.line && !r.final ? r.line.text : null;
    if (line && line !== rasskazano) uslyshat(world, line, 'rasskazchik');
    rasskazano = line;
    if (!vkl(world)) return null;
    if (!g) g = sozdatGolosa(rng ? { rng } : {});
    const dt = prev === null ? 0 : Math.min(MAKS_DT, Math.max(0, (now - prev) / 1000));
    prev = now;
    if (S.scene && S.scene !== 'play') return null;
    const rep = shagGolosov(g, world, dt, { svobodno });
    if (rep) {
      tek = rep;
      stranicy = rep.stranicy.slice();
      uslyshat(world, rep.text, 'golos');
    }
    if (stranicy.length && svobodno() && stroka) {
      const s = stranicy.shift();
      stroka(strokaGolosa(tek, s), sekStroki(s), 'golos');
    }
    return rep;
  } catch (error) {
    slomano = true;
    console.warn('голоса навыков остановлены: сбой в кадре', error);
    return null;
  }
}

/* Для проверки: состояние ядра и сброс (новый «браузер» в тесте). */
export const sostoyanieGolosov = () => g;
export function sbrositGolosa() {
  g = null; slomano = false; prev = null; stranicy = []; tek = null; rasskazano = null;
}
