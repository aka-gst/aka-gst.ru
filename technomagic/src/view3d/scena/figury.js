/*
 * Сцена: фигуры магов процедурные (part, makeFigure), шаг и дыхание
 * (animate), лежащий (lay); для фигур-моделей — ровный герой замера
 * (makeFlatHero), клип из того, что делает фигура (stateOf), и что у неё
 * в руке (propsFor). Последние три до разрезки 06.10 жили внутри
 * createLiveScene — замыканий они не трогали.
 * Часть src/view3d/scene.js (разрезан 06.10); снаружи — через scene.js.
 */

import { colourOf } from '../../vendor/khimiya@1.4.1/magic.js';
import { Node, SURF } from '../engine.js';
import { T, ROBES, C, SKIN } from './obshchee.js';

/* ---------------------------------------------------------
   ФИГУРЫ
   --------------------------------------------------------- */

function part(parent, geo, color, pos, scale, extra = {}) {
  const n = new Node(geo, { color, ...extra });
  n.position = pos;
  n.scale = scale;
  if (extra.rot) n.rotation = extra.rot;
  parent.add(n);
  return n;
}

/*
 * Маг читается сверху по силуэту: широкий низ балахона, плечи, голова.
 * У героя — остроконечная шляпа и посох со светящимся навершием: это
 * то, что глаз находит первым, даже в свалке.
 */
export function makeFigure(kind, element = null) {
  const robe = ROBES[kind] || ROBES.civil;
  const root = new Node();
  const body = root.add(new Node());
  root.body = body;
  const skin = { surf: SURF.SKIN };
  const kneel = kind === 'hostage';
  const h = kneel ? 0.55 : 0.74;
  part(body, 'taper', C(robe.robe), [0, h / 2, 0], [0.27, h, 0.27], skin);
  part(body, 'torus', C(robe.trim), [0, 0.05, 0], [0.27, 0.35, 0.27], { emissive: kind === 'player' ? 0.9 : 0.35 });
  part(body, 'sphere', C(robe.robeLit), [0, h - 0.02, 0], [0.21, 0.15, 0.17], skin);
  /* Руки — рукава балахона: без них фигура читается пешкой, а не человеком.
     Каждая — на шарнире в плече (hodba.js машет ими навстречу ногам); в
     покое положение то же, что до шарниров, точка в точку. */
  root.arms = [];
  for (const side of [-1, 1]) {
    const shoulder = body.add(new Node());
    shoulder.position = [side * 0.2, h - 0.04, 0];
    part(shoulder, 'cylinder', C(robe.robeLit), [0, -0.16, 0.06], [0.055, 0.34, 0.055], { ...skin, rot: [0.45, 0, side * 0.18] });
    part(shoulder, 'sphere', SKIN, [side * 0.02, -0.32, 0.15], [0.045, 0.045, 0.045], skin);
    root.arms.push(shoulder);
  }
  /* Ступни под балахоном: в покое спрятаны, на ходу носок по очереди
     выходит из-под подола — по нему и читается шаг (отзыв 04.10, п.6). */
  root.feet = [];
  if (!kneel) {
    for (const side of [-1, 1]) {
      root.feet.push(part(body, 'sphere', [0.04, 0.035, 0.035], [side * 0.09, 0.035, 0.08], [0.08, 0.05, 0.12], skin));
    }
  }
  part(body, 'sphere', SKIN, [0, h + 0.17, 0.02], [0.115, 0.125, 0.115], skin);

  if (kind === 'player') {
    const hat = C('#173a63');
    part(body, 'cylinder', hat, [0, h + 0.27, 0], [0.27, 0.025, 0.27], skin);
    part(body, 'cone', hat, [0, h + 0.53, -0.03], [0.17, 0.52, 0.17], { ...skin, rot: [-0.22, 0, 0] });
    part(body, 'torus', C(robe.trim), [0, h + 0.31, 0], [0.165, 0.3, 0.165], { emissive: 1.4 });
    part(body, 'cylinder', [0.3, 0.2, 0.12], [0.3, 0.62, 0.1], [0.025, 1.24, 0.025], skin);
    part(body, 'sphere', C(robe.trim), [0.3, 1.27, 0.1], [0.065, 0.065, 0.065], { emissive: 1.6 });
    root.tip = part(body, 'sphere', C('#4fe8ff'), [0.3, 1.27, 0.1], [0.15, 0.15, 0.15], { emissive: 0.6, alpha: 0.3, additive: true, unlit: 1 });
  } else if (kind === 'hostage') {
    part(body, 'torus', [0.45, 0.33, 0.18], [0, h - 0.1, 0], [0.2, 0.5, 0.18]);
    part(body, 'torus', [0.45, 0.33, 0.18], [0, h - 0.22, 0], [0.22, 0.5, 0.2]);
  } else {
    part(body, 'sphere', C(robe.hood), [0, h + 0.2, -0.01], [0.145, 0.15, 0.15], skin);
    part(body, 'cone', C(robe.hood), [0, h + 0.34, -0.04], [0.1, 0.12, 0.1], skin);
  }

  if (kind === 'thug' || kind === 'carrier') {
    part(body, 'cylinder', [0.32, 0.22, 0.14], [0.27, 0.5, 0.16], [0.045, 0.62, 0.045], { ...skin, rot: [0.55, 0, 0] });
  }
  if (kind === 'caster' && element) {
    const c = C(colourOf(element));
    part(body, 'sphere', c, [0.22, 0.62, 0.26], [0.07, 0.07, 0.07], { emissive: 1.8 });
  }
  if (kind === 'carrier' && element) {
    /* Щит в цвете стихии: чем светится, тем его не убить. */
    const c = C(colourOf(element));
    /* Щит крупнее руки (0.33, а не 0.27): на телефоне со спины его
       оставалось 6 точек (замер «до»), а цвет щита — правило «этим не бей». */
    root.shield = [
      part(body, 'cylinder', [0.14, 0.15, 0.17], [-0.06, 0.52, 0.28], [0.33, 0.05, 0.33], { surf: SURF.METAL, rot: [Math.PI / 2, 0, 0] }),
      part(body, 'torus', c, [-0.06, 0.52, 0.31], [0.33, 0.7, 0.33], { emissive: 1.5, rot: [Math.PI / 2, 0, 0] }),
      part(body, 'sphere', c, [-0.06, 0.52, 0.31], [0.08, 0.08, 0.03], { emissive: 1.6 }),
    ];
    root.scale = [1.12, 1.12, 1.12];
  }
  const shadow = new Node('blob', { shadow: true });
  shadow.scale = [0.5, 1, 0.5];
  shadow.position = [0, 0.008, 0];
  root.shadow = shadow;
  return root;
}

