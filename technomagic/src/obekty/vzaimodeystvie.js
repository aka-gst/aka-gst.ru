/*
 * ОБЪЕКТЫ МИРА — как на них действуют заклинания, герой и огонь.
 *
 *   ветер (gust)    — импульс от источника; лёгкое (сено) — разносит;
 *   камень (crush)  — импульс и урон целости; целость кончилась — сломан;
 *   огонь (burn)    — тепло в объект; дошло до порога материала — горит
 *                     (или вскрылся: бочку, взятую огнём, тушит её вода);
 *   вода            — мокрый не греется, пока не высохнет; свеча гаснет;
 *   ток (shock)     — рвёт то, что его ведёт (бочка с водой);
 *   тело упирается  — толкает непрерывно, силой, а не по клеткам: тяжёлое
 *                     разгоняется медленно, лёгкое — сразу; в стену не
 *                     уедет, и тело за ним не пройдёт;
 *   огонёк (свеча)  — поджигает горючее, которого касается пламя: клетку
 *                     (копну, скамью, дверь) — той же дверью, что любой
 *                     огонь (shatter + FLARE, src/mir/cepochka.js), объект
 *                     — теплом.
 *
 * ПОЧЕМУ СЕНО НА ИСПЫТАТЕЛЬНОМ ЭТАЖЕ — КЛЕТКА, А НЕ ОБЪЕКТ. Огонь по копне
 * — самая проверенная цепочка игры: клетка за клеткой, по своему
 * материалу, с паузой на шаг (POSLEDSTVIYA.plamya). Свеча, упавшая на
 * клетку соломы, зовёт ровно её — и сено горит так же, как от плевка огня.
 * Сено-объект тоже есть (VIDY.seno) и горит теми же правилами химии, но
 * переводить копны в объекты — шаг 2, вместе со всеми этажами.
 *
 * Что сломалось, решает химия предмета (chtoOstayotsya) и обработчик
 * последствия из cepochka.js — те же, что у клетки. Своих веток здесь нет.
 *
 * 26.10 (khimiya v1.1.0): РЕШЕНИЕ «что сделает воздействие с вещью»
 * (deystvie, razbit, nagret, намочить) — общий модуль
 * (vendor/khimiya@1.4.1/obekty.js); импульс, скорость, верхушку исполняет
 * физика игры через прокладку src/khimiya-mir.js. Здесь — толкание телом,
 * выталкивание, попадание снаряда и площадь заклинания, огонь вещей за
 * кадр.
 */

import { TILE_SIZE, brokenBy, predmetKletki } from '../level.js';
import { FLARE, GROUND, burningAt, groundAt } from '../field.js';
import { goret, ostyt } from '../vendor/khimiya@1.4.1/pravila-ogon.js';
import { sohnut, parom, razryadit } from '../vendor/khimiya@1.4.1/pravila-sreda.js';
import { CHISLA } from '../vendor/khimiya@1.4.1/sostoyaniya.js';
import * as VESHCHI from '../vendor/khimiya@1.4.1/obekty.js';
import { naMire } from '../khimiya-mir.js';
import { shatter } from '../mir/cepochka.js';
import { BODY, angleDelta } from '../mir/konstanty.js';
import { moveBody } from '../mir/setka.js';
import { hasSight } from '../mir/telo.js';
import { VYSOTA_PULI, STUPEN, ROST_TELA, pokryvaet, poVysote, perekrytie, verh, tochkaOgnya, polX } from './obekt.js';
import { FIZIKA, zadatSkorost } from './fizika.js';
import * as NOSITELI from '../vendor/khimiya@1.4.1/nositeli.js';

/* Импульсы (масса × скорость) и толчок верхушки — числа воздействия,
   живут в модуле (obekty.js). */
export { VETER_J, KAMEN_J, VETER_VERH } from '../vendor/khimiya@1.4.1/obekty.js';
/* Сила, с которой тело упирается: бочку — 400 точек/с², это меньше, чем
   держит трение свечи (0.8·600): свеча на бочке едет, если толкать, и
   падает, если бочку выбить. */
export const SILA_TELA = 16000;
/* cos 60°: ход тела ближе к нормали касания — «держит», дальше — вскользь. */
const DERZHIT = 0.5;
/* Пламя свечи: докуда достаёт и как греет. Копну зажигает касанием. */
export const OGON_R = 6;
const VYSOTA_ZAPALA = 18;
const TEPLO_SVECHI = 1.5;
const ZAPAL_PAUZA = 0.25;

