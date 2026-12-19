/*
 * ФОНАРИ МОНТЁРОВ ПОД ТОКОМ (27.10, этап 7 — вор; docs/KVESTY-KAK-DELAT.md §5б.2,
 * узор 10 «Свет»). Решение Сергея: вор крадёт ток у фонаря — темно, стража
 * хуже видит.
 *
 * Деревня v2 живёт без света (src/vospriyatie/svet.js: «этаж без ламп света
 * не получает вовсе», все видны целиком). Фонарь Монтёров — местный свет:
 * у него ЗОНА (прямоугольник клеток), которую видно, только пока он горит.
 * Погас — зона тёмная (FONARI.temno), и стража видит в ней по правилу МГС
 * (src/vendor/stels-ii@1.0.0/vision.js: sightReach, feelReach от
 * освещённости): 7,2 клетки на свету → около 1,6 в темноте. Вне зон всё
 * как было: освещённость 1, ни одного бита старого поведения.
 *
 *   ДАННЫЕ   level.fonariToka: [{ id, at: [x, y], zona: [x0, y0, x1, y1] }].
 *   МИР      world.fonari — только данные (кольцо и сохранения копируют их
 *            как есть): { id, x, y, cell, zona, vkl, kak }.
 *   СВЕТ     точку в зоне погасшего фонаря освещает огонь: в руке героя
 *            (стихия или украденный огонь, src/mir/ruka.js) и горящий пол
 *            или вещь ближе FONARI.ogonR — тогда FONARI.ogon.
 *   СТИХИИ   через ту же дверь, что лампы «Башни» (svet.js, lampsTouched):
 *            молния — разбит (звон стекла, громко); вода, пар, мороз —
 *            погашен (тихо, но мокро); огонь фонарь Монтёров не зажигает —
 *            он на токе. Вернуть свет — отдать ему украденный ток.
 *   ВОР      втянуть ток (src/vor/karman.js) — погас тихо, событие
 *            { type: 'fonar', kak: 'ukraden' }.
 *
 * Экран: слово «В ТЕНИ · ВИДЯТ С N КЛ» в зоне — тот же прибор, что в
 * «Башне» (src/vidimost.js, lightLevel). Картинку 3D-вида фонарь пока не
 * меняет — это записано в отчёте этапа как несделанное.
 *
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: FONARI.on = false — зон нет, погасший фонарь ничего
 * не меняет; tests/vor-krazha.mjs («стража слепнет») обязан покраснеть.
 */

import { TILE_SIZE } from '../level.js';
import { GROUND } from '../field.js';
import { ogonVRuke, RUKA } from '../mir/ruka.js';
/* Часы деревни (этап 18): вечером и ночью «вне зон» темнее (src/chasy.js). */
import { svetSutok, chasyVkl } from '../chasy.js';

const T = TILE_SIZE;

export const FONARI = { on: true, temno: 0.08, ogon: 0.9, ogonR: 2.5 * T, shumStekla: 300 };

/* Фонари мира: строятся из уровня один раз, лениво. */
export function fonariMira(world) {
  if (!world) return [];
  if (world.fonari) return world.fonari;
  const spisok = (world.level && world.level.fonariToka) || [];
  if (!spisok.length) return [];
  world.fonari = spisok.map((f) => ({
    id: f.id, x: (f.at[0] + 0.5) * T, y: (f.at[1] + 0.5) * T, cell: f.at[1] * world.w + f.at[0],
    zona: f.zona.slice(), vkl: true, kak: null,
  }));
  return world.fonari;
}

/* Горит ли фонарь id: true/false, null — такого нет. */
export function fonarGorit(world, id) {
  const f = fonariMira(world).find((q) => q.id === id);
  return f ? Boolean(f.vkl) : null;
}

const vZone = (z, x, y) => {
  const cx = Math.floor(x / T);
  const cy = Math.floor(y / T);
  return cx >= z[0] && cx <= z[2] && cy >= z[1] && cy <= z[3];
};

