/*
 * ТЕХНОМАГИЯ — отрисовка. Фигуры боя: тела, конусы зрения стражи, враги, замах оружия, дуги
 * заряда и сам игрок. Саму фигуру мага рисует mag.js.
 */

import { BODY } from '../world.js';
import { colourOf, CHARGE_STEP } from '../vendor/khimiya@1.4.1/magic.js';
import { sightRegion, coneTint } from '../vidimost.js';
import { ROBES, PLAYER_SIZE, mage } from './mag.js';
import { stateMark } from './metki.js';

/* =======================================================
   ТЕЛА
   ======================================================= */

const CORPSE_SHEETS = { caster: 'sparker', carrier: 'warden' };

export function drawCorpses(g, world) {
  for (const corpse of world.corpses) {
    const jitter = corpse.twitch > 0 ? (Math.random() - 0.5) * corpse.twitch * 2 : 0;

    /*
     * Падающий рисуется ещё собой, но заваливается: фигура кренится и
     * оседает, и только потом на её месте оказывается тело. Без этого
     * смерть была подменой картинки — стоял и лежит, — а между ними
     * игрок не видел ничего и обобщать ему было не из чего.
     */
    if (corpse.fall > 0) {
      const gone = 1 - corpse.fall / 0.34;
      g.save();
      g.translate(corpse.x + jitter, corpse.y + gone * 3);
      g.rotate(corpse.lean * gone * 2.2);
      g.scale(1 - gone * 0.16, 1 - gone * 0.34);
      mage(g, {
        x: 0, y: 0, angle: corpse.angle,
        palette: ROBES[corpse.kind] || ROBES.thug,
        sheet: CORPSE_SHEETS[corpse.kind] || 'punk',
        phase: 0, downed: false,
      });
      g.restore();
      continue;
    }

    mage(g, {
      x: corpse.x + jitter, y: corpse.y, angle: corpse.angle,
      palette: ROBES.dead, sheet: 'corpse', phase: 0, corpse: true,
    });

    /* Тело после разряда потрескивает — остаточное электричество носят
       не только живые. Чем свежее удар, тем чаще дуги. */
    if ((corpse.zap || 0) > 0 && Math.random() < 0.2 + corpse.zap * 0.35) {
      arcs(g, corpse);
    }
  }
}

/*
 * КОНУСЫ ДОЗОРА — только на этаже с дозором (world.trevoga, «Башня»).
 * Наказание, которого не видно, читается как случайность (навык
 * «скрытность»): страж МГС видит конусом в 55° на 7 клеток, и если
 * конуса не нарисовать, пар у стока и обход прохода превращаются в
 * угадайку.
 *
 * С 03.10 (слой «б», свет) закрашено не «куда страж смотрит», а «где
 * стоящего ВИДНО»: каждую точку спрашивают у canSee МГС с освещённостью
 * этой точки — той же функции, которой смотрит ai.js (vidimost.js,
 * sightRegion). Во тьме это клетка у носа, в пятне лампы — семь, сзади
 * на клетку «чует спиной». Тонкий пунктир — конус полной дальности
 * (coneShape МГС): куда страж смотрит и докуда увидит, если там светло.
 * До 03.10 конус рисовался полной дальностью и ночью врал.
 *
 * Цвет — настроение стража: спокоен — бледный, идёт на шум — жёлтый,
 * обыск — лиловый, гонится — красный (vidimost.js, CONE_TINT).
 */
export function drawSightCones(g, world, near) {
  if (!world.trevoga) return;
  for (const enemy of world.enemies) {
    if (!enemy.alive || enemy.downed > 0) continue;
    if (near && Math.hypot(enemy.x - near.x, enemy.y - near.y) > near.r + 280) continue;
    const tint = coneTint(enemy.state);
    const calm = enemy.state === 'idle';
    const region = sightRegion(world, enemy);

    /* Пунктир полной дальности. */
    g.save();
    g.beginPath();
    g.moveTo(enemy.x, enemy.y);
    for (const p of region.outline) g.lineTo(enemy.x + Math.cos(p.a) * p.d, enemy.y + Math.sin(p.a) * p.d);
    g.closePath();
    g.setLineDash([4, 5]);
    g.strokeStyle = `rgba(${tint},${calm ? 0.2 : 0.45})`;
    g.lineWidth = 1;
    g.stroke();
    g.setLineDash([]);

    /* Где видно — заливкой. */
    g.beginPath();
    for (const s of region.spans) {
      g.moveTo(enemy.x + Math.cos(s.a0) * s.d0, enemy.y + Math.sin(s.a0) * s.d0);
      g.arc(enemy.x, enemy.y, s.d1, s.a0, s.a1);
      g.arc(enemy.x, enemy.y, s.d0, s.a1, s.a0, true);
      g.closePath();
    }
    g.fillStyle = `rgba(${tint},${calm ? 0.2 : 0.3})`;
    g.fill();
    g.restore();
  }
}

