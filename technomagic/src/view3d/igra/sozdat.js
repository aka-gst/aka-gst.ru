/*
 * Изометрия игры: createIsoRenderer — холст под холстом, печь этажа,
 * кадр (draw), общее состояние частей (ctx) и установка частей в прежнем
 * порядке, что отдаётся main.js.
 * Часть src/view3d/igra.js (разрезан 06.10); снаружи — через igra.js.
 */

import { Renderer, Builder, Geo, GHOST } from '../engine.js';
import { bakeGround, createLiveScene, levelOf } from '../scene.js';
import { createModelLibrary, modeliAktyorov } from '../modeli.js';
import { createCamera } from '../camera.js';
import { keysToWorld, stickToWorld, screenAngleToWorld, pickWorld } from '../vvod.js';
import { chtoPodsvetit } from './navedenie.js';
import * as M from '../math.js';
import { T, revealPoints } from './konstanty.js';
import { installFraming } from './kadr.js';
import { postavitOblikVida, svedenie } from '../oblik-vida.js';
import { installGameLayer } from './metki.js';
import { installOverlay } from './nakladka.js';
import { khimiyaSloy } from './khimiya.js';
import { dveriSloy } from './dveri.js';
import { installControls } from './upravlenie.js';
import { installDebug } from './pult.js';
import { createKuski } from './kuski.js';
/* Крыши домов деревни (27.10, docs/KRYSHI-BG3.md): гаснут, когда герой вошёл. */
import { createKryshi, maskaInteriera } from './kryshi.js';
/* Вид мира (этап 22): модели окружения грузятся по этажу, лениво. */
import { modeliEtazha, kletkiVidaMira } from '../scena/vid-mira.js';

