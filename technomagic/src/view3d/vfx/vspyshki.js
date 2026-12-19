/*
 * Однократные вспышки атласами (06.10) — поверх того, что уже рисует
 * сцена (кольца, искры, обломки остаются): атлас добавляет «как это
 * выглядело», мир по-прежнему говорит «что случилось».
 *
 *   бочка вскрыта          kodeks-ogon   (клетка BARREL → другое; и OIL,
 *                                         когда химия её заведёт)
 *   валун, сугроб разбиты   dustimpact
 *   пыль поднялась          dustimpact    (облако kind 'dust')
 *   ров замёрз, лёд лёг     frostbloom
 *   занялся огонь           kodeks-iskra  (новая клетка пожара — одна
 *                                         вспышка на квадрат 2×2)
 *   попадание               по веществу: угли — kodeks-iskra, камень и
 *                                         песок — dustimpact, стужа —
 *                                         frostbloom, молния — arclightning
 *   разряд в воду           kodeks-tok-voda (место удара, world.charged)
 *   оглушённый током        arclightning  петлёй со своей фазой
 *
 * Всё читается из мира, как и остальная сцена; ничего не пишется. Короткие
 * вещи мира (кольцо попадания живёт 0.22 с, удар тока — полсекунды) короче
 * атласа, поэтому их начало запоминается здесь, и вспышка доигрывает до
 * конца по часам отрисовки.
 *
 * 11.12: огонь, искра, молния, ток-вода, всплеск (вода), пар — текстуры
 * Кодекса по выбору Сергея (docs/vybor/vfx-kodeks.html), атласы kodeks-*.
 */

import { GROUND } from '../../field.js';
import { TILE } from '../../level.js';
import { lookByColour } from '../vid-zaklinaniy.js';
import { T } from '../scena/obshchee.js';
import { ATLASY, VFX_TONE, atlas, kadrAtlasa, zhivoyAtlas, fazaKletki } from './atlasy.js';
import { sprayt } from './ogon.js';

/* Вид вспышки: атлас, размер кадра в клетках, высота середины, цвет. */
export const VSPYSHKI = {
  bochka: { atlas: 'kodeks-ogon', size: 2.6, y: 0.6, color: [1, 0.9, 0.8] },
  kamen: { atlas: 'dustimpact', size: 2.6, y: 0.35, color: [1, 0.95, 0.85] },
  pyl: { atlas: 'dustimpact', size: 2.4, y: 0.4, color: [0.9, 0.82, 0.7] },
  holod: { atlas: 'frostbloom', size: 1.8, y: 0.3, color: [0.9, 1, 1] },
  podzhog: { atlas: 'kodeks-iskra', size: 1.7, y: 0.45, color: [1, 0.9, 0.8] },
  razryad: { atlas: 'kodeks-tok-voda', size: 1.7, y: 0.7, color: [1, 0.96, 0.78] },
  tok: { atlas: 'kodeks-molniya', size: 1.25, y: 0.8, color: [1, 0.96, 0.8] },
  /* 11.12: всплеск и пар — новые вспышки попадания (выбор Сергея). */
  vsplesk: { atlas: 'kodeks-vsplesk', size: 1.4, y: 0.25, color: [0.9, 1, 1] },
  par: { atlas: 'kodeks-par', size: 1.8, y: 0.5, color: [0.92, 0.95, 1] },
};

/* Попадание — по форме вещества (vid-zaklinaniy.js, look.primary). */
const PO_VESHCHESTVU = { ember: 'podzhog', magma: 'podzhog', rock: 'kamen', grain: 'pyl', flake: 'holod', zigzag: 'tok', drop: 'vsplesk', puff: 'par' };

/* Клетка изменилась (main.js / igra: changes, age в секундах мира). */
export function vidIzmeneniya(ch) {
  if (ch.from === TILE.BARREL || (TILE.OIL !== undefined && ch.from === TILE.OIL)) return 'bochka';
  if (ch.from === TILE.BOULDER || ch.from === TILE.DRIFT) return 'kamen';
  if (ch.to === TILE.FROZEN && ch.from !== TILE.FROZEN) return 'holod';
  return null;
}

/* Одна вспышка вида vid на секунде t от начала; false — атласа нет или
   вспышка кончилась. */
export function vspyshka(sprites, vid, x, z, t, k = 1) {
  const v = VSPYSHKI[vid];
  if (!v) { console.warn(`vfx: нет вспышки «${vid}»`); return false; }
  const a = ATLASY[v.atlas];
  if (!zhivoyAtlas(a, t) || !atlas(v.atlas)) return false;
  /* Один кадр Кодекса: растёт ×0,7→×1,2 и гаснет — иначе мёртвая наклейка. */
  const u = a.kodeks ? Math.min(1, t / a.dur) : 0;
  const kk = a.kodeks ? k * (0.7 + 0.5 * u) : k;
  const al = a.kodeks ? VFX_TONE.vspyshka.alpha * (1 - u * u) : VFX_TONE.vspyshka.alpha;
  sprayt(sprites, v.atlas, kadrAtlasa(a, t), x, v.y, z, v.size * kk, v.size * kk, v.color, al, 1);
  return true;
}

