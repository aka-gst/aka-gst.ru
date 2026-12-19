/*
 * ЗАКОН В ДУХЕ ULTIMA ONLINE: «ПОЙМАН С ПОЛИЧНЫМ», РОЗЫСК, СТАТУС ГЕРОЯ
 * (27.10, этап 3 плана docs/PLAN-STROYKI-2026-10-27.md; разбор —
 * docs/RAZBOR-ULTIMA-ONLINE.md §3.2–3.3 и §4, история №1).
 *
 * Петля «украл → потратил → спрятался» начинается здесь: кража — не
 * нажатие, а последствие в мире (монеты в кошеле, чужая монета в руке), и
 * преступлением она становится, только если её ВИДЕЛИ.
 *
 *   КАРМАН     удачная карманная кража (событие karmannik ok) и подбор
 *              чужой монеты (coin-picked chuzhaya: монета выпала у стража,
 *              src/zakon/dyryavyy-karman.js) — преступление kind 'karman'
 *              (src/vospriyatie/svideteli.js, crimeOf). Видят те же глаза,
 *              что у свидетелей (конус и свет МГС): кто не видел — не знает.
 *              Сама жертва ловит, только если смотрит на героя конусом:
 *              чутьё спиной у кражи не в счёт — на нём и стоит карман.
 *   КРИК       житель, увидевший карман, сначала орёт («Вор!»): шум в
 *              ZAKON.krikKletok клеток — стража в радиусе идёт на крик, — и
 *              только потом бежит доносить (как раньше). В его образе героя
 *              (src/zhiteli/obraz.js) — «вор» своими глазами; дальше знание
 *              идёт слухом через образ, своего счёта нет.
 *   РОЗЫСК     ZAKON.rozyskSek секунд (UO: флаг преступника 2 мин, у нас
 *              полчаса игры — 60 с) с последнего крика, доноса или поимки
 *              на глазах. Пока идёт:
 *                * стража не предупреждает — лестница реакции молчит
 *                  (src/vospriyatie/tolchok.js, ladderApplies): увидел — бой;
 *                * зеваки — жители, у которых в образе «вор», — видя героя
 *                  ближе ZAKON.zevakaKletok клеток, зовут стражу;
 *              кончился — розыск снят, донос забыт (zh.wanted).
 *   ГОРЯЧЕЕ    арест в первые ZAKON.goryacheeSek секунд после кражи —
 *              краденые монеты уходят в улики (UO: краденое «горячее» 2 мин).
 *   ЗВОН       упавшую монету слышно: жители в радиусе звона поворачиваются
 *              на него (src/rasporyadok.js, занятость 'zvon') — так торговка
 *              видит, кто её поднял.
 *   СТАТУС     statusGeroya: 'chist' | 'rozysk' | 'ubiyca' — для знака у
 *              шкалы (src/glavnoe/status-geroya.js), без окна характеристик.
 *   РАННИЙ     (решение Сергея 27.10, вечер, п.4: «ранний розыск смягчить в
 *   ДОНОС      первые 5 минут») первые RANNIY.sek секунд прохождения донос о
 *              ПОДЖОГЕ или ЗАМЫКАНИИ (RANNIY.vidy — то, что новичок делает
 *              нечаянно, пробуя стихии: первый же огонь у пристани ложится
 *              на прилавок Кузьмича, Фёдор видит) — только окрик стража:
 *              розыска нет, обыска нет, тревоги нет, донос не помнят
 *              (zh.wanted не ставится — src/vospriyatie/svideteli.js, report).
 *              Убийство, нападение, кража, карман — как всегда: это не
 *              нечаянно. «Прощать можно, врать числом нельзя»: статус честно
 *              «чист» (розыска нет), а экран прямо говорит, что прощено и до
 *              какой минуты (src/glavnoe/sobytiya.js, donos-proshchen).
 *              Почему не «розыск короче»: короткий розыск всё равно сажает
 *              того, кто стоит на месте (стража видит — бой без лестницы), а
 *              стоит как раз новичок, не понимающий, что значит «РОЗЫСК».
 *              Поломка для проверки: RANNIY.on = false — tests/uo-ranniy.mjs,
 *              «стоял на месте — не сел», обязан покраснеть.
 *
 * Только на этаже с level.zakonUO (деревня v2). Строки — черновик сессии,
 * все в docs/OZVUCHIT-UO.md (tests/uo-poyman.mjs сверяет список).
 *
 * Поломки для проверки: ZAKON.karman = false — карман не преступление
 * (зевака видит и молчит); ZAKON.zvon = false — на звон никто не
 * оборачивается; ZAKON.on = false — розыска нет вовсе.
 */

import { TILE_SIZE } from '../level.js';
import { hasSight } from '../mir/telo.js';
import { emitNoise } from '../mir/zvuk-chasticy.js';
import { NOISE } from '../vendor/stels-ii@1.0.0/tuning.js';
import { speak } from '../vospriyatie/tolchok.js';
import { uznat, sozdatObraz, CHISLA_OBRAZA } from '../zhiteli/obraz.js';
import { callGuard, nearestGuardTo } from '../zhiteli/mir.js';
import { smertelno } from '../derevnya/tyurma.js';

