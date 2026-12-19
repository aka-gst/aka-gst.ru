/*
 * КВЕСТЫ — ЯЗЫК УСЛОВИЙ (27.10, docs/KVESTY-KAK-DELAT.md §8 «Язык условий»;
 * памятка — docs/KVESTY-FORMAT.md).
 *
 * Условие — данные. Язык разговоров (src/razgovory.js, testCond) берётся
 * целиком: flag, not, all, any, coins, quest, wanted, alarm, saw, crime,
 * witness. Сверху — условия по МИРУ. Ни одного условия по нажатию: ключи
 * ввода (ZAPRESHCHENO) движок не знает, проверка файлов квестов их ловит
 * (tests/kvesty.mjs, правило 3).
 *
 * Лист условия — объект с ОДНИМ главным ключом и уточнениями:
 *   { sobytie: 'tip', gde?: [x0,y0,x1,y1], kto?: 'igrok' | 'zh:x,y' | […], i?: условие }
 *                     в ЭТОМ кадре было событие (w.events) в прямоугольнике клеток;
 *                     polya: { поле: значение } — у события такие поля (ogon: true)
 *   { bylo: 'tip', gde?, kto? }      такое событие было с начала слежки за квестом
 *                                    (взято; для blind — с начала мира)
 *   { kletka: [x,y], est?: 'TILE'|[…], ne?: 'TILE'|[…], gorit?: bool, izmenilas?: bool }
 *   { obekt: 'vid', iz?: [x,y], at?: [x,y], lezhit?, zhiv?, gorit? }
 *                                    вещь-объект (src/obekty/) или свеча (props)
 *   { zhitel: 'zh:x,y', zhiv?, lezhit?, gde? }
 *   { obraz: { kto, cherta, sila: '>0.5', ist?: 'videl'|'slukh', svezhee?: true } }
 *                                    каким житель видит героя; ist — видел сам или
 *                                    слышал; svezhee — черта новее взятия квеста
 *   { karma: '<0' | '>=0' }          счёт кармы героя (src/karma.js: −1 за жизнь)
 *   { karma: 'znaet', kto: 'zh:x,y' }   этот житель знает кровь на герое
 *   { strazh: [x,y], zhiv?, lezhit?, gde?, ushyol?: n, tushit? }  пост — первая точка маршрута
 *                                    (src/mir/post-strazha.js), не текущий home
 *                                    страж, чей пост — клетка [x,y]: жив, лежит,
 *                                    стоит в прямоугольнике, ушёл с поста дальше n
 *                                    клеток, несёт воду тушить
 *   { geroy: [x0,y0,x1,y1] }         кто-то из героев сейчас в прямоугольнике
 *   { znanie: 'kod' }                герой знает (замки этажа и записная книжка)
 *   { cep: 'id', vkl: bool }         цепь под током или нет
 *   { prohod: 2 | [1,2] }            номер прохождения
 *   { ruk: '>=2' }                   сколько рук (стихий за выпуск)
 *   { proshloe: 'id' }               событие прошлых прохождений (src/derevnya2/proshloe.js)
 *   { do: 'vzyato' }                 исход наступил раньше, чем квест взяли
 *   { zastryal: с, ryadom?: [x,y,r] }   для подсказок: столько секунд рядом без исхода
 *   { promahi: n, stihiya?, ryadom? }   для подсказок: столько выпусков стихией рядом
 *   { zvanie: 'vor' | […] }          звание героя (src/navyki/zvanie.js); список — любое
 *   { fonar: 'id', gorit?: bool }    фонарь Монтёров под током (src/vor/fonari.js)
 *   { vypustil: 'fire' | […] }       с начала слежки за квестом герой выпускал хоть
 *                                    одну из этих стихий (этап 19: «одной стихией»,
 *                                    «без огня», «без стихий» — провал по нему)
 *   { proshlo: '>90' }               секунд мира с начала слежки (взятия) — «за N с»
 *   { chas: [6, 9] }                 часы деревни (src/chasy.js): окно часов
 *                                    (через полночь — [22, 6]); 'noch' или
 *                                    ['vecher', 'noch'] — часть суток; '>=9' —
 *                                    сравнение. Этаж без часов — «нет» и
 *                                    console.warn один раз (свод 7р)
 *   { sgorelo: [x0,y0,x1,y1], dolya?: '>=0.25' }
 *                                    сгорело (или разбито) в прямоугольнике:
 *                                    доля горючих на старте этажа клеток,
 *                                    которых больше нет такими (по умолчанию
 *                                    — хоть одна)
 *
 * ГЕРОЙ НЕ ОДИН (кооператив и отряд — на будущее): «кто-то из героев» —
 * geroi(world); событие героя — kto: 'igrok'. Сейчас героев один, world.player.
 */

