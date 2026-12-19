/*
 * РАССКАЗЧИК — что в мире считается поводом заговорить.
 *
 * Чистые функции, мира не меняют: событие мира (world.events) → ключ
 * строки из stroki.js; положение героя → место (подвал, площадь).
 *
 * Ключи и откуда берутся:
 *   ploshchad          герой первый раз вошёл на площадь (место)
 *   podval             герой первый раз вошёл в подвал башни (место) — ключевой
 *   banka              ядро (банка Верховного) взято — ключевой
 *   nikita, evgeniy    первый разговор с Никитой / Евгением (talk-open)
 *   zadanie_*          quest: vzyato / sdelano / provaleno
 *   podzhog            vspyhnul, maslo с огнём, maslo-vspyhnul (лужа масла), obekt-*
 *   tok                panel (щиток), power (свет погас), shocked-self, удар молнии
 *   krazha             склад обчищен (sklad ukraden)
 *   trevoga            alarm
 *   smert, otkat       death, ring-rewind
 *   obryv              upal (кто-то с обрыва)
 *   ubil               kill от руки героя
 *   spot               кто-то заметил героя
 *   tyurma, karusel    arest: первая посадка / снова взяли (тюрьма) — ключевые
 *   pobeg              вышел из тюрьмы
 *   dolgo              долго ничего не происходило (считает yadro.js)
 */

import { TILE_SIZE } from '../world.js';
import { ZHITELI } from '../derevnya/zhiteli.js';
import { STROKI } from './stroki.js';

/* Порядок важности: из событий кадра говорит первое по этому списку. */
export const PRIORITET = [
  'banka', 'podval', 'smert', 'otkat', 'karusel', 'tyurma', 'pobeg', 'zadanie_provaleno', 'zadanie_sdelano', 'zadanie_vzyato',
  'nikita', 'evgeniy', 'podzhog', 'tok', 'krazha', 'trevoga', 'obryv', 'ubil', 'spot', 'ploshchad', 'dolgo',
];

/* Ключ жителя в мире — `zh:<x>,<y>` по клетке дома (src/derevnya/zhiteli.js). */
const ZHITEL_KLYUCH = {};
for (const z of ZHITELI) {
  const kluch = z.imya === 'Никита' ? 'nikita' : z.imya === 'Евгений' ? 'evgeniy' : null;
  if (kluch) ZHITEL_KLYUCH[`zh:${z.at[0]},${z.at[1]}`] = kluch;
}

const KVEST = { vzyato: 'zadanie_vzyato', sdelano: 'zadanie_sdelano', provaleno: 'zadanie_provaleno' };

/* Один event мира → ключ строки или null. */
export function klyuchSobytiya(event) {
  switch (event.type) {
    case 'core-taken': return 'banka';
    case 'talk-open': return ZHITEL_KLYUCH[event.id] || null;
    case 'quest': return KVEST[event.state] || null;
    case 'vspyhnul': case 'obekt-podzhog': case 'obekt-zagorelsya': case 'obekt-zazhzhen': return 'podzhog';
    case 'maslo': return event.ogon ? 'podzhog' : null;
    case 'maslo-vspyhnul': return 'podzhog';
    case 'panel': case 'shocked-self': return 'tok';
    case 'power': return event.on === false ? 'tok' : null;
    case 'daemon': return event.elements && event.elements.includes('bolt') ? 'tok' : null;
    case 'sklad': return event.what === 'ukraden' ? 'krazha' : null;
    case 'alarm': return 'trevoga';
    case 'death': return 'smert';
    case 'ring-rewind': return 'otkat';
    case 'upal': return 'obryv';
    case 'kill': return event.by === 'player' && event.cause !== 'obryv' ? 'ubil' : null;
    case 'spot': return 'spot';
    /* Тюрьма (src/derevnya/tyurma.js): посадка, снова взяли, вышел. */
    case 'arest': return event.karusel || event.n > 1 ? 'karusel' : 'tyurma';
    case 'pobeg': return 'pobeg';
    /* Квест данными назвал строку рассказчика (src/kvesty/dvizhok.js,
       поле rasskazchik исхода): ключ из STROKI, чужого не говорим. */
    case 'kvest-rasskazchik': return STROKI[event.klyuch] ? event.klyuch : null;
    default: return null;
  }
}

/* Места деревни, клетки [x0, y0, x1, y1] включительно (src/derevnya/karta.js):
   подвал — зал за воротами (27–28, 7) с рядами банок; площадь — каменная
   часть вокруг колодца (28, 24). */
export const MESTA = {
  podval: [24, 3, 31, 6],
  ploshchad: [23, 18, 33, 27],
};

export function mestoGeroya(world) {
  const p = world.player;
  const x = Math.floor(p.x / TILE_SIZE);
  const y = Math.floor(p.y / TILE_SIZE);
  /* Деревня v2 — свои места (level.mesta). */
  const mesta = (world.level && world.level.mesta) || MESTA;
  for (const [imya, [x0, y0, x1, y1]] of Object.entries(mesta)) {
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return imya;
  }
  return null;
}