/* Огонь рядом с точкой: в руке героя, горящий пол, горящая вещь. */
function ogonRyadom(world, x, y) {
  const r = FONARI.ogonR;
  const p = world.player;
  if (p && RUKA.svet && ogonVRuke(p) && Math.hypot(p.x - x, p.y - y) <= r) return true;
  for (const o of world.obekty || []) if (o.zhiv && (o.ogon || (o.khim && o.khim.gorit)) && Math.hypot(o.x - x, o.y - y) <= r) return true;
  const k = Math.ceil(r / T);
  const cx = Math.floor(x / T);
  const cy = Math.floor(y / T);
  for (let ty = cy - k; ty <= cy + k; ty += 1) {
    for (let tx = cx - k; tx <= cx + k; tx += 1) {
      if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) continue;
      const i = ty * world.w + tx;
      if (world.ground[i] !== GROUND.FIRE && !(world.khim && world.khim.gorit && world.khim.gorit[i])) continue;
      if (Math.hypot((tx + 0.5) * T - x, (ty + 0.5) * T - y) <= r) return true;
    }
  }
  return false;
}

/*
 * Освещённость точки от фонарей: число или null — точка ни в одной зоне.
 * Зона горящего фонаря — 1 (свет), погасшего — темно, если рядом нет огня.
 */
export function litZony(world, x, y) {
  if (!FONARI.on) return null;
  let lit = null;
  for (const f of fonariMira(world)) {
    if (!vZone(f.zona, x, y)) continue;
    const v = f.vkl ? 1 : (ogonRyadom(world, x, y) ? FONARI.ogon : FONARI.temno);
    lit = lit === null ? v : Math.max(lit, v);
  }
  return lit;
}

/*
 * Освещённость для этажа без света «Башни»: свет суток (src/chasy.js — днём
 * и без часов 1, как было) везде, кроме зон фонарей. Вечером и ночью вне зон
 * светит огонь рядом (в руке, на полу, на вещи) — как в погасшей зоне: факел
 * ночью выдаёт того, кто его несёт. Горящий фонарь и ночью светит своей зоне.
 */
export const osveshchennost = (world, x, y) => {
  const v = litZony(world, x, y);
  if (v !== null) return v;
  const fon = svetSutok(world);
  if (fon >= 1) return 1;
  return ogonRyadom(world, x, y) ? Math.max(fon, FONARI.ogon) : fon;
};

/* Нужен ли кадру свет героя: есть фонари или идут часы суток. */
export const svetNuzhen = (world) => fonariMira(world).length > 0 || chasyVkl(world);

/* Зона фонаря id, в которой стоит точка, или null (для прибора на экране). */
export function zonaFonarya(world, x, y) {
  if (!FONARI.on) return null;
  return fonariMira(world).find((f) => vZone(f.zona, x, y)) || null;
}

/* Кадр света (svet.js, updateLighting на этаже без ламп): герою — освещённость. */
export function svetFonarey(world) {
  if (!svetNuzhen(world) || !world.player) return;
  world.player.lit = osveshchennost(world, world.player.x, world.player.y);
}

function pogasit(world, f, kak) {
  f.vkl = false;
  f.kak = kak;
  world.events.push({ type: 'fonar', id: f.id, kak, x: f.x, y: f.y });
}

/* Вор втянул ток (karman.js). */
export function ukrastTok(world, f) {
  if (!f || !f.vkl) return false;
  pogasit(world, f, 'ukraden');
  return true;
}

/* Вор отдал ток погасшему (не разбитому) фонарю — горит снова. */
export function datTok(world, f) {
  if (!f || f.vkl || f.kak === 'razbit') return false;
  f.vkl = true;
  f.kak = 'zazhzhen';
  world.events.push({ type: 'fonar', id: f.id, kak: 'zazhzhen', x: f.x, y: f.y });
  return true;
}

/* Вещество легло на клетки (src/mir/sled.js → svet.js, lampsTouched). */
export function fonariTouched(world, touched, substance, emitNoise) {
  if (!FONARI.on || !substance) return;
  const t = substance.traits || {};
  for (const f of fonariMira(world)) {
    if (!touched.has(f.cell) || f.kak === 'razbit') continue;
    if (t.shock) {
      f.vkl = false;
      f.kak = 'razbit';
      world.events.push({ type: 'fonar', id: f.id, kak: 'razbit', x: f.x, y: f.y });
      emitNoise(world, f.x, f.y, FONARI.shumStekla, 'glass');
    } else if ((t.douse || t.wet || t.steam || t.freeze) && f.vkl) pogasit(world, f, 'pogashen');
  }
}
