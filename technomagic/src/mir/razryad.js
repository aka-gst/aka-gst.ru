/*
 * ТЕХНОМАГИЯ — мир, часть: razryad.
 *
 * Толчок (impulse), подпись заклинания, разряд по воде (discharge),
 * опора под ногами (footing) и мокрое/горящее тело (scorch).
 *
 * Перенесено дословно из src/world.js (строки 2434–2658) при разрезке
 * 06.10; world.js остался фасадом и отдаёт те же имена, что и раньше.
 *
 * 26.10 (khimiya v1.1.0): кого бьёт ток — правило общего модуля
 * (vendor/khimiya@1.4.1/razryad.js, kogoBetTok); здесь — исполнение:
 * оглушение, смерть, вспышка, свечение лужи. Масло на теле — тоже модуль.
 */

import { TILE_SIZE } from '../level.js';
import {
  GROUND, groundAt, burningAt, addCloud, BURN_TIME, WET_TIME,
} from '../field.js';
import { cloakHeat, wetCloak } from '../podgotovka.js';
import { hasSight, killNeutral } from './telo.js';
import { spark } from './zvuk-chasticy.js';
import { resisted, resists, witnessHurt } from './stoikost.js';
import { killPlayer, killEnemy } from './smert.js';
import { ARC_SPEED, schedule, STUN_TIME } from './cepochka.js';
import { kogoBetTok } from '../vendor/khimiya@1.4.1/razryad.js';
import { mir, promaslit, plamyaRyadom, dolgoGorit } from '../khimiya-mir.js';

function impulse(world, x, y, radius, strength) {
  for (const enemy of world.enemies) {
    if (!enemy.alive) continue;
    const dx = enemy.x - x;
    const dy = enemy.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist > radius || dist < 1) continue;
    if (!hasSight(world, x, y, enemy.x, enemy.y)) continue;

    /* Ближних кидает сильнее — иначе дальний край работает так же, как
       вплотную, и у заклинания пропадает форма. */
    const fall = 1 - dist / radius;
    const push = (strength * (0.45 + fall * 0.55)) / dist;
    enemy.vx = dx * push;
    enemy.vy = dy * push;
    enemy.stagger = Math.max(enemy.stagger || 0, 0.35);
    enemy.shove = 0.35;
  }
}

/* Сигнатура — набор флагов; здесь они превращаются в действие. */
function applySignature(world, spell, at) {
  const sign = spell.signature;
  if (!sign) return;

  const player = world.player;
  const reach = spell.form.reach || spell.form.radius || 140;

  if (sign.pull) impulse(world, player.x, player.y, reach * 3, -sign.pull);
  if (sign.push) impulse(world, player.x, player.y, reach * 2.6, sign.push);
  if (sign.bigCloud) {
    addCloud(world, player.x, player.y, reach * sign.bigCloud, 'steam');
  }
}

/*
 * Разряд по воде. Сначала под током оказывается вся связная лужа, потом
 * ток перескакивает на мокрых рядом и с них дальше.
 *
 * Своих цепь не разбирает — как и вспышка. Стоять в собственной луже,
 * пуская в неё молнию, это ровно то решение, за которое игра обязана
 * спросить: иначе «намочи и ударь» превратилось бы в бесплатную кнопку.
 */
export function discharge(world, x, y, substance) {
  /* Кого бьёт: связная лужа, река, мокрые и касающиеся железа, мокрые
     предметы — узлы цепи (модуль, kogoBetTok; там же событие tok). */
  const { live, hit } = kogoBetTok(mir(world), x, y, substance);

  if (!hit.size) return;

  /* Треск идёт сразу: он и есть предупреждение тем, кто стоит в воде. */
  world.events.push({ type: 'chain', size: hit.size });
  if (world.operation && hit.size > 1) world.operation.waterLesson = true;
  world.fx.flash = Math.max(world.fx.flash, 0.2);

  /*
   * Сначала светится земля. Ток идёт по воде, а не по воздуху, и порядок
   * «залило → зарядило → ударило» игрок должен видеть глазами, а не
   * достраивать в уме: без светящейся лужи посередине выходит, что
   * молния убила троих через полкомнаты неизвестно как.
   *
   * Фронт бежит наружу от точки удара с той же скоростью, с какой
   * назначены удары по телам, — поэтому свет добегает до врага ровно
   * тогда, когда врага бьёт.
   */
  world.charged = { tiles: live, x, y, life: 0.5, max: 0.5 };

  /*
   * Остаточное электричество — просьба Сергея словами: после разряда вода
   * не гаснет мгновенно, а ещё пару секунд потрескивает и слабо светится.
   * Это память о разряде, не сам разряд: держится дольше фронта, рисуется
   * тише (см. drawResidual), и по ней читается «лужа всё ещё опасна была».
   */
  world.residual = { tiles: live, x, y, life: 2.6, max: 2.6 };

  let order = 0;

  for (const body of hit) {
    const angle = Math.atan2(body.y - y, body.x - x);

    /*
     * Разряд не возникает всюду разом — он добегает. Дальний в луже
     * дёргается позже ближнего, и по этой задержке видно, что убило их
     * одно и то же, а не пять отдельных случайностей.
     */
    /*
     * К расстоянию добавляется шаг по счёту. Трое, стоящие бок о бок,
     * одинаково далеки от бочки — и падали в один кадр, отчего цепь
     * читалась как «все умерли разом», а не как разряд, идущий дальше.
     * Разница в восьмую долю секунды делает из этого домино.
     */
    const travel = Math.min(0.3, Math.hypot(body.x - x, body.y - y) / ARC_SPEED)
      + order * 0.13;
    order += 1;
    /* Дуга к телу — только вид (src/view3d/scena/zaklinaniya.js, DUGI). Ставится
       сразу на всех (волна 18: ко второму стражу дуга рождалась через 0,4 с,
       когда первая уже гасла, — на кадре была одна); горит до удара по телу
       и 0,45 с после. */
    (world.fxDugi || (world.fxDugi = [])).push({ x1: x, y1: y, x2: body.x, y2: body.y, t0: world.time || 0, span: travel + 0.45 });

    schedule(world, travel, () => {
      if (!body.alive) return;

      /*
       * Сначала бьёт — тело дёргается. Смерть приходит следом.
       * Оглушение берётся то же самое, что у сорванного щита: оно уже
       * выключает управление, и врага не должно тянуть стрелять в момент,
       * когда его бьёт током.
       */
      body.zap = Math.max(body.zap || 0, STUN_TIME);
      if (body !== world.player) {
        body.stagger = Math.max(body.stagger || 0, STUN_TIME);
      }
      spark(world, body.x, body.y, angle, 2.4, 9, '#9fe8ff', 130);
      world.fx.shake = Math.max(world.fx.shake, 3);

      schedule(world, STUN_TIME, () => {
        if (!body.alive) return;
        if (body === world.player) {
          world.events.push({ type: 'shocked-self' });
          killPlayer(world, angle, 'shock');
          return;
        }
        const trupovBylo = world.corpses.length;
        if (world.enemies.includes(body)) {
          if (resisted(world, body, angle, { elements: substance.elements })) return;
          killEnemy(world, body, angle, 'chain',
            { by: 'player', weapon: 'daemon', elements: substance.elements });
        } else {
          killNeutral(world, body, angle, 'chain');
        }
        /* Убитое током тело потрескивает и после смерти — остаточное
           электричество носят не только живые (см. drawCorpses). */
        if (world.corpses.length > trupovBylo) {
          world.corpses[world.corpses.length - 1].zap = 1.8;
        }
      });
    });
  }
}

