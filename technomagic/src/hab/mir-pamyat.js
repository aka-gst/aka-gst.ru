/*
 * Деревня помнит, пока герой в месте (19.12, альфа: docs/ALFA-PLAN.md, дыра Д1).
 *
 * Место (Сторожка, Двор, Свеча) — своя страница; вернулся — деревня грузилась
 * заново, и всё сделанное в ней пропадало: сгоревшее сено, задачки, квесты,
 * камни посоха. Переносились только стихии и пропуск (tm-hab-v1). Свод п.29:
 * тихая потеря прогресса — раньше новых фич.
 *
 * Шаг в дверь места — снимок мира тем же кодом, что автосохранение
 * (src/derevnya/sohranenie.js: snapshot → vDannye), под своим ключом. Возврат из
 * места — снимок обратно в тот же мир (vosstanovit) и ключ стирается: обычная
 * перезагрузка деревни без возврата из места его не подхватит.
 * Без DOM: store — localStorage или его подмена в тесте (tests/hab-vozvrat.mjs).
 */
import { snimokMira, vDannye, vosstanovit } from '../derevnya/sohranenie.js';

export const KLYUCH_MIRA = 'tm-hab-mir-v1';

/* Запомнить деревню перед уходом в место. true — записано. */
export function zapomnitMir(store, world, mesto, now = Date.now()) {
  if (!store || !world) return false;
  const st = snimokMira(world);
  if (!st) { console.warn('хаб: снимок деревни не снят (идёт сценка)'); return false; }
  try {
    store.setItem(KLYUCH_MIRA, JSON.stringify({ mesto, kogda: now, dannye: vDannye(st, world.level) }));
    return true;
  } catch (error) {
    console.warn('хаб: деревня не запомнена —', String(error && error.message || error));
    return false;
  }
}

/* Вернулся из места iz: деревня — какой была. true — мир восстановлен. */
export function vernutMir(store, world, iz) {
  if (!store || !world || !iz) return false;
  let z = null;
  try { z = JSON.parse(store.getItem(KLYUCH_MIRA) || 'null'); } catch { z = null; }
  if (!z || !z.dannye) return false;
  try { store.removeItem(KLYUCH_MIRA); } catch { /* приватное окно */ }
  if (z.mesto !== iz) return false;
  try {
    vosstanovit(world, z.dannye);
    return true;
  } catch (error) {
    console.warn('хаб: деревня не вернулась —', String(error && error.message || error));
    return false;
  }
}
