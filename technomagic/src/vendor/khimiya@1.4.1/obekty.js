/*
 * ХИМИЯ МИРА — вещи (объекты физики) под воздействием (v1.1.0; решения из
 * technomagic src/obekty/vzaimodeystvie.js — мир приходит интерфейсом,
 * src/mir.js). Импульс, скорость, верхушка — исполняет игра (mir.tolknut,
 * tolknutVerh, podbrosit): здесь только, что воздействие сделает с вещью.
 *
 *   ветер (gust)    — импульс от источника; лёгкое (сено) — разносит;
 *   камень (crush)  — импульс и урон целости; целость кончилась — сломан;
 *   огонь (burn)    — тепло в объект; дошло до порога материала — горит
 *                     (или вскрылся: бочку, взятую огнём, тушит её вода);
 *   вода            — мокрый не греется, пока не высохнет; свеча гаснет;
 *   ток (shock)     — рвёт то, что его ведёт (бочка с водой).
 *
 * Вещь — объект игры с полями id, vid, x, y, zhiv, opora, predmet,
 * slabosti, khim (запись sostoyaniya.js), ogon, svetit. Что сломалось,
 * решает химия предмета (chtoOstayotsya) и обработчик последствия
 * (posledstviya.js) — те же, что у клетки. Своих веток здесь нет.
 */

import { chtoOstayotsya } from './pravila-slabosti.js';
import {
  nagret as nagretPravilom, stoitGorya, sgoretSrazu,
} from './pravila-ogon.js';
import { smochit, zaryadit } from './pravila-sreda.js';
import { FLARE, WET_TIME } from './pole.js';
import { kletkaPod } from './mir.js';
import { POSLEDSTVIYA } from './posledstviya.js';

/* Импульсы (масса × скорость): ветер разгоняет бочку до ~300 точек/с. */
export const VETER_J = 12000;
export const KAMEN_J = 9000;
export const PULYA_J = 1500;
/* Скорость, которую порыв даёт верхушке стоящего на ударенном. */
export const VETER_VERH = 40;
/* Влага уходит в пар раньше, чем тепло в дерево. */
const SUSHKA = 1;

/*
 * Разбить вещь её химией. Вид последствия — chtoOstayotsya, обработчик —
 * POSLEDSTVIYA, как у клетки. Вид без обработчика — наша ошибка в данных,
 * и она падает, а не тихо стирает вещь (п.7р).
 */
export function razbit(mir, o, substance, toplivo = null) {
  if (!o.zhiv || !o.predmet) return false;
  const vid = chtoOstayotsya(o.predmet, substance.traits);
  const posledstvie = POSLEDSTVIYA[vid];
  if (!posledstvie) throw new Error(`объекты: у ${o.vid} последствие «${vid}», а обработчика нет`);
  o.zhiv = false;
  mir.sobytie({ type: 'obekt-razbilsya', id: o.id, vid: o.vid, x: o.x, y: o.y, posledstvie: vid });
  if (vid === 'plamya') mir.sobytie({ type: 'obekt-zagorelsya', id: o.id, vid: o.vid, x: o.x, y: o.y });
  posledstvie({
    mir, at: kletkaPod(mir, o.x, o.y), x: o.x, y: o.y, tile: null, substance, predmet: o.predmet,
    /* Сколько догорит пламя на полу — топливо предмета (химия, шаг 2). */
    toplivo: toplivo === null ? o.khim.toplivo : toplivo,
  });
  return true;
}

/*
 * Согреть — правилами химии предмета (pravila-ogon.js), теми же, что у
 * клетки: мокрое шипит и сохнет, тепло копится до порога материала,
 * тонкое горючее рушится пламенем на топливо своих секунд, массивное
 * загорается стоя (горит дальше в шаге вещей у игры). Вещь без предмета
 * (свеча) тепло только зажигает снова (если высохла) — если у её вида
 * есть огонёк (mir.ogonyok).
 */
export function nagret(mir, o, skolko) {
  if (!o.zhiv) return;
  if (!o.predmet) {
    if (o.khim.vlaga > 0) { o.khim.vlaga = Math.max(0, o.khim.vlaga - skolko * SUSHKA); return; }
    if (mir.ogonyok(o) && !o.ogon) {
      o.ogon = true;
      o.svetit = true;
      mir.sobytie({ type: 'obekt-zazhzhen', id: o.id, vid: o.vid, x: o.x, y: o.y });
    }
    return;
  }
  const chto = nagretPravilom(o.khim, skolko);
  if (chto !== 'vspyhnul') return;
  if (stoitGorya(o.predmet.material)) {
    mir.sobytie({ type: 'vspyhnul', id: o.id, vid: o.vid, x: o.x, y: o.y });
    return;
  }
  razbit(mir, o, FLARE, sgoretSrazu(o.khim));
}

/* Намочить вещь. Правило воды — общее (pravila-sreda.js, smochit):
   мокрый, горевший гаснет. Свеча гаснет своим флагом — у неё огонь не
   химия, а фитиль. */
export function namochit(mir, o) {
  if (smochit(o.khim, WET_TIME)) mir.sobytie({ type: 'potushen', id: o.id, vid: o.vid, x: o.x, y: o.y });
  if (o.ogon) {
    o.ogon = false;
    o.svetit = false;
    mir.sobytie({ type: 'obekt-pogas', id: o.id, vid: o.vid, x: o.x, y: o.y });
  }
}

/* Вещество попало в вещь; (nx, ny) — куда летело. Без вещества — пуля. */
export function deystvie(mir, o, substance, nx, ny) {
  const t = substance ? substance.traits : {};
  mir.sobytie({
    type: 'obekt-udar', id: o.id, vid: o.vid, x: o.x, y: o.y,
    cherty: Object.keys(t).filter((k) => k !== 'reach' && k !== 'speed'),
  });
  if (!substance) { mir.tolknut(o, nx, ny, PULYA_J); return; }
  if (t.gust) {
    mir.tolknut(o, nx, ny, VETER_J);
    /* Порыв, выбивший бочку, задевает и свечу на ней — верхушку, по ветру:
       без этого настоящая физика роняет её назад, к стрелку (опору выдернули
       из-под низа, верх отстал), — то есть на пол, где солому уже разнёс
       сам этот порыв. Свечу «сдувает вслед за бочкой». */
    for (const s of mir.veshchi()) {
      if (s.zhiv && s.opora === o.id) mir.tolknutVerh(s, nx, ny, VETER_VERH);
    }
    if (o.slabosti.includes('gust')) razbit(mir, o, substance);
  }
  if (t.pull) mir.tolknut(o, -nx, -ny, VETER_J * 0.6);
  if (t.crush && o.zhiv) {
    mir.tolknut(o, nx, ny, KAMEN_J);
    o.khim.celost -= t.crush;
    if (o.khim.celost <= 0 && o.slabosti.includes('crush')) razbit(mir, o, substance);
  }
  if (t.launch && o.zhiv && o.opora !== null) mir.podbrosit(o, 320);
  /* Мороз рвёт сосуд с водой (pravila-slabosti.js, freeze) — как клетку. */
  if (t.freeze && o.zhiv && o.slabosti.includes('freeze')) razbit(mir, o, substance);
  if (!o.zhiv) return;
  if (t.wet || t.douse || t.mire || t.freeze) namochit(mir, o);
  else if (t.burn) nagret(mir, o, 1);
  if (t.shock && o.zhiv) zaryadit(o.khim, t);
  if (t.shock && o.zhiv && o.slabosti.includes('shock')) razbit(mir, o, substance);
}
