/*
 * ОСНОВНЫЕ МЕХАНИКИ И ИХ ПОДСКАЗКИ (решение Сергея 27.10 через координатора:
 * «про основные механики игре нужно рассказывать»; свод п.10 — ни одного
 * элемента без объяснения, п.11 — подсказка в момент нужды, а не списком).
 * Список с объяснением — docs/INTERFEYS-PRAVILA.md, «Основные механики».
 *
 * У каждой основной механики ровно одна подсказка в момент нужды:
 *   uzhe      подсказка уже есть в другом месте игры (файл и якорь —
 *             tests/ui-mehaniki.mjs сверяет, что якорь там есть); здесь её не
 *             дублируем (docs/INTERFEYS-PRAVILA.md, правило 5);
 *   nuzhda    чистый вопрос к миру «нужна ли подсказка сейчас» (каждый кадр);
 *   sobytie   или событие мира, после которого она нужна (розыск…);
 *   ponyal    событие, по которому видно, что игрок механикой уже пользуется:
 *             подсказка больше не нужна (и не показывается вовсе, если он
 *             догадался сам);
 *   proval    событие-неудача: три подряд (POVTOR.provalov) без ponyal —
 *             игрок явно не понял, подсказка повторяется один раз;
 *   aktualno  правда ли ещё (иначе гаснет и не выходит из очереди);
 *   zhdyot    механики ещё нет в main — подсказка появится вместе с ней.
 * Один раз за прохождение — показывает src/glavnoe/mehaniki.js через очередь
 * каналов (setToast, канал 'podskazka').
 *
 * Строки — ключами 'mehanika.<id>', черновик сессии, не голос Сергея (его
 * правка — побуквенно, свод п.35а); список — docs/OZVUCHIT-NACHALO.md,
 * «Подсказки основных механик». Без точек в конце.
 *
 * Модуль чистый: ни DOM, ни S — его грузит и игра, и проверка в node.
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: MEHANIKI_POLOMKA.bezUsloviya = true — условие
 * nuzhda снято (всегда «нужно»); tests/ui-mehaniki.mjs, «без нужды — нет»,
 * обязан покраснеть.
 */

import { TILE, TILE_SIZE, supportHeight } from './level.js';
import { tileAt } from './mir/setka.js';
import { PLAN, polyotVkl, vysotaGeroya } from './mir/polyot.js';
import { ryvokMozhno } from './mir/ryvok.js';
import { silaOgnya } from './mir/potok.js';
import { blockingPost } from './nuzhda.js';
/* Шептун (этап 7, 27.10): захват и собака. */
import { estKogoVzyat, silaSheptuna } from './sheptun/zahvat.js';
import { sobakaRyadom } from './sheptun/zveri.js';
import { zvanieGeroya } from './navyki/zvanie.js';

const T = TILE_SIZE;
export const MEHANIKI_POLOMKA = { bezUsloviya: false };
export const POVTOR = { provalov: 3 };
/* Числа момента нужды. */
export const NUZHDA_M = {
  kraiR: 0.9,        /* край крыши: клетка ниже на ступень — ближе, клеток */
  ogonR: 4,          /* горящая копна ближе, клеток (разбег до столба — 3–4 клетки) */
  udarR: 1.4,        /* страж вплотную, клеток */
  prisestOt: 2,      /* страж не ближе, клеток (ближе — уже поздно) */
  prisestDo: 6,      /* и не дальше, клеток */
  veshchR: 1.2,      /* лежащая вещь ближе, клеток */
  idyot: 20,         /* скорость «идёт», px/с */
};

const PUSTO = new Set([TILE.OBRYV, TILE.DEEP, TILE.PIT]);
const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.71, 0.71], [-0.71, 0.71], [0.71, -0.71], [-0.71, -0.71]];

const zhiv = (p) => Boolean(p && p.alive) && !p.bezPosoha;
const bodr = (e) => e.alive && !((e.downed || 0) > 0) && !((e.asleep || 0) > 0);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/* Стоит на высоте ≥ PLAN.sStarta у края: рядом клетка ниже на ступень и больше или пустота. */
export function uKraya(world, p) {
  if (!polyotVkl(world) || p.polyot || (p.air || 0) > 0) return false;
  const h = vysotaGeroya(p);
  if (h < PLAN.sStarta) return false;
  return DIRS8.some(([dx, dy]) => {
    const t = tileAt(world, p.x + dx * NUZHDA_M.kraiR * T, p.y + dy * NUZHDA_M.kraiR * T);
    const s = supportHeight(t);
    return PUSTO.has(t) || (s !== null && s <= h - 1);
  });
}

