/*
 * ТЕХНОМАГИЯ — мир, часть: vysota (шаг 1 вертикали, 06.10).
 *
 * ТЗ — docs/VERTIKAL-KRYUK-RAZRUSHENIE.md, раздел 1, слова Сергея: «по
 * пробелу карабкаться на объекты, залезть на бочку, подставить бочку,
 * залезть на крышу, по крыше тихо простелсить присев мимо охраны,
 * спуститься с другой стороны и пролезть в окно».
 *
 * Мир остаётся сеткой в один слой. Высота — не второй этаж клеток, а
 * ступень опоры у клетки (supportHeight, src/level/plitki.js: 0 пол,
 * 1 бочка/стол, 2 крыша) и ступень, на которой стоит тело
 * (`player.level`). Враги и жители всегда на ступени 0.
 *
 *   пробел   — залезть на соседнюю клетку на ступень выше (0→1, 1→2),
 *              VYSOTA.climbTime, тихо, руки на край и подтянуться; на
 *              бегу — только по ходу движения. Некуда, а герой бежит —
 *              прыжок дугой вперёд (VYSOTA.jumpAir): скорость
 *              сохраняется, в воздухе пол не жжёт и не мочит — клетку
 *              огня или лужу перепрыгнуть; стоя — прыжок на месте (вид).
 *              Срабатывает в кадр нажатия (отзыв 06.10, часть 7:
 *              «прыжок плохо работает»);
 *   шаг с края — спуск: на ступень ниже тихо, с крыши на пол — падение:
 *              шум FALL_NOISE (слышат стражи) и LAND_TIME на ногах.
 *              КРАЙ ДЕРЖИТ (12.10, отзыв часть 11: «падать неприятно с
 *              узких этих»): стоя на ступени ≥ 1, за край уходишь, только
 *              если ввод уводит наружу (больше 30° от края) дольше
 *              VYSOTA.kraiDerzhit подряд; короче — скользишь вдоль края,
 *              составляющая наружу гасится. Прыжок, оглушение — как было;
 *   C        — присесть/встать: вдвое медленнее, шаги тише, с крыши не
 *              шагнёшь (край держит), силуэт ниже (vysota-vzglyad.js);
 *   окно     — присев и упёршись: пролезть за CRAWL_TIME, тихо; стоя с
 *              разбега — выбить: клетка становится полом, звон на этаж;
 *   бочка    — упёрся и держишь PUSH_TIME — едет на клетку дальше, если
 *              там чистый пол. Придвинутая к крыше — ступень.
 *
 * Всё это — только на этаже с флагом `vertikal` (world.vertikal). На
 * принятых этажах («Башня», кампания) бочка и стол держат тело, как
 * держали, и бочку не катают: катнуть бочку из прохода «Башни» значило
 * бы обойти её загадку. Пробел там — прыжок на месте и больше ничего.
 *
 * ПОЛОМКИ ДЛЯ ПРОВЕРКИ (tests/vertikal.mjs обязан покраснеть от каждой):
 *   VYSOTA.on = false      — мир плоский: крыша — глухой блок, как стена;
 *   VYSOTA.maxStep = 2     — с пола сразу на крышу, бочка не нужна;
 *   VYSOTA.lookUp = false  — стоящий внизу видит крышу над головой;
 *   VYSOTA.fallFrom = 1    — сход с бочки шумит, как падение;
 *   VYSOTA.fallNoise=false — падение с крыши беззвучно;
 *   VYSOTA.crawl = false   — в окно не пролезть;
 *   VYSOTA.runJump = false — прыжок с разбега — снова на месте (прыжок
 *                            через огонь в tests/pryzhok.mjs краснеет);
 *   VYSOTA.kraiDerzhit = 0 — край не держит: шаг с края, как до 12.10
 *                            (tests/krai.mjs краснеет).
 */

import { peremestit } from '../khimiya-mir.js';
import { TILE, TILE_SIZE, supportHeight, blocksMove } from '../level.js';
import { BODY, PLAYER_SPEED } from './konstanty.js';
import { tileAt } from './setka.js';
import { emitNoise } from './zvuk-chasticy.js';
/* Магический полёт (этап 5, 27.10): твёрдость по высоте, планирование с крыши. */
import { polyotTverdo, planirovatVmestoPadeniya } from './polyot.js';
/* Навыки (src/navyki/): скрытность, лазание, акробатика — только на этаже с флагом. */
import { tishinaMnozhitel, lazanieMnozhitel, bezopasnayaVysota } from '../navyki/model.js';

