/*
 * ШЕПТУН: ВИНА ЛОЖИТСЯ НА ЗАХВАЧЕННОГО (этап 7, 27.10; решение Сергея —
 * docs/RESHENIYA-KLASSY-2026-10-27.md, разбор — docs/KVESTY-KAK-DELAT.md
 * §5б.2: «свидетели видят не тебя — образ и вина ложатся на захваченного»).
 *
 * Дело захваченного (открыл ворота, увёл соседа словом, передал слово)
 * видят жители — те же глаза, что у свидетелей (src/vospriyatie/
 * svideteli.js): конус и дальность МГС, свет; на этаже без дозора — как
 * образ (9 клеток и прямая видимость, src/zhiteli/obraz.js).
 *
 *   НЕ ВИДЕЛ ЗАХВАТА  житель запоминает вину ТЕЛА: черта образа
 *                     «vina:<кто>» (strazh:x,y — по посту, zh:x,y — житель)
 *                     своими глазами, сила 1. Дальше она идёт СЛУХОМ тем же
 *                     пересказом, что образ героя (obraz.js, peredat): самая
 *                     свежая черта, шанс, ослабление, время поступка. Герой
 *                     чист — в образ героя ничего не пишется.
 *   ВИДЕЛ ЗАХВАТ      (был в конусе, когда герой взял тело, — zahvat.videli)
 *                     — винит ГЕРОЯ: черта «vor» в образе героя, своими
 *                     глазами.
 *   Событие { type: 'vina', kto: житель, na: 'strazh'|'zhitel'|'geroy',
 *   telo, chto, x, y } — на каждого увидевшего; первый говорит вслух.
 *
 * Крыса дел не делает (ни одна вина на зверя не ложится).
 *
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: VINA.on = false — свидетели винят героя всегда
 * (tests/sheptun-zahvat.mjs, «вина на страже», обязан покраснеть).
 */

import { TILE_SIZE } from '../level.js';
import { hasSight } from '../mir/telo.js';
import { canSee } from '../vendor/stels-ii@1.0.0/vision.js';
import { sightMul } from '../vendor/stels-ii@1.0.0/alarm.js';
import { seen as litTarget } from '../vospriyatie/svet.js';
import { speak } from '../vospriyatie/tolchok.js';
import { uznat, sozdatObraz, CHISLA_OBRAZA } from '../zhiteli/obraz.js';
import { slovoSh } from './slova.js';

const T = TILE_SIZE;
export const VINA = { on: true };

const zhivoyZhitel = (c) => Boolean(c && c.alive && !(c.downed > 0) && c.resident);
const kletka = (b) => `${Math.floor(b.x / T)},${Math.floor(b.y / T)}`;

/* Ключ тела для вины: страж — по клетке поста (home), житель — его id. */
export function klyuchTela(telo, vid) {
  if (vid === 'strazh') return `strazh:${telo.home ? kletka(telo.home) : kletka(telo)}`;
  if (vid === 'zhitel') return telo.resident.id;
  return telo.id || 'zver';
}

/* Видит ли житель тело — глазами свидетеля. */
export function vidit(world, civ, telo) {
  if (world.trevoga) return canSee(world, civ, litTarget(world, telo), sightMul(world.trevoga));
  return Math.hypot(civ.x - telo.x, civ.y - telo.y) <= CHISLA_OBRAZA.VIDIT * T && hasSight(world, civ.x, civ.y, telo.x, telo.y);
}

/* Кто из жителей видел, как герой взял тело (id). */
export function videliZahvat(world, telo) {
  const out = [];
  for (const civ of world.civilians || []) {
    if (!zhivoyZhitel(civ) || civ === telo) continue;
    if (vidit(world, civ, world.player)) out.push(civ.resident.id);
  }
  return out;
}

/*
 * Дело захваченного z.sosud (chto — 'vorota', 'otvlek', 'skazal'). Возвращает
 * { naTelo, naGeroya } — сколько жителей что запомнили.
 */
export function deyanie(world, z, chto) {
  const out = { naTelo: 0, naGeroya: 0 };
  if (z.vid === 'krysa') return out;
  const telo = z.sosud;
  const kogo = klyuchTela(telo, z.vid);
  const obraz = Boolean(world.level && world.level.obrazIgroka);
  if (obraz && !world.obraz) sozdatObraz(world);
  let skazal = false;
  for (const civ of world.civilians || []) {
    if (!zhivoyZhitel(civ) || civ === telo) continue;
    if (!vidit(world, civ, telo)) continue;
    const id = civ.resident.id;
    const naGeroya = !VINA.on || z.videli.includes(id);
    if (naGeroya) {
      if (obraz) uznat(world, civ, 'vor', 'videl', 1, world.time);
      out.naGeroya += 1;
    } else {
      if (obraz) uznat(world, civ, `vina:${kogo}`, 'videl', 1, world.time);
      out.naTelo += 1;
    }
    world.events.push({ type: 'vina', kto: id, na: naGeroya ? 'geroy' : z.vid, telo: kogo, chto, x: telo.x, y: telo.y });
    if (!skazal) {
      speak(world, civ, slovoSh(naGeroya ? 'rech.vina.geroy' : 'rech.vina.drugoy'), 'resident', 'vina');
      skazal = true;
    }
  }
  return out;
}

/* Сколько жителей знают вину тела: своими глазами и по слуху. */
export function znayutVinu(world, kogo) {
  const out = { videl: 0, slukh: 0, kto: [] };
  const zh = world.obraz && world.obraz.zh;
  if (!zh) return out;
  for (const [id, img] of Object.entries(zh)) {
    const z = img[`vina:${kogo}`];
    if (!z) continue;
    out[z.ist === 'slukh' ? 'slukh' : 'videl'] += 1;
    out.kto.push(id);
  }
  return out;
}
