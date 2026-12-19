/*
 * Изометрия игры, часть createIsoRenderer (installGameLayer): игровые
 * метки в объёме — пятна света, лампы этажа, взгляд стражи, метки
 * состояния, кольца, очередь стихий, обыск, монеты, молот, зона
 * опасности, подсветка подходящего, захват цели. Общее состояние — ctx.
 * Часть src/view3d/igra.js (разрезан 06.10); снаружи — через igra.js.
 */

import { MESTA, zaperto } from '../../hab/hab.js';
import { TILE } from '../../level.js';
import { weakTo } from '../../level.js';
import { BODY } from '../../world.js';
import { colourOf, CHARGE_STEP, spellOf } from '../../vendor/khimiya@1.4.1/magic.js';
import { GROUND, groundAt, conducts } from '../../field.js';
import { dangerZone } from '../../opasnost.js';
import { kletkiPoPolyu } from './navedenie.js';
import { lightPools, poolLit, POOL_CORE, sightRegion, coneTint, COIN_NOISE, RING_TIME } from '../../vidimost.js';
import { Node, SURF } from '../engine.js';
import { levelOf, LAMP_TONE } from '../scene.js';
import { modelNodes } from '../modeli.js';
/* Пустая банка на реке — модель Глаз (этап 24, scena/propy.js). */
import { sozdatBankuNaReke } from '../scena/propy.js';
import { groundAxes } from '../camera.js';
import { cellHeight } from '../vvod.js';
import * as M from '../math.js';
import { T, STATE_COLOURS, WEAKNESS_COLOURS, WEAPON_REACH, glow, ACCENT, lampMount, COIN } from './konstanty.js';

/* Поломка для проверки (tests/ui-zhurnal-mira.mjs): true — над предметом
   в захвате снова кольцо и шарики слабостей, как до 27.10. */
export const KONUS = { fill: 0.45, edge: 1.4 };
export const METKI = { krugiPredmetov: false };

