/*
 * ПРОЛОГ НА ЮЖНОМ БЕРЕГУ (15.12, план сюжетки docs/plan-syuzhetki-2026-12-15,
 * рамка «А — Новенький на линии», выбор Сергея 15.12).
 *
 * Весь пролог — южный берег уже нарисованной карты деревни v2 (x 3–109,
 * y 61–75). Край держит река и рельеф, не стены: боковые мосты разобраны
 * (пролёт посередине — глубокая вода), средний мост — под полем сбыта, его
 * щиток стоит у сторожки (замок, показанный раньше ключа: молнии ещё нет).
 *
 * Стихию даёт МЕСТО, а не шкала опыта (план, «Что делать первым», шаг 1;
 * решение Сергея 15.12 заменяет «по шкале» 27.10): столб-счётчик Облмагсбыта
 * стоит там, где стихия нужна, — подошёл к нему, и тариф подключён.
 *
 *   ПРИСТАНЬ  огонь — от Фёдора с посохом (src/derevnya2/nachalo.js), как было;
 *   ПРОСЕКА   пояс деревьев поперёк берега (x 32–33), проход по дороге завален
 *             сеном: подожжёшь — свой пожар мешает пройти. Столб «ВОДА» — перед
 *             просекой (KHIMIYA: вода гасит, пар слепит);
 *   СЕНОВАЛ   сеновал-фитиль у реки (задачка 22.10, src/derevnya2/zadachki.js:
 *             свеча на бочке, копны к двери сарая) и страж у сарая (STRAZHA2) —
 *             столб «ВЕТЕР» перед ним: ветер в свечу — свеча в сено — страж с
 *             ведром. Ничего не скриптуется: цепочка выпадает из таблицы.
 *
 * Только в хабе (world.hab, derevnya.html?srazu&hab): мир деревни без хаба
 * не меняется — на нём стоят прежние проверки путей.
 * Поломка для проверки: PROLOG.on = false — пролога нет (tests/prolog.mjs).
 */
import { TILE, TILE_SIZE } from '../level.js';
import { ELEMENTS } from '../vendor/khimiya@1.4.1/magic.js';
import { grantElement, raiseStack } from '../mir/shag.js';
import { setCircuit } from '../mir/pitanie.js';
import { seesPoint } from '../vidimost.js';
import { speak } from '../vospriyatie/tolchok.js';

const T = TILE_SIZE;

export const PROLOG = {
  on: true,
  /* Просека: деревья поперёк берега; клетки, занятые стенами избы, — не трогаем. */
  proseka: { x: [32, 33], y: [61, 75], seno: [[32, 64], [33, 64], [32, 65], [33, 65], [32, 66], [33, 66]] },
  /* Мосты деревни через реку: x — настил, y — пролёт. Разобран — пролёт в воду. */
  /* y до 60: южный обломок настила тоже снят — с берега он читался началом
     моста, прогон pE 16.12 полпартии строил к нему лёд. Остаётся обломок на
     том берегу: мост виден разобранным. */
  razobrany: [{ x: [17, 18], y: [57, 60] }, { x: [90, 91], y: [57, 60] }],
  /* Средний мост — поле сбыта на южном въезде, щиток — на берегу у сторожки. */
  most: { pole: [[40, 60], [41, 60]], shchitok: [42, 62] },
  /* Дерево между щитком и камерой: искру не было видно с подхода к мосту
     (кадр 15.12, Рот: «обещание замка, его надо видеть»). */
  vidNaShchitok: [[44, 64]],
  /* Бочка с водой у сарая (как у фонаря пристани): стражу сеновала ближняя вода
     с его стороны. Без неё ближней была река за фитилём — он шёл к ней сквозь
     горящие копны и сгорал (trash/prolog/sen6.mjs, 15.12). */
  bochka: [64, 66],
  /* Радиус столба, клеток: подошёл — подключён. */
  stolbR: 1.8,
  /* Секунд от знамени тарифа до плашки второй руки. */
  rukiCherez: 3.6,
  /* Молния за Склад Монтёров (шаг 3, 16.12). */
  molniyaZaSklad: true,
};

