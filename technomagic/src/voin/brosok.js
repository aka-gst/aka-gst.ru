/*
 * ВОИН: ПОДНЯТЬ И ШВЫРНУТЬ — ПО МАССЕ (27.10, этап 7; разбор —
 * docs/RAZBOR-SVOIH-IGR-2026-10-27.md В.5; решение Сергея: «бросить можно
 * всё, как в BG3, но слабый не поднимет тяжёлое»).
 *
 *   ПОДНЯТЬ    ПУСК с пустой очередью и пустыми руками (src/mir/igrok.js):
 *              ближнее перед героем (до VOIN_RUKI.dosyag от края, дуга
 *              ±VOIN_RUKI.duga) — вещь-объект (src/obekty/), клетка-бочка
 *              (воды или масла: становится объектом той же химии) или
 *              лежащий страж. Масса ≤ силы рук (src/voin/sila.js, silaRuk) —
 *              в руках; тяжелее — событие voin-ne-podnyat с обоими числами
 *              («БОЧКА 40 > СИЛА 15»), ПУСК дальше — как без воина.
 *              У воина ПУСК сперва поднимает, у прочих сперва крадёт вор
 *              (src/vor/karman.js): кто чем живёт, то и первое.
 *   НЕСТИ      p.ruki = { vid: 'voin', … } — руки заняты, как у ведра
 *              (src/derevnya/nosha.js: не залезть, не колдовать, лицом к
 *              прицелу). Лёгкое (≤ VOIN_RUKI.lyogkoe) — шаг ×0,8, как ведро;
 *              тяжёлое — ×0,47 и шаг громче ×1,26 (числа ноши вора, VOR.nosha,
 *              Вскрытие body-carry). Вещь — над головой (выше роста тела),
 *              страж — на плече: лежит, пока несут.
 *   ТЛЕЕТ      горючая вещь в руках, поднесённая к огню (горящий пол рядом,
 *              пламя костра или свечи ближе 1,2 клетки, горящий герой), тлеет
 *              VOIN_RUKI.fitil с и светит. Вспыхивает, ударившись о землю или
 *              по сроку — где бы ни была, хоть в руках. Вспышка — РЕШЕНИЕ
 *              МОДУЛЯ khimiya (razbit FLARE: бочка масла — пожар кругом,
 *              бочка воды — разлив, сено — пламя), задержка — правило игры:
 *              тонкое горючее модуль поджигает сразу, «тлеет» в нём нет
 *              (записано для хозяина модуля). Вода гасит тлеющее.
 *   БРОСИТЬ    ПУСК с вещью в руках — по прицелу. Скорость по отношению
 *              масс (SUPA а60, arena-props contact): v = K·сила/(сила+масса),
 *              от vmin до vmax; вещь — дугой (подъём VOIN_RUKI.vz), тело —
 *              «брошенным» по земле (kombo.js, otbrositTelo: стена — slam,
 *              вода и обрыв — upal, лужа — мокрый). Чем тяжелее, тем ближе.
 *   РОСТ       бросок с последствием (вещь легла, тело полетело) растит
 *              «Метание».
 *
 * События: voin-podnyal, voin-ne-podnyat, voin-brosil, voin-upalo,
 * voin-tleet, voin-pogaslo, voin-vspyshka (для экрана и квестов).
 *
 * ПОЛОМКИ ДЛЯ ПРОВЕРКИ (tests/voin-brosok.mjs обязан покраснеть):
 *   VOIN_RUKI.massa = false  — масса не проверяется: слабый поднимает бочку;
 *   VOIN_RUKI.tleet = false  — от огня в руках не тлеет: бочка в сено не
 *                              поджигает.
 */