import { TILE, TILE_SIZE } from '../level.js';
import { testCond } from '../razgovory.js';
import { znaetLi } from './knizhka.js';
import { zvanieGeroya } from '../navyki/zvanie.js';
import { fonarGorit } from '../vor/fonari.js';
/* Пост стража — первая точка маршрута, не текущий home (src/mir/post-strazha.js). */
import { naPostu } from '../mir/post-strazha.js';
/* Часы деревни (этап 18). */
import { chasyVkl, chasSovpal } from '../chasy.js';
import { predmetKletki } from '../level/plitki.js';

const T = TILE_SIZE;

/* Ключи языка разговоров — их проверяет testCond. */
export const KLYUCHI_RAZGOVORA = ['flag', 'coins', 'quest', 'wanted', 'alarm', 'saw', 'crime', 'witness'];
/* Главные ключи условий по миру. */
export const KLYUCHI_MIRA = ['sobytie', 'bylo', 'kletka', 'obekt', 'zhitel', 'obraz', 'znanie', 'cep', 'prohod', 'ruk', 'proshloe', 'do', 'zastryal', 'promahi',
  'karma', 'strazh', 'geroy', 'zvanie', 'fonar', 'chas', 'sgorelo'];
/* Этап 19 (генератор квестов и контракты): отдельной строкой — список выше
   правят и соседние этапы. */
KLYUCHI_MIRA.push('vypustil', 'proshlo');
/* Объявлены, но в мире их ещё нет: «нет» и предупреждение. С 27.10 (этап 18)
   пусто: часы деревни есть (src/chasy.js). Механизм оставлен для следующих. */
export const NET_V_MIRE = {};
/* Уточнения к главным ключам. */
export const UTOCHNENIYA = ['is', 'gde', 'kto', 'i', 'est', 'ne', 'gorit', 'izmenilas', 'iz', 'at', 'lezhit', 'zhiv', 'vkl', 'ryadom', 'stihiya',
  'polya', 'ushyol', 'tushit', 'dolya'];
/* Ввод: таких условий нет и не будет (правило 3 файла квеста). */
export const ZAPRESHCHENO = ['klik', 'knopka', 'nazhal', 'nazhatie', 'intent', 'klavisha', 'key', 'tap', 'click', 'press', 'button', 'input'];

const asList = (v) => (Array.isArray(v) ? v : [v]);
const kl = ([x, y]) => `${x},${y}`;
const centr = ([x, y]) => ({ x: (x + 0.5) * T, y: (y + 0.5) * T });
const vPryam = (r, px, py) => {
  const x = Math.floor(px / T);
  const y = Math.floor(py / T);
  return x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];
};

/* Герои мира: сейчас один (world.player), отряд — world.geroi. */
export const geroi = (world) => (world.geroi && world.geroi.length ? world.geroi : [world.player]);
const geroyId = (world, g) => (g === world.player ? 'player' : g.id);

/* Предупредить один раз за страницу (свод 7р: тихий пропуск запрещён). */
const PREDUPREZHDENO = new Set();
export function preduprediOdinRaz(klyuch, text) {
  if (PREDUPREZHDENO.has(klyuch)) return false;
  PREDUPREZHDENO.add(klyuch);
  console.warn(`квесты: ${text}`);
  return true;
}
export const skolkoPredupredil = () => PREDUPREZHDENO.size;

/* Сравнение «>0.5», «>=2», «<3», число — равенство. */
export function sravnit(znach, uslovie) {
  if (typeof uslovie === 'number') return znach === uslovie;
  const m = /^\s*(>=|<=|>|<|=|==)\s*(-?[\d.]+)\s*$/.exec(String(uslovie));
  if (!m) return false;
  const n = Number(m[2]);
  if (m[1] === '>') return znach > n;
  if (m[1] === '>=') return znach >= n;
  if (m[1] === '<') return znach < n;
  if (m[1] === '<=') return znach <= n;
  return znach === n;
}

const tileImya = (imya) => (typeof imya === 'number' ? imya : TILE[imya]);

/* Совпадает ли «кто» события. igrok — кто-то из героев. */
export function ktoSovpal(world, e, kto) {
  if (kto === undefined || kto === null) return true;
  return asList(kto).some((k) => {
    if (k === 'igrok') {
      if (e.by === 'player' || e.player === true) return true;
      const ids = geroi(world).map((g) => geroyId(world, g));
      return ids.includes(e.by) || ids.includes(e.kto);
    }
    return e.id === k || e.by === k || e.kto === k;
  });
}