/* Горящий предмет с потоком ближе NUZHDA_M.ogonR клеток. */
export function uGoryashchego(world, p) {
  if (!world.khim || p.polyot) return false;
  const R = NUZHDA_M.ogonR;
  const tx = Math.floor(p.x / T);
  const ty = Math.floor(p.y / T);
  for (let dy = -R; dy <= R; dy += 1) {
    for (let dx = -R; dx <= R; dx += 1) {
      const x = tx + dx;
      const y = ty + dy;
      if (x < 0 || y < 0 || x >= world.w || y >= world.h) continue;
      if (silaOgnya(world, y * world.w + x) > 0) return true;
    }
  }
  return false;
}

const idyot = (p) => Math.hypot(p.vx || 0, p.vy || 0) > NUZHDA_M.idyot;

export const MEHANIKI = [
  {
    id: 'vypusk', imya: 'набрать стихию и выпустить',
    uzhe: { fayl: 'src/derevnya2/nachalo.js', yakor: "ogon: { pc: `СНАЧАЛА ${ELEMENTS.fire.key} — ОГОНЬ В РУКУ, ПОТОМ КЛИК ИЛИ ENTER.", kogda: 'начало: посох в руках (src/glavnoe/nachalo.js); первый набор — «ЗАКЛИНАНИЕ: ПУСК — ВЫПУСТИТЬ» (src/glavnoe/hud.js)' },
  },
  {
    id: 'svyazka', imya: 'связка двух стихий (2-е прохождение)',
    tekst: { pc: 'НАБЕРИ ВТОРУЮ СТИХИЮ — СМЕШАЮТСЯ В ОДНУ', palec: 'НАБЕРИ ВТОРУЮ СТИХИЮ — СМЕШАЮТСЯ В ОДНУ' },
    kogda: 'рук две и больше, стихий открыто две и больше, в руке одна',
    nuzhda: (world, p) => zhiv(p) && (world.stackLimit || 1) >= 2 && (world.elements || []).length >= 2
      && p.stack.length === 1 && !(p.chargeLeft > 0),
    aktualno: (world, p) => p.stack.length === 1,
    ponyal: (e) => e.type === 'daemon' && (e.elements || []).length >= 2,
  },
  {
    id: 'udar', imya: 'удар посохом',
    tekst: { pc: 'V — УДАР ПОСОХОМ ВПЛОТНУЮ', palec: 'УДАР — ПОСОХОМ ВПЛОТНУЮ' },
    kogda: 'бодрый страж вплотную, а в руке пусто',
    nuzhda: (world, p) => zhiv(p) && p.stack.length === 0 && world.enemies.some((e) => bodr(e) && dist(e, p) <= NUZHDA_M.udarR * T),
    aktualno: (world, p) => world.enemies.some((e) => bodr(e) && dist(e, p) <= NUZHDA_M.udarR * T * 1.5),
    ponyal: (e) => e.type === 'staff' && Boolean(e.hit || e.veshch),
    proval: (e) => e.type === 'staff' && !e.hit && !e.veshch,
  },
  {
    id: 'prisest', imya: 'присесть и тихо',
    tekst: { pc: 'C — ПРИСЕСТЬ: ШАГ ТИШЕ, СТРАЖА НЕ УСЛЫШИТ', palec: 'ПРИСЕСТЬ — ШАГ ТИШЕ, СТРАЖА НЕ УСЛЫШИТ' },
    kogda: 'идёт в рост, а бодрый страж в 2–6 клетках и ещё не гонится',
    nuzhda: (world, p) => zhiv(p) && world.vertikal && !p.crouch && idyot(p) && world.enemies.some((e) => bodr(e) && e.state !== 'chase'
      && dist(e, p) >= NUZHDA_M.prisestOt * T && dist(e, p) <= NUZHDA_M.prisestDo * T),
    aktualno: (world, p) => !p.crouch,
    ponyal: (e) => e.type === 'crouch' && e.on,
    /* На крыше то же говорит src/nuzhda-vysota.js ('prisest') — второй раз не надо. */
    needs: 'prisest',
  },
  {
    id: 'moneta', imya: 'монета-отвлечение',
    tekst: { pc: 'E — МОНЕТА: БРОСЬ В СТОРОНУ, ПОСТ ОТВЛЕЧЁТСЯ', palec: 'МОНЕТА — БРОСЬ В СТОРОНУ, ПОСТ ОТВЛЕЧЁТСЯ' },
    kogda: 'монеты есть, а спокойный пост смотрит прямо на героя (src/nuzhda.js, blockingPost); в деревне v2 монет-отвлечений нет — молчит',
    nuzhda: (world, p) => zhiv(p) && Boolean(world.coins) && world.coinsLeft > 0 && Boolean(blockingPost(world)),
    ponyal: (e) => e.type === 'coin-thrown',
    /* На «Лестнице» то же говорит совет слоя «б» (src/nuzhda.js, 'moneta'). */
    needs: 'moneta',
  },
  {
    id: 'podnyat', imya: 'поднять и бросить',
    tekst: { pc: 'ПУСК У ВЕЩИ — ПОДНЯТЬ · С НОШЕЙ ПУСК — БРОСИТЬ', palec: 'ПУСК У ВЕЩИ — ПОДНЯТЬ · С НОШЕЙ ПУСК — БРОСИТЬ' },
    kogda: 'руки и посох пусты, рядом лежит вещь (ведро, кувшин)',
    nuzhda: (world, p) => zhiv(p) && !p.ruki && p.stack.length === 0 && Boolean(world.nosha)
      && (world.nosha.lezhit || []).some((v) => dist(v, p) <= NUZHDA_M.veshchR * T),
    aktualno: (world, p) => !p.ruki && (world.nosha.lezhit || []).some((v) => dist(v, p) <= NUZHDA_M.veshchR * T * 1.5),
    ponyal: (e) => (e.type === 'nosha' && e.what === 'v-ruki') || e.type === 'voin-podnyal',
  },
  {
    id: 'razgovor', imya: 'разговор',
    uzhe: { fayl: 'src/zhiteli-vid.js', yakor: '`ГОВОРИТЬ (${TALK_KEY}) · ${name}`', kogda: 'житель в дальности разговора — подпись под ногами героя «ГОВОРИТЬ (F) · ИМЯ»' },
  },
  {
    id: 'kolco', imya: 'кольцо и откат',
    uzhe: { fayl: 'src/glavnoe/sobytiya.js', yakor: '`КОЛЬЦО ВЕРНУЛО ТЕБЯ · ${event.back} С НАЗАД`', kogda: 'кольцо нашло героя — плашка «КОЛЬЦО ВОЗРОЖДЕНИЯ» и записка «Умрёшь — отмотает…»; первый откат — «КОЛЬЦО ВЕРНУЛО ТЕБЯ · N С НАЗАД»' },
  },
  {
    id: 'kniga', imya: 'книга и журнал открытий',
    tekst: { pc: 'B — КНИГА: ТАМ ВСЁ ОТКРЫТОЕ', palec: 'КНИГА — В МЕНЮ: ТАМ ВСЁ ОТКРЫТОЕ' },
    kogda: 'первая запись «ЗАПИСАНО В КНИГУ»',
    sobytie: 'zapisano-v-knigu',
    ponyal: (e) => e.type === 'kniga-otkryta',
  },
  {
    id: 'plan', imya: 'зажать прыжок — планирование',
    tekst: { pc: 'С КРАЯ — ЗАЖМИ ПРОБЕЛ: ПЛАНИРУЕШЬ', palec: 'С КРАЯ — ДЕРЖИ ПРЫГАТЬ: ПЛАНИРУЕШЬ' },
    kogda: 'стоит на высоте от 1,5 ступени (PLAN.sStarta) у края',
    nuzhda: (world, p) => zhiv(p) && uKraya(world, p),
    aktualno: (world, p) => uKraya(world, p),
    ponyal: (e) => e.type === 'polyot' && e.istochnik === 'krysha',
    proval: (e) => e.type === 'fall' && e.from >= 2,
  },
  {
    id: 'ryvok', imya: 'молния + прыжок — рывок',
    tekst: { pc: 'МОЛНИЯ В РУКЕ + ПРОБЕЛ — РЫВОК ПО ПРИЦЕЛУ', palec: 'МОЛНИЯ В РУКЕ + ПРЫГАТЬ — РЫВОК' },
    kogda: 'в руке молния (вся очередь — молнии), рывок возможен',
    nuzhda: (world, p) => zhiv(p) && ryvokMozhno(world),
    aktualno: (world) => ryvokMozhno(world),
    ponyal: (e) => e.type === 'ryvok',
    proval: (e) => e.type === 'ryvok-nekuda',
  },
  {
    id: 'potok', imya: 'огонь под копной — поток',
    tekst: { pc: 'НАД ГОРЯЩЕЙ КОПНОЙ ПОТОК — ПРЫГНИ В НЕГО С РАЗБЕГА', palec: 'НАД ГОРЯЩЕЙ КОПНОЙ ПОТОК — ПРЫГНИ В НЕГО С РАЗБЕГА' },
    kogda: 'горящий предмет с потоком ближе 4 клеток',
    nuzhda: (world, p) => zhiv(p) && polyotVkl(world) && uGoryashchego(world, p),
    aktualno: (world, p) => uGoryashchego(world, p),
    ponyal: (e) => e.type === 'polyot' && e.istochnik === 'potok',
    proval: (e) => e.type === 'ignite' && e.player,
  },
  {
    /* Влит в main 27.10 (этап 7): подсказка в момент нужды у вора своя —
       подпись под ногами, что сделает ПУСК сейчас (src/glavnoe/vor.js). */
    id: 'vor', imya: 'вор: втянуть и отдать',
    uzhe: { fayl: 'src/glavnoe/vor.js', yakor: "text: `${slovo('ekran.pusk.vtyanut')} ${imya(c.st)}`", kogda: 'рядом огонь, ток, вода или лёд, а очередь пуста — подпись под ногами «ПУСК — ВТЯНУТЬ ОГОНЬ»; в кармане — «ПУСК — ОТДАТЬ ОГОНЬ»; звание вора — строка «ДЕРЕВНЯ ЗОВЁТ ТЕБЯ ВОРОМ. ПУСК У ОГНЯ… — ВТЯНУТЬ; ЕЩЁ РАЗ — ОТДАТЬ»' },
  },
  /* Воин (этап 7, 27.10): мир сам шлёт событие нужды voin-nuzhda-<id>
     (src/voin/), здесь — только строка и признак «понял». */
  {
    id: 'kombo', imya: 'воин: ритм посоха',
    tekst: { pc: 'V-V-V В РИТМ — ТРЕТИЙ ОТБРОСИТ В СТЕНУ ИЛИ ВОДУ', palec: 'УДАР-УДАР-УДАР В РИТМ — ТРЕТИЙ ОТБРОСИТ' },
    kogda: 'сбитый одним ударом страж встал рядом',
    sobytie: 'voin-nuzhda-kombo',
    ponyal: (e) => e.type === 'voin-otbros',
  },
  {
    id: 'sila', imya: 'воин: сила рук',
    tekst: { pc: 'СИЛА РАСТЁТ ОТ ПОСОХА И МЕТАНИЯ, ЗВАНИЕ ВОИНА +45', palec: 'СИЛА РАСТЁТ ОТ ПОСОХА И МЕТАНИЯ, ЗВАНИЕ ВОИНА +45' },
    kogda: 'первая вещь тяжелее силы рук',
    sobytie: 'voin-nuzhda-sila',
    ponyal: (e) => e.type === 'voin-podnyal' && (e.massa || 0) > 15,
  },
  {
    id: 'otbiv', imya: 'воин: отбив дальнего',
    tekst: { pc: 'V ЗА МИГ ДО ПОПАДАНИЯ — ОТБИТЬ НАЗАД, ТОЛЬКО СПЕРЕДИ', palec: 'УДАР ЗА МИГ ДО ПОПАДАНИЯ — ОТБИТЬ, ТОЛЬКО СПЕРЕДИ' },
    kogda: 'чужой снаряд прошёл ближе клетки или попал',
    sobytie: 'voin-nuzhda-otbiv',
    ponyal: (e) => e.type === 'voin-otbil',
  },
  {
    id: 'ogon', imya: 'воин: горючее тлеет в руках',
    tekst: { pc: 'ГОРЮЧЕЕ У ОГНЯ ТЛЕЕТ — ВСПЫХНЕТ, ГДЕ УПАДЁТ', palec: 'ГОРЮЧЕЕ У ОГНЯ ТЛЕЕТ — ВСПЫХНЕТ, ГДЕ УПАДЁТ' },
    kogda: 'первое тление ноши у огня',
    sobytie: 'voin-nuzhda-ogon',
    ponyal: (e) => e.type === 'voin-brosil' && Boolean(e.tleet),
  },
  {
    /* Этап 7 (27.10): глагол шептуна — через очередь каналов, у шептуна. */
    id: 'zahvat', imya: 'шептун: захватить чужое тело',
    tekst: { pc: 'ПУСК ПО ЧЕЛОВЕКУ ИЛИ КРЫСЕ — ЗАХВАТ · Q — ОТПУСТИТЬ', palec: 'ПУСК ПО ЧЕЛОВЕКУ — ЗАХВАТ · ПУСК ЕЩЁ — ОТПУСТИТЬ' },
    kogda: 'звание «шептун», очередь пуста, в дальности на виду житель, страж или крыса, которых хватит силы взять',
    nuzhda: (world, p) => zhiv(p) && zvanieGeroya(world) === 'shepot' && p.stack.length === 0 && estKogoVzyat(world),
    aktualno: (world, p) => p.stack.length === 0 && estKogoVzyat(world),
    ponyal: (e) => e.type === 'zahvat',
    proval: (e) => e.type === 'zahvat-otkaz',
  },
  {
    id: 'sobaka', imya: 'шептун: прикормить собаку',
    tekst: { pc: 'ПУСК У СОБАКИ — ПРИКОРМИТЬ: 10 С РЯДОМ', palec: 'ПУСК У СОБАКИ — ПРИКОРМИТЬ: 10 С РЯДОМ' },
    kogda: 'рядом чужая собака, у героя есть глагол шептуна',
    nuzhda: (world, p) => zhiv(p) && Boolean(silaSheptuna(world)) && Boolean(sobakaRyadom(world)),
    aktualno: (world) => Boolean(sobakaRyadom(world)),
    ponyal: (e) => e.type === 'sobaka' && e.chto === 'kormit',
  },
  {
    id: 'rozysk', imya: 'розыск и убежище',
    tekst: { pc: 'РОЗЫСК: СТРАЖА ИЩЕТ · ПЕРЕЖДИ ИЛИ УКРОЙСЯ У ДОЛЖНИКА', palec: 'РОЗЫСК: СТРАЖА ИЩЕТ · ПЕРЕЖДИ ИЛИ УКРОЙСЯ У ДОЛЖНИКА' },
    kogda: 'первый розыск (src/zakon/rozysk.js, событие rozysk)',
    sobytie: 'rozysk',
    ponyal: (e) => (e.type === 'ubezhishche' && e.aktivno) || e.type === 'rozysk-konec',
  },
  {
    /* Этап 19 (27.10): доска объявлений — заказы жителей берутся чтением,
       свой контракт другу — кнопкой у доски (src/glavnoe/kontrakt.js). */
    id: 'kontrakt', imya: 'доска: заказы и контракт другу',
    tekst: { pc: 'СТОЙ У ДОСКИ — ЧИТАЕШЬ ЗАКАЗЫ · КНОПКА — КОНТРАКТ', palec: 'СТОЙ У ДОСКИ — ЧИТАЕШЬ ЗАКАЗЫ · КНОПКА — КОНТРАКТ' },
    kogda: 'герой у доски объявлений «Облмагсбыта» на площади',
    nuzhda: (world, p) => zhiv(p) && Boolean(world.novye && world.novye.doska && world.novye.doska.ryadom),
    aktualno: (world) => Boolean(world.novye && world.novye.doska && world.novye.doska.ryadom),
    ponyal: (e) => e.type === 'kvest-otkryt' && Boolean(e.doska),
  },
];

