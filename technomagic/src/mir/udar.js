/*
 * ТЕХНОМАГИЯ — мир, часть: удар посохом (06.10).
 *
 * Отзыв Сергея 06.10, 05:18, «Крыша» (docs/ОТЗЫВ-СЕРГЕЯ-2026-10-04.md,
 * часть 7): «А просто бить он не может палкой?» Зачаток «пустого посоха»
 * из docs/VERTIKAL-KRYUK-RAZRUSHENIE.md, раздел 8 — без энергии: просто
 * палка в ближнем бою.
 *
 *   V (или кнопка УДАР) — короткий замах UDAR.windup, потом удар по
 *     ближайшему в дуге UDAR.arc перед героем на UDAR.reach (≈ клетка):
 *       стражник — сбит с ног на UDAR.stun (≈ 2 с), не убит;
 *       житель — падает на UDAR.civDown и встаёт; это нападение, его
 *         видят свидетели (событие neutral-knock, svideteli.js);
 *     шумно: UDAR.noise — стук палки слышно на несколько клеток.
 *   Лежачего палкой не бьют (не добивают): палка не оружие убийства.
 *   С крыши до пола не достать (как бита стражи, oruzhie.js).
 *
 * Только на этаже с высотой (`vertikal`, ?krysha), как ЛЕЗТЬ и
 * ПРИСЕСТЬ: на принятых этажах бесплатный удар обесценил бы очередь
 * демонов (oruzhie.js, «толпа обязана быть проблемой»). Расширить на
 * кампанию — решение Сергея, не наше.
 *
 * С 06.10 (раздел 8, заряд посоха): и на любом этаже, пока посох пуст
 * (src/mir/posoh.js, posohPust) — «пустой посох — бьёшь посохом».
 * Пока заряд есть, бесплатного удара на принятых этажах нет, как и было.
 *
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: UDAR.on = false — палка не бьёт;
 * tests/udar.mjs, «вблизи сбивает», обязан покраснеть.
 *
 * ВОИН (27.10, этап 7): на этаже с навыками V — ритм из трёх ударов
 * (src/voin/kombo.js: откат 0,30/0,30/0,42 с, окно цепи 0,9 с, третий
 * отбрасывает) и отбив дальнего в любой миг нажатия (src/voin/otbiv.js).
 * Без глагола воина (VOIN.bezZvaniya = 'net' без звания, этажи без
 * навыков) — одиночный удар с откатом UDAR.cooldown, как было.
 *
 * ПРЕДМЕТЫ (22.10, Сергей в деревне v2: «бочку нельзя ударить? и другие
 * предметы?»). Палка — удар ПОЛСИЛЫ камня (palka: crush = UDAR.sila = 0.5):
 * черта та же, что у плевка землёй, и правила те же — химия предмета
 * (brokenBy, chtoOstayotsya) и общие двери разрушения (shatter у клетки,
 * deystvie у объекта). Своих исходов здесь нет.
 *   объект физики (бочка, ящик, свеча, сено — src/obekty/): толчок от
 *     героя, как от камня (deystvie, KAMEN_J), и урон целости; деревянное
 *     (целость 1) держит один удар палкой — отлетело и треснуло, второй
 *     вскрывает: бочка — вода на полу. Свече ломаться нечему — слетает;
 *     бочку выбили из-под свечи — свеча падает сама (физика опоры);
 *   клетка-вещь (VESHCHI: бочка, бочка масла, стол, стекло, копна, куст,
 *     щиток) — то же правило целости: стол, бочка, куст, щиток трескаются
 *     с первого удара и рушатся со второго (вода; масло — razlitMaslo;
 *     щепки; щиток — питание пропало); хрупкое (стекло) бьётся сразу;
 *     рыхлое (копна) палку не берёт — ничего;
 *   архитектура (STOYKIE: стены, деревья, плетень, мост, валун) — стук и
 *     подпись «палкой не сломать»: иначе посох — бесплатный плевок землёй
 *     по всей карте. Железная дверь и запертая (доски) — тоже стук;
 *   простая дверь на этаже живых дверей (src/mir/dveri.js) — распахивается,
 *     как от подошедшего (tolknutDver); открытая — пустой проём, бить нечего.
 *     Без живых дверей — стук, как по стене.
 * Таблица «предмет → что делает удар» — docs/DEREVNYA-V2.md.
 * 26.10 (khimiya v1.1.0): РЕШЕНИЕ «что сделает удар с вещью» — общий модуль
 * (vendor/khimiya@1.4.1/udar.js: ishodPoVeshchi, ishodPoKletke, tresnut);
 * здесь — кого бить, замах, сбить стража, дверь, подпись.
 * Подпись у курсора — ishodUdara (src/podskazka-celi.js, predskazatUdar):
 * тот же расчёт, которым бьёт strike.
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: UDAR.veshchi = false — палка предметов не видит
 * (targetOf без ветки предметов); tests/udar-predmety.mjs краснеет.
 */