export function installGameLayer(ctx) {
  const { lampPoolsMerged, POOL_RGB, POOL_POWER, gl, probe, lanterns, models, LANTERN, live } = ctx;
  /* ---------------- игровые метки в объёме ---------------- */

  /* Подсказка с целью в партии — украшения приглушены (ACCENT выше). */
  const calmNow = (world) => ACCENT.on && Boolean(world.hint && world.hint.target) && world.state === 'play';
  const bankaNaReke = sozdatBankuNaReke();

  function gameLayer(world, root, spec, time, lights) {
    const add = (geo, material, position, scale = [1, 1, 1], rotation = null) => {
      const n = new Node(geo, material);
      n.position = position;
      n.scale = scale;
      if (rotation) n.rotation = rotation;
      root.add(n);
      return n;
    };
    const flatRing = (x, z, r, colour, alpha, geo = 'thinring', y = 0.045) => add(geo, glow(colour, alpha), [x, y, z], [r, 1, r]);
    /* Монета (COIN): обод, два лица, знак — узлом, вращение — узла. */
    const coinModel = (x, y, z, r, rotation, k) => {
      const holder = new Node();
      holder.position = [x, y, z];
      holder.rotation = rotation;
      const part = (colour, emissive, scale) => {
        const n = new Node('cylinder', { color: M.rgb(colour), emissive: emissive * k, surf: SURF.METAL, unlit: 0.35 });
        n.scale = scale;
        holder.add(n);
      };
      part(COIN.rim, 0.55, [r, COIN.thick, r]);
      part(COIN.face, 0.9, [r * 0.8, COIN.thick * 1.25, r * 0.8]);
      part(COIN.mark, 0.5, [r * 0.32, COIN.thick * 1.45, r * 0.32]);
      root.add(holder);
    };
    const dim = calmNow(world) ? ACCENT.rings : 1;
    const player = world.player;
    const right = groundAxes(spec.yaw).right;

    /*
     * ПЯТНА СВЕТА (слой «б»): ровно та область, которую считает light.js
     * МГС (vidimost.js, lightPools — лучи lightShape, укороченные о стены),
     * и ровно та яркость: полная до POOL_CORE радиуса, к краю — к нулю.
     * Один буфер на кадр, сложением: пятно светит, а не красит.
     */
    if (world.lights) {
      const data = [];
      const vert = (x, z, c, a) => data.push(x, 0.028, z, 0, 1, 0, c[0], c[1], c[2], 0, SURF.SHADOW, 0, a, x, z);
      const reachView = Math.max(14, spec.tilesAcross || 14) * T;
      /* Пятна ламп — одним полем, максимумом (scene.js, LAMP_TONE и
         mergePools); огонь, свечи и дуга прожектора — прежним веером. */
      let fans = lightPools(world, { x: player.x, y: player.y, r: reachView });
      if (LAMP_TONE.merge) {
        const lamps = fans.filter((p) => p.kind === 'lamp');
        const merged = lampPoolsMerged(lamps);
        fans = [...fans.filter((p) => p.kind !== 'lamp'), ...merged.rest];
        if (merged.data.length) add('poolsLamp', { color: [1, 1, 1], alpha: 0.99, additive: true, unlit: 1, surf: SURF.SHADOW }, [0, 0, 0]);
      }
      for (const pool of fans) {
        const c = POOL_RGB[pool.kind] || POOL_RGB.lamp;
        const power = pool.kind === 'lamp' ? LAMP_TONE.pool : POOL_POWER[pool.kind] || 0.4;
        const cx = pool.x / T, cz = pool.y / T;
        const ring = pool.rays.map((ray) => {
          const inner = Math.min(ray.d, POOL_CORE * pool.r);
          return {
            ix: cx + Math.cos(ray.a) * inner / T, iz: cz + Math.sin(ray.a) * inner / T, ia: poolLit(inner, pool.r) * power,
            ox: cx + Math.cos(ray.a) * ray.d / T, oz: cz + Math.sin(ray.a) * ray.d / T, oa: poolLit(ray.d, pool.r) * power,
          };
        });
        for (let i = 0; i < ring.length; i += 1) {
          const a = ring[i], b = ring[(i + 1) % ring.length];
          vert(cx, cz, c, power); vert(a.ix, a.iz, c, a.ia); vert(b.ix, b.iz, c, b.ia);
          vert(a.ix, a.iz, c, a.ia); vert(a.ox, a.oz, c, a.oa); vert(b.ox, b.oz, c, b.oa);
          vert(a.ix, a.iz, c, a.ia); vert(b.ox, b.oz, c, b.oa); vert(b.ix, b.iz, c, b.ia);
        }
      }
      if (data.length) {
        gl.register('pools', data);
        add('pools', { color: [1, 1, 1], alpha: 0.99, additive: true, unlit: 1, surf: SURF.SHADOW }, [0, 0, 0]);
      }

      /*
       * Лампы этажа (svet.js): фонарь на кронштейне — железная плашка на
       * кладке, брус от стены, клетка с колпаком, внутри огонь. До 03.10
       * лампа была светящимся шаром 7–8 точек на телефоне и серым читалась
       * как навершие посоха героя (приёмка Глаз): форма «брус к стене +
       * клетка» у посоха не бывает. Горит — тёплый огонь и ореол со светом
       * на свой угол; погашена водой — тёмное стекло и голубая кайма на
       * полу; разбита — тёмное стекло без каймы.
       */
      const iron = { color: [0.1, 0.095, 0.09], emissive: 0, surf: SURF.METAL };
      for (const lamp of world.lights) {
        const on = !lamp.broken && lamp.out <= 0;
        const mount = lampMount(world, lamp);
        const [ax, az] = mount.away;
        let pos;
        if (mount.kind === 'post') {
          /* Столб от пола: опора, стойка, клетка с колпаком, внутри огонь. */
          const px = lamp.x / T, pz = lamp.y / T;
          pos = [px, 1.42, pz];
          if (!probe.hide.has('lamps')) {
            add('cylinder', iron, [px, 0.04, pz], [0.16, 0.08, 0.16]);
            add('cylinder', iron, [px, 0.64, pz], [0.045, 1.2, 0.045]);
            add('cube', iron, [px, 1.25, pz], [0.24, 0.03, 0.24]);
            add('cone', iron, [px, 1.64, pz], [0.17, 0.12, 0.17]);
            for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
              add('cube', iron, [px + ox * 0.095, 1.42, pz + oz * 0.095], [0.022, 0.34, 0.022]);
            }
            if (on) {
              add('cube', { color: M.rgb('#fff1c9'), emissive: 2.4, unlit: 1 }, pos, [0.13, 0.24, 0.13]);
              add('sphere', glow('#ffd9a0', LAMP_TONE.glow), pos, [0.19, 0.22, 0.19]);
            } else {
              add('cube', { color: [0.16, 0.18, 0.22], emissive: 0, unlit: 0.4 }, pos, [0.13, 0.24, 0.13]);
              if (!lamp.broken) flatRing(px, pz, 0.26, '#4de1ff', 0.45);
            }
          }
          if (on) lights.push({ pos, color: [1, 0.82, 0.55], power: LAMP_TONE.light, range: LAMP_TONE.range });
          continue;
        }
        /* Точка на кладке (svet.js: лампа отнесена к стене на 11 точек
           мира, грань стены — на полклетки) и фонарь на конце бруса. */
        const wx = lamp.x / T - ax * 0.15, wz = lamp.y / T - az * 0.15;
        const lx = wx + ax * 0.36, lz = wz + az * 0.36;
        pos = [lx, 1.08, lz];
        /* Фонарь Lantern_Wall (выбор Сергея, modeli.js): кронштейн у стены,
           фонарь — там же, где был; нет модели — прежний из брусков. */
        let lantern = !probe.hide.has('lamps') && lanterns.get(lamp);
        if (lantern === undefined) { lantern = modelNodes(models, 'fonar', { color: [1.3, 1.25, 1.2] }); if (lantern) lanterns.set(lamp, lantern); }
        if (gl.models !== models) lantern = null;
        if (lantern) {
          lantern.position = [wx, LANTERN.y, wz];
          lantern.rotation = [0, Math.atan2(ax, az), 0];
          lantern.scale = [LANTERN.k, LANTERN.k, LANTERN.k];
          root.add(lantern);
          /* Ореол меньше прежнего: клетку фонаря видно, а не только шар света. */
          if (on) add('sphere', glow('#ffd9a0', LAMP_TONE.glow), pos, [0.19, 0.22, 0.19]);
          else if (!lamp.broken) flatRing(lamp.x / T, lamp.y / T, 0.26, '#4de1ff', 0.45);
        } else if (!probe.hide.has('lamps')) {
          const along = (k, thin) => (ax ? [k, thin, thin] : [thin, thin, k]);
          add('cube', iron, [wx + ax * 0.02, 1.3, wz + az * 0.02], ax ? [0.04, 0.34, 0.16] : [0.16, 0.34, 0.04]);
          add('cube', iron, [(wx + lx) / 2, 1.44, (wz + lz) / 2], along(0.38, 0.045));
          add('cube', iron, [lx, 1.36, lz], [0.03, 0.14, 0.03]);
          add('cone', iron, [lx, 1.27, lz], [0.15, 0.1, 0.15]);
          add('cube', iron, [lx, 0.92, lz], [0.2, 0.03, 0.2]);
          for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            add('cube', iron, [lx + ox * 0.085, 1.08, lz + oz * 0.085], [0.022, 0.32, 0.022]);
          }
          if (on) {
            add('cube', { color: M.rgb('#fff1c9'), emissive: 2.4, unlit: 1 }, pos, [0.13, 0.24, 0.13]);
            add('sphere', glow('#ffd9a0', 0.26), pos, [0.27, 0.3, 0.27]);
          } else {
            add('cube', { color: [0.16, 0.18, 0.22], emissive: 0, unlit: 0.4 }, pos, [0.13, 0.24, 0.13]);
            if (!lamp.broken) flatRing(lamp.x / T, lamp.y / T, 0.26, '#4de1ff', 0.45);
          }
        }
        if (on) lights.push({ pos, color: [1, 0.82, 0.55], power: LAMP_TONE.light, range: LAMP_TONE.range });
      }
    }

    /*
     * ВЗГЛЯД СТРАЖИ — только на этаже с дозором (world.trevoga). С 03.10
     * закрашено не «куда смотрит», а «где стоящего ВИДНО»: каждую точку
     * спрашивают у canSee МГС с её освещённостью — той же функции, которой
     * смотрит ai.js (vidimost.js, sightRegion). Во тьме это клетка у носа,
     * в пятне лампы — семь, сзади клетка «чует спиной». Тонкая кромка —
     * конус полной дальности (coneShape МГС): куда смотрит и докуда увидит
     * на свету. До 03.10 конус рисовался полной дальностью и ночью врал.
     * Все — один буфер на кадр, ровным цветом без света: это разметка.
     */
    if (world.trevoga && !probe.hide.has('cones')) {
      const data = [];
      const vert = (x, z, c, a) => data.push(x, 0.03, z, 0, 1, 0, c[0], c[1], c[2], 0, SURF.SHADOW, 0, a, x, z);
      const reachView = Math.max(14, spec.tilesAcross || 14) * T + 300;
      for (const e of world.enemies) {
        if (!e.alive || e.downed > 0) continue;
        if (Math.hypot(e.x - player.x, e.y - player.y) > reachView) continue;
        const c = M.rgb(coneTint(e.state));
        const idle = e.state === 'idle';
        /* Заливка тише, кромка ярче (11.12, волна 9; Gurney, «Color and
           Light»: насыщенный цвет — акцент на малой площади, не поле). До
           11.12 заливка 0,24/0,34 со свечением красила полэкрана жёлтым на
           390 — фигуры и состояния тонули. Где видят — по-прежнему видно:
           область та же, кромка держит границу. KONUS.fill = 1 — как было. */
        const fill = (idle ? 0.24 : 0.34) * KONUS.fill, edge = Math.min(0.9, (idle ? 0.3 : 0.55) * KONUS.edge);
        const region = sightRegion(world, e);
        const cx = e.x / T, cz = e.y / T;
        const at = (a, d) => [cx + Math.cos(a) * d / T, cz + Math.sin(a) * d / T];
        for (const s of region.spans) {
          const [p0x, p0z] = at(s.a0, s.d0), [p1x, p1z] = at(s.a0, s.d1);
          const [p2x, p2z] = at(s.a1, s.d1), [p3x, p3z] = at(s.a1, s.d0);
          vert(p0x, p0z, c, fill); vert(p1x, p1z, c, fill); vert(p2x, p2z, c, fill);
          vert(p0x, p0z, c, fill); vert(p2x, p2z, c, fill); vert(p3x, p3z, c, fill);
        }
        /* Кромка полной дальности: полоска внутрь от края на 0,05 клетки. */
        const pts = region.outline.map((r) => at(r.a, r.d));
        for (let i = 0; i + 1 < pts.length; i += 1) {
          const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
          const ia = 1 - 0.05 / Math.max(0.1, Math.hypot(ax - cx, az - cz));
          const ib = 1 - 0.05 / Math.max(0.1, Math.hypot(bx - cx, bz - cz));
          const aix = cx + (ax - cx) * ia, aiz = cz + (az - cz) * ia;
          const bix = cx + (bx - cx) * ib, biz = cz + (bz - cz) * ib;
          vert(ax, az, c, edge); vert(bx, bz, c, edge); vert(bix, biz, c, edge);
          vert(ax, az, c, edge); vert(bix, biz, c, edge); vert(aix, aiz, c, edge);
        }
      }
      if (data.length) {
        gl.register('cones', data);
        add('cones', { color: [1, 1, 1], alpha: 0.99, unlit: 1, surf: SURF.SHADOW }, [0, 0, 0]);
      }
    }

    /* Метки состояния — как stateMark у плоского вида, пятнами на полу. */
    const stateMark = (body) => {
      const x = body.x / T, z = body.y / T;
      if (body.burning > 0) {
        add('disc', glow('255,120,40', 0.45 * (0.6 + 0.4 * Math.abs(Math.sin(time * 23 + x)))), [x, 0.04, z], [(BODY + 5) / T, 1, (BODY + 5) / T]);
        return;
      }
      if ((body.brittle || 0) > 0) flatRing(x, z, (BODY + 9) / T, '#b9f4ff', 0.75 + Math.sin(time * 12) * 0.2);
      /* «В крови» (src/mir/krov.js): тёмно-красное пятно под телом, смывается водой. */
      if ((body.krov || 0) > 0) add('disc', glow('120,8,28', 0.55 * Math.min(1, body.krov / 3)), [x, 0.045, z], [(BODY + 4) / T, 1, (BODY + 4) / T]);
      /* Промасленный (src/mir/maslo.js): тёмное пятно и радужная кромка. */
      if ((body.maslo || 0) > 0) {
        const a = Math.min(1, body.maslo / 2);
        add('disc', { color: [0.05, 0.04, 0.07], alpha: 0.55 * a, unlit: 1 }, [x, 0.043, z], [(BODY + 4) / T, 1, (BODY + 4) / T]);
        const h = time * 1.5;
        const raduga = [0, 1, 2].map((k) => 0.55 + 0.45 * Math.cos(2 * Math.PI * (h - k / 3)));
        flatRing(x, z, (BODY + 7) / T, raduga, 0.5 * a);
      }
      const colour = STATE_COLOURS[groundAt(world, body.x, body.y)] || ((body.wet || 0) > 0 ? STATE_COLOURS[GROUND.WATER] : null);
      if (!colour) return;
      const pulse = 0.72 + Math.sin(time * 4 + body.x) * 0.28;
      add('disc', glow(colour, 0.32 * pulse), [x, 0.035, z], [(BODY + 11) / T, 1, (BODY + 11) / T]);
      /* Мокрый проводит — подписан цветом ответа, если молния вообще в руках. */
      if (conducts(world, body) && world.elements.includes('bolt')) flatRing(x, z, (BODY + 12) / T, '#ffe14d', 0.35 + pulse * 0.4);
    };

    for (const e of world.enemies) {
      if (!e.alive) continue;
      const x = e.x / T, z = e.y / T;
      stateMark(e);
      /* Стихия врага — кольцом: «этим цветом не бей». Пока у подсказки
         есть цель — вполсилы (ACCENT выше), вспышка блока — всегда полная. */
      /* Щуп замера (hide: rings) — кольца под стражей не рисуются: «серый
         лист классов» мерит фигуру, а не кольцо у её ног. */
      if (e.resist && !probe.hide.has('rings')) {
        const pulse = 0.45 + Math.sin(time * 6 + (e.home ? e.home.x : 0)) * 0.2;
        flatRing(x, z, (BODY + 9) / T, colourOf(e.resist), e.blocked > 0 ? 1 : (pulse + 0.2) * dim, 'ring', 0.05);
      }
      /* Крепкий — тонкое белое; надломленный — розовое. */
      if (probe.hide.has('rings')) { /* щуп замера — без колец */ }
      else if ((e.hp || 1) > 1 || e.tough) flatRing(x, z, (BODY + 3) / T, '#d9e2ea', 0.6 * dim);
      else if (e.wasTough) flatRing(x, z, (BODY + 3) / T, '#ffb0b8', 0.55 * dim);
      if (e.hitFlash > 0) add('sphere', glow('#ffffff', Math.min(1, e.hitFlash * 3), 1.5), [x, 0.55, z], [0.38, 0.5, 0.38]);
      /* Замах: линия туда, куда прилетит, и кольцо, стягивающееся к телу. */
      if ((e.windup || 0) > 0.02) {
        const melee = WEAPON_REACH[e.weapon] || 0;
        const full = melee || Math.hypot(player.x - e.x, player.y - e.y);
        const grow = Math.min(1, e.windup / 0.42);
        const len = (full * grow) / T;
        const tint = e.element ? colourOf(e.element) : '#ff5d7a';
        const a = e.angle || 0;
        if (len > 0.02) {
          add('quad', glow(tint, 0.25 + grow * 0.55, 1.4), [x + Math.cos(a) * len / 2, 0.06, z + Math.sin(a) * len / 2],
            [len, 1, 0.05 + 0.06 * grow], [0, -a, 0]);
        }
        flatRing(x, z, (BODY + 16 - grow * 12) / T, tint, 0.35 + grow * 0.5);
      }
    }

    if (player && player.alive) {
      const px = player.x / T, pz = player.y / T;
      /* Кольцо героя — цветом того, что в руках, как у плоского вида. */
      const held = player.stack.length ? colourOf(player.stack[player.stack.length - 1]) : null;
      live.ring.material.color = M.rgb(player.chargeLeft > 0 ? colourOf(player.charging) : (held || '#9df9ff'));
      stateMark(player);

      /* Очередь над головой — поперёк экрана при любом повороте камеры. */
      const n = probe.hide.has('stack') ? 0 : player.stack.length;
      const slot = (i) => (i - (n - 1) / 2) * 0.3;
      for (let i = 0; i < n; i += 1) {
        const c = colourOf(player.stack[i]);
        const y = 1.92 + Math.sin(time * 4 + i) * 0.04;
        const pos = [px + right[0] * slot(i), y, pz + right[1] * slot(i)];
        add('sphere', { color: M.rgb(c), emissive: 1.6, unlit: 1 }, pos, [0.085, 0.085, 0.085]);
        add('sphere', glow(c, 0.35), pos, [0.16, 0.16, 0.16]);
      }
      /* Ноша над головой (src/derevnya/nosha.js): бутыль масла и ведро несут
         поднятыми — видно, что в руках, без строки (Fable 29.11: «в руках не
         понять»). Очередь при ноше пуста — место над головой свободно. */
      const r = player.ruki;
      if (r && (r.vid === 'butyl-masla' || r.vid === 'vedro')) {
        const y = 1.72 + Math.sin(time * 3) * 0.03;
        if (r.vid === 'butyl-masla') {
          add('cylinder', { color: M.rgb('#6b3f12'), emissive: 0.55 }, [px, y, pz], [0.17, 0.4, 0.17]);
          add('cylinder', { color: M.rgb('#e0a64a'), emissive: 0.8 }, [px, y + 0.26, pz], [0.06, 0.14, 0.06]);
          add('sphere', glow('#ffcc66', 0.4 + 0.2 * Math.sin(time * 4), 1.8), [px, y, pz], [0.2, 0.26, 0.2]);
        } else {
          add('cylinder', { color: M.rgb(r.voda ? '#5fa8d8' : '#8a8f96'), emissive: 0.35 }, [px, y, pz], [0.18, 0.28, 0.18]);
        }
      }
      if (player.chargeLeft > 0) {
        const fill = 1 - player.chargeLeft / CHARGE_STEP;
        const pos = [px + right[0] * slot(n), 1.92, pz + right[1] * slot(n)];
        add('sphere', glow(colourOf(player.charging), 0.4 + 0.5 * fill), pos, [0.03 + 0.07 * fill, 0.03 + 0.07 * fill, 0.03 + 0.07 * fill]);
      }
    }

    /* Обыск (слой «в»): лиловый круг на месте, куда ушли двое. */
    if (world.trevoga) {
      const seenSpots = [];
      for (const e of world.enemies) {
        if (!e.alive || e.downed > 0 || e.state !== 'search' || !e.searchPoint) continue;
        if (seenSpots.some((s) => Math.hypot(s.x - e.searchPoint.x, s.y - e.searchPoint.y) < 8)) continue;
        seenSpots.push(e.searchPoint);
        flatRing(e.searchPoint.x / T, e.searchPoint.y / T, 1.4, coneTint('search'), 0.55 + 0.35 * Math.sin(time * 4));
      }
    }
    /* Свидетель бежит — пульсирующее кольцо у ног. */
    for (const civ of world.civilians || []) {
      if (!civ.alive || !civ.witness || civ.witness.state !== 'run') continue;
      flatRing(civ.x / T, civ.y / T, (BODY + 9) / T, '#ff8c3c', 0.5 + 0.4 * Math.sin(time * 9));
    }

    /*
     * МОНЕТА (слой «б», moneta.js) — как у плоского вида (render.js,
     * drawCoins): летит — серебряный шар на высоте руки; лежит — блестит
     * (можно подобрать); звон — кольцо до края слышимости МГС за RING_TIME;
     * взведено «куда?» — черта до места падения (шаги moneta.js) и бледный
     * круг, докуда услышат.
     */
    if (world.coins) {
      const aim = world.coinAim;
      if (aim && player.alive) {
        const px = player.x / T, pz = player.y / T, ax = aim.x / T, az = aim.y / T;
        const len = Math.hypot(ax - px, az - pz);
        const a = Math.atan2(az - pz, ax - px);
        if (len > 0.05) add('quad', glow('#cfd8dc', 0.45, 1), [(px + ax) / 2, 0.06, (pz + az) / 2], [len, 1, 0.04], [0, -a, 0]);
        flatRing(ax, az, 0.3, '#e8eef0', 0.8 + 0.2 * Math.sin(time * 6));
        flatRing(ax, az, COIN_NOISE / T, '#cfd8dc', 0.3);
      }
      for (const coin of probe.hide.has('coins') ? [] : world.coins) {
        const x = coin.x / T, z = coin.y / T;
        if (!coin.landed) {
          /* Летит — та же монета, меньше, кувыркается через ребро. */
          coinModel(x, 0.75, z, COIN.r * 0.8, [time * 14 + coin.x, 0, 0], 0.8);
          add('sphere', glow('#ffd76a', 0.3), [x, 0.75, z], [0.2, 0.2, 0.2]);
          continue;
        }
        /*
         * Лежащая монета (отзыв Сергея 06.10, п.3.3: «монета — непонятно,
         * что это монета, когда близко»). До 06.10 — белый кружок на полу:
         * сверху в изометрии это эллипс-пятно, как метка или лужица. Теперь
         * — золотая монета на ребре: обод темнее, лицо светлее, знак в
         * середине, медленно крутится и покачивается над полом, по ребру
         * пробегает блик; под ней — тень и бледное кольцо «можно поднять».
         */
        const glint = Math.max(0, Math.sin(time * 3.1 + coin.x * 0.7));
        const bob = 0.04 * Math.sin(time * 2.4 + coin.y);
        const cy = COIN.y + bob;
        coinModel(x, cy, z, COIN.r, [0, time * COIN.spin + coin.x, Math.PI / 2], 1);
        add('sphere', glow('#fff6d8', 0.9 * glint * glint, 2), [x, cy + COIN.r * 0.75, z], [0.05, 0.05, 0.05]);
        /* Щуп замера coinRing: без тени и кольца — меряется сама монета. */
        if (!probe.hide.has('coinRing')) {
          add('disc', { color: [0, 0, 0], alpha: 0.45, unlit: 1 }, [x, 0.03, z], [COIN.r * 0.9, 1, COIN.r * 0.9]);
          flatRing(x, z, 0.32, '#ffe08a', 0.45);
        }
        if (coin.t < RING_TIME) {
          const k = coin.t / RING_TIME;
          flatRing(x, z, Math.max(0.15, (COIN_NOISE * k) / T), '#e8eef0', 0.9 * (1 - k));
          flatRing(x, z, COIN_NOISE / T, '#cfd8dc', 0.3 * (1 - k));
        }
      }
    }

    /* Камень посоха (деревня, src/derevnya/sled.js): голубой кристалл над
       травой, медленно крутится, кольцо «можно поднять». */
    for (const k of world.kamni || []) {
      if (k.vzyat) continue;
      const x = k.x / T, z = k.y / T, bob = 0.05 * Math.sin(time * 2 + k.x);
      add('cube', { color: M.rgb('#7fd6ff'), emissive: 0.8 }, [x, 0.32 + bob, z], [0.16, 0.24, 0.16], [0.6, time * 0.9, 0.6]);
      add('sphere', glow('#bff0ff', 0.35 + 0.25 * Math.sin(time * 3), 2), [x, 0.34 + bob, z], [0.3, 0.3, 0.3]);
      flatRing(x, z, 0.36, '#9fe8ff', 0.45);
    }

    /* Ведро на земле (src/derevnya/nosha.js) — подойти с пустыми руками. */
    for (const v of (world.nosha && world.nosha.lezhit) || []) {
      const x = v.x / T, z = v.y / T;
      /* Пустая банка (узор 32 «что уплыло») — модель Глаз набоку. */
      const banka = bankaNaReke(world, gl && gl.models, root, v, time);
      /* Кольцо «можно поднять» — на высоте банки (на воде — у воды, а не над ней). */
      if (banka) { flatRing(x, z, 0.32, '#cfd8dc', 0.3, 'thinring', banka.position[1] + 0.02); continue; }
      /* Бутыль масла — тёмный янтарь с горлышком, кольцо «поднять» (src/derevnya/nosha.js). */
      if (v.vid === 'butyl-masla') {
        add('cylinder', { color: M.rgb('#6b3f12'), emissive: 0.45 }, [x, 0.2, z], [0.17, 0.4, 0.17]);
        add('cylinder', { color: M.rgb('#e0a64a'), emissive: 0.7 }, [x, 0.46, z], [0.06, 0.14, 0.06]);
        add('sphere', glow('#ffcc66', 0.35 + 0.25 * Math.sin(time * 4), 1.8), [x + 0.06, 0.28, z - 0.06], [0.08, 0.12, 0.08]);
        flatRing(x, z, 0.42, '#e0a64a', 0.35 + 0.15 * Math.sin(time * 3));
        continue;
      }
      add('cylinder', { color: M.rgb('#8a8f96'), emissive: 0.25 }, [x, 0.14, z], [0.16, 0.28, 0.16]);
      flatRing(x, z, 0.32, '#cfd8dc', 0.3);
    }

    /* Двери мест деревни-хаба (src/hab/hab.js): кольцо и столб света — тёплые у
       открытой, серые у заваленной. В круг шагнул — грузится место. */
    if (world.hab && world.level && world.level.derevnya2) {
      for (const id of Object.keys(MESTA)) {
        const [mx, mz] = MESTA[id].at;
        const x = mx + 0.5, z = mz + 0.5;
        const zap = zaperto(world, id);
        const c = zap ? '#8a8f96' : '#ffd27a';
        flatRing(x, z, 0.5, c, zap ? 0.25 : 0.45 + 0.2 * Math.sin(time * 3));
        /* Столб света — тонкий луч с ярким стержнем, а не белая труба (кадр
           08.12: «столбы» читались заглушкой). */
        const dyh = zap ? 0 : 0.04 * Math.sin(time * 2.2);
        add('cylinder', glow(c, zap ? 0.07 : 0.16 + dyh, 1.2), [x, 1.3, z], [0.26, 2.6, 0.26]);
        /* Заперто — без слов: на клетках замка чёрные курганы сажи выше пояса,
           преграда силуэтом (приёмка 07.12: «камни у двери» не читались). */
        if (zap && MESTA[id].zamok) { /* Сторожка заперта столбами, а не сажей (poStolbam) — курганов нет */
          for (const [kx, kz] of MESTA[id].zamok.kletki) {
            if (world.tiles[kz * world.w + kx] !== TILE.DRIFT) continue;
            add('sphere', { color: M.rgb('#1b1b1f'), emissive: 0.05 }, [kx + 0.5, 0.45, kz + 0.5], [0.55, 0.6, 0.55]);
            add('sphere', { color: M.rgb('#26262c'), emissive: 0.05 }, [kx + 0.4, 0.95, kz + 0.55], [0.32, 0.38, 0.32]);
          }
        }
      }
    }

    /* Молот кузнеца (слой «г», zhiteli.js), пока лежит у ног стража:
       сталь на рукояти, с бликом — это цель задания, её ищут глазами. */
    const hammer = world.zhiteli && world.zhiteli.hammer;
    if (hammer && !hammer.taken) {
      const x = hammer.x / T, z = hammer.y / T;
      add('cylinder', { color: M.rgb('#7a5532'), emissive: 0.2 }, [x, 0.05, z], [0.035, 0.42, 0.035], [Math.PI / 2, 0.6, 0]);
      add('cube', { color: M.rgb('#c9d2d6'), emissive: 0.5 }, [x + Math.cos(0.6) * 0.2, 0.08, z - Math.sin(0.6) * 0.2], [0.17, 0.09, 0.09], [0, 0.6, 0]);
      flatRing(x, z, 0.32, '#e8eef0', 0.25 + 0.2 * Math.sin(time * 3));
    }

    /* Зона опасности — тот же круг, что у плоского вида (opasnost.js). */
    const zone = dangerZone(world);
    if (zone) {
      const beat = 0.6 + Math.sin(time * 7) * 0.4;
      const x = zone.x / T, z = zone.y / T, r = zone.r / T;
      flatRing(x, z, r, zone.self ? '#ff4d5e' : zone.colour, zone.self ? 0.5 + beat * 0.5 : 0.5, 'thinring', 0.05);
      if (zone.burns) flatRing(x, z, r * 1.35, zone.self ? '#ff4d5e' : '#ff8a3d', 0.25, 'thinring', 0.05);
    }

    /*
     * Подходящее подсвечивается: набрал огонь — обвелась солома и ворота.
     * Решает тот же brokenBy, что и разрушение. Клетки — в пределах
     * видимого: в изометрии пол виден вдвое глубже ширины экрана.
     */
    /* С 22.10 (отзыв, п.27: «горели не клетки, а объект, на который
       навёл») по полю не обводится ничего — горит только то, что под
       курсором (igra/navedenie.js, scena/sloi.js). Список пуст, пока не
       включена поломка NAVEDENIE.kletkiPola. */
    const spell = player && player.alive && player.stack.length ? spellOf(player.stack) : null;
    if (spell) {
      const beat = 0.5 + Math.sin(time * 4) * 0.18;
      const reach = Math.ceil(spec.tilesAcross);
      for (const { tx, ty, tile } of kletkiPoPolyu(world, spell.substance.traits, Math.floor(spec.focus[0]), Math.floor(spec.focus[2]), reach)) {
        add('frame', glow(spell.substance.colour, beat, 1), [tx + 0.5, levelOf(tile) + 0.035, ty + 0.5], [0.86, 1, 0.86]);
      }
    }

    /* Захват цели: кольцо — только у живых. У предметов (дверь, стена,
       бочка) с 27.10 ни кольца, ни шариков «чем брать» над ними нет: слова
       Сергея — «на дверях постоянно висят кругляшки, они вообще не нужны;
       не обязательно подписывать у предметов, что с ними можно сделать —
       пусть игрок сам проверяет». Куда полетит — подсветка под курсором
       (igra/navedenie.js). Поломка для проверки — METKI.krugiPredmetov. */
    if (world.locked && (world.locked.prop === undefined || METKI.krugiPredmetov)) {
      const { x, y } = world.locked;
      flatRing(x / T, y / T, 0.62, '#ffffff', 0.8);
      if (world.locked.prop !== undefined) {
        const need = weakTo(world.tiles[world.locked.prop]) || [];
        const tx = Math.floor(x / T), ty = Math.floor(y / T);
        const top = cellHeight(world, tx, ty) + 0.4;
        need.forEach((trait, k) => {
          const off = (k - (need.length - 1) / 2) * 0.22;
          add('sphere', { color: M.rgb(WEAKNESS_COLOURS[trait] || '#ffffff'), emissive: 1.6, unlit: 1 },
            [x / T + right[0] * off, top, y / T + right[1] * off], [0.07, 0.07, 0.07]);
        });
      }
    }
    return lights;
  }
  Object.assign(ctx, { calmNow, gameLayer });
}