function sobytieSovpalo(world, e, leaf) {
  if (e.type !== leaf.tip) return false;
  if (leaf.polya && Object.entries(leaf.polya).some(([k, v]) => e[k] !== v)) return false;
  if (leaf.gde) {
    if (typeof e.x !== 'number' || typeof e.y !== 'number') return false;
    if (!vPryam(leaf.gde, e.x, e.y)) return false;
  }
  return ktoSovpal(world, e, leaf.kto);
}

/* Квест-контекст: мир, квест, его состояние и события кадра. */
export function proverit(cond, k) {
  if (cond === false) return false;
  if (!cond || cond === true) return true;
  if (cond.all) return cond.all.every((c) => proverit(c, k));
  if (cond.any) return cond.any.some((c) => proverit(c, k));
  if (cond.not) return !proverit(cond.not, k);
  const glavnye = Object.keys(cond).filter((key) => !UTOCHNENIYA.includes(key));
  let ok = true;
  const razg = {};
  for (const key of glavnye) {
    if (KLYUCHI_RAZGOVORA.includes(key)) { razg[key] = cond[key]; continue; }
    if (NET_V_MIRE[key]) {
      preduprediOdinRaz(`${key}|${k.kv ? k.kv.id : '?'}`, `условие «${key}» — ${NET_V_MIRE[key]}; пока всегда «нет» (квест ${k.kv ? k.kv.id : '?'})`);
      return false;
    }
    if (!KLYUCHI_MIRA.includes(key)) {
      preduprediOdinRaz(`neizv:${key}|${k.kv ? k.kv.id : '?'}`, `неизвестное условие «${key}» — «нет» (квест ${k.kv ? k.kv.id : '?'})`);
      return false;
    }
    ok = ok && list(key, cond, k);
    if (!ok) return false;
  }
  if (Object.keys(razg).length) {
    if ('quest' in cond) razg.is = cond.is;
    ok = ok && testCond(razg, ctxRazgovora(k));
  }
  return ok;
}

/* Снимок для языка разговоров (то же, что ctxFor в zhiteli/mir.js). */
function ctxRazgovora(k) {
  const w = k.world;
  const zh = w.zhiteli || { flags: {}, log: { entries: {} } };
  const quests = {};
  for (const [id, entry] of Object.entries((zh.log && zh.log.entries) || {})) quests[id] = entry.state;
  const civ = k.dayot || null;
  const wt = civ && civ.witness;
  return {
    flags: zh.flags || {},
    coins: w.coinsLeft || 0,
    quests,
    wanted: zh.wanted,
    alarm: w.trevoga ? w.trevoga.state : 'calm',
    saw: Boolean(wt && wt.crime && wt.state !== 'hushed'),
    crime: wt && wt.crime ? wt.crime.kind : null,
    witness: wt ? wt.state : null,
  };
}

