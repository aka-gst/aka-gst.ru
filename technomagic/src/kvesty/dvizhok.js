/*
 * КВЕСТЫ — ДВИЖОК (27.10; формат — docs/KVESTY-KAK-DELAT.md §8, памятка —
 * docs/KVESTY-FORMAT.md, проверка — tests/kvesty.mjs и tests/kvesty-perenos.mjs).
 *
 * Квест — файл данных src/kvesty/<id>.js (export default { … }), список
 * файлов — src/kvesty/vse.js (собирает tools/kvesty.mjs). Движок один:
 * каждый кадр смотрит события кадра и состояние мира и зовёт тот же журнал
 * (src/zadaniya.js, stepQuests через questStep). Журнал, коды счётчика и
 * экран журнала — прежние.
 *
 * КАК КВЕСТ ВСТАЁТ В МИР (nachatKvesty, при сборке жителей):
 *   даритель с шаблоном (level.zhiteli[клетка].zadanie) — квест ПРИВЯЗАН к
 *     его заданию: id журнала zad:<клетка>, разговор, награда и название —
 *     шаблонные, как были; движок забирает только «сделано / провалено»
 *     (шаблон его больше не засчитывает — zh.kvestyKlyuchi);
 *   даритель без шаблона — движок сам заводит задание журнала kv:<id> и
 *     разговор дарителя (problema — строка поручения), награду отдаёт по
 *     «Беру» (nagradaKvesta);
 *   без дарителя (dayot: null) — kv:<id>, взять нельзя, засчитывается
 *     вслепую (blind).
 *   vidno «нет» в этом прохождении — задания нет вовсе (у шаблонного
 *     дарителя снимается и разговор о нём). vidno смотрится ОДИН раз, на
 *     старте мира (прохождение, прошлое, книжка).
 *   otkryt — условие ПО ХОДУ игры (образ, карма, исход другого квеста):
 *     пока неверно, задания нет ни в журнале, ни в разговоре дарителя;
 *     стало верно — заводится (событие kvest-otkryt) и больше не закрывается.
 *     Только у дарителя без шаблона.
 *
 * КАЖДЫЙ КАДР (stepKvesty, из updateResidents — там же, где шаблоны: событие
 * журнала этого кадра успевают увидеть образ, навыки, рассказчик):
 *   1. события кадра (и поздние прошлого кадра) — в ленту;
 *   2. взятый (или blind, ещё не взятый) — исходы по порядку: первый, чьё
 *      условие верно, — «сделано» с видом решения (vid: 'auto' — вывод из
 *      событий от взятия до исхода, vyvestiVid); последствия mir, uliki,
 *      реакции, рассказчик; флаг kv:<id>/<исход> — по нему другие квесты
 *      знают, чем кончилось (условие { flag }); nagrada исхода заменяет
 *      награду квеста, vstrecha — строка дарителя при следующем разговоре;
 *   3. взятый — провалы по порядку: условие верно — «провалено», pochemu в
 *      журнал, флаг kv:<id>/proval, улики всех исходов — «не сбудется»;
 *   4. взятый (и вслепую без дарителя — рассказчик ведёт сам) — подсказки
 *      лестницей: следующая — только после предыдущей, по застреванию
 *      (zastryal, promahi) или условию по миру, а не по таймеру.
 *
 * С ДОСКИ ОБЪЯВЛЕНИЙ (этап 19): квесты мира сверх уровня — сгенерированные по
 * зерну прохождения (src/kvesty/generator.js) и принятый контракт
 * (src/kvesty/kontrakt.js) — лежат в world.kvesty.dop (данные мира, снимок
 * их копирует). У такого квеста нет дарителя (dayot: null), есть doska —
 * id объявления: квест ЗАВОДИТСЯ И БЕРЁТСЯ, когда герой прочёл объявление
 * у доски (событие zapiska, src/derevnya2/mesta.js), — до того его нет ни в
 * журнале, ни в мире. Награду платит сбыт сразу по исходу. Контракт
 * берётся сразу при принятии кода (dobavitKvest, vzyat: true).
 *
 * ПОЛОМКИ ДЛЯ ПРОВЕРКИ: KVESTY.on = false — движок молчит, перенесённые
 * квесты не засчитываются никогда (tests/kvesty-perenos.mjs обязан
 * покраснеть); KVESTY.perenos = false — перенесённые квесты снова
 * засчитывает шаблон (старый путь, для сравнения «до и после»).
 *
 * ГЕРОЙ НЕ ОДИН: условия «рядом», «застрял» и события героя смотрят на
 * geroi(world) (usloviya.js). Где без world.player нельзя — сказано на месте.
 */