import { TILE, TILE_SIZE, blocksMove } from '../level.js';
import { burningAt, FLARE } from '../field.js';
import { BODY, angleDelta } from '../mir/konstanty.js';
import { hasSight } from '../mir/telo.js';
import { emitNoise } from '../mir/zvuk-chasticy.js';
import { perenesti, zadatSkorost, dobavitTelo } from '../obekty/fizika.js';
import { createObekt, VIDY, polX, ROST_TELA } from '../obekty/obekt.js';
import { razbit } from '../obekty/vzaimodeystvie.js';
import { mir } from '../khimiya-mir.js';
import { sbrosit } from '../vendor/khimiya@1.4.1/kletki.js';
import { dobavit } from '../navyki/rost.js';
import { zvanieGeroya } from '../navyki/zvanie.js';
import { VOIN, silaVoina, silaRuk } from './sila.js';
import { otbrositTelo } from './kombo.js';

const T = TILE_SIZE;

export const VOIN_RUKI = {
  massa: true,
  tleet: true,
  dosyag: 0.9 * T,      /* от края героя до края вещи */
  duga: 1.25,           /* рад в каждую сторону от взгляда */
  lyogkoe: 15,
  temp: 0.47,           /* шаг с тяжёлым (вся ноша; ведро — 0,8) */
  shag: 1.26,           /* шум шага с тяжёлым */
  fitil: 4,             /* с тлеет до вспышки */
  K: 300, Ktela: 650, vmin: 60, vmax: 420, vmaxTela: 520,
  vz: 60,               /* подъём брошенной вещи, точек/с */
  letitTelo: 1.1,       /* с брошенное тело летит «брошенным» */
  pauza: 0.3,           /* с после поднять/бросить */
};

/* Клетки-бочки, которые поднимаются: вид объекта и предмет химии. */
const KLETKI = new Map([[TILE.BARREL, { vid: 'bochka', predmet: 'BARREL', imya: 'БОЧКА' }], [TILE.OIL, { vid: 'bochka', predmet: 'OIL', imya: 'БОЧКА МАСЛА' }]]);
export const imyaVeshchi = (o) => (o.predmet && o.predmet.imya === 'OIL' ? 'БОЧКА МАСЛА' : (VIDY[o.vid] && VIDY[o.vid].podpis) || 'ВЕЩЬ');

const nesu = (p) => (p && p.voinNosha) || null;
export const voinNesyot = nesu;
const tyazheloe = (n) => Boolean(n) && n.massa > VOIN_RUKI.lyogkoe;
/* Множители ноши воина для шага игрока (igrok.js): поверх ×0,8 рук. */
export const tempVoina = (p) => (tyazheloe(nesu(p)) ? VOIN_RUKI.temp / 0.8 : 1);
export const shumVoina = (p) => (tyazheloe(nesu(p)) ? VOIN_RUKI.shag : 1);
/* У воина ПУСК сперва поднимает (до вора). */
export const voinPervym = (world) => zvanieGeroya(world) === 'voin';

function vDuge(p, x, y, kray) {
  if (kray <= 1) return true;
  return Math.abs(angleDelta(p.angle || 0, Math.atan2(y - p.y, x - p.x))) <= VOIN_RUKI.duga;
}

/*
 * Что поднимет ПУСК сейчас: { kind: 'obekt'|'kletka'|'telo', massa, imya,
 * mozhno, … } или null. Чистая функция — её зовут проверки и подсказка.
 */
