/*
 * ОБЕРЕГ ШЕПТУНОВ: «МОЛНИЯ ВЕРНУЛАСЬ» (27.10, этап 3; разбор —
 * docs/RAZBOR-ULTIMA-ONLINE.md §3.6 «Отражение магии» и §4, история №7).
 *
 * UO: у Magic Reflect запас «кругов», каждое отражённое заклинание съедает
 * свой. У нас: на стражнике оберег Шептунов (level.oberegi — клетка поста
 * и запас), и молния, попавшая в него снарядом, не бьёт его, а приходит в
 * того, кто её выпустил:
 *   * ударило героя — он оглушён на OBEREG.oglushenie с (сухой);
 *   * стоял в луже — молния легла ему под ноги, и дальше решает химия:
 *     разряд по луже (src/mir/razryad.js, discharge) — он сам в цепи.
 * Каждый возврат съедает заряд оберега; пусто — молния проходит, как
 * всегда. Оберег можно стащить карманом (src/navyki/karmannik.js: со спины,
 * та же попытка, что за монетами): тогда молния проходит сразу.
 * Отражает только ток: оберег от духов, а молния — Монтёров.
 *
 * Реплики — черновик сессии, в docs/OZVUCHIT-UO.md.
 * Поломка для проверки: OBEREG.on = false — оберег не отражает.
 */

import { TILE_SIZE } from '../level.js';
import { discharge } from './razryad.js';
import { spark } from './zvuk-chasticy.js';
import { schedule } from './cepochka.js';
import { speak } from '../vospriyatie/tolchok.js';

export const OBEREG = { on: true, oglushenie: 1.2, zaderzhka: 0.15 };
export const SLOVA_OBEREGA = {
  vernul: ['Оберег от бабки. Молнию назад, по адресу'],
};
export const vseSlovaOberega = () => Object.values(SLOVA_OBEREGA).flat();

const T = TILE_SIZE;

/* Начало этажа: обереги на стражниках по клетке поста. */
export function nadetOberegi(world, level) {
  for (const spec of (level && level.oberegi) || []) {
    const [cx, cy] = spec.strazh;
    const g = world.enemies.find((e) => Math.floor(e.home.x / T) === cx && Math.floor(e.home.y / T) === cy);
    if (g) g.obereg = { zaryadov: spec.zaryadov || 3 };
  }
}

/*
 * Снаряд героя попал в тело (src/mir/snaryady.js зовёт до удара). true —
 * отражено: удара по телу нет, снаряд кончился.
 */
export function otrazit(world, body, bullet) {
  if (!OBEREG.on || !body.obereg || body.obereg.zaryadov <= 0) return false;
  const s = bullet.substance;
  if (!s || !s.traits || !s.traits.shock) return false;
  body.obereg.zaryadov -= 1;
  const p = world.player;
  const ugol = Math.atan2(p.y - body.y, p.x - body.x);
  spark(world, body.x, body.y, ugol, 2.4, 12, '#c9b6ff', 180);
  speak(world, body, SLOVA_OBEREGA.vernul[0], 'guard', 'obereg');
  world.events.push({ type: 'obereg', x: body.x, y: body.y, ostalos: body.obereg.zaryadov });
  schedule(world, OBEREG.zaderzhka, () => {
    if (!p.alive) return;
    spark(world, p.x, p.y, ugol + Math.PI, 2.4, 12, '#9fe8ff', 160);
    p.zap = Math.max(p.zap || 0, OBEREG.oglushenie);
    p.stun = Math.max(p.stun || 0, OBEREG.oglushenie);
    p.vx = 0;
    p.vy = 0;
    world.fx.shake = Math.max(world.fx.shake || 0, 4);
    world.events.push({ type: 'molniya-vernulas', x: p.x, y: p.y });
    /* Молния легла герою под ноги: на сухом — ушла в пол, в луже — по луже. */
    discharge(world, p.x, p.y, s);
  });
  return true;
}

/* Карман: со спины у стражника с оберегом — уносишь оберег (karmannik.js). */
export function ukrastObereg(world, body) {
  if (!body.obereg || body.obereg.zaryadov <= 0) return false;
  body.obereg = null;
  world.player.oberegov = (world.player.oberegov || 0) + 1;
  world.events.push({ type: 'obereg-ukraden', x: body.x, y: body.y });
  return true;
}
