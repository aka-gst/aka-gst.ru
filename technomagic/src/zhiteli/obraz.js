/*
 * ОБРАЗ ИГРОКА У ЖИТЕЛЕЙ (26.10, поручение Сергея через Рта; разбор —
 * ~/Documents/Референсы/idei-sergeya-2026-10-26/RAZBOR.md: «у жителя хранится
 * не игрок, а его образ — по слухам и прошлым поступкам; образ отстаёт»).
 *
 * У каждого жителя деревни v2 — не правда об игроке, а ОБРАЗ: несколько
 * черт с силой, временем и источником.
 *
 *   vor        вор: видели в закрытом месте или в чужом помещении (контора),
 *              видели, как брал чужое (находка);
 *   magOgnya   маг огня: видели, как колдовал огнём;
 *   smelyy     смелый: видели, как бил или валил стража;
 *   pomogal    помогал: видели, как тушил, донёс ведро, сделал дело жителя.
 *
 * Откуда черта берётся:
 *   videl  поступок на глазах (не дальше VIDIT клеток, на виду) — сразу,
 *          сила 1;
 *   slukh  от другого жителя при встрече (ближе VSTRECHA клеток, на виду
 *          друг у друга): передаётся самая свежая черта, которой у
 *          слушателя нет или она старее, с шансом SHANS (детерминированно —
 *          хеш от зерна, а не Math.random), сила × OSLABEVAET за пересказ.
 *          Время черты — время поступка, а не пересказа: «мы живём в
 *          прошлом», и пересказ не делает старое новым.
 *
 * Образ — не правда. Правда (что игрок сделал на самом деле) хранится
 * отдельно (world.obraz.pravda) — для счёта и проверок, жители её не
 * читают. Вор в образе бывает и у того, кто ничего не брал: увидели во
 * дворе подстанции — значит, вор.
 *
 * Что образ делает — ПОВЕДЕНИЕМ, когда герой подошёл (ближе POVEDENIE
 * клеток, на виду), по самой сильной черте:
 *   vor       отходит, гонит словом; видел сам и уверен — зовёт стражу;
 *   magOgnya  отходит подальше («огненный»);
 *   smelyy    уважительно предупреждает;
 *   pomogal   даёт подсказку.
 * Окна характеристик нет: игрок узнаёт, каким его видят, из этого.
 *
 * СТОЛКНОВЕНИЕ С НАСТОЯЩИМ: житель своими глазами видит поступок,
 * обратный черте образа (тот, кого считали вором, тушит), — удивляется
 * (событие + пузырь), и старая черта слабеет (× STOLKNOVENIE).
 *
 * Реплики — короткие текстовые пузыри, без голоса; все они в списке на
 * озвучку docs/OZVUCHIT-OBRAZ.md (tests/obraz-igroka.mjs сверяет список).
 *
 * Только на этаже с level.obrazIgroka (деревня v2).
 * Поломки для проверки: OBRAZ.on = false — образа нет вовсе;
 * OBRAZ.slukhi = false — слух не идёт (дальний не узнаёт никогда).
 */

import { TILE, TILE_SIZE, blocksMove } from '../level.js';
import { GROUND } from '../field.js';
import { hasSight } from '../world.js';
import { speak, inClosed } from '../vospriyatie/tolchok.js';
import { callGuard } from './mir.js';

export const OBRAZ = { on: true, slukhi: true };

export const CHISLA_OBRAZA = {
  VIDIT: 9,          /* клеток: дальше поступок не видно */
  VSTRECHA: 2.5,     /* клеток: ближе — встретились и говорят */
  SHANS: 0.7,        /* доля встреч, на которых слух передан */
  OSLABEVAET: 0.75,  /* сила черты за один пересказ */
  POROG: 0.35,       /* слабее — житель черту не помнит в поведении */
  PARA_KD: 8,        /* с: одна пара пересказывает не чаще */
  POVEDENIE: 3.5,    /* клеток: ближе — житель ведёт себя с образом */
  POVEDENIE_KD: 10,  /* с: пузырь одного жителя не чаще */
  STRAZHA_KD: 30,    /* с: стражу на «вора» зовёт не чаще */
  STRAZHA_SILA: 0.8, /* зовёт стражу, только если видел сам и уверен */
  STOLKNOVENIE: 0.3, /* во сколько раз слабеет черта, опровергнутая глазами */
  OTKHOD: 1.6,       /* с: сколько отходит от героя */
  ZERNO: 26102026,
};
const K = CHISLA_OBRAZA;

