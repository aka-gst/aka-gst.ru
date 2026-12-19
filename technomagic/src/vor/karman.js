/*
 * ВОР: «ВТЯНУТЬ» И «ОТДАТЬ» СТИХИЮ ПОСОХОМ (27.10, этап 7; решения Сергея —
 * docs/RESHENIYA-KLASSY-2026-10-27.md, разбор — docs/KVESTY-KAK-DELAT.md
 * §5б.2, цена ноши — docs/RAZBOR-SVOIH-IGR-2026-10-27.md, В.3).
 *
 * «Одна химия, разные руки»: маг создаёт стихию, вор её КРАДЁТ И ПЕРЕНОСИТ.
 * Посох есть у всех (инструмент сбыта по договору) — вор крадёт им же.
 *
 *   УПРАВЛЕНИЕ  тот же ПУСК, без новой кнопки (src/mir/igrok.js): очередь
 *               пуста —
 *                 в кармане состояние → ОТДАТЬ его в точку прицела;
 *                 рядом пломба → движение отмычкой (src/vor/plomby.js);
 *                 рядом источник → ВТЯНУТЬ его состояние.
 *               Ничего из этого — «пусто», как было.
 *   СОСТОЯНИЯ   ogon  горящее: пол в огне, горящая вещь, свеча, костёр;
 *               voda  лужа;
 *               tok   фонарь Монтёров (src/vor/fonari.js), силовое поле,
 *                     щиток — цепь гаснет ТИХО (молния в щиток — громко);
 *               holod лёд на полу, замёрзший ров (лёд тает — кто стоял,
 *                     в воде: узор 5 «Лёд»).
 *               Источник при этом теряет своё: «погасить там, поджечь
 *               здесь» — существующими правилами модуля khimiya через
 *               прокладку (sled.js: layDown/land, khimiya-mir.js), без правки
 *               вендора.
 *   КАРМАН      один слот: player.vorKarman = { st, t, sila }. Держится
 *               SILA[sila].derzhit секунд, потом гаснет (событие vor-pogaslo).
 *   ЦЕНА        ноша (Вскрытие, body-carry): шаг ×0,47 (1,24 против 2,62 —
 *               бегом и прыжком с разбега не выйдет), шум шага ×1,26 (5,4
 *               против 4,3); огонь в кармане светит, ток трещит (ruka.js —
 *               страж это видит и слышит); втянуть и отдать — шумят.
 *   СИЛА        от звания (src/navyki/zvanie.js), рекомендация координатора
 *               27.10, ждёт «да» Сергея:
 *                 до звания — слабо: держится 5 с, одна клетка, рядом, громко;
 *                 вор       — сильно: 25 с, круг 1,25 клетки, на 3 клетки, тише.
 *               VOR.bezZvaniya = 'net' — без звания глагола нет совсем (одна
 *               правка, если Сергей решит так).
 *   РОСТ        удачная кража растит «Карманник» (действие с последствием:
 *               источник погас); тот же источник второй раз — пятая часть.
 *
 * ЧТО НУЖНО ОТ МОДУЛЯ khimiya (вендор не правлен — записано для хозяина):
 * правила «снять состояние» в модуле нет. Сейчас огонь снимается веществом
 * с одной чертой freeze (pure: на полу своего не кладёт, тушит и остужает),
 * холод — чертой burn, лужа и лёд на полу — прямой записью пола игры. Нужно
 * правило модуля unesti(mir, at, sostoyanie) → было ли что снять, без побочных
 * встреч (пар, масло), и тем же тегом — vernut(mir, at, sostoyanie, sila).
 *
 * ПОЛОМКИ ДЛЯ ПРОВЕРКИ (tests/vor-krazha.mjs обязан покраснеть):
 *   VOR.on = false     — глагола нет, ПУСК с пустой очередью — «пусто»;
 *   VOR.nosha.temp = 1 — ноша не замедляет.
 */

import { TILE, TILE_SIZE } from '../level.js';
import { GROUND, tilesInCircle } from '../field.js';
import { substanceOf } from '../vendor/khimiya@1.4.1/magic.js';
import { land, layDown } from '../mir/sled.js';
import { emitNoise } from '../mir/zvuk-chasticy.js';
import { setCircuit } from '../mir/pitanie.js';
import { udarPoObektam } from '../obekty/vzaimodeystvie.js';
import { potushit } from '../khimiya-mir.js';
import { vkl } from '../navyki/model.js';
import { dobavit } from '../navyki/rost.js';
import { zvanieGeroya } from '../navyki/zvanie.js';
import { fonariMira, ukrastTok, datTok } from './fonari.js';
import { plombaRyadom, dvizhenieOtmychkoy } from './plomby.js';

