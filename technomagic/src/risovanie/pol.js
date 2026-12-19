/*
 * ТЕХНОМАГИЯ — отрисовка. Пол: какие клетки сейчас видны, какая картинка лежит на клетке, ров с
 * пропастью и мостами и сам проход по полу. Рисуется каждый кадр в
 * мировых координатах.
 */

import { TILE, TILE_SIZE } from '../level.js';
import { art } from '../art.js';
/* Трава, дорога, мост (деревня, 06.10). */
import { drawDerevnyaPol } from './derevnya.js';

/* =======================================================
   ПОЛ
   ======================================================= */

/*
 * Пол рисуется каждый кадр, а не печётся один раз.
 *
 * Печь его было дёшево, пока клетка была квадратом краски. С картинкой в
 * 128 пикселей на клетку печь пришлось бы в разрешении мира — то есть
 * выбросить всю деталь ровно ради экономии, которой больше нет: видимых
 * клеток около трёхсот, а не тысяча, и они рисуются за один проход.
 */
export function tileRange(world, camX, camY, halfW, halfH) {
  return {
    x0: Math.max(0, Math.floor((camX - halfW) / TILE_SIZE) - 1),
    y0: Math.max(0, Math.floor((camY - halfH) / TILE_SIZE) - 1),
    x1: Math.min(world.w - 1, Math.ceil((camX + halfW) / TILE_SIZE) + 1),
    y1: Math.min(world.h - 1, Math.ceil((camY + halfH) / TILE_SIZE) + 1),
  };
}

/* Вариант плитки берётся от координат, а не от случая: пол обязан
   выглядеть одинаково при каждом заходе. */
function floorSprite(tile, tx, ty) {
  const walkway = tile === TILE.DOOR || tile === TILE.EXIT;
  const family = tile === TILE.RUG ? 'floor-paint'
    : walkway ? 'floor-asphalt' : 'floor-grass';
  const count = family === 'floor-paint' ? 2 : 3;
  return art(`${family}-${((tx * 5 + ty * 11) % count) + 1}`);
}

/*
 * РОВ, ПРОПАСТЬ И МОСТЫ ЧЕРЕЗ РОВ (с 03.10, «Лестница»)
 * -------------------------------------------------------
 * Рисуются как пол, а не как предмет: по мосту ходят, на нём лежат
 * тела и поверх него ложится вещество — значит, всё это обязано быть
 * нарисовано ПОСЛЕ него. Картинок нет: фигуры и цвет, по которым
 * четыре состояния рва отличаются с первого взгляда — тёмная вода,
 * бледный лёд, бурая грязь, серый камень. Пропасть — почти чёрная, с
 * лиловой кромкой: глубину видно, дна нет.
 *
 * Проверено только кодом: в браузере этот слой не смотрели.
 */