export const RANNIY = { on: true, sek: 300, vidy: ['arson', 'hack'] };

export const ZAKON = {
  on: true,
  karman: true,
  zvon: true,
  rozyskSek: 60,
  krikKletok: 6,
  zevakaKletok: 6,
  zevakaKd: 8,
  goryacheeSek: 60,
  zvonSek: 3,
};

/* Строки. Каждая — в docs/OZVUCHIT-UO.md. */
export const SLOVA_UO = {
  krik: ['Вор! Держи вора! Средь бела дня по карманам!', 'Караул! Обчистили, пока он ворон считал!'],
  donos: ['Там вор! По карманам шарит, а вы стоите!'],
  zevaka: ['Вон он, тот самый! Стража, сюда!', 'Держите его, это который по карманам!'],
  /* Ранний донос (RANNIY): страж выслушал и только окрикнул. */
  okrik: ['Новенький, что ли? Огнём тут не балуют. Запомни, а то в кутузку', 'Опять жжёшь? Пока прощаю. Освоишься — спрошу как со всех'],
};
export const vseSlovaUO = () => Object.values(SLOVA_UO).flat();

export const zakonVkl = (world) => Boolean(ZAKON.on && world && world.level && world.level.zakonUO);

const sostoyanie = (world) => {
  if (!world.zakon) world.zakon = { rozysk: null, kradeno: [], krikov: 0, zevak: 0, zvonov: 0, zevakaKd: {} };
  return world.zakon;
};

/* Идёт ли розыск сейчас. */
export function vRozyske(world) {
  const z = world.zakon;
  return Boolean(zakonVkl(world) && z && z.rozysk && (world.clock || 0) < z.rozysk.do);
}

/*
 * Ранний донос (RANNIY): прощён ли — и если да, страж окрикивает (его
 * слова слышно у него, не у героя), событие для экрана. Зовёт донос
 * свидетеля (src/vospriyatie/svideteli.js, report) до тревоги и обыска.
 */
export function prostitRanniy(world, guard, crime) {
  if (!zakonVkl(world) || !RANNIY.on || !crime || !RANNIY.vidy.includes(crime.kind)) return false;
  if ((world.time || 0) >= RANNIY.sek) return false;
  const z = sostoyanie(world);
  z.okrikov = (z.okrikov || 0) + 1;
  if (guard) speak(world, guard, SLOVA_UO.okrik[(z.okrikov - 1) % SLOVA_UO.okrik.length], 'guard', 'okrik');
  world.events.push({ type: 'donos-proshchen', kind: crime.kind, x: crime.x, y: crime.y, okrikov: z.okrikov, doSek: RANNIY.sek });
  return true;
}

/* Начать или продлить розыск. */
export function nachatRozysk(world, za) {
  if (!zakonVkl(world)) return false;
  /* Сидит — уже взяли: запоздалый донос розыска не начинает. */
  if (world.tyurma && world.tyurma.sidit) return false;
  const z = sostoyanie(world);
  const now = world.clock || 0;
  const byl = vRozyske(world);
  z.rozysk = { ot: byl ? z.rozysk.ot : now, do: now + ZAKON.rozyskSek, za };
  world.events.push({ type: 'rozysk', za, novyy: !byl, sek: ZAKON.rozyskSek });
  return true;
}

/*
 * Статус героя для знака: убийца — убил стражника недавно (стража бьёт
 * насмерть, src/derevnya/tyurma.js) или кто-то из жителей знает, что на нём
 * хорошая кровь (src/karma.js); розыск — идёт розыск или на него донесли;
 * иначе чист.
 */
export function statusGeroya(world) {
  if (!world) return 'chist';
  const znayut = world.karma && Object.keys(world.karma.known || {}).length > 0;
  if (smertelno(world) || znayut) return 'ubiyca';
  if (vRozyske(world) || (world.zhiteli && world.zhiteli.wanted)) return 'rozysk';
  return 'chist';
}

/*
 * Житель увидел карман: крик (зовётся из witnessReact, src/vospriyatie/
 * reakcii.js). Возвращает настроение свидетеля.
 */
export function krikVor(world, civ, crime) {
  const z = sostoyanie(world);
  z.krikov += 1;
  emitNoise(world, civ.x, civ.y, ZAKON.krikKletok * TILE_SIZE, 'krik');
  speak(world, civ, SLOVA_UO.krik[(z.krikov - 1) % SLOVA_UO.krik.length], 'resident', 'vor');
  world.events.push({ type: 'vor-krik', id: civ.resident ? civ.resident.id : null, x: civ.x, y: civ.y, kind: crime.kind });
  /* Образ ещё не заведён (кража в первом кадре) — завести: знание не теряется. */
  if (!world.obraz && world.level.obrazIgroka) sozdatObraz(world);
  if (civ.resident && world.obraz) uznat(world, civ, 'vor', 'videl', 1, world.time);
  /* Уже орёт — звать стражу второй раз в тот же миг незачем. */
  if (civ.resident) z.zevakaKd[civ.resident.id] = world.time + ZAKON.zevakaKd;
  nachatRozysk(world, crime.kind);
  return 'panic';
}

