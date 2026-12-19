/*
 * ЖУРНАЛ ПАРТИИ — «автологирование» (отзыв 06.10, п.3.12; v2 — 27.10,
 * журнал теста: людям рассылают ?derevnya2&tester)
 * =========================================================
 * Слово Сергея: «автологирование ещё нужно, чтобы я тебе слал после
 * игры, оно само пусть создаётся в загрузках при выходе».
 *
 * v2: журнал отвечает на вопросы, а не пишет всё подряд. Журнал Сергея
 * от 22.10 — 512 строк за 401 с, из них 460 — страж, мигающий «пост ↔
 * домой»; по нему не понять, где человек застрял и почему ушёл. Вопросы
 * и где на них ответ (разбор — tools/chitat-zhurnal.mjs):
 *   начало       ev nachalo/uroven/unlock (секунды — поле s);
 *   квесты       ev quest (+ vperedi: «вперёд паровоза», za — секунд от
 *                «взял»), kvest-isxod, kvest-podskazka;
 *   открытия     otkr (id из src/zhurnal-mira.js, впервые за партию);
 *   смерти       ev death (+ cell, podryad — сколько подряд на одном
 *                месте), ev ring-rewind (+ iz → cell), ev arest;
 *   застревания  zastryal — ZASTRYAL секунд игры без последствия (опыт
 *                шкалы, задание, открытие, разговор, новый участок
 *                карты), с местом и тем, что было на экране;
 *                zastryal-konec — сколько длилось и чем кончилось;
 *   подсказки    hint (показана), hint-sled (дошёл до цели подсказки),
 *                hint-end (сколько висела, дошёл ли, на сколько ближе);
 *   оболочка     ui, scena, vpustuyu, vvod, ekran, fps, oshibka, rasskaz,
 *                skryta, konec — пишет src/glavnoe/zhurnal-sled.js через
 *                journalLine (здесь только запись);
 *   хвост        hvost — последние HVOST_SEK секунд подробно, раз в
 *                HVOST_SHAG: последней строкой файла.
 * Страж прорежен: смена «что делает» пишется только с причиной (пост ↔
 * домой без шума — не причина) и не чаще раза в GUARD_GAP с на стража.
 *
 * Время: t — часы мира (сбрасываются на новом мире и откатываются
 * кольцом), s — секунды игры с начала журнала (только вперёд, пауза и
 * книга не идут). Отвечать «через сколько» надо по s.
 *
 * НИЧЕГО ЛИЧНОГО (свод, п.30): ни адреса, ни кода уровня, ни имени,
 * ни набранного текста — только то, что происходит на этаже. И НИКУДА
 * НЕ ОТПРАВЛЯЕТСЯ: файл отдаётся браузером в «Загрузки» по нажатию
 * (выход «НА САЙТ» после «да», кнопка ЖУРНАЛ в книге, ЗАКОНЧИТЬ ТЕСТ) —
 * сеть здесь не трогается вовсе.
 *
 * Объём ограничен (MAX_BYTES): начало партии (десятая часть) держится,
 * дальше старое вытесняется новым, число выкинутого пишется в шапку.
 *
 * Файл — JSON: массив, по объекту на строку. И читается глазами
 * построчно, и разбирается JSON.parse целиком.
 *
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: ZHURNAL.on = false — не пишется ни строки
 * (tests/zhurnal-testa.mjs обязан увидеть пустой файл).
 */

import { TILE_SIZE } from './level.js';
import { uznatIzSobytiy } from './zhurnal-mira.js';