function list(key, c, k) {
  const w = k.world;
  switch (key) {
    case 'sobytie': {
      const leaf = { tip: c.sobytie, gde: c.gde, kto: c.kto, polya: c.polya };
      const est = (k.sobytiya || []).some((e) => sobytieSovpalo(w, e, leaf));
      return est && (!c.i || proverit(c.i, k));
    }
    case 'bylo': {
      const leaf = { tip: c.bylo, gde: c.gde, kto: c.kto, polya: c.polya };
      const ot = k.st && k.st.ot !== null && k.st.ot !== undefined ? k.st.ot : 0;
      const est = (w.kvesty ? w.kvesty.lenta : []).some((e) => e.t >= ot && sobytieSovpalo(w, e, leaf));
      return est && (!c.i || proverit(c.i, k));
    }
    case 'kletka': {
      const [x, y] = c.kletka;
      if (x < 0 || y < 0 || x >= w.w || y >= w.h) return false;
      const at = y * w.w + x;
      const tile = w.tiles[at];
      if (c.est !== undefined && !asList(c.est).map(tileImya).includes(tile)) return false;
      if (c.ne !== undefined && asList(c.ne).map(tileImya).includes(tile)) return false;
      if (c.gorit !== undefined && Boolean(w.khim && w.khim.gorit && w.khim.gorit[at]) !== c.gorit) return false;
      if (c.izmenilas !== undefined) {
        const bylo = w.kvesty && w.kvesty.nachalo[kl(c.kletka)];
        if (bylo === undefined) return false;
        if ((tile !== bylo) !== c.izmenilas) return false;
      }
      return true;
    }
    case 'obekt': return obekt(c, k);
    case 'zhitel': {
      const civ = (w.civilians || []).find((b) => b.resident && b.resident.id === c.zhitel);
      if (c.zhiv !== undefined && Boolean(civ && civ.alive) !== c.zhiv) return false;
      if (!civ) return c.zhiv === false;
      if (c.lezhit !== undefined && (civ.downed > 0) !== c.lezhit) return false;
      if (c.gde && !vPryam(c.gde, civ.x, civ.y)) return false;
      return true;
    }
    case 'obraz': {
      const o = c.obraz || {};
      const img = w.obraz && w.obraz.zh && w.obraz.zh[o.kto];
      const z = img && img[o.cherta];
      if (!z) return false;
      if (o.ist !== undefined && z.ist !== o.ist) return false;
      if (o.svezhee && !(k.st && typeof k.st.ot === 'number' && z.t >= k.st.ot)) return false;
      return o.sila === undefined ? z.sila > 0 : sravnit(z.sila, o.sila);
    }
    case 'karma': {
      const km = w.karma || { score: 0, known: {} };
      if (c.karma === 'znaet') {
        const kto = asList(c.kto || []);
        return kto.length > 0 && kto.every((id) => Boolean(km.known && km.known[id]));
      }
      return sravnit(km.score || 0, c.karma);
    }
    case 'strazh': return strazh(c, k);
    case 'geroy': return geroi(w).some((g) => g && g.alive !== false && vPryam(c.geroy, g.x, g.y));
    case 'znanie': {
      const zn = c.znanie;
      if (w.zamki && w.zamki.znaniya && w.zamki.znaniya[zn]) return true;
      return znaetLi(w, zn);
    }
    case 'cep': {
      const cep = (w.circuits || []).find((q) => q.id === c.cep);
      if (!cep) return false;
      return c.vkl === undefined ? Boolean(cep.powered) : Boolean(cep.powered) === c.vkl;
    }
    case 'prohod': {
      const n = (w.level && w.level.prohod) || 1;
      return asList(c.prohod).includes(n);
    }
    case 'ruk': {
      const n = w.stackLimit || (w.level && w.level.stack) || 1;
      return sravnit(n, c.ruk);
    }
    case 'proshloe': {
      const p = w.level && w.level.proshloe;
      return Boolean(p && Array.isArray(p.sledy) && p.sledy.includes(c.proshloe));
    }
    case 'do': {
      const s = k.sostoyanie || 'ne-vzyato';
      if (c.do === 'vzyato') return s === 'ne-vzyato';
      preduprediOdinRaz(`do:${c.do}`, `условие do: «${c.do}» не знаю — «нет»`);
      return false;
    }
    case 'zvanie': {
      const z = zvanieGeroya(w);
      return Boolean(z) && asList(c.zvanie).includes(z);
    }
    case 'fonar': {
      const g = fonarGorit(w, c.fonar);
      if (g === null) {
        preduprediOdinRaz(`fonar:${c.fonar}|${k.kv ? k.kv.id : '?'}`, `фонаря «${c.fonar}» на этаже нет (квест ${k.kv ? k.kv.id : '?'})`);
        return false;
      }
      return c.gorit === undefined ? g : g === c.gorit;
    }
    case 'vypustil': {
      const nado = asList(c.vypustil);
      const ot = k.st && typeof k.st.ot === 'number' ? k.st.ot : 0;
      return (w.kvesty ? w.kvesty.lenta : []).some((e) => e.type === 'daemon' && e.t >= ot && (e.el || []).some((s) => nado.includes(s)));
    }
    case 'proshlo': {
      const ot = k.st && typeof k.st.ot === 'number' ? k.st.ot : 0;
      return sravnit((w.time || 0) - ot, c.proshlo);
    }
    case 'chas': {
      if (!chasyVkl(w)) {
        preduprediOdinRaz(`chas|${k.kv ? k.kv.id : '?'}`, `условие «chas» на этаже без часов (или CHASY.on = false) — «нет» (${k.kv ? k.kv.id : '?'})`);
        return false;
      }
      return chasSovpal(w, c.chas, sravnit);
    }
    case 'sgorelo': return sgorelo(w, c);
    case 'zastryal': return Boolean(k.st) && (k.st.zastryal || 0) >= c.zastryal;
    case 'promahi': return Boolean(k.st) && (k.st.promahi || 0) >= c.promahi;
    default: return false;
  }
}