import { TILE_SIZE } from '../level.js';
import { quest, approach, KINDS, STATE, QUEST_CODE_KVESTOV } from '../zadaniya.js';
import { derevoZhitelya, idZadaniya, vydatNagradu } from '../zhiteli/shablony.js';
import { stepQuests } from '../zadaniya.js';
import { generirovat, zernoMira } from './generator.js';
import { proverit, obkhod, geroi, preduprediOdinRaz } from './usloviya.js';
import { tekstStroki } from './stroki.js';
import { slit, kvestDlya, kvestyEtazha } from './dannye.js';
import { postavitFlag } from '../pamyat/reestr.js';
import { uskorPodskazki } from '../pamyat/proshchenie.js';
import { flagIskhoda, flagProvala, nesbudetsya, posledstviya, rasskazchikSkazhet, adresaty, skazatPodskazku, REAKCII_KVESTA } from './posledstviya.js';

/* generator — квесты с доски по зерну прохождения (этап 19); false — их нет
   (прежний мир, для сравнения и для проверок, которым они мешают). */
export const KVESTY = { on: true, perenos: true, generator: true };

const T = TILE_SIZE;
const LENTA_MAX = 3000;

/* Какие события держит лента: признаки вида решения и подсказок. */
export const PRIZNAKI = {
  razgovor: new Set(['prosba-sdelal']),
  boi: new Set(['kill', 'oglushen', 'slam']),
  hitrost: new Set(['ignite', 'vspyhnul', 'altered', 'chain', 'tok', 'panel', 'soaked', 'doused', 'frozen', 'gust', 'razdul',
    'obekt-podzhog', 'obekt-zagorelsya', 'obekt-zazhzhen', 'maslo-vspyhnul', 'crystal', 'boulder', 'shocked-self']),
  deystviya: new Set(['push', 'fling', 'nosha', 'shoved', 'obekt-tolkaet', 'obekt-oprokinut', 'obekt-upal']),
};
/* hay, ugli, boulder, barrel — чем ушла клетка (пламя, прогорела, удар, вода):
   та же пара «altered + последствие на месте», что в src/zhurnal-mira.js. */
const LENTA_TIPY = new Set(['spot', 'daemon', 'staff', 'candle-lit', 'maslo', 'power', 'hay', 'ugli', 'barrel', ...Object.values(PRIZNAKI).flatMap((s) => [...s])]);

/* =========================================================
   СТАРТ МИРА
   ========================================================= */

const klyuchZhitelya = (id) => (typeof id === 'string' && id.startsWith('zh:') ? id.slice(3) : null);

/*
 * Зовётся из initResidents (src/zhiteli/mir.js) после того, как задания
 * шаблонов заведены. Мир: world.kvesty — только данные (снимок кольца и
 * сохранения копируют его как есть, src/kolco/snimok.js).
 */
