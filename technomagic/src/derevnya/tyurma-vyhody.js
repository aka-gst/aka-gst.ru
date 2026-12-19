/*
 * ДЕРЕВНЯ — ТЮРЬМА: как проходится каждый выход (12.10, docs/TYURMA.md).
 * Правила посадки, набор и карусель — src/derevnya/tyurma.js; шаг — из
 * шага мира (src/derevnya/sled.js, zametitDerevnyu), без DOM.
 *
 * Действия героя в камере — то, что у него есть без посоха:
 *   ПИНОК    intent.strike (V / кнопка УДАР): по клетке перед собой
 *            (TYURMA.pinokR, дуга TYURMA.pinokDuga). Гнилая решётка —
 *            TYURMA.pinkov.reshetka пинков, и проход в караулку; кирпич в
 *            окне — TYURMA.pinkov.kirpich пинков, и в стене окно: пролезть
 *            присев (src/mir/vysota.js), снаружи — трава под окном.
 *            Не выпал выход — пинок глухой («кладка крепкая»).
 *   ПРИСЕСТЬ на слив (intent.crouch, src/mir/vysota.js) TYURMA.slivSek —
 *            решётку стока сорвал и пролез: вынесло к реке, мокрый, посох
 *            остался в уликах.
 *   intent.tyurma — кнопки строки тюрьмы (src/glavnoe/hud.js):
 *     podkup    TYURMA.vzyatka монет (world.coinsLeft) — дверь открыта;
 *     ugovorit  УБЕЖДЕНИЕ (src/navyki/) не ниже TYURMA.ubezhdenie;
 *     otmychka  задание Сани сделано (src/derevnya/zhiteli.js) — у двери;
 *     podzhech  огарок у соломы: то же пламя, что у свечи (FLARE), солома
 *               горит, дверь деревянная — прогорит (химия, src/khimiya/);
 *     otsidet   ничего не ускоряет: «сидим» — и сколько ещё.
 *   Амнистия — сама, в свой час (sidit.amnistiyaV), если выпала.
 *   Срок вышел — дверь открыта (выход 'srok', не закрывается).
 * Вышел из блока (src/derevnya/karta.js, DEREVNYA_PUT.tyurma) — побег засчитан
 * тем, через что прошёл: дверь — кто её открыл, решётка, окно, слив.
 * Сундук улик — подошёл (TYURMA.ulikiR): посох снова в руках.
 *
 * Отказ — событие 'tyurma-otkaz' с причиной (почему не вышло), не молча.
 */

import { TILE, TILE_SIZE, brokenBy } from '../level.js';
import { FLARE, WET_TIME } from '../field.js';
import { shatter } from '../mir/cepochka.js';
import { znach } from '../navyki/model.js';
import { questState, STATE } from '../zadaniya.js';
import {
  TYURMA, VYHODY, arestovat, uchestProstupok, vyshel, vBloke, kletkaGeroya, centr, ostalos, putOf,
} from './tyurma.js';

const T = TILE_SIZE;
export const ZADANIE_SANI = 'zad:19,20';
/* Задание Сани на этаже: v2 кладёт своё (level.zadanieSani). */
const zadanieSani = (world) => (world.level && world.level.zadanieSani) || ZADANIE_SANI;

const at = (world, [x, y]) => y * world.w + x;
const blizko = (p, kl, r) => { const c = centr(kl); return Math.hypot(c.x - p.x, c.y - p.y) <= r; };

function otkaz(world, vyhod, why) {
  const s = world.tyurma.sidit;
  s.otkazy[vyhod] = (s.otkazy[vyhod] || 0) + 1;
  world.events.push({ type: 'tyurma-otkaz', vyhod, why });
}

/* Дверь камеры открыта тем-то. */
function otkrytDver(world, kto) {
  const P = putOf(world);
  const s = world.tyurma.sidit;
  const i = at(world, P.dverKamery);
  if (world.tiles[i] === TILE.WOOD) { world.tiles[i] = TILE.FLOOR; world.rebake = true; }
  if (!s.dver) s.dver = kto;
  const c = centr(P.dverKamery);
  world.events.push({ type: 'tyurma-dver', kto, x: c.x, y: c.y });
}

