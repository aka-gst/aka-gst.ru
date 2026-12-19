/*
 * ТЕХНОМАГИЯ — отрисовка. Поле: то, что вещество оставило на полу, — наэлектризованная вода,
 * остаточные следы, вещество на клетках (вода, лёд, грязь, огонь) и
 * пятна-наклейки. Рисуется клетками по той же сетке, по которой считает
 * физика поля.
 */

import { TILE_SIZE } from '../level.js';
import { GROUND, FIRE_CATCH } from '../field.js';
import { art, drawAuto, neighbourMask } from '../art.js';
import { HALF } from './osnova.js';

/* =======================================================
   ПОЛЕ
   =======================================================
   То, что вещество оставило на полу. Рисуется клетками по
   той же сетке, по которой считается: по краю клетки
   проходит разница между «цепь достала» и «не достала»,
   и мягкое пятно об этом соврало бы.
   ======================================================= */

/* Картинка вещества: у каждого своя и полноцветная. Красить их нечем —
   цвет лужи в игре не меняется, он у неё один и навсегда. */
const FIELD_SHEETS = {
  [GROUND.WATER]: 'field-water',
  [GROUND.ICE]: 'field-ice',
  [GROUND.MUD]: 'field-mud',
  [GROUND.FIRE]: 'field-fire',
};

/*
 * Наэлектризованная вода. Свет бежит наружу от точки удара с той же
 * скоростью, с какой разряд назначает удары по телам, — поэтому клетка
 * под врагом загорается ровно тогда, когда врага бьёт.
 *
 * Рисуется поверх воды и до тел: игрок должен прочитать «залило →
 * зарядило → ударило» именно в этом порядке, иначе три смерти через
 * полкомнаты выглядят необъяснимыми.
 */
export function drawCharge(g, world, range) {
  const live = world.charged;
  if (!live) return;

  const gone = live.max - live.life;
  const front = gone * 900;
  const fade = Math.min(1, live.life / (live.max * 0.6));

  g.save();
  g.globalCompositeOperation = 'lighter';

  for (let ty = range.y0; ty <= range.y1; ty += 1) {
    for (let tx = range.x0; tx <= range.x1; tx += 1) {
      const i = ty * world.w + tx;
      if (!live.tiles.has(i)) continue;

      const px = tx * TILE_SIZE;
      const py = ty * TILE_SIZE;
      const gap = Math.hypot(px + TILE_SIZE / 2 - live.x, py + TILE_SIZE / 2 - live.y);
      if (gap > front) continue;

      /* Ярче всего на самом фронте, дальше остаётся ровное свечение. */
      const edge = Math.max(0, 1 - (front - gap) / 90);
      const power = (0.22 + edge * 0.5) * fade;

      g.fillStyle = `rgba(150,235,255,${power})`;
      g.fillRect(px, py, TILE_SIZE, TILE_SIZE);

      if (edge > 0.35 && Math.random() < 0.5) {
        g.strokeStyle = `rgba(220,250,255,${power})`;
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(px + Math.random() * TILE_SIZE, py);
        g.lineTo(px + Math.random() * TILE_SIZE, py + TILE_SIZE);
        g.stroke();
      }
    }
  }

  g.restore();
}

/*
 * Остаточное электричество на воде (просьба Сергея): после того как
 * фронт разряда прошёл, лужа ещё пару секунд дышит слабым светом и
 * изредка выбрасывает короткие искры. Рисуется заметно тише drawCharge:
 * это память о разряде, а не сам разряд — иначе двух событий не отличить.
 */