export const VYSOTA = {
  on: true, maxStep: 1, lookUp: true, fallFrom: 2, fallNoise: true, crawl: true, runJump: true, oknoSKryshi: true, podokonnik: true,
  /* Числа прыжка и подъёма (отзыв 06.10, часть 7). До него: подъём
     0,5 с, на бегу — тот же прыжок на месте. */
  climbTime: 0.3,   /* залезть на ступень: руки на край, подтянуться */
  hopTime: 0.3,     /* прыжок на месте */
  hopHeight: 0.3,   /* его высота, единиц вида (ступень бочки — 0,78) */
  jumpAir: 0.42,    /* прыжок с разбега: столько в воздухе (≈ 2,5 клетки на бегу) */
  jumpHeight: 0.45, /* высота дуги, единиц вида */
  jumpRun: 0.55,    /* «бежит» — быстрее этой доли PLAYER_SPEED (присевший — нет) */
  airControl: 0.04, /* доля разгона в воздухе: скорость почти не меняется */
  /* Край держит (12.10): столько секунд ввода наружу подряд — и шагнул. */
  kraiDerzhit: 0.35,
  kraiUgol: 0.5,    /* «наружу» — доля ввода от края больше этой (> 30°) */
  kraiZazor: 8,     /* «у края» — до грани клетки меньше стольких точек */
};

export const CRAWL_TIME = 1.5;
export const LAND_TIME = 0.45;
export const PUSH_TIME = 0.35;
/* Падение с крыши слышно на восемь клеток: это не шаг, а мешок о мостовую. */
export const FALL_NOISE = 260;
/* Шаг стоя по крыше — гул по кровле, слышно внизу на пять с лишним клеток
   (в отличие от шага по полу — его стража в спокойствии не слушает). */
export const ROOF_STEP = 170;
/* Бочку тащат волоком — скрежет на две клетки. */
export const PUSH_NOISE = 64;
export const WINDOW_SMASH = 300;
export const CROUCH_PACE = 0.5;
/* Присевший шагает почти неслышно. */
const CROUCH_STEP = 24;
/* С какой скорости упор в окно — это «выбил», а не «подошёл». */
const SMASH_SPEED = PLAYER_SPEED * 0.75;
/* Насколько близко к грани клетки надо стоять, чтобы упор засчитался. */
const FACE_GAP = BODY + 4;

const T = TILE_SIZE;
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

export const active = (world) => VYSOTA.on && Boolean(world.vertikal);
export const levelOf = (body) => (body && body.level) || 0;
const centre = (tx, ty) => ({ x: (tx + 0.5) * T, y: (ty + 0.5) * T });
const cellOf = (x, y) => [Math.floor(x / T), Math.floor(y / T)];
const tileIn = (world, tx, ty) => tileAt(world, (tx + 0.5) * T, (ty + 0.5) * T);

/*
 * Твёрдо ли это место для тела. Дверь одна на всё движение (setka.js,
 * moveBody): на этаже без высоты и для всех, кроме героя, — как было,
 * blocksMove. Герою на этаже с высотой твёрдо то, на чём не стоят вовсе,
 * то, что выше его ступени, и — присевшему — обрыв в две ступени: край
 * крыши держит того, кто крадётся.
 */
export function solidFor(world, body, x, y) {
  const tile = tileAt(world, x, y);
  if (body !== world.player || !active(world)) return blocksMove(tile);
  /* В магическом полёте — по высоте полёта (src/mir/polyot.js). */
  if (body.polyot) return polyotTverdo(world, body, x, y);
  const s = supportHeight(tile);
  if (s === null) return true;
  const level = levelOf(body);
  if (s > level) return true;
  if (body.crouch && level - s >= 2) return true;
  if (s < level && kraiDerzhit(world, body)) return true;
  return false;
}

/* Ниже ли эта клетка ступени героя: пол под крышей или обрыв. */
function nizhe(tile, level) {
  const s = supportHeight(tile);
  return s === null ? tile === TILE.OBRYV : s < level;
}

/* Тело уже висит краем над нижней клеткой — его не держат: пусть уходит
   или возвращается (иначе застрянет боком в грани). */
function navisaet(world, p) {
  const level = levelOf(p);
  const r = BODY - 1;
  return [[-r, -r], [r, -r], [-r, r], [r, r]].some(([ox, oy]) => nizhe(tileAt(world, p.x + ox, p.y + oy), level));
}