export const ZHURNAL = { on: true };
export const MAX_BYTES = 400 * 1024;
export const ZASTRYAL = 40;
const GUARD_GAP = 2;
const HVOST_SEK = 60;
const HVOST_SHAG = 0.5;
const UCHASTOK = 8;
const DOSHEL_R = 2.5;
const PODRYAD_R = 6;
const VPEREDI_S = 0.5;
const WORLD_EVENTS = new Set([
  'warn', 'shoved', 'spot', 'grudge', 'speech', 'witness', 'report', 'witness-stopped', 'scream', 'worried',
  'corpse-found', 'sleeper-found', 'woken', 'wake', 'search', 'pedestal-empty', 'quest', 'death', 'kill',
  'sleep', 'neutral-death', 'neutral-sleep', 'frozen', 'ring-rewind', 'ring-found', 'unlock', 'core-taken',
  'exit', 'engaged', 'alarm', 'coin', 'poruchenie', 'plashch', 'errand', 'released', 'talk-open', 'talk-close',
  'guard-called', 'rasporyadok',
  /* v2: начало, квесты, тюрьма, отказы. */
  'nachalo', 'uroven', 'kvest-isxod', 'kvest-podskazka', 'kvest-rasskazchik', 'arest', 'tyurma', 'pobeg',
  'item-taken', 'cell-opened', 'prosba-sdelal', 'candle-lit', 'nosha', 'locked', 'dogovor', 'bez-posoha',
  'dry', 'posoh-pust', 'stack-full', 'talk-refused',
]);
/* Отказы — частые: не чаще раза в столько секунд на вид (и стихию). */
const RATE = { locked: 3, dogovor: 5, 'bez-posoha': 5, dry: 5, 'posoh-pust': 5, 'stack-full': 5, 'talk-refused': 3 };
/* Отклик на нажатие (оболочка меряет «нажал впустую», zhurnal-sled.js). */
export const OTKAZY = new Set(['posoh-pust', 'coin-empty', 'push-stuck', 'stack-full', 'ruki-zanyaty', 'bez-posoha',
  'dry', 'locked', 'dogovor', 'zamok-otkaz', 'talk-refused', 'talk-rejected', 'tyurma-otkaz']);
const OTKLIK = new Set(['shot', 'swing', 'charge-start', 'charge', 'daemon', 'daemon-windup', 'staff', 'staff-swing',
  'staff-rise', 'pickup', 'coin', 'coin-thrown', 'climb', 'push', 'land', 'jump', 'crouch', 'window-in', 'window-out',
  'talk-open', 'talk-close', 'talk-say', 'nosha', 'dump', 'fling', 'step-down', 'obekt-tolkaet', 'item-taken',
  'tyurma-pinok', 'tyurma-prolom']);
/* Последствие для «застрял»: дело, а не фон (огонь горит и без игрока). */
const DELO = new Set(['quest', 'kvest-isxod', 'nachalo', 'uroven', 'unlock', 'ring-found', 'core-taken', 'exit',
  'item-taken', 'cell-opened', 'released', 'errand', 'prosba-sdelal', 'candle-lit', 'talk-open', 'nagrada',
  'navyk-nagrada', 'nahodka', 'pobeg']);
/* Поля событий, которые не нужны (тяжёлые или повторяют время). */
const SKIP_FIELDS = new Set(['type', 'banner']);
const BEZ_PRICHINY = new Set(['post', 'domoy']);

const r1 = (v) => Math.round(v * 10) / 10;
const cellOf = (body) => [Math.floor(body.x / TILE_SIZE), Math.floor(body.y / TILE_SIZE)];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/* strazhaSyrom — страж без прореживания, каждая смена (как v1): мера для
   проверок самого стража (tests/dozor-obhod.mjs меряет мигание журналом). */
export function createJournal({ maxBytes = MAX_BYTES, ekran = null, strazhaSyrom = false } = {}) {
  return {
    strazhaSyrom,
    lines: [],
    bytes: 0,
    dropped: 0,
    head: 0,
    maxBytes,
    world: null,
    guards: new Map(),
    alarm: null,
    hint: null,
    acc: null,
    startedAt: new Date().toISOString().slice(0, 16),
    /* v2 */
    s: 0,
    lastT: null,
    /* Сцена перед сменой мира (пишет оболочка): pause — перезапуск, dead — после смерти. */
    posleMira: null,
    shapka: {},
    ekran,
    delo: { s: 0, chto: 'start' },
    zastryal: null,
    uchastki: new Set(),
    otkr: new Set(),
    vzyato: new Map(),
    smerti: [],
    lastCell: null,
    opyt: 0,
    sled: null,
    rate: new Map(),
    hvost: [],
    hvostAt: -Infinity,
    otklik: 0,
    otkaz: 0,
    stat: { strazhaTiho: 0, strazhaChasto: 0, otkazovSkryto: 0 },
  };
}

