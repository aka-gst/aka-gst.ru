/*
 * РАССКАЗЧИК — ядро: слушает события мира и решает, говорить ли.
 *
 * Без экрана и без звука: состояние и правила. Экран — vid.js, звук —
 * golos.js, подключение к игре — podklyuchenie.js. Так ядро проверяется
 * тестом через настоящий мир (tests/rasskazchik.mjs).
 *
 * Правила:
 *   - строка внизу экрана 3–5 с, не чаще раза в PAUZA секунд; события,
 *     пришедшие во время паузы, пропадают (устаревший комментарий хуже
 *     тишины);
 *   - ключевые (подвал, банка) идут вне очереди и перебивают текущую;
 *   - у каждого ключа свой «не чаще» (redko), 'raz' — один раз за попытку;
 *   - примерно в каждой третьей реплике герой огрызается текстом над
 *     головой (world.marks);
 *   - выключен — молчит всё, кроме титров финала (это конец района, не
 *     комментарий);
 *   - финал: банку вынесли (exit) → три реплики «из банки» → титры.
 *
 * Часы свои (r.t, сумма dt), не мировые: кольцо откатывает мир назад, а
 * рассказчик не должен болтать быстрее из-за отката.
 */

import { STROKI, FINAL, PAUZA, DOLGO, KLYUCHEVYE, UROVEN, SVYAZ_RVYOTSYA, SVYAZ_KLUCH, USLOVIYA } from './stroki.js';
/* Конец «Смена» (этап 12): следующее прохождение ведёт герой — свои строки. */
import { STROKI_SMENA, SMENA_RASSKAZCHIKA } from './stroki-smena.js';
import { PRIORITET, klyuchSobytiya, mestoGeroya } from './sobytiya.js';

const OTVET_ZADERZHKA = 1.4;
const OTVET_ZHIZN = 2.6;
export const TTL_MIN = 3;
export const TTL_MAX = 5;

/* Сколько держать строку: по длине, но 3–5 секунд. */
export function ttl(text) {
  return Math.min(TTL_MAX, Math.max(TTL_MIN, 2.2 + text.length * 0.035));
}

export function sozdat({ rng = Math.random, vklyuchen = true, pauza = PAUZA } = {}) {
  return {
    rng,
    pauza,
    vklyuchen,
    t: 0,
    lastAt: -Infinity,
    zhivoy: 0,
    line: null,
    ozhidaet: null,
    otvet: null,
    final: null,
    world: null,
    mesto: null,
    poslednyaya: new Map(),
    meshki: new Map(),
    pokazano: [],
    golos: null,
    seriya: null,
    obryvov: 0,
  };
}

/* Новая попытка (другой мир): строки «раз» снова доступны, часы идут с нуля. */
function novyMir(r, world) {
  r.world = world;
  r.t = 0;
  r.lastAt = -Infinity;
  r.zhivoy = 0;
  r.line = null;
  r.ozhidaet = null;
  r.otvet = null;
  r.final = null;
  r.mesto = null;
  r.seriya = null;
  r.poslednyaya.clear();
  r.smena = Boolean(SMENA_RASSKAZCHIKA.on && SMENA_RASSKAZCHIKA.chitat && SMENA_RASSKAZCHIKA.chitat(world));
}

/*
 * УРОВЕНЬ НАЧАЛА v2: три строки подряд, вне очереди — напрямую герою,
 * обрыв связи, снова от третьего лица (stroki.js, UROVEN и SVYAZ_RVYOTSYA).
 * Ключи устойчивые: rasskazchik.uroven.N — по ним Сергей подставит свои фразы.
 */
function nachatSeriyu(r, kluch) {
  const s = UROVEN[kluch];
  if (!r.vklyuchen) return;
  if (!s) { console.warn(`рассказчик: нет строк уровня «${kluch}»`); return; }
  const o = r.obryvov % SVYAZ_RVYOTSYA.length;
  r.obryvov += 1;
  r.ozhidaet = null;
  r.seriya = [
    { id: `${kluch}.pryamo`, text: s.pryamo, pryamo: true },
    { id: `${SVYAZ_KLUCH}.${o + 1}`, text: SVYAZ_RVYOTSYA[o], obryv: true },
    { id: `${kluch}.tretye`, text: s.tretye },
  ];
  seriyaDalshe(r);
}
function seriyaDalshe(r) {
  const st = r.seriya ? r.seriya.shift() : null;
  if (r.seriya && !r.seriya.length) r.seriya = null;
  if (!st) return;
  /* Обрыв — коротко, как щелчок; прямая речь и рассказ — по длине. */
  const zhit = st.obryv ? 1.6 : ttl(st.text);
  r.line = { key: 'uroven', id: st.id, text: st.text, do: r.t + zhit, pryamo: Boolean(st.pryamo), obryv: Boolean(st.obryv) };
  r.lastAt = r.t;
  r.zhivoy = r.t;
  r.golos = { id: st.id, n: (r.golos ? r.golos.n : 0) + 1 };
  r.pokazano.push({ t: r.t, key: 'uroven', id: st.id, text: st.text });
  if (r.pokazano.length > 300) r.pokazano.shift();
}

