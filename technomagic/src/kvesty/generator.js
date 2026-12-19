/*
 * ГЕНЕРАТОР КВЕСТОВ (этап 19, 27.10; план — docs/PLAN-STROYKI-2026-10-27.md,
 * строка 19, (а)). Даритель × проблема × условие из готовых частей
 * (src/kvesty/generator-chasti.js); набор задаётся зерном прохождения — в
 * каждом прохождении свой.
 *
 *   generirovat(zerno, level) → 3–5 обычных объектов формата квеста
 *     (docs/KVESTY-FORMAT.md): те же автоправила, что у файлов
 *     (tests/kvesty-generator.mjs гонит их через proveritFayl);
 *   zernoMira(world) — зерно прохождения: level.zernoKvestov (проверки) или
 *     случайное из crypto — Math.random не трогается, чтобы чужие прогоны
 *     с посеянным случаем шли как шли;
 *   dostupnyePuti(level, chast) — какими выпусками на этом прохождении
 *     получается хотя бы один исход (пусто — части не будет).
 *
 * ГЕНЕРАТОР НЕ ВЫДАЁТ КВЕСТ, КОТОРЫЙ НЕЛЬЗЯ ПРОЙТИ:
 *   — вещь есть на этом прохождении (level.objects, level.plomby, житель);
 *   — от старта до доски и от старта до клетки, откуда достаёт выпуск, есть
 *     путь по клеткам (тот же поиск, что у бота: 4 соседа, blocksMove);
 *   — у исхода есть выпуск, который влезает в руки этого прохождения
 *     (level.stack = rukDlya) из стихий этажа (level.elements);
 *   — условие совместимо хотя бы с одним таким выпуском («только водой» у
 *     квеста, где вода не решает, не выдаётся);
 *   — вещь не решает ни один квест, написанный руками (их клетки и пломбы).
 * Что бот действительно проходит — tests/kvesty-generator.mjs, k/N.
 */

import { blocksMove } from '../level/plitki.js';
import { obkhod } from './usloviya.js';
import { tekstStroki } from './stroki.js';
import { VESHCHI, ZAKAZCHIKI, USLOVIYA, SROKI, strokaSroka, U_DOSKI } from './generator-chasti.js';

export const KOD_GENERATORA = 29;
export const GEN = { skolkoOt: 3, skolkoDo: 5, sekNaKletku: 0.45, zapasSek: 45 };

/* Зерно → поток чисел (mulberry32, как придуманное прошлое в menyu.js). */
export function potok(zerno) {
  let a = zerno >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function zernoMira(world) {
  const l = world.level || {};
  if (Number.isFinite(l.zernoKvestov)) return l.zernoKvestov >>> 0;
  const c = globalThis.crypto;
  if (c && c.getRandomValues) return c.getRandomValues(new Uint32Array(1))[0];
  return (Date.now() ^ 0x5bd1e995) >>> 0;
}

/* Шагов по клеткам от from до любой из celi (или -1). */
export function shagov(level, from, celi) {
  const { w, h, tiles } = level;
  const cel = new Set(celi.map(([x, y]) => y * w + x));
  const start = from[1] * w + from[0];
  const dist = new Int32Array(w * h).fill(-1);
  dist[start] = 0;
  const q = [start];
  for (let i = 0; i < q.length; i += 1) {
    const at = q[i];
    if (cel.has(at)) return dist[at];
    const ax = at % w;
    const ay = (at / w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = ax + dx;
      const ny = ay + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const n = ny * w + nx;
      if (dist[n] >= 0 || blocksMove(tiles[n])) continue;
      dist[n] = dist[at] + 1;
      q.push(n);
    }
  }
  return -1;
}

const start = (level) => [Math.floor(level.spawn.x), Math.floor(level.spawn.y)];
const vokrug = ([x, y], r) => {
  const out = [];
  for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) out.push([x + dx, y + dy]);
  return out;
};
/* Откуда достаёт выпуск: у вещи — её список, у жителя — рядом с домом. */
export const otkudaChasti = (ch) => ch.otkuda || vokrug(ch.at, 2);

/* Вещь есть на этом прохождении? */
export function veshchEst(level, ch) {
  if (ch.zh) return Boolean(level.zhiteli && level.zhiteli[ch.zh.slice(3)]);
  if (ch.plomba) return (level.plomby || []).some((p) => p.id === ch.plomba);
  return (level.objects || []).some((o) => o.vid === ch.vid && Math.floor(o.x) === ch.at[0] && Math.floor(o.y) === ch.at[1]);
}

/* Клетки, жители и пломбы, которые решают квесты, написанные руками. */
export function zanyatoRukami(level) {
  const kletki = new Set();
  const plomby = new Set();
  const zhiteli = new Set();
  for (const kv of level.kvesty || []) {
    obkhod((kv.ishody || []).map((i) => i.esli), (l) => {
      if (l.kletka) kletki.add(l.kletka.join(','));
      if (l.obekt && l.iz) kletki.add(l.iz.join(','));
      if (l.obekt && l.at) kletki.add(l.at.join(','));
      if (l.sobytie === 'plomba' && l.polya && l.polya.id) plomby.add(l.polya.id);
      if (l.zhitel && (l.lezhit || l.zhiv === false)) zhiteli.add(l.zhitel);
    });
  }
  return { kletki, plomby, zhiteli };
}

