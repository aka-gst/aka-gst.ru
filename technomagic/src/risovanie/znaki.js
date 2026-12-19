/*
 * ТЕХНОМАГИЯ — отрисовка. Знаки на поле: круг опасной зоны, подсветка подходящего, всплывающие
 * надписи и рамка захвата цели. Рисуется в мире, а не в интерфейсе.
 */

import { TILE_SIZE, weakTo, brokenBy } from '../level.js';
import { spellOf } from '../vendor/khimiya@1.4.1/magic.js';
import { dangerZone } from '../opasnost.js';

/* Чем ломается предмет — цветом стихии. Черта переводится в цвет один
   раз здесь: игроку показывают не слово «crush», а комок земли. */
const WEAKNESS_COLOURS = {
  burn: '#ff5a1f',
  wet: '#4de1ff',
  freeze: '#9fe8ff',
  crush: '#d08a3e',
  shock: '#ffe14d',
};

/*
 * ОПАСНАЯ ЗОНА
 * =========================================================
 * Игра не только про то, как убить всех разом, но и про то, как при этом
 * уцелеть самому. Второе не работает, если зону поражения видно только
 * после выстрела: тогда это не тактика, а сюрприз, и единственный способ
 * научиться — умереть.
 *
 * Поэтому набранное заклинание рисует круг там, куда прилетит, ещё до
 * нажатия. Круг обычный, пока игрок вне его, и тревожный, когда внутри:
 * вспышка бьёт вокруг себя и накрывает своего всегда, а огонь достаёт
 * дальше места попадания — солома вокруг займётся сама.
 */
/* dangerZone (с rayEnd) с 03.10 живёт в src/opasnost.js: тот же круг
   рисует и изометрия, а формула должна быть одна на оба вида. */

export function drawDanger(g, world) {
  const zone = dangerZone(world);
  if (!zone) return;

  const beat = 0.6 + Math.sin(world.time * 7) * 0.4;

  g.save();
  g.globalCompositeOperation = 'lighter';

  if (zone.self) {
    /* Внутри своей же зоны. Тут не оттенок, тут предупреждение. */
    g.strokeStyle = '#ff4d5e';
    g.globalAlpha = 0.5 + beat * 0.5;
    g.lineWidth = 2.6;
    g.setLineDash([9, 7]);
    g.lineDashOffset = -world.time * 60;
  } else {
    g.strokeStyle = zone.colour;
    g.globalAlpha = 0.45;
    g.lineWidth = 1.6;
    g.setLineDash([6, 8]);
  }

  g.beginPath();
  g.arc(zone.x, zone.y, zone.r, 0, 6.29);
  g.stroke();
  g.setLineDash([]);

  /* У огня рисуем ещё и внешний круг: пожар уходит дальше попадания. */
  if (zone.burns) {
    g.globalAlpha = 0.22;
    g.lineWidth = 1.2;
    g.strokeStyle = zone.self ? '#ff4d5e' : '#ff8a3d';
    g.beginPath();
    g.arc(zone.x, zone.y, zone.r * 1.35, 0, 6.29);
    g.stroke();
  }

  g.restore();
}

/*
 * Всплывающая плата. Рисуется в мире, а не в интерфейсе: смотреть в
 * угол экрана игроку некогда, а ответ «твой способ засчитан» нужен ему
 * ровно там, где способ сработал.
 */
/*
 * ПОДХОДЯЩЕЕ ПОДСВЕЧИВАЕТСЯ
 * =========================================================
 * Набрал огонь — обвелась солома и бочка. Набрал молнию — кристалл.
 * Это не подсказка «сделай так», а свойство мира: подсветка говорит «сюда
 * подходит», а решает по-прежнему игрок. Разница принципиальная —
 * подсказку, указывающую на предмет, сегодня убрали нарочно, и возвращать
 * её нельзя.
 *
 * Подходит или нет, решает тот же brokenBy, который решает и само
 * разрушение. Отдельный список «вот эти предметы» рано или поздно
 * разошёлся бы с правилами, и игрок обнаружил бы подсвеченное, которое
 * не ломается, — а это хуже, чем отсутствие подсветки: мир перестаёт
 * быть надёжным, и предвкушение связки исчезает вместе с доверием.
 *
 * Обводка тонкая и без свечения намеренно. Светится в кадре одна вещь —
 * круг опасности; добавить сюда второй ореол значит погасить первый.
 */
export function drawMatching(g, world, range) {
  const player = world.player;
  if (!player.alive || !player.stack || !player.stack.length) return;

  const spell = spellOf(player.stack);
  if (!spell) return;

  const traits = spell.substance.traits;
  const beat = 0.5 + Math.sin(world.time * 4) * 0.18;

  g.save();
  g.strokeStyle = spell.substance.colour;
  g.lineWidth = 1.6;
  g.setLineDash([5, 5]);
  g.lineDashOffset = -world.time * 22;
  g.globalAlpha = beat;

  for (let ty = range.y0; ty <= range.y1; ty += 1) {
    for (let tx = range.x0; tx <= range.x1; tx += 1) {
      const tile = world.tiles[ty * world.w + tx];
      if (!weakTo(tile) || !brokenBy(tile, traits)) continue;
      g.strokeRect(tx * TILE_SIZE + 2.5, ty * TILE_SIZE + 2.5,
        TILE_SIZE - 5, TILE_SIZE - 5);
    }
  }

  g.setLineDash([]);
  g.restore();
}

export function drawMarks(g, world) {
  if (!world.marks || !world.marks.length) return;

  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';

  for (const mark of world.marks) {
    const fade = Math.min(1, mark.life / (mark.max * 0.45));
    g.globalAlpha = fade;
    g.font = `800 ${mark.big ? 13 : 11}px ui-monospace, Menlo, monospace`;

    /* Тёмная подложка буквой: подпись ложится и на светлую лужу, и на
       тёмную траву, и читаться должна на обеих. */
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(6,8,14,.85)';
    g.strokeText(mark.text, mark.x, mark.y);

    g.fillStyle = mark.big ? '#ffe14d' : '#e8f2f6';
    g.fillText(mark.text, mark.x, mark.y);
  }

  g.restore();
}

export function drawLock(g, world) {
  if (!world.locked) return;
  const { x, y } = world.locked;

  g.strokeStyle = '#ffffff';
  g.globalAlpha = 0.8;
  g.lineWidth = 1.6;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(x + side * 14, y - 15);
    g.lineTo(x + side * 18, y - 15);
    g.lineTo(x + side * 18, y + 15);
    g.lineTo(x + side * 14, y + 15);
    g.stroke();
  }
  g.globalAlpha = 1;

  /*
   * На захваченном предмете подписано, чем его брать. Без этого игроку
   * пришлось бы помнить наизусть, что валун берёт земля, а кристалл
   * молния, — а список будет расти.
   */
  if (world.locked.prop === undefined) return;
  const need = weakTo(world.tiles[world.locked.prop]);
  if (!need) return;

  need.forEach((trait, k) => {
    const ox = x + (k - (need.length - 1) / 2) * 9;
    const oy = y - 22;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = WEAKNESS_COLOURS[trait] || '#ffffff';
    g.beginPath();
    g.arc(ox, oy, 3.4, 0, 6.29);
    g.fill();
    g.restore();
  });
}
