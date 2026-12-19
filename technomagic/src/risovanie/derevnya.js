/*
 * ТЕХНОМАГИЯ — отрисовка (плоский вид). Деревня и природа (06.10): трава,
 * дорога, мост — полом; плетень, дерево, куст — предметами поверх пола.
 * Картинок нет: фигуры и цвет. Вариант пятен — от координат, а не от
 * случая: пол обязан выглядеть одинаково при каждом заходе.
 *
 * Проверено только кодом: в браузере этот слой не смотрели.
 */

import { TILE, TILE_SIZE } from '../level.js';

const S = TILE_SIZE;
/* Детерминированный «шум» клетки: 0..1. */
const hash = (x, y, k = 0) => {
  const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

const POD = new Set([TILE.DEEP, TILE.FROZEN, TILE.MIRE, TILE.PIT, TILE.OBRYV]);

/* Что под мостом — для цвета щелей между досками. */
function podMostom(world, tx, ty) {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = tx + dx;
    const ny = ty + dy;
    if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) continue;
    const n = world.tiles[ny * world.w + nx];
    if (POD.has(n)) return n;
  }
  return TILE.DEEP;
}

/* Пол деревни. Ответ — нарисован ли (drawFloor тогда идёт дальше). */
export function drawDerevnyaPol(g, world, tile, px, py, tx, ty) {
  if (tile === TILE.TRAVA) {
    const v = hash(tx, ty);
    g.fillStyle = v < 0.33 ? '#24461f' : v < 0.66 ? '#2a5124' : '#2f5a26';
    g.fillRect(px, py, S, S);
    g.strokeStyle = 'rgba(140,200,90,0.35)';
    g.lineWidth = 1;
    g.beginPath();
    for (let k = 0; k < 4; k += 1) {
      const bx = px + 3 + hash(tx, ty, k) * (S - 6);
      const by = py + 6 + hash(tx, ty, k + 9) * (S - 8);
      g.moveTo(bx, by);
      g.lineTo(bx - 1.5, by - 4);
      g.moveTo(bx, by);
      g.lineTo(bx + 1.5, by - 4);
    }
    g.stroke();
    return true;
  }
  if (tile === TILE.DOROGA) {
    g.fillStyle = (tx + ty) & 1 ? '#5c4c36' : '#56462f';
    g.fillRect(px, py, S, S);
    g.fillStyle = 'rgba(150,130,100,0.35)';
    for (let k = 0; k < 3; k += 1) {
      g.fillRect(px + 2 + hash(tx, ty, k) * (S - 6), py + 2 + hash(tx, ty, k + 5) * (S - 6), 3, 2);
    }
    return true;
  }
  if (tile === TILE.MOST) {
    const pod = podMostom(world, tx, ty);
    g.fillStyle = pod === TILE.DEEP ? '#0b2a3d' : '#050408';
    g.fillRect(px, py, S, S);
    /* Доски поперёк хода: ход — вдоль соседних мостов, иначе по горизонтали. */
    const vdolY = [[0, 1], [0, -1]].some(([dx, dy]) => {
      const ny = ty + dy;
      return ny >= 0 && ny < world.h && world.tiles[ny * world.w + tx + dx] === TILE.MOST;
    });
    g.fillStyle = '#8a6334';
    for (let k = 0; k < 5; k += 1) {
      const off = 1 + k * 6.2;
      if (vdolY) g.fillRect(px + 2, py + off, S - 4, 5);
      else g.fillRect(px + off, py + 2, 5, S - 4);
    }
    g.fillStyle = '#5a3d1c';
    if (vdolY) { g.fillRect(px, py, 3, S); g.fillRect(px + S - 3, py, 3, S); }
    else { g.fillRect(px, py, S, 3); g.fillRect(px, py + S - 3, S, 3); }
    return true;
  }
  return false;
}

/* Плетень, дерево, куст. Ответ — нарисован ли. */
export function drawDerevnyaPredmet(g, world, tile, px, py, cx, cy, tx, ty) {
  if (tile === TILE.PLETEN) {
    const sosed = (dx, dy) => {
      const nx = tx + dx;
      const ny = ty + dy;
      return nx >= 0 && ny >= 0 && nx < world.w && ny < world.h && world.tiles[ny * world.w + nx] === TILE.PLETEN;
    };
    const gor = sosed(1, 0) || sosed(-1, 0);
    const ver = sosed(0, 1) || sosed(0, -1);
    g.strokeStyle = '#a07a3c';
    g.lineWidth = 2.2;
    g.beginPath();
    if (gor || !ver) {
      for (let k = -1; k <= 1; k += 2) {
        g.moveTo(px, cy + k * 3);
        for (let x = 0; x <= S; x += 8) g.lineTo(px + x, cy + k * 3 + ((x / 8) % 2 ? 2 : -2) * k);
      }
    }
    if (ver) {
      for (let k = -1; k <= 1; k += 2) {
        g.moveTo(cx + k * 3, py);
        for (let y = 0; y <= S; y += 8) g.lineTo(cx + k * 3 + ((y / 8) % 2 ? 2 : -2) * k, py + y);
      }
    }
    g.stroke();
    g.fillStyle = '#5a3d1c';
    g.beginPath();
    g.arc(cx, cy, 3, 0, 6.29);
    g.fill();
    return true;
  }
  if (tile === TILE.DEREVO) {
    const r = 12 + hash(tx, ty) * 3;
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.beginPath();
    g.ellipse(cx + 3, cy + 4, r, r * 0.8, 0, 0, 6.29);
    g.fill();
    g.fillStyle = '#4a2f18';
    g.beginPath();
    g.arc(cx, cy, 4, 0, 6.29);
    g.fill();
    g.fillStyle = '#1d4a1f';
    g.beginPath();
    g.arc(cx, cy - 2, r, 0, 6.29);
    g.fill();
    g.fillStyle = '#2d6a2b';
    g.beginPath();
    g.arc(cx - 3, cy - 5, r * 0.6, 0, 6.29);
    g.fill();
    return true;
  }
  if (tile === TILE.KUST) {
    g.fillStyle = '#2f6e2c';
    for (let k = 0; k < 3; k += 1) {
      g.beginPath();
      g.arc(px + 9 + k * 7, cy + (k === 1 ? -3 : 2), 7 + hash(tx, ty, k) * 2, 0, 6.29);
      g.fill();
    }
    g.fillStyle = 'rgba(160,220,110,0.35)';
    g.beginPath();
    g.arc(cx - 2, cy - 4, 3, 0, 6.29);
    g.fill();
    return true;
  }
  return false;
}
