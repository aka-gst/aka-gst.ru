/*
 * ЖИТЕЛИ ИЗ РЕДАКТОРА (06.10, редактор — шаг 2: деревню собирают в нём).
 * =========================================================
 * Жителей «Башни» писали руками: дерево реплик, задание, места заданий —
 * кодом (slova.js, zadaniya.js, uroven.js). Автор этажа в редакторе кода
 * не пишет: он ставит жителя, даёт ему имя, гильдию, 1–5 реплик, три точки
 * дня и одно задание из шаблона с наградой. Здесь — то, во что это
 * превращается в мире: дерево разговора, задание журнала (src/zadaniya.js,
 * те же quest/approach) и проверка «сделано» каждый кадр — по миру, а не
 * по кнопке.
 *
 * Данные уровня (поле `zhiteli`, клетка жителя → запись; код — версия 7,
 * src/level/kod-zhiteli.js; файл — src/redaktor/fayl.js):
 *   imya          имя, до 40 знаков
 *   gildiya       '' | 'shepty' (Шептуны) | 'montery' (Монтёры)
 *   repliki       0–5 строк: n-й разговор — n-я строка, дальше последняя
 *   rasporyadok   0–3 точки дня [{ x, y, stoyat }] — утро, день, вечер;
 *                 житель ходит по ним по кругу (src/rasporyadok.js: часов
 *                 суток в игре нет — «день» это круг распорядка)
 *   zadanie       null | { shablon, cel: [x, y], predmet: [x, y] | null,
 *                          nagrada: { vid, stihiya, monety, dver: [x, y] } }
 *
 * ШАБЛОНЫ ЗАДАНИЙ — то, что мир уже умеет и что видно без слов:
 *   strazh   убери стражника, стоящего в клетке cel: лежит или мёртв;
 *   zazhech  зажги неподвижную свечу в cel (свеча-объект горит с начала);
 *   pogasit  погаси свечу в cel (горящая свеча-объект);
 *   szhech   сожги то, что стоит в cel (стог, плетень, дерево, дверь…);
 *   otnesi   отнеси бочку/ящик/копну из predmet в cel (катить, толкать
 *            ветром, на высоте — бочку-клетку упором);
 *   skhodi   сходи в cel и посмотри.
 * Порядок заморожен навсегда: номер шаблона — в коде уровня.
 *
 * НАГРАДА — отдаёт житель, когда вернёшься (выбор «Беру»):
 *   stihiya  новая стихия (grantElement, как у знамени);
 *   monety   монеты (1–31);
 *   klyuch   ключ от двери в клетке dver: дверь открывается (железная,
 *            деревянная, створка — в пол; силовая — выключена).
 *
 * ПРОВАЛ СВОИМ СПОСОБОМ (06.10, деревня «Последняя Линия»): кроме общего
 * (дающий умер, уснул, видел твоё преступление — src/zhiteli/hodba.js)
 * шаблон проваливается и по миру: «отнеси вещь» — вещь сгорела, разбилась
 * или упала в обрыв раньше, чем легла в цель. В журнале — «ПРОВАЛЕНО».
 *
 * Поломки для проверки (п.6): SHABLONY_PRAVILA.on = false — задание жителя
 * никогда не засчитывается (tests/derevnya-zhiteli.mjs обязан покраснеть);
 * SHABLONY_PRAVILA.proval = false — вещь сгорела, а задание висит взятым
 * (tests/derevnya-etazh.mjs обязан покраснеть).
 */

import { TILE, TILE_SIZE, predmetKletki } from '../level.js';
import { quest, approach, questState, STATE } from '../zadaniya.js';
import { grantElement } from '../world.js';
import { estVesch, otdat } from '../derevnya/nosha.js';

export const SHABLONY_PRAVILA = { on: true, proval: true };

const T = TILE_SIZE;
const centre = ([x, y]) => ({ x: (x + 0.5) * T, y: (y + 0.5) * T });
const kletkaTela = (b) => [Math.floor(b.x / T), Math.floor(b.y / T)];

