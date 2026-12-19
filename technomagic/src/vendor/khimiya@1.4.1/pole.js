/*
 * ХИМИЯ МИРА — поле: что вещество оставляет после себя (v1.1.0; из
 * technomagic src/field.js и src/khimiya/pravila-pol.js, дословно по
 * правилам — изменилось только то, что мир приходит интерфейсом, src/mir.js).
 *
 * Ради этого затевалось скрещивание. Пока заклинание живёт только до
 * попадания, состав — это выбор снаряда; как только вещество остаётся на
 * полу, состав становится ходом: вода, вылитая пять секунд назад, — это
 * заготовка под молнию, а собственный пожар — стена, которую сам же и
 * поставил.
 *
 * Здесь только поле и правила встречи веществ. Смертей тут нет: кого
 * убило — решает игра, потому что смерть тянет за собой счёт, трупы,
 * тревогу и тряску кадра.
 *
 * Пожар намеренно не расползается. Расползающийся огонь превращает бой в
 * лотерею: ты уже не знаешь, где будет безопасно через секунду, и любая
 * тактика вырождается в «беги от карты». Огонь остаётся там, куда его
 * положили, — и потому им можно пользоваться как стеной.
 *
 * Кольцо импортов pole.js ↔ maslo.js и pole.js ↔ kletki.js безопасно:
 * обе стороны читают друг друга только из функций, не при загрузке.
 */

/* Состояния предметов (влага, тепло, …) живут в kletki.js; поле только
   говорит «сюда легла вода» и «здесь холод». */
import { smochitKletku, ohladitKletku, sushit } from './kletki.js';
/* Масло (12.10): встреча с маслом и масло на реке — maslo.js. */
import { doVstrechi, poverhVody, vstrecha } from './maslo.js';
import { groundIndex } from './mir.js';
/* Из чего пол (26.10): дорога пьёт лужу и оставляет грязь, река ведёт ток. */
import { POL, GRYAZ_POSLE_VODY } from './pol.js';
import { MATERIALY } from './materialy.js';

export { groundIndex };

export const GROUND = {
  NONE: 0,
  WATER: 1,  /* лужа: мочит, проводит молнию, тушит горящего */
  FIRE: 2,   /* пожар: поджигает всех, кто в нём стоит */
  ICE: 3,    /* лёд: не убивает, но по нему разгоняет и заносит */
  MUD: 4,    /* грязь: вязнут все, зато не горит */
  BLOOD: 5,  /* кровь: вода без тушения; мороз красит лёд, огонь сжигает */
  OIL: 6,    /* масло (maslo.js): ждёт искры, ток не ведёт, на воде лежит */
};

/*
 * МОСТ ЧЕРЕЗ РОВ — ЭТО ТОТ ЖЕ ЛЁД И ТА ЖЕ ГРЯЗЬ
 * ---------------------------------------------------------
 * Замёрзший ров держит на себе лёд, заваленный — грязь, и держит их
 * всегда, а не двенадцать секунд, как лужа: мост не имеет права высохнуть
 * под ногами без причины. Зато всё остальное — скользит, вязнет, не
 * горит, тушит горящего — делают уже существующие правила пола, без
 * единой новой проверки в мире.
 *
 * Поверх такого пола ничего своего не ложится: лужа на льду рва высохла
 * бы и унесла с собой лёд, огонь на грязевом броде загорелся бы там, где
 * грязь обещает, что не горит. Убрать мост может только то, что меняет
 * сам ров (у игры — level.js, moatAfter), — огонь, растопивший лёд.
 *
 * Ключ — имя вида клетки; номер даёт игра (mir.TILE).
 */
export const FIKS_POL = {
  FROZEN: GROUND.ICE,
  MIRE: GROUND.MUD,
};

