/*
 * ДЕРЕВНЯ v2 — НАЧАЛО ИГРЫ (27.10, к показу Евгению 28.10).
 *
 * Что просил Сергей (пересказ, решено): обучение быстрое; посох герой
 * получает в сцене; сначала есть только огонь, выстрел раз в несколько
 * секунд — лимит по договору с «Облмагсбытом» (docs/MIR.md); остальные
 * стихии открываются через нужду; одна шкала на экране, окна статов нет;
 * когда открыты все пять — начинается главный квест.
 *
 *   ПОСОХ      герой стоит у пристани без посоха (player.bezPosoha — тот же
 *              флаг, что в тюрьме): ни набора, ни удара. Шаг обучения —
 *              пройти NACHALO.shagovDoFedora клеток; посох отдаёт лодочник
 *              Фёдор, когда герой подошёл к нему на NACHALO.fedorR.
 *   ШКАЛА      одна полоса: опыт из роста навыков (world.navyki.opyt,
 *              src/navyki/rost.js — действие с последствием, повтор по весу
 *              новизны, сдача задания +ROST.opytZadanie). Второго счёта нет.
 *              Деление — NACHALO.delenie опыта; уровень — каждые
 *              NACHALO.deleniy делений; стихия — каждые NACHALO.urovney
 *              уровней (огонь — с начала, ещё четыре — на уровнях 1+M·k).
 *   НУЖДА      какая стихия откроется — не по списку, а по нужде: копится
 *              время рядом с тем, что берёт только эта стихия (огонь горит —
 *              вода; горящая свеча — ветер; стекло, бочка, валун — земля;
 *              щиток, кристалл, лужа со стражем — молния), и каждая попытка
 *              набрать закрытую стихию (событие locked) — NACHALO.zaPopytku
 *              секунд нужды. На уровне открывается та, нужда в которой
 *              больше; ничья — порядок клавиш. Открытая решает любое дело
 *              «вперёд паровоза»: мир не знает, «пора» или нет.
 *   ДОГОВОР    выстрел не чаще раза в perezaryad секунд (src/mir/posoh.js,
 *              oplatitVypusk): NACHALO.kd0 на первом уровне, на каждом
 *              следующем на NACHALO.kdShag меньше, не меньше NACHALO.kdMin;
 *              все пять открыты — лимит снят, остаётся обычный заряд посоха.
 *   ГЛАВНОЕ    все пять — событие nachalo/glavnoe, шапка цели — банка.
 *
 * События мира (их читают экран, рассказчик и проверки):
 *   { type: 'nachalo', what: 'shag' | 'posoh' | 'glavnoe' }
 *   { type: 'uroven', uroven, stihiya|null, otkryto (сколько открыто), perezaryad }
 *   { type: 'dogovor', zhdat, perezaryad }   — выстрел раньше срока
 *   и обычное { type: 'unlock', kind: 'element' } (src/mir/shag.js).
 *
 * Только данные в мире (снимок кольца копирует их, src/kolco/snimok.js).
 * Включается оболочкой при старте первого прохождения v2
 * (src/glavnoe/etazh.js); мир, созданный без вызова nachatNachalo, — как
 * был: пять стихий, посох в руках (на этом стоят прежние проверки).
 *
 * ПОЛОМКИ ДЛЯ ПРОВЕРКИ (tests/nachalo.mjs обязан покраснеть):
 *   NACHALO.zamok = false  — все стихии открыты с начала;
 *   NACHALO.dogovor = false — огонь стреляет без перезарядки.
 *
 * Тексты — черновик сессии, не голос Сергея; список на озвучку —
 * docs/OZVUCHIT-NACHALO.md.
 */

import { shagov } from '../hab/shagi.js';
import { TILE, TILE_SIZE } from '../level.js';
import { vestiKSenu, vestiKVorotam } from './pristan.js';
import { GROUND } from '../field.js';
import { ELEMENTS, ELEMENT_ORDER } from '../vendor/khimiya@1.4.1/magic.js';
import { grantElement } from '../mir/shag.js';
import { shagStolbov } from '../hab/prolog.js';