function push(j, entry) {
  if (!ZHURNAL.on) return;
  const text = JSON.stringify(entry);
  j.lines.push(text);
  j.bytes += text.length + 2;
  /* Голова — первые строки партии на десятую часть потолка (не меньше
     одной — строки start): она не вытесняется. */
  if (j.lines.length === 1 || (j.head === j.lines.length - 1 && j.bytes <= j.maxBytes * 0.1)) j.head = j.lines.length;
  while (j.bytes > j.maxBytes && j.lines.length > j.head + 1) {
    const [gone] = j.lines.splice(j.head, 1);
    j.bytes -= gone.length + 2;
    j.dropped += 1;
  }
}

/* Строка со временем: t — часы мира, s — секунды игры. */
const at = (j, world) => ({ t: world ? r1(world.time) : null, s: r1(j.s) });

/* Что страж делает и почему — одной строкой для сравнения и записи. */
function guardWhy(e) {
  if (!e.alive) return 'mertv';
  if (e.downed > 0) return e.unconscious || e.downed === Infinity ? 'spit' : 'lezhit';
  if (e.tend) return `budit:${e.tendPhase}`;
  if (e.task) return `poruchenie:${e.task}`;
  if (e.state === 'search') return 'obysk';
  if (e.state === 'alert' && e.heard) return `na-shum:${(e.heard.origin && e.heard.origin.source) || '?'}`;
  if (e.state === 'alert') return 'domoy';
  if (e.state === 'chase') return 'pogonya';
  if (e.grudge > 0) return `obida:${e.grudge}`;
  return 'post';
}

function startWorld(j, world, meta) {
  const first = !j.world;
  j.world = world;
  j.guards = new Map();
  j.alarm = world.trevoga ? world.trevoga.state : null;
  j.lastT = world.time;
  j.opyt = (world.navyki && world.navyki.opyt) || 0;
  j.acc = { t0: world.time, moved: 0, charges: 0, casts: 0, coins: 0, talks: 0, last: { x: world.player.x, y: world.player.y } };
  push(j, {
    ...at(j, world), e: first ? 'start' : 'world', level: world.level && world.level.title,
    guards: world.enemies.length, residents: world.civilians.length,
    ...(world.level && world.level.prohod ? { prohod: world.level.prohod } : {}),
    ...(world.nachalo ? { nachalo: true } : {}),
    ...(j.posleMira && !first ? { posle: j.posleMira } : {}),
    ...(meta || {}),
  });
  world.enemies.forEach((e, i) => { const w = guardWhy(e); j.guards.set(i, { was: w, zap: w, at: -Infinity }); });
}

function delo(j, chto) {
  if (j.zastryal) {
    push(j, { s: r1(j.s), e: 'zastryal-konec', sek: Math.round(j.s - j.zastryal.s0), chem: chto });
    j.zastryal = null;
  }
  j.delo = { s: j.s, chto };
}

/* Стража: смена «что делает» — с причиной и не чаще GUARD_GAP. */
function strazha(j, world) {
  world.enemies.forEach((e, i) => {
    const now = guardWhy(e);
    let g = j.guards.get(i);
    if (!g) { g = { was: now, zap: now, at: -Infinity }; j.guards.set(i, g); return; }
    const smena = g.was !== now;
    g.was = now;
    if (g.was === g.zap) return;
    if (!j.strazhaSyrom && BEZ_PRICHINY.has(g.zap) && BEZ_PRICHINY.has(g.was)) { g.zap = g.was; j.stat.strazhaTiho += 1; return; }
    if (!j.strazhaSyrom && j.s - g.at < GUARD_GAP) { if (smena) j.stat.strazhaChasto += 1; return; }
    push(j, {
      ...at(j, world), e: 'guard', id: i, kind: e.kind, cell: cellOf(e), from: g.zap, to: g.was,
      ...(e.notice ? { notice: r1(e.notice) } : {}),
      ...(e.heard ? { heard: cellOf(e.heard) } : {}),
    });
    g.zap = g.was;
    g.at = j.s;
  });
}

