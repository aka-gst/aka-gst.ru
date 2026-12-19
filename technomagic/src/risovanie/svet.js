/*
 * ТЕХНОМАГИЯ — отрисовка. Свет и ночь: слой света, пятна источников, покров «Башни» и то, что
 * рисуется поверх ночи (взгляд стражи, монеты, метки). Читает размеры и
 * холсты из общего объекта st (его создаёт createRenderer в render.js),
 * поэтому устроен фабрикой createSvet(st), а не набором функций.
 */

import { TILE, TILE_SIZE } from '../level.js';
import { BODY } from '../world.js';
import { colourOf } from '../vendor/khimiya@1.4.1/magic.js';
import { GROUND, FIRE_CATCH } from '../field.js';
import { lightPools, POOL_CORE } from '../vidimost.js';
import { HALF, hasLamp, hexToRgba } from './osnova.js';
import { drawCoins, drawSearchSpots, drawAlertMarks, drawTalkMarks } from './metki.js';
import { drawSightCones } from './figury.js';

export function createSvet(st) {
  const { canvas, ctx, lightLayer, lightCtx } = st;

  /* =======================================================
     КАДР
     ======================================================= */

  /*
   * Свет.
   *
   * Ночь здесь не палитра, а слой: поверх кадра ложится тьма, и источники
   * прожигают в ней дыры. Разница с прежним «нарисуем пятно под фонарём»
   * принципиальная. Раньше пятна светлели поверх, и без источника было
   * ровно так же светло; теперь без источника темно, и фонарь, костёр или
   * собственный посох — единственное, что видно.
   *
   * Это же чинит и то, ради чего затевалось поле: пожар освещает комнату,
   * и по зареву видно, что где-то горит, — раньше об этом сообщала только
   * сама клетка, на которую надо было смотреть.
   */
  const NIGHT = 'rgba(3,9,10,0.82)';

  function collectLights(world, theme, camX, camY, halfW, halfH) {
    const lights = [];
    const near = (x, y, pad) => Math.abs(x - camX) < halfW + pad
      && Math.abs(y - camY) < halfH + pad;
    const add = (x, y, r, colour, power) => lights.push({ x, y, r, colour, power });

    /* Фонари на оградах — единственный неподвижный свет в кадре. На этаже
       с настоящим светом их нет (см. drawWorldLamps): там светит svet.js. */
    for (let ty = 0; ty < (world.lights ? 0 : world.h); ty += 1) {
      for (let tx = 0; tx < world.w; tx += 1) {
        if (world.tiles[ty * world.w + tx] !== TILE.WALL || !hasLamp(tx, ty)) continue;
        const x = tx * TILE_SIZE + HALF;
        const y = ty * TILE_SIZE + HALF;
        if (near(x, y, 200)) add(x, y, 165, theme.wallEdge, 0.72);
      }
    }

    /* Огонь на полу. Клеток бывает много, поэтому светит каждая вторая:
       на глаз разницы нет, а градиентов вдвое меньше. */
    if (world.ground) {
      for (let i = 0; i < world.ground.length; i += 2) {
        if (world.ground[i] !== GROUND.FIRE) continue;
        const x = (i % world.w) * TILE_SIZE + HALF;
        const y = ((i / world.w) | 0) * TILE_SIZE + HALF;
        if (!near(x, y, 160)) continue;
        const caught = Math.min(1, world.groundAge[i] / FIRE_CATCH);
        add(x, y, 105 + Math.random() * 25, '#ff7a2a', 0.45 + caught * 0.5);
      }
    }

    /* Заряженный маг светит сам — и потому в темноте заметен первым. */
    const player = world.player;
    if (player.alive) {
      const held = player.chargeLeft > 0 ? colourOf(player.charging)
        : (player.stack.length ? colourOf(player.stack[player.stack.length - 1]) : '#9df9ff');
      add(player.x, player.y, 155,
        held, Math.min(1, 0.55 + player.stack.length * 0.15));
    }

    for (const enemy of world.enemies) {
      if (!enemy.alive || !near(enemy.x, enemy.y, 120)) continue;
      const colour = enemy.resist ? colourOf(enemy.resist)
        : (enemy.element ? colourOf(enemy.element) : null);
      if (colour) add(enemy.x, enemy.y, 74, colour, 0.5);
      if (enemy.burning > 0) add(enemy.x, enemy.y, 115, '#ff7a2a', 0.9);
    }

    for (const bullet of world.bullets) {
      if (!near(bullet.x, bullet.y, 100)) continue;
      add(bullet.x, bullet.y, bullet.nova ? 135 : 82, bullet.colour || '#ffe06b', 0.8);
    }

    for (const blast of world.blasts) {
      const fade = Math.max(0, blast.life / blast.span);
      if (fade <= 0) continue;
      add(blast.x, blast.y, (blast.radius || blast.reach || 120) * 1.7,
        blast.tint || blast.colour || '#ffffff', fade);
    }

    /*
     * Больше двух десятков источников в кадре не нужно и вредно: каждый —
     * это два радиальных градиента, а на глаз двадцать пятый костёр уже не
     * различить. Оставляем ближние к камере.
     */
    if (lights.length > 22) {
      lights.sort((a, b) => (Math.hypot(a.x - camX, a.y - camY)
        - Math.hypot(b.x - camX, b.y - camY)));
      lights.length = 22;
    }

    return lights;
  }

  /*
   * Свет считается вполовину меньше кадра и растягивается обратно.
   *
   * Пятно света — это мягкое размытое ничто; половина разрешения на нём не
   * видна вообще, а работы вчетверо меньше. На телефоне это разница между
   * игрой и слайд-шоу: два полноэкранных прохода с десятками радиальных
   * градиентов — самое дорогое, что вообще делает кадр.
   */
  const LIGHT_SCALE = 0.5;

  /* Ночь снята до отдельной работы по освещению: см. drawLights. */
  const DARKNESS = false;

  function drawLights(world, theme, camX, camY, zoom, shakeX, shakeY, halfW, halfH) {
    /*
     * Затемнение выключено. Ночь давала настроение и отнимала игру: на
     * телефоне поле уходило почти в чёрное, и предметы, ради которых сюда
     * и целятся, приходилось угадывать. Цветной проход остался — он
     * только добавляет свет и ничего не прячет, поэтому огонь и разряд
     * по-прежнему подсвечивают своё.
     *
     * Освещение вернётся отдельной работой: тьма имеет смысл, только если
     * в ней видно, что важно, а это надо делать нарочно, а не остатком
     * от полноэкранной заливки.
     */
    if (!DARKNESS) { drawLightColour(world, theme, camX, camY, zoom, shakeX, shakeY, halfW, halfH); return; }

    const lw = Math.max(1, Math.round(canvas.width * LIGHT_SCALE));
    const lh = Math.max(1, Math.round(canvas.height * LIGHT_SCALE));
    if (lightLayer.width !== lw || lightLayer.height !== lh) {
      lightLayer.width = lw;
      lightLayer.height = lh;
    }

    const g = lightCtx;
    const scale = st.dpr * LIGHT_SCALE;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, st.viewW, st.viewH);
    g.fillStyle = NIGHT;
    g.fillRect(0, 0, st.viewW, st.viewH);

    const lights = collectLights(world, theme, camX, camY, halfW, halfH);

    g.save();
    g.translate(st.viewW / 2, st.viewH / 2);
    g.scale(zoom, zoom);
    g.translate(-camX + shakeX, -camY + shakeY);

    /* Дыры в темноте. Мягкий край обязателен: резкий круг читается как
       дырка в бумаге, а не как свет. */
    g.globalCompositeOperation = 'destination-out';
    for (const light of lights) {
      const power = Math.min(1, light.power);
      const grad = g.createRadialGradient(light.x, light.y, 1, light.x, light.y, light.r);
      grad.addColorStop(0, `rgba(0,0,0,${power})`);
      grad.addColorStop(0.45, `rgba(0,0,0,${power * 0.55})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.fillRect(light.x - light.r, light.y - light.r, light.r * 2, light.r * 2);
    }
    g.restore();

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(lightLayer, 0, 0, canvas.width, canvas.height);

    drawLightColour(world, theme, camX, camY, zoom, shakeX, shakeY, halfW, halfH, lights);
  }

  /*
   * НОЧЬ «БАШНИ» (слой «б», 03.10)
   * -------------------------------------------------------
   * Общее затемнение выше выключено, и правильно: тьма ради настроения
   * отнимала игру. Здесь другая тьма — правило. На этаже с настоящим
   * светом (world.lights) ночь — `ambient` 0, и страж во тьме видит на
   * клетку, а на свету на семь. Если этого не показать, пятно лампы
   * остаётся невидимой ловушкой.
   *
   * Поэтому покров ложится не в чёрное, а в полутьму (NIGHT_VEIL): поле
   * читается, предметы видны, — а пятна прожигаются в нём ровно той
   * формой, которую считает свет МГС (vidimost.js, lightPools: лучи
   * lightShape, укороченные о стены), и ровно той яркостью: полная до
   * POOL_CORE радиуса, дальше к нулю, как contribution в light.js.
   */
  const NIGHT_VEIL = 'rgba(2,5,14,0.6)';

  const POOL_COLOUR = { lamp: '#ffd9a0', fire: '#ff7a2a', candle: '#ffb347' };

  function poolPath(g, pool) {
    g.beginPath();
    pool.rays.forEach((ray, i) => {
      const x = pool.x + Math.cos(ray.a) * ray.d;
      const y = pool.y + Math.sin(ray.a) * ray.d;
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    });
    g.closePath();
  }

  function drawNight(world, theme, camX, camY, zoom, shakeX, shakeY, halfW, halfH) {
    const lw = Math.max(1, Math.round(canvas.width * LIGHT_SCALE));
    const lh = Math.max(1, Math.round(canvas.height * LIGHT_SCALE));
    if (lightLayer.width !== lw || lightLayer.height !== lh) {
      lightLayer.width = lw;
      lightLayer.height = lh;
    }
    const pools = lightPools(world, { x: camX, y: camY, r: Math.hypot(halfW, halfH) });

    const g = lightCtx;
    const scale = st.dpr * LIGHT_SCALE;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, st.viewW, st.viewH);
    g.fillStyle = NIGHT_VEIL;
    g.fillRect(0, 0, st.viewW, st.viewH);

    g.save();
    g.translate(st.viewW / 2, st.viewH / 2);
    g.scale(zoom, zoom);
    g.translate(-camX + shakeX, -camY + shakeY);
    g.globalCompositeOperation = 'destination-out';
    for (const pool of pools) {
      g.save();
      poolPath(g, pool);
      g.clip();
      const grad = g.createRadialGradient(pool.x, pool.y, 0, pool.x, pool.y, pool.r);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(POOL_CORE, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.fillRect(pool.x - pool.r, pool.y - pool.r, pool.r * 2, pool.r * 2);
      g.restore();
    }
    g.restore();

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(lightLayer, 0, 0, canvas.width, canvas.height);

    /* Цвет пятна — тёплый у лампы, оранжевый у огня, — и кромка: где
       кончается свет, видно и там, где пол сам светлый. */
    ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
    ctx.save();
    ctx.translate(st.viewW / 2, st.viewH / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX + shakeX, -camY + shakeY);
    for (const pool of pools) {
      const colour = POOL_COLOUR[pool.kind] || POOL_COLOUR.lamp;
      ctx.save();
      poolPath(ctx, pool);
      ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      const grad = ctx.createRadialGradient(pool.x, pool.y, 0, pool.x, pool.y, pool.r);
      grad.addColorStop(0, hexToRgba(colour, 0.2));
      grad.addColorStop(POOL_CORE, hexToRgba(colour, 0.14));
      grad.addColorStop(1, hexToRgba(colour, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(pool.x - pool.r, pool.y - pool.r, pool.r * 2, pool.r * 2);
      ctx.restore();
      if (pool.kind === 'lamp') {
        ctx.save();
        poolPath(ctx, pool);
        ctx.setLineDash([3, 6]);
        ctx.strokeStyle = hexToRgba(colour, 0.32);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();

    drawLightColour(world, theme, camX, camY, zoom, shakeX, shakeY, halfW, halfH);
  }

  /*
   * Поверх ночи — то, что игрок обязан видеть и в темноте: где его увидят
   * (взгляд стражи). Это разметка, а не свет: под покровом её бы не было.
   */
  function drawOverNight(world, camX, camY, zoom, shakeX, shakeY, halfW, halfH) {
    ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
    ctx.save();
    ctx.translate(st.viewW / 2, st.viewH / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX + shakeX, -camY + shakeY);
    drawSightCones(ctx, world, { x: camX, y: camY, r: Math.hypot(halfW, halfH) });
    drawSearchSpots(ctx, world);
    drawCoins(ctx, world);
    drawAlertMarks(ctx, world, zoom);
    drawTalkMarks(ctx, world, zoom);

    /* Кольцо героя — и во тьме: найти себя в кадре — первая задача, а
       под покровом свой маг сливается с полом. Кольцо — не свет: по нему
       не судят, видно ли тебя, для этого прибор в HUD. */
    const p = world.player;
    if (p.alive) {
      ctx.save();
      ctx.strokeStyle = 'rgba(157,249,255,0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, BODY + 8, 0, 6.29);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  /*
   * Проход цветом. Тьма показывает, где светло; этот проход — каким оно
   * светится. Без него огонь и разряд освещают одинаково белым, и цвет
   * стихии, главный язык игры, пропадает.
   *
   * Он только добавляет свет, поэтому работает и без затемнения: горящая
   * лужа отсвечивает оранжевым на светлом полу ровно так же.
   */
  function drawLightColour(world, theme, camX, camY, zoom, shakeX, shakeY, halfW, halfH, ready) {
    const lights = ready || collectLights(world, theme, camX, camY, halfW, halfH);

    ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
    ctx.save();
    ctx.translate(st.viewW / 2, st.viewH / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX + shakeX, -camY + shakeY);
    ctx.globalCompositeOperation = 'lighter';
    for (const light of lights) {
      const grad = ctx.createRadialGradient(light.x, light.y, 1, light.x, light.y, light.r);
      grad.addColorStop(0, hexToRgba(light.colour, 0.15 * Math.min(1, light.power)));
      grad.addColorStop(1, hexToRgba(light.colour, 0));
      ctx.fillStyle = grad;
      ctx.fillRect(light.x - light.r, light.y - light.r, light.r * 2, light.r * 2);
    }
    ctx.restore();
  }

  return { drawLights, drawNight, drawOverNight };
}
