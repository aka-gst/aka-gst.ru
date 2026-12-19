/*
 * КВЕСТЫ — ДАННЫЕ: варианты на прохождение и список этажа. Без мира: его
 * зовёт сборка уровня (src/derevnya2/uroven.js, prohody.js) — level.kvesty.
 */

import { VSE_KVESTY } from './vse.js';

/* =========================================================
   ДАННЫЕ: слияние вариантов и список этажа
   ========================================================= */

const obyekt = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/* Глубокое слияние: объекты — по ключам, списки объектов с id — по id
   (тот же id правится, новый дописывается), прочие списки — заменой. */
export function slit(osnova, poverh) {
  if (poverh === undefined) return osnova;
  if (Array.isArray(osnova) && Array.isArray(poverh)) {
    const poId = osnova.every((x) => obyekt(x) && x.id) && poverh.every((x) => obyekt(x) && x.id);
    if (!poId) return poverh.slice();
    const out = osnova.map((x) => ({ ...x }));
    for (const p of poverh) {
      const i = out.findIndex((x) => x.id === p.id);
      if (i >= 0) out[i] = slit(out[i], p); else out.push(p);
    }
    return out;
  }
  if (obyekt(osnova) && obyekt(poverh)) {
    const out = { ...osnova };
    for (const [k, v] of Object.entries(poverh)) out[k] = slit(osnova[k], v);
    return out;
  }
  return poverh;
}

/* Квест для прохождения n: основа + prohod[n]. Поле prohod уходит. */
export function kvestDlya(kv, n = 1) {
  const { prohod, ...osnova } = kv;
  const variant = prohod && prohod[n];
  return variant ? slit(osnova, variant) : osnova;
}

/* Квесты этажа для прохождения n — данные уровня (level.kvesty). */
export function kvestyEtazha(etazh, n = 1, spisok = VSE_KVESTY) {
  return spisok.filter((kv) => kv.etazh === etazh).map((kv) => kvestDlya(kv, n));
}
