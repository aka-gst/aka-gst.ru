/*
 * КВЕСТЫ — ПОСЛЕДСТВИЯ ИСХОДА И ПРОВАЛА (вынесено из src/kvesty/dvizhok.js
 * 27.10: предел 500 строк, tests/importy.mjs). Мир (mir), улики в книжку
 * (uliki; провал — «не сбудется»), реакции жителей (reakcii), строка
 * рассказчику (ключ STROKI или kv.r.* с текстом), подсказка жителя или
 * рассказчика, флаги исхода и провала. Состояния своего нет — только мир.
 */

import { TILE_SIZE } from '../level.js';
import { speak } from '../vospriyatie/tolchok.js';
import { uznat } from '../zhiteli/obraz.js';
import { hasSight } from '../world.js';
import { callGuard, nearestGuardTo } from '../zhiteli/mir.js';
import { proverit, geroi, preduprediOdinRaz } from './usloviya.js';
import { tekstStroki } from './stroki.js';
import { zapisatZnanie, zapisatUliku } from './knizhka.js';
import { postavitFlag } from '../pamyat/reestr.js';

const T = TILE_SIZE;
const VIDIT = 9 * T;

/* Флаги исхода и провала: по ним другие квесты и разговоры знают, чем кончилось. */
export const flagIskhoda = (id, isxod) => `kv:${id}/${isxod}`;
export const flagProvala = (id) => `kv:${id}/proval`;

/* Провал: улики всех исходов квеста (и самого провала) — «не сбудется». */
export function nesbudetsya(world, kv, p) {
  const vse = [...(p.uliki || []), ...(kv.ishody || []).flatMap((i) => i.uliki || [])];
  const bylo = new Set();
  for (const u of vse) {
    if (!u || bylo.has(u.id)) continue;
    bylo.add(u.id);
    zapisatUliku(world, u, { kvest: kv.id, proval: p.pochemu || 'proval' }, 'ne-sbudetsya');
  }
}

/* =========================================================
   ПОСЛЕДСТВИЯ: мир, реакции, рассказчик
   ========================================================= */

export function posledstviya(world, kv, isxod, k) {
  for (const m of isxod.mir || []) {
    if (m.flag) postavitFlag(world, m.flag);
    if (m.znanie) zapisatZnanie(world, m.znanie, { kvest: kv.id, isxod: isxod.id });
  }
  for (const u of isxod.uliki || []) zapisatUliku(world, u, { kvest: kv.id, isxod: isxod.id }, 'est');
  for (const r of isxod.reakcii || []) reakciya(world, kv, r, k);
  if (isxod.rasskazchik) rasskazchikSkazhet(world, kv, isxod.rasskazchik);
}

/* Строка рассказчику. Ключ рассказчика (STROKI) — как есть; новая строка
   квеста kv.r.* — с текстом (src/rasskazchik/yadro.js говорит её сам). */
export function rasskazchikSkazhet(world, kv, klyuch) {
  const e = { type: 'kvest-rasskazchik', kvest: kv.id, klyuch };
  if (String(klyuch).startsWith('kv.')) {
    e.tekst = tekstStroki(klyuch, world.level);
    if (!e.tekst) { preduprediOdinRaz(`stroka:${klyuch}`, `квест ${kv.id}: строки рассказчика «${klyuch}» нет`); return; }
  }
  world.events.push(e);
}

/* Кому реакция: dayot, videli, gildiya, slukh (= даритель узнал — дальше
   слух идёт сам, src/zhiteli/obraz.js). */
export function adresaty(world, kv, kto) {
  const zhivye = (world.civilians || []).filter((c) => c.resident && c.alive && !(c.downed > 0));
  if (kto === 'dayot' || kto === 'slukh') return zhivye.filter((c) => c.resident.id === kv.dayot);
  if (kto === 'videli') {
    return zhivye.filter((c) => geroi(world).some((g) => Math.hypot(c.x - g.x, c.y - g.y) <= VIDIT && hasSight(world, c.x, c.y, g.x, g.y)));
  }
  if (kto === 'gildiya' || kto === 'shepty' || kto === 'montery') {
    const g = kto === 'gildiya' ? kv.gildiya : kto;
    return g ? zhivye.filter((c) => c.resident.gildiya === g) : [];
  }
  if (typeof kto === 'string' && kto.startsWith('zh:')) return zhivye.filter((c) => c.resident.id === kto);
  preduprediOdinRaz(`kto:${kv.id}:${kto}`, `квест ${kv.id}: адресата реакции «${kto}» нет`);
  return [];
}

export const REAKCII_KVESTA = ['replika', 'obraz', 'otkhod', 'pozvat-strazhu', 'podskazka'];

function reakciya(world, kv, r, k) {
  if (r.esli && !proverit(r.esli, k)) return;
  if (!REAKCII_KVESTA.includes(r.to)) {
    preduprediOdinRaz(`to:${kv.id}:${r.to}`, `квест ${kv.id}: реакции «${r.to}» движок не знает — не сделана`);
    return;
  }
  for (const civ of adresaty(world, kv, r.kto)) {
    if (r.to === 'replika') {
      const tekst = tekstStroki(r.stroka, world.level);
      if (tekst) speak(world, civ, tekst, 'resident', 'kvest');
      else preduprediOdinRaz(`stroka:${r.stroka}`, `квест ${kv.id}: строки «${r.stroka}» нет`);
    } else if (r.to === 'obraz') {
      if (world.obraz) uznat(world, civ, r.cherta, 'videl', 1, world.time);
    } else if (r.to === 'otkhod') {
      civ.obrazOtkhod = world.time + (r.sek || 8);
    } else if (r.to === 'pozvat-strazhu') {
      /* Стражу — к ближайшему к жителю герою (отряд: не только world.player). */
      const g = nearestGuardTo(world, civ);
      const geroy = geroi(world).slice().sort((a, b) => Math.hypot(a.x - civ.x, a.y - civ.y) - Math.hypot(b.x - civ.x, b.y - civ.y))[0];
      if (g && geroy) callGuard(world, g, { x: geroy.x, y: geroy.y }, 'kvest');
    } else if (r.to === 'podskazka') {
      skazatPodskazku(world, kv, { kto: r.kto, stroka: r.stroka }, civ);
    }
  }
}

export function skazatPodskazku(world, kv, p, civ) {
  world.events.push({ type: 'kvest-podskazka', kvest: kv.id, kto: p.kto || 'dayot', stroka: p.stroka });
  if (p.kto === 'rasskazchik') { rasskazchikSkazhet(world, kv, p.stroka); return; }
  const tekst = tekstStroki(p.stroka, world.level);
  if (civ && tekst) speak(world, civ, tekst, 'resident', 'kvest');
  else if (!tekst) preduprediOdinRaz(`stroka:${p.stroka}`, `квест ${kv.id}: строки подсказки «${p.stroka}» нет`);
}