function sobytie(j, world, ev, cell) {
  if (ev.type === 'speech' && ev.who === 'guard' && ev.why === 'smena') return;
  const lim = RATE[ev.type];
  if (lim) {
    const key = `${ev.type}:${ev.element || ev.kind || ''}`;
    const r = j.rate.get(key);
    if (r && j.s - r.s < lim) { r.skryto += 1; j.stat.otkazovSkryto += 1; return; }
    j.rate.set(key, { s: j.s, skryto: 0, prev: r ? r.skryto : 0 });
  }
  const out = { ...at(j, world), e: 'ev', type: ev.type };
  for (const [k, v] of Object.entries(ev)) {
    if (SKIP_FIELDS.has(k) || v === undefined || v === null || typeof v === 'object' || typeof v === 'function') continue;
    out[k] = typeof v === 'number' ? r1(v) : v;
  }
  if (ev.x !== undefined && ev.y !== undefined && ev.x !== null) {
    out.cell = cellOf(ev);
    delete out.x;
    delete out.y;
  }
  if (lim) { const r = j.rate.get(`${ev.type}:${ev.element || ev.kind || ''}`); if (r.prev) out.eshche = r.prev; }
  if (ev.type === 'death') {
    out.cell = cell;
    let n = 1;
    for (let k = j.smerti.length - 1; k >= 0 && dist(j.smerti[k], cell) <= PODRYAD_R; k -= 1) n += 1;
    j.smerti.push(cell);
    out.podryad = n;
  }
  if (ev.type === 'ring-rewind') {
    out.cell = cell;
    if (j.lastCell) out.iz = j.lastCell;
  }
  if (ev.type === 'arest') out.cell = cell;
  if (ev.type === 'quest' && ev.id) {
    if (ev.state === 'vzyato') j.vzyato.set(ev.id, j.s);
    if (ev.state === 'sdelano' || ev.state === 'provaleno') {
      /* «Вперёд паровоза»: дело сделано раньше, чем взято, — сдано без
         взятия (blind) или засчитано в миг взятия (мир уже такой). */
      const vz = j.vzyato.get(ev.id);
      if (vz === undefined) { if (ev.state === 'sdelano') out.vperedi = true; } else {
        out.za = r1(j.s - vz);
        if (ev.state === 'sdelano' && j.s - vz < VPEREDI_S) out.vperedi = true;
      }
    }
  }
  push(j, out);
}

/* Подсказка: показана → дошёл до её цели → снята. */
function podskazka(j, world, cell) {
  const h = world.hint || null;
  const step = h ? h.step : null;
  if (step !== j.hint) {
    const sl = j.sled;
    if (sl) {
      push(j, { ...at(j, world), e: 'hint-end', step: sl.step, sek: Math.round(j.s - sl.s0),
        ...(sl.target ? { doshel: sl.doshel, blizhe: r1(sl.d0 - sl.dmin) } : {}) });
    }
    push(j, { ...at(j, world), e: 'hint', step, ...(h && h.text ? { text: h.text } : {}) });
    j.hint = step;
    const target = h && h.target ? [h.target.x / TILE_SIZE, h.target.y / TILE_SIZE] : null;
    j.sled = h ? { step, s0: j.s, target, d0: target ? dist(cell, target) : 0, dmin: Infinity, doshel: false } : null;
  }
  const sl = j.sled;
  if (sl && sl.target) {
    const d = dist([world.player.x / TILE_SIZE, world.player.y / TILE_SIZE], sl.target);
    sl.dmin = Math.min(sl.dmin, d);
    if (!sl.doshel && d <= DOSHEL_R) {
      sl.doshel = true;
      push(j, { ...at(j, world), e: 'hint-sled', step: sl.step, sek: Math.round(j.s - sl.s0) });
    }
  }
}