/* Сбыт (27.10, этап 11) — служащие «Облмагсбыта»: у разговора свой цвет
   (src/razgovor-vid/temy.js). Четвёртое место в коде было свободно. */
export const GILDII = { shepty: 'Шептуны', montery: 'Монтёры', sbyt: 'Сбыт' };
/* Порядок гильдий и шаблонов в коде — навсегда (src/level/kod-zhiteli.js). */
export { GILDII_KOD, SHABLONY_KOD, NAGRADY_KOD } from '../level/kod-zhiteli.js';

/* Что знает шаблон: имя для редактора и журнала, что ставить на карте,
   поручение словами жителя (≤ 70 знаков) и решения для журнала. */
export const SHABLONY = {
  strazh: {
    imya: 'Убери стражника', cel: 'стражник', predmet: false,
    prosba: 'Стражник у меня под окнами. Убери его — как, мне всё равно.',
    resheniya: [approach('boi', 'В лоб'), approach('skrytnost', 'Усыпить, пока не видят'), approach('hitrost', 'Столкнуть ветром в обрыв или воду')],
  },
  zazhech: {
    imya: 'Зажги свечу', cel: 'неподвижная свеча', predmet: false,
    prosba: 'Свеча погасла, а у меня руки не те. Зажги её.',
    resheniya: [approach('hitrost', 'Огонь в фитиль'), approach('hitrost', 'Уронить на неё горящее'), approach('razgovor', 'Попросить того, у кого огниво')],
  },
  pogasit: {
    imya: 'Погаси свечу', cel: 'горящая свеча', predmet: false,
    prosba: 'Там свеча горит без присмотра. Погаси, пока не спалила всё.',
    resheniya: [approach('hitrost', 'Водой'), approach('hitrost', 'Ведром из колодца'), approach('razgovor', 'Попросить соседку')],
  },
  szhech: {
    imya: 'Сожги', cel: 'то, что горит', predmet: false,
    prosba: 'Видишь вон то? Сожги. Не спрашивай зачем.',
    resheniya: [approach('hitrost', 'Огнём прямо'), approach('hitrost', 'Пожаром от соседнего')],
  },
  otnesi: {
    imya: 'Отнеси вещь', cel: 'куда', predmet: true,
    prosba: 'Перетащи вещь, куда я покажу. Хоть катни, хоть сдуй.',
    resheniya: [approach('hitrost', 'Толкать руками'), approach('hitrost', 'Сдуть ветром')],
  },
  skhodi: {
    imya: 'Сходи посмотри', cel: 'куда', predmet: false,
    prosba: 'Сходи туда, посмотри, что там. Мне самому боязно.',
    /* Жительнице — в женском роде (замечено Сергеем на слух 19.10: Даша говорила «самому»). */
    prosbaZh: 'Сходи туда, посмотри, что там. Мне самой боязно.',
    resheniya: [approach('skrytnost', 'Тихо, не попавшись'), approach('boi', 'Напролом')],
  },
};

export const NAGRADY = {
  stihiya: 'стихия',
  monety: 'монеты',
  klyuch: 'ключ от двери',
};

/* Двери, которые открывает ключ: во что превращается клетка. */
const DVERI = new Map([
  [TILE.METAL, TILE.FLOOR], [TILE.DOOR, TILE.FLOOR], [TILE.WOOD, TILE.FLOOR], [TILE.FORCE, TILE.FORCE_OFF],
]);
export const dverDlyaKlyucha = (tile) => DVERI.has(tile);

/* Id жителя и его задания — от клетки: стабильны в коде, файле и мире. */
export const idZhitelya = (key) => `zh:${key}`;
export const idZadaniya = (key) => `zad:${key}`;

const kratko = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

const STIHII = { fire: 'огонь', water: 'вода', wind: 'ветер', earth: 'земля', bolt: 'молния' };

