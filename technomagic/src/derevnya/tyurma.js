/*
 * ДЕРЕВНЯ — ТЮРЬМА «ОБЛМАГСБЫТА» (12.10, docs/TYURMA.md, часть 10 отзыва
 * Сергея). Мир без DOM: проверка — tests/tyurma.mjs через настоящий мир.
 *
 *   ЖИВЫМ     пока герой не убил стражника, удар стражи (бита — 'melee',
 *             выстрел — 'shot') не убивает, а оглушает и арестовывает:
 *             killPlayer (src/mir/smert.js) спрашивает arestVmestoSmerti.
 *             Убил (событие 'kill' не от стражи) — TYURMA.otkatUbiystva
 *             секунд стража бьёт насмерть (smertelno). Арест — не смерть:
 *             world.state остаётся 'play', кольцо (src/kolco/) его не
 *             откатывает.
 *   КАМЕРА    блок в скале под уступом башни (src/derevnya/karta.js,
 *             DEREVNYA_PUT.tyurma): камера, дверь камеры, гнилая решётка в
 *             караулку, сундук улик, проходная на юг. Посох изъят
 *             (player.bezPosoha): без посоха нет ни набора, ни удара
 *             посохом (src/mir/igrok.js, udar.js) — только ноги и разговор.
 *             Ноша — на землю; банка Верховного — обратно в подвал (ядро
 *             проходимо и после посадки).
 *   СРОК      TYURMA.srok секунд настоящих (world.clock: замедление его не
 *             тянет), таймер — в строке тюрьмы (src/glavnoe/hud.js).
 *             «ОТСИДЕТЬ» есть, но время не ускоряет: только говорит, сколько
 *             ждать, и что выход рядом. Срок вышел — дверь камеры открыта.
 *   ВЫХОДЫ    каждая посадка — 2–3 из VYHODY (vybratVyhody, детерминированно
 *             от сида тюрьмы и номера посадки), хотя бы один без условия.
 *             Как проходится каждый — src/derevnya/tyurma-vyhody.js.
 *   КАРУСЕЛЬ  вышел — иногда тут же взяли снова (TYURMA.karusel): «с
 *             возвращением, постоянный клиент». Выход, которым ушёл,
 *             закрыт (zakryto: «решётку починили»): копится, как память
 *             деревни (src/derevnya/tyurma-pamyat.js), стирает только
 *             «НОВАЯ ИГРА С НУЛЯ». Открытых меньше двух — чинят старейший
 *             («опять прогнило»): камера без выхода — это не загадка.
 *
 * Строки (VYHODY.*.imya, src/rasskazchik/stroki.js) — черновик сессии,
 * не голос Сергея.
 *
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: TYURMA.on = false — стража снова убивает;
 * tests/tyurma.mjs, «стража без убийств — арест», обязан покраснеть.
 */

import { TILE, TILE_SIZE } from '../level.js';
import { createAlarm } from '../vendor/stels-ii@1.0.0/alarm.js';
import { sbrosit } from '../khimiya-mir.js';
import { DEREVNYA_PUT } from './karta.js';

/* Места тюрьмы — из данных этажа (level.put, деревня v2 — src/derevnya2/
   karta.js); этаж без них — v1 (src/derevnya/karta.js). */
export const putOf = (world) => (world && world.level && world.level.put) || DEREVNYA_PUT;

const T = TILE_SIZE;

export const TYURMA = {
  on: true,
  /* Прощение новичка (разбор Fable 27.11, п.4: «новичок в тюрьме к ~3,5
     мин»; «донос — предупреждение, не тюрьма»): первый арест в первые sek
     секунд ПЕРВОГО прохождения деревни v2 — предупреждение: ношу забрали,
     стража успокоилась, в камеру не ведут. Второй — тюрьма как была. */
  proshchenie: { on: true, sek: 300 },
  srok: 240,              /* с настоящих: «несколько минут» */
  porogUbiystv: 1,        /* столько убитых стражников — и бьют насмерть */
  /* Предупреждение до смертельного режима (19.12, альфа Д10б; бот-новичок у
     ворот: первый же убитый стражник — и стража бьёт насмерть, 0/5 до титров).
     Первый проступок против стражи (убил, уложил спать) — предупреждение, не
     счёт; убийства в течение sek секунд после него — тот же случай. Убил после
     — считается, бьют насмерть. on: false — как было (первый убитый). */
  predupUbiystva: { on: true, sek: 12 },
  otkatUbiystva: 300,     /* с после последнего убийства — потом снова живым */
  vzyatka: 5,             /* монет надзирателю */
  ubezhdenie: 0.5,        /* УБЕЖДЕНИЕ не ниже — уговорил */
  pinkov: { reshetka: 3, kirpich: 4 },
  pinokPauza: 0.45,       /* с между пинками */
  pinokR: 1.3 * T,        /* до середины клетки, которую пинаешь */
  pinokDuga: 1.2,         /* рад, в обе стороны от взгляда */
  slivSek: 1.2,           /* присев на сливе — сорвал решётку и пролез */
  ryadomR: 1.75 * T,      /* отмычка у двери, огарок у соломы */
  amnistiyaKazhdye: 60,   /* «Амнистия выходного дня» — по часам мира */
  amnistiyaMin: 20,       /* не раньше стольких секунд после посадки */
  karusel: 0.35,          /* доля выходов, после которых тут же берут снова */
  karuselCherez: 1.5,     /* с после выхода */
  ulikiR: 1.4 * T,        /* у сундука улик — посох в руках */
};