export const GROUND_INFO = {
  [GROUND.WATER]: { name: 'ЛУЖА',  colour: '#2f7fa8', life: 12 },
  [GROUND.FIRE]:  { name: 'ПОЖАР', colour: '#ff6a2a', life: 6 },
  [GROUND.ICE]:   { name: 'ЛЁД',   colour: '#9fe8ff', life: 10 },
  [GROUND.MUD]:   { name: 'ГРЯЗЬ', colour: '#6d5c34', life: 14 },
  [GROUND.BLOOD]: { name: 'КРОВЬ', colour: '#5a0a14', life: 40 },
  [GROUND.OIL]:   { name: 'МАСЛО', colour: '#2a2230', life: 30 },
};

/*
 * Пол разгорается не мгновенно. Без этой задержки вспышка с огнём в
 * составе была бы всегда самоубийством — вещество ложится в том числе под
 * ноги тому, кто её выпустил, — и игрок просто перестал бы набирать такие
 * составы. Треть секунды не спасает зеваку, но даёт уйти тому, кто знал,
 * что делает.
 */
export const FIRE_CATCH = 0.35;

/* Горящий бежит и умирает на бегу. Успеет добраться до воды — потушится. */
export const BURN_TIME = 0.7;

/* Сколько тело остаётся мокрым, выйдя из лужи. Мокрый не горит и проводит. */
export const WET_TIME = 3;

/* Дальше этого цепь не перескакивает, в клетках: молния должна быть
   наградой за подготовленную лужу, а не бесплатной зачисткой этажа. */
export const CHAIN_HOP_KLETOK = 2.2;
const CHAIN_TILES = 90;

/*
 * Вещества, которые рождаются не из очереди игрока. Бочка разливает воду,
 * кристалл бьёт разрядом — у обоих нет автора и нет состава, но правила
 * поля для них те же самые. Собраны как настоящие вещества, чтобы не
 * заводить второй путь для того же самого.
 */
export const SPILL = {
  id: 'spill', name: 'ВОДА', elements: ['water'], pure: false,
  colour: '#4de1ff', traits: { reach: 1, speed: 1, wet: 1, douse: 1 },
};

/* Пламя стога. Не заклинание и не смесь — свойство горящей соломы. */
export const FLARE = {
  id: 'flare', name: 'ПЛАМЯ', elements: ['fire'], pure: false,
  colour: '#ff7a2a', traits: { reach: 1, speed: 1, burn: 1, lasting: 1 },
};

export const JOLT = {
  id: 'jolt', name: 'РАЗРЯД', elements: ['bolt'], pure: false,
  colour: '#ffe14d', traits: { reach: 1, speed: 1, shock: 1 },
};

/* =========================================================
   ВИДЫ КЛЕТОК ИГРЫ → ПОЛ (по имени, номера даёт mir.TILE)
   ========================================================= */

/* Номер вида → свойства его пола (pol.js). Опечатка в имени клетки или
   материала — падение, а не тихий пол «ни из чего» (п.7р). */
const POL_PO_TILE = new WeakMap();
export function polKletok(TILE) {
  let out = POL_PO_TILE.get(TILE);
  if (out) return out;
  out = {};
  for (const [imya, zapis] of Object.entries(POL)) {
    if (TILE[imya] === undefined) throw new Error(`химия: в pol.js клетка ${imya}, а в TILE такой нет`);
    const material = zapis.material ? MATERIALY[zapis.material] : null;
    if (zapis.material && !material) throw new Error(`химия: у пола ${imya} материал «${zapis.material}», а такого нет`);
    out[TILE[imya]] = { ...zapis, provodit: Boolean(material && material.provodit) };
  }
  POL_PO_TILE.set(TILE, out);
  return out;
}

/* Номер вида → вещество постоянного пола (лёд рва, брод). */
const FIKS_PO_TILE = new WeakMap();
export function fiksPol(TILE) {
  let out = FIKS_PO_TILE.get(TILE);
  if (out) return out;
  out = {};
  for (const [imya, g] of Object.entries(FIKS_POL)) {
    if (TILE[imya] === undefined) throw new Error(`химия: постоянный пол на клетке ${imya}, а в TILE такой нет`);
    out[TILE[imya]] = g;
  }
  FIKS_PO_TILE.set(TILE, out);
  return out;
}