export const PO_ID_M = Object.fromEntries(MEHANIKI.map((m) => [m.id, m]));

/* Нужна ли подсказка механики m сейчас (только по миру; «показана ли» —
   забота показывающего). */
export function nuzhnaPodskazka(m, world) {
  if (!m || !m.nuzhda || !world || !world.player) return false;
  if (MEHANIKI_POLOMKA.bezUsloviya) return true;
  return Boolean(m.nuzhda(world, world.player));
}

/* Правда ли ещё подсказка (aktualno); условие снято поломкой — всегда да. */
export function aktualnaPodskazka(m, world) {
  if (MEHANIKI_POLOMKA.bezUsloviya || !m || !m.aktualno) return true;
  return Boolean(world && world.player && m.aktualno(world, world.player));
}

/* Событие мира, которое вызывает подсказку (sobytie): 'rozysk' — новый розыск. */
export function vyzyvaetSobytie(m, e) {
  if (!m || !m.sobytie || !e) return false;
  if (m.sobytie === 'rozysk') return e.type === 'rozysk' && e.novyy !== false;
  return e.type === m.sobytie;
}

/* Строки на озвучку/правку: ключ → текст. */
export function vseStrokiMehanik() {
  const out = {};
  for (const m of MEHANIKI) {
    if (!m.tekst) continue;
    out[`mehanika.${m.id}`] = m.tekst.pc;
    if (m.tekst.palec !== m.tekst.pc) out[`mehanika.${m.id}.palec`] = m.tekst.palec;
  }
  return out;
}
