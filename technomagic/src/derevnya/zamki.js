/*
 * ДЕРЕВНЯ — ЗАМКИ СЛОЁВ И ЗНАНИЕ КАК КЛЮЧ (12.10, деревня v2, docs/DEREVNYA-V2.md
 * «Путь к ядру»; правила П3–П4 — docs/LEVEL-DESIGN-DEREVNYA.md). Мир без DOM:
 * шаг зовёт src/derevnya/sled.js на этаже с флагом `derevnya`, данные — поле
 * уровня `zamki` (src/derevnya2/uroven.js). Этаж без поля — замков нет (v1).
 *
 *   НАХОДКИ   zamki.nahodki: [{ id, at, daet, imya }] — подошёл вплотную
 *             (ZAMKI.nahodkaR) — знание или вещь у героя: daet 'znanie:kod'
 *             → world.zamki.znaniya.kod; daet 'propusk' → player.propusk
 *             (двор подстанции не «закрытое место» — src/vospriyatie/
 *             tolchok.js, level.propuskZony). Событие 'nahodka'.
 *   КОД       zamki.kod: { cel, znanie, sek, cep } — стоишь в клетке cel со
 *             знанием sek секунд — цепь cep выключена, тихо. Без знания —
 *             событие 'zamok-otkaz' один раз за подход.
 *   РИТУАЛ    zamki.ritual: { svechi, cep } — все свечи (неподвижные, CANDLE)
 *             в клетках svechi горят — оберег снят: цепь выключена, тихо.
 *   ЗАМЫКАНИЕ zamki.zamykanie: { r, cep, trevoga } или список таких — разряд
 *             по воде (событие 'tok' из src/mir/razryad.js) задел клетку
 *             прямоугольника r — цепь выключена, грохот на всю деревню и
 *             тревога объекта (trevoga: false — только грохот).
 *   ВОРОТА    zamki.vorota: { kletki, pered, nado } — герой с вещью nado
 *             ('propusk') стоит в клетке pered — створки открыты (дерево →
 *             пол), тихо: «пропуск предъявлен». Без пропуска ворота — замок:
 *             их жгут или ломают, как любую дверь.
 *   ПРОЛОМ    zamki.prolom: [{ id, kletki }] — тонкая стена (валун) в кладке
 *             слоя снесена (землёй или чем угодно): грохот на всю деревню и
 *             тревога объекта, один раз на стену (этап 6, 27.10: стена
 *             хранилища со стороны погреба — docs/LEVEL-DESIGN-AVANPOSTY.md).
 *   СТОК      zamki.stok: { zaslonka, voda } — заслонка (дерево) сгорела или
 *             выбита — вода из прямоугольников voda уходит: глубокая вода
 *             (DEEP) → грязь (MIRE, брод). Исход задания меняет мир
 *             следующего квартала: пруд Шептунов спущен — сток подстанции сух.
 *   ОБЗОР     zamki.obzor: { cel, tekst, sek } — первые sek секунд в мире лежит
 *             подсказка с целью (world.hint, как у «Лестницы»): объёмный вид
 *             на старте отъезжает и показывает героя и башню вдали (src/view3d/
 *             kamera/kadr.js, introFrame), указатель смотрит на неё.
 *             Деревня v2 (obzor.oblet): цель за 60 клеток в один кадр с
 *             героем не влезает и при самом дальнем плане (introFrame
 *             отдавал fits: false — кадр держал героя, башни видно не было),
 *             поэтому камера ОБЛЕТАЕТ к башне и назад (src/view3d/kamera/
 *             oblet.js), любое касание или клавиша — пропуск.
 *
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: ZAMKI.on = false — ни один замок не открывается
 * (tests/derevnya2.mjs обязан покраснеть на способах слоя «хранилище»).
 */

