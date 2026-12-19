/*
 * ИТОГ ПРОХОЖДЕНИЯ v2 — ПРОШЛОЕ В ПАМЯТЬ ДЕРЕВНИ (этап 14, 27.10).
 *
 *   запись    путь и дела этого прохождения (src/derevnya2/prizrak-zapis.js)
 *             — флагом proshloe.zapis:<n> мешка «навсегда» v2: по ней на
 *             следующих двух прохождениях ходит призрак. Держатся две
 *             последние (n и n − 1), старшие убираются: призраку нужны
 *             только они, а строка памяти (ключ-договор) не пухнет.
 *   банка     решение Сергея 27.10 (docs/SYUZHET.md §10 п.14): в конце 1-го
 *             и 2-го банку отдаёшь по выбору — гильдиям, сбыту или себе, и
 *             деревня это запоминает (proshloe.banka:<n>; жители говорят об
 *             этом на следующем прохождении, src/derevnya2/legenda.js). На
 *             3-м банка — финал (четыре конца, отдельный этап), выбора здесь
 *             нет. Не выбрал — ничего не записано.
 * Экран — кнопки в строке статистики экрана итога (src/glavnoe/derevnya.js).
 * В счётчик — только номер прохождения и выбор (свод п.30).
 */

import { pulse } from '../pulse.js';
import { chitatNavsegda, zapisatNavsegda } from '../pamyat/navsegda.js';
import { szhatZapis } from '../derevnya2/prizrak-zapis.js';
import { KOMU_BANKU } from '../derevnya2/prizrak-vydumka.js';
import { setToast } from './ekran.js';

const ETAZH = 'derevnya2';
export const SLOVA_BANKI = { gildii: 'ГИЛЬДИЯМ', sbyt: 'СБЫТУ', sebe: 'СЕБЕ' };
const SKAZANO = { gildii: 'БАНКА УШЛА ГИЛЬДИЯМ', sbyt: 'БАНКА ВЕРНУЛАСЬ СБЫТУ', sebe: 'БАНКА ОСТАЛАСЬ У ТЕБЯ' };

/* Запись прохождения n — в память. Ответ: записано ли (и объём). */
export function zapisatProshloe(store, world, n) {
  const sz = szhatZapis(world);
  if (!store || !sz) return { zapisano: false, bayt: 0 };
  const izm = { [`proshloe.zapis:${n}`]: sz };
  for (const imya of Object.keys(chitatNavsegda(store, ETAZH))) {
    const m = /^proshloe\.zapis:(\d+)$/.exec(imya);
    if (m && Number(m[1]) !== n && Number(m[1]) !== n - 1) izm[imya] = undefined;
  }
  return { zapisano: zapisatNavsegda(store, ETAZH, izm), bayt: JSON.stringify(sz).length };
}

/* Кнопки выбора на экране итога: только конец 1-го и 2-го. */
export function knopkiBanki(n) {
  if (n < 1 || n > 2) return '';
  return '<span>КОМУ ОТДАТЬ БАНКУ? ДЕРЕВНЯ ЗАПОМНИТ</span><div class="zagruzki banka-vybor">'
    + KOMU_BANKU.map((k) => `<button type="button" class="zagruzit" data-banka="${k}" data-prohod="${n}">${SLOVA_BANKI[k]}</button>`).join('')
    + '</div>';
}

/* Выбор сделан (кнопка data-banka). */
export function vybratBanku(store, n, komu, knopka = null) {
  if (!KOMU_BANKU.includes(komu) || n < 1 || n > 2) return false;
  const ok = Boolean(store) && zapisatNavsegda(store, ETAZH, { [`proshloe.banka:${n}`]: komu });
  pulse('derevnya-banka', { prohod: n, komu });
  setToast(ok ? `${SKAZANO[komu]} · ДЕРЕВНЯ ЗАПОМНИЛА` : `${SKAZANO[komu]} · ЭТОТ БРАУЗЕР ПАМЯТЬ НЕ ХРАНИТ`, 2.6, 'otvet');
  const ryad = knopka && knopka.closest ? knopka.closest('.banka-vybor') : null;
  if (ryad) ryad.innerHTML = `<span>${SKAZANO[komu]}</span>`;
  return ok;
}