import { TILE, TILE_SIZE, predmetKletki } from '../level.js';
import { BODY, angleDelta } from './konstanty.js';
import { ishodPoVeshchi, ishodPoKletke, tresnut } from '../vendor/khimiya@1.4.1/udar.js';
import { mir } from '../khimiya-mir.js';
import { shatter } from './cepochka.js';
import { deystvie, VETER_VERH } from '../obekty/vzaimodeystvie.js';
import { tolchokVVerh } from '../obekty/fizika.js';
import { DVERI_MIR, tolknutDver } from './dveri.js';
import { VIDY, STUPEN, ROST_TELA, poVysote, verh, polX } from '../obekty/obekt.js';
import { emitNoise, spark, pop } from './zvuk-chasticy.js';
import { knockDown } from './stoikost.js';
import { hasSight } from './telo.js';
import { levelOf } from './vysota.js';
import { posohPust } from './posoh.js';
/* Навык «Посох» (src/navyki/): на сотне оглушение ×3. */
import { posohOglushenie } from '../navyki/model.js';
/* Воин (этап 7): ритм из трёх ударов и отбив дальнего (src/voin/). */
import { komboNazhatie, komboOtkat, celKombo, komboPosle } from '../voin/kombo.js';
import { otbivNazhatie } from '../voin/otbiv.js';

export const UDAR = {
  on: true,
  reach: TILE_SIZE * 1.1,  /* от центра героя до края тела цели (+BODY) */
  arc: 2.1,                /* рад, вся дуга перед героем (≈ 120°) */
  windup: 0.12,            /* замах до удара, с */
  cooldown: 0.55,          /* между ударами, с */
  stun: 2,                 /* стражник лежит, с */
  civDown: 3,              /* житель лежит, с */
  noise: 150,              /* стук палки, точек (≈ 4,7 клетки) */
  sila: 0.5,               /* удар по предмету: доля удара камня (crush) */
  kletka: TILE_SIZE * 0.75, /* до ближней точки клетки-вещи: соседняя клетка */
  veshchi: true,           /* поломка для проверки: false — предметов не видит */
  verhom: true,            /* поломка: false — свеча на бочке едет с ней, не падает */
};

/* Палка как вещество: только удар, полсилы камня. Собирается при ударе —
   проверки меняют UDAR.sila на ходу. */
export const palka = () => ({
  id: 'staff', name: 'ПОСОХ', elements: [], pure: false, colour: '#ffffff',
  traits: { reach: 1, speed: 1, crush: UDAR.sila },
});

/* Клетки-вещи, которые палка ломает по химии (целость, хрупкость, рыхлость). */
export const VESHCHI = new Set([TILE.BARREL, TILE.OIL, TILE.TABLE, TILE.GLASS, TILE.HAY, TILE.KUST, TILE.PANEL]);
/* Архитектура: палку чувствует (стук, искры, подпись), но не ломается —
   иначе посох — бесплатный плевок землёй по стенам, мостам и оградам. */
