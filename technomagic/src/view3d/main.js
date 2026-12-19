/*
 * ТЕХНОМАГИЯ — объёмный вид (vid.html), второй заход: решение Сергея
 * 03.10 (docs/ЕВГЕНИЙ-ЛЕСТНИЦА-2026-10-03.md §7).
 *
 *   vid.html?level=yadro              изометрия как в UO — основной вид
 *   vid.html?level=lestnica           «Башня» (64×48)
 *   vid.html?cam=bg3                  пилотная перспектива, для сравнения
 *   &step=0..3  &zoom=-0.35..1        ракурс и приближение сразу
 *   &persp=1                          лёгкая перспектива на крупном плане
 *   &punch=1                          наезд камеры, когда мир изменился
 *   &massa=0                          масса стен кубами (кадр «до»)
 *
 * Мир — тот же createWorld/update из world.js, что и у игры; меняется
 * только то, чем на него смотрят. Здесь нет ни звука, ни счёта, ни
 * обучения: это проба вида, а не новая игра. Встраивание в игру — позже,
 * отдельной работой: src/main.js и src/input.js этот файл не трогает.
 *
 * Управление камерой — клавишами, которых игра не занимает (у неё WASD,
 * стрелки, 1–5, правый Shift, пробел, Enter, J, Q, Backspace, B, Tab,
 * Esc, P, M, R):
 *   [ ]  или  , .     повернуть на 90° (влево / вправо)
 *   − =  (и на цифровом блоке)   дальше / ближе
 *   0                 стандартный ракурс и общий план
 *   колесо мыши       ближе / дальше
 * На телефоне: кнопки ⟲ ⟳ − + ⌂ в углу, щипок двумя пальцами —
 * приближение, поворот двумя пальцами — поворот (встаёт на ближайший из
 * четырёх ракурсов, когда пальцы отпущены).
 *
 * Пульт для съёмки и проверок — window.vid (см. внизу).
 */

import { createWorld, update } from '../world.js';
import { Renderer } from './engine.js';
import { bakeLevel, bakeGround, createLiveScene, levelOf, setModelStatics } from './scene.js';
import { createModelLibrary } from './modeli.js';
import { createCamera, groundAxes, MODES, screenToGround, zoomScale } from './camera.js';
import { TILE_SIZE } from '../level.js';
/* Сид — тем же способом, что у витрины игры: подменяется сам источник
   случайности, а не перечень мест, где он вызывается. */
import { withSeed } from '../showcase.js';
import { installPult } from './pilot/pult.js';

/*
 * Уровни по имени. Новый подключается одной строкой: имя → модуль →
 * экспорт. Нет файла — не глохнем молча, а говорим на экране и
 * открываем «Ядро».
 */
const LEVELS = {
  yadro: () => import('../evgeny-sandbox.js').then((m) => m.EVGENY_SANDBOX),
  lestnica: () => import('../lestnica.js').then((m) => m.LESTNICA),
  stancii: () => import('../element-sandbox.js').then((m) => m.ELEMENT_SANDBOX),
  vilka: () => import('../operation-fork.js').then((m) => m.OPERATION_FORK),
  komnata: () => import('../systemic-room.js').then((m) => m.SYSTEMIC_ROOM),
};

const params = new URLSearchParams(window.location.search);
const camName = MODES[params.get('cam')] ? params.get('cam') : 'uo';
const shooting = params.has('shot');
const punchOn = params.get('punch') === '1';
const massRoof = params.get('massa') !== '0';
const canvas = document.getElementById('view');
const note = document.getElementById('note');

function say(text, warn = false) {
  if (!note) return;
  note.textContent = text;
  note.dataset.warn = warn ? '1' : '0';
  note.hidden = !text;
}

async function loadLevel(name) {
  const wanted = LEVELS[name] ? name : 'yadro';
  if (name && !LEVELS[name]) say(`уровня «${name}» нет в списке — открыт «Ядро»`, true);
  try {
    const level = await LEVELS[wanted]();
    if (!level || !level.tiles) throw new Error('в модуле нет уровня');
    return { level, name: wanted };
  } catch (error) {
    /* Громко для нас, молча для игры: человек видит «Ядро», а не пустоту. */
    console.warn(`[vid] уровень «${wanted}» не загрузился:`, error.message);
    say(`уровня «${wanted}» в этой ветке ещё нет — открыт «Ядро»`, true);
    return { level: await LEVELS.yadro(), name: 'yadro' };
  }
}