/* Столбы-счётчики: id, клетка травы, какая стихия, где стоит словами. */
export const STOLBY = [
  { id: 'proseka', at: [29, 67], stihiya: 'water', gde: 'ПРОСЕКА' },
  { id: 'senoval', at: [61, 64], stihiya: 'wind', gde: 'СЕНОВАЛ' },
  /* Молния раньше Сторожки (Сергей 16.12: «Да, молния раньше»): с ней в руках
     идёшь назад к двери Сторожки — мимо искрящего щитка моста. Замок, который
     вспоминают. Склад Монтёров — вторая дорога (molniyaZaSklad). */
  { id: 'liniya', at: [84, 67], stihiya: 'bolt', gde: 'КОНЕЦ ЛИНИИ' },
];

export const tarifSlovo = (el) => `ТАРИФ «${ELEMENTS[el].name}» ПОДКЛЮЧЁН`;

/* Клетки берега под пролог (зовёт primenit в хабе, до шага мира). */
export function postavitProlog(world) {
  if (!PROLOG.on || !world || world.w !== 112) return false;
  const W = world.w;
  const set = (x, y, t) => { world.tiles[y * W + x] = t; };
  const tile = (x, y) => world.tiles[y * W + x];
  const { proseka } = PROLOG;
  const senoK = new Set(proseka.seno.map(([x, y]) => `${x},${y}`));
  for (let y = proseka.y[0]; y <= proseka.y[1]; y += 1) {
    for (const x of proseka.x) {
      const t = tile(x, y);
      if (senoK.has(`${x},${y}`)) { set(x, y, TILE.HAY); continue; }
      /* Только открытое снаружи: трава, дорога, куст. Изба (сруб, пол, дверь) и
         уже непроходимое остаются как есть. */
      if (t !== TILE.TRAVA && t !== TILE.DOROGA && t !== TILE.KUST) continue;
      set(x, y, TILE.DEREVO);
    }
  }
  for (const m of PROLOG.razobrany) for (let y = m.y[0]; y <= m.y[1]; y += 1) for (const x of m.x) set(x, y, TILE.DEEP);
  /* Поле на мосту — своей цепью от щитка у сторожки (src/mir/pitanie.js). */
  const doors = new Set();
  for (const [x, y] of PROLOG.most.pole) { set(x, y, TILE.FORCE); doors.add(y * W + x); }
  if (tile(...PROLOG.bochka) === TILE.TRAVA) set(...PROLOG.bochka, TILE.BARREL);
  for (const [x, y] of PROLOG.vidNaShchitok) if (tile(x, y) === TILE.DEREVO) set(x, y, TILE.TRAVA);
  const [sx, sy] = PROLOG.most.shchitok;
  set(sx, sy, TILE.PANEL);
  world.circuits = [...(world.circuits || []), { id: 'most-sbyta', powered: true, panels: new Set([sy * W + sx]), doors, alarm: false, nevtyanut: true }];
  world.circuitDoors = world.circuitDoors || new Set();
  for (const d of doors) world.circuitDoors.add(d);
  /* Щиток сторожки искрит, пока мост под полем (вид — src/view3d/vfx/vspyshki.js):
     замок показан раньше ключа, молния — из деревни (план, шаг 3). */
  /* Кольцо находит героя на мосту, а не по часам (план, сцена 7 «Мост»:
     «кольцо находит героя здесь, а не на 7-й секунде»): шагнул за поле
     среднего моста — kolcoY в пикселях, src/kolco/zapis.js, ringTick. */
  world.prolog = { stolby: {}, iskrit: [sx, sy], kolcoY: PROLOG.most.pole[0][1] * T };
  world.rebake = true;
  return true;
}

/* Ближний неподключённый столб: { id, at, stihiya, gde, d } или null. */
export function sleduyushchiyStolb(world) {
  if (!world || !world.prolog || !world.player) return null;
  const p = world.player;
  let best = null;
  for (const s of STOLBY) {
    if (world.elements.includes(s.stihiya)) continue;
    const d = Math.hypot(p.x - (s.at[0] + 0.5) * T, p.y - (s.at[1] + 0.5) * T) / T;
    if (!best || d < best.d) best = { ...s, d };
  }
  return best;
}

/*
 * Шаг: герой у столба — тариф подключён. Стихия — в мир (то же событие unlock,
 * что у банки, со своей строкой), в начало (otkryto) и договор пересмотрен:
 * выстрел чаще на шаг за каждый тариф (src/derevnya2/nachalo.js, perezaryadDlya).
 * Ответ — подключённая стихия или null.
 */