export const polKletki = (mir, tile) => polKletok(mir.TILE)[tile] || null;

/* Поломка для проверки: POL_MATERIAL.on = false — пол снова ни из чего. */
export const POL_MATERIAL = { on: true };
export { GRYAZ_POSLE_VODY };

/* =========================================================
   ЧТО ЛЕЖИТ НА КЛЕТКЕ
   ========================================================= */

export function groundAt(mir, x, y) {
  const at = groundIndex(mir, x, y);
  return at < 0 ? GROUND.NONE : mir.pole.vid[at];
}

/* Горит по-настоящему только разгоревшееся: см. FIRE_CATCH. */
export function burningIndex(mir, at) {
  if (at < 0 || mir.pole.vid[at] !== GROUND.FIRE) return false;
  return mir.pole.vozrast[at] >= FIRE_CATCH;
}

export function burningAt(mir, x, y) {
  return burningIndex(mir, groundIndex(mir, x, y));
}

/* Огонь на клетке, какой бы ни был: пожар на полу или предмет, горящий
   стоя (бревенчатая стена, дерево — khim.gorit). Его ищут стража,
   жители и тушение (26.10: «горит дом» — до этого видели только пол). */
export function ogonNaKletke(mir, i) {
  if (i < 0 || i >= mir.pole.vid.length) return false;
  return mir.pole.vid[i] === GROUND.FIRE || Boolean(mir.khim && mir.khim.gorit[i]);
}

/* =========================================================
   ВСТРЕЧА ВЕЩЕСТВ
   ========================================================= */

/*
 * Что кладёт на пол вещество — по чертам, а не по имени: так новая смесь
 * получает след сама, стоит ей заявить черту.
 *
 * Одна стихия своего не оставляет. Это поймал прогон: пока чистый огонь
 * клал пожар с каждого плевка, самый дешёвый и самый частый ответ засеивал
 * смертью ту самую дорогу, по которой игрок и шёл дальше, — бот сгорел в
 * своём же следе на второй минуте. Отсюда правило, и оно же оказалось тем,
 * ради чего затевалось скрещивание:
 *
 *   одна стихия — это удар, две и больше — вещество.
 *
 * Менять то, что уже лежит, одной стихии по-прежнему хватает: вода тушит
 * пожар, огонь выпаривает лужу и топит лёд. Не хватает — только чтобы
 * оставить своё.
 */
function groundFor(substance) {
  if (substance.pure) return GROUND.NONE;
  return groundForced(substance);
}

/*
 * То же самое, но без запрета на чистую стихию. Сюда ходят только
 * сигнатуры: найденное заклинание имеет право быть исключением из
 * общего правила — на том и держится смысл искать.
 */
function groundForced(substance) {
  const t = substance.traits;
  if (t.freeze) return GROUND.ICE;
  if (t.mire) return GROUND.MUD;
  if (t.burn) return GROUND.FIRE;
  if (t.wet) return GROUND.WATER;
  if (t.blood) return GROUND.BLOOD;
  if (t.oil) return GROUND.OIL;
  return GROUND.NONE;
}

/*
 * Главная таблица игры: что происходит, когда вещество ложится на то, что
 * уже лежит. Читается как правило природы, а не как список исключений, —
 * и именно поэтому её можно не заучивать: огонь и вода дают пар, мороз
 * превращает лужу в лёд, огонь растапливает лёд обратно в лужу.
 *
 * Возвращает новый тип клетки; облако (если родилось) уходит вызывающему.
 */