export const STOYKIE = new Set([TILE.LOG, TILE.WOOD, TILE.PLETEN, TILE.DEREVO, TILE.MOST, TILE.BOULDER, TILE.CRYSTAL, TILE.DRIFT, TILE.METAL]);
/* Открытая живая дверь — пустой проём (tileAt читает её полом). */
const otkrytayaDver = (world, at) => Boolean(world.dverOtkryta && world.dverOtkryta[at]);
const podPalkoy = (world, at) => {
  const tile = world.tiles[at];
  if (tile === TILE.DOOR) return !otkrytayaDver(world, at);
  return VESHCHI.has(tile) || STOYKIE.has(tile);
};

/* С 06.10 и везде, где посох пуст (posoh.js): заряда нет — бей палкой.
   Пока заряд есть, на принятых этажах палки нет, как и было. */
/* Посох в уликах (тюрьма деревни, src/derevnya/tyurma.js) — бить нечем. */
/* Деревня v2 — всегда (решение Сергея 22.10: «бочку нельзя ударить?»). */
export const staffAllowed = (world) => !world.player.bezPosoha
  && (Boolean(world.vertikal) || Boolean(world.level && world.level.derevnya2) || posohPust(world));

const centrKletki = (world, at) => [((at % world.w) + 0.5) * TILE_SIZE, (((at / world.w) | 0) + 0.5) * TILE_SIZE];

/*
 * Что сделает палка с вещью — клеткой (at) или объектом (o). Чистая
 * функция: ничего не меняет. Её же зовёт подпись у курсора.
 *   { ishod: 'ruhnet', vid }  — разобьётся, vid — вид последствия;
 *   { ishod: 'tresnet', vid } — треснет, рухнет со следующего удара;
 *   { ishod: 'ne-vozmyot' }   — палка не берёт (рыхлое, держится);
 *   у объекта ещё tolknet: true — отлетит от удара.
 */
export function ishodUdara(world, { at = null, o = null } = {}) {
  const t = palka().traits;
  if (o) return ishodPoVeshchi(o, t);
  const tile = world.tiles[at];
  const predmet = predmetKletki(tile);
  if (!predmet || !podPalkoy(world, at)) return null;
  if (tile === TILE.DOOR) return world.dveri && DVERI_MIR.on ? { ishod: 'otkroetsya' } : { ishod: 'ne-vozmyot', stoykoe: true };
  if (STOYKIE.has(tile)) return { ishod: 'ne-vozmyot', stoykoe: true };
  /* Целость, хрупкость, лёд, задержка клетки — химия предмета (модуль). */
  return ishodPoKletke(mir(world), at, t);
}

/* Объекты под ударом: в дуге, на дальности (до края тела), по росту героя
   (с бочки-ступени — выше), на виду. */
function obektyPodUdarom(world, p) {
  const out = [];
  if (!world.obekty || !world.obekty.length) return out;
  const niz = levelOf(p) * STUPEN;
  for (const o of world.obekty) {
    if (!o.zhiv || !poVysote(niz, niz + ROST_TELA, o.z, verh(o), 0)) continue;
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    const kray = d - polX(o);
    if (kray > UDAR.reach) continue;
    const to = Math.atan2(o.y - p.y, o.x - p.x);
    if (d > polX(o) + BODY && Math.abs(angleDelta(p.angle || 0, to)) > UDAR.arc / 2) continue;
    if (!hasSight(world, p.x, p.y, o.x, o.y)) continue;
    out.push({ o, kray, to });
  }
  return out;
}

/* Ближайшая клетка-вещь: соседняя (до ближней точки ≤ UDAR.kletka), в
   дуге, на виду. */
