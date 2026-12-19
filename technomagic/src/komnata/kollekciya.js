/*
 * Копилка способов (11.12): какие способы места человек уже нашёл — между
 * партиями, а не за одну. Квитанция говорила «есть ещё 4» каждую партию
 * заново, и прогресса «я открыл 3 из 6» не было — нечего добирать.
 * Образец Hitman — список испытаний места, который копится от прохода к
 * проходу. Ничего о человеке: только id способов в его же браузере.
 *
 * Без DOM: хранилище передаётся (localStorage или подделка в тесте).
 * KOPILKA.on = false — как было (каждая партия с нуля).
 */
export const KOPILKA = { on: true, klyuch: 'tm-sposoby-v1' };

function prochest(hr) {
  try {
    const d = JSON.parse((hr && hr.getItem(KOPILKA.klyuch)) || '{}');
    return d && typeof d === 'object' && !Array.isArray(d) ? d : {};
  } catch { return {}; }
}

/* Записать способ партии; вернуть найденные (с ним) и был ли он новым. */
export function zapomnitSposob(hr, mesto, sposob, vse) {
  if (!KOPILKA.on) return { najdeno: sposob && vse.includes(sposob) ? [sposob] : [], novyy: false };
  const d = prochest(hr);
  const bylo = Array.isArray(d[mesto]) ? d[mesto].filter((s) => vse.includes(s)) : [];
  const novyy = Boolean(sposob && vse.includes(sposob) && !bylo.includes(sposob));
  const najdeno = novyy ? [...bylo, sposob] : bylo;
  if (novyy) {
    d[mesto] = najdeno;
    try { hr.setItem(KOPILKA.klyuch, JSON.stringify(d)); } catch { /* приватное окно */ }
  }
  return { najdeno, novyy };
}

/* Сколько способов места найдено — для надписи у двери в деревне-хабе. */
export function najdenoSposobov(hr, mesto, vse) {
  const d = prochest(hr);
  return Array.isArray(d[mesto]) ? d[mesto].filter((s) => vse.includes(s)).length : 0;
}

/* Надпись у двери пройденного места (11.12): «СТОРОЖКА · СПОСОБЫ 2 ИЗ 6» —
   зов перепройти прямо из хаба (Hitman: мастерство места на выборе миссии). */
export function nadpisDveri(imya, najdeno, vsego) {
  return KOPILKA.on && vsego > 0 ? `${imya} · СПОСОБЫ ${najdeno} ИЗ ${vsego}` : `${imya} · ШАГНИ В КРУГ`;
}

const slovo = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'СПОСОБ' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'СПОСОБА' : 'СПОСОБОВ');

/* Строка квитанции: «СПОСОБЫ: 3 ИЗ 6 · НОВЫЙ · НЕ НАЙДЕНО ЕЩЁ 3». */
export function strokaKopilki({ najdeno, novyy }, vsego) {
  const ost = vsego - najdeno.length;
  return `СПОСОБЫ: ${najdeno.length} ИЗ ${vsego}${novyy ? ' · НОВЫЙ' : ''}`
    + (ost > 0 ? ` · НЕ НАЙДЕНО ЕЩЁ ${ost} ${slovo(ost)}` : ' · НАЙДЕНЫ ВСЕ');
}
