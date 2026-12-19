/*
 * Подготовка: страх (learnFear, fearProbe), плащ (wetCloak, cloakContact, cloakHeat),
 * расстановка (initPodgotovka) и кража со склада.
 */

import { TILE, TILE_SIZE } from '../level.js';
import { GROUND } from '../field.js';
import { RULES, CLOAK, SKLAD } from './konstanty.js';

/* =========================================================
   СТРАХ
   ========================================================= */

/* Записать страх. `why`: 'kollega' — видел своего, 'ogon' — упёрся в
   пламя сам. Возвращает true, если стихия новая. Волна осторожных
   (world.flowWary) пересчитывается со следующего кадра. */
export function learnFear(world, enemy, element, why, emit = true) {
  if (!world.level || !world.level.adaptive || !element) return false;
  if (!enemy.fearOf) enemy.fearOf = new Set();
  if (!enemy.fearWhy) enemy.fearWhy = {};
  if (why === 'kollega') enemy.fearWhy[element] = 'kollega';
  if (enemy.fearOf.has(element)) return false;
  enemy.fearOf.add(element);
  if (!enemy.fearWhy[element]) enemy.fearWhy[element] = why;
  world.flowTimer = 0;
  if (emit) world.events.push({ type: 'fear', element, learners: 1, why, x: enemy.x, y: enemy.y });
  return true;
}

/* Чьими глазами строить волну осторожных: всё, чего боится хоть один
   живой. null — бояться некому, волна не нужна. */
export function fearProbe(world) {
  let union = null;
  for (const enemy of world.enemies) {
    if (!enemy.alive || !enemy.fearOf || !enemy.fearOf.size) continue;
    if (!union) union = new Set();
    for (const element of enemy.fearOf) union.add(element);
  }
  return union ? { fearOf: union } : null;
}

/* =========================================================
   ПЛАЩ
   ========================================================= */

export function setGear(enemy) {
  const plashch = (RULES.gear && enemy.cloak && enemy.cloak.wet > 0) ? ['fire'] : [];
  /* Снаряжение, с которым деревня встретила прохождение (src/derevnya/sled.js), — насовсем. */
  const vse = [...new Set([...(enemy.gotov || []), ...plashch])];
  enemy.gear = vse.length ? vse : null;
}

/* Плащ в воде (лужа, грязь, бочка, ров) — снова мокрый. */
export function wetCloak(world, enemy) {
  if (!enemy.cloak) return;
  const was = enemy.cloak.wet;
  enemy.cloak.wet = 1;
  setGear(enemy);
  if (was < 0.9) world.events.push({ type: 'plashch', what: 'namochil', x: enemy.x, y: enemy.y });
}

/* Касание огня (шаг в пламя, огненный удар по нему). */
export function cloakContact(world, enemy) {
  if (!enemy.cloak) return;
  const was = enemy.cloak.wet;
  enemy.cloak.wet = Math.max(0, was - CLOAK.contact);
  setGear(enemy);
  if (was > 0 && enemy.cloak.wet <= 0) world.events.push({ type: 'plashch', what: 'vysoh', x: enemy.x, y: enemy.y });
}

/* Кадр в пламени или рядом: вход — касание, стоять — сохнет быстрее. */
export function cloakHeat(world, body, onFire, dt) {
  if (!body.cloak) return;
  if (onFire && !body.inFlame) cloakContact(world, body);
  if (onFire && body.cloak.wet > 0) {
    body.cloak.wet = Math.max(0, body.cloak.wet - CLOAK.burn * dt);
    if (body.cloak.wet <= 0) world.events.push({ type: 'plashch', what: 'vysoh', x: body.x, y: body.y });
  }
  body.inFlame = onFire;
  setGear(body);
}

/* =========================================================
   СКЛАД
   ========================================================= */

/* Этаж с полем `sklad`: { chest: [x, y], stand: [x, y], cloaks: n }.
   Сундук — клетка TILE.TABLE (горит и бьётся, как любое дерево), stand —
   клетка пола перед ним, куда страж подходит. */
export function initPodgotovka(world) {
  const spec = world.level && world.level.sklad;
  if (!spec) { world.sklad = null; return; }
  const [cx, cy] = spec.chest;
  const [sx, sy] = spec.stand;
  world.sklad = {
    at: cy * world.w + cx,
    x: (cx + 0.5) * TILE_SIZE,
    y: (cy + 0.5) * TILE_SIZE,
    stand: { x: (sx + 0.5) * TILE_SIZE, y: (sy + 0.5) * TILE_SIZE },
    cloaks: spec.cloaks ?? 3,
    state: 'polon',      /* polon | pust | sgorel | razbit | ukraden */
    taken: 0,
  };
}

export function stepSklad(world, dt) {
  const s = world.sklad;
  if (!s || !RULES.sklad) return;
  if (s.cloaks > 0 && world.tiles[s.at] !== TILE.TABLE) {
    const lost = s.cloaks;
    s.cloaks = 0;
    s.state = world.ground[s.at] === GROUND.FIRE ? 'sgorel' : 'razbit';
    world.events.push({ type: 'sklad', what: s.state, lost, x: s.x, y: s.y });
    return;
  }
  /* Кража — постоять у сундука секунду (столько же роется страж), а не
     пройти мимо: бот «боя» без этого уносил плащи на бегу, в драке у
     сторожки, сам того не зная (замер 05.10, 5 прогонов из 5). */
  const p = world.player;
  const close = p && p.alive && Math.hypot(p.x - s.x, p.y - s.y) <= SKLAD.steal * TILE_SIZE
    && Math.hypot(p.vx || 0, p.vy || 0) < 30;
  s.stealT = close && s.cloaks > 0 ? (s.stealT || 0) + dt : 0;
  if (s.cloaks > 0 && s.stealT >= SKLAD.take) {
    const lost = s.cloaks;
    s.cloaks = 0;
    s.state = 'ukraden';
    s.stolen = (s.stolen || 0) + lost;
    world.events.push({ type: 'sklad', what: 'ukraden', lost, x: s.x, y: s.y });
  }
}
