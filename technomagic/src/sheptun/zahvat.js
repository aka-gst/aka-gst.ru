/*
 * ШЕПТУН: ЗАХВАТ РАЗУМА (этап 7, 27.10; решения Сергея — docs/RESHENIYA-
 * KLASSY-2026-10-27.md: «шептун одалживает чужую волю», захват вместо
 * переодевания, у силы мощность и дальность; разбор — docs/KVESTY-KAK-
 * DELAT.md §5б.2; возврат — docs/RAZBOR-SVOIH-IGR-2026-10-27.md, В.6).
 *
 * Посох у всех: тот же ПУСК (src/mir/igrok.js), без новой кнопки.
 *
 *   ЦЕЛЬ       житель, страж или крыса под прицелом (не дальше SHEPTUN.pricel
 *              от точки прицела), в ДАЛЬНОСТИ и на прямой видимости от героя.
 *              Под прицелом никого (клавиатура и палец держат прицел на
 *              страже) — у шептуна ближний вплотную (SHEPTUN.vplotnuyu).
 *   МОЩНОСТЬ   у цели — трудность (крыса 1, житель 2, страж 3, страж с
 *              оберегом Шептунов 5); у силы — мощность. Трудность больше —
 *              «ВОЛЯ СИЛЬНЕЕ ТВОЕЙ», заряд не тратится.
 *   СИЛА       от звания (src/navyki/zvanie.js), как у вора:
 *                до звания  slabo:  6 с, дальность 4 клетки, мощность 2
 *                           (крыса и житель, стража — нет);
 *                шептун     shepot: 20 с, дальность 8 клеток, мощность 3.
 *              SHEPTUN.bezZvaniya = 'net' — без звания глагола нет.
 *   ЦЕНА       заряд посоха (src/mir/posoh.js, oplatitVypusk — с договором
 *              начала): крыса 10, житель 20, страж 30 из 100.
 *   УПРАВЛЕНИЕ пока захвачен — ходьба ведёт ЕГО тело (его шаг: страж 90,
 *              житель 80, крыса 150 точек/с), прицел — его взгляд. Твоё
 *              тело стоит беззащитным: тронули (сдвинули, ударили, взяли) —
 *              связь рвётся. ПУСК — дело его руками:
 *                страж у ворот двора — открыл ворота (как пропуском);
 *                рядом человек — сказал: стража увёл на шум, жителю
 *                передал слово;
 *                ничего — отпустил. Q (сброс) — отпустил всегда.
 *   СРОК       длительность силы; дальше ДАЛЬНОСТЬ × povodok от своего тела —
 *              связь рвётся; тело упало или умерло — тоже.
 *   ВИНА       дела захваченного видят жители — винят его (src/sheptun/
 *              vina.js); видевший сам захват — героя.
 *   ВОЗВРАТ    отпущенный страж идёт к своей точке маршрута своим путём
 *              (homeStep, src/ii/dozor.js), не сквозь стену и не
 *              телепортом; путь закрыт — стоит и пробует снова через 4,25 с
 *              (Вскрытие 12.0). Житель возвращается на клетку, где его
 *              взяли, — и распорядок продолжает тот же шаг. Крыса — домой.
 *   РОСТ       захват и дело — действие с последствием: «Убеждение».
 *
 * ПОЛОМКИ ДЛЯ ПРОВЕРКИ (tests/sheptun-zahvat.mjs обязан покраснеть):
 *   SHEPTUN.on = false        — глагола нет, ПУСК по стражу — «пусто»;
 *   SHEPTUN.dalnostVkl = false — дальность не проверяется (контроль
 *                               «за пределами дальности — захвата нет»).
 */

import { TILE, TILE_SIZE } from '../level.js';
import { hasSight } from '../mir/telo.js';
import { moveBody } from '../mir/setka.js';
import { emitNoise } from '../mir/zvuk-chasticy.js';
import { oplatitVypusk } from '../mir/posoh.js';
import { vkl } from '../navyki/model.js';
import { dobavit } from '../navyki/rost.js';
import { zvanieGeroya } from '../navyki/zvanie.js';
import { speak } from '../vospriyatie/tolchok.js';
import { callGuard } from '../zhiteli/mir.js';
import { walkCivilian } from '../zhiteli/hodba.js';
import { homeStep } from '../ii/dozor.js';
import { videliZahvat, deyanie, klyuchTela } from './vina.js';
import { slovoSh } from './slova.js';
import { idtiKryse, kormitSobaku, sobakaRyadom } from './zveri.js';