export function shagStolbov(world, dt = 0) {
  if (!world || !world.prolog || !world.player) return null;
  /* Вторая рука — после знамени тарифа, не поверх него (кадр 15.12: «ДВЕ
     СТИХИИ РАЗОМ» закрывала «ТАРИФ «ВОДА» ПОДКЛЮЧЁН»). */
  if (world.prolog.rukiCherez > 0) {
    world.prolog.rukiCherez -= dt;
    if (world.prolog.rukiCherez <= 0) raiseStack(world, 2, 'stolb');
  }
  /* Щиток моста выбили (молния или земля — khimiya-mir, pitanieShchitka) —
     искра гаснет, как от пропуска. */
  const most = world.prolog.iskrit && (world.circuits || []).find((k) => k.id === 'most-sbyta');
  if (most && !most.powered) world.prolog.iskrit = null;
  zovShchitka(world, dt);
  mostObzor(world);
  prachechnaya(world, dt, PRACHECHNAYA, 'prachKd', 'prachechnaya');
  prachechnaya(world, dt, PROSEKA_POST, 'prosekaKd', 'proseka-post');
  parProseki(world);
  if (!world.player.alive || world.player.bezPosoha) return null;
  const p = world.player;
  /* Шаг 3 плана (16.12): молния — за Склад Монтёров. Самоподключение склада
     снято (цепь 'sklad' выключена: земля или молния в щиток квартала, ток по
     бочке — src/derevnya2/zadachki.js) — сбыт подключает тариф «Молния».
     Ключ к способу «ток» в Сторожке и к искрящему щитку моста. */
  const sklad = PROLOG.molniyaZaSklad && (world.circuits || []).find((k) => k.id === 'sklad');
  if (sklad && !sklad.powered && !world.elements.includes('bolt') && grantElement(world, 'bolt', 'stolb')) {
    const ev = world.events[world.events.length - 1];
    ev.kicker = 'ОБЛМАГСБЫТ · ТАРИФ ПОДКЛЮЧЁН'; /* длинная «САМОПОДКЛЮЧЕНИЕ СНЯТО» резалась на 1512 (кадр 16.12) */
    ev.banner = tarifSlovo('bolt');
    const n = world.nachalo;
    if (n && !n.otkryto.includes('bolt')) n.otkryto.push('bolt');
    if (world.marks) world.marks.push({ x: p.x, y: p.y - 26, text: tarifSlovo('bolt'), big: true, life: 3.2, max: 3.2 });
    world.events.push({ type: 'stolb', id: 'sklad', stihiya: 'bolt', x: p.x, y: p.y });
    return 'bolt';
  }
  for (const s of STOLBY) {
    if (world.elements.includes(s.stihiya)) continue;
    const d = Math.hypot(p.x - (s.at[0] + 0.5) * T, p.y - (s.at[1] + 0.5) * T) / T;
    if (d > PROLOG.stolbR) continue;
    if (!grantElement(world, s.stihiya, 'stolb')) continue;
    const ev = world.events[world.events.length - 1];
    ev.kicker = 'ОБЛМАГСБЫТ · ТАРИФ ПОДКЛЮЧЁН';
    ev.banner = tarifSlovo(s.stihiya);
    world.prolog.stolby[s.id] = world.time;
    const n = world.nachalo;
    if (n && !n.otkryto.includes(s.stihiya)) n.otkryto.push(s.stihiya);
    if (world.marks) world.marks.push({ x: (s.at[0] + 0.5) * T, y: (s.at[1] + 0.5) * T - 26, text: tarifSlovo(s.stihiya), big: true, life: 3.2, max: 3.2 });
    /* Вторая стихия — вторая рука (как у банки в хабе, src/hab/hab.js primenit). */
    if (world.elements.length >= 2 && (world.stackLimit || 1) < 2) world.prolog.rukiCherez = PROLOG.rukiCherez;
    world.events.push({ type: 'stolb', id: s.id, stihiya: s.stihiya, x: p.x, y: p.y });
    return s.stihiya;
  }
  return null;
}

/*
 * Щиток зовёт молнию (Рот 16.12, (2) без слов; образец Zelda — мир
 * откликается на твою стихию): молния в руках и щиток ближе ZOV.kletok — искра
 * чаще, дуга от щитка к посоху, треск (событие 'shchitok-zov', звук и вид —
 * src/glavnoe/sobytiya.js, src/view3d/vfx/vspyshki.js). Прогон pI 16.12:
 * молния была, щиток в 6 клетках от двери — к нему не подошёл никто.
 */
