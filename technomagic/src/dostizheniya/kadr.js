/*
 * ТЕХНОМАГИЯ — достижения: правила по состоянию мира, каждый кадр (06.10).
 *
 * Событие говорит «случилось», состояние — «происходит»: стоять в паре
 * рядом со стражей, ползти по крыше, гореть и погаснуть, быть в подвале,
 * пока стража тушит пожар. Для этого события нет — мир не объявляет
 * «ты в паре», — поэтому спрашиваем состояние сами и копим секунды.
 */

import { TILE_SIZE } from '../level.js';
import { inClosed } from '../vospriyatie/tolchok.js';
import { vRuke } from '../mir/ruka.js';
import { cloudsBlock } from '../field.js';

const T = TILE_SIZE;
/* Страж «рядом», когда видит или слышит: радиусы в клетках. */
const PARA_R = 4.5;
const KRYSHA_R = 10;
/* Сколько секунд идти мимо, чтобы это считалось прохождением мимо. */
const PARA_SEK = 0.4;
const KRYSHA_SEK = 1.2;
/* Сколько после «Опусти посох!» ждать: опустил ли. */
const POSOH_ZHDAT = 1.4;
const POSOH_NUZHNO = 5;

/* Живой страж, который может смотреть: не убит, не сбит, не усыплён. */
const na_nogah = (g) => g.alive && !g.subdued && !((g.downed || 0) > 0);

function ryadom(world, r) {
  const p = world.player;
  return world.enemies.some((g) => na_nogah(g) && Math.hypot(g.x - p.x, g.y - p.y) <= r * T);
}

const pogonya = (world) => world.enemies.some((g) => g.alive && g.state === 'chase');

/* Облако пара стоит между стражем и героем: страж рядом, но сквозь пар не видит
   (тот же вопрос, каким мир решает, видно ли героя, — field.js, cloudsBlock). */
function zaZavesoy(world, r) {
  const p = world.player;
  return world.enemies.some((g) => na_nogah(g) && Math.hypot(g.x - p.x, g.y - p.y) <= r * T
    && cloudsBlock(world, g.x, g.y, p.x, p.y));
}

export function uchestKadr(t, world, dt, ctx) {
  const { vydat } = ctx;
  const p = world.player;
  const level = world.level || {};

  if (level.prohod >= 2 && world.state === 'play') vydat('ACH_SECOND_ROUND');

  if (!p.alive) { t.gorel = false; t.paraT = 0; t.kryshaT = 0; return; }

  /* Сам себе пожарный: горел в прошлом кадре, не горит в этом — и жив. Сгорел
     бы до конца — герой был бы мёртв (killPlayer), а не «потушен». */
  const gorit = (p.burning || 0) > 0;
  if (t.gorel && !gorit) vydat('ACH_SELF_FIREFIGHTER');
  t.gorel = gorit;

  /* Завеса: идёшь мимо стража, а между вами облако пара — и погони нет. */
  const idet = Math.hypot(p.vx || 0, p.vy || 0) > 8;
  if (idet && !pogonya(world) && zaZavesoy(world, PARA_R)) t.paraT += dt;
  else if (pogonya(world) || !zaZavesoy(world, PARA_R)) t.paraT = 0;
  if (t.paraT >= PARA_SEK) vydat('ACH_STEAM_VEIL');

  /* По крышам: на крыше (уровень 2+), присев, идёшь — стража в десяти клетках. */
  const naKryshe = (p.level || 0) >= 2;
  if (naKryshe && p.crouch && idet && ryadom(world, KRYSHA_R) && !pogonya(world)) t.kryshaT += dt;
  else if (!naKryshe || pogonya(world)) t.kryshaT = 0;
  if (t.kryshaT >= KRYSHA_SEK) vydat('ACH_ROOFTOPS');

  /* Отвлекающий манёвр: кто-то из стражи несёт воду тушить, а ты — в закрытой
     части (в деревне это башня: подвал, залы, уступы). */
  if (inClosed(world, p.x, p.y) && world.enemies.some((g) => g.alive && g.task === 'tushit')) vydat('ACH_DECOY');

  /* Посох не опущу: через POSOH_ZHDAT после «Опусти посох!» стихия всё ещё в руке. */
  if (t.posohSlyshal.length) {
    const ostalos = [];
    for (const kogda of t.posohSlyshal) {
      if (world.time - kogda < POSOH_ZHDAT) { ostalos.push(kogda); continue; }
      if (vRuke(p).size > 0) t.posohNe += 1;
    }
    t.posohSlyshal = ostalos;
    if (t.posohNe >= POSOH_NUZHNO) vydat('ACH_STAFF_STAYS');
  }
}