const T = TILE_SIZE;

export const NACHALO = {
  zamok: true,
  dogovor: true,
  /* Вторая стихия на УР 2 (поломка для проверки: false — снова УР 3). */
  vtorayaRano: true,
  /* Вес нужды воды (поломка для проверки: 1 — как было). */
  vesVody: 1.5,
  /* Шкала: опыт на деление, делений на уровень, уровней на стихию.
     Подобраны прогоном tests/nachalo.mjs (бот быстрый и «новичок»). */
  delenie: 1,
  deleniy: 3,
  urovney: 2,
  /* Договор: перезарядка на 1-м уровне, шаг за уровень, предел. */
  kd0: 3,
  kdShag: 0.25,
  kdMin: 1.5,
  /* Обучение у пристани. */
  shagovDoFedora: 2,
  fedorR: 2.2,
  fedor: 'zh:24,60',
  /* Нужда: радиус в клетках, секунд за попытку набрать закрытую. */
  nuzhdaR: 4,
  zaPopytku: 4,
  opros: 0.25,
};

/* Слова сцены — черновик сессии (docs/OZVUCHIT-NACHALO.md). Без точек в конце. */
export const SLOVA_NACHALA = {
  idi: { pc: 'ИДИ: WASD', palec: 'ИДИ: ВЕДИ ПАЛЬЦЕМ ПО ЛЕВОЙ ПОЛОВИНЕ ЭКРАНА' },
  kFedoru: 'ЛОДОЧНИК ФЁДОР НА ПРИЧАЛЕ — У НЕГО ТВОЙ ПОСОХ',
  fedor: [
    'Твой посох? Утром выловил. Пломба сбыта цела',
    /* До 27.10 «Чаще — штраф»: штрафа в игре нет, посох просто не стреляет
       раньше срока (dogovorRazreshaet) — строка обещала то, чего нет. */
    'Лимит — выстрел в три секунды. Чаще не даст',
  ],
  ogon: { pc: `СНАЧАЛА ${ELEMENTS.fire.key} — ОГОНЬ В РУКУ, ПОТОМ КЛИК ИЛИ ENTER. ПОДОЖГИ СЕНО У ФОНАРЯ`, palec: 'ОГОНЬ ВНИЗУ, ПОТОМ ПУСК: СЕНО У ФОНАРЯ' },
  shkala: 'ШКАЛА ВВЕРХУ РАСТЁТ ОТ ДЕЛ: ПОДЖЁГ, ПОГОВОРИЛ, ЗАЛЕЗ. УРОВНИ ОТКРЫВАЮТ СТИХИИ',
  /* Хаб (src/hab/hab.js): стихии дают банки мест. */
  shkalaHab: 'НОВЫЕ ТАРИФЫ — У СТОЛБОВ СБЫТА ВДОЛЬ БЕРЕГА',
  dogovor: (zhdat, kd) => `СЧЁТЧИК СБЫТА: ВЫСТРЕЛ РАЗ В ${chislo(kd)} С ПО ДОГОВОРУ — ЕЩЁ ${chislo(zhdat)} С`,
  uroven: (u, kd) => (kd > 0 ? `УРОВЕНЬ ${u} · ДОГОВОР ПЕРЕСМОТРЕН: ВЫСТРЕЛ РАЗ В ${chislo(kd)} С` : `УРОВЕНЬ ${u} · ЛИМИТ СНЯТ`),
  stihiya: (el) => `${ELEMENTS[el].name}: ${NUZHNA[el]}`,
  glavnoe: 'ВСЕ ПЯТЬ СТИХИЙ · ГЛАВНОЕ: ВЫНЕСИ БАНКУ ИЗ ХРАНИЛИЩА ПОД БАШНЕЙ',
  cel: {
    posoh: 'ЗАБРАТЬ ПОСОХ У ЛОДОЧНИКА ФЁДОРА',
    /* Сколько стихий — в строке шкалы; цель — одной строкой и на 390 (≤ 34 знаков). */
    stihii: () => 'ДЕЛАЙ ДЕЛА: ШКАЛА ДАСТ СТИХИИ',
    /* Ближайшее дело (04.12, приёмка: после УР 2 шкала стояла — цели не было). */
    delo: (imya, d) => `ДЕЛО: ${imya} · ЕЩЁ ${shagov(d)}`,
  },
};
/*
 * Ближайшее дело для шапки (04.12, Рот: «в шапке всегда видна одна ближайшая
 * цель»): то, что даёт опыт последствием, — несожжённое сено у фонаря, бутыль
 * и бочка масла, лёгкий ящик. { imya, d } (d — клетки) или null. Что из этого
 * выйдет, не пишется (решение Сергея 27.10) — только что и где.
 */
