/*
 * Враги: «видит ли» (sees) и главный разум врага thinkEnemy — состояния idle, alert, chase, down.
 */

import { HAB } from '../hab/hab.js';
import { BODY, WEAPONS, angleDelta, turnToward, hasSight, hasShot, emitNoise, tileIndex, TILE_SIZE } from '../world.js';
import { burningIndex } from '../field.js';
import { canSee } from '../vendor/stels-ii@1.0.0/vision.js';
import { sightMul } from '../vendor/stels-ii@1.0.0/alarm.js';
import { GUARD, INVESTIGATE } from '../vendor/stels-ii@1.0.0/tuning.js';
import { glanceAngle } from '../vospriyatie/svideteli.js';
import { taskStep, learnFear } from '../podgotovka.js';
import { tendStep } from '../vospriyatie/reakcii.js';
import { SIGHT_RANGE, SIGHT_HALF, FEEL_RANGE, NOTICE_TIME, FORGET_TIME } from './konstanty.js';
import { watchNotice, homeStep, flowStepToward, fireAhead, pathStep, wary, lineHazard } from './dozor.js';
import { flowStep } from './volna.js';
import { geroyUkryt } from '../zakon/ubezhishche.js';
import { mnozhitelZametit } from '../pamyat/proshchenie.js';

function sees(world, enemy, target) {
  const dx = target.x - enemy.x;
  const dy = target.y - enemy.y;
  const dist = Math.hypot(dx, dy);
  if (dist > SIGHT_RANGE) return false;

  const toTarget = Math.atan2(dy, dx);
  const inCone = Math.abs(angleDelta(enemy.angle, toTarget)) < SIGHT_HALF;
  if (!inCone && dist > FEEL_RANGE) return false;

  return hasSight(world, enemy.x, enemy.y, target.x, target.y);
}


/* Приход обходчика на точку (журнал Сергея 22.10). PRIHOD.pryamo = false —
   поломка проверки tests/dozor-obhod.mjs: снова «на осмотр» у каждой точки. */
export const PRIHOD = { pryamo: true };


