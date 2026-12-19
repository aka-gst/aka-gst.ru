/*
 * ЗНАКОМЫЕ ФРАЗЫ — «ЗНАЮ, НО НЕ ПОМНЮ ОТКУДА» (этап 15, 27.10; канон —
 * docs/MIR.md «Герой — ещё и попаданец»; фразы — znakomye-stroki.js).
 *
 * Фраза из чужой памяти прозвучала в мире — герой её узнаёт:
 *   1. одна строка узнавания над головой (черновик, OTVETY);
 *   2. запись в записную книжку как знакомая фраза — знание
 *      `fraza.<id>` в мешке «навсегда» (src/kvesty/knizhka.js →
 *      src/pamyat/navsegda.js): переживает прохождения, стирает только
 *      «НОВАЯ ИГРА С НУЛЯ»;
 *   3. навык НАЧИТАННОСТЬ +ZNAKOMYE_CHISLA.zaFrazu (src/navyki/model.js);
 *      на пороге (porog) — строка «это книги» и знание
 *      ZNANIE_POROGA: его ждёт квест Лавки прошлого
 *      (src/kvesty/lavka-proshlogo.js, условие { znanie }).
 * Одна фраза — одно узнавание за мир. Знал её с прошлого прохождения —
 * событие есть (novaya: false), строки и роста нет: он её уже узнал.
 *
 * Откуда слышит (всё — по ТЕКСТУ, буква в букву, без пробельной разницы):
 *   разговор   строка жителя на экране разговора (talkNow);
 *   над местом любая строка world.marks, кроме реплик самого героя;
 *   надписи    level.znakomye.nadpisi — стоишь рядом, читаешь страницами
 *              (длинная фраза — куски подряд по STRANICA_DLINA);
 *   событие    { type: 'chuzhaya-fraza', tekst } — для мест, что пишут
 *              текст своим способом (доска объявлений соседа и т.п.);
 *   снаружи    uslyshat(world, tekst) — рассказчик и голоса навыков
 *              (src/rasskazchik/golosa-podklyuchenie.js): их нет в мире.
 *
 * Мир, без DOM: экран читает world.marks и события. Шаг зовётся из
 * src/mir/shag.js после навыков; только на этаже деревни.
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: ZNAKOMYE_CHISLA.on = false — не узнаёт ничего;
 * tests/znakomye.mjs обязан покраснеть.
 */

import { TILE_SIZE } from '../level.js';
import { vkl } from '../navyki/model.js';
import { nauchit } from '../navyki/rost.js';
import { zapisatZnanie, znaetLi } from '../kvesty/knizhka.js';
import { talkNow } from '../zhiteli/mir.js';
import { vseZnakomye, OTVETY, POROG_STROKA, tekstOtveta, stranicy } from './znakomye-stroki.js';

const T = TILE_SIZE;
export const ZNAKOMYE_CHISLA = { on: true, zaFrazu: 8, porog: 20, R: 1.6, stranicaSek: 4.5, otvetSek: 3, porogCherez: 3.2 };
export const ZNANIE_POROGA = 'knigi-iz-proshlogo';
export const znanieFrazy = (id) => `fraza.${id}`;

const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
/* Лениво, при первом вопросе (кольцо импортов — znakomye-stroki.js). */
let poTekstu = null;
/* Какая знакомая фраза в этом тексте (id) или null. */
export function kakayaFraza(tekst) {
  if (!poTekstu) poTekstu = new Map(Object.entries(vseZnakomye()).map(([id, t]) => [norm(t), id]));
  return poTekstu.get(norm(tekst)) || null;
}

function sost(world) {
  if (!world.znakomye) world.znakomye = { uslyshano: {}, nadpisi: {}, n: 0, porogT: null };
  return world.znakomye;
}

function nadGolovoy(world, text) {
  const p = world.player;
  if (!p || !world.marks || !text) return;
  const life = ZNAKOMYE_CHISLA.otvetSek;
  world.marks.push({ x: p.x, y: p.y - 22, text, big: false, life, max: life, geroy: true, znak: true });
}

