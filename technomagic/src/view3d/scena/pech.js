/*
 * Сцена: печь этажа — bakeLevel (пол, стены, масса стен, предметы, земля
 * за оградой, башня-ориентир), буферы моделей с картинкой
 * (setModelStatics), срез вершинам массы (markCut), ров и пропасть
 * (sunkenCell), неизвестная клетка с лиловой меткой (unknownTile).
 * Часть src/view3d/scene.js (разрезан 06.10); снаружи — через scene.js.
 */

import { TILE } from '../../level.js';
import * as M from '../math.js';
import { Builder, Geo, SURF, STRIDE } from '../engine.js';
import { WALL_H } from '../camera.js';
import { TEX_STRIDE } from '../modeli.js';
import { T, KNOWN_TILES, warnedTiles, SUNKEN, levelOf, vidUtoplennoy, DNO_USHCHELYA, KAMEN_DNA, PALETTES, C, SHARD, at, box, baseShade, isTall, fading, tileAt, regions, hasLamp, MO, hasModel, model, KENNEY_STONE, setBakeModels } from './obshchee.js';
import { lamp, exitHatch, door, barrel, hay, boulder, table, crystal, drift, panel, roofBlock } from './predmety.js';
import { brevna, maslo } from './khimiya.js';
/* Деревня и край скалы (06.10, редактор). */
import { derevnyaPol, pleten, derevo, kust, podMosta, mostNastil, stenaSkaly, krayObryvom, lodka, pikiUshchelya } from './derevnya.js';
/* Вид мира «подстанция в промзоне» (этап 22, 27.10): модели Глаз по данным этажа. */
import { FORMA, polFormoy, beregOtkosom, kryltso } from './forma.js';
import { vidMiraPech, zamenaVida, skrytVid, zhilaVmestoKovra } from './vid-mira.js';

/* ---------------------------------------------------------
   ПЕЧЬ ЭТАЖА
   --------------------------------------------------------- */