/*
 * Кадр. Зовётся после update(world, dt, intent) — события кадра ещё в
 * world.events. Мир сменился (рестарт этажа) — пишется строка world.
 */
export function journalFrame(j, world, intent = null, meta = null) {
  if (!world || !ZHURNAL.on) return;
  if (j.world !== world) startWorld(j, world, meta);
  /* Секунды игры: только вперёд и не прыжком (загрузка, откат кольцом). */
  if (world.time > j.lastT) j.s += Math.min(0.25, world.time - j.lastT);
  j.lastT = world.time;
  const t = r1(world.time);
  const p = world.player;
  const cell = cellOf(p);

  /* Игрок: копится, сбрасывается раз в секунду. */
  const a = j.acc;
  a.moved += Math.hypot(p.x - a.last.x, p.y - a.last.y);
  a.last = { x: p.x, y: p.y };
  if (intent) {
    if (intent.charge) a.charges += 1;
    if (intent.attack && p.stack && p.stack.length) a.casts += 1;
    if (intent.throwCoin) a.coins += 1;
    if (intent.talk) a.talks += 1;
  }
  if (world.time - a.t0 >= 1) {
    const moved = r1(a.moved / TILE_SIZE);
    if (moved || a.charges || a.casts || a.coins || a.talks) {
      push(j, {
        t, s: r1(j.s), e: 'player', cell, moved, stack: (p.stack || []).length,
        ...(a.charges ? { charges: a.charges } : {}), ...(a.casts ? { casts: a.casts } : {}),
        ...(a.coins ? { coins: a.coins } : {}), ...(a.talks ? { talks: a.talks } : {}),
        ...(p.alive ? {} : { dead: true }),
      });
    }
    Object.assign(a, { t0: world.time, moved: 0, charges: 0, casts: 0, coins: 0, talks: 0 });
  }

  strazha(j, world);

  /* Тревога МГС. */
  if (world.trevoga && world.trevoga.state !== j.alarm) {
    push(j, { t, s: r1(j.s), e: 'alarm', from: j.alarm, to: world.trevoga.state });
    j.alarm = world.trevoga.state;
  }

  /* События мира, которые объясняют решения. */
  for (const ev of world.events) {
    if (OTKLIK.has(ev.type)) j.otklik += 1;
    if (OTKAZY.has(ev.type)) j.otkaz += 1;
    if (DELO.has(ev.type)) delo(j, ev.type === 'quest' ? `quest:${ev.state}` : ev.type);
    if (WORLD_EVENTS.has(ev.type)) sobytie(j, world, ev, cell);
  }

  /* Открытия мира — впервые за партию (книга браузера помнит дольше). */
  for (const id of uznatIzSobytiy(world.events)) {
    if (j.otkr.has(id)) continue;
    j.otkr.add(id);
    push(j, { t, s: r1(j.s), e: 'otkr', id, cell });
    delo(j, 'otkr');
  }

  /* Опыт шкалы растёт только от дела с последствием (src/navyki/rost.js). */
  const opyt = (world.navyki && world.navyki.opyt) || 0;
  if (opyt > j.opyt + 1e-6) delo(j, 'opyt');
  j.opyt = opyt;
  /* Новый участок карты — тоже дело: человек ищет, а не стоит. */
  const uch = `${Math.floor(cell[0] / UCHASTOK)},${Math.floor(cell[1] / UCHASTOK)}`;
  if (!j.uchastki.has(uch)) { j.uchastki.add(uch); if (j.uchastki.size > 1) delo(j, 'uchastok'); }

  podskazka(j, world, cell);

  /* Застрял: ZASTRYAL секунд игры без дела. */
  if (!j.zastryal && p.alive && j.s - j.delo.s >= ZASTRYAL) {
    j.zastryal = { s0: j.delo.s };
    let ekran = null;
    try { ekran = j.ekran ? j.ekran(world) : null; } catch { ekran = null; }
    push(j, { t, s: r1(j.s), e: 'zastryal', cell, sek: ZASTRYAL, posle: j.delo.chto,
      ...(ekran || (world.hint && world.hint.text ? { podskazka: world.hint.text } : {})) });
  }

  /* Хвост: последние HVOST_SEK секунд подробно. */
  if (j.s - j.hvostAt >= HVOST_SHAG) {
    j.hvostAt = j.s;
    j.hvost.push([r1(j.s), cell[0], cell[1], (p.stack || []).length, p.alive ? 1 : 0, j.alarm || '']);
    const maks = Math.min(HVOST_SEK / HVOST_SHAG, Math.floor((j.maxBytes * 0.04) / 32));
    while (j.hvost.length > maks) j.hvost.shift();
  }
  j.lastCell = cell;
}