const T = TILE_SIZE;

export const VOR = {
  on: true,
  bezZvaniya: 'slabo',              /* 'slabo' — слабый глагол до звания; 'net' — без звания нет */
  dosyag: 1.45 * T,                 /* от героя до источника */
  SILA: {
    slabo: { derzhit: 5, radius: 0, dalnost: 1.5 * T, shumVzyat: 4 * T, shumOtdat: 4 * T },
    vor: { derzhit: 25, radius: 1.25 * T, dalnost: 3 * T, shumVzyat: 1.5 * T, shumOtdat: 2 * T },
  },
  nosha: { temp: 0.47, shag: 1.26 },
  pauza: 0.35,                      /* с после втянуть/отдать */
  povtor: 0.2,                      /* вес роста за тот же источник второй раз */
};

export const IMYA_SOSTOYANIYA = { ogon: 'ОГОНЬ', voda: 'ВОДА', tok: 'ТОК', holod: 'ХОЛОД' };

/* Вещества «отдать» и «снять». Свои — только у холода (черта freeze) и
   снятия тепла: чистые стихии модуля своего на полу не оставляют. */
const VESHCHESTVO = {
  ogon: substanceOf(['fire']),
  voda: substanceOf(['water']),
  tok: substanceOf(['bolt']),
  holod: { id: 'vor-holod', name: 'ХОЛОД', elements: [], traits: { freeze: true }, pure: false, colour: '#cfefff' },
};
const SNYAT_TEPLO = { id: 'vor-snyat-teplo', name: 'ТЕПЛО УНЕСЕНО', elements: [], traits: { freeze: true }, pure: true, colour: '#ffb35a' };
const SNYAT_HOLOD = { id: 'vor-snyat-holod', name: 'ХОЛОД УНЕСЁН', elements: [], traits: { burn: true }, pure: true, colour: '#cfefff' };

/* Сила глагола сейчас: 'vor', 'slabo' или null — глагола нет. */
export function silaVora(world) {
  if (!VOR.on || !vkl(world)) return null;
  if (zvanieGeroya(world) === 'vor') return 'vor';
  return VOR.bezZvaniya === 'net' ? null : 'slabo';
}
export const parametry = (sila) => VOR.SILA[sila] || null;

const centr = (i, w) => ({ x: ((i % w) + 0.5) * T, y: (Math.floor(i / w) + 0.5) * T });

/* Цепь, в которой клетка — дверь (силовое) или щиток. */
function cepKletki(world, i) {
  for (const c of world.circuits || []) if (c.doors.has(i) || c.panels.has(i)) return c;
  return null;
}

/*
 * Источники в досягаемости: [{ st, vid, d, ... }], ближние к точке перед
 * героем — первыми. vid — что это (для события и проверок).
 */
export function istochniki(world) {
  const p = world.player;
  const R = VOR.dosyag;
  const pered = { x: p.x + Math.cos(p.angle || 0) * T * 0.6, y: p.y + Math.sin(p.angle || 0) * T * 0.6 };
  const out = [];
  const dob = (o) => { if (o.dGeroy <= R) out.push({ ...o, d: Math.hypot(o.x - pered.x, o.y - pered.y) }); };
  for (const f of fonariMira(world)) if (f.vkl) dob({ st: 'tok', vid: 'fonar', fonar: f.id, x: f.x, y: f.y, dGeroy: Math.hypot(f.x - p.x, f.y - p.y) });
  for (const o of world.obekty || []) {
    if (!o.zhiv) continue;
    if (o.ogon || (o.khim && o.khim.gorit)) dob({ st: 'ogon', vid: `obekt:${o.vid}`, obekt: o.id, x: o.x, y: o.y, dGeroy: Math.hypot(o.x - p.x, o.y - p.y) });
  }
  for (const pr of world.props || []) {
    if (pr.kind === 'candle' && pr.lit) dob({ st: 'ogon', vid: 'svecha', prop: pr, x: pr.x, y: pr.y, dGeroy: Math.hypot(pr.x - p.x, pr.y - p.y) });
  }
  const k = Math.ceil(R / T);
  const cx = Math.floor(p.x / T);
  const cy = Math.floor(p.y / T);
  for (let ty = cy - k; ty <= cy + k; ty += 1) {
    for (let tx = cx - k; tx <= cx + k; tx += 1) {
      if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) continue;
      const i = ty * world.w + tx;
      const c = centr(i, world.w);
      const dG = Math.hypot(c.x - p.x, c.y - p.y);
      const g = world.ground[i];
      const tile = world.tiles[i];
      if (g === GROUND.FIRE || (world.khim && world.khim.gorit && world.khim.gorit[i])) dob({ st: 'ogon', vid: 'kletka', kletka: i, ...c, dGeroy: dG });
      else if (g === GROUND.WATER && world.groundLife[i] !== Number.POSITIVE_INFINITY) dob({ st: 'voda', vid: 'luzha', kletka: i, ...c, dGeroy: dG });
      else if (g === GROUND.ICE && world.groundLife[i] !== Number.POSITIVE_INFINITY) dob({ st: 'holod', vid: 'led', kletka: i, ...c, dGeroy: dG });
      if (tile === TILE.FROZEN) dob({ st: 'holod', vid: 'rov', kletka: i, ...c, dGeroy: dG });
      if (tile === TILE.FORCE || tile === TILE.PANEL) {
        const cep = cepKletki(world, i);
        /* nevtyanut — замок, а не источник (поле моста в прологе, Сергей 16.12:
           «молния раньше» — щиток настоящий замок, src/hab/prolog.js). */
        if (cep && cep.powered && !cep.nevtyanut) dob({ st: 'tok', vid: tile === TILE.PANEL ? 'shchitok' : 'pole', cep: cep.id, kletka: i, ...c, dGeroy: dG });
      }
    }
  }
  out.sort((a, b) => a.d - b.d);
  return out;
}