export function blizhaysheeDelo(world) {
  const p = world && world.player;
  if (!p) return null;
  const kandidaty = [];
  for (const v of (world.nosha && world.nosha.lezhit) || []) if (v.vid === 'butyl-masla') kandidaty.push({ imya: 'БУТЫЛЬ МАСЛА', x: v.x, y: v.y });
  for (const o of world.obekty || []) if (o.zhiv && o.massa && o.massa <= 20 && !o.ogon) kandidaty.push({ imya: 'ЛЁГКИЙ ЯЩИК', x: o.x, y: o.y });
  const r = 16;
  const cx = Math.floor(p.x / T), cy = Math.floor(p.y / T);
  for (let y = Math.max(0, cy - r); y <= Math.min(world.h - 1, cy + r); y += 1) {
    for (let x = Math.max(0, cx - r); x <= Math.min(world.w - 1, cx + r); x += 1) {
      const t = world.tiles[y * world.w + x];
      if (t === TILE.OIL) kandidaty.push({ imya: 'БОЧКА МАСЛА', x: (x + 0.5) * T, y: (y + 0.5) * T });
      else if (t === TILE.HAY) kandidaty.push({ imya: 'СЕНО', x: (x + 0.5) * T, y: (y + 0.5) * T });
    }
  }
  let best = null;
  for (const k of kandidaty) {
    const d = Math.hypot(k.x - p.x, k.y - p.y) / T;
    if (d >= 1 && (!best || d < best.d)) best = { imya: k.imya, d };
  }
  return best && { imya: best.imya, d: Math.round(best.d) };
}

/* Чем стихия нужна — одна строка при открытии. */
const NUZHNA = {
  fire: 'ПОДЖЕЧЬ',
  water: 'ПОТУШИТЬ ОГОНЬ, НАЛИТЬ ЛУЖУ',
  wind: 'ЗАДУТЬ СВЕЧУ, СДУТЬ, СБИТЬ С НОГ',
  earth: 'РАЗБИТЬ СТЕКЛО, БОЧКУ, ВАЛУН',
  bolt: 'ЩИТОК, КРИСТАЛЛ, РАЗРЯД ПО ЛУЖЕ',
};
function chislo(s) {
  const r = Math.round(s * 10) / 10;
  return String(Number.isInteger(r) ? r : r.toFixed(1)).replace('.', ',');
}

/* Перезарядка договора на уровне u при k открытых стихиях. */
export function perezaryadDlya(u, otkryto = 1) {
  if (otkryto >= ELEMENT_ORDER.length) return 0;
  return Math.max(NACHALO.kdMin, NACHALO.kd0 - NACHALO.kdShag * (u - 1));
}
/* Уровень по опыту. */
export const urovenPoOpytu = (opyt) => 1 + Math.floor(Math.max(0, opyt) / (NACHALO.delenie * NACHALO.deleniy));
/* С какого уровня открывается k-я стихия после огня (k = 1..4). */
/* Вторая стихия — уже со 2-го уровня (04.12, приёмка: вода приходила к УР 4,
   и связку «огонь → вода → пар» новичок не встречал за первые 10 минут);
   дальше — через NACHALO.urovney. Какая — решает нужда (огонь горит — вода). */