import { TILE, TILE_SIZE } from '../level.js';
import { setCircuit, raiseOperationAlarm } from '../mir/pitanie.js';
import { emitNoise, spark } from '../mir/zvuk-chasticy.js';
import { zapisatZnanie, znaetLi } from '../kvesty/knizhka.js';
import { GROUND, groundAt } from '../field.js';
import { discharge } from '../mir/razryad.js';
import { substanceOf } from '../vendor/khimiya@1.4.1/magic.js';

const T = TILE_SIZE;

export const ZAMKI = {
  on: true,
  vodaVPole: true,     /* лужа у силовой под током — разряд и замыкание */
  vodaTresk: 2.6,      /* с, поле трещит в воду до разряда: успеть выйти; страж на шум бочки входит в лужу на 2,1–2,2 с (19.12) — успевает попасть */
  nahodkaR: 0.8 * T,   /* до середины клетки находки */
  kodSek: 2,           /* набрать код */
  grohot: 900,         /* радиус шума замыкания, точек: слышно в соседнем квартале */
};

const centr = ([x, y]) => ({ x: (x + 0.5) * T, y: (y + 0.5) * T });
const vR = (r, x, y) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];

export function nachatZamki(world, level) {
  if (!level.zamki) { world.zamki = null; return; }
  world.zamki = { znaniya: {}, kod: 0, otkaz: false, snyato: {}, stokSuh: false, nahodki: {} };
  world.player.propusk = false;
  const o = level.zamki.obzor;
  if (o) {
    world.hint = { step: 'derevnya-obzor', text: o.tekst, cell: o.cel, target: centr(o.cel), aim: false, since: 0, oblet: Boolean(o.oblet) };
    world.zamki.obzorDo = o.sek;
  }
}

/* Выключить цепь замка: один раз, со словом «как». trevoga: false — гремит
   (шум слышат стражи рядом), но тревоги объекта не поднимает (склад
   Монтёров, задачки 22.10 — src/derevnya2/zadachki.js). */
function snyat(world, cep, kak, gromko = false, x = null, y = null, trevoga = true) {
  const z = world.zamki;
  const c = (world.circuits || []).find((k) => k.id === cep);
  if (!c || !c.powered) return false;
  setCircuit(world, c, false);
  z.snyato[cep] = kak;
  world.events.push({ type: 'zamok', cep, kak, gromko });
  if (gromko) {
    emitNoise(world, x ?? world.player.x, y ?? world.player.y, ZAMKI.grohot, 'zamykanie');
    if (trevoga) raiseOperationAlarm(world, 'zamykanie', false, x, y);
    world.fx.shake = Math.max(world.fx.shake || 0, 9);
  }
  return true;
}

function nahodki(world, list) {
  const p = world.player;
  const z = world.zamki;
  for (const n of list) {
    const key = `${n.at[0]},${n.at[1]}`;
    if (z.nahodki[key]) continue;
    const c = centr(n.at);
    if (Math.hypot(c.x - p.x, c.y - p.y) > ZAMKI.nahodkaR) continue;
    z.nahodki[key] = n.id;
    if (n.daet === 'propusk') p.propusk = true;
    else if (n.daet.startsWith('znanie:')) {
      z.znaniya[n.daet.slice(7)] = true;
      /* И в записную книжку: знание переживает прохождение (src/kvesty/knizhka.js).
         Замок кода читает и её — код из прошлого прохождения открывает
         хранилище без записки (решение Сергея 27.10: знание — ключ, как в
         Outer Wilds; tests/kvesty-kod-iz-knizhki.mjs). */
      zapisatZnanie(world, n.daet.slice(7), { nahodka: n.id });
    }
    world.events.push({ type: 'nahodka', id: n.id, daet: n.daet, imya: n.imya || n.id, x: c.x, y: c.y });
  }
}

