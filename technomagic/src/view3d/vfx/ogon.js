/*
 * Огонь и пар атласами (06.10): пожар на полу (поле FIRE), язычок свечи,
 * клубы пара. Каждый эффект — «спрайт» (объект ниже), который рисует
 * src/view3d/vfx/risovat.js: прямоугольник, повёрнутый к камере, с кадром
 * атласа, сложением цветов, глубину не пишет.
 *
 * Пока атлас не загрузился (atlas() → null) — всё рисуется прежним
 * способом: конусы, шарики, клубы точками. Поэтому каждая функция здесь
 * отвечает «нарисовал ли я атласом», а прежний путь остаётся у вызывающего.
 *
 * Свет огня не отсюда: он остаётся точечным (FIRE_TONE, один на квадрат
 * 2×2 клетки) — атлас только картинка поверх.
 */

import { GROUND, FIRE_CATCH } from '../../field.js';
import * as M from '../math.js';
import { Node } from '../engine.js';
import { FIRE_TONE } from '../scena/svet.js';
import { T } from '../scena/obshchee.js';
import { ATLASY, VFX_TONE, atlas, kadrAtlasa, fazaKletki, masshtabKletki } from './atlasy.js';

/*
 * Спрайт: atlas — имя, frame — кадр, x y z — точка привязки (pivot
 * атласа), w h — размер всего кадра в клетках, lean — насколько он
 * наклонён к камере (0 — стоит отвесно, как язык огня, 1 — смотрит прямо
 * в камеру, как кольцо вспышки), color — множитель цвета, alpha.
 */
export function sprayt(sprites, name, frame, x, y, z, w, h, color, alpha, lean = 0.35) {
  sprites.push({ atlas: name, frame, x, y, z, w, h, lean, color, alpha });
}

/*
 * Язык пламени — для любого горящего места: клетки пожара, свечи, а
 * также горящего предмета химии (подключается вызовом отсюда: seed —
 * номер клетки или предмета, от него фаза и рост). h — высота кадра в
 * клетках, k — дополнительный множитель роста (разгорается, гаснет).
 * Возвращает false, если атлас ещё не пришёл.
 */
export function plamya(sprites, x, y, z, seed, time, { h = VFX_TONE.plamya.h, k = 1, alpha = VFX_TONE.plamya.alpha, tint = VFX_TONE.plamya.tint } = {}) {
  const name = 'plamya-petlya';
  if (!atlas(name)) return false;
  const a = ATLASY[name];
  const s = masshtabKletki(seed) * k;
  const frame = kadrAtlasa(a, time + fazaKletki(seed) * a.dur);
  const hh = h * s;
  sprayt(sprites, name, frame, x, y, z, hh * (a.cw / a.ch), hh, tint, alpha);
  return true;
}

/*
 * Вещество на полу: пожар светит сам и дымит искрами.
 *
 * Отзыв Сергея 04.10, п.14: «горящие предметы слишком яркие — ничего
 * не видно». Горящий стог — это 15–25 клеток пожара разом, и до 05.10
 * каждая несла свой свет 1.8 и три сложением-ярких языка: свет
 * складывался в белое пятно, а 12 мест под свет (engine.js,
 * MAX_LIGHTS) занимал пожар — лампы и посох героя рядом гасли.
 * Теперь (FIRE_TONE): свет — один на квадрат 2×2 клетки, сила растёт
 * с числом горящих в нём, но медленнее (√n); языки у клетки внутри
 * пожара тусклее, чем на краю, — край читается, середина не слепит.
 * Мера — доля пикселей с каналом 255 в трёх клетках от стога
 * (pilot-vid/dym-v9.mjs): цель меньше 5%.
 *
 * С 06.10 язык — кадр атласа plamya-petlya (VFX_TONE.plamya): у каждой
 * клетки свой сдвиг фазы и рост, разгорается за FIRE_CATCH, гаснет в
 * последнюю секунду жизни клетки. Атласа нет — три конуса, как было.
 * Искр поверх атласа вдвое меньше: в кадрах свои.
 *
 * Перенесено из scena/zhivaya.js (06.10) — там вызов.
 */
