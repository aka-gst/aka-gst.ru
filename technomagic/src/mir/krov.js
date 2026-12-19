/*
 * ТЕХНОМАГИЯ — мир, часть: krov.
 *
 * Кровь — ещё одна жидкость химии поверхностей (src/field.js, GROUND.BLOOD),
 * а не только красная краска. Правила те же, что у воды, кроме одного:
 *   не тушит      — пожар под ней горит, кровь на огонь не ложится;
 *   проводит ток  — как вода (conductedTiles, conducts): честная жидкость;
 *   мороз         — красный лёд (world.krovLed), тает обратно в кровь;
 *   огонь         — выжигает без пара: клетка просто пустеет;
 *   вода и грязь  — смывают: на клетке остаётся вода или грязь.
 * Живёт 40 с (GROUND_INFO). Метка «в крови» на теле (body.krov) смывается,
 * как только тело мокрое от воды; метка на стене (world.krovSten) тускнеет
 * сама. Решение Сергея 06.10: «кровь, брызги по направлению удара».
 *
 * ПЕРЕКЛЮЧАТЕЛЬ KROV.on. Выключено — кровь не рождается вовсе: ни клетки
 * пола, ни метки на стене и теле, ни красных частиц и луж-декалей (bleed).
 * «Проще» по умолчанию выключает кровь (src/vvod/krov.js, для папы и детей).
 */

import { TILE_SIZE, blocksMove } from '../level.js';
import { paint, groundIndex } from '../field.js';
import { BODY } from './konstanty.js';

export const KROV = { on: true };

/* Вещество «кровь»: ложится только на пустой пол (field.js, meet). */
export const KROV_VESHCHESTVO = {
  id: 'krov', name: 'КРОВЬ', elements: [], pure: false,
  colour: '#5a0a14', traits: { reach: 1, speed: 1, blood: 1 },
};

/* Сколько тело остаётся «в крови» и сколько держится пятно на стене. */
export const KROV_NA_TELE = 30;
export const KROV_NA_STENE = 90;

/*
 * Отлёт тела при смерти, пикселей в секунду вдоль удара. Тело, летящее
 * быстрее FLING_SPEED, сбивает соседей (setka.js, fling), а смерть одного
 * не должна убивать второго. Поэтому отлёт идёт мимо fling (corpse.otlet,
 * shag.js): сбивает только то, что уже летело само.
 */
export const OTLET = { bullet: 330, daemon: 300, melee: 260, chain: 70, fire: 0, obryv: 0, default: 220 };

/* Сила удара: от неё зависит, на сколько клеток разлетятся пятна. */
export function silaUdara(cause) {
  return cause === 'bullet' ? 260 : cause === 'slam' || cause === 'fling' ? 240 : 190;
}

/*
 * Брызги по направлению удара. Пятна ложатся на пол в точке удара, на
 * шаг и (при сильном ударе) на два шага вперёд и по бокам; если на пути
 * стена — метка на стене, дальше не идёт. Соседние живые в конусе удара
 * получают метку «в крови». Без случайности: одно место и угол — один и
 * тот же рисунок (мир детерминирован).
 *
 * Возвращает число положенных клеток пола (для проверок).
 */
export function razbryzgat(world, x, y, angle, sila = 190, ischo = null) {
  if (!KROV.on || !world.ground) return 0;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const shag = TILE_SIZE * 0.9;
  const bok = TILE_SIZE * 0.7;
  const shagov = sila >= 220 ? 2 : 1;
  let lozhitsya = 0;

  const polozhit = (px, py) => {
    const idx = groundIndex(world, px, py);
    if (idx < 0) return 'net';
    if (blocksMove(world.tiles[idx])) {
      world.krovSten[idx] = KROV_NA_STENE;
      return 'stena';
    }
    paint(world, [idx], KROV_VESHCHESTVO, { x: px, y: py });
    lozhitsya += 1;
    return 'pol';
  };

  /* Вдоль удара: точка удара, шаг, два шага — до первой стены. */
  for (let k = 0; k <= shagov; k += 1) {
    if (polozhit(x + cos * k * shag, y + sin * k * shag) !== 'pol') break;
    /* По бокам от первого шага — веером. */
    if (k === 1) {
      polozhit(x + cos * shag - sin * bok, y + sin * shag + cos * bok);
      polozhit(x + cos * shag + sin * bok, y + sin * shag - cos * bok);
    }
  }

  /* Капли: летят туда же, куда ложатся пятна. */
  for (let i = 0; i < 10; i += 1) {
    const spread = ((i % 5) - 2) * 0.22;
    const v = sila * (0.35 + (i % 3) * 0.3);
    world.particles.push({
      x, y, vx: Math.cos(angle + spread) * v, vy: Math.sin(angle + spread) * v,
      life: 0.35 + (i % 4) * 0.08, max: 0.6, color: '#7a0a1c', size: 1.4 + (i % 3) * 0.7,
    });
  }

  /* Кто рядом в конусе удара — тот в крови. */
  for (const body of zhivye(world)) {
    if (body === ischo) continue;
    const dx = body.x - x;
    const dy = body.y - y;
    const gap = Math.hypot(dx, dy);
    if (gap > TILE_SIZE * 1.6) continue;
    let d = Math.atan2(dy, dx) - angle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    if (gap > BODY * 2 && Math.abs(d) > 1.2) continue;
    body.krov = KROV_NA_TELE;
  }

  world.events.push({ type: 'krov', x, y, angle });
  return lozhitsya;
}

function zhivye(world) {
  return [world.player, ...world.enemies, ...world.civilians, ...(world.hostage ? [world.hostage] : [])]
    .filter((body) => body && body.alive);
}

/* Раз в кадр: метка «в крови» смывается водой и сама тускнеет. */
export function shagKrovi(world, dt) {
  for (const body of zhivye(world)) {
    if (!(body.krov > 0)) continue;
    body.krov = (body.wet || 0) > 0 ? 0 : Math.max(0, body.krov - dt);
  }
}
