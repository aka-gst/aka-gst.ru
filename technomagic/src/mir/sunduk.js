/*
 * ЗАМИНИРОВАННЫЙ СУНДУК (27.10, этап 3; разбор — docs/RAZBOR-ULTIMA-ONLINE.md
 * §3.5 «Ловушка на сундук» и §4, история №2).
 *
 * UO: мастер ставит ловушку, она срабатывает на первого открывшего, одна.
 * У нас ловушку ставит не навык, а химия:
 *
 *   ИСКРА В ЗАМКЕ  молния попала в сундук (событие химии obekt-udar с чертой
 *                  shock, src/vendor/khimiya@1.4.1/obekty.js) или ток по цепи
 *                  зарядил его (khim.zaryad — мокрый сундук ведёт ток). Короб
 *                  деревянный и ток не держит, а железный замок держит искру:
 *                  сундук «заминирован» (o.mina) до первого открытия.
 *   ОТКРЫЛИ        житель или стражник, которому сундук положено открывать
 *                  (level.sunduki[].otkryvayut — id тела), постоял у него
 *                  LOVUSHKA.stoyat с — открыл (касса: Валентина Петровна
 *                  пересчитывает её по распорядку).
 *   РАЗРЯД         заминированный — в миг открытия разряд из замка: тот же
 *                  discharge, что у молнии по луже (src/mir/razryad.js). Кого
 *                  бить, решает химия: на сухом полу ток уходит в никуда
 *                  (щелчок), на мокром — бьёт стоящих в луже, открывающего
 *                  первым. Квестового исключения нет: лужу кладёт вода, а не
 *                  флаг.
 * Ловушка одна: сработала — снята. Ударило невиновного — это твоё дело:
 * смерть жителя пишется в карму, как любая другая (src/karma.js).
 *
 * Поломка для проверки: LOVUSHKA.on = false — искра в замке не держится.
 */

import { TILE_SIZE } from '../level.js';
import { substanceOf } from '../vendor/khimiya@1.4.1/magic.js';
import { discharge } from './razryad.js';
import { spark } from './zvuk-chasticy.js';
import { speak } from '../vospriyatie/tolchok.js';

export const LOVUSHKA = { on: true, stoyat: 0.8, kd: 20, ryadom: 1.4, porog: 0.5 };
export const SLOVA_SUNDUKA = { otkryla: ['Касса. Посчитаем, сколько нам опять не хватает'] };
export const vseSlovaSunduka = () => Object.values(SLOVA_SUNDUKA).flat();

const T = TILE_SIZE;

/* Сундуки этажа с их открывающими. */
function sunduki(world) {
  if (world.sunduki !== undefined) return world.sunduki;
  const spec = (world.level && world.level.sunduki) || [];
  world.sunduki = spec.map((s) => {
    const o = (world.obekty || []).find((q) => q.vid === 'sunduk'
      && Math.floor(q.x / T) === s.at[0] && Math.floor(q.y / T) === s.at[1]);
    return o ? { o, otkryvayut: s.otkryvayut || [], stoit: {}, kd: -Infinity, otkryt: 0 } : null;
  }).filter(Boolean);
  return world.sunduki;
}

const idTela = (b) => (b.resident ? b.resident.id : null);

export function shagSundukov(world, dt) {
  const spisok = sunduki(world);
  if (!spisok.length) return;
  for (const s of spisok) {
    const o = s.o;
    if (!o.zhiv) continue;
    /* Искра в замке: молния попала в сундук (событие химии obekt-udar с
       чертой shock — короб деревянный, ток не ведёт, а замок железный и
       искру держит) или ток по цепи зарядил его (мокрый сундук — проводник). */
    const udar = world.events.some((e) => e.type === 'obekt-udar' && e.id === o.id && (e.cherty || []).includes('shock'));
    if (LOVUSHKA.on && !o.mina && (udar || (o.khim && o.khim.zaryad >= LOVUSHKA.porog))) {
      o.mina = true;
      world.events.push({ type: 'mina', x: o.x, y: o.y });
    }
    if (world.time < s.kd) continue;
    for (const b of world.civilians) {
      const id = idTela(b);
      if (!id || !s.otkryvayut.includes(id)) continue;
      const stoit = b.alive && !(b.downed > 0) && Math.hypot(b.x - o.x, b.y - o.y) <= LOVUSHKA.ryadom * T
        && Math.hypot(b.vx || 0, b.vy || 0) < 5;
      s.stoit[id] = stoit ? (s.stoit[id] || 0) + dt : 0;
      if (s.stoit[id] < LOVUSHKA.stoyat) continue;
      s.stoit[id] = 0;
      s.kd = world.time + LOVUSHKA.kd;
      otkryt(world, s, b);
      break;
    }
  }
}

function otkryt(world, s, kto) {
  const o = s.o;
  s.otkryt += 1;
  kto.angle = Math.atan2(o.y - kto.y, o.x - kto.x);
  speak(world, kto, SLOVA_SUNDUKA.otkryla[0], 'resident', 'sunduk');
  const bylaMina = Boolean(o.mina);
  world.events.push({ type: 'sunduk', id: idTela(kto), mina: bylaMina, x: o.x, y: o.y });
  if (!bylaMina) return;
  o.mina = false;
  spark(world, o.x, o.y, Math.atan2(kto.y - o.y, kto.x - o.x), 2, 8, '#9fe8ff', 110);
  discharge(world, o.x, o.y, substanceOf(['bolt']));
  world.events.push({ type: 'mina-srabotala', id: idTela(kto), x: o.x, y: o.y });
}
