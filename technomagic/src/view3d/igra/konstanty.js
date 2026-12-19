/*
 * Изометрия игры: постоянные и чистые функции верхнего уровня — цвета
 * состояний и слабостей, ACCENT (один акцент на кадр), PANEL и
 * panelCovers (панели уступают героя и цель), REVEAL и revealPoints (что
 * видно сквозь стену), LAMP_MOUNT и lampMount (на чём держится фонарь), COIN.
 * Часть src/view3d/igra.js (разрезан 06.10); снаружи — через igra.js.
 */

import { TILE_SIZE, TILE } from '../../level.js';
import { GROUND } from '../../field.js';
import * as M from '../math.js';

export const T = TILE_SIZE;

/* Цвета — те же, что у плоского вида (render.js: STATE_COLOURS,
   WEAKNESS_COLOURS, WEAPON_REACH). Это вид, а не правило, поэтому копия, а
   не общий модуль; правило (радиус опасности) — общее, opasnost.js. Цвет
   взгляда стражи — общий с плоским видом (vidimost.js, CONE_TINT): с
   03.10 у него четыре состояния, и копия разошлась бы на первом же. */
export const STATE_COLOURS = {
  [GROUND.WATER]: '34,170,255',
  [GROUND.FIRE]: '255,90,25',
  [GROUND.ICE]: '160,230,255',
  [GROUND.MUD]: '186,152,72',
};
export const WEAKNESS_COLOURS = { burn: '#ff5a1f', wet: '#4de1ff', freeze: '#9fe8ff', crush: '#d08a3e', shock: '#ffe14d' };
export const WEAPON_REACH = { bat: 38 };

export const glow = (colour, alpha, emissive = 1.2) => ({ color: M.rgb(colour), emissive, alpha, additive: true, unlit: 1 });

/*
 * ОДИН АКЦЕНТ НА КАДР (приёмка Глаз 03.10, второй заход). Пока у
 * подсказки есть цель, ярче всего в кадре — она: на цели луч, кольцо и
 * свет (scene.js, hintLayer), за кадром — крупная стрелка у края со
 * свечением (drawOverlay). Украшения, которые с ней спорили, на это
 * время приглушены: обод и умбон щитов (scene.js), кольцо стойкости
 * («этим не бей») и белое кольцо крепкого под стражами (gameLayer).
 * Вспышка «заблокировал» (e.blocked) не приглушается — это ответ на
 * действие игрока. ACCENT.on = false — поломка для проверок: прежние
 * яркости, замер «цель подсказки — главный акцент» обязан покраснеть.
 */
export const ACCENT = { on: true, rings: 0.4, arrow: 24 };

/*
 * ПАНЕЛИ УСТУПАЮТ ГЕРОЯ И ЦЕЛЬ (приёмка Глаз 05.10, кадры v11: «ЗАДАНИЯ /
 * ЯДРО ИЗ БАШНИ» лежали на поле, в зале — на верхушке башни). Панель из
 * PANEL.ids (сейчас одна — задания слева, #treker), под которой оказались
 * герой (ступни — макушка) или цель подсказки (клетка и её верх; за
 * кадром — стрелка у края), прозрачнеет и пропускает касания (style.css,
 * data-yield). Прямоугольники панели читаются не чаще PANEL.every мс.
 * PANEL.on = false — поломка для проверок: панель лежит поверх, как раньше.
 */
export const PANEL = { on: true, ids: ['treker'], every: 250, pad: 6 };

/* Задевает ли хоть один прямоугольник панели хоть одну рамку (x, y, w, h). */
export function panelCovers(rects, boxes, pad = PANEL.pad) {
  return rects.some((r) => boxes.some((b) => b.x < r.x + r.w + pad && b.x + b.w > r.x - pad
    && b.y < r.y + r.h + pad && b.y + b.h > r.y - pad));
}

