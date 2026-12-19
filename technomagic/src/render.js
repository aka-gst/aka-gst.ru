/*
 * ТЕХНОМАГИЯ — отрисовка. Вид сверху.
 *
 * Изометрию пробовали и убрали. Объём она давала, но забирала то, ради
 * чего эта игра существует: читаемость поля. Всё здесь решается по
 * клеткам — где лужа, докуда достанет цепь, попадёт ли конус, — а ромб
 * заставляет глаз пересчитывать сетку в уме и врёт о расстояниях: путь по
 * диагонали выглядит вдвое длиннее, чем он есть. Плюс любая ограда перед
 * игроком закрывала его самого, и это лечилось прозрачностью, то есть
 * ещё одним слоем условности поверх первого.
 *
 * Сверху клетка есть клетка. Ни одного пересчёта, ни одного заслона.
 *
 * От изометрии остались палитра и маги: ночной кибер-парк никуда не делся,
 * поменялась только точка, с которой на него смотрят.
 *
 * Пол печётся один раз в отдельный холст: он не меняется, пока не разбили
 * стекло или не вскрыли бочку, а тысяча клеток каждый кадр — чистая трата.
 *
 * Файл разрезан (06.10): здесь остались createRenderer и кадр (draw), а
 * части отрисовки живут в src/risovanie/ — пол, стены, предметы, поле,
 * маг, метки, фигуры боя, знаки правил, летучее, свет, указатель подсказки.
 * Всё, что экспортировал render.js, отдаётся отсюда же (THEMES, createRenderer).
 */

import { TILE_SIZE } from './level.js';
import { THEMES } from './risovanie/tema.js';
import { tileRange, drawFloor } from './risovanie/pol.js';
import { drawWalls, drawWorldLamps } from './risovanie/steny.js';
import { drawProps } from './risovanie/predmety.js';
import { drawKhimiya, drawLabPodpisi } from './risovanie/khimiya.js';
import { drawCharge, drawResidual, drawGround, drawDecals, drawKrovSten } from './risovanie/pole.js';
import { drawCorpses, drawSightCones, drawEnemies, drawPlayer } from './risovanie/figury.js';
import { drawOperationActors, drawOperationProps } from './risovanie/operaciya.js';
/* Объекты мира (src/obekty/): бочки, свечи — кружком с подписью. */
import { drawObekty } from './risovanie/obekty.js';
import { drawDanger, drawMatching, drawMarks, drawLock } from './risovanie/znaki.js';
import { drawOchered } from './risovanie/ochered.js';
import { drawBullets, drawBlasts, drawPops, drawParticles, drawClouds } from './risovanie/letuchee.js';
import { createSvet } from './risovanie/svet.js';
import { createPodskazki } from './risovanie/podskazki.js';
/* Огонь кадрами атласа поверх клетки пожара (06.10). */
import { drawPlamya } from './risovanie/vfx.js';