export function nachatKvesty(world) {
  const level = world.level || {};
  const spisok = level.kvesty || [];
  const zh = world.zhiteli;
  if (!spisok.length || !zh) { world.kvesty = null; return; }
  world.kvesty = { st: {}, lenta: [], pozdnie: [], videl: 0, nachalo: {}, obekty: {}, poryadok: [], nagrady: {}, zhdut: [], dop: [], objavleniya: [] };
  zh.kvestyKlyuchi = zh.kvestyKlyuchi || {};
  if (zh.defs === undefined || !Array.isArray(zh.defs)) zh.defs = [];
  /* zh.defs мог быть общим списком QUESTS — свой экземпляр. */
  zh.defs = zh.defs.slice();
  for (const kv of spisok) {
    const k = { world, kv, st: null, sobytiya: [] };
    const vidno = kv.vidno === undefined ? true : proverit(kv.vidno, k);
    const key = klyuchZhitelya(kv.dayot);
    const z = key && zh.izRedaktora && zh.izRedaktora[key];
    const shablon = Boolean(z && z.zadanie && z.zadanie.shablon);
    const perenesyon = shablon && KVESTY.perenos;
    if (shablon && !KVESTY.perenos) continue;
    if (!vidno) {
      if (perenesyon) ubratZadanie(world, key, z);
      continue;
    }
    let jid;
    if (perenesyon) {
      jid = idZadaniya(key);
      zh.kvestyKlyuchi[key] = kv.id;
      if (kv.otkryt !== undefined) preduprediOdinRaz(`otkryt:${kv.id}`, `квест ${kv.id}: otkryt у дарителя с шаблоном не работает — задание открыто сразу`);
    } else {
      jid = `kv:${kv.id}`;
      /* Откроется по ходу игры — ждёт (zhdut), в журнал пока не идёт. */
      if (kv.otkryt !== undefined && !proverit(kv.otkryt, k)) {
        world.kvesty.zhdut.push({ id: kv.id, jid, key });
        continue;
      }
      zavestiZadanie(world, kv, jid, key, z);
    }
    if (kv.kod) QUEST_CODE_KVESTOV.set(jid, kv.kod);
    world.kvesty.st[kv.id] = { jid, ot: null, isxod: null, podskazka: 0, zastryal: 0, promahi: 0, podskT: 0 };
    world.kvesty.poryadok.push(kv.id);
    privyazat(world, kv);
  }
  /* Объявления на доске (этап 19): набор по зерну прохождения. */
  if (KVESTY.generator && level.mesta2 && level.mesta2.doska) {
    const zerno = zernoMira(world);
    world.kvesty.zerno = zerno;
    for (const kv of generirovat(zerno, level)) dobavitKvest(world, kv);
  }
}

/*
 * Квест сверх уровня (этап 19): сгенерированный или контракт. С doska — ждёт
 * своего объявления на доске; vzyat — заводится и берётся сразу (контракт:
 * игрок сам принял код). Ответ — id журнала или null (такой уже есть).
 */
export function dobavitKvest(world, kv, { vzyat = false } = {}) {
  const kvs = world.kvesty;
  if (!kvs || kvestPoId(world, kv.id)) return null;
  const jid = `kv:${kv.id}`;
  kvs.dop.push(kv);
  kvs.nuzhnye = null;
  /* Клетки и вещи — какими были, когда квест появился в мире (у доски — на
     старте мира, у контракта — при принятии кода). */
  privyazat(world, kv);
  if (kv.doska && kv.objavlenie) kvs.objavleniya.push({ id: kv.doska, tekst: kv.objavlenie, kvest: kv.id });
  if (!vzyat) {
    kvs.zhdut.push({ id: kv.id, jid, key: null, doska: kv.doska || null });
    return jid;
  }
  zavestiIVzyat(world, kv, jid);
  return jid;
}

function zavestiIVzyat(world, kv, jid) {
  const kvs = world.kvesty;
  zavestiZadanie(world, kv, jid, null, null);
  if (kv.kod) QUEST_CODE_KVESTOV.set(jid, kv.kod);
  kvs.st[kv.id] = { jid, ot: null, isxod: null, podskazka: 0, zastryal: 0, promahi: 0, podskT: 0 };
  kvs.poryadok.push(kv.id);
  const zh = world.zhiteli;
  const out = stepQuests(zh.log, { type: 'take', id: jid, t: world.time }, zh.defs);
  if (out.rejected) return;
  zh.log = out.log;
  for (const e of out.events) world.events.push(e);
}

/* Шаблонное задание в этом прохождении не выдаётся: разговор без него. */
function ubratZadanie(world, key, z) {
  const zh = world.zhiteli;
  const jid = idZadaniya(key);
  zh.defs = zh.defs.filter((d) => d.id !== jid);
  const { [jid]: ubrano, ...ostalnye } = zh.log.entries;
  zh.log = { entries: ostalnye };
  zh.kvestyKlyuchi[key] = 'skryt';
  const civ = (world.civilians || []).find((c) => c.resident && c.resident.id === `zh:${key}`);
  if (civ) civ.resident.tree = derevoZhitelya(key, { ...z, zadanie: null }, (world.level.prosby && world.level.prosby[key]) || null);
}

