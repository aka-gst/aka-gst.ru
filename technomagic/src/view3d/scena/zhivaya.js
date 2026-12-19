/*
 * Сцена: живая часть кадра — createLiveScene: огни, силовые двери,
 * башня-ориентир, выход, кристаллы, ядро и свечи, пожар, маги (моделями
 * или процедурными фигурами), трупы, кольцо героя; потом слои
 * заклинаний, следов, подсказки и рамки под указателем.
 * Часть src/view3d/scene.js (разрезан 06.10); снаружи — через scene.js.
 */

import * as M from '../math.js';
import { Node, SURF } from '../engine.js';
import { createGait, stepGait } from '../hodba.js';
import { modelNodes, actorModel, Aktyor } from '../modeli.js';
import { T, C } from './obshchee.js';
import { TILE } from '../../level.js';
import { PROPORCII, masshtabAktyora } from '../masshtab.js';
/* Фонарь Монтёров на кристалле (этап 22) — vid-mira.js. */
import { sozdatFonariKristall } from './vid-mira.js';
import { makeFigure, animate, lay, makeFlatHero, stateOf, propsFor } from './figury.js';
import { setSpellRenderer, spellLayer } from './zaklinaniya.js';
import { changeLayer, hintLayer, cursorLayer, frameGeometry } from './sloi.js';
import { WALL_H } from '../camera.js';
/* Объекты мира (src/obekty/): бочки, свечи на их настоящих x, y, z. */
import { createObektyLayer } from './obekty.js';
/* Звери шептуна и метка захвата (этап 7, 27.10). */
import { createZveriSloy } from './zveri.js';
import { sozdatBankuYadra } from './propy.js';
/* Эффекты атласами (06.10): пожар, свеча, вспышки — src/view3d/vfx/. */
import { fireLayer, svechaPlamya } from '../vfx/ogon.js';
import { createVspyshki } from '../vfx/vspyshki.js';
/* Стихия в руке у навершия (06.10, src/view3d/vfx/ruka.js). */
import { rukaVid } from '../vfx/ruka.js';
/* Прошлые «я» (этап 14): призрак героя — та же модель, полупрозрачная. */
import { vidimyePrizraki } from '../../derevnya2/prizrak.js';
import { prizrakVid } from './prizrak.js';

/*
 * Высота героя (src/mir/vysota.js): p.z — ступень (0 пол, 1 бочка, 2
 * крыша), дробная на подъёме и спуске; ступень 1 — верх бочки, 2 — кровля
 * вровень со стенами. Прыжок — дуга p.arc (на месте и с разбега, её
 * считает мир). Остальные тела всегда на полу.
 * Присед и подъём у героя-модели — позой по костям (modeli.js, kosti.js,
 * 27.10: «герой просто уменьшается» — сжатия модели больше нет). Сжатие
 * (squat) осталось только процедурной фигуре — запасной, без костей.
 */
const STEP_Y = 0.78;
/* Множитель цвета героя-модели (см. ниже, «герой светлее прочих»). */
const TON_GEROYA = { mag: [1.7, 1.7, 1.8], geroy: [1.15, 1.15, 1.2] };
/*
 * Верх ступени 1 по клетке, на которой стоит герой (26.10, обход
 * «видимое = опора», tests/derevnya2-opora.mjs): стол нарисован в 0,6,
 * верх плетня — 0,5; до этого герой на них висел в воздухе на высоте
 * бочки (0,78). Бочка и бочка масла — 0,78, как были.
 */