/*
 * Держит ли край героя сейчас (и над обрывом — src/mir/setka.js). Не
 * держит: на полу, в прыжке, сбитого с ног, отпустившего край (ввод
 * наружу дольше kraiDerzhit, p.krai) и уже нависшего.
 */
export function kraiDerzhit(world, p) {
  if (p !== world.player || !active(world) || levelOf(p) < 1) return false;
  if (aloft(p) || (p.stun || 0) > 0) return false;
  if ((p.krai || 0) >= VYSOTA.kraiDerzhit) return false;
  return !navisaet(world, p);
}

/* Сколько секунд подряд ввод уводит героя за край (p.krai). */
function kraiShag(world, p, intent, dt) {
  const level = levelOf(p);
  const mx = intent.moveX || 0;
  const my = intent.moveY || 0;
  const wish = Math.hypot(mx, my);
  if (level < 1 || wish < 0.3) {
    p.krai = 0;
    return;
  }
  const [cx, cy] = cellOf(p.x, p.y);
  const naruzhu = DIRS.some(([dx, dy]) => {
    if ((mx * dx + my * dy) / wish <= VYSOTA.kraiUgol) return false;
    if (!nizhe(tileIn(world, cx + dx, cy + dy), level)) return false;
    const gap = dx > 0 ? (cx + 1) * T - (p.x + BODY) : dx < 0 ? p.x - BODY - cx * T
      : dy > 0 ? (cy + 1) * T - (p.y + BODY) : p.y - BODY - cy * T;
    return gap <= VYSOTA.kraiZazor;
  });
  p.krai = naruzhu ? (p.krai || 0) + dt : 0;
}

/*
 * Снаряд, выпущенный с высоты z, идёт поверх того, на чём можно стоять
 * не выше z: с крыши — над бочками, столами и самой крышей. Стену он не
 * перелетает: ступени у стены нет (supportHeight — null).
 */
export function shotOver(world, tile, z) {
  if (!active(world) || !(z > 0)) return false;
  const s = supportHeight(tile);
  return s !== null && s <= z;
}

/* Направления по близости к тому, куда смотрит или идёт герой. */
function facingDirs(player, intent) {
  const wish = Math.hypot(intent.moveX || 0, intent.moveY || 0);
  const angle = wish > 0.2 ? Math.atan2(intent.moveY, intent.moveX) : (player.angle || 0);
  const gap = ([dx, dy]) => {
    let d = Math.abs(Math.atan2(dy, dx) - angle) % (Math.PI * 2);
    if (d > Math.PI) d = Math.PI * 2 - d;
    return d;
  };
  return [...DIRS].sort((a, b) => gap(a) - gap(b));
}

/* Чья-то фигура в клетке — туда не залезть и бочку туда не катнуть. */
function occupied(world, tx, ty) {
  const living = [...world.enemies, ...world.civilians, ...(world.hostage ? [world.hostage] : [])]
    .filter((b) => b.alive !== false);
  return [...living, ...world.corpses].some((b) => Math.floor(b.x / T) === tx && Math.floor(b.y / T) === ty);
}

/* Насколько направление клетки отходит от направления бега. */
function gapTo([dx, dy], angle) {
  let d = Math.abs(Math.atan2(dy, dx) - angle) % (Math.PI * 2);
  return d > Math.PI ? Math.PI * 2 - d : d;
}

/* В воздухе ли герой (прыжок с разбега или магический полёт, polyot.js):
   пол под ним не действует. */
export const aloft = (p) => (p.air || 0) > 0 || Boolean(p.polyot);

/*
 * Пробел: на соседнюю клетку ступенью выше; некуда, а бежит — прыжок
 * дугой вперёд; стоит — прыжок на месте.
 */