/* Задание журнала и разговор дарителя — из файла квеста. */
function zavestiZadanie(world, kv, jid, key, z) {
  const zh = world.zhiteli;
  const problema = tekstStroki(kv.problema, world.level) || '';
  const def = quest({
    id: jid,
    title: String(kv.imya || kv.id).toUpperCase().slice(0, 48),
    giver: kv.dayot || null,
    must: Boolean(kv.must),
    brief: kv.brief || problema,
    approaches: (kv.ishody || []).map((i) => approach(i.vid && i.vid !== 'auto' ? i.vid : (i.ozhid || 'hitrost'), i.id)),
    requires: kv.requires || {},
    blind: Boolean(kv.blind) || (!kv.dayot && !kv.doska && !kv.kontrakt),
  });
  zh.defs.push(def);
  if (kv.nagrada) world.kvesty.nagrady[jid] = kv.nagrada;
  zh.log = { entries: { ...zh.log.entries, [jid]: { state: STATE.open, solution: null, at: null, why: null } } };
  if (!key) return;
  const civ = (world.civilians || []).find((c) => c.resident && c.resident.id === kv.dayot);
  if (!civ) {
    preduprediOdinRaz(`dayot:${kv.id}`, `квест ${kv.id}: дарителя ${kv.dayot} на этаже нет — взять его нельзя`);
    return;
  }
  const zapis = z || { imya: civ.resident.name };
  const tree = derevoZhitelya(key, { ...zapis, zadanie: { shablon: '_kvest', nagrada: kv.nagrada || null } },
    (world.level.prosby && world.level.prosby[key]) || null, { prosba: problema || '…', resheniya: def.approaches, qid: jid });
  vstrechiIshodov(world, kv, jid, tree);
  civ.resident.tree = tree;
}

/* Строка дарителя по исходу (vstrecha): при первом разговоре после исхода,
   вместо «Сделал! Держи» — до награды; без награды — один раз. */
function vstrechiIshodov(world, kv, jid, tree) {
  const flagNagrady = `${jid}:nagrada`;
  const nagrada = tree.nodes && tree.nodes.nagrada;
  for (const i of [...(kv.ishody || [])].reverse()) {
    if (!i.vstrecha) continue;
    const tekst = tekstStroki(i.vstrecha, world.level);
    if (!tekst) { preduprediOdinRaz(`stroka:${i.vstrecha}`, `квест ${kv.id}: строки встречи «${i.vstrecha}» нет`); continue; }
    const uzel = `vstrecha-${i.id}`;
    const flagIsxoda = flagIskhoda(kv.id, i.id);
    tree.nodes[uzel] = nagrada ? { ...nagrada, say: tekst } : { say: tekst, choices: [{ id: 'ok', text: 'Ладно.', do: [{ flag: flagNagrady }], next: null }] };
    tree.start.unshift({ if: { all: [{ flag: flagIsxoda }, { not: { flag: flagNagrady } }] }, node: uzel });
  }
}

/* Клетки «izmenilas» и вещи «iz»: запомнить, какими были на старте. */
function privyazat(world, kv) {
  const kvs = world.kvesty;
  const usloviya = [kv.vidno, ...(kv.ishody || []).map((i) => i.esli), ...(kv.proval || []).map((p) => p.esli), ...(kv.podskazki || []).map((p) => p.esli)];
  obkhod(usloviya, (leaf) => {
    if (leaf.kletka && leaf.izmenilas !== undefined) {
      const [x, y] = leaf.kletka;
      kvs.nachalo[`${x},${y}`] = world.tiles[y * world.w + x];
    }
    if (leaf.obekt && leaf.iz) {
      const [x, y] = leaf.iz;
      const o = (world.obekty || []).find((q) => q.vid === leaf.obekt && Math.floor(q.x / T) === x && Math.floor(q.y / T) === y);
      if (o) kvs.obekty[`${leaf.obekt}@${x},${y}`] = o.id;
      else preduprediOdinRaz(`obekt:${kv.id}:${leaf.obekt}@${x},${y}`, `квест ${kv.id}: вещи «${leaf.obekt}» в клетке ${x},${y} нет`);
    }
  });
}

/* =========================================================
   КАДР
   ========================================================= */

