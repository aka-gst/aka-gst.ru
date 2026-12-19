/*
 * КОНТРАКТ У ДОСКИ — ЧТО ДЕЛАЕТ МИР (этап 19, 27.10). Без DOM: экран —
 * src/glavnoe/kontrakt.js, проверка — tests/kvesty-kontrakt.mjs.
 *
 *   povesit(world, k)        → { ok, kod } — код своего контракта (мир не меняется:
 *                              объявление уходит другу, а не в эту деревню)
 *   prinyat(world, stroka)   → { ok, vid: 'kontrakt', opisanie } — квест в мир и взят;
 *                              { ok, vid: 'itog', opisanie, kak, sek } — итог друга;
 *                              { ok: false, pochemu } — отказ (слова — OTKAZ)
 *   itog(world, e)           → { kak, sek, narusheno, kod } по событию kontrakt-itog
 *   kontraktIdyot(world)     — взят и не кончился
 *
 * В счётчик отсюда ничего не уходит: экран шлёт только «принят / отказ и
 * почему» числом, без кода (свод п.30).
 */

import { dobavitKvest } from './dvizhok.js';
import { kodKontrakta, razobratKontrakt, razobratItog, kontraktVKvest, mozhnoLi, opisanie, kodItoga, chtoNarusheno, minSek, SLOVA_NARUSHENIY } from './kontrakt.js';
import { pristavkaStroki, PRISTAVKI } from './kontrakt-kod.js';

export const OTKAZ = {
  znaki: 'Не разобрать. Код — буквы и цифры, как на бумажке',
  dlina: 'Код короче или длиннее, чем бывает. Перепиши',
  summa: 'Код с ошибкой: одна буква не та. Сверь с бумажкой',
  versiya: 'Код от другой доски. Здесь такие не вешают',
  dogovor: 'Это номер договора сбыта. Его вводят в окошке меню, не здесь',
  chuzhoy: 'Это не код с доски',
  'net-veshchi': 'В твоей деревне этой цели нет или к ней не пройти',
  ruki: 'Так в твоей деревне не выйдет: рук не хватает. Сыграй его на следующем прохождении',
  idyot: 'Один контракт за раз. Доделай тот, что висит',
  sposob: 'Так эту цель не взять: способ не подходит',
  cel: 'Такой цели на доске нет',
  za: 'Срок не из списка',
  mir: 'Доска сейчас не принимает',
};

export function kontraktIdyot(world) {
  const st = world.kvesty && world.kvesty.st.kontrakt;
  if (!st) return false;
  const e = world.zhiteli && world.zhiteli.log.entries[st.jid];
  return Boolean(e && e.state === 'vzyato');
}

export function povesit(world, k) {
  const m = mozhnoLi(k, world.level);
  if (!m.ok) return { ok: false, pochemu: m.pochemu };
  return { ok: true, kod: kodKontrakta(k), opisanie: opisanie(k) };
}

export function prinyat(world, stroka) {
  const pr = pristavkaStroki(stroka);
  const dlinnyy = String(stroka || '').replace(/[\s\-–—_.]/g, '').length >= 9;
  if (pr === PRISTAVKI.itog || (!pr && dlinnyy)) {
    const r = razobratItog(stroka);
    if (!r.ok) return r;
    return { ok: true, vid: 'itog', opisanie: opisanie(r.k), kak: r.kak, sek: r.sek };
  }
  const r = razobratKontrakt(stroka);
  if (!r.ok) return r;
  if (!world.kvesty) return { ok: false, pochemu: 'mir' };
  if (kontraktIdyot(world)) return { ok: false, pochemu: 'idyot' };
  const m = mozhnoLi(r.k, world.level);
  if (!m.ok) return { ok: false, pochemu: m.pochemu };
  /* Прошлый контракт кончился — новый под тем же id: старый уходит из мира. */
  const kvs = world.kvesty;
  if (kvs.st.kontrakt) {
    kvs.dop = kvs.dop.filter((q) => q.id !== 'kontrakt');
    delete kvs.st.kontrakt;
    kvs.poryadok = kvs.poryadok.filter((id) => id !== 'kontrakt');
    const zh = world.zhiteli;
    zh.defs = zh.defs.filter((d) => d.id !== 'kv:kontrakt');
    const { 'kv:kontrakt': staryy, ...ost } = zh.log.entries;
    zh.log = { entries: ost };
  }
  dobavitKvest(world, kontraktVKvest(r.k), { vzyat: true });
  return { ok: true, vid: 'kontrakt', opisanie: opisanie(r.k), k: r.k };
}

/* Итог по событию kontrakt-itog (в том же кадре — время и нарушения верны). */
export function itog(world, e) {
  const kv = world.kvesty && world.kvesty.dop.find((q) => q.id === e.kvest);
  if (!kv || !kv.kontrakt) return null;
  const narusheno = e.isxod === 'kak-zadumano' ? [] : chtoNarusheno(world, kv);
  return {
    kak: e.isxod, sek: e.sek, narusheno,
    slova: narusheno.map((n) => SLOVA_NARUSHENIY[n] || n),
    vremya: minSek(e.sek),
    kod: kodItoga(kv.kontrakt, e.isxod, e.sek),
  };
}