/*
 * ЧТО ВИДНО СКВОЗЬ СТЕНУ (отзыв Сергея 06.10, п.3.4: «если у стены что-то
 * есть — я вообще так не вижу»). Кроме героя, стены призрачны и вокруг
 * предметов рядом с ним (camera.js, cut.reveal; engine.js, GHOST): стража,
 * жители, лежащие монеты, молот, цель подсказки, лампы, ядро и свечи — не
 * дальше REVEAL.near клеток от героя, ближайшие REVEAL.max. Полоса у
 * предмета уже, чем у героя (REVEAL.radius). REVEAL.on = false — поломка
 * для проверок: стена закрывает предмет у неё, мера «предмет за стеной
 * виден» обязана покраснеть.
 */
export const REVEAL = { on: true, near: 7, max: 6, radius: 0.55 };

/*
 * Монета МГС на полу и в полёте (отзыв 06.10, п.3.3): золотой диск на
 * ребре радиусом r клетки — на телефоне стоя ~17 точек в поперечнике, на
 * компьютере ~26 (замер v13). y — высота середины, spin — рад/с.
 */
/*
 * НА ЧЁМ ДЕРЖИТСЯ ФОНАРЬ (отзыв Сергея 06.10, п.3.7: «почему в воздухе
 * висит фонарь»). Лампа этажа (svet.js) — точка у стены и сторона стены
 * (wall); у лампы «most» на мосту стороны нет, и фонарь Lantern_Wall
 * рисовался кронштейном в пустоту на высоте груди. Теперь: за лампой
 * (со стороны wall) — кладка (стена, дерево, металл), — фонарь на стене;
 * иначе — на столбе от пола. Мир не трогается: свет и его пятно — там же.
 * LAMP_MOUNT.on = false — поломка для проверок: все — на стену, как было.
 */
export const LAMP_MOUNT = { on: true };
const MASONRY = new Set([TILE.WALL, TILE.WOOD, TILE.METAL]);
const WALL_SIDE = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };

export function lampMount(world, lamp, tile = TILE_SIZE) {
  const side = WALL_SIDE[lamp.wall];
  const cx = Math.floor(lamp.x / tile), cy = Math.floor(lamp.y / tile);
  if (!LAMP_MOUNT.on) return { kind: 'wall', away: side ? [-side[0], -side[1]] : [0, 0], cell: null };
  if (side) {
    const wx = cx + side[0], wy = cy + side[1];
    const t = wx >= 0 && wy >= 0 && wx < world.w && wy < world.h ? world.tiles[wy * world.w + wx] : TILE.WALL;
    if (MASONRY.has(t)) return { kind: 'wall', away: [-side[0], -side[1]], cell: [wx, wy] };
  }
  return { kind: 'post', away: [0, 0], cell: null };
}

export const COIN = { r: 0.2, thick: 0.05, y: 0.3, spin: 1.6, rim: '#b8801c', face: '#ffd23f', mark: '#c98e1e' };

export function revealPoints(world, tile = TILE_SIZE) {
  if (!REVEAL.on || !world || !world.player) return [];
  const p = world.player, hx = p.x / tile, hz = p.y / tile;
  const out = [];
  const push = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const d = Math.hypot(x / tile - hx, y / tile - hz);
    if (d > 0.6 && d <= REVEAL.near) out.push({ d, at: [x / tile, y / tile, REVEAL.radius] });
  };
  for (const e of world.enemies || []) if (e.alive !== false) push(e.x, e.y);
  for (const c of world.civilians || []) if (c.alive !== false) push(c.x, c.y);
  for (const c of world.coins || []) if (c.landed) push(c.x, c.y);
  for (const l of world.lights || []) push(l.x, l.y);
  for (const q of world.props || []) push(q.x, q.y);
  const hammer = world.zhiteli && world.zhiteli.hammer;
  if (hammer && !hammer.taken) push(hammer.x, hammer.y);
  const hint = world.hint && world.hint.target;
  if (hint && Number.isFinite(hint.x)) push(hint.x, hint.y);
  out.sort((a, b) => a.d - b.d);
  return out.slice(0, REVEAL.max).map((o) => o.at);
}