export const VERH_STUPENI = new Map([[TILE.TABLE, PROPORCII.stol], [TILE.PLETEN, PROPORCII.pletenVerh], [TILE.BARREL, PROPORCII.bochka], [TILE.OIL, PROPORCII.bochka]]);
/* Свет героя — круг над головой (10.12), см. героя в кадре ниже. */
export const GEROY_SVET = { sila: 2.6 };
export const TON_VRAGA = [0.62, 0.62, 0.66];
export const TON_SOSTOYANIYA = { on: true };
function tonSostoyaniya(o, time) {
  if (o.burning > 0) { const f = 0.8 + 0.2 * Math.sin(time * 19 + o.x); return { c: [1.5 * f, 0.5 * f, 0.18], e: 0.35 * f }; }
  if ((o.brittle || 0) > 0) return { c: [0.7, 1.05, 1.4], e: 0.3 };
  if ((o.wet || 0) > 0) return { c: [0.35, 0.55, 1.15], e: 0.12 };
  return null;
}
export function vysotaOpory(tile, z) {
  const verh = VERH_STUPENI.get(tile) ?? STEP_Y;
  return z <= 1 ? z * verh : verh + (z - 1) * (WALL_H - verh);
}
function liftOf(obj, kind, world = null) {
  if (kind !== 'player') return 0;
  const z = obj.z || 0;
  const tx = Math.floor(obj.x / T), ty = Math.floor(obj.y / T);
  const tile = world && tx >= 0 && ty >= 0 && tx < world.w && ty < world.h ? world.tiles[ty * world.w + tx] : null;
  const base = vysotaOpory(tile, z);
  return base + (obj.arc || 0);
}
function squat(obj, kind) {
  if (kind !== 'player') return 1;
  const c = obj.climb;
  if (c && c.kind === 'climb' && Number.isFinite(c.pull)) {
    const k = c.pull;
    const rest = obj.crouch ? 0.72 : 1;
    if (k < 0.3) return 1.08;
    if (k < 0.75) return 0.74;
    return 0.74 + ((k - 0.75) / 0.25) * (rest - 0.74);
  }
  return obj.crouch ? 0.72 : 1;
}

/* ---------------------------------------------------------
   ЖИВАЯ ЧАСТЬ КАДРА
   --------------------------------------------------------- */

