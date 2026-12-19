/*
 * РАСПОРЯДОК: ЖИТЕЛИ И ЧАСТЬ СТРАЖИ НЕ СТОЯТ СТОЛБАМИ (отзыв 06.10, п.3.13)
 * =========================================================
 * Слово Сергея: «персонажи пусть не все стоят на месте, а живут по своему
 * мини-расписанию, чтоб живее смотрелось».
 *
 * Устройство — стек задач (Булл, сб. Робертса R I-6 «Стек задач»,
 * с. 73–85; docs/KNIGI-II-I-GEJMDIZAJN.md): внизу стека —
 * распорядок по кругу (иди туда, постой там, поговори с соседом); сверху
 * его перекрывает то, что важнее: донос (svideteli.js), поручение
 * задания (zhiteli.js, errand), разговор с игроком, подошедший вплотную
 * игрок, а у стражи — любое состояние, кроме спокойного на посту
 * (шум, обыск, погоня, обида лестницы реакции, будит спящего, тушит).
 * Перекрыли — распорядок ждёт, где был; отпустили — продолжает тот же
 * шаг, а не начинает круг заново.
 *
 * Шаги (уровень, поле `schedules`, по клетке дома — `'x,y'`):
 *   { go: [x, y] }                    дойти (шагом прогулки)
 *   { stay: с, face: 0..7 }           постоять, глядя в восьмушку
 *   { chat: 'id', stay: с, lines }    постоять с соседом лицом к лицу,
 *                                     реплики по очереди вслух (speech)
 * Страж ходит между точками поста (`patrol`), на каждой стоит и смотрит
 * туда, куда поставлен: пост переезжает вместе с ним (ai.js держит пост
 * как прежде, только пост теперь не один).
 *
 * Что НЕ ходит, и почему (расстановка «Башни» нарисована под пути):
 * стражи постов, на которых стоят тихие пути, мост и задания, кузнец —
 * свидетель сторожки, Денис в клетке. Ходят те, кто ничего не стережёт.
 *
 * Поломка для проверки (п.6): `RASPORYADOK.on = false` — все стоят, как
 * до 06.10. tests/rasporyadok.mjs обязан покраснеть.
 *
 * ВЕТКИ И ЧАСЫ (этап 18, 27.10; образец — язык расписаний Majora,
 * zeldaret/mm include/z64schedule.h: устройство, не код). Круг остаётся низом;
 * поверх него — ветки по условию из языка квестов (src/kvesty/usloviya.js):
 *   level.vetkiRasporyadka['zh:x,y'] = [{ imya, esli, shagi: [шаги как выше] }]
 * Каждый кадр — первая ветка, чьё условие верно («в 6–9 у колодца»: { chas:
 * [6, 9] }; «амбар сгорел — к пепелищу»: { sgorelo: […] }); ни одна — свой
 * круг, а у кого круга нет — домой, в клетку, где стоял на старте. Сменилась
 * ветка — шаги с начала, событие rasporyadok what: 'vetka'. Часы выключены
 * (CHASY.on = false, src/chasy.js) — условия chas «нет», житель на круге, как
 * до этапа 18.
 * ВСТРЕЧА (узор 19, docs/KVESTY-KAK-DELAT.md §4Г) — шаг chat с полем vstrecha:
 * ждёт собеседника (срок шага не идёт, пока его нет рядом); все реплики
 * сказаны — событие { type: 'vstrecha', id, sostoyalas: true, slyshal } (slyshal
 * — герой был ближе VSTRECHA.slyshno клеток на каждой реплике); испугался или
 * лёг кто-то из двоих посреди разговора, или окно кончилось раньше — та же
 * встреча sostoyalas: false с причиной. Раз в сутки на каждую встречу.
 */

import { TILE_SIZE } from './level.js';
import { walkCivilian, talkNow } from './zhiteli.js';
import { speak } from './vospriyatie/tolchok.js';
import { nearestDanger } from './operation.js';
import { smotritNaZvon } from './zakon/rozysk.js';
import { proverit, geroi } from './kvesty/usloviya.js';

