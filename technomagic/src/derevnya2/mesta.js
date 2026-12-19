/*
 * ДЕРЕВНЯ v2 — НОВЫЕ МЕСТА В МИРЕ (этап 6, ч.2, 27.10). Данные —
 * src/derevnya2/novye-mesta.js (level.mesta2), шаг зовёт src/derevnya/sled.js
 * (zametitDerevnyu), удар веществом — src/mir/sled.js (land → mestaTouched).
 * Мир без DOM: экран читает world.marks (строка над местом) и события.
 *
 *   ЗАПИСКИ  подошёл ближе MESTA.R — строка над запиской (world.marks), пока
 *            не прочтёшь (MESTA.sekNa знаков в секунду, не меньше MESTA.min);
 *            событие zapiska { id }. Отошёл дальше MESTA.Rotoshyol и вернулся
 *            — читается снова. Переносы строк фразы на экране — « / »: строка
 *            над местом однострочная, сама фраза в данных — как у Сергея.
 *   ДОСКА    стоишь у доски — объявления по одному, каждое MESTA.doskaSek;
 *            отошёл — со следующего. Чужая цитата — общее узнавание «знаю,
 *            но не помню откуда» (src/pamyat/znakomye.js uslyshat), один раз.
 *   ЖИЛА     разряд по клеткам жилы (mestaTouched) — счётчик дёргается и
 *            встаёт на MESTA.zhilaSek, в подвале башни у банки на миг гаснет
 *            огонёк: события zhila-tok { id } и banka-mignula (у ядра).
 *   ТЕЛО     3-е прохождение, дом B «по договору»: подошёл — telo-geroya.
 *   РЕКА     пустая банка (ноша, src/derevnya/nosha.js) плывёт по ряду 58 к
 *            отмели; поднять — ПУСК рядом, как ведро. С банкой в руках в
 *            месте отдачи — banka-otdana { what: 'sheptuny' | 'sbyt' };
 *            разбилась — banka-razbita.
 *
 * ПОЛОМКА ДЛЯ ПРОВЕРКИ: MESTA.on = false — места молчат (записки не
 * читаются, жила не отвечает, банка не плывёт; tests/derevnya2-novye-mesta.mjs
 * обязан покраснеть).
 */

import { TILE_SIZE } from '../level.js';
import { tekstZapiski, SLOVA_MEST } from './novye-mesta.js';
import { uslyshat } from '../pamyat/znakomye.js';

const T = TILE_SIZE;

export const MESTA = {
  on: true,
  R: 1.5 * T,              /* подошёл к записке — читает */
  Rotoshyol: 2.5 * T,      /* отошёл — прочтёт снова */
  Rdoska: 1.7 * T,
  doskaSek: 5,
  sekNa: 14, min: 4, max: 9,
  zhilaSek: 2,
};

const centr = ([x, y]) => ({ x: (x + 0.5) * T, y: (y + 0.5) * T });
const vR = (r, x, y) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3];
const dlya = (tekst) => Math.max(MESTA.min, Math.min(MESTA.max, 2.5 + tekst.length / MESTA.sekNa));
const odnoy = (tekst) => String(tekst).split('\n').join(' / ');

export function nachatNovyeMesta(world, level) {
  const m = level && level.mesta2;
  if (!m) { world.novye = null; return; }
  world.novye = { zapiski: {}, doska: { i: 0, t: 0, ryadom: false }, zhilaDo: {}, telo: false, metki: [], chasy: null, chuzhaya: false, reka: null };
  /* Пустая банка плывёт, если в прошлом «банка ушла рекой». */
  if (m.reka && world.nosha) {
    const v = { vid: m.reka.vid, voda: false, x: m.reka.start[0] * T, y: m.reka.start[1] * T, plyvyot: true, reka: true };
    world.nosha.lezhit.push(v);
    world.novye.reka = { otdana: null };
  }
}

/* Строка над местом. Плата мира всплывает (src/mir/shag.js) — записка
   стоит: шаг мест держит её на месте. */
function metka(world, x, y, tekst, extra = {}) {
  if (!world.marks) return;
  const life = extra.life || dlya(tekst);
  const mk = { x, y: y - 20, text: odnoy(tekst), big: false, life, max: life, zapiska: true, ...extra };
  world.marks.push(mk);
  world.novye.metki.push({ mk, y: mk.y });
}

function prochest(world, z, x, y, extra = {}) {
  metka(world, x, y, z.tekst);
  world.events.push({ type: 'zapiska', id: z.id, x, y, ...extra });
}

function zapiski(world, m) {
  const p = world.player;
  for (const z of m.zapiski || []) {
    const c = centr(z.at);
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    const s = world.novye.zapiski[z.id] || (world.novye.zapiski[z.id] = { ryadom: false, raz: 0 });
    if (d <= MESTA.R && !s.ryadom) {
      s.ryadom = true;
      s.raz += 1;
      prochest(world, z, c.x, c.y);
    } else if (d > MESTA.Rotoshyol) s.ryadom = false;
  }
}