const T = TILE_SIZE;

export const SHEPTUN = {
  on: true,
  dalnostVkl: true,
  bezZvaniya: 'slabo',          /* 'slabo' — слабый глагол до звания; 'net' — без звания нет */
  SILA: {
    slabo: { dlit: 6, dalnost: 4 * T, moshch: 2 },
    shepot: { dlit: 20, dalnost: 8 * T, moshch: 3 },
  },
  povodok: 1.6,                 /* × дальность: дальше от своего тела — связь рвётся */
  trudnost: { krysa: 1, zhitel: 2, strazh: 3, obereg: 5 },
  cena: { krysa: 10, zhitel: 20, strazh: 30 },
  skorost: { krysa: 150, zhitel: 80, strazh: 90 },
  pricel: 1.1 * T,              /* от точки прицела до тела */
  vplotnuyu: 1.5 * T,           /* под прицелом никого — берётся ближний вплотную */
  ryadom: 1.7 * T,              /* «сказать» — до соседа */
  otvlech: 6 * T,               /* увёл стража на столько клеток от поста */
  otkat: 1.2,                   /* с после отпуска */
  trogat: 0.35 * T,             /* тело героя сдвинули дальше — тронули */
  vozvrat: { povtor: 4.25, sdatsya: 120 },
};

/* Сила глагола сейчас: 'shepot', 'slabo' или null. */
export function silaSheptuna(world) {
  if (!SHEPTUN.on || !vkl(world) || !world.player || world.player.bezPosoha) return null;
  if (zvanieGeroya(world) === 'shepot') return 'shepot';
  return SHEPTUN.bezZvaniya === 'net' ? null : 'slabo';
}
export const parametrySheptuna = (sila) => SHEPTUN.SILA[sila] || null;

const zhivo = (b) => Boolean(b && b.alive !== false && !(b.downed > 0));
const pod = (b) => ({ x: b.x, y: b.y });

/* Трудность цели: страж в обереге Шептунов (level.oberegi) — 5. */
function trudnost(world, telo, vid) {
  if (vid === 'strazh') {
    const ob = (world.level && world.level.oberegi) || [];
    const hx = telo.home ? Math.floor(telo.home.x / T) : -1;
    const hy = telo.home ? Math.floor(telo.home.y / T) : -1;
    if (ob.some((o) => o.strazh[0] === hx && o.strazh[1] === hy) && !telo.oberegSnyat) return SHEPTUN.trudnost.obereg;
  }
  return SHEPTUN.trudnost[vid];
}

/* Все, кого можно взять: [{ telo, vid }]. */
function vseTela(world) {
  const out = [];
  for (const e of world.enemies || []) if (zhivo(e)) out.push({ telo: e, vid: 'strazh' });
  for (const c of world.civilians || []) if (zhivo(c) && c.resident) out.push({ telo: c, vid: 'zhitel' });
  for (const z of world.zveri || []) if (zhivo(z) && z.vid === 'krysa') out.push({ telo: z, vid: 'krysa' });
  return out;
}

/* Точка прицела героя: та, что пришла с намерением, или 2 клетки по взгляду. */
function tochkaPricela(world, intent) {
  const p = world.player;
  if (intent && intent.aimPoint) return intent.aimPoint;
  const a = intent && intent.aimAngle !== null && intent.aimAngle !== undefined ? intent.aimAngle : (p.angle || 0);
  return { x: p.x + Math.cos(a) * 2 * T, y: p.y + Math.sin(a) * 2 * T, uglom: a };
}