export const ZEMLYA_TUSHIT = { on: true };
function meet(was, laid, substance) {
  const t = substance.traits;

  /* Тушит всё, что гасит огонь: вода, грязь, мороз и сам пар. */
  const douses = t.douse || t.wet || t.mire || t.freeze;

  if (was === GROUND.FIRE && douses) return { ground: laid === GROUND.FIRE ? GROUND.NONE : laid, steam: true };
  if (was === GROUND.FIRE && t.steam) return { ground: GROUND.NONE, steam: true };
  /* Земля и песок засыпают пожар (26.10, матрица взаимодействий): ком
     земли по огню — огня нет, только пыль. Своё жгущее (лава, пепел) —
     не засыпает. Поломка: ZEMLYA_TUSHIT.on = false. */
  if (was === GROUND.FIRE && t.crush && !t.burn && ZEMLYA_TUSHIT.on) return { ground: laid === GROUND.NONE ? GROUND.NONE : laid, steam: false, zasypano: true };

  /* Кровь: огонь её выжигает без пара (пламя смеси остаётся гореть на её
     месте — кровь огня не гасит); мороз делает красный лёд (флаг ставит
     paint); сама она ничего не тушит и ложится только на пустое. */
  if (was === GROUND.BLOOD && t.burn) return { ground: laid === GROUND.FIRE ? GROUND.FIRE : GROUND.NONE, steam: false };
  if (was === GROUND.BLOOD && t.freeze) return { ground: GROUND.ICE, steam: false };
  if (laid === GROUND.BLOOD && was !== GROUND.NONE && was !== GROUND.BLOOD) return { ground: was, steam: false };

  if (was === GROUND.WATER && t.burn) return { ground: GROUND.NONE, steam: true };
  if (was === GROUND.WATER && t.freeze) return { ground: GROUND.ICE, steam: false };

  if (was === GROUND.ICE && t.burn) return { ground: GROUND.WATER, steam: true };

  /* Грязь не горит — этим она и полезна: полосой грязи закрывают проход
     от чужого огня, и это единственное укрытие от него в игре. */
  if (was === GROUND.MUD && laid === GROUND.FIRE) return { ground: GROUND.MUD, steam: false };

  if (laid === GROUND.NONE) return { ground: was, steam: false };
  return { ground: laid, steam: false };
}

/*
 * Нанести вещество на клетки. Вызывающий даёт список клеток — круг,
 * конус или линию он посчитал сам, потому что форму он и так знает.
 */