const T = TILE_SIZE;

/*
 * Разбить вещь её химией, согреть, намочить, воздействие веществом —
 * правила модуля (obekty.js) с миром игры первым параметром.
 */
export const razbit = naMire(VESHCHI.razbit);
/* Носители — вещь несёт стихию (модуль khimiya v1.3.0, nositeli.js). */
const zaryaditVeshch = naMire(NOSITELI.zaryaditVeshch);
const shagNositeley = naMire(NOSITELI.shagNositeley);
export const nagret = naMire(VESHCHI.nagret);
const namochit = naMire(VESHCHI.namochit);

/*
 * fitil  — огонёк зажигает свечу-клетку (поломка: false).
 * nastil — огонёк поджигает и настил моста/причала (поломка: true, как было
 *          до 22.10). Отзыв Сергея 22.10 п.22: «бочкой коснулся деревянной
 *          земли, которая на воде, и оно всё сломалось». Фонарь пристани —
 *          свеча на бочке (derevnya2/zhiteli.js); бочку докатили до края
 *          причала, свеча слетела на доски, огонёк поджёг клетку моста, огонь
 *          прошёл по всему причалу (11 клеток), и он стал водой — а герой
 *          остался стоять в воде, не сдвинуться. Свеча на полу — не пожар:
 *          настил, по которому ходят (клетка с `pod`, src/khimiya/predmety.js),
 *          от фитиля не занимается. Горит он, как и горел, от настоящего огня —
 *          плевка огнём, пожара рядом (src/mir/cepochka.js).
 */
export const OGONEK = { fitil: true, nastil: false, gorenie: true };
const nastil = (tile) => { const p = predmetKletki(tile); return Boolean(p && p.pod); };

/* Погасить вещь, как водой (житель задувает свечу — src/zhiteli/prosby.js). */
export function pogasitObekt(world, o) { namochit(world, o); }

/* Вещество попало в объект; (nx, ny) — куда летело (модуль, obekty.js). */
export const deystvie = naMire(VESHCHI.deystvie);

/*
 * Снаряд против тела объекта: попал, если точка снаряда над площадью
 * объекта (с запасом в точку) и высота полёта — в пределах его роста.
 * Снаряд с пола летит по грудь (VYSOTA_PULI): бочку берёт, свечу на ней —
 * нет, она выше. Попал — снаряд кончается здесь (вещество ляжет на пол,
 * как у любого снаряда, — src/mir/snaryady.js).
 */
export function puliaVObekt(world, bullet) {
  if (!FIZIKA.puli) return null;
  const hz = VYSOTA_PULI + (bullet.z || 0) * STUPEN;
  for (const o of world.obekty) {
    /* Запас в точку: физика ставит тело с точностью до волоса. */
    if (!o.zhiv || hz < o.z - 1 || hz > verh(o) + 1) continue;
    if (!pokryvaet(o, bullet.x, bullet.y, 1)) continue;
    const v = Math.hypot(bullet.vx, bullet.vy) || 1;
    /* Стихия ложится в вещь по таблице модуля (khimiya, nositeli.js). */
    if (!zaryaditVeshch(world, o, bullet.substance)) deystvie(world, o, bullet.substance || null, bullet.vx / v, bullet.vy / v);
    return o;
  }
  return null;
}

/*
 * Заклинание по площади: выдох (konus), вспышка (krug), луч (luch). Берёт
 * всё в зоне роста тела — и свечу на бочке тоже: порыв дует на всё, а не
 * на одну точку. Сквозь стену не берёт.
 */
export function udarPoObektam(world, substance, z) {
  if (!world.obekty || !world.obekty.length) return;
  for (const o of [...world.obekty]) {
    if (!o.zhiv || !poVysote(0, ROST_TELA, o.z, verh(o), 0)) continue;
    const dx = o.x - z.x, dy = o.y - z.y;
    const dist = Math.hypot(dx, dy);
    const size = polX(o);
    let nx = dist > 1e-9 ? dx / dist : Math.cos(z.angle || 0);
    let ny = dist > 1e-9 ? dy / dist : Math.sin(z.angle || 0);
    if (z.forma === 'konus') {
      if (dist > z.reach + size || Math.abs(angleDelta(z.angle, Math.atan2(dy, dx))) > z.arc / 2) continue;
    } else if (z.forma === 'krug') {
      if (dist > z.r + size) continue;
    } else if (z.forma === 'luch') {
      const ux = Math.cos(z.angle), uy = Math.sin(z.angle);
      const along = dx * ux + dy * uy;
      if (along < 0 || along > z.dlina || Math.abs(dx * uy - dy * ux) > size + 4) continue;
      nx = ux; ny = uy;
    } else continue;
    if (!hasSight(world, z.x, z.y, o.x, o.y)) continue;
    if (zaryaditVeshch(world, o, substance)) continue;
    deystvie(world, o, substance, nx, ny);
  }
}