function kletkaPodUdarom(world, p) {
  let best = null;
  const cx = Math.floor(p.x / TILE_SIZE);
  const cy = Math.floor(p.y / TILE_SIZE);
  for (let ty = cy - 1; ty <= cy + 1; ty += 1) {
    for (let tx = cx - 1; tx <= cx + 1; tx += 1) {
      if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) continue;
      const at = ty * world.w + tx;
      if (!podPalkoy(world, at)) continue;
      const qx = Math.max(tx * TILE_SIZE, Math.min(p.x, (tx + 1) * TILE_SIZE));
      const qy = Math.max(ty * TILE_SIZE, Math.min(p.y, (ty + 1) * TILE_SIZE));
      const kray = Math.hypot(qx - p.x, qy - p.y);
      if (kray > UDAR.kletka || (best && kray >= best.kray)) continue;
      const [mx, my] = centrKletki(world, at);
      const to = Math.atan2(my - p.y, mx - p.x);
      if (kray > 1 && Math.abs(angleDelta(p.angle || 0, to)) > UDAR.arc / 2) continue;
      /* Взгляд до края клетки, на волос внутрь: сама вещь взгляд не режет. */
      const k = kray > 1e-6 ? 2 / kray : 0;
      if (!hasSight(world, p.x, p.y, qx + (qx - p.x) * k, qy + (qy - p.y) * k)) continue;
      best = { at, kray, to };
    }
  }
  return best;
}

/* Кто под ударом: ближайший стоящий в дуге, на дальности, на виду. С 22.10
   и вещь — объект физики или клетка-вещь, если она ближе (до края). */
export function targetOf(world, p) {
  if (levelOf(p) >= 2) return null;
  const bodies = [
    ...world.enemies.map((b) => [b, 'guard']),
    ...world.civilians.map((b) => [b, 'civil']),
  ];
  let best = null;
  let bestD = Infinity;
  for (const [body, kind] of bodies) {
    if (!body.alive || (body.downed || 0) > 0) continue;
    const d = Math.hypot(body.x - p.x, body.y - p.y);
    if (d > UDAR.reach + BODY || d >= bestD) continue;
    const to = Math.atan2(body.y - p.y, body.x - p.x);
    if (d > BODY && Math.abs(angleDelta(p.angle || 0, to)) > UDAR.arc / 2) continue;
    if (!hasSight(world, p.x, p.y, body.x, body.y)) continue;
    best = { body, kind, angle: to };
    bestD = d;
  }
  if (!UDAR.veshchi) return best;
  /* Расстояние до края: у тела — от центра минус BODY. */
  let kray = best ? bestD - BODY : Infinity;
  const obekty = obektyPodUdarom(world, p);
  for (const v of obekty) {
    if (v.kray < kray) { best = { kind: 'obekt', obekty, angle: v.to }; kray = v.kray; }
  }
  const kl = kletkaPodUdarom(world, p);
  if (kl && kl.kray < kray) best = { kind: 'kletka', at: kl.at, angle: kl.to };
  return best;
}

/* Слова к исходу удара: «ТРЕСНЕТ — ЕЩЁ УДАР: ВОДА РАЗОЛЬЁТСЯ». */
const SLOVA_PALKI = {
  voda: 'ВОДА РАЗОЛЬЁТСЯ', maslo: 'МАСЛО РАЗОЛЬЁТСЯ', oblomki: 'РАЗЛЕТИТСЯ В ЩЕПКИ',
  oskolki: 'ВДРЕБЕЗГИ', kloch: 'РАЗЛЕТИТСЯ КЛОЧЬЯМИ', pitanie: 'ЗАМКНЁТ — ПИТАНИЕ ПРОПАДЁТ',
};
export function slovoUdara(ish) {
  if (!ish) return '';
  const posle = SLOVA_PALKI[ish.vid] || 'РАЗОБЬЁТСЯ';
  if (ish.ishod === 'ruhnet') return posle;
  if (ish.ishod === 'otkroetsya') return 'РАСПАХНЁТСЯ';
  if (ish.ishod === 'tresnet') return `${ish.tolknet ? 'ОТЛЕТИТ И ' : ''}ТРЕСНЕТ — ЕЩЁ УДАР: ${posle}`;
  if (ish.tolknet) return 'ОТЛЕТИТ';
  return ish.stoykoe ? 'ПАЛКОЙ НЕ СЛОМАТЬ' : 'ПАЛКА НЕ ВОЗЬМЁТ';
}

