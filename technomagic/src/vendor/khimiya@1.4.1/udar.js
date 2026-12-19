/*
 * ХИМИЯ МИРА — что сделает удар с вещью (v1.1.0; решение из technomagic
 * src/mir/udar.js, ishodUdara — мир приходит интерфейсом, src/mir.js).
 * Кого бить, замах, сбить стража, подпись у курсора, дверь — у игры.
 *
 * Удар — вещество с одной чертой crush (у посоха — полсилы камня): правила
 * те же, что у плевка землёй, — химия предмета (brokenBy, chtoOstayotsya),
 * целость, хрупкость, лёд. Своих исходов здесь нет.
 *
 *   { ishod: 'ruhnet', vid }  — разобьётся, vid — вид последствия;
 *   { ishod: 'tresnet', vid } — треснет, рухнет со следующего удара;
 *   { ishod: 'ne-vozmyot' }   — удар не берёт (рыхлое, держится);
 *   у вещи (объекта физики) ещё tolknet: true — отлетит от удара.
 * Чистые функции: ничего не меняют (их же зовёт подпись у курсора).
 */

import { chtoOstayotsya } from './pravila-slabosti.js';
import { kolyotsya } from './pravila-sreda.js';
import { zapis, sohranit } from './kletki.js';
import { brokenBy } from './mir.js';

/* Вещь — объект физики (o.zhiv, o.predmet, o.slabosti, o.khim). */
export function ishodPoVeshchi(o, t) {
  if (!o.zhiv) return null;
  if (!o.predmet || !o.slabosti.includes('crush')) return { ishod: 'ne-vozmyot', tolknet: true };
  const vid = chtoOstayotsya(o.predmet, t);
  if (o.khim.celost - t.crush <= 1e-6) return { ishod: 'ruhnet', vid, tolknet: true };
  return { ishod: 'tresnet', vid, tolknet: true };
}

/* Клетка-предмет at (игра уже решила, что удар до неё достаёт и что это
   не дверь и не стойкая архитектура). */
export function ishodPoKletke(mir, at, t) {
  const tile = mir.vidKletki(at);
  const predmet = mir.predmet(tile);
  const vid = chtoOstayotsya(predmet, t);
  const z = mir.khim ? zapis(mir, at) : null;
  const derzhit = Boolean(mir.pole.derzhit && mir.pole.derzhit[at] > 0);
  /* Лёд колется ударом (razrushenie.js, shatter; kolyotsya) — сразу. */
  if (z && !derzhit && z.led > 0 && kolyotsya(z, t)) return { ishod: 'ruhnet', vid, led: true };
  if (!brokenBy(mir, tile, t) || derzhit) return { ishod: 'ne-vozmyot' };
  /* Хрупкое бьётся от всего резкого (materialy.js, steklo) — с первого. */
  if (predmet.material.lomkoe) return { ishod: 'ruhnet', vid };
  const celost = z ? z.celost : predmet.material.prochnost;
  if (celost - t.crush <= 1e-6) return { ishod: 'ruhnet', vid };
  return { ishod: 'tresnet', vid };
}

/* Удар не разбил, а надколол клетку-предмет: целость меньше на силу
   удара, событие tresnul. */
export function tresnut(mir, at, substance) {
  const T = mir.kletka;
  const x = ((at % mir.w) + 0.5) * T;
  const y = (((at / mir.w) | 0) + 0.5) * T;
  const tile = mir.vidKletki(at);
  const z = zapis(mir, at);
  z.celost -= substance.traits.crush;
  sohranit(mir, at, z);
  mir.sobytie({ type: 'tresnul', x, y, tile, at });
}