/* Отметка снаружи мира (выход, кнопка ЖУРНАЛ, пауза). */
export function journalNote(j, world, what, extra = {}) {
  push(j, { ...at(j, world), e: 'note', what, ...extra });
}

/* Строка оболочки (src/glavnoe/zhurnal-sled.js): своё имя e и поля. */
export function journalLine(j, entry, world = null) {
  push(j, { ...at(j, world), ...entry });
}

/* Текст файла: JSON-массив, объект на строку. limit — урезать середину
   (для хранилища браузера: голова и свежее остаются). */
export function journalText(j, { limit = 0 } = {}) {
  let lines = j.lines;
  let dropped = j.dropped;
  if (limit && j.bytes > limit) {
    const head = lines.slice(0, Math.max(1, j.head));
    let budget = limit - head.reduce((n, l) => n + l.length + 2, 0);
    const tail = [];
    for (let i = lines.length - 1; i >= head.length && budget > 0; i -= 1) { budget -= lines[i].length + 2; if (budget > 0) tail.unshift(lines[i]); }
    dropped += lines.length - head.length - tail.length;
    lines = [...head, ...tail];
  }
  const head = JSON.stringify({ e: 'zhurnal', v: 2, started: j.startedAt, lines: lines.length, dropped, igrano: r1(j.s), ...j.shapka,
    strazhaProrezheno: j.stat.strazhaTiho + j.stat.strazhaChasto, otkazovSkryto: j.stat.otkazovSkryto });
  const out = [head, ...lines];
  if (ZHURNAL.on && j.hvost.length) out.push(JSON.stringify({ e: 'hvost', shag: HVOST_SHAG, pole: ['s', 'x', 'y', 'stack', 'zhiv', 'alarm'], tochki: j.hvost }));
  return `[\n${out.join(',\n')}\n]\n`;
}

/* Имя файла: technomagic-zhurnal-ГГГГ-ММ-ДД-ЧЧММСС.json (местное время;
   секунды — чтобы кнопка и выход в одну минуту не писали в один файл). */
export function journalFileName(date = new Date()) {
  const z = (n) => String(n).padStart(2, '0');
  return `technomagic-zhurnal-${date.getFullYear()}-${z(date.getMonth() + 1)}-${z(date.getDate())}-${z(date.getHours())}${z(date.getMinutes())}${z(date.getSeconds())}.json`;
}

/*
 * Отдать файл в «Загрузки». Только браузер, только по нажатию — сеть не
 * трогается: Blob и ссылка с download. Возвращает имя файла или null.
 * text и name — готовые (журнал прошлой партии из хранилища, tester.js).
 */
export function downloadJournal(j, doc = globalThis.document, { text = null, name = null } = {}) {
  if (!doc || typeof Blob === 'undefined' || !globalThis.URL || !URL.createObjectURL) return null;
  const fileName = name || journalFileName();
  const url = URL.createObjectURL(new Blob([text || journalText(j)], { type: 'application/json' }));
  const a = doc.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  doc.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return fileName;
}