function vLentu(world, e) {
  if (!LENTA_TIPY.has(e.type) && !(world.kvesty.nuzhnye && world.kvesty.nuzhnye[e.type])) return;
  const lenta = world.kvesty.lenta;
  const p = world.player;
  lenta.push({
    type: e.type, t: world.time,
    id: e.id ?? null, by: e.by ?? null, kto: e.kto ?? null, player: e.player ?? null,
    x: typeof e.x === 'number' ? e.x : null, y: typeof e.y === 'number' ? e.y : null,
    el: Array.isArray(e.elements) ? e.elements.slice() : null,
    hit: e.hit ?? null, veshch: e.veshch ?? null, what: e.what ?? null, zhitel: e.zhitel ?? null, ogon: e.ogon ?? null,
    tile: e.tile ?? null, kind: e.kind ?? null,
    /* Где был герой (выпуск — для «промахов» рядом). Отряд: world.player — первый герой. */
    px: p ? p.x : null, py: p ? p.y : null,
  });
  if (lenta.length > LENTA_MAX) lenta.splice(0, lenta.length - LENTA_MAX);
}

/* Типы, которые квесты этажа спрашивают в «bylo» (лента держит и их). */
function nuzhnyeTipy(world) {
  const out = {};
  for (const kv of kvestyMira(world)) {
    obkhod([...(kv.ishody || []).map((i) => i.esli), ...(kv.proval || []).map((p) => p.esli), ...(kv.podskazki || []).map((p) => p.esli)],
      (leaf) => { if (leaf.bylo) out[leaf.bylo] = true; });
  }
  return out;
}

/* Квесты мира: уровня и сверх него (доска, контракт — world.kvesty.dop). */
const kvestyMira = (world) => [...(world.level.kvesty || []), ...((world.kvesty && world.kvesty.dop) || [])];
const kvestPoId = (world, id) => kvestyMira(world).find((kv) => kv.id === id);
const dayotCiv = (world, kv) => (kv.dayot ? (world.civilians || []).find((c) => c.resident && c.resident.id === kv.dayot) || null : null);
const sostoyanieZhurnala = (world, jid) => {
  const e = world.zhiteli && world.zhiteli.log.entries[jid];
  return e ? e.state : null;
};

export function stepKvesty(world, dt, questStep) {
  const kvs = world.kvesty;
  if (!kvs || !KVESTY.on) return;
  if (!kvs.nuzhnye) kvs.nuzhnye = nuzhnyeTipy(world);
  const sobytiya = [...kvs.pozdnie, ...world.events];
  kvs.pozdnie = [];
  for (const e of sobytiya) vLentu(world, e);
  otkrytZhdushchie(world, sobytiya);
  for (const id of kvs.poryadok) {
    const kv = kvestPoId(world, id);
    const st = kvs.st[id];
    if (!kv || !st) continue;
    const s = sostoyanieZhurnala(world, st.jid);
    /* Провалил не движок, а жители (даритель погиб — шаблон или журнал сами
       ставят «провалено» раньше нас): улики квеста всё равно «не сбудется»
       (карта мыслей, этап 10). Повтор не пишется — книжка сверяет статус. */
    if (s === STATE.failed && !st.nesbudetsya) {
      st.nesbudetsya = true;
      const e = world.zhiteli.log.entries[st.jid];
      nesbudetsya(world, kv, { pochemu: (e && e.why) || 'proval' });
    }
    if (s === null || s === STATE.done || s === STATE.failed) continue;
    const vzyat = s === STATE.taken;
    const vslepuyu = s === STATE.open && (kv.blind || (!kv.dayot && !kv.doska && !kv.kontrakt));
    if (!vzyat && !vslepuyu) continue;
    if (st.ot === null) {
      const e = world.zhiteli.log.entries[st.jid];
      st.ot = vzyat && e && typeof e.at === 'number' ? e.at : 0;
    }
    const k = { world, kv, st, sobytiya, sostoyanie: s, dayot: dayotCiv(world, kv) };
    /* Исходы — первый верный. */
    let sdelano = false;
    for (const isxod of kv.ishody || []) {
      if (!proverit(isxod.esli, k)) continue;
      const vid = isxod.vid && isxod.vid !== 'auto' ? isxod.vid : vyvestiVid(world, kv, st);
      if (questStep(world, { type: 'done', id: st.jid, solution: vid })) {
        st.isxod = isxod.id;
        postavitFlag(world, flagIskhoda(kv.id, isxod.id));
        /* Награда исхода — только у задания из файла (шаблонному — шаблонная). */
        if (isxod.nagrada && st.jid.startsWith('kv:')) world.kvesty.nagrady[st.jid] = isxod.nagrada;
        world.events.push({ type: 'kvest-isxod', kvest: kv.id, isxod: isxod.id, vid, doVzyatiya: s === STATE.open });
        /* Доска и контракт: дарителя нет — сбыт платит сразу; контракт —
           итог и время от принятия (src/kvesty/kontrakt.js). */
        if ((kv.doska || kv.kontrakt) && st.jid.startsWith('kv:')) vydatNagradu(world, st.jid);
        if (kv.kontrakt) world.events.push({ type: 'kontrakt-itog', kvest: kv.id, isxod: isxod.id, sek: Math.max(0, world.time - (st.ot || 0)) });
        posledstviya(world, kv, isxod, k);
      }
      sdelano = true;
      break;
    }
    if (sdelano) continue;
    /* Не взятый у дарителя (blind) — только исходы. Без дарителя квест
       взять нельзя, он ведётся вслепую целиком: провалы и подсказки (затравка
       рассказчика) — как у взятого. */
    if (!vzyat && kv.dayot) continue;
    /* Провалы. */
    let provalen = false;
    for (const p of kv.proval || []) {
      if (!proverit(p.esli, k)) continue;
      if (questStep(world, { type: 'fail', id: st.jid, why: p.pochemu || 'proval' })) {
        postavitFlag(world, flagProvala(kv.id));
        st.nesbudetsya = true;
        nesbudetsya(world, kv, p);
        if (p.rasskazchik) rasskazchikSkazhet(world, kv, p.rasskazchik);
      }
      provalen = true;
      break;
    }
    if (provalen) continue;
    podskazki(world, kv, st, k, dt);
  }
  kvs.videl = world.events.length;
}