/*
 * Что будет от удара по цели targetOf — словами (подпись у курсора и
 * плашка после удара — одна функция). У объекта главный — ближний к
 * герою; стоящее на нём (свеча на бочке) слетит — так и подписано.
 */
export function opisanieUdara(world, hit) {
  if (!hit || (hit.kind !== 'obekt' && hit.kind !== 'kletka')) return null;
  if (hit.kind === 'kletka') {
    const ish = ishodUdara(world, { at: hit.at });
    return { ish, slovo: slovoUdara(ish), at: hit.at };
  }
  const glavnyy = hit.obekty.reduce((a, b) => (b.kray < a.kray ? b : a)).o;
  const ish = ishodUdara(world, { o: glavnyy });
  const naNyom = world.obekty.find((q) => q.zhiv && q.opora === glavnyy.id);
  const slovo = slovoUdara(ish) + (naNyom ? ` · ${VIDY[naNyom.vid].podpis} УПАДЁТ` : '');
  return { ish, slovo, obekt: glavnyy, imya: VIDY[glavnyy.vid].podpis };
}

/* Удар по вещам: то, что предсказал ishodUdara, — через общие двери. */
function udarPoVeshchi(world, hit) {
  const sub = palka();
  const op = opisanieUdara(world, hit);
  if (hit.kind === 'obekt') {
    const glavnyy = op.obekt;
    /* Вся дуга: бочка и свеча на ней — обе (как порыв по площади). Стоящее
       на задетом (свеча на бочке) палка бьёт в бок у верха — как порыв
       (deystvie, tolchokVVerh): толчок в середину вёз бы свечу вместе с
       бочкой, и подпись «свеча упадёт» врала бы (замер 26.10: бочка
       уехала на 1,2 клетки, свеча стоит на ней). */
    const zadety = new Set(hit.obekty.map((v) => v.o.id));
    for (const { o, to } of hit.obekty) {
      if (!o.zhiv) continue;
      if (UDAR.verhom && o.opora !== null && zadety.has(o.opora)) tolchokVVerh(o, Math.cos(to), Math.sin(to), VETER_VERH);
      else deystvie(world, o, sub, Math.cos(to), Math.sin(to));
    }
    return { x: glavnyy.x, y: glavnyy.y, ish: op.ish, slovo: op.slovo, obekt: glavnyy.id, vid: glavnyy.vid };
  }
  const { at } = hit;
  const [x, y] = centrKletki(world, at);
  const { ish } = op;
  const tile = world.tiles[at];
  if (ish.ishod === 'ruhnet') shatter(world, at, sub);
  else if (ish.ishod === 'otkroetsya') tolknutDver(world, at);
  else if (ish.ishod === 'tresnet' && world.khim) tresnut(mir(world), at, sub);
  spark(world, x, y, hit.angle, 1.2, 6, '#ffe2b0', 110);
  return { x, y, ish, slovo: op.slovo, tile, at };
}