function drawMoatFloor(g, world, tile, px, py, tx, ty) {
  if (tile === TILE.DEEP) {
    g.fillStyle = '#0b2a3d';
    g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
    const wave = Math.sin(world.time * 1.6 + tx * 0.9 + ty * 0.7);
    g.strokeStyle = `rgba(95,214,255,${0.18 + wave * 0.08})`;
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(px + 4, py + 11 + wave * 2);
    g.lineTo(px + 16, py + 9 + wave * 2);
    g.moveTo(px + 14, py + 23 - wave * 2);
    g.lineTo(px + 28, py + 21 - wave * 2);
    g.stroke();
    return true;
  }
  if (tile === TILE.OBRYV) {
    /* Обрыв (06.10): край вершины скалы. Чем дальше от края, тем темнее —
       скала уходит вниз в темноту; у самого края — светлая кромка камня,
       чтобы край читался обрывом, а не дырой в полу. */
    const ryadomPol = (dx, dy) => {
      const nx = tx + dx;
      const ny = ty + dy;
      if (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h) return false;
      return world.tiles[ny * world.w + nx] !== TILE.OBRYV;
    };
    const kray = [[0, -1], [1, 0], [0, 1], [-1, 0]].filter(([dx, dy]) => ryadomPol(dx, dy));
    g.fillStyle = kray.length ? '#120f16' : '#050408';
    g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
    g.fillStyle = '#5b5348';
    for (const [dx, dy] of kray) {
      if (dy === -1) g.fillRect(px, py, TILE_SIZE, 4);
      if (dy === 1) g.fillRect(px, py + TILE_SIZE - 4, TILE_SIZE, 4);
      if (dx === -1) g.fillRect(px, py, 4, TILE_SIZE);
      if (dx === 1) g.fillRect(px + TILE_SIZE - 4, py, 4, TILE_SIZE);
    }
    return true;
  }
  if (tile === TILE.PIT) {
    g.fillStyle = '#030206';
    g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
    g.strokeStyle = 'rgba(140,90,200,0.22)';
    g.lineWidth = 1;
    g.strokeRect(px + 0.5, py + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
    return true;
  }
  if (tile === TILE.FROZEN) {
    g.fillStyle = '#163c52';
    g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
    g.fillStyle = 'rgba(190,240,255,0.78)';
    g.fillRect(px + 1, py + 1, TILE_SIZE - 2, TILE_SIZE - 2);
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(px + 5, py + 7);
    g.lineTo(px + 15, py + 17);
    g.lineTo(px + 27, py + 13);
    g.stroke();
    return true;
  }
  if (tile === TILE.MIRE) {
    g.fillStyle = '#4e4024';
    g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
    g.fillStyle = '#8d7a4a';
    g.beginPath();
    g.arc(px + 10, py + 12, 5, 0, 6.29);
    g.arc(px + 22, py + 21, 4, 0, 6.29);
    g.fill();
    return true;
  }
  if (tile === TILE.STONE) {
    g.fillStyle = '#3a3238';
    g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
    g.fillStyle = '#5a4e52';
    g.fillRect(px + 4, py + 5, 9, 7);
    g.fillRect(px + 17, py + 15, 10, 9);
    g.fillStyle = 'rgba(255,106,42,0.18)';
    g.fillRect(px + 13, py + 11, 5, 3);
    return true;
  }
  return false;
}

export function drawFloor(g, world, theme, range) {
  for (let ty = range.y0; ty <= range.y1; ty += 1) {
    for (let tx = range.x0; tx <= range.x1; tx += 1) {
      const tile = world.tiles[ty * world.w + tx];
      if (tile === TILE.WALL) continue;

      const px = tx * TILE_SIZE;
      const py = ty * TILE_SIZE;
      if (tile >= TILE.DEEP && drawMoatFloor(g, world, tile, px, py, tx, ty)) continue;
      if (tile >= TILE.TRAVA && drawDerevnyaPol(g, world, tile, px, py, tx, ty)) continue;
      const plate = floorSprite(tile, tx, ty);

      if (plate) {
        g.drawImage(plate, px, py, TILE_SIZE, TILE_SIZE);
        continue;
      }

      const odd = (tx + ty) & 1;
      const walkway = tile === TILE.DOOR || tile === TILE.EXIT;
      g.fillStyle = walkway
        ? (odd ? theme.path : theme.pathAlt)
        : (odd ? theme.ground : theme.groundAlt);
      g.fillRect(px, py, TILE_SIZE, TILE_SIZE);

      if (tile === TILE.RUG) {
        g.fillStyle = theme.rug;
        g.fillRect(px + 1, py + 1, TILE_SIZE - 3, TILE_SIZE - 3);
        g.strokeStyle = theme.rugEdge;
        g.globalAlpha = 0.28;
        g.strokeRect(px + 3.5, py + 3.5, TILE_SIZE - 8, TILE_SIZE - 8);
        g.globalAlpha = 1;
      }
    }
  }
}
