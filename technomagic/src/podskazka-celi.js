/*
 * С 27.10 НА ЭКРАН НЕ ВЫХОДИТ: подписи у курсора нет (слова Сергея: «не
 * обязательно подписывать у предметов, что с ними можно сделать — пусть
 * игрок сам проверяет»). Предсказатель остался проверкой правил мира
 * (tests/udar-predmety.mjs сверяет исход удара посохом с ним).
 *
 * ПОДПИСЬ У КУРСОРА: ЧТО СЛУЧИТСЯ С ПРЕДМЕТОМ (отзыв Сергея 22.10, п.8:
 * «выбрал стихию, навёл на предмет — подписать, что произойдёт: земля по
 * плитке — разрушит плитку, земляной шар»).
 *
 * Чистая функция над миром: набранное (player.stack), точка под курсором
 * → что сделает заклинание с предметом в этой клетке. Ничего не меняет:
 * запись предмета (zapis) — копия, в мир она не сохраняется.
 *
 * ПРАВДА ВАЖНЕЕ КРАСОТЫ. Подпись идёт ровно по тем же правилам и в том же
 * порядке, что мир (src/mir/cepochka.js, shatter → progret → razrushit;
 * src/mir/snaryady.js — стекло и пробой; полёт и преграды). Правило мира
 * поменяется — подпись поменяется вместе с ним, своих таблиц исходов
 * здесь нет: только слова к виду последствия. Проверка — tests/ui-podpis.mjs:
 * на нескольких парах «стихия × предмет» подпись сверяется с тем, что
 * стало с клеткой после выпуска и шагов мира.
 *
 * Исходы (ishod):
 *   ruhnet      предмет разрушится; vid — вид последствия (plamya, voda,
 *               maslo, kloch, oblomki, oskolki, razryad, pitanie, pyl, ugli,
 *               led — мороз порвал бочку с водой);
 *   zagoritsya  массивное займётся и будет гореть стоя;
 *   nagreet     нагреется, но не займётся (ещё N огня);
 *   zashipit    мокрое: жар уйдёт в пар;
 *   ne-vozmyot  этим не ломается;
 *   ne-doletit  дальше, чем летит форма;
 *   pregrada    по пути — то, что заклинание не пробьёт.
 *
 * Не предмет (пол, стена, вода) — null: подписи нет. Объекты (ящик, свеча
 * на бочке, src/obekty/) — пока без подписи: у них своя физика ударов.
 * Посох (ничего не набрано, вещь вплотную) — predskazatUdar, внизу.
 */

import { TILE, TILE_SIZE, predmetKletki, brokenBy, weakTo, blocksShot, breakable } from './level.js';
import { spellOf } from './vendor/khimiya@1.4.1/magic.js';
import { chtoOstayotsya } from './vendor/khimiya@1.4.1/pravila-slabosti.js';
import { teploUdara, shipit, nagret, stoitGorya } from './vendor/khimiya@1.4.1/pravila-ogon.js';
import { kolyotsya } from './vendor/khimiya@1.4.1/pravila-sreda.js';
import { CHISLA } from './vendor/khimiya@1.4.1/sostoyaniya.js';
import { staffAllowed, targetOf, opisanieUdara } from './mir/udar.js';
import { pokryvaet } from './obekty/obekt.js';
import { zapis } from './khimiya-mir.js';
import { shotOver, levelOf } from './mir/vysota.js';
import { moshchMnozhitel } from './navyki/model.js';

/* Имя предмета на подписи — коротко, как его называет игрок. */
const IMENA = {
  TABLE: 'СТОЛ', DOOR: 'ДВЕРЬ', WOOD: 'ДОСКИ', BARREL: 'БОЧКА С ВОДОЙ', OIL: 'БОЧКА МАСЛА',
  LOG: 'БРЕВЕНЧАТАЯ СТЕНА', HAY: 'СЕНО', BOULDER: 'ВАЛУН', METAL: 'ЖЕЛЕЗНАЯ ДВЕРЬ',
  PANEL: 'ЩИТОК', GLASS: 'СТЕКЛО', CRYSTAL: 'КРИСТАЛЛ', DRIFT: 'САЖА', PLETEN: 'ПЛЕТЕНЬ',
  DEREVO: 'ДЕРЕВО', KUST: 'КУСТ', MOST: 'МОСТ',
};
const IMYA_PO_NOMERU = Object.fromEntries(Object.entries(TILE).map(([k, v]) => [v, k]));
export function imyaPredmeta(tile) {
  const k = IMYA_PO_NOMERU[tile];
  return IMENA[k] || (k ? k : 'ПРЕДМЕТ');
}

