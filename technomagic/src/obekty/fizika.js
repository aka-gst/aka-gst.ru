/*
 * ОБЪЕКТЫ МИРА — физика на Rapier (решение владельца 06.10, docs/OBEKTY.md).
 *
 * Тяжесть, опора, падение, кувыркание, трение, столкновения тел друг с
 * другом и со стенами — всё это считает Rapier (детерминированная сборка:
 * та же последовательность — те же позиции побайтно). Здесь только мост:
 *
 *   мир Rapier на этаж: пол — плита под y = 0, стены — неподвижные кубы
 *     из клеток blocksMove (сверяются каждый шаг: сгоревшая дверь уходит
 *     из физики сама), объекты — динамические тела: бочка — цилиндр,
 *     ящик и копна — коробки, свеча — тонкий цилиндр;
 *   единицы: клетка = 1 по Rapier; ось y Rapier — высота (z мира), ось z
 *     Rapier — y мира. Тяжесть 600 точек/с² = 18.75 клеток/с²: свеча с
 *     бочки падает за треть секунды;
 *   бочка и ящик не вращаются (игра 2.5D: стоящая бочка — стоящая бочка),
 *     высокое и тонкое (свеча) кувыркается как настоящее;
 *   после шага — обратно в запись объекта: x, y, z (низ), скорость, ось
 *     свечи, на чём стоит (opora) — и события падения и удара о пол.
 *
 * Герой — не тело Rapier: он толкает импульсом (vzaimodeystvie.js,
 * tolkanie) и выталкивается из объекта по-игровому (razdvinutTela).
 *
 * ВЫКИНУТО при переходе со своей физики (коммит fb754c2): подшаговое
 * скольжение с трением, стены по осям, раздвигание и обмен импульсом
 * тел, тяжесть и поиск опоры для падения, правило «высокое ложится
 * набок» — всё это теперь Rapier. Осталось своё: метка opora (для событий
 * и толкания), шум и хрупкость при ударе о пол, поломки для проверок.
 *
 * ПОЛОМКИ ДЛЯ ПРОВЕРКИ (tests/obekty.mjs обязан покраснеть от каждой):
 *   FIZIKA.opora = false   — стоящему на другом объекте тяжесть не дана:
 *                            опору выбили — свеча висит в воздухе;
 *   FIZIKA.steny = false   — стен в физике нет;
 *   FIZIKA.setka = true    — остановившийся объект встаёт в центр клетки
 *                            (катание «по квадратикам», как было);
 *   FIZIKA.nedeterm = true — микроскопический шум от несеянного случая;
 *   FIZIKA.pustoyShag      — шаг оставляет след на этаже без объектов:
 *                            'sobytie' — событие, 'sluchay' — тянет случай;
 *   FIZIKA.puli = false    — снаряд пролетает объект насквозь (только клетки).
 */

import { TILE_SIZE, blocksMove } from '../level.js';
import { emitNoise } from '../mir/zvuk-chasticy.js';
import { rapierGotov } from './rapier.js';
import { pokryvaet, verh, polX, polY, tonkoe } from './obekt.js';

export const FIZIKA = { opora: true, steny: true, setka: false, nedeterm: false, pustoyShag: false, puli: true };

export const G = 600;
const T = TILE_SIZE;
const PODSHAG = 1 / 120;
const STENA_H = 2;
const POL_TRENIE = 0.35;
/* С какой скорости удара о пол слышно и с какой хрупкое бьётся. */
export const SHUM_V = 140;
export const BIT_V = 260;
/* Насколько низ должен быть близко к верху опоры, чтобы «стоять». */
const KASANIE = 1.5;

const svoyRandom = Math.random;

/* Мир Rapier для этажа с объектами. Rapier обязан быть поднят заранее. */
export function postroitFiziku(world) {
  const R = rapierGotov();
  if (!R) {
    throw new Error('объекты: Rapier не загружен — await zagruzitRapier() до createWorld (src/obekty/rapier.js)');
  }
  const fw = new R.World({ x: 0, y: -G / T, z: 0 });
  fw.timestep = PODSHAG;
  fw.createCollider(R.ColliderDesc.cuboid(world.w / 2 + 1, 0.5, world.h / 2 + 1)
    .setTranslation(world.w / 2, -0.5, world.h / 2).setFriction(POL_TRENIE));
  world.fizika = { R, fw, steny: new Map() };
  sverkaSten(world);
  for (const o of world.obekty) sozdatTelo(world, o);
}