export const urovenStihii = (k) => (k === 1 && NACHALO.vtorayaRano ? 2 : 1 + NACHALO.urovney * k);

const opytMira = (world) => (world.navyki && world.navyki.opyt) || 0;

/* Начать: огонь, без посоха, первый уровень. */
export function nachatNachalo(world) {
  world.nachalo = {
    faza: 'idi',
    uroven: 1,
    otkryto: ['fire'],
    nuzhda: { water: 0, wind: 0, earth: 0, bolt: 0 },
    ot: { x: world.player.x, y: world.player.y },
    proshel: 0,
    kd: 0,
    perezaryad: perezaryadDlya(1),
    opros: 0,
    pervoeDelo: false,
    vremya: 0,
    zhurnal: [],
  };
  if (NACHALO.zamok) world.elements = ['fire'];
  world.player.bezPosoha = true;
  world.events.push({ type: 'nachalo', what: 'start' });
}

/* Идёт ли начало (и не кончилось ли). */
export const nachaloIdyot = (world) => Boolean(world && world.nachalo && world.nachalo.faza !== 'konec');

/* Что рисовать на шкале. null — шкалы нет (мир без начала). */
export function shkala(world) {
  const n = world && world.nachalo;
  /* Хаб (пролог 15.12): стихию даёт место — шкалы опыта на экране нет. */
  if (!n || n.izBanok) return null;
  const opyt = opytMira(world);
  const naUroven = NACHALO.delenie * NACHALO.deleniy;
  const vUrovne = opyt - (n.uroven - 1) * naUroven;
  return {
    uroven: n.uroven,
    dolya: Math.max(0, Math.min(1, vUrovne / naUroven)),
    deleniy: NACHALO.deleniy,
    stihiy: n.otkryto.length,
    vidna: n.faza !== 'idi' && n.faza !== 'k-fedoru',
  };
}

/* =========================================================
   ДОГОВОР — зовёт src/mir/posoh.js (oplatitVypusk)
   ========================================================= */

/* true — выпуск разрешён договором; false — рано, событие dogovor ушло. */
export function dogovorRazreshaet(world) {
  const n = world.nachalo;
  if (!n || !NACHALO.dogovor || n.perezaryad <= 0) return true;
  if (n.kd <= 0) return true;
  world.player.cooldown = Math.max(world.player.cooldown || 0, 0.18);
  if (!n.shchelk || n.shchelk <= 0) {
    n.shchelk = 0.35;
    world.events.push({ type: 'dogovor', zhdat: n.kd, perezaryad: n.perezaryad, x: world.player.x, y: world.player.y });
  }
  return false;
}
/* Выпуск прошёл — счётчик договора пошёл. */
export function dogovorVypusk(world) {
  const n = world.nachalo;
  if (!n || !NACHALO.dogovor) return;
  n.kd = n.perezaryad;
  /* Выстрел куплен по договору — в ведомость сбыта (src/final/vedomost.js). */
  if (n.perezaryad > 0) n.vystrelov = (n.vystrelov || 0) + 1;
}
/* Доля перезарядки 0..1 (1 — готов) — для иконки. null — договора нет. */
export function dolyaDogovora(world) {
  const n = world && world.nachalo;
  if (!n || !NACHALO.dogovor || n.perezaryad <= 0) return null;
  return Math.max(0, Math.min(1, 1 - n.kd / n.perezaryad));
}

/* =========================================================
   НУЖДА
   ========================================================= */