/* Строка по кругу без повторов: мешок перемешивается, когда опустел. */
function vzyat(r, key, spisok) {
  let meshok = r.meshki.get(key);
  if (!meshok || !meshok.length) {
    meshok = spisok.map((_, i) => i);
    for (let i = meshok.length - 1; i > 0; i -= 1) {
      const j = Math.floor(r.rng() * (i + 1));
      [meshok[i], meshok[j]] = [meshok[j], meshok[i]];
    }
    r.meshki.set(key, meshok);
  }
  return meshok.pop();
}

function pokazat(r, key, i, text) {
  r.line = { key, id: `${key}-${i + 1}`, text, do: r.t + ttl(text) };
  r.lastAt = r.t;
  r.zhivoy = r.t;
  r.golos = { id: r.line.id, n: (r.golos ? r.golos.n : 0) + 1 };
  r.pokazano.push({ t: r.t, key, id: r.line.id, text });
  if (r.pokazano.length > 300) r.pokazano.shift();
}

/* Правда ли условие строки (stroki.js, USLOVIYA) в этом мире и кадре. */
const USLOVIE = {
  posoh: (world) => !(world && world.player && world.player.bezPosoha),
  'sam-vzyal': (world, k) => !(k && k.kolco),
};
function mozhno(r, key, i, kontekst) {
  const nado = USLOVIYA[`${key}-${i + 1}`];
  if (!nado) return true;
  return nado.every((u) => {
    const f = USLOVIE[u];
    if (!f) { console.warn(`рассказчик: нет условия «${u}»`); return false; }
    return f(r.world, kontekst);
  });
}

/* Попытка сказать. true — строка пошла. */
export function skazat(r, key, kontekst = null) {
  if (!r.vklyuchen) return false;
  /* Рассказчик-герой (конец «Смена»): свои строки, свой мешок; нет ключа — молчит. */
  if (r.smena) {
    if (!STROKI_SMENA[key]) return false;
    key = `smena_${key}`;
  }
  const opis = r.smena ? STROKI_SMENA[key.slice(6)] : STROKI[key];
  if (!opis) {
    /* Своя ошибка вызова — громко (правило 7р): тихий пропуск скрыл бы опечатку. */
    console.warn(`рассказчик: нет строк для ключа «${key}»`);
    return false;
  }
  if (!KLYUCHEVYE.has(key) && r.t - r.lastAt < r.pauza) return false;
  const bylo = r.poslednyaya.get(key);
  if (bylo !== undefined && (opis.redko === 'raz' || r.t - bylo < opis.redko)) return false;

  /* Строка, чьё условие сейчас ложно, возвращается в мешок; берётся другая. */
  let i = vzyat(r, key, opis.repliki);
  const otlozheno = [];
  while (i !== undefined && !mozhno(r, key, i, kontekst)) { otlozheno.push(i); i = r.meshki.get(key).length ? vzyat(r, key, opis.repliki) : undefined; }
  if (otlozheno.length) r.meshki.get(key).push(...otlozheno);
  if (i === undefined) return false;
  pokazat(r, key, i, opis.repliki[i]);
  r.poslednyaya.set(key, r.t);

  if (opis.otvety && opis.otvety.length && r.rng() < 1 / 3) {
    r.ozhidaet = { at: r.t + OTVET_ZADERZHKA, text: opis.otvety[Math.floor(r.rng() * opis.otvety.length)] };
  }
  return true;
}

/*
 * Строка квеста (src/kvesty/dvizhok.js: исход или подсказка назвали ключ
 * kv.r.*, текст пришёл в событии). Квест говорит редко и по делу — вне
 * очереди, как ключевые; один раз за попытку на ключ.
 */
export function skazatKvest(r, key, text) {
  if (!r.vklyuchen || !text) return false;
  if (r.poslednyaya.has(key)) return false;
  pokazat(r, key, 0, text);
  r.poslednyaya.set(key, r.t);
  return true;
}

/* Финал: банку вынесли. Реплики «из банки», потом титры. */
function nachatFinal(r) {
  if (r.final) return;
  r.ozhidaet = null;
  r.final = { faza: 'repliki', i: 0, do: 0, zakryt: false };
  if (!r.vklyuchen) { r.final.faza = 'titry'; r.line = null; return; }
  finalSleduyushchaya(r, 0);
}

