/*
 * КОНТРАКТЫ (этап 19, 27.10; идея Сергея — как в Hitman: игрок сам выбирает
 * цель, способ и условия, получает код и отдаёт другу; друг играет этот
 * контракт в своей деревне. Прямой путь ко второму живому человеку).
 *
 *   KONTRAKT = { cel: 'fonar-razvilki/razbit', sposob: 'earth', krov: 1, tiho: 0, za: 120 }
 *   kodKontrakta(k) → 'ЗКЗ-XXXXX-XX'        razobratKontrakt(stroka) → { ok, k } | { ok: false, pochemu }
 *   kontraktVKvest(k, level) → квест данными (засчитывается миром)
 *   mozhnoLi(k, level) → { ok } | { ok: false, pochemu } — выполним ли в этой деревне
 *   kodItoga(k, kak, sek) → 'ИТГ-…'           razobratItog(stroka) → { ok, k, kak, sek }
 *   chtoNarusheno(world, kv) → ['krov', …]    что из задуманного не вышло
 *
 * ЦЕЛЬ — вещь или житель и исход (части генератора, generator-chasti.js).
 * СПОСОБ — любой, одна стихия, руками (без стихий) или звание героя.
 * УСЛОВИЯ — без крови, тихо, за N секунд.
 * Итог: цель достигнута — «сделано»; способ и условия соблюдены — исход
 * kak-zadumano, нет — inache. Провал — цель стала недостижимой (вещь ушла
 * другим необратимым исходом, житель погиб) или героя взяла стража.
 *
 * Таблицы CELI и SPOSOBY — только ДОПИСЫВАТЬ в конец: номер в коде — позиция
 * (tests/kvesty-kontrakt.mjs сверяет, что каждая часть генератора в CELI есть).
 * Код в счётчик не уходит (свод п.30).
 */

import { VESHCHI, STIHII, SROKI } from './generator-chasti.js';
import { chastProhodima } from './generator.js';
import { proverit } from './usloviya.js';
import { upakovat, raspakovat, PRISTAVKI } from './kontrakt-kod.js';

export const KOD_KONTRAKTA = 30;
const VERSIYA = 1;

export const CELI = Object.freeze([
  'fonar-razvilki/pogashen', 'fonar-razvilki/razbit',
  'svecha-ploshchadi/pogashena', 'svecha-ploshchadi/sbita',
  'seno-u-sklada/razveyano', 'seno-u-sklada/sozhzheno',
  'plomba-dom-a/chisto', 'plomba-dom-a/sorvana',
  'plomba-dom-c/chisto', 'plomba-dom-c/sorvana',
  'lyokha/zamorozhen', 'lyokha/usnul',
  'nyura/zamorozhena', 'nyura/usnula',
  'seno-u-sklada/otodvinuto',
]);
export const SPOSOBY = Object.freeze(['lyuboy', ...STIHII, 'ruki', 'mag', 'vor', 'voin', 'shepot']);
const ZVANIYA_SPOSOBA = ['mag', 'vor', 'voin', 'shepot'];

/* Слова экрана (не реплики: подписи выбора на доске). */
export const SLOVA_CELI = {
  pogashen: 'погасить', razbit: 'разбить', pogashena: 'погасить', sbita: 'сбить',
  razveyano: 'развеять', sozhzheno: 'сжечь', otodvinuto: 'отогнать от двери', chisto: 'снять чисто', sorvana: 'сорвать',
  zamorozhen: 'заморозить', usnul: 'уложить', zamorozhena: 'заморозить', usnula: 'уложить',
};
export const SLOVA_SPOSOBA = {
  lyuboy: 'любым способом', fire: 'только огнём', water: 'только водой', wind: 'только ветром', earth: 'только землёй',
  bolt: 'только молнией', ruki: 'руками, без стихий', mag: 'магом', vor: 'вором', voin: 'воином', shepot: 'шептуном',
};
export const SLOVA_NARUSHENIY = {
  sposob: 'не тем способом', krov: 'с кровью', tiho: 'тебя видели', za: 'не успел в срок',
};

const POLYA = [['ver', 3], ['cel', 6], ['sposob', 4], ['krov', 1], ['tiho', 1], ['za', 3]];
const POLYA_ITOGA = [...POLYA, ['kak', 1], ['sek', 10]];

const CHAST = Object.fromEntries(VESHCHI.map((ch) => [ch.id, ch]));
export const chastCeli = (cel) => CHAST[String(cel).split('/')[0]] || null;
export const isxodCeli = (cel) => {
  const ch = chastCeli(cel);
  return ch ? ch.ishody.find((i) => i.id === String(cel).split('/')[1]) || null : null;
};
export const opisanieCeli = (cel) => {
  const ch = chastCeli(cel);
  const i = isxodCeli(cel);
  return ch && i ? `${ch.imya} — ${SLOVA_CELI[i.id] || i.id}` : '?';
};

/* Способы, при которых цель вообще достижима «как задумано». */
export function sposobyDlya(cel) {
  const i = isxodCeli(cel);
  if (!i) return [];
  return SPOSOBY.filter((s) => {
    if (s === 'lyuboy' || ZVANIYA_SPOSOBA.includes(s)) return true;
    if (s === 'ruki') return i.puti.some((p) => p.length === 0);
    return i.puti.some((p) => p.length > 0 && p.every((x) => x === s));
  });
}

function proverka(k) {
  if (!k || !CELI.includes(k.cel)) return 'cel';
  if (!SPOSOBY.includes(k.sposob)) return 'sposob';
  if (k.za && !SROKI.includes(k.za)) return 'za';
  if (!sposobyDlya(k.cel).includes(k.sposob)) return 'sposob';
  return null;
}