export function drawEnemies(g, world) {
  for (const enemy of world.enemies) {
    if (!enemy.alive) continue;

    /*
     * Пока по телу идёт ток, его трясёт. Смещается весь маг целиком, а
     * не свечение под ним: дёргаться должен человек, иначе непонятно,
     * что с ним происходит, и смерть выглядит беспричинной.
     */
    const jolt = (enemy.zap || 0) > 0;
    if (jolt) {
      g.save();
      g.translate((Math.random() - 0.5) * 3.6, (Math.random() - 0.5) * 3.6);
    }

    stateMark(g, world, enemy);

    /*
     * Стихию врага видно всегда: она же его и защищает, поэтому кольцо
     * вокруг тела — прямая инструкция «этим цветом не бей».
     */
    if (enemy.resist) {
      const colour = colourOf(enemy.resist);
      const pulse = 0.45 + Math.sin(world.time * 6 + enemy.home.x) * 0.2;
      g.strokeStyle = colour;
      g.globalAlpha = enemy.blocked > 0 ? 1 : pulse;
      g.lineWidth = enemy.blocked > 0 ? 3 : 1.8;
      g.beginPath();
      g.arc(enemy.x, enemy.y, BODY + 7, 0, 6.29);
      g.stroke();
      g.globalAlpha = 1;
    }

    /*
     * Крепкого видно до удара. Двойное кольцо значит «одиночная стихия
     * не возьмёт»; когда запас надломлен, внутреннее кольцо рвётся —
     * добить можно чем угодно, и это должно быть видно через полкомнаты.
     */
    if ((enemy.hp || 1) > 1 || enemy.tough) {
      g.save();
      g.strokeStyle = '#d9e2ea';
      g.globalAlpha = 0.55;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(enemy.x, enemy.y, BODY + 3, 0, 6.29);
      g.stroke();
      g.restore();
    } else if (enemy.wasTough) {
      g.save();
      g.strokeStyle = '#ffb0b8';
      g.globalAlpha = 0.6;
      g.lineWidth = 2;
      g.setLineDash([5, 6]);
      g.beginPath();
      g.arc(enemy.x, enemy.y, BODY + 3, 0, 6.29);
      g.stroke();
      g.setLineDash([]);
      g.restore();
    }

    mage(g, {
      x: enemy.x, y: enemy.y, angle: enemy.angle,
      palette: ROBES[enemy.kind] || ROBES.thug,
      sheet: enemy.kind === 'caster' ? 'sparker'
        : enemy.kind === 'carrier' ? 'warden' : 'punk',
      moving: Math.hypot(enemy.vx, enemy.vy) > 12,
      phase: enemy.step * 0.35,
      swing: enemy.swing || 0,
      cast: enemy.windup ? Math.min(1, enemy.windup * 3) : 0,
      charging: enemy.windup > 0,
      downed: enemy.downed > 0,
      breathing: enemy.downed > 0,
      glow: enemy.resist ? colourOf(enemy.resist)
        : (enemy.element ? colourOf(enemy.element) : null),
    });

    if (enemy.hitFlash > 0) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(255,255,255,${enemy.hitFlash * 3})`;
      g.beginPath();
      g.arc(enemy.x, enemy.y, BODY + 4, 0, 6.29);
      g.fill();
      g.restore();
    }

    /*
     * Замах. Он был виден только позой мага — этого мало: игрок смотрит
     * на своё поле, а не на чужие руки, и удар прилетал ниоткуда.
     * Теперь замах чертит линию туда, куда прилетит, и линия за свои
     * четыре десятых секунды дотягивается до цели. Уйти с неё — и есть
     * ответ на выстрел.
     */
    if ((enemy.windup || 0) > 0.02) drawWindup(g, world, enemy);

    if (jolt) {
      arcs(g, enemy);
      g.restore();
    }
  }
}

/* Ближний бой бьёт по дуге у себя под носом, а не до игрока: линия
   обязана показывать настоящую дальность, иначе она врёт. */
const WEAPON_REACH = { bat: 38 };

function drawWindup(g, world, enemy) {
  const player = world.player;
  const melee = WEAPON_REACH[enemy.weapon] || 0;
  const full = melee || Math.hypot(player.x - enemy.x, player.y - enemy.y);
  const grow = Math.min(1, enemy.windup / 0.42);
  const angle = enemy.angle;
  const tint = enemy.element ? colourOf(enemy.element) : '#ff5d7a';

  g.save();
  g.globalCompositeOperation = 'lighter';

  /* Линия удара: тонкая в начале замаха, яркая к выстрелу. */
  g.strokeStyle = tint;
  g.globalAlpha = 0.25 + grow * 0.55;
  g.lineWidth = 1 + grow * 2;
  g.setLineDash([7, 6]);
  g.lineDashOffset = -world.time * 40;
  g.beginPath();
  g.moveTo(enemy.x, enemy.y);
  g.lineTo(enemy.x + Math.cos(angle) * full * grow, enemy.y + Math.sin(angle) * full * grow);
  g.stroke();
  g.setLineDash([]);

  /* Кольцо, стягивающееся к телу: видно, сколько осталось до удара. */
  g.globalAlpha = 0.35 + grow * 0.5;
  g.lineWidth = 2;
  g.beginPath();
  g.arc(enemy.x, enemy.y, BODY + 16 - grow * 12, 0, 6.29);
  g.stroke();

  g.restore();
}

/*
 * Дуги вокруг бьющегося током. Рисуются ломаной от края тела наружу и
 * каждый кадр другие: ровные лучи читались бы как заклинание игрока, а
 * это с ним происходит, а не он это делает.
 */
function arcs(g, body_) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = '#9fe8ff';
  g.lineWidth = 1.6;
  for (let i = 0; i < 5; i += 1) {
    const a = Math.random() * 6.29;
    let x = body_.x + Math.cos(a) * (BODY - 2);
    let y = body_.y + Math.sin(a) * (BODY - 2);
    g.globalAlpha = 0.5 + Math.random() * 0.5;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 3; k += 1) {
      x += Math.cos(a) * 5 + (Math.random() - 0.5) * 7;
      y += Math.sin(a) * 5 + (Math.random() - 0.5) * 7;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  g.restore();
}

export function drawPlayer(g, world) {
  const player = world.player;
  if (!player.alive) return;

  /*
   * Круг под ногами у игрока горит всегда. В свалке из пяти одинаковых
   * плащей найти себя — первая задача кадра, и решать её силуэтом
   * нечестно: свой маг ничем не крупнее чужого.
   */
  const held = player.stack.length ? colourOf(player.stack[player.stack.length - 1]) : null;
  const ring = player.chargeLeft > 0 ? colourOf(player.charging) : (held || '#9df9ff');
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = ring;
  g.globalAlpha = 0.5 + Math.sin(world.time * 5) * 0.12;
  g.lineWidth = 2;
  g.beginPath();
  g.arc(player.x, player.y, BODY + 8, 0, 6.29);
  g.stroke();
  g.restore();

  stateMark(g, world, player);
  if ((player.zap || 0) > 0) arcs(g, player);

  /* Сбит с ног толчком стража (слой «б», tolchok.js): маг качается,
     пока не вернётся управление. Звёзды над головой — drawAlertMarks. */
  const reel = (player.stun || 0) > 0 ? Math.sin(world.time * 38) * 2.5 : 0;

  mage(g, {
    x: player.x + reel, y: player.y, angle: player.angle + reel * 0.08,
    palette: ROBES.player,
    sheet: 'player',
    size: PLAYER_SIZE,
    moving: Math.hypot(player.vx, player.vy) > 12,
    phase: player.step * 0.35,
    cast: player.windup > 0 ? 1 : (player.cooldown > 0 ? player.cooldown * 3 : 0),
    charging: player.chargeLeft > 0,
    glow: player.chargeLeft > 0 ? colourOf(player.charging) : (held || ROBES.player.trim),
  });

  /*
   * Очередь висит над головой, а не только в углу экрана: заряженный маг
   * должен быть виден как угроза — и себе, и в записи чужого боя.
   */
  const top = player.y - BODY - 12;
  for (let i = 0; i < player.stack.length; i += 1) {
    const colour = colourOf(player.stack[i]);
    const ox = player.x + (i - (player.stack.length - 1) / 2) * 9;
    const float = Math.sin(world.time * 4 + i) * 1.2;

    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = colour;
    g.globalAlpha = 0.75;
    g.beginPath();
    g.arc(ox, top + float, 5, 0, 6.29);
    g.fill();
    g.restore();

    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(ox, top + float, 1.8, 0, 6.29);
    g.fill();
  }

  if (player.chargeLeft > 0) {
    const fill = 1 - player.chargeLeft / CHARGE_STEP;
    const ox = player.x + (player.stack.length - (player.stack.length - 1) / 2) * 9 - 4;
    g.strokeStyle = colourOf(player.charging);
    g.lineWidth = 2;
    g.beginPath();
    g.arc(ox, top, 5, -Math.PI / 2, -Math.PI / 2 + fill * 6.28);
    g.stroke();
  }
}