/* Слова к виду последствия (POSLEDSTVIYA, src/mir/posledstviya.js). */
const SLOVA_VIDA = {
  plamya: 'СГОРИТ',
  voda: 'РАЗОБЬЁТ — ВОДА РАЗОЛЬЁТСЯ',
  maslo: 'РАЗОБЬЁТ — МАСЛО РАЗОЛЬЁТСЯ',
  kloch: 'РАЗНЕСЁТ КЛОЧЬЯМИ',
  oblomki: 'РАЗРУШИТ',
  oskolki: 'РАЗОБЬЁТ ВДРЕБЕЗГИ',
  razryad: 'РАСКОЛЕТ — УДАРИТ РАЗРЯДОМ',
  pitanie: 'ЗАМКНЁТ — ПИТАНИЕ ПРОПАДЁТ',
  pyl: 'СДУЕТ ПЫЛЬЮ',
  ugli: 'РАЗРУШИТ',
  /* Мороз по бочке с водой (26.10): вода замёрзла и порвала клёпку. */
  led: 'РАЗОРВЁТ ЛЬДОМ — ВОКРУГ ЛЁД',
};

function slovo(p) {
  if (p.ishod === 'ruhnet') return SLOVA_VIDA[p.vid] || 'РАЗРУШИТ';
  if (p.ishod === 'zagoritsya') return 'ЗАЙМЁТСЯ — БУДЕТ ГОРЕТЬ';
  if (p.ishod === 'nagreet') return `НАГРЕЕТ, НО НЕ ЗАЙМЁТСЯ — НУЖНО ЕЩЁ ${p.eshche} ОГНЯ`;
  if (p.ishod === 'zashipit') return 'ЗАШИПИТ — МОКРОЕ НЕ ГОРИТ';
  if (p.ishod === 'ne-doletit') return 'НЕ ДОЛЕТИТ — ПОДОЙДИ БЛИЖЕ';
  if (p.ishod === 'pregrada') return `НЕ ДОСТАНЕТ — ПО ПУТИ ${p.pregrada}`;
  return p.tok ? 'НЕ ВОЗЬМЁТ — ТОК ПРОЙДЁТ ПО НЕМУ' : 'НЕ ВОЗЬМЁТ';
}

/* Что сделает вещество с предметом в клетке, если долетит (порядок —
   shatter в src/mir/cepochka.js, затем стекло и пробой снаряда). */
export function ishodNaKletke(world, at, substance, form = null) {
  const tile = world.tiles[at];
  /* Сколько раз вещество тронет клетку. Снаряд и луч сквозь проходимый
     предмет (сено, куст) задевают его на каждом шаге полёта — шаг не
     длиннее 6 точек (snaryady.js), и мокрое шипит на каждом: одна вода
     сохнет за один пролёт. О непроходимое снаряд встаёт, но трогает его
     трижды: шаг полёта, удар о преграду и падение (land). Выдох и
     вспышка — один раз. */
  const snaryad0 = form && (form.kind === 'shot' || form.kind === 'fan' || form.kind === 'beam');
  const udarov = !snaryad0 ? 1 : !blocksShot(tile) ? Math.ceil(TILE_SIZE / 6) + 1 : 3;
  const predmet = predmetKletki(tile);
  if (!predmet || !substance) return null;
  const t = substance.traits;
  const derzhit = Boolean(world.tileHold && world.tileHold[at] > 0);
  const z = world.khim ? zapis(world, at) : null;
  if (z && !derzhit && z.led > 0 && kolyotsya(z, t)) {
    return { ishod: 'ruhnet', vid: chtoOstayotsya(predmet, t), led: true };
  }
  const snaryad = form && (form.kind === 'shot' || form.kind === 'fan' || form.kind === 'beam');
  if (!brokenBy(tile, t) || derzhit) {
    /* Снаряд и луч бьют стекло любым веществом (breakable), пробой
       сносит стол (snaryady.js). */
    if (snaryad && breakable(tile)) return { ishod: 'ruhnet', vid: 'oskolki' };
    if (form && form.breaks && form.kind === 'shot' && tile === TILE.TABLE) return { ishod: 'ruhnet', vid: 'oblomki' };
    return { ishod: 'ne-vozmyot', tok: Boolean(t.shock && predmet.material.provodit) };
  }
  const kopiya = z ? { ...z } : null;
  if (kopiya) {
    let shipelo = 0;
    while (shipelo < udarov && shipit(kopiya, t)) shipelo += 1;
    if (shipelo === udarov) return { ishod: 'zashipit' };
  }
  if (t.burn && weakTo(tile).every((cherta) => cherta === 'burn' || !t[cherta])) {
    const chto = kopiya ? nagret(kopiya, teploUdara(t), { mokroeNePomeha: Boolean(t.shock || t.crush) }) : 'vspyhnul';
    if (chto === 'par') return { ishod: 'zashipit' };
    if (chto !== 'vspyhnul') {
      if (kopiya && kopiya.gorit) return { ishod: 'zagoritsya', uzhe: true };
      const porog = predmet.material.vozgoranie;
      const eshche = Math.max(1, Math.ceil((porog - (kopiya ? kopiya.teplo : 0)) / CHISLA.TEPLO_UDARA - 1e-6));
      return { ishod: 'nagreet', eshche };
    }
    if (stoitGorya(predmet.material)) return { ishod: 'zagoritsya' };
    return { ishod: 'ruhnet', vid: chtoOstayotsya(predmet, { ...t, burn: 1 }) };
  }
  return { ishod: 'ruhnet', vid: chtoOstayotsya(predmet, t) };
}