/* Квесты, что ждут условия otkryt: стало верно — завести задание. С доски —
   ждут, когда герой прочтёт их объявление: тогда заводятся и берутся. */
function otkrytZhdushchie(world, sobytiya = []) {
  const kvs = world.kvesty;
  if (!kvs.zhdut.length) return;
  const zh = world.zhiteli;
  for (const w8 of kvs.zhdut.slice()) {
    const kv = kvestPoId(world, w8.id);
    if (!kv) continue;
    if (w8.doska) {
      if (!sobytiya.some((e) => e.type === 'zapiska' && e.id === w8.doska)) continue;
      kvs.zhdut.splice(kvs.zhdut.indexOf(w8), 1);
      zavestiIVzyat(world, kv, w8.jid);
      world.events.push({ type: 'kvest-otkryt', kvest: kv.id, doska: true });
      continue;
    }
    if (!proverit(kv.otkryt, { world, kv, st: null, sobytiya: [] })) continue;
    kvs.zhdut.splice(kvs.zhdut.indexOf(w8), 1);
    const z = w8.key && zh.izRedaktora && zh.izRedaktora[w8.key];
    zavestiZadanie(world, kv, w8.jid, w8.key, z);
    if (kv.kod) QUEST_CODE_KVESTOV.set(w8.jid, kv.kod);
    kvs.st[kv.id] = { jid: w8.jid, ot: null, isxod: null, podskazka: 0, zastryal: 0, promahi: 0, podskT: 0 };
    kvs.poryadok.push(kv.id);
    privyazat(world, kv);
    world.events.push({ type: 'kvest-otkryt', kvest: kv.id });
  }
}

/* Конец кадра (src/mir/shag.js): события, пришедшие после квестов, — в
   следующий кадр, чтобы ни одно не пропало. */
export function dosobratKvesty(world) {
  const kvs = world.kvesty;
  if (!kvs) return;
  if (world.events.length > kvs.videl) kvs.pozdnie = world.events.slice(kvs.videl);
  kvs.videl = 0;
}

/* =========================================================
   ВИД РЕШЕНИЯ: вывод из событий от взятия до исхода
   ========================================================= */

const vZone = (zona, e) => !zona || typeof e.x !== 'number'
  || (Math.floor(e.x / T) >= zona[0] && Math.floor(e.x / T) <= zona[2] && Math.floor(e.y / T) >= zona[1] && Math.floor(e.y / T) <= zona[3]);
const otGeroya = (e) => e.by === 'player' || e.player === true;