export { THEMES };

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  /* Слой света: ночь кладётся сплошняком, а источники прожигают в ней
     дыры — так тьма получается общей, а не набором пятен. */
  const lightLayer = document.createElement('canvas');

  const lightCtx = lightLayer.getContext('2d');

  /*
   * Размеры экрана и плотность пикселей лежат в общем объекте st, а не в
   * отдельных let: их читают и свет (src/risovanie/svet.js), и указатель
   * подсказки (src/risovanie/podskazki.js), которые вынесены из этого
   * файла и сами переменные замыкания видеть не могут. Холсты и контексты
   * тоже кладутся сюда — они не меняются, а читают их те же части.
   */
  const st = { canvas, ctx, lightLayer, lightCtx, viewW: 0, viewH: 0, dpr: 1 };
  const { drawLights, drawNight, drawOverNight } = createSvet(st);
  const { setAvoid, drawHintPointer, drawQuestPin, vignette } = createPodskazki(st);

  /*
   * Потолок плотности пикселей. Телефон рапортует три, и на трёх холст
   * выходит в одиннадцать мегапикселей — по нему каждый кадр гуляют два
   * полноэкранных прохода света. Двойки хватает: разницы на глаз нет, а
   * работы вчетверо меньше.
   */
  const MAX_DPR = 2;

  function resize(cssW, cssH, ratio) {
    const next = Math.min(ratio || 1, MAX_DPR);
    if (st.viewW === cssW && st.viewH === cssH && st.dpr === next) return;

    st.dpr = next;
    st.viewW = cssW;
    st.viewH = cssH;
    canvas.width = Math.round(cssW * st.dpr);
    canvas.height = Math.round(cssH * st.dpr);
  }

  /*
   * Масштаб от короткой стороны экрана. По ней же считается, как далеко
   * игрок видит, — а от этого зависит, с какого расстояния враги
   * открывают огонь. Иначе на телефоне убивают из-за края кадра.
   */
  /*
   * Масштаб от короткой стороны — и от того, влезает ли этаж целиком.
   *
   * Прежняя формула смотрела только на экран, и на телефоне выходило
   * издевательство: этаж в одиннадцать клеток высотой занимал треть
   * вытянутого экрана, а остальное было чёрным. Теперь масштаб доводится
   * до того, при котором мир закрывает холст: чёрных полей не остаётся,
   * а фигуры делаются крупнее ровно там, где экран меньше.
   *
   * Потолок нужен, чтобы на совсем маленьком этаже камера не уткнулась
   * носом в две клетки.
   */
  function zoomFor(world) {
    /*
     * Съёмка просит крупный план и получает его напрямую. Иначе камера
     * считает так, чтобы этаж влез целиком, — а на витрине от этого
     * фигура доезжает до зрителя размером в двенадцать пикселей, и по
     * кадру нельзя понять, во что играют. Приближение — не свет, светом
     * это не чинится.
     */
    if (world && world.zoomOverride) return world.zoomOverride;

    const short = Math.min(st.viewW, st.viewH);
    const base = Math.max(1.05, Math.min(2, short / 520));
    if (!world) return base;

    const fill = Math.max(st.viewW / (world.w * TILE_SIZE), st.viewH / (world.h * TILE_SIZE));
    return Math.min(2.6, Math.max(base, fill));
  }

  /* Печь больше нечего, но мир по-прежнему сообщает, что стены изменились.
     Дверь оставлена, чтобы вызывающему не пришлось об этом узнавать. */
  function invalidate() {}

  function draw(world, view) {
    world.rebake = false;

    const theme = THEMES[world.level.theme] || THEMES[0];
    const zoom = zoomFor(world);
    const halfW = st.viewW / (2 * zoom);
    const halfH = st.viewH / (2 * zoom);

    let camX = view.x;
    let camY = view.y;
    const worldW = world.w * TILE_SIZE;
    const worldH = world.h * TILE_SIZE;
    camX = worldW <= halfW * 2 ? worldW / 2 : Math.max(halfW, Math.min(worldW - halfW, camX));
    camY = worldH <= halfH * 2 ? worldH / 2 : Math.max(halfH, Math.min(worldH - halfH, camY));

    /* Короткий наезд на попадании: кадр «клюёт» вперёд и возвращается. */
    const punch = 1 + world.fx.punch * 0.035;
    const shake = world.fx.shake;
    const shakeX = shake ? (Math.random() - 0.5) * shake : 0;
    const shakeY = shake ? (Math.random() - 0.5) * shake : 0;

    ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
    ctx.fillStyle = theme.sky;
    ctx.fillRect(0, 0, st.viewW, st.viewH);

    ctx.save();
    ctx.translate(st.viewW / 2, st.viewH / 2);
    ctx.scale(zoom * punch, zoom * punch);
    ctx.translate(-camX + shakeX, -camY + shakeY);

    /* Картинки приходят вчетверо крупнее клетки и уменьшаются: сглаживание
       тут не мылит, а наоборот — без него уменьшение рвёт деталь. */
    ctx.imageSmoothingEnabled = true;

    const range = tileRange(world, camX, camY, halfW, halfH);

    drawFloor(ctx, world, theme, range);
    drawGround(ctx, world, range);
    drawCharge(ctx, world, range);
    drawResidual(ctx, world, range);
    drawDanger(ctx, world);
    drawDecals(ctx, world);
    drawCorpses(ctx, world);
    drawProps(ctx, world, theme, range);
    /* Химия мира: обугленность, нагрев, пламя, влага, искры (06.10). */
    drawKhimiya(ctx, world, range);
    drawOperationProps(ctx, world);
    drawObekty(ctx, world);
    drawOperationActors(ctx, world);
    /* Ночью взгляд стражи рисуется поверх тьмы (drawOverNight): это
       разметка, а не свет, и под покровом её не было бы видно. */
    if (!world.lights) drawSightCones(ctx, world);
    drawEnemies(ctx, world);
    drawMatching(ctx, world, range);
    drawLock(ctx, world);
    drawOchered(ctx, world);
    drawMarks(ctx, world);
    drawPlayer(ctx, world);
    drawBullets(ctx, world);
    drawBlasts(ctx, world);
    drawPops(ctx, world);
    drawParticles(ctx, world);
    drawPlamya(ctx, world, range);
    drawWalls(ctx, world, theme, range);
    drawKrovSten(ctx, world, range);
    drawWorldLamps(ctx, world);
    drawClouds(ctx, world);
    drawLabPodpisi(ctx, world);

    ctx.restore();

    if (world.lights) {
      drawNight(world, theme, camX, camY, zoom * punch, shakeX, shakeY, halfW, halfH);
      drawOverNight(world, camX, camY, zoom * punch, shakeX, shakeY, halfW, halfH);
    } else {
      drawLights(world, theme, camX, camY, zoom * punch, shakeX, shakeY, halfW, halfH);
    }

    if (world.fx.flash > 0.01) {
      ctx.fillStyle = `rgba(120,255,214,${world.fx.flash * 0.2})`;
      ctx.fillRect(0, 0, st.viewW, st.viewH);
    }
    /* Откат кольца (src/kolco.js): золотая вспышка, гаснет за ~0.7 с.
       Свой цвет — не бирюза удара: игрок должен отличить «вернуло» от
       «попал». */
    if (world.fx && world.fx.ring > 0.01) {
      ctx.fillStyle = `rgba(255,206,110,${world.fx.ring * 0.5})`;
      ctx.fillRect(0, 0, st.viewW, st.viewH);
    }

    vignette(ctx, theme);
    drawHintPointer(world, camX, camY, zoom * punch);
    drawQuestPin(world, camX, camY, zoom * punch);

    return { zoom, camX, camY };
  }

  /* Сверху экран и мир смотрят в одну сторону, и перевод для мыши —
     обычный сдвиг с масштабом. Отдельной дверью он остаётся потому, что
     звать его должен тот, кто не обязан знать про камеру. */
  function toWorld(screenX, screenY, last) {
    return {
      x: last.camX + (screenX - st.viewW / 2) / last.zoom,
      y: last.camY + (screenY - st.viewH / 2) / last.zoom,
    };
  }

  return { resize, draw, invalidate, toWorld, setAvoid };
}