function slovoNagrady(n) {
  if (!n || !n.vid) return '';
  if (n.vid === 'stihiya') return `научу: ${STIHII[n.stihiya] || 'стихия'}`;
  if (n.vid === 'monety') return `монет: ${n.monety || 1}`;
  if (n.vid === 'klyuch') return 'ключ от двери';
  return '';
}

/* Задание журнала из записи жителя. */
export function zadanieZhitelya(key, z) {
  const sh = z.zadanie && SHABLONY[z.zadanie.shablon];
  if (!sh) return null;
  const imya = String(z.imya || 'Житель').trim();
  return quest({
    id: idZadaniya(key),
    title: kratko(`${sh.imya.toUpperCase()} — ${imya.toUpperCase()}`, 48),
    giver: idZhitelya(key),
    /* Без клетки цели (27.10: в тосте было «стражник (23, 14)»): клетка —
       для редактора (src/redaktor/zhitel-panel.js), игроку — слова и
       стрелка у края (questTarget). Проверка — tests/ui-bez-koordinat.mjs. */
    brief: `${sh.imya}: ${sh.cel}. Даёт ${imya}.`,
    approaches: sh.resheniya,
  });
}

/*
 * Дерево разговора жителя (razgovory.js). Реплики автора — строкой узла
 * «privet» по визитам; задание — узлом «delo»; награда — когда сделано и
 * ещё не взята. Строки длиннее 70 знаков режутся многоточием: это экран
 * телефона, а не потеря — автор видит предупреждение в редакторе.
 */
/* svoy — задание из файла квеста (src/kvesty/dvizhok.js): { prosba, qid } —
   строка поручения и id журнала вместо шаблонных. */