export function createLiveScene(renderer) {
  const nodes = new WeakMap();
  /* Шаг каждой фигуры (hodba.js): у кого сколько пройдено. */
  const gaits = new WeakMap();
  let gaitSeed = 0;
  const gaitOf = (obj) => {
    let g = gaits.get(obj);
    if (!g) { g = createGait((gaitSeed += 1.7)); gaits.set(obj, g); }
    return g;
  };
  const corpseNodes = new WeakMap();
  const ring = new Node('ring', { color: C('#4fe8ff'), emissive: 0.7, alpha: 0.85, additive: true, unlit: 1 });
  /* Присел — кольцо фиолетовое, ровное и шире (отзыв 06.10, часть 7:
     «присесть только забыл» — состояние видно под ногами). */
  const RING_UP = C('#4fe8ff');
  const RING_LOW = C('#b483ff');
  const flames = new Map();
  setSpellRenderer(renderer);
  const obektyLayer = createObektyLayer(renderer);
  const zveriSloy = createZveriSloy(), bankaYadra = sozdatBankuYadra();
  const vspyshkiLayer = createVspyshki();
  /* Шары стихий в руке (vfx/ruka.js): ядро и ореол, узлы переиспользуются
     из кадра в кадр. */
  const rukaShary = [];
  renderer.register('frame', frameGeometry());
  /*
   * Герой для замера «сколько его видно»: та же фигура, но ровного цвета
   * без света и свечения. По цвету героя мерить нельзя — синий балахон
   * путается с синим полом, а в тёмном углу живой герой отличается от
   * пола меньше порога. Ровный цвет отличается всегда, и мера считает
   * заслонённость, а не освещённость.
   */
  let flatHero = null;
  /*
   * ПЕРСОНАЖИ МОДЕЛЯМИ (modeli.js). Библиотека — renderer.models (её
   * ставит игра или пилот); нет её, нет модели, не собралась программа
   * кожи — фигура процедурная, как до 05.10. Клип — из того, что фигура
   * делает в мире: путь между кадрами отрисовки (скорость), удар по ней
   * (hitFlash, у героя — убыль hp), выстрел/заклинание (flash, у героя —
   * замах или новый откат), замах дубинкой (swing), лежит (downed, труп).
   */
  const aktyors = new WeakMap();
  /* Фонари Монтёров на кристалле (этап 22): свои узлы по id фонаря. */
  const fonariKristall = sozdatFonariKristall();
  let lastTime = null;
  let landmark = null;
  function aktyorFor(obj, kind) {
    const lib = renderer.models;
    if (!lib || !lib.ready || !renderer.skinProgram) return null;
    const id = actorModel(kind, obj);
    if (!lib.has(id)) return null;
    let a = aktyors.get(obj);
    if (!a || a.id !== id) {
      a = new Aktyor(lib, id);
      a.seen = { x: obj.x / T, z: obj.y / T, hit: obj.hitFlash || 0, hp: obj.hp, cool: obj.cooldown || 0, wind: obj.windup || 0, flash: obj.flash || 0, swing: obj.swing || 0, speed: 0 };
      aktyors.set(obj, a);
    }
    return a;
  }
  function figureFor(obj, kind, element) {
    let n = nodes.get(obj);
    if (!n || n.kind !== kind) {
      n = makeFigure(kind, element);
      n.kind = kind;
      nodes.set(obj, n);
    }
    return n;
  }

  function flameNode(key) {
    let f = flames.get(key);
    if (!f) {
      f = new Node();
      f.outer = f.add(new Node('sphere', { color: [1, 0.45, 0.12], emissive: 2.2, alpha: 0.55, additive: true }));
      f.inner = f.add(new Node('sphere', { color: [1, 0.85, 0.5], emissive: 2.6, alpha: 0.9, additive: true }));
      flames.set(key, f);
    }
    return f;
  }

  return {
    ring,
    /*
     * Собирает узлы и свет на этот кадр. Ничего не пишет в мир.
     * time — часы отрисовки (мерцание, парение), а не часы мира: кадр с
     * остановленным миром всё равно живой.
     */
    update(world, baked, time, options = {}) {
      const { hideHero = false, flatHero: flat = false } = options;
      const root = renderer.scene;
      root.children.length = 0;
      const lights = [];
      const particles = [];
      const soft = [];
      /* Спрайты атласов (vfx/risovat.js рисует их из renderer.sprites). */
      const sprites = [];
      const fx = baked.fixtures;
      const flick = (seed, amount) => 1 - amount + amount * (0.55 + 0.45 * Math.sin(time * 9.1 + seed) * Math.sin(time * 5.3 + seed * 1.7));

      for (const l of fx.lights) lights.push({ ...l, power: l.power * flick(l.pos[0] * 3 + l.pos[2], l.flicker || 0) });
      /* Фонарь на стене горит и тогда, когда стена призрачна (06.10):
         стена стоит в полный рост, свет — на ней, а не в воздухе. */
      for (const l of fx.lamps) lights.push({ pos: l.pos, color: l.color, power: 1.5, range: 5.6 });

      /* Силовые двери: полотно мерцает, по нему бегут искры. */
      for (const f of fx.forces) {
        /* Поворот вкладывается узлом в узел: так он не зависит от порядка
           осей в compose. */
        const holder = new Node();
        holder.position = [f.x, 0.72, f.z];
        holder.rotation = [0, f.ry, 0];
        const n = holder.add(new Node('quad', { color: f.color, emissive: 1.1, alpha: 0.4 + 0.1 * Math.sin(time * 7 + f.x), additive: true, unlit: 1 }));
        n.rotation = [Math.PI / 2, 0, 0];
        n.scale = [0.56, 1, 1.3];
        root.add(holder);
        for (let i = 0; i < 6; i += 1) {
          const ph = (time * 0.7 + i / 6) % 1;
          const off = (M.hash2(i, Math.floor(time * 0.7 + i / 6)) - 0.5) * 0.5;
          const px = f.ry ? f.x : f.x + off, pz = f.ry ? f.z + off : f.z;
          particles.push(px, 0.1 + ph * 1.25, pz, f.color[0], f.color[1], f.color[2], 0.8 * (1 - ph), 0.09);
        }
      }

      /* Башня-ориентир (bakeLevel, fixtures.landmark): между камерой и
         героем — полупрозрачная, иначе пятиклеточная башня прятала бы его. */
      const lm = fx.landmark;
      const lmNodes = lm && renderer.models ? (landmark || (landmark = modelNodes(renderer.models, lm.id))) : null;
      if (lmNodes) {
        lmNodes.position = [lm.x, -0.01, lm.z];
        lmNodes.rotation = [0, lm.ry, 0];
        lmNodes.scale = [lm.scale, lm.scale, lm.scale];
        const c = renderer.cut, rx = lm.x - c.center[0], rz = lm.z - c.center[2];
        const along = rx * c.dir[0] + rz * c.dir[1], side = Math.abs(rx * c.dir[1] - rz * c.dir[0]);
        const hides = c.on && along > -0.5 && along < 9 && side < 1.6;
        for (const n of lmNodes.children) { n.material.alpha = hides ? 0.3 : 1; n.material.color = [1.05, 1.05, 1.1]; }
        root.add(lmNodes);
      }

      /* Фонари Монтёров под током на кристалле (этап 22, vid-mira.js). */
      fonariKristall(world, renderer.models, root, lights, flick);

      /* Выход: светится, только когда открыт — свет и есть сообщение. */
      for (const e of fx.exits) {
        if (!world.exitOpen) continue;
        const n = new Node('ring', { color: e.color, emissive: 0, alpha: 0.55 + 0.2 * Math.sin(time * 3), additive: true, unlit: 1 });
        n.position = [e.x, 0.06, e.z];
        n.scale = [0.46, 1, 0.46];
        root.add(n);
        lights.push({ pos: [e.x, 0.5, e.z], color: e.color, power: 0.7, range: 3.2 });
        for (let i = 0; i < 4; i += 1) {
          const ph = (time * 0.5 + i / 4) % 1, a = i * 1.7 + Math.floor(time * 0.5 + i / 4);
          particles.push(e.x + Math.cos(a) * 0.3, 0.1 + ph * 1.1, e.z + Math.sin(a) * 0.3, e.color[0], e.color[1], e.color[2], 0.7 * (1 - ph), 0.07);
        }
      }

      /* Искры у кристаллов: подсказка «тут живёт разряд». */
      for (const c of fx.crystals) {
        for (let i = 0; i < 5; i += 1) {
          const a = time * (0.6 + i * 0.13) + i * 2.1;
          particles.push(c.x + Math.cos(a) * 0.45, 0.6 + 0.4 * Math.sin(a * 1.3 + i), c.z + Math.sin(a) * 0.45, 1, 0.88, 0.4, 0.75, 0.05);
        }
      }

      /* Предметы операции: ядро и свечи. */
      for (const prop of world.props || []) {
        const x = prop.x / T, z = prop.y / T;
        if (prop.kind === 'core') {
          const ped = new Node('cylinder', { color: [0.2, 0.19, 0.24], surf: SURF.SLAB });
          ped.position = [x, 0.22, z]; ped.scale = [0.34, 0.44, 0.34];
          root.add(ped);
          const cap = new Node('cylinder', { color: [0.12, 0.12, 0.15] });
          cap.position = [x, 0.46, z]; cap.scale = [0.4, 0.06, 0.4];
          root.add(cap);
          const sh = new Node('blob', { shadow: true }); sh.position = [x, 0.008, z]; sh.scale = [0.7, 1, 0.7]; root.add(sh);
          if (!prop.taken && bankaYadra(world, renderer.models, root, x, z, time, lights)) { /* банка «Комнаты» (propy.js) */ } else if (!prop.taken) {
            const y = 1.0 + Math.sin(time * 1.6) * 0.06;
            const orb = new Node('sphere', { color: C('#7ffcff'), emissive: 2.2 });
            orb.position = [x, y, z]; orb.scale = [0.2, 0.2, 0.2];
            root.add(orb);
            const halo = new Node('sphere', { color: C('#32dfff'), emissive: 1.4, alpha: 0.28, additive: true, unlit: 1 });
            halo.position = [x, y, z]; halo.scale = [0.42, 0.42, 0.42];
            root.add(halo);
            for (let i = 0; i < 2; i += 1) {
              const r = new Node('torus', { color: C('#9df9ff'), emissive: 1.6 });
              r.position = [x, y, z]; r.scale = [0.36 + i * 0.08, 0.4, 0.36 + i * 0.08];
              r.rotation = [time * (0.9 + i * 0.4) + i, time * 0.6, 0.6 * i];
              root.add(r);
            }
            lights.push({ pos: [x, y, z], color: C('#5ff0ff'), power: 2.1 * (0.92 + 0.08 * Math.sin(time * 2.3)), range: 6.5 });
            for (let i = 0; i < 8; i += 1) {
              const a = time * 0.9 + i * 0.785, rr = 0.5 + 0.12 * Math.sin(time * 2 + i);
              particles.push(x + Math.cos(a) * rr, y - 0.3 + ((time * 0.3 + i / 8) % 1) * 0.8, z + Math.sin(a) * rr, 0.5, 0.95, 1, 0.8, 0.06);
            }
          }
        }
        if (prop.kind === 'candle') {
          const base = new Node('cylinder', { color: [0.5, 0.38, 0.18], surf: SURF.METAL });
          base.position = [x, 0.03, z]; base.scale = [0.13, 0.06, 0.13]; root.add(base);
          const stem = new Node('cylinder', { color: [0.5, 0.38, 0.18], surf: SURF.METAL });
          stem.position = [x, 0.2, z]; stem.scale = [0.03, 0.32, 0.03]; root.add(stem);
          const cup = new Node('cylinder', { color: [0.5, 0.38, 0.18], surf: SURF.METAL });
          cup.position = [x, 0.37, z]; cup.scale = [0.08, 0.03, 0.08]; root.add(cup);
          const wax = new Node('cylinder', { color: [0.9, 0.86, 0.76] });
          wax.position = [x, 0.5, z]; wax.scale = [0.05, 0.24, 0.05]; root.add(wax);
          const sh = new Node('blob', { shadow: true }); sh.position = [x, 0.008, z]; sh.scale = [0.3, 1, 0.3]; root.add(sh);
          if (prop.lit) {
            const k = flick(x * 7 + z, 0.35);
            /* Язычок — кадром атласа; атлас не пришёл — шариками, как было. */
            if (!svechaPlamya(sprites, x, 0.6, z, Math.round(x * 31 + z * 17), time)) {
              const f = flameNode(prop);
              f.position = [x, 0.7, z];
              f.outer.scale = [0.06, 0.12 * (0.85 + 0.3 * k), 0.06];
              f.inner.scale = [0.03, 0.06 * (0.9 + 0.2 * k), 0.03];
              f.inner.position = [0, -0.02, 0];
              root.add(f);
            }
            lights.push({ pos: [x, 0.8, z], color: [1, 0.6, 0.28], power: 1.9 * k, range: 5.2 });
          }
        }
      }

      obektyLayer(world, root, lights, time, options.cursor, sprites);

      /* Вещество на полу: пожар — язык атласом (или конусами, пока атлас
         не пришёл), искры и точечный свет на квадрат 2×2 (FIRE_TONE).
         Разбор и числа — src/view3d/vfx/ogon.js, fireLayer. */
      fireLayer(world, root, lights, particles, sprites, time, flick);

      /* Маги. Живые стоят, сбитые лежат, мёртвые — лежат и темнеют. */
      const actorDt = lastTime === null ? 0 : Math.min(0.1, Math.max(0, time - lastTime));
      lastTime = time;
      const actors = [];
      /* hideHero — только для замера «сколько героя видно»: фигура
         убирается, свет посоха остаётся, чтобы разница была одной фигурой. */
      if (world.player && world.player.alive && !hideHero && !flat) actors.push([world.player, 'player', null]);
      if (world.player && world.player.alive && flat && !hideHero) {
        if (!flatHero) flatHero = makeFlatHero();
        flatHero.position = [world.player.x / T, 0, world.player.y / T];
        lay(flatHero, world.player.angle || 0, false);
        root.add(flatHero);
      }
      /* noActors — только для замера заслонённости стенами: чужие фигуры
         заслоняют героя честно, но эта мера не про них. */
      const others = !options.noActors;
      if (others) for (const e of world.enemies) if (e.alive) actors.push([e, e.kind, e.element]);
      if (others) for (const c of world.civilians) if (c.alive) actors.push([c, 'civil', null]);
      if (others && world.hostage && world.hostage.alive && !world.hostage.rescued) actors.push([world.hostage, 'hostage', null]);
      if (others) for (const g of vidimyePrizraki(world)) actors.push([g, 'player', null]);
      /* Навершие посоха героя-модели: там рисуется стихия в руке. */
      let staffHead = null;
      for (const [obj, kind, element] of actors) {
        /* Щуп замера (igra.js, probe): actors — чужие фигуры не рисуются;
           marked — только помеченная замером (obj.probeMark). Стены вокруг
           остаются призрачными — разница двух кадров и есть то, что видно
           от фигуры (замер v13, «предмет у стены»). */
        if (kind !== 'player' && options.hide && (options.hide.has('actors') || (options.hide.has('marked') && obj.probeMark))) continue;
        const down = (obj.downed || 0) > 0;
        const a = aktyorFor(obj, kind);
        if (obj.prizrak) { if (a) prizrakVid(root, a, obj, actorDt, liftOf(obj, kind, world), time); continue; }
        if (a) {
          const node = a.update(actorDt, stateOf(a, obj, kind, actorDt, down));
          const lift = liftOf(obj, kind, world);
          node.position = [obj.x / T, lift, obj.y / T];
          node.rotation = [0, Math.PI / 2 - (obj.angle || 0), 0];
          const ob = obj.oblik;
          const w = ob && ob.shir ? ob.shir : 1;
          /* Рост по виду и по жителю в метрах (src/view3d/masshtab.js, 27.10):
             до этого — один масштаб на всех, «все одинаковые». */
          const sk = masshtabAktyora(kind, actorModel(kind, obj), obj);
          node.scale = [sk * w, sk, sk * w];
          /* Герой светлее прочих: его ищут глазами первым. Балахон мага
             (0.17, 0.26, 0.37 в гамме) вдвое темнее процедурного (#2b5f86 и
             светлый #59a8cf) — ×1.7 возвращает ту же светлоту (кадры v11).
             Герой Сергея светлее сам (красное худи, кожа) — свой множитель. */
          /* Стражи — в белой форме; со свечением (порог 0,52, проход 1)
             белое уходило в засветку, и пламя, капли, иней на фигуре не
             читались (Рот 10.12, волна 7). Врагу — ×0,62: форма серо-белая,
             состояние на теле видно. TON_VRAGA = [1, 1, 1] — как было. */
          node.material.color = kind === 'player' ? (TON_GEROYA[a.id] || TON_GEROYA.mag)
            : (world.enemies && world.enemies.includes(obj) ? TON_VRAGA : [1, 1, 1]);
          /* Состояние — тоном всей фигуры (Рот 11.12, волна 8: «на 390 мелкое,
             сделай крупным»): частицы на теле в 390 — точки, а фигура
             целиком видна всегда. Горит — красно-оранжевая и мерцает,
             мокрая — синяя, лёд — голубая с отсветом. Пятна и частицы — как были.
             TON_SOSTOYANIYA.on = false — как до 11.12. */
          node.material.emissive = 0;
          if (TON_SOSTOYANIYA.on && kind !== 'player' && obj.alive !== false) {
            const t = tonSostoyaniya(obj, time);
            if (t) { node.material.color = t.c; node.material.emissive = t.e; }
          }
          if (!(kind === 'player' && options.hide && options.hide.has('hero'))) root.add(node);
          const g = propsFor(a, kind, element);
          if (g) {
            const w = M.compose(node.position, node.rotation, node.scale);
            const ang = Math.PI / 2 - (obj.angle || 0);
            /* Без посоха (начало v2 у пристани, тюрьма — посох в уликах) его не видно. */
            const bezPosoha = kind === 'player' && obj.bezPosoha;
            if (g.meshStaff) {
              /* Посох в меше: прятать — буфером без посоха; ореол — на навершии. */
              a.setPosoh(!bezPosoha);
              const head = a.posohPoint(w);
              if (head) g.position = head;
              if (!down && !bezPosoha && head) { root.add(g); staffHead = head; }
            }
            const hand = g.meshStaff ? null : a.bonePoint(g.bone, w);
            if (hand) g.position = [hand[0] + Math.sin(ang) * g.ahead, g.ground ? 0 : hand[1], hand[2] + Math.cos(ang) * g.ahead];
            g.rotation = [0, ang, 0];
            if (g.shield) {
              const [plate, rim, boss] = g.shield;
              plate.visible = rim.visible = boss.visible = !(options.hide && options.hide.has('shields'));
              if (!rim.lit) { rim.lit = rim.material.color.slice(); boss.lit = boss.material.color.slice(); }
              const kk = options.calm ? 0.6 : 1;
              rim.material.color = rim.lit.map((c) => c * kk);
              boss.material.color = boss.lit.map((c) => c * kk);
              rim.material.emissive = options.calm ? 0.15 : 1.5;
              boss.material.emissive = options.calm ? 0.2 : 1.6;
            }
            if (!g.meshStaff && !down && !bezPosoha) root.add(g);
            if (kind === 'player' && g.head !== undefined && !down && !bezPosoha) staffHead = [g.position[0], g.position[1] + g.head, g.position[2]];
          }
          const sh = a.shadow || (a.shadow = Object.assign(new Node('blob', { shadow: true }), { scale: [0.5, 1, 0.5] }));
          sh.position = [obj.x / T, 0.008 + lift, obj.y / T];
          root.add(sh);
          continue;
        }
        const n = figureFor(obj, kind, element);
        /* Щуп замера (igra.js, probe): щит без хозяина не рисуется. */
        if (n.shield) for (const s of n.shield) s.visible = !(options.hide && options.hide.has('shields'));
        /* Пока у подсказки есть цель (options.calm, igra.js), обод и
           умбон щита не светятся и темнее на 40%: цвет щита читается
           («этим не бей»), но ярче всех в кадре — цель подсказки, а не
           щиты (приёмка Глаз 03.10, второй заход: в зале жёлтый щит был
           ярче стрелки вдвое). */
        if (n.shield) {
          const [, rim, boss] = n.shield;
          if (!rim.lit) { rim.lit = rim.material.color.slice(); boss.lit = boss.material.color.slice(); }
          const k = options.calm ? 0.6 : 1;
          rim.material.color = rim.lit.map((c) => c * k);
          boss.material.color = boss.lit.map((c) => c * k);
          rim.material.emissive = options.calm ? 0.15 : 1.5;
          boss.material.emissive = options.calm ? 0.2 : 1.6;
        }
        n.position = [obj.x / T, liftOf(obj, kind, world), obj.y / T];
        lay(n, obj.angle || 0, (obj.downed || 0) > 0);
        if (kind === 'player') n.scale = [1, squat(obj, kind), 1];
        if (!((obj.downed || 0) > 0)) animate(n, stepGait(gaitOf(obj), obj.x / T, obj.y / T, time));
        /* Щуп замера: фигура героя не рисуется, кольцо и тень остаются. */
        if (!(kind === 'player' && options.hide && options.hide.has('hero'))) root.add(n);
        n.shadow.position = [obj.x / T, 0.008 + liftOf(obj, kind, world), obj.y / T];
        root.add(n.shadow);
      }
      for (const c of world.corpses) {
        /* Труп моделью: клип «Death» с той секунды, как его увидели, и
           последний кадр — пока лежит. Темнее живых. */
        const ca = aktyorFor(c, c.kind || 'thug');
        if (ca) {
          const node = ca.update(actorDt, { speed: 0, down: true, pulse: null });
          node.position = [c.x / T, 0, c.y / T];
          node.rotation = [0, Math.PI / 2 - (c.angle || 0), 0];
          /* Рост — как у живого (masshtab.js): у жителей на риге героя
             (27.10) модель в 1,5 раза выше прежних, общий 0,33 дал бы
             трупа в 2,7 м. */
          const sk = masshtabAktyora(c.kind || 'thug', ca.id, c);
          node.scale = [sk, sk, sk];
          node.material.color = [0.62, 0.6, 0.66];
          root.add(node);
          continue;
        }
        let n = corpseNodes.get(c);
        if (!n) { n = makeFigure('dead'); corpseNodes.set(c, n); }
        n.position = [c.x / T, 0, c.y / T];
        lay(n, c.angle || 0, true);
        root.add(n);
      }

      /* Крыса, собака, метка захвата (scena/zveri.js). */
      if (others) zveriSloy(world, root, time, renderer.models);

      /* Герой: кольцо под ногами и свет навершия посоха. */
      const p = world.player;
      if (p && p.alive) {
        const hx = p.x / T, hz = p.y / T;
        const hy = liftOf(p, 'player', world);
        ring.position = [hx, 0.03 + hy, hz];
        const low = Boolean(p.crouch);
        const s = low ? 0.62 : 0.5 + 0.03 * Math.sin(time * 4);
        ring.scale = [s, 1, s];
        ring.material.color = low ? RING_LOW : RING_UP;
        ring.material.alpha = low ? 0.75 : 0.6 + 0.2 * Math.sin(time * 4);
        if (!hideHero && !flat) root.add(ring);
        const tipA = Math.PI / 2 - p.angle;
        const tx = hx + Math.cos(tipA) * 0.3 + Math.sin(tipA) * 0.1;
        const tz = hz - Math.sin(tipA) * 0.3 + Math.cos(tipA) * 0.1;
        /* Щуп замера (igra.js, probe hide: staff): свет посоха снят — «серый
           лист классов» (pilot-vid/zamer-v12.mjs) иначе подсвечивал бы тех,
           кто стоит к герою ближе, и мерил бы соседство, а не краску. */
        /* Свет — у лампы посоха (навершие из позы, 27.10); нет посоха в
           кадре (процедурная фигура) — прежняя точка у плеча. */
        if (!(options.hide && options.hide.has('staff')) && !p.bezPosoha) lights.push({ pos: staffHead || [tx, 1.3 + hy, tz], color: C('#9df9ff'), power: 0.75, range: 3.2 });
        /* Свет героя (10.12, Рот: «выразительный силуэт, читается на 390»).
           Модель — облик Сергея, принят 27.10, её не трогаем; читается
           светом: тёплый круг над головой, как радиус света героя в
           Diablo — в ночной деревне герой всегда самое светлое место кадра.
           GEROY_SVET.sila = 0 — как до 10.12 (поломка для сравнения). */
        if (!hideHero && !flat && GEROY_SVET.sila > 0) lights.push({ pos: [hx, 1.7 + hy, hz], color: [1, 0.86, 0.66], power: GEROY_SVET.sila, range: 3.2 });
        /* Стихия в руке — у навершия, видно сразу в мире (vfx/ruka.js). */
        if (!hideHero && !(options.hide && options.hide.has('stack'))) {
          let used = 0;
          const shar = (colour, pos, r) => {
            if (!rukaShary[used]) {
              const core = new Node('sphere', { color: [1, 1, 1], emissive: 1.1, unlit: 1 });
              const halo = new Node('sphere', { color: [1, 1, 1], emissive: 0.5, alpha: 0.22, additive: true, unlit: 1 });
              rukaShary[used] = { core, halo };
            }
            const { core, halo } = rukaShary[used];
            used += 1;
            const c = C(colour);
            core.material.color = c; halo.material.color = c;
            core.position = pos; halo.position = pos;
            core.scale = [r, r, r]; halo.scale = [r * 1.8, r * 1.8, r * 1.8];
            root.add(core); root.add(halo);
          };
          rukaVid(sprites, lights, p, staffHead || [tx, 1.3 + hy, tz], time, shar);
        }
      }

      spellLayer(world, root, lights, particles, soft, time, sprites);
      vspyshkiLayer(world, sprites, time, options.changes || []);
      changeLayer(options.changes || [], root, lights, particles, soft);
      if (!(options.hide && options.hide.has('hint'))) hintLayer(world, root, time, lights);
      if (options.cursor) cursorLayer(options.cursor, root, time, lights);

      renderer.sprites = sprites;
      return { lights, particles: new Float32Array(particles), soft: new Float32Array(soft), sprites };
    },
  };
}