export function paint(mir, tiles, substance, at = null, force = false) {
  const pole = mir.pole;
  const laid = force ? groundForced(substance) : groundFor(substance);
  const t = substance.traits;
  doVstrechi(mir, tiles, t);

  /*
   * Уйти сразу можно только тому, кто не умеет ни оставить своё, ни
   * изменить чужое: ветер, земля и молния по голому полу проходят
   * бесследно. Огонь без смеси своего не оставит, но лужу выпарит и лёд
   * растопит — и потому до таблицы встреч он обязан дойти.
   */
  /* Земля и песок меняют лежащее, только если есть что засыпать —
     горящий пол (meet, zasypano); иначе проходят бесследно, как было. */
  const reacts = t.burn || t.douse || t.wet || t.mire || t.freeze || t.steam || t.blood
    || (t.crush && ZEMLYA_TUSHIT.on && tiles.some((i) => i >= 0 && i < pole.vid.length && pole.vid[i] === GROUND.FIRE));
  if (laid === GROUND.NONE && !reacts) return { doused: 0 };

  let steamed = false;
  let zasypano = false;

  /* Сколько горевших клеток погасло. Миру это нужно, чтобы сказать
     «огонь залит» словом и звуком: до сих пор пожар гас молча, и вода,
     залившая проход, выглядела промахом. */
  let doused = 0;

  /* Мокрым становится не только пол, но и то, что на нём стоит. Дерево
     под водой не занимается, и это единственное, что вода умеет делать
     с предметами: тушить их заранее. */
  const wets = t.douse || t.wet || t.mire;
  const FIKS = fiksPol(mir.TILE);
  const POL_KLETKI = polKletok(mir.TILE);

  for (const idx of tiles) {
    if (idx < 0 || idx >= pole.vid.length) continue;

    if (wets && mir.khim) smochitKletku(mir, idx, WET_TIME);
    /* Холод гасит горящий предмет и снимает с него тепло. */
    if (t.freeze && mir.khim) ohladitKletku(mir, idx);

    if (mir.neProyti(mir.vidKletki(idx)) && !poverhVody(mir, idx, laid)) continue;

    const fixed = FIKS[mir.vidKletki(idx)];
    if (fixed !== undefined) {
      pole.vid[idx] = fixed;
      pole.zhizn[idx] = Number.POSITIVE_INFINITY;
      continue;
    }

    const was = pole.vid[idx];
    const result = vstrecha(mir, idx, was, laid, t) || meet(was, laid, substance);
    if (result.steam) steamed = true;
    if (result.zasypano) zasypano = true;
    if (pole.vid[idx] === GROUND.FIRE && result.ground !== GROUND.FIRE) doused += 1;

    /* Земля пьёт лужу (pol.js, vpityvaet): на дороге вода живёт меньше. */
    const pol = POL_MATERIAL.on && result.ground === GROUND.WATER ? POL_KLETKI[mir.vidKletki(idx)] : null;
    const pyot = pol && pol.vpityvaet ? pol.vpityvaet : 1;

    if (result.ground === pole.vid[idx] && result.ground !== GROUND.NONE) {
      /* Своё на своём — не новый слой, а продление: лужа поверх лужи
         должна освежать лужу, а не мигать. */
      pole.zhizn[idx] = Math.max(pole.zhizn[idx], lifeOf(result.ground, substance) * pyot);
      continue;
    }

    pole.krasnyyLed[idx] = result.ground === GROUND.ICE && was === GROUND.BLOOD && t.freeze ? 1 : 0;
    pole.vid[idx] = result.ground;
    pole.zhizn[idx] = result.ground === GROUND.NONE ? 0 : (result.life || lifeOf(result.ground, substance)) * pyot;
    pole.vozrast[idx] = 0;
  }

  if ((steamed || (t.steam && !substance.pure)) && at) {
    mir.oblako(at.x, at.y, at.r || mir.kletka * 1.6, 'steam');
  } else if ((t.shred || zasypano) && at) {
    mir.oblako(at.x, at.y, at.r || mir.kletka * 1.4, 'dust');
  }

  return { doused };
}

function lifeOf(ground, substance) {
  /* Пламя горящего предмета держится столько, сколько в нём топлива
     (химия, шаг 2): доски прогорают за миг, стол — двенадцать секунд. */
  if (substance.zhizn > 0) return substance.zhizn;
  const base = GROUND_INFO[ground] ? GROUND_INFO[ground].life : 0;
  /* Лава и вулкан горят вдвое дольше — за то и платят дальностью. */
  return substance.traits.lasting ? base * 2 : base;
}

/* =========================================================
   ЦЕПЬ
   ========================================================= */

/* Разряд растекается по связной луже разом, потом перескакивает на мокрых рядом; кого
   убило — решает игра. Ток: по воде всегда, по крови — от KROV_PROVODIT.ot клеток
   связной лужи (Сергей 06.10; одно убийство даёт ~4), по маслу — никогда. */
