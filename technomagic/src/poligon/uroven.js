/*
 * «ПОЛИГОН» — этаж метрик героя (`?poligon`, 26.10). Стенды, на которых
 * видно числами, что герой умеет: прыжок через горящий пол, ров, на какую
 * высоту залезает, в какой проход пролезает, докуда долетает каждая
 * стихия и палка. Подписи — из src/poligon/metriki.js (числа из констант
 * мира), проверка поведением — tests/poligon.mjs.
 *
 *   слева сверху  четыре дорожки разбега (через ряд), у каждой — полоса
 *                 вечного огня шириной 1, 2, 3, 4 клетки; под ними ров в 1 клетку;
 *   справа сверху бочка, стол, плетень (ступень 1), крыша у бочки и крыша
 *                 в чистом поле (ступень 2);
 *   справа        стена с проходами в 1, 2 и 3 клетки;
 *   внизу         длинная дорожка дальности: герой на старте лицом на
 *                 восток, метка через клетку, подписи на дальности
 *                 плевка каждой стихией и удара палкой.
 * Край — обрыв, как у «Лаборатории».
 */

import { fromAscii, TILE_SIZE } from '../level.js';
import { metrikiGeroya, podpisiMetrik, STIHII_METRIK } from './metriki.js';

const W = 46;
const H = 30;

/* Дорожки щелей: ряд y, огонь с x = OGON_X шириной n. */
export const SHCHELI = [1, 2, 3, 4].map((n, i) => ({ n, y: 2 + i * 2, x0: 2, ogonX: 12, ogonDo: 12 + n - 1, x1: 21 }));
export const ROV = { y: 10, x: 12, x0: 2, x1: 21 };
export const VYSOTY = {
  bochka: [26, 4], stol: [29, 4], pleten: [32, 4],
  kryshaUBochki: [[36, 3], [37, 3], [36, 4], [37, 4]], bochkaUKryshi: [35, 4],
  kryshaVPole: [[40, 7], [41, 7], [40, 8], [41, 8]],
};
export const PROHODY = { stenaY: 15, x0: 24, x1: 43, shchel: [{ n: 1, x: 26 }, { n: 2, x: 31 }, { n: 3, x: 37 }] };
export const DOROZHKA = { y: 24, start: 3, x1: 43 };

function karta() {
  const rows = [];
  for (let y = 0; y < H; y += 1) {
    const r = [];
    for (let x = 0; x < W; x += 1) r.push(x === 0 || y === 0 || x === W - 1 || y === H - 1 ? ':' : '.');
    rows.push(r);
  }
  /* Дорожки щелей — открытые (стены в изометрии закрыли бы огонь): огонь
     на голом полу не растекается, между дорожками ряд пола. */
  rows[ROV.y][ROV.x] = '~';
  const V = VYSOTY;
  rows[V.bochka[1]][V.bochka[0]] = 'o';
  rows[V.stol[1]][V.stol[0]] = '=';
  rows[V.pleten[1]][V.pleten[0]] = '&';
  for (const [x, y] of V.kryshaUBochki) rows[y][x] = 'R';
  rows[V.bochkaUKryshi[1]][V.bochkaUKryshi[0]] = 'o';
  for (const [x, y] of V.kryshaVPole) rows[y][x] = 'R';
  /* Стена с проходами. */
  for (let x = PROHODY.x0; x <= PROHODY.x1; x += 1) rows[PROHODY.stenaY][x] = '#';
  for (const s of PROHODY.shchel) for (let k = 0; k < s.n; k += 1) rows[PROHODY.stenaY][s.x + k] = '.';
  /* Дорожка дальности: метка ковриком через клетку. */
  for (let x = DOROZHKA.start + 1; x <= DOROZHKA.x1; x += 2) rows[DOROZHKA.y + 1][x] = ',';
  rows[DOROZHKA.y][DOROZHKA.start] = '@';
  return rows.map((r) => r.join(''));
}

export const POLIGON = fromAscii(karta(), { title: 'ПОЛИГОН', call: 'ЧТО УМЕЕТ ГЕРОЙ — ЧИСЛАМИ', spawnAngle: 0 });
POLIGON.vertikal = true;
POLIGON.poligon = true;
POLIGON.openExit = true;

/* Клетки вечного огня: полоса каждой щели. */
POLIGON.vechnyOgon = SHCHELI.flatMap((s) => Array.from({ length: s.n }, (_, k) => [s.ogonX + k, s.y]));

/* Подписи стендов (клетка, текст) — из метрик. */
const M = metrikiGeroya();
const P = podpisiMetrik(M);
POLIGON.podpisi = [
  ...SHCHELI.map((s) => ({ x: s.ogonX + s.n / 2, y: s.y, tekst: P.shchel(s.n) })),
  { x: 6, y: SHCHELI[0].y - 1.2, tekst: `${P.pryzhok} · ${P.beg}` },
  { x: ROV.x + 0.5, y: ROV.y, tekst: P.rov },
  { x: VYSOTY.bochka[0] + 0.5, y: VYSOTY.bochka[1] - 1, tekst: P.bochka },
  { x: VYSOTY.kryshaUBochki[0][0] + 1, y: VYSOTY.kryshaUBochki[0][1] - 1, tekst: P.krysha },
  { x: VYSOTY.kryshaVPole[0][0] + 1, y: VYSOTY.kryshaVPole[0][1] - 1, tekst: P.kryshaSPola },
  ...PROHODY.shchel.map((s) => ({ x: s.x + s.n / 2, y: PROHODY.stenaY - 1, tekst: P.prohod(s.n) })),
  { x: DOROZHKA.start + 0.5 + M.udar, y: DOROZHKA.y - 1, tekst: P.udar },
  ...STIHII_METRIK.map(([el, imya], i) => ({ x: DOROZHKA.start + 0.5 + M.plevok[el], y: DOROZHKA.y - 1.6 - (i % 2) * 1.2, tekst: P.plevok(el, imya) })),
];

export const KLETKA = TILE_SIZE;