export function derevoZhitelya(key, z, prosba = null, svoy = null) {
  const imya = String(z.imya || 'Житель').trim() || 'Житель';
  const gild = GILDII[z.gildiya];
  const name = gild ? `${imya.toUpperCase()} · ${gild.toUpperCase()}` : imya.toUpperCase();
  const repliki = (z.repliki || []).map((r) => String(r).trim()).filter(Boolean).map((r) => kratko(r, 70));
  const say = repliki.length ? repliki : ['Чего тебе?'];
  const sh = svoy || (z.zadanie && SHABLONY[z.zadanie.shablon]);
  const proshchay = { id: 'poka', text: 'Бывай.', next: null };
  /* Просьба (src/derevnya/zhiteli.js, поле prosba): один раз — житель
     идёт и делает сам (ACTS.prosba в mir.js, поручение в hodba.js). */
  let prosbaVybor = null;
  let prosbaUzel = null;
  if (prosba && prosba.vopros) {
    const f = `prosba:${key}`;
    /* kogda — клетка дающего задание: просьба видна, только пока его
       задание взято (prosby.js) — подсказка в момент нужды. */
    const kogda = prosba.kogda ? { quest: idZadaniya(`${prosba.kogda[0]},${prosba.kogda[1]}`), is: 'vzyato' } : null;
    const mozhno = kogda ? { all: [{ not: { flag: f } }, kogda] } : { not: { flag: f } };
    prosbaVybor = { id: 'prosba', text: kratko(prosba.vopros, 40), if: mozhno, do: [{ act: 'prosba', key }, { flag: f }], next: 'prosba' };
    prosbaUzel = { say: kratko(prosba.otvet || 'Ладно.', 70), choices: [{ id: 'ok', text: 'Спасибо.', next: null }] };
  }
  if (!sh) {
    if (prosbaVybor) {
      return { name, start: [{ node: 'privet' }], nodes: { privet: { say, choices: [prosbaVybor, proshchay] }, prosba: prosbaUzel } };
    }
    return { name, start: [{ node: 'privet' }], nodes: { privet: { say, choices: [proshchay] } } };
  }
  /* Житель и просит сам, и даёт задание (квест данными у жителя с просьбой,
     src/kvesty/dvizhok.js): просьба остаётся в каждом узле, где он «просто
     говорит», — иначе задание отняло бы у соседнего квеста его решение. */
  const sProsboy = (choices) => (prosbaVybor ? [prosbaVybor, ...choices] : choices);
  const q = (svoy && svoy.qid) || idZadaniya(key);
  const flagNagrady = `${q}:nagrada`;
  const nagrada = slovoNagrady(z.zadanie.nagrada);
  const posle = repliki.length ? repliki[repliki.length - 1] : 'Спасибо тебе.';
  return {
    name,
    start: [
      { if: { all: [{ quest: q, is: 'sdelano' }, { not: { flag: flagNagrady } }] }, node: 'nagrada' },
      { if: { quest: q, is: 'sdelano' }, node: 'drug' },
      { if: { quest: q, is: 'vzyato' }, node: 'zhdu' },
      { if: { quest: q, is: 'provaleno' }, node: 'proval' },
      { node: 'privet' },
    ],
    nodes: {
      privet: {
        say,
        choices: sProsboy([
          { id: 'rabota', text: 'Есть работа?', if: { quest: q, is: 'ne-vzyato' }, next: 'delo' },
          proshchay,
        ]),
      },
      delo: {
        say: (z.oblik && z.oblik.pol === 'f' && sh.prosbaZh) || sh.prosba,
        choices: [
          { id: 'vzyat', text: nagrada ? kratko(`Берусь. (${nagrada})`, 40) : 'Берусь.', do: [{ quest: q, to: 'vzyato' }], next: 'vzyal' },
          { id: 'net', text: 'Не сейчас.', next: null },
        ],
      },
      vzyal: { say: 'Договорились. Сделаешь — приходи.', choices: [{ id: 'ok', text: 'Ладно.', next: null }] },
      zhdu: { say: ['Ну что? Жду.', 'Всё ещё жду.'], choices: sProsboy([{ id: 'ok', text: 'Работаю.', next: null }]) },
      nagrada: {
        say: nagrada ? kratko(`Сделал! Держи — ${nagrada}.`, 70) : 'Сделал! Спасибо.',
        choices: [{ id: 'vzyat', text: 'Беру.', do: [{ act: 'nagrada', quest: q }, { flag: flagNagrady }], next: 'drug' }],
      },
      drug: { say: posle, choices: sProsboy([proshchay]) },
      proval: { say: 'Не о чем нам с тобой говорить.', choices: [proshchay] },
      ...(prosbaUzel ? { prosba: prosbaUzel } : {}),
    },
  };
}

/* Распорядок для src/rasporyadok.js: дойти до точки, постоять. */
export function raspisanie(z) {
  const out = [];
  for (const p of z.rasporyadok || []) {
    out.push({ go: [p.x, p.y] });
    out.push({ stay: Math.max(1, p.stoyat ?? 6) });
  }
  return out.length ? out : null;
}

/* =========================================================
   МИР: привязка цели в начале этажа и проверка каждый кадр
   ========================================================= */

const vKletke = (o, [x, y]) => Math.floor(o.x / T) === x && Math.floor(o.y / T) === y;

/* Что задание стережёт в мире: тело, свеча, клетка, объект. */
export function privyazat(world, z) {
  const zad = z.zadanie;
  const sh = zad && zad.shablon;
  const cel = zad && zad.cel;
  if (!sh || !cel) return null;
  if (sh === 'strazh') {
    const enemy = world.enemies.find((e) => vKletke(e.home || e, cel) || vKletke(e, cel)) || null;
    return { enemy };
  }
  if (sh === 'zazhech' || sh === 'pogasit') {
    const prop = (world.props || []).find((p) => p.kind === 'candle' && vKletke(p, cel)) || null;
    const obekt = (world.obekty || []).find((o) => o.vid === 'svecha' && vKletke(o, cel)) || null;
    return { prop, obekt };
  }
  if (sh === 'szhech') return { tile: world.tiles[cel[1] * world.w + cel[0]] };
  if (sh === 'otnesi') {
    const from = zad.predmet;
    if (!from) return {};
    const obekt = (world.obekty || []).find((o) => o.vid !== 'svecha' && vKletke(o, from)) || null;
    const bochka = !obekt && [TILE.BARREL, TILE.OIL].includes(world.tiles[from[1] * world.w + from[0]]);
    return { obekt, bochka };
  }
  return {};
}