export function thinkEnemy(world, enemy, dt, speed) {
  const player = world.player;
  const result = { vx: 0, vy: 0, attack: false };

  /*
   * Заряженного видно издалека: стек горит над головой. Спрятать силу
   * нельзя — значит, на неё отвечают: громила ускоряется, чтобы достать
   * до выстрела, стрелок жмёт на спуск раньше.
   */
  const charged = player.stack && player.stack.length >= 2;

  /*
   * Этаж с дозором («Башня», флаг `watchful`) видит глазами МГС: конус
   * 55°, 7 клеток, чутьё спиной на клетку (src/vendor/stels-ii@1.0.0/vision.js,
   * дословно). Пар и пыль прячут сами — луч МГС здесь ходит через наш
   * hasSight. Остальные этажи смотрят прежним кругом в 110° и 300 px.
   */
  const watch = world.trevoga;
  /* Дом должника прячет (src/zakon/ubezhishche.js): в доме героя не видно. */
  const visible = player.alive && !geroyUkryt(world) && (watch
    ? canSee(world, enemy, player, sightMul(watch))
    : sees(world, enemy, player));
  const dist = Math.hypot(player.x - enemy.x, player.y - enemy.y);
  const toPlayer = Math.atan2(player.y - enemy.y, player.x - enemy.x);

  if (watch) watchNotice(world, enemy, visible, dist, dt);

  /*
   * Пока на этаже никто не умер, игрок для них — прохожий. Не «замечают,
   * но терпят», а не обращают внимания вовсе: ни разворота вслед, ни
   * подхода. Раньше они провожали взглядом, и это читалось как слежка —
   * будто тебя уже раскусили и вот-вот бросятся, хотя ты ничего не сделал.
   * Тихая половина игры от этого не работала: подкрадываться незачем,
   * если на тебя и так смотрят все.
   *
   * Внимание начинается с преступления, а не с присутствия.
   */
  if (watch) {
    /* Внимание на этаже с дозором считает watchNotice выше — по МГС. */
  } else if (visible && !world.engaged) {
    enemy.notice = 0;
  } else if (visible) {
    enemy.notice = (enemy.notice || 0) + dt;
    if (enemy.notice > NOTICE_TIME * mnozhitelZametit(world) && enemy.state !== 'chase') {
      enemy.state = 'chase';
      enemy.lost = 0;
      /* Крик — это тоже шум: одного увидевшего хватает, чтобы сбежался этаж. */
      emitNoise(world, enemy.x, enemy.y, 240, 'shout');
      world.events.push({ type: 'spot' });
    }
  } else {
    enemy.notice = Math.max(0, (enemy.notice || 0) - dt * 1.6);
  }

  /* Провожают взглядом: тихая фаза не должна выглядеть слепотой. */
  if (enemy.watching > 0) {
    enemy.watching -= dt;
    enemy.angle = turnToward(enemy.angle, toPlayer, dt * 3);
  }

  /*
   * ПОРУЧЕНИЕ (05.10, src/podgotovka.js): тушить, за плащом, намочить
   * плащ. Идёт, пока страж свободен — стоит на посту или возвращается
   * на него. Увидел игрока, услышал шум, лёг — поручение снимает
   * podgotovka.js, и дальше всё как было.
   */
  /* Будит спящего своего (06.10, п.3.10; src/vospriyatie/reakcii.js):
     идёт к нему, трясёт, будит — тогда ПОИСК. Сорвать может погоня. */
  if (enemy.tend && enemy.state !== 'chase') {
    const move = tendStep(world, enemy, dt, speed);
    if (move) return { ...result, ...move };
  }

  if (enemy.task && (enemy.state === 'idle' || (enemy.state === 'alert' && !enemy.heard))) {
    const move = taskStep(world, enemy, dt, speed);
    if (move) return { ...result, ...move };
  }

  switch (enemy.state) {

    case 'idle': {
      /*
       * Дозорный держит пост: стоит там, где поставлен, и смотрит туда,
       * куда поставлен (МГС — пост без осмотра). Сдвинули с места —
       * идёт обратно тем же шагом, что на шум. Блуждающий взгляд ниже
       * для дозора не годится: конус, который через минуту смотрит
       * куда угодно, не выучить, а стелс и есть выучить и обойти.
       */
      if (watch && enemy.post) {
        if (enemy.heard) { enemy.state = 'alert'; break; }
        const away = Math.hypot(enemy.post.x - enemy.x, enemy.post.y - enemy.y);
        /* Распорядок (06.10, п.3.13; src/rasporyadok.js) переставил пост —
           идёт на новую точку спокойно, своим путём, а не «на осмотр». */
        if (away > 6 && enemy.patrolWalk) {
          const step = homeStep(world, enemy);
          if (step) {
            result.vx = step.x * speed.walk;
            result.vy = step.y * speed.walk;
            enemy.angle = turnToward(enemy.angle, Math.atan2(step.y, step.x), dt * 6);
            break;
          }
          /*
           * Последние шаги до точки обхода — в её же клетке, где путь по
           * клеткам уже кончился (homeStep → null). До 22.10 дозорный тут
           * переходил «на осмотр» (alert): на 0,2 с вспыхивал «?» над
           * головой и жёлтый конус, и так у каждого обходчика на каждой
           * точке — журнал Сергея 22.10: 460 строк post↔domoy из 512. Теперь
           * доходит прямо и спокойно, не быстрее, чем дошёл бы за кадр.
           */
          if (PRIHOD.pryamo && away <= TILE_SIZE * 1.5) {
            const v = Math.min(speed.walk, away / Math.max(dt, 1e-6));
            const ux = (enemy.post.x - enemy.x) / away, uy = (enemy.post.y - enemy.y) / away;
            result.vx = ux * v;
            result.vy = uy * v;
            enemy.angle = turnToward(enemy.angle, Math.atan2(uy, ux), dt * 6);
            break;
          }
          enemy.patrolWalk = false;
        }
        if (away > 6) { enemy.state = 'alert'; enemy.search = INVESTIGATE; break; }
        /* Пост с оглядкой (щитоносец у ядра) раз в минуту смотрит назад —
           на то, что стережёт спиной (src/vospriyatie/svideteli.js). */
        const glance = glanceAngle(world, enemy.post);
        /* Предупредил (лестница реакции, tolchok.js) — смотрит вслед, а не
           на пост: «проходи» говорят в лицо. */
        if (!(enemy.watching > 0)) enemy.angle = turnToward(enemy.angle, glance ?? enemy.post.angle, dt * GUARD.turnRate);
        break;
      }

      /* Взгляд гуляет: неподвижный конус читается как слепое пятно. */
      enemy.think -= dt;
      if (enemy.think <= 0) {
        enemy.think = 1.4 + Math.random() * 2.2;
        enemy.lookAt = enemy.angle + (Math.random() - 0.5) * 2.4;
      }
      if (enemy.lookAt !== undefined) enemy.angle = turnToward(enemy.angle, enemy.lookAt, dt * 1.6);

      if (enemy.heard) enemy.state = 'alert';
      break;
    }

    case 'alert': {
      const point = enemy.heard || enemy.home;
      const gap = Math.hypot(point.x - enemy.x, point.y - enemy.y);

      /*
       * Дозорный, вернувшийся на пост, — снова дозорный. Возвращается он
       * точно, до шести пикселей, а не «примерно» (26, как к месту шума):
       * пост на полклетки в сторону — это конус на полклетки в сторону, и
       * выученный проход переставал быть проходом после первой проверки.
       */
      const arrive = watch && !enemy.heard ? 6 : 26;
      if (watch && !enemy.heard && gap <= arrive) {
        enemy.state = 'idle';
        break;
      }

      if (gap > arrive) {
        /* Домой дозорный идёт по своему пути, а не по прямой: свой пост он
           знает, и упереться в стену по дороге на пост — не «осмотреться»,
           а застрять навсегда (так и вышло: страж, зашедший на шум в
           боковую, стоял у стены прохода до конца прогона). */
        const step = watch && !enemy.heard
          ? (homeStep(world, enemy) || flowStepToward(world, enemy, point, true))
          : flowStepToward(world, enemy, point, Boolean(watch));

        /*
         * В огонь дозорный не идёт. Пришёл на треск горящего амбара —
         * встаёт у края и смотрит в пламя, сколько смотрел бы на месте
         * шума, а потом возвращается на пост. Без этого приманка
         * превращалась в ловушку: страж шёл точно в центр стога (треск
         * соломы ведёт без разброса, emitNoise), сгорал, и смерть на
         * глазах второго поднимала тревогу — хитрость становилась
         * убийством. Волна погони (buildFlowField) огонь и так обходит:
         * здесь то же правило, только для шага на шум.
         */
        if (watch && (!step || fireAhead(world, enemy, step))) {
          /* Упёрся в пламя по дороге — запомнил: огонь на пути тоже
             учит обходить (05.10). Только обходить: тушить и бегать за
             плащом учит лишь то, что сделали с СВОИМ (podgotovka.js). */
          if (step && burningIndex(world, tileIndex(world, enemy.x + step.x * (BODY + 10), enemy.y + step.y * (BODY + 10)))) {
            learnFear(world, enemy, 'fire', 'ogon');
          }
          enemy.angle = turnToward(enemy.angle, Math.atan2(point.y - enemy.y, point.x - enemy.x), dt * GUARD.turnRate);
          /* Хаб: у огня стража смотрит дольше (HAB.uOgnya) — окно отвлечения
             новичку 3–5 с было мало (приёмка 07.12). Вне хаба — как было. */
          /* В деревне хаба — как вне хаба (19.12, альфа Д7): треск пламени
             освежает «услышал» раньше, чем медленный отсчёт доходил до нуля, —
             страж смотрел в огонь, пока тот не гас, и не шёл тушить: пост ворот
             Двора не уходил за водой и за 150 с (tests/alfa-skvoznoy.mjs,
             набор B 0/3 → 3/3). Уход за водой — окно шире, чем долгий взгляд.
             Медленный взгляд остаётся в местах хаба (Сторожка, Двор, Свеча). */
          const medlenno = world.hab && !(world.level && world.level.derevnya2);
          enemy.search = (enemy.search ?? INVESTIGATE) - dt * (medlenno ? HAB.uOgnya : 1);
          if (enemy.search <= 0) { enemy.heard = null; enemy.search = INVESTIGATE; }
          break;
        }

        result.vx = step.x * speed.walk * 1.25;
        result.vy = step.y * speed.walk * 1.25;
        enemy.angle = turnToward(enemy.angle, Math.atan2(step.y, step.x), dt * 6);
        enemy.search = watch ? INVESTIGATE : 2.6;

        /*
         * Застрял по дороге на шум — осматривается оттуда (04.10). Шаг на
         * шум сбрасывал отсчёт осмотра каждый кадр, и дозорный, упёршийся
         * в напарника у угла, стоял «настороже» до конца этажа: так двое
         * из подвала «Башни» сошлись у смятого стока и не вернулись на
         * посты за 70 с (tests/lestnica.mjs, «тихо», зерно 12). Три
         * секунды без сближения с местом шума — значит, дальше не пройти.
         */
        if (watch && enemy.heard) {
          if (enemy.stallFor !== enemy.heard || gap < (enemy.stallGap ?? Infinity) - 2) {
            enemy.stallFor = enemy.heard;
            enemy.stallGap = gap;
            enemy.stall = 0;
          } else {
            enemy.stall = (enemy.stall || 0) + dt;
            if (enemy.stall > 3) {
              enemy.heard = null;
              enemy.search = INVESTIGATE;
              enemy.stall = 0;
              enemy.stallGap = Infinity;
            }
          }
        }
      } else if (watch) {
        /* Дошёл до места шума — осматривается (МГС: investigate 2.8 с) и
           возвращается на пост: heard гаснет, и та же ветка ведёт домой. */
        /* zaderzhka — позвали по делу (src/mir/grohot.js, зов жителя Двора):
           у точки задерживается во столько раз дольше. */
        enemy.search = (enemy.search ?? INVESTIGATE) - dt / (enemy.zaderzhka || 1);
        enemy.angle += Math.sin(world.time * 2.2 + enemy.home.x) * dt * 2.2;
        if (enemy.search <= 0) {
          enemy.heard = null;
          enemy.search = INVESTIGATE;
          enemy.zaderzhka = 0;
        }
      } else {
        enemy.search = (enemy.search ?? 2.6) - dt;
        enemy.angle += Math.sin(world.time * 2.2 + enemy.home.x) * dt * 2.2;
        if (enemy.search <= 0) {
          enemy.heard = null;
          enemy.state = 'idle';
          enemy.think = 0.4;
        }
      }
      break;
    }

    /*
     * ОБЫСК (слой «в»): донесли или нашли пропажу — идти на место своим
     * путём (поиском по клеткам, как домой), осматриваться, пока ПОИСК МГС
     * не спадёт, и вернуться на пост (ветка alert без точки ведёт домой).
     */
    case 'search': {
      const point = enemy.searchPoint;
      if (!point || world.time > (enemy.searchUntil || 0)
        || (watch && watch.state !== 'search' && watch.state !== 'alert')) {
        enemy.state = 'alert';
        enemy.heard = null;
        enemy.searchPoint = null;
        enemy.search = INVESTIGATE;
        break;
      }
      const gap = Math.hypot(point.x - enemy.x, point.y - enemy.y);
      if (gap > 26) {
        const step = pathStep(world, enemy, point);
        if (step && !fireAhead(world, enemy, step)) {
          result.vx = step.x * speed.walk * 1.25;
          result.vy = step.y * speed.walk * 1.25;
          enemy.angle = turnToward(enemy.angle, Math.atan2(step.y, step.x), dt * 6);
          break;
        }
      }
      enemy.angle += Math.sin(world.time * 2.2 + enemy.home.x) * dt * 2.2;
      break;
    }

    case 'chase': {
      if (!visible) {
        enemy.lost = (enemy.lost || 0) + dt;
        if (enemy.lost > FORGET_TIME) {
          enemy.state = 'alert';
          enemy.heard = { x: player.x, y: player.y };
          enemy.search = 3;
          break;
        }
      } else {
        enemy.lost = 0;
        enemy.lastSeen = { x: player.x, y: player.y };
      }

      const weapon = WEAPONS[enemy.weapon];
      enemy.angle = turnToward(enemy.angle, toPlayer, dt * (visible ? 7 : 3.5));

      if (weapon.kind === 'gun') {
        /*
         * Дальность огня ограничена тем, что игрок видит на своём экране
         * (её сообщает камера). На узком телефоне стрелок подойдёт ближе,
         * на широком мониторе достанет издалека — но выстрела из-за края
         * кадра не будет нигде.
         */
        const reach = Math.min(330, world.viewRadius || 260);

        /* Стрелять можно только туда, куда снаряд долетит: мебель видно
           насквозь, но она держит выстрел, и стол между ними — это повод
           обойти, а не повод расстреливать стол. */
        const shootable = visible && dist < reach
          && hasShot(world, enemy.x, enemy.y, player.x, player.y)
          && Math.abs(angleDelta(enemy.angle, toPlayer)) < 0.2;

        /* Стрелок держит дистанцию: вплотную он беспомощен, и это шанс игрока. */
        if (dist < 90) {
          const away = toPlayer + Math.PI;
          /* Видевший огонь и пятясь в него не шагнёт. */
          if (!(wary(enemy) && lineHazard(world, enemy, away))) {
            result.vx = Math.cos(away) * speed.walk;
            result.vy = Math.sin(away) * speed.walk;
          }
        } else if (!shootable) {
          const step = flowStep(world, enemy)
            || (wary(enemy) ? { x: 0, y: 0 } : { x: Math.cos(toPlayer), y: Math.sin(toPlayer) });
          result.vx = step.x * speed.run;
          result.vy = step.y * speed.run;
        }

        if (shootable && enemy.cooldown <= 0) {
          /* Замах перед выстрелом: у игрока должно быть время уйти с линии. */
          enemy.windup = (enemy.windup || 0) + dt;
          if (enemy.windup > (charged ? 0.3 : 0.42)) {
            enemy.windup = 0;
            result.attack = true;
            enemy.cooldown = 0.9 + Math.random() * 0.5;
          }
        } else {
          enemy.windup = Math.max(0, (enemy.windup || 0) - dt * 2);
        }

        if (enemy.ammo <= 0) {
          /* Патроны кончились — идёт бить прикладом. */
          enemy.weapon = 'bat';
        }
        break;
      }

      const reach = weapon.reach + BODY - 6;
      if (dist > reach) {
        /* Видит — бежит напрямик. Кроме того, кто видел, как жжёт своих:
           напрямик через пламя он не побежит, а обойдёт по своей волне
           или встанет у края (05.10). Невидевший бежит как раньше —
           хоть сквозь огонь. */
        let step = (visible && hasSight(world, enemy.x, enemy.y, player.x, player.y))
          ? { x: Math.cos(toPlayer), y: Math.sin(toPlayer) }
          : (flowStep(world, enemy) || { x: 0, y: 0 });
        if (wary(enemy) && (step.x || step.y) && lineHazard(world, enemy, Math.atan2(step.y, step.x))) {
          step = flowStep(world, enemy) || { x: 0, y: 0 };
        }
        const rush = charged ? 1.14 : 1;
        result.vx = step.x * speed.run * rush;
        result.vy = step.y * speed.run * rush;
        enemy.windup = 0;
      } else if (enemy.cooldown <= 0) {
        enemy.windup = (enemy.windup || 0) + dt;
        if (enemy.windup > 0.22) {
          enemy.windup = 0;
          result.attack = true;
        }
      }
      break;
    }

    default:
      break;
  }

  return result;
}
