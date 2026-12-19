/*
 * Живые двери в объёме (22.10, отзыв Сергея п.35): створку простой двери
 * рисует живой слой каждый кадр по world.dveri[i].ugol (src/mir/dveri.js),
 * а печь этажа — только раму (scena/predmety.js, door): поворот створки не
 * перепекает этаж.
 *
 * stvorka(d, f) — где стоит створка: петля у левого косяка на наружной
 * грани косяка (f — полтолщины косяка от оси стены), ugol 0 — в проёме
 * вровень с гранью (закрыта), 1 — повёрнута на 180° и лежит на стене рядом
 * с проёмом (открыта). Чистые числа — их же проверяет tests/derevnya2-
 * dveri-zhivye.mjs.
 *
 * До 27.10 открытая створка вставала поперёк стены на 90° и торчала из неё
 * на свою ширину, 0,64 (отзыв Сергея с кадром у Лавки прошлого: «дверь —
 * толстая тёмная плаха, торчащая из стены»). Теперь открытая — на грани
 * стены, за плоскость сруба выходит на 0,11 — меньше толщины бревна (0,28);
 * мера — vystupStvorki, порог — STVORKA.maksVystup.
 */

import { Node, SURF } from '../engine.js';
import { TILE } from '../../level.js';
import { PROPORCII } from '../masshtab.js';
import { cutAmount } from '../kamera/steny.js';
import { GHOST } from '../dvizhok/sheydery.js';

export const STVORKA = { shirina: 0.64, vysota: PROPORCII.dverProem, tolshchina: 0.08, maksVystup: 0.28 };
/* Полтолщины косяка: в срубе 0,34 / 2, в каменной раме 0,6 / 2
   (src/view3d/scena/predmety.js, door). */
export const KOSYAK = { srub: 0.17, kamen: 0.3 };
/* Грань сруба от оси стены — радиус бревна (src/view3d/scena/khimiya.js, SRUB.r). */
const GRAN_SRUBA = 0.14;

export function stvorka(d, f = KOSYAK.srub) {
  const { shirina, tolshchina } = STVORKA;
  /* Ось стены в плане (x, z): 'x' — стена вдоль x, иначе вдоль z. */
  const u = d.os === 'y' ? [0, 1] : [1, 0];
  const n = [u[1], u[0]];
  const a = d.ugol * Math.PI;
  const dir = [u[0] * Math.cos(a) + n[0] * Math.sin(a), u[1] * Math.cos(a) + n[1] * Math.sin(a)];
  const cx = d.x + 0.5, cz = d.y + 0.5;
  /* Петля — на наружной грани косяка; закрытая створка — вровень с гранью
     внутри проёма, открытая — на грани стены, по ту же сторону. */
  const petlya = [cx - u[0] * shirina / 2 + n[0] * f, cz - u[1] * shirina / 2 + n[1] * f];
  /* Центр полотна — на полтолщины от линии петли внутрь при ugol 0 и
     наружу при ugol 1 (полотно переворачивается вокруг петли). */
  const k = -Math.cos(a) * tolshchina / 2;
  return {
    centr: [petlya[0] + dir[0] * shirina / 2 + n[0] * k, STVORKA.vysota / 2 + 0.01, petlya[1] + dir[1] * shirina / 2 + n[1] * k],
    yaw: Math.atan2(-dir[1], dir[0]),
    dir,
    n,
  };
}

/* Насколько полотно выходит за грань сруба (от оси стены дальше GRAN_SRUBA),
   в долях клетки, по углам полотна. */
export function vystupStvorki(d, f = KOSYAK.srub) {
  const s = stvorka(d, f);
  const { shirina, tolshchina } = STVORKA;
  const c = [s.centr[0] - (d.x + 0.5), s.centr[2] - (d.y + 0.5)];
  const t = [-s.dir[1], s.dir[0]];
  let maks = 0;
  for (const p of [-1, 1]) for (const q of [-1, 1]) {
    const x = c[0] + s.dir[0] * p * shirina / 2 + t[0] * q * tolshchina / 2;
    const z = c[1] + s.dir[1] * p * shirina / 2 + t[1] * q * tolshchina / 2;
    maks = Math.max(maks, Math.abs(x * s.n[0] + z * s.n[1]) - GRAN_SRUBA);
  }
  return Math.max(0, maks);
}

const DEREVO = { color: [0.42, 0.28, 0.15], surf: SURF.WOOD };
const OKOVKA = { color: [0.07, 0.07, 0.08], surf: SURF.METAL };

/*
 * Створка — живой узел, а не печь: стена вокруг неё, ставшая призраком
 * между камерой и героем (src/view3d/kamera/steny.js), её не касалась —
 * плотная створка в полный рост стояла посреди прозрачной стены и читалась
 * как плаха, торчащая из сруба (кадр Сергея 27.10 у Лавки прошлого).
 * Теперь створка гаснет вместе со своей клеткой: та же доля призрака
 * (cutAmount по якорю клетки), та же прозрачность GHOST.alpha.
 * dverAlpha — для проверки (tools/kadr-sruba.mjs).
 */
export function dverAlpha(cut, d) {
  if (!GHOST.on || !cut) return 1;
  const k = Math.max(0, Math.min(1, cutAmount(cut, d.x + 0.5, d.y + 0.5)));
  return 1 - k * (1 - GHOST.alpha);
}

/* Последний срез кадра — для проверки (tools/kadr-sruba.mjs). */
export const DVERI_VID = { cut: null };

export function dveriSloy(world, root, cut = null) {
  DVERI_VID.cut = cut;
  if (!world.dveri) return;
  for (const d of world.dveri) {
    if (world.tiles[d.at] !== TILE.DOOR) continue;
    /* В срубе косяк тоньше каменной рамы — петля на его грани. */
    const boka = d.os === 'y' ? [d.at - world.w, d.at + world.w] : [d.at - 1, d.at + 1];
    const s = stvorka(d, boka.some((i) => world.tiles[i] === TILE.LOG) ? KOSYAK.srub : KOSYAK.kamen);
    const alpha = dverAlpha(cut, d);
    const n = new Node('cube', { ...DEREVO, alpha });
    n.position = s.centr;
    n.rotation = [0, s.yaw, 0];
    n.scale = [STVORKA.shirina, STVORKA.vysota, STVORKA.tolshchina];
    root.add(n);
    for (const y of [0.3, 1.0]) {
      const p = new Node('cube', { ...OKOVKA, alpha });
      p.position = [s.centr[0], y, s.centr[2]];
      p.rotation = [0, s.yaw, 0];
      p.scale = [STVORKA.shirina, 0.07, STVORKA.tolshchina + 0.03];
      root.add(p);
    }
  }
}