export function bakeLevel(world, options = {}) {
  const pal0 = PALETTES[world.level.theme] || PALETTES[0];
  /*
   * readable (игра, igra.js; пилот vid.html — без него): ночной этаж на
   * телефоне читается. Пол и стены светлее, масса стен не чёрная, вода
   * рва темнее пола и с бледной кромкой — ров отличим от пола и без цвета
   * (проверка серым, свод п.17). Приёмка Глаз 03.10, числа — в
   * pilot-vid/zamer-chitaemost.mjs.
   */
  const readable = Boolean(options.readable);
  const gain = (c, k) => c.map((x) => Math.min(1, x * k));
  const pal = readable ? { ...pal0, yard: gain(pal0.yard, 1.4), slab: gain(pal0.slab, 1.3), wall: gain(pal0.wall, 1.45) } : pal0;
  const b = new Builder();
  const shadows = new Builder();
  const glass = new Builder();
  /* glass — прозрачные части моделей (стекло банок Глаз, modeli.js prozrachno). */
  setBakeModels(options.models && options.models.ready ? options.models : null, { plain: b.data, tex: new Map(), glass: glass.data });
  const yard = options.yard || regions(world);
  /*
   * Кусок карты (22.10, тормоз 450 мс у Сергея): деревня v2 112×80 печётся
   * целиком ~0,7 с, и любая сменённая клетка (земля сломала плитку, сено
   * сгорело) перепекала всю карту. С chunk печь кладёт только клетки
   * [x0, x1) × [y0, y1); окружение (плоскость за краем, ориентир) — только
   * с okruzhenie. Без chunk — вся карта, как было (пилот, тесты).
   */
  const ch = options.chunk || null;
  const cx0 = ch ? Math.max(0, ch.x0) : 0, cy0 = ch ? Math.max(0, ch.y0) : 0;
  const cx1 = ch ? Math.min(world.w, ch.x1) : world.w, cy1 = ch ? Math.min(world.h, ch.y1) : world.h;
  const okruzhenie = !ch || Boolean(options.okruzhenie);
  const fixtures = { lights: [], forces: [], exits: [], crystals: [], panels: [], lamps: [], unknown: [] };

  /*
   * Масса стен (с 03.10, по задаче «Башни»): клетка стены, у которой все
   * восемь соседей тоже стены, — не стена, а пустота между зонами. Кубом
   * в 1,6 клетки она превращала поле в гигантские глухие блоки. Теперь
   * она — тёмная плоская «крыша» на уровне верха стен, а стеной стоит
   * только край массы, который граничит с полом. massRoof: false — старый
   * вид, для кадра «до» (?massa=0).
   */
  const massRoof = options.massRoof !== false;
  /* readable: клетка у края карты — всегда стена с гранями, а не «масса»:
     крыша массы висит на высоте стены без боков, и с повёрнутой камеры
     (игрок крутит её кнопкой или клавишей) под ней у края карты зияла
     чёрная щель. */
  const solid = (tx, ty) => (readable ? tx >= 0 && ty >= 0 && tx < world.w && ty < world.h : true)
    && tileAt(world, tx, ty) === TILE.WALL;
  const interior = (tx, ty) => {
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (!solid(tx + dx, ty + dy)) return false;
    return true;
  };
  let massCells = 0;

  const occluder = (tx, ty) => isTall(tileAt(world, tx, ty));
  const obryvKray = krayObryvom(world);

  for (let ty = cy0; ty < cy1; ty += 1) {
    for (let tx = cx0; tx < cx1; tx += 1) {
      const t = tileAt(world, tx, ty);
      const h = M.hash2(tx, ty);
      const anchor = [tx + 0.5, ty + 0.5];
      const sunk = vidUtoplennoy(world, t);

      /* Крыша (высота, 06.10): блок вровень со стенами, сверху — кровля,
         по которой ходят. Пола под ней не видно — не кладём. */
      if (t === TILE.ROOF) {
        roofBlock(b, world, tx, ty, pal, anchor, h);
        continue;
      }

      /* Мост (деревня, 06.10): под ним — то, над чем висит (вода или
         обрыв), сверху — настил. Пола под ним нет. */
      if (t === TILE.MOST) {
        sunkenCell(b, world, tx, ty, vidUtoplennoy(world, podMosta(world, tx, ty)), pal, readable, obryvKray);
        mostNastil(b, world, tx, ty, h);
        continue;
      }

      /* ПОЛ — под всем, кроме сплошной стены и утопленных клеток. Углы темнеют у стен. */
      if (t !== TILE.WALL && !sunk && !(FORMA ? polFormoy(b, world, tx, ty, t) : derevnyaPol(b, world, tx, ty, t))) {
        const isYard = yard[ty * world.w + tx] > 0;
        const base = isYard ? pal.yard : pal.slab;
        const v = 0.92 + h * 0.16;
        const corner = (cx, cz) => {
          let n = 0;
          if (occluder(cx - 1, cz - 1)) n += 1;
          if (occluder(cx, cz - 1)) n += 1;
          if (occluder(cx - 1, cz)) n += 1;
          if (occluder(cx, cz)) n += 1;
          const k = v * (1 - Math.min(0.62, n * 0.24));
          return [base[0] * k, base[1] * k, base[2] * k];
        };
        b.floorQuad(tx, ty, 0, [corner(tx, ty), corner(tx, ty + 1), corner(tx + 1, ty + 1), corner(tx + 1, ty)],
          { surf: isYard ? SURF.YARD : SURF.SLAB });
      }

      if (!KNOWN_TILES.has(t)) {
        unknownTile(b, tx, ty, t, fixtures);
        continue;
      }

      if (t === TILE.WALL) {
        if (massRoof && interior(tx, ty)) {
          const roof = pal.cap.map((c) => c * ((readable ? 1.85 : 0.44) + h * 0.06));
          b.floorQuad(tx, ty, WALL_H, [roof, roof, roof, roof], { surf: SURF.ROOF });
          /* floorQuad не знает среза — допишем вершинам массы срез и
             якорь, иначе крыша висела бы над срезанной кромкой. */
          markCut(b, 6, anchor);
          massCells += 1;
          continue;
        }
        const shade = 0.9 + h * 0.18;
        const col = pal.wall.map((c) => c * shade);
        /* Стена Kenney (выбор Сергея): куб 1×1×1, картинка по миру — клетка
           один повтор, камень не тянется на высоту стены; тон — палитра этажа. */
        if (!model('stena', at(tx + 0.5, 0, ty + 0.5, 0, 1, WALL_H, 1), {
          tint: col.map((c) => c / KENNEY_STONE), tintTop: pal.cap.map((c) => c / KENNEY_STONE * 1.15),
          cut: 1, anchor, planarUV: true, shade: baseShade,
        })) {
          box(b, tx, 0, ty, tx + 1, WALL_H, ty + 1,
            { color: col, surf: SURF.BRICK, cut: 1, anchor, shade: baseShade },
            { color: pal.cap, surf: SURF.CAP, cut: 1, anchor });
        }
        /* Фонарь — только на стене, у которой есть пол рядом: иначе он
           светил бы в толщу ограды. */
        const open = [[0, 1], [1, 0], [-1, 0], [0, -1]].find(([dx, dy]) => {
          const n = tileAt(world, tx + dx, ty + dy);
          return !isTall(n) && !SUNKEN.has(n);
        });
        /* В игре на этаже с настоящим светом (world.lights, «Башня»)
           украшений нет (decorLamps: false из igra.js): фонарь, который
           горит и никого не освещает, врал бы о правиле. Лампы этажа
           рисует игра (igra.js, слой «б»). Пилот vid.html — как был. */
        if (hasLamp(tx, ty) && open && options.decorLamps !== false) lamp(b, tx, ty, open, pal, anchor, fixtures);
        continue;
      }

      if (sunk) sunkenCell(b, world, tx, ty, sunk, pal, readable, obryvKray);

      /* Клетка жилы (Улица Вечности, изба): медная жила Глаз вместо половика. */
      if (t === TILE.RUG && !zhilaVmestoKovra(world, tx, ty)) {
        const rug = C(pal.rug).map((c) => c * 1.25 + 0.03);
        b.floorQuad(tx, ty, 0.012, [rug, rug, rug, rug], { surf: SURF.RUG });
      }

      if (t === TILE.EXIT) exitHatch(b, tx, ty, pal, fixtures);

      /* Вид мира (vid-mira.js): клетку рисует модель — своей фигуры у неё
         нет (лес под контейнером, сруб под избой) или модель вместо фигуры. */
      if (skrytVid(world, tx, ty)) continue;
      if (zamenaVida(b, shadows, world, t, tx, ty, h, fixtures)) continue;

      if (isTall(t)) door(b, glass, world, tx, ty, t, pal, anchor, fixtures);
      if (FORMA && t === TILE.DOOR) kryltso(b, world, tx, ty);

      const pb = fading(b, tx + 0.5, ty + 0.5);
      if (t === TILE.BARREL) barrel(pb, shadows, tx + 0.5, ty + 0.5, h);
      if (t === TILE.HAY) hay(pb, shadows, tx + 0.5, ty + 0.5, h);
      if (t === TILE.BOULDER) boulder(pb, shadows, tx + 0.5, ty + 0.5, h);
      if (t === TILE.TABLE) table(pb, shadows, world, tx, ty, h);
      if (t === TILE.CRYSTAL) crystal(pb, shadows, tx + 0.5, ty + 0.5, h, fixtures);
      if (t === TILE.PANEL) panel(pb, shadows, world, tx, ty, fixtures);
      if (t === TILE.DRIFT) drift(pb, shadows, tx + 0.5, ty + 0.5, h);
      /* Химия мира (06.10): бревенчатая стена и бочка масла. */
      if (t === TILE.LOG) brevna(b, world, tx, ty, anchor);
      if (t === TILE.OIL) maslo(pb, shadows, tx + 0.5, ty + 0.5, h);
      /* Деревня (06.10): плетень, дерево, куст. */
      if (t === TILE.PLETEN) pleten(pb, shadows, world, tx, ty, h);
      if (t === TILE.DEREVO) derevo(pb, shadows, tx, ty, h);
      if (t === TILE.KUST) kust(pb, shadows, tx, ty, h);
    }
  }
  /* Лодки у причала (деревня v2) — декор на воде, клетки не трогает. */
  for (const [lx, ly, dir] of world.level.lodki || []) {
    if (lx >= cx0 && lx < cx1 && ly >= cy0 && ly < cy1) lodka(b, lx, ly, dir);
  }
  /* Вид мира (этап 22): трубы, водонапорка, цех, линия, счётчики, фонари. */
  vidMiraPech(b, shadows, world, { x0: cx0, y0: cy0, x1: cx1, y1: cy1 }, fixtures);

  /*
   * За оградой — та же ночная земля, только темнее. Без неё край карты
   * в изометрии читается чёрной дырой, и кадр выглядит обрезанным.
   */
  const outside = pal.yard.map((c) => c * (readable ? 0.9 : 0.55));
  const far = 40;
  /* voidMask — щуп замера пустоты (igra.js, probe): за краем чистый пурпур. */
  /* Вершина скалы (уровень `skala`, «Двор алхимика»): снаружи не двор, а
     пустота далеко внизу — плоскость на дне обрыва, почти чёрная. */
  const skala = obryvKray;
  const piki = skala && world.level && world.level.obryvPiki;
  const outsideLook = options.voidMask ? { color: [1, 0, 1], emissive: 6, surf: SURF.PLAIN }
    : piki ? { color: KAMEN_DNA, surf: SURF.PLAIN }
    : skala ? { color: [0.01, 0.01, 0.015], surf: SURF.ABYSS } : { color: outside, surf: SURF.YARD };
  for (const [x0, z0, x1, z1] of okruzhenie ? [[-far, -far, world.w + far, 0], [-far, world.h, world.w + far, world.h + far], [-far, 0, 0, world.h], [world.w, 0, world.w + far, world.h]] : []) {
    b.add(Geo.quad(), at((x0 + x1) / 2, piki ? DNO_USHCHELYA - 0.01 : skala ? -7.01 : -0.01, (z0 + z1) / 2, 0, x1 - x0, 1, z1 - z0), outsideLook);
  }

  /*
   * Башня-ориентир (выбор Сергея), только на этаже с ядром: встаёт из
   * массы стен — на ближайшей к ядру клетке, у которой все соседи стены
   * (в «Башне» это блок 3×3 во дворе под залом). За оградой её не видно:
   * камера держит кадр в пределах карты (первый кадр 05.10 — пусто).
   * Рисуется живой частью кадра (createLiveScene): между камерой и героем
   * она редеет, а не закрывает его.
   */
  const core = (world.props || []).find((p) => p.kind === 'core');
  if (okruzhenie && hasModel('bashnya') && world.level.operation && core) {
    let best = null;
    for (let ty = 1; ty < world.h - 1; ty += 1) {
      for (let tx = 1; tx < world.w - 1; tx += 1) {
        if (!solid(tx, ty) || !interior(tx, ty)) continue;
        const d = Math.hypot(tx + 0.5 - core.x / T, ty + 0.5 - core.y / T);
        if (!best || d < best.d) best = { x: tx + 0.5, z: ty + 0.5, d };
      }
    }
    if (best) fixtures.landmark = { id: 'bashnya', x: best.x, z: best.z, scale: 3.4, ry: 0.5 };
  }

  const models = [...MO.tex.entries()].map(([key, t]) => ({ key: `mdl:${key}`, data: t.data, texture: t.texture }));
  const modelVertices = models.reduce((n, m) => n + m.data.length / TEX_STRIDE, 0);
  setBakeModels(null, null);
  return { opaque: b.data, shadows: shadows.data, glass: glass.data, models, fixtures, vertices: b.count + shadows.count + glass.count + modelVertices, massCells };
}