/* Сделано ли: вид решения (для журнала) или null. */
export function sdelano(world, z, svyaz) {
  if (!SHABLONY_PRAVILA.on || !svyaz) return null;
  const zad = z.zadanie;
  const cel = zad.cel;
  const tiho = !world.trevoga || world.trevoga.state === 'calm';
  switch (zad.shablon) {
    case 'strazh': {
      const e = svyaz.enemy;
      if (!e) return null;
      if (e.upal) return 'hitrost';
      if (!e.alive) return 'boi';
      /* Спит или без сознания насовсем — убран; сбит с ног на секунды — нет. */
      if (e.downed === Number.POSITIVE_INFINITY) return tiho ? 'skrytnost' : 'boi';
      return null;
    }
    case 'zazhech': {
      /* Засчитывается свеча, а не способ: огонь, свеча от свечи, сосед. */
      if (svyaz.prop && svyaz.prop.lit) return svyaz.prop.otZhitelya ? 'razgovor' : 'hitrost';
      if (svyaz.obekt && svyaz.obekt.ogon) return 'hitrost';
      return null;
    }
    case 'pogasit': {
      const o = svyaz.obekt;
      if (o && (!o.ogon || !o.zhiv)) return o.pogasil === 'zhitel' ? 'razgovor' : 'hitrost';
      return null;
    }
    case 'szhech': {
      const at = cel[1] * world.w + cel[0];
      const now = world.tiles[at];
      /* Горит стоя (дерево, бревенчатая стена — с 26.10) — уже сожжено:
         рухнет само, ждать углей житель не просил. */
      const gorit = Boolean(world.khim && world.khim.gorit[at]);
      return predmetKletki(svyaz.tile) && (now !== svyaz.tile || gorit) ? 'hitrost' : null;
    }
    case 'otnesi': {
      const c = centre(cel);
      /* Донесено — значит лежит там, а не пролетело мимо после ветра. */
      const o = svyaz.obekt;
      /* В руках у жителя (prosby.js) — ещё не положена. */
      if (o && o.zhiv && !o.nesut && Math.hypot(o.x - c.x, o.y - c.y) <= T && Math.hypot(o.vx || 0, o.vy || 0) < 20) return 'hitrost';
      if (svyaz.bochka && [TILE.BARREL, TILE.OIL].includes(world.tiles[cel[1] * world.w + cel[0]])) return 'hitrost';
      return null;
    }
    case 'skhodi': {
      const p = world.player;
      if (!p.alive) return null;
      const [px, py] = kletkaTela(p);
      return px === cel[0] && py === cel[1] ? (tiho ? 'skrytnost' : 'boi') : null;
    }
    default:
      return null;
  }
}

/* Провалено ли задание миром: причина словом или null. */
export function provaleno(world, z, svyaz, id = null) {
  if (!SHABLONY_PRAVILA.proval || !svyaz) return null;
  /* Хрупкая вещь задания разбилась (src/derevnya/nosha.js). */
  if (id && world.nosha && world.nosha.razbito[id]) return 'razbito';
  if (z.zadanie.shablon === 'otnesi' && svyaz.obekt && !svyaz.obekt.zhiv) return 'propalo';
  return null;
}

/*
 * Шаг заданий жителей из редактора: взятое и выполненное в мире —
 * засчитать (событие журнала); вещь пропала — провалить. questStep — дверь журнала из mir.js
 * (передаётся, чтобы не было кольца импортов).
 */