export const ZOV = { on: true, kletok: 8, raz: 0.7, shchitovaya: [20, 45] };
function zovShchitka(world, dt) {
  const p = world.player;
  world.prolog.zov = 0;
  world.prolog.zovAt = null;
  if (!ZOV.on || !p || !p.alive || !world.elements.includes('bolt')) return;
  /* Кто зовёт: искрящий щиток моста и щиток щитовой квартала (Склад Монтёров,
     план шаг 3 «вернулся к щитку сторожки и к щитовой»), пока цепь под током. */
  const zovut = [];
  if (world.prolog.iskrit) zovut.push(world.prolog.iskrit);
  const sklad = (world.circuits || []).find((k) => k.id === 'sklad');
  if (sklad && sklad.powered) zovut.push(ZOV.shchitovaya);
  let isk = null, d = Infinity;
  for (const at of zovut) {
    const dd = Math.hypot(p.x - (at[0] + 0.5) * T, p.y - (at[1] + 0.5) * T) / T;
    if (dd < d) { d = dd; isk = at; }
  }
  if (!isk || d > ZOV.kletok) return;
  const sx = (isk[0] + 0.5) * T, sy = (isk[1] + 0.5) * T;
  world.prolog.zov = d;
  world.prolog.zovAt = isk;
  world.prolog.zovCherez = (world.prolog.zovCherez || 0) - dt;
  if (world.prolog.zovCherez > 0) return;
  world.prolog.zovCherez = ZOV.raz;
  /* Дуга: искры от щитка почти до посоха (не бьёт — тянется), ломаной;
     с 8 клеток должна читаться на 1512 и 390 (Рот 18.12: «3 точки — не видно»),
     поэтому искр по длине, крупные, и вспышка-брызги у самого щитка. */
  const n = Math.min(18, 4 + Math.round(d * 1.6)), ang = Math.atan2(p.y - sy, p.x - sx);
  for (let i = 0; i <= n; i += 1) {
    const k = (i / n) * 0.85;
    const j = (i % 2 ? 1 : -1) * 6;
    world.particles.push({ x: sx + (p.x - sx) * k - Math.sin(ang) * j, y: sy + (p.y - sy) * k + Math.cos(ang) * j, vx: 0, vy: 0, life: 0.6, max: 0.6, color: '#bfe8ff', size: 7 });
  }
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    world.particles.push({ x: sx, y: sy, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life: 0.4, max: 0.4, color: '#bfe8ff', size: 6 });
  }
  world.events.push({ type: 'shchitok-zov', x: sx, y: sy, d });
}

/* Сцена 7 «Мост» (план сюжетки: «камера летит к башне, рассказчик заговорил
   первый раз»): герой на среднем мосту идёт на север — камера облетает к башне
   подстанции и возвращается (src/view3d/kamera/oblet.js). Раз на мир; шаги по
   мосту облёт не режут (obletNeRezat), любое нажатие — режет. Через 5 с
   подсказка снята — двери мест снова в шапке. Death's Door: первый взгляд
   на цель — наградой за выход из пролога, а не слайдом на старте. */
/* stoyat — сколько с герой стоит (длина облёта, OBLET_LENGTH 3,3 с); 0 — идёт. */
export const MOST_OBZOR = { on: true, snyat: 5, stoyat: 3.3 };
function mostObzor(world) {
  const pr = world.prolog, p = world.player;
  const o = world.level && world.level.zamki && world.level.zamki.obzor;
  if (!MOST_OBZOR.on || !o || !p || !p.alive) return;
  if (pr.oblet != null) {
    const h = world.hint;
    if (h && h.step === 'most-obzor' && world.time - pr.oblet > MOST_OBZOR.snyat) world.hint = null;
    return;
  }
  const tx = Math.floor(p.x / T), ty = Math.floor(p.y / T);
  const [mx] = PROLOG.most.pole.map(([x]) => x);
  const naMostu = world.tiles[ty * world.w + tx] === TILE.MOST && Math.abs(tx - mx) <= 1 && ty < PROLOG.most.pole[0][1];
  if (!naMostu || p.vy >= 0) return;
  pr.oblet = world.time;
  if (MOST_OBZOR.stoyat) pr.stoyatDo = world.time + MOST_OBZOR.stoyat;
  world.hint = { step: 'most-obzor', text: o.tekst, cell: o.cel, target: { x: (o.cel[0] + 0.5) * T, y: (o.cel[1] + 0.5) * T }, aim: false, since: world.time, oblet: true, obletNeRezat: true };
}