function strike(world, p, n = 1) {
  emitNoise(world, p.x, p.y, UDAR.noise, 'staff');
  /* 2-й и 3-й удар ритма — сначала по своей жертве (src/voin/kombo.js). */
  const hit = celKombo(world, p, n, UDAR.reach) || targetOf(world, p);
  if (!hit) {
    world.events.push({ type: 'staff', hit: null, x: p.x, y: p.y, kombo: n });
    return;
  }
  const { body, kind, angle } = hit;
  p.angle = angle;
  p.swingHit = 0.2;
  world.fx.hitstop = Math.max(world.fx.hitstop || 0, 0.06);
  world.fx.shake = Math.max(world.fx.shake || 0, 5);
  if (kind === 'obekt' || kind === 'kletka') {
    /* Вещь — не нападение: hit пуст (достижения считают hit насилием),
       что задето — в `veshch`. */
    const v = udarPoVeshchi(world, hit);
    komboPosle(world, p, hit, n);
    world.events.push({
      type: 'staff', hit: null, x: v.x, y: v.y, kombo: n,
      veshch: {
        kind, ishod: v.ish.ishod, vid: v.ish.vid || null, slovo: v.slovo,
        tile: v.tile ?? null, at: v.at ?? null, obekt: v.obekt ?? null, obektVid: v.vid ?? null,
      },
    });
    return;
  }
  if (kind === 'guard') {
    knockDown(world, body, angle, UDAR.stun * posohOglushenie(world));
  } else {
    body.vx = (body.vx || 0) + Math.cos(angle) * 160;
    body.vy = (body.vy || 0) + Math.sin(angle) * 160;
    body.downed = UDAR.civDown;
    body.staffDown = { was: body.staffDown ? body.staffDown.was : body.state };
    body.state = 'down';
    body.hitFlash = 0.16;
    spark(world, body.x, body.y, angle, 1.2, 7, '#ffffff', 130);
    pop(world, body.x, body.y, 12, '255,255,255');
    /* Нападение: свидетели видят его как сбитого с ног (svideteli.js). */
    world.events.push({ type: 'neutral-knock', kind: body.kind, x: body.x, y: body.y, by: 'staff' });
  }
  komboPosle(world, p, hit, n);
  world.events.push({ type: 'staff', hit: kind, x: body.x, y: body.y, kombo: n });
}

/* Житель, сбитый палкой, встаёт сам (сбитый стихией лежит, как лежал). */
function riseCivilians(world, dt) {
  for (const civ of world.civilians) {
    if (!civ.staffDown || !civ.alive) continue;
    civ.vx *= 0.85;
    civ.vy *= 0.85;
    if (!(civ.downed > 0) || civ.downed === Number.POSITIVE_INFINITY) { civ.staffDown = null; continue; }
    civ.downed = Math.max(0, civ.downed - dt);
    if (civ.downed <= 0) {
      civ.state = civ.staffDown.was;
      civ.staffDown = null;
      world.events.push({ type: 'staff-rise', x: civ.x, y: civ.y });
    }
  }
}

/*
 * Шаг игрока (igrok.js, в начале): нажатие V этого кадра и идущий
 * замах. Шаг не съедает — замах короткий, ходить можно.
 */
export function staffStep(world, dt, intent) {
  const p = world.player;
  riseCivilians(world, dt);
  p.staffCool = Math.max(0, (p.staffCool || 0) - dt);
  /* Нажатие V — это и отбив дальнего, в любой миг (src/voin/otbiv.js). */
  if (staffAllowed(world)) otbivNazhatie(world, p, intent);
  if (p.strike) {
    p.strike.t += dt;
    if (p.strike.t >= UDAR.windup) {
      const n = p.strike.n || 1;
      p.strike = null;
      strike(world, p, n);
    }
  } else if (UDAR.on && staffAllowed(world) && !p.climb && !((p.stun || 0) > 0) && !((p.land || 0) > 0)) {
    /* Ритм из трёх (src/voin/kombo.js): номер удара или 0. Без глагола
       воина — прежнее: V при пустом откате, откат UDAR.cooldown. */
    const n = komboNazhatie(world, p, intent);
    if (n) {
      p.strike = { t: 0, n };
      p.staffCool = komboOtkat(world, n) ?? UDAR.cooldown;
      /* Замах виден моделью (scena/figury.js: swing вырос — клип удара). */
      p.swing = 0.16;
      world.events.push({ type: 'staff-swing', x: p.x, y: p.y, kombo: n });
    }
  }
  return false;
}