const vPolya = (k) => ({
  ver: VERSIYA, cel: CELI.indexOf(k.cel), sposob: SPOSOBY.indexOf(k.sposob),
  krov: k.krov ? 1 : 0, tiho: k.tiho ? 1 : 0, za: k.za ? SROKI.indexOf(k.za) + 1 : 0,
});
const izPolya = (z) => ({
  cel: CELI[z.cel], sposob: SPOSOBY[z.sposob], krov: z.krov, tiho: z.tiho, za: z.za ? SROKI[z.za - 1] || null : null,
});

/* Код контракта. Неверный контракт — громкая ошибка вызова (свод 7р). */
export function kodKontrakta(k) {
  const p = proverka(k);
  if (p) throw new Error(`контракт: неверное поле «${p}»`);
  return upakovat(POLYA, vPolya(k), PRISTAVKI.kontrakt);
}

export function razobratKontrakt(stroka) {
  const r = raspakovat(stroka, POLYA, PRISTAVKI.kontrakt, VERSIYA);
  if (!r.ok) return r;
  const k = izPolya(r.z);
  if (proverka(k)) return { ok: false, pochemu: 'summa' };
  return { ok: true, k };
}

export function kodItoga(k, kak, sek) {
  return upakovat(POLYA_ITOGA, { ...vPolya(k), kak: kak === 'kak-zadumano' ? 1 : 0, sek: Math.round(sek) }, PRISTAVKI.itog);
}

export function razobratItog(stroka) {
  const r = raspakovat(stroka, POLYA_ITOGA, PRISTAVKI.itog, VERSIYA);
  if (!r.ok) return r;
  const k = izPolya(r.z);
  if (proverka(k)) return { ok: false, pochemu: 'summa' };
  return { ok: true, k, kak: r.z.kak ? 'kak-zadumano' : 'inache', sek: r.z.sek };
}

/* Выполним ли контракт в этой деревне (вещь есть и достижима, способ влезает в руки). */
export function mozhnoLi(k, level) {
  const p = proverka(k);
  if (p) return { ok: false, pochemu: p };
  const ch = chastCeli(k.cel);
  const pr = chastProhodima(level, ch, { kletki: new Set(), plomby: new Set(), zhiteli: new Set() });
  if (!pr) return { ok: false, pochemu: 'net-veshchi' };
  if (!pr.puti.some((x) => x.isxod === isxodCeli(k.cel).id)) return { ok: false, pochemu: 'ruki' };
  return { ok: true };
}

/* Части «как задумано»: каждая — условие по миру, что это соблюдено. */
function soblyudeno(k, ch) {
  const out = {};
  if (STIHII.includes(k.sposob)) out.sposob = { not: { vypustil: STIHII.filter((s) => s !== k.sposob) } };
  else if (k.sposob === 'ruki') out.sposob = { not: { vypustil: STIHII } };
  else if (ZVANIYA_SPOSOBA.includes(k.sposob)) out.sposob = { zvanie: k.sposob };
  if (k.krov) out.krov = { not: { any: [{ bylo: 'kill', kto: 'igrok' }, { bylo: 'krov' }] } };
  if (k.tiho) out.tiho = { not: ch.zh ? { bylo: 'spot' } : { bylo: 'spot', gde: ch.zona } };
  if (k.za) out.za = { not: { proshlo: `>${k.za}` } };
  return out;
}

export function opisanie(k) {
  const chasti = [opisanieCeli(k.cel), SLOVA_SPOSOBA[k.sposob]];
  if (k.krov) chasti.push('без крови');
  if (k.tiho) chasti.push('тихо');
  if (k.za) chasti.push(`за ${k.za} с`);
  return `КОНТРАКТ: ${chasti.join(', ')}`;
}

/* Контракт → квест данными (src/kvesty/dvizhok.js, dobavitKvest с vzyat). */
export function kontraktVKvest(k) {
  const ch = chastCeli(k.cel);
  const cel = isxodCeli(k.cel);
  const s = soblyudeno(k, ch);
  const opis = opisanie(k);
  return {
    id: 'kontrakt',
    kod: KOD_KONTRAKTA,
    etazh: 'derevnya2',
    imya: `КОНТРАКТ: ${ch.imya}`.toUpperCase(),
    gildiya: null,
    nit: null,
    dayot: null,
    kontrakt: { ...k },
    chast: ch.id,
    must: false,
    blind: false,
    problema: 'kv.kontrakt.problema',
    brief: opis,
    zona: ch.zona,
    nagrada: { vid: 'monety', monety: 2 },
    ishody: [
      { id: 'kak-zadumano', esli: { all: [cel.esli, ...Object.values(s)] }, vid: 'auto' },
      { id: 'inache', esli: cel.esli, vid: 'auto' },
    ],
    proval: [
      ...(ch.provaly || []),
      ...ch.ishody.filter((i) => i.id !== cel.id && i.navsegda).map((i) => ({ esli: i.esli, pochemu: 'inoe' })),
      { esli: { bylo: 'arest' }, pochemu: 'arest' },
    ],
  };
}

/* Что из задуманного не вышло (ключи SLOVA_NARUSHENIY) — на момент вызова. */
export function chtoNarusheno(world, kv) {
  const k = kv.kontrakt;
  const st = world.kvesty && world.kvesty.st[kv.id];
  const s = soblyudeno(k, chastCeli(k.cel));
  const ctx = { world, kv, st, sobytiya: [] };
  return Object.entries(s).filter(([, u]) => !proverit(u, ctx)).map(([key]) => key);
}

export const minSek = (sek) => `${Math.floor(sek / 60)}:${String(Math.floor(sek % 60)).padStart(2, '0')}`;