export function createIsoRenderer(surface, options = {}) {
  const doc = surface.ownerDocument;
  const glCanvas = doc.createElement('canvas');
  glCanvas.id = 'screen3d';
  glCanvas.setAttribute('aria-hidden', 'true');
  surface.parentNode.insertBefore(glCanvas, surface);

  let gl;
  try {
    gl = new Renderer(glCanvas);
  } catch (error) {
    /* Нет WebGL — холст убирается, main.js поднимет плоский вид. */
    glCanvas.remove();
    throw error;
  }
  /* Пилот облика (?oblik=a|b|c): свет — до того, как кадр запомнит дневной. */
  postavitOblikVida(gl);
  const overlay = surface.getContext('2d');
  const live = createLiveScene(gl);
  /* 3D-модели (modeli.js, 05.10): грузятся в фоне; пока не пришли или если
     модель битая — те же процедурные стены и фигуры, что были. */
  const models = createModelLibrary();
  gl.models = models;
  const bazovye = models.load().then(() => models.attach(gl));
  /* Узлы фонарей по лампе мира — в своей таблице: мир не трогаем. */
  const lanterns = new WeakMap();
  /* Lantern_Wall: клетка фонаря в модели — около (0, 0.8, 0.8), кронштейн
     от кладки (trash-замер вершин). Масштаб и высота — чтобы клетка легла
     туда же, где был прежний фонарь и его свет: 0.36 от кладки, 1.08. */
  const LANTERN = { k: 0.45, y: 0.72 };
  gl.register('thinring', new Builder().add(Geo.ring(0.9, 1, Math.PI * 2, 48), M.identity()).data);
  /* Телефон стоя — девять клеток поперёк на общем плане (camera.js,
     zoomScale): маг ×1.2 крупнее прежнего. Дальность огня стрелков
     (world.viewRadius) идёт от того же плана — «не стреляют из-за края
     кадра» остаётся правдой. */
  const camera = createCamera('uo', { portraitTiles: 9 });
  doc.body.classList.add('vid-iso');

  const size = { cssW: 0, cssH: 0, dpr: 1, zoomK: 1 };
  let placed = '';
  let baked = null;
  const kuski = createKuski(gl);
  const kryshi = createKryshi(gl);
  let tilesSeen = null;
  let changes = [];
  let lastDraw = performance.now();
  let mouse = null;
  const clock0 = performance.now();
  const stats = { drawMs: [], gaps: [] };
  /*
   * ЩУП ДЛЯ ЗАМЕРОВ (pilot-vid/zamer-chitaemost.mjs), по умолчанию выключен
   * и кадра не меняет. clock — часы отрисовки стоят (рябь, мерцание, пульс
   * не двигаются, и два кадра подряд совпадают пиксель в пиксель); hide —
   * что не рисовать: hero (фигура героя без кольца и тени), stack (очередь
   * над головой), lamps, shields, coins, marks, cones, rings (кольца под
   * стражей), staff (свет посоха, scene.js), actors (стража и жители,
   * scene.js; стены вокруг них остаются призрачными), marked (только
   * фигура с obj.probeMark), coinRing (тень и кольцо монеты) — разница двух
   * кадров и есть то, что видит человек на месте этой вещи; voidMask —
   * всё за краем карты чистым пурпуром, без тумана и свечения: доля
   * пурпура = доля пустоты в кадре.
   */
  const probe = { clock: null, hide: new Set(), voidMask: false, maskaKrysh: false };

  /* ---------------- холст под холстом ---------------- */

  /*
   * Место и размер WebGL-холста берутся у #screen, а не из своих правил
   * CSS: на телефоне стоя #screen занимает верхние 74% (снизу полка под
   * кнопки), и вторая копия этих правил однажды разошлась бы с первой.
   */
  function place() {
    const r = surface.getBoundingClientRect();
    const key = `${r.left},${r.top},${r.width},${r.height}`;
    if (key === placed) return;
    placed = key;
    Object.assign(glCanvas.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  }

  function resize(cssW, cssH, ratio, zoomK = 1) {
    place();
    const dpr = Math.min(2, ratio || 1);
    size.cssW = cssW; size.cssH = cssH; size.dpr = dpr;
    /* Зум страницы относительно загрузки (vvod.js, pageZoom): мир его не
       замечает (camera.js, zoomScale), кнопки — растут. */
    size.zoomK = zoomK > 0 ? zoomK : 1;
    gl.resize(cssW, cssH, dpr);
    const w = Math.round(cssW * dpr), h = Math.round(cssH * dpr);
    if (surface.width !== w || surface.height !== h) { surface.width = w; surface.height = h; }
  }

  /* ---------------- печь этажа ---------------- */

  /* Печь кусками (igra/kuski.js): полная — при новом этаже и моделях. */
  function rebake(world) {
    kuski.vse(world, { decorLamps: !world.lights, voidMask: probe.voidMask, readable: true, models: gl.models });
    baked = kuski.baked();
    baked.modelsVersion = models.version;
    tilesSeen = world.tiles.slice();
  }

  /*
   * Что изменилось в сетке — сравнением, как в пилоте (view3d/main.js):
   * три тысячи байт сравнить дешевле, чем помнить, кто мог их поменять, и
   * сравнение не ест world.events, которые читает игра.
   */
  function noteChanges(world) {
    const t = world.tiles;
    let found = 0;
    for (let i = 0; i < t.length; i += 1) {
      if (t[i] === tilesSeen[i]) continue;
      const x = i % world.w, y = Math.floor(i / world.w);
      changes.push({ x, y, from: tilesSeen[i], to: t[i], born: world.time });
      tilesSeen[i] = t[i];
      kuski.pometit(x, y);
      found += 1;
    }
    if (kuski.dopech()) { const v = baked.modelsVersion; baked = kuski.baked(); baked.modelsVersion = v; }
    changes = changes.filter((c) => world.time - c.born < 2 && world.time >= c.born);
  }

  /*
   * ВИД МИРА ЛЕНИВО (этап 22, 27.10): модели окружения этажа (level.vidMira,
   * фонари Монтёров) грузятся, когда этаж впервые рисуется, а не со всеми —
   * на прочих этажах их байтов нет вовсе. Догрузились, а остальное уже
   * испечено с прежними моделями — перепекаются только куски с вещами вида
   * (kuski.pometit, по куску за кадр), а не вся карта (0,7 с у деревни v2).
   */
  const zaprosheno = new Set();
  function dogruzitVid(world) {
    const nuzhno = modeliEtazha(world.level).filter((id) => !zaprosheno.has(id));
    if (!nuzhno.length) return;
    for (const id of nuzhno) zaprosheno.add(id);
    /* После общих (стены, люди): вид мира не отнимает у них канал. */
    bazovye.then(() => models.load(nuzhno)).then(() => {
      const doVida = models.version - 1;
      models.attach(gl);
      if (baked && ctx.bakedFor === world && baked.modelsVersion === doVida) {
        for (const [x, y] of kletkiVidaMira(world)) kuski.pometit(x, y);
        baked.modelsVersion = models.version;
      }
    });
  }

  /*
   * ФИГУРЫ ЛЕНИВО (третий круг Глаз, 27.10): модель фигуры не из общей
   * загрузки (Монтёрша — женщин-Монтёров в данных нет) догружается, когда
   * её носитель есть на этаже: при первом кадре этажа и когда людей на нём
   * стало больше. Фигуры рисует живая сцена, не печь — перепекать нечего.
   */
  const figuryDlya = { world: null, n: -1 };
  function dogruzitFigury(world) {
    const n = (world.civilians || []).length + (world.enemies || []).length + (world.hostage ? 1 : 0);
    if (figuryDlya.world === world && figuryDlya.n === n) return;
    figuryDlya.world = world; figuryDlya.n = n;
    const nuzhno = modeliAktyorov(world).filter((id) => !zaprosheno.has(id));
    if (!nuzhno.length) return;
    for (const id of nuzhno) zaprosheno.add(id);
    bazovye.then(() => models.load(nuzhno)).then(() => {
      const doFigur = models.version - 1;
      models.attach(gl);
      if (baked && baked.modelsVersion === doFigur) baked.modelsVersion = models.version;
    });
  }

  /* ---------------- кадр ---------------- */

  function draw(world) {
    const t0 = performance.now();
    /* Часы отрисовки остановлены щупом замера — стоит и камера (доводка,
       первый кадр, взгляд на цель): кадры замера совпадают. */
    const dt = probe.clock !== null ? 0 : Math.min(0.05, Math.max(0, (t0 - lastDraw) / 1000));
    stats.gaps.push(t0 - lastDraw);
    lastDraw = t0;
    if (size.cssW < 1 || size.cssH < 1) return lastView();
    world.rebake = false;

    const vp = { cssWidth: size.cssW, cssHeight: size.cssH, width: size.cssW, height: size.cssH, zoomK: size.zoomK };
    if (world !== ctx.bakedFor) {
      ctx.bakedFor = world;
      changes = [];
      rebake(world);
      ctx.snapNext = true;
      dogruzitVid(world);
    }
    dogruzitFigury(world);
    noteChanges(world);
    if (baked && baked.modelsVersion !== models.version) rebake(world);

    const p = world.player;
    /* Шептун в чужом теле (src/sheptun/zahvat.js): кадр держит то тело, которым
       ходят, а не стоящего героя. */
    const fokus = world.zahvat && world.zahvat.sosud ? world.zahvat.sosud : p;
    const spec = camera.update([fokus.x / T, fokus.y / T], dt, vp, ctx.snapNext, framing(world, vp, dt));
    ctx.snapNext = false;
    spec.cut.reveal = revealPoints(world);
    /* GHOST.on = false — поломка для проверок: стены глухие везде. */
    spec.cut.on = spec.cut.on && GHOST.on;
    /* Высота (06.10): герой на крыше выше всего, что режется, — срез
       выключен, иначе кровля под ногами стала бы призраком. */
    if ((p.z || 0) > 1.2) spec.cut.on = false;
    /* Высота ступней героя — шейдеру (sheydery.js, срез 3): то, что ниже
       ступней, героя не закрывает и не редеет (бочка под ногами). */
    spec.cut.center = [spec.cut.center[0], Math.min(1, Math.max(0, p.z || 0)) * 0.78, spec.cut.center[2]];
    gl.cut = { ...spec.cut };
    gl.setStatic('ground', bakeGround(world), { transparent: true });

    const time = probe.clock ?? (t0 - clock0) / 1000;
    const ages = changes.map((c) => ({ ...c, age: world.time - c.born }));
    let cursor = null;
    if (mouse && ctx.lastSpec) {
      /* Горит то, на что навели, а не клетка (отзыв 22.10, п.27;
         igra/navedenie.js): объект, фигура, объём высокой клетки или
         метка точки на земле. Объект светится сам (scena/obekty.js). */
      const hit = pickWorld(ctx.lastSpec, world, mouse.x, mouse.y);
      const what = chtoPodsvetit(world, hit, T);
      if (what) {
        cursor = { ...what, level: what.tx !== undefined ? levelOf(world.tiles[what.ty * world.w + what.tx]) : 0 };
        if (what.vid === 'obekt') cursor.obekt = what.obekt;
      }
    }
    ctx.cursorNow = cursor;
    const frame = live.update(world, baked, time, { changes: ages, cursor, hide: probe.hide, calm: calmNow(world) });
    nightFor(world);
    gameLayer(world, gl.scene, spec, time, frame.lights);
    /* Химия мира: обугленность, нагрев, пламя, влага, искры (06.10). */
    khimiyaSloy(world, gl.scene, time, frame.sprites);
    /* Створки живых дверей (src/mir/dveri.js) — поворот каждый кадр, без перепечки. */
    dveriSloy(world, gl.scene, gl.cut);
    /* Крыши домов: прозрачность по герою (igra/kryshi.js). */
    kryshi.sloy(world, fokus, spec, dt);
    if (probe.maskaKrysh) maskaInteriera(gl.scene, world, kryshi.doma(), fokus);
    if (probe.voidMask) {
      gl.fog = [1, 0, 1];
      gl.render(spec, { time, lights: frame.lights, fogRange: [1e4, 2e4], bloom: 0 }, frame.particles, frame.soft);
      gl.fog = FOG;
    } else if (probe.maskaKrysh) {
      /* Маска интерьера (щуп): без тумана, свечения и виньетки — пурпур чист. */
      gl.render(spec, { time, lights: frame.lights, fogRange: [1e4, 2e4], bloom: 0, vignette: 0 }, frame.particles, frame.soft);
    } else {
      /* Виньетка вдвое слабее пилотной: на телефоне край кадра и так
         под кнопками, а тёмный край ночью читался краем мира. */
      /* 08.12 (красота): свечение сильнее (1,15 — магия и окна светятся), виньетка
         0,16 — между пилотной 0,2 и прежней 0,1. */
      gl.render(spec, svedenie({ time, lights: frame.lights, fogRange: fogFor(spec), bloom: 1.15, vignette: 0.16 }), frame.particles, frame.soft);
    }
    ctx.lastSpec = spec;
    if (probe.voidMask) {
      overlay.setTransform(1, 0, 0, 1, 0, 0);
      overlay.clearRect(0, 0, surface.width, surface.height);
    } else drawOverlay(world, spec, time);
    yieldPanels(world, spec);

    stats.drawMs.push(performance.now() - t0);
    if (stats.drawMs.length > 240) { stats.drawMs.shift(); stats.gaps.shift(); }
    return lastView();
  }

  /*
   * ОБЩЕЕ СОСТОЯНИЕ ЧАСТЕЙ (разрезка 06.10, Сергей: «удобный маленький
   * файликами»). Части — установщики в соседних файлах; постоянные (холст,
   * камера, щуп, функции) они берут из ctx как были, а переменные, которые
   * меняют несколько частей (последний кадр, «поставить камеру», рамки
   * кнопок, стрелки, имя выпущенного), живут полями ctx. Порядок установки —
   * порядок, в котором эти куски стояли в одной функции.
   */
  const ctx = { doc, gl, overlay, live, models, lanterns, LANTERN, camera, size, stats, probe, kryshi,
    rebake, draw, surface, options, bakedFor: null, lastSpec: null, snapNext: true,
    avoidRects: [], pointer: null, castPending: null, questPin: null };
  installFraming(ctx);
  installGameLayer(ctx);
  installOverlay(ctx);
  installControls(ctx);
  installDebug(ctx);
  const { lastView, framing, calmNow, nightFor, gameLayer, FOG, fogFor, drawOverlay,
    yieldPanels, toWorld, yawNow, cameraAct, intro, skipGlance, debug } = ctx;

  return {
    iso: true,
    resize,
    draw,
    invalidate() { ctx.snapNext = true; },
    /* Ракурс этажа на старте попытки (level.kameraYaw — градусы от
       стандартного; «Комната»: север вверх). Кнопка «0» вернёт стандартный. */
    rakurs(o) { camera.set(o); ctx.snapNext = true; },
    toWorld,
    setAvoid(rects) { ctx.avoidRects = rects || []; },
    /* Мышь для рамки клетки под указателем; null — мышью не целятся. */
    pointer(m) { mouse = m ? { x: m.x, y: m.y } : null; },
    screenMove(mx, my, fromStick) {
      return fromStick ? stickToWorld(yawNow(), camera.mode.pitch, mx, my) : keysToWorld(yawNow(), mx, my);
    },
    screenAngle(angle) { return screenAngleToWorld(yawNow(), camera.mode.pitch, angle); },
    cameraAct,
    /* Удержание клавиш поворота [ ] (main.js, isoInput): -1, 0, +1. */
    cameraHold(dir) { if (dir) { intro.cancel = true; skipGlance(); } camera.hold(dir); },
    /* Имя выпущенного над героем (main.js на событие daemon). Время
       ставится первым кадром отрисовки после — часы те, что у кадра. */
    castLabel(label) { ctx.castPending = label && label.text ? label : null; },
    debug,
  };
}