function zhivyeTela(world) {
  const out = [];
  if (world.player.alive) out.push(world.player);
  for (const b of [...world.enemies, ...world.civilians, ...(world.hostage ? [world.hostage] : [])]) {
    if (b.alive) out.push(b);
  }
  return out;
}

const krugTela = (b) => ({ x: b.x, y: b.y, forma: 'krug', r: BODY });

/*
 * Куда тело упирается в объект. Упёршийся держит вещь руками: толкает
 * туда, куда хочет идти (герой — по намерению, остальные — по ходу), а не
 * по линии центров. Иначе круглую бочку, задетую не в лоб, герой обтекал
 * бы и катил вкось: первый прогон под 20° дал 0.47 клетки и 34° мимо
 * курса — у героя разгон по осям раздельный, и первые кадры он идёт под
 * 45°. Касание вскользь (ход дальше 60° от нормали) — по нормали.
 */
function upor(world, b, p) {
  let d = null;
  if (b === world.player) d = b.hochet || null;
  else {
    const s = Math.hypot(b.vx || 0, b.vy || 0);
    if (s > 1) d = [b.vx / s, b.vy / s];
  }
  if (d && d[0] * p.nx + d[1] * p.ny > DERZHIT) return { ux: d[0], uy: d[1], derzhit: true };
  return { ux: p.nx, uy: p.ny, derzhit: false };
}

/*
 * Тело упирается — объект разгоняется вдоль упора, не быстрее
 * SILA_TELA/масса и не быстрее самого тела. Толкать можно в любую
 * сторону и на любое расстояние: направление — куда идёт тело, а не одна
 * из четырёх сторон клетки.
 *
 * Толкает герой — и тело, брошенное стихией (shove: ветер, взрыв, разряд).
 * Житель и страж своим ходом вещь не катят (отзыв 22.10 п.21: «NPC бегают и
 * бочки двигают туда-сюда»): их пути обходят вещи (prepyatstviya.js), а
 * задевшего плечом выталкивает из неё razdvinutTela, как стена.
 * Поломка для проверки: TOLKAYUT.vse = true — толкают все, как было.
 */
export const TOLKAYUT = { vse: false };
const tolkaet = (world, b) => TOLKAYUT.vse || b === world.player || (b.shove || 0) > 0;
export function tolkanie(world, dt) {
  for (const o of world.obekty) o.kasanie = false;
  for (const b of zhivyeTela(world)) {
    if (!tolkaet(world, b)) continue;
    for (const o of world.obekty) {
      if (!o.zhiv || o.opora === null || !poVysote(0, ROST_TELA, o.z, verh(o))) continue;
      const p = perekrytie(krugTela(b), o);
      if (!p) continue;
      const { ux, uy } = upor(world, b, p);
      const vb = (b.vx || 0) * ux + (b.vy || 0) * uy;
      const vo = o.vx * ux + o.vy * uy;
      if (vb <= vo) continue;
      const dv = Math.min(vb - vo, (SILA_TELA / o.massa) * dt);
      zadatSkorost(o, o.vx + ux * dv, o.vy + uy * dv);
      if (b === world.player) {
        if (!o.tolkayut) world.events.push({ type: 'obekt-tolkaet', id: o.id, vid: o.vid, x: o.x, y: o.y });
        o.kasanie = true;
      }
    }
  }
  for (const o of world.obekty) o.tolkayut = o.kasanie;
}

/* Насколько отступить вдоль (-ux, -uy), чтобы выйти из объекта: поиск
   делением пополам — годится и для круга, и для коробки. */
function otstup(b, o, ux, uy, d) {
  let lo = 0, hi = d * 2 + 1;
  for (let i = 0; i < 14; i += 1) {
    const mid = (lo + hi) / 2;
    if (perekrytie({ x: b.x - ux * mid, y: b.y - uy * mid, forma: 'krug', r: BODY }, o)) lo = mid; else hi = mid;
  }
  return hi;
}