export function stepShablony(world, questStep) {
  const zh = world.zhiteli;
  if (!zh || !zh.izRedaktora) return;
  for (const [key, z] of Object.entries(zh.izRedaktora)) {
    /* Задание забрал движок квестов (src/kvesty/dvizhok.js): засчитывает он. */
    if (zh.kvestyKlyuchi && zh.kvestyKlyuchi[key]) continue;
    const q = idZadaniya(key);
    if (questState(zh.log, q) !== STATE.taken) continue;
    const why0 = provaleno(world, z, zh.svyazi[key], q);
    if (why0 === 'razbito') { questStep(world, { type: 'fail', id: q, why: why0 }); continue; }
    /* С ношей — сделано, только если вещь цела и при тебе; сделано — отдана. */
    const nosha = world.level && world.level.nosha && world.level.nosha[q];
    /* Вещь задания цела в цели — донёс житель по просьбе (prosby.js) или
       брошена на мягкое в цель (src/derevnya/nosha.js, закон мягкого). */
    if (nosha && world.nosha && world.nosha.uCeli && world.nosha.uCeli[q]) {
      /* Житель донёс — «разговор»; брошено на мягкое в цель — «действия». */
      questStep(world, { type: 'done', id: q, solution: world.nosha.uCeli[q] === 'zhitel' ? 'razgovor' : 'hitrost' });
      continue;
    }
    const kind0 = sdelano(world, z, zh.svyazi[key]);
    /* Сделано по миру, а помог житель (prosby.js) — вид решения «разговор». */
    const kind = kind0 && zh.poProsbe && zh.poProsbe[key] ? 'razgovor' : kind0;
    if (kind && (!nosha || estVesch(world, q))) {
      if (nosha) otdat(world, q);
      questStep(world, { type: 'done', id: q, solution: kind });
      continue;
    }
    const why = provaleno(world, z, zh.svyazi[key], q);
    if (why) questStep(world, { type: 'fail', id: q, why });
  }
}

/* Награда жителя — по выбору «Беру» (ACTS.nagrada в mir.js). */
export function vydatNagradu(world, questId) {
  const zh = world.zhiteli;
  if (!zh) return false;
  const key = zh.izRedaktora && Object.keys(zh.izRedaktora).find((k) => idZadaniya(k) === questId);
  /* Задание из файла квеста — награда из него (src/kvesty/dvizhok.js). */
  const n = (key && zh.izRedaktora[key].zadanie && zh.izRedaktora[key].zadanie.nagrada)
    || (world.kvesty && world.kvesty.nagrady && world.kvesty.nagrady[questId]) || null;
  if (!n || !n.vid) return false;
  if (n.vid === 'stihiya' && n.stihiya) grantElement(world, n.stihiya, 'zhitel');
  if (n.vid === 'monety') {
    const k = Math.max(1, n.monety || 1);
    world.coinsLeft = (world.coinsLeft || 0) + k;
    world.events.push({ type: 'coins', delta: k, left: world.coinsLeft });
  }
  if (n.vid === 'klyuch' && n.dver) {
    const at = n.dver[1] * world.w + n.dver[0];
    const stalo = DVERI.get(world.tiles[at]);
    if (stalo !== undefined) {
      world.tiles[at] = stalo;
      world.rebake = true;
      world.events.push({ type: 'dver-otperta', x: (n.dver[0] + 0.5) * T, y: (n.dver[1] + 0.5) * T });
    }
  }
  /* Тот же ключ открывает и двери, которые этаж добавил к заданию (деревня
     помнит путь «громко»: клетка щитка — ключом Сани, src/derevnya/prohody.js). */
  for (const [x, y] of (world.level && world.level.dopDveri && world.level.dopDveri[questId]) || []) {
    const at = y * world.w + x;
    const stalo = DVERI.get(world.tiles[at]);
    if (stalo === undefined) continue;
    world.tiles[at] = stalo;
    world.rebake = true;
    world.events.push({ type: 'dver-otperta', x: (x + 0.5) * T, y: (y + 0.5) * T });
  }
  world.events.push({ type: 'nagrada', quest: questId, vid: n.vid });
  return true;
}
