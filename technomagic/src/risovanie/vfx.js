/*
 * ТЕХНОМАГИЯ — отрисовка. Огонь и пар атласами в плоском виде (06.10):
 * те же атласы, что у объёма (src/view3d/vfx/atlasy.js), — кадр
 * drawImage на холсте. Только огонь и пар: вспышки плоскому виду не
 * нужны, он «запасной» (основной — объём).
 *
 * Пока атлас не пришёл — ничего: под ним и так рисуется прежнее (огонь
 * клеткой на сложение в pole.js, облако пятном в letuchee.js), атлас
 * ложится поверх.
 */

import { TILE_SIZE } from '../level.js';
import { GROUND, FIRE_CATCH } from '../field.js';
import { ATLASY, VFX_TONE, atlas, kadrAtlasa, fazaKletki, masshtabKletki } from '../view3d/vfx/atlasy.js';

function kadr(g, image, a, i, x, y, w, h) {
  const c = i % a.cols, r = Math.floor(i / a.cols);
  g.drawImage(image, c * a.cw, r * a.ch, a.cw, a.ch, x, y, w, h);
}

/*
 * Язык огня на каждой клетке пожара: стоит низом на нижней трети клетки
 * и поднимается на клетку вверх (вид сверху — «намёк», как высота у
 * объектов). Своя фаза и рост у клетки, внутри пожара тусклее — те же
 * числа, что у объёма (VFX_TONE.plamya).
 */
export function drawPlamya(g, world, range) {
  if (!world.ground) return;
  const name = 'plamya-petlya';
  const image = atlas(name);
  if (!image) return;
  const a = ATLASY[name], tone = VFX_TONE.plamya;
  const t = world.time || 0;
  const burning = (x, y) => x >= 0 && y >= 0 && x < world.w && y < world.h && world.ground[y * world.w + x] === GROUND.FIRE;
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let ty = range.y0; ty <= range.y1; ty += 1) {
    for (let tx = range.x0; tx <= range.x1; tx += 1) {
      const i = ty * world.w + tx;
      if (world.ground[i] !== GROUND.FIRE) continue;
      let around = 0;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if ((dx || dy) && burning(tx + dx, ty + dy)) around += 1;
      const caught = world.groundAge ? Math.min(1, world.groundAge[i] / FIRE_CATCH) : 1;
      const life = world.groundLife ? Math.max(0.35, Math.min(1, world.groundLife[i])) : 1;
      const h = TILE_SIZE * 1.05 * masshtabKletki(i) * (0.45 + 0.55 * caught) * life;
      const w = h * (a.cw / a.ch);
      const baseX = (tx + 0.5) * TILE_SIZE, baseY = (ty + 0.82) * TILE_SIZE;
      g.globalAlpha = Math.min(1, (tone.alpha * 1.4) / (1 + tone.crowd * around));
      kadr(g, image, a, kadrAtlasa(a, t + fazaKletki(i) * a.dur), baseX - a.pivot[0] * w, baseY - a.pivot[1] * h, w, h);
    }
  }
  g.restore();
}

/* Пар: три клуба петлёй поверх пятна облака (пыль остаётся пятном). */
export function drawPar(g, world) {
  if (!world.clouds || !world.clouds.length) return;
  const name = 'par-oblako';
  const image = atlas(name);
  if (!image) return;
  const a = ATLASY[name], tone = VFX_TONE.par;
  const t = world.time || 0;
  g.save();
  for (const cl of world.clouds) {
    if (cl.kind === 'dust') continue;
    const life = Math.max(0, Math.min(1, cl.life / (cl.span || 4)));
    const R = (cl.r || 40) * (1 + (1 - life) * 0.5);
    const seed = Math.round(cl.x * 7 + cl.y * 13);
    g.globalAlpha = tone.alpha * life;
    for (let i = 0; i < 3; i += 1) {
      const ang = i * 2.1 + fazaKletki(seed + i) * 6.28;
      const rr = i === 0 ? 0 : R * 0.5;
      const size = R * tone.size * masshtabKletki(seed + i);
      const x = cl.x + Math.cos(ang) * rr, y = cl.y + Math.sin(ang) * rr;
      kadr(g, image, a, kadrAtlasa(a, t + fazaKletki(seed * 3 + i) * a.dur), x - size / 2, y - size / 2, size, size);
    }
  }
  g.restore();
}