/* Какая черта опровергает какую. */
export const PROTIV = { pomogal: 'vor', vor: 'pomogal', magOgnya: null, smelyy: null };
/* Порядок, в котором черта решает поведение. */
const PORYADOK = ['vor', 'magOgnya', 'smelyy', 'pomogal'];

/* Пузыри. Каждый — в docs/OZVUCHIT-OBRAZ.md. */
export const SLOVA_OBRAZA = {
  vor: [
    'не куришь? Нет? Ну хоть что-то в тебе хорошее есть!', // фраза Сергея, выбрана им 27.10
    'Ты с ним разговариваешь, а он тебя ест', // фраза Сергея, выбрана им 27.10
    'Не подходи. Ложки я пересчитала ещё вчера, на всякий случай',
  ],
  'vor-strazha': ['Стража! Тот самый, про которого шепчутся, опять тут'],
  magOgnya: [
    'Сено у меня сухое, вы бы мимо проходили, огненный',
    'Это была месть, но я не понял за что', // фраза Сергея, выбрана им 27.10
  ],
  smelyy: [
    'дураки в наших широтах вызревают отборные', // фраза Сергея, выбрана им 27.10
  ],
  pomogal: [
    'Вы же тот, кто помогает. Часовой во дворе уходит расписываться',
    'Говорят, вы тушили. Сток из пруда ведёт прямо во двор',
  ],
  'stolknovenie-vor': ['Погодите. Мне говорили, что вы вор. А вы тушите'],
  'stolknovenie-pomogal': ['Мне говорили, вы помогаете. А вы вон что творите'],
};

export const vseSlovaObraza = () => Object.values(SLOVA_OBRAZA).flat();

/* Детерминированный «случай»: хеш строки в [0, 1). */
function sluchay(stroka) {
  let h = 2166136261;
  for (let i = 0; i < stroka.length; i += 1) { h ^= stroka.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
}

const idOf = (civ) => civ.resident.id;

export function sozdatObraz(world) {
  world.obraz = {
    zh: {},
    pravda: {},
    pary: {},
    n: 0,
    zerno: (world.level && world.level.obrazZerno) || K.ZERNO,
    schet: { vstrech: 0, slukhov: 0, reakciy: 0, poObrazu: 0, stolknoveniy: 0 },
    zhdat: 0,
    proshloeVPolnom: false,
  };
}

/* Образ жителя (запись), создаётся по запросу. */
export function obrazZhitelya(world, id) {
  const o = world.obraz;
  if (!o.zh[id]) o.zh[id] = {};
  return o.zh[id];
}

const zhivoy = (c) => c && c.alive && !(c.downed > 0) && c.resident;
const zhiteli = (world) => world.civilians.filter(zhivoy);

/* Житель узнал черту. Своими глазами против сильной обратной черты —
   столкновение. */
export function uznat(world, civ, cherta, ist, sila, t, ot = null, put = 0) {
  const img = obrazZhitelya(world, idOf(civ));
  const protiv = PROTIV[cherta];
  if (ist === 'videl' && protiv && img[protiv] && img[protiv].sila >= K.POROG) {
    img[protiv].sila *= K.STOLKNOVENIE;
    world.obraz.schet.stolknoveniy += 1;
    world.events.push({ type: 'obraz', chto: 'stolknovenie', id: idOf(civ), cherta: protiv, novaya: cherta, x: civ.x, y: civ.y });
    const slova = SLOVA_OBRAZA[`stolknovenie-${protiv}`];
    if (slova) speak(world, civ, slova[0], 'resident', 'obraz');
    civ.obrazKd = world.time + K.POVEDENIE_KD;
  }
  const byla = img[cherta];
  /* То же своими глазами снова (стоит во дворе, колдует опять) — тихо
     освежить, без нового события. */
  if (byla && byla.ist === 'videl' && ist === 'videl' && t - byla.t < 5) { byla.t = t; byla.sila = Math.max(byla.sila, sila); return false; }
  if (byla && byla.t > t + 1e-6 && byla.sila >= sila) return false;
  if (byla && byla.ist === 'videl' && ist === 'slukh' && byla.t >= t) return false;
  img[cherta] = { sila: Math.max(sila, byla && byla.t >= t ? byla.sila : 0), t, ist, ot, put };
  world.events.push({ type: 'obraz', chto: ist === 'videl' ? 'uvidel' : 'slukh', id: idOf(civ), cherta, ot, x: civ.x, y: civ.y });
  return true;
}

/* Поступок героя в точке (x, y): кто из жителей видел — знает сразу. */
function postupok(world, cherta, pravda = true) {
  const p = world.player;
  if (pravda) world.obraz.pravda[cherta] = true;
  for (const civ of zhiteli(world)) {
    /* Подозрение (не поступок, а «был не там») не перебивает того, что
       житель знает о герое хорошего: помогавший в конторе — не вор. */
    const img = world.obraz.zh[idOf(civ)];
    if (!pravda && PROTIV[cherta] && img && img[PROTIV[cherta]] && img[PROTIV[cherta]].sila >= K.POROG) continue;
    if (Math.hypot(civ.x - p.x, civ.y - p.y) > K.VIDIT * TILE_SIZE) continue;
    if (!hasSight(world, civ.x, civ.y, p.x, p.y)) continue;
    uznat(world, civ, cherta, 'videl', 1, world.time);
  }
}

/* Поступки этого кадра — по событиям мира. */
function postupkiKadra(world) {
  const ev = world.events;
  const o = world.obraz;
  for (const e of ev) {
    if (e.type === 'daemon' && (e.elements || []).includes('water')) o.vodaT = world.time;
  }
  for (const e of ev) {
    if (e.type === 'daemon' && (e.elements || []).includes('fire')) postupok(world, 'magOgnya');
    /* Огонь залит водой героя (выпустил воду не дольше 1,5 с назад — снаряд
       летит) или ведром из рук. */
    if (e.type === 'doused' && e.fire > 0 && o.vodaT !== undefined && world.time - o.vodaT <= 1.5) postupok(world, 'pomogal');
    if (e.type === 'nosha' && e.what === 'vylil') postupok(world, 'pomogal');
    if (e.type === 'quest' && e.state === 'sdelano') postupok(world, 'pomogal');
    if ((e.type === 'staff' && e.hit === 'guard') || (e.type === 'kill' && e.by === 'player')) postupok(world, 'smelyy');
    if (e.type === 'nahodka') postupok(world, 'vor');
  }
}

/* Встречи жителей: слух. */
function slukhi(world) {
  if (!OBRAZ.slukhi) return;
  const o = world.obraz;
  const zh = zhiteli(world);
  for (let i = 0; i < zh.length; i += 1) {
    for (let j = i + 1; j < zh.length; j += 1) {
      const a = zh[i];
      const b = zh[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) > K.VSTRECHA * TILE_SIZE) continue;
      const kl = `${idOf(a)}|${idOf(b)}`;
      if (o.pary[kl] !== undefined && world.time - o.pary[kl] < K.PARA_KD) continue;
      if (!hasSight(world, a.x, a.y, b.x, b.y)) continue;
      o.pary[kl] = world.time;
      o.schet.vstrech += 1;
      peredat(world, a, b);
      peredat(world, b, a);
    }
  }
}