/* Цель под прицелом (ближняя к точке прицела) или null — без проверки дальности. */
export function celPodPricelom(world, intent) {
  const p = world.player;
  const t = tochkaPricela(world, intent);
  let best = null;
  for (const c of vseTela(world)) {
    let d;
    if (t.uglom !== undefined) {
      const a = Math.atan2(c.telo.y - p.y, c.telo.x - p.x);
      const da = Math.abs(Math.atan2(Math.sin(a - t.uglom), Math.cos(a - t.uglom)));
      if (da > 0.35) continue;
      d = Math.hypot(c.telo.x - p.x, c.telo.y - p.y);
    } else {
      d = Math.hypot(c.telo.x - t.x, c.telo.y - t.y);
      if (d > SHEPTUN.pricel) continue;
    }
    if (!best || d < best.d) best = { ...c, d };
  }
  if (best) return best;
  /* Клавиатура и палец прицел держат на страже (src/aim.js): крысу и жителя
     под боком шептун берёт без прицела — ближнего вплотную. До звания —
     только прицелом: ПУСК с пустой рукой рядом с жителем у новичка остаётся
     «пусто», а не внезапным чужим телом. */
  if (zvanieGeroya(world) !== 'shepot') return null;
  for (const c of vseTela(world)) {
    const d = Math.hypot(c.telo.x - p.x, c.telo.y - p.y);
    if (d <= SHEPTUN.vplotnuyu && (!best || d < best.d)) best = { ...c, d };
  }
  return best;
}

/* Можно ли взять цель силой sila: { ok, pochemu }. */
export function mozhnoVzyat(world, cel, sila) {
  const P = parametrySheptuna(sila);
  const p = world.player;
  if (!P) return { ok: false, pochemu: 'net' };
  const d = Math.hypot(cel.telo.x - p.x, cel.telo.y - p.y);
  if (SHEPTUN.dalnostVkl && d > P.dalnost) return { ok: false, pochemu: 'daleko', d };
  if (!hasSight(world, p.x, p.y, cel.telo.x, cel.telo.y)) return { ok: false, pochemu: 'ne-vidno', d };
  if (trudnost(world, cel.telo, cel.vid) > P.moshch) return { ok: false, pochemu: 'silnee', d };
  return { ok: true, d };
}

/*
 * ПУСК с пустой очередью (src/mir/igrok.js): true — шептун распорядился
 * нажатием (захват, отказ, прикорм). Вор раньше шептуна, пока звание не
 * «шептун»: у источника — его глагол.
 */
export function sheptunPusk(world, intent, vorEstChto) {
  const sila = silaSheptuna(world);
  if (!sila || world.zahvat) return false;
  if (vorEstChto && zvanieGeroya(world) !== 'shepot') return false;
  const p = world.player;
  /* Собака рядом и ещё не твоя — прикормить (src/sheptun/zveri.js). */
  const sob = sobakaRyadom(world);
  if (sob) { kormitSobaku(world, sob); p.cooldown = 0.3; return true; }
  const cel = celPodPricelom(world, intent);
  if (!cel) return false;
  const m = mozhnoVzyat(world, cel, sila);
  p.cooldown = 0.3;
  if (!m.ok) {
    world.events.push({ type: 'zahvat-otkaz', pochemu: m.pochemu, vid: cel.vid, d: m.d, x: cel.telo.x, y: cel.telo.y });
    return true;
  }
  if (!oplatitVypusk(world, SHEPTUN.cena[cel.vid])) return true;
  nachat(world, cel, sila);
  return true;
}

function nachat(world, cel, sila) {
  const P = parametrySheptuna(sila);
  const p = world.player;
  const telo = cel.telo;
  const videli = videliZahvat(world, telo);
  world.zahvat = {
    sosud: telo, vid: cel.vid, sila, t: P.dlit, dlit: P.dlit, nachalo: world.time,
    otKletka: [Math.floor(telo.x / T), Math.floor(telo.y / T)],
    geroy: pod(p), poz: pod(telo), videli, del: 0,
  };
  telo.zahvachen = true;
  telo.vx = 0;
  telo.vy = 0;
  if (cel.vid === 'strazh') { telo.state = 'idle'; telo.heard = null; telo.task = null; }
  /* Шёпот беззвучен: шум мира пугает жителей ближе 5 клеток (src/operation.js,
     fleeCivilians), а шептун берёт волю тихо — выдаёт его только взгляд. */
  world.events.push({
    type: 'zahvat', vid: cel.vid, kto: klyuchTela(telo, cel.vid), sila, dlit: P.dlit,
    d: Math.round(Math.hypot(telo.x - p.x, telo.y - p.y) / T * 10) / 10, videli: videli.length, x: telo.x, y: telo.y,
  });
  dobavit(world, 'ubezhdenie');
}