/* Сколько вспышек помнится разом — потолок, а не ожидание: в замерах
   часы отрисовки стоят, и без потолка список рос бы без конца. */
const POMNIM_MAX = 48;

export function createVspyshki() {
  const seen = new WeakSet();
  let idut = [];
  const zapomnit = (key, vid, x, z, time) => {
    if (!key || typeof key !== 'object' || seen.has(key)) return;
    seen.add(key);
    idut.push({ vid, x, z, born: time });
    if (idut.length > POMNIM_MAX) idut = idut.slice(-POMNIM_MAX);
  };

  /* Квадраты 2×2, где вещество родилось только что: одна вспышка на
     квадрат — стог из двадцати клеток не даёт двадцать вспышек. Клетка,
     лежащая с начала этажа (лёд рва), не вспыхивает. */
  function rodilos(world, kind, vid, sprites) {
    if (!world.ground || !world.groundAge) return;
    const dur = ATLASY[VSPYSHKI[vid].atlas].dur;
    const bins = new Map();
    for (let i = 0; i < world.ground.length; i += 1) {
      if (world.ground[i] !== kind) continue;
      const age = world.groundAge[i];
      if (!(age < dur) || !((world.time || 0) - age > 0.2)) continue;
      const tx = i % world.w, ty = Math.floor(i / world.w);
      const key = `${tx >> 1},${ty >> 1}`;
      const b = bins.get(key);
      if (!b || age < b.age) bins.set(key, { age, x: tx + 0.5, z: ty + 0.5 });
    }
    for (const b of bins.values()) vspyshka(sprites, vid, b.x, b.z, b.age);
  }

  return function vspyshkiLayer(world, sprites, time, changes = []) {
    rodilos(world, GROUND.FIRE, 'podzhog', sprites);
    rodilos(world, GROUND.ICE, 'holod', sprites);

    /* Щиток сторожки искрит раз в 2,4 с (пролог, src/hab/prolog.js). */
    const isk = world.prolog && world.prolog.iskrit;
    /* Молния в руках рядом — зовёт: чаще (src/hab/prolog.js, zovShchitka). */
    if (isk) vspyshka(sprites, 'tok', isk[0] + 0.5, isk[1] + 0.5, (time || 0) % (world.prolog.zov && world.prolog.zovAt === isk ? 0.7 : 2.4));
    /* Дуга на полпути к посоху — тот же атлас тока, видно и когда щиток у края кадра. */
    const za = world.prolog && world.prolog.zov && world.prolog.zovAt;
    if (za && world.player) {
      const k = Math.min(0.5, 3 / world.prolog.zov);
      const px = world.player.x / T, pz = world.player.y / T;
      if (za !== isk) vspyshka(sprites, 'tok', za[0] + 0.5, za[1] + 0.5, (time || 0) % 0.7);
      vspyshka(sprites, 'tok', za[0] + 0.5 + (px - za[0] - 0.5) * k, za[1] + 0.5 + (pz - za[1] - 0.5) * k, ((time || 0) + 0.35) % 0.7);
    }

    for (const ch of changes) {
      const vid = vidIzmeneniya(ch);
      if (vid) vspyshka(sprites, vid, ch.x + 0.5, ch.y + 0.5, ch.age);
    }

    for (const cl of world.clouds || []) {
      if (cl.kind === 'dust') vspyshka(sprites, 'pyl', cl.x / T, cl.y / T, (cl.span || 2.6) - cl.life, Math.max(0.7, (cl.r || 40) / 40));
    }

    for (const ring of world.pops || []) {
      const look = lookByColour(ring.colour);
      const vid = look && PO_VESHCHESTVU[look.primary];
      if (vid) zapomnit(ring, vid, ring.x / T, ring.y / T, time);
    }
    if (world.charged && world.charged.tiles && Number.isFinite(world.charged.x)) {
      zapomnit(world.charged, 'razryad', world.charged.x / T, world.charged.y / T, time);
    }

    idut = idut.filter((e) => {
      const t = time - e.born;
      if (t < 0) return false;
      return vspyshka(sprites, e.vid, e.x, e.z, t) || !atlas(VSPYSHKI[e.vid].atlas) && t < ATLASY[VSPYSHKI[e.vid].atlas].dur;
    });

    /* Оглушённый трещит: разряд петлёй, у каждого тела своя фаза. */
    const a = ATLASY.arclightning;
    for (const body of [world.player, ...(world.enemies || []), ...(world.corpses || [])]) {
      if (!body || !(body.zap > 0)) continue;
      const seed = Math.round(body.x * 3 + body.y * 5);
      vspyshka(sprites, 'tok', body.x / T, body.y / T, (time + fazaKletki(seed) * a.dur) % a.dur, 0.9);
    }
  };
}