export const RASPORYADOK = { on: true };
/* Прогулочный шаг: медленнее делового (80) — гуляют, а не идут по делу. */
export const STROLL = 46;
/* Подошёл ближе — житель останавливается (на него смотрят, с ним говорят). */
export const NEAR = 1.8 * TILE_SIZE;
/* Пауза между репликами в разговоре пары. */
const LINE_GAP = 2.2;
/* Встреча (узор 19): подслушал — герой ближе стольких клеток на всех репликах
   (доля 1: прошёл мимо — не подслушал; подслушать — значит стоять и слушать). */
export const VSTRECHA = { slyshno: 5, dolya: 1 };
/* Что срывает встречу посреди разговора (вплотную подошедший игрок — нет: ждут). */
const SRYV = new Set(['lezhit', 'zahvat', 'vozvrat', 'svidetel', 'boitsya', 'poruchenie']);

const centre = ([x, y]) => ({ x: (x + 0.5) * TILE_SIZE, y: (y + 0.5) * TILE_SIZE });

function planFor(world, key, own = null, dom = null) {
  /* Житель из редактора несёт распорядок сам (zhiteli/shablony.js). */
  const spec = own || (world.level && world.level.schedules && world.level.schedules[key]);
  const vetki = (world.level && world.level.vetkiRasporyadka && world.level.vetkiRasporyadka[key]) || null;
  if (!spec && !vetki) return null;
  const krug = spec || (dom ? [{ go: dom }, { stay: 30 }] : [{ stay: 30 }]);
  return { steps: krug, krug, vetki, vetka: -1, i: 0, wait: null, line: 0, nextLine: 0, paused: null, slyshno: 0, reshena: {} };
}

const sutki = (world) => (world.chasy && world.chasy.den) || 0;

/* Встреча решилась (состоялась или сорвана) — событие, раз в сутки. */
function vstrechaReshena(world, civ, plan, step, sostoyalas, prichina = null) {
  if (plan.reshena[step.vstrecha] === sutki(world)) return;
  plan.reshena[step.vstrecha] = sutki(world);
  const lines = (step.lines || []).length || 1;
  world.events.push({
    type: 'vstrecha', id: step.vstrecha, sostoyalas, prichina, kto: civ.resident.id, s: step.chat,
    slyshal: sostoyalas && plan.slyshno / lines >= VSTRECHA.dolya, x: civ.x, y: civ.y,
  });
}
const vstrechaIdyot = (world, plan) => {
  const step = plan.steps[plan.i];
  return step && step.chat && step.vstrecha && plan.reshena[step.vstrecha] !== sutki(world) ? step : null;
};

/* Какая ветка сейчас: первая верная, иначе круг (-1). */
function vetkaSeychas(world, civ, plan) {
  if (!plan.vetki) return -1;
  const k = { world, kv: { id: `rasporyadok:${civ.resident.id}` }, st: null, sobytiya: world.events };
  for (let n = 0; n < plan.vetki.length; n += 1) if (proverit(plan.vetki[n].esli, k)) return n;
  return -1;
}

function smenitVetku(world, civ, plan) {
  const n = vetkaSeychas(world, civ, plan);
  if (n === plan.vetka) return;
  const shla = vstrechaIdyot(world, plan);
  if (shla) vstrechaReshena(world, civ, plan, shla, false, 'okno');
  world.events.push({ type: 'rasporyadok', who: civ.resident.id, what: 'vetka', vetka: n >= 0 ? plan.vetki[n].imya || n : 'krug', bylo: plan.vetka >= 0 ? plan.vetki[plan.vetka].imya || plan.vetka : 'krug', step: 0 });
  plan.vetka = n;
  plan.steps = n >= 0 ? plan.vetki[n].shagi : plan.krug;
  plan.i = 0;
  plan.wait = null;
  plan.line = 0;
  plan.slyshno = 0;
}