/*
 * Что пол делает с телом. Лёд не убивает, но отнимает управление —
 * поэтому он ценен обеим сторонам: по нему одинаково несёт и врага, и
 * того, кто его настелил.
 */
function footing(world, body) {
  const ground = groundAt(world, body.x, body.y);
  if (ground === GROUND.MUD) return { pace: 0.55, grip: 1 };
  if (ground === GROUND.ICE) return { pace: 1.12, grip: 0.16 };
  return { pace: 1, grip: 1 };
}

/*
 * Мокрое и горящее. Огонь не убивает мгновенно: горящий бежит и умирает
 * на бегу, и всё это время у него есть выход — лужа. Мгновенная смерть от
 * пола была бы честнее по букве правила «все умирают с одного касания», но
 * отняла бы у воды единственное применение, ради которого её набирают.
 */
function scorch(world, body, dt, aloft = false) {
  body.wet = Math.max(0, (body.wet || 0) - dt);

  /* В прыжке (aloft, src/mir/vysota.js) пол под телом не действует:
     ни лужа, ни огонь; горящий в воздухе горит дальше. */
  const ground = aloft ? GROUND.NONE : groundAt(world, body.x, body.y);
  /* Промасленный (src/mir/maslo.js): вода его не тушит и не спасает от
     огня — масло побеждает воду; грязь тушит. */
  const oiled = promaslit(world, body, ground, dt);

  if (ground === GROUND.WATER || ground === GROUND.MUD) {
    body.wet = WET_TIME;
    /* Плащ мокнет там же, где мокнет тело: лужа, грязь (podgotovka.js). */
    if (body.cloak) wetCloak(world, body);
    if (body.burning > 0 && (!oiled || ground === GROUND.MUD)) {
      body.burning = 0;
      addCloud(world, body.x, body.y, TILE_SIZE, 'steam');
      world.events.push({ type: 'doused' });
    }
  }

  /* Мокрый плащ в пламени держит, но сохнет: шаг в огонь и каждая
     секунда в нём выпаривают воду (podgotovka.js, cloakHeat). Высох —
     строкой ниже загорится, как любой. */
  const onFire = !aloft && burningAt(world, body.x, body.y);
  if (body.cloak) cloakHeat(world, body, onFire, dt);

  /* Стойкий к огню в огне не горит: это та же стойкость, просто пол.
     Промасленному хватает пламени рядом, и мокрым он тоже горит. */
  const zagorelsya = onFire || (oiled && plamyaRyadom(world, body));
  if (!body.burning && (!body.wet || oiled) && zagorelsya
      && !resists(body, ['fire'])) {
    body.burning = BURN_TIME * dolgoGorit(body);
    world.events.push({ type: 'ignite', player: body === world.player });
    /* Свой загорелся у них на глазах — видевшие поняли про огонь (05.10). */
    if (world.enemies.includes(body)) witnessHurt(world, body, 'fire');
    const origin = body.heard?.origin;
    if (world.enemies.includes(body) && origin
        && Math.hypot(body.x - origin.x, body.y - origin.y) <= TILE_SIZE * 2
        && !body.noiseTrapObserved) {
      body.noiseTrapObserved = true;
      world.events.push({ type: 'world-observation', id: 'noise-fire' });
    }
  }

  if (body.burning > 0) {
    body.burning -= dt;
    if (body.burning <= 0) {
      body.burning = 0;
      const angle = Math.random() * Math.PI * 2;
      if (body === world.player) killPlayer(world, angle, 'fire');
      else if (world.enemies.includes(body)) {
        killEnemy(world, body, angle, 'fire',
          { by: 'player', weapon: 'daemon', elements: ['fire'] });
      } else {
        killNeutral(world, body, angle, 'fire');
      }
    }
  }
}

/* Для соседних файлов мира (src/mir/); наружу через world.js не выходят. */
export { applySignature, footing, scorch };
