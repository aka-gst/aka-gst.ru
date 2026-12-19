/*
 * ВОИН: ШАГ МИРА (этап 7). Зовётся из src/mir/shag.js после снарядов:
 *   отбитое «своё» снова чужое по сроку (otbiv.js);
 *   брошенные и отброшенные воином тела — где легли: событие
 *     { type: 'voin-prizemlil', tip, post, pol, stena, zhiv, x, y }
 *     (tip — 'strazh' | 'zhitel'; post — клетка поста стража «x,y»; pol —
 *     'voda' (лужа, мокрый — под ток), 'suho'; stena — по пути ударился о
 *     стену). По нему квесты воина (src/kvesty/storozh-v-luzhe.js) и
 *     проверки знают исход броска, а не нажатие;
 *   подсказки в момент нужды (nuzhda.js).
 */

import { TILE_SIZE, blocksMove } from '../level.js';
import { GROUND, groundAt } from '../field.js';
import { klyuchPosta } from '../mir/post-strazha.js';
import { shagOtbitogo } from './otbiv.js';
import { shagNuzhdy } from './nuzhda.js';

const T = TILE_SIZE;

/* Тело полетело от воина (kombo.js, otbrositTelo): следить, где ляжет. */
export function zapomnitPolyot(world, body, kak, v) {
  const spisok = world.voinLetyat || (world.voinLetyat = []);
  const bylo = spisok.find((z) => z.body === body);
  if (bylo) { bylo.kak = kak; bylo.v = v; bylo.stena = false; bylo.t = world.time; return; }
  spisok.push({ body, kak, v, stena: false, t: world.time, dir: null });
}

function shagLetyat(world) {
  const spisok = world.voinLetyat;
  if (!spisok || !spisok.length) return;
  const slam = world.events.some((e) => e.type === 'slam');
  world.voinLetyat = spisok.filter((z) => {
    const b = z.body;
    const v = Math.hypot(b.vx || 0, b.vy || 0);
    /* Стена: в кадре был удар тела о камень (slam, src/mir/telo.js), а по
       ходу полёта вплотную — непроходимая клетка. */
    if (slam && z.dir) {
      /* По осям, как moveBody: стена слева/справа или сверху/снизу по ходу,
         вплотную к краю тела, в трёх точках вдоль края. */
      const r = 9 + 2;
      const tverdo = (x, y) => { const t = world.tiles[Math.floor(y / T) * world.w + Math.floor(x / T)]; return t === undefined || blocksMove(t); };
      const [dx, dy] = z.dir;
      const poX = Math.abs(dx) > 0.1 && [-8, 0, 8].some((o) => tverdo(b.x + Math.sign(dx) * r, b.y + o));
      const poY = Math.abs(dy) > 0.1 && [-8, 0, 8].some((o) => tverdo(b.x + o, b.y + Math.sign(dy) * r));
      if (poX || poY) z.stena = true;
    }
    if (v > 1) z.dir = [b.vx / v, b.vy / v];
    z.v = v;
    const letit = b.alive && (b.stagger || 0) > 0 && world.time - z.t < 5;
    if (letit) return true;
    const tip = world.enemies.includes(b) ? 'strazh' : 'zhitel';
    const pol = groundAt(world, b.x, b.y) === GROUND.WATER ? 'voda' : 'suho';
    world.events.push({
      type: 'voin-prizemlil', tip, post: klyuchPosta(b), kak: z.kak, pol, stena: z.stena,
      zhiv: Boolean(b.alive), x: b.x, y: b.y,
    });
    return false;
  });
}

export function shagVoina(world, dt) {
  shagOtbitogo(world, dt);
  shagLetyat(world);
  shagNuzhdy(world);
}