/*
 * Порядок при совпадении признаков (docs/KVESTY-KAK-DELAT.md §8): разговор,
 * бой, хитрость стихиями или действия (что решало — последнее из них в зоне
 * квеста), скрытность. Скрытность — признак отсутствия: героя не заметили.
 * Ничего не было, а заметили — «бой» (как шаблон «сходи»: шёл напролом).
 */
export function vyvestiVid(world, kv, st) {
  const ot = st.ot || 0;
  const lenta = world.kvesty.lenta.filter((e) => e.t >= ot);
  const zona = kv.zona || null;
  if (lenta.some((e) => PRIZNAKI.razgovor.has(e.type) && vZone(zona, e))) return 'razgovor';
  if (lenta.some((e) => (e.type === 'kill' && otGeroya(e)) || e.type === 'oglushen' || e.type === 'slam' || (e.type === 'staff' && e.hit === 'guard'))) return 'boi';
  for (let i = lenta.length - 1; i >= 0; i -= 1) {
    const e = lenta[i];
    if (!vZone(zona, e)) continue;
    if (PRIZNAKI.hitrost.has(e.type) || (e.type === 'candle-lit' && !e.zhitel) || (e.type === 'maslo' && e.ogon)) return 'hitrost';
    if (PRIZNAKI.deystviya.has(e.type) || (e.type === 'staff' && e.veshch)) return 'deystviya';
  }
  return lenta.some((e) => e.type === 'spot') ? 'boi' : 'skrytnost';
}

/* =========================================================
   ПОДСКАЗКИ ЛЕСТНИЦЕЙ
   ========================================================= */

const ryadomLi = (world, r) => !r || geroi(world).some((g) => g.alive !== false && Math.hypot(g.x - (r[0] + 0.5) * T, g.y - (r[1] + 0.5) * T) <= r[2] * T);

function podskazki(world, kv, st, k, dt) {
  const list = kv.podskazki || [];
  const p = list[st.podskazka];
  if (!p) return;
  const leaf = poiskListaPodskazki(p.esli);
  const r = leaf ? leaf.ryadom : null;
  /* Прощение (src/pamyat/proshchenie.js): где герой умер дважды, лестница
     подсказок идёт быстрее — застревание копится вдвое. */
  if (ryadomLi(world, r)) st.zastryal += dt * uskorPodskazki(world);
  st.promahi = world.kvesty.lenta.filter((e) => e.type === 'daemon' && e.t >= Math.max(st.ot || 0, st.podskT)
    && (!leaf || !leaf.stihiya || (e.el || []).includes(leaf.stihiya))
    && (!r || Math.hypot((e.px || 0) - (r[0] + 0.5) * T, (e.py || 0) - (r[1] + 0.5) * T) <= r[2] * T)).length;
  if (!proverit(p.esli, k)) return;
  const civ = p.kto === 'rasskazchik' ? null : adresaty(world, kv, p.kto || 'dayot')[0] || null;
  skazatPodskazku(world, kv, p, civ);
  st.podskazka += 1;
  st.zastryal = 0;
  st.promahi = 0;
  st.podskT = world.time;
}

function poiskListaPodskazki(esli) {
  let najden = null;
  obkhod(esli, (leaf) => { if (!najden && (leaf.zastryal !== undefined || leaf.promahi !== undefined)) najden = leaf; });
  return najden;
}

/* =========================================================
   НАГРАДА ЗАДАНИЯ ИЗ ФАЙЛА (дарителю без шаблона)
   ========================================================= */

/* Награда квеста по id журнала: { vid, … } как у шаблона, или null
   (отдаёт vydatNagradu в src/zhiteli/shablony.js по «Беру»). */
export const nagradaKvesta = (world, jid) => (world.kvesty && world.kvesty.nagrady[jid]) || null;

/* Для проверок и отладки: что движок знает о квесте сейчас. */
export function kvestSeychas(world, id) {
  const st = world.kvesty && world.kvesty.st[id];
  if (!st) return null;
  return { jid: st.jid, sostoyanie: sostoyanieZhurnala(world, st.jid), isxod: st.isxod, podskazka: st.podskazka };
}

export { KINDS, slit, kvestDlya, kvestyEtazha, flagIskhoda, flagProvala, REAKCII_KVESTA };
