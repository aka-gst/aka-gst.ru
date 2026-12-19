/*
 * ТЕХНОМАГИЯ — отрисовка. Летучее: снаряды, взрывы, расходящиеся кольца, частицы, пар и пыль.
 * Короткоживущие эффекты, которые рисуются поверх остального в мире.
 */

import { hexToRgba } from './osnova.js';
import { drawPar } from './vfx.js';

/* =======================================================
   ЛЕТУЧЕЕ
   ======================================================= */

export function drawBullets(g, world) {
  for (const bullet of world.bullets) {
    const colour = bullet.colour || '#ffe06b';
    const r = bullet.nova ? 9 : 5;

    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = colour;
    g.globalAlpha = 0.7;
    g.beginPath();
    g.arc(bullet.x, bullet.y, r, 0, 6.29);
    g.fill();
    g.globalAlpha = 1;
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(bullet.x, bullet.y, r * 0.4, 0, 6.29);
    g.fill();
    g.restore();
  }
}

export function drawBlasts(g, world) {
  for (const blast of world.blasts) {
    const t = 1 - blast.life / blast.span;
    const fade = 1 - t;

    if (blast.kind === 'cone') {
      g.beginPath();
      g.moveTo(blast.x, blast.y);
      g.arc(blast.x, blast.y, blast.reach * (0.6 + t * 0.4),
        blast.angle - blast.arc / 2, blast.angle + blast.arc / 2);
      g.closePath();
      g.fillStyle = hexToRgba(blast.colour, fade * 0.45);
      g.fill();
      continue;
    }

    if (blast.kind === 'beam') {
      g.strokeStyle = hexToRgba(blast.colour, fade);
      g.lineWidth = 10 * fade + 2;
      g.beginPath();
      g.moveTo(blast.x, blast.y);
      g.lineTo(blast.x2, blast.y2);
      g.stroke();
      g.strokeStyle = `rgba(255,255,255,${fade})`;
      g.lineWidth = 3 * fade + 1;
      g.stroke();
      continue;
    }

    if (blast.kind === 'nova') {
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.strokeStyle = hexToRgba(blast.tint || '#ffffff', fade);
      g.lineWidth = 6 * fade + 1;
      g.beginPath();
      g.arc(blast.x, blast.y, blast.radius * (0.3 + t * 0.8), 0, 6.29);
      g.stroke();
      g.fillStyle = `rgba(255,255,255,${fade * 0.16})`;
      g.fill();
      g.restore();
    }
  }
}

export function drawPops(g, world) {
  for (const ring of world.pops) {
    const t = 1 - ring.life / ring.span;
    g.strokeStyle = `rgba(${ring.colour},${(1 - t) * 0.9})`;
    g.lineWidth = 3 * (1 - t) + 1;
    g.beginPath();
    g.arc(ring.x, ring.y, ring.r + (ring.max - ring.r) * t, 0, 6.29);
    g.stroke();
  }
}

export function drawParticles(g, world) {
  for (const particle of world.particles) {
    g.globalAlpha = Math.max(0, particle.life / particle.max);
    g.fillStyle = particle.color;
    g.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2,
      particle.size, particle.size);
  }
  g.globalAlpha = 1;
}

/* Пар и пыль — единственное, что рисуется поверх тел: они их и прячут. */
export function drawClouds(g, world) {
  if (!world.clouds) return;

  for (const cloud of world.clouds) {
    const fade = Math.min(1, cloud.life / cloud.span);
    const r = cloud.r * (1 + (1 - fade) * 0.5);
    const core = cloud.kind === 'dust' ? '190,168,120' : '214,232,244';

    const grad = g.createRadialGradient(cloud.x, cloud.y, r * 0.15, cloud.x, cloud.y, r);
    grad.addColorStop(0, `rgba(${core},${0.46 * fade})`);
    grad.addColorStop(0.6, `rgba(${core},${0.28 * fade})`);
    grad.addColorStop(1, `rgba(${core},0)`);
    g.fillStyle = grad;
    g.beginPath();
    g.arc(cloud.x, cloud.y, r, 0, 6.29);
    g.fill();
  }
  /* Пар кадрами атласа поверх пятна (06.10, risovanie/vfx.js). */
  drawPar(g, world);
}