function nuzhdaVokrug(world, dt) {
  const n = world.nachalo;
  const p = world.player;
  const cx = Math.floor(p.x / T);
  const cy = Math.floor(p.y / T);
  const r = NACHALO.nuzhdaR;
  const est = { water: false, wind: false, earth: false, bolt: false };
  for (let dy = -r; dy <= r; dy += 1) {
    for (let dx = -r; dx <= r; dx += 1) {
      const x = cx + dx;
      const y = cy + dy;
      if (x < 0 || y < 0 || x >= world.w || y >= world.h) continue;
      const i = y * world.w + x;
      const t = world.tiles[i];
      if (world.ground[i] === GROUND.FIRE) est.water = true;
      if (Math.abs(dx) <= 3 && Math.abs(dy) <= 3 && (t === TILE.GLASS || t === TILE.BARREL || t === TILE.BOULDER || t === TILE.WINDOW)) est.earth = true;
      if (t === TILE.PANEL || t === TILE.CRYSTAL) est.bolt = true;
      if (world.ground[i] === GROUND.WATER && world.enemies.some((g) => g.alive && Math.floor(g.x / T) === x && Math.floor(g.y / T) === y)) est.bolt = true;
    }
  }
  const blizko = (x, y, kl) => Math.hypot(x - p.x, y - p.y) <= kl * T;
  for (const o of world.obekty || []) {
    if (!o.ogon) continue;
    if (o.vid && String(o.vid).startsWith('svecha') && blizko(o.x, o.y, 3)) est.wind = true;
    else if (blizko(o.x, o.y, r)) est.water = true;
  }
  for (const pr of world.props || []) if (pr.kind === 'candle' && pr.lit && blizko(pr.x, pr.y, 3)) est.wind = true;
  if (world.enemies.some((g) => g.alive && (g.burning || 0) > 0 && blizko(g.x, g.y, r))) est.water = true;
  /* Вода у огня копит быстрее (NACHALO.vesVody): свеча у фонаря на старте
     давала ветру фору, и у горящего сена второй открывался ветер (приёмка 04.12). */
  for (const el of Object.keys(est)) if (est[el]) n.nuzhda[el] += dt * (el === 'water' ? NACHALO.vesVody : 1);
}

/* Следующая стихия: где нужда больше; ничья — порядок клавиш. */
export function sleduyushchaya(n) {
  const ostalos = ELEMENT_ORDER.filter((el) => !n.otkryto.includes(el));
  if (!ostalos.length) return null;
  return ostalos.reduce((a, b) => ((n.nuzhda[b] || 0) > (n.nuzhda[a] || 0) ? b : a));
}

/* =========================================================
   ШАГ — зовёт src/mir/shag.js после роста навыков
   ========================================================= */

function skazatFedor(world, civ, text) {
  if (world.marks) world.marks.push({ x: civ.x, y: civ.y - 22, text, big: false, life: 4.2, max: 4.2, speech: true, kto: civ });
  world.events.push({ type: 'speech', who: 'civil', text, x: civ.x, y: civ.y, nachalo: true });
}