/* Сцена 5 «Прачечная» (план: «верх и тень»; Сергей 18.12 «Окрик и за дверь»):
   страж у южной двери (src/derevnya2/zhiteli.js) видит героя в доме (зона —
   комнаты и двери, тот же canSee, что у стражи, src/vidimost.js) — окрик и
   герой за дверью, у ног стража. Без тревоги, розыска и тюрьмы: зона не в
   level.closed. Внутрь тихо — окном 14,65 присев (src/mir/vysota.js) или с
   навеса. Mark of the Ninja: поймали — откат к входу, а не провал. */
export const PRACHECHNAYA = { on: true, zona: [15, 64, 18, 67], post: [18, 68], von: [17, 69], kd: 1.5 };
/* Сцена 2 «Просека» (план: «залил огонь — пар ослепил контролёра, прошёл
   мимо»): контролёр за сеном лицом на запад, на проход через просеку. Увидел
   идущего — окрик и назад на запад, как у прачечной. Пар от залитого пожара
   держит взгляд (vidimost.js, cloudsBlock) — сквозь пар проходишь. */
/* zona — проход сквозь сено и до самого контролёра (32–36). par — сколько
   держится пар над проходом (обычный — 4,2 с, прячет 3,7): с телефона надо
   залить, прицелиться заново и дойти — Рот 18.12 «успевал игрок на телефоне».
   parR — радиус в клетках: облако над сеном закрывает и клетки у контролёра. */
export const PROSEKA_POST = { on: true, zona: [32, 63, 36, 67], post: [37, 65], von: [30, 65], kd: 1.5, par: 10, parR: 4 };

/* Пар над просекой держится дольше (PROSEKA_POST.par): облако, родившееся над
   проходом, продлевается один раз. */
function parProseki(world) {
  const z = PROSEKA_POST;
  if (!z.on || !z.par || !world.clouds) return;
  for (const c of world.clouds) {
    if (c.kind !== 'steam' || c.prosekaDolgo) continue;
    const tx = c.x / T, ty = c.y / T;
    if (tx < z.zona[0] - 1 || tx > z.zona[2] + 2 || ty < z.zona[1] || ty > z.zona[3] + 1) continue;
    c.prosekaDolgo = true;
    if (c.life < z.par) { c.life = z.par; c.span = z.par; }
    c.r = Math.max(c.r, (z.parR || 0) * T);
    /* Пар встаёт над серединой прохода: накрывает и обход у контролёра. */
    if (z.parR) { c.x = ((z.zona[0] + z.zona[2]) / 2 + 0.5) * T; c.y = ((z.zona[1] + z.zona[3]) / 2 + 0.5) * T; }
  }
}

function prachechnaya(world, dt, z, kdKey, sobytie) {
  const pr = world.prolog, p = world.player;
  if (!z.on || !p || !p.alive) return;
  if (pr[kdKey] > 0) pr[kdKey] -= dt;
  const tx = Math.floor(p.x / T), ty = Math.floor(p.y / T);
  if (tx < z.zona[0] || tx > z.zona[2] || ty < z.zona[1] || ty > z.zona[3]) return;
  const g = (world.enemies || []).find((e) => e.alive !== false && Math.hypot(e.x - (z.post[0] + 0.5) * T, e.y - (z.post[1] + 0.5) * T) < 2 * T);
  if (!g || !seesPoint(world, g, p.x, p.y)) return;
  /* «Куда? Назад!» — у прачечной и на просеке; Сергей 18.12: «оставить». */
  /* kd глушит только окрик: отброс — всегда, иначе 1,5 с после окрика проход
     открыт (п.21, 18.12: «отброс — и тут же прошёл»). */
  if (!(pr[kdKey] > 0)) { speak(world, g, 'Куда? Назад!', 'guard', sobytie); pr[kdKey] = z.kd; }
  p.x = (z.von[0] + 0.5) * T; p.y = (z.von[1] + 0.5) * T; p.vx = 0; p.vy = 0;
  world.events.push({ type: sobytie, what: 'vygnal', x: p.x, y: p.y });
}

/* Пропуск Сторожки (src/hab/hab.js, MESTA.komnata.propusk): контролёр пускает —
   поле с моста снято. Щиток больше не искрит. */
export function otkrytMost(world) {
  const c = (world.circuits || []).find((k) => k.id === 'most-sbyta');
  if (!c) return false;
  setCircuit(world, c, false);
  if (world.prolog) world.prolog.iskrit = null;
  return true;
}