/*
 * Буферы моделей с картинкой в рендерер: по одному на картинку. Старые,
 * которых в этой печи нет (уровень сменился), снимаются — иначе висели бы
 * стены прошлого этажа.
 */
export function setModelStatics(renderer, baked) {
  const keep = new Set((baked.models || []).map((m) => m.key));
  renderer.statics = renderer.statics.filter((s) => !s.key.startsWith('mdl:') || keep.has(s.key));
  for (const m of baked.models || []) renderer.setStatic(m.key, m.data, { stride: TEX_STRIDE, texture: m.texture });
}

/* Последним n вершинам — срез 1 и якорь клетки. */
function markCut(b, n, anchor) {
  for (let i = b.data.length - n * STRIDE; i < b.data.length; i += STRIDE) {
    b.data[i + 11] = 1;
    b.data[i + 13] = anchor[0];
    b.data[i + 14] = anchor[1];
  }
}

/*
 * Ров, его состояния и пропасть: поверхность на своей высоте и откосы
 * там, где сосед выше. У пропасти откос уходит в черноту (SURF.ABYSS
 * темнит по глубине), а по кромке горит тонкая лиловая линия — та же,
 * что у плоского вида: глубину видно, дна нет.
 */
function sunkenCell(b, world, tx, ty, sunk, pal, readable = false, obryvKray = false) {
  const y = sunk.level;
  const v = 0.9 + 0.15 * M.hash2(tx * 3, ty * 5);
  /* Вода рва в читаемом виде темнее: серым она была вровень с полом
     (разница медиан 0.1 уровня из 255 — жила только цветом). */
  const deep = readable && sunk.name === 'DEEP' ? 0.6 : 1;
  const col = sunk.color.map((x) => x * v * deep);
  if (readable && sunk.name === 'DEEP') {
    /*
     * Вода рва читается водой (отзыв 06.10, п.3.7: «не понимаю, что это
     * за вода»): у берега — мель, светлее и бирюзовее, к середине — глубина,
     * темнее. Угол клетки — мель, если хоть одна из четырёх клеток вокруг
     * него не вода. Рябь и блики — в шейдере (engine.js, «ров»).
     */
    const water = (cx, cy) => tileAt(world, cx, cy) === tileAt(world, tx, ty);
    const corner = (cx, cy) => {
      const shore = !(water(cx - 1, cy - 1) && water(cx, cy - 1) && water(cx - 1, cy) && water(cx, cy));
      return shore ? [col[0] * 1.5 + 0.03, col[1] * 1.5 + 0.07, col[2] * 1.35 + 0.07] : col.map((c) => c * 0.75);
    };
    b.floorQuad(tx, ty, y, [corner(tx, ty), corner(tx, ty + 1), corner(tx + 1, ty + 1), corner(tx + 1, ty)], { surf: sunk.surf });
  } else b.floorQuad(tx, ty, y, [col, col, col, col], { surf: sunk.surf });
  /* Пики дна не прошивают цех на дне ущелья (vid-mira.js). */
  if (sunk.piki && !skrytVid(world, tx, ty)) pikiUshchelya(b, tx, ty, y);
  const edges = [
    /* сосед, две точки ребра, нормаль внутрь клетки */
    [[0, -1], [tx, ty], [tx + 1, ty], [0, 0, 1]],
    [[1, 0], [tx + 1, ty], [tx + 1, ty + 1], [-1, 0, 0]],
    [[0, 1], [tx + 1, ty + 1], [tx, ty + 1], [0, 0, -1]],
    [[-1, 0], [tx, ty + 1], [tx, ty], [1, 0, 0]],
  ];
  for (const [[dx, dy], a, e, n] of edges) {
    const nx = tx + dx, ny = ty + dy;
    const sosed = tileAt(world, nx, ny);
    /* Мост висит над тем же, что рядом: стенки к нему нет (деревня, 06.10). */
    if (sosed === TILE.MOST) continue;
    /* Край карты обрывом: за краем пустота, стенки наружу нет — иначе
       краевая пропасть читалась канавой, а не краем скалы. */
    if (obryvKray && sunk.pit && (nx < 0 || ny < 0 || nx >= world.w || ny >= world.h)) continue;
    const top = levelOf(sosed);
    if (top <= y + 0.001) continue;
    /* Край скалы у пропасти и обрыва: камень уступами, вниз — в черноту
       (scena/derevnya.js, stenaSkaly). Ров — кладка, как была. */
    if (sunk.pit) {
      stenaSkaly(b, a, e, n, top, y, tx, ty);
    } else if (FORMA && sunk.name === 'DEEP' && world.level && world.level.lodki) {
      /* Река деревни — откос с камнями (forma.js), без борта и кромки. */
      beregOtkosom(b, a, e, n, top, y, tx, ty);
      continue;
    } else {
      const stone = pal.wall.map((x) => x * 0.75);
      const bottom = stone.map((x) => x * 0.45);
      b.quad4([[a[0], top, a[1]], [e[0], top, e[1]], [e[0], y, e[1]], [a[0], y, a[1]]], n,
        [stone, stone, bottom, bottom], { surf: SURF.BRICK });
    }
    if (readable && !sunk.pit && top > -0.01) {
      /* Кромка рва: бледный камень на краю берега, 0.14 клетки. Серым она
         светлее и пола, и воды — граница рва видна без цвета. */
      const curb = [0.62, 0.6, 0.56];
      const ox = -n[0] * 0.14, oz = -n[2] * 0.14;
      b.quad4([[a[0], 0.012, a[1]], [e[0], 0.012, e[1]], [e[0] + ox, 0.012, e[1] + oz], [a[0] + ox, 0.012, a[1] + oz]], [0, 1, 0],
        [curb, curb, curb, curb], { surf: SURF.CAP });
    }
    if (sunk.skala && top > -0.01) {
      /* Кромка скалы: светлый камень на краю, без свечения. */
      const lip = [0.55, 0.5, 0.44];
      const ox = -n[0] * 0.1, oz = -n[2] * 0.1;
      b.quad4([[a[0], 0.006, a[1]], [e[0], 0.006, e[1]], [e[0] + ox, 0.006, e[1] + oz], [a[0] + ox, 0.006, a[1] + oz]], [0, 1, 0],
        [lip, lip, lip, lip], { surf: SURF.CAP });
    } else if (sunk.pit && top > -0.01) {
      /* Кромка: тонкая полоса на краю соседнего пола. */
      const rim = [0.5, 0.32, 0.78];
      const ox = -n[0] * 0.07, oz = -n[2] * 0.07;
      b.quad4([[a[0], 0.004, a[1]], [e[0], 0.004, e[1]], [e[0] + ox, 0.004, e[1] + oz], [a[0] + ox, 0.004, a[1] + oz]], [0, 1, 0],
        [rim, rim, rim, rim], { emissive: 0.7 });
    }
  }
}

/* Неизвестная клетка: пол уже лёг, сверху — лиловая метка и запись в консоль. */
function unknownTile(b, tx, ty, t, fixtures) {
  const x = tx + 0.5, z = ty + 0.5;
  const mark = [1, 0.2, 0.85];
  b.add(SHARD, at(x, 0.62, z, 0.4, 0.22, 0.36, 0.22), { color: mark, emissive: 1.2 });
  b.add(Geo.ring(0.34, 0.44, Math.PI * 2, 24), at(x, 0.02, z), { color: mark, emissive: 0.9 });
  fixtures.unknown.push({ x: tx, y: ty, tile: t });
  if (!warnedTiles.has(t)) {
    warnedTiles.add(t);
    console.warn(`[vid] клетка с номером ${t} отрисовке неизвестна (первая — ${tx},${ty}): нарисована полом с лиловой меткой. Допиши её в DRAWN в src/view3d/scene.js.`);
  }
}