export function chtoPodnyat(world) {
  const p = world.player;
  if (!silaVoina(world) || !p || !p.alive || p.bezPosoha || nesu(p)) return null;
  const sila = silaRuk(world);
  const R = BODY + VOIN_RUKI.dosyag;
  /* Ближнее, что поднимется; нет такого — ближнее вообще (чтобы честно
     сказать числом, почему не поднялось). Свеча на бочке у слабого — свеча. */
  let best = null;
  let bestLyuboe = null;
  const dob = (c0) => {
    const c = { ...c0, mozhno: !VOIN_RUKI.massa || c0.massa <= sila, sila };
    if (c.mozhno && (!best || c.kray < best.kray)) best = c;
    if (!bestLyuboe || c.kray < bestLyuboe.kray) bestLyuboe = c;
  };
  for (const o of world.obekty || []) {
    if (!o.zhiv || !o.telo) continue;
    if (o.z > ROST_TELA) continue;
    const kray = Math.hypot(o.x - p.x, o.y - p.y) - polX(o) - BODY;
    if (kray > VOIN_RUKI.dosyag || !vDuge(p, o.x, o.y, kray) || !hasSight(world, p.x, p.y, o.x, o.y)) continue;
    dob({ kind: 'obekt', o, massa: o.massa, imya: imyaVeshchi(o), kray });
  }
  if (world.fizika) {
    const cx = Math.floor(p.x / T), cy = Math.floor(p.y / T);
    for (let ty = cy - 1; ty <= cy + 1; ty += 1) {
      for (let tx = cx - 1; tx <= cx + 1; tx += 1) {
        if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) continue;
        const at = ty * world.w + tx;
        const k = KLETKI.get(world.tiles[at]);
        if (!k) continue;
        const qx = Math.max(tx * T, Math.min(p.x, (tx + 1) * T));
        const qy = Math.max(ty * T, Math.min(p.y, (ty + 1) * T));
        const kray = Math.hypot(qx - p.x, qy - p.y) - BODY;
        if (kray > VOIN_RUKI.dosyag || !vDuge(p, (tx + 0.5) * T, (ty + 0.5) * T, kray)) continue;
        dob({ kind: 'kletka', at, ...k, massa: VIDY.bochka.massa, kray });
      }
    }
  }
  for (const g of world.enemies || []) {
    if (!g.alive || !((g.downed || 0) > 0) || (g.stagger || 0) > 0) continue;
    const d = Math.hypot(g.x - p.x, g.y - p.y);
    const kray = d - 2 * BODY;
    if (d > R + BODY || !vDuge(p, g.x, g.y, kray) || !hasSight(world, p.x, p.y, g.x, g.y)) continue;
    dob({ kind: 'telo', body: g, massa: VOIN.massaTela, imya: 'СТРАЖ', kray });
  }
  return best || bestLyuboe;
}

/* Клетка-бочка → объект той же химии на её месте; клетка — пол. */
function izKletki(world, c) {
  const m = mir(world);
  const x = c.at % world.w, y = (c.at / world.w) | 0;
  sbrosit(m, c.at);
  m.zadatVidKletki(c.at, TILE.FLOOR);
  const id = 1 + (world.obekty || []).reduce((a, o) => Math.max(a, o.id), 0);
  const o = createObekt({ vid: c.vid, predmet: c.predmet, x: x + 0.5, y: y + 0.5 }, id);
  o.izKletki = c.at;
  world.obekty.push(o);
  dobavitTelo(world, o);
  return o;
}

function vzyat(world, c) {
  const p = world.player;
  let n;
  if (c.kind === 'telo') {
    n = { kind: 'telo', body: c.body, massa: c.massa, imya: c.imya };
  } else {
    const o = c.kind === 'kletka' ? izKletki(world, c) : c.o;
    n = { kind: 'obekt', o, massa: o.massa, imya: c.imya, tleet: 0 };
  }
  n.ruki = { vid: 'voin', imya: n.imya, voin: true, khrupkoe: false };
  p.ruki = n.ruki;
  p.voinNosha = n;
  p.cooldown = Math.max(p.cooldown || 0, VOIN_RUKI.pauza);
  p.voinPuskKadr = world.time;
  world.events.push({ type: 'voin-podnyal', kto: n.kind, vid: n.o ? n.o.vid : 'strazh', imya: n.imya, massa: n.massa, sila: c.sila, x: p.x, y: p.y });
  nestiShag(world, 0);
  return true;
}

/* Свободно ли место для вещи/тела перед героем (не в стене). */
function svobodno(world, x, y, r) {
  for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
    const t = world.tiles[Math.floor((y + dy) / T) * world.w + Math.floor((x + dx) / T)];
    if (t === undefined || blocksMove(t)) return false;
  }
  return hasSight(world, world.player.x, world.player.y, x, y);
}

export function skorostBroska(sila, massa, telo = false) {
  const K = telo ? VOIN_RUKI.Ktela : VOIN_RUKI.K;
  return Math.max(VOIN_RUKI.vmin, Math.min(telo ? VOIN_RUKI.vmaxTela : VOIN_RUKI.vmax, (K * sila) / (sila + massa)));
}

