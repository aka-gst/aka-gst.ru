/*
 * «ЛАБОРАТОРИЯ» — витрина химии мира (`?laboratoriya`, шаг 3,
 * docs/KHIMIYA.md). Для Евгения и инвестора: одно правило на глазах
 * ложится на всё сразу.
 *
 * Два ряда ячеек, в каждой — предмет одного материала и стражник. Кнопка
 * стихии (огонь, вода, ток, холод, удар, ветер, пар) бьёт ВСЕ ячейки
 * сразу одним и тем же веществом, через те же двери мира, что и снаряд
 * игрока (land — вещество легло на клетку, hitLivingBody — попало в
 * тело). Ничего лабораторного в правилах нет: дверь горит, потому что она
 * из дерева, а не потому, что это лаборатория.
 *
 * Стражники здесь — манекены (world.laboratoriya): не ходят (vrag.js), не
 * поднимают тревогу и не доносят (pitanie.js, svideteli.js), но мокнут,
 * горят, хрупнут, дёргаются от тока, падают и гибнут по правилам мира.
 *
 * Здесь — без DOM: уровень, применение стихии и подписи ячеек словами.
 * Кнопки — src/glavnoe/laboratoriya.js; вид состояний — risovanie/khimiya.js
 * (плоский) и view3d/igra/khimiya.js (объём).
 */

import { fromAscii, TILE_SIZE, predmetKletki } from './level.js';
import { substanceOf, ELEMENT_ORDER } from './vendor/khimiya@1.4.1/magic.js';
import { land } from './mir/sled.js';
import { hitLivingBody } from './mir/telo.js';
import { stepen } from './vendor/khimiya@1.4.1/sostoyaniya.js';

/* Ячейки слева направо, сверху вниз: буква клетки и подпись. */
export const YACHEYKI = [
  ['W', 'ДОСКИ'], ['+', 'ДВЕРЬ'], ['=', 'СТОЛ'], ['o', 'БОЧКА ВОДЫ'], ['U', 'БОЧКА МАСЛА'], ['L', 'БРЁВНА'],
  ['h', 'СОЛОМА'], ['|', 'СТЕКЛО'], ['M', 'ЖЕЛЕЗО'], ['*', 'КРИСТАЛЛ'], ['E', 'ЩИТОК'],
];

/*
 * Стихии кнопок. Вещество — то же, что игрок набирает руками: холод — это
 * СТУЖА (вода+ветер), пар — ПАР (огонь+вода, облако). Клавиши — те, что
 * игра не занимает (цифры 1–5 — стихии, 0 — камера).
 */
export const STIHII = [
  { id: 'ogon', imya: 'ОГОНЬ', stack: ['fire'], klavisha: 'Digit6', znak: '6', cvet: '#ff7a2a' },
  { id: 'voda', imya: 'ВОДА', stack: ['water'], klavisha: 'Digit7', znak: '7', cvet: '#4de1ff' },
  { id: 'tok', imya: 'ТОК', stack: ['bolt'], klavisha: 'Digit8', znak: '8', cvet: '#ffe14d' },
  { id: 'holod', imya: 'ХОЛОД', stack: ['water', 'wind'], klavisha: 'Digit9', znak: '9', cvet: '#9fe8ff' },
  { id: 'udar', imya: 'УДАР', stack: ['earth'], klavisha: 'KeyY', znak: 'Y', cvet: '#c9a27a' },
  { id: 'veter', imya: 'ВЕТЕР', stack: ['wind'], klavisha: 'KeyU', znak: 'U', cvet: '#c8f5d8' },
  { id: 'par', imya: 'ПАР', stack: ['fire', 'water'], klavisha: 'KeyI', znak: 'I', cvet: '#e6f4ff', telo: false },
];

/*
 * Карта: два ряда по шесть ячеек, БЕЗ стен между ними — в изометрии стена
 * в рост закрывала предмет соседней ячейки. Ячейка видна ковриком 3×3
 * (клетка «только вид»), предмет в верхней середине, манекен на две
 * клетки ниже. Огонь, ток и пар между ячейками не текут расстоянием, а
 * не стенами (проверено tests/laboratoriya.mjs):
 *   жар бочки масла — 2.2 клетки, пламя на полу — до 1.6, а предметы
 *   стоят через 4 по ширине и через 7 между рядами;
 *   разряд перескакивает на 2.2 клетки — манекен верхнего ряда от
 *   предмета нижнего в 5.
 * Игрок — внизу, в стороне: в опыте он не участвует. Вокруг — не стены,
 * а край скалы (TILE.OBRYV): лаборатория — площадка на вершине.
 */
const SHAG_X = 4;
const SHAG_Y = 7;
const X0 = 2;
const Y0 = 2;

function karta() {
  const w = X0 + SHAG_X * 5 + 3;
  const h = Y0 + SHAG_Y + 3 + 4;
  const rows = [];
  for (let y = 0; y < h; y += 1) {
    const row = [];
    for (let x = 0; x < w; x += 1) row.push(x === 0 || y === 0 || x === w - 1 || y === h - 1 ? ':' : '.');
    rows.push(row);
  }
  YACHEYKI.forEach(([bukva], i) => {
    const tx = X0 + (i % 6) * SHAG_X;
    const ty = Y0 + Math.floor(i / 6) * SHAG_Y;
    for (let y = ty - 1; y <= ty + 3; y += 1) for (let x = tx - 1; x <= tx + 1; x += 1) rows[y][x] = ',';
    rows[ty][tx] = bukva;
    rows[ty + 2][tx] = 't';
  });
  rows[h - 2][1] = '@';
  return rows.map((r) => r.join(''));
}