/* Страж по клетке поста (дом, откуда начал этаж). Нет такого — как мёртвый. */
function strazh(c, k) {
  const w = k.world;
  const [x, y] = c.strazh;
  const g = (w.enemies || []).find((e) => naPostu(e, x, y));
  if (!g) {
    preduprediOdinRaz(`strazh:${x},${y}|${k.kv ? k.kv.id : '?'}`, `стража с постом ${x},${y} на этаже нет (квест ${k.kv ? k.kv.id : '?'})`);
    return c.zhiv === false;
  }
  if (c.zhiv !== undefined && Boolean(g.alive) !== c.zhiv) return false;
  if (c.lezhit !== undefined && (g.downed > 0) !== c.lezhit) return false;
  if (c.gde && !vPryam(c.gde, g.x, g.y)) return false;
  if (c.ushyol !== undefined && !(Math.hypot(g.x - g.home.x, g.y - g.home.y) > c.ushyol * T)) return false;
  if (c.tushit !== undefined && (g.task === 'tushit') !== c.tushit) return false;
  return true;
}

/*
 * Сгорело в прямоугольнике: из клеток, горючих на старте этажа (level.tiles,
 * материал с порогом возгорания), — доля тех, что сейчас не такие (сгорели,
 * рухнули, разбиты). Без dolya — хоть одна. Нет горючих — «нет» с
 * предупреждением: такое условие ничего не стережёт.
 */
export function doliaSgorevshego(w, [x0, y0, x1, y1]) {
  let vsego = 0;
  let net = 0;
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (x < 0 || y < 0 || x >= w.w || y >= w.h) continue;
      const i = y * w.w + x;
      const bylo = w.level.tiles[i];
      const p = predmetKletki(bylo);
      if (!p || !p.material || p.material.vozgoranie === null || p.material.vozgoranie === undefined) continue;
      vsego += 1;
      if (w.tiles[i] !== bylo) net += 1;
    }
  }
  return vsego ? net / vsego : null;
}
function sgorelo(w, c) {
  const d = doliaSgorevshego(w, c.sgorelo);
  if (d === null) {
    preduprediOdinRaz(`sgorelo:${c.sgorelo.join(',')}`, `в прямоугольнике ${c.sgorelo.join(',')} нет горючих клеток — «нет»`);
    return false;
  }
  return c.dolya === undefined ? d > 0 : sravnit(d, c.dolya);
}

/* Вещь-объект или свеча. */
function obekt(c, k) {
  const w = k.world;
  const vid = c.obekt;
  let o = null;
  if (c.iz) {
    const id = w.kvesty && w.kvesty.obekty[`${vid}@${kl(c.iz)}`];
    o = id !== undefined ? (w.obekty || []).find((q) => q.id === id) || null : null;
  } else if (c.at) {
    const p = centr(c.at);
    o = (w.obekty || []).find((q) => q.vid === vid && Math.hypot(q.x - p.x, q.y - p.y) <= T) || null;
  }
  /* Свеча-проп (неподвижная, props) — по клетке at. */
  if (!o && vid === 'svecha' && c.at) {
    const pr = (w.props || []).find((q) => q.kind === 'candle' && Math.floor(q.x / T) === c.at[0] && Math.floor(q.y / T) === c.at[1]);
    if (!pr) return false;
    if (c.gorit !== undefined && Boolean(pr.lit) !== c.gorit) return false;
    return true;
  }
  if (c.zhiv !== undefined && Boolean(o && o.zhiv) !== c.zhiv) return false;
  if (!o) return c.zhiv === false;
  if (c.at && c.iz) {
    const p = centr(c.at);
    if (Math.hypot(o.x - p.x, o.y - p.y) > T) return false;
  }
  /* Лежит: цела, никто не несёт и не летит (как shablony.js, «отнеси»). */
  if (c.lezhit !== undefined && (o.zhiv && !o.nesut && Math.hypot(o.vx || 0, o.vy || 0) < 20) !== c.lezhit) return false;
  if (c.gorit !== undefined && Boolean(o.ogon) !== c.gorit) return false;
  return true;
}

/* Обойти все листья условия (для проверки файлов и привязки клеток). */
export function obkhod(cond, fn) {
  if (!cond || typeof cond !== 'object') return;
  if (Array.isArray(cond)) { for (const c of cond) obkhod(c, fn); return; }
  if (cond.all) { obkhod(cond.all, fn); return; }
  if (cond.any) { obkhod(cond.any, fn); return; }
  if (cond.not) { obkhod(cond.not, fn); return; }
  fn(cond);
  if (cond.i) obkhod(cond.i, fn);
}