/*
 * После шага физики: тело не стоит внутри объекта. Выталкивается оно
 * (moveBody — сквозь стену не вытолкнет), а скорость в объект срезается
 * до скорости объекта: упёрся — идёшь, как едет бочка. Держащего
 * выталкивает назад по ходу, а не вбок по нормали: иначе каждый кадр
 * сдвигал бы его вбок на волос, и за секунду он съезжал бы с бочки.
 */
export function razdvinutTela(world) {
  for (const b of zhivyeTela(world)) {
    for (const o of world.obekty) {
      if (!o.zhiv || !poVysote(0, ROST_TELA, o.z, verh(o))) continue;
      const p = perekrytie(krugTela(b), o);
      if (!p) continue;
      /* Кто не толкает (житель, страж своим ходом), тот не «держит»: его
         выталкивает по нормали, и он скользит вдоль вещи, как вдоль стены. */
      const { ux, uy, derzhit } = tolkaet(world, b) ? upor(world, b, p) : { ux: p.nx, uy: p.ny, derzhit: false };
      const s = derzhit ? otstup(b, o, ux, uy, p.d) : p.d;
      moveBody(world, b, -ux * s, -uy * s);
      /* Держащему скорость не срезается: срезанную разгон героя (по осям
         раздельно, src/mir/igrok.js) добирал бы вбок, и он сползал бы с
         бочки. Его держит отступ — идёт он со скоростью бочки. */
      if (derzhit) continue;
      const vb = (b.vx || 0) * ux + (b.vy || 0) * uy;
      const vo = o.vx * ux + o.vy * uy;
      if (vb > vo) { b.vx -= ux * (vb - vo); b.vy -= uy * (vb - vo); }
    }
  }
}

/* Горит ли пол под вещью или вплотную к её краю (четыре стороны). */
function vOgne(world, o) {
  const d = polX(o) + 6;
  return burningAt(world, o.x, o.y) || burningAt(world, o.x + d, o.y) || burningAt(world, o.x - d, o.y)
    || burningAt(world, o.x, o.y + d) || burningAt(world, o.x, o.y - d);
}

/* Клетки, которых касается пламя в точке P (своя и соседние ближе OGON_R). */
function kletkiUOgnya(world, P, r = OGON_R) {
  const out = [];
  const cx = Math.floor(P.x / T), cy = Math.floor(P.y / T);
  for (let ty = cy - 1; ty <= cy + 1; ty += 1) {
    for (let tx = cx - 1; tx <= cx + 1; tx += 1) {
      if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) continue;
      const qx = Math.max(tx * T, Math.min(P.x, (tx + 1) * T));
      const qy = Math.max(ty * T, Math.min(P.y, (ty + 1) * T));
      if (Math.hypot(P.x - qx, P.y - qy) <= r) out.push(ty * world.w + tx);
    }
  }
  return out;
}

/*
 * Огонь и влага объектов за кадр: мокрое сохнет, стоящее в луже мокнет,
 * стоящее в пожаре греется, а огонёк (свеча) зажигает то, чего касается.
 */