/*
 * Выходы. bezUsloviya — проходится, если выпал в наборе; остальные ждут
 * своего: монет, навыка, задания Сани, часа амнистии.
 */
export const VYHODY = {
  reshetka: { imya: 'ГНИЛАЯ РЕШЁТКА', kak: 'Пни решётку — она гнилая', bezUsloviya: true, pochinili: 'Решётку починили' },
  kirpich: { imya: 'КИРПИЧ В ОКНЕ', kak: 'Расшатай кирпич пинками и пролезь присев', bezUsloviya: true, pochinili: 'Кирпич заложили на раствор' },
  podkup: { imya: 'ПОДКУП', kak: `Надзиратель берёт ${TYURMA.vzyatka} монет`, bezUsloviya: false, pochinili: 'Надзирателя сменили — этот не берёт' },
  ugovorit: { imya: 'УГОВОРИТЬ', kak: 'Надзиратель любит, когда с ним говорят', bezUsloviya: false, pochinili: 'Надзиратель надел беруши' },
  otmychka: { imya: 'ОТМЫЧКА ОТ САНИ', kak: 'Саня передаст отмычку — если ты ему помог', bezUsloviya: false, pochinili: 'Замок сменили — Санина не берёт' },
  sliv: { imya: 'СЛИВ', kak: 'Присядь на слив — решётка стока еле держится', bezUsloviya: true, pochinili: 'Сток забетонировали' },
  amnistiya: { imya: 'АМНИСТИЯ ВЫХОДНОГО ДНЯ', kak: 'Государь милует по графику', bezUsloviya: false, pochinili: 'Амнистию отменили до следующей акции' },
  ogon: { imya: 'ПОДЖЕЧЬ СОЛОМУ', kak: 'Огарок у соломы, дверь деревянная', bezUsloviya: true, pochinili: 'Солому сменили на негорючую' },
};
export const SPISOK = Object.keys(VYHODY);

