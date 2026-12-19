/*
 * ТЕХНОМАГИЯ — мир, часть: snaryady.
 *
 * Снаряды (updateBullets) и всё, что летит само: частицы, гильзы (updateLoose).
 *
 * Перенесено дословно из src/world.js (строки 3172–3355) при разрезке
 * 06.10; world.js остался фасадом и отдаёт те же имена, что и раньше.
 */

import { TILE, TILE_SIZE, blocksMove, blocksShot, breakable } from '../level.js';
import { GROUND, tilesInCircle, addCloud } from '../field.js';
/* Свет МГС (light.js дословно) и наши источники — только на этаже, который
   назвал свои лампы («Башня»); остальные этажи света не получают вовсе. */
import { lampHit } from '../vospriyatie/svet.js';
import { BODY, rand } from './konstanty.js';
import { tileIndex, tileAt } from './setka.js';
import { livingBodies, hitLivingBody } from './telo.js';
import { emitNoise, spark, pop } from './zvuk-chasticy.js';
import { resisted } from './stoikost.js';
import { killPlayer, killEnemy } from './smert.js';
import { novaAt } from './demony.js';
import { hitWorldProp, layDown, land } from './sled.js';
import { shatter } from './cepochka.js';
import { shotOver } from './vysota.js';
/* Снаряд попадает в тело объекта, а не только в клетку (src/obekty/). */
import { puliaVObekt } from '../obekty/vzaimodeystvie.js';
import { otrazit } from './obereg.js';
/* Выстрел в точку: высота на пути и своя клетка (отзыв 22.10, п.19). */
import { vysotaNaPuti, svoyaKletka } from './pricel.js';
/* Воин отбивает чужой снаряд посохом (этап 7, src/voin/otbiv.js). */
import { otbit } from '../voin/otbiv.js';
import { klyuchPosta } from './post-strazha.js';

export const PAR = { on: true, r: 1.8 };