/* Стены — по клеткам blocksMove; изменилась клетка — изменилась стена. */
function sverkaSten(world) {
  const { R, fw, steny } = world.fizika;
  /* Сверяем только сменённые клетки (22.10: полный обход каждый шаг — 7%
     времени мира). Первая сверка — вся карта. */
  const videl = world.fizika.stenyBylo === FIZIKA.steny ? world.fizika.videl : null;
  world.fizika.videl = world.tiles.slice();
  world.fizika.stenyBylo = FIZIKA.steny;
  for (let i = 0; i < world.tiles.length; i += 1) {
    if (videl && videl[i] === world.tiles[i]) continue;
    const nado = FIZIKA.steny && blocksMove(world.tiles[i]);
    const est = steny.get(i);
    if (nado && !est) {
      const tx = i % world.w, ty = (i / world.w) | 0;
      steny.set(i, fw.createCollider(R.ColliderDesc.cuboid(0.5, STENA_H / 2, 0.5)
        .setTranslation(tx + 0.5, STENA_H / 2, ty + 0.5).setFriction(0.2)));
    } else if (!nado && est) {
      fw.removeCollider(est, false);
      steny.delete(i);
    }
  }
}

function sozdatTelo(world, o) {
  const { R, fw } = world.fizika;
  const h2 = o.h / 2 / T;
  const bd = R.RigidBodyDesc.dynamic()
    .setTranslation(o.x / T, o.z / T + h2, o.y / T)
    .setCcdEnabled(true);
  if (!tonkoe(o)) bd.enabledRotations(false, false, false);
  /* Поломка «нет правила опоры»: стоящему на другом тяжести нет. */
  if (!FIZIKA.opora && o.z > 0) bd.setGravityScale(0);
  const telo = fw.createRigidBody(bd);
  const cd = o.forma === 'krug' ? R.ColliderDesc.cylinder(h2, o.r / T) : R.ColliderDesc.cuboid(o.hw / T, h2, o.hh / T);
  cd.setMass(o.massa).setFriction(o.trenie).setRestitution(0.1);
  /* Свеча цепляется за то, на чём стоит, своим трением, а не средним:
     толкаемая бочка её везёт (vzaimodeystvie.js, SILA_TELA). */
  if (tonkoe(o)) cd.setFrictionCombineRule(R.CoefficientCombineRule.Max);
  fw.createCollider(cd, telo);
  o.telo = telo;
  chitat(o);
}

/* Новый объект посреди этажа (воин поднял клетку-бочку, src/voin/brosok.js):
   тело Rapier тем же правилом, что у объектов из уровня. */
export function dobavitTelo(world, o) {
  if (!world.fizika || o.telo) return false;
  sozdatTelo(world, o);
  return true;
}

/* Тело Rapier → запись объекта. */
function chitat(o) {
  const t = o.telo.translation();
  const v = o.telo.linvel();
  const q = o.telo.rotation();
  /* Ось тела (куда смотрит «верх» цилиндра). */
  const ax = 2 * (q.x * q.y - q.w * q.z);
  const ay = 1 - 2 * (q.x * q.x + q.z * q.z);
  const az = 2 * (q.y * q.z + q.w * q.x);
  const vys = Math.abs(ay) * o.h + Math.sqrt(Math.max(0, 1 - ay * ay)) * 2 * Math.min(polX(o), polY(o));
  o.x = t.x * T; o.y = t.z * T;
  o.cz = t.y * T;
  o.z = o.cz - vys / 2;
  o.vys = vys;
  o.os = [ax, ay, az];
  o.vx = v.x * T; o.vy = v.z * T; o.vz = v.y * T;
  o.lezhit = ay < 0.5;
  if (o.lezhit) o.naklon = Math.atan2(az, ax);
}

/* Скорость объекта (точки/с) — из игры в Rapier. */
export function zadatSkorost(o, vx, vy, vz = o.vz) {
  o.vx = vx; o.vy = vy; o.vz = vz;
  o.telo.setLinvel({ x: vx / T, y: vz / T, z: vy / T }, true);
}

/* Импульс в объект: Δv = J/m, не быстрее potolok. */
export function impuls(o, nx, ny, j, potolok = 600) {
  const dv = Math.min(j / o.massa, potolok);
  zadatSkorost(o, o.vx + nx * dv, o.vy + ny * dv);
}

/*
 * Толчок в верх тела (точки/с скорости, которую получила бы верхушка):
 * высокое от него не едет, а кренится и кувыркается. Ветер, ударивший в
 * бочку, задевает и то, что на ней стоит (vzaimodeystvie.js).
 */
export function tolchokVVerh(o, nx, ny, dv) {
  const t = o.telo.translation();
  const [ax, ay, az] = o.os || [0, 1, 0];
  const h2 = o.h / 2 / T;
  const j = (o.massa * dv) / T;
  o.telo.applyImpulseAtPoint({ x: nx * j, y: 0, z: ny * j }, { x: t.x + ax * h2, y: t.y + ay * h2, z: t.z + az * h2 }, true);
}