function kod(world, k, dt) {
  const z = world.zamki;
  const p = world.player;
  const naMeste = Math.floor(p.x / T) === k.cel[0] && Math.floor(p.y / T) === k.cel[1];
  if (!naMeste) { z.kod = 0; z.otkaz = false; return; }
  /* Код знает этот мир (записка) или книжка героя (прошлое прохождение). */
  const izKnizhki = !z.znaniya[k.znanie] && znaetLi(world, k.znanie);
  if (!z.znaniya[k.znanie] && !izKnizhki) {
    if (!z.otkaz) world.events.push({ type: 'zamok-otkaz', cep: k.cep, nado: k.znanie });
    z.otkaz = true;
    return;
  }
  z.kod += dt;
  if (z.kod >= (k.sek ?? ZAMKI.kodSek) && snyat(world, k.cep, 'kod') && izKnizhki) {
    world.events.push({ type: 'kod-iz-knizhki', cep: k.cep, znanie: k.znanie });
  }
}

function ritual(world, r) {
  const goryat = r.svechi.every(([x, y]) => world.props.some((pr) => pr.kind === 'candle' && pr.lit
    && Math.floor(pr.x / T) === x && Math.floor(pr.y / T) === y));
  if (goryat) snyat(world, r.cep, 'ritual');
}

function zamykanie(world, zm) {
  for (const e of world.events) {
    if (e.type !== 'tok' || !e.kletki) continue;
    for (const at of e.kletki) {
      const x = at % world.w;
      const y = (at - x) / world.w;
      if (vR(zm.r, x, y)) { snyat(world, zm.cep, 'zamykanie', true, (x + 0.5) * T, (y + 0.5) * T, zm.trevoga !== false); return; }
    }
  }
}

/* ВОДА У ЖИВОГО ПОЛЯ (19.12, ФИНИШ п.2 «действия»; DOS2/BG3 — вода и ток): лужа
   коснулась силовой клетки под током — поле бьёт в воду, как молния в лужу
   (discharge: свечение, дуги, кто стоит в воде — оглушён и убит), событие tok
   выключает цепь тем же замыканием. Без магии: палкой разбил бочку у поля —
   вода натекла. ПОЛОМКА: ZAMKI.vodaVPole = false — поле к воде глухо
   (tests/derevnya2-zadachki.mjs, способ склада «палкой по бочке», краснеет). */
const SOSEDI = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function vodaUPolya(world, zm) {
  if (!ZAMKI.vodaVPole) return;
  const z = world.zamki;
  const c = (world.circuits || []).find((k) => k.id === zm.cep);
  if (!c || !c.powered) return;
  const now = world.clock || 0;
  let mokro = null;
  for (const at of c.doors) {
    if (world.tiles[at] !== TILE.FORCE) continue;
    const x = at % world.w;
    const y = (at - x) / world.w;
    for (const [dx, dy] of SOSEDI) {
      const cx = (x + dx + 0.5) * T;
      const cy = (y + dy + 0.5) * T;
      if (groundAt(world, cx, cy) === GROUND.WATER) { mokro = { x: cx, y: cy, px: (x + 0.5) * T, py: (y + 0.5) * T }; break; }
    }
    if (mokro) break;
  }
  const tresk = (z.treskPolya || (z.treskPolya = {}));
  if (!mokro) { delete tresk[zm.cep]; return; }
  /* Сначала трещит: искры с поля в воду ZAMKI.vodaTresk секунд — успеть выйти
     из лужи (или заманить в неё стража). Потом бьёт. */
  if (tresk[zm.cep] == null) {
    tresk[zm.cep] = now + ZAMKI.vodaTresk;
    world.events.push({ type: 'pole-treshchit', cep: zm.cep, x: mokro.x, y: mokro.y });
  }
  /* Кадр 1512 (19.12): 4 искры через кадр — точка у поля, не читалась. */
  spark(world, mokro.px, mokro.py, Math.atan2(mokro.y - mokro.py, mokro.x - mokro.px), 2.2, 7, '#9fe8ff', 160);
  if (now < tresk[zm.cep]) return;
  delete tresk[zm.cep];
  discharge(world, mokro.x, mokro.y, substanceOf(['bolt']));
}