/* Детерминированный шум: сид тюрьмы, номер посадки, соль. */
export function hesh(sid, n, sol = 0) {
  let h = (sid >>> 0) ^ Math.imul(n + 1, 0x9e3779b1) ^ Math.imul(sol + 7, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/*
 * Набор выходов n-й посадки: из открытых (не в zakryto), 2 или 3, хотя бы
 * один без условия. Открытых меньше двух — добираются старейшие закрытые.
 */
export function vybratVyhody(sid, n, zakryto = [], h = hesh) {
  const otkryty = SPISOK.filter((id) => !zakryto.includes(id));
  const zapas = zakryto.filter((id) => SPISOK.includes(id));
  while (otkryty.length < 2 && zapas.length) otkryty.push(zapas.shift());
  const ryad = otkryty
    .map((id, i) => ({ id, k: h(sid, n, i * 31 + SPISOK.indexOf(id)) }))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.id);
  const skolko = Math.min(ryad.length, h(sid, n, 999) < 0.5 ? 2 : 3);
  const nabor = ryad.slice(0, skolko);
  if (!nabor.some((id) => VYHODY[id].bezUsloviya)) {
    const prostoy = ryad.find((id) => VYHODY[id].bezUsloviya);
    if (prostoy) nabor[nabor.length - 1] = prostoy;
  }
  return nabor;
}

const kletka = ([x, y], w) => y * w + x;
export const centr = ([x, y]) => ({ x: (x + 0.5) * T, y: (y + 0.5) * T });
export const vBloke = (cx, cy, world) => {
  const [BX0, BY0, BX1, BY1] = putOf(world).tyurma;
  return cx >= BX0 && cx <= BX1 && cy >= BY0 && cy <= BY1;
};
export const kletkaGeroya = (p) => [Math.floor(p.x / T), Math.floor(p.y / T)];

/* Начало прохождения (src/derevnya/sled.js): тюрьма пуста. Сид ставит
   обвязка (src/glavnoe/derevnya.js) или проверка; память — оттуда же. */
export function nachatTyurmu(world, level) {
  if (!level.tyurma) { world.tyurma = null; return; }
  world.tyurma = {
    sid: level.tyurmaSid >>> 0,
    posadok: 0,
    zakryto: [],
    istoriya: [],
    sidit: null,
    bezPosoha: false,
    oblava: null,
    karuselPodryad: 0,
    ubil: 0,
    ubilT: -Infinity,
    pamyatGryaz: false,
    pamyatVzyata: false,
  };
}

/*
 * Проступок игрока против стражи (из shagTyurmy): убил или уложил спать.
 * true — убийство засчитано (ведёт к смертельному режиму). Текст
 * предупреждения (src/glavnoe/tyurma.js) — ждёт Сергея.
 */
export function uchestProstupok(world, e) {
  const t = world.tyurma;
  const now = world.clock || 0;
  const pu = TYURMA.predupUbiystva;
  if (!pu || !pu.on) {
    if (e.type !== 'kill') return false;
    t.ubil += 1; t.ubilT = now;
    return true;
  }
  if (t.predupT == null) {
    t.predupT = now;
    world.events.push({ type: 'preduprezhdenie', prichina: 'strazha-udar', x: world.player.x, y: world.player.y });
    return false;
  }
  if (e.type !== 'kill' || now - t.predupT < pu.sek) return false;
  t.ubil += 1; t.ubilT = now;
  return true;
}

/* Убил стражника недавно — бьют насмерть. */
export function smertelno(world) {
  const t = world.tyurma;
  return Boolean(t) && t.ubil >= TYURMA.porogUbiystv && (world.clock || 0) - t.ubilT < TYURMA.otkatUbiystva;
}

/*
 * Из killPlayer: удар стражи — арест вместо смерти? true — смерти нет.
 * Сидящего стража не трогает (пуля в окно камеры — мимо).
 */
export function arestVmestoSmerti(world, angle, cause) {
  const t = world.tyurma;
  if (!TYURMA.on || !t || world.state !== 'play') return false;
  if (cause !== 'melee' && cause !== 'shot') return false;
  if (t.sidit) return true;
  if (smertelno(world)) return false;
  world.events.push({ type: 'oglushen', cause, x: world.player.x, y: world.player.y });
  arestovat(world, { prichina: cause });
  return true;
}

/* Клетки блока тюрьмы — как на карте: дверь заперта, решётка цела, кирпич
   на месте, солома свежая; гарь и жар сняты. */
function pribrat(world) {
  const lv = world.level;
  const [BX0, BY0, BX1, BY1] = putOf(world).tyurma;
  for (let y = BY0; y <= BY1; y += 1) {
    for (let x = BX0; x <= BX1; x += 1) {
      const at = y * world.w + x;
      if (world.tiles[at] !== lv.tiles[at]) { world.tiles[at] = lv.tiles[at]; world.rebake = true; }
      if (world.ground) { world.ground[at] = 0; if (world.groundLife) world.groundLife[at] = 0; }
      if (world.khim) sbrosit(world, at);
    }
  }
}

/* Ноша при аресте: банка — обратно в подвал, прочее — на землю. */
function izyatNoshu(world) {
  const p = world.player;
  const r = p.ruki;
  if (!r) return;
  p.ruki = null;
  if (r.vid === 'banka' && world.core) {
    const c = centr(putOf(world).yadro);
    world.core.taken = false;
    world.core.x = c.x;
    world.core.y = c.y;
    if (world.operation) world.operation.coreTaken = false;
    if (world.nosha) world.nosha.banka = false;
    world.events.push({ type: 'tyurma', what: 'banka-nazad' });
    return;
  }
  if (world.nosha) world.nosha.lezhit.push({ vid: r.vid, voda: Boolean(r.voda), zadanie: r.zadanie, zapas: r.zapas, x: p.x, y: p.y });
}

/* Стража успокаивается: героя увели, искать некого. */
function uspokoit(world) {
  if (world.trevoga) world.trevoga = createAlarm();
  world.engaged = false;
  for (const e of world.enemies) {
    if (!e.alive) continue;
    if (e.state === 'chase' || e.state === 'alert' || e.state === 'search') e.state = 'idle';
    e.heard = null;
    /* Обида лестницы реакции (src/vospriyatie/tolchok.js): отсидел — с
       чистого листа, иначе бой (ступень 3) встречал бы у ворот тюрьмы. */
    e.grudge = 0;
    e.grudgeAt = world.time;
    e.linger = 0;
  }
  world.bullets = world.bullets.filter((b) => b.from !== 'enemy');
  if (world.zhiteli) world.zhiteli.wanted = false;
}

/* Первый арест новичка — предупреждение (TYURMA.proshchenie). true — простили. */
function prostitNovichka(world, prichina) {
  const t = world.tyurma;
  const lv = world.level || {};
  const pr = TYURMA.proshchenie;
  if (!pr || !pr.on || t.prosheno || t.posadok > 0 || !lv.derevnya2 || (lv.prohod || 1) !== 1 || (world.time || 0) >= pr.sek) return false;
  t.prosheno = true;
  izyatNoshu(world);
  uspokoit(world);
  t.oblava = null;
  world.events.push({ type: 'preduprezhdenie', prichina, x: world.player.x, y: world.player.y });
  return true;
}

/* Посадить: стража взяла, карусель или проверка. */
export function arestovat(world, { prichina = 'strazha', karusel = false } = {}) {
  const t = world.tyurma;
  if (!t || t.sidit) return false;
  if (prostitNovichka(world, prichina)) return 'preduprezhdenie';
  const p = world.player;
  t.posadok += 1;
  t.oblava = null;
  const n = t.posadok;
  const vyhody = vybratVyhody(t.sid, n, t.zakryto);
  izyatNoshu(world);
  /* Посох — в сундук улик; камень из посоха — в карман. */
  if (p.kamenV) { p.kamenV = false; p.kamni = (p.kamni || 0) + 1; }
  p.stack = [];
  p.charging = null;
  p.chargeLeft = 0;
  p.windup = 0;
  p.pending = null;
  p.strike = null;
  p.stun = 0;
  p.climb = null;
  p.air = 0;
  p.land = 0;
  p.level = 0;
  p.crouch = false;
  p.burning = 0;
  const c = centr(putOf(world).kamera);
  p.x = c.x;
  p.y = c.y;
  p.vx = 0;
  p.vy = 0;
  p.angle = Math.PI;
  t.bezPosoha = true;
  p.bezPosoha = true;
  pribrat(world);
  uspokoit(world);
  const now = world.clock || 0;
  const k = TYURMA.amnistiyaKazhdye;
  t.sidit = {
    n,
    nachalo: now,
    srok: TYURMA.srok,
    vyhody,
    pinki: { reshetka: 0, kirpich: 0 },
    pinokT: -Infinity,
    sliv: 0,
    dver: null,          /* кто открыл дверь камеры: podkup, ugovorit, otmychka, amnistiya, ogon, srok */
    cherez: null,        /* через что вышел из камеры (дверь или решётка) */
    amnistiyaV: Math.ceil((now + TYURMA.amnistiyaMin) / k) * k,
    sidim: false,
    kvitanciya: 1000 + Math.floor(hesh(t.sid, n, 77) * 9000),
    otkazy: {},
  };
  t.istoriya.push({ n, vyhody, prichina, karusel });
  if (t.istoriya.length > 30) t.istoriya.shift();
  t.pamyatGryaz = true;
  t.karuselPodryad = karusel ? t.karuselPodryad + 1 : 0;
  const zakryty = t.zakryto.filter((id) => SPISOK.includes(id));
  world.events.push({ type: 'arest', n, vyhody, prichina, karusel, zakryto: zakryty, srok: TYURMA.srok, kvitanciya: t.sidit.kvitanciya });
  return true;
}

/* Вышел из блока: выход закрыт впредь, карусель решает, надолго ли. */
export function vyshel(world, vyhod) {
  const t = world.tyurma;
  const s = t.sidit;
  t.sidit = null;
  if (VYHODY[vyhod]) {
    t.zakryto = [...t.zakryto.filter((id) => id !== vyhod), vyhod];
  }
  t.pamyatGryaz = true;
  const posl = t.istoriya[t.istoriya.length - 1];
  if (posl) posl.vyhod = vyhod;
  const k = hesh(t.sid, s.n, 4242);
  const karusel = TYURMA.karusel > 0 && k < TYURMA.karusel && t.karuselPodryad < 1
    && SPISOK.some((id) => !t.zakryto.includes(id));
  if (karusel) t.oblava = { t: (world.clock || 0) + TYURMA.karuselCherez };
  world.events.push({ type: 'pobeg', vyhod, n: s.n, sekund: Math.round((world.clock || 0) - s.nachalo), karusel });
}

/* Сколько сидеть осталось, с. */
export function ostalos(world) {
  const s = world.tyurma && world.tyurma.sidit;
  if (!s) return 0;
  return Math.max(0, s.srok - ((world.clock || 0) - s.nachalo));
}

export const kletkaTyurmy = (world, at) => kletka(at, world.w);