function peredat(world, ot, k) {
  const o = world.obraz;
  const iz = o.zh[idOf(ot)];
  if (!iz) return;
  const v = obrazZhitelya(world, idOf(k));
  const svezhaya = Object.entries(iz)
    .filter(([c, z]) => z.sila >= K.POROG && (!v[c] || v[c].t < z.t - 1e-6))
    .sort((x, y) => y[1].t - x[1].t)[0];
  o.n += 1;
  if (!svezhaya) return;
  if (sluchay(`${o.zerno}|${idOf(ot)}|${idOf(k)}|${o.n}`) >= K.SHANS) return;
  const [cherta, z] = svezhaya;
  if (uznat(world, k, cherta, 'slukh', z.sila * K.OSLABEVAET, z.t, idOf(ot), z.put + 1)) o.schet.slukhov += 1;
}

/* Видели в закрытом месте или в чужом помещении (level.obrazChuzhoe —
   под крышей, на полу дома) — «вор» в образе, хотя правды в этом нет:
   посторонний в конторе — значит, пришёл красть. */
function vZakrytom(world) {
  const p = world.player;
  if (!p.alive) return;
  const tx = Math.floor(p.x / TILE_SIZE);
  const ty = Math.floor(p.y / TILE_SIZE);
  const vChuzhom = (world.level.obrazChuzhoe || []).some(([x0, y0, x1, y1]) => tx >= x0 && tx <= x1 && ty >= y0 && ty <= y1)
    && world.tiles[ty * world.w + tx] === TILE.FLOOR;
  if (!vChuzhom && !inClosed(world, p.x, p.y)) return;
  postupok(world, 'vor', false);
}

/* Сильнейшая черта жителя, по которой он себя ведёт. */
export function glavnayaCherta(world, id) {
  const img = world.obraz && world.obraz.zh[id];
  if (!img) return null;
  for (const c of PORYADOK) if (img[c] && img[c].sila >= K.POROG) return c;
  return null;
}