export const LABORATORIYA = fromAscii(karta(), {
  title: 'ЛАБОРАТОРИЯ',
  call: 'ОДНА СТИХИЯ — ПО ВСЕМ ЯЧЕЙКАМ СРАЗУ: 6 ОГОНЬ · 7 ВОДА · 8 ТОК · 9 ХОЛОД · Y УДАР · U ВЕТЕР · I ПАР',
  elements: [...ELEMENT_ORDER],
});
LABORATORIYA.openExit = true;
/* Площадка на вершине скалы: по краю обрыв, а не стены (Сергей 06.10:
   «стенами огораживай, когда мы внутри дома»). */
LABORATORIYA.skala = true;

/* Ячейки с координатами — их читают подписи и применение стихий. */
export const KLETKI = YACHEYKI.map(([bukva, imya], i) => {
  const tx = X0 + (i % 6) * SHAG_X;
  const ty = Y0 + Math.floor(i / 6) * SHAG_Y;
  return { i, bukva, imya, tx, ty, strazh: [tx, ty + 2] };
});
/* Рамка общего плана (клетки): все ячейки с подписями — для камеры. */
export const RAMKA = [X0 - 1.5, Y0 - 1.2, X0 + SHAG_X * 5 + 2.5, Y0 + SHAG_Y + 4.2];
LABORATORIYA.laboratoriya = { kletki: KLETKI, ramka: RAMKA };

/* Стражник ячейки: живой или нет — тот, что стоит ближе всех к своему месту. */
export function strazhKletki(world, kl) {
  const x = (kl.strazh[0] + 0.5) * TILE_SIZE;
  const y = (kl.strazh[1] + 0.5) * TILE_SIZE;
  let best = null;
  let bestD = TILE_SIZE * 1.5;
  for (const e of world.enemies) {
    const d = Math.hypot(e.x - x, e.y - y);
    if (d < bestD) { best = e; bestD = d; }
  }
  return best;
}

/*
 * Применить стихию ко всем ячейкам сразу. Вещество ложится на клетку
 * предмета (land: предмет решает сам — горит, мокнет, бьётся, искрит) и
 * попадает в стражника (hitLivingBody — как снаряд игрока). Пар — облако,
 * а не удар: его правило про всё, что под облаком, и в тело он не бьёт.
 */
export function primenit(world, id) {
  const stihiya = STIHII.find((s) => s.id === id);
  if (!stihiya || !world.laboratoriya) return false;
  world.laboratoriya.ochered.push(() => primenitSeychas(world, stihiya));
  return true;
}

/* Применить внутри кадра (зовёт шаг мира, shag.js, из очереди). */
function primenitSeychas(world, stihiya) {
  const sub = substanceOf(stihiya.stack);
  for (const kl of world.laboratoriya.kletki) {
    const at = kl.ty * world.w + kl.tx;
    const x = (kl.tx + 0.5) * TILE_SIZE;
    const y = (kl.ty + 0.5) * TILE_SIZE;
    land(world, [at], sub, { x, y });
    const strazh = strazhKletki(world, kl);
    if (stihiya.telo !== false && strazh && strazh.alive) {
      hitLivingBody(world, strazh, -Math.PI / 2, 'bullet',
        { by: 'player', weapon: 'daemon', elements: sub.elements, traits: sub.traits, form: 'bolt' });
    }
  }
  world.events.push({ type: 'laboratoriya', stihiya: stihiya.id });
}

/*
 * Что сейчас с предметом и стражником ячейки — словами, для подписи.
 * Числа берутся из химии мира (world.khim), а не считаются здесь.
 */
export function sostoyanieKletki(world, kl) {
  const at = kl.ty * world.w + kl.tx;
  const k = world.khim;
  const pr = predmetKletki(world.tiles[at]);
  const slova = [];
  if (!pr) slova.push('РАЗРУШЕН');
  else {
    const ob = stepen({ obuglen: k.obuglen[at] });
    if (k.gorit[at]) slova.push('ГОРИТ');
    if (ob > 0) slova.push(`ОБУГЛЕН ${ob} из 3`);
    if (!k.gorit[at] && k.teplo[at] > 0.05) {
      slova.push(pr.material.vozgoranie > 0
        ? `НАГРЕТ ${Math.round(Math.min(1, k.teplo[at] / pr.material.vozgoranie) * 100)}%`
        : 'ТЁПЛЫЙ');
    }
    if (k.vlaga[at] > 0) slova.push('МОКРЫЙ');
    if (k.zaryad[at] > 0) slova.push('ЗАРЯЖЕН');
    if (!slova.length) slova.push('ЦЕЛ');
  }
  /* Манекен: только то, что с ним случилось. Ничего — пустая строка, а
     не «стоит» под каждой ячейкой. */
  const strazh = strazhKletki(world, kl);
  const s = [];
  if (strazh) {
    if (!strazh.alive) s.push('ПОВЕРЖЕН');
    else {
      if ((strazh.burning || 0) > 0) s.push('ГОРИТ');
      if ((strazh.zap || 0) > 0) s.push('ТОК');
      if ((strazh.wet || 0) > 0) s.push('МОКРЫЙ');
      if ((strazh.brittle || 0) > 0) s.push('ХРУПКИЙ');
      if ((strazh.downed || 0) > 0 || (strazh.stagger || 0) > 0) s.push('ОГЛУШЁН');
    }
  }
  return { imya: kl.imya, predmet: slova.join(' · '), strazh: s.length ? `МАНЕКЕН: ${s.join(' · ')}` : '' };
}
