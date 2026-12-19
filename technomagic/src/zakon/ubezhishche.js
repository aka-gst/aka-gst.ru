/*
 * УБЕЖИЩЕ У ДОЛЖНИКА (27.10, этап 3; разбор — docs/RAZBOR-ULTIMA-ONLINE.md
 * §3.4 «в доме друга +100 к укрытию» и §4, история №6).
 *
 * Житель, чьё задание ты сделал, — должник: его дом пускает тебя от погони.
 *
 *   ДОМ        комната за ближайшей к дому жителя дверью (не дальше
 *              UBEZHISHCHE.dverKletok клеток): пол, до которого от двери можно
 *              дойти, не выходя наружу. Дома без двери (Дед Матвей живёт во
 *              дворе) — нет и убежища.
 *   УБЕЖИЩЕ    герой на полу этой комнаты, задание жителя сделано, житель жив
 *              и на ногах, крови на герое он не знает (src/karma.js) — стража
 *              героя в доме не видит (src/ii/dumat.js спрашивает
 *              geroyUkryt), а те, кто гнался, идут к двери, встают снаружи и
 *              ругаются. Вышел — снова на виду, розыск идёт как шёл.
 *   ЗАСОВ      должник знает, что ты убийца, — запирает дверь, когда ты
 *              подходишь: дверь становится запертой (TILE.WOOD — та же, что у
 *              погреба: её можно сжечь). Убийцу не пускают.
 *
 * Засчёт — по последствию: стража не входит и не берёт, дверь заперта
 * клеткой мира, а не флагом квеста.
 * Реплики — черновик сессии, в docs/OZVUCHIT-UO.md.
 * Поломка для проверки: UBEZHISHCHE.on = false — дом не прячет.
 */

import { TILE, TILE_SIZE, blocksMove } from '../level.js';
import { questState, STATE } from '../zadaniya.js';
import { knowsBlood } from '../karma.js';
import { speak } from '../vospriyatie/tolchok.js';
import { zakonVkl } from './rozysk.js';

export const UBEZHISHCHE = { on: true, dverKletok: 6, komnataMax: 160, ruganKd: 5, zasovKletok: 2.5, vidno: 15 };

export const SLOVA_UBEZHISHCHA = {
  vpustil: ['Заходи, я долги помню. Сиди тихо'],
  rugan: ['Выходи! Мы тут постоим, нам за это платят', 'Хозяин, открой! Ладно, не открывай. Мы подождём'],
  zasov: ['Убийцу на порог не пущу. Иди отсюда'],
};
export const vseSlovaUbezhishcha = () => Object.values(SLOVA_UBEZHISHCHA).flat();

const T = TILE_SIZE;
const SOSEDI = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const VNUTRI = new Set([TILE.FLOOR, TILE.RUG]);

/* Дом жителя: { dver: [x, y], snaruzhi: {x, y}, kletki: Set } или null. */
export function domZhitelya(world, civ) {
  if (!world.zakonDoma) world.zakonDoma = {};
  const id = civ.resident.id;
  if (id in world.zakonDoma) return world.zakonDoma[id];
  const [hx, hy] = civ.resident.home;
  const R = UBEZHISHCHE.dverKletok;
  const dveri = [];
  for (let y = hy - R; y <= hy + R; y += 1) {
    for (let x = hx - R; x <= hx + R; x += 1) {
      if (x < 0 || y < 0 || x >= world.w || y >= world.h) continue;
      if (world.level.tiles[y * world.w + x] === TILE.DOOR) dveri.push([x, y, Math.hypot(x - hx, y - hy)]);
    }
  }
  dveri.sort((a, b) => a[2] - b[2]);
  let dom = null;
  for (const [dx, dy] of dveri) {
    const kletki = new Set();
    let snaruzhi = null;
    const ochered = [];
    for (const [sx, sy] of SOSEDI) {
      const at = (dy + sy) * world.w + dx + sx;
      const tile = world.level.tiles[at];
      if (VNUTRI.has(tile)) { kletki.add(at); ochered.push(at); } else if (!blocksMove(tile) && !snaruzhi) snaruzhi = { x: (dx + sx + 0.5) * T, y: (dy + sy + 0.5) * T };
    }
    while (ochered.length && kletki.size <= UBEZHISHCHE.komnataMax) {
      const at = ochered.shift();
      const ax = at % world.w;
      const ay = (at - ax) / world.w;
      for (const [sx, sy] of SOSEDI) {
        const nb = (ay + sy) * world.w + ax + sx;
        if (kletki.has(nb) || !VNUTRI.has(world.level.tiles[nb])) continue;
        kletki.add(nb);
        ochered.push(nb);
      }
    }
    if (kletki.size && snaruzhi && kletki.size <= UBEZHISHCHE.komnataMax) {
      dom = { dver: [dx, dy], dverAt: dy * world.w + dx, snaruzhi, kletki };
      break;
    }
  }
  world.zakonDoma[id] = dom;
  return dom;
}