function brosit(world) {
  const p = world.player;
  const n = nesu(p);
  const a = p.angle || 0;
  const nx = Math.cos(a), ny = Math.sin(a);
  const sila = silaRuk(world) || VOIN.sila.baza;
  p.ruki = null;
  p.voinNosha = null;
  p.cooldown = Math.max(p.cooldown || 0, VOIN_RUKI.pauza);
  p.voinPuskKadr = world.time;
  if (n.kind === 'telo') {
    const g = n.body;
    const d = 2 * BODY + 2;
    const x = p.x + nx * d, y = p.y + ny * d;
    if (svobodno(world, x, y, BODY)) { g.x = x; g.y = y; } else { g.x = p.x; g.y = p.y; }
    const v = skorostBroska(sila, n.massa, true);
    otbrositTelo(world, g, a, v, VOIN_RUKI.letitTelo, 'brosok');
    g.downed = Math.max(g.downed || 0, 2);
    g.state = 'down';
    g.nesut = false;
    world.events.push({ type: 'voin-brosil', kto: 'telo', v: Math.round(v), massa: n.massa, sila, x: g.x, y: g.y, angle: a });
    emitNoise(world, p.x, p.y, 140, 'brosok');
    dobavit(world, 'metanie');
    return true;
  }
  const o = n.o;
  if (!o.zhiv) return true;
  const d = BODY + polX(o) + 3;
  const x = p.x + nx * d, y = p.y + ny * d;
  const tam = svobodno(world, x, y, polX(o));
  perenesti(o, tam ? x : p.x, tam ? y : p.y, tam ? 16 : ROST_TELA + 2);
  const v = skorostBroska(sila, n.massa);
  zadatSkorost(o, nx * v, ny * v, VOIN_RUKI.vz);
  o.opora = null;
  o.voinBrosok = { t: world.time, tleet: n.tleet };
  o.voinTleet = n.tleet;
  world.events.push({ type: 'voin-brosil', kto: 'obekt', id: o.id, vid: o.vid, imya: n.imya, v: Math.round(v), massa: n.massa, sila, x: o.x, y: o.y, angle: a, tleet: n.tleet > 0 });
  emitNoise(world, p.x, p.y, 120, 'brosok');
  return true;
}

/*
 * ПУСК (src/mir/igrok.js): бросить то, что в руках, или поднять ближнее.
 * true — ПУСК съеден воином.
 */
/* Лёгкая вещь под рукой — её ПУСК берёт раньше шептуна и вора
   (src/mir/igrok.js): Fable 29.11 — сухой ящик не брался (шептун отвечал
   «захват — отказ» и съедал нажатие), у горящего подпись врала «ВТЯНУТЬ».
   Возвращает то, что поднимется, или null. */
export function veshchPodRukoy(world, vorMozhet = false) {
  const p = world.player;
  if (!p || p.vorKarman) return null;
  const c = chtoPodnyat(world);
  if (!c || !c.mozhno || c.kind !== 'obekt') return null;
  /* Вору есть что делать (втянуть, отмычка) — он первый, кроме вещи со стихией:
     горящий ящик берут, а не высасывают (иначе ломались истории вора у склада). */
  if (vorMozhet && !(c.o.stihiya && c.o.stihiya.t > 0)) return null;
  return c;
}

export function voinPusk(world) {
  const p = world.player;
  if (nesu(p)) return brosit(world);
  if ((p.stack || []).length || p.ruki) return false;
  const c = chtoPodnyat(world);
  if (!c) return false;
  if (!c.mozhno) {
    world.events.push({ type: 'voin-ne-podnyat', kto: c.kind, imya: c.imya, massa: c.massa, sila: c.sila, x: p.x, y: p.y });
    return false;
  }
  return vzyat(world, c);
}

/* Огонь рядом с героем — тлеть горючему в руках. */
function ogonRyadom(world, p) {
  if ((p.burning || 0) > 0) return true;
  const r = 0.8 * T;
  for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (burningAt(world, p.x + dx, p.y + dy)) return true;
  const nos = nesu(p);
  return (world.obekty || []).some((q) => q.zhiv && q.ogon && (!nos || q !== nos.o) && Math.hypot(q.x - p.x, q.y - p.y) <= 1.2 * T);
}