/* Снять состояние с источника правилами мира. true — источник его потерял. */
function snyat(world, s) {
  if (s.vid === 'fonar') return ukrastTok(world, fonariMira(world).find((f) => f.id === s.fonar));
  if (s.cep) {
    const cep = (world.circuits || []).find((c) => c.id === s.cep);
    if (!cep || !cep.powered) return false;
    setCircuit(world, cep, false);
    return true;
  }
  if (s.obekt !== undefined) {
    const o = world.obekty.find((q) => q.id === s.obekt);
    if (!o) return false;
    if (o.ogon) {
      o.ogon = false;
      o.svetit = false;
      world.events.push({ type: 'obekt-pogas', id: o.id, vid: o.vid, x: o.x, y: o.y });
    }
    if (o.khim && o.khim.gorit) potushit(o.khim);
    return true;
  }
  if (s.prop) {
    s.prop.lit = false;
    if (s.prop.light) s.prop.light = null;
    world.events.push({ type: 'candle-out', x: s.prop.x, y: s.prop.y });
    return true;
  }
  const i = s.kletka;
  if (s.st === 'ogon') { layDown(world, [i], SNYAT_TEPLO, null); return world.ground[i] !== GROUND.FIRE; }
  if (s.st === 'voda') { world.ground[i] = GROUND.NONE; world.groundLife[i] = 0; world.groundAge[i] = 0; return true; }
  if (s.vid === 'led') { world.ground[i] = GROUND.WATER; world.groundLife[i] = 12; world.groundAge[i] = 0; return true; }
  if (s.vid === 'rov') { layDown(world, [i], SNYAT_HOLOD, null); return world.tiles[i] !== TILE.FROZEN; }
  return false;
}

/* Втянуть: ближний источник → карман. Ответ — событие или null. */
export function vtyanut(world) {
  const sila = silaVora(world);
  const P = parametry(sila);
  const p = world.player;
  if (!P || p.vorKarman) return null;
  for (const s of istochniki(world)) {
    if (!snyat(world, s)) continue;
    p.vorKarman = { st: s.st, t: P.derzhit, sila, ot: s.vid };
    emitNoise(world, p.x, p.y, P.shumVzyat, 'player');
    const e = { type: 'vor-vtyanul', st: s.st, ot: s.vid, fonar: s.fonar || null, cep: s.cep || null, sila, x: s.x, y: s.y, kto: 'player' };
    world.events.push(e);
    const n = world.navyki;
    const klyuch = `krazha:${s.st}:${s.fonar || s.cep || s.obekt || s.kletka || Math.round(s.x)}`;
    n.vid[klyuch] = (n.vid[klyuch] || 0) + 1;
    dobavit(world, 'karmannik', n.vid[klyuch] === 1 ? 1 : VOR.povtor);
    p.cooldown = Math.max(p.cooldown || 0, VOR.pauza);
    return e;
  }
  return null;
}

/* Куда ляжет отданное: точка прицела в пределах дальности, иначе шаг вперёд. */
export function kudaOtdat(world) {
  const p = world.player;
  const P = parametry(p.vorKarman ? p.vorKarman.sila : silaVora(world)) || VOR.SILA.slabo;
  const a = p.pricel;
  if (a && Math.hypot(a.x - p.x, a.y - p.y) <= P.dalnost) return { x: a.x, y: a.y };
  const d = Math.min(P.dalnost, T);
  return { x: p.x + Math.cos(p.angle || 0) * d, y: p.y + Math.sin(p.angle || 0) * d };
}