/* Отпустить: тело возвращается к своему (возврат — vozvratShag). */
export function otpustit(world, pochemu) {
  const z = world.zahvat;
  if (!z) return null;
  world.zahvat = null;
  const telo = z.sosud;
  telo.zahvachen = false;
  telo.vx = 0;
  telo.vy = 0;
  if (!world.sheptunVozvrat) world.sheptunVozvrat = [];
  const zhiv = zhivo(telo);
  if (z.vid === 'strazh' && zhiv) {
    telo.state = 'idle';
    telo.heard = null;
    telo.homeField = null;
    telo.patrolWalk = true;
    speak(world, telo, slovoSh('rech.otpushchen.strazh'), 'guard', 'zahvat');
  } else if (z.vid === 'zhitel' && zhiv) {
    telo.vozvrat = { kletka: z.otKletka };
    speak(world, telo, slovoSh('rech.otpushchen.zhitel'), 'resident', 'zahvat');
  } else if (z.vid === 'krysa' && zhiv) {
    telo.domoy = true;
  }
  if (zhiv) world.sheptunVozvrat.push({ sosud: telo, vid: z.vid, t0: world.time, zhdat: 0, popytok: 0, ot: pod(telo) });
  const e = { type: 'zahvat-konec', pochemu, vid: z.vid, kto: klyuchTela(telo, z.vid), sek: Math.round((world.time - z.nachalo) * 100) / 100, del: z.del, x: telo.x, y: telo.y };
  world.events.push(e);
  world.player.cooldown = Math.max(world.player.cooldown || 0, SHEPTUN.otkat);
  return e;
}

const kletkaTela = (b) => [Math.floor(b.x / T), Math.floor(b.y / T)];

/* Дело руками захваченного по ПУСК. */
function delo(world, z, intent) {
  const telo = z.sosud;
  const [cx, cy] = kletkaTela(telo);
  const v = world.level && world.level.zamki && world.level.zamki.vorota;
  if (z.vid === 'strazh' && v && world.zamki && !world.zamki.vorota && v.pered.some(([x, y]) => x === cx && y === cy)) {
    world.zamki.vorota = true;
    for (const [x, y] of v.kletki) {
      const at = y * world.w + x;
      if (world.tiles[at] === TILE.WOOD || world.tiles[at] === TILE.METAL) world.tiles[at] = TILE.FLOOR;
    }
    world.rebake = true;
    /* Створки скрипят: на шум оборачиваются (дальше — глазами). */
    emitNoise(world, telo.x, telo.y, 5 * T, 'vorota');
    world.events.push({ type: 'zamok', cep: 'vorota', kak: 'zahvat', gromko: false, x: telo.x, y: telo.y });
    zasschitatDelo(world, z, 'vorota');
    return;
  }
  /* Рядом человек — сказать. */
  const b = z.vid === 'krysa' ? null : sosedTela(world, telo);
  if (b) {
    if (world.enemies.includes(b)) {
      speak(world, telo, slovoSh('rech.otvlech'), z.vid === 'strazh' ? 'guard' : 'resident', 'zahvat');
      const a = intent && intent.aimPoint ? Math.atan2(intent.aimPoint.y - b.y, intent.aimPoint.x - b.x) : (telo.angle || 0);
      const kuda = { x: b.x + Math.cos(a) * SHEPTUN.otvlech, y: b.y + Math.sin(a) * SHEPTUN.otvlech };
      callGuard(world, b, kuda, 'zahvat');
      world.events.push({ type: 'skazal', chto: 'otvlech', ot: klyuchTela(telo, z.vid), komu: klyuchTela(b, 'strazh'), x: telo.x, y: telo.y });
      zasschitatDelo(world, z, 'otvlek');
    } else {
      speak(world, telo, slovoSh('rech.peredat'), z.vid === 'strazh' ? 'guard' : 'resident', 'zahvat');
      world.events.push({ type: 'skazal', chto: 'peredat', ot: klyuchTela(telo, z.vid), komu: b.resident.id, kto: b.resident.id, x: telo.x, y: telo.y });
      zasschitatDelo(world, z, 'skazal');
    }
    return;
  }
  otpustit(world, 'sam');
}