/*
 * Шаг и дыхание (hodba.js) — после lay(), только стоящим. Поза из мира
 * не читается: она — из того, сколько фигура прошла между кадрами.
 */
export function animate(node, pose) {
  node.body.position = [0, pose.bob, 0];
  node.body.rotation = [pose.lean, 0, pose.roll];
  node.body.scale = [1 - pose.breathe / 2, 1 + pose.breathe, 1 - pose.breathe / 2];
  if (node.arms) {
    node.arms[0].rotation = [pose.armL, 0, 0];
    node.arms[1].rotation = [pose.armR, 0, 0];
  }
  if (node.feet && node.feet.length === 2) {
    const [l, r] = node.feet;
    l.position = [-0.09, 0.035 + pose.liftL, 0.08 + pose.footL];
    r.position = [0.09, 0.035 + pose.liftR, 0.08 + pose.footR];
  }
}

/* Лежащий: тот же маг, опрокинутый на спину. */
export function lay(node, angle, down) {
  node.body.rotation = down ? [-Math.PI / 2, 0, 0] : [0, 0, 0];
  node.body.position = down ? [0, 0.16, -0.4] : [0, 0, 0];
  node.rotation = [0, Math.PI / 2 - angle, 0];
}

/* Ровная фигура героя для замера «сколько его видно» (createLiveScene,
   flatHero — там же, зачем она). */
export function makeFlatHero() {
  const n = makeFigure('player');
  const paint = (node) => {
    node.material = { color: [0.95, 0.1, 0.85], emissive: 0, alpha: 1, unlit: 1, additive: false };
    node.children.forEach(paint);
  };
  paint(n);
  if (n.tip) n.tip.visible = false;
  return n;
}

export function stateOf(a, obj, kind, dt, down) {
  const x = obj.x / T, z = obj.y / T, s = a.seen;
  const moved = Math.hypot(x - s.x, z - s.z);
  /* Перенос (кольцо, постановка сцены) — не шаг. */
  const v = dt > 0 && moved < 1.5 ? moved / dt : 0;
  if (dt > 0) s.speed += (v - s.speed) * Math.min(1, dt * 10);
  let pulse = null;
  if ((obj.hitFlash || 0) > s.hit + 0.01 || (kind === 'player' && obj.hp < s.hp)) pulse = 'hit';
  else if (kind === 'player' && (((obj.windup || 0) > 0 && s.wind <= 0) || (obj.cooldown || 0) > s.cool + 0.05)) pulse = 'cast';
  else if ((obj.flash || 0) > s.flash + 0.01) pulse = 'cast';
  else if ((obj.swing || 0) > s.swing + 0.01) pulse = 'swing';
  Object.assign(s, { x, z, hit: obj.hitFlash || 0, hp: obj.hp, cool: obj.cooldown || 0, wind: obj.windup || 0, flash: obj.flash || 0, swing: obj.swing || 0 });
  return { speed: s.speed, down, pulse, ...pozaGeroya(obj, kind) };
}
/*
 * Что делает тело героя — для позы по костям (modeli.js, kosti.js, 27.10):
 *   prised  — присел (p.crouch) или подтягивается на подъёме (p.climb,
 *             pull 0,3–0,75 — сжат, как было у сжатия модели);
 *   vozdukh — 'plan' (планирует, несёт поток или ветер — src/mir/polyot.js),
 *             'pryzhok' (дуга прыжка p.air или полёт-прыжок), 'padenie';
 *   nosha   — руки заняты (p.ruki, src/derevnya/nosha.js); у прочих тел
 *             место готово: carry / nesyot (вор с ношей).
 */