function jump(world, p, intent) {
  if (p.climb || aloft(p)) return;
  const level = levelOf(p);
  const wish = Math.hypot(intent.moveX || 0, intent.moveY || 0);
  /* Руки заняты ношей (src/derevnya/nosha.js) — ни на что не залезть. */
  if (p.ruki) {
    world.events.push({ type: 'ruki-zanyaty', vid: p.ruki.vid });
    return;
  }
  if (active(world)) {
    const [cx, cy] = cellOf(p.x, p.y);
    const heading = Math.atan2(intent.moveY || 0, intent.moveX || 0);
    for (const dir of facingDirs(p, intent)) {
      const [dx, dy] = dir;
      /* На бегу — только по ходу: бочка сбоку не перехватывает прыжок. */
      if (wish > 0.2 && gapTo(dir, heading) > Math.PI / 3) continue;
      const s = supportHeight(tileIn(world, cx + dx, cy + dy));
      if (s === null || s <= level || s - level > VYSOTA.maxStep) continue;
      if (occupied(world, cx + dx, cy + dy)) continue;
      const to = centre(cx + dx, cy + dy);
      p.climb = { t: 0, dur: VYSOTA.climbTime * lazanieMnozhitel(world), fx: p.x, fy: p.y, tx: to.x, ty: to.y, from: level, to: s, kind: 'climb' };
      p.vx = 0;
      p.vy = 0;
      p.hop = 0;
      p.angle = Math.atan2(dy, dx);
      world.events.push({ type: 'climb', from: level, to: s, x: to.x, y: to.y });
      return;
    }
  }
  const speed = Math.hypot(p.vx || 0, p.vy || 0);
  if (active(world) && VYSOTA.runJump && wish > 0.2 && speed >= PLAYER_SPEED * VYSOTA.jumpRun) {
    p.air = VYSOTA.jumpAir;
    p.hop = 0;
    world.events.push({ type: 'jump', level, run: true, x: p.x, y: p.y });
    return;
  }
  if (!(p.hop > 0)) {
    p.hop = VYSOTA.hopTime;
    world.events.push({ type: 'jump', level });
  }
  /* Прыгнул лицом в стену выше ступени — это тоже «упёрся в высоту»
     (подсказка «подкати бочку», src/nuzhda-vysota.js). */
  if (active(world)) {
    const [cx, cy] = cellOf(p.x, p.y);
    const [dx, dy] = facingDirs(p, intent)[0];
    const s = supportHeight(tileIn(world, cx + dx, cy + dy));
    if (s !== null && s - level > VYSOTA.maxStep) p.highJumpAt = world.time;
  }
}

/*
 * Начало шага игрока (igrok.js, сразу после оглушения). Нажатия этого
 * кадра: пробел и присесть. Возвращает true, если шаг съеден: лезет,
 * пролезает в окно или встаёт после падения — ходить, набирать и бить
 * в это время нельзя.
 */
export function vysotaStep(world, dt, intent) {
  const p = world.player;
  if (p.hop > 0) p.hop = Math.max(0, p.hop - dt);
  if ((p.air || 0) > 0) {
    p.air = Math.max(0, p.air - dt);
    if (!aloft(p)) {
      /* Приземлился: шаг, как обычный (присевшим прыжка с разбега нет). */
      const [radius, source] = stepSound(world, p);
      emitNoise(world, p.x, p.y, radius, source);
      world.events.push({ type: 'land', x: p.x, y: p.y });
    }
  }
  /* Дуга для вида (scena/zhivaya.js): прыжок на месте и с разбега. */
  p.arc = (p.air || 0) > 0 ? Math.sin((1 - p.air / VYSOTA.jumpAir) * Math.PI) * VYSOTA.jumpHeight
    : p.hop > 0 ? Math.sin((1 - p.hop / VYSOTA.hopTime) * Math.PI) * VYSOTA.hopHeight : 0;
  /* Видимая высота (p.z, для отрисовки) догоняет ступень: вниз — за
     долю секунды, вверх её ведёт сам подъём. */
  if (!p.climb) {
    const level = levelOf(p);
    const z = p.z || 0;
    p.z = z > level ? Math.max(level, z - dt * 9) : level;
  }

  if (intent.crouch && active(world) && !p.climb) {
    p.crouch = !p.crouch;
    world.events.push({ type: 'crouch', on: p.crouch });
  }
  if (intent.jump) jump(world, p, intent);

  if (p.climb) {
    const c = p.climb;
    c.t += dt;
    const k = Math.min(1, c.t / c.dur);
    /* Лезет вверх раньше, чем вперёд: сначала руки на край, потом тело
       подтягивается (c.pull — для вида: 0 руки на краю, 1 залез). */
    const up = Math.min(1, k * 1.6);
    const ahead = k < 0.35 ? 0 : (k - 0.35) / 0.65;
    const across = c.kind === 'crawl' ? k : ahead;
    c.pull = k;
    p.x = c.fx + (c.tx - c.fx) * across;
    p.y = c.fy + (c.ty - c.fy) * across;
    p.z = c.from + (c.to - c.from) * up;
    if (k >= 1) {
      p.level = c.to;
      p.z = c.to;
      p.climb = null;
      /* С крыши в окно — на подоконнике стоп, пока не отпустит ход: держал «вниз»
         с телефона — не вышел бы прямо к стражу у южной двери прачечной (Рот
         18.12: «ловушки без предупреждения быть не должно»). Ход — src/mir/igrok.js. */
      if (c.kind === 'crawl' && c.from >= 2 && VYSOTA.podokonnik) p.zhdatOtpuska = true;
      world.events.push({ type: c.kind === 'crawl' ? 'window-out' : 'climbed', level: p.level, x: p.x, y: p.y });
    }
    return true;
  }

  if (p.land > 0) {
    p.land = Math.max(0, p.land - dt);
    p.vx *= 0.8;
    p.vy *= 0.8;
    return true;
  }
  return false;
}

