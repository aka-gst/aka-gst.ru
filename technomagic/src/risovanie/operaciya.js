/*
 * ТЕХНОМАГИЯ — отрисовка. Живая сцена операции: действующие лица и предметы, которые операция
 * (src/operation.js) кладёт в мир сверх обычных врагов и мебели.
 */

import { BODY } from '../world.js';
import { ROBES, mage } from './mag.js';
import { stateMark } from './metki.js';

export function drawOperationActors(g, world) {
  const actors = [...(world.civilians || []), ...(world.hostage ? [world.hostage] : [])];
  for (const body of actors) {
    if (!body.alive) continue;
    stateMark(g, world, body);
    mage(g, {
      x: body.x, y: body.y, angle: body.angle || 0,
      palette: ROBES[body.kind], sheet: null,
      moving: Math.hypot(body.vx || 0, body.vy || 0) > 12,
      phase: world.time * 3, downed: body.downed > 0,
      breathing: body.downed > 0,
    });
    if (body.kind === 'hostage' && !body.released) {
      g.strokeStyle = '#ffcc66';
      g.lineWidth = 2;
      g.setLineDash([3, 3]);
      g.beginPath(); g.arc(body.x, body.y, BODY + 7, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]);
    }
  }
}

export function drawOperationProps(g, world) {
  for (const prop of world.props || []) {
    if (prop.kind === 'core' && !prop.taken) {
      g.save();
      g.translate(prop.x, prop.y);
      g.rotate(world.time * 0.8);
      g.fillStyle = '#7ffcff';
      g.shadowColor = '#32dfff';
      g.shadowBlur = 14;
      g.fillRect(-8, -8, 16, 16);
      g.fillStyle = '#ffffff';
      g.fillRect(-3, -3, 6, 6);
      g.restore();
    }
    if (prop.kind === 'candle') {
      g.fillStyle = '#e7dcc4';
      g.fillRect(prop.x - 2, prop.y - 7, 4, 12);
      g.fillStyle = '#1a1410';
      g.fillRect(prop.x - 0.5, prop.y - 10, 1, 3);
      if (prop.lit) {
        g.save();
        g.fillStyle = '#ffb347';
        g.shadowColor = '#ff7a2a';
        g.shadowBlur = 12;
        g.beginPath();
        g.ellipse(prop.x, prop.y - 12, 3, 6, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    }
  }
}