export function shagNachala(world, dt) {
  const n = world.nachalo;
  if (!n || n.faza === 'konec') return;
  const p = world.player;
  n.vremya += dt;
  n.kd = Math.max(0, n.kd - dt);
  if (n.shchelk) n.shchelk = Math.max(0, n.shchelk - dt);

  for (const e of world.events) {
    if (e.type === 'locked' && n.nuzhda[e.element] !== undefined) n.nuzhda[e.element] += NACHALO.zaPopytku;
  }

  if (n.faza === 'idi' || n.faza === 'k-fedoru') {
    n.proshel = Math.max(n.proshel, Math.hypot(p.x - n.ot.x, p.y - n.ot.y) / T);
    if (n.faza === 'idi' && n.proshel >= NACHALO.shagovDoFedora) {
      n.faza = 'k-fedoru';
      world.events.push({ type: 'nachalo', what: 'shag' });
    }
    const fedor = world.civilians.find((c) => c.resident && c.resident.id === NACHALO.fedor && c.alive);
    /* Обзор башни на старте (zamki.obzor) держит свою подсказку — не перебивать. */
    if (fedor && (!world.hint || world.hint.step === 'nachalo-fedor')) {
      world.hint = { step: 'nachalo-fedor', text: SLOVA_NACHALA.kFedoru, cell: [Math.floor(fedor.x / T), Math.floor(fedor.y / T)], target: { x: fedor.x, y: fedor.y }, aim: false, since: world.hint && world.hint.step === 'nachalo-fedor' ? world.hint.since : world.time };
    }
    /* Посох — когда прошёл свои шаги и подошёл к Фёдору (или Фёдора нет). */
    const ryadom = !fedor || Math.hypot(fedor.x - p.x, fedor.y - p.y) <= NACHALO.fedorR * T;
    if (n.faza === 'k-fedoru' && ryadom && p.alive) {
      n.faza = 'ogon';
      p.bezPosoha = false;
      if (world.hint && world.hint.step === 'nachalo-fedor') world.hint = null;
      if (fedor) skazatFedor(world, fedor, SLOVA_NACHALA.fedor[0]);
      n.fedorDalshe = fedor ? 4.4 : 0;
      world.events.push({ type: 'nachalo', what: 'posoh' });
    }
    return;
  }
  /* Первый выстрел — в сено у фонаря (src/derevnya2/pristan.js). */
  if (n.faza === 'ogon') vestiKSenu(world, n.pervoeDelo);
  /* Потом — стрелка к воротам двора башни (там же). */
  vestiKVorotam(world, n);
  if (n.fedorDalshe > 0) {
    n.fedorDalshe -= dt;
    if (n.fedorDalshe <= 0) {
      const fedor = world.civilians.find((c) => c.resident && c.resident.id === NACHALO.fedor && c.alive);
      if (fedor) skazatFedor(world, fedor, SLOVA_NACHALA.fedor[1]);
    }
  }

  n.opros -= dt;
  if (n.opros <= 0) {
    nuzhdaVokrug(world, NACHALO.opros - n.opros);
    n.opros = NACHALO.opros;
  }

  const opyt = opytMira(world);
  if (!n.pervoeDelo && opyt > 0) {
    n.pervoeDelo = true;
    world.events.push({ type: 'nachalo', what: 'pervoe-delo' });
  }
  /* Хаб (пролог 15.12, план сюжетки): стихию даёт столб-счётчик места, не
     уровень; договор пересматривается тарифом — шаг за каждую стихию. */
  if (n.izBanok) {
    shagStolbov(world, dt);
    const kd = perezaryadDlya(n.otkryto.length, n.otkryto.length);
    if (kd !== n.perezaryad) { n.perezaryad = kd; n.kd = Math.min(n.kd, kd); }
  }
  const u = n.izBanok ? n.uroven : urovenPoOpytu(opyt);
  while (n.uroven < u) {
    n.uroven += 1;
    let stihiya = null;
    const k = n.otkryto.length;
    /* Хаб (src/hab/hab.js): стихии — только из банок пройденных мест. */
    if (!n.izBanok && k < ELEMENT_ORDER.length && n.uroven >= urovenStihii(k)) {
      stihiya = sleduyushchaya(n);
      n.otkryto.push(stihiya);
      if (NACHALO.zamok) grantElement(world, stihiya, 'nachalo');
    }
    n.perezaryad = perezaryadDlya(n.uroven, n.otkryto.length);
    n.kd = Math.min(n.kd, n.perezaryad);
    n.zhurnal.push({ t: +n.vremya.toFixed(2), uroven: n.uroven, stihiya, opyt: +opyt.toFixed(2) });
    world.events.push({ type: 'uroven', uroven: n.uroven, stihiya, otkryto: n.otkryto.length, perezaryad: n.perezaryad });
  }
  if (n.otkryto.length >= ELEMENT_ORDER.length && n.faza !== 'glavnoe') {
    n.faza = 'glavnoe';
    n.glavnoeV = +n.vremya.toFixed(2);
    world.events.push({ type: 'nachalo', what: 'glavnoe' });
  }
}