/* Сколько от скорости оставляет присед (igrok.js, pace). */
export function crouchPace(world, p) {
  return active(world) && p.crouch ? CROUCH_PACE : 1;
}

/* Шаг героя: радиус и источник шума (igrok.js, каждые 26 точек пути). */
export function stepSound(world, p) {
  const [radius, source] = stepSoundBase(world, p);
  return [radius * tishinaMnozhitel(world), source];
}

function stepSoundBase(world, p) {
  if (!active(world)) return [58, 'step'];
  if (p.crouch) return [CROUCH_STEP, 'step'];
  if (levelOf(p) >= 2) return [ROOF_STEP, 'roof'];
  return [58, 'step'];
}

/*
 * Как сейчас стоит герой — для знака на экране (hud.js, отзыв 06.10,
 * часть 7: «присесть только забыл»): присел ли и насколько слышен шаг,
 * делениями из четырёх (по радиусу шума шага: присев 1, по полу 2, стоя
 * по крыше 4).
 */
export function stanceOf(world) {
  const p = world.player;
  const [radius] = stepSound(world, p);
  const bars = Math.max(1, Math.min(4, Math.ceil((radius / ROOF_STEP) * 4)));
  const word = p.crouch ? 'ПРИСЕЛ' : 'СТОЯ';
  const loud = bars >= 4 ? 'ГУЛ ПО КРЫШЕ' : bars >= 2 ? 'ШАГ СЛЫШНО' : 'ШАГ ТИХО';
  return { crouch: Boolean(p.crouch), bars, word, loud };
}

/* Опора ушла из-под ног (шагнул с края, бочку разбили) — вниз. */
function settle(world, p) {
  const s = supportHeight(tileAt(world, p.x, p.y));
  const level = levelOf(p);
  if (s === null || s >= level) return;
  /* В полёте высоту ведёт polyot.js; держит прыжок на крыше — планирует. */
  if (p.polyot || planirovatVmestoPadeniya(world, p)) return;
  const drop = level - s;
  p.level = s;
  if (drop >= bezopasnayaVysota(world, VYSOTA.fallFrom)) {
    p.land = LAND_TIME;
    p.vx = 0;
    p.vy = 0;
    if (VYSOTA.fallNoise) emitNoise(world, p.x, p.y, FALL_NOISE, 'fall');
    world.fx.shake = Math.max(world.fx.shake, 4);
    world.events.push({ type: 'fall', from: level, to: s, x: p.x, y: p.y });
  } else {
    world.events.push({ type: 'step-down', from: level, to: s, x: p.x, y: p.y });
  }
}

/* Куда упирается герой: ось, по которой он жмёт, и клетка перед ним. */
function pressing(world, p, intent) {
  const mx = intent.moveX || 0;
  const my = intent.moveY || 0;
  if (Math.hypot(mx, my) < 0.3) return null;
  const [dx, dy] = Math.abs(mx) >= Math.abs(my) ? [Math.sign(mx), 0] : [0, Math.sign(my)];
  const [cx, cy] = cellOf(p.x, p.y);
  const nx = cx + dx;
  const ny = cy + dy;
  /* Стоит у самой грани своей клетки со стороны соседа. */
  const faceGap = dx ? Math.abs((dx > 0 ? nx * T : (nx + 1) * T) - p.x) : Math.abs((dy > 0 ? ny * T : (ny + 1) * T) - p.y);
  if (faceGap > FACE_GAP) return null;
  /* И стоит ровно напротив, а не цепляет угол. */
  const c = centre(cx, cy);
  const side = dx ? Math.abs(p.y - c.y) : Math.abs(p.x - c.x);
  return { dx, dy, cx, cy, nx, ny, aligned: side <= 9, tile: tileIn(world, nx, ny) };
}