const PLANIRUET = new Set(['plan', 'veter', 'potok']);
export function pozaGeroya(obj, kind) {
  const nosha = Boolean(obj.ruki || obj.carry || obj.nesyot);
  if (kind !== 'player') return { nosha };
  const c = obj.climb;
  const lezet = c && c.kind === 'climb' && Number.isFinite(c.pull);
  const prised = lezet ? c.pull >= 0.3 && (c.pull < 0.75 || Boolean(obj.crouch)) : Boolean(obj.crouch);
  const f = obj.polyot;
  let vozdukh = null;
  if (f && PLANIRUET.has(f.rezhim)) vozdukh = 'plan';
  else if (f && f.rezhim === 'padenie') vozdukh = 'padenie';
  else if ((obj.air || 0) > 0 || (f && f.rezhim === 'pryzhok')) vozdukh = 'pryzhok';
  return { prised, vozdukh, nosha };
}
/* Что в руке у модели — те же вещи, что у процедурной фигуры (щит
   щитоносца цветом стихии — правило «этим не бей», шар стрелка). */
export function propsFor(a, kind, element) {
  if (a.props !== undefined) return a.props;
  a.props = null;
  if (kind === 'player' && a.posoh) {
    /* Посох — частью меша героя (kosti.js, najtiPosoh): здесь только ореол
       лампы у его навершия, на точке из позы (createLiveScene). */
    const g = new Node();
    part(g, 'sphere', C('#4fe8ff'), [0, 0, 0], [0.09, 0.09, 0.09], { emissive: 0.6, alpha: 0.3, additive: true, unlit: 1 });
    g.meshStaff = true; g.head = 0;
    a.props = g;
  } else if (kind === 'player') {
    /* Посох с горящим навершием, как у процедурного героя: по нему глаз
       находит героя в свалке первым (у модели волшебника посоха нет). */
    const g = new Node();
    /* Высота — по модели (рост мага без шляпы ~1.0): навершие у полей шляпы, а не над ней. */
    part(g, 'cylinder', [0.3, 0.2, 0.12], [0, 0.52, 0], [0.025, 1.04, 0.025], { surf: SURF.SKIN });
    part(g, 'sphere', C(ROBES.player.trim), [0, 1.07, 0], [0.06, 0.06, 0.06], { emissive: 1.6 });
    part(g, 'sphere', C('#4fe8ff'), [0, 1.07, 0], [0.13, 0.13, 0.13], { emissive: 0.6, alpha: 0.3, additive: true, unlit: 1 });
    g.bone = 'Fist.R'; g.ahead = 0.1; g.ground = true;
    /* Навершие в своих координатах посоха: у него стихия в руке (vfx/ruka.js). */
    g.head = 1.07;
    a.props = g;
  } else if (kind === 'carrier' && element) {
    const c = C(colourOf(element));
    const g = new Node();
    g.shield = [
      part(g, 'cylinder', [0.14, 0.15, 0.17], [0, 0, 0], [0.33, 0.05, 0.33], { surf: SURF.METAL, rot: [Math.PI / 2, 0, 0] }),
      part(g, 'torus', c, [0, 0, 0.03], [0.33, 0.7, 0.33], { emissive: 1.5, rot: [Math.PI / 2, 0, 0] }),
      part(g, 'sphere', c, [0, 0, 0.03], [0.08, 0.08, 0.03], { emissive: 1.6 }),
    ];
    g.bone = 'Fist.L'; g.ahead = 0.16;
    a.props = g;
  } else if (kind === 'caster' && element) {
    const g = new Node();
    part(g, 'sphere', C(colourOf(element)), [0, 0, 0], [0.07, 0.07, 0.07], { emissive: 1.8 });
    g.bone = 'Fist.R'; g.ahead = 0.06;
    a.props = g;
  }
  return a.props;
}