const { level, name: levelName } = await loadLevel(params.get('level') || 'yadro');
/*
 * В съёмочном адресе мир создаётся под сидом: createWorld сам тянет
 * Math.random (стража, таймеры), и без сида кадр «молния в лужу» в трёх
 * прогонах подряд дал два разных исхода — убит один / не убит никто.
 */
const makeWorld = () => (shooting ? withSeed(20261003, () => createWorld(level)) : createWorld(level));
let world = makeWorld();
const renderer = new Renderer(canvas);
const live = createLiveScene(renderer);
/* 3D-модели (modeli.js): ?modeli=0 — всё процедурное, кадр «до»;
   ?modeli=ploskiy — картинки моделей сведены к цвету грани (сверка стилей). */
const models = params.get('modeli') === '0' ? null : createModelLibrary({ style: params.get('modeli') === 'ploskiy' ? 'ploskiy' : 'tekstura' });
renderer.models = models;
if (models) models.load().then(() => { models.attach(renderer); bake(); if (held) draw(clock, 0); });
const camera = createCamera(camName, {
  yaw: params.has('yaw') ? Number(params.get('yaw')) : undefined,
  persp: params.get('persp') === '1' ? 1 : 0,
});
camera.set({
  step: params.has('step') ? Number(params.get('step')) : undefined,
  zoom: params.has('zoom') ? Number(params.get('zoom')) : undefined,
});
let baked = null;
let tilesSeen = null;
let bakeMs = 0;

function bake() {
  const t0 = performance.now();
  baked = bakeLevel(world, { massRoof, models });
  setModelStatics(renderer, baked);
  renderer.setStatic('static', baked.opaque);
  renderer.setStatic('shadows', baked.shadows, { shadow: true });
  renderer.setStatic('glass', baked.glass, { transparent: true });
  tilesSeen = world.tiles.slice();
  bakeMs = performance.now() - t0;
}
bake();

/*
 * Что изменилось в сетке — сравнением, а не подпиской на события мира:
 * сравнить три тысячи байт дешевле, чем помнить, кто и где мог её
 * поменять, и сравнение не потребляет world.events, которые читает игра.
 * Время изменения — по часам мира: на остановленном мире след не стареет,
 * и кадр «после» повторяется байт в байт.
 */
let changes = [];
function noteChanges() {
  const t = world.tiles;
  let found = 0;
  for (let i = 0; i < t.length; i += 1) {
    if (t[i] === tilesSeen[i]) continue;
    const x = i % world.w, y = Math.floor(i / world.w);
    changes.push({ x, y, from: tilesSeen[i], to: t[i], born: world.time });
    found += 1;
    if (punchOn && found === 1) camera.punchAt(x + 0.5, y + 0.5);
  }
  if (found) bake();
  changes = changes.filter((c) => world.time - c.born < 2);
  return found;
}

function viewport() {
  const cssWidth = canvas.clientWidth || window.innerWidth;
  const cssHeight = canvas.clientHeight || window.innerHeight;
  renderer.resize(cssWidth, cssHeight, window.devicePixelRatio || 1);
  return { width: renderer.width, height: renderer.height, cssWidth, cssHeight };
}

/* ---------------------------------------------------------
   ВВОД
   --------------------------------------------------------- */

