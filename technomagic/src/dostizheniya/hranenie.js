/*
 * ТЕХНОМАГИЯ — достижения: хранение (localStorage, всё в try/catch).
 *
 *   got    id → секунды эпохи, когда получено (никогда не перезаписывается);
 *   zhizn  то, что копится за всё время и нужно правилам: с кем из жителей
 *          говорил (govoril) и задания каких гильдий сделал (gildii).
 *
 * Приватный режим достижения не переживёт — как и книгу: игре это не мешает,
 * тост всё равно показан. Ничего про человека здесь нет: только id и числа.
 */

export const KLYUCH = 'technomagic.dostizheniya.v1';

const pustoe = () => ({ got: {}, zhizn: { govoril: [], gildii: [] } });

/* localStorage или null (инкогнито, запрет, Node без подмены). */
export function hranilishche() {
  try {
    return globalThis.localStorage || null;
  } catch (error) {
    return null;
  }
}

/* Строка из массива строк; всё остальное — отбрасывается. */
const spisok = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);

export function zagruzit(store = hranilishche()) {
  const d = { ...pustoe(), store, dirty: false };
  if (!store) return d;
  try {
    const raw = JSON.parse(store.getItem(KLYUCH) || '{}');
    if (raw && typeof raw.got === 'object' && raw.got) {
      for (const [id, t] of Object.entries(raw.got)) if (Number.isFinite(t)) d.got[id] = t;
    }
    if (raw && raw.zhizn) {
      d.zhizn.govoril = spisok(raw.zhizn.govoril);
      d.zhizn.gildii = spisok(raw.zhizn.gildii);
    }
  } catch (error) {
    console.warn('достижения: хранилище не читается —', String(error && error.message || error));
  }
  return d;
}

export function sohranit(d) {
  if (!d.store) return false;
  try {
    d.store.setItem(KLYUCH, JSON.stringify({ v: 1, got: d.got, zhizn: d.zhizn }));
    d.dirty = false;
    return true;
  } catch (error) {
    console.warn('достижения: не записалось —', String(error && error.message || error));
    return false;
  }
}

/* Стереть всё (проверка и «НОВАЯ ИГРА С НУЛЯ» достижения не трогает намеренно). */
export function steret(d) {
  d.got = {};
  d.zhizn = { govoril: [], gildii: [] };
  if (d.store) { try { d.store.removeItem(KLYUCH); } catch (error) { /* пусто */ } }
}