/* Звон монеты: жители в радиусе, у кого нет стены до неё, смотрят туда. */
function zvon(world, e) {
  if (!ZAKON.zvon) return;
  const z = sostoyanie(world);
  for (const civ of world.civilians) {
    if (!civ.alive || civ.downed > 0 || !civ.resident) continue;
    if (Math.hypot(civ.x - e.x, civ.y - e.y) > NOISE.coin) continue;
    if (!hasSight(world, civ.x, civ.y, e.x, e.y)) continue;
    civ.glyadit = { x: e.x, y: e.y, do: world.time + ZAKON.zvonSek };
    civ.angle = Math.atan2(e.y - civ.y, e.x - civ.x);
    z.zvonov += 1;
    world.events.push({ type: 'zvon-uslyshal', id: civ.resident.id, x: civ.x, y: civ.y });
  }
}

/* Для распорядка: житель смотрит на звон — не до дел. */
export const smotritNaZvon = (world, civ) => Boolean(civ && civ.glyadit && civ.glyadit.do > world.time);

/* Зеваки: розыск идёт, житель с «вором» в образе видит героя — зовёт стражу. */
function zevaki(world) {
  const z = world.zakon;
  const p = world.player;
  if (!p.alive || !world.obraz) return;
  for (const civ of world.civilians) {
    if (!civ.alive || civ.downed > 0 || !civ.resident) continue;
    const id = civ.resident.id;
    const img = world.obraz.zh[id];
    if (!img || !img.vor || img.vor.sila < CHISLA_OBRAZA.POROG) continue;
    if ((z.zevakaKd[id] || -Infinity) > world.time) continue;
    if (civ.witness && (civ.witness.state === 'run' || civ.witness.state === 'talk')) continue;
    if (Math.hypot(civ.x - p.x, civ.y - p.y) > ZAKON.zevakaKletok * TILE_SIZE) continue;
    if (!hasSight(world, civ.x, civ.y, p.x, p.y)) continue;
    z.zevakaKd[id] = world.time + ZAKON.zevakaKd;
    const g = nearestGuardTo(world, p);
    if (!g) continue;
    callGuard(world, g, { x: p.x, y: p.y }, 'zevaka');
    speak(world, civ, SLOVA_UO.zevaka[z.zevak % SLOVA_UO.zevaka.length], 'resident', 'zevaka');
    z.zevak += 1;
    world.events.push({ type: 'zevaka', id, x: civ.x, y: civ.y });
  }
}

/* Арест: розыск снят, горячее — в улики. */
function arest(world) {
  const z = world.zakon;
  const now = world.clock || 0;
  const goryachee = z.kradeno.filter((k) => now - k.t <= ZAKON.goryacheeSek).reduce((s, k) => s + k.monety, 0);
  z.kradeno = [];
  z.rozysk = null;
  if (goryachee > 0) {
    const vzyato = Math.min(goryachee, world.coinsLeft || 0);
    world.coinsLeft = (world.coinsLeft || 0) - vzyato;
    world.events.push({ type: 'uliki', monety: vzyato });
  }
}

/* Шаг мира (src/mir/shag.js, после жителей). */
export function shagZakona(world) {
  if (!zakonVkl(world)) return;
  const z = sostoyanie(world);
  const now = world.clock || 0;
  for (const e of world.events) {
    if (e.type === 'coin') zvon(world, e);
    if (e.type === 'karmannik' && e.ok) z.kradeno.push({ t: now, monety: e.monety || 0 });
    if (e.type === 'coin-picked' && e.chuzhaya) z.kradeno.push({ t: now, monety: 1 });
    if (e.type === 'report') nachatRozysk(world, e.kind);
    if (e.type === 'spot' && typeof e.cause === 'string' && e.cause.startsWith('crime-')) nachatRozysk(world, e.cause.slice(6));
  }
  /* Посадка — по счётчику тюрьмы, а не по событию: арест бывает и позже
     этого шага в кадре (карусель тюрьмы). */
  const posadok = world.tyurma ? world.tyurma.posadok : 0;
  if (z.posadok !== undefined && posadok > z.posadok) arest(world);
  z.posadok = posadok;
  if (z.rozysk && now >= z.rozysk.do) {
    world.events.push({ type: 'rozysk-konec', sek: Math.round(now - z.rozysk.ot) });
    z.rozysk = null;
    if (world.zhiteli) world.zhiteli.wanted = false;
  }
  if (vRozyske(world)) zevaki(world);
}