export const KROV_PROVODIT = { ot: 8 };
function krovMnogo(mir, idx) {
  const g = mir.pole.vid;
  const need = KROV_PROVODIT.ot;
  const seen = new Set([idx]);
  const queue = [idx];
  while (queue.length && seen.size < need) {
    const at = queue.shift();
    const ax = at % mir.w, ay = (at / mir.w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = ax + dx, ny = ay + dy;
      if (nx < 0 || ny < 0 || nx >= mir.w || ny >= mir.h) continue;
      const n = ny * mir.w + nx;
      if (seen.has(n) || g[n] !== GROUND.BLOOD) continue;
      seen.add(n); queue.push(n);
    }
  }
  return seen.size >= need;
}
function provodnikAt(mir, idx) {
  const g = mir.pole.vid[idx];
  if (g === GROUND.WATER) return true;
  /* Река и ров — вода (pol.js): ток бежит по ним, как по луже. Масло
     сверху ток не пускает. */
  const POL_KLETKI = polKletok(mir.TILE);
  if (POL_MATERIAL.on && g !== GROUND.OIL && POL_KLETKI[mir.vidKletki(idx)] && POL_KLETKI[mir.vidKletki(idx)].provodit) return true;
  return g === GROUND.BLOOD && krovMnogo(mir, idx);
}

export function conductedTiles(mir, x, y) {
  const start = groundIndex(mir, x, y);
  const hit = new Set();
  if (start < 0 || !provodnikAt(mir, start)) return hit;

  const queue = [start];
  hit.add(start);

  while (queue.length && hit.size < CHAIN_TILES) {
    const at = queue.shift();
    const ax = at % mir.w;
    const ay = (at / mir.w) | 0;

    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = ax + dx;
      const ny = ay + dy;
      if (nx < 0 || ny < 0 || nx >= mir.w || ny >= mir.h) continue;
      const idx = ny * mir.w + nx;
      if (hit.has(idx) || !provodnikAt(mir, idx)) continue;
      hit.add(idx);
      queue.push(idx);
    }
  }

  return hit;
}

/* Мокрое тело или тело в луже — проводник. Сухой на сухом полу цепь рвёт. */
export function conducts(mir, body) {
  const i = groundIndex(mir, body.x, body.y);
  return (body.wet || 0) > 0 || (i >= 0 && provodnikAt(mir, i));
}

/* =========================================================
   ШАГ ПОЛЯ
   ========================================================= */

/* Поле за кадр: мокрое сохнет, задержки клеток уходят, лужи высыхают,
   лёд тает в лужу, лужа на земле уходит в грязь. Облака, пятна на
   стенах и прочее хранение игры — у игры, после этого шага. */
export function shagPolya(mir, dt) {
  const pole = mir.pole;
  const ground = pole.vid;

  /* Мокрое сохнет. Три секунды — столько же, сколько держится мокрым
     тело: одно правило на всё, что промокло. */
  if (mir.khim) {
    sushit(mir, dt);
    const derzhit = pole.derzhit;
    for (let i = 0; i < derzhit.length; i += 1) {
      if (derzhit[i] > 0) derzhit[i] = Math.max(0, derzhit[i] - dt);
    }
  }

  const POL_KLETKI = polKletok(mir.TILE);
  for (let i = 0; i < ground.length; i += 1) {
    if (!ground[i]) continue;
    pole.vozrast[i] += dt;
    pole.zhizn[i] -= dt;
    if (pole.zhizn[i] <= 0) {
      /* Лёд не исчезает, а тает: после него остаётся лужа, и следующая
         молния об этом помнит. Так поле живёт дольше одного заклинания. */
      const melts = ground[i] === GROUND.ICE;
      /* Красный лёд тает обратно в кровь. */
      const into = melts && pole.krasnyyLed[i] ? GROUND.BLOOD : GROUND.WATER;
      pole.krasnyyLed[i] = 0;
      /* Лужа ушла в землю — осталась грязь (pol.js, posleVody). */
      const pol = POL_MATERIAL.on && ground[i] === GROUND.WATER ? POL_KLETKI[mir.vidKletki(i)] : null;
      if (pol && pol.posleVody === 'gryaz') {
        ground[i] = GROUND.MUD;
        pole.zhizn[i] = GRYAZ_POSLE_VODY;
        pole.vozrast[i] = 0;
        continue;
      }
      ground[i] = melts ? into : GROUND.NONE;
      pole.zhizn[i] = melts ? GROUND_INFO[into].life * 0.5 : 0;
      pole.vozrast[i] = 0;
    }
  }
}