function doska(world, m, now) {
  const d0 = m.doska;
  if (!d0) return;
  /* Объявления мира (этап 19, src/kvesty/dvizhok.js): квесты с доски по
     зерну прохождения — после объявлений сбыта; прочёл — взял. */
  const svoi = (world.kvesty && world.kvesty.objavleniya) || [];
  const d = svoi.length ? { ...d0, zapiski: [...d0.zapiski, ...svoi] } : d0;
  if (!d.zapiski.length) return;
  const p = world.player;
  const s = world.novye.doska;
  const kl = d.kletki.map(centr);
  const ryadom = kl.some((c) => Math.hypot(c.x - p.x, c.y - p.y) <= MESTA.Rdoska);
  if (!ryadom) { s.ryadom = false; s.t = 0; return; }
  s.ryadom = true;
  if (now < s.t) return;
  const z = d.zapiski[s.i % d.zapiski.length];
  const c = { x: (kl[0].x + kl[kl.length - 1].x) / 2, y: kl[0].y };
  metka(world, c.x, c.y, z.tekst, { life: Math.min(d.sek, dlya(z.tekst)) });
  world.events.push({ type: 'zapiska', id: z.id, x: c.x, y: c.y, doska: d.id });
  /* Чужая цитата — общее узнавание (src/pamyat/znakomye.js): строка над
     головой, запись в книжку, Начитанность. Один раз за мир. */
  if (z.chuzhaya && uslyshat(world, z.tekst, 'doska')) world.novye.chuzhaya = true;
  s.i += 1;
  s.t = now + d.sek;
}

function telo(world, m) {
  if (!m.telo || world.novye.telo) return;
  const c = centr(m.telo);
  const p = world.player;
  if (Math.hypot(c.x - p.x, c.y - p.y) > MESTA.R) return;
  world.novye.telo = true;
  world.events.push({ type: 'telo-geroya', x: c.x, y: c.y });
  world.marks.push({ x: p.x, y: p.y - 20, text: tekstZapiski(SLOVA_MEST['mesta.telo']), big: false, life: 3, max: 3, geroy: true });
}

function reka(world, m, dt) {
  const r = m.reka;
  if (!r || !world.nosha) return;
  for (const v of world.nosha.lezhit) {
    if (!v.plyvyot) continue;
    v.x = Math.min(r.otmel[0] * T, v.x + r.skorost * T * dt);
    if (v.x >= r.otmel[0] * T) {
      v.plyvyot = false;
      world.events.push({ type: 'banka-na-otmeli', x: v.x, y: v.y });
    }
  }
  const p = world.player;
  if (p.ruki && p.ruki.vid === r.vid && p.alive) {
    const cx = Math.floor(p.x / T);
    const cy = Math.floor(p.y / T);
    const kuda = Object.entries(r.kuda).find(([, rr]) => vR(rr, cx, cy));
    if (kuda) {
      p.ruki = null;
      world.novye.reka.otdana = kuda[0];
      world.events.push({ type: 'banka-otdana', what: kuda[0], x: p.x, y: p.y });
    }
  }
  for (const e of world.events) {
    if (e.type === 'razbito' && e.vid === r.vid) world.events.push({ type: 'banka-razbita', what: 'razbita', x: e.x, y: e.y });
  }
}

/* Шаг мира (src/derevnya/sled.js, zametitDerevnyu — после ноши и замков). */
export function shagNovyhMest(world) {
  const m = world.level && world.level.mesta2;
  if (!MESTA.on || !m || !world.novye) return;
  const now = world.clock || 0;
  const dt = Math.max(0, Math.min(0.1, now - (world.novye.chasy ?? now)));
  world.novye.chasy = now;
  /* Записки стоят на месте, пока видны. */
  world.novye.metki = world.novye.metki.filter(({ mk, y }) => { mk.y = y; return mk.life > 0; });
  reka(world, m, dt);
  if (!world.player.alive) return;
  zapiski(world, m);
  doska(world, m, now);
  telo(world, m);
}

/*
 * Вещество легло на клетки (src/mir/sled.js, land). Разряд по жиле: счётчик
 * дёргается и встаёт, у банки в подвале на миг гаснет огонёк.
 */
export function mestaTouched(world, touched, substance) {
  const m = world.level && world.level.mesta2;
  if (!MESTA.on || !m || !world.novye || !substance || !substance.traits || !substance.traits.shock) return;
  const now = world.clock || 0;
  for (const z of m.zhily || []) {
    if (!z.kletki.some(([x, y]) => touched.has(y * world.w + x))) continue;
    if ((world.novye.zhilaDo[z.id] || 0) > now) continue;
    world.novye.zhilaDo[z.id] = now + MESTA.zhilaSek;
    const c = centr(z.schyotchik);
    world.events.push({ type: 'zhila-tok', id: z.id, x: c.x, y: c.y });
    metka(world, c.x, c.y, tekstZapiski(SLOVA_MEST['mesta.zhila']), { life: 3 });
    if (world.core) world.events.push({ type: 'banka-mignula', id: z.id, x: world.core.x, y: world.core.y });
  }
}