/* Отдать: карман → клетки у точки. Ответ — событие или null (карман пуст). */
export function otdat(world) {
  const p = world.player;
  const k = p.vorKarman;
  if (!k) return null;
  const P = parametry(k.sila) || VOR.SILA.slabo;
  const tochka = kudaOtdat(world);
  const tx = Math.max(0, Math.min(world.w - 1, Math.floor(tochka.x / T)));
  const ty = Math.max(0, Math.min(world.h - 1, Math.floor(tochka.y / T)));
  const at = { x: (tx + 0.5) * T, y: (ty + 0.5) * T, r: Math.max(P.radius, T * 0.5) };
  const kletki = P.radius > 0 ? tilesInCircle(world, at.x, at.y, P.radius) : [ty * world.w + tx];
  let kak = 'pol';
  if (k.st === 'tok') {
    /* Ток — назад в фонарь или в погасшую цепь; иначе разряд, как молния. */
    const f = fonariMira(world).find((q) => !q.vkl && Math.hypot(q.x - at.x, q.y - at.y) <= T * 1.1);
    const cep = kletki.map((i) => cepKletki(world, i)).find((c) => c && !c.powered);
    if (f && datTok(world, f)) kak = 'fonar';
    else if (cep) { setCircuit(world, cep, true); kak = 'cep'; }
  }
  if (kak === 'pol') {
    const sub = VESHCHESTVO[k.st];
    world.casting = 1;
    land(world, kletki, sub, at, k.st === 'voda' || k.st === 'holod');
    udarPoObektam(world, sub, { forma: 'krug', x: at.x, y: at.y, r: at.r });
    world.casting = 0;
  }
  p.vorKarman = null;
  emitNoise(world, p.x, p.y, P.shumOtdat, 'player');
  p.cooldown = Math.max(p.cooldown || 0, VOR.pauza);
  const e = { type: 'vor-otdal', st: k.st, kak, sila: k.sila, x: at.x, y: at.y, kletok: kletki.length, kto: 'player' };
  world.events.push(e);
  return e;
}

/*
 * ПУСК с пустой очередью (src/mir/igrok.js). true — нажатие ушло в глагол
 * вора (отдал, отмычка, втянул); false — «пусто», как было.
 */
export function vorPusk(world) {
  if (!VOR.on || !vkl(world)) return false;
  const p = world.player;
  /* Посоха нет (начало до посоха, тюрьма) — красть нечем: «посоха нет», как было. */
  if (p.bezPosoha) return false;
  if (p.vorKarman) return Boolean(otdat(world));
  const pl = plombaRyadom(world);
  if (pl) return dvizhenieOtmychkoy(world, pl);
  return Boolean(vtyanut(world));
}

/* Шаг кармана (src/mir/shag.js): держится, гаснет. */
export function shagKarmana(world, dt) {
  const p = world.player;
  const k = p && p.vorKarman;
  if (!k) return;
  /* Умер или посох отняли (тюрьма) — украденное ушло вместе с посохом. */
  if (!p.alive || p.bezPosoha) { p.vorKarman = null; return; }
  k.t -= dt;
  if (k.t > 0) return;
  p.vorKarman = null;
  world.events.push({ type: 'vor-pogaslo', st: k.st, x: p.x, y: p.y });
}

/* Ноша: во сколько раз медленнее шаг и громче шум шага (igrok.js). */
export const tempNoshi = (p) => (p && p.vorKarman ? VOR.nosha.temp : 1);
export const shumNoshi = (p) => (p && p.vorKarman ? VOR.nosha.shag : 1);

/* Подсказка экрана: что сделает ПУСК сейчас (src/glavnoe/vor.js). */
export function chtoSdelaetPusk(world) {
  if (!VOR.on || !vkl(world) || !world.player || !world.player.alive) return null;
  const p = world.player;
  if (p.bezPosoha || (p.stack && p.stack.length)) return null;
  /* Руки заняты (ведро, ноша воина — src/voin/brosok.js): ПУСК бросает или
     выливает, вору не достаётся (src/mir/igrok.js) — подпись «ВТЯНУТЬ» врала
     бы (кадр воина 27.10: бочка в руках у костра, под ногами «ВТЯНУТЬ ОГОНЬ»). */
  if (p.ruki) return null;
  if (p.vorKarman) return { chto: 'otdat', st: p.vorKarman.st };
  const pl = plombaRyadom(world);
  if (pl) return { chto: 'otmychka', plomba: pl.id };
  if (!silaVora(world)) return null;
  const s = istochniki(world)[0];
  return s ? { chto: 'vtyanut', st: s.st, ot: s.vid } : null;
}