export function shagOgnya(world, dt) {
  shagNositeley(world, dt);
  for (const o of world.obekty) {
    if (!o.zhiv) continue;
    /* Химия за кадр — те же правила, что у клеток (src/mir/himiya.js):
       сохнет, остывает, заряд гаснет, массивное горит стоя, под плотным
       облаком пара мокнет и гаснет. */
    sohnut(o.khim, dt);
    razryadit(o.khim, dt);
    if (world.clouds.some((c) => c.kind === 'steam' && c.life >= 0.5 && Math.hypot(c.x - o.x, c.y - o.y) <= c.r * 0.8)) {
      if (parom(o.khim, dt)) world.events.push({ type: 'potushen', id: o.id, vid: o.vid, x: o.x, y: o.y, par: true });
      if (o.ogon) namochit(world, o);
    }
    if (o.khim.gorit) {
      const r = goret(o.khim, dt);
      if (r.chto === 'ruhnul') { razbit(world, o, FLARE, 0); continue; }
    } else ostyt(o.khim, dt);
    /* Горит стоя (массивное: бочка из бревна, амбар — план сцены 4 «горящая бочка
       катится в стену», 18.12) — это пламя для того, чего касается: тот же огонёк,
       что у свечи (shagOgnya ниже, obekt-podzhog). Погасла — огонёк снят.
       Поломка для проверки: OGONEK.gorenie = false. */
    if (OGONEK.gorenie && o.khim.gorit && !o.ogon) { o.ogon = true; o.svetit = true; o.ogonOtGoreniya = true; }
    else if (o.ogonOtGoreniya && !o.khim.gorit) { o.ogon = false; o.svetit = false; o.ogonOtGoreniya = false; }
    const naPolu = o.opora === 'pol' || o.z < 2;
    if (naPolu && groundAt(world, o.x, o.y) === GROUND.WATER) namochit(world, o);
    /* Стоит в масле — промаслен, как клетка (kletki.js, namaslitKletku) и
       тело (mir/maslo.js): горит от любого пламени рядом (26.10). */
    if (naPolu && groundAt(world, o.x, o.y) === GROUND.OIL && o.predmet) o.khim.maslo = Math.max(o.khim.maslo || 0, CHISLA.MASLO_VREMYA);
    /* Пожар под вещью или вплотную к её краю греет её — тем же числом, что
       клетку (CHISLA.TEPLO_POZHARA, src/mir/himiya.js). До 26.10 здесь
       стояло 0.25 в секунду при остывании 0.5 — ящик в огне не загорался
       никогда. */
    const goritOtPozhara = !o.predmet || !(o.predmet.material.vozgoranie > CHISLA.TEPLO_POZHARA_DO) || o.khim.maslo > 0;
    /* Огненная вещь (khimiya, nositeli.js) горит своим счётом: свой огонь под
       ней её не догревает — иначе рушилась через ~2 с вместо 8 (Fable 29.11). */
    if (!NOSITELI.goritSama(o) && naPolu && goritOtPozhara && vOgne(world, o) && (o.khim.teplo < CHISLA.TEPLO_POZHARA_DO || o.khim.vlaga > 0)) {
      nagret(world, o, Math.min(CHISLA.TEPLO_POZHARA * dt, Math.max(CHISLA.TEPLO_POZHARA_DO - o.khim.teplo, o.khim.vlaga > 0 ? CHISLA.TEPLO_POZHARA * dt : 0)));
    }
  }
  for (const o of world.obekty) {
    if (!o.zhiv || !o.ogon) continue;
    /* Горит целиком (ogonOtGoreniya) — пламя по всему боку у пола, а не
       фитиль на верхушке: касание бока поджигает. */
    const P = o.ogonOtGoreniya ? { x: o.x, y: o.y, z: o.z || 0 } : tochkaOgnya(o);
    const rOgnya = o.ogonOtGoreniya ? (o.r || 11) + OGON_R : OGON_R;
    o.zapal = Math.max(0, (o.zapal || 0) - dt);
    if (P.z <= VYSOTA_ZAPALA && o.zapal <= 0) {
      for (const idx of kletkiUOgnya(world, P, rOgnya)) {
        if (!brokenBy(world.tiles[idx], FLARE.traits)) continue;
        if (!OGONEK.nastil && nastil(world.tiles[idx])) continue;
        o.zapal = ZAPAL_PAUZA;
        const tx = ((idx % world.w) + 0.5) * T, ty = (((idx / world.w) | 0) + 0.5) * T;
        if (shatter(world, idx, FLARE)) {
          world.events.push({ type: 'obekt-podzhog', id: o.id, vid: o.vid, x: tx, y: ty, tile: idx });
        }
      }
    }
    /* Огонёк к фитилю (06.10, деревня): пламя горящей свечи-объекта,
       коснувшееся незажжённой свечи-клетки (свеча у камня Шептунов), её
       зажигает — та же дверь, что у огня заклинанием (событие candle-lit).
       Поломка для проверки: OGONEK.fitil = false. */
    if (OGONEK.fitil && P.z <= VYSOTA_ZAPALA) {
      for (const prop of world.props || []) {
        if (prop.kind !== 'candle' || prop.lit) continue;
        if (Math.hypot(prop.x - P.x, prop.y - P.y) > prop.radius + OGON_R) continue;
        prop.lit = true;
        prop.otObekta = o.id;
        world.events.push({ type: 'candle-lit', x: prop.x, y: prop.y, ot: o.id });
      }
    }
    for (const q of world.obekty) {
      if (q === o || !q.zhiv) continue;
      if (P.z < q.z - OGON_R || P.z > verh(q) + OGON_R) continue;
      if (!pokryvaet(q, P.x, P.y, OGON_R)) continue;
      nagret(world, q, TEPLO_SVECHI * dt);
    }
  }
}
