/*
 * ПРОШЛЫЕ «Я» — ЖИТЕЛИ ГОВОРЯТ О ПРОШЛОМ (этап 14, 27.10; решение Сергея
 * 27.10, docs/SYUZHET.md §10 п.3: реплики жителей на прошлое — да, со 2-го
 * прохождения; на 1-м по-прежнему ничего не объясняется,
 * src/derevnya2/proshloe.js).
 *
 * Со 2-го прохождения житель, к которому герой подошёл (ближе BLIZKO
 * клеток, на виду), говорит пузырём о прошлом — не больше RAZ раз за
 * прохождение, не чаще KD с. О чём — по темам уровня (level.proshloeTemy,
 * src/derevnya2/prohody.js из записей прошлых прохождений и выбора
 * банки): сарай, кража, кому отдана банка, легенда о каре, дежавю.
 * Темы по кругу, у каждой — свои строки по кругу.
 *
 * Строки — черновик сессии, кроме помеченных: фраза из выбранных Сергеем
 * 27.10 (kandidaty.json, vybor: vybrano) — побуквенно, без автора. Все — в
 * списке на озвучку docs/OZVUCHIT-PROSHLOE.md (tests/prizrak.mjs сверяет).
 * Пузырь без голоса, как у образа игрока (src/zhiteli/obraz.js); с ним не
 * перебивают друг друга — общий obrazKd жителя.
 *
 * Поломка для проверки: LEGENDA.on = false — жители о прошлом молчат.
 */

import { TILE_SIZE } from '../level.js';
import { hasSight } from '../mir/telo.js';
import { speak } from '../vospriyatie/tolchok.js';

export const LEGENDA = { on: true };
export const CHISLA_LEGENDY = { BLIZKO: 3.5, RAZ: 2, KD: 25, OBRAZ_KD: 10 };

export const SLOVA_PROSHLOGO = {
  saray: [
    'Сарай у Шептунов опять стоит. Каждый раз стоит, пока вы не придёте',
    'Мы его к утру отстроили. Мы всегда отстраиваем к утру',
  ],
  krazha: [
    'Спасибо, господи, что взял деньгами', // фраза из выбранных Сергеем 27.10
    'В прошлый раз у меня тоже ничего не пропало. Почти ничего',
  ],
  legenda: [
    'Тот, из легенд. Говорят, приходит — и всё горит',
    'Бабка говорила: придёт кара с посохом. Вы не кара?',
  ],
  dezhavyu: [
    'Мы с вами уже говорили. Вы тогда тоже молчали',
    'Странно. Эту минуту я помню, а она ещё не наступила',
  ],
  'banka-gildii': ['Банку, говорят, гильдиям отдали. Делят до сих пор'],
  'banka-sbyt': ['Сбыт банку получил назад. И нам за неё выставил'],
  'banka-sebe': ['Говорят, вы банку себе оставили. Хорошо спится?'],
};
export const vseSlovaProshlogo = () => Object.values(SLOVA_PROSHLOGO).flat();

const zanyat = (world, civ) => Boolean((civ.witness && (civ.witness.state === 'run' || civ.witness.state === 'talk'))
  || civ.errand || (civ.reakciya && civ.reakciya.faza === 'trevoga')
  || (world.zhiteli && world.zhiteli.talk && civ.resident && world.zhiteli.talk.with === civ.resident.id));

/* Шаг (src/derevnya2/prizrak.js, shagProshlogo): только прохождение ≥ 2. */
export function shagLegendy(world, dt) {
  const temy = world.level.proshloeTemy;
  if (!LEGENDA.on || !temy || !temy.length || (world.level.prohod || 1) < 2 || dt <= 0) return;
  const L = world.legenda || (world.legenda = { zhdat: 0, schet: 0, zh: {} });
  L.zhdat -= dt;
  if (L.zhdat > 0) return;
  L.zhdat = 0.25;
  const p = world.player;
  if (!p || !p.alive) return;
  const K = CHISLA_LEGENDY;
  const t = world.time;
  for (const civ of world.civilians) {
    if (!civ.alive || civ.downed > 0 || !civ.resident || zanyat(world, civ)) continue;
    const id = civ.resident.id;
    const z = L.zh[id] || { raz: 0, kd: -1e9 };
    if (z.raz >= K.RAZ || z.kd > t || (civ.obrazKd || 0) > t) continue;
    if (Math.hypot(civ.x - p.x, civ.y - p.y) > K.BLIZKO * TILE_SIZE) continue;
    if (!hasSight(world, civ.x, civ.y, p.x, p.y)) continue;
    const tema = temy[L.schet % temy.length];
    const slova = SLOVA_PROSHLOGO[tema] || SLOVA_PROSHLOGO.dezhavyu;
    const tekst = slova[Math.floor(L.schet / temy.length) % slova.length];
    L.schet += 1;
    z.raz += 1;
    z.kd = t + K.KD;
    L.zh[id] = z;
    civ.obrazKd = t + K.OBRAZ_KD;
    speak(world, civ, tekst, 'resident', 'proshloe');
    world.events.push({ type: 'legenda', tema, id, tekst, x: civ.x, y: civ.y });
    return;
  }
}