const keys = new Set();
const taps = new Set();
const CHARGE = { Digit1: 'fire', Digit2: 'water', Digit3: 'wind', Digit4: 'earth', Digit5: 'bolt', ArrowLeft: 'fire', ArrowUp: 'water', ArrowRight: 'wind', ArrowDown: 'earth', ShiftRight: 'bolt' };
/* Клавиши камеры. Ни одна не занята игрой — см. список в шапке. */
const CAMERA_KEYS = {
  BracketRight: () => camera.rotate(1), Period: () => camera.rotate(1),
  BracketLeft: () => camera.rotate(-1), Comma: () => camera.rotate(-1),
  Equal: () => camera.zoomBy(0.25), NumpadAdd: () => camera.zoomBy(0.25),
  Minus: () => camera.zoomBy(-0.25), NumpadSubtract: () => camera.zoomBy(-0.25),
  Digit0: () => camera.reset(), Numpad0: () => camera.reset(),
};
window.addEventListener('keydown', (e) => {
  if (!keys.has(e.code)) {
    taps.add(e.code);
    if (CAMERA_KEYS[e.code]) CAMERA_KEYS[e.code]();
  }
  keys.add(e.code);
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());
/* Колесо: тачпад шлёт мелкие доли, мышь — крупные щелчки; шаг по
   величине прокрутки, но не больше четверти диапазона за событие. */
canvas.addEventListener('wheel', (e) => {
  const d = Math.max(-0.25, Math.min(0.25, -e.deltaY * 0.0022));
  camera.zoomBy(d);
  e.preventDefault();
}, { passive: false });

/*
 * Пальцы. Один — стик: тянешь от точки касания, герой идёт туда, куда
 * тянешь. Два — жест камеры: щипок приближает, поворот крутит. Мышь без
 * кнопки — наведение: рамка на клетке под указателем.
 */
const pointers = new Map();
const stick = { id: null, x0: 0, y0: 0, dx: 0, dy: 0 };
let gesture = null;
let cursor = null;
const pairState = () => {
  const [a, b] = [...pointers.values()];
  return { d: Math.hypot(b.x - a.x, b.y - a.y), a: Math.atan2(b.y - a.y, b.x - a.x) };
};
canvas.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  canvas.setPointerCapture(e.pointerId);
  if (pointers.size === 2) {
    /* Второй палец отменяет стик: жест камеры не должен вести героя. */
    stick.id = null; stick.dx = 0; stick.dy = 0;
    const vp = { cssWidth: canvas.clientWidth, cssHeight: canvas.clientHeight };
    const ratio = zoomScale(vp, 1, camera.mode) / zoomScale(vp, 0, camera.mode);
    gesture = { ...pairState(), zoom: camera.state.zoomGoal, logRatio: Math.log(ratio) };
    return;
  }
  if (pointers.size === 1) { stick.id = e.pointerId; stick.x0 = e.clientX; stick.y0 = e.clientY; stick.dx = 0; stick.dy = 0; }
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse' && lastSpec) {
    const r = canvas.getBoundingClientRect();
    const hit = screenToGround(lastSpec, e.clientX - r.left, e.clientY - r.top);
    cursor = hit && hit.tx >= 0 && hit.ty >= 0 && hit.tx < world.w && hit.ty < world.h ? hit : null;
  }
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (gesture && pointers.size === 2) {
    const now = pairState();
    camera.zoomTo(gesture.zoom + Math.log(now.d / Math.max(1, gesture.d)) / gesture.logRatio, true);
    let da = now.a - gesture.a;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    /* Знак: пальцы по часовой — мир по часовой (test-kamera.mjs). */
    camera.twist(da);
    return;
  }
  if (e.pointerId === stick.id) { stick.dx = e.clientX - stick.x0; stick.dy = e.clientY - stick.y0; }
});
const release = (e) => {
  pointers.delete(e.pointerId);
  if (gesture && pointers.size < 2) { gesture = null; camera.twist(null); }
  if (e.pointerId === stick.id) { stick.id = null; stick.dx = 0; stick.dy = 0; }
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') cursor = null; });
for (const button of document.querySelectorAll('[data-cam-act]')) {
  button.addEventListener('click', () => {
    const act = button.dataset.camAct;
    if (act === 'left') camera.rotate(-1);
    if (act === 'right') camera.rotate(1);
    if (act === 'in') camera.zoomBy(0.25);
    if (act === 'out') camera.zoomBy(-0.25);
    if (act === 'home') camera.reset();
  });
}

/*
 * Намерение для мира: W — вверх по экрану при любом повороте камеры.
 * Оси — groundAxes(yaw) того ракурса, который сейчас на экране (во время
 * плавного поворота — промежуточного): палец тянет туда, куда смотрит.
 */
export function moveFromScreen(yaw, forward, sideways) {
  const { up, right } = groundAxes(yaw);
  return [up[0] * forward + right[0] * sideways, up[1] * forward + right[1] * sideways];
}

function intentFrom(yaw) {
  let f = 0, s = 0;
  if (keys.has('KeyW')) f += 1;
  if (keys.has('KeyS')) f -= 1;
  if (keys.has('KeyD')) s += 1;
  if (keys.has('KeyA')) s -= 1;
  if (stick.id !== null) {
    const len = Math.hypot(stick.dx, stick.dy);
    if (len > 12) { const k = Math.min(1, len / 60) / len; s += stick.dx * k; f -= stick.dy * k; }
  }
  const [moveX, moveY] = moveFromScreen(yaw, f, s);
  let charge = null;
  for (const code of taps) if (CHARGE[code]) charge = CHARGE[code];
  const intent = { moveX, moveY, aimAngle: null, attack: taps.has('Space'), charge, dump: taps.has('Backspace') };
  if (taps.has('KeyR') && world.state !== 'play') restart();
  taps.clear();
  return intent;
}

function restart() {
  world = makeWorld();
  changes = [];
  bake();
  say('');
}

/* ---------------------------------------------------------
   КАДР
   --------------------------------------------------------- */

const frameTimes = [];
/* В съёмочном адресе мир стоит с первого кадра: иначе до hold() успевают
   пройти несколько шагов стражи, и два прогона снимают разные кадры. */
let held = shooting;
let clock = 0;
let last = performance.now();
let lastSpec = null;
let lastRenderMs = 0;
let cutEnabled = true;

function draw(time, dt, snap = false, liveOptions = {}, renderOptions = {}) {
  noteChanges();
  const vp = viewport();
  const p = world.player;
  const spec = camera.update([p.x / TILE_SIZE, p.y / TILE_SIZE], dt, vp, snap);
  renderer.cut = { ...spec.cut, on: spec.cut.on && cutEnabled };
  renderer.setStatic('ground', bakeGround(world), { transparent: true });
  const ages = changes.map((c) => ({ ...c, age: world.time - c.born }));
  const cur = liveOptions.cursor !== undefined ? liveOptions.cursor : cursor
    && { tx: cursor.tx, ty: cursor.ty, level: levelOf(world.tiles[cursor.ty * world.w + cursor.tx]) };
  const frame = live.update(world, baked, time, { changes: ages, ...liveOptions, cursor: cur });
  const t0 = performance.now();
  renderer.render(spec, { time, lights: frame.lights, fogRange: spec.fogRange, bloom: renderOptions.bloom ?? 0.85 }, frame.particles, frame.soft);
  lastRenderMs = performance.now() - t0;
  lastSpec = spec;
  return spec;
}

function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!held) {
    frameTimes.push(dt * 1000);
    if (frameTimes.length > 240) frameTimes.shift();
    clock += dt;
    const intent = intentFrom(lastSpec ? lastSpec.yaw : camera.state.yaw);
    if (world.state === 'play') update(world, dt, intent);
    else say('тебя заметили — R или касание, чтобы заново');
    draw(clock, dt);
    if (world.state !== 'play' && stick.id !== null) restart();
  }
  requestAnimationFrame(tick);
}