/* Условие выхода по слову — для подсказки и отказа. null — можно. */
export function chegoNeHvataet(world, vyhod) {
  const t = world.tyurma;
  const s = t && t.sidit;
  if (!s) return 'ne-sidit';
  if (!s.vyhody.includes(vyhod)) return t.zakryto.includes(vyhod) ? 'pochinili' : 'net-v-nabore';
  if (vyhod === 'podkup' && (world.coinsLeft || 0) < TYURMA.vzyatka) return 'net-monet';
  if (vyhod === 'ugovorit' && znach(world, 'ubezhdenie') < TYURMA.ubezhdenie) return 'ne-ubedil';
  if (vyhod === 'otmychka') {
    const log = world.zhiteli && world.zhiteli.log;
    if (!log || questState(log, zadanieSani(world)) !== STATE.done) return 'sanya-ne-pomog';
  }
  if (vyhod === 'amnistiya' && (world.clock || 0) < s.amnistiyaV) return 'ne-vremya';
  return null;
}

/* Пинок: клетка перед героем — решётка или кирпич. */
function pinok(world) {
  const P = putOf(world);
  const p = world.player;
  const s = world.tyurma.sidit;
  const now = world.clock || 0;
  if (now - s.pinokT < TYURMA.pinokPauza) return;
  s.pinokT = now;
  p.swing = 0.16;
  let cel = null;
  for (const id of ['reshetka', 'kirpich']) {
    const c = centr(P[id]);
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    if (d > TYURMA.pinokR) continue;
    const da = Math.atan2(c.y - p.y, c.x - p.x) - (p.angle || 0);
    if (Math.abs(Math.atan2(Math.sin(da), Math.cos(da))) > TYURMA.pinokDuga) continue;
    if (!cel || d < cel.d) cel = { id, d };
  }
  world.events.push({ type: 'tyurma-pinok', cel: cel ? cel.id : null, x: p.x, y: p.y });
  if (!cel) return;
  const id = cel.id;
  const i = at(world, P[id]);
  const stoit = id === 'reshetka' ? TILE.GLASS : TILE.WALL;
  if (world.tiles[i] !== stoit) return;
  const nado = chegoNeHvataet(world, id);
  if (nado) { otkaz(world, id, nado === 'net-v-nabore' ? 'krepko' : nado); return; }
  s.pinki[id] += 1;
  world.fx.shake = Math.max(world.fx.shake || 0, 3);
  world.events.push({ type: 'tyurma-shatko', vyhod: id, pinkov: s.pinki[id], nado: TYURMA.pinkov[id] });
  if (s.pinki[id] < TYURMA.pinkov[id]) return;
  world.tiles[i] = id === 'reshetka' ? TILE.FLOOR : TILE.WINDOW;
  world.rebake = true;
  const c = centr(P[id]);
  world.events.push({ type: 'tyurma-prolom', vyhod: id, x: c.x, y: c.y });
}

/* Кнопки строки тюрьмы. */
function knopka(world, chto) {
  const P = putOf(world);
  const p = world.player;
  const s = world.tyurma.sidit;
  if (chto === 'otsidet') {
    s.sidim = true;
    world.events.push({ type: 'tyurma-otsidet', ostalos: Math.ceil(ostalos(world)), vyhodov: s.vyhody.length });
    return;
  }
  const vyhod = chto === 'podzhech' ? 'ogon' : chto;
  if (!VYHODY[vyhod]) return;
  const nado = chegoNeHvataet(world, vyhod);
  if (nado) { otkaz(world, vyhod, nado); return; }
  if (vyhod === 'podkup') {
    world.coinsLeft -= TYURMA.vzyatka;
    world.events.push({ type: 'coins', delta: -TYURMA.vzyatka, left: world.coinsLeft });
    otkrytDver(world, 'podkup');
  } else if (vyhod === 'ugovorit') {
    otkrytDver(world, 'ugovorit');
  } else if (vyhod === 'otmychka') {
    if (!blizko(p, P.dverKamery, TYURMA.ryadomR)) { otkaz(world, vyhod, 'daleko'); return; }
    otkrytDver(world, 'otmychka');
  } else if (vyhod === 'ogon') {
    if (!blizko(p, P.solomaKamery, TYURMA.ryadomR)) { otkaz(world, vyhod, 'daleko'); return; }
    const i = at(world, P.solomaKamery);
    if (s.ogon || !brokenBy(world.tiles[i], FLARE.traits)) { otkaz(world, vyhod, 'uzhe'); return; }
    s.ogon = true;
    shatter(world, i, FLARE);
    const c = centr(P.solomaKamery);
    world.events.push({ type: 'tyurma-ogon', x: c.x, y: c.y });
  }
}