/* Ближний человек к телу (в шаге «сказать») или null. */
function sosedTela(world, telo) {
  let best = null;
  const lyudi = [...(world.enemies || []), ...(world.civilians || []).filter((c) => c.resident)];
  for (const b of lyudi) {
    if (b === telo || !zhivo(b)) continue;
    const d = Math.hypot(b.x - telo.x, b.y - telo.y);
    if (d <= SHEPTUN.ryadom && (!best || d < best.d)) best = { b, d };
  }
  return best ? best.b : null;
}

function zasschitatDelo(world, z, chto) {
  z.del += 1;
  deyanie(world, z, chto);
  dobavit(world, 'ubezhdenie');
}

/* Тело героя тронули: сдвинули, сбили, посадили. */
function teloTronuli(world, z) {
  const p = world.player;
  if (!p.alive || world.state !== 'play') return 'geroy';
  if (Math.hypot(p.x - z.geroy.x, p.y - z.geroy.y) > SHEPTUN.trogat) return 'telo-geroya';
  if ((p.stagger || 0) > 0 || (p.stun || 0) > 0) return 'telo-geroya';
  return null;
}

const IDLE = { moveX: 0, moveY: 0, aimAngle: null, aimPoint: null, attack: false, charge: null, dump: false };

/*
 * Шаг мира — В НАЧАЛЕ кадра (src/mir/shag.js): ведёт захваченное тело
 * намерением человека и отдаёт намерение для тела героя (пока захвачен —
 * пустое: тело стоит). Нет захвата — намерение как было.
 */
export function shagZahvata(world, dt, intent) {
  vozvratShag(world, dt);
  const z = world.zahvat;
  if (!z) return intent;
  const telo = z.sosud;
  const P = parametrySheptuna(z.sila);
  const p = world.player;
  let pochemu = teloTronuli(world, z);
  if (!pochemu && !zhivo(telo)) pochemu = 'telo';
  if (!pochemu && Math.hypot(telo.x - p.x, telo.y - p.y) > P.dalnost * SHEPTUN.povodok) pochemu = 'povodok';
  if (!pochemu && z.t <= 0) pochemu = 'srok';
  if (!pochemu && intent && intent.dump) pochemu = 'sam';
  if (pochemu) {
    otpustit(world, pochemu);
    return { ...(intent || {}), ...IDLE };
  }
  z.t -= dt;
  const mx = intent ? intent.moveX || 0 : 0;
  const my = intent ? intent.moveY || 0 : 0;
  const len = Math.hypot(mx, my);
  const v = SHEPTUN.skorost[z.vid];
  telo.vx = len > 0.001 ? (mx / Math.max(1, len)) * v : 0;
  telo.vy = len > 0.001 ? (my / Math.max(1, len)) * v : 0;
  if (z.vid === 'krysa') idtiKryse(world, telo, telo.vx * dt, telo.vy * dt);
  else moveBody(world, telo, telo.vx * dt, telo.vy * dt);
  if (len > 0.1) telo.angle = Math.atan2(telo.vy, telo.vx);
  else if (intent && intent.aimAngle !== null && intent.aimAngle !== undefined && intent.aimPoint) telo.angle = Math.atan2(intent.aimPoint.y - telo.y, intent.aimPoint.x - telo.x);
  z.poz = pod(telo);
  if (intent && intent.attack && (p.cooldown || 0) <= 0) {
    p.cooldown = 0.3;
    delo(world, z, intent);
  }
  return { ...(intent || {}), ...IDLE };
}