const naNogah = (c) => c && c.alive && !(c.downed > 0) && c.resident;

/* Должники: жители, чьё задание (giver) сделано. */
export function dolzhniki(world) {
  const zh = world.zhiteli;
  if (!zh) return [];
  const ids = new Set((zh.defs || []).filter((d) => d.giver && questState(zh.log, d.id) === STATE.done).map((d) => d.giver));
  return world.civilians.filter((c) => naNogah(c) && ids.has(c.resident.id));
}

const kletkaGeroya = (world) => Math.floor(world.player.y / T) * world.w + Math.floor(world.player.x / T);

/* Прячет ли героя дом должника прямо сейчас (для ИИ стражи). */
export function geroyUkryt(world) {
  return Boolean(world.ubezhishche && world.ubezhishche.aktivno);
}

/* Шаг мира (src/mir/shag.js, после закона). */
export function shagUbezhishcha(world) {
  if (!UBEZHISHCHE.on || !zakonVkl(world) || !world.zhiteli) return;
  const p = world.player;
  const kl = kletkaGeroya(world);
  let ukryl = null;
  for (const civ of dolzhniki(world)) {
    const dom = domZhitelya(world, civ);
    if (!dom) continue;
    /* Засов: убийце — запертая дверь, когда он у порога. */
    if (knowsBlood(world, civ)) {
      const d = Math.hypot(p.x - (dom.dver[0] + 0.5) * T, p.y - (dom.dver[1] + 0.5) * T);
      if (world.tiles[dom.dverAt] === TILE.DOOR && d <= UBEZHISHCHE.zasovKletok * T) {
        world.tiles[dom.dverAt] = TILE.WOOD;
        world.rebake = true;
        speak(world, { x: (dom.dver[0] + 0.5) * T, y: (dom.dver[1] + 0.5) * T }, SLOVA_UBEZHISHCHA.zasov[0], 'resident', 'zasov');
        world.events.push({ type: 'zasov', id: civ.resident.id, x: dom.dver[0], y: dom.dver[1] });
      }
      continue;
    }
    if (p.alive && dom.kletki.has(kl)) { ukryl = { civ, dom }; break; }
  }
  const bylo = world.ubezhishche && world.ubezhishche.aktivno;
  if (!ukryl) {
    if (bylo) world.events.push({ type: 'ubezhishche', aktivno: false, id: world.ubezhishche.id });
    world.ubezhishche = null;
    return;
  }
  if (!bylo) {
    world.ubezhishche = { aktivno: true, id: ukryl.civ.resident.id, dom: ukryl.dom, t: world.time };
    world.events.push({ type: 'ubezhishche', aktivno: true, id: ukryl.civ.resident.id });
    speak(world, ukryl.civ, SLOVA_UBEZHISHCHA.vpustil[0], 'resident', 'ubezhishche');
  }
  /* Те, кто искал или гнался, — к двери, снаружи, и ругаются. */
  const u = ukryl.dom.snaruzhi;
  for (const g of world.enemies) {
    if (!g.alive || g.downed > 0) continue;
    const ishchet = g.state === 'chase' || g.state === 'search' || (g.state === 'alert' && g.heard);
    if (!ishchet || Math.hypot(g.x - u.x, g.y - u.y) > UBEZHISHCHE.vidno * T) continue;
    if (!(g.heard && g.heard.origin && g.heard.origin.source === 'ubezhishche')) {
      g.state = 'alert';
      g.heard = { x: u.x, y: u.y, origin: { x: u.x, y: u.y, source: 'ubezhishche' } };
      g.think = 0;
      g.lost = 0;
    }
    /* Осмотр у двери не кончается, пока герой внутри. */
    g.search = 99;
    if (Math.hypot(g.x - u.x, g.y - u.y) < 1.5 * T && (g.ruganKd || 0) <= world.time) {
      g.ruganKd = world.time + UBEZHISHCHE.ruganKd;
      const z = world.zakon || {};
      z.rugan = (z.rugan || 0) + 1;
      speak(world, g, SLOVA_UBEZHISHCHA.rugan[(z.rugan - 1) % SLOVA_UBEZHISHCHA.rugan.length], 'guard', 'u-dveri');
      world.events.push({ type: 'u-dveri', x: g.x, y: g.y });
    }
  }
}
