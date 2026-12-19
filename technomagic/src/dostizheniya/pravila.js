/*
 * ТЕХНОМАГИЯ — достижения: правила по событиям мира (06.10).
 *
 * Мир ничего не знает о достижениях: он кладёт события, а здесь они
 * превращаются в «выдать id». Счётчики и флаги — в «трекере» (по одному на
 * мир, то есть на попытку: после смерти, загрузки и «заново» мир новый, и
 * «за одну попытку» считается заново). То, что копится за всё время, лежит
 * в `ctx.zhizn` и сохраняется хранилищем (hranenie.js).
 *
 * Состояние каждый кадр (пар, крыша, горящий герой, «стража тушит») — в
 * kadr.js; общий вход — index.js.
 */

import { TILE, TILE_SIZE } from '../level.js';
import { ZHITELI } from '../derevnya/zhiteli.js';
import { GLAVNYE } from '../derevnya/prohody.js';

/* Что называется поджогом: пламя на полу, предмет вспыхнул стоя, свеча. */
const OGON = new Set(['hay', 'vspyhnul', 'obekt-zazhzhen', 'obekt-podzhog', 'candle-lit']);
/* Замечен: погоня, тревога, бой. «Проходи» (warn) и толчок — ещё нет. */
const ZAMETIL = new Set(['spot', 'alarm', 'engaged']);
/* Насилие над живым: убил, оглушил, сбил посохом. */
const NASILIE = new Set(['kill', 'sleep', 'neutral-death', 'neutral-sleep']);

/* Реакции химии: тип события → ключ вида реакции (разные ключи — разные реакции). */
function reakciya(e) {
  switch (e.type) {
    case 'moat': return `moat:${e.kind}`;
    case 'altered': return e.kind === 'tile' ? `tile:${e.tile}` : `altered:${e.kind}`;
    case 'maslo': return e.ogon ? 'maslo:ogon' : 'maslo:razliv';
    case 'ignite': return e.player ? null : 'ignite';
    case 'vspyhnul': case 'hay': case 'hay-scatter': case 'spill': case 'drift': case 'ugli': case 'boulder':
    case 'doused': case 'potushen': case 'frozen': case 'soaked': case 'gust': case 'chain': case 'candle-lit':
    case 'panel': case 'power': case 'plunge': case 'obekt-zazhzhen': case 'obekt-podzhog': case 'obekt-razbilsya':
    case 'obekt-pogas':
      return e.type;
    default: return null;
  }
}

/* Гильдия по ключу задания жителя: «zad:x,y» → shepty | montery | ''. */
const GILDIYA = Object.fromEntries(ZHITELI.filter((z) => z.zadanie && z.gildiya)
  .map((z) => [`zad:${z.at[0]},${z.at[1]}`, z.gildiya]));
const ZAD_EVGENIYA = 'zad:6,21';
const ZAD_DASHI = 'zad:26,22';
/* Друзья из списка «Дружбы народов» — по клетке дома: talk-open id = «zh:x,y». */
const DRUZYA = ['Никита', 'Евгений', 'Денис', 'Лёха', 'Саня', 'Даша', 'Диана', 'Илюха', 'Рита'];
export const ID_DRUZEY = DRUZYA.map((imya) => {
  const z = ZHITELI.find((x) => x.imya === imya);
  return `zh:${z.at[0]},${z.at[1]}`;
});
/* Склад масла «Последней Линии»: клетки [x0, y0, x1, y1]. */
const SKLAD_MASLA = [29, 13, 35, 18];

export function novyTrekker() {
  return {
    vremya: -1,        /* world.time прошлого разбора: не разбирать дважды один кадр */
    zametil: 0,        /* сколько раз заметили (spot/alarm/engaged) */
    koldoval: 0,       /* выпущено заклинаний (daemon) */
    nasilie: 0,        /* убито, оглушено, сбито посохом */
    reakcii: new Set(),
    otkaty: 0,
    posohSeriya: 0,    /* сбитых посохом подряд */
    posohSlyshal: [],  /* когда сказали «Опусти посох!» и ещё не засчитано */
    posohNe: 0,        /* сколько раз сказали — и не опустил */
    veterAt: -Infinity,
    bochkaVeterAt: -Infinity,
    ledSdelal: false,
    kolbaTresnula: false,
    paraT: 0,          /* секунд в паре рядом со стражей, не замеченным */
    kryshaT: 0,        /* секунд по крыше присев рядом со стражей */
    gorel: false,      /* прошлый кадр герой горел */
  };
}


/* Тот ли это квадрат, в клетке события x, y (пиксели). */
function vKletkah(rect, x, y) {
  const cx = Math.floor(x / TILE_SIZE);
  const cy = Math.floor(y / TILE_SIZE);
  return cx >= rect[0] && cx <= rect[2] && cy >= rect[1] && cy <= rect[3];
}

/*
 * Выход с банкой (событие `exit`, ядро взято): всё, что решается «за
 * прохождение» целиком.
 */