/* Докуда достаёт форма от героя, в точках мира (demony.js: снаряд —
   скорость × жизнь, падая, задевает круг 0.9 клетки; выдох — reach; луч —
   range; вспышка — radius вокруг себя, ветряная — бросается). */
function dostayot(world, spell, stack) {
  const f = spell.form;
  const m = moshchMnozhitel(world, stack);
  const pad = TILE_SIZE * 0.9 * (spell.substance.traits.reach || 1);
  if (f.kind === 'shot' || f.kind === 'fan') return f.speed * m * f.life + pad;
  if (f.kind === 'cone') return f.reach * m + TILE_SIZE * 0.5;
  if (f.kind === 'beam') return f.range * m;
  if (f.kind === 'nova') return (spell.substance.traits.gust ? 430 * 0.55 : 0) + (f.radius || 0) * (spell.substance.traits.reach || 1) + TILE_SIZE * 0.5;
  return Infinity;
}

/* Первая клетка по пути, которую это вещество не пробьёт (полёт снаряда:
   шаг 6 точек, как в snaryady.js). Своя клетка и клетка цели не в счёт. */
function pregradaNaPuti(world, x, y, at, substance) {
  const p = world.player;
  const dx = x - p.x;
  const dy = y - p.y;
  const dlina = Math.hypot(dx, dy);
  const shagov = Math.ceil(dlina / 6);
  const svoya = Math.floor(p.y / TILE_SIZE) * world.w + Math.floor(p.x / TILE_SIZE);
  for (let i = 1; i < shagov; i += 1) {
    const sx = p.x + (dx * i) / shagov;
    const sy = p.y + (dy * i) / shagov;
    const idx = Math.floor(sy / TILE_SIZE) * world.w + Math.floor(sx / TILE_SIZE);
    if (idx === at) return null;
    if (idx === svoya) continue;
    const tile = world.tiles[idx];
    if (!blocksShot(tile) || shotOver(world, tile, levelOf(p)) || breakable(tile)) continue;
    if (brokenBy(tile, substance.traits)) {
      const i2 = ishodNaKletke(world, idx, substance);
      if (i2 && i2.ishod === 'ruhnet') continue;
    }
    return { at: idx, tile };
  }
  return null;
}

/*
 * Главная: подпись для точки (x, y) мира при том, что набрано сейчас.
 * null — подписи нет (ничего не набрано, не предмет, вне карты).
 */
export function predskazat(world, x, y, stack = world && world.player && world.player.stack) {
  if (!world || !world.player || !stack || !stack.length) return null;
  const tx = Math.floor(x / TILE_SIZE);
  const ty = Math.floor(y / TILE_SIZE);
  if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) return null;
  const at = ty * world.w + tx;
  const tile = world.tiles[at];
  if (!predmetKletki(tile)) return null;
  const spell = spellOf(stack);
  if (!spell) return null;
  const imya = imyaPredmeta(tile);
  const cx = (tx + 0.5) * TILE_SIZE;
  const cy = (ty + 0.5) * TILE_SIZE;
  const dist = Math.hypot(cx - world.player.x, cy - world.player.y);
  let p;
  if (dist > dostayot(world, spell, stack) + TILE_SIZE * 0.5) {
    p = { ishod: 'ne-doletit' };
  } else {
    const kind = spell.form.kind;
    const pr = (kind === 'shot' || kind === 'fan' || kind === 'beam') ? pregradaNaPuti(world, cx, cy, at, spell.substance) : null;
    p = pr ? { ishod: 'pregrada', pregrada: imyaPredmeta(pr.tile), pregradaAt: pr.at }
      : ishodNaKletke(world, at, spell.substance, spell.form);
  }
  if (!p) return null;
  return { ...p, at, tile, imya, zaklinanie: spell.name, tekst: `${imya}: ${slovo(p)}` };
}

/*
 * ПОСОХ (22.10): ничего не набрано, курсор на вещи вплотную — что сделает
 * удар палкой. Цель — та же targetOf, которой бьёт мир (src/mir/udar.js),
 * с героем, повёрнутым к курсору; подпись есть, только если удар попадёт
 * именно в эту вещь. Слова — opisanieUdara, те же, что плашка после удара.
 */
export function predskazatUdar(world, x, y) {
  if (!world || !world.player || !staffAllowed(world)) return null;
  const p = world.player;
  const hit = targetOf(world, { ...p, angle: Math.atan2(y - p.y, x - p.x) });
  const op = opisanieUdara(world, hit);
  if (!op) return null;
  if (op.obekt) {
    if (!hit.obekty.some(({ o }) => pokryvaet(o, x, y, 2))) return null;
  } else if (Math.floor(y / TILE_SIZE) * world.w + Math.floor(x / TILE_SIZE) !== op.at) return null;
  const imya = op.imya || imyaPredmeta(world.tiles[op.at]);
  return {
    ...op.ish, at: op.at ?? null, obekt: op.obekt ? op.obekt.id : null, imya,
    zaklinanie: 'ПОСОХ', tekst: `${imya}: ${op.slovo}`, posoh: true,
  };
}