function updateBullets(world, dt) {
  for (const bullet of world.bullets) {
    /* Что изменит этот снаряд, изменено очередью той длины, что его выпустила. */
    world.casting = bullet.from === 'player' ? (bullet.charges || 0) : 0;
    const steps = Math.max(1, Math.ceil(Math.hypot(bullet.vx, bullet.vy) * dt / 6));
    const sx = (bullet.vx * dt) / steps;
    const sy = (bullet.vy * dt) / steps;

    for (let i = 0; i < steps && bullet.life > 0; i += 1) {
      bullet.x += sx;
      bullet.y += sy;
      /* Выстрел в точку (src/mir/pricel.js): высота идёт от героя к точке. */
      if (bullet.z1 !== undefined) bullet.z = vysotaNaPuti(bullet);

      /*
       * Проходимое ломается на лету. Стог не держит снаряд — сквозь него
       * можно и пройти, и выстрелить, — поэтому поджечь его можно только
       * так: проверкой на каждом шагу полёта, а не в точке остановки.
       */
      /* Объект на пути — раньше клетки под ним: бочка, стоящая в
         соломе, принимает плевок на себя, и он кончается на ней. */
      if (world.obekty && world.obekty.length && puliaVObekt(world, bullet)) {
        bullet.life = 0;
        break;
      }

      if (bullet.substance) shatter(world, tileIndex(world, bullet.x, bullet.y), bullet.substance);

      if (bullet.from === 'player' && hitWorldProp(world, bullet)) {
        bullet.life = 0;
        break;
      }

      /* Лампа на стене — предмет на пути снаряда (src/vospriyatie/svet.js). */
      if (bullet.from === 'player' && lampHit(world, bullet, emitNoise)) {
        bullet.life = 0;
        break;
      }

      /*
       * Сигнатура следа: вещество ложится на каждом шагу полёта, а не
       * только там, где снаряд встал. Первые полторы клетки пропускаются —
       * иначе БОРОЗДА поджигает пол ровно под ногами того, кто её нашёл, и
       * награда за находку оказывается смертельной ловушкой.
       */
      if (bullet.trail && bullet.substance
        && Math.hypot(bullet.x - bullet.ox, bullet.y - bullet.oy) > TILE_SIZE * 1.5) {
        layDown(world, tilesInCircle(world, bullet.x, bullet.y, TILE_SIZE * 0.6),
          bullet.substance, null);
      }

      const tile = tileAt(world, bullet.x, bullet.y);

      if (breakable(tile)) {
        world.tiles[tileIndex(world, bullet.x, bullet.y)] = TILE.FLOOR;
        spark(world, bullet.x, bullet.y, Math.atan2(sy, sx), 2.2, 14, '#9be7ff', 200);
        emitNoise(world, bullet.x, bullet.y, 300, 'glass');
        world.fx.shake = Math.max(world.fx.shake, 3);
        world.events.push({ type: 'glass' });
        /* Витрина запечена в статический слой — его придётся собрать заново. */
        world.rebake = true;
        continue;
      }

      /* С крыши — поверх крыши и бочек (src/mir/vysota.js, shotOver). */
      if (blocksShot(tile) && !shotOver(world, tile, bullet.z || 0) && !svoyaKletka(world, bullet, bullet.x, bullet.y)) {
        /* Предмет своей стихии не держит снаряд: он от него и ломается. */
        if (bullet.substance
          && shatter(world, tileIndex(world, bullet.x, bullet.y), bullet.substance)) {
          continue;
        }

        /* Пробой сносит мебель и идёт дальше — на то он и пробой. */
        if (bullet.breaks && tile === TILE.TABLE) {
          world.tiles[tileIndex(world, bullet.x, bullet.y)] = TILE.FLOOR;
          world.rebake = true;
          spark(world, bullet.x, bullet.y, Math.atan2(sy, sx), 2, 10, '#ff9b52', 190);
          continue;
        }
        spark(world, bullet.x, bullet.y, Math.atan2(-sy, -sx), 1.1, 5, '#ffe06b', 150);
        pop(world, bullet.x, bullet.y, 5, bullet.colour ? '255,255,255' : '255,224,107');
        bullet.life = 0;
        break;
      }

      /*
       * ВОДА, ВЛЕТЕВШАЯ В ОГОНЬ, В НЁМ И ГАСНЕТ (04.10, лестница: огонь в
       * проходе к мастерской стал шириной в три клетки, п.5 отзыва). До
       * этого плевок воды пролетал над горящим полом и ложился там, где
       * кончалась его дальность, — залить огонь в открытом проходе можно
       * было, только угадав дальность полёта, которую глазом не прочесть.
       * Теперь снаряд, в котором есть «гасит» и нет «жжёт», садится в
       * первую горящую клетку на пути — и гасит её своим пятном. Своя
       * клетка не в счёт: под ногами горящего вода ляжет, как ложилась.
       */
      if (bullet.from === 'player' && bullet.substance && bullet.substance.traits.douse
        && !bullet.substance.traits.burn
        && Math.hypot(bullet.x - bullet.ox, bullet.y - bullet.oy) > TILE_SIZE * 0.75
        && world.ground[tileIndex(world, bullet.x, bullet.y)] === GROUND.FIRE) {
        bullet.life = 0;
        break;
      }

      /*
       * ОГОНЬ, ВЛЕТЕВШИЙ В МАСЛО, В НЁМ И САДИТСЯ (04.12, зеркало правила
       * воды выше; DOS2/BG3 — поверхность поджигают выстрелом). До этого
       * плевок огня пролетал над лужей и ложился за ней: засада маслом на
       * патруль удавалась в 3 партиях из 6 — только когда снаряд попадал в
       * самого стража (tests/zasada-maslo.mjs, «пожар до 0»). Что масло
       * горит и бежит — модуль khimiya (maslo.js); здесь только где сел снаряд.
       * Поломка для проверки: убрать эту проверку — tests/zasada-maslo.mjs краснеет.
       */
      if (bullet.from === 'player' && bullet.substance && bullet.substance.traits.burn
        && Math.hypot(bullet.x - bullet.ox, bullet.y - bullet.oy) > TILE_SIZE * 0.75
        && world.ground[tileIndex(world, bullet.x, bullet.y)] === GROUND.OIL) {
        bullet.life = 0;
        break;
      }

      const angle = Math.atan2(sy, sx);

      if (bullet.from === 'player') {
        const struck = livingBodies(world)
          .filter((body) => Math.hypot(body.x - bullet.x, body.y - bullet.y) < BODY + 1)
          .sort((a, b) => Math.hypot(a.x - bullet.x, a.y - bullet.y)
            - Math.hypot(b.x - bullet.x, b.y - bullet.y));
        for (const body of struck) {
          /* Оберег Шептунов возвращает молнию в стрелка (src/mir/obereg.js). */
          if (otrazit(world, body, bullet)) { bullet.life = 0; break; }
          /* Отбитое воином попало (src/voin/otbiv.js) — квестам и счёту. */
          if (bullet.otbit > 0) {
            world.events.push({
              type: 'voin-otbitoe', popal: world.enemies.includes(body) ? 'strazh' : 'zhitel',
              post: klyuchPosta(body), x: body.x, y: body.y,
            });
          }
          /* ВОДА В ГОРЯЩЕГО — ПАР (04.12, связка «масло → огонь → вода»):
             облако вокруг тела, пар держит взгляд (field.js, cloudsBlock) —
             горящий страж слепнет на время облака. Промасленного вода не
             тушит (razryad.js), но пар даёт и он. До этого пар был только у
             горящего, шагнувшего в лужу. Поломка для проверки: PAR.on = false
             (tests/par-oslepleniye.mjs). */
          if (PAR.on && (body.burning || 0) > 0 && bullet.substance && bullet.substance.traits.douse
            && !bullet.substance.traits.burn) {
            addCloud(world, body.x, body.y, TILE_SIZE * PAR.r, 'steam');
            world.events.push({ type: 'par', x: body.x, y: body.y });
          }
          hitLivingBody(world, body, angle, bullet.weapon === 'daemon' ? 'daemon' : 'bullet',
            { by: 'player', weapon: bullet.weapon, elements: bullet.elements,
              form: bullet.form,
              traits: bullet.substance ? bullet.substance.traits : null });

          if (bullet.pierce > 0) { bullet.pierce -= 1; continue; }
          bullet.life = 0;
          break;
        }
      } else {
        const player = world.player;
        if (player.alive && Math.hypot(player.x - bullet.x, player.y - bullet.y) < BODY + 1) {
          /* Отбит: летит назад «своим» — со следующего кадра, новой скоростью. */
          if (otbit(world, bullet)) break;
          killPlayer(world, angle, 'shot');
          bullet.life = 0;
        }
        /* Своих тоже задевает: чужая пуля в спину товарища — честный трофей. */
        for (const enemy of world.enemies) {
          if (!enemy.alive || bullet.life <= 0) continue;
          if (Math.hypot(enemy.x - bullet.x, enemy.y - bullet.y) >= BODY + 1) continue;
          if (!resisted(world, enemy, angle, { elements: bullet.elements })) {
            killEnemy(world, enemy, angle, 'bullet', { by: 'enemy', weapon: bullet.weapon });
          }
          bullet.life = 0;
        }
      }
    }

    bullet.life -= dt;

    /*
     * Снаряд кончился — вещество осталось. Одна дверь на все способы
     * кончиться (стена, тело, время), иначе половина попаданий не
     * оставляла бы следа, и правило «вещество живёт после удара»
     * работало бы через раз.
     */
    if (bullet.substance && bullet.life <= 0 && !bullet.landed) {
      bullet.landed = true;

      if (bullet.nova) {
        novaAt(world, bullet.nova, bullet.x, bullet.y, false);
      } else {
        const reach = bullet.substance.traits.reach || 1;
        land(world, tilesInCircle(world, bullet.x, bullet.y, TILE_SIZE * 0.9 * reach),
          bullet.substance, { x: bullet.x, y: bullet.y, r: TILE_SIZE * 1.2 });
      }
    }
  }

  world.casting = 0;
  world.bullets = world.bullets.filter((b) => b.life > 0);
}


function updateLoose(world, dt) {
  for (const ring of world.pops) ring.life -= dt;
  world.pops = world.pops.filter((ring) => ring.life > 0);

  for (const blast of world.blasts) blast.life -= dt;
  world.blasts = world.blasts.filter((blast) => blast.life > 0);

  for (const particle of world.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= 0.9;
    particle.vy *= 0.9;
    particle.life -= dt;
    if (particle.wet && particle.life <= 0 && !blocksMove(tileAt(world, particle.x, particle.y))) {
      world.decals.push({ x: particle.x, y: particle.y, r: rand(1.5, 3.5), a: rand(0.25, 0.5) });
    }
  }
  world.particles = world.particles.filter((p) => p.life > 0);

  for (const casing of world.casings) {
    casing.x += casing.vx * dt;
    casing.y += casing.vy * dt;
    casing.vx *= 0.87;
    casing.vy *= 0.87;
    casing.angle += casing.spin * dt;
    casing.life -= dt;
  }
  world.casings = world.casings.filter((c) => c.life > 0);
}

/* Для соседних файлов мира (src/mir/); наружу через world.js не выходят. */
export { updateBullets, updateLoose };