function finalSleduyushchaya(r, i) {
  const text = FINAL[i];
  r.final.i = i;
  r.line = { key: 'final', id: `final-${i + 1}`, text, do: r.t + ttl(text), final: true };
  r.final.do = r.line.do;
  r.lastAt = r.t;
  r.golos = { id: r.line.id, n: (r.golos ? r.golos.n : 0) + 1 };
  r.pokazano.push({ t: r.t, key: 'final', id: r.line.id, text });
}

export function propustitFinal(r) {
  if (r.final && r.final.faza === 'repliki') { r.final.faza = 'titry'; r.line = null; }
}

export function zakrytFinal(r) {
  if (r.final) r.final.zakryt = true;
}

/* Часы: срок строки, ответ героя, ход финала. Зовётся и без мира. */
export function tikat(r, dt, world = r.world) {
  r.t += dt;
  const f = r.final;
  if (f && f.faza === 'repliki' && r.t >= f.do) {
    if (f.i + 1 < FINAL.length) finalSleduyushchaya(r, f.i + 1);
    else { f.faza = 'titry'; r.line = null; }
  } else if (!f && r.line && r.t >= r.line.do) {
    r.line = null;
    if (r.seriya) seriyaDalshe(r);
  }
  if (r.ozhidaet && r.t >= r.ozhidaet.at) {
    const { text } = r.ozhidaet;
    r.ozhidaet = null;
    r.otvet = { text, do: r.t + OTVET_ZHIZN };
    const p = world && world.player;
    if (p && world.marks) {
      world.marks.push({ x: p.x, y: p.y - 22, text, big: false, life: OTVET_ZHIZN, max: OTVET_ZHIZN, geroy: true });
    }
  }
  if (r.otvet && r.t >= r.otvet.do) r.otvet = null;
}

/* Кадр мира: события → строка. Зовётся после update(world), до очистки событий. */
export function shag(r, world, dt) {
  if (world !== r.world) novyMir(r, world);
  if (!world.level || !world.level.derevnya) return;

  const klyuchi = [];
  const kvestovye = [];
  let vyhod = false;
  for (const event of world.events) {
    if (event.type === 'exit') vyhod = true;
    if (event.type === 'kvest-rasskazchik' && event.tekst) kvestovye.push(event);
    /* Уровень начала v2: первый уровень и уровни со стихией (src/derevnya2/nachalo.js). */
    if (event.type === 'uroven' && !r.final) {
      /* N-я серия: первый уровень — 1; открылась k-я стихия — k (2..5). */
      const n = event.stihiya ? event.otkryto : (event.uroven === 2 ? 1 : null);
      if (n) nachatSeriyu(r, `rasskazchik.uroven.${n}`);
    }
    const key = klyuchSobytiya(event);
    if (key) klyuchi.push(key);
  }
  const mesto = mestoGeroya(world);
  if (mesto !== r.mesto) {
    r.mesto = mesto;
    if (mesto === 'podval') klyuchi.push('podval');
    if (mesto === 'ploshchad') klyuchi.push('ploshchad');
  }

  if (vyhod && world.operation && world.operation.coreTaken) {
    nachatFinal(r);
  } else if (!r.final) {
    klyuchi.sort((a, b) => PRIORITET.indexOf(a) - PRIORITET.indexOf(b));
    /* Пока идёт серия уровня, обычные строки молчат (ключевые — тоже ждут:
       серия короткая, 6–10 с). Строка квеста (kv.r.*) — вне очереди, но
       серию тоже ждёт. Контекст условий строк (stroki.js, USLOVIYA): задание
       выдало кольцо — «Взял поручение» неправда. */
    const kontekst = { kolco: world.events.some((e) => e.type === 'quest' && e.id === 'kolco') };
    if (!r.seriya && !(r.line && r.line.key === 'uroven')) {
      let skazano = kvestovye.some((e) => skazatKvest(r, e.klyuch, e.tekst));
      for (const key of klyuchi) if (!skazano && skazat(r, key, kontekst)) { skazano = true; break; }
    }
    if (r.vklyuchen && !r.line && !r.ozhidaet && r.t - r.zhivoy > DOLGO && skazat(r, 'dolgo')) { /* сказано */ }
  }
  tikat(r, dt, world);
}

/* Выключатель. Выключили — текущая строка и ответ пропадают сразу. */
export function vkl(r, on) {
  r.vklyuchen = Boolean(on);
  if (!r.vklyuchen) {
    if (!r.final) r.line = null;
    r.ozhidaet = null;
    r.otvet = null;
  }
}