document.body.dataset.cam = camName;
/* На телефоне клавиш нет — подсказка про пробел и цифры там врёт. */
const hint = document.querySelector('.hint');
if (hint && window.matchMedia('(pointer: coarse)').matches) {
  hint.textContent = 'тяни пальцем — идти · два пальца — приблизить и повернуть';
}
document.body.classList.toggle('is-shot', shooting);
for (const a of document.querySelectorAll('[data-cam-link]')) {
  const next = new URLSearchParams(window.location.search);
  next.set('cam', a.dataset.camLink);
  a.href = `?${next.toString()}`;
  if (a.dataset.camLink === camName) a.setAttribute('aria-current', 'page');
}
draw(0, 0, true);
requestAnimationFrame(tick);

/* ---------------------------------------------------------
   ПУЛЬТ ДЛЯ СЪЁМКИ И ПРОВЕРОК — ./pilot/pult.js (разрезка 06.10)
   ---------------------------------------------------------
   Пульт (window.vid) ставится здесь же, в конце, как и стоял. Что он
   берёт из этого файла: постоянные — полями ctx, переменные — чтением
   (и записью, где пульт их меняет) через ctx.
   --------------------------------------------------------- */

const ctx = {
  renderer, canvas, models, levelName, camName, camera, bake, noteChanges, draw,
  frameTimes,
  get world() { return world; },
  get lastSpec() { return lastSpec; },
  get held() { return held; }, set held(v) { held = v; },
  get last() { return last; }, set last(v) { last = v; },
  get changes() { return changes; }, set changes(v) { changes = v; },
  get baked() { return baked; },
  get cutEnabled() { return cutEnabled; }, set cutEnabled(v) { cutEnabled = v; },
  get bakeMs() { return bakeMs; },
  get lastRenderMs() { return lastRenderMs; },
};
installPult(ctx);