function zanyat(world, civ) {
  if (civ.witness && (civ.witness.state === 'run' || civ.witness.state === 'talk')) return true;
  if (civ.errand) return true;
  if (civ.reakciya && civ.reakciya.faza === 'trevoga') return true;
  return Boolean(world.zhiteli && world.zhiteli.talk && world.zhiteli.talk.with === idOf(civ));
}

/* Житель ведёт себя с образом, если герой рядом. */
function povedenie(world) {
  const p = world.player;
  if (!p.alive) return;
  const o = world.obraz;
  for (const civ of zhiteli(world)) {
    if (zanyat(world, civ)) continue;
    if (Math.hypot(civ.x - p.x, civ.y - p.y) > K.POVEDENIE * TILE_SIZE) continue;
    if (!hasSight(world, civ.x, civ.y, p.x, p.y)) continue;
    const cherta = glavnayaCherta(world, idOf(civ));
    if (!cherta) continue;
    const z = o.zh[idOf(civ)][cherta];
    if (cherta === 'vor' || cherta === 'magOgnya') civ.obrazOtkhod = world.time + K.OTKHOD;
    if ((civ.obrazKd || 0) > world.time) continue;
    civ.obrazKd = world.time + K.POVEDENIE_KD;
    let slova = SLOVA_OBRAZA[cherta];
    let strazha = false;
    if (cherta === 'vor' && z.ist === 'videl' && z.sila >= K.STRAZHA_SILA && !((civ.obrazStrazha || -1e9) > world.time - K.STRAZHA_KD)) {
      const g = blizhayshiyStrazh(world, civ);
      if (g) {
        civ.obrazStrazha = world.time;
        callGuard(world, g, { x: p.x, y: p.y }, 'obraz');
        slova = SLOVA_OBRAZA['vor-strazha'];
        strazha = true;
      }
    }
    const tekst = slova[o.schet.reakciy % slova.length];
    speak(world, civ, tekst, 'resident', 'obraz');
    o.schet.reakciy += 1;
    const pravda = Boolean(o.pravda[cherta]);
    if (!pravda) o.schet.poObrazu += 1;
    world.events.push({ type: 'obraz', chto: 'povedenie', id: idOf(civ), cherta, pravda, strazha, tekst, x: civ.x, y: civ.y });
  }
}

function blizhayshiyStrazh(world, civ) {
  let best = null;
  for (const g of world.enemies) {
    if (!g.alive || g.downed > 0 || g.state === 'chase') continue;
    const d = Math.hypot(g.x - civ.x, g.y - civ.y);
    if (d <= 16 * TILE_SIZE && (!best || d < best.d)) best = { g, d };
  }
  return best ? best.g : null;
}

/* Отходит от героя (вор, огненный) — каждый кадр, пока не истекло. */
function otkhod(world, dt) {
  const p = world.player;
  for (const civ of zhiteli(world)) {
    if (!((civ.obrazOtkhod || 0) > world.time) || zanyat(world, civ)) continue;
    const dx = civ.x - p.x;
    const dy = civ.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > K.POVEDENIE * TILE_SIZE) { civ.vx = 0; civ.vy = 0; continue; }
    const v = 70;
    const nx = civ.x + (dx / d) * v * dt;
    const ny = civ.y + (dy / d) * v * dt;
    const mozhno = (x, y) => {
      const tx = Math.floor(x / TILE_SIZE);
      const ty = Math.floor(y / TILE_SIZE);
      if (tx < 0 || ty < 0 || tx >= world.w || ty >= world.h) return false;
      const at = ty * world.w + tx;
      return !blocksMove(world.tiles[at]) && world.ground[at] !== GROUND.FIRE;
    };
    if (mozhno(nx, civ.y)) civ.x = nx;
    if (mozhno(civ.x, ny)) civ.y = ny;
    civ.vx = (dx / d) * v;
    civ.vy = (dy / d) * v;
    civ.angle = Math.atan2(-dy, -dx);
  }
}

/* Шаг мира (src/mir/shag.js, после реакций, до распорядка). */
export function shagObraza(world, dt) {
  if (!OBRAZ.on || !world.level || !world.level.obrazIgroka || dt <= 0 || !world.zhiteli) return;
  if (!world.obraz) sozdatObraz(world);
  postupkiKadra(world);
  otkhod(world, dt);
  const o = world.obraz;
  o.zhdat -= dt;
  if (o.zhdat > 0) return;
  o.zhdat = 0.25;
  vZakrytom(world);
  slukhi(world);
  povedenie(world);
}

/* Для распорядка (src/rasporyadok.js): отходит от героя — не до дел. */
export const otkhodit = (world, civ) => Boolean(civ && (civ.obrazOtkhod || 0) > world.time);