/* Окно: присев — пролезть, стоя с разбега — выбить. С крыши (ступень 2) —
   только присев: окно под самым навесом, пролез и спрыгнул внутрь (прачечная,
   Сергей 18.12 «4 делать»: второй путь сверху). */
function tryWindow(world, p, press, before) {
  const lv = levelOf(p);
  if (!press || press.tile !== TILE.WINDOW || (lv !== 0 && !(lv === 2 && VYSOTA.oknoSKryshi))) return false;
  if (lv === 2 && !p.crouch) return false;
  const bx = press.nx + press.dx;
  const by = press.ny + press.dy;
  if (supportHeight(tileIn(world, bx, by)) !== 0) return false;
  const at = press.ny * world.w + press.nx;

  if (!p.crouch) {
    if (before >= SMASH_SPEED) {
      world.tiles[at] = TILE.FLOOR;
      world.rebake = true;
      emitNoise(world, (press.nx + 0.5) * T, (press.ny + 0.5) * T, WINDOW_SMASH, 'glass');
      world.fx.shake = Math.max(world.fx.shake, 3);
      world.events.push({ type: 'glass' });
      world.events.push({ type: 'window-smash', x: (press.nx + 0.5) * T, y: (press.ny + 0.5) * T });
      return true;
    }
    if (!((p.windowHintAt ?? -Infinity) > world.time - 3)) {
      p.windowHintAt = world.time;
      world.events.push({ type: 'window-hint' });
    }
    return false;
  }

  if (!VYSOTA.crawl || !press.aligned || occupied(world, bx, by) || p.ruki) return false;
  const to = centre(bx, by);
  p.climb = { t: 0, dur: CRAWL_TIME, fx: p.x, fy: p.y, tx: to.x, ty: to.y, from: lv, to: 0, kind: 'crawl' };
  p.vx = 0;
  p.vy = 0;
  world.events.push({ type: 'window-in', x: (press.nx + 0.5) * T, y: (press.ny + 0.5) * T });
  return true;
}

/* Чистый пол для бочки: плиты, трава, дорога (деревня, 06.10). */
const CHISTYY_POL = new Set([TILE.FLOOR, TILE.TRAVA, TILE.DOROGA]);

/* Бочка: упёрся, подержал — едет на клетку дальше по чистому полу. */
function tryPush(world, p, press, dt) {
  if (!press || press.tile !== TILE.BARREL || levelOf(p) !== 0 || !press.aligned) {
    p.push = 0;
    return;
  }
  p.push = (p.push || 0) + dt;
  if (p.push < PUSH_TIME) return;
  p.push = 0;
  const dx = press.nx + press.dx;
  const dy = press.ny + press.dy;
  const inside = dx >= 0 && dy >= 0 && dx < world.w && dy < world.h;
  const kuda = inside ? world.tiles[dy * world.w + dx] : null;
  if (!inside || !CHISTYY_POL.has(kuda) || occupied(world, dx, dy)) {
    world.events.push({ type: 'push-stuck', x: (press.nx + 0.5) * T, y: (press.ny + 0.5) * T });
    return;
  }
  world.tiles[dy * world.w + dx] = TILE.BARREL;
  /* Под бочкой остаётся тот пол, по которому она поехала: на траве — трава. */
  world.tiles[press.ny * world.w + press.nx] = kuda;
  /* Бочка едет вместе со своим состоянием: мокрая — мокрой (химия). */
  peremestit(world, press.ny * world.w + press.nx, dy * world.w + dx);
  world.rebake = true;
  emitNoise(world, (dx + 0.5) * T, (dy + 0.5) * T, PUSH_NOISE, 'scrape');
  world.events.push({ type: 'push', from: [press.nx, press.ny], to: [dx, dy] });
}

/*
 * После движения (igrok.js, сразу за moveBody). `before` — скорость до
 * шага: упор в стену её гасит, а выбить окно может только разбег.
 */
export function afterMove(world, dt, intent, before) {
  const p = world.player;
  if (!active(world)) return;
  settle(world, p);
  kraiShag(world, p, intent, dt);
  if (p.land > 0 || aloft(p)) return;
  const press = pressing(world, p, intent);
  /* Сколько секунд упирается в ступень выше, чем достать (src/nuzhda-vysota.js). */
  const s = press ? supportHeight(press.tile) : null;
  p.highPress = s !== null && s - levelOf(p) > VYSOTA.maxStep ? (p.highPress || 0) + dt : 0;
  if (tryWindow(world, p, press, before)) return;
  tryPush(world, p, press, dt);
}