const goryuchee = (o) => Boolean(o.predmet && o.predmet.material && o.predmet.material.vozgoranie !== null && o.predmet.material.vozgoranie !== undefined);

function vspyshka(world, o, pochemu) {
  if (!o.zhiv) return;
  o.voinTleet = 0;
  const x = o.x, y = o.y;
  razbit(world, o, FLARE);
  world.events.push({ type: 'voin-vspyshka', id: o.id, vid: o.vid, imya: imyaVeshchi(o), pochemu, x, y });
}

/* Отпустить ношу на месте (арест забрал руки, героя не стало, тело умерло). */
function otpustit(world, n) {
  const p = world.player;
  p.voinNosha = null;
  if (p.ruki === n.ruki) p.ruki = null;
  if (n.kind === 'telo') { n.body.nesut = false; return; }
  if (n.o.zhiv) { perenesti(n.o, p.x, p.y, ROST_TELA + 2); n.o.voinBrosok = { t: world.time, tleet: n.tleet }; n.o.voinTleet = n.tleet; }
}

/*
 * Шаг ноши (igrok.js, после хода героя): вещь — над головой, тело — на
 * плече; тлеет — у огня; срок вышел — вспышка в руках. И у брошенных вещей:
 * легла — событие, рост «Метания», тлеющая — вспышка.
 */
export function nestiShag(world, dt) {
  const p = world.player;
  const n = nesu(p);
  if (n) {
    const ushlo = n.kind === 'telo' ? !n.body.alive : !n.o.zhiv;
    if (!p.alive || p.ruki !== n.ruki || ushlo) otpustit(world, n);
    else if (n.kind === 'telo') {
      const g = n.body;
      g.x = p.x; g.y = p.y; g.vx = 0; g.vy = 0;
      if (g.downed !== Number.POSITIVE_INFINITY) g.downed = Math.max(g.downed || 0, 0.5);
      g.state = 'down';
      g.nesut = true;
    } else {
      const o = n.o;
      perenesti(o, p.x, p.y, ROST_TELA + 2);
      if (VOIN_RUKI.tleet && !(n.tleet > 0) && goryuchee(o) && ogonRyadom(world, p)) {
        n.tleet = VOIN_RUKI.fitil;
        o.ogon = true;
        o.svetit = true;
        world.events.push({ type: 'voin-tleet', id: o.id, vid: o.vid, imya: n.imya, x: p.x, y: p.y });
      }
      if (n.tleet > 0) {
        if (!o.ogon) { n.tleet = 0; world.events.push({ type: 'voin-pogaslo', id: o.id, x: p.x, y: p.y }); } else {
          n.tleet -= dt;
          if (n.tleet <= 0) { otpustit(world, n); vspyshka(world, o, 'v-rukah'); }
        }
      }
    }
  }
  /* Ноша, отнятая арестом, легла на землю вещью ноши деревни — убрать
     её из лежащих: вещь — объект, она и так на земле (otpustit). */
  if (world.nosha && world.nosha.lezhit && world.nosha.lezhit.some((v) => v.vid === 'voin')) {
    world.nosha.lezhit = world.nosha.lezhit.filter((v) => v.vid !== 'voin');
  }
  for (const o of world.obekty || []) {
    const b = o.voinBrosok;
    if (!b || !o.zhiv) continue;
    if (o.voinTleet > 0) {
      if (!o.ogon) o.voinTleet = 0;
      else o.voinTleet -= dt;
    }
    if (o.opora !== null && world.time - b.t > 0.08) {
      o.voinBrosok = null;
      world.events.push({ type: 'voin-upalo', id: o.id, vid: o.vid, imya: imyaVeshchi(o), x: o.x, y: o.y, tleet: o.voinTleet > 0 });
      dobavit(world, 'metanie');
      if (o.voinTleet > 0) vspyshka(world, o, 'udar');
    } else if (o.voinTleet !== undefined && o.voinTleet <= 0 && b.tleet > 0 && o.ogon) {
      o.voinBrosok = null;
      vspyshka(world, o, 'srok');
    }
  }
}