/* Выпуски, которыми на этом прохождении получается хоть один исход. */
export function dostupnyePuti(level, ch) {
  const ruk = level.stack || 1;
  const est = new Set(level.elements || []);
  const out = [];
  for (const i of ch.ishody) {
    for (const p of i.puti) if (p.length <= ruk && p.every((s) => est.has(s))) out.push({ isxod: i.id, p });
  }
  return out;
}

/* Можно ли части стать квестом на этом уровне; ответ — { puti, shagi } или null. */
export function chastProhodima(level, ch, zanyato = zanyatoRukami(level)) {
  if (!veshchEst(level, ch)) return null;
  if (ch.zh ? zanyato.zhiteli.has(ch.zh) : (zanyato.kletki.has(ch.at.join(',')) || (ch.plomba && zanyato.plomby.has(ch.plomba)))) return null;
  if (shagov(level, start(level), [U_DOSKI]) < 0) return null;
  const otk = otkudaChasti(ch).filter(([x, y]) => x >= 0 && y >= 0 && x < level.w && y < level.h && !blocksMove(level.tiles[y * level.w + x]));
  if (!otk.length || shagov(level, start(level), otk) < 0) return null;
  const puti = dostupnyePuti(level, ch);
  if (!puti.length) return null;
  return { puti, shagi: shagov(level, U_DOSKI, otk), otkuda: otk };
}

const vybrat = (r, spisok) => spisok[Math.floor(r() * spisok.length)];
function peremeshat(r, spisok) {
  const a = spisok.slice();
  for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const imyaZh = (level, id) => ((level.zhiteli && level.zhiteli[id.slice(3)]) || {}).imya || 'Житель';

/* Срок «за N с»: путь от доски до вещи шагом и запас на дело. */
export function srokDlya(shagi) {
  const nado = shagi * GEN.sekNaKletku + GEN.zapasSek;
  return SROKI.find((n) => n >= nado) || SROKI[SROKI.length - 1];
}

/* Квест из частей: обычный объект формата квеста. */
export function sobratKvest(level, ch, zakazchik, u, { puti, shagi, zerno = 0 }) {
  const n = u.za ? srokDlya(shagi) : null;
  const strokaU = u.za ? strokaSroka(n) : u.stroka;
  const problema = [ch.stroka, strokaU];
  const vidPuti = (isxod) => {
    const p = ch.ishody.find((i) => i.id === isxod).puti;
    return p.some((x) => x.length === 0) ? 'skrytnost' : 'hitrost';
  };
  const kv = {
    id: `gen-${ch.id}`,
    kod: KOD_GENERATORA,
    etazh: 'derevnya2',
    imya: `ОБЪЯВЛЕНИЕ: ${ch.imya}`.toUpperCase(),
    gildiya: null,
    nit: null,
    dayot: null,
    zakazchik,
    doska: `gen.${ch.id}`,
    must: false,
    blind: false,
    problema,
    zona: ch.zona,
    nagrada: { vid: 'monety', monety: u.za ? 4 : 3 },
    ishody: ch.ishody.map((i) => ({
      id: i.id, esli: i.esli, vid: 'auto', ozhid: vidPuti(i.id),
      reakcii: [{ kto: zakazchik, to: 'replika', stroka: i.replika || 'kv.gen.spasibo' }],
    })),
    proval: [
      { esli: { zhitel: zakazchik, zhiv: false }, pochemu: 'dead' },
      ...(ch.provaly || []),
      u.proval(ch, n),
    ],
    ...(ch.podskazki ? { podskazki: ch.podskazki } : {}),
    gen: { zerno, chast: ch.id, uslovie: u.id, srok: n, puti: puti.map((x) => x.p), isxodyPuti: puti },
  };
  kv.objavlenie = `${imyaZh(level, zakazchik)}: ${tekstStroki(problema, level)}`;
  return kv;
}

/*
 * Набор квестов на прохождение: 3–5 частей по зерну, у каждой свой
 * заказчик (не сама цель) и условие, совместимое с её путями.
 */
export function generirovat(zerno, level, { chasti = VESHCHI } = {}) {
  const r = potok(zerno);
  const zanyato = zanyatoRukami(level);
  const kandidaty = [];
  for (const ch of peremeshat(r, chasti)) {
    const pr = chastProhodima(level, ch, zanyato);
    if (pr) kandidaty.push({ ch, pr });
  }
  const skolko = Math.min(kandidaty.length, GEN.skolkoOt + Math.floor(r() * (GEN.skolkoDo - GEN.skolkoOt + 1)));
  const zakazy = peremeshat(r, ZAKAZCHIKI.filter((z) => level.zhiteli && level.zhiteli[z.slice(3)]));
  const out = [];
  for (const { ch, pr } of kandidaty.slice(0, skolko)) {
    const zi = zakazy.findIndex((z) => z !== ch.zh);
    if (zi < 0) break;
    const zakazchik = zakazy.splice(zi, 1)[0];
    const puti = pr.puti.map((x) => x.p);
    const u = vybrat(r, USLOVIYA.filter((x) => x.mozhno(puti)));
    out.push(sobratKvest(level, ch, zakazchik, u, { puti: pr.puti, shagi: pr.shagi, zerno }));
  }
  return out;
}