/* Узнать фразу по id. true — узнавание случилось сейчас. */
export function uznat(world, id, otkuda = null) {
  if (!ZNAKOMYE_CHISLA.on || !world || !world.level || !world.level.derevnya) return false;
  if (!vseZnakomye()[id]) { console.warn(`знакомые фразы: нет фразы «${id}»`); return false; }
  const z = sost(world);
  if (z.uslyshano[id]) return false;
  z.uslyshano[id] = true;
  const novaya = !znaetLi(world, znanieFrazy(id));
  world.events.push({ type: 'znakomaya-fraza', id, otkuda, novaya });
  if (!novaya) return true;
  zapisatZnanie(world, znanieFrazy(id), 'znakomaya-fraza');
  nadGolovoy(world, tekstOtveta(OTVETY[z.n % OTVETY.length]));
  z.n += 1;
  if (vkl(world)) {
    nauchit(world, 'nachitannost', ZNAKOMYE_CHISLA.zaFrazu);
    if (world.navyki.zn.nachitannost >= ZNAKOMYE_CHISLA.porog && !znaetLi(world, ZNANIE_POROGA)) {
      zapisatZnanie(world, ZNANIE_POROGA, 'nachitannost');
      world.events.push({ type: 'nachitannost-porog' });
      z.porogT = ZNAKOMYE_CHISLA.porogCherez;
    }
  }
  return true;
}

/* Услышал текст (снаружи мира: рассказчик, голос навыка). */
export function uslyshat(world, tekst, otkuda = null) {
  const id = kakayaFraza(tekst);
  return id ? uznat(world, id, otkuda) : false;
}

/* Надписи: рядом — строка над местом, страница за страницей. */
function nadpisi(world, z, dt) {
  const spisok = (world.level.znakomye && world.level.znakomye.nadpisi) || [];
  const p = world.player;
  if (!p || !world.marks) return;
  for (const n of spisok) {
    const s = z.nadpisi[n.id] || (z.nadpisi[n.id] = { ryadom: false, i: 0, t: 0 });
    const cx = (n.at[0] + 0.5) * T;
    const cy = (n.at[1] + 0.5) * T;
    const blizko = p.alive !== false && Math.hypot(p.x - cx, p.y - cy) <= (n.r || ZNAKOMYE_CHISLA.R) * T;
    if (!blizko) { s.ryadom = false; continue; }
    const str = stranicy(vseZnakomye()[n.fraza]);
    let pokazat = false;
    if (!s.ryadom) {
      s.ryadom = true; s.i = 0; s.t = 0; pokazat = true;
    } else {
      s.t += dt;
      if (s.t >= ZNAKOMYE_CHISLA.stranicaSek) { s.t = 0; s.i = (s.i + 1) % str.length; pokazat = true; }
    }
    if (!pokazat) continue;
    const life = ZNAKOMYE_CHISLA.stranicaSek;
    world.marks.push({ x: cx, y: cy - 20, text: str[s.i].trim(), big: false, life, max: life, zapiska: true, znak: true, nadpis: n.id });
    world.events.push({ type: 'nadpis', id: n.id, stranica: s.i, iz: str.length });
    if (s.i === 0) uznat(world, n.fraza, 'nadpis');
  }
}

export function shagZnakomyh(world, dt) {
  if (!ZNAKOMYE_CHISLA.on || !world.level || !world.level.derevnya) return;
  const z = sost(world);
  const v = world.zhiteli && world.zhiteli.talk ? talkNow(world) : null;
  if (v && v.line) uslyshat(world, v.line, 'zhitel');
  for (const m of world.marks || []) {
    if (m.znak || m.geroy || !m.text) continue;
    m.znak = true;
    uslyshat(world, m.text, 'nad-mestom');
  }
  for (const e of world.events) if (e.type === 'chuzhaya-fraza' && e.tekst) uslyshat(world, e.tekst, e.otkuda || 'mir');
  nadpisi(world, z, dt);
  if (z.porogT !== null) {
    z.porogT -= dt;
    if (z.porogT <= 0) { z.porogT = null; nadGolovoy(world, tekstOtveta(POROG_STROKA)); }
  }
}