function vykhod(t, world, ctx) {
  if (!world.operation || !world.operation.coreTaken) return;
  if (!t.zametil) ctx.vydat('ACH_QUIET_AS_MOUSE');
  if (!t.koldoval) ctx.vydat('ACH_NO_MAGIC');
  if (!t.nasilie) ctx.vydat('ACH_PACIFIST');
  const pamyat = (world.level && world.level.pamyat) || { puti: [] };
  if (GLAVNYE.every((p) => pamyat.puti.includes(p))) ctx.vydat('ACH_VILLAGE_REMEMBERS');
  const put = world.derevnyaSled && world.derevnyaSled.put;
  const puti = new Set(pamyat.puti);
  if (GLAVNYE.includes(put)) puti.add(put);
  if (GLAVNYE.every((p) => puti.has(p))) ctx.vydat('ACH_THREE_ROADS');
}

/* Одно событие мира. batch — все события кадра (для связок «в одном кадре»). */
export function uchestSobytie(t, world, e, batch, ctx) {
  const { vydat, zhizn } = ctx;
  const r = reakciya(e);
  if (r) {
    t.reakcii.add(r);
    if (t.reakcii.size >= 10) vydat('ACH_CHEMIST');
  }
  if (OGON.has(e.type) || (e.type === 'ignite' && !e.player) || (e.type === 'maslo' && e.ogon)) vydat('ACH_FIRST_SPARK');

  if (ZAMETIL.has(e.type)) t.zametil += 1;
  if (e.type === 'daemon') t.koldoval += 1;
  if (NASILIE.has(e.type) || (e.type === 'staff' && e.hit)) t.nasilie += 1;

  switch (e.type) {
    case 'kill':
      /* Ток по воде: убитый цепью — мокрый (иначе цепь его не взяла бы). */
      if (e.cause === 'chain') vydat('ACH_WET_WORK');
      if (e.cause === 'obryv' && world.time - t.veterAt <= 5) vydat('ACH_WIND_OF_CHANGE');
      break;
    case 'gust':
      t.veterAt = world.time;
      break;
    case 'power':
      if (e.on === false) vydat('ACH_BLACKOUT');
      break;
    case 'doused':
      /* Ведро: лужа выплеснута в этом же кадре и под ней что-то горело. */
      if (e.fire > 0 && batch.some((b) => b.type === 'nosha' && b.what === 'vylil')) vydat('ACH_FIREFIGHTER');
      break;
    case 'maslo':
      if (e.ogon && vKletkah(SKLAD_MASLA, e.x, e.y)) vydat('ACH_MIRACLE');
      break;
    case 'obekt-udar':
      if (e.vid === 'bochka' && (e.cherty || []).includes('gust')) t.bochkaVeterAt = world.time;
      break;
    case 'obekt-podzhog':
    case 'vspyhnul': {
      const seno = e.type === 'vspyhnul' ? e.vid === 'seno'
        : e.vid === 'svecha' && world.level.tiles[e.tile] === TILE.HAY;
      if (seno && world.time - t.bochkaVeterAt <= 8) vydat('ACH_FATE_CANDLE');
      break;
    }
    case 'razbito':
      if (e.vid === 'banka') vydat('ACH_JAR_SMASHED');
      break;
    case 'banki':
      if (e.razbito >= 5) vydat('ACH_JAR_BREAKER');
      break;
    case 'ring-rewind':
      t.otkaty += 1;
      if (Math.max(t.otkaty, e.n || 0) >= 10) vydat('ACH_RECALCULATION');
      break;
    case 'staff':
      /* Посохом сбит страж — серия растёт; промах или житель — серия с нуля. */
      if (e.hit === 'guard') {
        t.posohSeriya += 1;
        if (t.posohSeriya >= 3) vydat('ACH_DISCONNECTED');
      } else t.posohSeriya = 0;
      break;
    case 'speech':
      if (e.why === 'staff') t.posohSlyshal.push(world.time);
      break;
    case 'upal':
      if (e.kto === 'igrok') vydat('ACH_LEAP_OF_FAITH');
      break;
    case 'plashch':
      if (e.what === 'vzyal') vydat('ACH_WET_CLOAKS');
      break;
    case 'moat':
      if (e.kind === 'ice') t.ledSdelal = true;
      else if (e.kind === 'thaw' && !e.raskol && t.ledSdelal) vydat('ACH_ICE_AND_FIRE');
      break;
    case 'nosha':
      if (e.what === 'tresnula' && e.vid === 'kolba') t.kolbaTresnula = true;
      break;
    case 'quest':
      if (e.state !== 'sdelano') break;
      if (GILDIYA[e.id] && !zhizn.gildii.includes(GILDIYA[e.id])) {
        zhizn.gildii.push(GILDIYA[e.id]);
        ctx.izmeneno();
      }
      if (zhizn.gildii.includes('shepty') && zhizn.gildii.includes('montery')) vydat('ACH_OWN_AMONG_OWN');
      if (e.id === ZAD_EVGENIYA && !t.kolbaTresnula) vydat('ACH_FRAGILE_WORK');
      if (e.id === ZAD_DASHI) vydat('ACH_COURIER');
      break;
    case 'talk-open':
      if (ID_DRUZEY.includes(e.id) && !zhizn.govoril.includes(e.id)) {
        zhizn.govoril.push(e.id);
        ctx.izmeneno();
      }
      if (ID_DRUZEY.every((id) => zhizn.govoril.includes(id))) vydat('ACH_FRIENDSHIP');
      break;
    case 'exit':
      vykhod(t, world, ctx);
      break;
    default:
  }
}

