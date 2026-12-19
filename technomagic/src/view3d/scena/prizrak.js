/*
 * Сцена: призрак героя (прошлые «я», этап 14 — src/derevnya2/prizrak.js).
 * Та же модель героя (assets/models/geroy.glb), тот же клип по движению
 * (идёт, колдует, бьёт, несёт банку), но полупрозрачная и холодная:
 * рисуется после прозрачного, сложением (светится, сквозь него видно), глубину не пишет
 * (src/view3d/dvizhok/kadr.js — кожа с alpha < 1). Ни тени, ни кольца,
 * ни света посоха: его нет в мире — только память деревни.
 */

import { stateOf } from './figury.js';
import { actorModel } from '../modeli.js';
import { masshtabAktyora } from '../masshtab.js';
import { T } from './obshchee.js';

export const PRIZRAK_VID = { alpha: 0.6, color: [0.45, 0.95, 1.9], emissive: 0.9 };

export function prizrakVid(root, a, obj, dt, lift, time) {
  const node = a.update(dt, stateOf(a, obj, 'player', dt, false));
  node.position = [obj.x / T, lift, obj.y / T];
  node.rotation = [0, Math.PI / 2 - (obj.angle || 0), 0];
  const sk = masshtabAktyora('player', actorModel('player', obj), obj);
  node.scale = [sk, sk, sk];
  node.material.color = PRIZRAK_VID.color;
  node.material.emissive = PRIZRAK_VID.emissive;
  node.material.alpha = PRIZRAK_VID.alpha * (0.85 + 0.15 * Math.sin(time * 3.1 + (obj.k || 0)));
  root.add(node);
}