function vorota(world, v) {
  const z = world.zamki;
  const p = world.player;
  if (z.vorota || !p[v.nado]) return;
  const cx = Math.floor(p.x / T);
  const cy = Math.floor(p.y / T);
  if (!v.pered.some(([x, y]) => x === cx && y === cy)) return;
  z.vorota = true;
  for (const [x, y] of v.kletki) {
    const at = y * world.w + x;
    if (world.tiles[at] === TILE.WOOD || world.tiles[at] === TILE.METAL) world.tiles[at] = TILE.FLOOR;
  }
  world.rebake = true;
  world.events.push({ type: 'zamok', cep: 'vorota', kak: v.nado, gromko: false });
}

/* Пролом: клетка стены перестала быть валуном — стена снесена. Тревога
   та же, что у замыкания (громкий путь), но стена не цепь: снимать нечего. */
function prolom(world, list) {
  const z = world.zamki;
  for (const s of list) {
    if (z.prolom && z.prolom[s.id]) continue;
    const at = s.kletki.find(([x, y]) => world.tiles[y * world.w + x] !== TILE.BOULDER);
    if (!at) continue;
    /* Состояние заводится только при проломе: пока стена цела, мир тот же
       байт в байт (снимок химии tests/khimiya-do-posle.mjs). */
    if (!z.prolom) z.prolom = {};
    z.prolom[s.id] = true;
    const c = centr(at);
    emitNoise(world, c.x, c.y, ZAMKI.grohot, 'prolom');
    raiseOperationAlarm(world, 'prolom', false, c.x, c.y);
    world.fx.shake = Math.max(world.fx.shake || 0, 9);
    world.events.push({ type: 'zamok', cep: s.id, kak: 'prolom', gromko: true });
  }
}

function stok(world, s) {
  const z = world.zamki;
  if (z.stokSuh) return;
  const cela = s.zaslonka.every(([x, y]) => world.tiles[y * world.w + x] === TILE.WOOD);
  if (cela) return;
  z.stokSuh = true;
  let suho = 0;
  for (const r of s.voda) {
    for (let y = r[1]; y <= r[3]; y += 1) {
      for (let x = r[0]; x <= r[2]; x += 1) {
        const at = y * world.w + x;
        if (world.tiles[at] !== TILE.DEEP && world.tiles[at] !== TILE.FROZEN) continue;
        world.tiles[at] = TILE.MIRE;
        suho += 1;
      }
    }
  }
  world.rebake = true;
  world.events.push({ type: 'stok', what: 'suhoy', kletok: suho });
}

/* Шаг мира (src/derevnya/sled.js). */
export function shagZamkov(world) {
  const z = world.zamki;
  const d = world.level && world.level.zamki;
  if (!ZAMKI.on || !z || !d || !world.player.alive) return;
  const now = world.clock || 0;
  const dt = Math.max(0, Math.min(0.1, now - (z.chasy ?? now)));
  z.chasy = now;
  if (z.obzorDo && now >= z.obzorDo && world.hint && world.hint.step === 'derevnya-obzor') { world.hint = null; z.obzorDo = 0; }
  if (d.nahodki) nahodki(world, d.nahodki);
  if (d.kod) kod(world, d.kod, dt);
  if (d.ritual) ritual(world, d.ritual);
  /* Замыканий может быть несколько (хранилище и склад Монтёров). Вода у живого
     поля — разряд раньше проверки: tok этого же шага его и выключает. */
  if (d.zamykanie) for (const zm of [].concat(d.zamykanie)) { vodaUPolya(world, zm); zamykanie(world, zm); }
  if (d.vorota) vorota(world, d.vorota);
  if (d.prolom) prolom(world, d.prolom);
  if (d.stok) stok(world, d.stok);
}