/* Житель: что сейчас главнее распорядка (верх стека) или null. */
function residentBusy(world, civ) {
  if (!civ.alive || civ.downed > 0) return 'lezhit';
  /* Шептун (src/sheptun/zahvat.js): захвачен — ходит чужой волей; отпущен —
     сперва возвращается туда, где взяли, потом тот же шаг распорядка. */
  if (civ.zahvachen) return 'zahvat';
  if (civ.vozvrat) return 'vozvrat';
  const w = civ.witness;
  if (w && (w.state === 'run' || w.state === 'talk')) return 'svidetel';
  if (civ.errand) return 'poruchenie';
  /* Огонь или грохот рядом — житель шарахается (operation.js,
     fleeCivilians); распорядок ждёт, иначе тянули бы в две стороны. */
  if (world.operation && nearestDanger(world, civ)) return 'boitsya';
  /* Реакция на пожар (src/zhiteli/reakcii-tablica.js): в тревоге не до дел. */
  if (civ.reakciya && civ.reakciya.faza === 'trevoga') return 'boitsya';
  /* Отходит от героя по образу (src/zhiteli/obraz.js). */
  if ((civ.obrazOtkhod || 0) > world.time) return 'obraz';
  /* Звон упавшей монеты (src/zakon/rozysk.js): обернулся и смотрит туда. */
  if (smotritNaZvon(world, civ)) return 'zvon';
  const talk = talkNow(world);
  if (talk && world.zhiteli && world.zhiteli.talk && world.zhiteli.talk.with === civ.resident.id) return 'razgovor';
  const p = world.player;
  if (p.alive && Math.hypot(p.x - civ.x, p.y - civ.y) < NEAR) return 'igrok';
  return null;
}

function residentStep(world, civ, plan, dt) {
  if (plan.vetki) smenitVetku(world, civ, plan);
  const busy = residentBusy(world, civ);
  /* Встреча посреди разговора: испугался, лёг, увели — сорвана. */
  const idyot = plan.wait !== null ? vstrechaIdyot(world, plan) : null;
  if (idyot && busy && SRYV.has(busy)) vstrechaReshena(world, civ, plan, idyot, false, busy);
  if (busy !== plan.paused) {
    world.events.push({ type: 'rasporyadok', who: civ.resident.id, what: busy ? 'pauza' : 'dalshe', why: busy || plan.paused, step: plan.i });
    plan.paused = busy;
  }
  if (busy) {
    if (busy === 'zvon') {
      civ.vx = 0;
      civ.vy = 0;
      civ.angle = Math.atan2(civ.glyadit.y - civ.y, civ.glyadit.x - civ.x);
    }
    if (busy === 'igrok') {
      civ.vx = 0;
      civ.vy = 0;
      civ.angle = Math.atan2(world.player.y - civ.y, world.player.x - civ.x);
    }
    return;
  }
  const step = plan.steps[plan.i];
  if (step.go) {
    if (walkCivilian(world, civ, step.go, dt, STROLL)) next(plan);
    return;
  }
  civ.vx = 0;
  civ.vy = 0;
  if (plan.wait === null) {
    plan.wait = step.stay || 3;
    plan.line = 0;
    plan.nextLine = 0.4;
  }
  if (step.chat) {
    const mate = world.civilians.find((c) => c.resident && c.resident.id === step.chat);
    const near = mate && mate.alive && !(mate.downed > 0) && Math.hypot(mate.x - civ.x, mate.y - civ.y) < 3.5 * TILE_SIZE;
    const vstr = vstrechaIdyot(world, plan);
    if (vstr) {
      /* Собеседник испугался или лёг — встреча сорвана; не пришёл — ждём,
         срок шага не идёт (окно ветки само кончится). */
      const mBusy = !mate || !mate.alive || (mate.downed > 0) ? 'lezhit' : mate.plan && mate.plan.paused;
      if (mBusy && SRYV.has(mBusy)) { vstrechaReshena(world, civ, plan, vstr, false, mBusy); return; }
      if (!near) { plan.wait += dt; }
    }
    /* Встреча этих суток уже решилась — стоят молча, разговор не повторяют. */
    if (near && !(step.vstrecha && !vstr)) {
      civ.angle = Math.atan2(mate.y - civ.y, mate.x - civ.x);
      mate.angle = Math.atan2(civ.y - mate.y, civ.x - mate.x);
      plan.nextLine -= dt;
      const lines = step.lines || [];
      if (plan.nextLine <= 0 && plan.line < lines.length) {
        const [who, text] = lines[plan.line];
        speak(world, who === 'mate' ? mate : civ, text, 'resident', 'chat');
        plan.line += 1;
        plan.nextLine = LINE_GAP;
        if (vstr) {
          if (geroi(world).some((g) => g && g.alive !== false && Math.hypot(g.x - civ.x, g.y - civ.y) <= VSTRECHA.slyshno * TILE_SIZE)) plan.slyshno += 1;
          if (plan.line >= lines.length) vstrechaReshena(world, civ, plan, vstr, true);
        }
      }
    }
  } else if (step.face !== undefined) {
    civ.angle = (step.face * Math.PI) / 4;
  }
  plan.wait -= dt;
  if (plan.wait <= 0) next(plan);
}