/* Конец кадра (src/mir/shag.js): захваченное стоит там, куда его привёл
   человек, — что бы ни решили о нём в кадре другие (бегство, толчок). */
export function zakrepitZahvat(world) {
  const z = world.zahvat;
  if (!z || !zhivo(z.sosud)) return;
  z.sosud.x = z.poz.x;
  z.sosud.y = z.poz.y;
}

/*
 * Возврат отпущенных. Страж: путь к своей точке (homeStep) есть — его ИИ
 * идёт сам; нет — стоит, через SHEPTUN.vozvrat.povtor с пробует снова.
 * Житель — на клетку, где взяли. Дошёл — событие zahvat-vernulsya.
 */
function vozvratShag(world, dt) {
  const spisok = world.sheptunVozvrat;
  if (!spisok || !spisok.length) return;
  for (let i = spisok.length - 1; i >= 0; i -= 1) {
    const r = spisok[i];
    const b = r.sosud;
    let doshyol = false;
    if (!zhivo(b) || b.zahvachen) { spisok.splice(i, 1); continue; }
    if (r.vid === 'strazh') {
      const home = b.home || b.post;
      if (Math.hypot(home.x - b.x, home.y - b.y) <= 6) doshyol = true;
      else if (b.state === 'idle' || b.state === 'alert') {
        if (!homeStep(world, b) && Math.hypot(home.x - b.x, home.y - b.y) > 1.5 * T) {
          r.zhdat += dt;
          if (r.zhdat >= SHEPTUN.vozvrat.povtor) {
            r.zhdat = 0;
            r.popytok += 1;
            b.homeField = null;
            b.patrolWalk = true;
            world.events.push({ type: 'zahvat-zhdyot', vid: r.vid, popytok: r.popytok, x: b.x, y: b.y });
          }
        } else r.zhdat = 0;
      }
    } else if (r.vid === 'zhitel') {
      if (!b.vozvrat || walkCivilian(world, b, b.vozvrat.kletka, dt)) { b.vozvrat = null; doshyol = true; }
    } else if (r.vid === 'krysa') {
      if (!b.domoy) doshyol = true;
    }
    if (doshyol) {
      world.events.push({ type: 'zahvat-vernulsya', vid: r.vid, sek: Math.round((world.time - r.t0) * 100) / 100, popytok: r.popytok, x: b.x, y: b.y });
      spisok.splice(i, 1);
    } else if (world.time - r.t0 > SHEPTUN.vozvrat.sdatsya) {
      if (b.vozvrat) b.vozvrat = null;
      world.events.push({ type: 'zahvat-ne-vernulsya', vid: r.vid, x: b.x, y: b.y });
      spisok.splice(i, 1);
    }
  }
}

/* Есть ли кого взять этой силой прямо сейчас (для подсказки механики). */
export function estKogoVzyat(world) {
  const sila = silaSheptuna(world);
  if (!sila || world.zahvat) return false;
  return vseTela(world).some((c) => mozhnoVzyat(world, c, sila).ok);
}

/* Для экрана: что сделает ПУСК шептуна сейчас — { chto, imya } или null. */
export function chtoSdelaetSheptun(world, intent) {
  const z = world.zahvat;
  if (z) {
    const [cx, cy] = kletkaTela(z.sosud);
    const v = world.level && world.level.zamki && world.level.zamki.vorota;
    if (z.vid === 'strazh' && v && world.zamki && !world.zamki.vorota && v.pered.some(([x, y]) => x === cx && y === cy)) return { chto: 'vorota' };
    if (z.vid !== 'krysa' && sosedTela(world, z.sosud)) return { chto: 'skazat', t: z.t };
    return { chto: 'telo', t: z.t, vid: z.vid };
  }
  const sila = silaSheptuna(world);
  if (!sila) return null;
  if (sobakaRyadom(world)) return { chto: 'kormit' };
  const cel = celPodPricelom(world, intent);
  if (!cel || !mozhnoVzyat(world, cel, sila).ok) return null;
  return { chto: 'zahvat', vid: cel.vid, telo: cel.telo };
}
