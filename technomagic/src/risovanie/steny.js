/*
 * ТЕХНОМАГИЯ — отрисовка. Стены и фонари на ограде: забор из кусков, подсвеченная кромка, сами
 * лампы на клетках стены. Мебель и предметы — в predmety.js.
 */

import { TILE, TILE_SIZE } from '../level.js';
import { art, drawAuto, neighbourMask } from '../art.js';
import { HALF, hasLamp } from './osnova.js';

/* =======================================================
   СТЕНЫ, СТЕКЛО, МЕБЕЛЬ, ПРЕДМЕТЫ
   =======================================================
   Сверху высоты нет, и объём подделывается одной вещью —
   подсвеченной кромкой. Её достаточно: стена читается как
   масса, а не как дырка, и при этом не закрывает никого.
   ======================================================= */

export function drawWalls(g, world, theme, range) {
  /* Забор из одной картинки собрать нельзя: у клетки в середине стены и
     у клетки на её конце разные края. Отсюда набор из шестнадцати. */
  const sheet = art(theme.wallSheet) || art('wall-concrete');
  const wallAt = (tile) => tile === TILE.WALL;

  for (let ty = range.y0; ty <= range.y1; ty += 1) {
    for (let tx = range.x0; tx <= range.x1; tx += 1) {
      const tile = world.tiles[ty * world.w + tx];
      if (tile !== TILE.WALL) continue;

      const px = tx * TILE_SIZE;
      const py = ty * TILE_SIZE;

      if (sheet) {
        /* За краем карты стена продолжается: иначе по периметру этажа
           появлялась бы кайма, которой там нечему быть. */
        drawAuto(g, sheet, neighbourMask(world, tx, ty, wallAt, true),
          px, py, TILE_SIZE);
        if (hasLamp(tx, ty) && !world.lights) drawLamp(g, theme, px, py);
        continue;
      }

      g.fillStyle = theme.wall;
      g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
      g.fillStyle = theme.wallTop;
      g.fillRect(px + 3, py + 3, TILE_SIZE - 6, TILE_SIZE - 6);

      /* Кромка рисуется только там, где рядом пол: сплошной массив
         ограды не должен превращаться в сетку из светящихся квадратов. */
      g.strokeStyle = theme.wallEdge;
      g.globalAlpha = 0.75;
      g.lineWidth = 1.5;
      g.beginPath();
      if (ty + 1 < world.h && world.tiles[(ty + 1) * world.w + tx] !== TILE.WALL) {
        g.moveTo(px, py + TILE_SIZE - 0.5); g.lineTo(px + TILE_SIZE, py + TILE_SIZE - 0.5);
      }
      if (tx + 1 < world.w && world.tiles[ty * world.w + tx + 1] !== TILE.WALL) {
        g.moveTo(px + TILE_SIZE - 0.5, py); g.lineTo(px + TILE_SIZE - 0.5, py + TILE_SIZE);
      }
      if (ty > 0 && world.tiles[(ty - 1) * world.w + tx] !== TILE.WALL) {
        g.moveTo(px, py + 0.5); g.lineTo(px + TILE_SIZE, py + 0.5);
      }
      if (tx > 0 && world.tiles[ty * world.w + tx - 1] !== TILE.WALL) {
        g.moveTo(px + 0.5, py); g.lineTo(px + 0.5, py + TILE_SIZE);
      }
      g.stroke();
      g.globalAlpha = 1;

      if (hasLamp(tx, ty) && !world.lights) drawLamp(g, theme, px, py);
    }
  }
}

/*
 * Фонари на оградах выше — украшение старых этажей: светят, но правила
 * за ними нет. На этаже с настоящим светом (world.lights, «Башня») они
 * не рисуются вовсе — фонарь, который горит, а никого не освещает,
 * врал бы о правиле. Вместо них — лампы самого этажа (svet.js) в трёх
 * состояниях: горит, погашена водой, разбита молнией.
 */
export function drawWorldLamps(g, world) {
  if (!world.lights) return;
  for (const lamp of world.lights) {
    const on = !lamp.broken && lamp.out <= 0;
    g.save();
    g.translate(lamp.x, lamp.y);
    if (on) {
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = 'rgba(255,214,140,0.35)';
      g.beginPath(); g.arc(0, 0, 11, 0, 6.29); g.fill();
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#fff1c9';
      g.beginPath(); g.arc(0, 0, 4.2, 0, 6.29); g.fill();
    } else {
      g.fillStyle = '#2a2f38';
      g.strokeStyle = lamp.broken ? '#9aa3ad' : '#4de1ff';
      g.lineWidth = 1.4;
      g.beginPath(); g.arc(0, 0, 4.2, 0, 6.29); g.fill(); g.stroke();
      if (lamp.broken) {
        /* Осколки — три чёрточки врозь: разбита, а не погашена. */
        g.beginPath();
        for (const a of [0.6, 2.4, 4.3]) {
          g.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
          g.lineTo(Math.cos(a) * 9.5, Math.sin(a) * 9.5);
        }
        g.stroke();
      }
    }
    g.restore();
  }
}

function drawLamp(g, theme, px, py) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = theme.wallEdge;
  g.globalAlpha = 0.45;
  g.beginPath();
  g.arc(px + HALF, py + HALF, 7, 0, 6.29);
  g.fill();
  g.globalAlpha = 1;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(px + HALF, py + HALF, 2.4, 0, 6.29);
  g.fill();
  g.restore();
}