export function fireLayer(world, root, lights, particles, sprites, time, flick) {
  if (!world.ground) return;
  const bins = new Map();
  const burning = (tx, ty) => tx >= 0 && ty >= 0 && tx < world.w && ty < world.h && world.ground[ty * world.w + tx] === GROUND.FIRE;
  const tone = VFX_TONE.plamya;
  for (let i = 0; i < world.ground.length; i += 1) {
    if (world.ground[i] !== GROUND.FIRE) continue;
    const tx = i % world.w, ty = Math.floor(i / world.w);
    const x = tx + 0.5, z = ty + 0.5;
    const key = `${tx >> 1},${ty >> 1}`;
    const bin = bins.get(key) || { x: 0, z: 0, n: 0, seed: i };
    bin.x += x; bin.z += z; bin.n += 1;
    bins.set(key, bin);
    let around = 0;
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if ((dx || dy) && burning(tx + dx, ty + dy)) around += 1;
    const dim = FIRE_TONE.tongue / (1 + FIRE_TONE.crowd * around);
    /* Разгорается за FIRE_CATCH (как горит и в мире), гаснет в последнюю
       секунду; без возраста (сцены проверок) — в полную силу. */
    const age = world.groundAge ? world.groundAge[i] : 1;
    const life = world.groundLife ? world.groundLife[i] : 9;
    const grow = Math.min(1, 0.45 + 0.55 * Math.min(1, age / FIRE_CATCH)) * Math.max(0.35, Math.min(1, life));
    /* Язык — не в самой середине клетки: сдвиг до spread клетки, свой. */
    const ox = (M.hash2(i, 31) - 0.5) * 2 * tone.spread, oz = (M.hash2(37, i) - 0.5) * 2 * tone.spread;
    const drawn = plamya(sprites, x + ox, 0.02, z + oz, i, time, { k: grow, alpha: tone.alpha / (1 + tone.crowd * around) });
    if (!drawn) {
      /* Языки пламени: три конуса на клетку, каждый дышит своим темпом. */
      for (let j = 0; j < 3; j += 1) {
        const a = j * 2.1 + i, r = 0.18 + 0.1 * M.hash2(i, j);
        const hgt = 0.35 + 0.35 * M.hash2(j, i) + 0.12 * Math.sin(time * (7 + j) + i);
        const tongue = new Node('cone', { color: j ? [0.95, 0.32, 0.05] : [1, 0.62, 0.2], emissive: 0.15, alpha: dim, additive: true, unlit: 1 });
        tongue.position = [x + Math.cos(a) * r, hgt * 0.6, z + Math.sin(a) * r];
        tongue.scale = [0.08 + 0.04 * j, hgt * 1.2, 0.08 + 0.04 * j];
        root.add(tongue);
      }
    }
    for (let j = 0; j < (drawn ? 2 : 4); j += 1) {
      const ph = (time * 0.9 + j / 4 + M.hash2(i, j)) % 1;
      const ox2 = (M.hash2(i, j + Math.floor(time * 0.9 + j / 4)) - 0.5) * 0.8;
      const oz2 = (M.hash2(j, i + Math.floor(time * 0.9 + j / 4)) - 0.5) * 0.8;
      particles.push(x + ox2, 0.1 + ph * 1.4, z + oz2, 1, 0.5 + 0.3 * (1 - ph), 0.15, FIRE_TONE.ember * (1 - ph), 0.16 * (1 - ph * 0.5));
    }
  }
  for (const bin of bins.values()) {
    const k = flick(bin.seed * 1.3, 0.4);
    lights.push({ pos: [bin.x / bin.n, FIRE_TONE.lightY, bin.z / bin.n], color: [1, 0.45, 0.14], power: FIRE_TONE.light * Math.sqrt(bin.n) * k, range: FIRE_TONE.range });
  }
}

/* Язычок свечи атласом (свеча операции и свеча-объект). y — низ огня. */
export function svechaPlamya(sprites, x, y, z, seed, time, h = null) {
  const t = VFX_TONE.svecha;
  /* h — высота кадра (свеча-объект, 27.10: по пропорциям, masshtab.js). */
  return plamya(sprites, x, y, z, seed, time, { h: h ?? t.h, alpha: t.alpha, tint: t.tint });
}

/*
 * Пар: три клуба петлёй par-oblako на облако, обычным смешиванием (пар
 * прячет, как и в мире — cloudsBlock). Тает вместе с облаком. Пыль — не
 * здесь: она однократная (vspyshki.js). Возвращает false без атласа —
 * тогда клубы точками (zaklinaniya.js), как было.
 */
export function parOblako(sprites, cl, time) {
  const name = 'par-oblako';
  if (!atlas(name)) return false;
  const a = ATLASY[name], t = VFX_TONE.par;
  const life = Math.max(0, Math.min(1, cl.life / (cl.span || 4)));
  const R = (cl.r || 40) / T * (1 + (1 - life) * 0.5);
  const seed = Math.round(cl.x * 7 + cl.y * 13);
  for (let i = 0; i < 3; i += 1) {
    const ang = i * 2.1 + fazaKletki(seed + i) * 6.28;
    const rr = i === 0 ? 0 : R * 0.5;
    const size = R * t.size * masshtabKletki(seed + i);
    const frame = kadrAtlasa(a, time + fazaKletki(seed * 3 + i) * a.dur);
    sprayt(sprites, name, frame, cl.x / T + Math.cos(ang) * rr, 0.45 + 0.28 * i, cl.y / T + Math.sin(ang) * rr, size, size, t.tint, t.alpha * life, 0.8);
  }
  return true;
}