function next(plan) {
  plan.i = (plan.i + 1) % plan.steps.length;
  plan.wait = null;
}

/* Страж: распорядок идёт, только пока он спокойно стоит на посту. */
function guardBusy(enemy) {
  if (!enemy.alive || enemy.downed > 0) return 'lezhit';
  if (enemy.zahvachen || enemy.tyanut) return 'zahvat';
  if (enemy.state !== 'idle') return enemy.state;
  if (enemy.grudge > 0) return 'obida';
  if (enemy.task || enemy.tend) return 'delo';
  return null;
}

function guardStep(world, enemy, plan, dt) {
  const busy = guardBusy(enemy);
  if (busy) return;
  const post = enemy.post;
  const away = Math.hypot(post.x - enemy.x, post.y - enemy.y);
  if (away > 6) return;               /* ai.js ведёт на пост (patrolWalk) */
  enemy.patrolWalk = false;
  if (plan.wait === null) plan.wait = plan.steps[plan.i].stay || 4;
  plan.wait -= dt;
  if (plan.wait > 0) return;
  next(plan);
  const point = plan.steps[plan.i];
  const at = centre(point.at);
  enemy.post = { x: at.x, y: at.y, angle: ((point.face ?? 2) * Math.PI) / 4 };
  enemy.home = { x: at.x, y: at.y };
  enemy.homeField = null;
  enemy.patrolWalk = true;
  plan.wait = null;
  /* Слово на уходе к точке (деревня v2, смена караула: «СМЕНА…») — слышно
     и видно, что пост сейчас опустеет. Точки без слова молчат, как раньше. */
  if (point.rech) speak(world, enemy, point.rech, 'guard', 'smena');
}

/* Шаг мира (world.js, после жителей). */
export function stepSchedules(world, dt) {
  if (!RASPORYADOK.on || !world.level) return;
  if (!world.level.schedules && !world.level.vetkiRasporyadka && !world.civilians.some((c) => c.resident && c.resident.raspisanie)) return;
  if (!world.rasporyadok) {
    world.rasporyadok = true;
    for (const civ of world.civilians) {
      const dom = [Math.floor(civ.x / TILE_SIZE), Math.floor(civ.y / TILE_SIZE)];
      if (civ.resident) civ.plan = planFor(world, civ.resident.id, civ.resident.raspisanie, dom);
    }
    for (const enemy of world.enemies) {
      const [x, y] = [Math.floor(enemy.home.x / TILE_SIZE), Math.floor(enemy.home.y / TILE_SIZE)];
      const spec = world.level.schedules && world.level.schedules[`straj:${x},${y}`];
      if (spec && enemy.post) enemy.plan = { steps: spec, i: 0, wait: null };
    }
  }
  for (const civ of world.civilians) if (civ.plan) residentStep(world, civ, civ.plan, dt);
  for (const enemy of world.enemies) if (enemy.plan) guardStep(world, enemy, enemy.plan, dt);
}

/* Для экрана и журнала: что делает по распорядку (или null). */
export function scheduleLabel(body) {
  const plan = body && body.plan;
  if (!plan || plan.paused) return null;
  const step = plan.steps[plan.i];
  if (step.chat) return 'БОЛТАЕТ';
  if (step.go) return 'ИДЁТ';
  return null;
}