/* На чём стоит: пол, верх другого объекта под центром или ничего. */
function metkaOpory(world, o) {
  if (o.z < KASANIE) return 'pol';
  for (const s of world.obekty) {
    if (s === o || !s.zhiv) continue;
    if (Math.abs(verh(s) - o.z) > KASANIE * 2) continue;
    if (pokryvaet(s, o.x, o.y, 1)) return s.id;
  }
  return null;
}

/* Приземлился: событие, шум, хрупкое бьётся. */
function prizemlenie(world, o, udar, razbit) {
  if (udar > 60) world.events.push({ type: 'obekt-upal', id: o.id, vid: o.vid, x: o.x, y: o.y, v: udar });
  if (udar > SHUM_V) emitNoise(world, o.x, o.y, Math.min(260, 40 + udar * 0.5), 'obekt');
  if (udar > BIT_V && o.predmet && o.predmet.material.lomkoe) {
    razbit(world, o, { id: 'udar', elements: [], traits: { crush: 1 } });
  }
}

/*
 * Шаг физики объектов на dt. `razbit` — из vzaimodeystvie.js (хрупкое при
 * ударе о пол); передаётся, чтобы два файла не держали друг друга кольцом.
 */
/*
 * Лёд скользкий (11.12; дыра матрицы «на льду — пусто у всех вещей»,
 * docs/MATRICA-VZAIMODEYSTVIY.md; образец DOS2/BotW — по льду вещь едет):
 * предмет на ледяной клетке теряет трение — толчок, ветер, взрыв уносят его
 * дальше, по льду бочку можно доставить к страже. LYOD.on = false — как было.
 */
export const LYOD = { on: true, trenie: 0.01 };
const LED = 3;
function trenieLda(world, o) {
  const c = o.telo && o.telo.numColliders() ? o.telo.collider(0) : null;
  if (!c) return;
  const i = Math.floor(o.y / T) * world.w + Math.floor(o.x / T);
  const naLdu = LYOD.on && (o.z || 0) < 4 && world.ground && world.ground[i] === LED;
  if (naLdu === Boolean(o.naLdu)) return;
  o.naLdu = naLdu;
  const R = world.fizika.R;
  c.setFriction(naLdu ? LYOD.trenie : o.trenie);
  c.setFrictionCombineRule(naLdu ? R.CoefficientCombineRule.Min : (tonkoe(o) ? R.CoefficientCombineRule.Max : R.CoefficientCombineRule.Average));
}

export function shagFiziki(world, dt, razbit) {
  const { fw } = world.fizika;
  sverkaSten(world);
  for (const o of world.obekty) trenieLda(world, o);
  for (const o of world.obekty) {
    if (FIZIKA.nedeterm && (o.vx || o.vy)) zadatSkorost(o, o.vx + (svoyRandom() - 0.5) * 1e-6, o.vy);
  }
  const n = Math.max(1, Math.ceil(dt / PODSHAG - 1e-9));
  fw.timestep = dt / n;
  for (let k = 0; k < n; k += 1) fw.step();

  for (const o of world.obekty) {
    if (!o.zhiv) continue;
    const bylo = o.opora;
    const vzBylo = o.vz;
    const lezhalo = o.lezhit;
    chitat(o);
    o.opora = metkaOpory(world, o);
    if (bylo !== null && o.opora === null) {
      world.events.push({ type: 'obekt-padaet', id: o.id, vid: o.vid, x: o.x, y: o.y, z: o.z });
    }
    if (bylo === null && o.opora !== null) prizemlenie(world, o, -Math.min(vzBylo, o.vz), razbit);
    if (!lezhalo && o.lezhit) {
      world.events.push({ type: 'obekt-oprokinut', id: o.id, vid: o.vid, x: o.x, y: o.y, naklon: o.naklon });
    }
  }

  if (FIZIKA.setka) {
    for (const o of world.obekty) {
      if (o.opora !== 'pol' || Math.hypot(o.vx, o.vy) > 1) continue;
      const t = o.telo.translation();
      o.telo.setTranslation({ x: Math.floor(t.x) + 0.5, y: t.y, z: Math.floor(t.z) + 0.5 }, true);
      chitat(o);
    }
  }
}

/* Переставить вещь в точку (x, y) без скорости, на высоту z над полом
   (0 — на пол): её несёт житель (src/zhiteli/prosby.js) — над головой,
   выше роста тела, и в руках вещь не катится и никого не толкает. */
export function perenesti(o, x, y, z = 0) {
  if (!o.telo) return;
  o.telo.setTranslation({ x: x / T, y: (z + o.h / 2) / T + 0.01, z: y / T }, true);
  o.telo.setLinvel({ x: 0, y: 0, z: 0 }, true);
  o.telo.setAngvel({ x: 0, y: 0, z: 0 }, true);
  o.telo.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
  chitat(o);
}

/* Объект ушёл из мира (сломан): его тело — из физики. */
export function ubratTelo(world, o) {
  if (world.fizika && o.telo) world.fizika.fw.removeRigidBody(o.telo);
  o.telo = null;
}