/* Слив: присев на нём TYURMA.slivSek — и у реки. */
function sliv(world, dt) {
  const P = putOf(world);
  const p = world.player;
  const s = world.tyurma.sidit;
  const [cx, cy] = kletkaGeroya(p);
  const naSlive = cx === P.sliv[0] && cy === P.sliv[1];
  if (!naSlive || !p.crouch) { s.sliv = 0; return false; }
  const nado = chegoNeHvataet(world, 'sliv');
  if (nado) {
    if (s.sliv === 0) otkaz(world, 'sliv', nado === 'net-v-nabore' ? 'zabetonirovan' : nado);
    s.sliv = -1;
    return false;
  }
  if (s.sliv < 0) return false;
  s.sliv += dt;
  if (s.sliv < TYURMA.slivSek) return false;
  const c = centr(P.vyhodSliva);
  p.x = c.x;
  p.y = c.y;
  p.vx = 0;
  p.vy = 0;
  p.crouch = false;
  p.wet = WET_TIME * 3;
  world.events.push({ type: 'tyurma-sliv', x: c.x, y: c.y });
  vyshel(world, 'sliv');
  return true;
}

export function shagTyurmy(world, intent) {
  const P = putOf(world);
  const t = world.tyurma;
  if (!t) return;
  const now = world.clock || 0;
  const dt = Math.max(0, Math.min(0.1, now - (t.chasy ?? now)));
  t.chasy = now;
  /* Убийства стражи — не от стражи (её пуля в своего не в счёт). */
  for (const e of world.events) {
    if ((e.type === 'kill' || e.type === 'sleep') && e.by !== 'enemy') uchestProstupok(world, e);
  }
  const p = world.player;
  if (!p.alive || world.state !== 'play') return;

  if (t.sidit) {
    const s = t.sidit;
    if (intent && intent.strike) pinok(world);
    if (intent && intent.tyurma) knopka(world, intent.tyurma);
    if (s.vyhody.includes('amnistiya') && !s.dver && now >= s.amnistiyaV) {
      world.events.push({ type: 'tyurma-amnistiya' });
      otkrytDver(world, 'amnistiya');
    }
    /* Солома прогорела — и дверь: деревянной двери больше нет. */
    if (s.ogon && !s.dver && world.tiles[at(world, P.dverKamery)] !== TILE.WOOD) s.dver = 'ogon';
    if (!s.dver && ostalos(world) <= 0) {
      world.events.push({ type: 'tyurma-srok' });
      otkrytDver(world, 'srok');
    }
    if (sliv(world, dt)) return;
    const [cx, cy] = kletkaGeroya(p);
    if (cx === P.dverKamery[0] && cy === P.dverKamery[1]) s.cherez = s.dver || 'dver';
    if (cx === P.reshetka[0] && cy === P.reshetka[1]) s.cherez = 'reshetka';
    if (!vBloke(cx, cy, world)) {
      const okno = cx === P.podOknom[0] && cy === P.podOknom[1] && world.tiles[at(world, P.kirpich)] === TILE.WINDOW;
      vyshel(world, okno ? 'kirpich' : (s.cherez || s.dver || 'neizvestno'));
    }
  } else if (t.oblava && now >= t.oblava.t) {
    arestovat(world, { prichina: 'oblava', karusel: true });
  }

  /* Сундук улик: посох снова в руках. */
  if (t.bezPosoha && blizko(p, P.sundukUlik, TYURMA.ulikiR)) {
    t.bezPosoha = false;
    p.bezPosoha = false;
    const c = centr(P.sundukUlik);
    world.events.push({ type: 'posoh-vernul', x: c.x, y: c.y });
  }
}