export function drawResidual(g, world, range) {
  const rez = world.residual;
  if (!rez) return;

  const fade = rez.life / rez.max;
  g.save();
  g.globalCompositeOperation = 'lighter';

  for (let ty = range.y0; ty <= range.y1; ty += 1) {
    for (let tx = range.x0; tx <= range.x1; tx += 1) {
      const i = ty * world.w + tx;
      if (!rez.tiles.has(i)) continue;

      const px = tx * TILE_SIZE;
      const py = ty * TILE_SIZE;

      /* Дыхание, а не ровный свет: у каждой клетки своя фаза, иначе всё
         поле мигает как одна лампа. */
      const puls = 0.5 + 0.5 * Math.sin(world.time * 7 + i * 1.7);
      g.fillStyle = `rgba(150,235,255,${((0.04 + 0.08 * puls) * fade).toFixed(3)})`;
      g.fillRect(px, py, TILE_SIZE, TILE_SIZE);

      if (Math.random() < 0.05 * fade) {
        const sx = px + Math.random() * TILE_SIZE;
        const sy = py + Math.random() * TILE_SIZE;
        g.strokeStyle = `rgba(220,250,255,${(0.35 + 0.45 * fade).toFixed(3)})`;
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(sx, sy);
        g.lineTo(sx + (Math.random() - 0.5) * 9, sy + (Math.random() - 0.5) * 9);
        g.lineTo(sx + (Math.random() - 0.5) * 14, sy + (Math.random() - 0.5) * 14);
        g.stroke();
      }
    }
  }

  g.restore();
}

export function drawGround(g, world, range) {
  if (!world.ground) return;

  for (let ty = range.y0; ty <= range.y1; ty += 1) {
    for (let tx = range.x0; tx <= range.x1; tx += 1) {
    const i = ty * world.w + tx;
    const kind = world.ground[i];
    if (!kind) continue;

    const px = tx * TILE_SIZE;
    const py = ty * TILE_SIZE;
    const fade = Math.min(1, world.groundLife[i] / 2);

    /* Кровь (src/mir/krov.js): тёмная лужа; замёрзшая — красный лёд. */
    if (kind === GROUND.BLOOD) {
      g.fillStyle = `rgba(86,6,20,${0.8 * fade})`;
      g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
      g.fillStyle = `rgba(160,20,44,${0.28 * fade})`;
      g.fillRect(px + 5, py + 6, TILE_SIZE - 14, TILE_SIZE - 16);
      continue;
    }
    if (kind === GROUND.ICE && world.krovLed && world.krovLed[i]) {
      g.fillStyle = `rgba(104,16,34,${0.62 * fade})`;
      g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
      g.strokeStyle = `rgba(255,170,185,${0.4 * fade})`;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(px + 4, py + TILE_SIZE - 10);
      g.lineTo(px + HALF, py + 8);
      g.lineTo(px + TILE_SIZE - 5, py + TILE_SIZE - 6);
      g.stroke();
      continue;
    }

    /* Масло (src/khimiya/maslo.js): почти чёрная лужа с радужной плёнкой —
       не синяя, как вода, и не бурая, как кровь: отличить с первого взгляда. */
    if (kind === GROUND.OIL) {
      g.fillStyle = `rgba(18,14,24,${0.8 * fade})`;
      g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
      const hue = ((world.time || 0) * 40 + tx * 47 + ty * 29) % 360;
      g.lineWidth = 1.5;
      g.strokeStyle = `hsla(${hue},75%,62%,${0.38 * fade})`;
      g.beginPath();
      g.moveTo(px + 5, py + TILE_SIZE - 9);
      g.quadraticCurveTo(px + HALF, py + HALF - 7, px + TILE_SIZE - 6, py + 7);
      g.stroke();
      g.strokeStyle = `hsla(${(hue + 150) % 360},75%,62%,${0.26 * fade})`;
      g.beginPath();
      g.moveTo(px + 8, py + TILE_SIZE - 5);
      g.quadraticCurveTo(px + HALF + 3, py + HALF, px + TILE_SIZE - 4, py + 12);
      g.stroke();
      continue;
    }

    /*
     * Лужа не квадратная. Где сосед такой же — край гладкий, где нет —
     * кайма: ровно то, что отличает разлитую воду от плитки, и ровно то,
     * по чему игрок читает, докуда достанет цепь.
     */
    const sheet = art(FIELD_SHEETS[kind]);
    if (sheet) {
      const mask = neighbourMask(world, tx, ty,
        (tile, at) => world.ground[at] === kind, false);
      g.save();
      g.globalAlpha = fade;
      if (kind === GROUND.FIRE) {
        const caught = Math.min(1, world.groundAge[i] / FIRE_CATCH);
        g.globalAlpha = fade * (0.45 + caught * 0.55);
      }
      drawAuto(g, sheet, mask, px, py, TILE_SIZE);
      g.restore();
      continue;
    }

    if (kind === GROUND.FIRE) {
      /*
       * Огонь рисуется на сложение: свет складывается с любым полом и
       * остаётся огнём на всех темах. С прозрачностью он на тёмной
       * земле давал тот же бурый, что и грязь, — а одно убивает,
       * другое нет.
       */
      const caught = Math.min(1, world.groundAge[i] / FIRE_CATCH);
      const flicker = 0.75 + Math.random() * 0.25;

      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(255,${60 + Math.round(caught * 40)},10,${(0.3 + caught * 0.4) * fade * flicker})`;
      g.fillRect(px, py, TILE_SIZE, TILE_SIZE);

      if (caught >= 1) {
        g.fillStyle = `rgba(255,200,70,${0.32 * flicker * fade})`;
        for (let k = 0; k < 2; k += 1) {
          const r = 4 + Math.random() * 6;
          g.beginPath();
          g.arc(px + 6 + Math.random() * (TILE_SIZE - 12),
            py + 6 + Math.random() * (TILE_SIZE - 12), r, 0, 6.29);
          g.fill();
        }
      }
      g.restore();
      continue;
    }

    if (kind === GROUND.WATER) {
      g.fillStyle = `rgba(22,86,150,${0.6 * fade})`;
      g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(46,150,220,${0.24 * fade})`;
      g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
      g.restore();
      /* Блик: без него лужа читается как дырка в полу. */
      g.strokeStyle = `rgba(160,235,255,${0.32 * fade})`;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(px + 5, py + TILE_SIZE - 8);
      g.lineTo(px + TILE_SIZE - 7, py + 6);
      g.stroke();
      continue;
    }

    if (kind === GROUND.ICE) {
      g.fillStyle = `rgba(140,215,245,${0.42 * fade})`;
      g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(190,240,255,${0.2 * fade})`;
      g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
      g.restore();
      g.strokeStyle = `rgba(255,255,255,${0.4 * fade})`;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(px + 4, py + TILE_SIZE - 10);
      g.lineTo(px + HALF, py + 8);
      g.lineTo(px + TILE_SIZE - 5, py + TILE_SIZE - 6);
      g.stroke();
      continue;
    }

    if (kind === GROUND.MUD) {
      g.fillStyle = `rgba(48,40,22,${0.78 * fade})`;
      g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
    }
    }
  }
}

/* Пятна крови на стенах: метка на клетке стены (world.krovSten). */
export function drawKrovSten(g, world, range) {
  if (!world.krovSten) return;
  for (let ty = range.y0; ty <= range.y1; ty += 1) {
    for (let tx = range.x0; tx <= range.x1; tx += 1) {
      const left = world.krovSten[ty * world.w + tx];
      if (!(left > 0)) continue;
      g.fillStyle = `rgba(120,10,30,${0.75 * Math.min(1, left / 4)})`;
      const px = tx * TILE_SIZE;
      const py = ty * TILE_SIZE;
      g.beginPath();
      g.ellipse(px + HALF, py + HALF, TILE_SIZE * 0.34, TILE_SIZE * 0.22, 0.4, 0, 6.29);
      g.fill();
    }
  }
}

export function drawDecals(g, world) {
  g.fillStyle = '#8d0526';
  for (const decal of world.decals) {
    g.globalAlpha = decal.a * 0.85;
    g.beginPath();
    g.ellipse(decal.x, decal.y, decal.r, decal.r * 0.85, 0, 0, 6.29);
    g.fill();
  }
  g.globalAlpha = 1;
}
